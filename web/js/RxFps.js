// FPS после игры: средний, 1 % самых медленных кадров и фризы — и что изменилось с прошлого раза (моды, шейдеры, графика).
// Кадры считает агент внутри игры (FrameService.java) и присылает строкой раз в 10 секунд; меню и инвентарь не считаются
class RxFps {
    static FILE = "fps-history.json";
    static MIN_SECONDS = 120; // короче — случайность, а не замер
    static KEEP = 12;
    static MAX_VERSIONS = 80;
    static running = new Map(); // токен → {ms, frames, freezes, longest, buckets, shared, before}

    static t = (key, vars = {}) => Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), MESSAGES.fps?.[key] || key);
    static enabled = () => RxConfig.read("fpsMeter", true) !== false;
    static file = () => path.join(USERDATA_PATH, RxFps.FILE);

    // ---------- замер ----------
    static parse = (line) => {
        const match = /^\s*\[RxStats:([0-9a-fA-F]{12,64})\]\s+FPS ms=(\d{1,7}) n=(\d{1,7}) fz=(\d{1,6}) mx=(\d{1,6}) b=((?:\d{1,2}:\d{1,7},?){1,90})\s*$/.exec(line);
        if (!match) return null;
        const [ms, frames, freezes, longest] = match.slice(2, 6).map(Number);
        const buckets = match[6].split(",").filter(Boolean).map(pair => pair.split(":").map(Number)).filter(([index]) => index < 90);
        return ms > 0 && frames > 0 ? {token: match[1].toLowerCase(), ms, frames, freezes, longest, buckets} : null;
    };

    static begin = (token, gameDirectory) => {
        if (!token || !RxFps.enabled()) return;
        let before = null;
        try { before = RxFps.describe(gameDirectory); } catch (_) {}
        RxFps.running.set(String(token).toLowerCase(), {ms: 0, frames: 0, freezes: 0, longest: 0, buckets: new Array(90).fill(0), shared: false, before});
    };

    static feed = (raw, clients = 1) => {
        for (const line of String(raw).split(/\r?\n/)) {
            const sample = line.includes("FPS ms=") ? RxFps.parse(line) : null;
            const session = sample && RxFps.running.get(sample.token);
            if (!session) continue;
            // Два клиента сразу делят видеокарту — такой замер ни с чем не сравнить
            if (clients > 1) { session.shared = true; continue; }
            session.ms += sample.ms;
            session.frames += sample.frames;
            session.freezes += sample.freezes;
            session.longest = Math.max(session.longest, sample.longest);
            sample.buckets.forEach(([index, count]) => { session.buckets[index] += count; });
        }
    };

    // Время кадра (мс), длиннее которого только 1 % игрового времени кадров; корзины — как в FrameService.java
    static slowFrame = (buckets) => {
        const total = buckets.reduce((sum, count) => sum + count, 0);
        let left = Math.max(1, total * .01);
        for (let index = buckets.length - 1; index >= 0; index--) {
            left -= buckets[index];
            if (left <= 0) return .25 * 2 ** ((index + .5) / 6);
        }
        return 0;
    };

    // Замер закончен вместе с игрой
    static finish = (token, versionId, gameDirectory, now = Date.now()) => {
        const key = String(token || "").toLowerCase();
        const session = RxFps.running.get(key);
        RxFps.running.delete(key);
        if (!session || session.shared || session.ms < RxFps.MIN_SECONDS * 1000 || !versionId) return null;
        const avg = Math.round(session.frames / session.ms * 1000);
        const slow = RxFps.slowFrame(session.buckets);
        // Моды — какими были при запуске, графика — какой её оставили в игре
        let set = session.before?.set || {};
        try { set = RxFps.describe(gameDirectory).set; } catch (_) {}
        const record = {
            at: now, sec: Math.round(session.ms / 1000), avg, low: Math.min(avg, Math.max(1, Math.round(1000 / slow))),
            fz: session.freezes, max: session.longest, mods: session.before?.mods || {}, set
        };
        const history = RxFps.read();
        const list = history[versionId] || [];
        const previous = list[list.length - 1] || null;
        history[versionId] = [...list, record].slice(-RxFps.KEEP);
        RxFps.write(history);
        return {record, previous};
    };

    // ---------- история ----------
    static cache = null;
    static read = () => (RxFps.cache ||= RxFps.load());
    static load = () => {
        try {
            const data = JSON.parse(fs.readFileSync(RxFps.file(), "utf8"));
            const versions = data?.versions && typeof data.versions === "object" && !Array.isArray(data.versions) ? data.versions : {};
            return Object.fromEntries(Object.entries(versions).map(([id, list]) => [id, (Array.isArray(list) ? list : [])
                .filter(item => Number.isFinite(item?.avg) && Number.isFinite(item?.at) && item.mods && item.set)]).filter(([, list]) => list.length));
        } catch (_) {
            return {};
        }
    };

    static write = (versions) => {
        const kept = Object.entries(versions).sort((a, b) => b[1][b[1].length - 1].at - a[1][a[1].length - 1].at).slice(0, RxFps.MAX_VERSIONS);
        const temporary = `${RxFps.file()}.tmp`;
        fs.writeFileSync(temporary, JSON.stringify({versions: Object.fromEntries(kept)}));
        fs.renameSync(temporary, RxFps.file());
        RxFps.cache = Object.fromEntries(kept);
    };

    static last = (versionId) => {
        const list = RxFps.read()[versionId];
        return list ? list[list.length - 1] : null;
    };

    // ---------- что было в сборке ----------
    // «sodium-fabric-0.6.13+mc1.21.4.jar» → ["sodium", "Sodium", "0.6.13+mc1.21.4"]: новая версия — тот же мод
    static modName = (fileName) => {
        const base = String(fileName).replace(/\.jar$/i, "");
        const words = base.split(/[-_ ]+/);
        const end = words.findIndex((word, index) => index > 0 && /^(?:v|mc)?\d/i.test(word));
        const name = (end < 0 ? words : words.slice(0, end)).filter(word => !/^(?:fabric|forge|neoforge|quilt|mc)$/i.test(word) || words.length === 1);
        const kept = name.length ? name : words.slice(0, 1);
        return [kept.join("-").toLowerCase(), kept.join(" ").replace(/^\p{L}/u, letter => letter.toUpperCase()), end < 0 ? "" : words.slice(end).join("-")];
    };

    static describe = (gameDirectory) => {
        const mods = {};
        const root = path.join(gameDirectory, "mods");
        if (fs.existsSync(root)) {
            RxModsManager.listJars(root).filter(item => /\.jar$/i.test(item.name)).slice(0, 1000).forEach(item => {
                const [key, title, version] = RxFps.modName(item.name);
                mods[mods[key] ? item.name.toLowerCase() : key] = [title, version];
            });
        }
        const text = (file) => { try { return fs.readFileSync(path.join(gameDirectory, file), "utf8").slice(0, 200000); } catch (_) { return ""; } };
        const options = Object.fromEntries(text("options.txt").split(/\r?\n/).map(line => line.split(/:(.*)/s).slice(0, 2)).filter(pair => pair.length === 2));
        const iris = text(path.join("config", "iris.properties"));
        const pack = /^enableShaders\s*=\s*false/m.test(iris) ? "" : /^shaderPack\s*=\s*(.+)$/m.exec(iris)?.[1] || /^shaderPack\s*=\s*(.+)$/m.exec(text("optionsshaders.txt"))?.[1] || "";
        const shader = pack.trim().replace(/\.zip$/i, "");
        return {mods, set: {
            distance: Number(options.renderDistance) || 0, simulation: Number(options.simulationDistance) || 0,
            graphics: options.graphicsMode ?? options.fancyGraphics ?? "", limit: options.enableVsync === "true" ? "vsync" : Number(options.maxFps) || 0,
            shader: /^\(?(?:off|internal|none)\)?$/i.test(shader) ? "" : shader.slice(0, 80)
        }};
    };

    // Что изменилось между двумя замерами — готовыми фразами
    static changes = (previous, record) => {
        const list = [];
        const [before, after] = [previous.mods, record.mods];
        for (const key of Object.keys(after)) {
            if (!before[key]) list.push({kind: "added", text: `+ ${after[key][0]}`, name: after[key][0]});
            else if (before[key][1] !== after[key][1]) list.push({kind: "updated", text: `↑ ${after[key][0]}`, name: after[key][0]});
        }
        for (const key of Object.keys(before)) if (!after[key]) list.push({kind: "removed", text: `− ${before[key][0]}`, name: before[key][0]});
        const [old, set] = [previous.set, record.set];
        if (old.shader !== set.shader) {
            list.push(set.shader ? {kind: "shader", text: RxFps.t("shaderOn", {name: set.shader}), name: set.shader} : {kind: "shader", text: RxFps.t("shaderOff"), name: ""});
        }
        if (old.distance !== set.distance && old.distance && set.distance) list.push({kind: "setting", text: RxFps.t("distance", {a: old.distance, b: set.distance})});
        if (old.simulation !== set.simulation && old.simulation && set.simulation) list.push({kind: "setting", text: RxFps.t("simulation", {a: old.simulation, b: set.simulation})});
        if (old.graphics !== set.graphics) list.push({kind: "setting", text: RxFps.t("graphics")});
        if (old.limit !== set.limit) list.push({kind: "setting", text: RxFps.t("limitChanged")});
        return list;
    };

    // Игра упёрлась в ограничение кадров: сравнивать такие замеры почти бессмысленно
    static capped = (record) => {
        const limit = record.set.limit;
        if (limit === "vsync") return [60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 360].some(rate => Math.abs(record.avg - rate) <= rate * .05);
        return limit > 0 && limit < 260 && record.avg >= limit * .93;
    };

    // Заметная разница: не меньше пяти кадров и семи процентов — остальное шум
    static difference = (previous, record) => {
        const delta = record.avg - previous.avg;
        return Math.abs(delta) >= 5 && Math.abs(delta) >= previous.avg * .07 ? delta : 0;
    };

    static frames = (count) => `${count} FPS`;
    static freezes = (count) => (count ? `${count} ${Rx5.plural(count, MESSAGES.fps.freezeForms)}` : RxFps.t("noFreezes"));

    // Одна фраза о сравнении с прошлым разом
    static verdict = (previous, record) => {
        if (!previous) return "";
        const delta = RxFps.difference(previous, record);
        if (!delta) return RxFps.t("same");
        const change = RxFps.changes(previous, record);
        const count = RxFps.frames(Math.abs(delta));
        if (change.length === 1 && ["added", "updated", "removed"].includes(change[0].kind)) {
            return RxFps.t(`${change[0].kind}${delta > 0 ? "More" : "Less"}`, {name: change[0].name, n: count});
        }
        const what = change.slice(0, 3).map(item => item.text).join(", ") + (change.length > 3 ? ` ${RxFps.t("andMore", {n: change.length - 3})}` : "");
        return RxFps.t(delta > 0 ? "more" : "less", {n: count}) + (what ? ` ${RxFps.t("changed", {what})}` : "");
    };

    // ---------- показать ----------
    static report = (versionId, result) => {
        if (!result) return;
        const {record, previous} = result;
        RxCollector.writeLog(`FPS: Measured [avg=${record.avg}] [low=${record.low}] [freezes=${record.fz}] [seconds=${record.sec}]`);
        RxToasts.create(RxFps.t("toast", {n: record.avg, freezes: RxFps.freezes(record.fz)}), "speed", RxFps.verdict(previous, record), {
            duration: 12000, action: {label: RxFps.t("details"), onClick: () => RxFps.open(versionId)}
        });
        if (Rx5.current === "content") Rx5.renderHome?.(false);
    };

    static when = (time) => new Date(time).toLocaleString({en: "en-US", pl: "pl-PL"}[RxTranslator.getCurrentLanguage()] || "ru-RU", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});

    static open = async (versionId) => {
        const list = RxFps.read()[versionId] || [];
        const items = list.map((record, index) => {
            const previous = list[index - 1];
            const delta = previous ? RxFps.difference(previous, record) : 0;
            const change = previous ? RxFps.changes(previous, record).map(item => item.text) : [];
            return {
                icon: delta > 0 ? "trending_up" : delta < 0 ? "trending_down" : "speed", level: delta < 0 ? "warn" : delta > 0 ? "ok" : "",
                title: `${RxFps.frames(record.avg)}${delta ? ` (${delta > 0 ? "+" : "−"}${Math.abs(delta)})` : ""} · ${RxFps.t("low", {n: record.low})} · ${RxFps.freezes(record.fz)}`,
                text: [`${RxFps.when(record.at)} · ${Rx5.hours(record.sec)}`, RxFps.capped(record) ? RxFps.t("capped") : "",
                    change.slice(0, 6).join(", ") + (change.length > 6 ? ` ${RxFps.t("andMore", {n: change.length - 6})}` : "")].filter(Boolean).join(". ")
            };
        }).reverse();
        const name = Rx5.itemFor?.(versionId)?.name || versionId;
        const result = await RxDialog.open({
            icon: "speed", title: RxFps.t("title", {name}), text: RxFps.t(items.length ? "hint" : RxFps.enabled() ? "empty" : "off"), items,
            buttons: [...(items.length ? [{id: "clear", text: RxFps.t("clear")}] : []), {id: "ok", text: MESSAGES.commons.close, primary: true}]
        });
        if (result.button !== "clear") return;
        const history = RxFps.read();
        delete history[versionId];
        RxFps.write(history);
        if (Rx5.current === "content") Rx5.renderHome?.(false);
    };
}
