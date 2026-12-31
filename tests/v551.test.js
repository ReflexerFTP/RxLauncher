'use strict';
// 5.5.1: файлы CurseForge с ключом или с Modrinth, вход Ely.by во время знакомства, окно со ссылками после обновления
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const MESSAGES = JSON.parse(read('web/languages/ru.json')).translations;
const load = (name, context = {}) => {
    const sandbox = vm.createContext({console, URL, setTimeout, clearTimeout, setInterval, clearInterval, MESSAGES, RxCollector: {writeLog() {}}, ...context});
    vm.runInContext(`${read(`web/js/${name}.js`)}\nthis.Class = ${name};`, sandbox, {filename: `${name}.js`});
    return sandbox.Class;
};
const plain = value => JSON.parse(JSON.stringify(value));
const sha = letter => letter.repeat(40);
const edge = name => `https://edge.forgecdn.net/files/1/2/${name}.jar`;
const modrinth = name => `https://cdn.modrinth.com/data/${name}.jar`;

const curseforge = ({key = false, known = {}, fail = false} = {}) => {
    const requests = [];
    const Class = load('RxCurseForge', {
        ipcRenderer: {invoke: async channel => { assert.equal(channel, 'curseforge-key-status'); return {configured: key}; }},
        RxHttp: {json: async (url, options) => {
            requests.push({url, count: options.body.hashes.length});
            if (fail) throw new Error('offline');
            return Object.fromEntries(options.body.hashes.filter(hash => known[hash]).map(hash => [hash, {files: [{url: known[hash], hashes: {sha1: hash}}]}]));
        }}
    });
    return {Class, requests};
};

// Окно со ссылками на поддельных часах: каждая секунда и ожидание проходят сразу по команде теста
const community = ({config = {}, version = '5.5.1', free = true} = {}) => {
    const opened = [], shown = [], ticks = [], state = {free, waits: 0};
    const RxDialog = {current: null, open: options => new Promise(resolve => {
        shown.push(options);
        RxDialog.label = options.buttons[0].text;
        RxDialog.current = {
            root: {find: () => ({text: value => { RxDialog.label = value; }})},
            finish: value => { RxDialog.current = null; resolve({button: value === null ? null : 'choice', value}); }
        };
    })};
    const Class = load('RxCommunity', {
        LAUNCHER_VERSION: version, RxDialog, openExternal: url => opened.push(url), document: {get hidden() { return !state.free; }, body: {classList: {contains: () => false}}},
        RxModals: {shownOverlays: () => []}, Rx5: {Onboarding: {DONE_KEY: 'onboarding5'}},
        RxConfig: {read: (key, fallback) => config[key] ?? fallback, write: (key, value) => { config[key] = value; }},
        setTimeout: done => { state.waits++; setImmediate(done); }, setInterval: tick => { ticks.push(tick); return 1; }, clearInterval: () => { ticks.length = 0; }
    });
    return {Class, config, opened, shown, ticks, state, RxDialog, until: async ready => { while (!ready()) await new Promise(resolve => setImmediate(resolve)); }};
};

const checks = {
    async 'without a key the same files come from Modrinth'() {
        const {Class, requests} = curseforge({known: {[sha('a')]: modrinth('a')}});
        const items = [{url: edge('a'), hashes: {sha1: sha('A')}, size: 5}, {url: 'https://dist.modpacks.ch/c.cfg', hashes: {sha1: sha('c')}}];
        const result = plain(await Class.withSources(items));
        assert.deepEqual(result[0].urls, [modrinth('a')], 'the address that needs a key is not tried');
        assert.equal(result[0].size, 5);
        assert.deepEqual(result[1], items[1]);
        assert.deepEqual(requests, [{url: 'https://api.modrinth.com/v2/version_files', count: 1}]);
    },
    async 'files that exist only on CurseForge ask for a key before the download'() {
        const {Class} = curseforge({known: {[sha('a')]: modrinth('a')}});
        const items = ['a', 'b', 'c'].map(name => ({url: edge(name), hashes: {sha1: sha(name)}}));
        await assert.rejects(Class.withSources(items), error => error.code === 'curseforge_key' && error.count === 2);
        await assert.rejects(Class.withSources([{url: edge('x')}]), error => error.count === 1, 'no hash — nothing to look up');
    },
    async 'with a key CurseForge goes first and Modrinth is the spare'() {
        const items = ['a', 'b'].map(name => ({url: edge(name), hashes: {sha1: sha(name)}}));
        const online = plain(await curseforge({key: true, known: {[sha('a')]: modrinth('a')}}).Class.withSources(items));
        assert.deepEqual(online[0].urls, [edge('a'), modrinth('a')]);
        assert.equal(online[1].urls, undefined);
        assert.deepEqual(plain(await curseforge({key: true, fail: true}).Class.withSources(items)), items, 'Modrinth is down — the key is enough');
        await assert.rejects(curseforge({fail: true}).Class.withSources(items), /offline/, 'a network failure is not called a missing key');
    },
    async 'packs without CurseForge files ask nobody, big ones ask in parts'() {
        const other = curseforge();
        const items = [{url: 'https://cdn.modrinth.com/a.jar'}, {url: 'https://edge.forgecdn.net.example.com/b.jar'}, {}];
        assert.equal(await other.Class.withSources(items), items);
        assert.equal(other.requests.length, 0);
        const many = curseforge({key: true});
        await many.Class.withSources(Array.from({length: 1200}, (_, index) => ({url: edge(index), hashes: {sha1: index.toString(16).padStart(40, '0')}})));
        assert.deepEqual(many.requests.map(request => request.count), [500, 500, 200]);
    },
    async 'an answer with a foreign address is ignored'() {
        const {Class} = curseforge({known: {[sha('a')]: 'https://example.com/a.jar'}});
        await assert.rejects(Class.withSources([{url: edge('a'), hashes: {sha1: sha('a')}}]), error => error.code === 'curseforge_key');
    },
    'both ways of downloading a pack use the check'() {
        assert.match(read('web/js/RxPacks.js'), /const missing = await RxCurseForge\.withSources\(files\);/);
        const create = read('web/js/RxPlatforms.js').split('static createPack = ')[1];
        assert.ok(create.indexOf('RxCurseForge.withSources') < create.indexOf('fs.mkdirSync'), 'the check goes before the pack folder appears');
        assert.match(read('src-tauri/src/http.rs'), /let key = cdn_key\(app, &args\);\n\s+let response = send\(&args, None, false, key\.as_deref\(\)/);
    },
    'the Ely.by window lies above the welcome screen'() {
        const onboarding = Number(/\.rx5-onb \{[^}]*z-index: (\d+)/.exec(read('web/css/rx5.css'))[1]);
        const css = read('web/css/rx5-pages.css');
        const layer = selector => {
            const rule = css.split('\n').find(line => line.startsWith(`html body.rx5-onboarding > ${selector} {`));
            assert.match(rule, /-webkit-app-region: no-drag/, 'the welcome screen moves the window, the fields must not');
            return Number(/z-index: (\d+)/.exec(rule)[1]);
        };
        assert.ok(onboarding < layer('.modal-overlay') && layer('.modal-overlay') < layer('.modal.overlay.centered'));
    },
    async 'the window with links closes by itself in five seconds and never returns'() {
        const test = community({config: {onboarding5: true}});
        const done = test.Class.afterUpdate();
        await test.until(() => test.ticks.length);
        assert.equal(test.shown[0].title, MESSAGES.community.title);
        assert.deepEqual(plain(test.shown[0].choices).map(choice => choice.title), ['Discord', 'Telegram', 'GitHub']);
        assert.equal(test.RxDialog.label, 'Закрыть (5)');
        for (let second = 1; second < 5; second++) test.ticks[0]();
        assert.ok(test.RxDialog.current && test.RxDialog.label === 'Закрыть (1)');
        test.ticks[0]();
        assert.equal(await done, true);
        assert.equal(test.RxDialog.current, null);
        assert.equal(test.ticks.length, 0, 'the timer is stopped');
        assert.deepEqual(test.opened, []);
        assert.deepEqual(test.config, {onboarding5: true, lastRunVersion: '5.5.1', communityShown: true});
        for (const version of ['5.5.1', '5.6.0']) assert.equal(await community({config: test.config, version}).Class.afterUpdate(), false);
    },
    async 'a button opens its link'() {
        for (const [id, url] of [['discord', 'https://discord.gg/eDF6cUmAfN'], ['telegram', 'https://t.me/rxlauncher'], ['github', 'https://github.com/ReflexerFTP/RxLauncher']]) {
            const test = community();
            const done = test.Class.show();
            test.RxDialog.current.finish(id);
            await done;
            assert.deepEqual(test.opened, [url]);
            assert.match(read(`web/assets/community/${id}.svg`), /^<svg [^>]*viewBox/);
        }
    },
    async 'only an update brings the window, and it waits for a free screen'() {
        const fresh = community();
        assert.equal(await fresh.Class.afterUpdate(), false, 'the first launch ever is not an update');
        assert.equal(fresh.config.lastRunVersion, '5.5.1');
        const later = community({config: fresh.config, version: '5.6.0', free: false});
        const done = later.Class.afterUpdate();
        await later.until(() => later.state.waits > 3);
        assert.equal(later.shown.length, 0, 'the launcher is hidden in the tray');
        assert.notEqual(later.config.communityShown, true);
        later.state.free = true;
        await later.until(() => later.RxDialog.current);
        later.RxDialog.current.finish(null);
        assert.equal(await done, true);
    }
};

process.exitCode = 1; // пока все проверки не пройдены: зависшее ожидание не должно выглядеть успехом
(async () => {
    for (const [name, run] of Object.entries(checks)) {
        try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
    }
    console.log(`${Object.keys(checks).length} checks of 5.5.1 passed`);
    process.exitCode = 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
