// Файлы игры перед запуском: библиотеки и ассеты качаются заранее, параллельно, с проверкой SHA-1, повторами
// и запасными источниками. MCLC потом находит готовые файлы и пропускает их (сам он качает их по одному).
// Источники: серверы Mojang, зеркало RxLauncher и BMCLAPI. «auto» — ядро (mirrors.rs) проверяет все и ставит
// самый быстрый рабочий первым; явный выбор в настройках ставит источник первым, остальные остаются запасными.
class RxGameFiles {
    static CONCURRENCY = 24;
    static SOURCES = ["auto", "official", "rx", "bmclapi"];
    static MIRROR_IDS = ["official", "rx", "bmclapi"];
    // Хост → путь на зеркале (как в mirrors.rs)
    static MIRRORS = {
        rx: {base: "https://rxlauncher.xyz/mirror", paths: {
            "resources.download.minecraft.net": "/assets", "libraries.minecraft.net": "/libraries",
            "piston-meta.mojang.com": "/piston-meta", "piston-data.mojang.com": "/piston-data",
            "launchermeta.mojang.com": "/launchermeta", "launcher.mojang.com": "/launcher",
            "meta.fabricmc.net": "/fabric-meta", "maven.fabricmc.net": "/fabric-maven",
            "meta.quiltmc.org": "/quilt-meta", "maven.quiltmc.org": "/quilt-maven",
            "maven.minecraftforge.net": "/forge-maven", "files.minecraftforge.net": "/forge-files", "maven.neoforged.net": "/neoforge-maven"
        }},
        bmclapi: {base: "https://bmclapi2.bangbang93.com", paths: {
            "resources.download.minecraft.net": "/assets", "libraries.minecraft.net": "/maven",
            "piston-meta.mojang.com": "", "piston-data.mojang.com": "", "launchermeta.mojang.com": "", "launcher.mojang.com": "",
            "meta.fabricmc.net": "/fabric-meta", "maven.fabricmc.net": "/maven", "maven.minecraftforge.net": "/maven", "maven.neoforged.net": "/maven"
        }, strip: {"maven.neoforged.net": "/releases"}}
    };
    // Порядок попыток от ядра (обновляется refreshOrder), до первого ответа — по умолчанию
    static order = ["official", "rx", "bmclapi"];
    static status = null;

    static source = () => {
        const value = RxConfig.read("downloadSource", "auto");
        if (value === "mirror") return "bmclapi";
        return RxGameFiles.SOURCES.includes(value) ? value : "auto";
    };

    // Тот же файл на зеркале (null, если у зеркала такого нет)
    static mirrorUrl = (url, id = "bmclapi") => {
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== "https:") return null;
            if (id === "official") return url;
            const mirror = RxGameFiles.MIRRORS[id];
            const prefix = mirror?.paths[parsed.hostname];
            if (prefix === undefined) return null;
            const strip = mirror.strip?.[parsed.hostname];
            const pathname = strip && parsed.pathname.startsWith(strip) ? parsed.pathname.slice(strip.length) : parsed.pathname;
            return `${mirror.base}${prefix}${pathname}${parsed.search}`;
        } catch (_) {
            return null;
        }
    };

    // Все адреса файла в порядке попыток
    static urls = (url, source = RxGameFiles.source()) => {
        if (source === "mirror") source = "bmclapi";
        let ids = RxGameFiles.order.filter(id => RxGameFiles.MIRROR_IDS.includes(id));
        if (source !== "auto") ids = [source, ...ids.filter(id => id !== source)];
        const list = [];
        for (const id of ids) {
            const candidate = RxGameFiles.mirrorUrl(url, id);
            if (candidate && !list.includes(candidate)) list.push(candidate);
        }
        return list.length ? list : [url];
    };

    // Основная, запасная и все адреса с учётом выбранного источника
    static routes = (url, source = RxGameFiles.source()) => {
        const urls = RxGameFiles.urls(url, source);
        return {url: urls[0], fallbackUrl: urls[1] || null, urls};
    };

    // Спросить ядро, какие источники работают (кэш в ядре — 20 минут; force — проверить заново)
    static refreshing = null;
    static refreshOrder = (force = false) => {
        if (force || !RxGameFiles.refreshing) {
            const work = RxGameFiles.askOrder(force).finally(() => { if (RxGameFiles.refreshing === work) RxGameFiles.refreshing = null; });
            RxGameFiles.refreshing = work;
        }
        return RxGameFiles.refreshing;
    };

    static askOrder = async (force) => {
        try {
            const status = await RxHttp.bridge().value("http.mirrors", {source: RxGameFiles.source(), force});
            if (Array.isArray(status?.order) && status.order.length) RxGameFiles.order = status.order.filter(id => RxGameFiles.MIRROR_IDS.includes(id));
            RxGameFiles.status = status || null;
        } catch (error) {
            if (typeof RxCollector !== "undefined") RxCollector.writeLog(`GameFiles: mirror check failed [error=${error.message}]`);
        }
        return RxGameFiles.status;
    };

    static osName = () => ({win32: "windows", darwin: "osx"})[process.platform] || "linux";

    // Правила библиотеки из манифеста: последнее подходящее правило решает, нужна ли она на этой ОС
    static libraryAllowed = (library, osName = RxGameFiles.osName(), arch = process.arch) => {
        if (!Array.isArray(library?.rules) || !library.rules.length) return true;
        let allowed = false;
        for (const rule of library.rules) {
            if (rule?.features) continue;
            const os = rule?.os;
            const matches = !os || ((!os.name || os.name === osName) && (!os.arch || os.arch === (arch === "ia32" ? "x86" : arch)));
            if (matches) allowed = rule.action === "allow";
        }
        return allowed;
    };

    // "group:artifact:version[:classifier][@ext]" → путь в Maven-репозитории
    static mavenPath = (name) => {
        const [coords, extension = "jar"] = String(name || "").split("@");
        const [group, artifact, version, classifier] = coords.split(":");
        if (!group || !artifact || !version) return null;
        const file = `${artifact}-${version}${classifier ? `-${classifier}` : ""}.${extension}`;
        const parts = [...group.split("."), artifact, version, file];
        if (parts.some(part => !part || part === "." || part === ".." || /[\\/:*?"<>|]/.test(part))) return null;
        return parts.join("/");
    };

    // Путь внутри папки; null, если он выходит за её пределы
    static inside = (base, relative) => {
        const target = path.resolve(base, relative);
        const rel = path.relative(base, target);
        return rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? target : null;
    };

    // У ассетов тысячи файлов в 256 папках. Ядро отдаёт размеры всей папки одним асинхронным вызовом.
    static missingFiles = async (items) => {
        const folders = new Map();
        for (const item of items) {
            const dir = path.dirname(item.path);
            if (!folders.has(dir)) folders.set(dir, []);
            folders.get(dir).push(item);
        }
        const missing = new Set();
        const pending = folders.entries();
        const worker = async () => {
            for (const [dir, files] of pending) {
                let entries;
                if (files.length > 1 && typeof fsPromises.rxList === "function") {
                    try {
                        entries = new Map((await fsPromises.rxList(dir)).map(entry => [entry.name, entry]));
                    } catch (error) {
                        if (error.code === "ENOENT") {
                            files.forEach(item => missing.add(item));
                            continue;
                        }
                    }
                }
                for (const item of files) {
                    const entry = entries?.get(path.basename(item.path));
                    let size = entry?.kind === "file" ? entry.size : 0;
                    // Список может быть усечён. Для ссылок и не найденных по имени файлов проверяем исходный путь.
                    if (!entry || entry.kind === "symlink") {
                        try {
                            const stat = await fsPromises.stat(item.path);
                            size = stat.isFile() ? stat.size : 0;
                        } catch (_) { size = 0; }
                    }
                    if (!size || (item.size > 0 && size !== item.size)) missing.add(item);
                }
            }
        };
        await Promise.all(Array.from({length: Math.min(folders.size, RxGameFiles.CONCURRENCY)}, worker));
        return items.filter(item => missing.has(item));
    };

    static libraryItems = (libraries, libraryRoot, source) => {
        const items = [];
        for (const library of Array.isArray(libraries) ? libraries : []) {
            if (!RxGameFiles.libraryAllowed(library)) continue;
            const artifact = library?.downloads?.artifact;
            let relative, url, sha1, size;
            if (artifact?.url && artifact?.path) {
                ({url, sha1, size} = artifact);
                relative = artifact.path;
            } else if (typeof library?.url === "string" && library.name) {
                relative = RxGameFiles.mavenPath(library.name);
                if (!relative) continue;
                url = `${library.url.replace(/\/?$/, "/")}${relative}`;
                ({sha1, size} = library);
            } else {
                continue;
            }
            const target = RxGameFiles.inside(libraryRoot, relative);
            if (!target || !/^https:\/\//i.test(url)) continue;
            items.push({...RxGameFiles.routes(url, source), path: target, size: Number(size) || 0,
                hashes: typeof sha1 === "string" ? {sha1} : {}, displayName: path.basename(target)});
        }
        return items;
    };

    // Всё, чего не хватает для запуска: библиотеки версии и загрузчика, индекс и объекты ассетов
    static collect = async (config, source = RxGameFiles.source()) => {
        const number = config?.version?.number;
        if (typeof number !== "string" || !number) return [];
        await RxGameFiles.refreshOrder();
        const manifest = await RxVersionsManager.getVersionManifest(number);
        if (!manifest || !manifest.assetIndex?.url) return [];

        const root = path.resolve(config.root || GAME_DATA);
        const libraryRoot = path.resolve(config.overrides?.libraryRoot || path.join(root, "libraries"));
        const items = RxGameFiles.libraryItems(manifest.libraries, libraryRoot, source);
        const custom = config.version.custom;
        if (typeof custom === "string" && custom) {
            try {
                const customJson = JSON.parse(fs.readFileSync(path.join(root, "versions", custom, `${custom}.json`), "utf8"));
                items.push(...RxGameFiles.libraryItems(customJson.libraries, libraryRoot, source));
            } catch (_) {}
        }

        // Индекс ассетов MCLC хранит под именем версии загрузчика, если она есть
        const assetRoot = path.resolve(config.overrides?.assetRoot || path.join(root, "assets"));
        const indexPath = path.join(assetRoot, "indexes", `${custom || number}.json`);
        const indexHashes = manifest.assetIndex.sha1 ? {sha1: manifest.assetIndex.sha1} : {};
        if (!(await RxHttp.isFileValid(indexPath, indexHashes))) {
            const urls = RxGameFiles.urls(manifest.assetIndex.url, source);
            for (let i = 0; i < urls.length; i++) {
                try {
                    await RxHttp.download(urls[i], indexPath, {hashes: indexHashes});
                    break;
                } catch (error) {
                    if (i === urls.length - 1) throw error;
                }
            }
        }
        const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
        const seen = new Set();
        for (const object of Object.values(index?.objects || {})) {
            const hash = String(object?.hash || "").toLowerCase();
            if (!/^[0-9a-f]{40}$/.test(hash) || seen.has(hash)) continue;
            seen.add(hash);
            items.push({...RxGameFiles.routes(`https://resources.download.minecraft.net/${hash.slice(0, 2)}/${hash}`, source),
                path: path.join(assetRoot, "objects", hash.slice(0, 2), hash), size: Number(object.size) || 0, hashes: {sha1: hash}, displayName: hash});
        }

        const unique = new Map();
        items.forEach(item => unique.set(item.path.toLowerCase(), item));
        return RxGameFiles.missingFiles([...unique.values()]);
    };

    // false — подготовить не вышло или запуск отменили (тогда ядро докачает само либо запуск остановится).
    // Если связь так и не появилась, игрок выбирает: повторить, повторить через зеркало или запускать как есть
    static prepare = async (config, source = RxGameFiles.source()) => {
        const started = Date.now();
        let items = [];
        try {
            items = await RxGameFiles.collect(config, source);
            if (!items.length) return true;
            RxCollector.writeLog(`GameFiles: Downloading ${items.length} files [source=${source}] [order=${RxGameFiles.order.join(",")}]`);
            await RxDownloader.downloadMany(items, MESSAGES.starter.gameFiles || "Minecraft", RxGameFiles.CONCURRENCY);
            RxCollector.writeLog(`GameFiles: Done in ${Math.round((Date.now() - started) / 1000)} s`);
            return true;
        } catch (error) {
            RxCollector.writeLog(`GameFiles: Prefetch failed [source=${source}] [files=${items.length}] [error=${error.message}]`);
            if (typeof RxStarter !== "undefined" && RxStarter.cancelRequested) return false;
            const choice = await RxGameFiles.askRetry(error);
            if (choice === "retry") return RxGameFiles.prepare(config, source);
            if (choice === "mirror") {
                // Перепроверяем источники и берём первое зеркало, отличное от текущего
                await RxGameFiles.refreshOrder(true);
                const next = RxGameFiles.order.find(id => id !== "official" && id !== source) || "rx";
                return RxGameFiles.prepare(config, next);
            }
            return false;
        }
    };

    static askRetry = async (error) => {
        if (typeof RxDialog === "undefined") return "continue";
        const t = MESSAGES.starter.netFail || {};
        // Нет доступа к папке игры — это не интернет: подсказка другая
        const local = RxDownloader.isLocalError(error);
        const result = await RxDialog.open({
            icon: local ? "folder_off" : "wifi_off",
            title: local ? (t.deniedTitle || "Нет доступа к папке игры") : (t.title || "Не получилось скачать файлы игры"),
            text: local ? (t.deniedText || "Лаунчер не может записать файлы игры: папка защищена, занята антивирусом или на диске нет места. Проверьте папку игры в настройках")
                : (t.text || "Интернет обрывается или сервер Mojang не отвечает. Уже скачанное сохранено — повтор продолжит с того же места"),
            items: error?.file ? [{icon: "description", title: t.file || "Файл", text: String(error.file)}] : [],
            buttons: [
                {id: "continue", text: t.continue || "Запустить как есть"},
                {id: "mirror", text: t.mirror || "Через зеркало", icon: "alt_route"},
                {id: "retry", text: t.retry || "Повторить", icon: "refresh", primary: true}
            ]
        });
        return result?.button || "continue";
    };
}
