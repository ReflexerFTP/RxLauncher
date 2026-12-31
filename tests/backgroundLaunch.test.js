const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "rx-background-launch-"));
let selected = "pack-alpha", release;
const packs = {alpha: {memory: {mode: "manual", mb: 2304}, javaArgs: "-Dpack=alpha"},
    beta: {memory: {mode: "manual", mb: 4096}, javaArgs: "-Dpack=beta"}};
const gate = new Promise(resolve => {release = resolve;});
const context = vm.createContext({
    fs, path, os, GAME_DATA: root, selectedServerFromList: "new-server.example:25566",
    RxVersionsManager: {getActiveVersion: () => selected, parseVersionID: id => {
        const index = id.indexOf("-");
        return {type: id.slice(0, index), name: id.slice(index + 1)};
    }},
    RxInstancesUI: {activeManifest: (id = selected) => packs[id.slice(5)]},
    RxAccountsManager: {getActiveAccount: () => "account-beta",
        getAccountMCLCData: async id => ({name: id, access_token: "fixture"}),
        getAccount: () => ({type: "local"})},
    RxCollector: {writeLog() {}, addSecrets() {}},
    RxConfig: {read: (_key, fallback) => fallback},
    RxInstanceSettings: {parseEnv: () => ({})}, RxCapes: {setupLaunch: async config => config}, RxGameFiles: {CONCURRENCY: 16},
    window: {screen: {availWidth: 1920, availHeight: 1040}, devicePixelRatio: 1}
});
function load(name) {
    return vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web/js", name + ".js"), "utf8") + "\n" + name, context);
}
(async () => {
    try {
        load("RxMemoryAdvisor");
        const configurator = load("RxLaunchConfigurator");
        configurator.cleanupCorruptedLaunchJars = () => 0;
        configurator.getModdedLaunchConfig = async () => {await gate; return {root, version: {number: "1.21.4"}};};
        const pending = configurator.createConfigForVersion("fabric-1.21.4", "21", "", {
            sourceId: "pack-alpha", accountId: "account-alpha", javaPath: path.join(root, "java.exe"),
            server: "original.example:25565", instance: {optimizations: false}
        });
        selected = "pack-beta";
        release();
        const config = await pending;
        assert.equal(config.authorization.name, "account-alpha");
        assert.equal(config.memory.max, 2304, "memory must belong to the requested pack");
        assert.equal(config.overrides.gameDirectory, path.join(root, "modpacks", "alpha"));
        assert(config.customArgs.includes("-Dpack=alpha"));
        assert(!config.customArgs.includes("-Dpack=beta"));
        assert(config.customLaunchArgs.includes("--quickPlayMultiplayer"));
        assert(config.customLaunchArgs.includes("original.example:25565"));
        assert(!config.customLaunchArgs.some(arg => String(arg).includes("new-server.example")));
        console.log("Background launch keeps its original pack, account, memory, JVM arguments and server: OK");
    } finally {fs.rmSync(root, {recursive: true, force: true});}
})().catch(error => {console.error(error); process.exitCode = 1;});
