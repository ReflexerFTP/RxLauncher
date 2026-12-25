// Плавный запуск: короткие хеши считаются без ядра, сборки и версии читаются пачкой, настройки не теряются
const assert = require("assert/strict");
const fs = require("fs");
const nodeCrypto = require("crypto");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

// ---------- хеши на месте совпадают с Node, большие данные уходят в ядро ----------
{
    const modules = {};
    let coreCalls = 0;
    const context = {
        __rxDefine: (name, factory) => { modules[name] = factory; },
        crypto: nodeCrypto.webcrypto, window: {}, setTimeout, clearTimeout, console, URL, URLSearchParams, TextDecoder, TextEncoder,
        Uint32Array, Uint8Array, Math, Array
    };
    context.globalThis = context;
    vm.runInNewContext(read("tauri/runtime/node-misc.js"), context);
    const module = {exports: {}};
    modules.crypto(module, module.exports, name => name === "buffer" ? {Buffer} : {
        syncValue: (_op, {algorithm}, data) => { coreCalls++; return nodeCrypto.createHash(algorithm).update(data).digest("hex"); }
    });
    const samples = ["", "a", "сборка", ...[54, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 1000, 4096].map(size => "x".repeat(size))];
    for (const algorithm of ["sha1", "sha256"]) {
        for (const text of samples) {
            assert.equal(module.exports.createHash(algorithm).update(text).digest("hex"), nodeCrypto.createHash(algorithm).update(text).digest("hex"), `${algorithm}(${text.length})`);
        }
        const bytes = nodeCrypto.randomBytes(777);
        assert.equal(module.exports.createHash(algorithm).update(bytes).digest("base64url"), nodeCrypto.createHash(algorithm).update(bytes).digest("base64url"));
    }
    assert.equal(coreCalls, 0, "short data must not go to the core");
    const large = nodeCrypto.randomBytes(5000);
    assert.equal(module.exports.createHash("sha1").update(large).digest("hex"), nodeCrypto.createHash("sha1").update(large).digest("hex"));
    assert.equal(module.exports.createHash("md5").update("a").digest("hex"), nodeCrypto.createHash("md5").update("a").digest("hex"));
    assert.equal(coreCalls, 2);
}

// ---------- события ядра: отписка только от своего канала ----------
{
    const active = new Map();
    const module = {exports: {}};
    const bridge = {
        listen: (channel, fn) => {
            const key = {channel, fn};
            active.set(key, fn);
            return () => active.delete(key);
        },
        syncValue: () => null, value: async () => null
    };
    vm.runInNewContext(`(function (module, exports, require) {${read("tauri/runtime/electron.js")}\n})`, {window: {}, console, setTimeout, clearTimeout, Promise})(
        module, module.exports, name => name.includes("bridge") ? bridge : {});
    const {ipcRenderer} = module.exports;
    const listener = () => {};
    ipcRenderer.on("a", listener);
    ipcRenderer.on("b", listener);
    ipcRenderer.on("b", () => {});
    ipcRenderer.removeListener("a", listener);
    assert.deepEqual([...active.keys()].map(key => key.channel), ["rx:b", "rx:b"]);
    ipcRenderer.on("a", listener);
    ipcRenderer.removeAllListeners("b");
    assert.deepEqual([...active.keys()].map(key => key.channel), ["rx:a"]);
    let calls = 0;
    ipcRenderer.once("c", () => { calls++; });
    for (const [key, fn] of [...active]) if (key.channel === "rx:c") { fn("x"); fn("x"); }
    assert.equal([...active.keys()].filter(key => key.channel === "rx:c").length, 0);
    assert.ok(calls >= 1);
}

// ---------- настройки: объект, исправленный на месте, доходит до диска; одинаковое не пишется ----------
{
    const files = new Map([["config.json", JSON.stringify({theme: {mode: "dark", color: "red"}, list: [1]})]]);
    let writes = 0;
    const context = {
        CONFIG_PATH: "config.json", console, crypto: nodeCrypto.webcrypto, path, setTimeout, clearTimeout,
        fs: {
            readFileSync: file => files.get(file),
            writeFileSync: (file, data) => { writes++; files.set(file, data); },
            renameSync: (from, to) => { files.set(to, files.get(from)); files.delete(from); },
            unlinkSync: file => files.delete(file)
        }
    };
    const RxConfig = vm.runInNewContext(`${read("web/js/RxConfig.js")}\nRxConfig;`, context);
    const list = RxConfig.read("list", []);
    list.push(2);
    RxConfig.write("list", list);
    assert.deepEqual(JSON.parse(files.get("config.json")).list, [1, 2]);
    const before = writes;
    RxConfig.write("list", list);
    RxConfig.write("flag", undefined);
    assert.equal(writes, before, "unchanged config must not be written again");
}

// ---------- сборки: сведения без списка файлов, фоновое чтение не затирает свежие изменения ----------
(async () => {
    const manifests = {one: {id: "one", displayName: "One", baseVersion: {number: "1.21"}, files: [{path: "mods/a.jar"}]}, two: {id: "two", displayName: "Two", files: []}};
    let syncReads = 0;
    let gate = Promise.resolve();
    const nameOf = file => file.split(/[\\/]/).at(-2);
    const context = {
        GAME_DATA: "game", path, console, crypto: nodeCrypto.webcrypto, setTimeout, clearTimeout,
        RxCollector: {writeLog: () => {}},
        fs: {
            readFileSync: file => { syncReads++; return JSON.stringify(manifests[nameOf(file)]); },
            readdirSync: () => Object.keys(manifests),
            existsSync: () => true
        },
        fsPromises: {
            readdir: async () => Object.keys(manifests),
            readFile: async file => { const text = JSON.stringify(manifests[nameOf(file)]); await gate; return text; }
        }
    };
    const RxPacks = vm.runInNewContext(`${read("web/js/RxPacks.js")}\nRxPacks;`, context);
    assert.equal(await RxPacks.warmup(), true);
    assert.deepEqual([...RxPacks.getPacksList()], ["one", "two"]);
    const info = RxPacks.getPackInfo("one");
    assert.equal(info.displayName, "One");
    assert.equal(info.files, undefined);
    info.baseVersion.number = "changed";
    assert.equal(RxPacks.getPackInfo("one").baseVersion.number, "1.21", "callers must not share the cached object");
    assert.equal(RxPacks.getModpackManifest("one").files.length, 1);
    assert.equal(syncReads, 0, "after warmup nothing is read synchronously");

    let open;
    gate = new Promise(resolve => { open = resolve; });
    const slow = RxPacks.warmup();
    manifests.one.displayName = "Renamed";
    await Promise.resolve();
    RxPacks.forgetManifest("one");
    open();
    assert.equal(await slow, false, "a stale background read must be dropped");
    assert.equal(RxPacks.getPackInfo("one").displayName, "Renamed");

    console.log("smoothStartup: ok");
})().catch(error => { console.error(error); process.exit(1); });
