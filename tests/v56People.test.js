'use strict';
// 5.6: серверы как на сайте, своя картинка среди картинок, новый профиль и карточка игрока
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const plain = value => JSON.parse(JSON.stringify(value));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-srv-'));
const ICON = `data:image/png;base64,${'A'.repeat(40)}`;
const SITE = {ok: true, updated: 1, servers: [
    {id: 'a', name: 'Small', address: 'play.small.ru', category: 'grief', version: '1.21.4', status: {online: true, players: {online: 10, max: 50}, version: 'Paper', motd: '§aПривет   всем\n  вторая §lстрока\nтретья', favicon: ICON}},
    {id: 'b', name: 'Big', address: 'MC.Big.su', category: 'anarchy', version: '1.21.4', status: {online: true, players: {online: 7000, max: 2026}, favicon: 'https://evil.example/x.png'}},
    {id: 'c', name: 'Down', address: 'down.ru', category: 'new-mode', status: {online: false}},
    {id: 'd', name: 'Again', address: 'mc.big.su', category: 'grief'},
    {id: 'e', name: 'Bad', address: 'https://evil.example/"><img>', category: 'grief'},
    {id: 'rec-1', name: 'Star', address: 'star.ru', category: 'boxpvp', featured: true, status: {online: true, players: {online: 1, max: 5}}}]};

const load = (answer) => {
    const config = {}, calls = [];
    const sandbox = vm.createContext({
        console, path, fs, fsPromises: fs.promises, URL, Buffer, USERDATA_PATH: dir, GAME_DATA: dir, SITE_URL: 'https://rxlauncher.xyz', $: () => {}, setInterval: () => 0,
        navigator: {onLine: true}, document: {}, require, MESSAGES: {servers: {cats: {grief: 'Гриф'}, of: 'из {n}'}},
        RxConfig: {read: (key, fallback) => config[key] ?? fallback, write: (key, value) => { config[key] = value; }}, RxCollector: {writeLog() {}},
        RxHttp: {json: async url => { calls.push(url); return answer(); }}, RxPatchNotes: {locale: () => 'ru'}, RxUtils: {intl: (kind, locale) => new Intl[kind](locale)},
        ipcRenderer: {invoke: async () => { throw new Error('no server may be contacted'); }}
    });
    vm.runInContext(`${read('web/js/RxMinecraftServers.js')}\n${read('web/js/RxServerStatus.js')}\nObject.assign(this, {RxMinecraftServers, RxServerCatalog, RxServersUI});`, sandbox);
    sandbox.RxServersUI.gameServers = () => [];
    return Object.assign(sandbox, {calls});
};

const checks = {
    async 'the catalog is the list of the site, cleaned up'() {
        const {RxServerCatalog, calls} = load(() => SITE);
        await Promise.all([RxServerCatalog.load(), RxServerCatalog.load()]);
        assert.deepEqual(calls, ['https://rxlauncher.xyz/api/servers'], 'one request for two calls');
        const items = plain(RxServerCatalog.items);
        assert.deepEqual(items.map(item => item.ip), ['play.small.ru', 'mc.big.su', 'down.ru', 'star.ru']);
        assert.equal(items[0].status.motd, 'Привет всем\nвторая строка');
        assert.equal(items[0].status.icon, ICON);
        assert.equal(items[1].status.icon, '', 'pictures from other sites are not loaded');
        assert.equal(items[2].category, 'other');
    },
    async 'sorting, search and own servers'() {
        const {RxServerCatalog, RxServersUI, RxMinecraftServers} = load(() => SITE);
        await RxServerCatalog.load();
        RxMinecraftServers.add({name: 'Друзья', ip: 'mc.friends.ru'});
        RxMinecraftServers.add({name: 'Big', ip: 'mc.big.su'});
        const servers = RxServersUI.all(), names = view => plain(RxServersUI.visible(servers, {tab: 'all', query: '', sort: 'most', ...view}).map(item => item.name));
        assert.deepEqual(names({}), ['Друзья', 'Star', 'Big', 'Small', 'Down']);
        assert.deepEqual(names({sort: 'name'}), ['Друзья', 'Star', 'Big', 'Down', 'Small']);
        assert.deepEqual(names({tab: 'mine'}), ['Друзья', 'Big'], 'a saved catalog server is there once');
        assert.deepEqual(names({tab: 'grief'}), ['Small']);
        assert.deepEqual(names({query: 'BIG.su'}), ['Big']);
        assert.match(RxServersUI.card(servers.find(item => item.name === 'Big')), /data-srv-act="unsave"/);
        assert.match(RxServersUI.card(servers.find(item => item.name === 'Друзья')), /data-srv-act="remove"/);
    },
    async 'without the internet the addresses stay, the old online does not'() {
        const own = fs.mkdtempSync(path.join(dir, 'offline-'));
        fs.writeFileSync(path.join(own, 'servers-catalog.json'), JSON.stringify(SITE));
        const sandbox = load(() => { throw new Error('offline'); }), {RxServerCatalog} = sandbox;
        sandbox.USERDATA_PATH = own;
        await RxServerCatalog.restore();
        await RxServerCatalog.load();
        assert.equal(RxServerCatalog.items.length, 4);
        assert.ok(RxServerCatalog.items.every(item => item.status.online === null));
        assert.equal(RxServerCatalog.failed, true);
    },
    'hostile text does not become markup'() {
        const {RxServerCatalog, RxServersUI} = load(() => SITE);
        const [server] = RxServerCatalog.normalize({servers: [{name: '<img src=x onerror=1>', address: 'a.ru', version: '<b>', text: '<i>', status: {online: true, players: {online: '<s>', max: -5}, version: '<u>', motd: '<script>'}}]});
        const html = RxServersUI.card({...server, catalog: true, icon: ''});
        assert.ok(!/<(img|b>|i>|s>|u>|script)[^a-z]*(src=x|$)/i.test(html) && !html.includes('<script>') && !html.includes('<u>') && !html.includes('<img src=x'));
        assert.equal(server.status.players, 0);
    },
    'the own picture is among the pictures'() {
        const source = read('web/js/Rx5.js');
        assert.match(source, /data-rx5-bgs\]"\)\.html\(keys\.filter\(key => key !== own\)/);
        assert.match(source, /data-rx5-bgimgs\]"\)\.html\(`<div class="rx5-bgc own/);
        assert.match(source, /bgKeys = \(\) => \[[^\]]*"image:custom"\]/, 'the first start still offers it');
    },
    'the trophies in the profile'() {
        const sandbox = vm.createContext({MESSAGES: {achievements: {}, profiles: {}}, RxDialog: {escape: value => String(value).replace(/</g, '&lt;').replace(/"/g, '&quot;')}, $: () => {}, document: {}, SITE_URL: ''});
        vm.runInContext(`${read('web/js/RxAchievements.js')}\n${read('web/js/RxProfiles.js')}\nthis.Profiles = RxProfiles;`, sandbox);
        const html = sandbox.Profiles.trophies([{id: 'tester', kind: 'badge', got: true}, {id: 'age_2', kind: 'age'}, {id: 'play_100', kind: 'play'}, {id: 'play_10', kind: 'play', got: true}]);
        assert.deepEqual([...html.matchAll(/data-pf-achievement="(\w+)"/g)].map(match => match[1]), ['play_10', 'play_100', 'age_2', 'tester']);
        assert.match(html, /2 из 4/);
        assert.match(html, /width:50\.0%/);
        assert.equal(sandbox.Profiles.trophies([]), '');
    }
};

(async () => {
    try {
        for (const [name, run] of Object.entries(checks)) {
            try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
        }
        console.log(`v5.6 people and servers tests passed (${Object.keys(checks).length})`);
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
})().catch(error => { console.error(error); process.exit(1); });
