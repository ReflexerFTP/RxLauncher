// Вкладка «Миры и копии» в разделе «Сборки»: все миры, поиск, копии с восстановлением, экспорт, перенос между сборками
class RxWorldsUI {
    static view = "instances";
    static busy = new Set();
    static filter = {query: "", location: ""};
    static worlds = [];

    static escape = (value) => RxInstancesUI.escape(value);
    static t = (key, fallback) => MESSAGES.worlds?.[key] || fallback;

    // Где лежит мир: основная папка, сборка или отдельная папка версии
    static locationLabel = (savesDir) => {
        const relative = path.relative(GAME_DATA, savesDir).split(path.sep);
        if (relative[0] === "modpacks" && relative[1]) {
            try {
                return RxPacks.getModpackManifest(relative[1])?.displayName || relative[1];
            } catch (_) {
                return relative[1];
            }
        }
        if (relative[0] === "home" && relative[1]) {
            try {
                return RxVersionsManager.versionToDisplayName(relative[1]);
            } catch (_) {
                return relative[1];
            }
        }
        return MESSAGES.worlds.mainFolder;
    };

    static relativeTime = (time) => {
        const minutes = Math.round((Date.now() - time) / 60000);
        const rtf = RxUtils.intl("RelativeTimeFormat", RxTranslator.getCurrentLanguage(), {numeric: "auto"});
        if (minutes < 60) return rtf.format(-minutes, "minute");
        if (minutes < 1440) return rtf.format(-Math.round(minutes / 60), "hour");
        return rtf.format(-Math.round(minutes / 1440), "day");
    };

    static setView = (view) => {
        RxWorldsUI.view = view;
        const $modal = $("#modal-instances");
        $modal.find("[data-inst-view-tab]").removeClass("active").filter(`[data-inst-view-tab="${view}"]`).addClass("active");
        $modal.find("[data-inst-view]").each(function () { this.hidden = this.dataset.instView !== view; });
        $modal.find("[data-inst-only]").each(function () { this.hidden = this.dataset.instOnly !== view; });
        if (view === "worlds") RxWorldsUI.render();
        else if (view === "platforms") { if (!RxPlatforms.state.items.length) RxPlatforms.search(); }
        else RxInstancesUI.render();
    };

    // false — пока миры читались, начали читать заново: рисовать этот список уже не нужно
    static loadToken = 0;
    static load = async () => {
        const token = ++RxWorldsUI.loadToken;
        const groups = await RxWorldsManager.getAllWorlds();
        const list = groups.flatMap(group => {
            const location = group.worlds.length ? RxWorldsUI.locationLabel(group.path) : "";
            return group.worlds.map(world => ({...world, savesDir: group.path, location}));
        });
        const worlds = await RxWorldsManager.parallel(list, async world => {
            const [played, backups] = await Promise.all([
                fsPromises.stat(path.join(world.path, "level.dat")).then(stat => stat.mtimeMs, () => 0),
                RxWorldBackups.listAsync(world.path)
            ]);
            return {...world, played, backups};
        });
        if (token !== RxWorldsUI.loadToken) return false;
        RxWorldsUI.worlds = worlds.sort((a, b) => b.played - a.played);
        return true;
    };

    static render = async (reload = true) => {
        const $modal = $("#modal-instances");
        if (reload && !await RxWorldsUI.load()) return;
        const esc = RxWorldsUI.escape;
        // Фильтр по месту: только реально встречающиеся папки
        const locations = [...new Map(RxWorldsUI.worlds.map(world => [world.savesDir, world.location])).entries()];
        if (RxWorldsUI.filter.location && !locations.some(([dir]) => dir === RxWorldsUI.filter.location)) RxWorldsUI.filter.location = "";
        $modal.find("[data-worlds-location]").html([`<option value="">${esc(RxWorldsUI.t("allLocations", "Все сборки"))}</option>`,
            ...locations.map(([dir, label]) => `<option value="${esc(dir)}">${esc(label)}</option>`)].join("")).val(RxWorldsUI.filter.location);
        $modal.find("[data-worlds-keep]").val(String(RxWorldBackups.keepAuto()));
        const query = RxWorldsUI.filter.query.toLocaleLowerCase();
        const worlds = RxWorldsUI.worlds.filter(world => (!RxWorldsUI.filter.location || world.savesDir === RxWorldsUI.filter.location)
            && (!query || String(world.name || path.basename(world.path)).toLocaleLowerCase().includes(query) || world.location.toLocaleLowerCase().includes(query)));
        $modal.find("[data-worlds-empty]").prop("hidden", worlds.length > 0);
        $modal.find("[data-worlds-list]").html(worlds.map(world => {
            const icon = world.icon && world.icon !== "assets/world.webp" ? RxScreenshotsUI.fileUrl(world.icon) : "assets/world.webp";
            const last = world.backups[0];
            const busy = RxWorldsUI.busy.has(world.path);
            const qpTarget = RxWorldsUI.quickPlayTarget(world);
            return `<article class="world-row" data-world="${esc(world.path)}">
                <img class="world-icon" src="${esc(icon)}" alt="" loading="lazy"/>
                <div class="world-copy">
                    <strong title="${esc(world.name)}">${esc(world.name || path.basename(world.path))}</strong>
                    <div class="world-meta">
                        <span><span class="material-symbols-outlined">folder</span>${esc(world.location)}</span>
                        ${world.version ? `<span><span class="material-symbols-outlined">deployed_code</span>${esc(world.version)}</span>` : ""}
                        ${world.played ? `<span><span class="material-symbols-outlined">schedule</span>${esc(RxWorldsUI.relativeTime(world.played))}</span>` : ""}
                        <span class="${last ? "world-has-backup" : ""}"><span class="material-symbols-outlined">${last ? "cloud_done" : "cloud_off"}</span>${esc(last
                            ? MESSAGES.worlds.backupsCount.replace("{0}", world.backups.length).replace("{1}", RxWorldsUI.relativeTime(last.time))
                            : MESSAGES.worlds.noBackups)}</span>
                    </div>
                </div>
                <div class="world-actions">
                    ${qpTarget ? `<button data-world-action="play"${busy ? " disabled" : ""} title="${esc(MESSAGES.flyout.play)}"><span class="material-symbols-outlined">play_arrow</span><span>${esc(MESSAGES.flyout.play)}</span></button>` : ""}
                    <button class="${qpTarget ? "transparent" : ""}" data-world-action="backup"${busy ? " disabled" : ""}><span class="material-symbols-outlined${busy ? " spin" : ""}">${busy ? "progress_activity" : "backup"}</span><span>${esc(busy ? MESSAGES.worlds.saving : MESSAGES.worlds.backup)}</span></button>
                    <button class="transparent" data-world-action="restore"${world.backups.length && !busy ? "" : " disabled"}><span class="material-symbols-outlined">settings_backup_restore</span><span>${esc(MESSAGES.worlds.restore)}</span></button>
                    <button class="transparent icon-only" data-world-action="folder" title="${esc(MESSAGES.instances.openFolder)}"><span class="material-symbols-outlined">folder_open</span></button>
                    <button class="transparent icon-only" data-world-action="more" title="${esc(RxWorldsUI.t("more", "Ещё"))}"${busy ? " disabled" : ""}><span class="material-symbols-outlined">more_horiz</span></button>
                </div>
            </article>`;
        }).join(""));
        RxWorldsUI.renderUsage();
    };

    static renderUsage = async () => {
        const bytes = await RxWorldBackups.folderSize(RxWorldBackups.root());
        $("#modal-instances [data-worlds-usage]").text(RxWorldsUI.t("usage", "Копии занимают {0}").replace("{0}", RxUtils.humanFileSize(bytes)));
    };

    static world = (worldPath) => RxWorldsUI.worlds.find(item => item.path === worldPath) || {path: worldPath, name: path.basename(worldPath), backups: RxWorldBackups.list(worldPath)};

    static quickPlayTarget = (world) => {
        if (!world?.savesDir || typeof RxLaunchConfigurator === "undefined") return null;
        const relative = path.relative(GAME_DATA, world.savesDir).split(path.sep);
        let versionId = "";
        let mcVersion = world.version || "";
        if (relative[0] === "modpacks" && relative[1]) {
            versionId = `pack-${relative[1]}`;
            try { mcVersion = RxPacks.getModpackManifest(relative[1])?.baseVersion?.number || mcVersion; } catch (_) {}
        } else if (relative[0] === "home" && relative[1]) {
            versionId = relative[1];
            try { mcVersion = RxVersionsManager.parseVersionID(relative[1]).name || mcVersion; } catch (_) {}
        } else {
            versionId = RxVersionsManager.getActiveVersion();
            if (!versionId || versionId === "none" || versionId.startsWith("pack-")) return null;
            try { mcVersion = RxVersionsManager.parseVersionID(versionId).name || mcVersion; } catch (_) {}
        }
        return RxLaunchConfigurator.isQuickPlayVersion(mcVersion) ? {versionId, world: path.basename(world.path)} : null;
    };

    static playWorld = async (worldPath) => {
        const target = RxWorldsUI.quickPlayTarget(RxWorldsUI.world(worldPath));
        if (!target) return;
        await RxModals.switchModal("content");
        return RxFlyout.quickPlay(target);
    };

    static withBusy = async (worldPath, task) => {
        if (RxWorldsUI.busy.has(worldPath)) return;
        RxWorldsUI.busy.add(worldPath);
        RxWorldsUI.render(false);
        try {
            return await task();
        } finally {
            RxWorldsUI.busy.delete(worldPath);
            RxWorldsUI.render();
        }
    };

    static isPlaying = (worldPath) => typeof RxStarter !== "undefined" && RxStarter.runningList()
        .some(starter => starter.gameDirectory && path.resolve(worldPath).toLowerCase().startsWith(path.resolve(starter.gameDirectory).toLowerCase() + path.sep));

    static backup = (worldPath) => RxWorldsUI.withBusy(worldPath, async () => {
        try {
            await RxWorldBackups.backup(worldPath, "manual");
            RxToasts.create(MESSAGES.worlds.saved, "backup", path.basename(worldPath), "success");
        } catch (error) {
            RxCollector.writeLog(`WorldBackups: Manual backup failed [world=${worldPath}] [error=${error}]`);
            RxToasts.create(MESSAGES.worlds.saveFailed, "error", path.basename(worldPath), "error");
        }
    });

    static chooseBackup = async (worldPath, title) => {
        const backups = RxWorldBackups.list(worldPath);
        if (!backups.length) return null;
        const format = new Intl.DateTimeFormat(RxPatchNotes.locale(), {day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"});
        return RxDialog.choose({
            icon: "settings_backup_restore",
            title,
            text: path.basename(worldPath),
            choices: backups.map(item => ({
                value: item.file,
                icon: {auto: "schedule", manual: "backup", restore: "history", delete: "delete"}[item.reason] || "backup",
                title: format.format(new Date(item.time)),
                text: `${MESSAGES.worlds.reasons[item.reason] || item.reason} · ${RxUtils.humanFileSize(item.size)}`
            }))
        });
    };

    static restore = async (worldPath, file = null) => {
        file = file || await RxWorldsUI.chooseBackup(worldPath, MESSAGES.worlds.chooseBackup);
        if (!file) return;
        const confirmed = await RxDialog.confirm({
            icon: "warning",
            title: MESSAGES.worlds.restoreTitle,
            text: MESSAGES.worlds.restoreText,
            confirmText: MESSAGES.worlds.restore,
            danger: true
        });
        if (!confirmed) return;
        await RxWorldsUI.withBusy(worldPath, async () => {
            try {
                if (RxWorldsUI.isPlaying(worldPath)) throw new Error("Game is running");
                await RxWorldBackups.restore(worldPath, file);
                RxToasts.create(MESSAGES.worlds.restored, "settings_backup_restore", path.basename(worldPath), "success");
            } catch (error) {
                RxCollector.writeLog(`WorldBackups: Restore failed [world=${worldPath}] [error=${error}]`);
                RxToasts.create(/running/i.test(error.message) ? MESSAGES.worlds.closeGame : MESSAGES.worlds.restoreFailed, "error", path.basename(worldPath), "error");
            }
        });
    };

    // ---------- меню «Ещё» ----------
    static more = async (worldPath) => {
        const world = RxWorldsUI.world(worldPath);
        const action = await RxDialog.choose({
            icon: "public", title: world.name || path.basename(worldPath), text: world.location || "",
            choices: [
                {value: "backups", icon: "inventory_2", title: RxWorldsUI.t("manageBackups", "Копии мира"), text: RxWorldsUI.t("manageBackupsText", "Восстановить, удалить или показать в папке")},
                {value: "export", icon: "ios_share", title: RxWorldsUI.t("export", "Экспорт в .zip"), text: RxWorldsUI.t("exportText", "Отправить мир другу или сохранить отдельно")},
                {value: "copy", icon: "move_item", title: RxWorldsUI.t("copyTo", "Копировать в другую сборку"), text: RxWorldsUI.t("copyToText", "Мир останется и здесь")},
                {value: "delete", icon: "delete", title: RxWorldsUI.t("delete", "Удалить мир"), text: RxWorldsUI.t("deleteText", "Сначала сохранится копия, мир уйдёт в корзину")}
            ]
        });
        if (action === "backups") return RxWorldsUI.manageBackups(worldPath);
        if (action === "export") return RxWorldsUI.exportWorld(worldPath);
        if (action === "copy") return RxWorldsUI.copyTo(worldPath);
        if (action === "delete") return RxWorldsUI.deleteWorld(worldPath);
    };

    static manageBackups = async (worldPath) => {
        const file = await RxWorldsUI.chooseBackup(worldPath, RxWorldsUI.t("manageBackups", "Копии мира"));
        if (!file) {
            if (!RxWorldBackups.list(worldPath).length) RxToasts.create(MESSAGES.worlds.noBackups, "cloud_off");
            return;
        }
        const action = await RxDialog.choose({
            icon: "inventory_2", title: path.basename(file), text: path.basename(worldPath),
            choices: [
                {value: "restore", icon: "settings_backup_restore", title: MESSAGES.worlds.restore},
                {value: "show", icon: "folder_open", title: RxWorldsUI.t("showFile", "Показать в папке")},
                {value: "delete", icon: "delete", title: RxWorldsUI.t("deleteBackup", "Удалить копию")}
            ]
        });
        if (action === "restore") return RxWorldsUI.restore(worldPath, file);
        if (action === "show") return require("electron").shell.showItemInFolder(file);
        if (action === "delete") {
            const confirmed = await RxDialog.confirm({icon: "delete", title: RxWorldsUI.t("deleteBackupTitle", "Удалить эту копию?"), text: path.basename(file),
                confirmText: RxWorldsUI.t("deleteBackup", "Удалить копию"), danger: true});
            if (!confirmed) return;
            try {
                RxWorldBackups.remove(file);
                RxToasts.create(RxWorldsUI.t("backupDeleted", "Копия удалена"), "delete", path.basename(file));
            } catch (error) {
                RxToasts.create(RxWorldsUI.t("backupDeleteFailed", "Не удалось удалить копию"), "error", error.message, "error");
            }
            RxWorldsUI.render();
        }
    };

    static exportWorld = async (worldPath) => {
        const safeName = path.basename(worldPath).replace(/[^\w.\- ]+/g, "_").slice(0, 60) || "world";
        const output = await ipcRenderer.invoke("save-dialog", {
            defaultPath: `${safeName}.zip`, properties: ["dontAddToRecent"], filters: [{name: "ZIP", extensions: ["zip"]}]
        });
        if (!output) return;
        await RxWorldsUI.withBusy(worldPath, async () => {
            try {
                await compressing.zip.compressDir(worldPath, output);
                RxToasts.create(RxWorldsUI.t("exported", "Мир сохранён в архив"), "ios_share", path.basename(output), "success");
            } catch (error) {
                RxCollector.writeLog(`Worlds: Export failed [world=${worldPath}] [error=${error}]`);
                RxToasts.create(RxWorldsUI.t("exportFailed", "Не удалось сохранить мир"), "error", error.message, "error");
            }
        });
    };

    // Куда можно положить мир: основная папка и все сборки
    static destinations = (exclude = "") => [path.join(GAME_DATA, "saves"), ...RxPacks.getPacksList().map(id => path.join(GAME_DATA, "modpacks", id, "saves"))]
        .filter(dir => path.resolve(dir).toLowerCase() !== path.resolve(exclude || ".").toLowerCase())
        .map(dir => ({value: dir, icon: dir.includes(`${path.sep}modpacks${path.sep}`) ? "stacks" : "home", title: RxWorldsUI.locationLabel(dir)}));

    static freeName = (savesDir, name) => {
        let target = path.join(savesDir, name);
        for (let i = 2; fs.existsSync(target); i++) target = path.join(savesDir, `${name} (${i})`);
        return target;
    };

    static copyTo = async (worldPath) => {
        const destination = await RxDialog.choose({icon: "move_item", title: RxWorldsUI.t("copyTo", "Копировать в другую сборку"), text: path.basename(worldPath),
            choices: RxWorldsUI.destinations(path.dirname(worldPath))});
        if (!destination) return;
        await RxWorldsUI.withBusy(worldPath, async () => {
            const target = RxWorldsUI.freeName(destination, path.basename(worldPath));
            try {
                fs.mkdirSync(destination, {recursive: true});
                await fsExtra.copy(worldPath, target, {filter: async item => path.basename(item) !== "session.lock" && !(await fsPromises.lstat(item)).isSymbolicLink()});
                RxToasts.create(RxWorldsUI.t("copied", "Мир скопирован"), "move_item", RxWorldsUI.locationLabel(destination), "success");
            } catch (error) {
                RxCollector.writeLog(`Worlds: Copy failed [world=${worldPath}] [to=${target}] [error=${error}]`);
                await fsPromises.rm(target, {recursive: true, force: true}).catch(() => {});
                RxToasts.create(RxWorldsUI.t("copyFailed", "Не удалось скопировать мир"), "error", error.message, "error");
            }
        });
    };

    static deleteWorld = async (worldPath) => {
        if (RxWorldsUI.isPlaying(worldPath)) return RxToasts.create(MESSAGES.worlds.closeGame, "error", path.basename(worldPath), "error");
        const confirmed = await RxDialog.confirm({icon: "delete", title: RxWorldsUI.t("deleteTitle", "Удалить мир?"),
            text: RxWorldsUI.t("deleteConfirm", "Перед удалением лаунчер сохранит копию мира — его можно будет восстановить во вкладке копий."),
            confirmText: RxWorldsUI.t("delete", "Удалить мир"), danger: true});
        if (!confirmed) return;
        await RxWorldsUI.withBusy(worldPath, async () => {
            try {
                await RxWorldBackups.backup(worldPath, "delete");
                await require("electron").shell.trashItem(worldPath);
                RxToasts.create(RxWorldsUI.t("deleted", "Мир удалён, копия сохранена"), "delete", path.basename(worldPath));
            } catch (error) {
                RxCollector.writeLog(`Worlds: Delete failed [world=${worldPath}] [error=${error}]`);
                RxToasts.create(RxWorldsUI.t("deleteFailed", "Не удалось удалить мир"), "error", error.message, "error");
            }
        });
    };

    static importWorld = async () => {
        const result = await ipcRenderer.invoke("open-dialog", {properties: ["openFile", "dontAddToRecent"], filters: [{name: "ZIP", extensions: ["zip"]}]});
        if (!Array.isArray(result) || !result[0]) return;
        const destination = await RxDialog.choose({icon: "unarchive", title: RxWorldsUI.t("importWhere", "Куда добавить мир?"), text: path.basename(result[0]),
            choices: RxWorldsUI.destinations()});
        if (!destination) return;
        try {
            fs.mkdirSync(destination, {recursive: true});
            if (!(await RxWorldsManager.installFromZip(destination, result[0]))) throw new Error("World archive not found");
            RxToasts.create(MESSAGES.packManager.successWorld, "unarchive", path.parse(result[0]).name, "success");
        } catch (error) {
            RxCollector.writeLog(`Worlds: Import failed [file=${result[0]}] [error=${error}]`);
            RxToasts.create(MESSAGES.packManager.failedWorld, "error", error.message, "error");
        }
        RxWorldsUI.render();
    };

    static init = () => {
        const $modal = $("#modal-instances");
        $modal.on("click", "[data-inst-view-tab]", function () { RxWorldsUI.setView($(this).attr("data-inst-view-tab")); });
        $modal.on("click", "[data-worlds-folder]", () => {
            fs.mkdirSync(RxWorldBackups.root(), {recursive: true});
            openExternal(RxWorldBackups.root());
        });
        $modal.on("click", "[data-worlds-import]", () => RxWorldsUI.importWorld());
        let searchTimer = null;
        $modal.on("input", "[data-worlds-search]", function () {
            clearTimeout(searchTimer);
            RxWorldsUI.filter.query = String(this.value || "").trim();
            searchTimer = setTimeout(() => RxWorldsUI.render(false), 150);
        });
        $modal.on("change", "[data-worlds-location]", function () {
            RxWorldsUI.filter.location = String($(this).val() || "");
            RxWorldsUI.render(false);
        });
        $modal.on("change", "[data-worlds-keep]", function () {
            RxConfig.write("worldBackupsKeep", Number($(this).val()) || 5);
            RxToasts.create(RxWorldsUI.t("keepSaved", "Автокопий на мир: {0}").replace("{0}", RxWorldBackups.keepAuto()), "schedule");
        });
        $modal.on("click", "[data-world-action]", function () {
            const worldPath = $(this).closest("[data-world]").attr("data-world");
            const action = $(this).attr("data-world-action");
            if (action === "play") RxWorldsUI.playWorld(worldPath);
            if (action === "backup") RxWorldsUI.backup(worldPath);
            if (action === "restore") RxWorldsUI.restore(worldPath);
            if (action === "folder") openExternal(worldPath);
            if (action === "more") RxWorldsUI.more(worldPath);
        });
        $(document).on("showModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal === "instances" && RxWorldsUI.view === "worlds") RxWorldsUI.render();
        });
    };
}

$(RxWorldsUI.init);
