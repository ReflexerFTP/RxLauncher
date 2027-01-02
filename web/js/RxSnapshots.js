// Откат обновлений: перед обновлением модов или самой сборки старые файлы и манифест откладываются в снимок,
// откат возвращает всё как было. Снимки лежат в <папка игры>/rx-snapshots/<id>/ (files/ — файлы, meta/ — манифест)
class RxSnapshots {
    static KEEP = 8;
    // Удалённые моды хранятся отдельно от обновлений, чтобы десяток удалений не вытеснил точки отката
    static KEEP_DELETED = 10;
    static DELETED_DAYS = 30;
    static META = ["manifest.json", "modrinth.index.json"];

    static t = (key, fallback) => MESSAGES.snapshots?.[key] || fallback;
    static root = (gameRoot) => path.join(gameRoot, "rx-snapshots");
    static rel = (gameRoot, file) => path.relative(gameRoot, file).split(path.sep).join("/");
    static inside = (root, target) => path.resolve(target).toLowerCase().startsWith(path.resolve(root).toLowerCase() + path.sep);

    // Путь из снимка — только внутри папки игры и не внутри самих снимков
    static target = (gameRoot, relative) => {
        const full = path.resolve(gameRoot, String(relative || ""));
        const snapshots = path.resolve(RxSnapshots.root(gameRoot));
        if (!RxSnapshots.inside(gameRoot, full) || full.toLowerCase() === snapshots.toLowerCase() || RxSnapshots.inside(snapshots, full)) throw new Error("Unsafe snapshot path");
        RxPacks.assertSafePackTarget(gameRoot, full);
        return full;
    };

    static begin = (gameRoot, {kind, label = "", packId = null}) => {
        const id = `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}-${crypto.randomUUID().slice(0, 6)}`;
        const dir = path.join(RxSnapshots.root(gameRoot), id);
        fs.mkdirSync(path.join(dir, "files"), {recursive: true});
        const snap = {id, dir, gameRoot, kind, label: String(label).slice(0, 300), packId, time: Date.now(), removed: [], replaced: [], added: [], meta: []};
        if (packId) {
            for (const name of RxSnapshots.META) {
                const file = path.join(gameRoot, name);
                if (!fs.existsSync(file)) continue;
                fs.mkdirSync(path.join(dir, "meta"), {recursive: true});
                fs.copyFileSync(file, path.join(dir, "meta", name));
                snap.meta.push(name);
            }
        }
        return snap;
    };

    static known = (snap, relative) => snap.removed.includes(relative) || snap.replaced.includes(relative) || snap.added.includes(relative);

    // Файл уходит из сборки — переносим его в снимок
    static moveOut = (snap, file) => {
        const relative = RxSnapshots.rel(snap.gameRoot, file);
        const stash = path.join(snap.dir, "files", relative);
        fs.mkdirSync(path.dirname(stash), {recursive: true});
        fs.renameSync(file, stash);
        snap.added = snap.added.filter(item => item !== relative);
        if (!snap.removed.includes(relative)) snap.removed.push(relative);
        return stash;
    };

    // Файл перезапишут — сохраняем копию оригинала (или помечаем как новый, если его не было)
    static keepCopy = (snap, file) => {
        const relative = RxSnapshots.rel(snap.gameRoot, file);
        if (RxSnapshots.known(snap, relative)) return;
        if (!fs.existsSync(file)) return snap.added.push(relative);
        const stash = path.join(snap.dir, "files", relative);
        fs.mkdirSync(path.dirname(stash), {recursive: true});
        fs.copyFileSync(file, stash);
        snap.replaced.push(relative);
    };

    static added = (snap, file) => {
        const relative = RxSnapshots.rel(snap.gameRoot, file);
        if (!RxSnapshots.known(snap, relative)) snap.added.push(relative);
    };

    static isEmpty = (snap) => !snap.removed.length && !snap.replaced.length && !snap.added.length && !snap.meta.length;

    static commit = (snap, prune = true) => {
        const {dir, gameRoot, ...data} = snap;
        fs.writeFileSync(path.join(dir, "snapshot.json"), JSON.stringify(data, null, 2));
        if (prune) RxSnapshots.prune(gameRoot);
        RxCollector.writeLog(`Snapshots: Saved ${snap.id} [kind=${snap.kind}] [removed=${snap.removed.length}] [added=${snap.added.length}]`);
        return snap.id;
    };

    static discard = (snap) => {
        try { fs.rmSync(snap.dir, {recursive: true, force: true}); } catch (_) {}
    };

    static list = (gameRoot) => {
        const root = RxSnapshots.root(gameRoot);
        let names = [];
        try { names = fs.readdirSync(root); } catch (_) { return []; }
        return names.map(name => {
            try {
                if (!/^[0-9A-Za-z-]+$/.test(name)) return null;
                const data = JSON.parse(fs.readFileSync(path.join(root, name, "snapshot.json"), "utf8"));
                if (data.id !== name) return null;
                return {...data, dir: path.join(root, name), gameRoot};
            } catch (_) {
                return null;
            }
        }).filter(Boolean).sort((a, b) => b.time - a.time);
    };

    static prune = (gameRoot) => {
        const all = RxSnapshots.list(gameRoot);
        all.filter(snap => snap.kind !== "deleted").slice(RxSnapshots.KEEP).forEach(RxSnapshots.discard);
        const oldest = Date.now() - RxSnapshots.DELETED_DAYS * 86400000;
        all.filter(snap => snap.kind === "deleted").forEach((snap, index) => {
            if (index >= RxSnapshots.KEEP_DELETED || snap.time < oldest) RxSnapshots.discard(snap);
        });
    };

    // Последнее удаление модов в этой папке игры — его возвращает Ctrl+Z
    static lastDeleted = (gameRoot) => RxSnapshots.list(gameRoot).find(snap => snap.kind === "deleted") || null;

    // Вернуть удалённые моды. Возвращаются только сами файлы и их строки в манифесте: всё, что игрок успел
    // поставить или поменять после удаления, остаётся на месте. Результат — имена вернувшихся файлов
    static restoreDeleted = async (gameRoot, id) => {
        const snap = RxSnapshots.list(gameRoot).find(item => item.id === id && item.kind === "deleted");
        if (!snap) throw new Error("Snapshot not found");
        const work = async () => {
            const restored = [];
            const store = path.join(snap.dir, "files");
            for (const relative of snap.removed) {
                const full = RxSnapshots.target(gameRoot, relative);
                const source = path.join(store, relative);
                if (!RxSnapshots.inside(store, source)) throw new Error("Unsafe snapshot path");
                const plain = full.replace(/\.(?:disabled|dis)$/i, "");
                // Такой мод уже поставили заново — второй экземпляр не нужен
                if ([plain, `${plain}.disabled`, `${plain}.dis`].some(file => fs.existsSync(file)) || !fs.existsSync(source)) continue;
                fs.mkdirSync(path.dirname(full), {recursive: true});
                fs.renameSync(source, full);
                restored.push(path.basename(full));
            }
            if (snap.pack && Array.isArray(snap.entries) && snap.entries.length) {
                const manifest = RxPacks.getModpackManifest(snap.pack);
                if (manifest && Array.isArray(manifest.files)) {
                    const known = new Set(manifest.files.map(item => RxPacks.modKey(item.path || item.name || "")));
                    const back = snap.entries.filter(item => !known.has(RxPacks.modKey(item.path || item.name || "")));
                    if (back.length) RxPacks.writeModpackManifest(snap.pack, {...manifest, files: [...manifest.files, ...back]});
                }
            }
            RxSnapshots.discard(snap);
            RxCollector.writeLog(`Snapshots: Restored deleted mods [id=${id}] [files=${restored.length}]`);
            return restored;
        };
        return snap.pack ? RxPacks.withPackFiles(snap.pack, work) : work();
    };

    static isGameRunningIn = (gameRoot) => typeof RxStarter !== "undefined"
        && RxStarter.runningList().some(starter => starter.gameDirectory && path.resolve(starter.gameDirectory).toLowerCase() === path.resolve(gameRoot).toLowerCase());

    // Откатить снимок. Текущее состояние тоже уходит в снимок «перед откатом» — откат можно отменить
    static rollback = async (gameRoot, id) => {
        const snap = RxSnapshots.list(gameRoot).find(item => item.id === id);
        if (!snap) throw new Error("Snapshot not found");
        if (snap.kind === "deleted") {
            await RxSnapshots.restoreDeleted(gameRoot, id);
            return true;
        }
        const work = async () => {
            if (RxSnapshots.isGameRunningIn(gameRoot)) throw new Error("Game is running");
            if (!fs.existsSync(path.join(snap.dir, "snapshot.json"))) throw new Error("Snapshot not found");
            RxPacks.assertSafePackTarget(gameRoot, snap.dir);
            const files = [...new Set([...snap.removed, ...snap.replaced])].map(relative => {
                const full = RxSnapshots.target(gameRoot, relative);
                const root = path.join(snap.dir, "files");
                const source = path.join(root, relative);
                if (!RxSnapshots.inside(root, source) || !fs.lstatSync(source).isFile()) throw new Error("Missing snapshot file: " + relative);
                RxPacks.assertSafePackTarget(snap.dir, source);
                if (fs.existsSync(full) && !fs.lstatSync(full).isFile()) throw new Error("Expected a file: " + relative);
                return {source, full};
            });
            for (const name of snap.meta) {
                if (!RxSnapshots.META.includes(name) || !fs.lstatSync(path.join(snap.dir, "meta", name)).isFile()) {
                    throw new Error("Invalid snapshot metadata");
                }
                RxPacks.assertSafePackTarget(snap.dir, path.join(snap.dir, "meta", name));
                RxSnapshots.target(gameRoot, name);
            }
            const undo = RxSnapshots.begin(gameRoot, {kind: "rollback", label: snap.label, packId: snap.packId});
            try {
                // Файлы, которые появились в манифесте сборки после обновления (их докачал запуск)
                if (snap.packId && snap.meta.includes("manifest.json")) {
                    const old = JSON.parse(fs.readFileSync(path.join(snap.dir, "meta", "manifest.json"), "utf8"));
                    const keep = new Set((old.files || []).map(item => RxPacks.modKey(item.path || item.name || "")));
                    for (const item of RxPacks.getModpackManifest(snap.packId)?.files || []) {
                        const relative = String(item.path || item.name || "");
                        if (!relative || keep.has(RxPacks.modKey(relative))) continue;
                        const full = RxSnapshots.target(gameRoot, relative);
                        for (const candidate of [full, `${full}.disabled`, `${full}.dis`]) {
                            if (fs.existsSync(candidate) && fs.lstatSync(candidate).isFile()) RxSnapshots.moveOut(undo, candidate);
                        }
                    }
                }
                for (const relative of snap.added) {
                    const full = RxSnapshots.target(gameRoot, relative);
                    if (fs.existsSync(full) && fs.lstatSync(full).isFile()) RxSnapshots.moveOut(undo, full);
                }
                for (const {source, full} of files) {
                    if (fs.existsSync(full)) RxSnapshots.moveOut(undo, full);
                    fs.mkdirSync(path.dirname(full), {recursive: true});
                    RxSnapshots.added(undo, full);
                    fs.copyFileSync(source, full);
                }
                for (const name of snap.meta) {
                    if (!undo.meta.includes(name)) RxSnapshots.added(undo, path.join(gameRoot, name));
                    fs.copyFileSync(path.join(snap.dir, "meta", name), path.join(gameRoot, name));
                }
                if (!RxSnapshots.isEmpty(undo)) RxSnapshots.commit(undo, false);
            } catch (error) {
                try {
                    for (const relative of undo.added) {
                        const full = RxSnapshots.target(gameRoot, relative);
                        if (fs.existsSync(full)) fs.unlinkSync(full);
                    }
                    for (const relative of undo.removed) {
                        fs.copyFileSync(path.join(undo.dir, "files", relative), RxSnapshots.target(gameRoot, relative));
                    }
                    for (const name of undo.meta) fs.copyFileSync(path.join(undo.dir, "meta", name), path.join(gameRoot, name));
                } catch (recoveryError) {
                    try { RxSnapshots.commit(undo, false); } catch (_) {}
                    throw new Error(`Rollback failed: ${error.message}. Recovery data: ${undo.dir} (${recoveryError.message})`, {cause: error});
                }
                RxSnapshots.discard(undo);
                throw error;
            } finally {
                if (snap.packId) RxPacks.forgetManifest(snap.packId);
            }
            if (RxSnapshots.isEmpty(undo)) RxSnapshots.discard(undo);
            RxSnapshots.discard(snap);
            RxSnapshots.prune(gameRoot);
            RxCollector.writeLog(`Snapshots: Rolled back ${snap.id} [kind=${snap.kind}]`);
            return true;
        };
        return snap.packId ? RxPacks.withPackFiles(snap.packId, work) : work();
    };

    // ---------- окно выбора ----------
    static describe = (snap) => {
        const kinds = {
            mods: RxSnapshots.t("kindMods", "Обновление модов"),
            pack: RxSnapshots.t("kindPack", "Обновление сборки"),
            rollback: RxSnapshots.t("kindRollback", "Перед откатом"),
            deleted: RxSnapshots.t("kindDeleted", "Удаление модов"),
            deps: RxSnapshots.t("kindDeps", "Установка зависимостей"),
            migrate: RxSnapshots.t("kindMigrate", "Перенос на другую версию")
        };
        const counts = RxSnapshots.t("counts", "вернётся файлов: {0}, уберётся: {1}")
            .replace("{0}", snap.removed.length + snap.replaced.length).replace("{1}", snap.added.length);
        return {title: kinds[snap.kind] || snap.kind, text: [snap.label, counts].filter(Boolean).join(" · ")};
    };

    static openFor = async (gameRoot, title = "", onDone = null) => {
        const list = RxSnapshots.list(gameRoot);
        if (!list.length) {
            RxToasts.create(RxSnapshots.t("none", "Откатывать пока нечего"), "history", RxSnapshots.t("noneText", "Снимки появляются при обновлении модов и сборок"));
            return false;
        }
        const format = new Intl.DateTimeFormat(RxPatchNotes.locale(), {day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"});
        const id = await RxDialog.choose({
            icon: "history",
            title: RxSnapshots.t("chooseTitle", "К какому состоянию вернуться?"),
            text: title,
            choices: list.map(snap => {
                const info = RxSnapshots.describe(snap);
                return {value: snap.id, icon: snap.kind === "pack" ? "deployed_code_history" : snap.kind === "rollback" ? "undo" : snap.kind === "deleted" ? "delete" : "extension",
                    title: `${format.format(new Date(snap.time))} — ${info.title}`, text: info.text};
            })
        });
        if (!id) return false;
        const confirmed = await RxDialog.confirm({
            icon: "history",
            title: RxSnapshots.t("confirmTitle", "Откатить обновление?"),
            text: RxSnapshots.t("confirmText", "Файлы вернутся к состоянию до обновления. Текущее состояние тоже сохранится — откат можно будет отменить."),
            confirmText: RxSnapshots.t("rollback", "Откатить")
        });
        if (!confirmed) return false;
        try {
            await RxSnapshots.rollback(gameRoot, id);
            RxToasts.create(RxSnapshots.t("done", "Откат выполнен"), "history", title, "success");
            if (onDone) onDone();
            return true;
        } catch (error) {
            RxCollector.writeLog(`Snapshots: Rollback failed [root=${gameRoot}] [id=${id}] [error=${error}]`);
            RxToasts.create(/running/i.test(error.message) ? MESSAGES.worlds.closeGame : RxSnapshots.t("failed", "Не удалось откатить"), "error", error.message, "error");
            return false;
        }
    };
}

// Блокировка обновлений отдельных модов: такой мод не предлагается к обновлению и не меняется при обновлении сборки.
// Ключи: ID мода из его метаданных, проект Modrinth и имя файла — подходит любой. Хранится в <папка игры>/rx-mod-locks.json
class RxModLocks {
    static file = (gameRoot) => path.join(gameRoot, "rx-mod-locks.json");
    static fileKey = (fileName) => String(fileName || "").toLowerCase().replace(/\.(?:disabled|dis)$/i, "");

    static read = (gameRoot) => {
        try {
            const data = JSON.parse(fs.readFileSync(RxModLocks.file(gameRoot), "utf8"));
            return Array.isArray(data.locks) ? data.locks.filter(lock => lock && typeof lock === "object").slice(0, 2000) : [];
        } catch (_) {
            return [];
        }
    };

    static write = (gameRoot, locks) => {
        fs.mkdirSync(gameRoot, {recursive: true});
        const target = RxModLocks.file(gameRoot);
        if (!locks.length) {
            try { fs.unlinkSync(target); } catch (_) {}
            return;
        }
        fs.writeFileSync(target, JSON.stringify({locks}, null, 2));
    };

    static matches = (lock, {id = "", project = "", fileName = ""}) => Boolean(
        (id && lock.id && lock.id === id) || (project && lock.project && lock.project === project)
        || (fileName && lock.file && lock.file === RxModLocks.fileKey(fileName)));

    static isLocked = (gameRoot, mod, locks = RxModLocks.read(gameRoot)) => locks.some(lock => RxModLocks.matches(lock, mod));

    static toggle = (gameRoot, mod) => {
        const locks = RxModLocks.read(gameRoot);
        const rest = locks.filter(lock => !RxModLocks.matches(lock, mod));
        const locked = rest.length === locks.length;
        if (locked) rest.push({id: mod.id || "", project: mod.project || "", file: RxModLocks.fileKey(mod.fileName), name: String(mod.name || mod.fileName || "").slice(0, 120)});
        RxModLocks.write(gameRoot, rest);
        RxCollector.writeLog(`Mods: ${locked ? "Locked" : "Unlocked"} ${mod.fileName} [root=${gameRoot}]`);
        return locked;
    };

    // Проект Modrinth из ссылки на файл (cdn.modrinth.com/data/<проект>/versions/…)
    static projectOfUrl = (url) => (/^https:\/\/cdn\.modrinth\.com\/data\/([A-Za-z0-9]+)\//.exec(String(url || "")) || [])[1] || "";
}
