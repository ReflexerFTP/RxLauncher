// Контентно-адресуемое хранилище модов на базе NTFS Hardlinks:
// одинаковые .jar/.zip не дублируют место на диске между сборками, при этом каждая сборка остаётся независимой
class RxModStore {
    static IMMUTABLE_EXT = /\.(?:jar|zip)$/i;
    static LINKABLE_DIRS = new Set(["mods", "shaderpacks", "resourcepacks"]);

    static dir = () => path.join(GAME_DATA, "cache", "mod-store");
    static ledgerPath = () => path.join(RxModStore.dir(), "linked.json");
    static isLinkable = (filePath) => RxModStore.IMMUTABLE_EXT.test(String(filePath || ""));

    static entryPath = (sha1, ext = ".jar") => {
        const clean = String(sha1 || "").trim().toLowerCase();
        if (!/^[0-9a-f]{40}$/.test(clean)) return "";
        const safeExt = /^\.[a-z0-9]{1,8}$/i.test(ext) ? ext.toLowerCase() : ".jar";
        return path.join(RxModStore.dir(), clean.slice(0, 2), `${clean}${safeExt}`);
    };

    static hashFile = async (filePath) => {
        // Сначала фоновый путь: синхронный хеш сотен модов подряд замораживал окно
        if (typeof RxHttp !== "undefined" && typeof RxHttp.hashFile === "function") {
            const hash = String(await RxHttp.hashFile(filePath, "sha1") || "").toLowerCase();
            if (hash) return hash;
        }
        if (typeof fs.hashFileSync === "function") {
            return String(fs.hashFileSync(filePath, "sha1") || "").toLowerCase();
        }
        const data = await fsPromises.readFile(filePath);
        return crypto.createHash("sha1").update(data).digest("hex");
    };

    static yieldTick = () => new Promise(resolve => setTimeout(resolve, 0));

    // Жёсткая ссылка для неизменяемых архивов (.jar/.zip), иначе или при ошибке ФС (exFAT/другой диск) — обычное копирование
    static linkOrCopy = async (from, to, {force = true, allowLink = true} = {}) => {
        const src = path.resolve(from);
        const dst = path.resolve(to);
        if (src.toLowerCase() === dst.toLowerCase()) return "same";
        await fsPromises.mkdir(path.dirname(dst), {recursive: true});

        if (allowLink && RxModStore.isLinkable(src) && RxModStore.isLinkable(dst)) {
            try {
                const st = await fsPromises.lstat(src);
                if (st.isFile() && !st.isSymbolicLink()) {
                    const tmp = `${dst}.rxlink-${crypto.randomUUID().slice(0, 8)}`;
                    try {
                        if (typeof fsPromises.link === "function") await fsPromises.link(src, tmp);
                        else if (typeof fs.linkSync === "function") fs.linkSync(src, tmp);
                        else throw new Error("no-link");
                        if (force && fs.existsSync(dst)) {
                            try { await fsPromises.unlink(dst); } catch (_) {}
                        }
                        await fsPromises.rename(tmp, dst);
                        return "linked";
                    } catch (_) {
                        try { if (fs.existsSync(tmp)) await fsPromises.unlink(tmp); } catch (_) {}
                    }
                }
            } catch (_) {}
        }

        await fsPromises.copyFile(src, dst);
        return "copied";
    };

    // Поместить файл в сборку прямо из локального хранилища, если хеш уже есть и сходится
    static placeFromCache = async (sha1, targetPath, ext = ".jar") => {
        const clean = String(sha1 || "").trim().toLowerCase();
        const cached = RxModStore.entryPath(clean, ext);
        if (!cached || !fs.existsSync(cached)) return false;
        try {
            const st = await fsPromises.lstat(cached);
            if (!st.isFile() || st.isSymbolicLink() || st.size === 0) return false;
            const actual = await RxModStore.hashFile(cached);
            if (actual !== clean) {
                await fsPromises.unlink(cached).catch(() => {});
                return false;
            }
            const mode = await RxModStore.linkOrCopy(cached, targetPath, {force: true});
            return mode === "linked" || mode === "copied" || mode === "same";
        } catch (_) {
            return false;
        }
    };

    // Сохранить проверенный файл в хранилище и привязать его в целевую папку жёсткой ссылкой
    static storeAndPlace = async (sourcePath, targetPath, sha1 = "") => {
        const ext = path.extname(targetPath) || path.extname(sourcePath) || ".jar";
        let hash = String(sha1 || "").trim().toLowerCase();
        if (!/^[0-9a-f]{40}$/.test(hash)) {
            hash = await RxModStore.hashFile(sourcePath);
        }
        const cached = RxModStore.entryPath(hash, ext);
        if (cached) {
            try {
                // Файл в хранилище связан с модами в сборках: если его испортили на месте, берём свежую копию
                if (fs.existsSync(cached) && await RxModStore.hashFile(cached) !== hash) await fsPromises.unlink(cached);
                if (!fs.existsSync(cached)) {
                    await fsPromises.mkdir(path.dirname(cached), {recursive: true});
                    const tmp = `${cached}.${crypto.randomUUID().slice(0, 8)}.tmp`;
                    try {
                        await fsPromises.copyFile(sourcePath, tmp);
                        await fsPromises.rename(tmp, cached);
                    } catch (_) {
                        await fsPromises.unlink(tmp).catch(() => {});
                    }
                }
                if (fs.existsSync(cached)) {
                    const mode = await RxModStore.linkOrCopy(cached, targetPath, {force: true});
                    return {sha1: hash, mode, cached};
                }
            } catch (_) {}
        }
        const mode = await RxModStore.linkOrCopy(sourcePath, targetPath, {force: true, allowLink: false});
        return {sha1: hash, mode, cached: ""};
    };

    // Быстрое клонирование сборки: .jar/.zip в mods/shaderpacks/resourcepacks — жёсткими ссылками, конфиги и миры — отдельными копиями
    static copyTreeSmart = async (sourceDir, destDir, skipTop = new Set()) => {
        const root = path.resolve(sourceDir);
        const dest = path.resolve(destDir);
        const queue = [{src: root, dst: dest, relTop: ""}];
        let processed = 0;
        let linked = 0;
        let copied = 0;

        while (queue.length) {
            const current = queue.shift();
            await fsPromises.mkdir(current.dst, {recursive: true});
            const entries = await fsPromises.readdir(current.src, {withFileTypes: true});
            for (const entry of entries) {
                const name = entry.name;
                const relTop = current.relTop || name.toLowerCase();
                if (!current.relTop && skipTop.has(relTop)) continue;
                const srcItem = path.join(current.src, name);
                const dstItem = path.join(current.dst, name);
                let st;
                try { st = await fsPromises.lstat(srcItem); } catch (_) { continue; }
                if (st.isSymbolicLink()) continue;
                if (st.isDirectory()) {
                    queue.push({src: srcItem, dst: dstItem, relTop});
                } else if (st.isFile()) {
                    const allowLink = RxModStore.LINKABLE_DIRS.has(relTop) && RxModStore.isLinkable(name);
                    const mode = await RxModStore.linkOrCopy(srcItem, dstItem, {force: true, allowLink});
                    if (mode === "linked") linked++;
                    else copied++;
                    processed++;
                    if (processed % 16 === 0) await RxModStore.yieldTick();
                }
            }
        }
        return {linked, copied};
    };

    static readLedger = () => {
        try {
            const raw = fs.readFileSync(RxModStore.ledgerPath(), "utf8");
            const data = JSON.parse(raw);
            return data && typeof data === "object" ? data : {};
        } catch (_) {
            return {};
        }
    };

    static writeLedger = async (ledger) => {
        try {
            await fsPromises.mkdir(RxModStore.dir(), {recursive: true});
            const tmp = `${RxModStore.ledgerPath()}.tmp`;
            await fsPromises.writeFile(tmp, JSON.stringify(ledger));
            await fsPromises.rename(tmp, RxModStore.ledgerPath());
        } catch (_) {}
    };

    // Дедупликация одинаковых .jar/.zip во всех сборках через NTFS Hardlinks
    static deduplicateAll = async (onProgress = null) => {
        const packsRoot = path.join(GAME_DATA, "modpacks");
        if (!fs.existsSync(packsRoot)) return {scanned: 0, duplicates: 0, linked: 0, savedBytes: 0, supported: true};

        const files = [];
        let packNames = [];
        try { packNames = await fsPromises.readdir(packsRoot); } catch (_) { return {scanned: 0, duplicates: 0, linked: 0, savedBytes: 0, supported: true}; }

        for (const pack of packNames) {
            if (pack.startsWith(".")) continue;
            for (const sub of RxModStore.LINKABLE_DIRS) {
                const subDir = path.join(packsRoot, pack, sub);
                let items = [];
                try { items = await fsPromises.readdir(subDir); } catch (_) { continue; }
                for (const name of items) {
                    if (!RxModStore.isLinkable(name)) continue;
                    const full = path.join(subDir, name);
                    try {
                        const st = await fsPromises.lstat(full);
                        if (st.isFile() && !st.isSymbolicLink() && st.size > 0) {
                            files.push({path: full, size: st.size, ext: path.extname(name).toLowerCase()});
                        }
                    } catch (_) {}
                }
            }
        }

        const ledger = RxModStore.readLedger();
        const groups = new Map(); // sha1 → [{path, size, ext}]
        let scanned = 0;

        for (const item of files) {
            try {
                const sha1 = await RxModStore.hashFile(item.path);
                if (!/^[0-9a-f]{40}$/.test(sha1)) continue;
                const list = groups.get(sha1) || [];
                list.push(item);
                groups.set(sha1, list);
                scanned++;
                if (typeof onProgress === "function" && scanned % 8 === 0) onProgress(scanned, files.length);
                if (scanned % 8 === 0) await RxModStore.yieldTick();
            } catch (_) {}
        }

        let duplicates = 0;
        let linked = 0;
        let savedBytes = 0;
        let supported = true;

        for (const [sha1, list] of groups.entries()) {
            if (list.length < 2) continue;
            duplicates += list.length - 1;
            const ext = list[0].ext || ".jar";
            const cached = RxModStore.entryPath(sha1, ext);
            if (!cached) continue;
            try {
                if (!fs.existsSync(cached)) {
                    await fsPromises.mkdir(path.dirname(cached), {recursive: true});
                    // Первую копию привязываем к хранилищу (без лишней копии блоков, если ФС поддерживает)
                    const seedMode = await RxModStore.linkOrCopy(list[0].path, cached, {force: true});
                    if (seedMode !== "linked") {
                        await fsPromises.copyFile(list[0].path, cached);
                    } else {
                        ledger[list[0].path.toLowerCase()] = {sha1, size: list[0].size};
                    }
                }
            } catch (_) {
                continue;
            }

            for (let i = 0; i < list.length; i++) {
                const item = list[i];
                const key = item.path.toLowerCase();
                if (ledger[key]?.sha1 === sha1 && ledger[key]?.size === item.size) continue;
                const tmp = `${item.path}.rxlink-${crypto.randomUUID().slice(0, 8)}`;
                try {
                    if (typeof fsPromises.link === "function") await fsPromises.link(cached, tmp);
                    else if (typeof fs.linkSync === "function") fs.linkSync(cached, tmp);
                    else { supported = false; break; }
                    // Мод не удаляется, пока ссылка не встала на его место: раньше сбой между двумя шагами терял файл
                    const old = `${tmp}.old`;
                    await fsPromises.rename(item.path, old);
                    try {
                        await fsPromises.rename(tmp, item.path);
                    } catch (error) {
                        await fsPromises.rename(old, item.path);
                        throw error;
                    }
                    await fsPromises.unlink(old).catch(() => {});
                    ledger[key] = {sha1, size: item.size};
                    if (i > 0) {
                        linked++;
                        savedBytes += item.size;
                    }
                } catch (_) {
                    await fsPromises.unlink(tmp).catch(() => {});
                    supported = false;
                    break;
                }
            }
            if (!supported) break;
        }

        await RxModStore.writeLedger(ledger);
        return {scanned, duplicates, linked, savedBytes, supported};
    };
}
