// Папки сборок: сборка лежит только в одной, порядок при фильтре не ломается, новые сборки попадают в открытую папку
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const config = {};
const context = {crypto, console, MESSAGES: {packFolders: {}}, $: () => {}, RxConfig: {
    read: (key, fallback) => (key in config ? JSON.parse(JSON.stringify(config[key])) : fallback), write: (key, value) => { config[key] = JSON.parse(JSON.stringify(value)); }}};
vm.createContext(context);
vm.runInContext(`${fs.readFileSync(path.join(__dirname, "../web/js/RxPackFolders.js"), "utf8")}\nthis.RxPackFolders = RxPackFolders;`, context);
const {RxPackFolders} = context;
const plain = value => JSON.parse(JSON.stringify(value));

const friends = RxPackFolders.create("  С   друзьями "), tech = RxPackFolders.create("Техно");
assert.equal(friends.name, "С друзьями");
assert.equal(RxPackFolders.create("техно").id, tech.id, "the same name opens the existing folder");
assert.equal(RxPackFolders.create("   "), null);
RxPackFolders.move("a", friends.id);
RxPackFolders.move("a", tech.id);
RxPackFolders.move("b", tech.id);
assert.deepEqual(plain(RxPackFolders.list().map(folder => folder.packs)), [[], ["a", "b"]]);
RxPackFolders.forget("a");
assert.equal(RxPackFolders.of("a"), null);

// Перетащили c на место a, пока b и d спрятаны фильтром
assert.deepEqual(plain(RxPackFolders.mergeOrder(["a", "b", "c", "d", "e"], ["c", "a", "e"])), ["c", "b", "a", "d", "e"]);

RxPackFolders.active = friends.id;
RxPackFolders.adopt(["a", "b"]);
assert.equal(RxPackFolders.of("a"), null, "opening the page moves nothing");
RxPackFolders.adopt(["a", "b", "new"]);
assert.equal(RxPackFolders.of("new").id, friends.id);
RxPackFolders.known = null;
RxPackFolders.adopt(["a", "b", "new", "fromCatalog"]);
assert.equal(RxPackFolders.of("fromCatalog"), null);

assert.equal(RxPackFolders.matches("выживание с друзьями fabric 1.21.4", "ДРУЗ 1.21"), true);
assert.equal(RxPackFolders.matches("техно neoforge 1.21.1", "fabric"), false);
config.packFolders = [null, {id: "x"}, {id: "ok", name: "Ок", packs: [1, "p"]}, "junk"];
assert.deepEqual(plain(RxPackFolders.list()), [{id: "ok", name: "Ок", packs: ["p"]}]);
config.packFolders = "broken";
assert.deepEqual(plain(RxPackFolders.list()), []);
console.log("Build folder tests passed");
