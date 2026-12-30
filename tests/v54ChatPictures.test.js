// Скриншоты в переписке: подгонка под лимит сервера, отправка, показ только картинок нашего сервера, старый сервер
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const calls = [], toasts = [];
const node = {length: 0};
const $ = () => node;
["find", "prop", "empty", "html", "attr", "text", "trigger", "addClass", "removeClass", "toggleClass", "val", "remove", "scrollTop"].forEach(name => { node[name] = () => node; });
let clock = 1, perPixel = 2;
const canvases = [];
const context = {console, Buffer, path, setTimeout, clearTimeout, setInterval, clearInterval, $, Blob, SITE_URL: "https://site.test", USERDATA_PATH: ".", GAME_DATA: ".",
    MESSAGES: {chat: {pictures: {}}, commons: {}}, URL: {createObjectURL: () => `blob:${clock++}`, revokeObjectURL: url => calls.push(["revoke", url])},
    createImageBitmap: async blob => { const text = await blob.text(); if (!/^\d+x\d+$/.test(text)) throw new Error("bad"); const [width, height] = text.split("x").map(Number); return {width, height, close() {}}; },
    document: {createElement: () => { const canvas = {getContext: () => ({drawImage() {}}), toBlob(done, type, quality) { done(new Blob([new Uint8Array(Math.round(canvas.width * canvas.height * quality / perPixel))], {type})); }}; canvases.push(canvas); return canvas; }},
    RxFriendsUI: {escape: value => String(value ?? "").replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`), avatar: () => "", statusText: () => ""},
    RxFriends: {state: {friends: [{id: "f1", nick: "Friend", online: true}]}, boost() {}},
    RxAccount: {isLoggedIn: () => true, errorText: () => "error", call: async (route, body, options) => { calls.push([route, body, options]); return {message: {id: 1, text: "📷", at: 1, mine: true}, cooldown: 10}; }},
    RxCollector: {writeLog() {}}, RxToasts: {create: title => toasts.push(title)}, RxTranslator: {getCurrentLanguage: () => "ru"},
    fsPromises: {stat: async file => ({size: file === "huge.png" ? 1e9 : 100}), readFile: async () => Buffer.from("1920x1080")}};
vm.createContext(context);
for (const file of ["RxChatPictures", "RxChat"]) vm.runInContext(`${fs.readFileSync(path.join(__dirname, `../web/js/${file}.js`), "utf8")}\nthis.${file} = ${file};`, context);
const {RxChatPictures, RxChat} = context;

(async () => {
    // Старый сервер ничего не говорит про картинки — кнопок нет
    RxChatPictures.support(undefined);
    assert.equal(RxChatPictures.canSend(), false);
    assert.equal(await RxChatPictures.sendTo("a.png"), false);
    RxChatPictures.support({bytes: 600 * 1024, side: 1920});
    assert.equal(RxChatPictures.canSend(), true);

    const big = await RxChatPictures.prepare(new Blob(["3840x2160"]));
    assert.ok(big.width <= 1600 && big.size <= 600 * 1024 && Math.abs(big.width / big.height - 16 / 9) < .01, `${big.width}x${big.height} ${big.size}`);
    perPixel = 20;
    assert.equal((await RxChatPictures.prepare(new Blob(["800x600"]))).width, 800, "small pictures are not enlarged");
    await assert.rejects(RxChatPictures.prepare(new Blob(["not a picture"])), {code: "badPicture"});
    perPixel = .001;
    await assert.rejects(RxChatPictures.prepare(new Blob(["1920x1080"])), {code: "tooBig"});
    perPixel = 20;
    await assert.rejects(RxChatPictures.readFile("huge.png"), {code: "tooBig"});

    // Отправка: картинка без текста, черновик после отправки убирается
    RxChat.friendId = "f1";
    node.val = () => "";
    await RxChatPictures.attach("shots/2026.png");
    assert.equal(RxChatPictures.draft.name, "2026.png");
    calls.length = 0;
    await RxChat.send();
    const [route, body, options] = calls.find(call => call[0] !== "revoke");
    assert.equal(route, "profile/image");
    assert.deepEqual([body.kind, body.id, body.text, typeof body.jpg, options.timeout], ["chat", "f1", "", "string", 60000]);
    assert.equal(RxChatPictures.draft, null);
    clearInterval(RxChat.tick);

    // Закрыли чат, пока картинка готовилась, — она никуда не попадает
    const pending = RxChatPictures.attach("shots/late.png");
    RxChat.friendId = null;
    await pending;
    assert.equal(RxChatPictures.draft, null);

    // Показываем только картинки нашего сервера
    const url = `/api/chat/img/${"a".repeat(32)}-1600x900.jpg`;
    assert.match(RxChatPictures.view({image: {url, width: 1600, height: 900}}), new RegExp(`src="https://site\\.test${url}"`));
    for (const bad of ["https://evil.test/x.jpg", "//evil.test/x.jpg", `${url}"onerror=1`, "/api/img/../x.jpg"]) assert.equal(RxChatPictures.view({image: {url: bad, width: 1, height: 1}}), "");
    assert.equal(RxChatPictures.view({text: "hi"}), "");
    assert.equal(RxChatPictures.caption({text: "📷", image: {}}), "");
    assert.equal(RxChatPictures.caption({text: "📷"}), "📷");
    console.log("Chat picture tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
