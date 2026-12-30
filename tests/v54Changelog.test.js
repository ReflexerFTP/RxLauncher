// «Что нового»: какие версии показывать и как текст Modrinth превращается в строки
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => fs.readFileSync(path.join(__dirname, "..", `web/js/${name}.js`), "utf8");
const context = {MESSAGES: {changelog: {silent: "Автор молчит", rest: "Ещё {0}"}}, console, URLSearchParams, $: () => ({}), RxModsManager: {formatDate: () => "4 апр."}};
vm.createContext(context);
for (const name of ["RxCatalog", "RxChangelog"]) vm.runInContext(`${read(name)}\nthis.${name} = ${name};`, context);
const {RxCatalog, RxChangelog} = context;
const plain = value => JSON.parse(JSON.stringify(value));
const version = (id, day, changelog = "") => ({id, version_number: `v${id}`, date_published: `2026-01-${String(day).padStart(2, "0")}T00:00:00Z`, changelog});

// От новой до стоящей, сама стоящая не входит; порядок ответа не важен
const list = [version("2", 2), version("4", 4), version("1", 1), version("3", 3)];
const ids = (current, latest) => plain(RxChangelog.between(list, current, list.find(item => item.id === latest)).map(item => item.id));
assert.deepEqual(ids("1", "4"), ["4", "3", "2"]);
assert.deepEqual(ids("2", "3"), ["3"], "newer versions that are not being installed are left out");
assert.deepEqual(ids("gone", "4"), ["4"]);
assert.deepEqual(plain(RxChangelog.between([], "1", list[1]).map(item => item.id)), ["4"]);

assert.deepEqual(plain(RxChangelog.lines("## Fixes\r\n\r\n- Fixed **crash** ([#1](https://x.y/1))\r\n* Second\n\n---\n<script>alert(1)</script>")),
    ["Fixes", "• Fixed crash (#1)", "• Second", "alert(1)"]);
const html = RxChangelog.bodyHtml([version("9", 9, "- a <b> & \"c\" x"), version("8", 8, ""), ...Array.from({length: 6}, (_, i) => version(String(i), 7))]);
assert.ok(!/<b>/.test(html));
assert.match(html, /Автор молчит/);
assert.match(html, /Ещё 2/);
assert.equal(html.match(/<section>/g).length, RxChangelog.MAX_VERSIONS);

// Описание проекта: каждый пункт списка — своей строкой
assert.deepEqual(plain(RxCatalog.plainText("# Links\n\n- One\n- Two\nstill two\n\nText\nof one paragraph\n\n---")), ["Links", "• One", "• Two still two", "Text of one paragraph"]);
console.log("Changelog tests passed");
