'use strict';
// 5.6: игра с другом по одной ссылке, «Игрок+» за приглашённых, настройки модов с откатом
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const ru = JSON.parse(read('web/languages/ru.json')).translations;
const jq = () => new Proxy(() => {}, {get: (target, key) => key === 'length' ? 0 : key === Symbol.toPrimitive ? () => '' : () => jq(), apply: () => jq()});
const load = (names, context = {}) => {
    const sandbox = vm.createContext({fs, path, crypto, console, Buffer, setTimeout, clearTimeout, URL, Intl, fsPromises: fs.promises, $: jq, MESSAGES: ru, RxCollector: {writeLog() {}},
        document: {addEventListener() {}, body: {classList: {contains: () => false}}}, require: name => name === 'electron' ? {clipboard: {writeText: text => { sandbox.copied = text; }}} : require(name), ...context});
    for (const name of names) vm.runInContext(`${read(`web/js/${name}.js`)}\nthis.${name} = ${name};`, sandbox, {filename: `${name}.js`});
    return sandbox;
};
const plain = value => JSON.parse(JSON.stringify(value));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-v56-'));
const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(temp, file)), {recursive: true}); fs.writeFileSync(path.join(temp, file), text); };
const configs = () => load(['RxModConfigs'], {
    RxGameOptions: {writeText: (file, text) => fs.writeFileSync(file, text)},
    RxCleanup: {list: async (dir, depth) => {
        const out = [], walk = (at, prefix, level) => { let names = []; try { names = fs.readdirSync(at, {withFileTypes: true}); } catch (_) {}
            for (const entry of names) { const stat = fs.statSync(path.join(at, entry.name)); out.push({name: prefix + entry.name, kind: entry.isDirectory() ? 'dir' : 'file', size: stat.size, mtimeMs: stat.mtimeMs}); if (entry.isDirectory() && level < depth) walk(path.join(at, entry.name), `${prefix}${entry.name}\\`, level + 1); } };
        walk(dir, '', 1); return out;
    }}
}).RxModConfigs;
const values = (Class, text, name) => plain(Class.fields(text, name)).map(({section, key, kind, value}) => [section, key, kind, value]);

const TUNNEL = 'rxlauncher.xyz:25512';
// Лаунчер с одной сборкой друга; calls — запросы к серверу
const joining = ({online = true, packs = {}, accounts = {a: {type: 'local', nickname: 'Steve'}}, user = null, answers = {}, sv = TUNNEL} = {}) => {
    const log = [], config = {}, calls = [];
    const box = load(['RxShare', 'RxJoin'], {
        SITE_URL: 'https://rxlauncher.xyz', GAME_DATA: temp,
        RxConfig: {read: (key, fallback) => key in config ? config[key] : fallback, write: (key, value) => { config[key] = value; }},
        RxHttp: {json: async () => ({ok: true, code: 'RXS-ABC123', ownerNick: 'Alex', name: 'Выживание', revision: 4, payload: {g: '1.21.4', l: 'fabric', lv: '0.16.9', m: ['AANobbMI'], r: [], s: [], ...(sv ? {sv} : {})}})},
        RxMinecraftServers: {normalizeAddress: value => value},
        RxServerStatus: {get: async () => ({online})},
        RxPacks: {getPacksList: () => Object.keys(packs), getModpackManifest: id => packs[id], writeModpackManifest: (id, value) => { packs[id] = value; }},
        RxVersionsManager: {getActiveVersion: () => 'vanilla-1.21.4', parseVersionID: id => id.startsWith('pack-') ? {type: 'pack', name: id.slice(5)} : {type: 'vanilla', name: '1.21.4'}},
        RxAccount: {NICK_REGEX: /^[A-Za-z0-9_]{3,16}$/, user, isLoggedIn: () => Boolean(user), setUser: next => log.push(['group', next.group]), useProfile: nick => log.push(['profile', nick]),
            call: async (route, body) => { calls.push([route, body]); const answer = answers[route]; if (!answer) throw Object.assign(new Error('offline'), {code: 'offline'}); return answer(body); }},
        RxAccountsManager: {getAccounts: () => accounts}, RxAccountsUI: {reloadAccountSelect() {}}, RxPrivacy: {isParanoid: () => false}, RxFriendsUI: {openAccount: mode => log.push(['account', mode])},
        RxStarter: {runningList: () => []}, RxModals: {switchModal: async () => {}}, RxToasts: {create: title => log.push(['toast', title])}, RxTogetherUI: {loaderLabel: loader => loader, t: key => key, errorText: () => 'err'},
        RxTunnel: {state: {state: 'open', address: TUNNEL}, errorText: error => error.code, t: key => key},
        RxDialog: {escape: String, confirm: async options => { log.push(['confirm', options.confirmText]); return true; }, prompt: async () => 'New_1'},
        RxFlyout: {quickPlay: async options => { log.push(['play', options.versionId, options.server]); return true; }}
    });
    box.RxShare.installLivePack = async data => { log.push(['install', data.syncCode]); return {id: 'from-friend'}; };
    return {...box, box, log, config, calls};
};

const checks = {
    async 'a link installs the pack and joins the world'() {
        const first = joining();
        assert.equal(await first.RxJoin.handleLink('join/rxs-abc123/Alex'), true);
        assert.deepEqual(plain(first.log), [['confirm', ru.join.installEnter], ['toast', ru.join.installing], ['install', 'RXS-ABC123'], ['play', 'pack-from-friend', TUNNEL]]);
        // Сборка уже стоит: второй раз не ставим
        const again = joining({packs: {mine: {syncPack: {code: 'RXS-ABC123', role: 'client'}}}});
        await again.RxJoin.accept('RXS-ABC123');
        assert.deepEqual(plain(again.log), [['confirm', ru.join.enter], ['play', 'pack-mine', TUNNEL]]);
    },
    async 'a closed world is not joined'() {
        for (const options of [{online: false}, {sv: ''}]) {
            const {RxJoin, log} = joining(options);
            await RxJoin.accept('RXS-ABC123');
            assert.deepEqual(plain(log.at(-1)), ['play', 'pack-from-friend', '']);
            assert.equal(log[0][1], ru.join.installPlay);
        }
    },
    async 'a player without a nickname is asked for one'() {
        const {RxJoin, log} = joining({accounts: {}});
        await RxJoin.accept('RXS-ABC123');
        assert.ok(log.some(item => item[0] === 'profile' && item[1] === 'New_1'));
        assert.equal(log.at(-1)[0], 'play');
    },
    async 'a deleted invitation is not called a lost connection'() {
        const {RxJoin, RxShare, log, box} = joining();
        box.RxHttp.json = async () => { throw Object.assign(new Error('HTTP 404'), {status: 404}); };
        await assert.rejects(RxShare.fetchLivePack('RXS-ABC123'), /badCode/);
        assert.equal(await RxJoin.accept('RXS-ABC123'), false);
        assert.deepEqual(plain(log), [['toast', ru.join.openFailed]]);
    },
    async 'broken links are ignored'() {
        const {RxJoin, log} = joining();
        for (const bad of ['join/RX1-ABCDEF', 'join/RXS-ABC123/a b', 'join/RXS-ABC123/x/y', 'invite/', 'invite/<b>', 'join/']) assert.equal(await RxJoin.handleLink(bad), false, bad);
        assert.deepEqual(log, []);
    },
    async 'an address of a closed world is forgotten'() {
        const manifest = {source: {server: TUNNEL}, syncPack: {code: 'RXS-ABC123', role: 'client', revision: 4}};
        const {RxShare} = joining({packs: {mine: manifest}, sv: ''});
        assert.equal((await RxShare.syncPackInstance('mine')).server, '');
        assert.equal(manifest.source.server, '');
        // Обычный сервер из приглашения остаётся
        manifest.source.server = 'mc.example.org';
        assert.equal((await RxShare.syncPackInstance('mine')).server, 'mc.example.org');
        assert.deepEqual(['rxlauncher.xyz:25510', 'rxlauncher.xyz:25599', 'rxlauncher.xyz:25500', 'rxlauncher.xyz:255100', 'evil.xyz:25512'].map(RxShare.isTunnel), [true, true, false, false, false]);
    },
    async 'one pack keeps one link, and closing the world clears its address'() {
        const user = {id: 'u1', nick: 'Host', created: 1};
        const answers = {'syncpack/publish': body => ({code: body.code || 'RXS-NEW001', revision: 1, ownerNick: 'Host', name: body.name})};
        const {RxJoin, RxShare, calls, config} = joining({user, answers});
        RxShare.describe = () => ({name: 'Minecraft 1.21.4', game: '1.21.4', loader: 'vanilla', root: temp});
        RxShare.collect = async () => ({m: [], r: [], s: [], unknown: []});
        await RxJoin.publish('vanilla-1.21.4', TUNNEL);
        assert.equal(config.joinCodes['vanilla-1.21.4'].code, 'RXS-NEW001');
        await RxJoin.publish('vanilla-1.21.4', TUNNEL);
        assert.deepEqual(calls.map(([, body]) => [body.code, body.payload.sv]), [['', TUNNEL], ['RXS-NEW001', TUNNEL]]);
        assert.equal(await RxShare.closeLiveWorld(), true);
        assert.equal(calls.at(-1)[1].payload.sv, undefined);
        assert.equal(RxJoin.link('RXS-NEW001'), 'https://rxlauncher.xyz/j/?c=RXS-NEW001&by=Host');
        assert.equal(RxJoin.link(), 'https://rxlauncher.xyz/j/?by=Host');
    },
    async 'a pack received from a friend stays linked to them'() {
        const user = {id: 'u1', nick: 'Host', created: 1}, packs = {mine: {displayName: 'P', baseVersion: {number: '1.21.4', type: 'vanilla'}, syncPack: {code: 'RXS-FRIEND', role: 'client'}}};
        const {RxJoin, RxShare, calls} = joining({user, packs, answers: {'syncpack/publish': () => ({code: 'RXS-NEW001', revision: 1})}});
        RxShare.describe = () => ({name: 'P', game: '1.21.4', loader: 'vanilla', root: temp});
        RxShare.collect = async () => ({m: [], r: [], s: [], unknown: []});
        await RxJoin.publish('pack-mine', TUNNEL);
        assert.equal(calls[0][1].code, '');
        assert.equal(packs.mine.syncPack.code, 'RXS-FRIEND');
    },
    async 'the inviter is counted for new players only'() {
        const info = {rules: {inviterDays: 7, friendDays: 3, needSeconds: 3600, perMonth: 4}, rewarded: 0, waiting: [], invitedBy: {nick: 'Alex', seconds: 0, done: false}, group: 'player', plusUntil: 0};
        const old = joining({user: {id: 'u1', nick: 'Old', created: Date.now() - 30 * 86400e3}});
        assert.equal(old.RxJoin.rememberInviter('Alex'), false);
        const fresh = joining({user: {id: 'u2', nick: 'New', created: Date.now()}, answers: {'referral/claim': () => info}});
        assert.equal(fresh.RxJoin.rememberInviter('New'), false, 'no reward for inviting yourself');
        assert.equal(fresh.RxJoin.rememberInviter('Alex'), true);
        await new Promise(resolve => setTimeout(resolve, 5));
        assert.deepEqual(plain(fresh.calls), [['referral/claim', {by: 'Alex'}]]);
        assert.equal(fresh.config.invitedBy, null);
        // Нет связи — приглашение ждёт, отказ сервера — забываем
        const offline = joining({user: {id: 'u3', nick: 'New', created: Date.now()}});
        offline.config.invitedBy = {nick: 'Alex', at: Date.now()};
        await offline.RxJoin.claim();
        assert.ok(offline.config.invitedBy);
        const refused = joining({user: {id: 'u3', nick: 'New', created: Date.now()}, answers: {'referral/claim': () => { throw Object.assign(new Error(), {code: 'referralSameIp'}); }}});
        refused.config.invitedBy = {nick: 'Alex', at: Date.now()};
        await refused.RxJoin.claim();
        assert.equal(refused.config.invitedBy, null);
    },
    'a reward is announced once'() {
        const {RxJoin, log} = joining({user: {id: 'u1', nick: 'Host', created: 1, group: 'player'}});
        const info = rewarded => ({rules: {inviterDays: 7, friendDays: 3, needSeconds: 3600, perMonth: 4}, rewarded, waiting: [], invitedBy: null, group: rewarded ? 'player_plus' : 'player', plusUntil: 0});
        [0, 1, 1].forEach(count => RxJoin.apply(info(count)));
        assert.deepEqual(plain(log.filter(item => item[0] === 'toast')), [['toast', ru.join.rewardTitle.replace('{0}', '7')]]);
        assert.ok(log.some(item => item[0] === 'group' && item[1] === 'player_plus'));
    },
    async 'the agent joins a friend world without a licence'() {
        const box = load(['RxShare', 'RxCapes'], {__dirname: 'C:/app', GAME_DATA: 'C:/g', SITE_URL: 'https://rxlauncher.xyz', RxHttp: {isFileValid: async () => true}, RxConfig: {read: () => false}, RxAccount: {isLoggedIn: () => false},
            RxAccountsManager: {getAccount: type => ({nickname: 'Steve', type})}});
        const option = async (type, server) => ((await box.RxCapes.setupLaunch({windowGate: 'x'}, type, null, server)).customArgs[0].match(/;join=lan/) || [''])[0];
        assert.equal(await option('local', ''), ';join=lan');
        assert.equal(await option('microsoft', 'mc.example.org'), '');
        assert.equal(await option('microsoft', TUNNEL), ';join=lan');
        const jar = fs.readFileSync(path.join(root, 'web/assets/agents/rxcapes.jar'));
        assert.ok(jar.includes(Buffer.from('rxiso/xyz/rxlauncher/capes/iso/JoinTransformer.class')));
        assert.equal(crypto.createHash('sha256').update(jar).digest('hex'), box.RxCapes.AGENT.sha256);
    },
    'settings are found in every format'() {
        const Class = configs();
        assert.deepEqual(values(Class, '# Zoom\n[camera]\n  enabled = true # on\n  speed = 1.5\n  name = "a # b"\n  list = ["x", "y"]\n  text = """\nkey = 1\n"""\n', 'config/a.toml'),
            [['camera', 'enabled', 'bool', true], ['camera', 'speed', 'number', '1.5'], ['camera', 'name', 'text', 'a # b']]);
        assert.deepEqual(values(Class, '{\n  // hint\n  "quality": {\n    "clouds": "FAST",\n    "fog": false\n  },\n  "ids": [\n    {\n      "a": 1\n    }\n  ],\n  "max": -3\n}', 'config/b.json'),
            [['quality', 'clouds', 'text', 'FAST'], ['quality', 'fog', 'bool', false], ['', 'max', 'number', '-3']]);
        assert.deepEqual(values(Class, 'general {\n    # On\n    B:"show map"=true\n    S:list <\n        x\n    >\n}\n', 'config/c.cfg'), [['general', 'show map', 'bool', true]]);
        assert.deepEqual(values(Class, 'a:\n  b: 1\n  c:\n    d: text here\ne: no\n', 'config/d.yml'), [['a', 'b', 'number', '1'], ['a › c', 'd', 'text', 'text here'], ['', 'e', 'text', 'no']]);
        assert.deepEqual(values(Class, 'fov:0.5\nresourcePacks:["vanilla"]\nlang:ru_ru\n', 'options.txt'), [['', 'fov', 'number', '0.5'], ['', 'lang', 'text', 'ru_ru']]);
        assert.deepEqual(values(Class, 'empty=\nmode=fast\n', 'config/e.properties'), [['', 'empty', 'text', ''], ['', 'mode', 'text', 'fast']]);
        const choice = Class.fields('#Allowed Values: LOW, HIGH\nlevel = "LOW"\n', 'config/f.toml')[0];
        assert.deepEqual(plain([choice.kind, choice.choices]), ['choice', ['LOW', 'HIGH']]);
    },
    'changing one value keeps the rest of the file'() {
        const Class = configs();
        const text = '# note\nenabled = true # why\nname = "a"\n';
        const [enabled, name] = Class.fields(text, 'config/a.toml');
        assert.equal(Class.replace(text, enabled, false), '# note\nenabled = false # why\nname = "a"\n');
        assert.equal(Class.replace(text, name, 'say "hi"\\'), '# note\nenabled = true # why\nname = "say \\"hi\\"\\\\"\n');
        const json = '{\n  "size": 10,\n  "on": true\n}';
        assert.equal(Class.replace(json, Class.fields(json, 'config/a.json')[0], '12'), '{\n  "size": 12,\n  "on": true\n}');
        assert.equal(Class.replace(json, Class.fields(json, 'config/a.json')[0], 'many'), null, 'a number stays a number');
    },
    'mistakes are noticed, comments are not mistakes'() {
        const Class = configs();
        for (const [name, text] of [['a.json', '{"a": 1, // c\n "b": [1,2,],\n}'], ['a.json', '{"url": "http://x"}'], ['a.toml', 'a = 1\n[x.y]\nb = [\n  "1",\n  "2"\n]\n[[z]]\nc = "x # y"\n'], ['a.toml', 't = """\nany text [\n"""\nq = \'c:\\x\'\n'], ['a.txt', '{{{'], ['a.json', '']]) {
            assert.equal(Class.problem(text, `config/${name}`), null, text);
        }
        assert.equal(Class.problem('{\n "a": 1\n "b": 2\n}', 'config/a.json'), 3);
        assert.equal(Class.problem('a = 1\nb = "x\n', 'config/a.toml'), 2);
        assert.equal(Class.problem('a = 1\njust words\n', 'config/a.toml'), 2);
    },
    async 'every save can be rolled back'() {
        const Class = configs(), name = 'config/mod/a.toml';
        write(name, 'v = 0\r\n');
        for (let step = 1; step <= 25; step++) Class.write(temp, name, `v = ${step}\r\n`);
        const versions = Class.versions(temp, name);
        assert.equal(versions.length, Class.KEEP);
        assert.equal(fs.readFileSync(versions.at(-1).file, 'utf8'), 'v = 0\r\n', 'the original file is never dropped');
        assert.equal(fs.readFileSync(versions[0].file, 'utf8'), 'v = 24\r\n');
        // Откат сам попадает в историю: вернуться можно и обратно
        Class.write(temp, name, fs.readFileSync(versions.at(-1).file, 'utf8'));
        assert.equal(Class.read(temp, name), 'v = 0\r\n');
        assert.equal(fs.readFileSync(Class.versions(temp, name)[0].file, 'utf8'), 'v = 25\r\n');
        Class.reset(temp, name);
        assert.equal(fs.existsSync(path.join(temp, name)), false);
        write('config/b.json', '{}');
        write('config/pic.png', 'x');
        write('config/big.txt', 'x'.repeat(Class.MAX_SIZE + 1));
        assert.deepEqual(plain(await Class.list(temp)).map(({name, missing, edited}) => [name, Boolean(missing), edited]), [['config/b.json', false, false], [name, true, true]]);
    },
    'only settings of the pack can be touched'() {
        const Class = configs();
        for (const bad of ['../x.txt', 'config/../../x.json', 'mods/a.jar', 'config/a.exe', 'config//a.json', 'C:/x.txt', 'config/a.json:x.txt', 'launcher.json']) assert.throws(() => Class.resolve(temp, bad), /badPath/, bad);
        write('config/bin.txt', Buffer.from([0xff, 0xfe, 0x41, 0x00]));
        assert.throws(() => Class.read(temp, 'config/bin.txt'), /binary/);
        write('config/cp.txt', Buffer.from([0xcf, 0xf0, 0xe8]));
        assert.throws(() => Class.read(temp, 'config/cp.txt'), /binary/, 'another encoding would be damaged');
    },
    'the difference shows only changed lines'() {
        const Class = configs();
        assert.deepEqual(plain(Class.diff('a\nb\nc\nd', 'a\nx\nc\ny\nd')), [{type: '-', text: 'b'}, {type: '+', text: 'x'}, {type: '+', text: 'y'}]);
        assert.deepEqual(plain(Class.diff('a\r\nb', 'a\nb')), []);
    }
};

(async () => {
    let failed = 0;
    for (const [name, check] of Object.entries(checks)) {
        try { await check(); console.log(`ok   ${name}`); } catch (error) { failed++; console.error(`FAIL ${name}\n${error.stack}`); }
    }
    fs.rmSync(temp, {recursive: true, force: true});
    console.log(failed ? `${failed} checks failed` : 'v5.6 checks passed');
    process.exitCode = failed ? 1 : 0;
})();
