// Избранное в каталоге и перевод описаний: хранение, совместимость с версией, лимиты переводчика
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const home = fs.mkdtempSync(path.join(os.tmpdir(), "rx-fav-"));
const requests = [];
let answer = () => ({});
const context = {
    fs, path, crypto, console, Date, URLSearchParams, TextEncoder, USERDATA_PATH: home, MESSAGES: {favorites: {title: "Избранное", add: "В избранное", remove: "Убрать"}, translate: {}},
    RxCollector: {writeLog: () => {}}, RxTranslator: {getCurrentLanguage: () => "ru"},
    RxHttp: {json: async (url) => { requests.push(url); return answer(url); }}
};
vm.createContext(context);
for (const name of ["RxFavorites", "RxTextTranslate"]) vm.runInContext(`${fs.readFileSync(path.join(root, `web/js/${name}.js`), "utf8")}\nthis.${name} = ${name};`, context);
const {RxFavorites, RxTextTranslate} = context;
const plain = value => JSON.parse(JSON.stringify(value));

(async () => {
    const sodium = {project_id: "AANobbMI", slug: "sodium", title: "Sodium", description: "Rendering", author: "jellysquid3", downloads: 100, follows: 5,
        date_modified: "2026-01-01T00:00:00Z", versions: ["1.21.4", "1.20.1", "24w33a"], categories: ["fabric", "optimization"]};
    assert.equal(RxFavorites.toggle("mod", sodium), true);
    assert.equal(RxFavorites.toggle("mod", {...sodium, project_id: "gvQqBUqZ", title: "Lithium", downloads: 900, versions: ["1.20.1"]}), true);
    assert.equal(RxFavorites.toggle("modpack", {...sodium, project_id: "1KVo5zza", title: "Fabulously Optimized", categories: ["fabric"]}), true);
    assert.equal(RxFavorites.toggle("mod", {project_id: "../../evil", title: "x"}), false, "only Modrinth ids are stored");
    RxFavorites.items = null; // как после перезапуска
    assert.equal(RxFavorites.count("mod"), 2);
    assert.deepEqual(plain(RxFavorites.list("mod", {sort: "downloads"}).map(item => item.title)), ["Lithium", "Sodium"]);
    assert.deepEqual(plain(RxFavorites.list("mod", {query: "sod jelly"}).map(item => item.title)), ["Sodium"]);
    const [stored] = RxFavorites.list("mod", {query: "sodium"});
    assert.deepEqual(plain([stored.versions, stored.loaders, stored.categories]), [["1.21.4", "1.20.1"], ["fabric"], ["optimization"]]);
    assert.equal(RxFavorites.fits(stored, {game: "1.21.4"}, ["fabric"]), true);
    assert.equal(RxFavorites.fits(stored, {game: "1.21.4"}, ["neoforge"]), false);
    assert.equal(RxFavorites.fits(stored, {game: "1.8.9"}, ["fabric"]), false);
    assert.equal(RxFavorites.fits(RxFavorites.list("modpack")[0], {game: "1.8.9"}), true);

    // Свежие данные приходят не чаще раза в шесть часов; автор, которого в ответе нет, и дата добавления остаются
    assert.equal(await RxFavorites.refresh("mod"), false);
    assert.equal(requests.length, 0);
    RxFavorites.all().forEach(item => { item.checked = 0; });
    answer = () => [{id: "AANobbMI", slug: "sodium", title: "Sodium", description: "New", followers: 7, downloads: 101, updated: "2026-02-02T00:00:00Z", game_versions: ["1.21.11"], loaders: ["fabric", "neoforge"]}];
    assert.equal(await RxFavorites.refresh("mod"), true);
    const fresh = RxFavorites.list("mod", {query: "sodium"})[0];
    assert.deepEqual(plain([fresh.description, fresh.follows, fresh.author, fresh.at, fresh.versions]), ["New", 7, "jellysquid3", stored.at, ["1.21.11"]]);
    assert.equal(RxFavorites.toggle("mod", sodium), false);
    assert.equal(RxFavorites.has("AANobbMI"), false);
    assert.match(RxFavorites.buttonHtml('"><b>'), /data-favorite="&quot;&gt;&lt;b&gt;"/);

    // ---------- перевод ----------
    assert.equal(RxTextTranslate.needed("Adds new biomes and structures"), true);
    assert.equal(RxTextTranslate.needed("Добавляет биомы в Minecraft для Fabric"), false);
    assert.equal(RxTextTranslate.needed("Adds new biomes and structures", "en"), false);
    assert.equal(RxTextTranslate.needed("Dodaje nowe biomy i ulepsza generowanie świata, wspiera też różne mody", "pl"), false);
    assert.equal(RxTextTranslate.needed("1.21.4"), false);
    const long = `${"Биом ".repeat(300)}. Short one. ${"x".repeat(1200)}`;
    const parts = RxTextTranslate.split(long);
    assert.ok(parts.every(part => Buffer.byteLength(part) <= RxTextTranslate.MAX_BYTES));
    assert.equal(parts.join("").replace(/\s/g, ""), long.replace(/\s/g, ""), "nothing is lost");

    requests.length = 0;
    answer = () => ({responseData: {translatedText: "Добавляет &quot;биомы&quot; &amp; &#39;мобов&#39;"}, responseStatus: 200, quotaFinished: false});
    assert.equal(await RxTextTranslate.translate("Adds biomes and mobs"), "Добавляет \"биомы\" & 'мобов'");
    const url = new URL(requests[0]);
    assert.deepEqual([url.searchParams.get("langpair"), url.searchParams.get("q"), url.searchParams.has("de")], ["Autodetect|ru", "Adds biomes and mobs", false]);
    RxTextTranslate.cache = null;
    assert.equal(await RxTextTranslate.translate("Adds biomes and mobs"), "Добавляет \"биомы\" & 'мобов'");
    assert.equal(requests.length, 1, "a saved translation costs nothing");

    answer = () => ({responseData: {translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY"}, responseStatus: "429", quotaFinished: true});
    await assert.rejects(RxTextTranslate.translate("Another text"), error => error.code === "quota");
    answer = () => { throw Object.assign(new Error("HTTP 429"), {status: 429}); };
    await assert.rejects(RxTextTranslate.translate("Another text"), error => error.code === "quota");
    answer = () => ({responseData: {translatedText: "PLEASE SELECT TWO DISTINCT LANGUAGES"}, responseStatus: "403"});
    assert.equal(await RxTextTranslate.translate("Sodium"), "Sodium");
    answer = () => ({responseData: {translatedText: "QUERY LENGTH LIMIT EXCEEDED"}, responseStatus: "403", responseDetails: "QUERY LENGTH LIMIT EXCEEDED"});
    await assert.rejects(RxTextTranslate.translate("Broken"), error => !error.code);
    console.log("Favourites and translation tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(home, {recursive: true, force: true}));
