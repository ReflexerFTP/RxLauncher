// Регрессионные тесты оптимизаций 5.1.1: минимум синхронных записей, мгновенный кэш версий, пропуск лишних stat
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-511-perf-"));
const readWeb = (name) => fs.readFileSync(path.join(root, "web", "js", `${name}.js`), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));

(async () => {
    // ---------- 1. RxConfig: read() не пишет на диск, write() пропускает дубли, writeDeferred() схлопывает запись ----------
    const cfgDir = path.join(temp, "cfg");
    fs.mkdirSync(cfgDir, {recursive: true});
    const cfgFile = path.join(cfgDir, "config.json");
    fs.writeFileSync(cfgFile, JSON.stringify({language: "ru"}), "utf8");

    let writeCalls = 0;
    const countedFs = {
        ...fs,
        writeFileSync: (...args) => { writeCalls++; return fs.writeFileSync(...args); }
    };
    const cfgCtx = vm.createContext({
        console, crypto, fs: countedFs, path, CONFIG_PATH: cfgFile, setTimeout, clearTimeout,
        window: {addEventListener() {}}
    });
    vm.runInContext(`${readWeb("RxConfig")}\nthis.RxConfig = RxConfig;`, cfgCtx, {filename: "RxConfig.js"});
    const RxConfig = cfgCtx.RxConfig;

    assert.equal(RxConfig.read("unsetKeyA", "fallbackA"), "fallbackA");
    assert.equal(RxConfig.read("unsetKeyB", 42), 42);
    assert.equal(RxConfig.read("language", "en"), "ru");
    assert.equal(writeCalls, 0, "RxConfig.read must never write to disk for missing keys");

    RxConfig.write("language", "ru");
    assert.equal(writeCalls, 0, "RxConfig.write must skip disk I/O when value is unchanged");

    RxConfig.write("language", "en");
    assert.equal(writeCalls, 1, "RxConfig.write must persist when value changes");

    RxConfig.writeDeferred("sfx5Volume", 10, 500);
    RxConfig.writeDeferred("sfx5Volume", 25, 500);
    RxConfig.writeDeferred("sfx5Volume", 70, 500);
    assert.equal(RxConfig.read("sfx5Volume", 0), 70, "deferred value must be visible immediately in memory");
    assert.equal(writeCalls, 1, "writeDeferred must not flush synchronously before delay");
    RxConfig.flush();
    assert.equal(writeCalls, 2, "RxConfig.flush must coalesce multiple deferred updates into one write");
    assert.equal(JSON.parse(fs.readFileSync(cfgFile, "utf8")).sfx5Volume, 70);

    // ---------- 2. RxPlayStats: getAllStats() не переписывает валидный файл при каждом старте ----------
    const statsDir = path.join(temp, "stats");
    fs.mkdirSync(statsDir, {recursive: true});
    let statsWrites = 0;
    const statsFs = {
        ...fs,
        writeFileSync: (...args) => { statsWrites++; return fs.writeFileSync(...args); }
    };
    const statsCtx = vm.createContext({
        console, Buffer, crypto, fs: statsFs, path, require,
        USERDATA_PATH: statsDir,
        RxConfig: {read: (_k, fallback) => fallback},
        RxCollector: {writeLog() {}},
        document: {dispatchEvent() {}},
        CustomEvent: class { constructor(type) { this.type = type; } },
        setInterval: () => 1, clearInterval() {}, setTimeout, clearTimeout
    });
    vm.runInContext(`${readWeb("RxPlayStats")}\nthis.RxPlayStats = RxPlayStats;`, statsCtx, {filename: "RxPlayStats.js"});
    const RxPlayStats = statsCtx.RxPlayStats;

    // Первый запуск — создаёт и мигрирует файл (1 запись)
    RxPlayStats.getAllStats();
    assert.equal(statsWrites, 1, "first load should initialize storage");
    // Повторная загрузка чистого валидного файла — 0 записей
    RxPlayStats.data = null;
    RxPlayStats.getAllStats();
    assert.equal(statsWrites, 1, "subsequent clean startup must not rewrite play-statistics.json");

    // ---------- 3. RxVersionsManager: getCachedPreparedVersions() работает мгновенно без сети ----------
    const gameDir = path.join(temp, "game");
    fs.mkdirSync(path.join(gameDir, "cache"), {recursive: true});
    fs.mkdirSync(path.join(gameDir, "versions", "fabric-1.21.4"), {recursive: true});
    fs.writeFileSync(
        path.join(gameDir, "cache", "rxlauncher-versions.json"),
        JSON.stringify({vanilla: ["1.21.4", "1.20.1"], fabric: ["1.21.4"], forge: [], neoforge: [], quilt: [], forgeOptiFine: []}),
        "utf8"
    );
    const verCtx = vm.createContext({
        console, fs, path, performance,
        GAME_DATA: gameDir,
        MESSAGES: {commons: {version: "Версия"}},
        RxCollector: {writeLog() {}},
        RxPacks: {getPacksList: () => []},
        RxConfig: {read: (_k, fb) => fb, write: () => true},
        RxVersionsUI: {getVersionsTypeSelected: () => ["release"]},
        RxUtils: {promiseWithTimeout: (p) => p}
    });
    vm.runInContext(`${readWeb("RxVersionsManager")}\nthis.RxVersionsManager = RxVersionsManager;`, verCtx, {filename: "RxVersionsManager.js"});
    const cached = plain(verCtx.RxVersionsManager.getCachedPreparedVersions());
    assert.deepEqual(cached.map(v => v.id), ["vanilla-1.21.4", "fabric-1.21.4", "vanilla-1.20.1"]);
    assert.equal(cached.find(v => v.id === "fabric-1.21.4").installed, true);
    assert.equal(cached.find(v => v.id === "vanilla-1.20.1").installed, false);

    // ---------- 4. RxGameFiles.missingFiles: 24 потока и 0 stat() для найденных файлов из rxList ----------
    let statCalls = 0;
    const filesCtx = vm.createContext({
        console, fs, path, process, URL,
        fsPromises: {
            rxList: async (dir) => {
                if (dir.endsWith("ab")) return [
                    {name: "ab01", kind: "file", size: 100},
                    {name: "ab02", kind: "file", size: 200},
                    {name: "ablink", kind: "symlink", size: 0}
                ];
                return [];
            },
            stat: async (target) => {
                statCalls++;
                if (target.endsWith("ablink")) return {isFile: () => true, size: 55};
                const err = new Error("ENOENT");
                err.code = "ENOENT";
                throw err;
            }
        },
        RxConfig: {read: (_k, fb) => fb}
    });
    vm.runInContext(`${readWeb("RxGameFiles")}\nthis.RxGameFiles = RxGameFiles;`, filesCtx, {filename: "RxGameFiles.js"});
    const RxGameFiles = filesCtx.RxGameFiles;
    assert.equal(RxGameFiles.CONCURRENCY, 24);

    // Уже существующие файлы ab01 и ab02 НЕ вызывают stat(); symlink и отсутствующий ab03 — проверяются через stat()
    const missingNormal = await RxGameFiles.missingFiles([
        {path: path.join(temp, "ab", "ab01"), size: 100},
        {path: path.join(temp, "ab", "ab02"), size: 200},
        {path: path.join(temp, "ab", "ab03"), size: 300},
        {path: path.join(temp, "ab", "ablink"), size: 55}
    ]);
    assert.equal(statCalls, 2, "present files from rxList must skip stat; only symlink and absent entries fall back");
    assert.deepEqual(missingNormal.map(i => path.basename(i.path)), ["ab03"]);

    // ---------- 5. RxTranslator: кэш JSON языка в памяти ----------
    let langReads = 0;
    const langFs = {
        ...fs,
        readFileSync: (...args) => { langReads++; return fs.readFileSync(...args); }
    };
    const trCtx = vm.createContext({
        console, fs: langFs, path, __dirname: path.join(root, "web"), global: {},
        navigator: {language: "ru-RU"},
        RxConfig: {read: () => "ru", write: () => true}
    });
    vm.runInContext(`${readWeb("RxTranslator")}\nthis.RxTranslator = RxTranslator;`, trCtx, {filename: "RxTranslator.js"});
    const RxTranslator = trCtx.RxTranslator;
    RxTranslator.getCurrentLanguageData();
    RxTranslator.getCurrentLanguageData();
    RxTranslator.getCurrentLanguageData();
    assert.equal(langReads, 1, "language JSON must be read and parsed only once per language");

    console.log("v5.1.1 performance optimization tests passed");
})().catch((error) => {
    console.error(error);
    process.exitCode = 1;
}).finally(() => {
    fs.rmSync(temp, {recursive: true, force: true});
});
