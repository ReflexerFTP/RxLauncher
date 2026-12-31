// Перевод описаний модов и сборок на язык лаунчера — по кнопке. Переводит бесплатный сервис MyMemory: ему уходит только
// открытый текст с Modrinth, без имени и аккаунта. Переведённое хранится на компьютере, второй раз запросов нет
class RxTextTranslate {
    static API = "https://api.mymemory.translated.net/get";
    static MAX_BYTES = 480; // больше 500 за один запрос сервис не принимает
    static STEP = 1200; // столько символов за одно нажатие: дневной лимит сервиса небольшой
    static FILE = "translations.json";
    static CACHE_LIMIT = 1500;
    static cache = null;

    static t = (key, fallback = key) => MESSAGES.translate?.[key] ?? fallback;
    static language = () => RxTranslator.getCurrentLanguage();

    // Написано ли описание не на языке лаунчера
    static needed = (text, language = RxTextTranslate.language()) => {
        const letters = String(text).match(/\p{L}/gu) || [];
        if (letters.length < 12) return false;
        const share = pattern => letters.filter(letter => pattern.test(letter)).length / letters.length;
        if (language === "ru") return share(/\p{Script=Cyrillic}/u) < .4;
        if (language === "pl") return share(/[ąćęłńóśźż]/iu) < .015;
        return share(/\p{Script=Latin}/u) < .6;
    };

    // Куски не длиннее лимита: по предложениям, слишком длинное предложение — по словам
    static split = (text, limit = RxTextTranslate.MAX_BYTES) => {
        const size = value => new TextEncoder().encode(value).length;
        const parts = [];
        let current = "";
        const add = (piece, glue) => {
            const joined = current ? current + glue + piece : piece;
            if (size(joined) <= limit) { current = joined; return; }
            if (current) parts.push(current);
            current = "";
            if (size(piece) <= limit) { current = piece; return; }
            const words = piece.split(/\s+/);
            if (words.length > 1) words.forEach(word => add(word, " "));
            else for (const char of piece) add(char, "");
        };
        String(text).trim().split(/(?<=[.!?…])\s+/).filter(Boolean).forEach(sentence => add(sentence, " "));
        if (current) parts.push(current);
        return parts;
    };

    // ---------- сохранённые переводы ----------
    static file = () => path.join(USERDATA_PATH, RxTextTranslate.FILE);
    static saved = () => {
        if (!RxTextTranslate.cache) {
            let entries = [];
            try { entries = JSON.parse(fs.readFileSync(RxTextTranslate.file(), "utf8")).filter(entry => Array.isArray(entry) && typeof entry[1] === "string"); } catch (_) {}
            RxTextTranslate.cache = new Map(entries);
        }
        return RxTextTranslate.cache;
    };
    static key = (text, language) => `${language}:${crypto.createHash("sha1").update(text).digest("hex")}`;
    static save = () => {
        const cache = RxTextTranslate.saved();
        while (cache.size > RxTextTranslate.CACHE_LIMIT) cache.delete(cache.keys().next().value);
        try { fs.writeFileSync(RxTextTranslate.file(), JSON.stringify([...cache])); } catch (error) {
            RxCollector.writeLog(`Translate: Cache not saved [error=${error?.message || error}]`);
        }
    };

    static decode = (text) => String(text).replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code) || 32))
        .replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

    static request = async (text, language) => {
        const query = new URLSearchParams({q: text, langpair: `Autodetect|${language}`, mt: "1"});
        const answer = await RxHttp.json(`${RxTextTranslate.API}?${query}`, {timeout: 20000}).catch(error => {
            if (error?.status === 429) throw Object.assign(new Error("quota"), {code: "quota"});
            throw error;
        });
        const translated = String(answer?.responseData?.translatedText || "");
        if (answer?.quotaFinished === true || Number(answer?.responseStatus) === 429 || /^MYMEMORY WARNING/i.test(translated)) throw Object.assign(new Error("quota"), {code: "quota"});
        // Сервис не нашёл, с чего переводить (названия, код), — оставляем как есть
        if (Number(answer?.responseStatus) === 403 && /DISTINCT LANGUAGES/i.test(translated)) return text;
        if (Number(answer?.responseStatus) !== 200 || !translated.trim()) throw new Error(`Translation failed: ${String(answer?.responseDetails || answer?.responseStatus).slice(0, 120)}`);
        return RxTextTranslate.decode(translated).trim();
    };

    static translate = async (text, language = RxTextTranslate.language()) => {
        const done = [];
        let fresh = false;
        try {
            for (const part of RxTextTranslate.split(text)) {
                const key = RxTextTranslate.key(part, language);
                const saved = RxTextTranslate.saved().get(key);
                const translated = saved ?? await RxTextTranslate.request(part, language);
                if (saved === undefined) {
                    RxTextTranslate.saved().set(key, translated);
                    fresh = true;
                }
                done.push(translated);
            }
        } finally {
            if (fresh) RxTextTranslate.save();
        }
        return done.join(" ");
    };

    // ---------- кнопка под описанием ----------
    // host — блок с абзацами <p>; link — страница, которую можно открыть переведённой в браузере, если лимит кончился
    static attach = (host, link = "") => {
        const items = [...(host?.querySelectorAll?.("p") || [])].map(node => ({node, original: node.textContent, translated: null}));
        if (!items.length || !RxTextTranslate.needed(items.map(item => item.original).join(" "))) return null;
        const state = {items, link, shown: false, busy: false, error: ""};
        state.bar = document.createElement("div");
        state.bar.className = "tr-bar";
        host.prepend(state.bar);
        state.bar.addEventListener("click", (event) => {
            const action = event.target.closest?.("[data-tr]")?.dataset.tr;
            if (!action) return;
            event.stopPropagation();
            if (action === "more") RxTextTranslate.next(state);
            else if (action === "browser") openExternal(`https://translate.google.com/translate?sl=auto&tl=${RxTextTranslate.language()}&u=${encodeURIComponent(state.link)}`);
            else {
                state.shown = action === "translated";
                RxTextTranslate.render(state);
            }
        });
        RxTextTranslate.render(state);
        return state;
    };

    static render = (state) => {
        const esc = RxFavorites.escape, t = RxTextTranslate.t;
        state.items.forEach(item => { item.node.textContent = state.shown && item.translated !== null ? item.translated : item.original; });
        const ready = state.items.filter(item => item.translated !== null).length;
        const button = (action, icon, label, extra = "") => `<button type="button" class="transparent" data-tr="${action}"${extra}><span class="material-symbols-outlined">${icon}</span><span>${esc(label)}</span></button>`;
        const buttons = [];
        if (state.busy) buttons.push(button("wait", "progress_activity", t("busy"), " disabled"));
        else if (ready && state.shown) {
            if (ready < state.items.length && state.error !== "quota") buttons.push(button("more", "translate", t("more")));
            buttons.push(button("original", "undo", t("original")));
        } else if (ready) buttons.push(button("translated", "translate", t("show")));
        else if (state.error !== "quota") buttons.push(button("more", "translate", t("translate")));
        if (state.error === "quota" && state.link) buttons.push(button("browser", "open_in_new", t("browser")));
        const note = state.error ? t(state.error === "quota" ? "quota" : "failed") : ready && state.shown ? t("by") : "";
        state.bar.innerHTML = `${buttons.join("")}${note ? `<small class="${state.error ? "warn" : ""}">${esc(note)}</small>` : ""}`;
        state.bar.querySelector('[data-tr="more"]')?.setAttribute("title", t("hint"));
    };

    // Следующая порция описания; при обрыве остаётся то, что уже переведено
    static next = async (state) => {
        if (state.busy) return;
        Object.assign(state, {busy: true, shown: true, error: ""});
        RxTextTranslate.render(state);
        let left = RxTextTranslate.STEP;
        try {
            for (const item of state.items) {
                if (item.translated !== null) continue;
                if (left <= 0 || !state.bar.isConnected) break;
                item.translated = RxTextTranslate.needed(item.original) || !/\p{L}{3}/u.test(item.original) || item.original.length < 40
                    ? await RxTextTranslate.translate(item.original) : item.original;
                left -= item.original.length;
                RxTextTranslate.render(state);
            }
        } catch (error) {
            state.error = error?.code === "quota" ? "quota" : "failed";
            RxCollector.writeLog(`Translate: Stopped [error=${error?.message || error}]`);
        } finally {
            state.busy = false;
            RxTextTranslate.render(state);
        }
    };
}
