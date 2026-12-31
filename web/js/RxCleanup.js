// Освободить место: показываем, что занимает диск, и удаляем то, что игра при надобности скачает или создаст заново.
// Миры, моды, скриншоты и настройки сюда не попадают никогда
class RxCleanup {
    static LOG_AGE = 3 * 86400e3; // свежие логи и отчёты о вылетах ещё пригодятся
    static t = (key) => MESSAGES.cleanup[key];
    static size = (bytes) => {
        const mb = Math.max(0, Number(bytes) || 0) / 1048576;
        const [value, unit, digits] = mb >= 1000 ? [mb / 1024, "gb", 1] : mb >= 1 ? [mb, "mb", 0] : [Math.ceil(mb * 1024), "kb", 0];
        return `${RxUtils.intl("NumberFormat", RxPatchNotes.locale(), {maximumFractionDigits: digits}).format(value)} ${RxCleanup.t("units")[unit]}`;
    };

    // Содержимое папки одним обращением к ядру: [{name, kind, size, mtimeMs}]
    static list = async (directory, depth = 8) => {
        try { return await fsPromises.rxList(directory, {depth, limit: 200000}); } catch (_) { return []; }
    };
    static names = async (directory, kind = "dir") => (await RxCleanup.list(directory, 1)).filter(entry => entry.kind === kind).map(entry => entry.name);
    static folderSize = (directory) => RxWorldBackups.folderSize(directory);

    static readJson = async (file) => {
        try { return JSON.parse(await fsPromises.readFile(file, "utf8")); } catch (_) { return null; }
    };

    // Папка, где лежат versions/ и assets/: общая или своя у версии (home/<версия>)
    static roots = async () => [GAME_DATA, ...(await RxCleanup.names(path.join(GAME_DATA, "home"))).map(name => path.join(GAME_DATA, "home", name))];

    // Версии, без которых не запустится хотя бы одна сборка
    static usedByPacks = () => new Set([
        ...RxPacks.getPacksList().map(id => RxPacks.getModpackManifest(id)?.baseVersion || {}),
        {full: RxVersionsManager.getActiveVersion()} // и та, что выбрана сейчас
    ].flatMap(base => {
        const type = base.type || String(base.full || "").split("-")[0];
        const number = base.number || RxCleanup.numberOf(base.full);
        // Forge + OptiFine хранится в папке обычного Forge
        return [base.full, number, RxVersionsManager.installFolderFor(type, number), base.loaderVersion ? `${base.full}-${base.loaderVersion}` : ""].filter(Boolean);
    }));

    static numberOf = (name) => (String(name).match(/^(?:fabric|forge|forgeOptiFine|neoforge|quilt|vanilla)-(\d[\w.]*)/) || [])[1] || String(name);

    // ---------- Java ----------
    static java = async () => {
        const root = path.join(GAME_DATA, "javaDownloads");
        const installed = (await RxCleanup.names(root)).filter(name => /^\d+$/.test(name));
        if (!installed.length) return [];
        const needed = new Set();
        const versions = new Set([RxVersionsManager.getActiveVersion(), ...RxVersionsManager.getInstalledVersionEntries().map(entry => entry.id)]);
        for (const id of RxPacks.getPacksList()) {
            const settings = RxInstanceSettings.get(id);
            if (settings.javaMode === "version") needed.add(String(settings.javaVersion));
            if (settings.javaPath) installed.filter(major => path.resolve(settings.javaPath).startsWith(path.join(root, major) + path.sep)).forEach(major => needed.add(major));
            versions.add(RxPacks.getModpackManifest(id)?.baseVersion?.full);
        }
        const selected = String(RxConfig.read("selectedJava", "") || "");
        if (selected) installed.filter(major => path.resolve(selected).startsWith(path.join(root, major) + path.sep)).forEach(major => needed.add(major));
        for (const id of versions) {
            if (!id || id === "none" || id.startsWith("pack-") || id.startsWith("horizon")) continue;
            const parsed = RxVersionsManager.parseVersionID(id);
            const custom = parsed.type === "custom" ? RxCustomVersions.getInfo(parsed.name) : null;
            const major = custom?.javaVersion || await RxJavaManager.gameVersionToJavaVersion(custom?.baseVersion || RxCleanup.numberOf(id)).catch(() => false);
            if (!major) return []; // не узнали, какая Java нужна версии, — ничего не предлагаем
            needed.add(String(major));
        }
        return Promise.all(installed.filter(major => !needed.has(major)).map(async major => ({
            id: `java-${major}`, icon: "coffee", title: `Java ${major}`, text: RxCleanup.t("javaText"), checked: true,
            bytes: await RxCleanup.folderSize(path.join(root, major)), paths: [path.join(root, major)]
        })));
    };

    // ---------- версии игры ----------
    static lastPlayed = (id) => {
        const last = Number(RxPlayStats.getByID(id)?.lastStart) || 0;
        return last ? RxCleanup.t("played").replace("{0}", RxUtils.intl("DateTimeFormat", RxPatchNotes.locale(), {day: "numeric", month: "long", year: "numeric"}).format(new Date(last)))
            : RxCleanup.t("neverPlayed");
    };

    static versions = async () => {
        const items = [];
        const used = RxCleanup.usedByPacks();
        const visible = new Map(RxVersionsManager.getInstalledVersionEntries().map(entry => [entry.id, entry]));
        // Отдельная папка версии: удаляем только файлы самой игры, миры и моды рядом остаются
        for (const name of await RxCleanup.names(path.join(GAME_DATA, "home"))) {
            const directory = path.join(GAME_DATA, "home", name);
            if (used.has(name) || !fs.existsSync(path.join(directory, "versions"))) continue;
            const paths = ["versions", "libraries", "assets"].map(part => path.join(directory, part));
            const bytes = (await Promise.all(paths.map(RxCleanup.folderSize))).reduce((sum, value) => sum + value, 0);
            items.push({id: `home-${name}`, icon: "deployed_code", title: visible.get(name)?.displayName || name, text: `${RxCleanup.lastPlayed(name)} · ${RxCleanup.t("versionText")}`, bytes, paths});
        }
        // Общая папка: сама версия и те её ресурсы, которых нет у остальных
        const root = path.join(GAME_DATA, "versions");
        const folders = await RxCleanup.names(root);
        // Обычная версия нужна установленному рядом загрузчику того же номера и своим версиям на её основе
        const bases = new Set(folders.filter(name => visible.has(name)).map(RxCleanup.numberOf));
        for (const entry of visible.values()) if (entry.type === "custom") bases.add(entry.version);
        for (const name of folders) {
            const id = visible.has(name) ? name : `vanilla-${name}`;
            if (!visible.has(id) || used.has(name) || used.has(id) || (id !== name && bases.has(name))) continue;
            const paths = [path.join(root, name)];
            const assets = await RxCleanup.exclusiveAssets(GAME_DATA, name, folders);
            items.push({id: `version-${name}`, icon: "deployed_code", title: visible.get(id).displayName, text: `${RxCleanup.lastPlayed(id)} · ${RxCleanup.t("versionText")}`,
                bytes: await RxCleanup.folderSize(paths[0]) + assets.bytes, paths: [...paths, ...assets.paths]});
        }
        return items;
    };

    static assetIndexOf = async (root, name, depth = 0) => {
        const manifest = await RxCleanup.readJson(path.join(root, "versions", name, `${name}.json`));
        if (!manifest) return "";
        return manifest.assetIndex?.id || (manifest.inheritsFrom && depth < 4 ? RxCleanup.assetIndexOf(root, manifest.inheritsFrom, depth + 1) : "") || manifest.assets || "";
    };

    static exclusiveAssets = async (root, name, folders) => {
        const none = {bytes: 0, paths: []};
        const mine = await RxCleanup.assetIndexOf(root, name);
        if (!mine || !/^[\w.-]+$/.test(mine)) return none;
        for (const other of folders) {
            if (other === name) continue;
            const index = await RxCleanup.assetIndexOf(root, other);
            if (!index || index === mine) return none; // этими ресурсами пользуется ещё кто-то (или мы не знаем) — не трогаем
        }
        const directory = path.join(root, "assets", "indexes");
        const own = await RxCleanup.readJson(path.join(directory, `${mine}.json`));
        if (!own?.objects) return none;
        const foreign = new Set();
        for (const file of await RxCleanup.names(directory, "file")) {
            if (file === `${mine}.json`) continue;
            const index = await RxCleanup.readJson(path.join(directory, file));
            if (!index?.objects) return none;
            Object.values(index.objects).forEach(object => foreign.add(object.hash));
        }
        const objects = [...new Map(Object.values(own.objects).filter(object => /^[0-9a-f]{40}$/.test(object.hash) && !foreign.has(object.hash)).map(object => [object.hash, object.size])).entries()];
        return {
            bytes: objects.reduce((sum, [, size]) => sum + (Number(size) || 0), 0),
            paths: [path.join(directory, `${mine}.json`), ...objects.map(([hash]) => path.join(root, "assets", "objects", hash.slice(0, 2), hash))]
        };
    };

    // ---------- мелочи, которые копятся сами ----------
    static logs = async (now = Date.now()) => {
        const directories = [...await RxCleanup.roots(), ...RxPacks.getPacksList().map(id => path.join(GAME_DATA, "modpacks", id))];
        const item = {id: "logs", icon: "description", title: RxCleanup.t("logs"), text: RxCleanup.t("logsText"), checked: true, bytes: 0, paths: []};
        const take = (directory, entries, pattern) => entries.filter(entry => entry.kind === "file" && pattern.test(entry.name) && now - entry.mtimeMs > RxCleanup.LOG_AGE)
            .forEach(entry => { item.bytes += entry.size; item.paths.push(path.join(directory, entry.name)); });
        await Promise.all(directories.map(async directory => {
            take(directory, await RxCleanup.list(directory, 1), /^(?:hs_err_pid\d+\.log|replay_pid\d+\.log|.*\.(?:hprof|heapdump))$/i);
            take(path.join(directory, "logs"), await RxCleanup.list(path.join(directory, "logs"), 1), /(?:\.log\.gz|^debug(?:-\d+)?\.log)$/i);
            take(path.join(directory, "crash-reports"), await RxCleanup.list(path.join(directory, "crash-reports"), 1), /\.txt$/i);
        }));
        return item.paths.length ? [item] : [];
    };

    static leftovers = async () => {
        const items = [];
        // Недокачанное и распакованное на время
        const temporary = [path.join(GAME_DATA, "cache", "unpacked"), path.join(GAME_DATA, "cache", "mod-stage")];
        const cache = {id: "cache", icon: "folder_off", title: RxCleanup.t("cache"), text: RxCleanup.t("cacheText"), checked: true, bytes: 0, paths: []};
        for (const directory of temporary) for (const entry of await RxCleanup.list(directory, 1)) {
            const full = path.join(directory, entry.name);
            cache.bytes += entry.kind === "dir" ? await RxCleanup.folderSize(full) : entry.size;
            cache.paths.push(full);
        }
        const java = path.join(GAME_DATA, "javaDownloads");
        for (const entry of await RxCleanup.list(java, 1)) if (/^\.java-install-|\.previous-|^Java-.*\.(?:zip|tar\.gz)$/i.test(entry.name)) {
            const full = path.join(java, entry.name);
            cache.bytes += entry.kind === "dir" ? await RxCleanup.folderSize(full) : entry.size;
            cache.paths.push(full);
        }
        // Установщики обновлений, которые уже стоят
        const updates = path.join(USERDATA_PATH, "updates");
        for (const entry of await RxCleanup.list(updates, 1)) {
            const version = (entry.name.match(/_(\d+\.\d+\.\d+)_/) || [])[1];
            if (entry.kind !== "file" || !version || RxVersionsManager.compareGameVersions(version, LAUNCHER_VERSION) > 0) continue;
            cache.bytes += entry.size;
            cache.paths.push(path.join(updates, entry.name));
        }
        if (cache.paths.length) items.push(cache);
        // Записанные ролики фонов, кроме выбранного
        const videos = path.join(USERDATA_PATH, "backdrop-video");
        const keep = path.basename(RxBackdrop.videoFile(RxBackdrop.key));
        const old = (await RxCleanup.list(videos, 1)).filter(entry => entry.kind === "file" && /\.mp4$/i.test(entry.name) && entry.name !== keep);
        if (old.length) items.push({id: "videos", icon: "wallpaper", title: RxCleanup.t("videos"), text: RxCleanup.t("videosText"), checked: true,
            bytes: old.reduce((sum, entry) => sum + entry.size, 0), paths: old.map(entry => path.join(videos, entry.name))});
        // Чистая папка для запуска без модов — если в ней не создали мир
        for (const name of await RxCleanup.names(RxSafeStart.root())) {
            const directory = path.join(RxSafeStart.root(), name);
            if ((await RxCleanup.names(path.join(directory, "saves"))).length) continue;
            const bytes = await RxCleanup.folderSize(directory);
            if (bytes) items.push({id: `clean-${name}`, icon: "extension_off", title: RxCleanup.t("clean"), text: name, checked: true, bytes, paths: [directory]});
        }
        return items;
    };

    // Сборки по размеру — только показываем: удаляют их на своей странице
    static packs = async () => (await Promise.all(RxPacks.getPacksList().map(async id => {
        const directory = path.join(GAME_DATA, "modpacks", id);
        const [total, mods, worlds, copies] = await Promise.all(["", "mods", "saves", "backups"].map(part => RxCleanup.folderSize(path.join(directory, part))));
        return {id, name: RxPacks.getModpackManifest(id)?.displayName || id, total, mods, worlds, copies};
    }))).sort((a, b) => b.total - a.total);

    static scan = async () => {
        const [java, versions, logs, leftovers, packs] = await Promise.all([RxCleanup.java(), RxCleanup.versions(), RxCleanup.logs(), RxCleanup.leftovers(), RxCleanup.packs()]);
        return {items: [...leftovers, ...java, ...logs, ...versions.sort((a, b) => b.bytes - a.bytes)].filter(item => item.bytes > 0), packs};
    };

    // Удаляем только внутри папок лаунчера: путь снаружи означает ошибку, а не просьбу игрока
    static allowed = (target) => [GAME_DATA, USERDATA_PATH].some(root => {
        const relative = path.relative(path.resolve(root), path.resolve(target));
        return relative && !relative.startsWith("..") && !path.isAbsolute(relative) && !/(?:^|[\\/])(?:saves|screenshots|modpacks[\\/][^\\/]+$|home[\\/][^\\/]+$)(?:[\\/]|$)/i.test(relative);
    });

    static remove = async (items) => {
        let freed = 0;
        const failed = [];
        for (const item of items) {
            let clean = true;
            const paths = item.paths.filter(RxCleanup.allowed);
            for (let at = 0; at < paths.length; at += 24) {
                await Promise.all(paths.slice(at, at + 24).map(target => fsPromises.rm(target, {recursive: true, force: true}).catch(error => {
                    clean = false;
                    RxCollector.writeLog(`Cleanup: ${path.basename(target)} [error=${error?.message || error}]`);
                })));
            }
            if (clean) freed += item.bytes; else failed.push(item.title);
        }
        RxCollector.writeLog(`Cleanup: removed ${items.map(item => item.id).join(", ")} [bytes=${freed}] [failed=${failed.length}]`);
        return {freed, failed};
    };

    // ---------- окно ----------
    static open = async () => {
        if (RxStarter.isRunning() || launchInProgress) return RxToasts.create(RxCleanup.t("busy"), "sports_esports", RxCleanup.t("busyText"), "warning");
        RxToasts.create(RxCleanup.t("counting"), "cleaning_services", "", 2000);
        const {items, packs} = await RxCleanup.scan();
        const esc = Rx5.esc;
        const largest = packs[0]?.total || 1;
        const $content = $(`<div class="rx-clean">
            ${items.length ? items.map((item, index) => `<label class="rx-dialog-check">
                <span class="material-symbols-outlined">${esc(item.icon)}</span>
                <div><b>${esc(item.title)}</b><span>${esc(item.text)}</span></div>
                <em>${esc(RxCleanup.size(item.bytes))}</em>
                <span class="switch"><input type="checkbox" data-check="${index}"${item.checked ? " checked" : ""}><span class="inner"></span></span>
            </label>`).join("") : `<div class="rx-keys-ok"><span class="material-symbols-outlined">check_circle</span><b>${esc(RxCleanup.t("empty"))}</b></div>`}
            ${packs.length ? `<h3>${esc(RxCleanup.t("packs"))}</h3>${packs.slice(0, 8).map(pack => `<div class="rx-clean-pack">
                <div><b>${esc(pack.name)}</b><em>${esc(RxCleanup.size(pack.total))}</em></div>
                <i><s style="width:${Math.max(1, Math.round(pack.total / largest * 100))}%"></s></i>
                <small>${esc(["mods", "worlds", "copies"].filter(part => pack[part] > 0).map(part => `${RxCleanup.t("parts")[part]} ${RxCleanup.size(pack[part])}`).join(" · "))}</small>
            </div>`).join("")}` : ""}
        </div>`);
        const picked = () => $content.find("[data-check]:checked").map(function () { return items[Number(this.dataset.check)]; }).get();
        const label = () => $(".rx-dialog [data-dialog-button=ok] span:last-child").text(RxCleanup.t("free").replace("{0}", RxCleanup.size(picked().reduce((sum, item) => sum + item.bytes, 0))));
        $content.on("change", "[data-check]", label);
        const dialog = RxDialog.open({icon: "cleaning_services", wide: true, title: RxCleanup.t("title"), text: RxCleanup.t("text"), content: $content,
            buttons: items.length ? [{id: "cancel", text: MESSAGES.dialog.cancel}, {id: "ok", text: "…", primary: true, requiresCheck: true}] : [{id: "cancel", text: MESSAGES.commons.close, primary: true}]});
        label();
        const result = await dialog;
        const chosen = items.filter((_, index) => result.checks[index]);
        if (result.button !== "ok" || !chosen.length) return false;
        const versions = chosen.filter(item => /^(?:home|version)-/.test(item.id));
        if (versions.length && !await RxDialog.confirm({icon: "deployed_code", title: RxCleanup.t("versionsTitle"), text: RxCleanup.t("versionsConfirm"),
            items: versions.map(item => ({icon: "delete", title: item.title, text: RxCleanup.size(item.bytes)})), confirmText: RxCleanup.t("remove"), danger: true})) return false;
        if (RxStarter.isRunning() || launchInProgress) return RxToasts.create(RxCleanup.t("busy"), "sports_esports", RxCleanup.t("busyText"), "warning");
        RxToasts.create(RxCleanup.t("removing"), "cleaning_services", "", 2500);
        const {freed, failed} = await RxCleanup.remove(chosen);
        RxToasts.create(RxCleanup.t("done").replace("{0}", RxCleanup.size(freed)), "check_circle", failed.length ? RxCleanup.t("partly").replace("{0}", failed.join(", ")) : "", failed.length ? "warning" : "success");
        if (versions.length) RxVersionsUI.loadVersions();
        return true;
    };
}
