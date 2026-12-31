// Общие настройки игры: управление, мышь, громкость, язык и чат настраиваются один раз и переезжают в новые сборки.
// После каждой игры запоминается то, что в ней поменяли. Файл <данные лаунчера>/common-options.json
class RxGameOptions {
    static file = () => path.join(USERDATA_PATH, "common-options.json");
    static core = () => require("../gameOptions");
    static isEnabled = () => RxConfig.read("commonGameOptions", true) === true;
    static isEverywhere = () => RxConfig.read("commonGameOptionsEverywhere", false) === true;

    static read = () => {
        try {
            const data = JSON.parse(fs.readFileSync(RxGameOptions.file(), "utf8"));
            return data?.options && typeof data.options === "object" && !Array.isArray(data.options) ? data : null;
        } catch (_) {
            return null;
        }
    };

    static writeText = (file, text) => {
        const temp = `${file}.${crypto.randomUUID()}.tmp`;
        fs.writeFileSync(temp, text);
        fs.renameSync(temp, file);
    };

    static save = (data) => {
        RxGameOptions.writeText(RxGameOptions.file(), JSON.stringify(data, null, 2));
        RxGameOptions.renderStatus();
    };

    static optionsOf = (directory) => {
        try { return RxGameOptions.core().collect(fs.readFileSync(path.join(directory, "options.txt"), "utf8")); }
        catch (_) { return null; }
    };

    // Общих настроек ещё нет — берём из сборки, где options.txt меняли последним
    static seed = () => {
        const directories = [GAME_DATA, ...RxPacks.getPacksList().map(id => path.join(GAME_DATA, "modpacks", id))];
        const newest = directories.map(directory => {
            try { return {directory, time: fs.statSync(path.join(directory, "options.txt")).mtimeMs}; } catch (_) { return null; }
        }).filter(Boolean).sort((a, b) => b.time - a.time)[0];
        return newest ? RxGameOptions.take(newest.directory) : null;
    };

    static sourceName = (directory) => {
        const id = path.basename(directory);
        return path.basename(path.dirname(directory)) === "modpacks" ? RxPacks.getModpackManifest(id)?.displayName || id : "";
    };

    // Взять все личные настройки из одной папки игры
    static take = (directory) => {
        const found = RxGameOptions.optionsOf(directory);
        if (!found || !Object.keys(found.options).length) return null;
        const data = {...found, source: RxGameOptions.sourceName(directory), updated: Date.now()};
        RxGameOptions.save(data);
        return data;
    };

    // Перед запуском: новой сборке — всё, скачанной чужой — всё, кроме клавиш (в ней под моды своя раскладка).
    // Сборкам, в которые уже играли, — только если это включено отдельно
    static beforeLaunch = (directory, mcVersion) => {
        if (!RxGameOptions.isEnabled()) return null;
        const file = path.join(directory, "options.txt");
        const exists = fs.existsSync(file);
        const played = exists && fs.existsSync(path.join(directory, "logs", "latest.log"));
        if (!played || RxGameOptions.isEverywhere()) {
            const common = RxGameOptions.read() || RxGameOptions.seed();
            if (common) {
                const old = exists ? fs.readFileSync(file, "utf8") : null;
                const {text, changed} = RxGameOptions.core().apply(old, common, {mcVersion, keys: !exists || played});
                if (changed.length) {
                    fs.mkdirSync(directory, {recursive: true});
                    // Прежний файл сборки остаётся рядом: один раз, до первой замены
                    if (exists) try { fs.copyFileSync(file, `${file}.rx-old`, fs.constants.COPYFILE_EXCL); } catch (_) {}
                    RxGameOptions.writeText(file, text);
                    RxCollector.writeLog(`GameOptions: ${changed.length} common option(s) applied [new=${!exists}] [version=${mcVersion}]`);
                }
            }
        }
        return RxGameOptions.optionsOf(directory)?.options || {};
    };

    // Окно или весь экран — как выбрано в лаунчере, даже если в прошлый раз в игре нажали F11
    static applyWindow = (directory, fullscreen) => {
        const file = path.join(directory, "options.txt");
        if (!fs.existsSync(file)) return false;
        const text = fs.readFileSync(file, "utf8");
        const next = RxGameOptions.core().setFullscreen(text, fullscreen);
        if (next === text) return false;
        RxGameOptions.writeText(file, next);
        RxCollector.writeLog(`GameOptions: fullscreen set to ${fullscreen}`);
        return true;
    };

    // После игры: запоминаем только то, что поменяли в этот раз
    static afterGame = (directory, before) => {
        if (!before || !RxGameOptions.isEnabled()) return false;
        const after = RxGameOptions.optionsOf(directory);
        if (!after) return false;
        const common = RxGameOptions.read();
        const changed = RxGameOptions.core().changes(before, after.options, common?.options);
        if (!Object.keys(changed).length) return false;
        RxGameOptions.save({
            version: Math.max(common?.version || 0, after.version),
            options: {...common?.options, ...changed},
            source: RxGameOptions.sourceName(directory),
            updated: Date.now()
        });
        RxCollector.writeLog(`GameOptions: remembered ${Object.keys(changed).length} option(s)`);
        return true;
    };

    // ---------- настройки ----------
    static renderStatus = () => {
        const $status = $("#commonOptionsStatus");
        if (!$status.length) return;
        const t = MESSAGES.settings.startup.commonOptions;
        const enabled = RxGameOptions.isEnabled();
        $('#modal-settings [data-setting="commonGameOptionsEverywhere"]').closest(".settings-item").toggleClass("disabled", !enabled)
            .find("input").prop("disabled", !enabled);
        const data = RxGameOptions.read();
        if (!data) return $status.text(t.empty);
        const keys = Object.keys(data.options).filter(name => name.startsWith("key_")).length;
        const when = Rx5.ago(data.updated);
        $status.text((data.source ? t.statusFrom : t.status).replace("{0}", Object.keys(data.options).length).replace("{1}", keys)
            .replace("{2}", when).replace("{3}", data.source || ""));
    };

    static takeFromActive = () => {
        const t = MESSAGES.settings.startup.commonOptions;
        const data = RxGameOptions.take(RxMinecraftServers.resolveCurrentGameDirectory());
        RxToasts.create(data ? t.taken : t.nothing, "tune", data?.source || "", data ? "success" : "warning");
        return Boolean(data);
    };

    static init = () => {
        $("#commonOptionsTake").on("click", RxGameOptions.takeFromActive);
        $('#modal-settings [data-setting="commonGameOptions"] input').on("change", () => setTimeout(RxGameOptions.renderStatus, 0));
        document.addEventListener("showModalEvent", (event) => { if (event.detail?.modal === "settings") RxGameOptions.renderStatus(); });
        RxGameOptions.renderStatus();
    };
}
