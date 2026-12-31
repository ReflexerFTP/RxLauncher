'use strict';
// Общие настройки игры: форматы до и после 1.13, новая сборка, скачанная сборка, запоминание только изменённого
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../gameOptions');
const lowEnd = require('../lowEndOptions');

// ---------- клавиши ----------
for (const [number, name] of [[17, 'key.keyboard.w'], [30, 'key.keyboard.a'], [44, 'key.keyboard.z'], [2, 'key.keyboard.1'], [11, 'key.keyboard.0'],
    [57, 'key.keyboard.space'], [42, 'key.keyboard.left.shift'], [59, 'key.keyboard.f1'], [68, 'key.keyboard.f10'], [87, 'key.keyboard.f11'],
    [0, 'key.keyboard.unknown'], [-100, 'key.mouse.left'], [-99, 'key.mouse.right'], [-98, 'key.mouse.middle'], [-97, 'key.mouse.4']]) {
    assert.equal(core.keyName(number), name);
    assert.equal(core.keyNumber(name), number);
}
assert.equal(core.keyName(999), null);
assert.equal(core.keyNumber('key.keyboard.world.1'), null);
assert.equal(core.keyNumber('key.mouse.x'), null);

// ---------- разбор ----------
const modern = ['version:4189', 'renderDistance:16', 'mouseSensitivity:0.31', 'mainHand:"left"', 'lang:ru_ru', 'soundCategory_music:0.0', 'soundDevice:""',
    'key_key.forward:key.keyboard.w', 'key_key.sprint:key.keyboard.r', 'key_key.swapOffhand:key.mouse.4', 'key_key.jei.book:key.keyboard.a:CONTROL',
    'resourcePacks:["vanilla"]', 'lastServer:secret.example.net'].join('\r\n');
const common = core.collect(modern);
assert.equal(common.version, 4189);
assert.deepEqual(Object.keys(common.options).sort(), ['key_key.forward', 'key_key.sprint', 'key_key.swapOffhand', 'lang', 'mainHand', 'mouseSensitivity',
    'soundCategory_music', 'soundDevice'].sort(), 'no graphics, packs, last server or Forge combinations');
assert.equal(common.options.mainHand, 'left');
const legacy = core.collect('version:1343\nkey_key.forward:17\nkey_key.attack:-100\nkey_key.swapHands:33\nlang:ru_RU\nkey_key.odd:999');
assert.equal(legacy.version, 1519, 'names of keys exist since 1.13');
assert.deepEqual(legacy.options, {'key_key.forward': 'key.keyboard.w', 'key_key.attack': 'key.mouse.left', 'key_key.swapOffhand': 'key.keyboard.f', lang: 'ru_ru'});

// ---------- новая сборка ----------
const fresh = core.apply(null, common, {mcVersion: '1.21.4'});
assert.match(fresh.text, /^version:4189\n/, 'without the version the game reads key names as numbers');
assert.match(fresh.text, /^key_key\.swapOffhand:key\.mouse\.4$/m);
assert.ok(!fresh.text.includes('swapHands'));
const old = core.apply(null, common, {mcVersion: '1.12.2'});
assert.ok(!old.text.includes('version:'));
assert.match(old.text, /^key_key\.forward:17$/m);
assert.match(old.text, /^key_key\.swapHands:-97$/m);
assert.match(old.text, /^lang:ru_ru$/m);
assert.match(core.apply(null, common, {mcVersion: '1.8.9'}).text, /^lang:ru_RU$/m, 'before 1.11 the region is upper case');
assert.match(core.apply(null, legacy, {mcVersion: '26.1'}).text, /^version:1519\n[\s\S]*key_key\.forward:key\.keyboard\.w/);
// Туда и обратно ничего не теряется
assert.deepEqual(core.collect(old.text).options['key_key.sprint'], common.options['key_key.sprint']);

// ---------- уже существующий файл ----------
const pack = 'version:4189\r\nrenderDistance:6\r\nmouseSensitivity:0.5\r\nmainHand:"left"\r\nkey_key.sprint:key.keyboard.v\r\n';
const soft = core.apply(pack, common, {mcVersion: '1.21.4', keys: false});
assert.match(soft.text, /^mouseSensitivity:0\.31\r$/m);
assert.match(soft.text, /^key_key\.sprint:key\.keyboard\.v\r$/m, 'keys of a downloaded pack stay');
assert.match(soft.text, /^renderDistance:6\r$/m);
assert.ok(!soft.changed.includes('mainHand'), 'quotes are not a change');
assert.match(core.apply(pack, common, {mcVersion: '1.21.4'}).text, /^key_key\.sprint:key\.keyboard\.r\r$/m);
assert.deepEqual(core.apply(soft.text, common, {mcVersion: '1.21.4', keys: false}).changed, [], 'the second time nothing changes');

// ---------- запоминается только изменённое ----------
assert.deepEqual(core.changes({a: '1', b: '2'}, {a: '1', b: '3', c: '4', d: '5'}, {a: '9', c: '8'}), {b: '3', d: '5'},
    'old values of this instance and defaults of new mods do not replace common ones');

// ---------- в лаунчере ----------
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-options-'));
try {
    const config = {};
    const context = vm.createContext({
        console, Date, JSON, Math, Object, Boolean, fs, path, crypto, setTimeout,
        require: name => name === '../gameOptions' ? core : require(name),
        USERDATA_PATH: path.join(temp, 'data'), GAME_DATA: path.join(temp, 'game'),
        $: () => ({length: 0}),
        RxConfig: {read: (key, fallback) => config[key] ?? fallback},
        RxCollector: {writeLog: () => {}},
        RxPacks: {getPacksList: () => fs.readdirSync(path.join(temp, 'game', 'modpacks')), getModpackManifest: id => ({displayName: `Pack ${id}`})}
    });
    vm.runInContext(`${fs.readFileSync(path.join(__dirname, '../web/js/RxGameOptions.js'), 'utf8')}\nthis.O = RxGameOptions;`, context);
    const {O} = context;
    const dir = name => path.join(temp, 'game', 'modpacks', name);
    const options = name => fs.readFileSync(path.join(dir(name), 'options.txt'), 'utf8');
    const played = (name, text) => {
        fs.mkdirSync(path.join(dir(name), 'logs'), {recursive: true});
        fs.writeFileSync(path.join(dir(name), 'logs', 'latest.log'), '');
        if (text) fs.writeFileSync(path.join(dir(name), 'options.txt'), text);
    };
    fs.mkdirSync(context.USERDATA_PATH, {recursive: true});
    played('first', modern);

    // Первая новая сборка берёт настройки из той, где их меняли последней
    let before = O.beforeLaunch(dir('second'), '1.21.4');
    assert.match(options('second'), /^mouseSensitivity:0\.31$/m);
    assert.equal(O.read().source, 'Pack first');
    // Режим слабого ПК дописывает графику в такой файл
    assert.ok(lowEnd.applyToGameDirectory(dir('second')).includes('new'));
    assert.match(options('second'), /^renderDistance:8$/m);
    assert.match(options('second'), /^version:4189$/m);
    assert.deepEqual(lowEnd.applyToGameDirectory(dir('second')), []);

    // В игре поменяли чувствительность — она запомнилась
    played('second', options('second').replace('mouseSensitivity:0.31', 'mouseSensitivity:0.4'));
    assert.equal(O.afterGame(dir('second'), before), true);
    assert.equal(O.read().options.mouseSensitivity, '0.4');
    assert.equal(O.afterGame(dir('second'), O.beforeLaunch(dir('second'), '1.21.4')), false);

    // Старая сборка со своими значениями: ни она не меняется, ни общие настройки
    before = O.beforeLaunch(dir('first'), '1.21.4');
    assert.match(options('first'), /^mouseSensitivity:0\.31\r$/m);
    assert.equal(O.afterGame(dir('first'), before), false);
    assert.equal(O.read().options.mouseSensitivity, '0.4');
    // …пока не включено «Менять и в старых сборках»; прежний файл остаётся рядом
    config.commonGameOptionsEverywhere = true;
    O.beforeLaunch(dir('first'), '1.21.4');
    assert.match(options('first'), /^mouseSensitivity:0\.4\r$/m);
    assert.equal(fs.readFileSync(path.join(dir('first'), 'options.txt.rx-old'), 'utf8'), modern);
    config.commonGameOptionsEverywhere = false;

    // Скачанная сборка со своим options.txt, в которую ещё не играли
    fs.mkdirSync(dir('third'));
    fs.writeFileSync(path.join(dir('third'), 'options.txt'), pack);
    O.beforeLaunch(dir('third'), '1.21.4');
    assert.match(options('third'), /^mouseSensitivity:0\.4\r$/m);
    assert.match(options('third'), /^key_key\.sprint:key\.keyboard\.v\r$/m);

    // Выключено — ничего не трогаем
    config.commonGameOptions = false;
    assert.equal(O.beforeLaunch(dir('fourth'), '1.21.4'), null);
    assert.equal(fs.existsSync(dir('fourth')), false);
    assert.equal(O.afterGame(dir('second'), {}), false);
} finally {
    fs.rmSync(temp, {recursive: true, force: true});
}

// Запуск: общие настройки пишутся раньше режима слабого ПК
const starter = fs.readFileSync(path.join(__dirname, '../web/js/RxStarter.js'), 'utf8');
assert.ok(starter.indexOf('RxGameOptions.beforeLaunch(') > 0 && starter.indexOf('RxGameOptions.beforeLaunch(') < starter.indexOf('applyToGameDirectory('));
assert.match(starter, /RxGameOptions\.afterGame\(gameDirectory, this\.optionsBefore\)/);
console.log('Shared game options tests passed');
