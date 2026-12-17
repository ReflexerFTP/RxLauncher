// Пресет «FPS Boost в 1 клик» при создании сборки: подбор и проверка модов оптимизации с Modrinth
class RxFpsBoost {
    static SUPPORTED_LOADERS = ["fabric", "quilt", "neoforge", "forge"];

    static parseTarget = (versionId) => {
        if (!versionId || !String(versionId).includes("-")) return null;
        const parsed = typeof RxVersionsManager !== "undefined"
            ? RxVersionsManager.parseVersionID(versionId)
            : {type: String(versionId).split("-")[0], name: String(versionId).split("-").slice(1).join("-")};
        if (!RxFpsBoost.SUPPORTED_LOADERS.includes(parsed.type)) return null;
        const match = String(parsed.name || "").match(/\d+\.\d+(?:\.\d+)?/);
        if (!match) return null;
        return {loader: parsed.type, mcVersion: match[0]};
    };

    static plan = (loader, shaders = false) => {
        const l = String(loader || "").toLowerCase();
        if (!RxFpsBoost.SUPPORTED_LOADERS.includes(l)) return [];
        let list;
        if (l === "fabric") {
            list = [
                {slug: "fabric-api"},
                {slug: "sodium"},
                {slug: "lithium"},
                {slug: "ferrite-core"},
                {slug: "entityculling"},
                {slug: "immediatelyfast"}
            ];
            if (shaders) list.push({slug: "iris"});
        } else if (l === "quilt") {
            list = [
                {slug: "qsl", fallback: "fabric-api"},
                {slug: "sodium"},
                {slug: "lithium"},
                {slug: "ferrite-core"},
                {slug: "entityculling"},
                {slug: "immediatelyfast"}
            ];
            if (shaders) list.push({slug: "iris"});
        } else if (l === "neoforge") {
            list = [
                {slug: "sodium", fallback: "embeddium"},
                {slug: "lithium"},
                {slug: "ferrite-core"},
                {slug: "entityculling"},
                {slug: "immediatelyfast"}
            ];
            if (shaders) list.push({slug: "iris", fallback: "oculus"});
        } else {
            // forge
            list = [
                {slug: "embeddium"},
                {slug: "ferrite-core"},
                {slug: "entityculling"},
                {slug: "immediatelyfast"},
                {slug: "modernfix"}
            ];
            if (shaders) list.push({slug: "oculus"});
        }
        return list;
    };

    static comfortPlan = (loader) => {
        const l = String(loader || "").toLowerCase();
        if (!RxFpsBoost.SUPPORTED_LOADERS.includes(l)) return [];
        if (l === "fabric") {
            return [
                {slug: "fabric-api"},
                {slug: "zoomify"},
                {slug: "appleskin"},
                {slug: "shulkerboxtooltip"},
                {slug: "betterf3"},
                {slug: "modmenu"}
            ];
        }
        if (l === "quilt") {
            return [
                {slug: "qsl", fallback: "fabric-api"},
                {slug: "zoomify"},
                {slug: "appleskin"},
                {slug: "shulkerboxtooltip"},
                {slug: "betterf3"},
                {slug: "modmenu"}
            ];
        }
        return [
            {slug: "zoomify", fallback: "ok-zoomer"},
            {slug: "appleskin"},
            {slug: "shulkerboxtooltip"},
            {slug: "betterf3"},
            {slug: "configured"}
        ];
    };

    static install = async (packId, {mcVersion, loader, shaders = false, comfort = false, fps = true} = {}) => {
        const combined = [];
        const seen = new Set();
        const addAll = (list) => {
            for (const item of list) {
                if (!seen.has(item.slug)) {
                    seen.add(item.slug);
                    combined.push(item);
                }
            }
        };
        if (fps) addAll(RxFpsBoost.plan(loader, shaders));
        if (comfort) addAll(RxFpsBoost.comfortPlan(loader));
        const items = combined;
        if (!items.length || !mcVersion || !packId) return {installed: [], skipped: []};
        const modsPath = path.join(RxInstancesUI.dirFor(packId), "mods");
        fs.mkdirSync(modsPath, {recursive: true});
        const target = {loader, game: mcVersion};
        const t = MESSAGES.instances || {};
        RxToasts.create(fps ? (t.fpsInstalling || "Устанавливаем моды оптимизации FPS…") : (t.pvpInstalling || "Устанавливаем пресет Комфорт / PvP…"), "speed", `${loader} ${mcVersion}`, 3500);

        const installed = [];
        const skipped = [];
        let cursor = 0;
        const worker = async () => {
            while (cursor < items.length) {
                const entry = items[cursor++];
                try {
                    let version = await RxModrinthCatalog.pickVersion(entry.slug, target);
                    let chosen = entry.slug;
                    if (!version && entry.fallback) {
                        version = await RxModrinthCatalog.pickVersion(entry.fallback, target);
                        chosen = entry.fallback;
                    }
                    const file = version ? RxModrinthCatalog.primaryFile(version) : null;
                    if (!file) {
                        skipped.push(entry.slug);
                        continue;
                    }
                    const fileName = await RxModrinthCatalog.download(file, modsPath);
                    installed.push({slug: chosen, fileName});
                } catch (error) {
                    RxCollector.writeLog(`FpsBoost: Skipped ${entry.slug} [error=${error?.message || error}]`);
                    skipped.push(entry.slug);
                }
            }
        };
        await Promise.all([worker(), worker(), worker()]);
        RxCollector.writeLog(`FpsBoost: Done [pack=${packId}] [installed=${installed.length}] [skipped=${skipped.length}]`);
        if (installed.length > 0) {
            const msg = (t.fpsInstalled || "Установлено модов: {0}").replace("{0}", installed.length);
            RxToasts.create(msg, "bolt", installed.map(item => item.slug).join(", "), "success");
        } else {
            RxToasts.create(t.fpsNone || "Под эту версию пока нет готовых модов", "info", `${loader} ${mcVersion}`, "warning");
        }
        try {
            RxInstancesUI.render();
            if (typeof Rx5 !== "undefined") Rx5.renderHome();
        } catch (_) {}
        return {installed, skipped};
    };
}
