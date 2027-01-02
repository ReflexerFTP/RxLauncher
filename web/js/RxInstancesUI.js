// «Сборки»: отдельные экземпляры игры со своими модами, мирами и настройками.
// Хранятся как модпаки лаунчера (modpacks/<id>/manifest.json) и запускаются как версия pack-<id>.
class RxInstancesUI {
    static editingId = "";

    static root = () => path.join(GAME_DATA, "modpacks");
    static dirFor = (id) => path.join(RxInstancesUI.root(), id);

    static list = () => RxPacks.getPacksList()
        .map(id => {
            try {
                return {...RxPacks.getPackInfo(id), id};
            } catch (_) {
                return null;
            }
        })
        .filter(Boolean)
        .sort((a, b) => (b.lastPlayed || b.created || 0) - (a.lastPlayed || a.created || 0))
        // Порядок, который игрок задал перетаскиванием; новые сборки (их нет в списке) — сверху
        .sort((a, b) => RxInstancesUI.orderIndex(a.id) - RxInstancesUI.orderIndex(b.id));

    static orderIndex = (id) => {
        const order = RxConfig.read("packsOrder", []);
        return Array.isArray(order) ? order.indexOf(id) : -1;
    };

    // Кэш количества модов сборки (без синхронных readdirSync при листании плиток на главной)
    static modCountCache = new Map(); // id → {count, at}
    static cachedModCount = (id) => {
        const hit = RxInstancesUI.modCountCache.get(String(id || "").toLowerCase());
        return hit && Date.now() - hit.at < 15000 ? hit.count : null;
    };
    static countModsAsync = async (id) => {
        const cached = RxInstancesUI.cachedModCount(id);
        if (cached !== null) return cached;
        let count = 0;
        try {
            count = (await fsPromises.readdir(path.join(RxInstancesUI.dirFor(id), "mods"))).filter(name => /\.jar$/i.test(name)).length;
        } catch (_) {}
        RxInstancesUI.modCountCache.set(String(id || "").toLowerCase(), {count, at: Date.now()});
        return count;
    };

    // Число модов на карточках считается в фоне, параллельно для всех сборок (синхронно — 60 сборок держали окно)
    static fillModCounts = (instances) => {
        instances.forEach(async (instance) => {
            let count = 0;
            try { count = (await fsPromises.readdir(path.join(RxInstancesUI.dirFor(instance.id), "mods"))).filter(name => /\.jar$/i.test(name)).length; } catch (_) {}
            RxInstancesUI.modCountCache.set(String(instance.id || "").toLowerCase(), {count, at: Date.now()});
            $(`#modal-instances .inst-card[data-instance="${CSS.escape(instance.id)}"] [data-inst-mods]`).text(MESSAGES.instances.mods.replace("{0}", count));
        });
    };

    static countMods = (id) => {
        try {
            return fs.readdirSync(path.join(RxInstancesUI.dirFor(id), "mods")).filter(name => /\.jar$/i.test(name)).length;
        } catch (_) {
            return 0;
        }
    };

    static uniqueId = (name) => {
        const base = RxPacks.modpackCleanID(RxUtils.translit(name)).slice(0, 40) || "instance";
        let id = base;
        for (let i = 2; fs.existsSync(RxInstancesUI.dirFor(id)); i++) id = `${base}_${i}`;
        return id;
    };

    static iconFor = (instance) => {
        if (RxBlockIcons.ready || instance.icon === "pack") return RxBlockIcons.packIcon(instance) || `assets/versions/${instance.baseVersion?.type || "vanilla"}.webp`;
        if (instance.icon === "pack") return RxScreenshotsUI.fileUrl(path.join(RxInstancesUI.dirFor(instance.id), "icon.png"));
        if (typeof instance.icon === "string" && /^https:\/\//.test(instance.icon)) return instance.icon;
        return `assets/versions/${instance.baseVersion?.type === "custom" ? "3rdparty" : instance.baseVersion?.type || "vanilla"}.webp`;
    };

    static relative = (time) => {
        if (!time) return MESSAGES.instances.neverPlayed;
        const minutes = Math.round((Date.now() - time) / 60000);
        const rtf = RxUtils.intl("RelativeTimeFormat", RxTranslator.getCurrentLanguage(), {numeric: "auto"});
        if (minutes < 60) return MESSAGES.instances.played.replace("{0}", rtf.format(-minutes, "minute"));
        if (minutes < 1440) return MESSAGES.instances.played.replace("{0}", rtf.format(-Math.round(minutes / 60), "hour"));
        return MESSAGES.instances.played.replace("{0}", rtf.format(-Math.round(minutes / 1440), "day"));
    };

    static escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);

    // ---------- отрисовка ----------
    static render = () => {
        const $modal = $("#modal-instances");
        const instances = RxInstancesUI.list();
        const active = RxVersionsManager.getActiveVersion();
        const esc = RxInstancesUI.escape;
        $modal.find("[data-instances-count]").text(MESSAGES.instances.count.replace("{0}", instances.length));
        $modal.find("[data-instances-empty]").prop("hidden", instances.length > 0);
        $modal.find("[data-instances-grid]").html(instances.map(instance => {
            const isActive = active === `pack-${instance.id}`;
            let versionLabel = instance.baseVersion?.full || "—";
            try { versionLabel = RxVersionsManager.versionToDisplayName(instance.baseVersion.full); } catch (_) {}
            const memory = instance.memory?.mode === "manual"
                ? `${(instance.memory.mb / 1024).toFixed(1).replace(/\.0$/, "")} ${MESSAGES.units.gb}`
                : instance.memory?.mode === "auto" ? MESSAGES.instances.memoryAutoShort : MESSAGES.instances.memoryGlobalShort;
            return `<article class="inst-card${isActive ? " active" : ""}" data-instance="${esc(instance.id)}">
                <div class="inst-top">
                    <img class="inst-icon" src="${esc(RxInstancesUI.iconFor(instance))}" alt="" loading="lazy"/>
                    <div class="inst-copy">
                        <strong title="${esc(instance.displayName)}">${esc(instance.displayName)}</strong>
                        <span>${esc(versionLabel)}</span>
                    </div>
                    ${isActive ? `<span class="inst-active">${esc(MESSAGES.instances.active)}</span>` : ""}
                </div>
                <div class="inst-stats">
                    <span><span class="material-symbols-outlined">extension</span><span data-inst-mods>${esc(MESSAGES.instances.mods.replace("{0}", "…"))}</span></span>
                    <span><span class="material-symbols-outlined">memory_alt</span>${esc(memory)}</span>
                    <span><span class="material-symbols-outlined">schedule</span>${esc(RxInstancesUI.relative(instance.lastPlayed))}</span>
                </div>
                <div class="inst-actions">
                    <button class="inst-play" data-instance-action="play"><span class="material-symbols-outlined">play_arrow</span><span>${esc(MESSAGES.flyout.play)}</span></button>
                    <button class="transparent" data-instance-action="mods" title="${esc(MESSAGES.instances.openMods)}"><span class="material-symbols-outlined">extension</span></button>
                    <button class="transparent" data-instance-action="folder" title="${esc(MESSAGES.instances.openFolder)}"><span class="material-symbols-outlined">folder_open</span></button>
                    <button class="transparent" data-instance-action="edit" title="${esc(MESSAGES.instances.settings)}"><span class="material-symbols-outlined">tune</span></button>
                    <button class="transparent" data-instance-action="share" title="${esc(MESSAGES.instances.share)}"><span class="material-symbols-outlined">ios_share</span></button>
                    <button class="transparent" data-instance-action="shortcut" title="${esc(MESSAGES.instances.shortcut || "Ярлык на рабочий стол")}"><span class="material-symbols-outlined">add_to_home_screen</span></button>
                    <button class="transparent" data-instance-action="duplicate" title="${esc(MESSAGES.instances.duplicate)}"><span class="material-symbols-outlined">content_copy</span></button>
                    <button class="transparent inst-delete" data-instance-action="delete" title="${esc(MESSAGES.instances.delete)}"><span class="material-symbols-outlined">delete</span></button>
                </div>
            </article>`;
        }).join(""));
        RxInstancesUI.fillModCounts(instances);
        RxInstancesUI.checkUpdates(instances);
    };

    // Сборки из каталога Modrinth: в фоне ищем новую версию и показываем кнопку обновления
    static checkUpdates = (instances) => {
        instances.filter(instance => instance.source?.provider === "modrinth").forEach(async (instance) => {
            const update = await RxCatalog.checkPackUpdate(instance);
            if (!update) return;
            const $card = $(`#modal-instances .inst-card[data-instance="${CSS.escape(instance.id)}"]`);
            if (!$card.length || $card.find(".inst-update").length) return;
            const text = MESSAGES.instances.updateAvailable.replace("{0}", update.version_number);
            $card.find(".inst-stats").append($("<span>").addClass("inst-update-note")
                .append($("<span>").addClass("material-symbols-outlined").text("new_releases"), document.createTextNode(text)));
            $card.find(".inst-play").after($("<button>").addClass("transparent inst-update").attr({"data-instance-action": "update", title: text})
                .append($("<span>").addClass("material-symbols-outlined").text("upgrade")));
        });
    };

    // ---------- диалог создания/настройки ----------
    static fillVersions = (selected) => {
        const versions = (RxVersionsUI.allVersions || []).filter(ver => ver.type !== "pack");
        // Сначала установленные, затем остальные; вверху — Fabric/Forge/…, т.к. сборки обычно с модами
        const sorted = [...versions].sort((a, b) => (b.installed - a.installed) || RxVersionsManager.compareGameVersions(b.version, a.version));
        const $select = $("#modal-instances [data-instance-version]");
        const options = sorted.map(ver => `<option value="${RxInstancesUI.escape(ver.id)}">${RxInstancesUI.escape(ver.displayName)}${ver.installed ? " ✓" : ""}</option>`);
        if (selected && !sorted.some(ver => ver.id === selected)) options.unshift(`<option value="${RxInstancesUI.escape(selected)}">${RxInstancesUI.escape(selected)}</option>`);
        $select.html(options.join(""));
        const fallback = sorted.find(ver => ver.installed && ver.type !== "vanilla") || sorted[0];
        $select.val(selected || fallback?.id || "");
    };

    static openDialog = (id = "") => {
        RxInstancesUI.editingId = id;
        const $dialog = $("#modal-instances [data-instance-dialog]");
        const instance = id ? RxPacks.getModpackManifest(id) : null;
        const active = RxVersionsManager.getActiveVersion();
        $dialog.find("[data-dialog-title]").text(id ? MESSAGES.instances.editTitle : MESSAGES.instances.createTitle);
        $dialog.find("[data-instance-save] span:last-child").text(id ? MESSAGES.instances.save : MESSAGES.instances.create);
        $dialog.find("[data-instance-name]").val(instance?.displayName || "");
        RxInstancesUI.fillVersions(instance?.baseVersion?.full || (active.startsWith("pack-") || active === "none" ? "" : active));
        $dialog.find("[data-instance-memory-mode]").val(instance?.memory?.mode || "global");
        $dialog.find("[data-instance-memory]").val(instance?.memory?.mb || RxMemoryAdvisor.forActiveVersion().mb);
        $dialog.find("[data-instance-java]").val(instance?.javaArgs || "");
        $dialog.find("[data-instance-icon-reset]").prop("hidden", !instance || instance.icon !== "pack");
        // Блоки Minecraft на выбор; новой сборке сразу предлагаем случайный из узнаваемых
        RxBlockIcons.renderPicker(instance ? (instance.icon === "pack" ? instance.blockIcon || "" : (instance.icon ? "" : RxBlockIcons.forSeed(id)))
            : RxBlockIcons.DEFAULTS[Math.floor(Math.random() * RxBlockIcons.DEFAULTS.length)]);
        $dialog.find("[data-instance-save-template], [data-instance-rollback]").prop("hidden", !id);
        // Шаблоны — только при создании
        $dialog.find("[data-instance-template-row]").prop("hidden", Boolean(id) || !RxTemplates.list().length);
        RxInstancesUI.fillTemplates("");
        // Личные настройки: Java, аргументы, окружение, команды
        const settings = RxInstanceSettings.get(id);
        $dialog.find("[data-instance-java-mode]").val(settings.javaMode);
        $dialog.find("[data-instance-java-version]").val(settings.javaVersion);
        $dialog.find("[data-instance-java-path]").val(settings.javaPath);
        $dialog.find("[data-instance-global-args]").prop("checked", settings.useGlobalArgs);
        $dialog.find("[data-instance-optimizations]").prop("checked", settings.optimizations);
        $dialog.find("[data-instance-env]").val(settings.env);
        $dialog.find("[data-instance-hook-pre], [data-instance-hook-post]").val("");
        RxInstancesUI.loadedHooks = {pre: "", post: ""};
        if (id) RxInstanceSettings.getHooks(id).then(hooks => {
            if (RxInstancesUI.editingId !== id) return;
            RxInstancesUI.loadedHooks = hooks;
            $dialog.find("[data-instance-hook-pre]").val(hooks.pre || "");
            $dialog.find("[data-instance-hook-post]").val(hooks.post || "");
            if (hooks.pre || hooks.post) $dialog.find("[data-instance-advanced]").prop("open", true);
        });
        $dialog.find("[data-instance-advanced]").prop("open", Boolean(id) && (settings.javaMode !== "auto" || !settings.useGlobalArgs || !settings.optimizations || Boolean(settings.env)));
        $dialog.find("[data-instance-fps-boost]").prop("checked", false);
        $dialog.find("[data-instance-fps-shaders]").prop("checked", false);
        $dialog.find("[data-instance-pvp-preset]").prop("checked", false);
        RxInstancesUI.syncMemoryField();
        RxInstancesUI.syncJavaFields();
        RxInstancesUI.syncFpsBoost();
        $dialog.prop("hidden", false);
        setTimeout(() => $dialog.find("[data-instance-name]").trigger("focus"), 50);
    };

    static closeDialog = () => {
        RxInstancesUI.editingId = "";
        $("#modal-instances [data-instance-dialog]").prop("hidden", true);
    };

    static loadedHooks = {pre: "", post: ""};

    static fillTemplates = (selected) => {
        const templates = RxTemplates.list();
        const esc = RxInstancesUI.escape;
        $("#modal-instances [data-instance-template]").html([`<option value="">${esc(MESSAGES.instances.templateNone)}</option>`,
            ...templates.map(item => `<option value="${esc(item.id)}">${esc(item.name)}</option>`)].join("")).val(selected);
        $("#modal-instances [data-instance-template-delete]").prop("hidden", !selected);
    };

    // Выбрали шаблон — подставляем его версию, память и аргументы
    static applyTemplate = (templateId) => {
        const $dialog = $("#modal-instances [data-instance-dialog]");
        $dialog.find("[data-instance-template-delete]").prop("hidden", !templateId);
        const template = templateId ? RxTemplates.get(templateId) : null;
        if (!template) return;
        if (!$dialog.find("[data-instance-name]").val()) $dialog.find("[data-instance-name]").val(template.name);
        if (template.baseVersion?.full) RxInstancesUI.fillVersions(template.baseVersion.full);
        if (template.memory?.mode) $dialog.find("[data-instance-memory-mode]").val(template.memory.mode);
        if (template.memory?.mb) $dialog.find("[data-instance-memory]").val(template.memory.mb);
        $dialog.find("[data-instance-java]").val(template.javaArgs || "");
        const settings = {...RxInstanceSettings.DEFAULTS, ...(template.settings || {})};
        $dialog.find("[data-instance-java-mode]").val(settings.javaMode);
        $dialog.find("[data-instance-java-version]").val(settings.javaVersion);
        $dialog.find("[data-instance-java-path]").val(settings.javaPath);
        $dialog.find("[data-instance-global-args]").prop("checked", settings.useGlobalArgs !== false);
        $dialog.find("[data-instance-optimizations]").prop("checked", settings.optimizations !== false);
        $dialog.find("[data-instance-env]").val(settings.env || "");
        RxInstancesUI.syncMemoryField();
        RxInstancesUI.syncJavaFields();
        RxInstancesUI.syncFpsBoost();
    };

    static deleteTemplate = async () => {
        const id = String($("#modal-instances [data-instance-template]").val() || "");
        const template = id ? RxTemplates.get(id) : null;
        if (!template) return;
        const confirmed = await RxDialog.confirm({icon: "delete", title: MESSAGES.instances.templateDeleteTitle.replace("{0}", template.name), confirmText: MESSAGES.instances.delete, danger: true});
        if (!confirmed) return;
        await RxTemplates.remove(id);
        RxInstancesUI.fillTemplates("");
        $("#modal-instances [data-instance-template-row]").prop("hidden", !RxTemplates.list().length);
        RxToasts.create(MESSAGES.instances.templateDeleted, "delete", template.name);
    };

    static syncJavaFields = () => {
        const $dialog = $("#modal-instances [data-instance-dialog]");
        const mode = $dialog.find("[data-instance-java-mode]").val();
        $dialog.find("[data-instance-java-version-row]").prop("hidden", mode !== "version");
        $dialog.find("[data-instance-java-path-row]").prop("hidden", mode !== "path");
    };

    static browseJava = async () => {
        const result = await ipcRenderer.invoke("open-dialog", {
            properties: ["openFile", "dontAddToRecent"],
            filters: process.platform === "win32" ? [{name: "Java", extensions: ["exe"]}] : []
        });
        if (!Array.isArray(result) || !result[0]) return;
        if (!/^javaw?(\.exe)?$/i.test(path.basename(result[0]))) {
            return RxToasts.create(MESSAGES.instances.javaNotJava, "warning", path.basename(result[0]), "warning");
        }
        $("#modal-instances [data-instance-java-path]").val(result[0]);
    };

    static syncMemoryField = () => {
        const manual = $("#modal-instances [data-instance-memory-mode]").val() === "manual";
        $("#modal-instances [data-instance-memory-row]").toggleClass("disabled", !manual).find("input").prop("disabled", !manual);
    };

    static syncFpsBoost = () => {
        const $dialog = $("#modal-instances [data-instance-dialog]");
        const versionId = String($dialog.find("[data-instance-version]").val() || "");
        const canBoost = !RxInstancesUI.editingId && typeof RxFpsBoost !== "undefined" && Boolean(RxFpsBoost.parseTarget(versionId));
        $dialog.find("[data-instance-fps-box]").prop("hidden", !canBoost);
        const boostOn = canBoost && $dialog.find("[data-instance-fps-boost]").is(":checked");
        $dialog.find("[data-instance-fps-shaders-row]").prop("hidden", !boostOn);
        if (!boostOn) $dialog.find("[data-instance-fps-shaders]").prop("checked", false);
    };

    static save = async () => {
        const $dialog = $("#modal-instances [data-instance-dialog]");
        const name = String($dialog.find("[data-instance-name]").val() || "").trim().slice(0, 48);
        const versionId = String($dialog.find("[data-instance-version]").val() || "");
        if (!name) return RxToasts.create(MESSAGES.instances.needName, "edit", "", "warning");
        if (!versionId.includes("-")) return RxToasts.create(MESSAGES.instances.needVersion, "deployed_code", "", "warning");
        const parsed = RxVersionsManager.parseVersionID(versionId);
        const memoryMode = $dialog.find("[data-instance-memory-mode]").val();
        const memoryMb = Math.max(1024, Math.min(65536, Math.round(Number($dialog.find("[data-instance-memory]").val()) / 256) * 256 || 4096));
        const javaMode = String($dialog.find("[data-instance-java-mode]").val() || "auto");
        const javaPath = String($dialog.find("[data-instance-java-path]").val() || "");
        if (javaMode === "path" && !javaPath) return RxToasts.create(MESSAGES.instances.javaNeedPath, "coffee", "", "warning");
        const settings = {
            javaMode, javaPath,
            javaVersion: String($dialog.find("[data-instance-java-version]").val() || "21"),
            useGlobalArgs: $dialog.find("[data-instance-global-args]").is(":checked"),
            optimizations: $dialog.find("[data-instance-optimizations]").is(":checked"),
            env: String($dialog.find("[data-instance-env]").val() || "")
        };
        const hooks = {
            pre: String($dialog.find("[data-instance-hook-pre]").val() || "").replace(/[\r\n]+/g, " ").trim(),
            post: String($dialog.find("[data-instance-hook-post]").val() || "").replace(/[\r\n]+/g, " ").trim()
        };
        const fields = {
            displayName: name,
            baseVersion: {full: versionId, type: parsed.type, number: parsed.name},
            memory: {mode: memoryMode, mb: memoryMb},
            javaArgs: String($dialog.find("[data-instance-java]").val() || "").trim().slice(0, 1000)
        };

        const templateId = RxInstancesUI.editingId ? "" : String($dialog.find("[data-instance-template]").val() || "");
        const fpsBoostWanted = !RxInstancesUI.editingId && $dialog.find("[data-instance-fps-boost]").is(":checked");
        const fpsShadersWanted = fpsBoostWanted && $dialog.find("[data-instance-fps-shaders]").is(":checked");
        const pvpPresetWanted = !RxInstancesUI.editingId && $dialog.find("[data-instance-pvp-preset]").is(":checked");
        let id = RxInstancesUI.editingId;
        if (id) {
            const previous = RxPacks.getModpackManifest(id);
            if (previous.baseVersion?.full === versionId && previous.baseVersion.loaderVersion) fields.baseVersion.loaderVersion = previous.baseVersion.loaderVersion;
            RxPacks.writeModpackManifest(id, {...RxPacks.getModpackManifest(id), ...fields});
            RxInstanceSettings.set(id, settings);
            RxToasts.create(MESSAGES.instances.saved, "check", name, "success");
        } else {
            id = RxInstancesUI.uniqueId(name);
            ["mods", "config", "resourcepacks", "shaderpacks", "saves"].forEach(dir => fs.mkdirSync(path.join(RxInstancesUI.dirFor(id), dir), {recursive: true}));
            if (templateId) {
                try {
                    await RxTemplates.createInstance(templateId, id, fields);
                } catch (error) {
                    RxCollector.writeLog(`Templates: Create failed [template=${templateId}] [error=${error}]`);
                    return RxToasts.create(MESSAGES.instances.templateFailed, "error", error.message, "error");
                }
            } else {
                RxPacks.writeModpackManifest(id, {id, uuid: crypto.randomUUID(), created: Date.now(), files: [], icon: false, ...fields});
            }
            RxInstanceSettings.set(id, settings);
            RxVersionsManager.setActiveVersion(`pack-${id}`);
            RxToasts.create(MESSAGES.instances.created, "add_circle", name, "success");
        }
        // Команды — через ядро: новые оно сохранит только после подтверждения в системном окне
        if (hooks.pre !== (RxInstancesUI.loadedHooks.pre || "") || hooks.post !== (RxInstancesUI.loadedHooks.post || "")) {
            try {
                const result = await RxInstanceSettings.saveHooks(id, hooks.pre, hooks.post);
                if (!result?.saved) RxToasts.create(MESSAGES.instances.hooksNotSaved, "terminal", "", "warning");
            } catch (error) {
                RxToasts.create(MESSAGES.instances.hooksNotSaved, "terminal", error.message, "error");
            }
        }
        // Выбранный блок становится картинкой сборки (своя картинка остаётся, пока блок не выбран)
        const previous = RxPacks.getModpackManifest(id);
        if (RxBlockIcons.pending && (previous?.icon !== "pack" || previous.blockIcon !== RxBlockIcons.pending)) RxBlockIcons.applyToPack(id, RxBlockIcons.pending);
        RxInstancesUI.closeDialog();
        RxInstancesUI.render();
        RxVersionsUI.loadVersions();
        if ((fpsBoostWanted || pvpPresetWanted) && typeof RxFpsBoost !== "undefined") {
            const target = RxFpsBoost.parseTarget(versionId);
            if (target) RxFpsBoost.install(id, {mcVersion: target.mcVersion, loader: target.loader, shaders: fpsShadersWanted, fps: fpsBoostWanted, comfort: pvpPresetWanted});
        }
    };

    static saveTemplate = async () => {
        const id = RxInstancesUI.editingId;
        const manifest = id ? RxPacks.getModpackManifest(id) : null;
        if (!manifest) return;
        const name = await RxDialog.prompt({icon: "bookmark_add", title: MESSAGES.instances.saveTemplate, text: MESSAGES.instances.templateHint,
            value: manifest.displayName, confirmText: MESSAGES.instances.save});
        if (!name) return;
        try {
            await RxTemplates.saveFromInstance(id, name.slice(0, 48));
            RxToasts.create(MESSAGES.instances.templateSaved, "bookmark_added", name, "success");
        } catch (error) {
            RxCollector.writeLog(`Templates: Save failed [pack=${id}] [error=${error}]`);
            RxToasts.create(MESSAGES.instances.templateFailed, "error", error.message, "error");
        }
    };

    static rollback = async () => {
        const id = RxInstancesUI.editingId;
        if (!id) return;
        const manifest = RxPacks.getModpackManifest(id);
        RxInstancesUI.closeDialog();
        await RxSnapshots.openFor(RxInstancesUI.dirFor(id), manifest?.displayName || id, () => {
            RxCatalog.updateCache.delete(id);
            RxInstancesUI.render();
            RxVersionsUI.loadVersions();
        });
    };

    // Копия сборки: целиком, без миров или только моды и настройки
    static duplicate = async (id, instance) => {
        const mode = await RxDialog.choose({
            icon: "content_copy", title: MESSAGES.instances.cloneTitle, text: instance.displayName,
            choices: [
                {value: "full", icon: "select_all", title: MESSAGES.instances.cloneFull, text: MESSAGES.instances.cloneFullText},
                {value: "noworlds", icon: "public_off", title: MESSAGES.instances.cloneNoWorlds, text: MESSAGES.instances.cloneNoWorldsText},
                {value: "light", icon: "extension", title: MESSAGES.instances.cloneLight, text: MESSAGES.instances.cloneLightText}
            ]
        });
        if (!mode) return;
        const skip = new Set(["rx-snapshots", "rx-mod-backups"]);
        if (mode !== "full") skip.add("saves");
        if (mode === "light") ["screenshots", "logs", "crash-reports", "backups", "command_history.txt", "servers.dat"].forEach(name => skip.add(name));
        const name = `${instance.displayName} (${MESSAGES.instances.copySuffix})`.slice(0, 48);
        const newId = RxInstancesUI.uniqueId(name);
        const source = RxInstancesUI.dirFor(id);
        RxToasts.create(MESSAGES.instances.cloning, "content_copy", name, 2500);
        try {
            if (typeof RxModStore !== "undefined") {
                await RxModStore.copyTreeSmart(source, RxInstancesUI.dirFor(newId), skip);
            } else {
                await fsExtra.copy(source, RxInstancesUI.dirFor(newId), {filter: item => {
                    const relative = path.relative(source, item);
                    return !relative || (!skip.has(relative.split(path.sep)[0].toLowerCase()) && !fs.lstatSync(item).isSymbolicLink());
                }});
            }
            if (mode !== "full") fs.mkdirSync(path.join(RxInstancesUI.dirFor(newId), "saves"), {recursive: true});
            RxPacks.writeModpackManifest(newId, {...instance, id: newId, uuid: crypto.randomUUID(), displayName: name, created: Date.now(), lastPlayed: 0});
            RxInstanceSettings.copy(id, newId);
            RxPackFolders.move(newId, RxPackFolders.of(id)?.id || "");
        } catch (error) {
            RxCollector.writeLog(`Instances: Clone failed [pack=${id}] [error=${error}]`);
            await fsPromises.rm(RxInstancesUI.dirFor(newId), {recursive: true, force: true}).catch(() => {});
            return RxToasts.create(MESSAGES.instances.cloneFailed, "error", error.message, "error");
        }
        RxToasts.create(MESSAGES.instances.duplicated, "content_copy", name, "success");
        RxVersionsUI.loadVersions();
        RxInstancesUI.render();
    };

    static changeIcon = async () => {
        const id = RxInstancesUI.editingId;
        if (!id) return;
        const result = await ipcRenderer.invoke("open-dialog", {properties: ["openFile"], filters: [{name: "PNG", extensions: ["png"]}]});
        if (!Array.isArray(result) || !result[0]) return;
        fs.copyFileSync(result[0], path.join(RxInstancesUI.dirFor(id), "icon.png"));
        RxBlockIcons.forgetIconStamp(id);
        RxPacks.writeModpackManifest(id, {...RxPacks.getModpackManifest(id), icon: "pack", blockIcon: undefined});
        RxBlockIcons.renderPicker("");
        $("#modal-instances [data-instance-icon-reset]").prop("hidden", false);
        RxInstancesUI.render();
    };

    static resetIcon = () => {
        const id = RxInstancesUI.editingId;
        if (!id) return;
        RxBlockIcons.forgetIconStamp(id);
        RxPacks.writeModpackManifest(id, {...RxPacks.getModpackManifest(id), icon: false, blockIcon: undefined});
        RxBlockIcons.renderPicker(RxBlockIcons.forSeed(id));
        $("#modal-instances [data-instance-icon-reset]").prop("hidden", true);
        RxInstancesUI.render();
    };

    // ---------- действия с карточкой ----------
    static action = async (id, action, $button) => {
        const instance = RxPacks.getModpackManifest(id);
        if (!instance) return RxInstancesUI.render();
        switch (action) {
            case "play":
                RxVersionsManager.setActiveVersion(`pack-${id}`);
                await RxModals.switchModal("content");
                return RxFlyout.startSelectedVersion();
            case "mods":
                RxVersionsManager.setActiveVersion(`pack-${id}`);
                return RxModals.switchModal("mods");
            case "configs":
                return RxModConfigs.open(`pack-${id}`);
            case "folder":
                return openExternal(RxInstancesUI.dirFor(id));
            case "edit":
                return RxInstancesUI.openDialog(id);
            case "migrate":
                return RxInstancesUI.openMigrate(id, instance);
            case "safe":
                RxVersionsManager.setActiveVersion(`pack-${id}`);
                return RxSafeStart.launch(`pack-${id}`);
            case "share":
                return RxTogetherUI.openFor(`pack-${id}`);
            case "shortcut":
                return RxInstancesUI.createShortcut(instance.displayName || id, `pack-${id}`);
            case "update":
                $button.prop("disabled", true);
                return RxCatalog.updatePack(id);
            case "group":
                return RxPackFolders.pick(id, instance.displayName || id);
            case "duplicate":
                return RxInstancesUI.duplicate(id, instance);
            case "delete": {
                // Второе нажатие подтверждает
                if (!$button.hasClass("confirm")) {
                    $button.addClass("confirm").attr("title", MESSAGES.instances.deleteConfirm);
                    setTimeout(() => $button.removeClass("confirm"), 3000);
                    return;
                }
                const ok = await ipcRenderer.invoke("trash-instance-folder", {root: GAME_DATA, id}).catch(() => false);
                RxPacks.forgetManifest(id);
                if (!ok) return RxToasts.create(MESSAGES.instances.deleteFailed, "error", instance.displayName, "error");
                if (RxVersionsManager.getActiveVersion() === `pack-${id}`) RxConfig.write("activeVersion", "none");
                RxInstanceSettings.remove(id);
                RxPackFolders.forget(id);
                RxInstanceSettings.bridge().value("hooks.forget", {id}).catch(() => {});
                RxToasts.create(MESSAGES.instances.deleted, "delete", instance.displayName);
                RxVersionsUI.loadVersions();
                return RxInstancesUI.render();
            }
        }
    };

    // Умная миграция сборки на другую версию Minecraft с обновлением модов Modrinth и снимком отката
    static openMigrate = async (id, instance) => {
        const current = instance?.baseVersion || {};
        const loader = String(current.type || "");
        if (!loader || !current.number) return;
        const list = await RxVersionsManager.versionsOfLoader(loader);
        const releases = list.filter(v => /^\d+\.\d+(?:\.\d+)?$/.test(v) && `${loader}-${v}` !== current.full).slice(0, 14);
        if (!releases.length) {
            return RxToasts.create(MESSAGES.instances.migrateNoVersions || "Нет доступных версий для обновления", "info");
        }
        const label = RxVersionsUI.TYPE_LABELS?.[loader] || RxUtils.capitalizeWord(loader);
        const picked = await RxDialog.choose({
            icon: "upgrade",
            title: MESSAGES.instances.migrateTitle || "Обновить версию Minecraft",
            text: (MESSAGES.instances.migrateHint || "Текущая: {0}. Будет создан снимок для отката, совместимые моды обновятся с Modrinth, а несовместимые аккуратно отключатся.").replace("{0}", `${label} ${current.number}`),
            choices: releases.map(ver => ({
                value: `${loader}-${ver}`,
                icon: "upgrade",
                title: `${label} ${ver}`,
                text: `${current.number} → ${ver}`
            }))
        });
        if (!picked) return;
        RxToasts.create(MESSAGES.instances.migrating || "Обновляем сборку и моды…", "upgrade", `${instance.displayName} → ${picked}`, 4000);
        try {
            const res = await RxPacks.migrateVersion(id, picked);
            const summary = (MESSAGES.instances.migrateSummary || "Обновлено модов: {0} · Отключено несовместимых: {1}")
                .replace("{0}", res.updated)
                .replace("{1}", res.disabled);
            RxToasts.create(MESSAGES.instances.migrateDone || "Версия сборки обновлена", "check_circle", summary, "success");
            RxVersionsUI.loadVersions();
            RxInstancesUI.render();
            if (typeof Rx5 !== "undefined") Rx5.renderHome();
        } catch (error) {
            RxCollector.writeLog(`Instances: Migrate failed [pack=${id}] [to=${picked}] [error=${error?.message || error}]`);
            RxToasts.create(MESSAGES.instances.migrateFailed || "Не удалось обновить версию сборки", "error", error?.message || "", "error");
        }
    };

    // Импорт файла сборки: .mrpack (Modrinth) или .zip (CurseForge)
    static importMrpack = async () => {
        const result = await ipcRenderer.invoke("open-dialog", {
            properties: ["dontAddToRecent"],
            filters: [{name: "Modrinth / CurseForge", extensions: ["mrpack", "zip"]}]
        });
        if (!Array.isArray(result) || !result[0]) return;
        let imported = false;
        if (/\.zip$/i.test(result[0])) {
            const status = await ipcRenderer.invoke("curseforge-key-status");
            RxToasts.create(MESSAGES.packs.importing, "publish", path.parse(result[0]).name, 2500);
            try {
                if (status?.configured) {
                    const before = new Set(RxPacks.getPacksList());
                    imported = await RxCurseForge.importModpack(result[0], {name: path.parse(result[0]).name}, {displayName: ""});
                    const id = RxPacks.getPacksList().find(item => !before.has(item));
                    if (id) await RxPacks.verifyAndInstall(id);
                    RxToasts.create(MESSAGES.packs.imported, "check", path.parse(result[0]).name, "success");
                } else {
                    const res = await RxCurseForge.importLocalZipFallback(result[0]);
                    imported = Boolean(res?.packId);
                    const detail = res.missingModsCount > 0
                        ? (MESSAGES.packs.curseforgeZipNoKey || "Конфиги и загрузчик импортированы. Модов CurseForge без ключа API: {0}").replace("{0}", res.missingModsCount)
                        : res.displayName;
                    RxToasts.create(MESSAGES.packs.imported, "check", detail, res.missingModsCount > 0 ? "warning" : "success");
                }
            } catch (error) {
                RxCollector.writeLog(`Instances: CurseForge import failed [file=${result[0]}] [error=${error}]`);
                RxToasts.create(MESSAGES.packs.importFailed, "error", error.message, "error");
            } finally {
                await RxFlyout.changeMode("idle").catch(() => {});
            }
        } else {
            imported = await RxPacks.importModrinthPack(result[0]);
        }
        if (imported) {
            RxVersionsUI.loadVersions();
            RxInstancesUI.render();
        }
    };

    // Запомнить запуск сборки — для сортировки и «играли N дней назад»
    static markPlayed = (id) => {
        try {
            const manifest = RxPacks.getModpackManifest(id);
            if (manifest) RxPacks.writeModpackManifest(id, {...manifest, lastPlayed: Date.now()});
        } catch (_) {}
    };

    static activeManifest = (active = RxVersionsManager.getActiveVersion()) => {
        if (!active.startsWith("pack-")) return null;
        try {
            return RxPacks.getModpackManifest(active.slice(5)) || null;
        } catch (_) {
            return null;
        }
    };

    static createShortcut = async (name, versionId) => {
        try {
            await ipcRenderer.invoke("create-desktop-shortcut", {name, versionId});
            RxToasts.create(MESSAGES.instances.shortcutCreated || "Ярлык создан на рабочем столе", "add_to_home_screen", name, "success");
        } catch (error) {
            RxCollector.writeLog(`Shortcut: create failed [version=${versionId}] [error=${error?.message || error}]`);
            RxToasts.create(MESSAGES.instances.shortcutFailed || "Не удалось создать ярлык", "error", error?.message || "", "error");
        }
    };

    static init = () => {
        const $modal = $("#modal-instances");
        $(document).on("showModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal === "instances" && RxWorldsUI.view === "instances") RxInstancesUI.render();
        });
        $modal.on("click", "[data-instances-create]", () => RxInstancesUI.openDialog());
        $modal.on("click", "[data-instances-import]", () => RxInstancesUI.importMrpack());
        $modal.on("click", "[data-instances-catalog]", async () => {
            RxCatalog.state.type = "modpack";
            RxCatalog.state.category = "";
            await RxModals.switchModal("catalog");
        });
        $modal.on("click", "[data-instance-action]", function () {
            RxInstancesUI.action($(this).closest("[data-instance]").attr("data-instance"), $(this).attr("data-instance-action"), $(this));
        });
        $modal.on("click", "[data-instance-save]", () => RxInstancesUI.save());
        $modal.on("click", "[data-instance-cancel]", () => RxInstancesUI.closeDialog());
        $modal.on("click", "[data-instance-icon]", () => RxInstancesUI.changeIcon());
        $modal.on("click", "[data-instance-icon-reset]", () => RxInstancesUI.resetIcon());
        $modal.on("change", "[data-instance-memory-mode]", () => RxInstancesUI.syncMemoryField());
        $modal.on("change", "[data-instance-java-mode]", () => RxInstancesUI.syncJavaFields());
        $modal.on("change", "[data-instance-version], [data-instance-fps-boost]", () => RxInstancesUI.syncFpsBoost());
        $modal.on("change", "[data-instance-template]", function () { RxInstancesUI.applyTemplate(String($(this).val() || "")); });
        $modal.on("click", "[data-instance-template-delete]", () => RxInstancesUI.deleteTemplate());
        $modal.on("click", "[data-instance-java-browse]", () => RxInstancesUI.browseJava());
        $modal.on("click", "[data-instance-save-template]", () => RxInstancesUI.saveTemplate());
        $modal.on("click", "[data-instance-rollback]", () => RxInstancesUI.rollback());
        $modal.on("keydown", "[data-instance-name]", (e) => { if (e.key === "Enter") RxInstancesUI.save(); });
        $modal.find("[data-instance-dialog]").on("click", (e) => { if (e.target === e.currentTarget) RxInstancesUI.closeDialog(); });
        window.addEventListener("keydown", (e) => {
            if (e.key !== "Escape" || $modal.find("[data-instance-dialog]").prop("hidden") || !RxModals.isModalShown("instances")) return;
            e.stopPropagation();
            RxInstancesUI.closeDialog();
        }, true);
    };
}

$(RxInstancesUI.init);
