// Иконки-блоки: каждой версии — свой блок, текстуры берутся и из старых клиентов (1.12.2), и частями с серверов Mojang
const assert = require("assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const zlib = require("zlib");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

// Настоящий ZIP со сжатием — как client.jar
const zip = (files) => {
    const locals = [], central = [];
    let offset = 0;
    for (const [name, data] of Object.entries(files)) {
        const packed = zlib.deflateRawSync(data), file = Buffer.from(name), local = Buffer.alloc(30), entry = Buffer.alloc(46), crc = zlib.crc32(data);
        local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(file.length, 26);
        entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(crc, 16);
        entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(file.length, 28); entry.writeUInt32LE(offset, 42);
        locals.push(local, file, packed); central.push(entry, file);
        offset += 30 + file.length + packed.length;
    }
    const directory = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(files).length;
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
};

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-blocks-"));
const requests = [];
let client = null, brokenSource = "";
const http = async (url, options = {}) => {
    requests.push([url, options.headers?.Range || ""]);
    if (brokenSource && url.startsWith(brokenSource)) return {ok: true, status: 200, body: Buffer.alloc(10)};
    const [, from, to] = /bytes=(\d+)-(\d+)/.exec(options.headers?.Range || "") || [];
    assert.ok(from !== undefined, "client.jar must never be downloaded whole");
    assert.ok(Number(to) - Number(from) + 1 <= options.maxBytes);
    return {ok: true, status: 206, body: client.subarray(Number(from), Number(to) + 1)};
};
const context = vm.createContext({
    require, fs, path, Buffer, console, URL, Blob, Response, DecompressionStream, setTimeout, clearTimeout, Date, $: () => {}, document: {}, window: {},
    GAME_DATA: temp, pathToFileURL: require("url").pathToFileURL, RxTranslator: {getCurrentLanguage: () => "ru"},
    fsPromises: {...fs.promises, rxList: async (dir) => fs.readdirSync(dir, {recursive: true}).map(name => {
        const stat = fs.statSync(path.join(dir, name));
        return {name: String(name), kind: stat.isDirectory() ? "dir" : "file", size: stat.isDirectory() ? 0 : 2 * 1024 * 1024};
    })},
    RxVersionsManager: {compareGameVersions: (a, b) => a.localeCompare(b, "en", {numeric: true})},
    RxModMeta: {readEntries: require("../archiveMetadata").readEntries},
    RxGameFiles: {urls: url => [url, url.replace("https://", "https://mirror.test/")]},
    RxHttp: {
        request: http,
        json: async (url) => url.includes("version_manifest")
            ? {latest: {release: "9.9"}, versions: [{id: "9.9-pre1", url: "x"}, {id: "9.9", url: "https://meta.test/9.9.json"}]}
            : {downloads: {client: {url: "https://data.test/client.jar", size: client.length}}}
    },
    RxCollector: {writeLog: () => {}}, RxPrivacy: {isParanoid: () => false}, RxNetwork: {check: async () => true}
});
const source = read("web/js/RxBlockIcons.js");
vm.runInContext(`${source.slice(0, source.lastIndexOf("}") + 1)}\nthis.RxBlockIcons = RxBlockIcons;`, context);
const {RxBlockIcons} = context;

(async () => {
    // ---------- у каждой версии свой блок ----------
    const block = RxBlockIcons.forVersion;
    assert.equal(block("1.12.2"), "glazed_terracotta");
    assert.equal(block("1.8.9"), "prismarine");
    assert.equal(block("1.7.10"), "podzol");
    assert.equal(block("1.16.5"), "crimson_nylium");
    assert.equal(block("1.21"), "crafter");
    assert.equal(block("1.21.4"), "creaking_heart");
    assert.equal(block("1.21.11"), "hay_block");
    assert.equal(block("1.21.10"), "copper_bulb");
    assert.equal(block("1.20.1"), "cherry_log");
    assert.equal(block("1.0"), "nether_bricks");
    assert.equal(block("25w14a"), "command_block");
    assert.equal(block("b1.7.3"), "cobblestone");
    assert.equal(block("26.1"), "grass_block");
    for (const value of [undefined, null, "", "none"]) assert.equal(block(value), "grass_block");
    const minors = new Set(RxBlockIcons.RELEASES.map(item => item[0]));
    for (let minor = 0; minor <= 21; minor++) assert.ok(minors.has(minor) && block(`1.${minor}`) !== "grass_block", `1.${minor} has its own block`);
    const releaseBlocks = RxBlockIcons.RELEASES.map(item => item[2]);
    assert.equal(new Set(releaseBlocks).size, releaseBlocks.length, "versions do not share blocks");
    for (const key of [...releaseBlocks, ...RxBlockIcons.DEFAULTS]) assert.ok(RxBlockIcons.BLOCKS[key], `unknown block ${key}`);
    for (const [key, value] of Object.entries(RxBlockIcons.BLOCKS)) assert.ok(value.top && value.ru, `${key} needs textures and a name`);
    const names = RxBlockIcons.textureNames();
    for (const name of Object.keys(RxBlockIcons.LEGACY)) assert.ok(names.includes(name), `legacy name for an unused texture ${name}`);
    assert.deepEqual([[12, 0], [8, 0], [7, 0], [21, 0], [21, 11], [1, 0], [0, 0]].map(item => RxBlockIcons.releaseLabel(item)), ["1.12.2", "1.8.9", "1.7.10", "1.21", "1.21.11", "1.1", "1.0"]);

    // ---------- блок сборки: только из тех, что уже нарисованы ----------
    RxBlockIcons.keys = ["tnt"];
    for (const id of ["a", "b", "сборка", "pack_12"]) assert.equal(RxBlockIcons.forSeed(id), "tnt");
    RxBlockIcons.keys = [];
    assert.ok(RxBlockIcons.DEFAULTS.includes(RxBlockIcons.forSeed("a")));

    // ---------- старый клиент 1.12.2 и новый вместе ----------
    const install = (name, files) => {
        fs.mkdirSync(path.join(temp, "versions", name), {recursive: true});
        fs.writeFileSync(path.join(temp, "versions", name, `${name}.jar`), zip(files));
    };
    install("1.12.2", {
        "assets/minecraft/textures/blocks/grass_top.png": Buffer.from("old grass top"),
        "assets/minecraft/textures/blocks/grass_side.png": Buffer.from("old grass side"),
        "assets/minecraft/textures/blocks/planks_oak.png": Buffer.from("old planks"),
        "assets/minecraft/textures/blocks/bookshelf.png": Buffer.from("old bookshelf"),
        "assets/minecraft/textures/blocks/glazed_terracotta_light_blue.png": Buffer.from("old glazed"),
        "assets/minecraft/textures/items/apple.png": Buffer.from("not a block")
    });
    let result = await RxBlockIcons.readTextures();
    assert.equal(String(result.textures.grass_block_top), "old grass top");
    assert.equal(String(result.textures.light_blue_glazed_terracotta), "old glazed");
    assert.equal(Object.keys(result.textures).length, 5);
    let missing = RxBlockIcons.missing(result.textures);
    for (const key of ["grass_block", "bookshelf", "oak_planks", "glazed_terracotta"]) assert.ok(!missing.includes(key), `${key} is available in 1.12.2`);
    assert.ok(missing.includes("cherry_log"));
    install("1.20.1", {"assets/minecraft/textures/block/grass_block_top.png": Buffer.from("new grass top"), "assets/minecraft/textures/block/cherry_log.png": Buffer.from("cherry")});
    result = await RxBlockIcons.readTextures();
    assert.equal(String(result.textures.grass_block_top), "new grass top", "newer client wins");
    assert.equal(String(result.textures.grass_block_side), "old grass side", "older client fills the gaps");
    assert.deepEqual([...result.sources], ["1.20.1:2", "1.12.2:4"]);

    // ---------- с сервера — только нужные куски client.jar ----------
    client = zip({
        "a/first.class": require("crypto").randomBytes(300 * 1024),
        "assets/minecraft/textures/block/cherry_log.png": Buffer.from("cherry side ".repeat(50)),
        "assets/minecraft/textures/block/cherry_log_top.png": Buffer.from("cherry top"),
        "z/big.class": require("crypto").randomBytes(2 * 1024 * 1024),
        "assets/minecraft/textures/block/tnt_top.png": Buffer.from("tnt top")
    });
    const check = (remote) => {
        assert.deepEqual(Object.keys(remote.textures).sort(), ["cherry_log", "cherry_log_top", "tnt_top"]);
        assert.equal(String(remote.textures.cherry_log), "cherry side ".repeat(50));
        assert.equal(remote.source, "Mojang 9.9:3");
    };
    check(await RxBlockIcons.readRemote(["cherry_log", "cherry_log_top", "tnt_top", "no_such_texture"]));
    const loaded = requests.reduce((sum, [, range]) => { const [from, to] = range.slice(6).split("-").map(Number); return sum + to - from + 1; }, 0);
    assert.ok(loaded < 200 * 1024, `too much downloaded: ${loaded}`);
    // Источник, который не отдаёт части файла, пропускается
    requests.length = 0;
    brokenSource = "https://data.test/";
    check(await RxBlockIcons.readRemote(["cherry_log", "cherry_log_top", "tnt_top"]));
    assert.ok(requests.some(([url]) => url.startsWith("https://mirror.test/")));
    brokenSource = "https://";
    await assert.rejects(RxBlockIcons.readRemote(["cherry_log"]));

    // ---------- без разрешения на сеть ничего не запрашивается ----------
    context.RxPrivacy.isParanoid = () => true;
    assert.equal(await RxBlockIcons.canDownload(), false);
    console.log("block icons test passed");
})().finally(() => fs.rmSync(temp, {recursive: true, force: true})).catch(error => { console.error(error); process.exitCode = 1; });
