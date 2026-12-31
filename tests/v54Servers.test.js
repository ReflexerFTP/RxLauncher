// Серверы: адреса-домены в ядре Tauri, метка с онлайном и пингом, приватный режим, одновременные проверки
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

// Модули Node, которые подставляет ядро: без domainToASCII не сохранялся ни один сервер с адресом-доменом
const modules = {};
const runtime = {URL, URLSearchParams, window: {}, globalThis: {crypto: {}}, console, __rxDefine: (name, factory) => { modules[name] = factory; }};
vm.createContext(runtime);
vm.runInContext(read("tauri/runtime/node-misc.js"), runtime);
const load = name => { const module = {exports: {}}; modules[name](module, module.exports, load); return module.exports; };
const {domainToASCII} = load("url");
for (const host of ["mc.example.com", "MC.Example.COM", "игра.рф", "sub.игра.рф"]) {
    assert.equal(domainToASCII(host), require("node:url").domainToASCII(host), `domainToASCII(${host})`);
}
for (const host of ["", "a b", "x/y", "[::1", "user@host"]) assert.equal(domainToASCII(host), "", `domainToASCII(${host})`);
// Каждая функция, которую интерфейс берёт прямо из модуля Node, есть и в ядре
for (const file of fs.readdirSync(path.join(root, "web", "js"))) {
    for (const [, name, member] of read(`web/js/${file}`).matchAll(/require\("(url|net|crypto|zlib)"\)\.([A-Za-z0-9]+)/g)) {
        const source = read("tauri/runtime/node-misc.js");
        const body = source.slice(source.indexOf(`__rxDefine("${name}"`)).split("\n__rxDefine(").slice(0, 1).join("");
        assert.ok(new RegExp(`\\b${member}\\b`).test(body), `${file}: ${name}.${member} is missing in the runtime`);
    }
}

const config = {};
let running = 0, peak = 0, calls = 0;
const context = {
    path, fs, URL, console, setTimeout, setInterval: () => 0, navigator: {onLine: true}, GAME_DATA: "C:/Game", $: () => {}, CustomEvent: class { constructor(type, init) { Object.assign(this, {type}, init); } },
    MESSAGES: {servers: {ms: "{n} мс", offline: "не отвечает", online: "онлайн"}},
    document: {querySelectorAll: () => [], dispatchEvent: () => {}, addEventListener: () => {}},
    require: name => (name === "url" || name === "net" ? load(name) : {}),
    RxConfig: {read: (key, fallback) => (key in config ? config[key] : fallback), write: (key, value) => { config[key] = value; }}, RxCollector: {writeLog: () => {}},
    RxStarter: {isRunning: () => false}, RxVersionsManager: {getActiveVersion: () => "none"},
    ipcRenderer: {invoke: async (channel, address) => {
        assert.equal(channel, "server-status");
        calls++;
        peak = Math.max(peak, ++running);
        await new Promise(resolve => setTimeout(resolve, 5));
        running--;
        if (address === "broken") throw new Error("no channel");
        return address === "off.example.com" ? {online: false} : {online: true, players: 12, max: 100, ping: 45};
    }}
};
vm.createContext(context);
vm.runInContext(`${read("web/js/RxMinecraftServers.js")}\n${read("web/js/RxServerStatus.js")}\nObject.assign(this, {RxMinecraftServers, RxServerStatus, RxServersUI});`, context);
const {RxMinecraftServers, RxServerStatus, RxServersUI} = context;

(async () => {
    assert.equal(RxMinecraftServers.add({name: "Друзья", ip: "MC.Friends.ru:25566"}), true);
    assert.equal(RxMinecraftServers.add({ip: "mc.friends.ru:25566"}), false, "the same address in another case");
    assert.deepEqual(JSON.parse(JSON.stringify(RxServersUI.collect())), [{name: "Друзья", ip: "mc.friends.ru:25566", icon: "", saved: true, inGame: false}]);

    assert.equal(RxServerStatus.html({online: true, players: 12, max: 100, ping: 45}), '<i class="srv-dot"></i><span>12/100</span><small class="good">45 мс</small>');
    assert.equal(RxServerStatus.html({online: true}), '<i class="srv-dot"></i><span>онлайн</span>', "old servers answer without details");
    assert.ok(RxServerStatus.html({online: false}).includes("не отвечает"));
    assert.equal(RxServerStatus.html(null), "");
    assert.deepEqual([20, 120, 400].map(RxServerStatus.quality), ["good", "mid", "bad"]);

    // Одинаковые адреса — один запрос, повтор в течение минуты берётся из памяти, разом не больше четырёх
    await Promise.all(["a", "a", "b", "c", "d", "e", "f", "g"].map(address => RxServerStatus.get(address)));
    assert.equal(calls, 7);
    assert.ok(peak <= 4, `${peak} checks at once`);
    await RxServerStatus.get("a");
    assert.equal(calls, 7);
    await RxServerStatus.get("a", true);
    assert.equal(calls, 8);
    assert.equal(await RxServerStatus.get("broken"), null, "an older core without the channel does not break the page");

    // Приватный режим: ни одного соединения
    config.serverPrivacyMode = true;
    assert.equal(await RxServerStatus.get("private.example.com"), null);
    assert.equal(calls, 9);
    console.log("Server tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
