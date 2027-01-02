'use strict';
// 5.6: итоги года, смена страниц без просвечивания, приветствие, перетаскивание окна
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-year-'));
const TOKEN = 'a1b2c3d4e5f60708';

const load = (config = {}) => {
    const dir = fs.mkdtempSync(path.join(temp, 'u-'));
    const sandbox = vm.createContext({
        console, Buffer, path, fs, crypto, USERDATA_PATH: dir,
        setInterval: () => 1, clearInterval() {}, setTimeout: run => { if (run.length || String(run).includes('resolve')) run(); return 1; }, clearTimeout() {},
        RxConfig: {read: (key, fallback) => config[key] ?? fallback, write: (key, value) => { config[key] = value; }},
        RxCollector: {writeLog(line) { if (/failed/i.test(line)) throw new Error(line); }},
        RxPacks: {getPackInfo: id => id === 'atmo' ? {displayName: 'Атмосфера', baseVersion: {number: '1.21.4', type: 'fabric'}} : null},
        MESSAGES: {year: {}}
    });
    vm.runInContext(`${read('web/js/RxPlayStats.js')}\n${read('web/js/RxYear.js')}\nthis.Stats = RxPlayStats; this.Year = RxYear;`, sandbox);
    return Object.assign(sandbox, {dir, config});
};
const play = (ctx, versionId = 'pack-atmo') => ctx.Stats.onGameLaunch({versionId, nickname: 'Me_1', gameDirectory: ctx.dir, agentToken: TOKEN});
const agent = (ctx, line) => ctx.Stats.handleGameLogLine(`[RxStats:${TOKEN}] ${line}`);
const plain = value => JSON.parse(JSON.stringify(value));
const session = (at, seconds, extra = {}) => {
    const date = new Date(at), day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const {server, kills = 0, deaths = 0, streak = 0, ...rest} = extra;
    return {id: `s${at}`, startedAt: date.getTime(), endedAt: date.getTime() + seconds * 1000, versionId: 'fabric-1.20.1', nickname: 'Me_1', playSeconds: seconds,
        dailySeconds: {[day]: seconds}, dailyCombat: {[day]: {kills, deaths, bestKillStreak: streak}}, dailyContexts: {[day]: {servers: server ? {[server]: seconds} : {}, worlds: {}}}, ...rest};
};
const year = new Date().getFullYear();

const checks = {
    'words are counted without names, links, numbers and filler'() {
        const {Year} = load();
        assert.deepEqual(plain(Year.wordsOf('Привееет всем, Me_1 и я на базе! алмазы x:120 https://site.ru qwerty123', 'Me_1')), ['привет', 'базе', 'алмазы']);
        assert.deepEqual(plain(Year.wordsOf('ахахахаха АХАХ хахаха gg hahaha')), ['ахах', 'ахах', 'ахах', 'gg', 'haha']);
        assert.deepEqual(plain(Year.wordsOf('мой пароль зайчик')), [], 'a message about a password is skipped whole');
    },
    'chat and commands come from the game, login commands do not'() {
        const ctx = load();
        play(ctx);
        agent(ctx, 'HOOK tag=say target=fov.a');
        agent(ctx, 'SAY text=привет бро');
        agent(ctx, 'SAY cmd=/home');
        for (const name of ['/login', '/l', '/reg', '/minecraft:register', '/changepassword']) agent(ctx, `SAY cmd=${name}`);
        // Агент слышит игрока сам, поэтому строка чата второй раз не считается
        ctx.Stats.handleGameLogLine('[12:00:00] [Render thread/INFO]: [CHAT] <Me_1> привет бро');
        const bucket = ctx.Year.load().years[year];
        assert.deepEqual(plain(bucket.words), {'привет': 1, 'бро': 1});
        assert.deepEqual(plain(bucket.commands), {home: 1});
        assert.equal(bucket.messages, 1);
        ctx.Year.save();
        assert.ok(!/login|парол/i.test(fs.readFileSync(ctx.Year.file(), 'utf8')));
    },
    'without the agent own lines are found by the nickname'() {
        const {Year, ...ctx} = load();
        for (const line of ['<Me_1> го на спавн', '[G] [VIP] Me_1 » го на спавн', '[Клан] Me_1: го на спавн', 'Me_1 [Лорд] > го на спавн']) assert.equal(Year.ownChat(line, 'Me_1'), 'го на спавн', line);
        for (const line of ['<Other> Me_1: лох', 'Me_12: привет', 'Other убил Me_1', 'Игрок Me_1 зашёл на сервер', '[Other -> Me_1] привет: го']) assert.equal(Year.ownChat(line, 'Me_1'), '', line);
        play({...ctx, Stats: ctx.Stats});
        ctx.Stats.handleGameLogLine('[12:00:00] [Render thread/INFO]: [CHAT] <Me_1> алмазы');
        assert.equal(Year.load().years[year].words['алмазы'], 1);
    },
    'victims, killers and both streaks'() {
        const ctx = load();
        play(ctx);
        const now = Date.now;
        let clock = now();
        vm.runInContext('Date.now = () => globalThis.clock', ctx);
        const step = line => { ctx.clock = clock += 5000; agent(ctx, line); };
        for (let i = 0; i < 3; i++) step('KILL source=combat kind=player victim=Alisa_mc');
        step('KILL source=combat kind=mob name=Железный голем');
        step('DEATH source=screen');
        agent(ctx, 'SLAIN kind=any by=Skeleton');
        agent(ctx, 'SLAIN kind=any by=Skeleton');
        for (let i = 0; i < 3; i++) { step('DEATH source=screen'); agent(ctx, 'MSG kind=chat text=Me_1 был убит игроком Boris_99'); }
        step('KILL source=stat kind=player');
        const bucket = plain(ctx.Year.load().years[year]);
        assert.deepEqual(bucket.prey, {alisa_mc: {name: 'Alisa_mc', n: 3, player: true}, 'железный голем': {name: 'Железный голем', n: 1, player: false}});
        assert.deepEqual(bucket.killers, {skeleton: {name: 'Skeleton', n: 1, player: false}, boris_99: {name: 'Boris_99', n: 3, player: true}});
        assert.equal(bucket.wins.best, 4);
        assert.equal(bucket.duels.best, 3);
        assert.equal(bucket.losses.best, 4, 'deaths in a row');
        assert.equal(bucket.losses.now, 0, 'a kill ends the bad streak');
    },
    'the summary takes only its own year'() {
        const ctx = load(), {Year, Stats} = ctx;
        Stats.getAllStats().sessions.push(
            session('2026-12-30T21:10:00', 7200, {server: 'mc.funtime.su', kills: 5, deaths: 2, streak: 4}), session('2026-12-31T22:00:00', 3600, {server: 'mc.funtime.su'}),
            session('2026-12-29T22:00:00', 1800, {server: 'localhost:5123', versionId: 'pack-atmo'}), session('2027-02-01T10:00:00', 9000, {server: 'play.hypixel.net'}));
        const sum = Year.summary(2026);
        assert.equal(sum.seconds, 12600);
        assert.deepEqual(plain(sum.servers), [{name: 'mc.funtime.su', n: 10800}], 'a friend world is not a server');
        assert.deepEqual(plain(sum.versions.map(item => item.name)), ['1.20.1', '1.21.4']);
        assert.equal(sum.packs[0].name, 'Атмосфера');
        assert.deepEqual(plain(sum.run), {n: 3, from: '2026-12-29', to: '2026-12-31'});
        assert.equal(sum.topDay.day, '2026-12-30');
        assert.deepEqual([sum.kills, sum.deaths, sum.wins.n], [5, 2, 4]);
        assert.equal(Math.round(sum.hours.reduce((a, b) => a + b)), 12600);
        assert.equal(sum.part.name, 'evening');
        assert.equal(Year.summary(2027).servers[0].name, 'play.hypixel.net');
    },
    'shown from 12 December 2027, last year opens in January'() {
        const {Year, Stats} = load(), at = (...args) => new Date(...args).getTime();
        assert.equal(Year.season(at(2026, 11, 20)), 0, 'not in 2026');
        assert.equal(Year.season(at(2027, 0, 2)), 0, 'and not in January 2027');
        assert.equal(Year.season(at(2027, 11, 11, 23, 59)), 0);
        assert.equal(Year.season(at(2027, 11, 12)), 2027);
        assert.equal(Year.season(at(2028, 0, 20)), 2027);
        assert.equal(Year.season(at(2028, 1, 1)), 0);
        assert.equal(Year.season(at(2028, 11, 12)), 2028);
        Stats.getAllStats().sessions.push(session('2026-11-02T18:00:00', 7200));
        assert.equal(Year.defaultYear(at(2027, 0, 2)), 2026, 'the new year is still empty');
    },
    'deleting a year keeps the overall statistics'() {
        const ctx = load(), {Year, Stats} = ctx;
        Stats.getAllStats().sessions.push(session('2026-11-02T18:00:00', 7200), session('2027-01-01T18:00:00', 3600));
        Year.load().years[2026] = Year.bucketFrom({words: {'привет': 50}});
        Year.load().years[2027] = Year.bucketFrom({words: {'го': 7}});
        assert.equal(Year.remove(2026), true);
        assert.equal(Year.summary(2026).seconds, 0);
        assert.equal(Year.summary(2026).words.length, 0);
        assert.equal(Year.summary(2027).words[0].name, 'го', 'the other year stays');
        assert.equal(Stats.getAllStats().sessions.length, 2);
        Year.data = null;
        assert.equal(Year.load().years[2026], undefined, 'and it is gone from the disk');
        assert.ok(Year.load().from[2026] > 0);
    },
    'nothing is collected when it is turned off'() {
        const ctx = load({yearStats: false});
        play(ctx);
        agent(ctx, 'SAY text=привет');
        agent(ctx, 'KILL source=combat kind=player victim=Alisa_mc');
        assert.deepEqual(Object.keys(ctx.Year.load().years), []);
        assert.equal(ctx.Stats.currentSession.kills, 1, 'the usual statistics still work');
    },
    'a broken or hostile file does not break anything'() {
        const ctx = load();
        fs.writeFileSync(ctx.Year.file(), '{"years":{"2026":{"words":{"__proto__":5,"ok":"3","bad":-1},"prey":{"x":{"name":"<img src=x>","n":2}},"wins":{"best":"x"}},"../x":{}},"from":[1]}');
        const bucket = ctx.Year.load().years[2026];
        assert.deepEqual(Object.keys(bucket.words).sort(), ['__proto__', 'ok']);
        assert.equal(bucket.prey.x.name, 'img src x');
        assert.equal(bucket.wins.best, 0);
        assert.deepEqual(Object.keys(ctx.Year.data.years), ['2026']);
    },
    'the year never leaves the computer'() {
        for (const file of ['RxYear', 'RxYearUI']) assert.ok(!/fetch\(|ipcRenderer|SITE_URL|RxHttp|RxAccount\./.test(read(`web/js/${file}.js`)), file);
        assert.ok(!/RxYear/.test(read('web/js/RxPlayStats.js').split('static buildCloudSummary')[1].split('beforeunload')[0]), 'not in the cloud copy');
    },
    'the agent passes only the command name'() {
        const agentSource = read('agent/rxcapes/iso/xyz/rxlauncher/capes/iso/StatsService.java');
        assert.match(agentSource, /text\.indexOf\(' '\)[\s\S]{0,200}emit\("SAY cmd=" \+ name\)/);
        assert.match(read('agent/rxcapes/iso/xyz/rxlauncher/capes/iso/StatsFinder.java'), /sayCandidates\.size\(\) == 1/);
    },
    'the old page disappears at once'() {
        // visibility наследуется, и с общим transition .2s вложенные блоки гасли позже самой страницы
        assert.match(read('web/css/rx5.css'), /body\[data-section="versions"\] > \.layout \.content \{ opacity: 0; visibility: hidden;[^}]*transition: none; \}/);
        assert.match(read('web/css/rx5.css'), /\.rx5-shade::before/);
    },
    'the greeting is decided before the window is shown'() {
        const index = read('web/index.ejs');
        const decided = index.indexOf('RxUI.wantsSplash()'), shown = index.indexOf('$("html").show()');
        assert.ok(decided > 0 && decided < shown);
    },
    'the window can be dragged everywhere'() {
        assert.match(read('web/js/RxWindowDrag.js'), /drag-main-window/);
        assert.match(read('src-tauri/src/ipc.rs') + read('src-tauri/src/window.rs'), /"drag-main-window"/);
    },
    'six backgrounds are gone, a saved one falls back'() {
        const source = read('web/js/RxBackdrop.js');
        const presets = /PRESETS = \{([\s\S]*?)\};/.exec(source)[1];
        for (const key of ['sunset', 'graphite', 'gold', 'holo', 'prism', 'synth']) assert.ok(!new RegExp(`\\b${key}:`).test(presets), key);
        assert.match(presets, /nebula:/);
    }
};

(async () => {
    try {
        for (const [name, run] of Object.entries(checks)) {
            try { await run(); } catch (error) { error.message = `${name}: ${error.message}`; throw error; }
        }
        console.log(`v5.6 year tests passed (${Object.keys(checks).length})`);
    } finally {
        fs.rmSync(temp, {recursive: true, force: true});
    }
})().catch(error => { console.error(error); process.exit(1); });
