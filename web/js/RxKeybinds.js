// Одинаковые клавиши: в сборке с модами два действия часто оказываются на одной кнопке, и мод кажется сломанным.
// Игра сама пишет все клавиши в options.txt после первого запуска — читаем их оттуда и там же меняем
class RxKeybinds {
    static SEEN_KEY = "keyConflictsSeen";
    static capture = null; // {name} — действие, которому сейчас назначают клавишу

    static t = (key) => MESSAGES.keybinds[key];
    static core = () => require("../gameOptions");

    static readText = (directory) => {
        try { return fs.readFileSync(path.join(directory, "options.txt"), "utf8"); } catch (_) { return ""; }
    };

    static conflicts = (directory) => RxKeybinds.core().keyConflicts(RxKeybinds.core().keys(RxKeybinds.readText(directory)));

    static isPlaying = (directory) => RxStarter.runningList().some(starter =>
        starter.gameDirectory && path.resolve(starter.gameDirectory).toLowerCase() === path.resolve(directory).toLowerCase());

    // ---------- подписи ----------
    static KEY_LABELS = {
        "left.shift": "Shift", "right.shift": "Shift →", "left.control": "Ctrl", "right.control": "Ctrl →", "left.alt": "Alt", "right.alt": "Alt →",
        "left.win": "Win", "right.win": "Win →", "grave.accent": "`", minus: "-", equal: "=", "left.bracket": "[", "right.bracket": "]", backslash: "\\",
        semicolon: ";", apostrophe: "'", comma: ",", period: ".", slash: "/", up: "↑", down: "↓", left: "←", right: "→", space: "Space", enter: "Enter",
        tab: "Tab", backspace: "Backspace", "caps.lock": "Caps Lock", "page.up": "Page Up", "page.down": "Page Down", "print.screen": "Print Screen"
    };

    static keyLabel = (key, modifier = "") => {
        const mouse = /^key\.mouse\.(\w+)$/.exec(key);
        const name = key.replace(/^key\.keyboard\./, "");
        const label = mouse ? RxKeybinds.t("mouse")?.[mouse[1]] || RxKeybinds.t("mouseButton").replace("{0}", mouse[1])
            : RxKeybinds.KEY_LABELS[name] || (/^keypad\./.test(name) ? `Num ${name.slice(7)}` : name.length === 1 ? name.toUpperCase() : name.replace(/\b\w/g, letter => letter.toUpperCase()).replaceAll(".", " "));
        return modifier ? `${{CONTROL: "Ctrl", SHIFT: "Shift", ALT: "Alt"}[modifier] || modifier} + ${label}` : label;
    };

    // Файлы языка: 1.13+ — JSON, раньше — строки ключ=значение
    static parseLang = (buffer, fileName) => {
        const text = buffer?.toString("utf8") || "";
        if (/\.json$/i.test(fileName)) return RxModMeta.parseJson(buffer) || {};
        return Object.fromEntries(text.split(/\r?\n/).map(line => { const at = line.indexOf("="); return at > 0 ? [line.slice(0, at).trim(), line.slice(at + 1)] : null; }).filter(Boolean));
    };

    static langCodes = () => ({ru: ["ru_ru", "en_us"], pl: ["pl_pl", "en_us"]}[RxTranslator.getCurrentLanguage()] || ["en_us"]);

    // Названия самой игры: нужный язык лежит среди её ресурсов, английский — внутри jar
    static vanillaNames = async (versionId, directory) => {
        const base = RxInstancesUI.activeManifest(versionId)?.baseVersion || {};
        const parsed = RxVersionsManager.parseVersionID(versionId);
        const number = base.number || parsed.name;
        const roots = [path.join(GAME_DATA, "home", base.full || versionId), GAME_DATA, directory];
        const names = {};
        for (const root of roots) {
            const versionDir = path.join(root, "versions", number);
            try {
                const manifest = JSON.parse(await fsPromises.readFile(path.join(versionDir, `${number}.json`), "utf8"));
                const jar = path.join(versionDir, `${number}.jar`);
                const inside = await RxModMeta.readEntries(jar, name => /^assets\/minecraft\/lang\/en_us\.(json|lang)$/i.test(name));
                Object.entries(inside).forEach(([name, data]) => Object.assign(names, RxKeybinds.parseLang(data, name)));
                const index = JSON.parse(await fsPromises.readFile(path.join(root, "assets", "indexes", `${manifest.assetIndex?.id || manifest.assets}.json`), "utf8"));
                const code = RxKeybinds.langCodes()[0];
                for (const file of [`minecraft/lang/${code}.json`, `minecraft/lang/${code}.lang`]) {
                    const hash = index.objects?.[file]?.hash;
                    if (hash && /^[0-9a-f]{40}$/.test(hash)) Object.assign(names, RxKeybinds.parseLang(await fsPromises.readFile(path.join(root, "assets", "objects", hash.slice(0, 2), hash)), file));
                }
                break;
            } catch (_) {} // этой версии в этой папке нет
        }
        return names;
    };

    // Имя действия → {title, mod}. Моды читаем, только пока не нашли все нужные подписи
    static describe = async (names, versionId, directory) => {
        const result = new Map();
        const vanilla = await RxKeybinds.vanillaNames(versionId, directory);
        const take = (dictionary, mod) => names.forEach(name => {
            if (!result.has(name) && typeof dictionary[name] === "string") result.set(name, {title: dictionary[name], mod});
        });
        take(vanilla, "Minecraft");
        const codes = RxKeybinds.langCodes();
        const pattern = new RegExp(`^assets/[^/]+/lang/(${codes.join("|")})\\.(json|lang)$`, "i");
        let files = [];
        try { files = (await fsPromises.readdir(path.join(directory, "mods"))).filter(name => /\.jar$/i.test(name)); } catch (_) {}
        // Сначала моды, чьё имя видно в названии действия: key.voxelmap.zoom → voxelmap-1.15.jar
        const hints = names.filter(name => !result.has(name)).flatMap(name => name.toLowerCase().split(/[^a-z0-9]+/)).filter(part => part.length > 3 && !["gui", "keybind", "toggle"].includes(part));
        const rank = (file) => hints.some(hint => file.toLowerCase().replace(/[^a-z0-9]/g, "").includes(hint)) ? 0 : 1;
        files.sort((a, b) => rank(a) - rank(b));
        for (let at = 0; at < files.length && names.some(name => !result.has(name)); at += 6) {
            await Promise.all(files.slice(at, at + 6).map(async file => {
                const full = path.join(directory, "mods", file);
                const entries = await RxModMeta.readEntries(full, name => pattern.test(name)).catch(() => ({}));
                const dictionary = {};
                // Английский кладём первым: свой язык перекрывает его, а непереведённое остаётся понятным
                Object.entries(entries).sort(([a]) => /en_us/i.test(a) ? -1 : 1).forEach(([name, data]) => Object.assign(dictionary, RxKeybinds.parseLang(data, name)));
                if (!names.some(name => !result.has(name) && dictionary[name])) return;
                const meta = await RxModMeta.read(full).catch(() => null);
                take(dictionary, meta?.name || file.replace(/\.jar$/i, ""));
            }));
        }
        names.forEach(name => {
            if (result.has(name)) return;
            const parts = name.split(/[.:]/).filter(part => !["key", "keybind", "keybinding", "desc", "name"].includes(part.toLowerCase()));
            result.set(name, {title: (parts.at(-1) || name).replace(/[_-]+/g, " "), mod: parts.length > 1 ? parts[0] : ""});
        });
        return result;
    };

    // ---------- изменение ----------
    static save = (directory, name, key) => {
        const text = RxKeybinds.readText(directory);
        const next = RxKeybinds.core().setKey(text, name, key);
        if (next === text) return false;
        const file = path.join(directory, "options.txt");
        try { fs.copyFileSync(file, `${file}.rx-old`, fs.constants.COPYFILE_EXCL); } catch (_) {} // прежний файл остаётся рядом
        RxGameOptions.writeText(file, next);
        RxCollector.writeLog(`Keybinds: ${name} -> ${key}`);
        return true;
    };

    // Клавиша браузера → имя в игре
    static fromCode = (code) => {
        const direct = {
            Space: "space", Enter: "enter", Tab: "tab", Backspace: "backspace", CapsLock: "caps.lock", ShiftLeft: "left.shift", ShiftRight: "right.shift",
            ControlLeft: "left.control", ControlRight: "right.control", AltLeft: "left.alt", AltRight: "right.alt", MetaLeft: "left.win", MetaRight: "right.win",
            ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", PageUp: "page.up", PageDown: "page.down", Home: "home", End: "end",
            Insert: "insert", Delete: "delete", Backquote: "grave.accent", Minus: "minus", Equal: "equal", BracketLeft: "left.bracket", BracketRight: "right.bracket",
            Backslash: "backslash", Semicolon: "semicolon", Quote: "apostrophe", Comma: "comma", Period: "period", Slash: "slash", NumLock: "num.lock",
            ScrollLock: "scroll.lock", Pause: "pause", PrintScreen: "print.screen", NumpadAdd: "keypad.add", NumpadSubtract: "keypad.subtract",
            NumpadMultiply: "keypad.multiply", NumpadDivide: "keypad.divide", NumpadDecimal: "keypad.decimal", NumpadEnter: "keypad.enter"
        }[code];
        const simple = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2})|Numpad(\d))$/.exec(code);
        const name = direct || (simple && (simple[1]?.toLowerCase() || simple[2] || simple[3]?.toLowerCase() || `keypad.${simple[4]}`));
        return name ? `key.keyboard.${name}` : null;
    };
    static fromButton = (button) => `key.mouse.${["left", "middle", "right"][button] || button + 1}`;

    // ---------- окно ----------
    static open = async (versionId = RxVersionsManager.getActiveVersion()) => {
        const context = RxModsManager.getContext(versionId);
        if (!context) return RxFlyout.startSelectedVersion();
        const directory = context.gameRoot;
        const text = RxKeybinds.readText(directory);
        const all = RxKeybinds.core().keys(text);
        if (!all.length) {
            return RxDialog.open({icon: "keyboard", title: RxKeybinds.t("title"), text: RxKeybinds.t("noFile")});
        }
        const $content = $(`<div class="rx-keys"><div class="rx-keys-wait">${Rx5.esc(RxKeybinds.t("reading"))}</div></div>`);
        const legacy = RxKeybinds.core().usesNumbers(text);
        const labels = new Map();
        const render = async () => {
            const groups = RxKeybinds.conflicts(directory);
            const names = groups.flatMap(group => group.names).filter(name => !labels.has(name));
            if (names.length) (await RxKeybinds.describe(names, versionId, directory)).forEach((value, name) => labels.set(name, value));
            if (!$content[0].isConnected && RxDialog.current === null) return;
            RxKeybinds.markSeen(versionId, groups);
            const esc = Rx5.esc;
            $content.html(groups.length ? groups.map(group => `<section class="rx-keys-group">
                <kbd>${esc(RxKeybinds.keyLabel(group.key, group.modifier))}</kbd>
                <div class="rx-keys-list">${group.names.map(name => `<div class="rx-keys-row" data-key-name="${esc(name)}">
                    <div><b>${esc(labels.get(name)?.title || name)}</b><small>${esc(labels.get(name)?.mod || "")}</small></div>
                    <button type="button" class="transparent" data-key-set>${esc(RxKeybinds.t("change"))}</button>
                    <button type="button" class="transparent" data-key-off title="${esc(RxKeybinds.t("removeHint"))}">${esc(RxKeybinds.t("remove"))}</button>
                </div>`).join("")}</div></section>`).join("")
                : `<div class="rx-keys-ok"><span class="material-symbols-outlined">check_circle</span><b>${esc(RxKeybinds.t("none"))}</b><small>${esc(RxKeybinds.t("noneText").replace("{0}", all.length))}</small></div>`);
        };
        const apply = async (name, key) => {
            if (RxKeybinds.isPlaying(directory)) return RxToasts.create(RxKeybinds.t("playing"), "warning", RxKeybinds.t("playingText"));
            if (legacy && key !== RxKeybinds.core().NO_KEY && RxKeybinds.core().keyNumber(key) === null) return RxToasts.create(RxKeybinds.t("cannot"), "warning");
            const busy = RxKeybinds.core().keys(RxKeybinds.readText(directory)).find(item => item.key === key && !item.modifier && item.name !== name && RxKeybinds.core().isRealAction(item.name));
            try { RxKeybinds.save(directory, name, key); } catch (error) {
                return RxToasts.create(RxKeybinds.t("failed"), "error", error?.message || "", "error");
            }
            if (busy) RxToasts.create(RxKeybinds.t("busy").replace("{0}", RxKeybinds.keyLabel(key)), "warning");
            await render();
        };
        const stopCapture = () => {
            if (!RxKeybinds.capture) return;
            RxKeybinds.capture.button.classList.remove("waiting");
            RxKeybinds.capture.button.textContent = RxKeybinds.t("change");
            RxKeybinds.capture = null;
        };
        // Слушаем раньше самого окна: иначе Esc и Enter закрыли бы его вместо выбора клавиши
        const onKey = (event) => {
            if (!RxKeybinds.capture) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            const {name} = RxKeybinds.capture;
            if (event.code === "Escape") return stopCapture();
            const key = RxKeybinds.fromCode(event.code);
            if (!key) return;
            stopCapture();
            apply(name, key);
        };
        const onMouse = (event) => {
            if (!RxKeybinds.capture) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            const {name} = RxKeybinds.capture;
            // Левая кнопка мимо — передумали: назначить на неё действие случайно было бы слишком легко
            if (event.type === "pointerdown") { const button = event.button; stopCapture(); if (button !== 0) apply(name, RxKeybinds.fromButton(button)); }
        };
        const events = [["keydown", onKey], ["pointerdown", onMouse], ["contextmenu", onMouse]];
        events.forEach(([type, handler]) => window.addEventListener(type, handler, true));
        $content.on("click", "[data-key-set]", function () {
            stopCapture();
            RxKeybinds.capture = {name: $(this).closest("[data-key-name]").attr("data-key-name"), button: this};
            this.classList.add("waiting");
            this.textContent = RxKeybinds.t("press");
        });
        $content.on("click", "[data-key-off]", function () { apply($(this).closest("[data-key-name]").attr("data-key-name"), RxKeybinds.core().NO_KEY); });
        const dialog = RxDialog.open({icon: "keyboard", wide: true, title: RxKeybinds.t("title"), text: RxKeybinds.t("text").replace("{0}", context.displayName),
            content: $content, buttons: [{id: "close", text: MESSAGES.commons.close, primary: true}]});
        await render();
        await dialog;
        stopCapture();
        events.forEach(([type, handler]) => window.removeEventListener(type, handler, true));
        return true;
    };

    // ---------- подсказка после игры ----------
    static signature = (groups) => groups.map(group => `${group.key}+${group.names.join(",")}`).sort();

    static markSeen = (versionId, groups) => {
        const seen = RxConfig.read(RxKeybinds.SEEN_KEY, {}) || {};
        RxConfig.write(RxKeybinds.SEEN_KEY, {...seen, [versionId]: RxKeybinds.signature(groups).map(item => crypto.createHash("sha1").update(item).digest("hex").slice(0, 10))});
    };

    // Новые совпадения — один раз на сборку, а не после каждой игры
    static afterGame = (versionId, directory) => {
        if (!RxSafeStart.modCount(versionId)) return false;
        const groups = RxKeybinds.conflicts(directory);
        const known = new Set((RxConfig.read(RxKeybinds.SEEN_KEY, {}) || {})[versionId] || []);
        const fresh = RxKeybinds.signature(groups).filter(item => !known.has(crypto.createHash("sha1").update(item).digest("hex").slice(0, 10)));
        if (!fresh.length) return false;
        RxKeybinds.markSeen(versionId, groups);
        const keys = groups.slice(0, 4).map(group => RxKeybinds.keyLabel(group.key, group.modifier)).join(", ");
        RxToasts.create(RxKeybinds.t("found"), "keyboard", RxKeybinds.t("foundText").replace("{0}", keys + (groups.length > 4 ? "…" : "")), {
            duration: 12000, action: {label: RxKeybinds.t("show"), onClick: () => RxKeybinds.open(versionId)}
        });
        return true;
    };
}
