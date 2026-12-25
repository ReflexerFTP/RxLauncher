const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let language = "en";
const context = vm.createContext({
    console,
    Intl,
    Date,
    RxTranslator: {getCurrentLanguage: () => language},
    $: () => ({})
});

// Языки лаунчера: русский, английский и (с 4.8) польский — с одинаковым набором ключей
const languagesDir = path.join(__dirname, "..", "web", "languages");
assert.deepStrictEqual(fs.readdirSync(languagesDir).filter((file) => file.endsWith(".json")).sort(), ["en.json", "pl.json", "ru.json"]);
const keysOf = (value, prefix = "") => value && typeof value === "object" && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, inner]) => keysOf(inner, `${prefix}${key}.`)) : [prefix];
const english = keysOf(JSON.parse(fs.readFileSync(path.join(languagesDir, "en.json"), "utf8")).translations).sort();
for (const lang of ["ru", "pl"]) {
    assert.deepStrictEqual(keysOf(JSON.parse(fs.readFileSync(path.join(languagesDir, `${lang}.json`), "utf8")).translations).sort(), english, `${lang}.json has the same keys as en.json`);
}

// Общие форматтеры дат и чисел
vm.runInContext(`${fs.readFileSync(path.join(__dirname, "..", "web", "js", "RxUtils.js"), "utf8")}\nthis.RxUtils = RxUtils;`, context, {filename: "RxUtils.js"});
assert.strictEqual(context.RxUtils.intl("NumberFormat", "en-US"), context.RxUtils.intl("NumberFormat", "en-US"), "formatters are reused");
assert.notStrictEqual(context.RxUtils.intl("NumberFormat", "en-US"), context.RxUtils.intl("NumberFormat", "ru-RU"));

const statisticsSource = fs.readFileSync(path.join(__dirname, "..", "web", "js", "RxStatisticsUI.js"), "utf8");
vm.runInContext(`${statisticsSource}\nthis.RxStatisticsUI = RxStatisticsUI;`, context, {filename: "RxStatisticsUI.js"});

assert.strictEqual(context.RxStatisticsUI.locale(), "en-US");
assert.doesNotThrow(() => context.RxStatisticsUI.formatNumber(12345));
assert.doesNotThrow(() => context.RxStatisticsUI.formatDate(Date.now()));
language = "ru";
assert.strictEqual(context.RxStatisticsUI.locale(), "ru-RU");
language = "pl";
assert.strictEqual(context.RxStatisticsUI.locale(), "pl-PL");
language = "ru";

const notesSource = fs.readFileSync(path.join(__dirname, "..", "web", "js", "RxPatchNotes.js"), "utf8");
vm.runInContext(`${notesSource}\nthis.RxPatchNotes = RxPatchNotes;`, context, {filename: "RxPatchNotes.js"});
assert.strictEqual(context.RxPatchNotes.locale(), "ru-RU");
assert.doesNotThrow(() => context.RxPatchNotes.formatDate("2026-07-29T18:00:00+03:00"));
assert.strictEqual(context.RxPatchNotes.getAll()[0].title, "Обновление портативной версии больше не «теряет» вход и настройки");
language = "en";
assert.strictEqual(context.RxPatchNotes.locale(), "en-US");
assert.strictEqual(context.RxPatchNotes.getAll()[0].title, 'Updating the portable version no longer "loses" your login and settings');
language = "pl";
assert.strictEqual(context.RxPatchNotes.locale(), "pl-PL");
assert.strictEqual(context.RxPatchNotes.getAll()[0].title, "Aktualizacja wersji przenośnej nie „gubi” już logowania i ustawień");
assert.strictEqual(context.RxPatchNotes.getAll()[15].title, "Minecraft in Rust: Horizon in the launcher", "older notes fall back to English in Polish");
// Устаревший сохранённый язык откатывается на английские тексты
language = "ua";
assert.strictEqual(context.RxPatchNotes.getAll()[0].title, 'Updating the portable version no longer "loses" your login and settings');
// Каждый патч локализован для обоих языков
for (const lang of ["ru", "en", "pl"]) {
    language = lang;
    assert.ok(context.RxPatchNotes.getAll().every((item) => item.title && item.summary && item.changes.length), `patch notes must be complete for ${lang}`);
}

console.log("UI locale tests passed");
