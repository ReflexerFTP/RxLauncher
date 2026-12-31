class RxCollector {
    // Собрать архив отладки
    static collectDebugData = async () => {
        RxCollector.writeLog("Collecting debug archive");
        // Архив отправляют в поддержку и друзьям: имени компьютера, домашней папки и ID лаунчера в нём нет никогда
        const archiveName = `RxLauncher-debug-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}`;
        const archiveDirPath = path.join(USERDATA_PATH, archiveName);
        // Журнал уже вычищен при записи, но секреты могли стать известны позже — вычищаем ещё раз
        const scrub = (text) => RxPrivacy.anonymize(RxCollector.redact(text));
        const debugInfo = {
            cpu: os.cpus()[0],
            ram: Math.round(os.totalmem() / 1024 / 1024),
            arch: os.arch(),
            win: os.release(),
            portable: global.IS_PORTABLE === true,
            appDataDir: USERDATA_PATH,
            resolvedRoot: path.resolve("./"),
            version: LAUNCHER_VERSION,
            processVersions: process.versions,
            javas: RxJavaManager.getLocal(),
            packsCount: RxPacks.getPacksList().length,
            settings: {...RxConfig.readConfig(), anonymousInstallId: undefined}
        };
        const files = {
            "last.log": scrub(LAST_LOG),
            "timestamp": Date.now().toString(),
            "localStorage": scrub(JSON.stringify(window.localStorage)),
            "data.json": scrub(JSON.stringify(debugInfo))
        };
        // Лог последнего запуска игры (в журнал лаунчера вывод игры больше не попадает)
        try {
            const gameLog = RxGameLogs.latestFile();
            if (gameLog && fs.existsSync(gameLog)) files["game.log"] = scrub(fs.readFileSync(gameLog, "utf8").slice(-4 * 1024 * 1024));
        } catch (_) {}
        try {
            fs.mkdirSync(archiveDirPath);
            for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(archiveDirPath, name), text);
            await RxUtils.compressDirectory(path.join(USERDATA_PATH, `${archiveName}.zip`), archiveDirPath);
            openExternal(USERDATA_PATH);
        } catch (error) {
            RxCollector.writeLog(`Debug archive failed [error=${error?.message || error}]`);
        } finally {
            for (const name of Object.keys(files)) fs.rmSync(path.join(archiveDirPath, name), {force: true});
            try { fs.rmdirSync(archiveDirPath); } catch (_) {}
        }
    }

    // Значения токенов текущей сессии: вырезаются из журнала, где бы ни встретились (--xuid, --clientId, --session…)
    static secrets = new Set();
    static addSecrets = (...values) => {
        values.forEach(value => { if (typeof value === "string" && value.length >= 8) RxCollector.secrets.add(value); });
        if (RxCollector.secrets.size > 20) RxCollector.secrets = new Set([...RxCollector.secrets].slice(-20));
    };

    static redact = (text) => {
        let line = String(text)
            .replace(/(authorization["\s:=]+(?:(?:bearer|basic)[ \t]+)?)[^"\s,}]+/gi, "$1[REDACTED]")
            .replace(/((?:access[_-]?token|client[_-]?token|password)["\s:=]+)[^"\s,}]+/gi, "$1[REDACTED]")
            // Аргументы запуска Minecraft, в которых бывают секреты сессии
            .replace(/(--(?:accessToken|clientId|xuid|session|proxyPass)\s+)(\S+)/g, "$1[REDACTED]");
        for (const secret of RxCollector.secrets) if (line.includes(secret)) line = line.split(secret).join("[REDACTED]");
        return line;
    };

    static writeLog = (...data) => {
        let logDate = new Date().toISOString();
        let line = RxCollector.redact(data.join(" "));
        if (typeof RxPrivacy !== "undefined") line = RxPrivacy.maskIfParanoid(line);
        let newPart = "\n" + "[" + logDate + "] " + line
        global.LAST_LOG = global.LAST_LOG + newPart;
        if (global.LAST_LOG.length > 1024 * 1024) {
            global.LAST_LOG = global.LAST_LOG.slice(-768 * 1024);
        }
        if (typeof RxConsoleUI !== "undefined") {
            RxConsoleUI.append(newPart);
        } else if (typeof updateConsole === "function") {
            updateConsole();
        }
    }

    static collectAndSendStats = async () => {
        if (RxConfig.read("sendTechnicalStats", false) !== true) return false;
        // Сервера статистики сейчас нет — ничего никуда не отправляем
        if (!STATS_URL) return false;
        if (RxConfig.read("serverPrivacyMode", false) === true) {
            RxCollector.writeLog("Stats skipped: server privacy mode enabled");
            return false;
        }
        // Режим паранойи: не отправляем вообще ничего и не читаем ID компьютера
        if (RxPrivacy.isParanoid()) {
            RxCollector.writeLog("Stats skipped: paranoia mode enabled");
            return false;
        }

        RxCollector.writeLog("Collecting stats");
        machineUuid().then((uniqueId) => {
            let platformInfo = {
                name: os.type(),
                release: os.release(),
                arch: process.arch,
                version: os.version(),
            };

            let cpuSummary = os.cpus();

            let cpuInfo = {
                model: cpuSummary[0].model,
                speed: cpuSummary[0].speed,
                cores: cpuSummary.length,
            };

            let collectedStats = {
                platform: platformInfo,
                totalRAM: Math.round(os.totalmem() / 1024 / 1024),
                cpu: cpuInfo,
                uniqueID: uniqueId,
                version: LAUNCHER_VERSION,
                javas: RxJavaManager.getLocal(),
                packsCount: RxPacks.getPacksList().length,
                versionsInstalledCount: RxVersionsManager.getInstalledVersionsList().length,
                versions: process.versions
            };
            $.get(
                STATS_URL + encodeURIComponent(JSON.stringify(collectedStats)),
                () => {
                    RxCollector.writeLog("Stats sent successfully");
                    return true;
                }
            );
        });
    }

    static setupLogHijacking = () => {
        // Добавляем хэндлинг ошибок
        window.onerror = (errorMsg, url, lineNumber) => {
            RxCollector.writeLog("========================");
            RxCollector.writeLog("window.onerror triggered at", Date.now());
            RxCollector.writeLog("Message:", errorMsg);
            RxCollector.writeLog("URL:", url);
            RxCollector.writeLog("Line number:", lineNumber);
            RxCollector.writeLog("========================");
        };

        window.addEventListener("error", function (e) {
            RxCollector.writeLog("========================");
            RxCollector.writeLog("error event triggered at", Date.now());
            // e.error бывает пустым (ошибка чужого скрипта, ResizeObserver) — раньше обработчик ошибок сам падал на этом
            RxCollector.writeLog("Message:", e.error?.message || e.message || "unknown");
            if (e.error?.stack) RxCollector.writeLog("Stack:", e.error.stack);
            RxCollector.writeLog("========================");
        });

        // Заменяем функции консоли
        let oldConsole = console;
        // Остальные методы (debug, table, group, time…) — как были: без них любой такой вызов ронял код
        let newConsole = Object.create(oldConsole);
        newConsole.log = function (...log) {
            oldConsole.log(...log);
            RxCollector.writeLog("BROWSER:", ...log);
        };

        newConsole.info = function (...log) {
            oldConsole.info(...log);
            RxCollector.writeLog("BROWSER:", ...log);
        };

        newConsole.warn = function (...log) {
            oldConsole.warn(...log);
            RxCollector.writeLog("BROWSER:", ...log);
        };

        newConsole.error = function (...log) {
            oldConsole.error(...log);
            RxCollector.writeLog("BROWSER:", ...log);
        };
        window.console = newConsole;
        return true;
    }
}
