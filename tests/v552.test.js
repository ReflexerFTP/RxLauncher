'use strict';
// 5.5.2: окно игры открывается после загрузки, значок загрузки с секундомером
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const load = (name, context = {}) => {
    const sandbox = vm.createContext({console, path, Buffer, RxCollector: {writeLog() {}}, MESSAGES: {starter: {sec: 'с', gameReady: 'Игра готова'}, flyout: {}}, ...context});
    vm.runInContext(`${read(`web/js/${name}.js`)}\nthis.Class = ${name};`, sandbox, {filename: `${name}.js`});
    return sandbox;
};

// Запуск с поддельными панелью, окном и часами: проверяем порядок, а не вид
const starter = ({hide = true} = {}) => {
    const log = [], timers = [], removed = [];
    const button = {show: () => log.push('button'), hide: () => {}};
    const sandbox = load('RxStarter', {
        $: selector => selector === '#showGameButton' ? button : {show() {}, hide() {}, toggle: () => ({}), toggleClass() {}, find: () => ({text() {}})},
        RxConfig: {read: (key, fallback) => key === 'hideLauncherOnStart' ? hide : fallback},
        RxFlyout: {done: text => log.push(`done ${text}`), setUIStartMode() {}, changeMode: mode => log.push(mode)},
        RxUI: {disappearMainWindow: () => log.push('launcher hidden')},
        setTimeout: run => timers.push(run), fs: {rmSync: file => removed.push(file)}
    });
    return {sandbox, log, timers, removed, game: new sandbox.Class('fabric-1.21.4', 'fabric', '1.21.4')};
};

const checks = {
    'the window is held back, but never in full screen, for Horizon or when turned off'() {
        const config = {};
        const {Class} = load('RxLaunchConfigurator', {GAME_DATA: path.resolve('/Game'), RxConfig: {read: (key, fallback) => config[key] ?? fallback}});
        const gate = Class.windowGate({window: {fullscreen: false}});
        // Другое имя ядро (gate.rs) не примет
        assert.match(path.basename(gate), /^rxwindow-[0-9a-z]+\.lock$/);
        assert.ok(path.isAbsolute(gate));
        assert.notEqual(gate, Class.windowGate({}), 'two clients do not share a file');
        assert.equal(Class.windowGate({window: {fullscreen: true}}), '');
        assert.equal(Class.windowGate({horizon: true}), '');
        config.showGameWhenLoaded = false;
        assert.equal(Class.windowGate({}), '');
    },
    async 'the agent learns the file even with capes and badge off'() {
        const {Class} = load('RxCapes', {SITE_URL: 'https://rxlauncher.xyz', GAME_DATA: 'C:/Game', __dirname: 'C:/App', fs: {mkdirSync() {}, copyFileSync() {}},
            RxHttp: {isFileValid: async () => true}, RxConfig: {read: () => false}, RxAccount: {isLoggedIn: () => false}, RxAccountsManager: {getAccount: () => ({nickname: 'Steve'})}});
        const windowGate = 'C:/Игры/cache/rxwindow-1a2b.lock';
        const {customArgs} = await Class.setupLaunch({windowGate}, 'steve', {type: 'release', name: '1.20.1'});
        const option = /;window=([A-Za-z0-9_-]+)$/.exec(customArgs[0])[1];
        assert.equal(Buffer.from(option, 'base64url').toString('utf8'), windowGate);
        assert.equal((await Class.setupLaunch({}, 'steve', {type: 'release', name: '1.20.1'})).customArgs, undefined);
    },
    'the agent contains the window gate and the core listens to it'() {
        const jar = fs.readFileSync(path.join(root, 'web/assets/agents/rxcapes.jar'));
        for (const name of ['WindowGate', 'WindowTransformer']) assert.ok(jar.includes(Buffer.from(`rxiso/xyz/rxlauncher/capes/iso/${name}.class`)), name);
        const agent = read('agent/rxcapes/iso/xyz/rxlauncher/capes/iso/WindowGate.java'), core = read('src-tauri/src/gate.rs');
        for (const line of ['[RxWindow] hidden', '[RxWindow] shown']) assert.ok(agent.includes(line) && core.includes(line), line);
        const stale = Number(/STALE_MS = ([\d_]+)L/.exec(agent)[1].replaceAll('_', '')), touch = Number(/TOUCH: Duration = Duration::from_secs\((\d+)\)/.exec(core)[1]) * 1000;
        assert.ok(stale >= touch * 5, 'one late refresh must not open the window');
    },
    'the launcher stays until the game is ready'() {
        const {game, log, timers} = starter();
        game.gamePid = 7;
        game.finishLoading();
        assert.deepEqual(log, ['done Игра готова', 'launcher hidden']);
        timers[0]();
        assert.equal(log.at(-1), 'idle');
        const source = read('web/js/RxStarter.js');
        assert.equal(source.split('RxUI.disappearMainWindow()').length, 2, 'the launcher hides in one place only');
        const visible = starter({hide: false});
        visible.game.finishLoading();
        assert.deepEqual(visible.log, ['done Игра готова']);
        const crashed = starter();
        crashed.game.finished = true;
        crashed.game.finishLoading();
        assert.deepEqual(crashed.log, [], 'a game that has closed does not hide the launcher');
    },
    '«Show now» opens only the games that are still loading'() {
        const {sandbox, removed} = starter();
        sandbox.Class.running.set(1, {ready: true, config: {windowGate: 'a.lock'}});
        sandbox.Class.running.set(2, {ready: false, config: {windowGate: 'b.lock'}});
        sandbox.Class.running.set(3, {ready: false, config: {}});
        sandbox.Class.showGameNow();
        assert.deepEqual(removed, ['b.lock']);
    },
    'a setting nobody has touched works the way its switch shows it'() {
        const files = dir => fs.readdirSync(path.join(root, dir), {withFileTypes: true}).flatMap(item => item.isDirectory() ? files(`${dir}/${item.name}`) : [`${dir}/${item.name}`]);
        const all = files('web').filter(file => /\.(ejs|js)$/.test(file)).map(file => [file, read(file)]);
        const switches = new Map(all.filter(([file]) => file.startsWith('web/sections/settings/'))
            .flatMap(([, text]) => [...text.matchAll(/data-setting="(\w+)"( data-checked)?/g)].map(match => [match[1], Boolean(match[2])])));
        assert.ok(switches.size > 35);
        for (const [file, text] of all) for (const [line, key, fallback] of text.matchAll(/RxConfig\.read\("(\w+)"(?:, (true|false))?\)/g)) {
            // Без второго аргумента read() возвращает true
            if (switches.has(key)) assert.equal(fallback !== 'false', switches.get(key), `${file}: ${line}`);
        }
        const {Class} = load('RxLaunchConfigurator', {GAME_DATA: root, RxConfig: {read: (key, fallback = true) => fallback}, window: {}});
        const game = Class.gameWindow('', {availWidth: 1920, availHeight: 1040}, 1);
        assert.equal(game.fullscreen, false);
        assert.ok(Class.windowGate({window: game}), 'the window is held back out of the box');
    },
    'the stopwatch and the icon'() {
        const {Class} = load('RxFlyout', {$: () => ({})});
        assert.equal(Class.watchText(3940), '3.9 с');
        assert.equal(Class.watchText(59900), '59.9 с');
        assert.equal(Class.watchText(65400), '1:05');
        const view = read('web/views/flyout.ejs');
        assert.equal(view.split('class="rx-lattice"').length, 3, 'both for launching and for downloading');
        assert.equal(view.split('<i></i>').length - 1, 18);
        assert.ok(read('web/index.ejs').includes('./css/rx-lattice.css'));
        assert.ok(read('web/js/Rx5Pages.js').includes('"showGameWhenLoaded"') && read('web/sections/settings/game.ejs').includes('data-setting="showGameWhenLoaded" data-checked'));
    }
};

process.exitCode = 1; // пока все проверки не пройдены: зависшее ожидание не должно выглядеть успехом
(async () => {
    for (const [name, run] of Object.entries(checks)) {
        try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
    }
    console.log(`${Object.keys(checks).length} checks of 5.5.2 passed`);
    process.exitCode = 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
