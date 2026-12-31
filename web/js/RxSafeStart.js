// Запуск без модов: та же версия, загрузчик и Java, но в отдельной чистой папке. Папка сборки не меняется,
// и её миры там не видны: мир с модами, открытый без модов, теряет блоки и вещи из них
class RxSafeStart {
    static t = (key) => MESSAGES.safeStart[key];

    static root = () => path.join(GAME_DATA, "clean-start");

    // Папка своя на каждую версию игры: настройки новой версии старая не прочитает
    static directoryFor = (baseVersion) => path.join(RxSafeStart.root(), String(baseVersion || "game").replace(/[^\w.-]+/g, "_"));

    static modCount = (versionId) => {
        const context = RxModsManager.getContext(versionId);
        if (!context) return 0;
        try { return fs.readdirSync(context.modsPath).filter(name => /\.jar$/i.test(name)).length; } catch (_) { return 0; }
    };

    // Чистая папка: прежние моды и конфиги убраны, управление и громкость — как в сборке, ресурспаки выключены
    static prepare = (baseVersion, gameDirectory) => {
        const directory = RxSafeStart.directoryFor(baseVersion);
        fs.mkdirSync(directory, {recursive: true});
        ["mods", "config"].forEach(name => fs.rmSync(path.join(directory, name), {recursive: true, force: true}));
        try {
            const text = fs.readFileSync(path.join(gameDirectory, "options.txt"), "utf8");
            fs.writeFileSync(path.join(directory, "options.txt"), text.replace(/^(resourcePacks|incompatibleResourcePacks):.*$/gm, "$1:[]"));
        } catch (_) {} // у сборки ещё нет настроек — игра создаст свои
        return directory;
    };

    static launch = async (versionId = RxVersionsManager.getActiveVersion()) => {
        if (!versionId || versionId === "none") return RxFlyout.startSelectedVersion();
        const count = RxSafeStart.modCount(versionId);
        if (!count) {
            RxToasts.create(RxSafeStart.t("noMods"), "extension_off", RxSafeStart.t("noModsText"));
            return false;
        }
        if (RxAccountsManager.getActiveAccount() === "none") return RxFlyout.startSelectedVersion();
        const confirmed = await RxDialog.confirm({
            icon: "extension_off", title: RxSafeStart.t("title"), text: RxVersionsManager.versionToDisplayName(versionId),
            items: [
                {icon: "extension_off", title: RxSafeStart.t("offTitle").replace("{0}", count), text: RxSafeStart.t("offText")},
                {icon: "public_off", title: RxSafeStart.t("worldsTitle"), text: RxSafeStart.t("worldsText")}
            ],
            confirmText: RxSafeStart.t("start")
        });
        if (!confirmed) return false;
        await RxModals.switchModal("content");
        RxCollector.writeLog(`SafeStart: launching without mods [version=${versionId}] [mods=${count}]`);
        return RxStarter.simpleStart(versionId, {accountId: RxAccountsManager.getActiveAccount(), server: "", world: "", safe: true});
    };

    // Игра закрылась сама и до этого загрузилась — виноваты моды. Что делать дальше, решает игрок
    static finished = async (versionId, {loaded = false, crashed = false} = {}) => {
        if (crashed || !loaded) return false;
        const canSearch = RxSafeStart.modCount(versionId) > 1;
        const result = await RxDialog.open({
            icon: "check_circle", title: RxSafeStart.t("worksTitle"), text: RxSafeStart.t("worksText"),
            buttons: [{id: "close", text: MESSAGES.commons.close}, ...(canSearch ? [{id: "find", text: RxSafeStart.t("find"), icon: "troubleshoot", primary: true}] : [])]
        });
        if (result.button !== "find") return true;
        RxVersionsManager.setActiveVersion(versionId);
        await RxModals.switchModal("mods");
        return RxModBisect.start();
    };
}
