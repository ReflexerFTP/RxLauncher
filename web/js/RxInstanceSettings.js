// Личные настройки сборки, которые не уходят вместе с ней (поделиться, экспорт, импорт чужой сборки):
// своя Java, переменные окружения, общие аргументы и оптимизации. Файл <данные лаунчера>/instance-settings.json.
// Команды перед запуском и после выхода хранит ядро (hooks.*) — сохраняются только после подтверждения в системном окне
class RxInstanceSettings {
    static JAVA_VERSIONS = ["8", "11", "17", "21", "25"];
    static DEFAULTS = {javaMode: "auto", javaVersion: "21", javaPath: "", useGlobalArgs: true, optimizations: true, env: ""};
    static ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

    static t = (key, fallback) => MESSAGES.instances?.[key] || fallback;
    static bridge = () => require("../tauri/runtime/bridge");
    static file = () => path.join(USERDATA_PATH, "instance-settings.json");

    static readAll = () => {
        try {
            const data = JSON.parse(fs.readFileSync(RxInstanceSettings.file(), "utf8"));
            return data && typeof data === "object" && !Array.isArray(data) ? data : {};
        } catch (_) {
            return {};
        }
    };

    static writeAll = (all) => {
        const target = RxInstanceSettings.file();
        const temp = `${target}.${crypto.randomUUID()}.tmp`;
        fs.writeFileSync(temp, JSON.stringify(all, null, 2));
        fs.renameSync(temp, target);
    };

    static get = (id) => ({...RxInstanceSettings.DEFAULTS, ...(RxPacks.isSafePackId(id) ? RxInstanceSettings.readAll()[id] || {} : {})});

    static set = (id, values) => {
        if (!RxPacks.isSafePackId(id)) return false;
        const all = RxInstanceSettings.readAll();
        const next = {...RxInstanceSettings.DEFAULTS, ...all[id], ...values};
        next.javaMode = ["auto", "version", "path"].includes(next.javaMode) ? next.javaMode : "auto";
        next.javaVersion = RxInstanceSettings.JAVA_VERSIONS.includes(String(next.javaVersion)) ? String(next.javaVersion) : "21";
        next.javaPath = typeof next.javaPath === "string" && path.isAbsolute(next.javaPath) ? next.javaPath : "";
        next.env = String(next.env || "").slice(0, 8000);
        next.useGlobalArgs = next.useGlobalArgs !== false;
        next.optimizations = next.optimizations !== false;
        all[id] = next;
        RxInstanceSettings.writeAll(all);
        return true;
    };

    static remove = (id) => {
        const all = RxInstanceSettings.readAll();
        if (!(id in all)) return;
        delete all[id];
        RxInstanceSettings.writeAll(all);
    };

    static copy = (fromId, toId) => {
        const all = RxInstanceSettings.readAll();
        if (all[fromId]) RxInstanceSettings.set(toId, all[fromId]);
    };

    // «KEY=значение» по строке; # — комментарий
    static parseEnv = (text) => {
        const env = {};
        String(text || "").split(/\r?\n/).forEach(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith("#")) return;
            const index = trimmed.indexOf("=");
            if (index < 1) return;
            const key = trimmed.slice(0, index).trim();
            if (RxInstanceSettings.ENV_KEY.test(key)) env[key] = trimmed.slice(index + 1).trim();
        });
        return env;
    };

    // Активная сборка (pack-<id>) → её id
    static activeId = () => {
        const active = RxVersionsManager.getActiveVersion();
        return typeof active === "string" && active.startsWith("pack-") ? active.slice(5) : "";
    };

    // ---------- команды запуска (в ядре) ----------
    static getHooks = async (id) => {
        try { return await RxInstanceSettings.bridge().value("hooks.get", {id}); }
        catch (_) { return {pre: "", post: ""}; }
    };

    static saveHooks = async (id, pre, post) => RxInstanceSettings.bridge().value("hooks.set", {
        id, pre, post,
        title: RxInstanceSettings.t("hooksConfirmTitle", "Команды сборки"),
        prompt: RxInstanceSettings.t("hooksConfirmText", "Сборка будет выполнять эти команды на вашем компьютере перед запуском (▶) и после выхода из игры (■). Сохраняйте только свои команды.")
    });

    static hookEnv = (starter) => ({
        INST_ID: starter.packId || "",
        INST_NAME: (starter.packId && RxPacks.getModpackManifest(starter.packId)?.displayName) || starter.displayName || "",
        INST_DIR: starter.gameDirectory || starter.gameRoot || "",
        INST_MC_DIR: starter.gameDirectory || starter.gameRoot || "",
        INST_MC_VERSION: String(starter.versionNumber || ""),
        INST_LOADER: String(starter.versionType || ""),
        INST_JAVA: starter.config?.javaPath || "",
        INST_EXIT_CODE: starter.exitCode === undefined ? "" : String(starter.exitCode)
    });

    // Выполнить команду сборки. false — команда перед запуском завершилась с ошибкой (запуск отменяется)
    static runHook = async (starter, kind) => {
        if (!starter.packId) return true;
        const cwd = starter.gameDirectory || starter.gameRoot;
        let result;
        try {
            result = await RxInstanceSettings.bridge().value("hooks.run", {id: starter.packId, kind, cwd, env: RxInstanceSettings.hookEnv(starter)});
        } catch (error) {
            RxCollector.writeLog(`Hooks: ${kind} failed to start [pack=${starter.packId}] [error=${error.message}]`);
            RxToasts.create(RxInstanceSettings.t("hookFailed", "Команда сборки не выполнилась"), "terminal", error.message, "error");
            return kind !== "pre";
        }
        if (!result?.ran) return true;
        const output = String(result.output || "").trim();
        if (output) RxCollector.writeLog(`Hooks: ${kind} output [pack=${starter.packId}]\n${output.slice(-4000)}`);
        if (result.timedOut || result.code !== 0) {
            RxToasts.create(RxInstanceSettings.t(kind === "pre" ? "hookPreFailed" : "hookFailed", kind === "pre" ? "Команда перед запуском завершилась с ошибкой — игра не запущена" : "Команда сборки не выполнилась"),
                "terminal", result.timedOut ? RxInstanceSettings.t("hookTimeout", "Команда работала дольше 10 минут") : `${MESSAGES.console?.exitCode || "Код выхода"}: ${result.code}`, "error");
            return false;
        }
        return true;
    };
}

// Шаблоны сборок: моды, настройки, ресурспаки и параметры запуска одной сборки — основа для новых.
// Лежат в <папка игры>/templates/<id>/ (template.json + files/)
class RxTemplates {
    static PARTS = ["mods", "config", "defaultconfigs", "kubejs", "resourcepacks", "shaderpacks", "options.txt", "optionsof.txt", "optionsshaders.txt"];

    static root = () => path.join(GAME_DATA, "templates");
    static dirFor = (id) => path.join(RxTemplates.root(), id);

    static list = () => {
        let names = [];
        try { names = fs.readdirSync(RxTemplates.root()); } catch (_) { return []; }
        return names.filter(RxPacks.isSafePackId).map(id => {
            try {
                const data = JSON.parse(fs.readFileSync(path.join(RxTemplates.dirFor(id), "template.json"), "utf8"));
                return {...data, id};
            } catch (_) {
                return null;
            }
        }).filter(Boolean).sort((a, b) => (b.created || 0) - (a.created || 0));
    };

    static get = (id) => RxTemplates.list().find(item => item.id === id) || null;

    static uniqueId = (name) => {
        const base = RxPacks.modpackCleanID(RxUtils.translit(name)).slice(0, 40) || "template";
        let id = base;
        for (let i = 2; fs.existsSync(RxTemplates.dirFor(id)); i++) id = `${base}_${i}`;
        return id;
    };

    static saveFromInstance = async (packId, name) => {
        const manifest = RxPacks.getModpackManifest(packId);
        if (!manifest) return false;
        const id = RxTemplates.uniqueId(name);
        const source = RxInstancesUI.dirFor(packId);
        const target = path.join(RxTemplates.dirFor(id), "files");
        fs.mkdirSync(target, {recursive: true});
        try {
            for (const part of RxTemplates.PARTS) {
                const from = path.join(source, part);
                if (!fs.existsSync(from) || fs.lstatSync(from).isSymbolicLink()) continue;
                await fsExtra.copy(from, path.join(target, part), {filter: async item => !(await fsPromises.lstat(item)).isSymbolicLink()});
            }
            if (manifest.icon === "pack" && fs.existsSync(path.join(source, "icon.png"))) fs.copyFileSync(path.join(source, "icon.png"), path.join(RxTemplates.dirFor(id), "icon.png"));
            // Файлы манифеста — только из папок шаблона: моды сборки докачаются по ним
            const files = (manifest.files || []).filter(item => RxTemplates.PARTS.includes(String(item.path || item.name || "").replaceAll("\\", "/").split("/")[0]));
            fs.writeFileSync(path.join(RxTemplates.dirFor(id), "template.json"), JSON.stringify({
                name: String(name).slice(0, 48),
                created: Date.now(),
                from: manifest.displayName,
                baseVersion: manifest.baseVersion,
                memory: manifest.memory,
                javaArgs: manifest.javaArgs || "",
                icon: manifest.icon === "pack" ? "template" : (typeof manifest.icon === "string" && /^https:\/\//.test(manifest.icon) ? manifest.icon : false),
                files,
                settings: RxInstanceSettings.readAll()[packId] || null
            }, null, 2));
            RxCollector.writeLog(`Templates: Saved ${id} from ${packId}`);
            return id;
        } catch (error) {
            await fsPromises.rm(RxTemplates.dirFor(id), {recursive: true, force: true}).catch(() => {});
            throw error;
        }
    };

    // Новая сборка из шаблона: файлы копируются, манифест — новый
    static createInstance = async (templateId, packId, fields) => {
        const template = RxTemplates.get(templateId);
        if (!template) throw new Error("Template not found");
        const dir = RxInstancesUI.dirFor(packId);
        const files = path.join(RxTemplates.dirFor(templateId), "files");
        fs.mkdirSync(dir, {recursive: true});
        if (fs.existsSync(files)) await fsExtra.copy(files, dir, {filter: async item => !(await fsPromises.lstat(item)).isSymbolicLink()});
        let icon = false;
        if (template.icon === "template" && fs.existsSync(path.join(RxTemplates.dirFor(templateId), "icon.png"))) {
            fs.copyFileSync(path.join(RxTemplates.dirFor(templateId), "icon.png"), path.join(dir, "icon.png"));
            icon = "pack";
        } else if (typeof template.icon === "string" && /^https:\/\//.test(template.icon)) {
            icon = template.icon;
        }
        const safe = RxPacks.safety();
        const manifestFiles = (Array.isArray(template.files) ? template.files : []).filter(item => {
            try { safe.safePackPath(item.path || item.name || "", {allowBackslashes: true}); safe.safePackUrl(item.url); return true; }
            catch (_) { return false; }
        });
        RxPacks.writeModpackManifest(packId, {id: packId, uuid: crypto.randomUUID(), created: Date.now(), icon, files: manifestFiles, template: templateId, ...fields});
        if (template.settings && typeof template.settings === "object") RxInstanceSettings.set(packId, template.settings);
        return packId;
    };

    static remove = async (id) => {
        if (!RxPacks.isSafePackId(id) || !fs.existsSync(RxTemplates.dirFor(id))) return false;
        try { await require("electron").shell.trashItem(RxTemplates.dirFor(id)); }
        catch (_) { await fsPromises.rm(RxTemplates.dirFor(id), {recursive: true, force: true}); }
        return true;
    };
}
