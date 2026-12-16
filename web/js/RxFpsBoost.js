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

    static install = async (packId, {mcVersion, loader, shaders = false} = {}) => {
        const items = RxFpsBoost.plan(loader, shaders);
        if (!items.length || !mcVersion || !packId) return {installed: [], skipped: []};
        const modsPath = path.join(RxInstancesUI.dirFor(packId), "mods");
        fs.mkdirSync(modsPath, {recursive: true});
        const target = {loader, game: mcVersion};
        const t = MESSAGES.instances || {};
        RxToasts.create(t.fpsInstalling || "Устанавливаем моды оптимизации FPS…", "speed", `${loader} ${mcVersion}`, 3500);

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
        await Promise.all([worker(), worker()]);
        RxCollector.writeLog(`FpsBoost: Done [pack=${packId}] [installed=${installed.length}] [skipped=${skipped.length}]`);
        if (installed.length > 0) {
            const msg = (t.fpsInstalled || "Установлено модов оптимизации: {0}").replace("{0}", installed.length);
            RxToasts.create(msg, "bolt", installed.map(item => item.slug).join(", "), "success");
        } else {
            RxToasts.create(t.fpsNone || "Под эту версию пока нет готовых модов FPS", "info", `${loader} ${mcVersion}`, "warning");
        }
        try {
            RxInstancesUI.render();
            if (typeof Rx5 !== "undefined") Rx5.renderHome();
        } catch (_) {}
        return {installed, skipped};
    };
}
