'use strict';
// 5.5: окно открывается из одного файла, подготовка запуска идёт заранее, список модов читается в фоне
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const load = (name, context = {}) => {
    const sandbox = vm.createContext({fs, path, console, setTimeout, clearTimeout, fsPromises: fs.promises, $: () => ({}), RxCollector: {writeLog() {}}, require, ...context});
    vm.runInContext(`${fs.readFileSync(path.join(root, 'web/js', `${name}.js`), 'utf8')}\nthis.Class = ${name};`, sandbox, {filename: `${name}.js`});
    return sandbox.Class;
};
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-speed-'));

const checks = {
    'the page needs four files instead of two hundred'() {
        const out = path.join(temp, 'dist');
        const build = spawnSync(process.execPath, [path.join(root, 'tauri/build-ui.cjs'), out], {encoding: 'utf8'});
        assert.equal(build.status, 0, build.stderr);
        const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
        assert.deepEqual([...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(match => match[1]), ['./rx-runtime.js', './rx-app.js']);
        assert.deepEqual([...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(match => match[1]), ['./rx-head.css', './rx-body.css']);
        // Все скрипты шаблона на месте и в том же порядке
        const template = fs.readFileSync(path.join(root, 'web/index.ejs'), 'utf8');
        const wanted = [...template.matchAll(/<script type="application\/x-rx-script" src="([^"]+)"/g)].map(match => path.posix.normalize(match[1]));
        const app = fs.readFileSync(path.join(out, 'rx-app.js'), 'utf8');
        const parts = [...app.matchAll(/^\/\/ ==== (.+) ====$/gm)].map(match => match[1]).filter(name => wanted.includes(name));
        assert.ok(wanted.length > 100, `scripts in the template: ${wanted.length}`);
        assert.deepEqual(parts, wanted);
        for (const zone of ['head', 'body']) {
            const css = fs.readFileSync(path.join(out, `rx-${zone}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
            assert.ok(!/@import/.test(css), zone);
            for (const [, file] of css.matchAll(/url\("\.\/([^"]+)"\)/g)) assert.ok(fs.existsSync(path.join(out, file)), file);
        }
        assert.ok(!fs.existsSync(path.join(out, 'js', 'RxStarter.js')), 'no second copy of the bundled files');
    },
    'the page state is kept in classes, not in body:has()'() {
        const css = [];
        const walk = dir => { for (const entry of fs.readdirSync(dir, {withFileTypes: true})) entry.isDirectory() ? walk(path.join(dir, entry.name)) : /\.css$/.test(entry.name) && css.push(path.join(dir, entry.name)); };
        walk(path.join(root, 'web'));
        for (const file of css) assert.ok(!/(?:^|[\s,}])(?:html|body)[^\s{},>]*:has\(/.test(fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), path.basename(file));
        const node = (style, classes = [], hidden = true) => ({style, hidden, classList: {contains: name => classes.includes(name)}, classes});
        const accounts = node({display: 'none'}, ['overlay', 'p5-who']), other = node({display: 'none'}), editor = node({}, [], true);
        const on = new Set();
        let update;
        const Modals = load('RxModals', {
            MutationObserver: class { constructor(callback) { update = callback; } observe() {} },
            document: {querySelectorAll: () => [accounts, other], getElementById: () => accounts, querySelector: () => editor,
                body: {classList: {contains: name => on.has(name), toggle: (name, value) => value ? on.add(name) : on.delete(name)}}}
        });
        Modals.watchState();
        assert.deepEqual([...on], []);
        accounts.style.display = ''; update();
        assert.deepEqual([...on].sort(), ['rx-accounts', 'rx-overlay', 'rx-who']);
        accounts.style.display = 'none'; other.style.display = 'flex'; editor.hidden = false; update();
        assert.deepEqual([...on].sort(), ['rx-editor', 'rx-overlay']);
        other.style.display = 'none'; editor.hidden = true; update();
        assert.deepEqual([...on], []);
    },
    async 'Java and the network are checked before the launch'() {
        const calls = [], config = {}, instances = {two: {javaMode: 'version', javaVersion: 17}, three: {javaMode: 'path', javaPath: 'C:\\java.exe'}};
        const packs = {one: {type: 'fabric', number: '1.21.4'}, two: {type: 'forge', number: '1.20.1'}, three: {type: 'fabric', number: '1.21.4'}, four: {type: 'fabric', number: '9.9'}};
        let active = 'pack-one', installed = true;
        const Starter = load('RxStarter', {
            RxConfig: {read: (key, fallback) => config[key] ?? fallback},
            RxVersionsManager: {getActiveVersion: () => active, parseVersionID: id => ({type: id.split('-')[0], name: id.split('-').slice(1).join('-')}),
                findLocalGameManifest: name => installed && name !== '9.9' && {javaVersion: name === '1.12.2' ? undefined : {majorVersion: 21}}},
            RxInstanceSettings: {get: id => instances[id] || {javaMode: 'auto'}}, RxPacks: {getModpackManifest: id => ({baseVersion: packs[id]})},
            RxNetwork: {check: async () => calls.push('network')}, RxGameFiles: {refreshOrder: async () => calls.push('order')}, RxJavaManager: {check: async version => calls.push(`java ${version}`)}
        });
        const run = async id => { active = id; calls.length = 0; Starter.warmedAt = 0; const done = await Starter.warmUp(); return done && calls.filter(call => call.startsWith('java')).join(); };
        assert.equal(await run('pack-one'), 'java 21');
        assert.deepEqual([...calls].sort(), ['java 21', 'network', 'order']);
        assert.equal(await Starter.warmUp(), false, 'not again within a minute');
        assert.equal(await run('pack-two'), 'java 17', 'own Java of the instance');
        assert.equal(await run('pack-three'), '', 'a chosen file is not ours to check');
        assert.equal(await run('pack-four'), '', 'the version is not installed yet');
        assert.equal(await run('vanilla-1.12.2'), 'java 8');
        assert.equal(await run('horizon-1.21.4'), '');
        config.autoSelectJava = false;
        assert.equal(await run('vanilla-1.21.4'), '');
        assert.equal(await run(''), false);
    },
    async 'one Java is not hashed twice at the same time'() {
        let runs = 0, adopted = 0, valid = true;
        const Java = load('RxJavaManager', {GAME_DATA: temp, process: {platform: 'win32', arch: 'x64'}, setTimeout: () => 0,
            RxUtils: {createMissingDirectories: folder => fs.mkdirSync(folder, {recursive: true})},
            require: name => name === '../runtimeSecurity' ? {adoptLegacyRuntime: () => { adopted++; }, validateRuntimeAsync: async () => { runs++; await new Promise(resolve => setTimeout(resolve, 20)); return valid; }} : require(name)});
        Java.init();
        const dir = path.join(temp, 'javaDownloads', '21');
        fs.mkdirSync(path.join(dir, 'jdk-21', 'bin'), {recursive: true});
        fs.writeFileSync(path.join(dir, 'jdk-21', 'bin', 'java.exe'), 'java');
        const [first, second] = await Promise.all([Java.check('21'), Java.check('21')]);
        assert.ok(first && first === second);
        assert.equal(runs, 1);
        assert.ok(adopted <= 1, 'old Java is adopted once');
        fs.writeFileSync(path.join(dir, 'jdk-21', 'bin', 'java.exe'), 'changed java');
        valid = false;
        assert.equal(await Java.check('21'), false, 'a changed file is checked again');
        assert.equal(runs, 2);
    },
    async 'the order of mirrors is asked once at a time'() {
        const Files = load('RxGameFiles');
        let asked = 0;
        Files.askOrder = async () => { asked++; await new Promise(resolve => setTimeout(resolve, 10)); };
        await Promise.all([Files.refreshOrder(), Files.refreshOrder(), Files.refreshOrder()]);
        assert.equal(asked, 1);
        await Files.refreshOrder();
        assert.equal(asked, 2);
        await Promise.all([Files.refreshOrder(), Files.refreshOrder(true)]);
        assert.equal(asked, 4, 'a forced check does not wait for the running one');
    },
    async 'the mods list is read in the background'() {
        const listing = {pending: []};
        const Mods = load('RxModsManager', {document: {addEventListener() {}}, fsPromises: {rxList: () => new Promise(resolve => listing.pending.push(resolve))}});
        const shown = [];
        let modsPath = 'C:\\one\\mods';
        Mods.getContext = () => ({modsPath, gameRoot: path.dirname(modsPath)});
        Mods.refresh = listed => { Mods.opening++; shown.push(listed); return true; };
        const files = [{name: 'a.jar', kind: 'file', size: 5, mtimeMs: 1, head: Buffer.from([0x50, 0x4b, 3, 4])}, {name: 'b.jar.disabled', kind: 'file', size: 5, mtimeMs: 1, head: Buffer.from('nope')}, {name: 'readme.txt', kind: 'file', size: 1, mtimeMs: 1}, {name: 'c.jar', kind: 'dir', size: 0, mtimeMs: 1}];
        let opening = Mods.open();
        listing.pending.shift()(files);
        assert.equal(await opening, true);
        assert.equal(shown.pop(), files);
        assert.deepEqual(Array.from(Mods.fromListing(files), file => [file.name, Boolean(file.valid)]), [['a.jar', true], ['b.jar.disabled', false]]);
        // Пока читали, мод удалили и список уже обновили: старые данные не показываем
        opening = Mods.open();
        Mods.refresh('newer');
        listing.pending.shift()(files);
        assert.equal(await opening, false);
        assert.deepEqual(shown.splice(0), ['newer']);
        // Выбрали другую версию — читаем её папку заново
        opening = Mods.open();
        modsPath = 'C:\\two\\mods';
        listing.pending.shift()(files);
        await opening;
        assert.deepEqual(shown.splice(0), [null]);
    }
};

(async () => {
    try {
        for (const [name, run] of Object.entries(checks)) {
            try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
        }
        console.log(`${Object.keys(checks).length} speed checks passed`);
    } finally {
        fs.rmSync(temp, {recursive: true, force: true});
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
