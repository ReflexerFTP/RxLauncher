const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const safety = require("../modrinthPackSafety");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "rx-mod-concurrency-"));
const manifests = new Map();
const chain = {find() {return this;}, hide() {return this;}, show() {return this;}, text() {return this;}};
let request, locked = [], selected;
const context = vm.createContext({
    fs, path, URL, crypto, console, GAME_DATA: root, $: () => chain,
    MESSAGES: {packs: {updatePackM: {checking: "Checking"}}},
    RxPacks: {
        getModpackManifest: id => manifests.get(id), safety: () => safety,
        isSafePackId: id => manifests.has(id), withPackFiles: (_id, work) => work()
    },
    RxAssetsParsers: {readModInfo: async file => ({name: path.basename(file), version: "1.0"})},
    RxModLocks: {read: () => locked, isLocked: (_root, mod, locks) => locks.includes(mod.project)},
    RxRequests: {get: url => request(url)}, RxCollector: {writeLog() {}}
});
function load(name, target = context) {
    return vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web/js", name + ".js"), "utf8") + "\n" + name, target);
}
function makePack(id, count) {
    const dir = path.join(root, "modpacks", id, "mods");
    fs.mkdirSync(dir, {recursive: true});
    const files = Array.from({length: count}, (_,i) => {
        const name = id + i + ".jar";
        fs.writeFileSync(path.join(dir, name), "fixture " + i);
        return {name, path: "mods/" + name, url: "https://cdn.modrinth.com/data/" + id + i + "/versions/1/" + name};
    });
    manifests.set(id, {files, baseVersion: {number: "1.21.4", type: "fabric"}});
}
function response(url) {
    const project = /project\/([^/]+)/.exec(url)[1];
    return [true, [{version_type: "release", version_number: "2.0", files: [{
        filename: project + "-2.jar", url: "https://cdn.modrinth.com/data/" + project + "/versions/2/new.jar",
        hashes: {sha1: "a".repeat(40)}, size: 12
    }]}]];
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
    try {
        makePack("alpha", 16);
        makePack("beta", 4);
        const updater = load("RxModsUpdater");
        let active = 0, peak = 0;
        request = async url => {
            peak = Math.max(peak, ++active);
            await wait(5);
            active--;
            return response(url);
        };
        const updates = await updater.checkPackUpdatesAvailable("alpha");
        assert.equal(peak, 4, "update requests must have bounded parallelism");
        assert.deepEqual([...updates].map(x => x.projectId), manifests.get("alpha").files.map((_,i) => "alpha" + i));

        let unblock, signal;
        const started = new Promise(resolve => {signal = resolve;});
        const delayed = new Promise(resolve => {unblock = resolve;});
        request = async url => {
            if (url.includes("/alpha")) {signal(); await delayed;}
            return response(url);
        };
        const first = updater.checkPackUpdatesAvailable("alpha");
        await started;
        await updater.checkPackUpdatesAvailable("beta");
        unblock();
        await first;
        updater.applyUpdates = async (id, items) => {selected = {id, items}; return true;};
        assert.equal(await updater.updateAllFromList(), true);
        assert.equal(selected.id, "beta");
        assert(selected.items.every(item => item.projectId.startsWith("beta")), "late answers must stay in their own pack");
        locked = ["beta0"];
        const allowed = await updater.checkPackUpdatesAvailable("beta");
        assert.equal(allowed.length, 3);
        assert(allowed.every(item => item.projectId !== "beta0"));

        let current = {modsPath: path.join(root, "modpacks", "alpha", "mods")};
        let hashCalls = 0, hashing = 0, maxHashing = 0;
        const catalogContext = vm.createContext({
            fs: {statSync() {throw Error("Synchronous stat in catalog");}},
            fsPromises: {rxList: async dir => (await fs.promises.readdir(dir)).map(name => ({name, kind: "file", size: 9, mtimeMs: 1}))},
            path, $() {}, RxModsManager: {getContext: () => current, isJarFileName: name => name.endsWith(".jar")},
            RxHttp: {hashFile: async (file, algorithm) => {
                hashCalls++;
                maxHashing = Math.max(maxHashing, ++hashing);
                await wait(5);
                const bytes = await fs.promises.readFile(file);
                hashing--;
                return crypto.createHash(algorithm).update(bytes).digest("hex");
            }}, RxCollector: {writeLog() {}}
        });
        const catalog = load("RxModrinthCatalog", catalogContext);
        catalog.call = async (_method, _url, body) => Object.fromEntries(body.hashes.map((hash, i) => [hash, {project_id: "project" + i, id: "version" + i}]));
        assert.equal((await catalog.loadInstalled()).size, 16);
        assert.equal(maxHashing, 4, "file hashing must have bounded parallelism");
        const previousCalls = hashCalls;
        await catalog.loadInstalled();
        assert.equal(hashCalls, previousCalls, "unchanged directory must use the installed-mod cache");
        const alpha = current;
        const older = catalog.loadInstalled(true);
        await wait(1);
        current = {modsPath: path.join(root, "modpacks", "beta", "mods")};
        const newer = await catalog.loadInstalled(true);
        await older;
        assert.equal(newer.size, 4);
        assert.equal(catalog.installed.size, 4);
        assert(catalog.installedKey.startsWith(current.modsPath));
        assert.notEqual(current.modsPath, alpha.modsPath);
        console.log("Mod update parallelism, stale results, locks and core hashing: OK");
    } finally { fs.rmSync(root, {recursive: true, force: true}); }
})().catch(error => {console.error(error); process.exitCode = 1;});
