// Уведомления Windows: только когда лаунчер не на экране, без повторов; нажатие выполняет действие уведомления
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const config = {}, sent = [], listeners = {};
let focused = false;
const context = {
    MESSAGES: {notify: {friendPlaying: "{0} играет", friendsPlaying: "Друзей в игре: {0}"}}, console, Date, $: init => init(),
    document: {hidden: false, hasFocus: () => focused}, RxConfig: {read: (key, fallback) => (key in config ? config[key] : fallback)},
    RxCollector: {writeLog: () => {}}, RxChat: {muted: new Set(["m"])}, RxFriendsUI: {LOADERS: {fabric: "Fabric"}}, Rx5: {go: page => sent.push(["go", page])},
    ipcRenderer: {invoke: async (channel, payload) => { assert.equal(channel, "notify"); sent.push(JSON.parse(JSON.stringify(payload))); return {shown: true}; }, on: (channel, listener) => { listeners[channel] = listener; }}
};
vm.createContext(context);
vm.runInContext(`${read("web/js/RxNotify.js")}\nthis.RxNotify = RxNotify;`, context);
const {RxNotify} = context;
const playing = (id, extra = {}) => ({id, nick: id.toUpperCase(), online: true, status: "playing", loader: "fabric", version: "1.21.4", ...extra});
const idle = id => ({id, nick: id.toUpperCase(), online: true, status: "launcher"});

(async () => {
    // Начал играть только тот, кого мы уже видели и кто до этого не играл; второй раз за десять минут — молчим
    const ids = (...args) => RxNotify.startedPlaying(...args).map(friend => friend.id);
    assert.deepEqual(ids([idle("a"), playing("b")], [playing("a"), playing("b"), playing("new")], 1000), ["a"]);
    assert.deepEqual(ids([idle("a")], [playing("a")], 60000), []);
    assert.deepEqual(ids([{id: "a", online: false}], [playing("a")], 1000 + RxNotify.FRIEND_PAUSE), ["a"]);

    RxNotify.announced.clear();
    RxNotify.friendsChanged([idle("a"), idle("m")], [playing("a", {server: "mc.example.com"}), playing("m")]);
    await null;
    assert.deepEqual(sent.shift(), {id: "n1", title: "A играет", text: "Fabric 1.21.4 · mc.example.com"}, "muted friends stay silent");
    assert.equal(sent.length, 0);
    listeners.notification(null, {id: "n1"});
    assert.deepEqual(sent.shift(), ["go", "friends"]);
    listeners.notification(null, {id: "n1"});
    assert.equal(sent.length, 0, "a click works once");
    RxNotify.friendsChanged(["x", "y", "z"].map(idle), ["x", "y", "z"].map(id => playing(id)));
    await null;
    assert.deepEqual([sent[0].title, sent[0].text, sent.length], ["Друзей в игре: 3", "X, Y, Z", 1]);
    sent.length = 0;

    // Одна установка — одно уведомление
    assert.equal(await RxNotify.send("downloads", "Сборка установлена", "Техно"), true);
    assert.equal(await RxNotify.send("downloads", "Техно", "установлена"), false);
    // Лаунчер на экране или уведомления выключены
    focused = true;
    assert.equal(await RxNotify.send("friends", "x"), false);
    focused = false;
    config.notifyFriends = false;
    assert.equal(await RxNotify.send("friends", "x"), false);
    assert.equal(sent.length, 1);
    console.log("Notification tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
