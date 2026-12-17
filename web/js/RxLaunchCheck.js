// Проверка модов перед запуском: недостающие зависимости, мод под другой загрузчик или версию игры, дубликаты и конфликты.
// Умеет автоматически докачивать недостающие библиотеки с Modrinth или отключать несовместимые моды в 1 клик.
class RxLaunchCheck {
    static TIMEOUT = 5000;
    static LOADERS = ["fabric", "quilt", "forge", "forgeOptiFine", "neoforge", "pack"];
    static DEPENDENCY_ALIASES = {
        fabric: "fabric-api",
        "fabric-api": "fabric-api",
        "fabric-language-kotlin": "fabric-language-kotlin",
        kotlinforforge: "kotlin-for-forge",
        "kotlin-for-forge": "kotlin-for-forge",
        "cloth-config": "cloth-config",
        "cloth-config2": "cloth-config",
        cloth_config: "cloth-config",
        architectury: "architectury-api",
        "architectury-api": "architectury-api",
        geckolib: "geckolib",
        geckolib3: "geckolib",
        geckolib4: "geckolib",
        curios: "curios",
        yet_another_config_lib_v3: "yacl",
        yet_another_config_lib: "yacl",
        "yet-another-config-lib": "yacl",
        yacl: "yacl",
        puzzleslib: "puzzles-lib",
        resourcefullib: "resourceful-lib",
        balm: "balm",
        modmenu: "modmenu",
        collective: "collective",
        moonlight: "moonlight",
        terrablender: "terrablender",
        citadel: "citadel",
        bookshelf: "bookshelf-lib",
        creativecore: "creativecore",
        iceberg: "iceberg",
        framework: "framework",
        owolib: "owo-lib",
        owo: "owo-lib",
        trinkets: "trinkets",
        "cardinal-components": "cardinal-components-api",
        "cardinal-components-base": "cardinal-components-api",
        qsl: "qsl",
        quilted_fabric_api: "qsl",
        placebo: "placebo",
        patchouli: "patchouli",
        sodium: "sodium",
        iris: "iris",
        embeddium: "embeddium",
        ferritecore: "ferrite-core",
        midnightlib: "midnightlib",
        configured: "configured",
        flywheel: "flywheel",
        create: "create"
    };

    static isEnabled = () => RxConfig.read("checkModsBeforeLaunch", true) === true;

    static resolveDepSlug = (depId) => {
        const key = String(depId || "").trim().toLowerCase();
        if (!key) return "";
        if (Object.prototype.hasOwnProperty.call(RxLaunchCheck.DEPENDENCY_ALIASES, key)) {
            return RxLaunchCheck.DEPENDENCY_ALIASES[key];
        }
        if (key === "fabric" || /^fabric-[a-z0-9_-]+-v\d+$/.test(key) || /^fabric-api-/.test(key)) return "fabric-api";
        if (key.startsWith("quilted_")) return "qsl";
        if (key.startsWith("cardinal-components")) return "cardinal-components-api";
        return key;
    };

    static analyze = async (versionId) => {
        const empty = {problems: [], missingDeps: [], incompatibleFiles: [], context: null, target: null};
        const context = RxModsManager.getContext(versionId);
        if (!context || !RxLaunchCheck.LOADERS.includes(context.loader) || !fs.existsSync(context.modsPath)) return empty;
        const target = RxModMeta.getTarget(versionId);
        if (target?.loader === "vanilla") return empty;
        const {entries} = await RxCrashAnalyzer.loadMods(context.modsPath, target);
        const problems = [];
        const depMap = new Map();
        const incompatibleSet = new Set();

        for (const entry of entries) {
            if (!entry.enabled || entry.compat?.verdict !== "error") continue;
            const errorChecks = entry.compat.checks.filter(check => check.level === "error");
            const modName = entry.meta?.name || entry.fileName;
            const missingIds = [];
            let hasNonDepError = false;
            for (const check of errorChecks) {
                if (check.dependency) {
                    const slug = RxLaunchCheck.resolveDepSlug(check.dependency);
                    missingIds.push(slug);
                    if (!depMap.has(slug)) depMap.set(slug, {id: check.dependency, slug, requiredBy: []});
                    const rec = depMap.get(slug);
                    if (!rec.requiredBy.includes(modName)) rec.requiredBy.push(modName);
                } else {
                    hasNonDepError = true;
                }
            }
            if (hasNonDepError) incompatibleSet.add(entry.fileName);
            problems.push({
                fileName: entry.fileName,
                name: modName,
                errors: errorChecks.map(check => check.text),
                missingDeps: [...new Set(missingIds)],
                incompatible: hasNonDepError
            });
        }
        return {
            problems,
            missingDeps: [...depMap.values()],
            incompatibleFiles: [...incompatibleSet],
            context,
            target
        };
    };

    static problems = async (versionId) => (await RxLaunchCheck.analyze(versionId)).problems;

    static installMissingDeps = async (versionId, deps = null) => {
        const analysis = await RxLaunchCheck.analyze(versionId);
        const context = analysis.context;
        const target = analysis.target;
        const list = Array.isArray(deps) && deps.length
            ? deps.map(d => typeof d === "string" ? RxLaunchCheck.resolveDepSlug(d) : d.slug).filter(Boolean)
            : analysis.missingDeps.map(d => d.slug);
        const unique = [...new Set(list)];
        if (!context || !target?.loader || !target?.mcText || !unique.length) return {installed: [], failed: unique};
        const gameMatch = String(target.mcText).match(/\d+\.\d+(?:\.\d+)?/);
        const modrinthTarget = {loader: target.loader, game: gameMatch ? gameMatch[0] : target.mcText};
        const installed = [];
        const failed = [];
        const snap = typeof RxSnapshots !== "undefined"
            ? RxSnapshots.begin(context.gameRoot, {kind: "deps", label: unique.slice(0, 4).join(", "), packId: context.packId})
            : null;
        for (const slug of unique) {
            try {
                const files = await RxModrinthCatalog.installByName(slug, context.modsPath, modrinthTarget);
                files.forEach(name => {
                    installed.push(name);
                    if (snap) RxSnapshots.added(snap, path.join(context.modsPath, String(name)));
                });
            } catch (error) {
                RxCollector.writeLog(`LaunchCheck: Auto-install dep failed [slug=${slug}] [error=${error?.message || error}]`);
                failed.push(slug);
            }
        }
        if (snap) {
            if (installed.length) RxSnapshots.commit(snap);
            else RxSnapshots.discard(snap);
        }
        return {installed, failed};
    };

    static disableIncompatible = (versionId, fileNames = []) => {
        const context = RxModsManager.getContext(versionId);
        if (!context || !fs.existsSync(context.modsPath) || !fileNames.length) return [];
        const modsRoot = path.resolve(context.modsPath);
        const disabled = [];
        for (const name of fileNames) {
            const clean = path.basename(String(name || ""));
            if (!clean || clean !== name || !/\.jar$/i.test(clean)) continue;
            const src = path.resolve(modsRoot, clean);
            const dst = path.resolve(modsRoot, `${clean}.disabled`);
            if (path.dirname(src) !== modsRoot || !fs.existsSync(src)) continue;
            try {
                fs.renameSync(src, dst);
                disabled.push(clean);
            } catch (_) {}
        }
        if (disabled.length) RxCollector.writeLog(`LaunchCheck: Disabled incompatible mods [${disabled.join(", ")}]`);
        return disabled;
    };

    // true — можно запускать
    static run = async (versionId) => {
        if (!RxLaunchCheck.isEnabled()) return true;
        let analysis;
        try {
            analysis = await RxUtils.promiseWithTimeout(RxLaunchCheck.analyze(versionId), RxLaunchCheck.TIMEOUT);
        } catch (error) {
            RxCollector.writeLog(`LaunchCheck: Skipped [error=${error}]`);
            return true;
        }
        const problems = analysis?.problems || [];
        if (!problems.length) return true;
        RxCollector.writeLog(`LaunchCheck: ${problems.length} problem mod(s) [${problems.map(item => item.fileName).join(", ")}]`);
        const shown = problems.slice(0, 6);
        const hasMissing = analysis.missingDeps.length > 0 && typeof RxModrinthCatalog !== "undefined";
        const hasIncompatible = analysis.incompatibleFiles.length > 0;
        const extraButton = hasMissing
            ? {
                text: (MESSAGES.launchCheck.installDeps || "Установить зависимости ({0})").replace("{0}", analysis.missingDeps.length),
                icon: "download"
            }
            : hasIncompatible
                ? {
                    text: (MESSAGES.launchCheck.disableBroken || "Отключить несовместимые ({0})").replace("{0}", analysis.incompatibleFiles.length),
                    icon: "block"
                }
                : {text: MESSAGES.launchCheck.openMods, icon: "extension"};

        const answer = await RxDialog.confirm({
            icon: "report",
            title: MESSAGES.launchCheck.title,
            text: MESSAGES.launchCheck.text.replace("{0}", problems.length),
            items: shown.map(item => ({icon: "error", level: "error", title: item.name, text: item.errors.join(" · ")}))
                .concat(problems.length > shown.length ? [{icon: "more_horiz", title: MESSAGES.launchCheck.more.replace("{0}", problems.length - shown.length)}] : []),
            cancelText: MESSAGES.dialog.cancel,
            extraButton,
            confirmText: MESSAGES.launchCheck.playAnyway
        });
        if (answer === "extra") {
            if (hasMissing) {
                RxToasts.create(MESSAGES.launchCheck.installingDeps || "Устанавливаем недостающие зависимости…", "download",
                    analysis.missingDeps.map(d => d.slug).slice(0, 4).join(", "));
                const res = await RxLaunchCheck.installMissingDeps(versionId, analysis.missingDeps);
                if (res.installed.length) {
                    RxToasts.create((MESSAGES.launchCheck.depsInstalled || "Зависимости установлены ({0})").replace("{0}", res.installed.length),
                        "download_done", res.installed.slice(0, 4).join(", "), "success");
                }
                if (res.failed.length) {
                    RxToasts.create(MESSAGES.launchCheck.depsFailed || "Не все зависимости нашлись на Modrinth",
                        "warning", res.failed.join(", "), "warning");
                }
                const recheck = await RxLaunchCheck.analyze(versionId);
                if (recheck.problems.length === 0) return true;
                await RxModals.switchModal("mods");
                return false;
            }
            if (hasIncompatible) {
                const disabled = RxLaunchCheck.disableIncompatible(versionId, analysis.incompatibleFiles);
                if (disabled.length) {
                    RxToasts.create((MESSAGES.launchCheck.brokenDisabled || "Отключено несовместимых модов: {0}").replace("{0}", disabled.length),
                        "block", disabled.slice(0, 4).join(", "), "success");
                    const recheck = await RxLaunchCheck.analyze(versionId);
                    if (recheck.problems.length === 0) return true;
                }
                await RxModals.switchModal("mods");
                return false;
            }
            await RxModals.switchModal("mods");
            return false;
        }
        return answer === true;
    };
}
