'use strict';
// 5.5: игра в окне, клавиши модов, запуск без модов, освобождение места, сообщение о проблеме
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const core = require('../gameOptions');
const MESSAGES = JSON.parse(fs.readFileSync(path.join(__dirname, '../web/languages/ru.json'), 'utf8')).translations;
const load = (name, context = {}) => {
    const sandbox = vm.createContext({fs, path, crypto, console, Buffer, setTimeout, clearTimeout, setInterval, clearInterval, MESSAGES, fsPromises: fs.promises, $: () => ({}),
        RxCollector: {writeLog() {}}, require: id => id === '../gameOptions' ? core : require(id), ...context});
    vm.runInContext(`${fs.readFileSync(path.join(__dirname, '../web/js', `${name}.js`), 'utf8')}\nthis.Class = ${name};`, sandbox, {filename: `${name}.js`});
    return sandbox.Class;
};
const plain = value => JSON.parse(JSON.stringify(value));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-tools-'));
const write = (file, text = '') => { fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, text); };

const checks = {
    'the game opens in a window on a part of the screen'() {
        const config = {};
        const Config = load('RxLaunchConfigurator', {RxConfig: {read: (key, fallback = true) => config[key] ?? fallback}, window: {}});
        const size = (width, height, ratio = 1, args = '') => plain(Config.gameWindow(args, {availWidth: width, availHeight: height}, ratio));
        assert.deepEqual(size(1920, 1040), {fullscreen: false, width: 1386, height: 780});
        for (const [width, height, ratio] of [[1920, 1040, 1], [1536, 816, 1.25], [1366, 728, 1], [3440, 1400, 1], [2560, 1400, 1], [1080, 1880, 1]]) {
            const game = size(width, height, ratio);
            assert.ok(game.width <= width * ratio * 0.8 && game.height <= height * ratio * 0.8, `${width}x${height}: ${game.width}x${game.height}`);
            assert.ok(game.width >= 800 && game.width % 2 === 0 && game.height % 2 === 0);
        }
        assert.deepEqual(size(NaN, NaN), {fullscreen: false}, 'unknown screen — the size of the game itself');
        assert.deepEqual(size(1920, 1040, 1, '--width 1000 --height 600'), {fullscreen: false}, 'own size from the settings wins');
        config.gameInFullscreen = true;
        assert.deepEqual(size(1920, 1040), {fullscreen: true});
    },
    'F11 pressed last time does not bring the full screen back'() {
        assert.equal(core.setFullscreen('version:4189\r\nfullscreen:true\r\nfov:0.0\r\n', false), 'version:4189\r\nfullscreen:false\r\nfov:0.0\r\n');
        assert.equal(core.setFullscreen('fullscreen:false\nx:1\n', true), 'fullscreen:true\nx:1\n');
        assert.equal(core.setFullscreen('mod.fullscreen:true\n', false), 'mod.fullscreen:true\n');
        const Options = load('RxGameOptions', {RxConfig: {read: (key, fallback) => fallback}, USERDATA_PATH: path.join(temp, 'data')});
        const dir = path.join(temp, 'window');
        fs.mkdirSync(dir);
        assert.equal(Options.applyWindow(dir, false), false);
        assert.deepEqual(fs.readdirSync(dir), [], 'no new file');
        write(path.join(dir, 'options.txt'), 'version:4189\nfullscreen:true\n');
        assert.equal(Options.applyWindow(dir, false), true);
        assert.equal(fs.readFileSync(path.join(dir, 'options.txt'), 'utf8'), 'version:4189\nfullscreen:false\n');
        assert.equal(Options.applyWindow(dir, false), false, 'nothing to change the second time');
    },
    'keys of the game and mods: reading, conflicts, change'() {
        const text = ['version:4189', 'key_key.attack:key.mouse.left', 'key_key.sprint:key.keyboard.left.control', 'key_key.jei.recipes:key.keyboard.r',
            'key_replaymod.input.marker:key.keyboard.r', 'key_key.zoomify:zoom:key.keyboard.c', 'key_key.voicechat:key.keyboard.c:CONTROL', 'key_key.map:key.keyboard.c:NONE',
            'key_key.off1:key.keyboard.unknown', 'key_key.off2:key.keyboard.unknown', 'key_key.debug.reload:key.keyboard.r', 'key_key.saveToolbarActivator:key.keyboard.c', 'soundCategory_music:0.5'].join('\r\n') + '\r\n';
        const keys = core.keys(text);
        assert.equal(keys.length, 11);
        assert.deepEqual(keys.find(item => item.name === 'key.zoomify:zoom'), {name: 'key.zoomify:zoom', key: 'key.keyboard.c', modifier: ''}, 'a colon inside the name');
        assert.deepEqual(core.keyConflicts(keys).map(group => [group.key, group.modifier, group.names]), [
            ['key.keyboard.r', '', ['key.jei.recipes', 'replaymod.input.marker']],
            ['key.keyboard.c', '', ['key.zoomify:zoom', 'key.map']]
        ], 'no unset keys, F3 combinations or Ctrl + C');
        const moved = core.setKey(text, 'key.zoomify:zoom', 'key.keyboard.v');
        assert.equal(moved, text.replace('key_key.zoomify:zoom:key.keyboard.c', 'key_key.zoomify:zoom:key.keyboard.v'), 'only one line changes');
        assert.match(core.setKey(text, 'key.voicechat', core.NO_KEY), /^key_key\.voicechat:key\.keyboard\.unknown\r$/m, 'the combination goes away with the key');
        assert.equal(core.setKey(text, 'key.map', 'evil\nfullscreen:true'), text);
        // До 1.13 клавиши — номера
        const old = 'key_key.attack:-100\nkey_key.sprint:29\nkey_key.zoom:29\n';
        assert.equal(core.usesNumbers(old), true);
        assert.equal(core.usesNumbers(text), false);
        assert.deepEqual(core.keyConflicts(core.keys(old)), [{key: 'key.keyboard.left.control', modifier: '', names: ['key.sprint', 'key.zoom']}]);
        assert.match(core.setKey(old, 'key.zoom', 'key.keyboard.v'), /^key_key\.zoom:47$/m);
        assert.match(core.setKey(old, 'key.zoom', core.NO_KEY), /^key_key\.zoom:0$/m);
    },
    'key names are readable, a hint about conflicts comes once'() {
        const config = {}, toasts = [];
        const dir = path.join(temp, 'keys');
        const Keys = load('RxKeybinds', {RxConfig: {read: (key, fallback) => config[key] ?? fallback, write: (key, value) => { config[key] = plain(value); }},
            RxSafeStart: {modCount: () => 5}, RxToasts: {create: (...args) => toasts.push(args)}});
        for (const [key, modifier, label] of [['key.mouse.left', '', 'ЛКМ'], ['key.mouse.middle', '', 'Колесо'], ['key.mouse.4', '', 'Мышь 4'], ['key.keyboard.r', '', 'R'],
            ['key.keyboard.c', 'CONTROL', 'Ctrl + C'], ['key.keyboard.keypad.5', '', 'Num 5'], ['key.keyboard.left.shift', '', 'Shift'], ['key.keyboard.f7', '', 'F7']]) assert.equal(Keys.keyLabel(key, modifier), label);
        for (const [code, name] of [['KeyR', 'r'], ['Digit4', '4'], ['F9', 'f9'], ['Numpad7', 'keypad.7'], ['ShiftLeft', 'left.shift'], ['Quote', 'apostrophe']]) assert.equal(Keys.fromCode(code), `key.keyboard.${name}`);
        assert.equal(Keys.fromCode('MediaPlayPause'), null);
        assert.deepEqual([0, 1, 2, 3].map(Keys.fromButton), ['key.mouse.left', 'key.mouse.middle', 'key.mouse.right', 'key.mouse.4']);
        write(path.join(dir, 'options.txt'), 'key_key.a:key.keyboard.r\nkey_key.b:key.keyboard.r\nkey_key.c:key.keyboard.v\n');
        assert.equal(Keys.afterGame('pack-one', dir), true);
        assert.equal(Keys.afterGame('pack-one', dir), false, 'the same conflict is not repeated');
        write(path.join(dir, 'options.txt'), 'key_key.a:key.keyboard.r\nkey_key.b:key.keyboard.r\nkey_key.c:key.keyboard.v\nkey_key.d:key.keyboard.v\n');
        assert.equal(Keys.afterGame('pack-one', dir), true, 'a new mod — a new hint');
        assert.equal(toasts.length, 2);
    },
    'a start without mods uses its own clean folder'() {
        const Safe = load('RxSafeStart', {GAME_DATA: temp});
        const pack = path.join(temp, 'modpacks', 'one');
        write(path.join(pack, 'mods', 'a.jar'), 'mod');
        write(path.join(pack, 'saves', 'World', 'level.dat'), 'world');
        write(path.join(pack, 'options.txt'), 'version:4189\nresourcePacks:["vanilla","file/big.zip"]\nincompatibleResourcePacks:["file/big.zip"]\nkey_key.jump:key.keyboard.v\n');
        const before = fs.readFileSync(path.join(pack, 'options.txt'), 'utf8');
        const dir = Safe.prepare('fabric-1.21.4', pack);
        assert.equal(dir, path.join(temp, 'clean-start', 'fabric-1.21.4'));
        assert.equal(fs.readFileSync(path.join(dir, 'options.txt'), 'utf8'), 'version:4189\nresourcePacks:[]\nincompatibleResourcePacks:[]\nkey_key.jump:key.keyboard.v\n');
        assert.deepEqual(fs.readdirSync(dir), ['options.txt']);
        // Во второй раз прошлые моды и конфиги уходят, а мир, созданный в чистой папке, остаётся
        write(path.join(dir, 'mods', 'left.jar'));
        write(path.join(dir, 'config', 'left.json'));
        write(path.join(dir, 'saves', 'Clean', 'level.dat'));
        Safe.prepare('fabric-1.21.4', pack);
        assert.deepEqual(fs.readdirSync(dir).sort(), ['options.txt', 'saves']);
        assert.equal(fs.readFileSync(path.join(pack, 'options.txt'), 'utf8'), before, 'the instance is not touched');
        assert.ok(fs.existsSync(path.join(pack, 'mods', 'a.jar')) && fs.existsSync(path.join(pack, 'saves', 'World', 'level.dat')));
        assert.equal(Safe.prepare('fabric-1.21.4', path.join(temp, 'missing')), dir);
        assert.equal(path.dirname(Safe.directoryFor('../../evil')), path.join(temp, 'clean-start'), 'never outside its folder');
    },
    async 'cleanup deletes only what the launcher can restore'() {
        const game = path.join(temp, 'game'), data = path.join(temp, 'data');
        const Cleanup = load('RxCleanup', {GAME_DATA: game, USERDATA_PATH: data});
        for (const good of ['versions/1.12.2', 'javaDownloads/17', 'home/fabric-1.20.1/libraries', 'cache/unpacked/x', 'modpacks/one/logs/old.log.gz', 'clean-start/vanilla-1.21.4']) assert.equal(Cleanup.allowed(path.join(game, good)), true, good);
        for (const bad of ['', '..', '../other', 'modpacks/one', 'home/fabric-1.20.1', 'saves/World', 'home/fabric-1.20.1/saves', 'modpacks/one/saves/World/level.dat', 'modpacks/one/screenshots/a.png']) assert.equal(Cleanup.allowed(path.join(game, bad)), false, bad);
        assert.equal(Cleanup.allowed(path.join(data, 'updates', 'x.exe')), true);
        const world = path.join(game, 'modpacks', 'one', 'saves', 'World', 'level.dat'), version = path.join(game, 'versions', '1.12.2', '1.12.2.jar');
        write(world); write(version);
        const outside = path.join(temp, 'outside.txt');
        write(outside);
        const result = await Cleanup.remove([{id: 'x', title: 'X', bytes: 7, paths: [path.dirname(version), path.dirname(world), outside]}]);
        assert.deepEqual(plain(result), {freed: 7, failed: []});
        assert.ok(fs.existsSync(world) && fs.existsSync(outside) && !fs.existsSync(version));
    },
    'versions of instances are never offered'() {
        const manifests = {one: {baseVersion: {full: 'fabric-1.21.4', number: '1.21.4', type: 'fabric', loaderVersion: '0.16.9'}}, two: {baseVersion: {full: 'forgeOptiFine-1.16.5', number: '1.16.5', type: 'forgeOptiFine'}}};
        const Cleanup = load('RxCleanup', {RxPacks: {getPacksList: () => Object.keys(manifests), getModpackManifest: id => manifests[id]},
            RxVersionsManager: {getActiveVersion: () => 'vanilla-1.8.9', installFolderFor: (type, number) => type === 'forgeOptiFine' ? `forge-${number}` : `${type}-${number}`}});
        const used = Cleanup.usedByPacks();
        for (const id of ['fabric-1.21.4', '1.21.4', 'fabric-1.21.4-0.16.9', 'forge-1.16.5', '1.16.5', 'vanilla-1.8.9', '1.8.9']) assert.ok(used.has(id), id);
        assert.equal(used.has('1.12.2'), false);
    },
    'a report fits the server limit and keeps the important part'() {
        const Report = load('RxReport', {window: {}});
        const head = 'System: Windows 11\nMods: 58\n';
        const noise = Array.from({length: 9000}, () => crypto.randomBytes(24).toString('hex')).join('\n');
        const packed = Report.pack(`${head}\n===== Latest game log =====\n${noise}\nLAST LINE`);
        assert.ok(packed.length <= Report.MAX_DATA, String(packed.length));
        const text = zlib.gunzipSync(Buffer.from(packed, 'base64')).toString('utf8');
        assert.ok(text.startsWith(head) && text.endsWith('LAST LINE'), 'the system and the end of the log stay');
        const small = `${head}\n===== Latest game log =====\nok`;
        assert.equal(zlib.gunzipSync(Buffer.from(Report.pack(small), 'base64')).toString('utf8'), small);
        assert.ok(Report.pack(noise).length <= Report.MAX_DATA, 'even without a log');
    }
};

(async () => {
    try {
        for (const [name, run] of Object.entries(checks)) {
            try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
        }
        console.log(`${Object.keys(checks).length} tool checks passed`);
    } finally {
        fs.rmSync(temp, {recursive: true, force: true});
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
