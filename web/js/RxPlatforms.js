// Вкладка «Платформы» в разделе «Сборки»: модпаки FTB, Technic и CurseForge.
// FTB: файлы сборки с хешами (моды докачиваются при запуске, настройки — сразу). Technic: архив сборки или Solder.
// CurseForge — через ключ API игрока (как в каталоге модов)
class RxPlatforms {
    static FTB = "https://api.modpacks.ch/public";
    static TECHNIC = "https://api.technicpack.net";
    static TECHNIC_POPULAR = ["tekkitmain", "tekkit", "hexxit", "blightfall", "tekkit-legends", "attack-of-the-bteam", "the-1122-pack", "voltz"];
    static state = {provider: "ftb", query: "", generation: 0, items: []};
    static busy = new Set();
    // Список FTB — это 25 запросов: при возврате на вкладку и повторном поиске берём готовый
    static cache = new Map(); // provider:query → {at, items}
    static CACHE_TTL = 5 * 60e3;

    static t = (key, fallback) => MESSAGES.platforms?.[key] || fallback;
    static esc = (value) => RxInstancesUI.escape(value);
    static compact = (number) => RxModrinthCatalog.compact(Number(number) || 0);

    // Пул запросов: не больше limit одновременно
    static mapLimit = async (items, limit, task) => {
        const result = new Array(items.length);
        let next = 0;
        await Promise.all(Array.from({length: Math.min(limit, items.length)}, async () => {
            while (next < items.length) {
                const index = next++;
                try { result[index] = await task(items[index]); } catch (_) { result[index] = null; }
            }
        }));
        return result.filter(Boolean);
    };

    // ---------- FTB ----------
    static ftbSearch = async (query) => {
        const list = query
            ? await RxHttp.json(`${RxPlatforms.FTB}/modpack/search/24?term=${encodeURIComponent(query)}`, {timeout: 20000})
            : await RxHttp.json(`${RxPlatforms.FTB}/modpack/popular/installs/24`, {timeout: 20000});
        const ids = (list?.packs || []).filter(Number.isInteger).slice(0, 24);
        return RxPlatforms.mapLimit(ids, 6, async (id) => {
            const pack = await RxHttp.json(`${RxPlatforms.FTB}/modpack/${id}`, {timeout: 20000});
            if (pack?.status !== "success" || !Array.isArray(pack.versions) || !pack.versions.length) return null;
            const art = (pack.art || []).find(item => item.type === "square") || (pack.art || [])[0];
            const latest = [...pack.versions].sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
            const target = (type) => (latest?.targets || []).find(item => item.type === type);
            return {
                provider: "ftb", id: String(pack.id), name: pack.name, summary: pack.synopsis || "",
                icon: art?.url || "", downloads: pack.installs || 0,
                meta: [target("game")?.version, target("modloader")?.name].filter(Boolean).join(" · "),
                versions: [...pack.versions].sort((a, b) => (b.updated || 0) - (a.updated || 0))
                    .map(version => ({id: String(version.id), name: version.name, type: version.type,
                        text: (version.targets || []).filter(item => item.type !== "runtime").map(item => `${item.name} ${item.version}`).join(" · ")}))
            };
        });
    };

    static ftbInstall = async (item, versionId) => {
        const data = await RxHttp.json(`${RxPlatforms.FTB}/modpack/${encodeURIComponent(item.id)}/${encodeURIComponent(versionId)}`, {timeout: 30000});
        if (data?.status !== "success" || !Array.isArray(data.files)) throw new Error(RxPlatforms.t("badPack", "Платформа вернула неполные данные сборки"));
        const target = (type) => (data.targets || []).find(entry => entry.type === type);
        const game = target("game")?.version;
        const loader = String(target("modloader")?.name || "vanilla").toLowerCase();
        const type = ["forge", "neoforge", "fabric", "quilt"].includes(loader) ? loader : "vanilla";
        if (!game) throw new Error(RxPlatforms.t("badPack", "Платформа вернула неполные данные сборки"));
        const safe = RxPacks.safety();
        const manifestFiles = [];
        const direct = [];
        const skipped = [];
        for (const file of data.files) {
            if (file.serveronly) continue;
            const relative = `${String(file.path || "").replace(/^\.\//, "").replace(/\/+$/, "")}/${file.name}`.replace(/^\//, "");
            let normalized;
            let url = file.url;
            try {
                normalized = safe.safePackPath(relative);
                if (!url && file.curseforge?.project && file.curseforge?.file) {
                    const [ok, body] = await RxCurseForge.request(`/v1/mods/${Number(file.curseforge.project)}/files/${Number(file.curseforge.file)}/download-url`);
                    url = ok && typeof body.data === "string" ? body.data : "";
                }
                if (!url) { skipped.push(file.name); continue; }
                url = safe.safePackUrl(url);
            } catch (_) {
                skipped.push(file.name);
                continue;
            }
            const hashes = /^[a-f0-9]{40}$/i.test(file.sha1 || "") ? {sha1: file.sha1.toLowerCase()} : {};
            const entry = {path: normalized.split(path.sep).join("/"), name: file.name, url, hashes, size: Number(file.size) || 0, displayName: path.parse(file.name).name};
            // Моды и паки — в манифест (проверяются при запуске), настройки — один раз, чтобы правки игрока не затирались
            if (/^(mods|resourcepacks|shaderpacks)\//i.test(entry.path) && Object.keys(hashes).length) manifestFiles.push(entry);
            else direct.push(entry);
        }
        return RxPlatforms.createPack({
            name: `${item.name} ${data.name}`, icon: item.icon,
            baseVersion: {full: `${type}-${game}`, type, number: game, ...(type !== "vanilla" && target("modloader")?.version ? {loaderVersion: safe.safePackVersion(target("modloader").version)} : {})},
            memory: data.specs?.recommended ? {mode: "manual", mb: Math.min(16384, Math.max(2048, Math.round(data.specs.recommended / 256) * 256))} : undefined,
            files: manifestFiles, direct, skipped,
            source: {provider: "ftb", packId: item.id, versionId, versionName: data.name, title: item.name}
        });
    };

    // ---------- Technic ----------
    static technicPack = async (slug) => {
        const pack = await RxHttp.json(`${RxPlatforms.TECHNIC}/modpack/${encodeURIComponent(slug)}?build=999`, {timeout: 20000});
        if (!pack?.name || pack.error) return null;
        return {
            provider: "technic", id: pack.name, name: pack.displayName || pack.name, summary: String(pack.description || "").replace(/<[^>]+>/g, "").slice(0, 300),
            icon: pack.icon?.url || pack.logo?.url || "", downloads: pack.installs || 0,
            meta: [pack.minecraft, pack.version].filter(Boolean).join(" · "),
            minecraft: pack.minecraft, url: pack.url, solder: pack.solder, version: pack.version,
            versions: null
        };
    };

    static technicSearch = async (query) => {
        const slugs = query
            ? ((await RxHttp.json(`${RxPlatforms.TECHNIC}/search?q=${encodeURIComponent(query)}&build=999`, {timeout: 20000}))?.modpacks || []).map(item => item.slug).filter(Boolean).slice(0, 20)
            : RxPlatforms.TECHNIC_POPULAR;
        return RxPlatforms.mapLimit(slugs, 5, RxPlatforms.technicPack);
    };

    static technicVersions = async (item) => {
        if (!item.solder) return [{id: item.version || "latest", name: item.version || RxPlatforms.t("latest", "Последняя"), text: item.minecraft || ""}];
        const info = await RxHttp.json(`${item.solder.replace(/\/?$/, "/")}modpack/${encodeURIComponent(item.id)}`, {timeout: 20000});
        // Сначала рекомендуемая и последняя, затем остальные от новых к старым
        const all = (info?.builds || []).map(String);
        const builds = [...new Set([info?.recommended, info?.latest].filter(build => all.includes(String(build))).map(String).concat(all.slice().reverse()))].slice(0, 30);
        return builds.map(build => ({id: String(build), name: String(build),
            text: build === info.recommended ? RxPlatforms.t("recommended", "Рекомендуемая") : build === info.latest ? RxPlatforms.t("latest", "Последняя") : ""}));
    };

    static technicInstall = async (item, build) => {
        const id = RxInstancesUI.uniqueId(`${item.name} ${build}`);
        const dir = RxInstancesUI.dirFor(id);
        const stage = path.join(GAME_DATA, "cache", "technic", crypto.randomUUID());
        fs.mkdirSync(stage, {recursive: true});
        try {
            const archives = [];
            let minecraft = item.minecraft;
            let forge = "";
            if (item.solder) {
                const data = await RxHttp.json(`${item.solder.replace(/\/?$/, "/")}modpack/${encodeURIComponent(item.id)}/${encodeURIComponent(build)}`, {timeout: 30000});
                if (!Array.isArray(data?.mods)) throw new Error(RxPlatforms.t("badPack", "Платформа вернула неполные данные сборки"));
                minecraft = data.minecraft || minecraft;
                forge = typeof data.forge === "string" ? data.forge : "";
                data.mods.forEach((mod, index) => {
                    const url = RxPacks.safety().safePackUrl(mod.url);
                    archives.push({url, path: path.join(stage, `${String(index).padStart(4, "0")}.zip`), size: Number(mod.filesize) || 0,
                        hashes: /^[a-f0-9]{32}$/i.test(mod.md5 || "") ? {md5: mod.md5.toLowerCase()} : {}, displayName: mod.name || `mod ${index}`,
                        urlPolicy: RxPacks.safety().safePackUrl});
                });
            } else if (item.url) {
                archives.push({url: RxPacks.safety().safePackUrl(item.url), path: path.join(stage, "pack.zip"), displayName: item.name, hashes: {}, urlPolicy: RxPacks.safety().safePackUrl});
            } else {
                throw new Error(RxPlatforms.t("noDownload", "У этой сборки нет файла для скачивания"));
            }
            await RxDownloader.downloadMany(archives, item.name, 4);
            fs.mkdirSync(dir, {recursive: true});
            for (const archive of archives) await RxUtils.unpackArchive(archive.path, dir);
            const loader = await RxPlatforms.technicLoader(dir, forge);
            if (!minecraft) throw new Error(RxPlatforms.t("badPack", "Платформа вернула неполные данные сборки"));
            const type = loader.type;
            RxPacks.writeModpackManifest(id, {
                id, uuid: crypto.randomUUID(), created: Date.now(), displayName: `${item.name} ${build}`.slice(0, 64),
                baseVersion: {full: `${type}-${minecraft}`, type, number: minecraft, ...(loader.version ? {loaderVersion: loader.version} : {})},
                files: [], icon: item.icon || false,
                source: {provider: "technic", slug: item.id, build, title: item.name}
            });
            await RxModScan.reviewInstalled(path.join(dir, "mods"), item.name);
            return id;
        } catch (error) {
            await fsPromises.rm(dir, {recursive: true, force: true}).catch(() => {});
            throw error;
        } finally {
            await fsPromises.rm(stage, {recursive: true, force: true}).catch(() => {});
        }
    };

    // Загрузчик Technic-сборки: bin/version.json или version.json внутри bin/modpack.jar (Forge universal)
    static technicLoader = async (dir, forgeHint = "") => {
        let profile = null;
        try { profile = JSON.parse(fs.readFileSync(path.join(dir, "bin", "version.json"), "utf8")); } catch (_) {}
        if (!profile && fs.existsSync(path.join(dir, "bin", "modpack.jar"))) {
            try {
                const entries = await RxModMeta.readEntries(path.join(dir, "bin", "modpack.jar"), name => name === "version.json");
                if (entries["version.json"]) profile = JSON.parse(Buffer.from(entries["version.json"]).toString("utf8"));
            } catch (_) {}
        }
        const libraries = (profile?.libraries || []).map(library => String(library.name || ""));
        const find = (prefix) => libraries.find(name => name.startsWith(prefix));
        const clean = (value) => { try { return RxPacks.safety().safePackVersion(value); } catch (_) { return ""; } };
        const neo = find("net.neoforged:neoforge:");
        if (neo) return {type: "neoforge", version: clean(neo.split(":")[2])};
        const fabric = find("net.fabricmc:fabric-loader:");
        if (fabric) return {type: "fabric", version: clean(fabric.split(":")[2])};
        const forge = find("net.minecraftforge:forge:") || find("net.minecraftforge:minecraftforge:");
        if (forge) {
            const value = forge.split(":")[2] || "";
            return {type: "forge", version: clean(value.includes("-") ? value.split("-").slice(1).join("-") : value)};
        }
        if (forgeHint) return {type: "forge", version: clean(forgeHint)};
        return {type: fs.existsSync(path.join(dir, "mods")) ? "forge" : "vanilla", version: ""};
    };

    // ---------- CurseForge ----------
    static curseforgeSearch = async (query) => {
        const [ok, body] = await RxCurseForge.request("/v1/mods/search", {gameId: CURSEFORGE_GAME_ID, classId: CURSEFORGE_CLASS_IDS.modpacks,
            searchFilter: query, sortField: query ? 2 : 6, sortOrder: "desc", pageSize: 24});
        if (!ok) throw new Error(body?.error || "CurseForge");
        return (body.data || []).map(project => ({
            provider: "curseforge", id: String(project.id), name: project.name, summary: project.summary || "",
            icon: project.logo?.thumbnailUrl || "", downloads: project.downloadCount || 0,
            meta: [project.latestFilesIndexes?.[0]?.gameVersion].filter(Boolean).join(" · "),
            project, versions: null
        }));
    };

    static curseforgeVersions = async (item) => {
        const [ok, body] = await RxCurseForge.request(`/v1/mods/${Number(item.id)}/files`, {pageSize: 30});
        if (!ok) throw new Error(body?.error || "CurseForge");
        return (body.data || []).filter(file => file.isAvailable !== false && !file.isServerPack).map(file => ({
            id: String(file.id), name: file.displayName || file.fileName, text: (file.gameVersions || []).slice(0, 4).join(" · "), file
        }));
    };

    static curseforgeInstall = async (item, fileId, version) => {
        const file = version?.file;
        if (!file) throw new Error(RxPlatforms.t("badPack", "Платформа вернула неполные данные сборки"));
        const archive = await RxCurseForge.downloadFileData(file, "modpacks", "default");
        try {
            return await RxCurseForge.importModpack(archive, item.project, file) || null;
        } finally {
            try { fs.unlinkSync(archive); } catch (_) {}
        }
    };

    // ---------- общая часть ----------
    // Сборка из списка файлов: настройки и прочее качаем сразу, моды — по манифесту (их проверит и докачает запуск)
    static createPack = async ({name, icon, baseVersion, memory, files, direct, skipped, source}) => {
        // Проверяем, что моды и настройки вообще можно скачать, до того как сборка появится в списке
        const settings = (await RxCurseForge.withSources([...direct, ...files])).slice(0, direct.length);
        const id = RxInstancesUI.uniqueId(name);
        const dir = RxInstancesUI.dirFor(id);
        fs.mkdirSync(path.join(dir, "mods"), {recursive: true});
        try {
            if (settings.length) {
                await RxDownloader.downloadMany(settings.map(entry => ({url: entry.url, urls: entry.urls, path: path.join(dir, ...entry.path.split("/")), hashes: entry.hashes,
                    size: entry.size, displayName: entry.displayName, urlPolicy: RxPacks.safety().safePackUrl})), name, 6);
            }
            RxPacks.writeModpackManifest(id, {id, uuid: crypto.randomUUID(), created: Date.now(), displayName: name.slice(0, 64), baseVersion,
                files, icon: icon || false, ...(memory ? {memory} : {}), source});
            if (skipped.length) RxCollector.writeLog(`Platforms: Skipped ${skipped.length} file(s) without download URL [${skipped.slice(0, 20).join(", ")}]`);
            return id;
        } catch (error) {
            await fsPromises.rm(dir, {recursive: true, force: true}).catch(() => {});
            throw error;
        }
    };

    static search = async () => {
        const state = RxPlatforms.state;
        const generation = ++state.generation;
        const $root = $("#modal-instances [data-inst-view='platforms']");
        const needKey = state.provider === "curseforge" && !(await ipcRenderer.invoke("curseforge-key-status"))?.configured;
        $root.find("[data-platforms-key]").prop("hidden", !needKey);
        if (needKey) {
            state.items = [];
            $root.find("[data-platforms-grid]").empty();
            return RxPlatforms.status("key", RxPlatforms.t("keyTitle", "Нужен ключ CurseForge API"), RxPlatforms.t("keyText", "Бесплатный ключ выдаёт console.curseforge.com — вставьте его ниже, он хранится зашифрованным только на этом компьютере."));
        }
        const cacheKey = `${state.provider}:${state.query.toLowerCase()}`, cached = RxPlatforms.cache.get(cacheKey);
        if (cached && Date.now() - cached.at < RxPlatforms.CACHE_TTL) {
            state.items = cached.items;
            return RxPlatforms.render();
        }
        RxPlatforms.status("progress_activity", RxPlatforms.t("loading", "Загружаем сборки…"));
        $root.find("[data-platforms-grid]").empty();
        try {
            const finder = {ftb: RxPlatforms.ftbSearch, technic: RxPlatforms.technicSearch, curseforge: RxPlatforms.curseforgeSearch}[state.provider];
            const items = await finder(state.query);
            if (items.length) {
                if (RxPlatforms.cache.size >= 30) RxPlatforms.cache.delete(RxPlatforms.cache.keys().next().value);
                RxPlatforms.cache.set(cacheKey, {at: Date.now(), items});
            }
            if (generation !== state.generation) return;
            state.items = items;
            RxPlatforms.render();
        } catch (error) {
            if (generation !== state.generation) return;
            RxCollector.writeLog(`Platforms: Search failed [provider=${state.provider}] [error=${error}]`);
            RxPlatforms.status("wifi_off", RxPlatforms.t("failed", "Не удалось загрузить список"), error.message);
        }
    };

    static status = (icon, title = "", text = "") => {
        const $status = $("#modal-instances [data-platforms-status]");
        $status.prop("hidden", !title);
        $status.html(title ? `<span class="material-symbols-outlined${icon === "progress_activity" ? " spin" : ""}">${RxPlatforms.esc(icon === "key" ? "key" : icon)}</span>
            <b>${RxPlatforms.esc(title)}</b>${text ? `<span>${RxPlatforms.esc(text)}</span>` : ""}` : "");
    };

    static render = () => {
        const esc = RxPlatforms.esc;
        const items = RxPlatforms.state.items;
        if (!items.length) {
            $("#modal-instances [data-platforms-grid]").empty();
            return RxPlatforms.status("search_off", RxPlatforms.t("nothing", "Ничего не нашли"));
        }
        RxPlatforms.status("");
        $("#modal-instances [data-platforms-grid]").html(items.map((item, index) => {
            const busy = RxPlatforms.busy.has(`${item.provider}:${item.id}`);
            return `<article class="plat-card" data-platform-index="${index}">
                <div class="inst-top">
                    <img class="inst-icon" src="${esc(item.icon || "assets/modIcon.webp")}" alt="" loading="lazy"/>
                    <div class="inst-copy">
                        <strong title="${esc(item.name)}">${esc(item.name)}</strong>
                        <span>${esc([item.meta, `${RxPlatforms.compact(item.downloads)} ${RxPlatforms.t("installs", "установок")}`].filter(Boolean).join(" · "))}</span>
                    </div>
                </div>
                <p class="plat-summary">${esc(item.summary)}</p>
                <div class="inst-actions">
                    <button class="inst-play" data-platform-install${busy ? " disabled" : ""}><span class="material-symbols-outlined${busy ? " spin" : ""}">${busy ? "progress_activity" : "download"}</span><span>${esc(busy ? RxPlatforms.t("installing", "Устанавливаем…") : RxPlatforms.t("install", "Установить"))}</span></button>
                </div>
            </article>`;
        }).join(""));
    };

    static install = async (index) => {
        const item = RxPlatforms.state.items[index];
        if (!item) return;
        const key = `${item.provider}:${item.id}`;
        if (RxPlatforms.busy.has(key)) return;
        let versions = item.versions;
        try {
            if (!versions) versions = item.provider === "technic" ? await RxPlatforms.technicVersions(item) : await RxPlatforms.curseforgeVersions(item);
        } catch (error) {
            return RxToasts.create(RxPlatforms.t("failed", "Не удалось загрузить список"), "error", error.message, "error");
        }
        if (!versions?.length) return RxToasts.create(RxPlatforms.t("noDownload", "У этой сборки нет файла для скачивания"), "warning");
        const versionId = versions.length === 1 ? versions[0].id : await RxDialog.choose({
            icon: "deployed_code", title: RxPlatforms.t("chooseVersion", "Какую версию установить?"), text: item.name,
            choices: versions.slice(0, 25).map((version, i) => ({value: version.id, icon: i === 0 ? "new_releases" : "history", title: version.name, text: version.text || ""}))
        });
        // Пока открывали список версий, эту же сборку могли запустить второй раз
        if (!versionId || RxPlatforms.busy.has(key)) return;
        const redraw = () => { if (RxPlatforms.state.items.includes(item)) RxPlatforms.render(); };
        RxPlatforms.busy.add(key);
        redraw();
        try {
            const version = versions.find(entry => entry.id === versionId);
            const id = item.provider === "ftb" ? await RxPlatforms.ftbInstall(item, versionId)
                : item.provider === "technic" ? await RxPlatforms.technicInstall(item, versionId)
                    : await RxPlatforms.curseforgeInstall(item, versionId, version);
            if (!id) throw new Error(MESSAGES.packs.importFailed);
            RxVersionsManager.setActiveVersion(`pack-${id}`);
            await RxVersionsUI.loadVersions();
            const ready = await RxPacks.verifyAndInstall(id);
            RxToasts.create(ready ? RxPlatforms.t("ready", "Сборка установлена") : RxPlatforms.t("partly", "Сборка установлена, часть файлов докачается при запуске"),
                ready ? "task_alt" : "warning", RxPacks.getModpackManifest(id)?.displayName || item.name, {
                    type: ready ? "success" : "warning", duration: 9000,
                    action: {label: MESSAGES.flyout.play, onClick: () => RxModals.switchModal("content").then(() => RxFlyout.startSelectedVersion())}
                });
            RxCollector.writeLog(`Platforms: Installed [provider=${item.provider}] [pack=${item.id}] [version=${versionId}] [id=${id}]`);
        } catch (error) {
            RxCollector.writeLog(`Platforms: Install failed [provider=${item.provider}] [pack=${item.id}] [error=${error?.stack || error}]`);
            if (error?.code === "curseforge_key") RxCurseForge.askKey(error.count);
            else RxToasts.create(RxPlatforms.t("installFailed", "Не удалось установить сборку"), "error", error.message, "error");
        } finally {
            RxPlatforms.busy.delete(key);
            await RxFlyout.changeMode("idle").catch(() => {});
            RxFlyout.setUIStartMode(false);
            redraw();
        }
    };

    static setProvider = (provider) => {
        RxPlatforms.state.provider = provider;
        $("#modal-instances [data-platform-provider]").removeClass("active").filter(`[data-platform-provider="${provider}"]`).addClass("active");
        RxPlatforms.search();
    };

    static saveKey = async () => {
        const $input = $("#modal-instances [data-platforms-key-input]");
        const result = await ipcRenderer.invoke("set-curseforge-api-key", String($input.val() || "").trim());
        if (!result?.success) return RxToasts.create(MESSAGES.packs.curseforge.invalidKey, "key_off", result?.error || "", "error");
        $input.val("");
        RxToasts.create(RxPlatforms.t("keySaved", "Ключ CurseForge сохранён"), "key", "", "success");
        RxPlatforms.search();
    };

    static init = () => {
        const $modal = $("#modal-instances");
        let timer = null;
        $modal.on("click", "[data-platform-provider]", function () { RxPlatforms.setProvider($(this).attr("data-platform-provider")); });
        $modal.on("input", "[data-platforms-search]", function () {
            clearTimeout(timer);
            RxPlatforms.state.query = String(this.value || "").trim();
            timer = setTimeout(() => RxPlatforms.search(), 400);
        });
        $modal.on("click", "[data-platform-install]", function () { RxPlatforms.install(Number($(this).closest("[data-platform-index]").attr("data-platform-index"))); });
        $modal.on("click", "[data-platforms-key-save]", () => RxPlatforms.saveKey());
        $modal.on("click", "[data-platforms-key-link]", () => openExternal("https://console.curseforge.com/"));
    };
}

$(RxPlatforms.init);
