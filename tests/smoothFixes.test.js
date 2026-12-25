'use strict';
// Проверка Java без остановки окна, параллельное чтение миров, номера NeoForge, отправка лога и Enter в диалогах
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const web = name => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', `${name}.js`), 'utf8');
const load = (name, context) => {
    const sandbox = vm.createContext({fs, path, crypto, console, require, setTimeout, clearTimeout, fsPromises: fs.promises, ...context});
    vm.runInContext(`${web(name)}\nthis.Class = ${name};`, sandbox, {filename: `${name}.js`});
    return sandbox.Class;
};
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-fixes-'));

// То, что в лаунчере делает ядро: список на 8 уровней вглубь и хеш файла
const rxList = async (dir, {depth = 1} = {}) => {
    const out = [];
    const walk = (current, prefix, level) => {
        for (const entry of fs.readdirSync(current, {withFileTypes: true}).reverse()) {
            const name = prefix ? `${prefix}\\${entry.name}` : entry.name;
            const stat = fs.lstatSync(path.join(current, entry.name));
            out.push({name, kind: entry.isDirectory() ? 'dir' : entry.isSymbolicLink() ? 'symlink' : 'file', size: entry.isDirectory() ? 0 : stat.size, mtimeMs: stat.mtimeMs});
            if (entry.isDirectory() && level < depth) walk(path.join(current, entry.name), name, level + 1);
        }
    };
    walk(dir, '', 1);
    return out;
};
const hashFile = async (file, algorithm) => crypto.createHash(algorithm).update(fs.readFileSync(file)).digest('hex');

const checks = {
    'async Java check matches the usual one': async () => {
        const security = require('../runtimeSecurity');
        const dir = path.join(root, '21');
        const deep = path.join(dir, 'jdk', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i');
        fs.mkdirSync(deep, {recursive: true});
        fs.mkdirSync(path.join(dir, 'jdk', 'bin'), {recursive: true});
        for (const [name, text] of [['jdk/release', 'r'], ['jdk/bin/java.exe', 'java'], ['jdk/bin-extra.txt', 'x'], ['jdk/a.txt', 'a'], ['jdk/a/b/Z.txt', 'z'], ['jdk/a/b/a.txt', 'q']]) {
            fs.writeFileSync(path.join(dir, name), text);
        }
        fs.writeFileSync(path.join(deep, 'deep.txt'), 'deep');
        assert.equal(await security.runtimeFilesAsync(dir), null, 'without the core the usual check is used');
        fs.promises.rxList = rxList;
        fs.promises.hashFile = hashFile;
        try {
            const files = await security.runtimeFilesAsync(dir);
            assert.equal(JSON.stringify(files), JSON.stringify(security.runtimeFiles(dir)), 'same files in the same order');
            security.writeRuntimeReceipt(dir, {major: 21, release: 'jdk', sha256: 'a'.repeat(64)}, files);
            assert.equal(security.validateRuntime(dir, 21), true);
            assert.equal(await security.validateRuntimeAsync(dir, 21), true);
            assert.equal(await security.validateRuntimeAsync(dir, 17), false);
            fs.writeFileSync(path.join(deep, 'deep.txt'), 'evil');
            assert.equal(await security.validateRuntimeAsync(dir, 21), false, 'changed file');
            fs.writeFileSync(path.join(deep, 'deep.txt'), 'deep');
            fs.writeFileSync(path.join(dir, 'jdk', 'extra.dll'), 'x');
            assert.equal(await security.validateRuntimeAsync(dir, 21), false, 'added file');
            fs.unlinkSync(path.join(dir, 'jdk', 'extra.dll'));

            // После проверки в фоне путь отдаётся без повторного пересчёта, а подмена java.exe снова ведёт к проверке
            let full = 0;
            const Java = load('RxJavaManager', {GAME_DATA: root, process: {platform: 'win32', arch: 'x64'},
                RxUtils: {createMissingDirectories: folder => fs.mkdirSync(folder, {recursive: true})}, RxCollector: {writeLog() {}},
                require: name => name === '../runtimeSecurity' ? {...security, validateRuntime: (...args) => { full++; return security.validateRuntime(...args); }} : require(name)});
            Java.init();
            fs.cpSync(dir, path.join(root, 'javaDownloads', '21'), {recursive: true});
            assert.deepEqual([...Java.getLocal()], ['21']);
            assert.ok(await Java.check('21'));
            assert.ok(Java.getPath('21').endsWith('java.exe'));
            assert.equal(full, 0, 'the window is not blocked by hashing');
            fs.writeFileSync(Java.getPath('21'), 'evil java');
            assert.equal(Java.getPath('21'), false);
            assert.equal(full, 1);
        } finally {
            delete fs.promises.rxList;
            delete fs.promises.hashFile;
        }
    },
    'worlds are read in parallel and keep their order': async () => {
        const saves = path.join(root, 'saves');
        for (let i = 0; i < 9; i++) fs.mkdirSync(path.join(saves, `World ${i}`), {recursive: true});
        fs.mkdirSync(path.join(saves, 'Not a world'));
        let active = 0, peak = 0;
        const Worlds = load('RxWorldsManager', {GAME_DATA: root, RxPacks: {getPacksList: () => []}});
        Worlds.getWorldInfo = async (dir) => {
            peak = Math.max(peak, ++active);
            await new Promise(resolve => setTimeout(resolve, dir.endsWith('0') ? 30 : 5));
            active--;
            return dir.includes('World') ? {name: path.basename(dir)} : false;
        };
        const list = await Worlds.savesFromDirectory(saves);
        assert.deepEqual(Array.from(list, world => world.name), Array.from({length: 9}, (_, i) => `World ${i}`));
        assert.ok(peak > 1 && peak <= 6, `parallel reads: ${peak}`);
        assert.equal(await Worlds.savesFromDirectory(path.join(root, 'missing')), false);
    },
    'pack files are never written through a linked folder': async () => {
        const sandbox = vm.createContext({fs, path, crypto, console, require: () => ({}), fsPromises: fs.promises, GAME_DATA: root});
        vm.runInContext(`${web('RxPacks')}\nthis.Class = RxPacks;`, sandbox, {filename: 'RxPacks.js'});
        const pack = path.join(root, 'pack'), outside = path.join(root, 'outside');
        fs.mkdirSync(path.join(pack, 'config'), {recursive: true});
        fs.mkdirSync(outside);
        fs.symlinkSync(outside, path.join(pack, 'mods'), process.platform === 'win32' ? 'junction' : 'dir');
        await sandbox.Class.assertNoLinkedFolder(path.join(pack, 'config', 'new', 'file.txt'), pack);
        await assert.rejects(sandbox.Class.assertNoLinkedFolder(path.join(pack, 'mods', 'a.jar'), pack), /linked folder/);
        fs.unlinkSync(path.join(pack, 'mods'));
    },
    'level.dat is read in the background with the same limits': async () => {
        const zlib = require('node:zlib');
        const str = text => { const body = Buffer.from(text), size = Buffer.alloc(2); size.writeUInt16BE(body.length); return Buffer.concat([size, body]); };
        const nbt = Buffer.concat([Buffer.from([10]), str(''), Buffer.from([8]), str('LevelName'), str('Мир'), Buffer.from([0])]);
        const calls = [];
        const wrapped = {...zlib, unzipSync: () => { throw new Error('must not block the window'); },
            unzip: (data, options, done) => { calls.push(options.maxOutputLength); zlib.unzip(data, options, done); }};
        const worker = {};
        new Function('exports', 'require', fs.readFileSync(path.join(__dirname, '..', 'tauri', 'runtime', 'replacements', 'nbtWorker.js'), 'utf8'))(
            worker, name => name === './web/js/RxNbt' ? require('../web/js/RxNbt') : name === 'zlib' ? wrapped : require(name));
        const file = path.join(root, 'level.dat');
        fs.writeFileSync(file, zlib.gzipSync(nbt));
        assert.equal((await worker.readLevelDat(file))[''].value.LevelName.value, 'Мир');
        assert.deepEqual(calls, [32 * 1024 * 1024]);
        fs.writeFileSync(file, nbt);
        assert.equal((await worker.readLevelDat(file))[''].value.LevelName.value, 'Мир', 'uncompressed file');
        fs.writeFileSync(file, zlib.gzipSync(Buffer.alloc(33 * 1024 * 1024)));
        await assert.rejects(worker.readLevelDat(file), /too large/);
    },
    'NeoForge numbers become game versions': () => {
        const module = {exports: {}};
        vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'tauri', 'runtime', 'loaders.js'), 'utf8'),
            {module, exports: module.exports, require: name => name === 'buffer' ? {Buffer} : {}});
        const {neoForgeGame} = module.exports;
        assert.deepEqual(['21.1.77', '21.0.167', '20.4.237', '26.1.0.7', '26.1.2.15'].map(neoForgeGame), ['1.21.1', '1.21', '1.20.4', '26.1', '26.1.2']);
    },
    'uploaded log is cut by whole lines and survives broken characters': async () => {
        let body = '';
        const Diagnostics = load('RxDiagnostics', {document: {addEventListener() {}}, window: {}, $: () => ({on() {}, length: 0}), MESSAGES: {},
            RxCollector: {redact: line => line.replace(/token=\w+/, 'token=***'), writeLog() {}},
            RxHttp: {request: async (url, options) => { body = options.body; return {status: 200, body: Buffer.from('{"success":true,"url":"https://mclo.gs/abc123"}')}; }}});
        Diagnostics.MAX_CHARS = 60;
        const secret = `token=${'s'.repeat(40)}`;
        await Diagnostics.upload(`${secret}\nlast line \ud83d\nerror ${'e'.repeat(30)}`);
        const sent = decodeURIComponent(body.slice('content='.length));
        assert.ok(sent.startsWith('last line'), sent);
        assert.ok(!sent.includes('sss'), 'half of a token must not leak');
    },
    'failed version import does not block the next try': async () => {
        const game = path.join(root, 'game'), source = path.join(root, 'client');
        fs.mkdirSync(source, {recursive: true});
        fs.writeFileSync(path.join(source, 'client.json'), JSON.stringify({id: 'client', mainClass: 'Main', libraries: []}));
        let broken = true;
        const slow = {...fs.promises, cp: async (from, to, options) => {
            await fs.promises.cp(from, to, options);
            if (broken) throw new Error('disk is full');
        }};
        const Versions = load('RxCustomVersions', {GAME_DATA: game, fsPromises: slow, RxCollector: {writeLog() {}},
            RxConfig: {read: (_, value) => value, write() {}}, RxVersionsManager: {findLocalGameManifest: () => null}});
        assert.equal((await Versions.importFrom(source)).error, 'failed');
        assert.ok(!fs.existsSync(path.join(game, 'versions', 'client')), 'half-copied folder is removed');
        broken = false;
        const result = await Versions.importFrom(source);
        assert.deepEqual([result.ok, result.name], [true, 'client']);
        assert.equal((await Versions.importFrom(source)).error, 'exists');
        assert.ok(fs.existsSync(path.join(game, 'versions', 'client', 'client.json')), 'installed version is not touched');
    },
    'window opened again while it is closing stays on screen': async () => {
        const element = {id: 'modal-accounts', tagName: 'DIV', style: {display: 'none'}};
        const wrapped = {0: element, length: 1, show() { element.style.display = ''; }, hide() { element.style.display = 'none'; }};
        const animations = [];
        const Modals = load('RxModals', {RxCollector: {writeLog() {}}, $: () => wrapped, CustomEvent: class {},
            document: {dispatchEvent() {}, getElementById: () => element},
            animateCSSNode: (_, name) => new Promise(done => animations.push({name, done}))});
        const finish = name => animations.filter(item => item.name === name).forEach(item => item.done());
        const opened = Modals.showModal('accounts');
        finish('fadeInUp');
        assert.equal(await opened, true);
        const closing = Modals.hideModal('accounts');
        Modals.showModal('accounts');
        finish('fadeOutDown');
        assert.equal(await closing, false);
        assert.equal(element.style.display, '', 'still shown');
        const first = Modals.hideModal('accounts'), second = Modals.hideModal('accounts');
        finish('fadeOutDown');
        assert.deepEqual([await first, await second], [true, true]);
        assert.equal(element.style.display, 'none');
        assert.equal(animations.filter(item => item.name === 'fadeOutDown').length, 2, 'second close does not restart the animation');
    },
    'installer recognizes the portable launcher that started it': () => {
        const tauri = path.join(__dirname, '..', 'src-tauri'), read = (...file) => fs.readFileSync(path.join(tauri, ...file), 'utf8');
        const hooks = JSON.parse(read('tauri.conf.json')).bundle.windows.nsis.installerHooks;
        const script = read(hooks), paths = read('src', 'paths.rs');
        assert.equal(script.charCodeAt(0), 0xFEFF, 'NSIS reads Cyrillic only from a file with a mark');
        // Имена папок и меток в установщике и в ядре должны совпадать, иначе обновление снова поставит пустую копию
        assert.match(paths, /root\.join\("data"\)/);
        assert.match(read('src', 'updater.rs'), /user_data\.join\("updates"\)/);
        assert.match(script, /\$R0 != "updates"[\s\S]*\$R2 != "data"/);
        for (const [, marker] of paths.matchAll(/dir\.join\("([\w.]+)"\)\.is_file\(\)/g)) assert.ok(script.includes(`$R3\\${marker}"`), marker);
        assert.match(script, /!define MUI_CUSTOMFUNCTION_GUIINIT RxUpdatePortable/);
    },
    'several sections clicked in a row: the last one stays': async () => {
        const source = fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'Rx5.js'), 'utf8');
        const from = source.indexOf('    static going = 0;'), to = source.indexOf('    static syncNav = ');
        assert.ok(from > 0 && to > from);
        let main = 'content', versions = false;
        const pause = () => new Promise(done => setTimeout(done, 5));
        const RxModals = {
            closing: new Map(), transition: Promise.resolve(),
            isModalShown: name => name === 'versions' ? versions : main === name,
            currentModalName: () => main,
            showModal: async () => { RxModals.closing.delete('versions'); versions = true; return true; },
            hideModal: async () => {
                const ticket = {};
                RxModals.closing.set('versions', ticket);
                await pause();
                if (RxModals.closing.get('versions') !== ticket) return false;
                RxModals.closing.delete('versions');
                versions = false;
                return true;
            },
            switchModal: name => RxModals.transition = RxModals.transition.then(async () => { await pause(); main = name; return true; })
        };
        const Rx5 = vm.runInNewContext(`class Rx5 { static NAV = []; static closeAll() {} static syncNav() {}\n${source.slice(from, to)}}; Rx5`,
            {RxModals, $: () => ({length: 1})});
        for (const row of [['versions', 'mods', 'content'], ['mods', 'content'], ['content', 'mods', 'versions'], ['catalog'], ['versions', 'content', 'versions'], ['mods', 'versions', 'catalog']]) {
            await Promise.all(row.map(name => Rx5.go(name)));
            assert.equal(versions ? 'versions' : main, row.at(-1), row.join(' > '));
        }
    }
};

(async () => {
    try {
        for (const [name, check] of Object.entries(checks)) {
            await check();
            console.log(`ok ${name}`);
        }
    } finally {
        fs.rmSync(root, {recursive: true, force: true});
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
