class RxPacks {
    static safety = () => require("../modrinthPackSafety");
    static isSafePackId = id => typeof id === "string" && id.length > 0 && id.length <= 128
        && /^[A-Za-z0-9_][A-Za-z0-9._+-]*$/.test(id) && !id.endsWith(".")
        && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(id);
    static assertSafePackTarget = (root, target) => {
        const realRoot = fs.realpathSync(root);
        const realParent = fs.realpathSync(path.dirname(root));
        if (path.dirname(realRoot).toLowerCase() !== realParent.toLowerCase()) throw new Error("Linked modpack directory");
        let existing = target;
        while (!fs.existsSync(existing) && existing !== root) existing = path.dirname(existing);
        const realExisting = fs.realpathSync(existing);
        if (realExisting !== realRoot && !realExisting.startsWith(realRoot + path.sep)) {
            throw new Error("Modpack file path leaves the pack directory");
        }
        if (fs.existsSync(target) && fs.lstatSync(target).isSymbolicLink()) throw new Error("Linked modpack file");
    };

    // Создать пак
    static createPack = (baseVersion, displayName) => {
        displayName = RxUtils.translit(displayName);
        let modpackId = displayName.replace(/\W/g, '_').slice(0, 100);
        if (!RxPacks.isSafePackId(modpackId)) modpackId = `pack_${crypto.randomUUID().slice(0, 8)}`;
        if (fs.existsSync(path.join(GAME_DATA, "modpacks", modpackId))) modpackId += `_${crypto.randomUUID().slice(0, 8)}`;
        let modpackPath = path.join(GAME_DATA, "modpacks", modpackId);

        fs.mkdirSync(modpackPath, {recursive: true});
        fs.mkdirSync(path.join(modpackPath, "mods"), {recursive: true});
        let parsedVersion = RxVersionsManager.parseVersionID(baseVersion);
        let resultJson = {
            id: modpackId,
            uuid: crypto.randomUUID(),
            displayName: displayName,
            baseVersion: {
                full: baseVersion,
                type: parsedVersion.type,
                number: parsedVersion.name
            },
            files: []
        };
        RxPacks.writeModpackManifest(modpackId, resultJson);
        RxVersionsUI.loadVersions();
        return true;
    }

    // Манифесты читаются очень часто (список сборок, версии, иконки, запуск) — каждое чтение было двумя синхронными
    // запросами к ядру. Держим текст на MANIFEST_TTL; запись через writeModpackManifest сразу обновляет кэш,
    // прямые изменения файла (откаты) сбрасывают его через forgetManifest. Наружу — всегда новый объект
    static manifestCache = new Map(); // root|id → {text, at}
    static MANIFEST_TTL = 30000;
    static packsListCache = null; // {root, ids, at}
    static PACKS_LIST_TTL = 10000;

    static manifestKey = (modpackId) => `${String(GAME_DATA || "").toLowerCase()}|${String(modpackId).toLowerCase()}`;

    static cachedManifest = (modpackId) => {
        const cached = RxPacks.manifestCache.get(RxPacks.manifestKey(modpackId));
        return cached && Date.now() - cached.at < RxPacks.MANIFEST_TTL ? cached : null;
    };

    static forgetManifest = (modpackId = null) => {
        RxPacks.cacheVersion++;
        RxPacks.packsListCache = null;
        if (modpackId === null) RxPacks.manifestCache.clear();
        else RxPacks.manifestCache.delete(RxPacks.manifestKey(modpackId));
    };

    // Получить манифест пака
    static getModpackManifest = (modpackId) => {
        if (!RxPacks.isSafePackId(modpackId)) return false;
        const cached = RxPacks.cachedManifest(modpackId);
        if (cached) {
            try { return JSON.parse(cached.text); } catch (_) { RxPacks.forgetManifest(modpackId); }
        }
        try {
            const text = fs.readFileSync(path.join(GAME_DATA, "modpacks", modpackId, "manifest.json"), "utf8");
            const manifest = JSON.parse(text);
            RxPacks.manifestCache.set(RxPacks.manifestKey(modpackId), {text, at: Date.now()});
            return manifest;
        } catch (error) {
            RxPacks.forgetManifest(modpackId);
            if (error?.code !== "ENOENT") RxCollector.writeLog(`Packs: Invalid manifest [pack=${modpackId}] [error=${error.message}]`);
        }
        return false;
    }

    // Сведения о сборке без списка файлов — для плиток, списков и подписей. Полный манифест большой сборки весит
    // сотни килобайт, а главная и список версий разбирали его по нескольку раз на каждую сборку
    static getPackInfo = (modpackId) => {
        if (!RxPacks.isSafePackId(modpackId)) return false;
        // Для показа годится и устаревшая копия: она отдаётся сразу, а свежая читается в фоне
        let cached = RxPacks.manifestCache.get(RxPacks.manifestKey(modpackId));
        if (cached?.info && Date.now() - cached.at >= RxPacks.MANIFEST_TTL) RxPacks.refreshSoon();
        if (!cached?.info) {
            const manifest = RxPacks.getModpackManifest(modpackId);
            if (!manifest) return false;
            const {files, ...info} = manifest;
            cached = RxPacks.cachedManifest(modpackId);
            if (!cached) return info;
            cached.info = info;
        }
        return {...cached.info, baseVersion: cached.info.baseVersion && {...cached.info.baseVersion}};
    }

    // Прочитать манифесты всех сборок параллельно, не останавливая интерфейс: при старте и когда копия в памяти устарела
    // (синхронное чтение по одному держало окно тем дольше, чем больше сборок)
    static warmup = async () => {
        const root = GAME_DATA, rootKey = String(root || "").toLowerCase(), version = RxPacks.cacheVersion;
        let names = [];
        try { names = (await fsPromises.readdir(path.join(root, "modpacks"))).filter(RxPacks.isSafePackId); } catch (_) {}
        const loaded = await Promise.all(names.map(async (id) => {
            try {
                const text = await fsPromises.readFile(path.join(root, "modpacks", id, "manifest.json"), "utf8");
                const {files, ...info} = JSON.parse(text);
                return {id, text, info};
            } catch (_) {
                return null;
            }
        }));
        // Пока читали, сборку создали, удалили или изменили: прочитанное могло устареть
        if (version !== RxPacks.cacheVersion || root !== GAME_DATA) return false;
        const at = Date.now();
        const ids = [];
        loaded.filter(Boolean).forEach(({id, text, info}) => {
            RxPacks.manifestCache.set(RxPacks.manifestKey(id), {text, info, at});
            ids.push(id);
        });
        RxPacks.packsListCache = {root: rootKey, ids, at};
        return true;
    }

    static cacheVersion = 0;
    static refreshing = null;
    static refreshSoon = () => {
        if (RxPacks.refreshing || typeof fsPromises === "undefined") return;
        RxPacks.refreshing = RxPacks.warmup().catch(() => {}).finally(() => { RxPacks.refreshing = null; });
    };

    // Сохранить манифест пака
    static writeModpackManifest = (modpackId, manifestData) => {
        if (!RxPacks.isSafePackId(modpackId)) throw new Error("Invalid modpack ID");
        let modpackPath = path.join(GAME_DATA, "modpacks", modpackId);
        if (!fs.existsSync(modpackPath)) {
            fs.mkdirSync(modpackPath, {recursive: true});
        }
        const target = path.join(modpackPath, "manifest.json");
        const temporary = path.join(modpackPath, `.manifest-${crypto.randomUUID()}.tmp`);
        const text = JSON.stringify(manifestData, null, 4);
        try {
            RxPacks.forgetManifest(modpackId);
            fs.writeFileSync(temporary, text);
            fs.renameSync(temporary, target);
            RxPacks.manifestCache.set(RxPacks.manifestKey(modpackId), {text, at: Date.now()});
            RxPacks.cacheVersion++;
            return true;
        } finally {
            if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
        }
    }

    // Существует ли такой пак
    static isModpackExists = (modpackId) => {
        if (!RxPacks.isSafePackId(modpackId)) return false;
        if (RxPacks.cachedManifest(modpackId)) return true;
        return fs.existsSync(path.join(GAME_DATA, "modpacks", modpackId, "manifest.json"));
    }

    static fileOperations = new Map();

    // Проверка при запуске и удаление не должны одновременно менять файлы одной сборки.
    static withPackFiles = async (id, action) => {
        const key = id.toLowerCase();
        const previous = RxPacks.fileOperations.get(key) || Promise.resolve();
        const current = previous.catch(() => {}).then(action);
        RxPacks.fileOperations.set(key, current);
        try { return await current; }
        finally { if (RxPacks.fileOperations.get(key) === current) RxPacks.fileOperations.delete(key); }
    };

    static modKey = relative => String(relative).replaceAll("\\", "/").toLowerCase().replace(/(\.jar)\.(?:disabled|dis)$/, "$1");

    static deletePackMods = async (id, names) => {
        if (!RxPacks.isSafePackId(id) || !names.length || names.some(name =>
            typeof name !== "string" || !/\.jar(?:\.disabled|\.dis)?$/i.test(name) || name !== path.basename(name))) return false;
        return RxPacks.withPackFiles(id, async () => {
            const root = path.resolve(GAME_DATA, "modpacks", id);
            // Удалённое складывается в снимок: его возвращает Ctrl+Z (RxSnapshots.restoreDeleted)
            const snap = RxSnapshots.begin(root, {kind: "deleted", label: names.slice(0, 3).join(", ")});
            snap.pack = id;
            snap.entries = [];
            const stash = path.join(snap.dir, "files", "mods");
            const moved = [];
            try {
                RxPacks.assertSafePackTarget(root, stash);
                for (const name of new Set(names)) {
                    const relative = RxPacks.safety().safePackPath(`mods/${name}`);
                    const file = path.join(root, relative);
                    RxPacks.assertSafePackTarget(root, file);
                    if (!fs.existsSync(file)) continue;
                    if (!fs.lstatSync(file).isFile()) throw new Error("Expected a mod file");
                    RxSnapshots.moveOut(snap, file);
                    moved.push(name);
                }
                const manifest = RxPacks.getModpackManifest(id);
                if (!manifest || !Array.isArray(manifest.files)) throw new Error("Invalid modpack manifest");
                const keys = new Set(names.map(name => RxPacks.modKey(`mods/${name}`)));
                const files = manifest.files.filter(item => !keys.has(RxPacks.modKey(item.path || item.name)));
                snap.entries = manifest.files.filter(item => keys.has(RxPacks.modKey(item.path || item.name)));
                if (files.length !== manifest.files.length) RxPacks.writeModpackManifest(id, {...manifest, files});
                if (moved.length || snap.entries.length) RxSnapshots.commit(snap);
                else RxSnapshots.discard(snap);
            } catch (error) {
                let complete = true;
                for (const name of moved.reverse()) {
                    try {
                        const original = path.join(root, "mods", name);
                        if (!fs.existsSync(original)) fs.renameSync(path.join(stash, name), original);
                    } catch (restoreError) { complete = false; RxCollector.writeLog(`Mods: Could not restore ${name} from ${stash}: ${restoreError.message}`); }
                }
                if (complete) RxSnapshots.discard(snap);
                RxCollector.writeLog(`Mods: Could not delete from ${id}: ${error.message}`);
                return false;
            }
            return true;
        });
    };

    // Удалить файл из модпака
    static deleteFileFromModpack = async (filePath, fromModpack = false, modpackId = null) => {
        if (fromModpack === true && !RxPacks.isModpackExists(modpackId)) {
            return false;
        }
        const modpackData = fromModpack ? RxPacks.getModpackManifest(modpackId) : null;
        if (fromModpack && (!modpackData || !Array.isArray(modpackData.files))) return false;
        const root = path.resolve(GAME_DATA, ...(fromModpack ? ["modpacks", modpackId] : []));
        if (typeof filePath !== "string" || !path.isAbsolute(filePath)) return false;
        const resolved = path.resolve(filePath);
        const relative = path.relative(root, resolved);
        try {
            RxPacks.safety().safePackPath(relative, {allowBackslashes: true});
            const parts = relative.split(path.sep);
            if (parts.length < 2 || !["mods", "resourcepacks", "shaderpacks"].includes(parts[0])) return false;
            if (!resolved.startsWith(root + path.sep)) return false;
            if (fs.existsSync(resolved)) {
                if ((!fs.statSync(resolved).isFile() && !fs.statSync(resolved).isDirectory())
                    || fs.lstatSync(resolved).isSymbolicLink()
                    || !fs.realpathSync(resolved).startsWith(fs.realpathSync(root) + path.sep)) return false;
            }
        } catch (_) { return false; }
        if (fromModpack && path.dirname(relative).toLowerCase() === "mods" && /\.jar(?:\.disabled|\.dis)?$/i.test(relative)) {
            return RxPacks.deletePackMods(modpackId, [path.basename(relative)]);
        }
        // Files and folder-based resource packs go to the recycle bin.
        try { if (fs.existsSync(resolved)) await require("electron").shell.trashItem(resolved); }
        catch (error) { RxCollector.writeLog(`Packs: Could not trash file [error=${error.message}]`); return false; }

        // Если это модпак - удаляем из конфига. Если нет - возвращаем true
        if (fromModpack === false) return true;

        // Получаем манифест нужного пака
        const latest = RxPacks.getModpackManifest(modpackId);
        if (!latest || !Array.isArray(latest.files)) return false;
        let modpackFiles = latest.files;
        const remaining = modpackFiles.filter(item => {
            const itemPath = path.normalize(item.path || item.name || "");
            return itemPath !== relative && !itemPath.startsWith(relative + path.sep);
        });
        if (remaining.length !== modpackFiles.length) {
            RxPacks.writeModpackManifest(modpackId, {...latest, files: remaining});
        }
        return true;
    }

    // Получить список модов из пака
    static getPackModlist = (modpackId) => {
        if (!RxPacks.isModpackExists(modpackId)) {
            return false;
        }
        return RxPacks.getModpackManifest(modpackId).files;
    }

    // Проверить и докачать недостающие файлы сборки (параллельно, с проверкой хешей).
    // false — что-то не скачалось: запуск с неполной сборкой всё равно бы упал
    static verifyAndInstall = async (modpackId) => {
        if (!RxPacks.isSafePackId(modpackId)) return false;
        try {
            return await RxPacks.withPackFiles(modpackId, async () => {
                const files = await RxPacks.verifyFiles(modpackId);
                if (files.length === 0) return true;
                const missing = await RxCurseForge.withSources(files);
                RxCollector.writeLog(`Packs: Downloading ${missing.length} file(s) [pack=${modpackId}]`);
                await RxDownloader.downloadMany(missing, RxPacks.getModpackManifest(modpackId)?.displayName || modpackId);
                return true;
            });
        } catch (error) {
            RxCollector.writeLog(`Packs: Download failed [pack=${modpackId}] [file=${error.file}] [error=${error.message}]`);
            if (error.code === "curseforge_key") {
                RxCurseForge.askKey(error.count);
                return false;
            }
            if (!/aborted|cancelled/i.test(error.message || "")) RxToasts.create(MESSAGES.packs.filesFailed, "error", error.file || error.message, "error");
            return false;
        }
    }

    // Отключён ли мод-файл вручную: рядом лежит та же версия под именем .jar.disabled или .jar.dis.
    // Отключают только моды (папка mods), поэтому к остальным файлам это не применяется.
    static isIntentionallyDisabled = async (filePath, hashes) => {
        if (!/\.jar$/i.test(filePath)) return false;
        const dir = path.dirname(filePath);
        if (path.basename(dir).toLowerCase() !== "mods") return false;
        for (const suffix of [".disabled", ".dis"]) {
            // Если есть хеши — сверяем, что это ровно тот же мод; иначе довольно самого факта наличия копии
            if (await RxHttp.isFileValid(filePath + suffix, hashes)) return true;
        }
        return false;
    };

    // Файлы сборки, которых нет или которые не совпадают по хешу. Проверяем по 4 файла сразу, не блокируя окно
    static verifyFiles = async (modpackId) => {
        if (!RxPacks.isSafePackId(modpackId)) throw new Error("Invalid modpack ID");
        const filesList = RxPacks.getPackModlist(modpackId);
        if (!Array.isArray(filesList) || filesList.length === 0) return [];
        const root = path.resolve(GAME_DATA, "modpacks", modpackId);
        const missing = [];
        const queue = [...filesList];
        const worker = async () => {
            while (queue.length) {
                const item = queue.shift();
                const relative = RxPacks.safety().safePackPath(item.path || item.name || "", {allowBackslashes: true});
                const filePath = path.resolve(root, relative);
                // Путь из манифеста не должен выходить за папку сборки
                if (!filePath.startsWith(root + path.sep)) throw new Error("Unsafe modpack file entry");
                RxPacks.assertSafePackTarget(root, filePath);
                const url = RxPacks.safety().safePackUrl(item.url);
                if (!(await RxHttp.isFileValid(filePath, item.hashes || {}))) {
                    // Мод мог быть сознательно отключён игроком (foo.jar -> foo.jar.disabled/.dis).
                    // Тогда его нельзя считать пропавшим и качать заново — иначе он снова включится и задвоится.
                    if (await RxPacks.isIntentionallyDisabled(filePath, item.hashes || {})) continue;
                    missing.push({path: filePath, url, hashes: item.hashes || {}, size: item.size,
                        displayName: item.displayName, urlPolicy: RxPacks.safety().safePackUrl});
                }
            }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);
        return missing;
    }

    // Получить список паков (с коротким кэшем, чтобы перерисовки Главной/Версий не дёргали readdirSync по 10 раз)
    static getPacksList = () => {
        const rootKey = String(GAME_DATA || "").toLowerCase();
        if (RxPacks.packsListCache && RxPacks.packsListCache.root === rootKey && Date.now() - RxPacks.packsListCache.at < RxPacks.PACKS_LIST_TTL) {
            return [...RxPacks.packsListCache.ids];
        }
        let packsPath = path.join(GAME_DATA, "modpacks");
        let rdPacks;
        try {
            rdPacks = fs.readdirSync(packsPath);
        } catch (_) {
            RxPacks.packsListCache = {root: rootKey, ids: [], at: Date.now()};
            return [];
        }
        if (rdPacks.length === 0) {
            RxPacks.packsListCache = {root: rootKey, ids: [], at: Date.now()};
            return [];
        }

        let validItems = [];
        rdPacks.forEach((item) => {
            if (RxPacks.getModpackManifest(item)) {
                validItems.push(item);
            }
        });
        RxPacks.packsListCache = {root: rootKey, ids: validItems, at: Date.now()};
        return [...validItems];
    }

    // Очистить ID модпака от лишних символов
    static modpackCleanID = (id) => {
        return id.toString().replace(/\W/g, '_').trim();
    }

    // Получить безопасную директорию установки для типа проекта Modrinth
    static getInstallDirectory = (mode, modpackId = "default", customPath = "") => {
        if (customPath) {
            return path.resolve(customPath);
        }

        const modeDirectories = {
            mods: "mods",
            resourcepacks: "resourcepacks",
            shaders: "shaderpacks",
            modpacks: path.join("cache", "modrinth")
        };
        const modeDirectory = modeDirectories[mode] || "mods";
        if (mode === "modpacks") {
            return path.join(GAME_DATA, modeDirectory);
        }
        if (RxPacks.isModpackExists(modpackId)) {
            return path.join(GAME_DATA, "modpacks", modpackId, modeDirectory);
        }
        return path.join(GAME_DATA, modeDirectory);
    }

    static getPrimaryModrinthFile = (versionData) => {
        if (!versionData || !Array.isArray(versionData.files) || versionData.files.length === 0) {
            return false;
        }
        return versionData.files.find((file) => file.primary === true) || versionData.files[0];
    }

    static downloadModrinthVersionFile = async (versionData, downloadDirectory) => {
        const fileItem = RxPacks.getPrimaryModrinthFile(versionData);
        if (!fileItem || typeof fileItem.filename !== "string" || path.basename(fileItem.filename) !== fileItem.filename) {
            throw new Error("Modrinth returned invalid file metadata");
        }
        const downloadUrl = new URL(fileItem.url);
        if (downloadUrl.protocol !== "https:") {
            throw new Error("Modrinth returned an insecure download URL");
        }

        fs.mkdirSync(downloadDirectory, {recursive: true});
        const fullDownloadPath = path.join(downloadDirectory, fileItem.filename);
        if (await RxHttp.isFileValid(fullDownloadPath, fileItem.hashes || {})) {
            return fullDownloadPath;
        }

        // Хеш проверяется до того, как файл окажется на месте
        await RxDownloader.downloadFile(fileItem.url, fullDownloadPath, fileItem.filename, true, fileItem.hashes || {});
        return fullDownloadPath;
    }

    // Распаковать .mrpack во временную папку и прочитать modrinth.index.json
    static unpackModrinthPack = async (archivePath) => {
        const decompPath = path.join(GAME_DATA, "modpacks", `.rx-modrinth-${crypto.randomUUID()}`);
        fs.mkdirSync(decompPath, {recursive: true});
        try {
            await RxUtils.unpackArchive(archivePath, decompPath);
            const indexPath = path.join(decompPath, "modrinth.index.json");
            if (!fs.existsSync(indexPath) || fs.statSync(indexPath).size > 16 * 1024 * 1024) {
                throw new Error("modrinth.index.json is missing or too large");
            }
            const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
            return {decompPath, indexPath, index, ...RxPacks.parseModrinthIndex(index)};
        } catch (error) {
            error.decompPath = decompPath;
            throw error;
        }
    }

    // Базовая версия игры и список клиентских файлов из modrinth.index.json
    static parseModrinthIndex = (modrinthIndex) => {
        if (!modrinthIndex || typeof modrinthIndex !== "object" || typeof modrinthIndex.name !== "string"
            || !modrinthIndex.name.trim() || typeof modrinthIndex.versionId !== "string"
            || !modrinthIndex.versionId.trim() || !modrinthIndex.dependencies?.minecraft
            || !Array.isArray(modrinthIndex.files) || modrinthIndex.files.length > 20000) {
            throw new Error("Invalid Modrinth pack index");
        }
        const safe = RxPacks.safety();
        const minecraftVersion = safe.safePackVersion(modrinthIndex.dependencies.minecraft);

        const dependencyKeys = Object.keys(modrinthIndex.dependencies || {});
        let baseVersionType = "vanilla";
        if (dependencyKeys.includes("fabric-loader") || dependencyKeys.includes("fabric-api")) baseVersionType = "fabric";
        if (dependencyKeys.includes("forge")) baseVersionType = "forge";
        if (dependencyKeys.includes("neoforge")) baseVersionType = "neoforge";
        if (dependencyKeys.includes("quilt") || dependencyKeys.includes("quilt-loader")) baseVersionType = "quilt";

        const files = [];
        const seenPaths = new Set();
        modrinthIndex.files.forEach((item) => {
            if (item?.env?.client && item.env.client !== "required") return;
            const normalizedPath = safe.safePackPath(item.path);
            if (seenPaths.has(normalizedPath.toLowerCase())) throw new Error("Duplicate Modrinth pack file path");
            seenPaths.add(normalizedPath.toLowerCase());
            if (!Array.isArray(item.downloads) || !item.downloads[0]) {
                throw new Error("Modrinth pack contains an invalid download URL");
            }
            const url = safe.safePackUrl(item.downloads[0]);
            const hashes = safe.safePackHashes(item.hashes);
            if (!Number.isSafeInteger(item.fileSize) || item.fileSize < 0 || item.fileSize > 4 * 1024 ** 3) {
                throw new Error("Modrinth pack file size is invalid");
            }
            files.push({
                hashes,
                path: normalizedPath,
                name: path.basename(normalizedPath),
                url,
                size: item.fileSize,
                displayName: path.parse(normalizedPath).name
            });
        });

        return {
            files,
            baseVersion: {
                full: `${baseVersionType}-${minecraftVersion}`,
                type: baseVersionType,
                number: minecraftVersion,
                loaderVersion: (modrinthIndex.dependencies[{fabric: "fabric-loader", quilt: "quilt-loader", forge: "forge", neoforge: "neoforge"}[baseVersionType]] || modrinthIndex.dependencies.quilt)
                    ? safe.safePackVersion(modrinthIndex.dependencies[{fabric: "fabric-loader", quilt: "quilt-loader", forge: "forge", neoforge: "neoforge"}[baseVersionType]] || modrinthIndex.dependencies.quilt) : ""
            }
        };
    }

    // Ни одна папка на пути внутри сборки не должна быть ссылкой: иначе файлы архива запишутся в чужое место
    static assertNoLinkedFolder = async (destination, modpackPath) => {
        let current = destination;
        while (current !== modpackPath && current.startsWith(modpackPath + path.sep)) {
            const stat = await fsPromises.lstat(current).catch(error => {
                if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
                throw error;
            });
            if (stat?.isSymbolicLink()) throw new Error("Pack override targets a linked folder");
            current = path.dirname(current);
        }
    };

    static copyModrinthOverrides = async (decompPath, modpackPath) => {
        for (const overridesDirectory of ["overrides", "client-overrides"]) {
            const sourcePath = path.join(decompPath, overridesDirectory);
            if (fs.existsSync(sourcePath)) {
                // Тем же способом, что и файлы ниже: синхронный вариант в Node не раскрывает короткие имена (RUNNER~1)
                const realSourceRoot = await fsPromises.realpath(sourcePath);
                await fsExtra.copy(sourcePath, modpackPath, {overwrite: true, filter: async (source, destination) => {
                    if (source === sourcePath) return true;
                    const relative = path.relative(sourcePath, source);
                    RxPacks.safety().safePackPath(relative, {allowBackslashes: true});
                    if ((await fsPromises.lstat(source)).isSymbolicLink()) throw new Error("Pack override contains a link");
                    const realSource = await fsPromises.realpath(source);
                    if (!realSource.startsWith(realSourceRoot + path.sep)) throw new Error("Pack override escapes archive");
                    await RxPacks.assertNoLinkedFolder(destination, modpackPath);
                    return true;
                }});
            }
        }
    }

    // Импортировать пак с Modrinth (.mrpack). extra — дополнительные поля манифеста (например, source из каталога).
    // Возвращает ID созданной сборки или false
    static importModrinthPack = async (archivePath, iconUrl = false, extra = {}) => {
        RxToasts.create(MESSAGES.packs.importing, "publish", path.parse(archivePath).name, 2500);

        const modpacksPath = path.join(GAME_DATA, "modpacks");
        let decompPath = false;
        let createdModpackPath = false;

        try {
            const unpacked = await RxPacks.unpackModrinthPack(archivePath).catch(error => {
                decompPath = error.decompPath || false;
                throw error;
            });
            decompPath = unpacked.decompPath;
            const modrinthIndex = unpacked.index;

            // Из каталога приходит название со страницы Modrinth: в самом .mrpack оно бывает техническим
            const displayName = extra.displayName || `${modrinthIndex.name} ${modrinthIndex.versionId}`;
            const modpackId = RxPacks.modpackCleanID(RxUtils.translit(displayName)).slice(0, 100) || `modrinth_${Date.now()}`;
            const modpackPath = path.join(modpacksPath, modpackId);
            if (fs.existsSync(modpackPath)) {
                RxToasts.create(MESSAGES.packs.importFailed, "error", MESSAGES.packs.alreadyExists);
                return false;
            }

            fs.mkdirSync(modpackPath, {recursive: true});
            createdModpackPath = modpackPath;
            await RxPacks.copyModrinthOverrides(decompPath, modpackPath);

            const manifestJson = {
                id: modpackId,
                uuid: crypto.randomUUID(),
                displayName,
                baseVersion: unpacked.baseVersion,
                files: unpacked.files,
                icon: iconUrl,
                created: Date.now(),
                ...(extra.source && typeof extra.source === "object" ? {source: extra.source} : {})
            };
            // Откуда сборка: по этим данным потом ищутся её обновления
            if (manifestJson.source) {
                manifestJson.source = {...manifestJson.source, packName: modrinthIndex.name, packVersion: modrinthIndex.versionId, defaultName: displayName};
            }
            RxPacks.writeModpackManifest(modpackId, manifestJson);
            await fsPromises.copyFile(unpacked.indexPath, path.join(modpackPath, "modrinth.index.json"));
            // Сборке из каталога ещё качать моды — о ней Windows скажет, когда всё будет готово
            RxToasts.create(MESSAGES.packs.imported, "check", displayName, {system: extra.source ? "" : "downloads"});
            // Моды из overrides лежат в архиве как есть (не с Modrinth) — проверяем их сразу
            await RxModScan.reviewInstalled(path.join(modpackPath, "mods"), displayName);
            return modpackId;
        } catch (error) {
            console.error(error);
            RxCollector.writeLog(`Modrinth pack import failed [archive=${archivePath}] [error=${error}]`);
            if (createdModpackPath && fs.existsSync(createdModpackPath)) {
                await fsPromises.rm(createdModpackPath, {recursive: true, force: true});
            }
            RxToasts.create(MESSAGES.packs.importFailed, "error", error.message, {system: "downloads"});
            return false;
        } finally {
            if (decompPath) await fsPromises.rm(decompPath, {recursive: true, force: true}).catch(error => {
                RxCollector.writeLog(`Packs: Temporary cleanup failed [error=${error}]`);
            });
        }
    }

    // Обновить сборку из нового .mrpack: файлы, которых больше нет в сборке, уходят в rx-mod-backups,
    // моды, добавленные вручную, и миры не трогаются. Название меняется, только если пользователь его не переименовывал
    static updateModrinthPack = async (modpackId, archivePath, source = {}) => {
        if (!RxPacks.isSafePackId(modpackId)) return false;
        return RxPacks.withPackFiles(modpackId, () => RxPacks.applyPackArchive(modpackId, archivePath, source));
    };

    static applyPackArchive = async (modpackId, archivePath, source) => {
        const manifest = RxPacks.getModpackManifest(modpackId);
        if (!manifest) return false;
        const modpackPath = path.resolve(GAME_DATA, "modpacks", modpackId);
        let decompPath = false;
        const movedFiles = [];
        const changedFiles = new Map();
        let rollbackRoot = false;
        let rollbackFailed = false;
        let snap = null;
        try {
            const realModpacksRoot = fs.realpathSync(path.join(GAME_DATA, "modpacks"));
            if (path.dirname(fs.realpathSync(modpackPath)).toLowerCase() !== realModpacksRoot.toLowerCase()) {
                throw new Error("Pack directory is linked outside the game data");
            }
            const unpacked = await RxPacks.unpackModrinthPack(archivePath).catch(error => {
                decompPath = error.decompPath || false;
                throw error;
            });
            decompPath = unpacked.decompPath;
            // Заблокированные моды (проект Modrinth) остаются в старой версии
            const locks = RxModLocks.read(modpackPath);
            if (locks.length) {
                const oldByProject = new Map((manifest.files || []).map(file => [RxModLocks.projectOfUrl(file.url), file]).filter(([project]) => project));
                unpacked.files = unpacked.files.map(file => {
                    const project = RxModLocks.projectOfUrl(file.url);
                    const old = project && oldByProject.get(project);
                    return old && RxModLocks.isLocked(modpackPath, {project}, locks) ? old : file;
                });
            }
            // Validate and merge both override trees before changing the installed pack.
            const stagePath = path.join(decompPath, ".rx-staged-overrides");
            fs.mkdirSync(stagePath, {recursive: true});
            await RxPacks.copyModrinthOverrides(decompPath, stagePath);
            rollbackRoot = path.join(decompPath, ".rx-rollback");
            fs.mkdirSync(rollbackRoot, {recursive: true});
            fs.copyFileSync(path.join(modpackPath, "manifest.json"), path.join(rollbackRoot, "manifest.json"));
            const oldIndexPath = path.join(modpackPath, "modrinth.index.json");
            if (fs.existsSync(oldIndexPath)) fs.copyFileSync(oldIndexPath, path.join(rollbackRoot, "modrinth.index.json"));
            const keep = new Set(unpacked.files.map(file => path.normalize(file.path).toLowerCase()));
            // Убранные файлы и заменённые настройки уходят в снимок — обновление можно откатить
            snap = RxSnapshots.begin(modpackPath, {kind: "pack", packId: modpackId,
                label: `${manifest.source?.packVersion || manifest.displayName} → ${unpacked.index.versionId}`});
            const backupDir = path.join(snap.dir, "files");
            let removed = 0;
            for (const oldFile of manifest.files || []) {
                const relative = RxPacks.safety().safePackPath(oldFile.path || oldFile.name || "", {allowBackslashes: true});
                if (keep.has(relative.toLowerCase())) continue;
                const fullPath = path.resolve(modpackPath, relative);
                if (!fullPath.startsWith(modpackPath + path.sep)) throw new Error("Unsafe installed pack file path");
                for (const candidate of [fullPath, `${fullPath}.disabled`]) {
                    if (!fs.existsSync(candidate)) continue;
                    if (fs.lstatSync(candidate).isSymbolicLink()) throw new Error("Pack contains a linked file");
                    RxPacks.assertSafePackTarget(modpackPath, candidate);
                    const target = path.join(backupDir, path.relative(modpackPath, candidate));
                    fs.mkdirSync(path.dirname(target), {recursive: true});
                    fs.renameSync(candidate, target);
                    movedFiles.push({from: candidate, to: target});
                    snap.removed.push(RxSnapshots.rel(modpackPath, candidate));
                    removed++;
                }
            }
            await fsExtra.copy(stagePath, modpackPath, {overwrite: true, filter: async (from, to) => {
                if (from === stagePath) return true;
                const relative = RxPacks.safety().safePackPath(path.relative(stagePath, from), {allowBackslashes: true});
                await RxPacks.assertNoLinkedFolder(to, modpackPath);
                if ((await fsPromises.lstat(from)).isFile() && !changedFiles.has(to)) {
                    const exists = await fsPromises.access(to).then(() => true, () => false);
                    const original = exists ? path.join(rollbackRoot, "overrides", relative) : null;
                    if (original) {
                        await fsPromises.mkdir(path.dirname(original), {recursive: true});
                        await fsPromises.copyFile(to, original);
                    }
                    RxSnapshots.keepCopy(snap, to);
                    changedFiles.set(to, original);
                }
                return true;
            }});

            const oldSource = manifest.source || {};
            const newSource = {...oldSource, ...source, packName: unpacked.index.name, packVersion: unpacked.index.versionId};
            const renamed = manifest.displayName !== (oldSource.defaultName || `${oldSource.packName} ${oldSource.packVersion}`);
            const displayName = renamed ? manifest.displayName
                : (newSource.title ? `${newSource.title} ${newSource.versionNumber || unpacked.index.versionId}` : `${unpacked.index.name} ${unpacked.index.versionId}`);
            RxPacks.writeModpackManifest(modpackId, {
                ...manifest,
                displayName,
                baseVersion: unpacked.baseVersion,
                files: unpacked.files,
                source: {...newSource, defaultName: renamed ? oldSource.defaultName : displayName}
            });
            await fsPromises.copyFile(unpacked.indexPath, path.join(modpackPath, "modrinth.index.json"));
            RxCollector.writeLog(`Packs: Updated ${modpackId} to ${unpacked.index.versionId} [movedToBackup=${removed}]`);
            RxSnapshots.commit(snap);
            snap = null;
            return true;
        } catch (error) {
            if (rollbackRoot) {
                try {
                    for (const [target, original] of changedFiles) {
                        if (original) fs.copyFileSync(original, target);
                        else if (fs.existsSync(target)) fs.unlinkSync(target);
                    }
                    for (const name of ["manifest.json", "modrinth.index.json"]) {
                        const original = path.join(rollbackRoot, name);
                        const target = path.join(modpackPath, name);
                        if (fs.existsSync(original)) fs.copyFileSync(original, target);
                        else if (name === "modrinth.index.json" && fs.existsSync(target)) fs.unlinkSync(target);
                    }
                    RxPacks.forgetManifest(modpackId);
                    for (const item of movedFiles.reverse()) {
                        fs.mkdirSync(path.dirname(item.from), {recursive: true});
                        fs.renameSync(item.to, item.from);
                    }
                } catch (rollbackError) {
                    rollbackFailed = true;
                    RxCollector.writeLog(`Packs: Rollback failed [pack=${modpackId}] [recovery=${rollbackRoot}] [error=${rollbackError}]`);
                }
            }
            // Файлы уже вернулись на место — пустой снимок не нужен
            if (snap && !rollbackFailed) RxSnapshots.discard(snap);
            RxCollector.writeLog(`Packs: Update failed [pack=${modpackId}] [error=${error}]`);
            return false;
        } finally {
            if (decompPath && !rollbackFailed) await fsPromises.rm(decompPath, {recursive: true, force: true}).catch(error => {
                RxCollector.writeLog(`Packs: Temporary cleanup failed [error=${error}]`);
            });
        }
    }

    // Установить обязательные зависимости для мода (включая вложенные)
    static installDependenciesList = async (deps, gameVersions, loaders, modpackId = "default", visited = new Set()) => {
        if (!Array.isArray(deps) || deps.length === 0) {
            return true;
        }

        const requiredDeps = deps.filter((dep) => !dep.dependency_type || dep.dependency_type === "required");
        for (const dep of requiredDeps) {
            let depVersion = false;
            if (dep.version_id) {
                const [success, response] = await RxRequests.get(`https://api.modrinth.com/v2/version/${encodeURIComponent(dep.version_id)}`);
                if (success) depVersion = response;
            } else if (dep.project_id) {
                const queryParams = {};
                if (Array.isArray(gameVersions) && gameVersions.length > 0) {
                    queryParams.game_versions = JSON.stringify(gameVersions);
                }
                if (Array.isArray(loaders) && loaders.length > 0) {
                    queryParams.loaders = JSON.stringify(loaders);
                }
                const query = encodeGetParams(queryParams);
                const [success, versions] = await RxRequests.get(`https://api.modrinth.com/v2/project/${encodeURIComponent(dep.project_id)}/version?${query}`);
                if (success && Array.isArray(versions) && versions.length > 0) {
                    depVersion = versions[0];
                }
            }

            if (!depVersion) {
                throw new Error(`Required dependency could not be resolved: ${dep.project_id || dep.version_id || dep.file_name || "unknown"}`);
            }
            if (visited.has(depVersion.id)) {
                continue;
            }
            visited.add(depVersion.id);

            const projectId = depVersion.project_id || dep.project_id;
            let dependencyMode = "mods";
            if (projectId) {
                const [projectSuccess, projectData] = await RxRequests.get(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}`);
                if (projectSuccess) {
                    dependencyMode = {
                        mod: "mods",
                        resourcepack: "resourcepacks",
                        shader: "shaders"
                    }[projectData.project_type] || "mods";
                }
            }

            await RxPacks.downloadModrinthVersionFile(depVersion, RxPacks.getInstallDirectory(dependencyMode, modpackId));
            await RxPacks.installDependenciesList(
                depVersion.dependencies,
                depVersion.game_versions || gameVersions,
                depVersion.loaders || loaders,
                modpackId,
                visited
            );
        }
        return true;
    }

    // Скачать ресурс по ID версии
    static downloadByVersionID = async (versionId, buttonElement = false, installPath = "") => {
        const iconUrl = buttonElement !== false
            ? $(buttonElement).closest(".packs-list > .item").find("img.icon").attr("src") || false
            : false;
        const selectedModpackId = $("#modal-installMods #packs_dirList").val() || "default";

        try {
            const [isSuccess, response] = await RxRequests.get(`https://api.modrinth.com/v2/version/${encodeURIComponent(versionId)}`);
            if (!isSuccess) {
                throw new Error("Failed to load Modrinth version metadata");
            }

            const downloadDirectory = RxPacks.getInstallDirectory(packs_currentMode, selectedModpackId, installPath);
            const downloadedFile = await RxPacks.downloadModrinthVersionFile(response, downloadDirectory);

            if (packs_currentMode === "modpacks") {
                RxFlyout.setText(MESSAGES.commons.installing);
                await RxFlyout.changeMode("spinner");
                const imported = await RxPacks.importModrinthPack(downloadedFile, iconUrl);
                if (fs.existsSync(downloadedFile)) {
                    fs.unlinkSync(downloadedFile);
                }
                if (!imported) {
                    throw new Error("Failed to import Modrinth modpack");
                }
                RxVersionsUI.loadVersions();
            } else if (!installPath && RxConfig.read("autoInstallDeps", true) === true) {
                await RxPacks.installDependenciesList(
                    response.dependencies,
                    response.game_versions,
                    response.loaders,
                    selectedModpackId,
                    new Set([response.id])
                );
            }

            RxToasts.create(response.name, "download_done", MESSAGES.packs.catalog.installed, {system: "downloads"});
            await RxPacksUI.reloadAll(true, false, true);
            return true;
        } catch (error) {
            console.error(error);
            RxCollector.writeLog(`Modrinth install failed [version=${versionId}] [error=${error}]`);
            RxToasts.create(MESSAGES.packs.catalog.installFailed, "error", error.message, {system: "downloads"});
            return false;
        } finally {
            await RxFlyout.changeMode("idle");
        }
    }

    // Импортировать пак с Modrinth (.mrpack) через диалог выбора
    static importModrinthPackDialog = async () => {
        let result = await ipcRenderer.invoke("open-dialog", {
            properties: ["dontAddToRecent"],
            filters: [{name: ".mrpack", extensions: ["mrpack"]}],
        });
        if (result === false) {
            return false;
        }
        return await RxPacks.importModrinthPack(result[0]);
    }

    // Экспортировать пак в zip-файл
    static exportModpack = async (modpackId) => {
        let result = await ipcRenderer.invoke("save-dialog", {
            properties: ["dontAddToRecent"],
            filters: [{name: ".zip", extensions: ["zip"]}],
        });
        if (result === false) {
            return false;
        }
        let modpackPath = path.join(GAME_DATA, "modpacks", modpackId);
        RxToasts.create(MESSAGES.packManager.exportStarted, "upgrade", path.basename(result));
        await RxUtils.compressDirectory(result, modpackPath);
        RxToasts.create(MESSAGES.packManager.exportCompleted, "upgrade", path.basename(result));
        return true;
    }

    // Импортировать пак из файла
    static importModpack = async () => {
        let result = await ipcRenderer.invoke("open-dialog", {
            properties: ["dontAddToRecent"],
            filters: [{name: ".zip", extensions: ["zip"]}],
        });
        if (result === false) {
            return false;
        }
        let unpackPath = path.join(GAME_DATA, "modpacks");
        RxToasts.create(MESSAGES.packManager.importStarted, "download", path.basename(result[0]));
        await RxUtils.unpackArchive(result[0], unpackPath);
        RxToasts.create(MESSAGES.packManager.importCompleted, "download", path.basename(result[0]));
        await RxPacksUI.reloadAll(true, true, true);
        return true;
    }

    // Сменить иконку пака
    static changePackIcon = async (modpackId) => {
        if (!RxPacks.isModpackExists(modpackId)) {
            return false;
        }

        let result = await ipcRenderer.invoke("open-dialog", {
            properties: ["dontAddToRecent"],
            filters: [{name: ".png", extensions: ["png"]}],
        });

        if (result === false) {
            return false;
        }

        // Сначала картинка, потом отметка о ней: если файл не скопировался, у сборки остаётся прежняя иконка
        await fsPromises.copyFile(result[0], path.join(GAME_DATA, "modpacks", modpackId, "icon.png"));
        RxBlockIcons.forgetIconStamp(modpackId);
        const modpackData = {...RxPacks.getModpackManifest(modpackId), icon: "pack", blockIcon: undefined};
        RxPacks.writeModpackManifest(modpackId, modpackData);
        RxPackManagerUI.loadModpackIcon(modpackData);
        RxPacksUI.refreshDirectorySelect();
        return true;
    }

    // Умная миграция сборки на другую версию Minecraft (с откатом через RxSnapshots и пакетным обновлением модов Modrinth)
    static migrateVersion = async (packId, targetVersionId, {onProgress = null} = {}) => {
        if (!RxPacks.isSafePackId(packId)) throw new Error("Invalid modpack ID");
        const manifest = RxPacks.getModpackManifest(packId);
        if (!manifest) throw new Error("Modpack not found");
        const parsed = typeof RxVersionsManager !== "undefined"
            ? RxVersionsManager.parseVersionID(targetVersionId)
            : {type: String(targetVersionId).split("-")[0], name: String(targetVersionId).split("-").slice(1).join("-")};
        if (!parsed.type || !parsed.name) throw new Error("Invalid target version");

        const fromVersion = manifest.baseVersion?.full || "";
        if (fromVersion === targetVersionId) return {updated: 0, disabled: 0, kept: 0, incompatible: [], fromVersion, toVersion: targetVersionId};

        return RxPacks.withPackFiles(packId, async () => {
            const packDir = path.join(GAME_DATA, "modpacks", packId);
            const modsDir = path.join(packDir, "mods");
            const snap = typeof RxSnapshots !== "undefined"
                ? RxSnapshots.begin(packDir, {kind: "migrate", label: `${fromVersion} → ${targetVersionId}`, packId})
                : null;

            const updated = [];
            const incompatible = [];
            let kept = 0;
            try {
                const modFiles = fs.existsSync(modsDir)
                    ? (await fsPromises.readdir(modsDir)).filter(name => /\.jar$/i.test(name)).map(name => ({name, file: path.join(modsDir, name)}))
                    : [];

                const loaders = ["fabric", "forge", "neoforge", "quilt"].includes(parsed.type)
                    ? (typeof RxModrinthCatalog !== "undefined" ? RxModrinthCatalog.loadersFor(parsed.type) : [parsed.type])
                    : [];

                // Хешируем моды параллельно (4 потока)
                const hashes = new Map(); // sha1 → {name, file}
                let cursor = 0;
                const hashWorker = async () => {
                    while (cursor < modFiles.length) {
                        const item = modFiles[cursor++];
                        try {
                            const h = typeof RxModStore !== "undefined"
                                ? await RxModStore.hashFile(item.file)
                                : await RxModrinthCatalog.sha1(item.file);
                            if (h) hashes.set(h, item);
                        } catch (_) {}
                    }
                };
                await Promise.all(Array.from({length: Math.min(4, modFiles.length)}, hashWorker));

                // Одним пакетным запросом забираем совместимые версии под новую версию MC
                let matched = {};
                if (hashes.size && loaders.length && typeof RxModrinthCatalog !== "undefined") {
                    try {
                        matched = await RxModrinthCatalog.call("POST", "/version_files/update", {
                            hashes: [...hashes.keys()],
                            algorithm: "sha1",
                            loaders,
                            game_versions: [parsed.name]
                        }) || {};
                    } catch (error) {
                        RxCollector.writeLog(`Migrate: Modrinth batch update failed [pack=${packId}] [error=${error?.message || error}]`);
                        throw error;
                    }
                }

                const byFile = new Map();
                for (const [sha1, item] of hashes.entries()) {
                    const ver = matched[sha1];
                    const primary = ver && typeof RxModrinthCatalog !== "undefined" ? RxModrinthCatalog.primaryFile(ver) : null;
                    byFile.set(item.name, primary ? {sha1, version: ver, file: primary} : null);
                }

                const nextFilesList = Array.isArray(manifest.files) ? manifest.files.map(f => ({...f})) : [];
                let done = 0;
                const total = modFiles.length;

                // Загружаем совместимые обновления в 4 потока, несовместимые — аккуратно отключаем (.disabled)
                let dlIdx = 0;
                const migrateWorker = async () => {
                    while (dlIdx < modFiles.length) {
                        const item = modFiles[dlIdx++];
                        const target = byFile.get(item.name);
                        if (target && target.file) {
                            const sameHash = String(target.file.hashes?.sha1 || "").toLowerCase() === target.sha1;
                            if (sameHash) {
                                kept++;
                            } else {
                                try {
                                    if (snap && path.basename(String(target.file.filename || "")).toLowerCase() === item.name.toLowerCase()) {
                                        RxSnapshots.keepCopy(snap, item.file);
                                    }
                                    const newName = await RxModrinthCatalog.download(target.file, modsDir);
                                    const newFile = path.join(modsDir, newName);
                                    if (snap && newName.toLowerCase() !== item.name.toLowerCase()) RxSnapshots.added(snap, newFile);
                                    if (newName.toLowerCase() !== item.name.toLowerCase() && fs.existsSync(item.file)) {
                                        if (snap) RxSnapshots.moveOut(snap, item.file);
                                        else await fsPromises.unlink(item.file).catch(() => {});
                                    }
                                    const oldKey = RxPacks.modKey(`mods/${item.name}`);
                                    const entry = nextFilesList.find(f => RxPacks.modKey(f.path || f.name || "") === oldKey);
                                    if (entry) {
                                        Object.assign(entry, {
                                            path: `mods/${newName}`,
                                            name: newName,
                                            url: target.file.url,
                                            size: target.file.size,
                                            hashes: {...(target.file.hashes?.sha1 ? {sha1: target.file.hashes.sha1} : {}), ...(target.file.hashes?.sha512 ? {sha512: target.file.hashes.sha512} : {})}
                                        });
                                    }
                                    updated.push({from: item.name, to: newName, version: target.version.version_number || ""});
                                } catch (error) {
                                    RxCollector.writeLog(`Migrate: Download failed [mod=${item.name}] [error=${error?.message || error}]`);
                                    if (snap) RxSnapshots.keepCopy(snap, item.file);
                                    const disabledPath = `${item.file}.disabled`;
                                    try {
                                        await fsPromises.rename(item.file, disabledPath);
                                        if (snap) RxSnapshots.added(snap, disabledPath);
                                        incompatible.push(item.name);
                                    } catch (_) {}
                                }
                            }
                        } else if (loaders.length) {
                            // Нет версии на Modrinth под новую версию MC — отключаем, чтобы игра не падала при старте
                            if (snap) RxSnapshots.keepCopy(snap, item.file);
                            const disabledPath = `${item.file}.disabled`;
                            try {
                                await fsPromises.rename(item.file, disabledPath);
                                if (snap) RxSnapshots.added(snap, disabledPath);
                                incompatible.push(item.name);
                            } catch (_) {}
                        }
                        done++;
                        if (typeof onProgress === "function") onProgress(done, total, item.name);
                    }
                };
                await Promise.all(Array.from({length: Math.min(4, Math.max(1, modFiles.length))}, migrateWorker));

                const nextBase = {full: targetVersionId, type: parsed.type, number: parsed.name};
                RxPacks.writeModpackManifest(packId, {
                    ...manifest,
                    baseVersion: nextBase,
                    files: nextFilesList
                });
                if (snap) RxSnapshots.commit(snap);
                return {
                    updated: updated.length,
                    disabled: incompatible.length,
                    kept,
                    incompatible,
                    updatedMods: updated,
                    fromVersion,
                    toVersion: targetVersionId
                };
            } catch (error) {
                // Часть модов уже перенесена в снимок: выбросить его — значит потерять их. Сохраняем, чтобы можно было откатиться
                if (snap && (snap.removed.length || snap.replaced.length || snap.added.length)) RxSnapshots.commit(snap);
                else if (snap) RxSnapshots.discard(snap);
                throw error;
            }
        });
    };
}
