// Тесты новых функций 5.1.0: 50/50 Mod Bisect, Quick Play, ZGC/G1GC, FPS Boost, RxTunnel
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-51-test-"));
const source = name => fs.readFileSync(path.join(root, "web", "js", `${name}.js`), "utf8");
const load = (name, globals = {}) => {
    const context = vm.createContext({console, Buffer, Date, Math, JSON, URL, URLSearchParams, setTimeout, clearTimeout, path, fs, ...globals});
    vm.runInContext(`${source(name)}\nthis.${name} = ${name};`, context, {filename: `${name}.js`});
    return context[name];
};

(async () => {
    // ---------- 1. RxModBisect: бинарный поиск и файловый откат ----------
    const bisect = load("RxModBisect", {
        RxCollector: {writeLog() {}},
        MESSAGES: {bisect: {}}
    });
    const mods = Array.from({length: 16}, (_, i) => `mod-${String(i).padStart(2, "0")}.jar`);
    assert.equal(bisect.createSession({versionId: "pack-a", modsPath: temp, enabledFiles: ["only-one.jar"]}), null);

    // Проверяем поиск любого виновника из 16 модов за ровно 4 шага
    for (const culprit of mods) {
        let s = bisect.createSession({versionId: "pack-a", modsPath: temp, enabledFiles: mods});
        assert.equal(s.totalSteps, 4);
        let guard = 0;
        while (!s.culprit && guard++ < 10) {
            const crashed = s.testing.includes(culprit);
            s = bisect.advance(s, crashed);
        }
        assert.equal(s.culprit, culprit, `expected culprit ${culprit}`);
        assert.ok(s.step <= 4, `too many steps: ${s.step}`);
    }

    // Проверка на диске: уже отключённый до старта мод остаётся нетронутым
    const modsDir = path.join(temp, "mods");
    fs.mkdirSync(modsDir, {recursive: true});
    for (const name of ["a.jar", "b.jar", "c.jar", "d.jar"]) fs.writeFileSync(path.join(modsDir, name), "jar");
    fs.writeFileSync(path.join(modsDir, "pre-off.jar.disabled"), "jar");

    const orig = ["a.jar", "b.jar", "c.jar", "d.jar"];
    bisect.applyEnabledSet(modsDir, orig, ["a.jar", "b.jar"]);
    assert.equal(fs.existsSync(path.join(modsDir, "a.jar")), true);
    assert.equal(fs.existsSync(path.join(modsDir, "b.jar")), true);
    assert.equal(fs.existsSync(path.join(modsDir, "c.jar.disabled")), true);
    assert.equal(fs.existsSync(path.join(modsDir, "d.jar.disabled")), true);
    assert.equal(fs.existsSync(path.join(modsDir, "pre-off.jar.disabled")), true);

    // Полное восстановление
    bisect.applyEnabledSet(modsDir, orig, orig);
    for (const name of orig) assert.equal(fs.existsSync(path.join(modsDir, name)), true);
    assert.equal(fs.existsSync(path.join(modsDir, "pre-off.jar.disabled")), true);

    // ---------- 2. Quick Play + ZGC/G1GC в RxLaunchConfigurator ----------
    const cfgStore = {};
    const cfg = load("RxLaunchConfigurator", {
        GAME_DATA: temp,
        selectedServerFromList: false,
        require: (mod) => {
            if (mod === "../lowEndOptions") return {JVM_FLAGS: ["-XX:+UseG1GC", "-XX:+DisableExplicitGC", "-XX:+PerfDisableSharedMem"]};
            return require(mod);
        },
        RxCollector: {writeLog() {}},
        RxConfig: {read: (k, d) => (k in cfgStore ? cfgStore[k] : d)},
        RxVersionsManager: {parseVersionID: (id) => ({type: id.split("-")[0], name: id.split("-").slice(1).join("-")})},
        RxInstancesUI: {activeManifest: () => null},
        RxGameFiles: {CONCURRENCY: 16},
        window: {screen: {availWidth: 1920, availHeight: 1040}, devicePixelRatio: 1}
    });

    assert.equal(cfg.isQuickPlayVersion("1.21.4"), true);
    assert.equal(cfg.isQuickPlayVersion("1.20"), true);
    assert.equal(cfg.isQuickPlayVersion("1.20.1"), true);
    assert.equal(cfg.isQuickPlayVersion("26.1"), true);
    assert.equal(cfg.isQuickPlayVersion("1.19.4"), false);
    assert.equal(cfg.isQuickPlayVersion("1.16.5"), false);
    assert.equal(cfg.isQuickPlayVersion(""), false);

    assert.equal(cfg.sanitizeWorldName("Survival 2026"), "Survival 2026");
    assert.equal(cfg.sanitizeWorldName("../escape"), "");
    assert.equal(cfg.sanitizeWorldName("a\\b"), "");
    assert.equal(cfg.sanitizeWorldName(".."), "");

    const plain = v => JSON.parse(JSON.stringify(v));
    // MC 1.21.4 + Quick Play singleplayer
    const qpSingle = cfg.applySettingsFixesToConfig({id: "fabric-1.21.4", type: "fabric", name: "1.21.4"}, {memory: {min: 512, max: 4096}, version: {number: "1.21.4"}}, null, "fabric-1.21.4", "", "My World");
    assert.deepEqual(plain(qpSingle.customLaunchArgs), ["--quickPlaySingleplayer", "My World"]);

    // MC 1.21.4 + Quick Play multiplayer
    const qpMulti = cfg.applySettingsFixesToConfig({id: "fabric-1.21.4", type: "fabric", name: "1.21.4"}, {memory: {min: 512, max: 4096}, version: {number: "1.21.4"}}, null, "fabric-1.21.4", "rxlauncher.xyz:25510", "");
    assert.deepEqual(plain(qpMulti.customLaunchArgs), ["--quickPlayMultiplayer", "rxlauncher.xyz:25510"]);

    // MC 1.16.5 + legacy --server / --port (без undefined если порта нет)
    const legacyWithPort = cfg.applySettingsFixesToConfig({id: "forge-1.16.5", type: "forge", name: "1.16.5"}, {memory: {min: 512, max: 4096}, version: {number: "1.16.5"}}, null, "forge-1.16.5", "mc.example.com:25565", "");
    assert.deepEqual(plain(legacyWithPort.customLaunchArgs), ["--server", "mc.example.com", "--port", "25565"]);
    const legacyNoPort = cfg.applySettingsFixesToConfig({id: "forge-1.16.5", type: "forge", name: "1.16.5"}, {memory: {min: 512, max: 4096}, version: {number: "1.16.5"}}, null, "forge-1.16.5", "mc.example.com", "");
    assert.deepEqual(plain(legacyNoPort.customLaunchArgs), ["--server", "mc.example.com"]);

    // Generational ZGC на Java 21 vs Java 25 (не конфликтует с G1GC)
    cfgStore.zgcMode = true;
    cfgStore.ramSaverMode = true;
    cfgStore.rxPerformanceMode = true;
    const zgc21 = cfg.applyRuntimeEnhancements({customArgs: [], memory: {min: 1024, max: 4096}}, 21);
    assert.equal(zgc21.customArgs.includes("-XX:+UseZGC"), true);
    assert.equal(zgc21.customArgs.includes("-XX:+ZGenerational"), true);
    assert.equal(zgc21.customArgs.includes("-XX:+UseG1GC"), false, "G1GC must not be mixed with ZGC");

    const zgc25 = cfg.applyRuntimeEnhancements({customArgs: [], memory: {min: 1024, max: 4096}}, 25);
    assert.equal(zgc25.customArgs.includes("-XX:+UseZGC"), true);
    assert.equal(zgc25.customArgs.includes("-XX:+ZGenerational"), false, "Java 25 removed -XX:+ZGenerational");
    assert.equal(zgc25.customArgs.includes("-XX:+UseG1GC"), false);

    // ---------- 3. RxFpsBoost: подбор модов по загрузчику ----------
    const fps = load("RxFpsBoost", {});
    assert.deepEqual(JSON.parse(JSON.stringify(fps.parseTarget("fabric-1.21.4"))), {loader: "fabric", mcVersion: "1.21.4"});
    assert.equal(fps.parseTarget("vanilla-1.21.4"), null);
    assert.equal(fps.parseTarget("horizon-1.21.4"), null);
    assert.equal(fps.plan("fabric", false).some(x => x.slug === "sodium"), true);
    assert.equal(fps.plan("fabric", false).some(x => x.slug === "iris"), false);
    assert.equal(fps.plan("fabric", true).some(x => x.slug === "iris"), true);
    assert.equal(fps.plan("forge", true).some(x => x.slug === "embeddium"), true);
    assert.equal(fps.plan("forge", true).some(x => x.slug === "oculus"), true);
    assert.equal(fps.plan("neoforge", true).some(x => x.slug === "sodium" && x.fallback === "embeddium"), true);

    // ---------- 4. RxTunnel: синхронизация состояния и присутствия в друзьях ----------
    let friendSyncs = 0;
    const friendsMock = {game: {server: ""}, sync() { friendSyncs++; }};
    const tunnel = load("RxTunnel", {
        $: () => ({length: 0}),
        MESSAGES: {tunnel: {errors: {lanUnreachable: "LAN off"}}},
        RxAccount: {errorText: () => "offline"},
        RxInstancesUI: {escape: s => String(s)},
        RxFriends: friendsMock,
        RxToasts: {create() {}}
    });
    assert.equal(tunnel.errorText({code: "lanUnreachable"}), "LAN off");
    tunnel.publishToFriends("rxlauncher.xyz:25512");
    assert.equal(friendsMock.game.server, "rxlauncher.xyz:25512");
    assert.equal(friendSyncs, 1);
    tunnel.onTunnelEvent({state: "open", address: "rxlauncher.xyz:25512", port: 25512, localPort: 54321, players: 2, maxPlayers: 3, ttlSec: 7200});
    assert.equal(tunnel.state.players, 2);
    tunnel.onTunnelEvent({state: "closed", reason: "user"});
    assert.equal(tunnel.state.state, "closed");
    assert.equal(friendsMock.game.server, "");
    assert.equal(friendSyncs, 2);

    fs.rmSync(temp, {recursive: true, force: true});
    console.log("v5.1.0 features tests passed");
})().catch((error) => {
    fs.rmSync(temp, {recursive: true, force: true});
    console.error(error);
    process.exit(1);
});
