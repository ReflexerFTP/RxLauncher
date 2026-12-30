// Пустая копия лаунчера рядом с настоящей: предлагаем открыть ту, где данные, и спрашиваем только один раз
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const config = {}, invoked = [];
let answer = {button: "stay", checks: {}}, dialogs = 0, accounts = {}, packs = [], broken = false;
const context = {console, path: path.win32, MESSAGES: {copies: {}}, OTHER_COPIES: ["D:\\Apps\\RxLauncher\\RxLauncher.exe"],
    RxAccountsManager: {getAccounts: () => accounts}, RxPacks: {getPacksList: () => packs},
    RxConfig: {read: (key, fallback) => config[key] ?? fallback, write: (key, value) => { config[key] = value; }},
    RxDialog: {open: async options => { dialogs++; assert.equal(options.items[0].title, "D:\\Apps\\RxLauncher"); return answer; }},
    ipcRenderer: {invoke: async (...args) => { invoked.push(args); if (broken) throw new Error("denied"); }},
    RxCollector: {writeLog() {}}, RxToasts: {create() {}}};
context.global = context;
vm.createContext(context);
vm.runInContext(`${fs.readFileSync(path.join(__dirname, "../web/js/RxCopies.js"), "utf8")}\nthis.RxCopies = RxCopies;`, context);
const {RxCopies} = context;

(async () => {
    accounts = {a: {}};
    assert.equal(await RxCopies.offer(), false);
    accounts = {}; packs = ["p"];
    assert.equal(await RxCopies.offer(), false);
    assert.equal(dialogs, 0, "a copy with data asks nothing");
    packs = [];
    answer = {button: null, checks: {}};
    assert.equal(await RxCopies.offer(), false);
    answer = {button: "open", checks: {shortcuts: true}};
    broken = true;
    assert.equal(await RxCopies.offer(), false, "could not open — keep starting this copy");
    broken = false;
    assert.equal(await RxCopies.offer(), true);
    assert.equal(JSON.stringify(invoked.at(-1)), JSON.stringify(["open-other-copy", {exe: context.OTHER_COPIES[0], shortcuts: true}]));
    answer = {button: "stay", checks: {}};
    assert.equal(await RxCopies.offer(), false);
    const before = dialogs;
    assert.equal(await RxCopies.offer(), false);
    assert.equal(dialogs, before, "the answer is remembered");
    context.OTHER_COPIES = null;
    assert.equal(await RxCopies.offer(), false);
    console.log("Second copy tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
