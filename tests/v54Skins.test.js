// Скины: коллекция на диске, аргумент для агента, загрузка в Mojang, развёртка 3D-модели
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const userdata = fs.mkdtempSync(path.join(os.tmpdir(), "rx-skins-"));
const id = "a".repeat(40), other = "b".repeat(40);
fs.mkdirSync(path.join(userdata, "skins"), {recursive: true});
fs.writeFileSync(path.join(userdata, "skins", `${id}.png`), "png");
fs.writeFileSync(path.join(userdata, "skins", "library.json"), JSON.stringify({
    items: [{id, name: "Мой", model: "slim", added: 1}, {id: other, name: "Файл пропал", model: "classic"}, {id: "../../config", name: "чужой путь"}, null],
    worn: {steve_1: id, alex: other, "bad nick": id, ghost: "../../config"}
}));
const files = new Set();
const config = {rxCapesInGame: false, rxBadgeInGame: false};
const context = {
    path, Buffer, USERDATA_PATH: userdata, SITE_URL: "https://rxlauncher.xyz", GAME_DATA: "C:/Game", __dirname: "C:/App/web", MESSAGES: {skins: {errors: {}}},
    fs: {...fs, copyFileSync: (from, to) => files.add(to), mkdirSync: () => {}},
    require: name => (name === "crypto" ? crypto : null), $: () => {},
    RxConfig: {read: (key, fallback) => (key in config ? config[key] : fallback), write: () => {}},
    RxHttp: {isFileValid: async file => files.has(file)}, RxCollector: {writeLog: line => { context.log = line; }}, RxAccount: {isLoggedIn: () => false},
    RxAccountsManager: {getActiveAccount: () => "steve", getAccount: key => ({steve: {type: "local", nickname: "Steve_1"}, alex: {type: "local", nickname: "Alex"},
        ms: {type: "microsoft", nickname: "Steve_1"}, bad: {type: "local", nickname: "bad nick"}})[key] || null}
};
vm.createContext(context);
vm.runInContext(`${read("web/js/RxSkins.js")}\n${read("web/js/RxCapes.js")}\n${read("web/js/RxSkinView.js")}\nObject.assign(this, {RxSkins, RxCapes, RxSkinView});`, context);
const {RxSkins, RxCapes, RxSkinView} = context;
const plain = value => JSON.parse(JSON.stringify(value));

(async () => {
    // Записи без файла, чужие пути и неверные ники из library.json отбрасываются
    const library = plain(RxSkins.load());
    assert.deepEqual(library.items.map(item => item.id), [id]);
    assert.deepEqual(library.worn, {steve_1: id});

    // Аргумент агента: путь закодирован, поэтому кириллица и «;» в папке не ломают разбор
    const [model, encoded] = RxSkins.launchOption(context.RxAccountsManager.getAccount("steve")).split(":");
    assert.equal(model, "slim");
    assert.match(encoded, /^[A-Za-z0-9_-]+$/);
    assert.equal(Buffer.from(encoded, "base64url").toString("utf8"), path.join(userdata, "skins", `${id}.png`));
    for (const key of ["alex", "ms", "bad", "none"]) assert.equal(RxSkins.launchOption(context.RxAccountsManager.getAccount(key)), "", key);

    // Агент подключается и при выключенных плащах и значке; в журнал путь и ник не попадают
    const launch = await RxCapes.setupLaunch({customArgs: []}, "steve", null);
    assert.match(launch.customArgs[0], new RegExp(`;capes=off;badge=off;skin=slim:${encoded};join=lan;nick=Steve_1$`));
    assert.ok(context.log.includes("skin=on") && !context.log.includes(encoded) && !context.log.includes("Steve_1"));
    assert.deepEqual(plain((await RxCapes.setupLaunch({customArgs: []}, "alex", null)).customArgs), [], "no skin, capes off: no agent");

    // PNG: размер берётся из заголовка, остальное — не скин
    const header = Buffer.alloc(33);
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(header);
    header.writeUInt32BE(64, 16);
    header.writeUInt32BE(32, 20);
    assert.deepEqual(plain(RxSkins.pngSize(header)), {width: 64, height: 32});
    assert.equal(RxSkins.pngSize(Buffer.alloc(100)), null);
    assert.equal(RxSkins.pngSize(Buffer.alloc(3)), null);

    // Загрузка в Mojang: форма из двух полей
    const form = RxSkins.multipart(Buffer.from("PNGDATA"), "slim");
    const boundary = /^multipart\/form-data; boundary=(----rx[0-9a-f]{24})$/.exec(form.type)[1];
    const text = form.body.toString("latin1");
    assert.ok(text.startsWith(`--${boundary}\r\n`) && text.endsWith(`\r\nPNGDATA\r\n--${boundary}--\r\n`));
    assert.ok(text.includes('name="variant"\r\n\r\nslim\r\n') && text.includes('name="file"; filename="skin.png"\r\nContent-Type: image/png'));

    // Развёртка не выходит за 64×64, части слоёв не накладываются на соседние
    for (const slim of [false, true]) {
        const {data, parts} = RxSkinView.mesh(slim);
        assert.equal(parts.length, 12);
        assert.equal(data.length, 12 * 36 * 8);
        for (let i = 0; i < data.length; i += 8) assert.ok(data[i + 3] >= 0 && data[i + 3] <= 64 && data[i + 4] >= 0 && data[i + 4] <= 64);
        const taken = new Set();
        RxSkinView.boxes(slim).forEach(([, , , , w, h, d, u, v]) => {
            for (const [x, y, width, height] of [[u + d, v, w * 2, d], [u, v + d, 2 * (w + d), h]]) for (let a = x; a < x + width; a++) for (let b = y; b < y + height; b++) {
                assert.ok(!taken.has(a * 64 + b), `pixel ${a},${b} is used twice`);
                taken.add(a * 64 + b);
            }
        });
    }
    fs.rmSync(userdata, {recursive: true, force: true});
    console.log("Skin tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
