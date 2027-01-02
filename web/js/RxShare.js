// «Играть вместе»: код сборки для друга, приглашение на сервер и экспорт в .mrpack.
// В код попадают только версии Modrinth (ID файлов), поэтому он короткий и проверяемый: друг скачает те же файлы по хешам
class RxShare {
    static PREFIX = "RX1-";
    static API = "https://api.modrinth.com/v2";
    static DIRS = {m: "mods", r: "resourcepacks", s: "shaderpacks"};
    static LOADERS = ["vanilla", "fabric", "quilt", "forge", "forgeOptiFine", "neoforge"];
    static MAX_FILES = 600;
    static HISTORY_KEY = "togetherHistory";

    // Что делимся: версия или сборка → название, версия игры, загрузчик и папка с модами
    static describe = (versionId) => {
        const parsed = RxVersionsManager.parseVersionID(versionId);
        if (parsed.type === "pack") {
            const manifest = RxPacks.getModpackManifest(parsed.name);
            if (!manifest) throw new Error("noSource");
            return {versionId, name: manifest.displayName, game: manifest.baseVersion.number, loader: manifest.baseVersion.type, loaderVersion: manifest.baseVersion.loaderVersion || "",
                root: path.join(GAME_DATA, "modpacks", parsed.name)};
        }
        // Свою версию у друга не воспроизвести — у него нет этих файлов
        if (!RxShare.LOADERS.includes(parsed.type)) throw new Error("customVersion");
        return {versionId, name: RxVersionsManager.versionToDisplayName(versionId), game: parsed.name, loader: parsed.type, root: RxUtils.getGameRoot(versionId)};
    };

    // Файлы источника, опознанные на Modrinth по SHA-1, и неопознанные
    static collect = async (source) => {
        const files = {}, found = [];
        for (const [key, dir] of Object.entries(RxShare.DIRS)) {
            let names = [];
            try {
                names = fs.readdirSync(path.join(source.root, dir)).filter(name => key === "m" ? /\.jar$/i.test(name) : /\.(zip|jar)$/i.test(name));
            } catch (_) {}
            names.forEach(name => found.push({key, dir, file: path.join(source.root, dir, name), name}));
        }
        // Хеши считаем по нескольку сразу, порядок файлов в коде остаётся прежним
        let next = 0;
        await Promise.all(Array.from({length: Math.min(6, found.length)}, async () => {
            while (next < found.length) {
                const item = found[next++];
                item.sha1 = await RxHttp.hashFile(item.file, "sha1");
            }
        }));
        found.forEach(({sha1, ...info}) => { if (sha1) files[sha1] = info; });
        const known = Object.keys(files).length
            ? await RxHttp.json(`${RxShare.API}/version_files`, {method: "POST", body: {hashes: Object.keys(files), algorithm: "sha1"}, timeout: 30000})
            : {};
        const result = {m: [], r: [], s: [], unknown: [], matched: []};
        Object.entries(files).forEach(([sha1, info]) => {
            const version = known?.[sha1];
            if (version?.id) {
                result[info.key].push(version.id);
                result.matched.push({...info, sha1, version});
            } else {
                result.unknown.push(info);
            }
        });
        return result;
    };

    static encode = (data) => RxShare.PREFIX + require("zlib").deflateRawSync(Buffer.from(JSON.stringify(data))).toString("base64url");

    // Код можно вставить вместе с текстом приглашения — ищем его внутри
    static decode = (text) => {
        if (String(text || "").length > 65536) throw new Error("badCode");
        const match = String(text || "").match(/RX1-([A-Za-z0-9_-]{8,})/);
        if (!match) throw new Error("badCode");
        let data;
        try {
            data = JSON.parse(require("zlib").inflateRawSync(Buffer.from(match[1], "base64url"), {maxOutputLength: 128 * 1024}).toString("utf8"));
        } catch (_) {
            throw new Error("badCode");
        }
        const ids = value => Array.isArray(value) && value.length <= RxShare.MAX_FILES && value.every(id => /^[A-Za-z0-9]{8}$/.test(id));
        if (data?.v !== 1 || typeof data.n !== "string" || !/^[\w.\-]{1,32}$/.test(String(data.g)) || !RxShare.LOADERS.includes(data.l)
            || [data.m, data.r, data.s].reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0) > RxShare.MAX_FILES
            || !ids(data.m || []) || !ids(data.r || []) || !ids(data.s || [])) {
            throw new Error("badCode");
        }
        const clean = {
            v: 1,
            n: data.n.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 64) || "RxLauncher",
            g: String(data.g),
            l: data.l,
            m: data.m || [],
            r: data.r || [],
            s: data.s || [],
            by: typeof data.by === "string" ? data.by.replace(/[^\w.\-]/g, "").slice(0, 32) : ""
        };
        if (data.lv !== undefined) {
            if (typeof data.lv !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,79}$/.test(data.lv)) throw new Error("badCode");
            clean.lv = data.lv;
        }
        if (data.sv) {
            try {
                clean.sv = RxMinecraftServers.normalizeAddress(String(data.sv));
            } catch (_) {
                throw new Error("badServer");
            }
        }
        return clean;
    };

    static nickname = () => {
        try {
            return RxAccountsManager.getAccount(RxAccountsManager.getActiveAccount())?.nickname || "";
        } catch (_) {
            return "";
        }
    };

    // remember: false — код для друзей (сборку копируют из списка друзей), в историю «Недавние коды» не попадает
    static createCode = async (versionId, server = "", {remember = true} = {}) => {
        const source = RxShare.describe(versionId);
        const collected = await RxShare.collect(source);
        const data = {v: 1, n: source.name.slice(0, 64), g: source.game, l: source.loader, m: collected.m, r: collected.r, s: collected.s, by: RxShare.nickname()};
        const loaderVersion = source.loaderVersion || await RxShare.loaderVersion(source.loader, source.game);
        if (source.loader !== "vanilla" && !loaderVersion) throw new Error("Cannot determine loader version");
        if (loaderVersion) data.lv = loaderVersion;
        if (server) data.sv = RxMinecraftServers.normalizeAddress(server);
        const code = RxShare.encode(data);
        if (remember) RxShare.remember({direction: "sent", code, name: data.n, server: data.sv || ""});
        return {code, data, unknown: collected.unknown};
    };

    // Метаданные файлов по ID версий Modrinth → записи манифеста сборки
    static resolveFiles = async (data) => {
        const wanted = [];
        Object.entries(RxShare.DIRS).forEach(([key, dir]) => (data[key] || []).forEach(id => wanted.push({id, dir})));
        const versions = new Map();
        for (let index = 0; index < wanted.length; index += 100) {
            const chunk = wanted.slice(index, index + 100).map(item => item.id);
            const result = await RxHttp.json(`${RxShare.API}/versions?ids=${encodeURIComponent(JSON.stringify(chunk))}`, {timeout: 30000});
            (result || []).forEach(version => versions.set(version.id, version));
        }
        const files = [];
        const missing = [];
        wanted.forEach(({id, dir}) => {
            const version = versions.get(id);
            const file = (version?.files || []).find(item => item.primary) || version?.files?.[0];
            const name = path.basename(String(file?.filename || ""));
            if (!file || !name || name !== file.filename || !/^https:\/\//.test(file.url || "")) {
                missing.push(id);
                return;
            }
            files.push({
                path: path.join(dir, name),
                name,
                url: file.url,
                hashes: file.hashes || {},
                size: file.size,
                displayName: version.name || path.parse(name).name
            });
        });
        return {files, missing};
    };

    // Создать сборку по коду, скачать файлы и выбрать её. Возвращает ID сборки
    static install = async (data, {remember = true} = {}) => {
        const {files, missing} = await RxShare.resolveFiles(data);
        if (missing.length) throw new Error(`Unavailable Modrinth files: ${missing.join(", ")}`);
        const id = RxInstancesUI.uniqueId(data.n);
        const root = path.join(GAME_DATA, "modpacks", id);
        ["mods", "config", "resourcepacks", "shaderpacks", "saves"].forEach(dir => fs.mkdirSync(path.join(root, dir), {recursive: true}));
        RxPacks.writeModpackManifest(id, {
            id,
            uuid: crypto.randomUUID(),
            displayName: data.n,
            baseVersion: {full: `${data.l}-${data.g}`, type: data.l, number: data.g, loaderVersion: data.lv || ""},
            files,
            icon: false,
            created: Date.now(),
            source: {provider: "share", from: data.by || "", server: data.sv || ""}
        });
        if (data.sv) {
            try {
                RxMinecraftServers.add({name: data.by ? `${data.sv} (${data.by})` : data.sv, ip: data.sv});
            } catch (_) {}
        }
        RxVersionsManager.setActiveVersion(`pack-${id}`);
        await RxVersionsUI.loadVersions();
        try {
            if (await RxPacks.verifyAndInstall(id) === false) throw new Error("Modpack download incomplete; retry from the installed packs list");
        } finally {
            await RxFlyout.changeMode("idle");
        }
        // Сборка пришла от другого человека — сразу проверяем моды на стилеры
        await RxModScan.reviewInstalled(path.join(root, "mods"), data.n);
        if (remember) RxShare.remember({direction: "received", code: RxShare.encode(data), name: data.n, server: data.sv || "", from: data.by || "", instance: id});
        RxCollector.writeLog(`Share: Installed ${id} from code [files=${files.length}] [missing=${missing.length}] [from=${data.by}]`);
        return {id, missing};
    };

    // ---------- история ----------
    static history = () => {
        const list = RxConfig.read(RxShare.HISTORY_KEY, []);
        return Array.isArray(list) ? list : [];
    };

    static remember = (entry) => {
        const list = RxShare.history().filter(item => item.code !== entry.code || item.direction !== entry.direction);
        list.unshift({...entry, time: Date.now()});
        RxConfig.write(RxShare.HISTORY_KEY, list.slice(0, 12));
    };

    // ---------- экспорт .mrpack ----------
    // Версия загрузчика для modrinth.index.json: из установленной версии, иначе — актуальная с сайта загрузчика
    static loaderVersion = async (loader, game) => {
        const versionsDir = path.join(GAME_DATA, "versions");
        const fromLibraries = (pattern) => {
            try {
                for (const name of fs.readdirSync(versionsDir)) {
                    const json = path.join(versionsDir, name, `${name}.json`);
                    if (!fs.existsSync(json) || !name.split(/[-_ ]/).includes(game)) continue;
                    const match = fs.readFileSync(json, "utf8").match(pattern);
                    if (match) return match[1];
                }
            } catch (_) {}
            return "";
        };
        try {
            if (loader === "fabric") {
                return fromLibraries(/net\.fabricmc:fabric-loader:([\w.+\-]+)/)
                    || (await RxHttp.json(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(game)}`))?.[0]?.loader?.version || "";
            }
            if (loader === "quilt") {
                return fromLibraries(/org\.quiltmc:quilt-loader:([\w.+\-]+)/)
                    || (await RxHttp.json(`https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(game)}`))?.[0]?.loader?.version || "";
            }
            if (loader === "forge" || loader === "forgeOptiFine") {
                const local = fromLibraries(/net\.minecraftforge:forge:[\d.]+-([\w.\-]+?)(?::|")/);
                if (local) return local;
                const promos = (await RxHttp.json("https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json"))?.promos || {};
                return promos[`${game}-recommended`] || promos[`${game}-latest`] || "";
            }
            if (loader === "neoforge") {
                const local = fromLibraries(/net\.neoforged:neoforge:([\w.\-]+?)(?::|")/);
                if (local) return local;
                const prefix = game.replace(/^1\./, "");
                const latest = await RxHttp.json(`https://maven.neoforged.net/api/maven/latest/version/releases/net/neoforged/neoforge?filter=${encodeURIComponent(prefix + ".")}`);
                return latest?.version || "";
            }
        } catch (error) {
            RxCollector.writeLog(`Share: Loader version lookup failed [loader=${loader}] [error=${error}]`);
        }
        return "";
    };

    static LOADER_KEYS = {fabric: "fabric-loader", quilt: "quilt-loader", forge: "forge", forgeOptiFine: "forge", neoforge: "neoforge"};

    // Файлы с Modrinth — ссылками, остальные моды/паки и папка config — внутри архива (overrides)
    static exportMrpack = async (versionId, target) => {
        const source = RxShare.describe(versionId);
        const collected = await RxShare.collect(source);
        const files = collected.matched.map(item => {
            const file = (item.version.files || []).find(entry => entry.hashes?.sha1 === item.sha1) || (item.version.files || [])[0];
            return {
                path: `${item.dir}/${file.filename}`,
                hashes: {sha1: file.hashes.sha1, sha512: file.hashes.sha512},
                env: {client: "required", server: item.key === "m" ? "required" : "unsupported"},
                downloads: [file.url],
                fileSize: file.size
            };
        });
        const dependencies = {minecraft: source.game};
        const loaderKey = RxShare.LOADER_KEYS[source.loader];
        if (loaderKey) {
            const version = source.loaderVersion || await RxShare.loaderVersion(source.loader, source.game);
            if (!version) throw new Error("Cannot determine loader version");
            if (version) dependencies[loaderKey] = version;
        }
        const index = {formatVersion: 1, game: "minecraft", versionId: "1.0.0", name: source.name, summary: `RxLauncher ${LAUNCHER_VERSION}`, files, dependencies};

        // Всё, что пойдёт в архив, решаем заранее: поток закрывается, как только очередь записей опустеет
        const configDir = path.join(source.root, "config");
        const withConfig = fs.existsSync(configDir) && fs.readdirSync(configDir).length > 0
            && await RxWorldBackups.folderSize(configDir, 50 * 1024 * 1024) <= 50 * 1024 * 1024;
        const temp = `${target}.part`;
        try {
            await compressing.zip.writeEntries(temp, [
                {data: Buffer.from(JSON.stringify(index, null, 2)), relativePath: "modrinth.index.json"},
                ...collected.unknown.map(item => ({file: item.file, relativePath: `overrides/${item.dir}/${item.name}`})),
                ...(withConfig ? [{dir: configDir, relativePath: "overrides/config"}] : [])
            ]);
            fs.renameSync(temp, target);
        } catch (error) {
            try { fs.rmSync(temp, {force: true}); } catch (_) {}
            throw error;
        }
        RxCollector.writeLog(`Share: Exported ${source.name} to ${target} [modrinth=${files.length}] [embedded=${collected.unknown.length}] [loader=${dependencies[loaderKey] || "-"}]`);
        return {files: files.length, embedded: collected.unknown.length, loaderVersion: dependencies[loaderKey] || ""};
    };

    // ---------- Живая автосинхронизация сборок для друзей и RxTunnel (RXS-код, v5.3.0) ----------
    static SYNC_CODE_RE = /RXS-[A-Z0-9]{6,10}/i;

    static extractSyncCode = (text) => {
        const match = String(text || "").toUpperCase().match(/RXS-[A-Z0-9]{6,10}/);
        return match ? match[0] : "";
    };

    // Мир, открытый через RxTunnel (relay: порты 25510–25599). Адрес живёт, пока мир открыт, потом порт достаётся другому игроку
    static isTunnel = (address) => /^rxlauncher\.xyz:255[1-9]\d$/i.test(String(address || ""));
    // Куда заходить: адрес от хозяина сборки; старый адрес закрытого мира не годится
    static liveServer = (remote, saved) => remote || (RxShare.isTunnel(saved) ? "" : saved || "");

    // link — код для ссылки «играть вместе»: берём ровно existingCode и не отвязываем сборку, которую сами получили от друга
    static liveWorld = null; // {code, data}: в каком коде сейчас записан адрес открытого мира
    static publishLivePack = async (versionId, server = "", {existingCode = "", link = false} = {}) => {
        if (typeof RxAccount === "undefined" || !RxAccount.isLoggedIn()) throw new Error("needAccount");
        const source = RxShare.describe(versionId);
        const collected = await RxShare.collect(source);
        const loaderVersion = source.loaderVersion || await RxShare.loaderVersion(source.loader, source.game);
        if (source.loader !== "vanilla" && !loaderVersion) throw new Error("Cannot determine loader version");
        const parsed = RxVersionsManager.parseVersionID(versionId);
        const existingManifest = parsed.type === "pack" ? RxPacks.getModpackManifest(parsed.name) : null;
        const codeToUse = link ? existingCode : existingCode || (existingManifest?.syncPack?.role === "host" ? existingManifest.syncPack.code : "");
        const tunnelAddr = !server && typeof RxTunnel !== "undefined" && RxTunnel.state?.state === "open" ? RxTunnel.state.address : "";
        const finalServer = server ? RxMinecraftServers.normalizeAddress(server) : (tunnelAddr || "");
        const payload = {v: 1, g: source.game, l: source.loader, m: collected.m, r: collected.r, s: collected.s};
        if (loaderVersion) payload.lv = loaderVersion;
        if (finalServer) payload.sv = finalServer;
        const res = await RxAccount.call("syncpack/publish", {code: codeToUse, name: source.name.slice(0, 64), payload});
        if (existingManifest && !(link && existingManifest.syncPack?.role === "client")) {
            existingManifest.syncPack = {code: res.code, role: "host", revision: res.revision, updated: res.updated || Date.now()};
            RxPacks.writeModpackManifest(parsed.name, existingManifest);
        }
        const data = {
            v: 1, syncCode: res.code, revision: res.revision, n: res.name || source.name,
            g: payload.g, l: payload.l, lv: payload.lv || "", m: payload.m, r: payload.r, s: payload.s,
            by: res.ownerNick || RxShare.nickname(), ...(finalServer ? {sv: finalServer} : {})
        };
        if (RxShare.isTunnel(finalServer)) RxShare.liveWorld = {code: res.code, data};
        RxShare.remember({direction: "sent", code: res.code, name: data.n, server: finalServer, live: true, revision: res.revision});
        RxCollector.writeLog(`Share: Published live sync pack [code=${res.code}] [rev=${res.revision}] [files=${payload.m.length + payload.r.length + payload.s.length}]`);
        return {code: res.code, revision: res.revision, data, unknown: collected.unknown};
    };

    // Мир закрыли: убираем его адрес из кода, чтобы друг по ссылке не стучался в пустоту
    static closeLiveWorld = async () => {
        const live = RxShare.liveWorld;
        RxShare.liveWorld = null;
        if (!live || !RxAccount.isLoggedIn()) return false;
        const {g, l, lv, m, r, s, n} = live.data;
        try {
            await RxAccount.call("syncpack/publish", {code: live.code, name: n.slice(0, 64), payload: {v: 1, g, l, m, r, s, ...(lv ? {lv} : {})}});
            return true;
        } catch (error) {
            RxCollector.writeLog(`Share: World address not cleared [code=${live.code}] [error=${error?.code || error}]`);
            return false;
        }
    };

    static fetchLivePack = async (codeText) => {
        const code = RxShare.extractSyncCode(codeText);
        if (!code) throw new Error("badCode");
        const base = typeof SITE_URL === "string" && SITE_URL ? SITE_URL.replace(/\/+$/, "") : "https://rxlauncher.xyz";
        const res = await RxHttp.json(`${base}/api/syncpack/get`, {method: "POST", body: {code}, timeout: 10000}).catch(error => {
            throw error?.status === 404 ? new Error("badCode") : error; // код удалили, а не «нет связи»
        });
        if (!res?.ok || !res.payload) throw new Error(res?.error === "notFound" ? "badCode" : "offline");
        const p = res.payload;
        const ids = arr => Array.isArray(arr) && arr.length <= RxShare.MAX_FILES && arr.every(id => /^[A-Za-z0-9]{8}$/.test(id));
        if (!/^[\w.\-]{1,32}$/.test(String(p.g || "")) || !RxShare.LOADERS.includes(p.l) || !ids(p.m || []) || !ids(p.r || []) || !ids(p.s || [])) {
            throw new Error("badCode");
        }
        const clean = {
            v: 1,
            syncCode: res.code,
            revision: Number(res.revision) || 1,
            n: String(res.name || "RxLauncher").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 64) || "RxLauncher",
            g: String(p.g),
            l: p.l,
            m: p.m || [],
            r: p.r || [],
            s: p.s || [],
            by: String(res.ownerNick || "").replace(/[^\w.\-]/g, "").slice(0, 32)
        };
        if (p.lv && /^[A-Za-z0-9][A-Za-z0-9_.+-]{0,79}$/.test(String(p.lv))) clean.lv = String(p.lv);
        if (p.sv) clean.sv = RxMinecraftServers.normalizeAddress(String(p.sv));
        return clean;
    };

    static installLivePack = async (liveData) => {
        // В историю попадёт живой код (ниже), второй записи о той же сборке не нужно
        const {id, missing} = await RxShare.install(liveData, {remember: false});
        const manifest = RxPacks.getModpackManifest(id);
        if (manifest) {
            manifest.syncPack = {
                code: liveData.syncCode,
                role: "client",
                revision: Number(liveData.revision) || 1,
                autoSync: true,
                owner: liveData.by || "",
                updated: Date.now()
            };
            RxPacks.writeModpackManifest(id, manifest);
        }
        RxShare.remember({
            direction: "received", code: liveData.syncCode, name: liveData.n,
            server: liveData.sv || "", from: liveData.by || "", instance: id,
            live: true, revision: Number(liveData.revision) || 1
        });
        RxCollector.writeLog(`Share: Linked live sync pack ${id} [code=${liveData.syncCode}] [rev=${liveData.revision}]`);
        return {id, missing, code: liveData.syncCode, revision: liveData.revision};
    };

    static syncPackInstance = async (packId, {quiet = false} = {}) => {
        const manifest = RxPacks.getModpackManifest(packId);
        if (!manifest?.syncPack || manifest.syncPack.role !== "client" || manifest.syncPack.autoSync === false || !manifest.syncPack.code) {
            return {skipped: true};
        }
        let remote;
        try {
            remote = await RxShare.fetchLivePack(manifest.syncPack.code);
        } catch (error) {
            RxCollector.writeLog(`Share: Sync check offline [pack=${packId}] [code=${manifest.syncPack.code}] [error=${error?.message || error}]`);
            return {offline: true, server: RxShare.liveServer("", manifest.source?.server)};
        }
        if (Number(remote.revision) === Number(manifest.syncPack.revision)) {
            const server = RxShare.liveServer(remote.sv, manifest.source?.server);
            if (server !== (manifest.source?.server || "")) {
                manifest.source = {...(manifest.source || {}), server};
                RxPacks.writeModpackManifest(packId, manifest);
            }
            return {updated: false, revision: remote.revision, server};
        }

        const {files, missing} = await RxShare.resolveFiles(remote);
        if (missing.length) throw new Error(`Unavailable Modrinth files: ${missing.join(", ")}`);
        const packRoot = path.resolve(GAME_DATA, "modpacks", packId);
        const oldFiles = Array.isArray(manifest.files) ? manifest.files : [];
        const newPathSet = new Set(files.map(item => String(item.path || "").replaceAll("\\", "/").toLowerCase()));
        const oldPathSet = new Set(oldFiles.map(item => String(item.path || "").replaceAll("\\", "/").toLowerCase()));
        let removedCount = 0;
        let addedCount = 0;

        // Удалённые хостом файлы не уничтожаем безвозвратно, а убираем в .rx-sync-removed
        const removedDir = path.join(packRoot, ".rx-sync-removed");
        for (const oldItem of oldFiles) {
            const rel = String(oldItem.path || "").replaceAll("\\", "/");
            if (!rel || newPathSet.has(rel.toLowerCase())) continue;
            const full = path.resolve(packRoot, rel);
            if (!full.startsWith(packRoot + path.sep) || !fs.existsSync(full)) continue;
            try {
                fs.mkdirSync(removedDir, {recursive: true});
                fs.renameSync(full, path.join(removedDir, `${Date.now()}-${path.basename(full)}`));
                removedCount++;
            } catch (_) {}
        }
        for (const nextItem of files) {
            const rel = String(nextItem.path || "").replaceAll("\\", "/").toLowerCase();
            if (rel && !oldPathSet.has(rel)) addedCount++;
        }

        manifest.baseVersion = {full: `${remote.l}-${remote.g}`, type: remote.l, number: remote.g, loaderVersion: remote.lv || manifest.baseVersion?.loaderVersion || ""};
        manifest.files = files;
        manifest.source = {...(manifest.source || {}), server: RxShare.liveServer(remote.sv, manifest.source?.server)};
        manifest.syncPack = {...manifest.syncPack, revision: remote.revision, updated: Date.now()};
        RxPacks.writeModpackManifest(packId, manifest);

        try {
            if (await RxPacks.verifyAndInstall(packId) === false) throw new Error("Modpack sync incomplete");
        } finally {
            if (typeof RxFlyout !== "undefined") await RxFlyout.changeMode("idle");
        }
        if (addedCount > 0 && typeof RxModScan !== "undefined") {
            await RxModScan.reviewInstalled(path.join(packRoot, "mods"), manifest.displayName || packId);
        }
        RxCollector.writeLog(`Share: Auto-synced ${packId} to rev #${remote.revision} [added=${addedCount}] [removed=${removedCount}]`);
        if (!quiet && typeof RxToasts !== "undefined") {
            const title = (MESSAGES.together?.syncedToast || "Сборка обновлена от хоста (рев. #{0})").replace("{0}", remote.revision);
            const desc = `+${addedCount} / -${removedCount}`;
            RxToasts.create(title, "sync", desc, "success");
        }
        return {updated: true, revision: remote.revision, added: addedCount, removed: removedCount, server: remote.sv || ""};
    };

    static syncBeforeLaunch = async (versionId, request = null) => {
        if (!String(versionId || "").startsWith("pack-")) return {skipped: true};
        const packId = String(versionId).slice(5);
        try {
            const res = await RxShare.syncPackInstance(packId, {quiet: false});
            if (res?.server && request && !request.server) {
                // Мир друга закрыт — запускаем игру без входа на сервер, а не в ошибку подключения
                if (RxShare.isTunnel(res.server) && typeof RxJoin !== "undefined" && !await RxJoin.isOpen(res.server)) {
                    RxToasts.create(RxJoin.t("worldClosed"), "public_off", RxJoin.t("worldClosedText"), "warning");
                    return res;
                }
                request.server = res.server;
            }
            return res;
        } catch (error) {
            RxCollector.writeLog(`Share: Pre-launch sync failed [pack=${packId}] [error=${error?.message || error}]`);
            return {failed: true};
        }
    };

    static updateHostTunnelAddress = async (address) => {
        if (!address || typeof RxAccount === "undefined" || !RxAccount.isLoggedIn()) return false;
        const active = typeof RxVersionsManager !== "undefined" ? RxVersionsManager.getActiveVersion() : "";
        if (!String(active || "").startsWith("pack-")) return false;
        const packId = active.slice(5);
        const manifest = RxPacks.getModpackManifest(packId);
        if (!manifest?.syncPack || manifest.syncPack.role !== "host" || !manifest.syncPack.code) return false;
        await RxShare.publishLivePack(active, address, {existingCode: manifest.syncPack.code});
        RxCollector.writeLog(`Share: Updated live sync pack ${manifest.syncPack.code} with RxTunnel ${address}`);
        return true;
    };
}
