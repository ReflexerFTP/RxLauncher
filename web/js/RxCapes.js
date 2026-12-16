// Плащи RxLauncher. Нарисованный или загруженный плащ хранится на rxlauncher.xyz (загружать могут Игрок+ и админы).
// В игре его показывает агент rxcapes.jar: лаунчер подключает его к любой версии и загрузчику, агент спрашивает
// у сервера плащ по нику игрока — поэтому плащи видят только те, кто играет через RxLauncher
class RxCapes {
    // Агент лежит в assets/agents; перед запуском копируется в кэш и сверяется по SHA-256
    static AGENT = Object.freeze({file: "rxcapes.jar", sha256: "bd99c51feea45c8b4d60e782e393eec09e4d41d62a9b1bd973c8038eb0f3e136"});
    static GROUPS = ["developer", "admin", "tester_plus", "player_plus"];
    static CONFIG_KEY = "rxCapesInGame";
    static BADGE_KEY = "rxBadgeInGame";
    static NICK = /^[A-Za-z0-9_]{1,16}$/;

    static enabledInGame = () => RxConfig.read(RxCapes.CONFIG_KEY, true) !== false;
    static setEnabledInGame = (enabled) => RxConfig.write(RxCapes.CONFIG_KEY, enabled === true);
    static badgeInGame = () => RxConfig.read(RxCapes.BADGE_KEY, true) !== false;
    // Значок Rx в табе — поддерживаемые версии игры (с любым загрузчиком)
    static BADGE_VERSIONS = ["1.16.5", "1.20.1", "1.20.4", "1.20.6", "1.21", "1.21.1", "1.21.3", "1.21.4", "1.21.5", "1.21.8", "1.21.11"];
    static badgeVersion = (versionParsed) => {
        if (!versionParsed || ["custom", "horizon", "pack"].includes(versionParsed.type)) return false;
        const game = String(versionParsed.name || "").match(/^\d+\.\d+(?:\.\d+)?/)?.[0];
        return RxCapes.BADGE_VERSIONS.includes(game);
    };
    static isAllowedGroup = (group) => RxCapes.GROUPS.includes(group);

    // Подключить агент к запуску. Любая ошибка здесь не мешает игре запуститься
    // Один агент на плащи и значок Rx в табе; аргумент: «адрес;capes=on;badge=on;nick=Steve»
    static setupLaunch = async (config, activeAccount, versionParsed = null) => {
        const capes = RxCapes.enabledInGame();
        const badge = RxCapes.badgeInGame() && RxCapes.badgeVersion(versionParsed);
        if (!capes && !badge) return config;
        try {
            const source = path.join(__dirname, "assets", "agents", RxCapes.AGENT.file);
            const target = path.join(GAME_DATA, "cache", `rxcapes-${RxCapes.AGENT.sha256.slice(0, 12)}.jar`);
            const hashes = {sha256: RxCapes.AGENT.sha256};
            if (!await RxHttp.isFileValid(target, hashes)) {
                fs.mkdirSync(path.dirname(target), {recursive: true});
                fs.copyFileSync(source, target);
            }
            if (!await RxHttp.isFileValid(target, hashes)) throw new Error("Unverified cape agent");
            if (!Array.isArray(config.customArgs)) config.customArgs = [];
            const options = [`capes=${capes ? "on" : "off"}`, `badge=${badge ? "on" : "off"}`];
            // Свой ник агент отмечает в API, пока игра запущена: значок видят другие игроки RxLauncher
            const nick = String(RxAccountsManager.getAccount(activeAccount)?.nickname || "");
            if (badge && RxCapes.NICK.test(nick)) options.push(`nick=${nick}`);
            config.customArgs.push(`-javaagent:${target.replaceAll("\\", "/")}=${SITE_URL};${options.join(";")}`);
            RxCollector.writeLog(`RxCapes: Agent attached [${options.filter(option => !option.startsWith("nick=")).join(" ")}]`);
            if (capes) RxCapes.bindGameNick(activeAccount);
        } catch (error) {
            RxCollector.writeLog(`RxCapes: Agent not attached [error=${error?.message || error}]`);
        }
        return config;
    };

    // Игровой ник отличается от ника аккаунта (Ely.by, второй профиль) — плащ будет виден и на нём
    static bindGameNick = (activeAccount) => {
        try {
            if (!RxAccount.isLoggedIn() || !RxCapes.isAllowedGroup(RxAccount.user?.group)) return;
            const nick = String(RxAccountsManager.getAccount(activeAccount)?.nickname || "");
            if (!RxCapes.NICK.test(nick) || nick.toLowerCase() === RxAccount.user.nick.toLowerCase()) return;
            RxAccount.call("capes/nick", {nick}).catch(error => RxCollector.writeLog(`RxCapes: Nick not bound [error=${error?.code || error}]`));
        } catch (_) {}
    };

    static state = () => RxAccount.call("capes/me");
    static save = (pngBase64) => RxAccount.call("capes/save", {png: pngBase64});
    static remove = () => RxAccount.call("capes/delete");
}
