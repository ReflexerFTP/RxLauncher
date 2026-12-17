// Тесты точной внутриигровой статистики через агент rxcapes.jar (v5.2.1):
// - подключение агента с сессионным токеном stats=<token> даже при выключенных плащах и значке;
// - обработка событий [RxStats:<token>] (DEATH, KILL, MSG overlay/title/chat) в RxPlayStats;
// - отклонение поддельных строк [RxStats:...] с неверным токеном из чата;
// - дедупликация множественных источников (SetHealth + DeathScreen + Chat = 1 смерть; Combat + Stat + Chat = 1 убийство);
// - фильтрация служебных строк [RxStats:...] в RxStarter.js и проброс launcher.on('data') в RxPlayStats.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-stats-agent-"));

try {
    // 1. Проверка наличия классов статистики внутри rxcapes.jar
    const jar = fs.readFileSync(path.join(root, "web", "assets", "agents", "rxcapes.jar"));
    for (const entry of [
        "rxiso/xyz/rxlauncher/capes/iso/StatsFinder.class",
        "rxiso/xyz/rxlauncher/capes/iso/StatsTransformer.class",
        "rxiso/xyz/rxlauncher/capes/iso/StatsService.class"
    ]) {
        assert.ok(jar.includes(Buffer.from(entry)), `rxcapes.jar must contain ${entry}`);
    }

    // 2. RxStarter.js пробрасывает launcher.on('data') в RxPlayStats.handleGameLog и прячет [RxStats:...] из консоли
    const starterSrc = fs.readFileSync(path.join(root, "web", "js", "RxStarter.js"), "utf8");
    assert.ok(starterSrc.includes("RxPlayStats.handleGameLog("), "RxStarter must forward game data events to RxPlayStats");
    assert.ok(starterSrc.includes("agentToken: this.config?.rxStatsToken"), "RxStarter must pass agentToken to RxPlayStats.onGameLaunch");
    assert.ok(starterSrc.includes("[RxStats:"), "RxStarter must strip internal [RxStats:...] telemetry from visible logs");

    // 3. RxCapes.setupLaunch подключает агент со stats=<token>, даже если плащи и значок выключены
    const capesSrc = fs.readFileSync(path.join(root, "web", "js", "RxCapes.js"), "utf8");
    const files = new Map();
    const cfg = {rxCapesInGame: false, rxBadgeInGame: false};
    const capesCtx = vm.createContext({
        path, SITE_URL: "https://rxlauncher.xyz", GAME_DATA: "C:/Game", __dirname: "C:/App/web",
        fs: {mkdirSync: () => {}, copyFileSync: (from, to) => files.set(to.replaceAll("\\", "/"), from)},
        RxConfig: {read: (k, d) => (k in cfg ? cfg[k] : d), write: (k, v) => { cfg[k] = v; }},
        RxHttp: {isFileValid: async file => files.has(file.replaceAll("\\", "/"))},
        RxCollector: {writeLog: () => {}},
        RxAccount: {isLoggedIn: () => false},
        RxAccountsManager: {getAccount: () => ({nickname: "Steve_1"})}
    });
    vm.runInContext(`${capesSrc}\nthis.RxCapes = RxCapes;`, capesCtx);
    const token = "a1b2c3d4e5f60708";
    const config = {customArgs: [], rxStatsToken: token};
    capesCtx.RxCapes.setupLaunch(config, "steve", {type: "release", name: "1.21.4"}).then(out => {
        assert.equal(out.customArgs.length, 1);
        assert.match(out.customArgs[0], new RegExp(`;capes=off;badge=off;stats=${token};nick=Steve_1$`));

        // 4. RxPlayStats: точные события от агента, анти-подделка и дедупликация
        const userData = path.join(temp, "userdata");
        fs.mkdirSync(userData, {recursive: true});
        const statsSrc = fs.readFileSync(path.join(root, "web", "js", "RxPlayStats.js"), "utf8");
        const statsCtx = vm.createContext({
            console, Buffer, Date, Math, JSON, Map, Set, crypto, path, fs,
            setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
            USERDATA_PATH: userData,
            RxConfig: {read: (_k, d) => d, write: () => {}},
            RxCollector: {writeLog: () => {}},
            document: {dispatchEvent: () => {}},
            CustomEvent: class { constructor(type) { this.type = type; } }
        });
        vm.runInContext(`${statsSrc}\nthis.RxPlayStats = RxPlayStats;`, statsCtx);
        const Stats = statsCtx.RxPlayStats;
        Stats.onGameLaunch({
            versionId: "fabric-1.21.4",
            nickname: "Steve",
            server: "mc.funtime.su",
            gameDirectory: temp,
            agentToken: token
        });
        Stats.confirmPendingServer();

        // READY от агента
        assert.equal(Stats.handleGameLogLine(`[RxStats:${token}] READY`), true);
        assert.equal(Stats.currentSession.agentReady, true);

        // Подделка из чата (неверный токен!) — строго игнорируется
        assert.equal(Stats.handleGameLogLine("[RxStats:ffffffffffffffff] KILL source=combat kind=player victim=Alex"), false);
        assert.equal(Stats.handleGameLogLine("[RxStats:ffffffffffffffff] DEATH source=screen"), false);
        assert.equal(Stats.currentSession.kills, 0);
        assert.equal(Stats.currentSession.deaths, 0);

        // Смерть с 3 одновременных источников (SetHealth + DeathScreen + чат) → засчитывается ровно 1 раз!
        Stats.handleGameLogLine(`[RxStats:${token}] DEATH source=health`);
        Stats.handleGameLogLine(`[RxStats:${token}] DEATH source=screen`);
        Stats.handleGameLogLine(`[12:00:01] [Render thread/INFO]: [CHAT] Steve died`);
        assert.equal(Stats.currentSession.deaths, 1, "multi-source death must count exactly once");
        assert.equal(Stats.currentSession.sources.agentDeaths, 1);

        // Боевое убийство (combat + stat + чат про ту же жертву) → ровно 1 убийство!
        Stats.handleGameLogLine(`[RxStats:${token}] KILL source=combat kind=player victim=Herobrine`);
        Stats.handleGameLogLine(`[RxStats:${token}] KILL source=stat kind=player`);
        Stats.handleGameLogLine(`[12:00:02] [Render thread/INFO]: [CHAT] Herobrine was slain by Steve`);
        assert.equal(Stats.currentSession.kills, 1, "combat + stat + chat for same kill must count once");
        assert.equal(Stats.currentSession.currentKillStreak, 1);

        // PvP ActionBar / Title (то, чего вообще нет в stdout-чате) → засчитывается точно!
        Stats.handleGameLogLine(`[RxStats:${token}] MSG kind=overlay text=⚔ Вы убили игрока Alex (+50 монет)`);
        assert.equal(Stats.currentSession.kills, 2);
        assert.equal(Stats.currentSession.currentKillStreak, 2);
        assert.equal(Stats.currentSession.bestKillStreak, 2);

        // HUD-сообщение "+1 убийство" в ActionBar
        Stats.handleGameLogLine(`[RxStats:${token}] MSG kind=overlay text=+1 убийство (PvP)`);
        assert.equal(Stats.currentSession.kills, 3);
        assert.equal(Stats.currentSession.bestKillStreak, 3);

        // Серия из 3 мобов за 1 удар (Sweeping Edge / лук): каждый KILL kind=mob от агента уже дедуплицирован по сущности и не схлопывается по имени
        Stats.handleGameLogLine(`[RxStats:${token}] KILL source=combat kind=mob victim=Zombie`);
        Stats.handleGameLogLine(`[RxStats:${token}] KILL source=combat kind=mob victim=Zombie`);
        Stats.handleGameLogLine(`[RxStats:${token}] KILL source=stat kind=mob`);
        assert.equal(Stats.currentSession.kills, 6, "rapid multi-kill of mobs must count every mob");
        assert.equal(Stats.currentSession.bestKillStreak, 6);

        // Привязано к серверу mc.funtime.su
        const serverRecord = Object.values(Stats.data.dimensions.servers).find(s => s.name === "mc.funtime.su");
        assert.ok(serverRecord, "server dimension should exist");
        assert.equal(serverRecord.kills, 6);
        assert.equal(serverRecord.deaths, 1);
        assert.equal(serverRecord.bestKillStreak, 6);

        Stats.onGameClose({exitCode: 0});
        fs.rmSync(temp, {recursive: true, force: true});
        console.log("Stats agent tests passed");
    }).catch(err => {
        fs.rmSync(temp, {recursive: true, force: true});
        console.error(err);
        process.exitCode = 1;
    });
} catch (err) {
    fs.rmSync(temp, {recursive: true, force: true});
    throw err;
}
