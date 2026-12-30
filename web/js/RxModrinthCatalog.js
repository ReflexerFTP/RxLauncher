// Каталог Modrinth внутри менеджера модов: поиск под выбранную версию, установка с зависимостями, обновления
class RxModrinthCatalog {
    static API = "https://api.modrinth.com/v2";
    static PAGE = 20;
    static LOADERS = ["fabric", "forge", "neoforge", "quilt"];

    static state = {query: "", sort: "relevance", category: "", offset: 0, total: 0, generation: 0, loading: false};
    static installed = new Map(); // projectId → {file, versionId, sha1}
    static installedKey = "";
    static installedGeneration = 0;
    static installedPath = "";
    static installedPending = null; // {key, promise} — одну и ту же папку не хешируем дважды одновременно
    static fileHashes = new Map(); // файл → {stamp, hash}: после установки одного мода остальные не перечитываются
    static shown = new Map(); // projectId → был ли установлен, когда рисовалась карточка
    static installing = new Set();
    static updates = [];

    // ---------- запросы ----------
    static call = (method, apiPath, body = null) => RxHttp.json(`${RxModrinthCatalog.API}${apiPath}`, {method, body, timeout: 20000});

    // Загрузчик и версия игры для выбранной версии/сборки
    static target = () => {
        const base = typeof RxModMeta !== "undefined" ? RxModMeta.getTarget() : null;
        if (!base) return null;
        let loader = base.loader;
        let game = base.mcText;
        if (loader === "custom" && typeof RxCustomVersions !== "undefined") {
            const name = RxVersionsManager.parseVersionID(RxVersionsManager.getActiveVersion()).name;
            const info = RxCustomVersions.getInfo(name);
            game = info?.baseVersion || game;
            loader = /neoforge/i.test(name) ? "neoforge" : /fabric/i.test(name) ? "fabric" : /quilt/i.test(name) ? "quilt" : /forge/i.test(name) ? "forge" : "";
        }
        const match = String(game || "").match(/\d+\.\d+(?:\.\d+)?/);
        return {loader: RxModrinthCatalog.LOADERS.includes(loader) ? loader : "", game: match ? match[0] : ""};
    };

    // Quilt запускает и Fabric-моды
    static loadersFor = (loader) => loader === "quilt" ? ["quilt", "fabric"] : [loader];

    // ---------- что уже установлено (по SHA-1 файлов) ----------
    static sha1 = (file) => RxHttp.hashFile(file, "sha1");

    static jarFiles = (modsPath) => {
        try {
            return fs.readdirSync(modsPath).filter(RxModsManager.isJarFileName).map(name => path.join(modsPath, name));
        } catch (_) {
            return [];
        }
    };

    static loadInstalled = async (force = false) => {
        const context = RxModsManager.getContext();
        if (!context) return RxModrinthCatalog.installed;
        // Другая версия или сборка: её моды — не моды прошлой
        if (RxModrinthCatalog.installedPath !== context.modsPath) {
            RxModrinthCatalog.installedPath = context.modsPath;
            RxModrinthCatalog.installed = new Map();
            RxModrinthCatalog.installedKey = "";
        }
        const entries = (await fsPromises.rxList(context.modsPath, {limit: 200000}).catch(() => []))
            .filter(entry => entry.kind !== "dir" && RxModsManager.isJarFileName(entry.name));
        const files = entries.map(entry => path.join(context.modsPath, entry.name));
        const key = context.modsPath + "|" + entries.map(entry => `${entry.name}:${entry.size}:${entry.mtimeMs}`).join(",");
        if (!force && key === RxModrinthCatalog.installedKey) return RxModrinthCatalog.installed;
        if (RxModrinthCatalog.installedPending?.key === key) return RxModrinthCatalog.installedPending.promise;
        const stamps = entries.map(entry => `${entry.size}:${entry.mtimeMs}`);
        const promise = RxModrinthCatalog.identifyInstalled(context, key, files, stamps);
        RxModrinthCatalog.installedPending = {key, promise};
        try {
            return await promise;
        } finally {
            if (RxModrinthCatalog.installedPending?.promise === promise) RxModrinthCatalog.installedPending = null;
        }
    };

    static identifyInstalled = async (context, key, files, stamps) => {
        const generation = ++RxModrinthCatalog.installedGeneration;
        const results = new Array(files.length);
        let next = 0;
        const worker = async () => {
            while (next < files.length) {
                const index = next++;
                const known = RxModrinthCatalog.fileHashes.get(files[index]);
                results[index] = known?.stamp === stamps[index] ? known.hash : await RxModrinthCatalog.sha1(files[index]);
                if (results[index]) RxModrinthCatalog.fileHashes.set(files[index], {stamp: stamps[index], hash: results[index]});
            }
        };
        await Promise.all(Array.from({length: Math.min(4, files.length)}, worker));
        const hashes = {};
        results.forEach((hash, index) => { if (hash) hashes[hash] = files[index]; });
        const installed = new Map();
        let failed = false;
        if (Object.keys(hashes).length) {
            try {
                const versions = await RxModrinthCatalog.call("POST", "/version_files", {hashes: Object.keys(hashes), algorithm: "sha1"});
                Object.entries(versions || {}).forEach(([hash, version]) => {
                    installed.set(version.project_id, {file: hashes[hash], versionId: version.id, versionNumber: version.version_number, sha1: hash, projectId: version.project_id});
                });
            } catch (error) {
                failed = true;
                RxCollector.writeLog(`Modrinth: Could not identify installed mods [error=${error}]`);
            }
        }
        if (generation === RxModrinthCatalog.installedGeneration && RxModsManager.getContext()?.modsPath === context.modsPath) {
            // Нет ответа от Modrinth — прежний список остаётся, а следующая попытка спросит снова
            if (failed) RxModrinthCatalog.installedKey = "";
            else {
                RxModrinthCatalog.installed = installed;
                RxModrinthCatalog.installedKey = key;
            }
        }
        return installed;
    };

    // ---------- поиск ----------
    static search = async (append = false) => {
        const $view = $("#modal-mods [data-view='catalog']");
        const target = RxModrinthCatalog.target();
        $view.find("[data-catalog-target]").text(target?.loader
            ? `${RxVersionsUI.TYPE_LABELS[target.loader] || target.loader} · ${target.game}`
            : "");
        const state = RxModrinthCatalog.state;
        if (!target?.loader || !target.game) {
            state.generation++;
            state.loading = false;
            state.offset = state.total = 0;
            $view.find("[data-catalog-list]").empty();
            $view.find("[data-catalog-more]").prop("hidden", true);
            return RxModrinthCatalog.setStatus("block", MESSAGES.mods.catalogNoLoader, MESSAGES.mods.catalogNoLoaderText);
        }

        if (append && (state.loading || state.failed || state.offset >= state.total)) return;
        if (!append) {
            state.offset = 0;
            state.failed = false;
            RxModrinthCatalog.hits.clear();
            $view.find("[data-favorites-view]").remove();
            $view.find("[data-catalog-categories]").prepend(RxFavorites.chipHtml("mod", state.favorites));
        }
        const generation = ++state.generation;
        if (state.favorites) return RxModrinthCatalog.showFavorites(generation, target);
        state.loading = true;
        // «Загружаем ещё» виден только во время догрузки: его спиннер перерисовывает окно каждый кадр
        $view.find("[data-catalog-more]").prop("hidden", !append);
        if (!append) RxModrinthCatalog.setStatus("progress_activity", MESSAGES.mods.catalogLoading, "");

        const facets = [["project_type:mod"], RxModrinthCatalog.loadersFor(target.loader).map(loader => `categories:${loader}`), [`versions:${target.game}`]];
        if (state.category) facets.push([`categories:${state.category}`]);
        const query = new URLSearchParams({
            query: state.query,
            facets: JSON.stringify(facets),
            index: state.sort,
            limit: String(RxModrinthCatalog.PAGE),
            offset: String(state.offset)
        });

        try {
            // Результаты показываем сразу: сверка установленных модов по хешам на большой сборке занимает секунды
            const installedReady = Promise.resolve(RxModrinthCatalog.loadInstalled()).catch(() => {});
            const result = await RxModrinthCatalog.call("GET", `/search?${query}`);
            if (generation !== state.generation) return;
            const hits = result.hits || [];
            state.offset += hits.length;
            state.total = hits.length ? result.total_hits || 0 : state.offset;
            if (!append) RxModrinthCatalog.shown.clear();
            hits.forEach(hit => {
                RxModrinthCatalog.hits.set(hit.project_id, hit);
                RxModrinthCatalog.shown.set(hit.project_id, RxModrinthCatalog.installed.has(hit.project_id));
            });
            const html = hits.map(RxModrinthCatalog.cardHtml).join("");
            installedReady.then(() => { if (generation === state.generation) RxModrinthCatalog.refreshInstalled(); });
            const $list = $view.find("[data-catalog-list]");
            append ? $list.append(html) : $list.html(html);
            if (!append) $view.find("[data-catalog-scroll]").scrollTop(0);
            if (state.total === 0) RxModrinthCatalog.setStatus("search_off", MESSAGES.mods.catalogEmpty, MESSAGES.mods.catalogEmptyText);
            else RxModrinthCatalog.setStatus(null);
            $view.find("[data-catalog-more]").prop("hidden", true);
        } catch (error) {
            if (generation !== state.generation) return;
            RxCollector.writeLog(`Modrinth: Search failed [error=${error}]`);
            state.failed = true; // не повторяем догрузку при каждой прокрутке
            RxModrinthCatalog.setStatus("wifi_off", MESSAGES.mods.catalogOffline, MESSAGES.mods.catalogOfflineText);
            $view.find("[data-catalog-more]").prop("hidden", true);
        } finally {
            if (generation === state.generation) {
                state.loading = false;
                // Карточек мало и прокрутки ещё нет (большое окно) — догружаем сразу
                RxModrinthCatalog.loadMoreIfNeeded();
            }
        }
    };

    static hits = new Map();
    static showFavorites = (generation, target) => {
        const state = RxModrinthCatalog.state, $view = $("#modal-mods [data-view='catalog']");
        const draw = () => {
            const items = RxFavorites.list("mod", state);
            const hits = items.map(item => ({...RxFavorites.toHit(item), misfit: !RxFavorites.fits(item, target, RxModrinthCatalog.loadersFor(target.loader))}));
            state.loading = false;
            state.offset = state.total = hits.length;
            RxModrinthCatalog.shown.clear();
            hits.forEach(hit => {
                RxModrinthCatalog.hits.set(hit.project_id, hit);
                RxModrinthCatalog.shown.set(hit.project_id, RxModrinthCatalog.installed.has(hit.project_id));
            });
            $view.find("[data-catalog-more]").prop("hidden", true);
            $view.find("[data-catalog-list]").html(hits.map(RxModrinthCatalog.cardHtml).join(""));
            if (hits.length) RxModrinthCatalog.setStatus(null);
            else if (RxFavorites.count("mod")) RxModrinthCatalog.setStatus("search_off", MESSAGES.mods.catalogEmpty, MESSAGES.mods.catalogEmptyText);
            else RxModrinthCatalog.setStatus("bookmark", MESSAGES.favorites.empty, MESSAGES.favorites.emptyText);
        };
        draw();
        $view.find("[data-catalog-scroll]").scrollTop(0);
        RxModrinthCatalog.loadInstalled().then(() => { if (generation === state.generation) RxModrinthCatalog.refreshInstalled(); }).catch(() => {});
        RxFavorites.refresh("mod").then(changed => { if (changed && generation === state.generation) draw(); })
            .catch(error => RxCollector.writeLog(`Favorites: Not refreshed [error=${error?.message || error}]`));
    };

    // Бесконечная прокрутка: до конца списка осталось меньше ~1.5 экрана — грузим следующую страницу
    static loadMoreIfNeeded = () => {
        const scroll = document.querySelector("#modal-mods [data-catalog-scroll]");
        const state = RxModrinthCatalog.state;
        if (!scroll || state.loading || state.failed || state.offset === 0 || state.offset >= state.total) return;
        if (scroll.closest("[hidden]") || !scroll.clientHeight) return;
        if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < scroll.clientHeight * 1.5) RxModrinthCatalog.search(true);
    };

    static setStatus = (icon, title = "", text = "") => {
        const $status = $("#modal-mods [data-catalog-status]");
        $status.prop("hidden", !icon).toggleClass("spinning", icon === "progress_activity");
        $status.find(".material-symbols-outlined").text(icon || "");
        $status.find("strong").text(title);
        $status.find("span:last-child").text(text);
    };

    static escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);

    // Создание форматтера дорогое, а чисел на экране десятки — держим по одному на язык
    static LOCALES = {en: "en-US", pl: "pl-PL"};
    static formatters = new Map();
    static compact = (number) => {
        const language = RxTranslator.getCurrentLanguage();
        if (!RxModrinthCatalog.formatters.has(language)) {
            RxModrinthCatalog.formatters.set(language, new Intl.NumberFormat(RxModrinthCatalog.LOCALES[language] || "ru-RU", {notation: "compact", maximumFractionDigits: 1}));
        }
        return RxModrinthCatalog.formatters.get(language).format(number || 0);
    };

    static buttonHtml = (projectId) => {
        const esc = RxModrinthCatalog.escape;
        if (RxModrinthCatalog.installing.has(projectId)) return `<button data-catalog-install="${esc(projectId)}" disabled><span class="material-symbols-outlined spin">progress_activity</span><span>${esc(MESSAGES.mods.catalogInstalling)}</span></button>`;
        if (RxModrinthCatalog.installed.has(projectId)) return `<button class="transparent mc-installed" disabled><span class="material-symbols-outlined">check</span><span>${esc(MESSAGES.mods.catalogInstalled)}</span></button>`;
        return `<button data-catalog-install="${esc(projectId)}"><span class="material-symbols-outlined">download</span><span>${esc(MESSAGES.mods.catalogInstall)}</span></button>`;
    };

    static cardHtml = (hit) => {
        const esc = RxModrinthCatalog.escape;
        const icon = hit.icon_url
            ? `<img src="${esc(hit.icon_url)}" alt="" loading="lazy"/>`
            : `<span class="material-symbols-outlined">extension</span>`;
        return `<article class="mc-card" data-project="${esc(hit.project_id)}">
            <div class="mc-icon">${icon}</div>
            <div class="mc-copy">
                <div class="mc-title-row"><strong>${esc(hit.title)}</strong><span>${esc(MESSAGES.mods.catalogBy.replace("{0}", hit.author || "—"))}</span>${hit.misfit ? `<span class="cat-badge misfit">${esc(MESSAGES.favorites.misfit.replace("{0}", RxModrinthCatalog.target()?.game || ""))}</span>` : ""}</div>
                <p>${esc(hit.description)}</p>
                <div class="mc-meta">
                    <span><span class="material-symbols-outlined">download</span>${RxModrinthCatalog.compact(hit.downloads)}</span>
                    <span><span class="material-symbols-outlined">favorite</span>${RxModrinthCatalog.compact(hit.follows)}</span>
                    <span><span class="material-symbols-outlined">update</span>${esc(RxModsManager.formatDate(Date.parse(hit.date_modified) || Date.now()))}</span>
                </div>
            </div>
            <div class="mc-actions">
                ${RxModrinthCatalog.buttonHtml(hit.project_id)}
                ${RxFavorites.buttonHtml(hit.project_id)}
                <button class="transparent mc-open" data-catalog-open="${esc(hit.slug || hit.project_id)}" title="Modrinth"><span class="material-symbols-outlined">open_in_new</span></button>
            </div>
        </article>`;
    };

    // ---------- установка ----------
    static pickVersion = async (projectId, target) => {
        const params = new URLSearchParams({
            loaders: JSON.stringify(RxModrinthCatalog.loadersFor(target.loader)),
            game_versions: JSON.stringify([target.game])
        });
        const versions = await RxModrinthCatalog.call("GET", `/project/${encodeURIComponent(projectId)}/version?${params}`);
        if (!Array.isArray(versions) || versions.length === 0) return null;
        return versions.find(version => version.version_type === "release") || versions[0];
    };

    static primaryFile = (version) => (version.files || []).find(file => file.primary) || (version.files || [])[0];

    // Файл проверяется по хешу из Modrinth и на стилеры во временной папке, и только потом ложится в моды.
    // Если точно такой же SHA-1 уже есть в локальном RxModStore — привязываем жёсткой ссылкой без повторной закачки
    static download = async (file, modsPath) => {
        const fileName = path.basename(String(file.filename || ""));
        if (!/\.jar$/i.test(fileName)) throw new Error("Not a jar file");
        const target = path.join(modsPath, fileName);
        const sha1 = String(file.hashes?.sha1 || "").toLowerCase();
        if (sha1 && typeof RxModStore !== "undefined") {
            const cached = RxModStore.entryPath(sha1, ".jar");
            if (cached && fs.existsSync(cached)) {
                const ok = await RxModStore.placeFromCache(sha1, target, ".jar");
                if (ok) {
                    if (!(await RxModScan.checkBeforeInstall([target])).length) {
                        await fsPromises.unlink(target).catch(() => {});
                        throw new Error("blockedByScan");
                    }
                    return fileName;
                }
            }
        }
        const stage = path.join(GAME_DATA, "cache", "mod-stage", crypto.randomUUID());
        const staged = path.join(stage, fileName);
        try {
            await RxHttp.download(file.url, staged, {hashes: file.hashes});
            if (!(await RxModScan.checkBeforeInstall([staged])).length) throw new Error("blockedByScan");
            if (typeof RxModStore !== "undefined") {
                await RxModStore.storeAndPlace(staged, target, sha1);
            } else {
                try { fs.renameSync(staged, target); } catch (_) { fs.copyFileSync(staged, target); }
            }
        } finally {
            await fsPromises.rm(stage, {recursive: true, force: true}).catch(() => {});
        }
        return fileName;
    };

    // Нужный мод стоит, но выключен — включаем: иначе игра скажет, что его нет
    static enableInstalled = async (item) => {
        const suffix = /\.(?:disabled|dis)$/i.exec(item?.file || "");
        if (!suffix) return [];
        const file = item.file.slice(0, -suffix[0].length);
        if (fs.existsSync(file) || !fs.existsSync(item.file)) return [];
        await fsPromises.rename(item.file, file);
        item.file = file;
        return [path.basename(file)];
    };

    // Мод + обязательные зависимости (рекурсивно), без повторов и уже установленного.
    // installed — моды именно той папки, куда ставим: пока идёт загрузка, игрок может выбрать другую версию
    static installProject = async (projectId, target, modsPath, visited = new Set(), {installed = RxModrinthCatalog.installed, enable = true} = {}) => {
        if (visited.has(projectId)) return [];
        if (installed.has(projectId)) return enable ? RxModrinthCatalog.enableInstalled(installed.get(projectId)) : [];
        visited.add(projectId);
        const version = await RxModrinthCatalog.pickVersion(projectId, target);
        if (!version) {
            if (visited.size === 1) throw new Error("noVersion");
            return [];
        }
        const files = [];
        for (const dependency of (version.dependencies || []).filter(dep => dep.dependency_type === "required")) {
            const depProject = dependency.project_id || (dependency.version_id
                ? (await RxModrinthCatalog.call("GET", `/version/${encodeURIComponent(dependency.version_id)}`)).project_id
                : null);
            if (depProject) files.push(...await RxModrinthCatalog.installProject(depProject, target, modsPath, visited, {installed, enable}));
        }
        const file = RxModrinthCatalog.primaryFile(version);
        if (file) {
            files.push(await RxModrinthCatalog.download(file, modsPath));
            installed.set(projectId, {file: path.join(modsPath, file.filename), versionId: version.id, sha1: file.hashes?.sha1, projectId});
        }
        return files;
    };

    // Проект по id/slug, а если такого нет — лучший результат поиска под загрузчик и версию игры
    static findProject = async (nameOrId, target) => {
        const key = String(nameOrId || "").trim();
        if (!key) return null;
        const slug = key.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "");
        try {
            const project = await RxModrinthCatalog.call("GET", `/project/${encodeURIComponent(slug)}`);
            if (project?.project_type === "mod") return project.id;
        } catch (_) {}
        const facets = [["project_type:mod"], RxModrinthCatalog.loadersFor(target.loader).map(loader => `categories:${loader}`), [`versions:${target.game}`]];
        const result = await RxModrinthCatalog.call("GET", `/search?${new URLSearchParams({query: key, facets: JSON.stringify(facets), limit: "1"})}`);
        return result?.hits?.[0]?.project_id || null;
    };

    // Поставить мод по названию вместе с зависимостями (кнопка в окне разбора вылета и предзапускной проверки)
    static installByName = async (nameOrId, modsPath, targetOverride = null) => {
        const target = targetOverride && targetOverride.loader && targetOverride.game ? targetOverride : RxModrinthCatalog.target();
        if (!target?.loader || !target.game) throw new Error("noLoader");
        const query = typeof RxLaunchCheck !== "undefined" && typeof RxLaunchCheck.resolveDepSlug === "function"
            ? RxLaunchCheck.resolveDepSlug(nameOrId)
            : nameOrId;
        const projectId = await RxModrinthCatalog.findProject(query, target);
        if (!projectId) throw new Error("notFound");
        await RxModrinthCatalog.loadInstalled(true);
        RxModsManager.ensureDirectory(modsPath);
        const files = await RxModrinthCatalog.installProject(projectId, target, modsPath);
        RxModrinthCatalog.installedKey = "";
        RxCollector.writeLog(`Modrinth: Installed by name [query=${query}] [project=${projectId}] [files=${files.join(", ")}]`);
        return files;
    };

    static install = async (projectId) => {
        const context = RxModsManager.getContext();
        const target = RxModrinthCatalog.target();
        if (!context || !target?.loader || RxModrinthCatalog.installing.has(projectId)) return;
        RxModsManager.ensureDirectory(context.modsPath);
        RxModrinthCatalog.installing.add(projectId);
        RxModrinthCatalog.refreshCard(projectId);
        try {
            const installed = await RxModrinthCatalog.loadInstalled();
            if (RxModsManager.getContext()?.modsPath !== context.modsPath) return;
            const files = await RxModrinthCatalog.installProject(projectId, target, context.modsPath, new Set(), {installed});
            if (!files.length) return RxToasts.create(MESSAGES.mods.catalogInstalled, "check_circle");
            const [main, ...deps] = files.reverse();
            RxToasts.create(MESSAGES.mods.catalogDone, "download_done",
                deps.length ? `${main} + ${MESSAGES.mods.catalogDeps.replace("{0}", deps.length)}` : main, "success");
            RxCollector.writeLog(`Modrinth: Installed [project=${projectId}] [files=${files.join(", ")}]`);
            RxModrinthCatalog.installedKey = "";
        } catch (error) {
            RxCollector.writeLog(`Modrinth: Install failed [project=${projectId}] [error=${error}]`);
            if (error?.message === "blockedByScan") RxToasts.create(MESSAGES.modScan.installBlocked, "gpp_bad", "", "error");
            else RxToasts.create(error?.message === "noVersion" ? MESSAGES.mods.catalogNoVersion : MESSAGES.mods.catalogFailed, "error", "", "error");
        } finally {
            RxModrinthCatalog.installing.delete(projectId);
            RxModrinthCatalog.refreshCard(projectId);
        }
    };

    static refreshCard = (projectId) => {
        RxModrinthCatalog.shown.set(projectId, RxModrinthCatalog.installed.has(projectId));
        $(`#modal-mods .mc-card[data-project="${CSS.escape(projectId)}"] .mc-actions > button:first-child`).replaceWith(RxModrinthCatalog.buttonHtml(projectId));
    };

    // Список установленных узнали позже результатов поиска — поправляем только изменившиеся кнопки
    static refreshInstalled = () => {
        for (const [projectId, was] of [...RxModrinthCatalog.shown]) if (RxModrinthCatalog.installed.has(projectId) !== was) RxModrinthCatalog.refreshCard(projectId);
    };

    // ---------- обновления установленных модов ----------
    // Тихая проверка при открытии окна модов: не чаще раза в 30 минут для одной папки, результат запоминается
    static autoChecked = new Map(); // modsPath → {at, updates}
    static autoCheck = () => {
        const context = RxModsManager.getContext();
        const target = RxModrinthCatalog.target();
        if (!context || !target?.loader || RxPrivacy.isParanoid() || RxNetwork.offline) return;
        const last = RxModrinthCatalog.autoChecked.get(context.modsPath);
        if (last && Date.now() - last.at < 30 * 60e3) {
            return RxModrinthCatalog.showUpdates(last.updates.filter(item => fs.existsSync(item.current.file)));
        }
        RxModrinthCatalog.checkUpdates(true);
    };

    static checkUpdates = async (quiet = false) => {
        const context = RxModsManager.getContext();
        const target = RxModrinthCatalog.target();
        if (!context || !target?.loader) return quiet ? null : RxToasts.create(MESSAGES.mods.catalogNoLoader, "info");
        const $button = $('#modal-mods [data-mods-action="updates"]');
        $button.prop("disabled", true);
        try {
            const installed = await RxModrinthCatalog.loadInstalled(true);
            if (RxModsManager.getContext()?.modsPath !== context.modsPath) return;
            const byHash = new Map([...installed.values()].map(item => [item.sha1, item]));
            if (!byHash.size) {
                RxModrinthCatalog.showUpdates([]);
                RxModrinthCatalog.autoChecked.set(context.modsPath, {at: Date.now(), updates: []});
                return quiet ? null : RxToasts.create(MESSAGES.mods.updatesNone, "check_circle", MESSAGES.mods.updatesUnknown);
            }
            const latest = await RxModrinthCatalog.call("POST", "/version_files/update", {
                hashes: [...byHash.keys()],
                algorithm: "sha1",
                loaders: RxModrinthCatalog.loadersFor(target.loader),
                game_versions: [target.game]
            });
            const found = Object.entries(latest || {})
                .map(([hash, version]) => ({current: byHash.get(hash), version, file: RxModrinthCatalog.primaryFile(version)}))
                .filter(item => item.current && item.file && item.version.id !== item.current.versionId);
            // Заблокированные моды не обновляем
            const locks = RxModLocks.read(context.gameRoot);
            const updates = [];
            for (const item of found) {
                let id = "";
                if (locks.length) try { id = (await RxModMeta.read(item.current.file))?.id || ""; } catch (_) {}
                if (!RxModLocks.isLocked(context.gameRoot, {id, project: item.current.projectId, fileName: path.basename(item.current.file)}, locks)) updates.push(item);
            }
            RxModrinthCatalog.autoChecked.set(context.modsPath, {at: Date.now(), updates});
            if (RxModsManager.getContext()?.modsPath !== context.modsPath) return;
            RxModrinthCatalog.showUpdates(updates);
            if (!updates.length && !quiet) RxToasts.create(MESSAGES.mods.updatesNone, "check_circle", "", "success");
        } catch (error) {
            RxCollector.writeLog(`Modrinth: Update check failed [error=${error}]`);
            if (!quiet) RxToasts.create(MESSAGES.mods.catalogOffline, "wifi_off", "", "error");
        } finally {
            $button.prop("disabled", false);
        }
    };

    static showUpdates = (updates) => {
        RxModrinthCatalog.updates = updates;
        const $bar = $("#modal-mods [data-mods-updates]");
        $bar.prop("hidden", updates.length === 0);
        $bar.find("[data-mods-updates-title]").text(MESSAGES.mods.updatesFound.replace("{0}", updates.length));
        $bar.find("[data-mods-updates-list]").text(updates.map(item => `${path.basename(item.current.file)} → ${item.version.version_number}`).join(" · "));
    };

    // Что изменилось в каждом моде; оттуда же можно обновить только нужные
    static reviewUpdates = async () => {
        const context = RxModsManager.getContext(), updates = RxModrinthCatalog.updates;
        if (!context || !updates.length) return;
        const chosen = await RxChangelog.forMods(updates, RxModrinthCatalog.target());
        if (chosen?.length && RxModrinthCatalog.updates === updates && RxModsManager.getContext()?.modsPath === context.modsPath) await RxModrinthCatalog.applyUpdates(chosen);
    };

    static applyUpdates = async (updates = RxModrinthCatalog.updates) => {
        const context = RxModsManager.getContext();
        const later = RxModrinthCatalog.updates.filter(item => !updates.includes(item));
        if (!context || !updates.length) return;
        const $button = $('#modal-mods [data-mods-action="apply-updates"]').prop("disabled", true);
        // Старые файлы уходят в снимок — обновление можно откатить
        const names = updates.map(item => item.version.name || item.version.version_number).slice(0, 6).join(", ");
        const snap = RxSnapshots.begin(context.gameRoot, {kind: "mods", label: names, packId: context.packId});
        const target = RxModrinthCatalog.target();
        const visited = new Set();
        let done = 0;
        let deps = 0;
        const run = async () => {
            for (const item of updates) {
                try {
                    const oldFile = item.current.file;
                    if (!fs.existsSync(oldFile)) continue;
                    const before = new Set(RxModrinthCatalog.jarFiles(context.modsPath).map(file => path.basename(file).toLowerCase()));
                    const fileName = await RxModrinthCatalog.download(item.file, context.modsPath);
                    const newFile = path.join(context.modsPath, fileName);
                    if (!before.has(fileName.toLowerCase())) RxSnapshots.added(snap, newFile);
                    if (path.basename(oldFile) !== fileName && fs.existsSync(oldFile)) {
                        RxSnapshots.moveOut(snap, oldFile);
                        // Отключённый мод остаётся отключённым
                        const suffix = /\.(?:disabled|dis)$/i.exec(oldFile);
                        if (suffix) {
                            fs.renameSync(newFile, newFile + suffix[0]);
                            snap.added = snap.added.map(relative => relative === RxSnapshots.rel(context.gameRoot, newFile) ? relative + suffix[0] : relative);
                        }
                        RxModrinthCatalog.replaceInManifest(context.packId, path.basename(oldFile), fileName, item.file);
                    }
                    done++;
                    // Новой версии могли понадобиться новые обязательные зависимости — ставим их тоже
                    for (const dependency of (item.version.dependencies || []).filter(dep => dep.dependency_type === "required" && dep.project_id)) {
                        try {
                            if (!target?.loader) continue;
                            // Выключенные моды здесь не трогаем: откат снимка убрал бы их вместе с новыми
                            const installed = await RxModrinthCatalog.installProject(dependency.project_id, target, context.modsPath, visited, {enable: false});
                            installed.forEach(name => RxSnapshots.added(snap, path.join(context.modsPath, String(name))));
                            deps += installed.length;
                        } catch (error) {
                            RxCollector.writeLog(`Modrinth: Dependency install failed [project=${dependency.project_id}] [error=${error}]`);
                        }
                    }
                } catch (error) {
                    RxCollector.writeLog(`Modrinth: Update failed [file=${item.current.file}] [error=${error}]`);
                }
            }
        };
        try {
            await (context.packId ? RxPacks.withPackFiles(context.packId, run) : run());
        } catch (error) {
            RxCollector.writeLog(`Modrinth: Updates were interrupted [error=${error}]`);
        } finally {
            if (done) RxSnapshots.commit(snap);
            else RxSnapshots.discard(snap);
            $button.prop("disabled", false);
        }
        if (RxModsManager.getContext()?.modsPath === context.modsPath) RxModrinthCatalog.showUpdates(later);
        RxModrinthCatalog.autoChecked.delete(context.modsPath);
        RxModrinthCatalog.installedKey = "";
        const details = [done ? RxSnapshots.t("canRollback", "Можно откатить кнопкой «Откатить»") : "", deps ? MESSAGES.mods.catalogDeps.replace("{0}", deps) : ""].filter(Boolean).join(" · ");
        RxToasts.create(MESSAGES.mods.updatesDone.replace("{0}", done), "upgrade", details, done ? "success" : "error");
        RxModsManager.refresh();
    };

    // В сборке с манифестом старый файл мода записан как обязательный: без замены запуск скачал бы его снова
    static replaceInManifest = (packId, oldName, newName, file) => {
        if (!packId) return;
        const manifest = RxPacks.getModpackManifest(packId);
        if (!manifest || !Array.isArray(manifest.files)) return;
        const oldKey = RxPacks.modKey(`mods/${oldName}`);
        const entry = manifest.files.find(item => RxPacks.modKey(item.path || item.name || "") === oldKey);
        if (!entry) return;
        Object.assign(entry, {
            path: `mods/${newName}`, name: newName, url: file.url, size: file.size,
            hashes: {...(file.hashes?.sha1 ? {sha1: file.hashes.sha1} : {}), ...(file.hashes?.sha512 ? {sha512: file.hashes.sha512} : {})},
            displayName: path.parse(newName).name
        });
        RxPacks.writeModpackManifest(packId, manifest);
    };

    // ---------- вкладки и события ----------
    static switchView = (view) => {
        const $modal = $("#modal-mods");
        $modal.find(".mods-tab").removeClass("active").filter(`[data-mods-view="${view}"]`).addClass("active");
        $modal.find(".mods-view").each(function () { this.hidden = this.dataset.view !== view; });
        if (view === "catalog") RxModrinthCatalog.search();
        else RxModsManager.refresh();
    };

    static bind = () => {
        const $modal = $("#modal-mods");
        let searchTimer = null;
        $modal.on("click", "[data-mods-view]", function () { RxModrinthCatalog.switchView($(this).attr("data-mods-view")); });
        $modal.on("input", "[data-catalog-search]", function () {
            clearTimeout(searchTimer);
            RxModrinthCatalog.state.query = String($(this).val() || "").trim();
            searchTimer = setTimeout(() => RxModrinthCatalog.search(), 350);
        });
        $modal.on("change", "[data-catalog-sort]", function () {
            RxModrinthCatalog.state.sort = $(this).val();
            RxModrinthCatalog.search();
        });
        $modal.on("click", "[data-category]", function () {
            $modal.find("[data-category], [data-favorites-view]").removeClass("active");
            RxModrinthCatalog.state.favorites = false;
            $(this).addClass("active");
            RxModrinthCatalog.state.category = $(this).attr("data-category");
            RxModrinthCatalog.search();
        });
        $modal.on("click", "[data-favorites-view]", () => {
            const state = RxModrinthCatalog.state;
            state.favorites = !state.favorites;
            $modal.find("[data-category]").removeClass("active");
            if (!state.favorites) $modal.find("[data-category]").filter(function () { return $(this).attr("data-category") === (state.category || ""); }).addClass("active");
            RxModrinthCatalog.search();
        });
        $modal.on("click", "[data-favorite]", function () {
            const id = $(this).attr("data-favorite");
            RxFavorites.click("mod", RxModrinthCatalog.hits.get(id) || {id});
        });
        $modal.find("[data-catalog-scroll]").on("scroll", () => RxModrinthCatalog.loadMoreIfNeeded());
        $modal.on("click", "[data-catalog-install]", function () { RxModrinthCatalog.install($(this).attr("data-catalog-install")); });
        $modal.on("click", "[data-catalog-open]", function () { openExternal(`https://modrinth.com/mod/${encodeURIComponent($(this).attr("data-catalog-open"))}`); });
        $modal.on("click", '[data-mods-action="updates"]', () => RxModrinthCatalog.checkUpdates());
        $modal.on("click", '[data-mods-action="apply-updates"]', () => RxModrinthCatalog.applyUpdates());
        $modal.on("click", '[data-mods-action="review-updates"]', () => RxModrinthCatalog.reviewUpdates());
        $modal.on("click", '[data-mods-action="hide-updates"]', () => RxModrinthCatalog.showUpdates([]));
        // Сменили версию — каталог и обновления относятся уже к другой
        $(document).on("showModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal !== "mods") return;
            RxModrinthCatalog.showUpdates([]);
            setTimeout(RxModrinthCatalog.autoCheck, 400);
            if (!$modal.find('[data-view="catalog"]').prop("hidden")) RxModrinthCatalog.search();
        });
    };
}

$(RxModrinthCatalog.bind);
