// Тесты всех нововведений RxLauncher 5.2.0:
// RxModStore (hardlinks, copyTreeSmart, deduplicateAll), RxCrashUI 1-click autofix,
// RxPacks.migrateVersion (пакетное обновление + откат + отключение несовместимых),
// RxFpsBoost.comfortPlan, RxCatalog (кэш + Forge shaders), RxImport (Modrinth App),
// RxCurseForge.importLocalZipFallback и мгновенный повторный запуск Rx5Onboarding.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsPromises = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const AdmZip = require("adm-zip");

const root = path.join(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-520-test-"));
const readJs = name => fs.readFileSync(path.join(root, "web", "js", `${name}.js`), "utf8");

const loadClass = (name, globals = {}) => {
    const context = vm.createContext({
        console, Buffer, Date, Math, JSON, URL, URLSearchParams, Map, Set,
        setTimeout, clearTimeout, crypto, path, fs, fsPromises, os,
        $: () => ({}),
        RxCollector: {writeLog() {}},
        ...globals
    });
    vm.runInContext(`${readJs(name)}\nthis.${name} = ${name};`, context, {filename: `${name}.js`});
    return context[name];
};

(async () => {
    try {
        // ---------- 1. RxModStore: hardlinks, smart cloning, deduplication ----------
        const gameData = path.join(temp, "game");
        fs.mkdirSync(path.join(gameData, "modpacks", "packA", "mods"), {recursive: true});
        fs.mkdirSync(path.join(gameData, "modpacks", "packA", "config"), {recursive: true});
        fs.mkdirSync(path.join(gameData, "modpacks", "packB", "mods"), {recursive: true});

        const payloadJar = Buffer.concat([Buffer.from("PK\x03\x04"), Buffer.alloc(64 * 1024, 0x41)]);
        const sha1Jar = crypto.createHash("sha1").update(payloadJar).digest("hex");
        const modA = path.join(gameData, "modpacks", "packA", "mods", "sodium.jar");
        const modB = path.join(gameData, "modpacks", "packB", "mods", "sodium-copy.jar");
        const cfgA = path.join(gameData, "modpacks", "packA", "config", "sodium.json");
        fs.writeFileSync(modA, payloadJar);
        fs.writeFileSync(modB, payloadJar);
        fs.writeFileSync(cfgA, JSON.stringify({fps: true}));

        const RxModStore = loadClass("RxModStore", {GAME_DATA: gameData});

        // linkOrCopy hardlinks .jar and copies .json (never hardlinks configs!)
        const linkedTarget = path.join(gameData, "modpacks", "packA", "mods", "sodium-linked.jar");
        const cfgTarget = path.join(gameData, "modpacks", "packA", "config", "sodium-copy.json");
        const jarMode = await RxModStore.linkOrCopy(modA, linkedTarget);
        const cfgMode = await RxModStore.linkOrCopy(cfgA, cfgTarget);
        assert.equal(jarMode, "linked", ".jar files should be hardlinked on NTFS");
        assert.equal(cfgMode, "copied", ".json config files must NEVER be hardlinked");
        assert.equal(fs.statSync(modA).ino, fs.statSync(linkedTarget).ino, "hardlinked jar shares inode");
        assert.notEqual(fs.statSync(cfgA).ino, fs.statSync(cfgTarget).ino, "copied config has independent inode");
        fs.unlinkSync(linkedTarget);
        fs.unlinkSync(cfgTarget);

        // copyTreeSmart hardlinks mods/*.jar and copies config/*.json
        const packClone = path.join(gameData, "modpacks", "packClone");
        const cloneStats = await RxModStore.copyTreeSmart(path.join(gameData, "modpacks", "packA"), packClone);
        assert.equal(cloneStats.linked, 1);
        assert.equal(cloneStats.copied, 1);
        assert.equal(fs.statSync(modA).ino, fs.statSync(path.join(packClone, "mods", "sodium.jar")).ino);
        assert.notEqual(fs.statSync(cfgA).ino, fs.statSync(path.join(packClone, "config", "sodium.json")).ino);
        fs.rmSync(packClone, {recursive: true, force: true});

        // deduplicateAll links duplicates between packA & packB and reports saved bytes (and 0 on 2nd pass)
        const dedup1 = await RxModStore.deduplicateAll();
        assert.equal(dedup1.supported, true);
        assert.equal(dedup1.scanned, 2);
        assert.equal(dedup1.duplicates, 1);
        assert.equal(dedup1.linked, 1);
        assert.equal(dedup1.savedBytes, payloadJar.length);
        assert.equal(fs.statSync(modA).ino, fs.statSync(modB).ino, "deduplicated mods share same NTFS inode");

        const dedup2 = await RxModStore.deduplicateAll();
        assert.equal(dedup2.linked, 0, "second deduplication pass skips already linked files");
        assert.equal(dedup2.savedBytes, 0);

        // placeFromCache hits verified SHA-1 in store
        const cachedOut = path.join(gameData, "modpacks", "packB", "mods", "from-cache.jar");
        assert.equal(await RxModStore.placeFromCache(sha1Jar, cachedOut, ".jar"), true);
        assert.equal(fs.statSync(cachedOut).ino, fs.statSync(modA).ino);
        fs.unlinkSync(cachedOut);

        // ---------- 2. RxFpsBoost.comfortPlan ----------
        const RxFpsBoost = loadClass("RxFpsBoost", {MESSAGES: {instances: {}}});
        const fabricComfort = RxFpsBoost.comfortPlan("fabric").map(x => x.slug);
        assert.ok(fabricComfort.includes("zoomify") && fabricComfort.includes("appleskin") && fabricComfort.includes("modmenu"));
        const forgeComfort = RxFpsBoost.comfortPlan("forge").map(x => x.slug);
        assert.ok(forgeComfort.includes("zoomify") && forgeComfort.includes("configured") && !forgeComfort.includes("modmenu"));

        // ---------- 3. RxCrashUI 1-click Auto-Fixes ----------
        const configStore = new Map([["xmxMemory", 4096], ["autoMemory", false], ["autoSelectJava", false], ["selectedJava", "C:\\old\\java.exe"]]);
        const packManifests = new Map([["myPack", {id: "myPack", displayName: "MyPack", memory: {mode: "manual", mb: 4096}}]]);
        const instSettings = new Map([["myPack", {javaMode: "path", javaPath: "C:\\bad\\java.exe"}]]);
        const crashModsDir = path.join(temp, "crash-mods");
        fs.mkdirSync(crashModsDir, {recursive: true});
        fs.writeFileSync(path.join(crashModsDir, "OptiFine_1.21.jar"), "jar");
        fs.writeFileSync(path.join(crashModsDir, "sodium-0.6.jar"), "jar");

        const RxCrashUI = loadClass("RxCrashUI", {
            os: {...os, totalmem: () => 16 * 1024 * 1024 * 1024},
            RxConfig: {read: (k, d) => configStore.has(k) ? configStore.get(k) : d, write: (k, v) => configStore.set(k, v)},
            RxPacks: {getModpackManifest: id => packManifests.get(id), writeModpackManifest: (id, m) => packManifests.set(id, m)},
            RxInstanceSettings: {get: id => instSettings.get(id), set: (id, s) => instSettings.set(id, s)},
            RxCrashAnalyzer: {disableMod: (report, name) => { fs.renameSync(path.join(report.modsDir, name), path.join(report.modsDir, name + ".disabled")); return true; }}
        });

        const oomRes = RxCrashUI.applyMemoryFix({versionId: "pack-myPack"}, "increase");
        assert.equal(oomRes.nextMb, 6144, "pack OOM adds +2 GB safely");
        assert.equal(packManifests.get("myPack").memory.mb, 6144);

        const reserveRes = RxCrashUI.applyMemoryFix({versionId: "pack-myPack"}, "auto");
        assert.equal(reserveRes.mode, "auto");
        assert.equal(packManifests.get("myPack").memory.mode, "auto");
        assert.equal(configStore.get("autoMemory"), true);

        RxCrashUI.applyJavaAutoFix({versionId: "pack-myPack"});
        assert.equal(instSettings.get("myPack").javaMode, "auto");
        assert.equal(configStore.get("autoSelectJava"), true);
        assert.equal(configStore.get("selectedJava"), "");

        const disabledOptifine = RxCrashUI.applyOptifineFix({modsDir: crashModsDir});
        assert.deepEqual(JSON.parse(JSON.stringify(disabledOptifine)), ["OptiFine_1.21.jar"]);
        assert.equal(fs.existsSync(path.join(crashModsDir, "OptiFine_1.21.jar.disabled")), true);
        assert.equal(fs.existsSync(path.join(crashModsDir, "sodium-0.6.jar")), true);

        // ---------- 4. RxPacks.migrateVersion (batch update + disable incompatible + snapshot) ----------
        const migGameData = path.join(temp, "mig-game");
        const packDir = path.join(migGameData, "modpacks", "survival");
        const migModsDir = path.join(packDir, "mods");
        fs.mkdirSync(migModsDir, {recursive: true});
        const oldCompatJar = Buffer.from("PK\x03\x04old-compat");
        const oldCompatSha1 = crypto.createHash("sha1").update(oldCompatJar).digest("hex");
        const oldBrokenJar = Buffer.from("PK\x03\x04old-incompatible");
        fs.writeFileSync(path.join(migModsDir, "sodium-1.21.1.jar"), oldCompatJar);
        fs.writeFileSync(path.join(migModsDir, "old-only.jar"), oldBrokenJar);
        fs.writeFileSync(path.join(packDir, "manifest.json"), JSON.stringify({
            id: "survival",
            displayName: "Survival",
            baseVersion: {full: "fabric-1.21.1", type: "fabric", number: "1.21.1", loaderVersion: "0.16.5"},
            files: []
        }));

        const migCtx = vm.createContext({
            console, Buffer, Date, Math, JSON, URL, URLSearchParams, Map, Set,
            setTimeout, clearTimeout, crypto, path, fs, fsPromises, os,
            GAME_DATA: migGameData,
            $: () => ({}),
            require: (id) => id === "../modrinthPackSafety" ? require(path.join(root, "modrinthPackSafety.js")) : require(id),
            RxCollector: {writeLog() {}},
            MESSAGES: {snapshots: {}},
            RxVersionsManager: {parseVersionID: id => ({type: id.split("-")[0], name: id.split("-").slice(1).join("-")})},
            RxModStore,
            RxModrinthCatalog: {
                loadersFor: l => [l],
                primaryFile: v => v.files[0],
                call: async (method, apiPath, body) => {
                    assert.equal(method, "POST");
                    assert.equal(apiPath, "/version_files/update");
                    assert.deepEqual(JSON.parse(JSON.stringify(body.game_versions)), ["1.21.4"]);
                    return {
                        [oldCompatSha1]: {
                            id: "ver-new",
                            version_number: "0.6.5",
                            files: [{filename: "sodium-1.21.4.jar", primary: true, url: "https://cdn.modrinth.com/sodium.jar", size: 20, hashes: {sha1: "b".repeat(40)}}]
                        }
                    };
                },
                download: async (file, dir) => {
                    fs.writeFileSync(path.join(dir, file.filename), Buffer.from("PK\x03\x04new-compat"));
                    return file.filename;
                }
            }
        });
        vm.runInContext(`${readJs("RxSnapshots")}\n${readJs("RxPacks")}\nthis.RxSnapshots = RxSnapshots; this.RxPacks = RxPacks;`, migCtx);
        const migRes = await migCtx.RxPacks.migrateVersion("survival", "fabric-1.21.4");
        assert.equal(migRes.updated, 1);
        assert.equal(migRes.disabled, 1);
        assert.equal(fs.existsSync(path.join(migModsDir, "sodium-1.21.4.jar")), true);
        assert.equal(fs.existsSync(path.join(migModsDir, "sodium-1.21.1.jar")), false);
        assert.equal(fs.existsSync(path.join(migModsDir, "old-only.jar.disabled")), true);
        const updatedManifest = JSON.parse(fs.readFileSync(path.join(packDir, "manifest.json"), "utf8"));
        assert.equal(updatedManifest.baseVersion.full, "fabric-1.21.4");
        assert.equal(migCtx.RxSnapshots.list(packDir).length, 1, "rollback snapshot created");

        // ---------- 5. RxCatalog: Forge shaders + search cache ----------
        let apiCalls = 0;
        const RxCatalog = loadClass("RxCatalog", {
            MESSAGES: {catalog: {}},
            RxVersionsManager: {getActiveVersion: () => "forge-1.20.1", parseVersionID: id => ({type: "forge", name: "1.20.1"})},
            RxHttp: {json: async () => { apiCalls++; return {hits: [{project_id: "p1"}], total_hits: 1}; }}
        });
        assert.deepEqual(JSON.parse(JSON.stringify(RxCatalog.shaderLoaders("forge"))), ["oculus", "optifine"]);
        const r1 = await RxCatalog.cachedSearch("query=sodium&limit=20");
        const r2 = await RxCatalog.cachedSearch("query=sodium&limit=20");
        assert.equal(apiCalls, 1, "second identical catalog search must hit in-memory cache");
        assert.equal(r1.total_hits, r2.total_hits);

        // ---------- 6. RxImport: Modrinth App profile detection ----------
        const mrRoot = path.join(temp, "ModrinthApp");
        const mrProfile = path.join(mrRoot, "profiles", "Fabulously Optimized");
        fs.mkdirSync(mrProfile, {recursive: true});
        fs.writeFileSync(path.join(mrProfile, "profile.json"), JSON.stringify({
            name: "Fabulously Optimized",
            game_version: "1.21.4",
            loader: "fabric",
            loader_version: "0.16.10"
        }));
        const RxImport = loadClass("RxImport", {GAME_DATA: gameData, MESSAGES: {settings: {import: {}}}});
        const mrFound = RxImport.instancesIn(mrRoot, "Modrinth App", "modrinth");
        assert.equal(mrFound.length, 1);
        assert.equal(mrFound[0].kind, "modrinth");
        assert.equal(mrFound[0].instance.game, "1.21.4");
        assert.equal(mrFound[0].instance.loader, "fabric");
        assert.equal(mrFound[0].instance.loaderVersion, "0.16.10");

        // ---------- 7. RxCurseForge.importLocalZipFallback ----------
        const cfZipPath = path.join(temp, "TestPack.zip");
        const zip = new AdmZip();
        zip.addFile("manifest.json", Buffer.from(JSON.stringify({
            name: "LocalCF",
            version: "1.0",
            minecraft: {version: "1.20.1", modLoaders: [{id: "forge-47.2.0", primary: true}]},
            overrides: "overrides",
            files: [{projectID: 123, fileID: 456, required: true}, {projectID: 789, fileID: 101, required: true}]
        })));
        zip.addFile("overrides/config/demo.txt", Buffer.from("hello-override"));
        zip.writeZip(cfZipPath);

        const cfGameData = path.join(temp, "cf-game");
        fs.mkdirSync(path.join(cfGameData, "modpacks"), {recursive: true});
        const cfCtx = vm.createContext({
            console, Buffer, Date, Math, JSON, URL, URLSearchParams, Map, Set,
            setTimeout, clearTimeout, crypto, path, fs, fsPromises, os,
            fsExtra: require("fs-extra"),
            GAME_DATA: cfGameData,
            $: () => ({}),
            RxCollector: {writeLog() {}},
            MESSAGES: {packs: {curseforge: {}}},
            RxUtils: {unpackArchive: async (src, dst) => { new AdmZip(src).extractAllTo(dst, true); }},
            RxPacks: {
                safety: () => require(path.join(root, "modrinthPackSafety.js")),
                modpackCleanID: name => name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
                writeModpackManifest: (id, data) => fs.writeFileSync(path.join(cfGameData, "modpacks", id, "manifest.json"), JSON.stringify(data))
            }
        });
        vm.runInContext(`${readJs("RxCurseForge")}\nthis.RxCurseForge = RxCurseForge;`, cfCtx);
        const cfRes = await cfCtx.RxCurseForge.importLocalZipFallback(cfZipPath);
        assert.equal(cfRes.loaderType, "forge");
        assert.equal(cfRes.gameVersion, "1.20.1");
        assert.equal(cfRes.missingModsCount, 2);
        assert.equal(fs.readFileSync(path.join(cfGameData, "modpacks", cfRes.packId, "config", "demo.txt"), "utf8"), "hello-override");

        // ---------- 8. Instant repeat launch bypasses blocking splash ----------
        let splashHidden = false;
        const onbCtx = vm.createContext({
            console, setTimeout, clearTimeout, setInterval, clearInterval,
            IS_APP_IN_TEST: false,
            Rx5: {},
            RxUI: {},
            RxConfig: {read: (key, def) => key === "onboarding5" ? true : def},
            $: () => ({
                hide: () => { splashHidden = true; },
                removeClass: () => {},
                addClass: () => { throw new Error("Splash must not mount on default repeat launch"); }
            })
        });
        vm.runInContext(readJs("Rx5Onboarding"), onbCtx);
        onbCtx.RxUI.startLoadScreenAnimation();
        assert.equal(splashHidden, true, "repeat launch immediately hides splash and opens Home");

        console.log("v5.2.0 feature tests passed");
    } finally {
        fs.rmSync(temp, {recursive: true, force: true});
    }
})();
