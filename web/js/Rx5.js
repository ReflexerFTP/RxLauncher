// Оболочка 5.0: верхняя навигация вместо бокового меню, главная как на PS5 (ряд сборок и версий, большая «Играть»),
// всплывающие меню (профиль, «Ещё», загрузки, уведомления), центр управления, поиск Ctrl+K, звуки, первый запуск и тур.
// Сами разделы остаются прежними модулями (RxInstancesUI, RxCatalog, RxModsManager…) — здесь только то, что их связывает
class Rx5 {
    static t = (pathKey, fallback = "") => pathKey.split(".").reduce((node, key) => node?.[key], MESSAGES.rx5) ?? fallback;
    static esc = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);
    static fmt = (text, ...values) => values.reduce((out, value, index) => out.replaceAll(`{${index}}`, value), String(text));

    // ---------- анимации ----------
    static animLevel = () => {
        const level = RxConfig.read("animLevel5", null);
        if (["full", "lite", "off"].includes(level)) return level;
        return RxConfig.read("disableAnimations", false) === true ? "off" : "full";
    };

    static setAnimLevel = (level) => {
        if (!["full", "lite", "off"].includes(level)) return;
        // Чтобы выключатель «без анимаций» и режим слабого ПК вернули именно тот уровень, который был
        if (level === "off" && Rx5.animLevel() !== "off") RxConfig.write("animLevelBeforeOff", Rx5.animLevel());
        RxConfig.write("animLevel5", level);
        RxConfig.write("disableAnimations", level === "off");
        document.documentElement.classList.toggle("noAnimations", level === "off");
        document.documentElement.classList.toggle("rx5-lite", level === "lite");
        $(`#modal-settings [data-setting="disableAnimations"] input`).prop("checked", level === "off");
        $("[data-rx5-anim] button, [data-rx5-anim-choice] button").each(function () { this.classList.toggle("on", this.dataset.level === level); });
        // Центр управления и настройки вызывают это при каждом открытии: фон перерисовываем, только если уровень сменился
        if (Rx5.appliedAnimLevel === level) return;
        Rx5.appliedAnimLevel = level;
        RxBackdrop.resize();
        RxBackdrop.kick();
    };

    static appliedAnimLevel = "";

    // Выключатель «без анимаций» (настройки, режим слабого ПК) — тот же уровень, а не отдельный флаг:
    // раньше флаг сбрасывался при каждом запуске, потому что уровень оставался прежним
    static setAnimationsOff = (off) => {
        if (off) return Rx5.setAnimLevel("off");
        if (Rx5.animLevel() !== "off") return Rx5.setAnimLevel(Rx5.animLevel());
        const previous = RxConfig.read("animLevelBeforeOff", "full");
        Rx5.setAnimLevel(previous === "lite" ? "lite" : "full");
    };

    // ---------- акцент ----------
    static ACCENTS = {white: "#ffffff", red: "#ff5a52", orange: "#ff9f43", yellow: "#f5d547", green: "#4ade80", cyan: "#3dd6f5", blue: "#5b8cff", pink: "#ff7ab6"};

    static accent = () => Rx5.ACCENTS[RxConfig.read("accent5", "white")] ? RxConfig.read("accent5", "white") : "white";

    static applyAccent = (key = Rx5.accent()) => {
        const color = Rx5.ACCENTS[key] || Rx5.ACCENTS.white;
        const root = document.documentElement.style;
        root.setProperty("--acc", color);
        // Текст на акценте: на светлых — чёрный, на насыщенных — тоже чёрный читается лучше белого
        root.setProperty("--acc-ink", "#050505");
        root.setProperty("--acc-soft", `color-mix(in srgb, ${color} 18%, transparent)`);
        document.documentElement.dataset.accent = key;
        // Старые разделы красятся переменными темы: акцент вместо цвета темы, нейтральные чёрные поверхности
        RxThemes.applyModeClasses("dark");
        Object.entries({
            primary: color, primaryLighter: color, primaryDarker: `color-mix(in srgb, ${color} 80%, #000)`, text: "#050505",
            primaryBg: "#0c0c0e", primaryBgLight: "#151518", primaryBgLighter: "#1e1e22", primaryBgDark: "#08080a", primaryBgShadow: "rgba(12, 12, 14, .3)"
        }).forEach(([name, value]) => root.setProperty(`--theme-${name}`, value));
    };

    static setAccent = (key) => {
        if (!Rx5.ACCENTS[key]) return;
        RxConfig.write("accent5", key);
        Rx5.applyAccent(key);
        Rx5.renderAccents();
    };

    // ---------- звуки (синтез, без файлов) ----------
    static sfx = {
        ctx: null, out: null, last: 0,
        on: () => RxConfig.read("sfx5", true) !== false && Rx5.animLevel() !== "off",
        vol: () => Math.max(0, Math.min(1, Number(RxConfig.read("sfx5Volume", 40)) / 100)),
        init() {
            if (!this.ctx) {
                try {
                    this.ctx = new AudioContext();
                    this.out = this.ctx.createGain();
                    this.out.connect(this.ctx.destination);
                } catch (_) { return; }
            }
            if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
        },
        tone(freq, duration, {type = "sine", gain = .2, to = 0, delay = 0, attack = .004} = {}) {
            if (!this.on() || !this.ctx) return;
            const context = this.ctx, start = context.currentTime + delay, osc = context.createOscillator(), amp = context.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, start);
            if (to) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
            amp.gain.setValueAtTime(0, start);
            amp.gain.linearRampToValueAtTime(gain * this.vol(), start + attack);
            amp.gain.exponentialRampToValueAtTime(.0001, start + duration);
            osc.connect(amp).connect(this.out);
            osc.start(start);
            osc.stop(start + duration + .02);
        },
        noise(duration, from, to, gain = .12) {
            if (!this.on() || !this.ctx) return;
            const context = this.ctx, start = context.currentTime, source = context.createBufferSource();
            const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate), data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            source.buffer = buffer;
            const filter = context.createBiquadFilter();
            filter.type = "bandpass";
            filter.Q.value = 1.2;
            filter.frequency.setValueAtTime(from, start);
            filter.frequency.exponentialRampToValueAtTime(to, start + duration);
            const amp = context.createGain();
            amp.gain.setValueAtTime(0, start);
            amp.gain.linearRampToValueAtTime(gain * this.vol(), start + duration * .3);
            amp.gain.exponentialRampToValueAtTime(.0001, start + duration);
            source.connect(filter).connect(amp).connect(this.out);
            source.start(start);
        },
        hover() { const now = performance.now(); if (now - this.last < 45) return; this.last = now; this.tone(2400, .035, {gain: .03}); },
        click() { this.tone(820, .07, {gain: .1, to: 420}); },
        open() { this.noise(.22, 700, 2600, .08); this.tone(660, .16, {gain: .05, to: 990, delay: .02}); },
        close() { this.noise(.18, 2200, 600, .06); },
        swipe() { this.noise(.16, 900, 3200, .05); },
        ok() { this.tone(1046.5, .35, {gain: .08}); this.tone(1568, .5, {gain: .07, delay: .09}); },
        err() { this.tone(220, .22, {type: "triangle", gain: .14, to: 140}); },
        start() { [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => this.tone(freq, .6, {gain: .06, delay: index * .07})); },
        hello() { [392, 523.25, 659.25, 783.99, 987.77].forEach((freq, index) => this.tone(freq, 1.4, {gain: .04, delay: index * .12, attack: .08})); }
    };

    static HOVER = ".rx5-nav a, .rx5-ib, .account-chip, .rx5-tw, .rx5-card, .rx5-pill, .rx5-cb, .rx5-tile2, .rx5-pp-row, .rx5-acc, .rx5-bgc, .rx5-moregrid button, .rx5-choice button, .flyout button, .flyout #versionSelect";

    static bindSounds = () => {
        addEventListener("pointerdown", () => Rx5.sfx.init(), true);
        let hovered = null;
        document.addEventListener("pointerover", (event) => {
            const element = event.target.closest?.(Rx5.HOVER);
            if (element && element !== hovered) { hovered = element; Rx5.sfx.hover(); }
            else if (!element) hovered = null;
        });
        document.addEventListener("click", (event) => {
            if (event.target.closest?.("button, a, .rx5-tw, .rx5-card, .rx5-acc, .rx5-bgc, .account-chip, .switch, .chip, .item")) Rx5.sfx.click();
        }, true);
        // Ошибки и успехи из уведомлений — со звуком
        const create = RxToasts.create.bind(RxToasts);
        RxToasts.create = (text, icon = "info", description = "", options = {}) => {
            const result = create(text, icon, description, options);
            try {
                const opts = RxToasts.normalizeOptions(options);
                const type = opts.type || RxToasts.detectType(icon);
                if (type === "error") Rx5.sfx.err();
                else if (type === "success") Rx5.sfx.ok();
                Rx5.addNote({text, icon, description, type});
            } catch (_) {}
            return result;
        };
    };

    // ---------- навигация ----------
    // Разделы, открываемые вкладками сверху; остальные (статистика, скриншоты…) подсвечивают «Ещё»
    static NAV = ["content", "versions", "catalog", "instances", "mods", "friends"];
    static current = "content";

    // Нажали несколько разделов подряд — остаётся последний, а не тот, чей переход закончился позже
    static going = 0;
    static go = async (name) => {
        Rx5.closeAll();
        if (name === "more") return Rx5.pop("more", document.querySelector('.rx5-nav a[data-nav="more"]'));
        const ticket = ++Rx5.going;
        if (name === "versions") {
            if (RxModals.isModalShown("versions") && !RxModals.closing.has("versions")) return true;
            Rx5.current = "versions";
            Rx5.syncNav();
            return RxModals.showModal("versions");
        }
        if (RxModals.isModalShown("versions")) await RxModals.hideModal("versions");
        await RxModals.transition.catch(() => {});
        if (ticket !== Rx5.going || !$(`.modal#modal-${name}`).length) return false;
        if (RxModals.currentModalName() === name) return true;
        if (Rx5.NAV.includes(Rx5.current) && Rx5.current !== name) Rx5.sfx.swipe();
        return RxModals.switchModal(name);
    };

    static syncNav = () => {
        const shownVersions = RxModals.isModalShown("versions");
        const name = shownVersions ? "versions" : (RxModals.currentModalName() || "content");
        Rx5.current = name;
        const target = Rx5.NAV.includes(name) ? name : "more";
        document.body.dataset.section = name;
        const links = document.querySelectorAll(".rx5-nav a[data-nav]");
        links.forEach(link => link.classList.toggle("on", link.dataset.nav === target));
        Rx5.moveNavLine();
    };

    // Замер — один раз в кадр: переход между разделами звал его трижды, и каждый раз страница раскладывалась заново
    static navLineFrame = 0;
    static moveNavLine = () => {
        if (!Rx5.navLineFrame) Rx5.navLineFrame = requestAnimationFrame(Rx5.placeNavLine);
    };

    static placeNavLine = () => {
        Rx5.navLineFrame = 0;
        const active = document.querySelector(".rx5-nav a.on");
        const line = document.querySelector(".rx5-navline");
        if (!active || !line) return;
        // Короткая черта по центру активного раздела
        const left = `${active.offsetLeft + active.offsetWidth / 2 - 9}px`;
        if (line.style.left === left && line.style.width) return;
        line.style.left = left;
        line.style.width = "18px";
    };

    // ---------- всплывающие меню ----------
    static openPop = null;

    // «Ещё»: главная страница и «Инструменты»; высота меню подстраивается под открытую
    static morePage = (name, animate = true) => {
        const pages = document.querySelector("#rx5-pop-more .mr-pages");
        if (!pages) return;
        pages.classList.toggle("still", !animate);
        pages.classList.toggle("tools", name === "tools");
        for (const page of pages.children) {
            const on = page.dataset.morePage === name;
            page.inert = !on;
            if (on) pages.style.height = `${page.offsetHeight}px`;
        }
        if (animate) {
            Rx5.sfx.swipe();
            pages.querySelector(`[data-more-page="${name}"] button`)?.focus({preventScroll: true});
        }
    };

    static closeAll = () => {
        if (Rx5.openPop) {
            Rx5.openPop.classList.remove("on");
            Rx5.openPop = null;
        }
        document.querySelectorAll(".rx5-ib.act, .account-chip.act, .rx5-nav a.act, .rx5-cb.act").forEach(item => item.classList.remove("act"));
        document.querySelector("[data-rx5-cc]")?.classList.remove("on");
        document.querySelector("[data-rx5-palette]")?.classList.remove("on");
        document.querySelector("[data-rx5-scrim]")?.classList.remove("on");
    };

    static pop = (id, anchor) => {
        const element = document.getElementById(`rx5-pop-${id}`);
        if (!element || !anchor) return;
        const wasOpen = Rx5.openPop === element;
        Rx5.closeAll();
        if (wasOpen) return Rx5.sfx.close();
        if (id === "profile") Rx5.renderProfile();
        if (id === "downloads") Rx5.renderDownloads();
        if (id === "notes") Rx5.renderNotes(true);
        if (id === "more") { Rx5.morePage("main", false); RxYear.syncEntry(); }
        const rect = anchor.getBoundingClientRect();
        element.style.transformOrigin = "";
        if (id === "pack") {
            element.style.left = `${Math.round(rect.left)}px`;
            element.style.right = "auto";
            element.style.top = "auto";
            element.style.bottom = `${Math.round(innerHeight - rect.top + 10)}px`;
            element.style.transformOrigin = "bottom left";
        } else if (id === "more") {
            // В узком окне меню не должно уходить за правый край
            element.style.left = `${Math.max(12, Math.min(Math.round(rect.left - 20), innerWidth - element.offsetWidth - 12))}px`;
            element.style.right = "auto";
            element.style.bottom = "auto";
            element.style.top = `${Math.round(rect.bottom + 12)}px`;
            element.style.transformOrigin = "top left";
        } else {
            element.style.left = "auto";
            element.style.bottom = "auto";
            element.style.right = `${Math.max(12, Math.round(innerWidth - rect.right))}px`;
            // Внизу окна места нет — открываем вверх от кнопки
            const height = element.offsetHeight;
            const below = rect.bottom + 10 + height <= innerHeight - 12;
            element.style.top = `${Math.round(below ? rect.bottom + 10 : Math.max(12, rect.top - height - 10))}px`;
            element.style.transformOrigin = below ? "" : "bottom right";
        }
        element.classList.add("on");
        anchor.classList.add("act");
        Rx5.openPop = element;
        document.querySelector("[data-rx5-scrim]").classList.add("on");
        Rx5.sfx.open();
    };

    // ---------- профиль ----------
    static faceFor = (account) => {
        try { return RxAccountsUI.getAvatarURL(account); } catch (_) { return "assets/icon.png"; }
    };

    static renderProfile = () => {
        const accounts = Object.values(RxAccountsManager.getAccounts());
        const activeId = RxAccountsManager.getActiveAccount();
        const active = accounts.find(acc => acc.uuid === activeId);
        const $pop = $("#rx5-pop-profile");
        $pop.find("[data-rx5-me-face]").attr("src", active ? Rx5.faceFor(active) : "assets/icon.png");
        $pop.find("[data-rx5-me-nick]").text(active ? active.nickname : Rx5.t("profile.noNick"));
        const rxNick = RxAccount.isLoggedIn() ? RxAccount.user.nick : "";
        $pop.find("[data-rx5-me-type]").text([active ? RxAccountsUI.typeDisplayName(active.type) : "", rxNick ? `RxLauncher · ${rxNick}` : ""].filter(Boolean).join(" · "));
        $pop.find("[data-rx5-rxacc]").text(rxNick ? Rx5.t("profile.rxAccountIn") : Rx5.t("profile.rxAccount"));
        $pop.find("[data-rx5-accounts]").html(accounts.length ? accounts.slice(0, 6).map(acc => `
            <div class="rx5-acc${acc.uuid === activeId ? " on" : ""}" data-rx5-account="${Rx5.esc(acc.uuid)}" tabindex="0">
                <img class="rx5-face" src="${Rx5.esc(Rx5.faceFor(acc))}" alt=""/>
                <div><b>${Rx5.esc(acc.nickname)}</b><small>${Rx5.esc(RxAccountsUI.typeDisplayName(acc.type))}</small></div>
                <span class="material-symbols-outlined ok">check</span>
            </div>`).join("") : `<div class="rx5-empty">${Rx5.esc(Rx5.t("profile.empty"))}</div>`);
        $pop.find("img").on("error", function () { $(this).off("error").attr("src", "assets/icon.png"); });
    };

    // ---------- загрузки: зеркало панели запуска ----------
    static task = {mode: "idle", title: "", description: "", progress: -1};
    static history = [];

    static hookFlyout = () => {
        const changeMode = RxFlyout.changeMode;
        RxFlyout.changeMode = async (mode) => {
            const result = await changeMode(mode);
            const was = Rx5.task.mode;
            Rx5.task.mode = mode;
            if (mode === "idle" && was !== "idle" && Rx5.task.title) {
                Rx5.history.unshift({title: Rx5.task.title, at: Date.now()});
                Rx5.history = Rx5.history.slice(0, 5);
            }
            if (mode !== "progress") Rx5.task.progress = mode === "idle" ? -1 : Rx5.task.progress;
            Rx5.renderTask();
            return result;
        };
        const setText = RxFlyout.setText;
        RxFlyout.setText = (text = "", description = "") => {
            setText(text, description);
            if (text) Rx5.task.title = text;
            Rx5.task.description = description;
            Rx5.renderTask();
        };
        const setProgress = RxFlyout.setProgress;
        RxFlyout.setProgress = (progress) => {
            const result = setProgress(progress);
            Rx5.task.progress = progress;
            $("#mainProgress .percent").text(progress >= 0 ? `${Math.round(progress)}%` : "");
            Rx5.renderTask();
            return result;
        };
    };

    static renderTask = () => {
        const busy = Rx5.task.mode !== "idle";
        const percent = Rx5.task.progress >= 0 ? Math.round(Rx5.task.progress) : -1;
        $("[data-rx5-dl-badge]").toggleClass("on", busy).text(busy ? (percent >= 0 ? `${percent}` : "•") : "");
        document.body.classList.toggle("rx5-busy", busy);
        if (Rx5.openPop?.id === "rx5-pop-downloads") Rx5.renderDownloads();
    };

    static renderDownloads = () => {
        const busy = Rx5.task.mode !== "idle";
        const percent = Rx5.task.progress >= 0 ? Math.round(Rx5.task.progress) : null;
        const current = busy ? `<div class="rx5-dl">
            <b><span>${Rx5.esc(Rx5.task.title || Rx5.t("downloads.working"))}</span><span>${percent === null ? "" : `${percent}%`}</span></b>
            <small>${Rx5.esc(Rx5.task.description || "")}</small>
            <div class="rx5-bar${percent === null ? " ind" : ""}"><i style="width:${percent ?? 30}%"></i></div>
            ${RxStarter.cancelRequested || !$("#cancelLaunchButton").is(":visible") ? "" : `<button class="rx5-link" data-rx5-act="cancelLaunch">${Rx5.esc(MESSAGES.flyout.cancel)}</button>`}
        </div>` : "";
        const done = Rx5.history.map(item => `<div class="rx5-dl done"><b><span>${Rx5.esc(item.title)}</span><span class="material-symbols-outlined">check</span></b><small>${Rx5.esc(Rx5.ago(item.at))}</small></div>`).join("");
        $("[data-rx5-dl-list]").html(current + done || `<div class="rx5-empty">${Rx5.esc(Rx5.t("downloads.empty"))}</div>`);
    };

    static ago = (time) => {
        const minutes = Math.round((Date.now() - time) / 60000);
        const rtf = RxUtils.intl("RelativeTimeFormat", RxTranslator.getCurrentLanguage(), {numeric: "auto"});
        if (minutes < 60) return rtf.format(-minutes, "minute");
        if (minutes < 1440) return rtf.format(-Math.round(minutes / 60), "hour");
        return rtf.format(-Math.round(minutes / 1440), "day");
    };

    // ---------- уведомления: история всплывашек и объявления с сайта ----------
    static notes = [];
    static unseen = 0;

    static addNote = (note) => {
        if (!note?.text) return;
        const last = Rx5.notes[0];
        if (last && last.text === note.text && last.description === note.description) { last.at = Date.now(); last.count = (last.count || 1) + 1; }
        else Rx5.notes.unshift({...note, at: Date.now()});
        Rx5.notes = Rx5.notes.slice(0, 30);
        if (Rx5.openPop?.id === "rx5-pop-notes") return Rx5.renderNotes(true);
        Rx5.unseen++;
        Rx5.renderNoteBadge();
    };

    static renderNoteBadge = () => {
        const announcements = typeof RxFeed !== "undefined" ? RxFeed.visibleAnnouncements().length : 0;
        const count = Rx5.unseen + (RxConfig.read("rx5NotesSeen", 0) < announcements ? announcements : 0);
        $("[data-rx5-note-badge]").toggleClass("on", count > 0).text(count > 9 ? "9+" : count || "");
    };

    static renderNotes = (markSeen = false) => {
        const announcements = typeof RxFeed !== "undefined" ? RxFeed.visibleAnnouncements() : [];
        const items = [
            ...announcements.map(item => `<div class="rx5-note feed" data-rx5-feed="${Number(item.id)}">
                <span class="material-symbols-outlined">${Rx5.esc(RxFeed.KIND_ICONS[item.kind] || "campaign")}</span>
                <div><b>${Rx5.esc(item.title)}</b>${item.text ? `<small>${Rx5.esc(item.text)}</small>` : ""}</div>
                <button class="rx5-x" data-rx5-feed-hide="${Number(item.id)}" title="${Rx5.esc(MESSAGES.commons.close)}"><span class="material-symbols-outlined">close</span></button>
            </div>`),
            ...Rx5.notes.map(note => `<div class="rx5-note ${Rx5.esc(note.type || "info")}">
                <span class="material-symbols-outlined">${Rx5.esc(note.icon || "info")}</span>
                <div><b>${Rx5.esc(note.text)}${note.count > 1 ? ` <em>×${note.count}</em>` : ""}</b><small>${Rx5.esc([note.description, Rx5.ago(note.at)].filter(Boolean).join(" · "))}</small></div>
            </div>`)
        ].join("");
        $("[data-rx5-notes]").html(items || `<div class="rx5-empty">${Rx5.esc(Rx5.t("notes.empty"))}</div>`);
        if (markSeen) {
            Rx5.unseen = 0;
            RxConfig.write("rx5NotesSeen", announcements.length);
        }
        Rx5.renderNoteBadge();
    };

    // ---------- главная: ряд сборок и версий ----------
    static rowItems = [];
    static BLOCKS = {vanilla: "grass", fabric: "sand", quilt: "diamond", forge: "stone", neoforge: "redstone", forgeOptiFine: "tnt", horizon: "diamond", custom: "stone"};

    static itemFor = (versionId) => {
        const parsed = RxVersionsManager.parseVersionID(versionId);
        const stats = RxPlayStats.getByID(versionId) || {};
        if (parsed.type === "pack") {
            const manifest = RxPacks.getPackInfo(parsed.name);
            if (!manifest) return null;
            const base = manifest.baseVersion || {};
            return {
                id: versionId, pack: parsed.name, name: manifest.displayName || parsed.name,
                loader: RxVersionsUI.TYPE_LABELS[base.type] || (base.type === "custom" ? MESSAGES.versions.custom : "Minecraft"),
                version: base.number || "", type: base.type || "vanilla",
                icon: RxInstancesUI.iconFor({...manifest, id: parsed.name}), blockIcon: manifest.icon === "pack" && Boolean(manifest.blockIcon), customIcon: (manifest.icon === "pack" && !manifest.blockIcon) || /^https:\/\//.test(manifest.icon || ""),
                last: manifest.lastPlayed || stats.lastStart || 0, time: stats.inGame || 0
            };
        }
        if (!parsed.type || versionId === "none") return null;
        return {
            id: versionId, name: parsed.type === "custom" ? parsed.name : `${RxVersionsUI.TYPE_LABELS[parsed.type] || "Minecraft"} ${parsed.name}`,
            loader: RxVersionsUI.TYPE_LABELS[parsed.type] || (parsed.type === "custom" ? MESSAGES.versions.custom : "Minecraft"),
            version: parsed.name, type: parsed.type, icon: "", customIcon: false,
            last: stats.lastStart || 0, time: stats.inGame || 0
        };
    };

    static collectRow = () => {
        const ids = [];
        const add = (id) => { if (id && id !== "none" && !ids.includes(id)) ids.push(id); };
        add(RxVersionsManager.getActiveVersion());
        RxInstancesUI.list().forEach(pack => add(`pack-${pack.id}`));
        // Версии без сборки, в которые недавно играли
        RxPlayStats.getByLastStarted().filter(item => item.parsed?.type && item.parsed.type !== "pack").slice(0, 4).forEach(item => {
            try { if (RxVersionsUI.allVersions.some(ver => ver.id === item.id && ver.installed) || !RxVersionsUI.allVersions.length) add(item.id); } catch (_) {}
        });
        const items = ids.map(id => { try { return Rx5.itemFor(id); } catch (_) { return null; } }).filter(Boolean);
        // Активная — первой, остальные по последнему запуску
        const active = items.shift();
        items.sort((a, b) => (b.last || 0) - (a.last || 0));
        return active ? [active, ...items.slice(0, 11)] : items.slice(0, 12);
    };

    static coverCache = new Map();

    static PACK_BLOCKS = ["grass", "tnt", "diamond", "stone", "redstone", "sand"];

    static cover = (item) => {
        if (item.customIcon && item.icon) return item.icon;
        // Настоящие блоки из клиента игры; пока их нет — нарисованные кодом
        if (item.pack && item.icon && (RxBlockIcons.ready || item.blockIcon)) return item.icon;
        if (!item.pack && RxBlockIcons.ready) return RxBlockIcons.versionUrl(item.version);
        // Сборки без своей картинки различаются блоком по имени, версии — по загрузчику
        let hash = 0;
        for (const char of String(item.pack || "")) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
        const kind = item.pack ? Rx5.PACK_BLOCKS[hash % Rx5.PACK_BLOCKS.length] : (Rx5.BLOCKS[item.type] || "grass");
        if (!Rx5.coverCache.has(kind)) Rx5.coverCache.set(kind, Rx5Art.cover(kind));
        return Rx5.coverCache.get(kind);
    };

    static renderHome = (animate = false) => {
        const $row = $("[data-rx5-row]");
        if (!$row.length) return;
        Rx5.rowItems = Rx5.collectRow();
        const activeId = RxVersionsManager.getActiveVersion();
        const index = Math.max(0, Rx5.rowItems.findIndex(item => item.id === activeId));
        const html = Rx5.rowItems.map((item, i) => `
            <div class="rx5-tw${i === index ? " on" : ""}" data-rx5-tile="${Rx5.esc(item.id)}" tabindex="0" title="${Rx5.esc(item.name)}">
                <div class="rx5-tile${item.customIcon ? " own" : RxBlockIcons.ready || item.blockIcon ? " block" : ""}" style="background-image:url('${Rx5.esc(Rx5.cover(item))}');--blk:url('${Rx5.esc(Rx5.cover(item))}')">${!item.pack && RxBlockIcons.loaderBadge(item.type) ? `<img class="rx5-tload" src="${RxBlockIcons.loaderBadge(item.type)}" alt=""/>` : ""}</div>
                <div class="rx5-tname">${Rx5.esc(item.name)}<small>${Rx5.esc([item.loader, item.version].filter(Boolean).join(" · "))}</small></div>
            </div>`).join("") + `<button type="button" class="rx5-tile add" data-rx5-act="createPack" title="${Rx5.esc(Rx5.t("home.newPack"))}"><span class="material-symbols-outlined">add</span></button>`;
        // Ряд не изменился — плитки не пересоздаются: картинки не мигают и не декодируются заново
        if ($row[0].rxHtml !== html || !$row[0].childElementCount) {
            $row[0].rxHtml = html;
            $row.html(html);
        } else $row.children("[data-rx5-tile]").each((i, tile) => { tile.classList.toggle("on", i === index); });
        Rx5.slideRow(index);
        Rx5.renderHero(Rx5.rowItems[index], animate);
        Rx5.renderCards();
    };

    static slideRow = (index) => {
        // Выбранная плитка не уезжает за правый край: ряд сдвигается, как на консоли
        const $row = $("[data-rx5-row]");
        const shift = Math.max(0, index - 2) * 110;
        Rx5.rowX = -shift;
        $row.css({transition: "", transform: `translateX(${-shift}px)`});
    };

    // Ряд сборок тянется мышью с инерцией: плитки «весят» — качаются от рывка и пружинят обратно, у краёв ряд сопротивляется
    static rowX = 0;
    static rowDragged = 0;
    static bindRowDrag = () => {
        const wrap = document.querySelector(".rx5-row-wrap");
        const row = wrap?.querySelector("[data-rx5-row]");
        if (!wrap || !row || wrap.dataset.drag) return;
        wrap.dataset.drag = "1";
        const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
        const bounds = () => [Math.min(0, wrap.clientWidth - 140 - row.scrollWidth), 0];
        const place = (x, glide) => {
            row.style.transition = glide ? "transform 1.1s cubic-bezier(.16, 1, .3, 1)" : "none";
            row.style.transform = `translateX(${x}px)`;
            Rx5.rowX = x;
        };
        let start = null, base = 0, lastX = 0, lastT = 0, velocity = 0, moved = false;
        wrap.addEventListener("pointerdown", (event) => {
            if (event.button !== 0) return;
            start = event.clientX;
            base = Rx5.rowX;
            lastX = event.clientX;
            lastT = performance.now();
            velocity = 0;
            moved = false;
        });
        window.addEventListener("pointermove", (event) => {
            if (start === null) return;
            const dx = event.clientX - start;
            if (!moved && Math.abs(dx) < 6) return;
            moved = true;
            wrap.classList.add("dragging");
            const [min, max] = bounds();
            let x = base + dx;
            if (x > max) x = max + (x - max) * .3;
            if (x < min) x = min + (x - min) * .3;
            place(x, false);
            const now = performance.now();
            velocity = velocity * .4 + (event.clientX - lastX) / Math.max(1, now - lastT) * .6;
            lastX = event.clientX;
            lastT = now;
        });
        // Жест прервала система (перо, сенсор, переключение окна): ряд возвращается на место, а не «прилипает» к курсору
        const cancel = () => {
            if (start === null) return;
            start = null;
            if (!moved) return;
            wrap.classList.remove("dragging");
            place(base, true);
        };
        window.addEventListener("pointercancel", cancel);
        window.addEventListener("blur", cancel);
        window.addEventListener("pointerup", () => {
            if (start === null) return;
            start = null;
            if (!moved) return;
            wrap.classList.remove("dragging");
            const [min, max] = bounds();
            const intent = Rx5.rowX + velocity * 320;
            const target = clamp(intent, min, max);
            Rx5.rowDragged = performance.now();
            // Как колесо выбора: выбирается плитка, которая остановится на месте выбранной, и ряд встаёт по ней
            const tiles = [...row.querySelectorAll(".rx5-tw")];
            const current = row.querySelector(".rx5-tw.on");
            if (!tiles.length || !current) return place(target, true);
            const slot = current.offsetLeft + base;
            let pick = tiles[0], distance = Infinity;
            for (const tile of tiles) {
                // По тому, куда протянули (а не где ряд упёрся в край): короткий ряд тоже листается по плиткам
                const gap = Math.abs(tile.offsetLeft + intent - slot);
                if (gap < distance) { distance = gap; pick = tile; }
            }
            if (pick === current) return place(base, true);
            Rx5.selectTile(pick.dataset.rx5Tile);
        });
        // Отпустили после перетаскивания — это не клик по плитке
        wrap.addEventListener("click", (event) => {
            if (performance.now() - Rx5.rowDragged < 300) {
                event.stopPropagation();
                event.preventDefault();
            }
        }, true);
        wrap.addEventListener("wheel", (event) => {
            event.preventDefault();
            const [min, max] = bounds();
            const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
            place(clamp(Rx5.rowX - delta * 1.2, min, max), true);
        }, {passive: false});
    };
    static wheelTimer = 0;

    static renderHero = (item, animate = false) => {
        const $hero = $("[data-rx5-hero]");
        if (!item) {
            $hero.find("[data-rx5-cap]").text(Rx5.t("home.noVersionCap"));
            $hero.find("[data-rx5-title]").text(Rx5.t("home.noVersion"));
            $hero.find("[data-rx5-meta]").html(`<span>${Rx5.esc(Rx5.t("home.noVersionText"))}</span>`);
        } else {
            $hero.find("[data-rx5-cap]").text([item.loader, item.version ? `Minecraft ${item.version}` : ""].filter(Boolean).join(" · "));
            $hero.find("[data-rx5-title]").text(item.name);
            const meta = [];
            if (item.pack) {
                const cachedMods = typeof RxInstancesUI.cachedModCount === "function" ? RxInstancesUI.cachedModCount(item.pack) : null;
                const modsText = cachedMods !== null ? String(cachedMods) : "…";
                meta.push(`<span data-rx5-hero-mods="${Rx5.esc(item.pack)}"><b>${modsText}</b> ${Rx5.esc(Rx5.plural(cachedMods ?? 0, Rx5.t("home.modsForms")))}</span>`);
                if (typeof RxInstancesUI.countModsAsync === "function") {
                    const packId = item.pack;
                    RxInstancesUI.countModsAsync(packId).then(count => {
                        const $slot = $hero.find(`[data-rx5-hero-mods="${CSS.escape(packId)}"]`);
                        if ($slot.length) $slot.html(`<b>${count}</b> ${Rx5.esc(Rx5.plural(count, Rx5.t("home.modsForms")))}`);
                    });
                }
            }
            meta.push(`<span>${Rx5.esc(item.last ? Rx5.fmt(Rx5.t("home.lastPlayed"), Rx5.ago(item.last)) : Rx5.t("home.neverPlayed"))}</span>`);
            if (item.time > 0) meta.push(`<span><b>${Rx5.esc(Rx5.hours(item.time))}</b> ${Rx5.esc(Rx5.t("home.inGame"))}</span>`);
            const fps = RxFps.last(item.id);
            if (fps) meta.push(`<span class="rx5-fps" data-rx5-pack="fps" role="button" tabindex="0" title="${Rx5.esc(MESSAGES.fps.details)}"><b>${fps.avg}</b> FPS</span>`);
            $hero.find("[data-rx5-meta]").html(meta.join(""));
        }
        RxBackdrop.art(item?.id);
        // Кнопка версии показывает номер игры, а не название сборки (оно и так крупно сверху)
        const $select = $("#versionSelect");
        if (!$select.find(".rx5-vtext").length) $select.prepend(`<span class="material-symbols-outlined rx5-vicon">deployed_code</span><span class="rx5-vtext"></span>`);
        $select.find(".rx5-vtext").text(item ? (item.version || item.name) : MESSAGES.commons.notSelected);
        // Шрифт заголовка уменьшается для длинных названий
        const title = $hero.find("[data-rx5-title]")[0];
        if (title) title.style.fontSize = item && item.name.length > 18 ? `${Math.max(44, 82 - (item.name.length - 18) * 2.2)}px` : "";
        if (animate) {
            $hero.removeClass("swap");
            void $hero[0]?.offsetWidth;
            $hero.addClass("swap");
        }
        Rx5.renderQuickPlay(item);
    };

    // Quick Play: 3 последних мира активной сборки/версии (MC 1.20+) и 2 сохранённых сервера
    static qpGen = 0;

    static renderQuickPlay = async (item) => {
        const $bar = $("[data-rx5-qp]");
        if (!$bar.length) return;
        const gen = ++Rx5.qpGen;
        if (!item || !item.id || item.type === "horizon") {
            $bar.prop("hidden", true).empty();
            return;
        }
        const chips = [];
        try {
            const canWorldQp = typeof RxLaunchConfigurator !== "undefined" && RxLaunchConfigurator.isQuickPlayVersion(item.version);
            if (canWorldQp) {
                const savesDir = path.join(RxUtils.getGameRoot(item.id), "saves");
                let entries = [];
                try { entries = await fsPromises.readdir(savesDir, {withFileTypes: true}); } catch (_) {}
                const worlds = [];
                for (const entry of entries) {
                    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
                    const full = path.join(savesDir, entry.name);
                    try {
                        const stat = await fsPromises.stat(path.join(full, "level.dat"));
                        worlds.push({folder: entry.name, full, mtime: stat.mtimeMs});
                    } catch (_) {}
                }
                worlds.sort((a, b) => b.mtime - a.mtime);
                for (const w of worlds.slice(0, 3)) {
                    let title = w.folder;
                    try {
                        const info = await RxWorldsManager.getWorldInfo(w.full);
                        if (info?.name) title = info.name;
                    } catch (_) {}
                    chips.push({kind: "world", value: w.folder, label: title});
                }
            }
            if (typeof RxMinecraftServers !== "undefined") {
                for (const srv of RxMinecraftServers.getSavedServers().slice(0, 2)) {
                    chips.push({kind: "server", value: srv.ip, label: srv.name || srv.ip});
                }
            }
        } catch (_) {}
        if (gen !== Rx5.qpGen) return;
        if (!chips.length) {
            $bar.prop("hidden", true).empty();
            return;
        }
        const label = Rx5.t("home.quickPlay", "Быстрый вход");
        $bar.prop("hidden", false).html(
            `<span class="rx5-qp-label">${Rx5.esc(label)}</span>` +
            chips.map(c => c.kind === "world"
                ? `<button type="button" class="rx5-qchip" data-rx5-qp-world="${Rx5.esc(c.value)}" title="${Rx5.esc(c.label)}"><span class="material-symbols-outlined">public</span><span>${Rx5.esc(c.label)}</span></button>`
                : `<button type="button" class="rx5-qchip srv" data-rx5-qp-server="${Rx5.esc(c.value)}" title="${Rx5.esc(c.value)}"><span class="material-symbols-outlined">dns</span><span class="rx5-qname">${Rx5.esc(c.label)}</span><span class="rx5-qstate" data-server-status="${Rx5.esc(c.value)}"></span></button>`
            ).join("")
        );
        RxServerStatus.watch($bar[0]);
    };

    static plural = (count, forms) => {
        if (!Array.isArray(forms)) return String(forms || "");
        const language = RxTranslator.getCurrentLanguage();
        if (language === "en") return count === 1 ? forms[0] : forms[1] || forms[0];
        const n = Math.abs(count) % 100, last = n % 10;
        if (n > 10 && n < 20) return forms[2] || forms[1];
        if (last > 1 && last < 5) return forms[1];
        if (last === 1) return forms[0];
        return forms[2] || forms[1];
    };

    static hours = (seconds) => {
        const hours = seconds / 3600;
        if (hours < 1) return `${Math.max(1, Math.round(seconds / 60))} ${Rx5.t("units.min")}`;
        return `${hours < 10 ? hours.toFixed(1).replace(/\.0$/, "") : Math.round(hours)} ${Rx5.t("units.h")}`;
    };

    static selectTile = (id) => {
        if (!id || id === RxVersionsManager.getActiveVersion()) return;
        RxVersionsManager.setActiveVersion(id);
        Rx5.sfx.swipe();
    };

    // Выделить плитку активной версии (её могли выбрать и в «Сборках», и на странице «Версии»)
    static focusTile = (id, animate = true) => {
        const index = Rx5.rowItems.findIndex(item => item.id === id);
        if (index < 0) return Rx5.renderHome(animate);
        $("[data-rx5-row] .rx5-tw").each(function (i) { this.classList.toggle("on", i === index); });
        Rx5.slideRow(index);
        Rx5.renderHero(Rx5.rowItems[index], animate);
        Rx5.renderCards();
    };

    static stepTile = (delta) => {
        const index = Rx5.rowItems.findIndex(item => item.id === RxVersionsManager.getActiveVersion());
        const next = Rx5.rowItems[Math.max(0, Math.min(Rx5.rowItems.length - 1, index + delta))];
        if (next) Rx5.selectTile(next.id);
    };

    static renderCards = () => {
        // Друзья
        const friends = typeof RxFriends !== "undefined" ? RxFriends.state.friends || [] : [];
        const online = friends.filter(friend => friend.online);
        const playing = online.filter(friend => friend.status === "playing");
        const $faces = $("[data-rx5-card-faces]");
        if (online.length) {
            $faces.html(online.slice(0, 3).map(friend => `<img src="${Rx5.esc(RxFriendsUI.head(friend.nick, 32))}" alt=""/>`).join(""));
            $faces.find("img").on("error", function () { $(this).off("error").attr("src", "assets/icon.png"); });
        } else $faces.html(`<span class="material-symbols-outlined">diversity_3</span>`);
        $("[data-rx5-card-friends]").text(!RxAccount.isLoggedIn() ? Rx5.t("cards.friendsLogin")
            : playing.length ? Rx5.fmt(Rx5.t("cards.friendsPlaying"), playing.length)
                : online.length ? Rx5.fmt(Rx5.t("cards.friendsOnline"), online.length) : Rx5.t("cards.friendsNone"));

        // Время в игре за неделю
        try {
            // Сумма по дням за неделю — без полного пересчёта сессий (getDashboard занимал ~200 мс)
            const days = RxPlayStats.data?.days || {};
            let seconds = 0;
            for (let i = 0; i < 7; i++) seconds += Number(days[RxPlayStats.dayKey(Date.now() - i * 864e5)]?.playSeconds) || 0;
            $("[data-rx5-card-time]").text(seconds > 0 ? Rx5.fmt(Rx5.t("cards.timeWeek"), Rx5.hours(seconds)) : Rx5.t("cards.timeNone"));
        } catch (_) {
            $("[data-rx5-card-time]").text(Rx5.t("cards.timeNone"));
        }

        // Память
        const activeId = RxVersionsManager.getActiveVersion();
        let mb = 0;
        try { mb = RxMemoryAdvisor.launchMemoryMb(activeId); } catch (_) {}
        const total = RxMemoryAdvisor.totalMb();
        $("[data-rx5-card-ram]").text(`${Rx5.gb(mb)}${RxMemoryAdvisor.isEnabled() ? ` · ${Rx5.t("cards.auto")}` : ""}`);
        $("[data-rx5-card-ring]").css("--p", `${Math.min(100, Math.round(mb / Math.max(1, total) * 100))}%`);
        Rx5.renderShotCard();
    };

    static gb = (mb) => `${(mb / 1024).toFixed(1).replace(/\.0$/, "")} ${MESSAGES.units?.gb || "ГБ"}`;

    // Последний скриншот: кэшируем результат на 30 с, чтобы rxFriendsChanged и листание плиток не сканировали 20 папок каждый раз
    static shotCacheAt = 0;
    static shotScanning = false;
    static lastShotFile = "";

    static copyLastShot = async () => {
        if (!Rx5.lastShotFile || !fs.existsSync(Rx5.lastShotFile)) return false;
        const ok = await ipcRenderer.invoke("screenshot-action", {action: "copy", file: Rx5.lastShotFile}).catch(() => false);
        if (ok) RxToasts.create(MESSAGES.screenshots?.copied || "Скриншот скопирован", "content_copy", path.basename(Rx5.lastShotFile), "success");
        return Boolean(ok);
    };

    static renderShotCard = async (force = false) => {
        if (Rx5.shotScanning || (!force && Date.now() - Rx5.shotCacheAt < 30000)) return;
        Rx5.shotScanning = true;
        try {
            const sources = RxScreenshotsUI.getSources();
            let latest = null;
            for (const source of sources.slice(0, 20)) {
                const dir = source.dir;
                if (typeof dir !== "string") continue;
                let names = [];
                try { names = (await fsPromises.readdir(dir)).filter(name => /\.(png|jpe?g)$/i.test(name)); } catch (_) { continue; }
                for (const name of names.slice(-30)) {
                    const file = path.join(dir, name);
                    const time = Number(name.match(/(\d{4})-(\d{2})-(\d{2})_(\d{2})\.(\d{2})\.(\d{2})/)?.slice(1).join("")) || 0;
                    if (!latest || time > latest.time) latest = {file, time};
                }
            }
            Rx5.shotCacheAt = Date.now();
            if (!latest) {
                Rx5.lastShotFile = "";
                $("[data-rx5-copy-shot]").prop("hidden", true);
                $("[data-rx5-card-shot]").html(`<span class="material-symbols-outlined">photo_library</span>`).css("background-image", "");
                $("[data-rx5-card-shot-text]").text(Rx5.t("cards.shotNone"));
                return;
            }
            Rx5.lastShotFile = latest.file;
            $("[data-rx5-copy-shot]").prop("hidden", false);
            $("[data-rx5-card-shot]").html("").css("background-image", `url("${RxScreenshotsUI.fileUrl(latest.file)}")`);
            const match = path.basename(latest.file).match(/(\d{4})-(\d{2})-(\d{2})_(\d{2})\.(\d{2})/);
            $("[data-rx5-card-shot-text]").text(match ? new Date(+match[1], match[2] - 1, +match[3], +match[4], +match[5]).toLocaleString(RxTranslator.getCurrentLanguage(), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : path.basename(latest.file));
        } catch (_) {
            $("[data-rx5-card-shot-text]").text(Rx5.t("cards.shotNone"));
        } finally {
            Rx5.shotScanning = false;
        }
    };

    // ---------- действия со сборкой на главной ----------
    static activePack = () => {
        const parsed = RxVersionsManager.parseVersionID(RxVersionsManager.getActiveVersion());
        return parsed.type === "pack" ? parsed.name : "";
    };

    static packAction = async (action) => {
        Rx5.closeAll();
        const pack = Rx5.activePack();
        const activeId = RxVersionsManager.getActiveVersion();
        if (action === "mods") return Rx5.go("mods");
        if (action === "fps") return RxFps.open(activeId);
        if (action === "folder") {
            if (pack) return openExternal(RxInstancesUI.dirFor(pack));
            return openExternal(GAME_DATA);
        }
        if (action === "share") return RxTogetherUI.openFor(activeId);
        if (action === "shortcut") {
            const currentItem = Rx5.itemFor(activeId);
            return RxInstancesUI.createShortcut(currentItem?.name || activeId, activeId);
        }
        if (action === "worlds") return Rx5.openWorlds();
        if (action === "safe") return RxSafeStart.launch(activeId);
        if (!pack) {
            // Действия ниже есть только у сборок — предлагаем сделать сборку из версии
            RxToasts.create(Rx5.t("pack.onlyPacks"), "stacks", Rx5.t("pack.onlyPacksText"));
            return Rx5.createPack();
        }
        if (action === "settings") {
            await Rx5.go("instances");
            RxWorldsUI.setView("instances");
            return RxInstancesUI.openDialog(pack);
        }
        if (action === "duplicate") {
            await RxInstancesUI.duplicate(pack, RxPacks.getModpackManifest(pack));
            return Rx5.renderHome();
        }
        if (action === "export") return RxPacks.exportModpack(pack);
        if (action === "delete") {
            await Rx5.go("instances");
            RxWorldsUI.setView("instances");
            const card = document.querySelector(`#modal-instances .inst-card[data-instance="${CSS.escape(pack)}"]`);
            card?.scrollIntoView({block: "center", behavior: "smooth"});
            card?.classList.add("rx5-flash");
            setTimeout(() => card?.classList.remove("rx5-flash"), 1800);
            return RxToasts.create(Rx5.t("pack.deleteHint"), "delete");
        }
    };

    static createPack = async () => {
        Rx5.closeAll();
        await Rx5.go("instances");
        RxWorldsUI.setView("instances");
        RxInstancesUI.openDialog();
    };

    static openWorlds = async () => {
        Rx5.closeAll();
        await Rx5.go("instances");
        RxWorldsUI.setView("worlds");
    };

    // ---------- центр управления ----------
    static TOGGLES = {
        optimize: {get: () => RxMemoryAdvisor.isEnabled(), set: (on) => { RxConfig.write("autoMemory", on); Rx5.renderRam(); Rx5.renderCards(); }},
        discord: {get: () => RxConfig.read("discordRpcEnabled", true) !== false, set: (on) => { RxConfig.write("discordRpcEnabled", on); $('#modal-settings [data-setting="discordRpcEnabled"] input').prop("checked", on); RxDiscordRpc.syncSettings(); }},
        hide: {get: () => RxConfig.read("hideLauncherOnStart", true) === true, set: (on) => { RxConfig.write("hideLauncherOnStart", on); $('#modal-settings [data-setting="hideLauncherOnStart"] input').prop("checked", on); }},
        lowEnd: {get: () => RxConfig.read("lowEndMode", false) === true, set: (on) => { RxConfig.write("lowEndMode", on); $('#modal-settings [data-setting="lowEndMode"] input').prop("checked", on); RxOptimizer.setLowEndMode(on); RxBackdrop.kick(); }},
        sfx: {get: () => RxConfig.read("sfx5", true) !== false, set: (on) => { RxConfig.write("sfx5", on); $('#modal-settings [data-setting="sfx5"] input').prop("checked", on); }},
        island: {get: () => RxMediaIsland.enabled(), set: (on) => { RxConfig.write(RxMediaIsland.CONFIG_KEY, on); $(`#modal-settings [data-setting="${RxMediaIsland.CONFIG_KEY}"] input`).prop("checked", on); RxMediaIsland.syncActivity(); }}
    };

    static openCC = () => {
        const $cc = $("[data-rx5-cc]");
        const wasOpen = $cc.hasClass("on");
        Rx5.closeAll();
        if (wasOpen) return Rx5.sfx.close();
        Rx5.renderCC();
        $cc.addClass("on");
        $("[data-rx5-scrim]").addClass("on");
        Rx5.sfx.open();
    };

    static renderCC = () => {
        $("[data-rx5-tog]").each(function () { this.classList.toggle("on", Rx5.TOGGLES[this.dataset.rx5Tog]?.get() === true); });
        Rx5.renderRam();
        Rx5.renderBgPickers();
        const volume = Number(RxConfig.read("sfx5Volume", 40));
        $("[data-rx5-vol]").val(volume).css("--v", `${volume}%`);
        $("[data-rx5-vol-value]").text(`${volume}%`);
        Rx5.setAnimLevel(Rx5.animLevel());
    };

    static ramLimits = () => {
        const total = RxMemoryAdvisor.totalMb();
        const max = Math.max(2048, Math.floor((total - (total <= 8192 ? 1536 : 2048)) / 512) * 512);
        return {min: 1024, max};
    };

    static renderRam = () => {
        const {min, max} = Rx5.ramLimits();
        const activeId = RxVersionsManager.getActiveVersion();
        const recommended = RxMemoryAdvisor.forActiveVersion(activeId).mb;
        const value = RxMemoryAdvisor.isEnabled() ? recommended : RxMemoryAdvisor.normalizeManualMb(RxConfig.read("xmxMemory", 2048));
        const $range = $("[data-rx5-ram]").attr({min, max}).val(value);
        $range.css("--v", `${(value - min) / Math.max(1, max - min) * 100}%`);
        $("[data-rx5-ram-value]").text(Rx5.gb(value));
        $("[data-rx5-ram-min]").text(Rx5.gb(min));
        $("[data-rx5-ram-max]").text(Rx5.gb(max));
        $("[data-rx5-ram-rec]").text(RxMemoryAdvisor.isEnabled() ? Rx5.t("cc.ramAuto") : Rx5.fmt(Rx5.t("cc.ramRec"), Rx5.gb(recommended)));
    };

    static onRam = (value) => {
        // Свой объём — значит подбор «под ПК» выключается
        RxConfig.write("autoMemory", false);
        RxConfig.write("xmxMemory", Number(value));
        $('[data-rx5-tog="optimize"]').removeClass("on");
        Rx5.renderRam();
        Rx5.renderCards();
    };

    // Карточки фонов: мини-сетка в центре управления, большие — в первом запуске и в настройках
    static bgKeys = () => [RxBackdrop.ART, ...Object.keys(RxBackdrop.PRESETS), "image:custom"];

    static renderBgPickers = () => {
        const current = RxBackdrop.trialKey || RxBackdrop.current();
        const locked = (key) => RxBackdrop.isPremium(key) && !RxBackdrop.hasPlus();
        // Быстрый рендер без синхронного WebGL: готовые картинки сразу, шейдерные превью дорисовываются по 1 за кадр
        const thumb = (key) => {
            const url = RxBackdrop.peekThumb(key);
            return url ? `background-image:url('${Rx5.esc(url)}')` : "";
        };
        const keys = Rx5.bgKeys();
        const own = "image:custom", ownUrl = RxBackdrop.peekThumb(own);
        $("[data-rx5-bgmini]").html(keys.map(key => `<button type="button" class="${key === current ? "on" : ""}${locked(key) ? " plus" : ""}${key === "image:custom" ? " own" : ""}"
            data-rx5-bg="${Rx5.esc(key)}" title="${Rx5.esc(RxBackdrop.label(key))}${RxBackdrop.isPremium(key) ? " · Игрок+" : ""}" style="${thumb(key)}">${key === "image:custom" && !thumb(key) ? `<span class="material-symbols-outlined">add_photo_alternate</span>` : ""}</button>`).join(""));
        // Своя картинка — не живой фон: в настройках она стоит первой среди картинок
        $("[data-rx5-bgs]").html(keys.filter(key => key !== own).map((key, index) => `<div class="rx5-bgc${key === current ? " on" : ""}${locked(key) ? " plus" : ""}"
            data-rx5-bg="${Rx5.esc(key)}" style="${thumb(key)};animation-delay:${index * 30}ms" tabindex="0">
            <div class="chk"><span class="material-symbols-outlined">check</span></div>
            <span class="name">${Rx5.esc(RxBackdrop.label(key))}</span>
        </div>`).join(""));
        // Своя и готовые картинки — только в настройках
        $("[data-rx5-bgimgs]").html(`<div class="rx5-bgc own${current === own ? " on" : ""}" data-rx5-bg="${own}" style="${thumb(own)}" tabindex="0">
            <div class="chk"><span class="material-symbols-outlined">check</span></div>
            ${ownUrl ? "" : `<span class="material-symbols-outlined big">add_photo_alternate</span>`}
            <span class="name">${Rx5.esc(RxBackdrop.label(own))}</span></div>` + RxBackdrop.IMAGES.map((id, index) => `<div class="rx5-bgc${current === `image:${id}` ? " on" : ""}" data-rx5-bg="image:${id}"
            style="background-image:url('assets/backgrounds/min/${id}.${Number(id) >= 6 ? "jpg" : "webp"}');animation-delay:${index * 30}ms" tabindex="0">
            <div class="chk"><span class="material-symbols-outlined">check</span></div></div>`).join(""));
        RxBackdrop.renderThumbsAsync(keys, (key, url) => {
            document.querySelectorAll(`[data-rx5-bg="${CSS.escape(key)}"]`).forEach(el => {
                el.style.backgroundImage = `url('${url}')`;
            });
        });
    };

    // Раздел «Оформление» в настройках: те же переключатели, что и в центре управления
    static renderSettings = () => {
        Rx5.renderAccents();
        Rx5.renderBgPickers();
        Rx5.setAnimLevel(Rx5.animLevel());
        const volume = Number(RxConfig.read("sfx5Volume", 40));
        $("[data-rx5-vol]").val(volume).css("--v", `${volume}%`);
        $('#modal-settings [data-setting="sfx5"] input').prop("checked", RxConfig.read("sfx5", true) !== false);
    };

    static pickBg = async (key) => {
        if (key === "image:custom") {
            if (RxBackdrop.current() === "image:custom" || !RxBackdrop.thumb("image:custom")) await RxBackdrop.chooseImage();
            else RxBackdrop.set(key);
        } else if (RxBackdrop.isPremium(key) && !RxBackdrop.hasPlus()) {
            return Rx5.plusOffer(key);
        } else RxBackdrop.set(key);
        Rx5.renderBgPickers();
    };

    static plusKey = "";

    static plusOffer = (key) => {
        Rx5.plusKey = key;
        const $modal = $("[data-rx5-plus]");
        $modal.find("[data-rx5-plus-art]").css("background-image", `url('${RxBackdrop.bigThumb(key)}')`);
        $modal.find("[data-rx5-plus-title]").text(Rx5.fmt(Rx5.t("plus.title"), RxBackdrop.label(key)));
        $modal.addClass("on");
        Rx5.sfx.open();
    };

    // ---------- поиск Ctrl+K ----------
    static palItems = [];
    static palSource = null;
    static palSel = 0;

    static openPalette = () => {
        Rx5.closeAll();
        $("[data-rx5-palette]").addClass("on");
        $("[data-rx5-pal-q]").val("");
        // Список собирается один раз при открытии: он читает сборки и статистику, на каждую букву это тормозило
        Rx5.palSource = Rx5.paletteSource();
        Rx5.renderPalette();
        Rx5.sfx.open();
        setTimeout(() => $("[data-rx5-pal-q]").trigger("focus"), 40);
    };

    static paletteSource = () => {
        const kind = (key) => Rx5.t(`palette.${key}`);
        const sections = [
            ["content", MESSAGES.rx5.nav.play], ["versions", MESSAGES.rx5.nav.versions], ["catalog", MESSAGES.rx5.nav.catalog],
            ["instances", MESSAGES.rx5.nav.packs], ["mods", MESSAGES.rx5.nav.mods], ["friends", MESSAGES.rx5.nav.friends],
            ["statistics", MESSAGES.flymenu.statistics], ["screenshots", MESSAGES.flymenu.screenshots], ["together", MESSAGES.flymenu.together],
            ["skins", MESSAGES.skins.title], ["servers", MESSAGES.servers.title], ["console", MESSAGES.console.title], ["settings", MESSAGES.flymenu.settings]
        ];
        const rows = Rx5.collectRow();
        const friends = typeof RxFriends !== "undefined" ? RxFriends.state.friends || [] : [];
        return [
            ...rows.map(item => ({t: item.name, s: item.pack ? kind("pack") : kind("version"), icon: item.pack ? "stacks" : "deployed_code", run: async () => { await Rx5.go("content"); Rx5.selectTile(item.id); }})),
            ...sections.map(([name, title]) => ({t: title, s: kind("section"), icon: "arrow_outward", run: () => Rx5.go(name)})),
            ...friends.map(friend => ({t: friend.nick, s: kind("friend"), icon: "person", run: () => Rx5.go("friends")})),
            {t: Rx5.t("home.newPack"), s: kind("action"), icon: "add", run: Rx5.createPack},
            {t: Rx5.t("cc.title"), s: kind("action"), icon: "tune", run: Rx5.openCC},
            {t: Rx5.t("more.worlds"), s: kind("action"), icon: "public", run: Rx5.openWorlds},
            {t: MESSAGES.safeStart.title, s: kind("action"), icon: "extension_off", run: () => RxSafeStart.launch()},
            {t: MESSAGES.keybinds.title, s: kind("action"), icon: "keyboard", run: () => RxKeybinds.open()},
            {t: MESSAGES.configs.title, s: kind("action"), icon: "tune", run: () => RxModConfigs.open()},
            {t: MESSAGES.cleanup.title, s: kind("action"), icon: "cleaning_services", run: () => RxCleanup.open()},
            {t: MESSAGES.report.title, s: kind("action"), icon: "support_agent", run: () => RxReport.open()},
            {t: MESSAGES.flymenu.folder, s: kind("action"), icon: "folder", run: () => openExternal(GAME_DATA)},
            {t: Rx5.t("profile.nick"), s: kind("action"), icon: "badge", run: () => Rx5.Onboarding.start(4, true)},
            {t: Rx5.t("palette.tour"), s: kind("action"), icon: "explore", run: () => Rx5.Tour.start()}
        ];
    };

    static renderPalette = () => {
        const query = String($("[data-rx5-pal-q]").val() || "").trim().toLowerCase();
        Rx5.palItems = (Rx5.palSource || Rx5.paletteSource()).filter(item => !query || String(item.t).toLowerCase().includes(query)).slice(0, 9);
        Rx5.palSel = 0;
        $("[data-rx5-pal-res]").html(Rx5.palItems.map((item, index) => `<div class="rx5-pr${index ? "" : " sel"}" data-rx5-pal="${index}">
            <span class="material-symbols-outlined">${Rx5.esc(item.icon)}</span><b>${Rx5.esc(item.t)}</b><small>${Rx5.esc(item.s)}</small></div>`).join("")
            || `<div class="rx5-empty">${Rx5.esc(Rx5.t("palette.nothing"))}</div>`);
    };

    static runPalette = (index) => {
        const item = Rx5.palItems[index];
        if (!item) return;
        Rx5.closeAll();
        item.run();
    };

    // ---------- «Ещё» и прочие действия ----------
    static act = async (action, element) => {
        switch (action) {
            case "search": return Rx5.openPalette();
            case "downloads": return Rx5.pop("downloads", element);
            case "notes": return Rx5.pop("notes", element);
            case "cc": return Rx5.openCC();
            case "profile": return Rx5.pop("profile", element);
            case "close": Rx5.closeAll(); return Rx5.sfx.close();
            case "packMenu": return Rx5.pop("pack", element);
            case "packFolder": return Rx5.packAction("folder");
            case "createPack": return Rx5.createPack();
            case "worlds": return Rx5.openWorlds();
            case "addAccount": Rx5.closeAll(); return RxAccountsUI.open();
            case "accounts": Rx5.closeAll(); return RxAccountsUI.open();
            case "nick": Rx5.closeAll(); return Rx5.Onboarding.start(4, true);
            case "skins": return Rx5.go("skins");
            case "rxAccount": Rx5.closeAll(); return RxAccount.isLoggedIn() ? Rx5.go("friends") : RxFriendsUI.openAccount("login");
            case "people": Rx5.closeAll(); return RxProfiles.openPeople();
            case "import": Rx5.closeAll(); await Rx5.go("settings"); return Rx5.settingsTab("import");
            case "backups": Rx5.closeAll(); return RxBackups.open();
            case "moreTools": return Rx5.morePage("tools");
            case "moreMain": return Rx5.morePage("main");
            case "year": Rx5.closeAll(); return RxYear.open();
            case "folder": Rx5.closeAll(); return openExternal(GAME_DATA);
            case "diagnostics": Rx5.closeAll(); return RxDiagnostics.open();
            case "report": Rx5.closeAll(); return RxReport.open();
            case "cleanup": Rx5.closeAll(); return RxCleanup.open();
            case "notesClear": Rx5.notes = []; Rx5.unseen = 0; return Rx5.renderNotes(true);
            case "cancelLaunch": Rx5.closeAll(); return RxStarter.cancel();
            case "plusTry": $("[data-rx5-plus]").removeClass("on"); RxBackdrop.tryOn(Rx5.plusKey); Rx5.renderBgPickers(); return RxToasts.create(Rx5.t("plus.trying"), "timer", Rx5.t("plus.tryingText"));
            case "plusBuy": {
                $("[data-rx5-plus]").removeClass("on");
                const nick = RxAccount?.user?.nick ? `?nick=${encodeURIComponent(RxAccount.user.nick)}` : "";
                return openExternal(`${SITE_URL}/plus/${nick}`);
            }
            case "plusClose": return $("[data-rx5-plus]").removeClass("on");
            case "discordLogin": return Rx5.Onboarding.discord();
            case "register": return Rx5.Onboarding.authMode("register");
        }
    };

    static settingsTab = (name) => {
        const tab = document.querySelector(`#modal-settings [data-tab="${name}"], #modal-settings [data-settings-tab="${name}"], #modal-settings .tabs [data-section="${name}"]`);
        tab?.click();
    };

    // ---------- часы ----------
    static clockTimer = 0;

    static tickClock = () => {
        clearTimeout(Rx5.clockTimer);
        if (document.hidden) return;
        const now = new Date();
        $("[data-rx5-clock]").text(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
        Rx5.clockTimer = setTimeout(Rx5.tickClock, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
    };

    // ---------- клавиатура ----------
    static onKey = (event) => {
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.code === "KeyK") {
            event.preventDefault();
            return Rx5.openPalette();
        }
        if ($("[data-rx5-palette]").hasClass("on")) {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                Rx5.palSel = (Rx5.palSel + (event.key === "ArrowDown" ? 1 : -1) + Rx5.palItems.length) % Math.max(1, Rx5.palItems.length);
                $("[data-rx5-pal]").each(function (i) { this.classList.toggle("sel", i === Rx5.palSel); });
            } else if (event.key === "Enter") Rx5.runPalette(Rx5.palSel);
            else if (event.key === "Escape") { event.stopPropagation(); Rx5.closeAll(); }
            return;
        }
        if (event.key === "Escape" && (Rx5.openPop || $("[data-rx5-cc]").hasClass("on") || $("[data-rx5-plus]").hasClass("on"))) {
            event.stopPropagation();
            $("[data-rx5-plus]").removeClass("on");
            Rx5.closeAll();
            return Rx5.sfx.close();
        }
        if (document.body.classList.contains("rx5-onboarding") || document.body.classList.contains("rx5-touring")) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable) return;
        if (RxModals.currentModalName() !== "content" || RxModals.shownOverlays().length || RxDialog.current) return;
        if (event.key === "ArrowRight") { event.preventDefault(); Rx5.stepTile(1); }
        else if (event.key === "ArrowLeft") { event.preventDefault(); Rx5.stepTile(-1); }
    };

    // ---------- запуск ----------
    static bind = () => {
        $(document).on("click", "[data-nav]", function (event) {
            event.preventDefault();
            if (this.dataset.nav === "more") return Rx5.pop("more", this);
            Rx5.go(this.dataset.nav);
        });
        $(document).on("keydown", "[data-nav], .account-chip, .rx5-tw, .rx5-acc, .rx5-bgc", function (event) {
            if (event.key === "Enter" || event.key === " ") { event.preventDefault(); this.click(); }
        });
        $(document).on("click", "[data-rx5-act]", function (event) {
            event.preventDefault();
            Rx5.act(this.dataset.rx5Act, this);
        });
        $(document).on("click", "[data-rx5-go]", function () {
            Rx5.closeAll();
            Rx5.go(this.dataset.rx5Go);
        });
        $(document).on("click", "[data-rx5-pack]", function () { Rx5.packAction(this.dataset.rx5Pack); });
        $(document).on("click", "[data-rx5-scrim]", () => { Rx5.closeAll(); Rx5.sfx.close(); });
        $(document).on("click", "[data-rx5-account]", function () {
            RxAccountsManager.setActiveAccount(this.dataset.rx5Account);
            RxAccountsUI.reloadAccountSelect();
            Rx5.renderProfile();
            Rx5.renderCards();
        });
        $(document).on("click", "[data-rx5-tile]", function () {
            const id = this.dataset.rx5Tile;
            if (id === RxVersionsManager.getActiveVersion()) return;
            Rx5.selectTile(id);
        });
        $(document).on("dblclick", "[data-rx5-tile]", () => RxFlyout.startSelectedVersion());
        $(document).on("click", "[data-rx5-qp-world]", function () {
            RxFlyout.quickPlay({world: this.dataset.rx5QpWorld});
        });
        $(document).on("click", "[data-rx5-qp-server]", function () {
            RxFlyout.quickPlay({server: this.dataset.rx5QpServer});
        });
        $(document).on("click", "[data-rx5-tog]", function () {
            const toggle = Rx5.TOGGLES[this.dataset.rx5Tog];
            if (!toggle) return;
            const on = !toggle.get();
            toggle.set(on);
            this.classList.toggle("on", on);
        });
        $(document).on("input", "[data-rx5-ram]", function () {
            const {min, max} = Rx5.ramLimits();
            $(this).css("--v", `${(this.value - min) / Math.max(1, max - min) * 100}%`);
            $("[data-rx5-ram-value]").text(Rx5.gb(Number(this.value)));
        });
        $(document).on("change", "[data-rx5-ram]", function () { Rx5.onRam(this.value); });
        $(document).on("input", "[data-rx5-vol]", function () {
            RxConfig.writeDeferred("sfx5Volume", Number(this.value), 250);
            $(this).css("--v", `${this.value}%`);
            $("[data-rx5-vol-value]").text(`${this.value}%`);
            Rx5.sfx.hover();
        });
        $(document).on("change", "[data-rx5-vol]", function () {
            RxConfig.write("sfx5Volume", Number(this.value));
        });
        $(document).on("click", "[data-rx5-anim] button, [data-rx5-anim-choice] button", function () { Rx5.setAnimLevel(this.dataset.level); });
        $(document).on("click", "[data-rx5-bg]", function () { Rx5.pickBg(this.dataset.rx5Bg); });
        $(document).on("click", "[data-rx5-accent]", function () { Rx5.setAccent(this.dataset.rx5Accent); });
        $(document).on("click", "[data-rx5-feed-hide]", function (event) {
            event.stopPropagation();
            RxFeed.hide(Number(this.dataset.rx5FeedHide));
            Rx5.renderNotes(true);
        });
        $(document).on("input", "[data-rx5-pal-q]", Rx5.renderPalette);
        $(document).on("click", "[data-rx5-pal]", function () { Rx5.runPalette(Number(this.dataset.rx5Pal)); });
        $(document).on("click", "[data-rx5-palette]", function (event) { if (event.target === this) Rx5.closeAll(); });
        $(document).on("click", "[data-rx5-plus]", function (event) { if (event.target === this) $(this).removeClass("on"); });
        window.addEventListener("keydown", Rx5.onKey, true);
        // Корневые контейнеры окна не прокручиваются никогда: scrollIntoView в разделах сдвигал всё окно вверх
        document.addEventListener("scroll", (event) => {
            const target = event.target === document ? document.documentElement : event.target;
            if (!(target === document.documentElement || target === document.body || target.matches?.(".layout, .layout > .content, .rx5-home"))) return;
            if (target.scrollTop || target.scrollLeft) { target.scrollTop = 0; target.scrollLeft = 0; }
        }, true);
        addEventListener("resize", Rx5.moveNavLine);

        // Раздел сменился — подсвечиваем вкладку; главная перерисовывается при каждом возвращении
        document.addEventListener("showModalEvent", (event) => {
            setTimeout(Rx5.syncNav, 0);
            if (event.detail?.modal === "content") Rx5.renderHome();
            if (event.detail?.modal === "settings") Rx5.renderSettings();
        });
        document.addEventListener("hideModalEvent", () => setTimeout(Rx5.syncNav, 0));
        document.addEventListener("rx5BackdropChanged", Rx5.renderBgPickers);
        document.addEventListener("rxBlockIconsReady", () => {
            if (RxModals.isModalShown("content")) Rx5.renderHome();
            if (RxModals.isModalShown("instances")) {
                RxInstancesUI.render();
                if (!$("[data-instance-dialog]").prop("hidden")) {
                    RxBlockIcons.renderPicker(RxBlockIcons.pending);
                    Rx5Pages.CreatePack.sync();
                }
            }
            if (RxModals.isModalShown("versions")) RxVersionsUI.render();
            RxVersionsUI.reloadButtonUI();
        });
        // Карточки есть только на главной, а при возвращении на неё они рисуются заново
        const cards = () => { if (!document.hidden && RxModals.isModalShown("content")) Rx5.renderCards(); };
        document.addEventListener("rxFriendsChanged", cards);
        document.addEventListener("visibilitychange", cards);
        document.addEventListener("rxAccountChanged", () => { Rx5.renderCards(); Rx5.renderBgPickers(); });
        document.addEventListener("rxFeedChanged", () => Rx5.renderNoteBadge());
        $(document).on("click", ".flyout #versionSelect", () => setTimeout(Rx5.syncNav, 50));
    };

    // ---------- страница «Версии» ----------
    // Окно версий RxVersionsUI стало страницей: заголовок, крупные карточки загрузчиков и кнопки в строках
    static mountVersions = () => {
        const $modal = $("#modal-versions");
        if (!$modal.find(".rx5-page-title").length) $modal.prepend(`<h1 class="rx5-page-title">${Rx5.esc(Rx5.t("nav.versions"))}</h1>`);
        $modal.on("click", "[data-rx5-vact]", async function (event) {
            event.stopPropagation();
            const id = $(this).closest(".item").attr("data-version");
            const action = this.dataset.rx5Vact;
            if (action === "pack") {
                await RxModals.hideModal("versions");
                await Rx5.createPack();
                // Новая сборка сразу на этой версии
                return setTimeout(() => $("#modal-instances [data-instance-version]").val(id).trigger("change"), 120);
            }
            RxVersionsManager.setActiveVersion(id);
            await RxModals.hideModal("versions");
            await Rx5.go("content");
            if (action === "play") RxFlyout.startSelectedVersion();
        });
        // Выбор строки: версия становится активной — показываем её на главной
        document.addEventListener("hideModalEvent", (event) => {
            if (event.detail?.modal === "versions" && Rx5.pickedVersion) {
                Rx5.pickedVersion = false;
                if (RxModals.currentModalName() !== "content") setTimeout(() => Rx5.go("content"), 0);
            }
        });
        $modal.on("click", ".versions-list .item", () => { Rx5.pickedVersion = true; });
    };

    static pickedVersion = false;

    static renderAccents = () => {
        const current = Rx5.accent();
        $("[data-rx5-accents]").html(Object.entries(Rx5.ACCENTS).map(([key, color]) =>
            `<button type="button" class="${key === current ? "on" : ""}" data-rx5-accent="${key}" style="--c:${color}" title="${Rx5.esc(Rx5.t(`accents.${key}`))}"></button>`).join(""));
    };

    static init = () => {
        Rx5.applyAccent();
        Rx5.setAnimLevel(Rx5.animLevel());
        RxBackdrop.init();
        Rx5.bindSounds();
        Rx5.hookFlyout();
        Rx5.bind();
        Rx5.tickClock();
        document.addEventListener("visibilitychange", Rx5.tickClock);
        // Мелкие пиксельные иконки модов (16–32 px) при растяжении размывались в кашу — рисуем их чёткими пикселями
        // Только через пассивный load без дорогого MutationObserver по всему document.body
        const crisp = (img) => {
            if (img.naturalWidth && img.naturalWidth <= 32 && img.closest("#modal-mods, #modal-catalog, #modal-instances, #modal-content")) img.classList.add("rx5-px");
        };
        document.addEventListener("load", (e) => { if (e.target.tagName === "IMG") crisp(e.target); }, true);
        Rx5.renderAccents();
        // Переход между разделами: старый скрывается сразу, новый появляется короткой анимацией (было ~600 мс ожидания)
        RxModals.switchModal = (modalName) => {
            const transition = RxModals.transition.catch(() => {}).then(() => {
                const $next = $(`.modal#modal-${modalName}`);
                if (!$next.length) return false;
                const current = RxModals.currentModalName();
                if (current === modalName) {
                    RxModals.closing.delete(modalName); // раздел закрывался — оставляем открытым
                    return true;
                }
                RxCollector.writeLog(`Modal: Switch "${current}" -> "${modalName}"`);
                if (current) {
                    document.dispatchEvent(new CustomEvent("hideModalEvent", {detail: {modal: current}}));
                    $(`.modal#modal-${current}`).hide().removeClass("rx5-enter");
                }
                document.dispatchEvent(new CustomEvent("showModalEvent", {detail: {modal: modalName}}));
                // Раздел был скрыт, поэтому анимация начнётся сама — принудительный пересчёт раскладки не нужен
                $next.addClass("rx5-enter").show();
                RxFlyout.unlockFlymenu();
                Rx5.syncNav();
                return true;
            });
            RxModals.transition = transition;
            return transition;
        };
        // События показа и скрытия приходят до анимации — сверяем вкладки ещё раз, когда окно действительно сменилось
        for (const name of ["showModal", "hideModal"]) {
            const original = RxModals[name];
            RxModals[name] = async (...args) => {
                const result = await original(...args);
                Rx5.syncNav();
                return result;
            };
        }
        Rx5.mountVersions();
        Rx5Pages.mount();
        Rx5.syncNav();
        // Главная ждёт списка версий: в ряду только установленные версии
        const loadVersions = RxVersionsUI.loadVersions;
        RxVersionsUI.loadVersions = async (...args) => {
            const result = await loadVersions(...args);
            if (RxModals.isModalShown("content")) Rx5.renderHome();
            return result;
        };
        const setActive = RxVersionsManager.setActiveVersion;
        RxVersionsManager.setActiveVersion = (version) => {
            const result = setActive(version);
            if (result) Rx5.focusTile(version);
            return result;
        };
        Rx5.renderHome();
        Rx5.bindRowDrag();
        Rx5.renderNoteBadge();
        Rx5.bindDeepLinks();
        $(document).on("click", "[data-rx5-copy-shot]", (event) => {
            event.preventDefault();
            event.stopPropagation();
            Rx5.copyLastShot();
        });
        setTimeout(Rx5.moveNavLine, 300);
    };

    // ---------- обработка ссылок протокола rxlauncher:// ----------
    static lastDeepLink = {raw: "", at: 0};

    static handleDeepLink = async (raw) => {
        const link = String(raw || "").trim();
        if (!link) return false;
        const now = Date.now();
        if (Rx5.lastDeepLink.raw === link && now - Rx5.lastDeepLink.at < 1500) return false;
        Rx5.lastDeepLink = {raw: link, at: now};
        RxCollector.writeLog(`DeepLink: received ${link}`);
        const rest = link.replace(/^rxlauncher:\/\//i, "").replace(/\/+$/, "");
        if (/^(?:join|invite)\//.test(rest)) return RxJoin.handleLink(rest);
        if (rest.startsWith("pack/")) {
            const code = rest.slice(5);
            if (!/^RX1-[A-Za-z0-9_-]{6,}$/.test(code)) return false;
            await Rx5.go("together");
            $("#modal-together [data-join-code]").val(code);
            return RxTogetherUI.check(code);
        }
        if (rest.startsWith("play/")) {
            let addr;
            try {
                addr = RxMinecraftServers.normalizeAddress(rest.slice(5));
            } catch (_) {
                return false;
            }
            const confirmed = await RxDialog.confirm({
                icon: "dns",
                title: Rx5.t("deepLink.playTitle", "Зайти на сервер?"),
                text: addr,
                confirmText: MESSAGES.flyout.play
            });
            if (!confirmed) return false;
            await Rx5.go("content");
            return RxFlyout.quickPlay({server: addr});
        }
        if (rest.startsWith("launch/")) {
            let versionId = "";
            try { versionId = decodeURIComponent(rest.slice(7)); } catch (_) { return false; }
            if (!versionId) return false;
            const parsed = RxVersionsManager.parseVersionID(versionId);
            if (parsed.type === "pack" && !RxPacks.isModpackExists(parsed.name)) {
                RxToasts.create(Rx5.t("deepLink.packMissing", "Сборка не найдена"), "error", parsed.name, "error");
                return false;
            }
            RxVersionsManager.setActiveVersion(versionId);
            await Rx5.go("content");
            return RxFlyout.startSelectedVersion();
        }
        return false;
    };

    static bindDeepLinks = () => {
        if (typeof ipcRenderer === "undefined") return;
        ipcRenderer.on("deep-link", (_event, link) => {
            // Ядро хранит ссылку и «на потом»: забираем её, иначе после перезагрузки интерфейса (смена языка) она сработала бы ещё раз
            ipcRenderer.invoke("pending-deep-link").catch(() => {});
            Rx5.handleDeepLink(link);
        });
        setTimeout(() => {
            ipcRenderer.invoke("pending-deep-link").then(link => {
                if (link) Rx5.handleDeepLink(link);
            }).catch(() => {});
        }, 900);
    };
}
