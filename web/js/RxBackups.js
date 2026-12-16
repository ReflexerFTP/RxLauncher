// Бэкапы на сайте (4.8, Игрок+ / Tester+ / админы): конфиги до 50 МБ, моды до 100 МБ, ресурспаки до 30 МБ.
// Источник — папка игры выбранной версии или сборки. Архив собирает ядро (archive.zipEntries), отправляет потоком
// с диска (http.upload, только на API бэкапов rxlauncher.xyz), восстановление — по ссылке на 5 минут с распаковкой
// поверх папки: файлы из бэкапа возвращаются, остальное не трогается
class RxBackups {
    static API = "https://rxlauncher.xyz/api/backups/upload";
    static KINDS = {
        configs: {icon: "tune", entries: [{dir: "config"}, {file: "options.txt"}, {file: "optionsof.txt"}, {file: "optionsshaders.txt"}, {file: "servers.dat"}]},
        mods: {icon: "extension", entries: [{dir: "mods"}]},
        resourcepacks: {icon: "texture", entries: [{dir: "resourcepacks"}]},
        worlds: {icon: "public", entries: [{dir: "saves"}]}
    };
    static state = {allowed: false, limits: {}, backups: [], busy: {}};

    static t = (key, fallback) => MESSAGES.backups?.[key] || fallback;
    static esc = value => RxFriendsUI.escape(value);
    static $modal = () => $("#rx-backups");

    // Папка игры, с которой работаем: выбранная версия или сборка
    static source = () => {
        const versionId = RxVersionsManager.getActiveVersion();
        if (!versionId || versionId === "none") return null;
        return {versionId, name: RxVersionsManager.versionToDisplayName(versionId), root: path.resolve(RxUtils.getGameRoot(versionId))};
    };

    static mount = () => {
        if (RxBackups.$modal().length) return;
        $("body").append(`<div class="rx-backups-overlay" id="rx-backups" hidden>
            <section class="rx-backups" role="dialog" aria-modal="true">
                <header class="bk-head">
                    <span class="bk-icon material-symbols-outlined">cloud_upload</span>
                    <div class="bk-title"><h1 data-bk-title></h1><p data-bk-text></p></div>
                    <button type="button" class="transparent icon" data-bk-close><span class="material-symbols-outlined">close</span></button>
                </header>
                <div class="bk-source"><span class="material-symbols-outlined">folder</span><span data-bk-source></span></div>
                <div class="bk-lock" data-bk-lock hidden><span class="material-symbols-outlined">lock</span><span data-bk-lock-text></span><button type="button" class="bk-plus-btn" data-bk-plus></button></div>
                <div class="bk-list" data-bk-list></div>
            </section>
        </div>`);
        const $modal = RxBackups.$modal();
        $modal.on("click", event => { if (event.target === $modal[0]) RxBackups.close(); });
        $modal.on("click", "[data-bk-close]", () => RxBackups.close());
        $modal.on("click", "[data-bk-plus]", () => {
            const nick = RxAccount?.user?.nick ? `?nick=${encodeURIComponent(RxAccount.user.nick)}` : "";
            openExternal(`${SITE_URL}/plus/${nick}`);
        });
        $modal.on("click", "[data-bk-action]", function () { RxBackups.action(this.dataset.bkKind, this.dataset.bkAction); });
        $modal.on("keydown", event => { if (event.key === "Escape") RxBackups.close(); });
    };

    static open = async () => {
        if (!RxAccount.isLoggedIn()) return RxToasts.create(MESSAGES.profiles?.needAccount || "Войдите в аккаунт RxLauncher", "login", "", "warning");
        RxBackups.mount();
        const $modal = RxBackups.$modal();
        $modal.find("[data-bk-title]").text(RxBackups.t("title", "Бэкапы на сайте"));
        $modal.find("[data-bk-text]").text(RxBackups.t("text", "Сохраните конфиги, моды и ресурспаки — если что-то пропадёт, верните одной кнопкой"));
        $modal.prop("hidden", false);
        RxBackups.render();
        await RxBackups.refresh();
    };

    static close = () => RxBackups.$modal().prop("hidden", true);

    static refresh = async () => {
        try {
            const data = await RxAccount.call("backups/list", {});
            RxBackups.state = {...RxBackups.state, allowed: data.allowed === true, limits: data.limits || {}, backups: data.backups || []};
        } catch (error) {
            RxToasts.create(RxAccount.errorText(error), "error", "", "error");
        }
        RxBackups.render();
    };

    static size = bytes => RxUtils.humanFileSize(Number(bytes) || 0);
    static date = at => new Date(at).toLocaleString(RxTranslator.getCurrentLanguage(), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});

    static render = () => {
        const $modal = RxBackups.$modal();
        if (!$modal.length) return;
        const esc = RxBackups.esc;
        const {allowed, limits, backups, busy} = RxBackups.state;
        const source = RxBackups.source();
        $modal.find("[data-bk-source]").text(source ? `${RxBackups.t("from", "Папка игры")}: ${source.name}` : RxBackups.t("noVersion", "Сначала выберите версию или сборку"));
        $modal.find("[data-bk-lock]").prop("hidden", allowed);
        $modal.find("[data-bk-lock-text]").text(RxBackups.t("locked", "Бэкапы на сайте доступны группе Игрок+"));
        $modal.find("[data-bk-plus]").text(RxBackups.t("getPlus", "Оформить Игрок+"));
        $modal.find("[data-bk-list]").html(Object.entries(RxBackups.KINDS).map(([kind, spec]) => {
            const saved = backups.find(item => item.kind === kind);
            const state = busy[kind];
            const info = state ? RxBackups.t(state, state)
                : saved ? `${RxBackups.date(saved.created)} · ${RxBackups.size(saved.size)}${saved.name ? ` · ${saved.name}` : ""}` : RxBackups.t("none", "Ещё не сохраняли");
            const disabled = !allowed || Boolean(state) ? " disabled" : "";
            return `<div class="bk-row${state ? " busy" : ""}">
                <span class="bk-kind material-symbols-outlined">${spec.icon}</span>
                <div class="bk-info">
                    <b>${esc(RxBackups.t(kind, kind))} <small>${esc(RxBackups.t("upTo", "до {0}").replace("{0}", RxBackups.size(limits[kind] || 0)))}</small></b>
                    <span>${state ? '<span class="material-symbols-outlined spin">progress_activity</span>' : ""}${esc(info)}</span>
                </div>
                <div class="bk-actions">
                    <button type="button" data-bk-kind="${kind}" data-bk-action="save"${disabled || (!source ? " disabled" : "")}><span class="material-symbols-outlined">cloud_upload</span><span>${esc(RxBackups.t("save", "Сохранить"))}</span></button>
                    <button type="button" class="transparent" data-bk-kind="${kind}" data-bk-action="restore"${disabled || (!saved || !source ? " disabled" : "")}><span class="material-symbols-outlined">settings_backup_restore</span><span>${esc(RxBackups.t("restore", "Восстановить"))}</span></button>
                    <button type="button" class="transparent icon" data-bk-kind="${kind}" data-bk-action="delete" title="${esc(RxBackups.t("delete", "Удалить с сайта"))}"${disabled || (!saved ? " disabled" : "")}><span class="material-symbols-outlined">delete</span></button>
                </div>
            </div>`;
        }).join(""));
    };

    static setBusy = (kind, value) => {
        if (value) RxBackups.state.busy[kind] = value;
        else delete RxBackups.state.busy[kind];
        RxBackups.render();
    };

    static temp = (kind) => path.join(os.tmpdir(), `rx-backup-${kind}-${Date.now()}.zip`);

    static action = async (kind, action) => {
        if (!RxBackups.KINDS[kind] || RxBackups.state.busy[kind]) return;
        try {
            if (action === "save") await RxBackups.save(kind);
            if (action === "restore") await RxBackups.restore(kind);
            if (action === "delete") await RxBackups.remove(kind);
        } catch (error) {
            RxCollector.writeLog(`Backups: ${action} ${kind} failed [error=${error?.message || error}]`);
            RxToasts.create(error?.code ? RxAccount.errorText(error) : RxBackups.t("failed", "Не получилось"), "error", String(error?.message || "").slice(0, 120), "error");
        } finally {
            RxBackups.setBusy(kind, null);
        }
    };

    static save = async (kind) => {
        const source = RxBackups.source();
        if (!source) return;
        const entries = RxBackups.KINDS[kind].entries
            .map(entry => {
                const name = entry.dir || entry.file;
                const full = path.join(source.root, name);
                if (!fs.existsSync(full)) return null;
                return entry.dir ? {dir: full, relativePath: name} : {file: full, relativePath: name};
            })
            .filter(Boolean);
        if (!entries.length) return RxToasts.create(RxBackups.t("nothing", "Здесь нечего сохранять"), "folder_off", source.name, "warning");
        RxBackups.setBusy(kind, "packing");
        const archive = RxBackups.temp(kind);
        try {
            await compressing.zip.writeEntries(archive, entries);
            const size = fs.statSync(archive).size;
            const limit = Number(RxBackups.state.limits[kind]) || 0;
            if (limit && size > limit) {
                return RxToasts.create(RxBackups.t("tooBig", "Слишком большой архив: {0} из {1}").replace("{0}", RxBackups.size(size)).replace("{1}", RxBackups.size(limit)), "error", "", "error");
            }
            RxBackups.setBusy(kind, "uploading");
            const result = await RxHttp.bridge().value("http.upload", {
                url: `${RxBackups.API}?kind=${kind}`, path: archive,
                headers: {Authorization: `Bearer ${RxAccount.token}`, "X-Rx-Backup": source.name.slice(0, 120)}
            });
            let body = {};
            try { body = JSON.parse(result?.body || "{}"); } catch (_) {}
            if (!body.ok) throw Object.assign(new Error(body.error || `HTTP ${result?.status}`), {code: body.error});
            RxBackups.state.backups = body.backups || RxBackups.state.backups;
            RxToasts.create(RxBackups.t("saved", "Бэкап сохранён на сайте"), "cloud_done", `${RxBackups.t(kind, kind)} · ${RxBackups.size(size)}`, "success");
        } finally {
            try { fs.rmSync(archive, {force: true}); } catch (_) {}
        }
    };

    static restore = async (kind) => {
        const source = RxBackups.source();
        const saved = RxBackups.state.backups.find(item => item.kind === kind);
        if (!source || !saved) return;
        const confirmed = await RxDialog.confirm({
            icon: "settings_backup_restore",
            title: RxBackups.t("restoreTitle", "Восстановить из бэкапа?"),
            text: RxBackups.t("restoreText", "Файлы из бэкапа вернутся в папку игры и заменят одноимённые. Остальные файлы останутся на месте."),
            items: [
                {icon: RxBackups.KINDS[kind].icon, title: RxBackups.t(kind, kind), text: `${RxBackups.date(saved.created)} · ${RxBackups.size(saved.size)}`},
                {icon: "folder", title: RxBackups.t("from", "Папка игры"), text: source.name}
            ],
            confirmText: RxBackups.t("restore", "Восстановить")
        });
        if (!confirmed) return;
        RxBackups.setBusy(kind, "downloading");
        const archive = RxBackups.temp(kind);
        try {
            const {url} = await RxAccount.call("backups/link", {kind});
            await RxHttp.download(url, archive, {expectedSize: saved.size});
            RxBackups.setBusy(kind, "unpacking");
            await compressing.zip.uncompress(archive, source.root);
            RxToasts.create(RxBackups.t("restored", "Восстановлено из бэкапа"), "settings_backup_restore", `${RxBackups.t(kind, kind)} → ${source.name}`, "success");
        } finally {
            try { fs.rmSync(archive, {force: true}); } catch (_) {}
        }
    };

    static remove = async (kind) => {
        const confirmed = await RxDialog.confirm({icon: "delete", title: RxBackups.t("deleteTitle", "Удалить бэкап с сайта?"), text: RxBackups.t(kind, kind), confirmText: RxBackups.t("delete", "Удалить")});
        if (!confirmed) return;
        const data = await RxAccount.call("backups/delete", {kind});
        RxBackups.state.backups = data.backups || [];
    };
}
