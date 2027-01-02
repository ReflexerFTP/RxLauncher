class RxModsManager {
    static files = [];
    static expanded = new Set();
    static metaGeneration = 0;
    static index = null;
    static SORT_KEY = "modsSort";
    static locks = [];
    static locksRoot = "";

    static message = (key, fallback) => MESSAGES.mods?.[key] || fallback;

    static getContext = (versionId = RxVersionsManager.getActiveVersion()) => {
        if (!versionId || versionId === "none" || !versionId.includes("-")) return false;
        const gameRoot = path.resolve(RxUtils.getGameRoot(versionId));
        const version = RxVersionsManager.parseVersionID(versionId);
        return {
            versionId,
            displayName: RxVersionsManager.versionToDisplayName(versionId),
            gameRoot,
            modsPath: path.join(gameRoot, "mods"),
            loader: version.type,
            packId: version.type === "pack" ? version.name : null
        };
    };

    static ensureDirectory = (modsPath) => {
        if (!fs.existsSync(modsPath)) fs.mkdirSync(modsPath, {recursive: true});
        return modsPath;
    };

    static isJarFileName = fileName => /\.jar(?:\.disabled|\.dis)?$/i.test(String(fileName || ""));

    static isJarSignature = signature => Boolean(signature) && signature.length >= 4
        && signature[0] === 0x50 && signature[1] === 0x4b && [0x03, 0x05, 0x07].includes(signature[2]);

    static hasJarSignature = filePath => {
        try {
            if (!fs.statSync(filePath).isFile()) return false;
            const handle = fs.openSync(filePath, "r");
            const signature = Buffer.alloc(4);
            fs.readSync(handle, signature, 0, 4, 0);
            fs.closeSync(handle);
            return RxModsManager.isJarSignature(signature);
        } catch (_) {
            return false;
        }
    };

    // Файлы модов с размером, временем и подписью. Ядро лаунчера отдаёт всё одним обращением —
    // иначе на каждый мод уходило по четыре (stat, open, read, close), и окно замирало на больших сборках
    static listJars = (root) => {
        if (typeof fs.rxListSync === "function") {
            return RxModsManager.fromListing(fs.rxListSync(root, {head: 4}));
        }
        return fs.readdirSync(root, {withFileTypes: true})
            .filter(entry => entry.isFile() && RxModsManager.isJarFileName(entry.name))
            .map(entry => {
                const fullPath = path.resolve(root, entry.name);
                const stat = fs.statSync(fullPath, {throwIfNoEntry: false});
                return stat && {name: entry.name, bytes: stat.size, modified: stat.mtimeMs, valid: RxModsManager.hasJarSignature(fullPath)};
            }).filter(Boolean);
    };

    static isValidJar = filePath => /\.jar$/i.test(filePath) && RxModsManager.hasJarSignature(filePath);

    static readableSize = bytes => {
        const value = Number(bytes) || 0;
        if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
        return `${(value / 1024 / 1024).toFixed(value > 10 * 1024 * 1024 ? 0 : 1)} MB`;
    };

    static displayName = fileName => String(fileName || "")
        .replace(/\.jar(?:\.disabled|\.dis)?$/i, "")
        .replace(/[-_](?:fabric|forge|neoforge|quilt)?[-_]?\d+(?:\.\d+){1,3}.*$/i, "")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, character => character.toUpperCase())
        .trim() || fileName;

    static fromListing = entries => entries
        .filter(entry => entry.kind === "file" && RxModsManager.isJarFileName(entry.name))
        .map(entry => ({name: entry.name, bytes: entry.size, modified: entry.mtimeMs, valid: RxModsManager.isJarSignature(entry.head)}));

    static scan = (listed = null) => {
        const context = RxModsManager.getContext();
        if (!context) return [];
        if (!listed) RxModsManager.ensureDirectory(context.modsPath);
        const resolvedRoot = path.resolve(context.modsPath);
        return (listed ? RxModsManager.fromListing(listed) : RxModsManager.listJars(resolvedRoot))
            .map(entry => {
                const fullPath = path.resolve(resolvedRoot, entry.name);
                if (path.dirname(fullPath) !== resolvedRoot) return false;
                return {
                    fileName: entry.name,
                    fullPath,
                    title: RxModsManager.displayName(entry.name),
                    enabled: /\.jar$/i.test(entry.name),
                    valid: entry.valid,
                    bytes: entry.bytes,
                    modified: entry.modified,
                    meta: null,
                    compat: null
                };
            })
            .filter(Boolean)
            .sort((a, b) => Number(b.enabled) - Number(a.enabled) || a.title.localeCompare(b.title));
    };

    // Форматер создаётся один раз на язык: new Intl.DateTimeFormat на каждую строку списка заметно тормозил
    static dateFormat = {language: "", format: null};
    static formatDate = timestamp => {
        const language = RxTranslator.getCurrentLanguage();
        if (RxModsManager.dateFormat.language !== language) {
            RxModsManager.dateFormat = {language, format: new Intl.DateTimeFormat({ru: "ru-RU", pl: "pl-PL"}[language] || "en-US", {day: "2-digit", month: "short", year: "numeric"})};
        }
        return RxModsManager.dateFormat.format.format(new Date(timestamp));
    };

    // ---------- сортировка ----------
    static getSort = () => typeof RxConfig !== "undefined" ? RxConfig.read(RxModsManager.SORT_KEY, "enabled") : "enabled";

    static sortFiles = (files, mode) => {
        const name = file => String(file.meta?.name || file.title).toLocaleLowerCase();
        const severity = file => !file.valid ? 3 : ({error: 2, warn: 1})[file.compat?.verdict] || 0;
        const comparators = {
            name: (a, b) => name(a).localeCompare(name(b)),
            newest: (a, b) => b.modified - a.modified,
            oldest: (a, b) => a.modified - b.modified,
            size: (a, b) => b.bytes - a.bytes,
            problems: (a, b) => severity(b) - severity(a) || name(a).localeCompare(name(b)),
            enabled: (a, b) => Number(b.enabled) - Number(a.enabled) || name(a).localeCompare(name(b))
        };
        return [...files].sort(comparators[mode] || comparators.enabled);
    };

    // Открытие страницы: папку читаем в фоне, чтобы анимация не замирала (58 модов — до 160 мс, когда их проверяет антивирус)
    static opening = 0;
    static open = async () => {
        const context = RxModsManager.getContext();
        if (!context || typeof fsPromises.rxList !== "function") return RxModsManager.refresh();
        const ticket = ++RxModsManager.opening;
        const listed = await fsPromises.rxList(context.modsPath, {head: 4}).catch(() => null);
        // Пока читали, список уже обновили или выбрали другую версию
        if (ticket !== RxModsManager.opening) return false;
        return RxModsManager.refresh(RxModsManager.getContext()?.modsPath === context.modsPath ? listed : null);
    };

    static refresh = (listed = null) => {
        RxModsManager.opening++;
        RxModsManager.rows.clear();
        const context = RxModsManager.getContext();
        // Замки обновлений этой папки — один раз на обновление списка
        RxModsManager.locksRoot = context ? context.gameRoot : "";
        RxModsManager.locks = context ? RxModLocks.read(context.gameRoot) : [];
        const $modal = $("#modal-mods");
        const hasVersion = Boolean(context);
        $modal.toggleClass("mods-no-context", !hasVersion);
        $modal.find("[data-mods-no-version]").prop("hidden", hasVersion);
        $modal.find(".mods-toolbar, .mods-overview, .mods-list-head, [data-mods-list], [data-mods-empty]").toggle(hasVersion);
        if (!context) {
            $modal.find("[data-mods-version]").text(MESSAGES.commons.notSelected);
            return false;
        }

        RxModsManager.files = RxModsManager.scan(listed);
        $modal.find("[data-mods-version]").text(context.displayName);
        $modal.find("[data-mods-path]").text(context.modsPath).attr("title", context.modsPath);
        $modal.find("[data-mods-count]").text(RxModsManager.files.length);
        $modal.find("[data-mods-enabled]").text(RxModsManager.files.filter(file => file.enabled).length);
        $modal.find("[data-mods-disabled]").text(RxModsManager.files.filter(file => !file.enabled).length);
        $modal.find("[data-mods-empty]").toggle(RxModsManager.files.length === 0);
        $modal.find(".mods-list-head, [data-mods-list]").toggle(RxModsManager.files.length > 0);
        $modal.find("[data-mods-sort]").val(RxModsManager.getSort());
        $modal.find('[data-mods-action="last-crash"]').prop("hidden", typeof RxCrashAnalyzer === "undefined" || !RxCrashAnalyzer.loadLastReport());
        RxModsManager.render();
        if (typeof RxModBisect !== "undefined") RxModBisect.render();
        RxModsManager.loadMeta();
        return true;
    };

    // ---------- метаданные и совместимость (в фоне, строки обновляются по мере готовности) ----------
    static loadMeta = async () => {
        if (typeof RxModMeta === "undefined") return false;
        const generation = ++RxModsManager.metaGeneration;
        const files = RxModsManager.files;
        let next = 0;
        const worker = async () => {
            while (next < files.length) {
                const file = files[next++];
                if (!file.valid) continue;
                try { file.meta = await RxModMeta.read(file.fullPath, {size: file.bytes, mtimeMs: file.modified}); }
                catch (_) { file.meta = null; }
                file.metadataFailed = !file.meta;
                if (generation !== RxModsManager.metaGeneration) return;
                RxModsManager.updateRow(file);
            }
        };
        await Promise.all([worker(), worker(), worker(), worker()]);
        if (generation !== RxModsManager.metaGeneration) return false;
        // Совместимость считается, когда известны все моды (нужен полный индекс)
        const target = RxModMeta.getTarget();
        RxModsManager.index = RxModMeta.buildIndex(files);
        files.forEach(file => {
            file.compat = file.valid && file.meta ? RxModMeta.evaluate(file, RxModsManager.index, target) : null;
        });
        if (RxModsManager.getSort() === "problems" || String($("#modal-mods [data-mods-search]").val() || "").trim()) RxModsManager.render();
        else files.forEach(file => RxModsManager.updateRow(file));
        RxModsManager.renderCompatBanner();
        RxModsManager.loadVerified(generation);
        return true;
    };

    // Сводная панель нехватки зависимостей и конфликтов с установкой/отключением в 1 клик (v5.3.0)
    static compatState = {missingDeps: [], brokenFiles: []};

    static renderCompatBanner = () => {
        const $bar = $("#modal-mods [data-mods-compat]");
        if (!$bar.length) return;
        const depSet = new Set();
        const broken = [];
        for (const file of RxModsManager.files) {
            if (!file.enabled || file.compat?.verdict !== "error") continue;
            let hasOther = false;
            for (const check of (file.compat.checks || [])) {
                if (check.level !== "error") continue;
                if (check.dependency) {
                    const slug = typeof RxLaunchCheck !== "undefined" ? RxLaunchCheck.resolveDepSlug(check.dependency) : check.dependency;
                    if (slug) depSet.add(slug);
                } else {
                    hasOther = true;
                }
            }
            if (hasOther) broken.push(file.fileName);
        }
        const missingDeps = [...depSet];
        RxModsManager.compatState = {missingDeps, brokenFiles: broken};
        if (!missingDeps.length && !broken.length) {
            $bar.prop("hidden", true);
            return;
        }
        const parts = [];
        if (missingDeps.length) parts.push(`${MESSAGES.launchCheck?.missingDepsLabel || "Не хватает библиотек"}: ${missingDeps.slice(0, 6).join(", ")}`);
        if (broken.length) parts.push(`${MESSAGES.launchCheck?.conflictsLabel || "Несовместимые/конфликты"}: ${broken.slice(0, 4).join(", ")}`);
        $bar.find("[data-mods-compat-title]").text(
            (MESSAGES.launchCheck?.bannerTitle || "Найдены проблемы совместимости ({0})").replace("{0}", missingDeps.length + broken.length)
        );
        $bar.find("[data-mods-compat-list]").text(parts.join(" · "));
        const $depBtn = $bar.find('[data-mods-action="install-deps"]').prop("hidden", !missingDeps.length);
        $depBtn.find("[data-mods-deps-label]").text((MESSAGES.launchCheck?.installDeps || "Установить зависимости ({0})").replace("{0}", missingDeps.length));
        const $brokenBtn = $bar.find('[data-mods-action="disable-broken"]').prop("hidden", !broken.length);
        $brokenBtn.find("[data-mods-broken-label]").text((MESSAGES.launchCheck?.disableBroken || "Отключить несовместимые ({0})").replace("{0}", broken.length));
        $bar.prop("hidden", false);
    };

    static installMissingDeps = async (specificSlug = "") => {
        const context = RxModsManager.getContext();
        if (!context || typeof RxLaunchCheck === "undefined") return;
        const deps = specificSlug ? [specificSlug] : RxModsManager.compatState.missingDeps;
        if (!deps.length) return;
        const $btn = $('#modal-mods [data-mods-action="install-deps"]').prop("disabled", true);
        try {
            RxToasts.create(MESSAGES.launchCheck?.installingDeps || "Устанавливаем недостающие зависимости…", "download", deps.slice(0, 4).join(", "));
            const res = await RxLaunchCheck.installMissingDeps(context.versionId, deps);
            if (res.installed.length) {
                RxToasts.create((MESSAGES.launchCheck?.depsInstalled || "Зависимости установлены ({0})").replace("{0}", res.installed.length),
                    "download_done", res.installed.slice(0, 4).join(", "), "success");
            }
            if (res.failed.length) {
                RxToasts.create(MESSAGES.launchCheck?.depsFailed || "Не все зависимости нашлись на Modrinth",
                    "warning", res.failed.join(", "), "warning");
            }
            RxModsManager.refresh();
        } finally {
            $btn.prop("disabled", false);
        }
    };

    static disableBrokenMods = () => {
        const context = RxModsManager.getContext();
        if (!context || typeof RxLaunchCheck === "undefined" || !RxModsManager.compatState.brokenFiles.length) return;
        const disabled = RxLaunchCheck.disableIncompatible(context.versionId, RxModsManager.compatState.brokenFiles);
        if (disabled.length) {
            RxToasts.create((MESSAGES.launchCheck?.brokenDisabled || "Отключено несовместимых модов: {0}").replace("{0}", disabled.length),
                "block", disabled.slice(0, 4).join(", "), "success");
            RxModsManager.refresh();
        }
    };

    // Значок «Проверено Modrinth»: SHA-1 берём из проверки на стилеры (кеш), сверка — одним запросом
    static loadVerified = async (generation) => {
        const context = RxModsManager.getContext();
        if (!context || typeof RxModrinthVerify === "undefined" || RxPrivacy.isParanoid()) return;
        let report, verified;
        // Нет сети или проверка не удалась — просто без значков
        try {
            report = await RxModScan.scan(context.modsPath);
            if (!Array.isArray(report?.files)) return;
            verified = await RxModScan.verified(report.files);
        } catch (_) { return; }
        if (generation !== RxModsManager.metaGeneration) return;
        const byName = new Map(report.files.map(item => [item.name, item]));
        RxModsManager.files.forEach(file => {
            const modrinth = verified.get(byName.get(file.fileName)?.sha1) || null;
            if (Boolean(modrinth) === Boolean(file.modrinth)) return;
            file.modrinth = modrinth;
            RxModsManager.updateRow(file);
        });
        // У некоторых модов картинки в самом файле нет — берём её со страницы мода на Modrinth
        const bare = RxModsManager.files.filter(file => file.modrinth?.project && !file.meta?.iconData);
        if (!bare.length) return;
        const icons = await RxModrinthVerify.icons(bare.map(file => file.modrinth.project)).catch(() => new Map());
        if (generation !== RxModsManager.metaGeneration) return;
        bare.forEach(file => {
            const url = icons.get(file.modrinth.project);
            if (!url || file.iconUrl === url) return;
            file.iconUrl = url;
            RxModsManager.updateRow(file);
        });
    };

    // Картинка мода или null. Мелкие (16–48 px) увеличиваем по пикселям, крупные — сглаживаем
    static iconImage = (file, onFail) => {
        const src = file.meta?.iconData || file.iconUrl;
        if (!src) return null;
        return $("<img>").on("load", function () { $(this).toggleClass("pixel", this.naturalWidth <= 48); }).on("error", onFail).attr({src, alt: ""});
    };

    static statusFor = (file) => {
        if (!file.valid || file.metadataFailed) return {cls: "invalid", icon: "error", text: RxModsManager.message("invalidFile", "Повреждён")};
        if (!file.enabled) return {cls: "off", icon: "pause_circle", text: RxModsManager.message("disabled", "Отключён")};
        if (!file.compat) return {cls: "checking", icon: "hourglass_empty", text: RxModsManager.message("checking", "Проверка…")};
        return {
            ok: {cls: "ok", icon: "check_circle", text: RxModsManager.message("compatOk", "Совместим")},
            warn: {cls: "warn", icon: "help", text: RxModsManager.message("compatWarn", "Проверьте")},
            error: {cls: "error", icon: "report", text: RxModsManager.message("compatError", "Проблема")},
            unknown: {cls: "unknown", icon: "help", text: RxModsManager.message("compatUnknown", "Неизвестно")}
        }[file.compat.verdict];
    };

    static buildRow = (file) => {
        const enabledText = RxModsManager.message("enabled", "Включён");
        const disabledText = RxModsManager.message("disabled", "Отключён");
        const meta = file.meta;
        const status = RxModsManager.statusFor(file);
        const expanded = RxModsManager.expanded.has(file.fileName);
        const $row = $("<article>")
            .addClass(`mods-row${file.enabled ? "" : " disabled"}${file.valid ? "" : " invalid"}${expanded ? " expanded" : ""}${RxModsManager.isLocked(file) ? " locked" : ""}`)
            .attr("data-mod-file", file.fileName);

        const $icon = $("<div>").addClass("mods-row-icon");
        const noIcon = () => $icon.empty().append($("<span>").addClass("material-symbols-outlined").text("extension"));
        const $image = RxModsManager.iconImage(file, noIcon);
        if ($image) $icon.append($image);
        else noIcon();
        const $file = $("<span>").addClass("mods-row-file").text(file.fileName).attr("title", file.fileName);
        if (file.modrinth) $file.prepend($("<span>").addClass("material-symbols-outlined mods-row-verified").text("verified")
            .attr("title", RxModsManager.message("verified", "Проверено Modrinth: файл совпадает с опубликованным")));
        const $main = $("<div>").addClass("mods-row-main").append($icon, $("<div>").addClass("mods-row-copy")
            .append($("<span>").addClass("mods-row-title").text(meta?.name || file.title))
            .append($file));

        const $details = $("<div>").addClass("mods-row-details");
        if (meta?.version) $details.append($("<span>").text(`v${meta.version}`).attr("title", meta.version));
        $details.append($("<span>").text(RxModsManager.readableSize(file.bytes)))
            .append($("<span>").text(RxModsManager.formatDate(file.modified)));

        const $status = $("<span>").addClass(`mods-row-status ${status.cls}`)
            .append($("<span>").addClass("material-symbols-outlined").text(status.icon))
            .append($("<span>").text(status.text));

        const $actions = $("<div>").addClass("mods-row-actions");
        $actions.append($("<button>").addClass("mods-row-info").attr("title", RxModsManager.message("info", "Подробнее"))
            .append($("<span>").addClass("material-symbols-outlined").text(expanded ? "expand_less" : "info"))
            .on("click", () => RxModsManager.toggleInfo(file.fileName)));
        const locked = RxModsManager.isLocked(file);
        $actions.append($("<button>").addClass(`mods-row-lock${locked ? " active" : ""}`)
            .attr("title", locked ? RxModsManager.message("unlockUpdates", "Разрешить обновления") : RxModsManager.message("lockUpdates", "Не обновлять этот мод"))
            .append($("<span>").addClass("material-symbols-outlined").text(locked ? "lock" : "lock_open"))
            .on("click", () => RxModsManager.toggleLock(file)));
        $actions.append($("<button>").attr("title", file.enabled ? disabledText : enabledText)
            .append($("<span>").addClass("material-symbols-outlined").text(file.enabled ? "pause" : "play_arrow"))
            .prop("disabled", !file.valid)
            .on("click", () => RxModsManager.toggle(file.fileName)));
        $actions.append($("<button>").addClass("mods-row-delete").attr("title", RxModsManager.message("delete", "Удалить"))
            .append($("<span>").addClass("material-symbols-outlined").text("delete"))
            .on("click", () => RxModsManager.remove(file.fileName)));

        $row.append($main, $details, $status, $actions);
        if (expanded) $row.append(RxModsManager.buildInfo(file));
        return $row;
    };

    // Панель «Подробнее»: описание, поля из метаданных и проверки совместимости
    static buildInfo = (file) => {
        const meta = file.meta;
        const unknown = RxModsManager.message("infoUnknownField", "не указано");
        const $info = $("<div>").addClass("mods-info");
        const $description = $("<div>").addClass("mods-info-text")
            .append($("<p>").addClass("mods-info-description").text(meta?.description || RxModsManager.message("infoNoDescription", "Описание не указано")));
        if (meta?.description) RxTextTranslate.attach($description[0]);
        $info.append($description);

        const field = (label, value) => $("<div>").addClass("mods-info-field")
            .append($("<span>").text(label), $("<b>").text(value || unknown).attr("title", value || ""));
        const $fields = $("<div>").addClass("mods-info-fields").append(
            field(RxModsManager.message("infoVersion", "Версия"), meta?.version),
            field(RxModsManager.message("infoId", "ID мода"), meta?.id),
            field(RxModsManager.message("infoLoader", "Загрузчик"), (meta?.loaders || []).map(RxModMeta.loaderLabel).join(", ")),
            field(RxModsManager.message("infoMinecraft", "Minecraft"), meta?.mcRange !== null && meta?.mcRange !== undefined ? RxModMeta.rangeToText(meta.mcRange) : ""),
            field(RxModsManager.message("infoAuthors", "Авторы"), (meta?.authors || []).slice(0, 4).join(", "))
        );
        $info.append($fields);

        const $compat = $("<div>").addClass("mods-info-compat");
        $compat.append($("<div>").addClass("mods-info-compat-head")
            .append($("<b>").text(RxModsManager.message("infoCompat", "Примерная совместимость")),
                $("<span>").text(RxModsManager.message("infoCompatHint", ""))));
        const checks = file.compat?.checks || [];
        if (checks.length === 0) {
            $compat.append($("<div>").addClass("mods-check warn").append(
                $("<span>").addClass("material-symbols-outlined").text("hourglass_empty"),
                $("<span>").text(file.enabled ? RxModsManager.message("checking", "Проверка…") : RxModsManager.message("disabled", "Отключён"))));
        }
        const icons = {ok: "check_circle", warn: "help", error: "cancel"};
        checks.forEach(check => {
            const $row = $("<div>").addClass(`mods-check ${check.level}`).append(
                $("<span>").addClass("material-symbols-outlined").text(icons[check.level]),
                $("<span>").text(check.text)
            );
            if (check.level === "error" && check.dependency) {
                $row.append($("<button>").attr("type", "button").addClass("mods-check-install")
                    .append($("<span>").addClass("material-symbols-outlined").text("download"), $("<span>").text(MESSAGES.crash?.installMod || "Установить"))
                    .on("click", (ev) => { ev.stopPropagation(); RxModsManager.installMissingDeps(check.dependency); }));
            }
            $compat.append($row);
        });
        $info.append($compat);
        return $info;
    };

    // Строки, у которых появились метаданные или совместимость, заменяются пачкой раз в кадр:
    // замена по одной на 200 модах давала 200 полных пересчётов раскладки окна (~50 мс каждый)
    static pendingRows = new Map();
    static rows = new Map();
    static rowsFrame = 0;

    static updateRow = (file, now = false) => {
        RxModsManager.pendingRows.set(file.fileName, file);
        if (now) return RxModsManager.flushRows();
        if (!RxModsManager.rowsFrame) RxModsManager.rowsFrame = requestAnimationFrame(RxModsManager.flushRows);
    };

    static flushRows = () => {
        if (RxModsManager.rowsFrame) cancelAnimationFrame(RxModsManager.rowsFrame);
        RxModsManager.rowsFrame = 0;
        const list = document.querySelector("#modal-mods [data-mods-list]");
        const pending = [...RxModsManager.pendingRows.values()];
        RxModsManager.pendingRows.clear();
        if (!list || !pending.length) return;
        pending.forEach(file => {
            const old = RxModsManager.rows.get(file.fileName);
            RxModsManager.rows.delete(file.fileName);
            if (old?.parentNode === list) {
                const node = RxModsManager.buildRow(file)[0];
                RxModsManager.rows.set(file.fileName, node);
                old.replaceWith(node);
            }
        });
    };

    static toggleInfo = (fileName) => {
        if (RxModsManager.expanded.has(fileName)) RxModsManager.expanded.delete(fileName);
        else RxModsManager.expanded.add(fileName);
        const file = RxModsManager.files.find(item => item.fileName === fileName);
        if (file) RxModsManager.updateRow(file, true);
    };

    static render = () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        RxModsManager.flushRows();
        const query = String($("#modal-mods [data-mods-search]").val() || "").trim().toLowerCase();
        const list = document.querySelector("#modal-mods [data-mods-list]");
        if (!list) return false;
        const nodes = RxModsManager.sortFiles(RxModsManager.files, RxModsManager.getSort())
            .filter(file => !query || `${file.title} ${file.fileName} ${file.meta?.name || ""} ${file.meta?.id || ""}`.toLowerCase().includes(query))
            .map(file => {
                if (!RxModsManager.rows.has(file.fileName)) RxModsManager.rows.set(file.fileName, RxModsManager.buildRow(file)[0]);
                return RxModsManager.rows.get(file.fileName);
            });
        const visible = new Set(nodes);
        for (const child of [...list.children]) {
            if (!visible.has(child)) child.remove();
        }
        let next = list.firstElementChild;
        for (const node of nodes) {
            if (node === next) next = next.nextElementSibling;
            else list.insertBefore(node, next);
        }
        return true;
    };

    static resolveManagedPath = (fileName, context = RxModsManager.getContext()) => {
        if (!context || path.basename(fileName) !== fileName || !RxModsManager.isJarFileName(fileName)) return false;
        const root = path.resolve(context.modsPath);
        const target = path.resolve(root, fileName);
        return path.dirname(target) === root ? target : false;
    };

    // Скопировать JAR-файлы в папку модов (общая логика для кнопки и перетаскивания)
    static installFiles = async (sources) => {
        const context = RxModsManager.getContext();
        if (!context) return {added: 0, skipped: 0, rejected: 0};
        RxModsManager.ensureDirectory(context.modsPath);
        let added = 0;
        let skipped = 0;
        // Проверка на стилеры до того, как файл попадёт в моды
        const jars = sources.filter(source => RxModsManager.isValidJar(source));
        const rejected = sources.length - jars.length;
        const root = path.resolve(context.modsPath);
        const outside = jars.filter(source => path.dirname(path.resolve(source)) !== root);
        const allowed = new Set([...jars.filter(source => !outside.includes(source)), ...await RxModScan.checkBeforeInstall(outside)]);
        for (const source of jars) {
            if (!allowed.has(source)) continue;
            const destination = path.join(context.modsPath, path.basename(source));
            if (path.resolve(source) === path.resolve(destination) || fs.existsSync(destination) || fs.existsSync(`${destination}.disabled`) || fs.existsSync(`${destination}.dis`)) {
                skipped++;
                continue;
            }
            // Копия — в фоне: десяток крупных модов подряд подвешивал окно. Сбой одного файла не отменяет остальные
            try {
                await fsPromises.copyFile(source, destination, fs.constants.COPYFILE_EXCL);
                added++;
            } catch (error) {
                skipped++;
                RxCollector.writeLog(`Mods: Could not add ${path.basename(source)} [error=${error?.message || error}]`);
            }
        }
        RxCollector.writeLog(`Mods: Added ${added}, skipped ${skipped}, rejected ${rejected} [version=${context.versionId}]`);
        if (added > 0 || skipped > 0) {
            const details = [String(added)];
            if (skipped + rejected) details.push(`${RxModsManager.message("skipped", "пропущено")}: ${skipped + rejected}`);
            RxToasts.create(RxModsManager.message("added", "Моды добавлены"), "extension", details.join(" · "));
        } else if (rejected > 0) {
            RxToasts.create(RxModsManager.message("notJar", "Это не JAR-моды"), "error", String(rejected));
        }
        RxModsManager.refresh();
        return {added, skipped, rejected};
    };

    static add = async () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        const selected = await ipcRenderer.invoke("open-dialog", {
            title: RxModsManager.message("add", "Добавить моды"),
            defaultPath: context.modsPath,
            properties: ["openFile", "multiSelections", "dontAddToRecent"],
            filters: [{name: "Minecraft JAR", extensions: ["jar"]}]
        });
        if (!selected) return false;
        return (await RxModsManager.installFiles(selected)).added > 0;
    };

    static toggle = fileName => {
        const source = RxModsManager.resolveManagedPath(fileName);
        if (!source || !fs.existsSync(source)) return false;
        if (!RxModsManager.hasJarSignature(source)) {
            RxToasts.create(RxModsManager.message("invalidFile", "Повреждённый JAR"), "error", fileName);
            return false;
        }
        const enabled = /\.jar$/i.test(fileName);
        const target = enabled ? `${source}.disabled` : source.replace(/\.(?:disabled|dis)$/i, "");
        if (fs.existsSync(target)) {
            RxToasts.create(RxModsManager.message("duplicate", "Файл с таким именем уже существует"), "warning");
            return false;
        }
        fs.renameSync(source, target);
        if (RxModsManager.expanded.delete(fileName)) RxModsManager.expanded.add(path.basename(target));
        RxCollector.writeLog(`Mods: ${enabled ? "Disabled" : "Enabled"} ${fileName}`);
        RxModsManager.refresh();
        return true;
    };

    // ---------- блокировка обновлений ----------
    // Строки перерисовываются сотни раз: папку игры и замки берём из refresh(), а не читаем манифест сборки на каждую строку
    static lockKey = (file) => {
        let project = "";
        if (typeof RxModrinthCatalog !== "undefined") {
            const installed = RxModrinthCatalog.installed;
            if (RxModsManager.projectIndex.source !== installed || RxModsManager.projectIndex.size !== installed.size) {
                RxModsManager.projectIndex = {source: installed, size: installed.size,
                    map: new Map([...installed].map(([id, item]) => [path.resolve(item.file).toLowerCase(), id]))};
            }
            project = RxModsManager.projectIndex.map.get(path.resolve(file.fullPath).toLowerCase()) || "";
        }
        return {gameRoot: RxModsManager.locksRoot, mod: {id: file.meta?.id || "", project, fileName: file.fileName, name: file.meta?.name || file.title}};
    };

    static projectIndex = {source: null, size: -1, map: new Map()};

    static isLocked = (file) => {
        if (!RxModsManager.locksRoot || !RxModsManager.locks.length) return false;
        const {gameRoot, mod} = RxModsManager.lockKey(file);
        return RxModLocks.isLocked(gameRoot, mod, RxModsManager.locks);
    };

    static toggleLock = (file) => {
        const {gameRoot, mod} = RxModsManager.lockKey(file);
        if (!gameRoot) return false;
        const locked = RxModLocks.toggle(gameRoot, mod);
        RxModsManager.locks = RxModLocks.read(gameRoot);
        RxModsManager.updateRow(file, true);
        RxToasts.create(locked ? RxModsManager.message("locked", "Мод не будет обновляться") : RxModsManager.message("unlocked", "Обновления мода снова разрешены"),
            locked ? "lock" : "lock_open", mod.name);
        return locked;
    };

    static rollback = () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        return RxSnapshots.openFor(context.gameRoot, context.displayName, () => {
            if (typeof RxModrinthCatalog !== "undefined") RxModrinthCatalog.installedKey = "";
            RxModsManager.refresh();
        });
    };

    static remove = fileName => RxModsManager.removeFiles([fileName], false);

    static removeAll = async () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        const names = RxModsManager.scan().map(file => file.fileName);
        if (context.packId) {
            const keys = new Set(names.map(name => RxPacks.modKey("mods/" + name)));
            for (const item of RxPacks.getModpackManifest(context.packId)?.files || []) {
                const relative = String(item.path || item.name || "").replaceAll("\\", "/");
                const match = /^mods\/([^/]+\.jar(?:\.disabled|\.dis)?)$/i.exec(relative);
                const key = RxPacks.modKey(relative);
                if (match && !keys.has(key)) { names.push(match[1]); keys.add(key); }
            }
        }
        if (!names.length) return false;
        const confirmed = await RxDialog.confirm({
            icon: "delete_sweep",
            title: RxModsManager.message("confirmDeleteAll", "Удалить все моды?"),
            text: RxModsManager.message("confirmDeleteAllText", "{0}: модов {1}. Вернуть их можно клавишами Ctrl+Z на этой же странице.")
                .replace("{0}", context.displayName).replace("{1}", names.length),
            confirmText: RxModsManager.message("deleteAll", "Удалить все"),
            danger: true
        });
        if (!confirmed) return false;
        return RxModsManager.removeFiles(names, true);
    };

    static removeFiles = async (names, all) => {
        const context = RxModsManager.getContext();
        if (!context || !names.length) return false;
        try {
            if (context.packId !== null) {
                if (!await RxPacks.deletePackMods(context.packId, names)) throw new Error(context.displayName);
            } else {
                const snap = RxSnapshots.begin(context.gameRoot, {kind: "deleted", label: names.slice(0, 3).join(", ")});
                try {
                    for (const name of names) {
                        const file = RxModsManager.resolveManagedPath(name, context);
                        // Уже удалённый вручную файл — не повод бросать остальные
                        if (!file || !fs.existsSync(file)) continue;
                        RxSnapshots.moveOut(snap, file);
                    }
                } finally {
                    // Не удалось убрать часть файлов — то, что уже убрано, всё равно можно вернуть
                    if (RxSnapshots.isEmpty(snap)) RxSnapshots.discard(snap);
                    else RxSnapshots.commit(snap);
                }
            }
            names.forEach(name => RxModsManager.expanded.delete(name));
            RxCollector.writeLog(`Mods: Deleted ${names.length} [version=${context.versionId}]`);
            const deleted = RxSnapshots.lastDeleted(context.gameRoot);
            const undo = deleted ? {duration: 10000, action: {label: RxModsManager.message("undo", "Вернуть"),
                onClick: () => RxModsManager.undoDelete(context.gameRoot, deleted.id)}} : {};
            const hint = RxModsManager.message("undoHint", "Ctrl+Z — вернуть");
            if (all) RxToasts.create(RxModsManager.message("allDeleted", "Все моды удалены"), "delete_sweep", `${names.length} · ${hint}`, undo);
            else RxToasts.create(RxModsManager.message("deleted", "Мод удалён"), "delete", `${names[0]} · ${hint}`, undo);
            return true;
        } catch (error) {
            RxToasts.create(MESSAGES.mods.deleteFailed, "error", error.message, "error");
            return false;
        } finally {
            RxModsManager.refresh();
        }
    };

    // Вернуть последнее удаление (Ctrl+Z на странице «Моды» или кнопка в уведомлении)
    static undoDelete = async (gameRoot = RxModsManager.getContext()?.gameRoot, id = "") => {
        if (!gameRoot) return false;
        const target = id || RxSnapshots.lastDeleted(gameRoot)?.id;
        if (!target) {
            RxToasts.create(RxModsManager.message("undoNone", "Возвращать нечего"), "undo", RxModsManager.message("undoNoneText", "В этой сборке моды не удаляли"));
            return false;
        }
        try {
            const restored = await RxSnapshots.restoreDeleted(gameRoot, target);
            RxToasts.create(RxModsManager.message("undone", "Моды вернулись"), "undo",
                restored.length === 1 ? restored[0] : RxModsManager.message("undoneCount", "Файлов: {0}").replace("{0}", restored.length), "success");
            return true;
        } catch (error) {
            RxCollector.writeLog(`Mods: Undo failed [error=${error?.message || error}]`);
            RxToasts.create(RxModsManager.message("undoFailed", "Не удалось вернуть моды"), "error", error.message, "error");
            return false;
        } finally {
            RxModsManager.refresh();
        }
    };

    static backup = async () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        RxModsManager.ensureDirectory(context.modsPath);
        const safeVersion = context.versionId.replace(/[^a-z0-9._-]/gi, "_");
        const date = new Date().toISOString().slice(0, 10);
        const output = await ipcRenderer.invoke("save-dialog", {
            title: RxModsManager.message("backup", "Сохранить моды"),
            defaultPath: `mods-${safeVersion}-${date}.zip`,
            properties: ["dontAddToRecent"],
            filters: [{name: "ZIP", extensions: ["zip"]}]
        });
        if (!output) return false;
        await RxUtils.compressDirectory(output, context.modsPath);
        RxCollector.writeLog(`Mods: Backup saved [path=${output}]`);
        RxToasts.create(RxModsManager.message("backupReady", "Копия модов сохранена"), "archive", path.basename(output));
        return true;
    };

    static openFolder = () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        RxModsManager.ensureDirectory(context.modsPath);
        openExternal(context.modsPath);
        return true;
    };

    // ---------- перетаскивание файлов ----------
    static droppedPaths = (event) => {
        const files = [...(event.originalEvent?.dataTransfer?.files || [])];
        const {webUtils} = require("electron");
        return files.map(file => {
            try { return webUtils.getPathForFile(file); } catch (_) { return ""; }
        }).filter(Boolean);
    };

    static bindDragAndDrop = () => {
        const $modal = $("#modal-mods");
        const $overlay = $modal.find("[data-mods-drop]");
        const hasFiles = event => [...(event.originalEvent?.dataTransfer?.types || [])].includes("Files");
        let depth = 0;
        $modal.on("dragenter", (event) => {
            if (!hasFiles(event) || !RxModsManager.getContext()) return;
            event.preventDefault();
            depth++;
            $overlay.prop("hidden", false);
        });
        $modal.on("dragover", (event) => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            event.originalEvent.dataTransfer.dropEffect = RxModsManager.getContext() ? "copy" : "none";
        });
        $modal.on("dragleave", (event) => {
            if (!hasFiles(event)) return;
            depth = Math.max(0, depth - 1);
            if (depth === 0) $overlay.prop("hidden", true);
        });
        $modal.on("drop", (event) => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            depth = 0;
            $overlay.prop("hidden", true);
            const paths = RxModsManager.droppedPaths(event);
            if (paths.length) RxModsManager.installFiles(paths);
        });
    };

    static bind = () => {
        $(document).on("showModalEvent", event => {
            if (event.originalEvent.detail.modal === "mods") RxModsManager.open();
        });
        $("#modal-mods").on("input", "[data-mods-search]", RxModsManager.render);
        $("#modal-mods").on("change", "[data-mods-sort]", function () {
            RxConfig.write(RxModsManager.SORT_KEY, String($(this).val() || "enabled"));
            RxModsManager.render();
        });
        $("#modal-mods").on("click", "[data-mods-action]", function () {
            const action = $(this).data("mods-action");
            if (action === "add") RxModsManager.add();
            if (action === "bisect" && typeof RxModBisect !== "undefined") RxModBisect.start();
            if (action === "safe-start") RxSafeStart.launch();
            if (action === "keys") RxKeybinds.open();
            if (action === "configs") RxModConfigs.open();
            if (action === "backup") RxModsManager.backup();
            if (action === "rollback") RxModsManager.rollback();
            if (action === "folder") RxModsManager.openFolder();
            if (action === "stealer-scan") RxModScan.showReport();
            if (action === "install-deps") RxModsManager.installMissingDeps();
            if (action === "disable-broken") RxModsManager.disableBrokenMods();
            if (action === "delete-all") RxModsManager.removeAll();
            if (action === "last-crash") RxCrashUI.show(RxCrashAnalyzer.loadLastReport());
        });
        RxModsManager.bindDragAndDrop();
    };
}

$(RxModsManager.bind);
