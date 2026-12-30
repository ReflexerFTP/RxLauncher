// FPS после игры: разбор строк агента, средний и 1 %, история по сборкам, сравнение с прошлым разом
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-fps-"));
const game = path.join(temp, "game");
fs.mkdirSync(path.join(game, "mods"), {recursive: true});
fs.mkdirSync(path.join(game, "config"));
const mod = name => fs.writeFileSync(path.join(game, "mods", name), "PK\u0003\u0004");
["sodium-fabric-0.6.13+mc1.21.4.jar", "lithium-fabric-0.15.0+mc1.21.4.jar", "old-mod-1.0.jar.disabled"].forEach(mod);
fs.writeFileSync(path.join(game, "options.txt"), "version:4189\r\nrenderDistance:12\r\nsimulationDistance:10\r\nmaxFps:260\r\nenableVsync:false\r\ngraphicsMode:1\r\n");

const config = {}, toasts = [];
const context = {
    path, fs, USERDATA_PATH: temp, console, Date, MESSAGES: {fps: JSON.parse(read("web/languages/ru.json")).translations.fps, commons: {close: "x"}},
    RxConfig: {read: (key, fallback) => (key in config ? config[key] : fallback)}, RxCollector: {writeLog: () => {}},
    RxToasts: {create: (...args) => toasts.push(args)}, RxTranslator: {getCurrentLanguage: () => "ru"},
    Rx5: {plural: (count, forms) => (count % 10 === 1 && count % 100 !== 11 ? forms[0] : count % 10 > 1 && count % 10 < 5 ? forms[1] : forms[2])},
    RxModsManager: {listJars: dir => fs.readdirSync(dir).map(name => ({name}))}
};
vm.createContext(context);
vm.runInContext(`${read("web/js/RxFps.js")}\nthis.RxFps = RxFps;`, context);
const {RxFps} = context;
const plain = value => JSON.parse(JSON.stringify(value));
const token = "a1b2c3d4e5f60708";
const bucketOf = ms => Math.floor(Math.log(ms / .25) * 6 / Math.log(2)); // как в FrameService.java
const line = (fps, freezes = 0, seconds = 10) => {
    const frames = fps * seconds, slow = Math.round(frames * .02);
    return `[RxStats:${token}] FPS ms=${seconds * 1000} n=${frames} fz=${freezes} mx=300 b=${bucketOf(1000 / fps)}:${frames - slow},${bucketOf(25)}:${slow}`;
};
const play = (fps, minutes = 3, clients = 1, freezes = 0) => {
    RxFps.begin(token, game);
    for (let i = 0; i < minutes * 6; i++) RxFps.feed(`игра\n${line(fps, i === 0 ? freezes : 0)}\r\nещё строка`, clients);
    return RxFps.finish(token, "pack-survival", game);
};

// Имена модов: версия и загрузчик в названии не считаются другим модом
assert.deepEqual(plain(RxFps.modName("sodium-fabric-0.6.13+mc1.21.4.jar")), ["sodium", "Sodium", "0.6.13+mc1.21.4"]);
assert.deepEqual(plain(RxFps.modName("Xaeros_Minimap_25.2.0_Fabric_1.21.4.jar")).slice(0, 2), ["xaeros-minimap", "Xaeros Minimap"]);
assert.deepEqual(plain(RxFps.modName("3dskinlayers-fabric-1.7.4.jar")).slice(0, 2), ["3dskinlayers", "3dskinlayers"]);
assert.deepEqual(plain(RxFps.modName("jei.jar")), ["jei", "Jei", ""]);
assert.deepEqual(Object.keys(RxFps.describe(game).mods), ["lithium", "sodium"], "disabled mods are not in the game");

// Чужие и испорченные строки
assert.equal(RxFps.parse("[RxStats:zz] FPS ms=1 n=1 fz=0 mx=1 b=1:1"), null);
assert.equal(RxFps.parse(`<Player> [RxStats:${token}] FPS ms=10000 n=9 fz=0 mx=1 b=1:1`), null, "chat cannot fake the line");
RxFps.feed(line(100));
assert.equal(RxFps.finish(token, "pack-survival", game), null, "no session, nothing to save");

// Первый замер — не с чем сравнить
let result = play(150, 3, 1, 3);
assert.equal(result.previous, null);
assert.equal(result.record.avg, 150);
assert.equal(result.record.sec, 180);
assert.equal(result.record.fz, 3);
assert.ok(result.record.low >= 37 && result.record.low <= 43, `1% low is about 40, got ${result.record.low}`);

// Меньше двух минут и два клиента разом — не замер
assert.equal(play(150, 1), null);
assert.equal(play(150, 3, 2), null);

// Добавили один мод — виноват он
mod("iris-fabric-1.8.8+mc1.21.4.jar");
result = play(130);
assert.equal(RxFps.verdict(result.previous, result.record), "С модом «Iris» стало на 20 FPS меньше.");
// Обновили мод: разница в пределах шума
fs.renameSync(path.join(game, "mods", "sodium-fabric-0.6.13+mc1.21.4.jar"), path.join(game, "mods", "sodium-fabric-0.7.0+mc1.21.4.jar"));
result = play(133);
assert.deepEqual(plain(RxFps.changes(result.previous, result.record)).map(item => [item.kind, item.name]), [["updated", "Sodium"]]);
assert.equal(RxFps.verdict(result.previous, result.record), "Как и в прошлый раз.");
// Шейдеры и дальность сразу — называем обе причины
fs.writeFileSync(path.join(game, "config", "iris.properties"), "enableShaders=true\nshaderPack=Complementary.zip\n");
fs.writeFileSync(path.join(game, "options.txt"), "renderDistance:24\nsimulationDistance:10\nmaxFps:260\nenableVsync:false\ngraphicsMode:1\n");
result = play(60);
assert.equal(RxFps.verdict(result.previous, result.record), "На 73 FPS меньше, чем в прошлый раз. Изменилось: шейдеры «Complementary», прорисовка 12 → 24.");

// Ограничение кадров
assert.equal(RxFps.capped({avg: 119, set: {limit: 120}}), true);
assert.equal(RxFps.capped({avg: 80, set: {limit: 120}}), false);
assert.equal(RxFps.capped({avg: 143, set: {limit: "vsync"}}), true);
assert.equal(RxFps.capped({avg: 400, set: {limit: 260}}), false);

// Уведомление и история на диске
RxFps.report("pack-survival", result);
assert.equal(toasts[0][0], "60 FPS в среднем, без фризов");
RxFps.cache = null;
assert.equal(RxFps.last("pack-survival").avg, 60);
for (let i = 0; i < 15; i++) play(100 + i);
assert.equal(RxFps.read()["pack-survival"].length, RxFps.KEEP);
fs.writeFileSync(RxFps.file(), "{broken");
RxFps.cache = null;
assert.deepEqual(plain(RxFps.read()), {});

// Выключили замер — ничего не собираем
config.fpsMeter = false;
assert.equal(play(100), null);
fs.rmSync(temp, {recursive: true, force: true});
console.log("FPS tests passed");
