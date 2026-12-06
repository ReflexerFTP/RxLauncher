// Остров Spotify: быстрое листание треков не плодит запросы, позиция нового трека не берётся от прошлого,
// страница перерисовывается только при изменениях
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const timers = [];
const fakeTimers = {
    setTimeout: (fn, ms) => { const id = timers.length + 1; timers.push({id, fn, ms, done: false}); return id; },
    clearTimeout: id => { const timer = timers.find(t => t.id === id); if (timer) timer.done = true; },
    setInterval: () => 0,
    clearInterval() {}
};
const runTimers = async () => {
    for (const timer of timers.filter(t => !t.done)) { timer.done = true; await timer.fn(); }
};

// Элемент острова: считаем записи в DOM
const writes = [];
const node = name => ({
    text(value) { writes.push(`${name}.text=${value}`); return this; },
    css(key, value) { writes.push(`${name}.css ${key}=${value}`); return this; },
    html(value) { writes.push(`${name}.html=${String(value).slice(0, 4)}`); return this; },
    addClass(value) { writes.push(`${name}+${value}`); return this; },
    removeClass(value) { writes.push(`${name}-${value}`); return this; }
});
const island = {
    0: {style: {setProperty: (name, value) => writes.push(`island.style ${name}=${value}`)}},
    length: 1,
    toggleClass(name, on) { writes.push(`island.${name}=${on}`); return this; },
    attr(name, value) { writes.push(`island.${name}=${value}`); return this; },
    find: selector => node(selector.replace(/\[data-mi-|\]/g, "")),
    on() { return this; }
};

const requests = [];
const context = vm.createContext({
    console, Date, Math, Map, Set, URLSearchParams, AbortController, Number, String, Boolean, Array, JSON, Promise,
    ...fakeTimers,
    MESSAGES: {mediaIsland: {}},
    RxConfig: {read: (key, value) => value},
    RxCollector: {writeLog() {}},
    document: {hidden: false, addEventListener() {}},
    ipcRenderer: {invoke: async () => ({found: false}), on() {}},
    RxHttp: {json: (url, options) => new Promise((resolve, reject) => {
        requests.push({url, options});
        options.signal.addEventListener("abort", () => reject(new Error("Request aborted")));
        if (url.includes("/get?")) resolve({syncedLyrics: "[00:01.00] first\n[00:05.00] second\n[00:09.00]"});
    })},
    $: value => (typeof value === "function" ? undefined : island)
});
vm.runInContext(`${fs.readFileSync(path.join(__dirname, "../web/js/RxMediaIsland.js"), "utf8")}\nthis.Island = RxMediaIsland;`, context);
const Island = context.Island;

(async () => {
    const track = (n, extra = {}) => ({found: true, title: `Song ${n}`, artist: "Band", album: "", durationMs: 200000, playing: true, positionMs: 0, updatedAt: 1_000_000, ...extra});

    // ---------- быстрое листание: текст ищется только для трека, на котором остановились ----------
    let now = 1_000_000;
    for (let n = 1; n <= 10; n++) {
        now += 300;
        Island.update(track(n, {positionMs: 120000, updatedAt: 1_000_000}), now);
    }
    assert.equal(requests.length, 0, "no lyrics requests while skipping");
    await runTimers();
    assert.equal(requests.length, 1, "one request for the track the player stopped on");
    assert.match(requests[0].url, /track_name=Song\+10/);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(Island.lyrics.get("band\u0000song 10").lines.length, 3);

    // Трек сменили, пока искался текст — запрос отменяется и в кеш ничего не попадает
    requests.length = 0;
    context.RxHttp.json = (url, options) => new Promise((resolve, reject) => {
        requests.push({url, options});
        options.signal.addEventListener("abort", () => reject(new Error("Request aborted")));
    });
    Island.update(track(11), now += 1000);
    await runTimers();
    assert.equal(requests.length, 1);
    Island.update(track(12), now += 1000);
    assert.equal(requests[0].options.signal.aborted, true, "the old lyrics request is cancelled");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(Island.lyrics.has("band\u0000song 11"), false);

    // ---------- позиция: при смене трека Windows ещё отдаёт время прошлого — новый начинается с нуля ----------
    Island.update(track(20, {positionMs: 150000, updatedAt: now - 60000}), now);
    assert.equal(Island.track.positionMs, 0);
    assert.equal(Island.position(now + 2000), 2000);
    for (let i = 1; i <= 100; i++) {
        Island.update(track(20, {positionMs: 150000, updatedAt: now - 60000}), now + i * 10);
        assert.equal(Island.position(now + i * 10), i * 10, "a repeated old timestamp cannot restore the previous track position");
    }
    // Тот же трек, свежие данные Windows — им верим
    Island.update(track(20, {positionMs: 30000, updatedAt: now + 5000}), now + 5000);
    assert.equal(Island.position(now + 6000), 31000);
    Island.update(track(20, {playing: false, positionMs: 30000, updatedAt: now + 5000}), now + 6000);
    assert.equal(Island.position(now + 9000), 31000, "paused progress stays still");
    Island.update(track(20, {positionMs: 30000, updatedAt: now + 5000}), now + 9000);
    assert.equal(Island.position(now + 10000), 32000, "resuming does not count time spent paused");
    // Первый трек после запуска лаунчера (с середины песни) — позиция от Windows, не ноль
    Island.update(null);
    Island.update(track(21, {positionMs: 90000, updatedAt: now - 30000}), now);
    assert.equal(Island.track.positionMs, 90000);

    // ---------- строка текста: двоичный поиск даёт ту же строку, что и перебор ----------
    Island.lyrics.set(Island.track.key, {lines: Island.parseLrc("[00:01.00] a\n[00:05.00] b\n[00:09.00]\n[01:30.50] c")});
    const lineAt = ms => { Island.track = {...Island.track, playing: false, positionMs: ms}; return Island.currentLine(); };
    assert.equal(lineAt(0), "Song 21 — Band");
    assert.equal(lineAt(1000), "a");
    assert.equal(lineAt(4900), "b", "the lead time shows the line slightly early");
    assert.equal(lineAt(9500), "♪");
    assert.equal(lineAt(95000), "c");

    // ---------- отрисовка: без изменений страница не трогается ----------
    Island.track = {...Island.track, playing: true, positionMs: 0, updatedAt: Date.now()};
    writes.length = 0;
    Island.render();
    assert.ok(writes.length > 0);
    const progress = writes.find(item => item.startsWith("progress.css"));
    assert.match(progress, /transform=scaleX\(/, "progress moves with transform, not width");
    assert.ok(writes.includes("island.style --mi-p=0%"));
    writes.length = 0;
    Island.render();
    Island.render();
    assert.deepEqual(writes, [], "repeated renders with the same state write nothing");

    // ---------- источник: значок и цвет сервиса, неизвестный — как Spotify ----------
    Island.update(track(30, {source: "yandex-music"}), Date.now());
    Island.render();
    assert.ok(writes.includes("island.data-source=yandex-music"));
    assert.ok(writes.includes("source.html=<svg"), "the service icon is drawn");
    Island.update(track(31, {source: "winamp"}), Date.now());
    assert.equal(Island.track.source, "spotify");

    let mediaReads = 0, finishRead;
    context.ipcRenderer.invoke = () => {
        mediaReads++;
        return new Promise(resolve => { finishRead = resolve; });
    };
    const pending = Island.poll();
    for (let i = 0; i < 10000; i++) {
        Island.onMediaEvent();
        Island.poll();
    }
    assert.equal(mediaReads, 1);
    assert.equal(timers.filter(t => !t.done && t.ms === Island.EVENT_DELAY_MS).length, 1);
    context.document.hidden = true;
    Island.syncActivity();
    finishRead(track(22));
    await pending;
    assert.equal(Island.track, null, "an old answer cannot bring back a hidden island");
    for (let i = 0; i < 10000; i++) Island.onMediaEvent();
    assert.equal(timers.filter(t => !t.done && [Island.EVENT_DELAY_MS, Island.POLL_MS, Island.IDLE_POLL_MS].includes(t.ms)).length, 0);
    context.document.hidden = false;
    Island.syncActivity();
    assert.equal(mediaReads, 2);
    finishRead(track(23));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(Island.track.title, "Song 23");
    context.ipcRenderer.invoke = async () => ({unavailable: true});
    await Island.poll();
    assert.equal(Island.track.title, "Song 23", "brief service failures keep the last known track");
    Island.lastRead -= 9000;
    await Island.poll();
    assert.equal(Island.track, null);

    console.log("Media island tests passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
