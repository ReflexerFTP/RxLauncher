// Настройки модов прямо в лаунчере: файлы из config сборки — переключателями или текстом.
// Перед каждым сохранением прежний файл уходит в историю (<сборка>/.rx-config-history), вернуть можно любую версию
class RxModConfigs {
    static FOLDERS = ["config", "defaultconfigs"];
    static ROOT_FILES = ["options.txt", "optionsof.txt", "optionsshaders.txt"];
    static TYPES = /\.(json5?|jsonc|toml|properties|cfg|conf|ini|ya?ml|txt|snbt)$/i;
    static MAX_SIZE = 1024 * 1024;
    static MAX_FILES = 3000;
    static KEEP = 20;
    static HISTORY = ".rx-config-history";
    static MAX_FIELDS = 600;
    static current = null;

    static t = (key, ...values) => values.reduce((text, value, index) => text.replaceAll(`{${index}}`, value), MESSAGES.configs?.[key] || "");

    // ---------- разбор (без привязки к странице) ----------
    static format = (name) => {
        if (/(^|\/)options(of|shaders)?\.txt$/i.test(name)) return "options";
        const ext = name.split(".").pop().toLowerCase();
        return ext === "jsonc" || ext === "json5" ? "json" : ext === "yaml" ? "yml" : ext;
    };

    static scalar = (raw) => {
        if (/^(true|false)$/i.test(raw)) return {kind: "bool", value: raw.toLowerCase() === "true"};
        if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(raw)) return {kind: "number", value: raw};
        const quoted = /^"((?:[^"\\]|\\.)*)"$/.exec(raw) || /^'([^']*)'$/.exec(raw);
        if (quoted) {
            const quote = raw[0];
            let value = quoted[1];
            if (quote === "\"") { try { value = JSON.parse(raw); } catch (_) { return null; } }
            return /[\r\n]/.test(value) ? null : {kind: "text", value, quote};
        }
        return null;
    };

    // Простые значения файла: {key, section, hint, kind, value, quote, choices, start, end}. Остальное (списки, вложенные объекты) — в тексте.
    // start/end — место значения в тексте: меняем только его, комментарии и порядок строк остаются как были
    static fields = (text, name) => {
        const format = RxModConfigs.format(name), result = [], path = [];
        let offset = 0, comments = [], multiline = "";
        for (const line of text.split("\n")) {
            const start = offset;
            offset += line.length + 1;
            const body = line.replace(/\r$/, ""), trimmed = body.trim();
            if (multiline) {
                if (body.includes(multiline)) multiline = "";
                continue;
            }
            if (!trimmed) { comments = []; continue; }
            if (/^(#|\/\/|;)/.test(trimmed)) {
                const note = trimmed.replace(/^[#/;~\s]+|[#~\s]+$/g, "");
                if (note) comments.push(note);
                continue;
            }
            let match, key = "", raw = "", at = 0, plain = false, section = "";
            if (format === "json") {
                match = /^(\s*(?:"((?:[^"\\]|\\.)+)"|([A-Za-z_$][\w$]*))\s*:\s*)(.*)$/.exec(body);
                const rest = (match ? match[4] : trimmed).trim();
                if (match && /^[{[]\s*(\/\/.*)?$/.test(rest)) path.push(rest[0] === "{" ? match[2] || match[3] : null);
                else if (!match && /^[{[]$/.test(rest)) path.push(rest === "{" ? "" : null);
                else if (/^[}\]]/.test(rest)) path.pop();
                else if (match && !path.includes(null)) {
                    const value = /^(true|false|[+-]?\d[\w.+-]*|"(?:[^"\\]|\\.)*")\s*,?\s*(\/\/.*)?$/.exec(rest);
                    if (value) [key, raw, at] = [match[2] || match[3], value[1], match[1].length];
                }
                section = path.filter(Boolean).join(" › ");
            } else if (format === "options") {
                match = /^([^:]+):(.*)$/.exec(body);
                if (match) [key, raw, at, plain] = [match[1], match[2], match[1].length + 1, true];
            } else if (format === "yml") {
                match = /^(\s*)([^\s#:-][^:#]*):(\s*)(.*)$/.exec(body);
                if (match) {
                    const level = match[1].length;
                    while (path.length && path.at(-1).level >= level) path.pop();
                    section = path.map(item => item.key).join(" › ");
                    const value = match[4].replace(/\s+#.*$/, "").trimEnd();
                    if (!value) path.push({level, key: match[2].trim()});
                    else if (!/^[[{|>&*!]/.test(value)) [key, raw, at, plain] = [match[2].trim(), value, match[1].length + match[2].length + 1 + match[3].length, true];
                }
            } else if (format !== "txt" && format !== "snbt") {
                if ((match = /^\[+\s*(.+?)\s*\]+/.exec(trimmed)) && !/^[^\]]*=/.test(trimmed)) { path.length = 0; path.push(match[1].replaceAll("\"", "")); }
                else if ((match = /^([^={}<>]+?)\s*\{$/.exec(trimmed))) path.push(match[1].replaceAll("\"", ""));
                else if (trimmed === "}") path.pop();
                else if ((match = /^(\s*([^=]+?)\s*=\s*)(.*)$/.exec(body))) {
                    let value = match[3].trimEnd();
                    if (format === "toml") {
                        const fence = /^("""|''')/.exec(value)?.[1];
                        if (fence && !value.slice(3).includes(fence)) multiline = fence;
                        value = fence ? "" : /^("(?:[^"\\]|\\.)*"|'[^']*'|[^#]*)/.exec(value)[1].trimEnd();
                    }
                    if (format !== "toml" || RxModConfigs.scalar(value)) [key, raw, at, plain] = [match[2].replace(/^[A-Z]:/, "").replaceAll("\"", ""), value, match[1].length, format !== "toml"];
                }
                section = path.join(" › ");
            }
            if (key && result.length < RxModConfigs.MAX_FIELDS) {
                const value = RxModConfigs.scalar(raw) || (plain && !/^[[{]/.test(raw) ? {kind: "text", value: raw, quote: ""} : null);
                if (value) {
                    const notes = comments.join("\n");
                    const allowed = /(?:allowed values|valid values|possible values)\s*:\s*\[?([^\]\n]+)/i.exec(notes)?.[1].split(",").map(item => item.trim().replace(/^["']|["']$|\.$/g, "")).filter(Boolean);
                    const choices = value.kind === "text" && allowed?.length > 1 && allowed.length < 40 && allowed.includes(value.value) ? allowed : null;
                    result.push({key, section, hint: notes.slice(0, 400), ...value, ...(choices ? {kind: "choice", choices} : {}), start: start + at, end: start + at + raw.length});
                }
            }
            comments = [];
        }
        return result;
    };

    // Новое значение записывается так же, как было записано старое: в кавычках или без. null — так записать нельзя
    static encode = (field, value) => {
        if (field.kind === "bool") return value ? "true" : "false";
        const text = String(value).replace(/[\r\n]+/g, " ");
        if (field.kind === "number") return /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(text.trim()) ? text.trim() : null;
        if (field.quote === "\"") return JSON.stringify(text);
        if (field.quote === "'") return text.includes("'") ? null : `'${text}'`;
        return text;
    };

    static replace = (text, field, value) => {
        const next = RxModConfigs.encode(field, value);
        return next === null ? null : text.slice(0, field.start) + next + text.slice(field.end);
    };

    // JSON модов часто с комментариями и запятыми в конце — это не ошибка. null — всё в порядке, иначе номер строки (0 — неизвестно)
    static problem = (text, name) => {
        const format = RxModConfigs.format(name);
        if (!text.trim()) return null;
        if (format === "json") {
            let clean = "", at = 0;
            const token = /"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
            for (const match of text.matchAll(token)) {
                clean += text.slice(at, match.index) + (match[0][0] === "\"" ? match[0] : match[0].replace(/[^\n]/g, " "));
                at = match.index + match[0].length;
            }
            clean = (clean + text.slice(at)).replace(/^\uFEFF/, " ");
            const strict = clean.replace(/,(\s*[}\]])/g, " $1");
            try { JSON.parse(strict); return null; } catch (error) {
                // JSON5: ключи без кавычек, одинарные кавычки — проверить строго нельзя
                if (/\.json5$/i.test(name)) return null;
                const position = Number(/position (\d+)/.exec(error.message)?.[1]);
                return Number.isFinite(position) ? strict.slice(0, position).split("\n").length : 0;
            }
        }
        if (format === "toml") {
            let depth = 0, fence = "";
            const lines = text.split(/\r?\n/);
            for (let index = 0; index < lines.length; index++) {
                let line = lines[index];
                if (fence) {
                    if (!line.includes(fence)) continue;
                    line = line.slice(line.indexOf(fence) + 3);
                    fence = "";
                    if (!depth) continue;
                }
                const open = /("""|''')/.exec(line)?.[1];
                if (open && line.split(open).length % 2 === 0) { fence = open; line = line.slice(0, line.indexOf(open)) + "0"; }
                const bare = line.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\]|\\.)*"|'[^']*'/g, "0").replace(/#.*$/, "").trim();
                if (/["']/.test(bare)) return index + 1;
                if (!depth && bare && !/^\[{1,2}[^[\]]+\]{1,2}$/.test(bare) && !/^[^=]+=\s*\S/.test(bare)) return index + 1;
                if (/^\[{1,2}[^[\]=]+\]{1,2}$/.test(bare) && !depth) continue;
                depth += (bare.match(/[[{]/g) || []).length - (bare.match(/[\]}]/g) || []).length;
                if (depth < 0) return index + 1;
            }
            return depth || fence ? lines.length : null;
        }
        return null;
    };

    // Чем отличаются две версии: [{type: "-"|"+", text}], одинаковые начало и конец отброшены
    static diff = (before, after) => {
        const a = before.split(/\r?\n/), b = after.split(/\r?\n/);
        let from = 0, endA = a.length, endB = b.length;
        while (from < endA && from < endB && a[from] === b[from]) from++;
        while (endA > from && endB > from && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
        const left = a.slice(from, endA), right = b.slice(from, endB);
        if (left.length * right.length > 250000) return [...left.map(text => ({type: "-", text})), ...right.map(text => ({type: "+", text}))];
        const table = Array.from({length: left.length + 1}, () => new Uint32Array(right.length + 1));
        for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--) {
            table[i][j] = left[i] === right[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
        }
        const result = [];
        let i = 0, j = 0;
        while (i < left.length || j < right.length) {
            if (i < left.length && j < right.length && left[i] === right[j]) { i++; j++; }
            else if (i < left.length && (j >= right.length || table[i + 1][j] >= table[i][j + 1])) result.push({type: "-", text: left[i++]});
            else result.push({type: "+", text: right[j++]});
        }
        return result;
    };

    // ---------- файлы ----------
    // Только файлы из разрешённых мест сборки: имя приходит и из истории на диске
    static resolve = (root, name) => {
        const clean = String(name || "").replaceAll("\\", "/");
        const allowed = RxModConfigs.ROOT_FILES.includes(clean) || (RxModConfigs.FOLDERS.some(folder => clean.startsWith(`${folder}/`)) && RxModConfigs.TYPES.test(clean));
        if (!allowed || clean.split("/").some(part => !part || part === "." || part === "..") || /[\u0000-\u001f:*?"<>|]/.test(clean)) throw new Error("badPath");
        return path.join(root, ...clean.split("/"));
    };

    static list = async (root) => {
        const files = [];
        for (const folder of RxModConfigs.FOLDERS) {
            (await RxCleanup.list(path.join(root, folder), 6)).forEach(entry => {
                const name = `${folder}/${entry.name.replaceAll("\\", "/")}`;
                if (entry.kind === "file" && RxModConfigs.TYPES.test(name) && entry.size <= RxModConfigs.MAX_SIZE) files.push({name, size: entry.size, changed: entry.mtimeMs});
            });
        }
        (await RxCleanup.list(root, 1)).forEach(entry => {
            if (entry.kind === "file" && RxModConfigs.ROOT_FILES.includes(entry.name)) files.push({name: entry.name, size: entry.size, changed: entry.mtimeMs});
        });
        // Сброшенные файлы остаются в списке: их можно вернуть из истории
        const known = new Set(files.map(file => file.name)), saved = await RxModConfigs.savedNames(root);
        files.forEach(file => { file.edited = saved.has(file.name); });
        saved.forEach(name => { if (!known.has(name)) files.push({name, size: 0, changed: 0, edited: true, missing: true}); });
        return files.sort((a, b) => a.name.localeCompare(b.name)).slice(0, RxModConfigs.MAX_FILES);
    };

    // Текст файла или ошибка: двоичный файл и чужая кодировка при сохранении испортились бы
    static read = (root, name) => {
        const file = RxModConfigs.resolve(root, name);
        const data = fs.readFileSync(file);
        if (data.length > RxModConfigs.MAX_SIZE) throw new Error("tooLarge");
        const text = data.toString("utf8");
        if (text.includes("\u0000") || !Buffer.from(text, "utf8").equals(Buffer.from(data))) throw new Error("binary");
        return text;
    };

    static historyRoot = (root) => path.join(root, RxModConfigs.HISTORY);
    static historyDir = (root, name) => path.join(RxModConfigs.historyRoot(root), crypto.createHash("sha1").update(name).digest("hex").slice(0, 16));

    static savedNames = async (root) => {
        const names = new Set();
        for (const entry of await RxCleanup.list(RxModConfigs.historyRoot(root), 1)) {
            if (entry.kind !== "dir") continue;
            try {
                const {name} = JSON.parse(fs.readFileSync(path.join(RxModConfigs.historyRoot(root), entry.name, "file.json"), "utf8"));
                RxModConfigs.resolve(root, name);
                names.add(name);
            } catch (_) {}
        }
        return names;
    };

    // Версии от новой к старой: {time, file}
    static versions = (root, name) => {
        const dir = RxModConfigs.historyDir(root, name);
        let names = [];
        try { names = fs.readdirSync(dir); } catch (_) {}
        return names.map(file => ({file: path.join(dir, file), time: Number(/^(\d+)\.txt$/.exec(file)?.[1]) || 0})).filter(item => item.time).sort((a, b) => b.time - a.time);
    };

    // Сохранить то, что сейчас на диске. Самая первая версия не удаляется никогда: это файл до всех правок
    static keep = (root, name) => {
        const file = RxModConfigs.resolve(root, name);
        if (!fs.existsSync(file)) return false;
        const text = fs.readFileSync(file, "utf8"), versions = RxModConfigs.versions(root, name);
        if (versions[0] && fs.readFileSync(versions[0].file, "utf8") === text) return false;
        const dir = RxModConfigs.historyDir(root, name);
        fs.mkdirSync(dir, {recursive: true});
        RxGameOptions.writeText(path.join(dir, "file.json"), JSON.stringify({name}));
        RxGameOptions.writeText(path.join(dir, `${Math.max(Date.now(), (versions[0]?.time || 0) + 1)}.txt`), text);
        RxModConfigs.versions(root, name).slice(RxModConfigs.KEEP - 1, -1).forEach(item => { try { fs.rmSync(item.file, {force: true}); } catch (_) {} });
        return true;
    };

    // Не получилось сохранить прежнюю версию — новую не пишем: откатить было бы нечем
    static write = (root, name, text) => {
        const file = RxModConfigs.resolve(root, name);
        RxModConfigs.keep(root, name);
        fs.mkdirSync(path.dirname(file), {recursive: true});
        RxGameOptions.writeText(file, text);
        RxCollector.writeLog(`Configs: saved ${name}`);
    };

    static reset = (root, name) => {
        const file = RxModConfigs.resolve(root, name);
        RxModConfigs.keep(root, name);
        fs.rmSync(file, {force: true});
        RxCollector.writeLog(`Configs: reset ${name}`);
    };

    // ---------- окно ----------
    static open = async (versionId = RxVersionsManager.getActiveVersion()) => {
        const context = RxModsManager.getContext(versionId);
        if (!context) return RxFlyout.startSelectedVersion();
        RxModConfigs.close(true);
        const t = RxModConfigs.t, esc = Rx5.esc;
        const icon = (name) => `<span class="material-symbols-outlined">${name}</span>`;
        const $root = $(`<div class="rx-cfg-back"><div class="rx-cfg" role="dialog" aria-modal="true">
            <header>${icon("tune")}<div><h2>${esc(t("title"))}</h2><p>${esc(context.displayName)}</p></div>
                <button type="button" data-cfg="folder" title="${esc(t("folder"))}">${icon("folder_open")}</button>
                <button type="button" data-cfg="close" title="${esc(MESSAGES.commons.close)}">${icon("close")}</button></header>
            <aside><label>${icon("search")}<input type="text" spellcheck="false" data-cfg-search placeholder="${esc(t("search"))}"/></label><div data-cfg-list></div></aside>
            <main data-cfg-main></main>
        </div></div>`);
        const state = RxModConfigs.current = {root: context.gameRoot, $root, files: [], name: "", saved: "", text: "", eol: "\n", view: "simple", token: 0};
        $root.on("click", (event) => { if (event.target === $root[0]) RxModConfigs.close(); });
        $root.on("click", "[data-cfg]", function () { RxModConfigs.action(this.dataset.cfg); });
        $root.on("click", "[data-cfg-file]", function () { RxModConfigs.select(this.dataset.cfgFile); });
        $root.on("click", "[data-cfg-version]", function () { RxModConfigs.showVersion(Number(this.dataset.cfgVersion)); });
        let timer = 0;
        $root.on("input", "[data-cfg-search]", () => { clearTimeout(timer); timer = setTimeout(RxModConfigs.search, 180); });
        $root.on("input", "textarea", function () { state.text = this.value; RxModConfigs.renderState(); });
        $root.on("change", "[data-cfg-field]", function () { RxModConfigs.change(this); });
        $root.on("input", "[data-cfg-filter]", function () { RxModConfigs.filterFields(this.value); });
        $root.on("keydown", "textarea", function (event) {
            if (event.key !== "Tab") return;
            event.preventDefault();
            document.execCommand("insertText", false, "    ");
        });
        state.onKey = (event) => {
            if (RxDialog.current || RxSelect.current) return;
            if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); RxModConfigs.close(); }
            if ((event.ctrlKey || event.metaKey) && event.code === "KeyS") { event.stopPropagation(); event.preventDefault(); document.activeElement?.blur(); RxModConfigs.save(); }
        };
        window.addEventListener("keydown", state.onKey, true);
        $("body").append($root).addClass("rx-cfg-open");
        RxModConfigs.renderEmpty(t("loading"), "hourglass_top");
        await RxModConfigs.reload();
        setTimeout(() => $root.find("[data-cfg-search]").trigger("focus"), 40);
        return true;
    };

    static reload = async () => {
        const state = RxModConfigs.current;
        state.files = await RxModConfigs.list(state.root);
        if (RxModConfigs.current !== state) return;
        RxModConfigs.search();
        if (!state.name) state.files.length ? RxModConfigs.renderEmpty(RxModConfigs.t("pick"), "touch_app", RxModConfigs.t("pickText")) : RxModConfigs.renderEmpty(RxModConfigs.t("empty"), "tune", RxModConfigs.t("emptyText"));
    };

    static dirty = () => Boolean(RxModConfigs.current?.name) && RxModConfigs.current.text !== RxModConfigs.current.saved;

    // true — можно уходить из файла: правки сохранены, отброшены или их не было
    static leave = async () => {
        if (!RxModConfigs.dirty()) return true;
        const t = RxModConfigs.t;
        const {button} = await RxDialog.open({icon: "edit_note", title: t("leaveTitle"), text: RxModConfigs.current.name, buttons: [
            {id: "cancel", text: MESSAGES.dialog.cancel}, {id: "drop", text: t("drop")}, {id: "save", text: t("save"), primary: true}]});
        if (button === "save") return RxModConfigs.save();
        return button === "drop";
    };

    static close = async (force = false) => {
        const state = RxModConfigs.current;
        if (!state || (!force && !await RxModConfigs.leave())) return false;
        window.removeEventListener("keydown", state.onKey, true);
        state.$root.remove();
        if (RxModConfigs.current === state) {
            RxModConfigs.current = null;
            $("body").removeClass("rx-cfg-open");
        }
        return true;
    };

    static $main = () => RxModConfigs.current.$root.find("[data-cfg-main]");

    static renderEmpty = (title, icon, text = "") => RxModConfigs.$main().html(`<div class="rx-cfg-empty"><span class="material-symbols-outlined">${icon}</span><b>${Rx5.esc(title)}</b><small>${Rx5.esc(text)}</small></div>`);

    // Имя файла находится сразу, слова внутри файлов — следом
    static search = async () => {
        const state = RxModConfigs.current;
        if (!state) return;
        const query = String(state.$root.find("[data-cfg-search]").val() || "").trim().toLowerCase(), token = ++state.token;
        const byName = state.files.filter(file => file.name.toLowerCase().includes(query));
        RxModConfigs.renderList(byName, []);
        if (query.length < 3) return;
        const rest = state.files.filter(file => !byName.includes(file) && !file.missing), inside = [];
        for (let at = 0; at < rest.length; at += 12) {
            await Promise.all(rest.slice(at, at + 12).map(async file => {
                try {
                    if ((await fsPromises.readFile(RxModConfigs.resolve(state.root, file.name), "utf8")).toLowerCase().includes(query)) inside.push(file);
                } catch (_) {}
            }));
            if (token !== state.token || RxModConfigs.current !== state) return;
        }
        RxModConfigs.renderList(byName, inside.sort((a, b) => a.name.localeCompare(b.name)));
    };

    static renderList = (files, inside) => {
        const state = RxModConfigs.current, esc = Rx5.esc;
        const row = (file) => {
            const parts = file.name.split("/"), name = parts.pop(), folder = parts.join("/").replace(/^config\/?/, "");
            return `<button type="button" data-cfg-file="${esc(file.name)}" class="${file.name === state.name ? "active" : ""}${file.missing ? " missing" : ""}" title="${esc(file.name)}">
                <b>${esc(name)}</b><small>${esc(file.missing ? RxModConfigs.t("wasReset") : folder)}</small>${file.edited ? `<i title="${esc(RxModConfigs.t("edited"))}"></i>` : ""}</button>`;
        };
        state.$root.find("[data-cfg-list]").html(files.map(row).join("") + (inside.length ? `<h3>${esc(RxModConfigs.t("inside"))}</h3>${inside.map(row).join("")}` : "")
            || `<p>${esc(RxModConfigs.t(state.files.length ? "nothing" : "empty"))}</p>`);
    };

    static select = async (name) => {
        const state = RxModConfigs.current;
        if (!state || name === state.name || !await RxModConfigs.leave() || RxModConfigs.current !== state) return;
        RxModConfigs.load(name);
    };

    static load = (name) => {
        const state = RxModConfigs.current;
        Object.assign(state, {name, saved: "", text: ""});
        state.$root.find("[data-cfg-file]").each(function () { this.classList.toggle("active", this.dataset.cfgFile === name); });
        try {
            if (!fs.existsSync(RxModConfigs.resolve(state.root, name))) {
                state.view = "history";
            } else {
                const text = RxModConfigs.read(state.root, name);
                state.eol = text.includes("\r\n") ? "\r\n" : "\n";
                state.saved = state.text = text.replaceAll("\r\n", "\n"); // поле ввода само хранит только \n
                state.view = RxModConfigs.fields(state.text, name).length ? "simple" : "text";
            }
        } catch (error) {
            state.name = "";
            return RxModConfigs.renderEmpty(RxModConfigs.t("cannotOpen"), "block", RxModConfigs.t(error?.message === "binary" || error?.message === "tooLarge" ? "notText" : "readError"));
        }
        RxModConfigs.render();
    };

    static render = () => {
        const state = RxModConfigs.current, t = RxModConfigs.t, esc = Rx5.esc;
        const exists = state.view !== "history" || fs.existsSync(RxModConfigs.resolve(state.root, state.name));
        const fields = exists ? RxModConfigs.fields(state.text, state.name) : [];
        if (state.view === "simple" && !fields.length) state.view = "text";
        const tab = (id, icon, label, off = false) => `<button type="button" data-cfg="view-${id}" class="${state.view === id ? "active" : ""}"${off ? " disabled" : ""}><span class="material-symbols-outlined">${icon}</span>${esc(label)}</button>`;
        const body = state.view === "simple" ? RxModConfigs.fieldsHtml(fields)
            : state.view === "text" ? `<textarea spellcheck="false" wrap="off" aria-label="${esc(state.name)}"></textarea>` : RxModConfigs.historyHtml();
        RxModConfigs.$main().html(`<div class="rx-cfg-top"><code>${esc(state.name)}</code><nav>${tab("simple", "toggle_on", t("simple"), !fields.length)}${tab("text", "code", t("text"), !exists)}${tab("history", "history", t("history"))}</nav></div>
            <div class="rx-cfg-body ${state.view}">${body}</div>
            <footer><span data-cfg-state></span>${exists ? `<button type="button" data-cfg="reset" title="${esc(t("resetHint"))}">${esc(t("reset"))}</button>` : ""}
                <button type="button" data-cfg="undo">${esc(t("undo"))}</button><button type="button" class="primary" data-cfg="save">${esc(t("save"))}</button></footer>`);
        if (state.view === "text") RxModConfigs.$main().find("textarea").val(state.text);
        RxModConfigs.$main().find("select").each(function () { RxSelect.enhance(this); });
        RxModConfigs.renderState();
    };

    static renderState = () => {
        const state = RxModConfigs.current, dirty = RxModConfigs.dirty(), $main = RxModConfigs.$main();
        const line = RxModConfigs.problem(state.text, state.name), playing = RxKeybinds.isPlaying(state.root);
        $main.find('[data-cfg="save"], [data-cfg="undo"]').prop("disabled", !dirty);
        const [text, level] = line !== null && state.view !== "history" ? [line ? RxModConfigs.t("problemLine", line) : RxModConfigs.t("problem"), "warn"]
            : playing ? [RxModConfigs.t("playing"), "warn"] : dirty ? [RxModConfigs.t("notSaved"), ""] : [RxModConfigs.t("safe"), "quiet"];
        $main.find("[data-cfg-state]").attr("class", level).text(text);
    };

    static fieldsHtml = (fields) => {
        const esc = Rx5.esc, pretty = (key) => key.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/^./, letter => letter.toUpperCase());
        let section = null;
        const rows = fields.map((field, index) => {
            const head = field.section !== section ? `<h3>${esc((section = field.section) || "")}</h3>` : "";
            const control = field.kind === "bool" ? `<span class="switch"><input type="checkbox" data-cfg-field="${index}"${field.value ? " checked" : ""}><span class="inner"></span></span>`
                : field.kind === "choice" ? `<select data-cfg-field="${index}">${field.choices.map(choice => `<option${choice === field.value ? " selected" : ""}>${esc(choice)}</option>`).join("")}</select>`
                    : `<input type="text" spellcheck="false" data-cfg-field="${index}" class="${field.kind}" value="${esc(field.value)}"/>`;
            const tag = field.kind === "choice" ? "div" : "label"; // список в подписи RxSelect рисует пилюлей
            return `${head === "<h3></h3>" ? "" : head}<${tag} class="rx-cfg-row" data-cfg-text="${esc(`${field.section} ${field.key} ${field.hint}`.toLowerCase())}"><div><b title="${esc(field.key)}">${esc(pretty(field.key))}</b>${field.hint ? `<small>${esc(field.hint)}</small>` : ""}</div>${control}</${tag}>`;
        }).join("");
        return `${fields.length > 12 ? `<input type="text" class="rx-cfg-filter" data-cfg-filter spellcheck="false" placeholder="${esc(RxModConfigs.t("filter"))}"/>` : ""}${rows}`;
    };

    static filterFields = (value) => {
        const query = String(value || "").trim().toLowerCase(), $body = RxModConfigs.$main().find(".rx-cfg-body");
        $body.toggleClass("filtered", Boolean(query)).find("[data-cfg-text]").each(function () { this.hidden = !this.dataset.cfgText.includes(query); });
    };

    static change = (input) => {
        const state = RxModConfigs.current, field = RxModConfigs.fields(state.text, state.name)[Number(input.dataset.cfgField)];
        if (!field) return RxModConfigs.render();
        const next = RxModConfigs.replace(state.text, field, field.kind === "bool" ? input.checked : input.value);
        if (next === null) {
            input.value = field.value;
            return RxToasts.create(RxModConfigs.t(field.kind === "number" ? "needNumber" : "badValue"), "warning");
        }
        state.text = next;
        RxModConfigs.renderState();
    };

    // ---------- история ----------
    static historyHtml = () => {
        const state = RxModConfigs.current, esc = Rx5.esc, versions = RxModConfigs.versions(state.root, state.name);
        if (!versions.length) return `<div class="rx-cfg-empty"><span class="material-symbols-outlined">history</span><b>${esc(RxModConfigs.t("noHistory"))}</b><small>${esc(RxModConfigs.t("noHistoryText"))}</small></div>`;
        const format = new Intl.DateTimeFormat(RxPatchNotes.locale(), {day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"});
        return `<p>${esc(RxModConfigs.t("historyText"))}</p>${versions.map((item, index) => `<div class="rx-cfg-version" data-cfg-time="${item.time}">
            <div><b>${esc(format.format(new Date(item.time)))}</b><small>${esc(index === versions.length - 1 ? RxModConfigs.t("first") : "")}</small></div>
            <button type="button" data-cfg-version="${item.time}">${esc(RxModConfigs.t("show"))}</button>
            <button type="button" class="primary" data-cfg="restore-${item.time}">${esc(RxModConfigs.t("restore"))}</button><pre hidden></pre></div>`).join("")}`;
    };

    static showVersion = (time) => {
        const state = RxModConfigs.current, version = RxModConfigs.versions(state.root, state.name).find(item => item.time === time);
        const $pre = state.$root.find(`[data-cfg-time="${time}"] pre`);
        if (!version || !$pre.length) return;
        if (!$pre.prop("hidden")) return $pre.prop("hidden", true);
        const lines = RxModConfigs.diff(state.saved, fs.readFileSync(version.file, "utf8"));
        $pre.prop("hidden", false).html(lines.length ? lines.slice(0, 200).map(({type, text}) => `<span class="${type === "-" ? "out" : "in"}">${type} ${Rx5.esc(text)}</span>`).join("\n") + (lines.length > 200 ? "\n…" : "")
            : Rx5.esc(RxModConfigs.t("same")));
    };

    static restore = async (time) => {
        const state = RxModConfigs.current, {root, name} = state;
        const version = RxModConfigs.versions(root, name).find(item => item.time === time);
        if (!version || !await RxModConfigs.leave() || RxModConfigs.current !== state) return;
        try {
            RxModConfigs.write(root, name, fs.readFileSync(version.file, "utf8"));
        } catch (error) {
            return RxModConfigs.failed(error);
        }
        RxToasts.create(RxModConfigs.t("restored"), "history", RxModConfigs.t("restoredText"), "success");
        RxModConfigs.load(name);
        RxModConfigs.reload();
    };

    static failed = (error) => {
        RxCollector.writeLog(`Configs: not saved [error=${error?.message || error}]`);
        RxToasts.create(RxModConfigs.t("failed"), "error", error?.message || "", "error");
        return false;
    };

    static save = async () => {
        const state = RxModConfigs.current;
        if (!RxModConfigs.dirty()) return true;
        const {root, name, text} = state, line = RxModConfigs.problem(text, name);
        if (line !== null && RxModConfigs.problem(state.saved, name) === null) {
            const anyway = await RxDialog.confirm({icon: "warning", title: RxModConfigs.t("problemTitle"), text: line ? RxModConfigs.t("problemLine", line) : RxModConfigs.t("problem"), confirmText: RxModConfigs.t("saveAnyway")});
            if (!anyway || RxModConfigs.current !== state) return false;
        }
        try {
            RxModConfigs.write(root, name, text.replaceAll("\n", state.eol));
        } catch (error) {
            return RxModConfigs.failed(error);
        }
        state.saved = text;
        const file = state.files.find(item => item.name === name);
        if (file) file.edited = true;
        state.$root.find("[data-cfg-file].active:not(:has(i))").append("<i></i>");
        RxModConfigs.renderState();
        RxToasts.create(RxModConfigs.t("saved"), "check", RxModConfigs.t(RxKeybinds.isPlaying(root) ? "playing" : "savedText"), RxKeybinds.isPlaying(root) ? "warning" : "success");
        return true;
    };

    static resetFile = async () => {
        const state = RxModConfigs.current, {root, name} = state;
        if (!await RxDialog.confirm({icon: "restart_alt", title: RxModConfigs.t("resetTitle"), text: RxModConfigs.t("resetText"), confirmText: RxModConfigs.t("reset")}) || RxModConfigs.current !== state) return;
        try {
            RxModConfigs.reset(root, name);
        } catch (error) {
            return RxModConfigs.failed(error);
        }
        RxModConfigs.load(name);
        RxModConfigs.reload();
    };

    static action = async (action) => {
        const state = RxModConfigs.current;
        if (!state) return;
        if (action === "close") return RxModConfigs.close();
        if (action === "folder") return openExternal(fs.existsSync(path.join(state.root, "config")) ? path.join(state.root, "config") : state.root);
        if (action === "save") return RxModConfigs.save();
        if (action === "reset") return RxModConfigs.resetFile();
        if (action.startsWith("restore-")) return RxModConfigs.restore(Number(action.slice(8)));
        if (action === "undo") state.text = state.saved;
        if (action.startsWith("view-")) state.view = action.slice(5);
        RxModConfigs.render();
    };
}
