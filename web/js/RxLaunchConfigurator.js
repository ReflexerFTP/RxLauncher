class RxLaunchConfigurator {
    static ZIP_EOCD_SIGNATURE = [0x50, 0x4b, 0x05, 0x06];
    static ZIP64_EOCD_SIGNATURE = [0x50, 0x4b, 0x06, 0x06];

    static isQuickPlayVersion = (versionNumber) => {
        const match = String(versionNumber || "").match(/(\d+)\.(\d+)/);
        if (!match) return false;
        const major = Number(match[1]);
        const minor = Number(match[2]);
        return major > 1 || (major === 1 && minor >= 20);
    };

    static sanitizeWorldName = (world) => {
        const value = String(world || "").trim();
        if (!value || value.length > 128 || /[\\/\0\r\n]/.test(value) || value === "." || value === "..") return "";
        return value;
    };

    // Окно игры откроется, когда она загрузится. Полный экран игра показывает сама — его не прячем
    static windowGate = (config) => {
        if (RxConfig.read("showGameWhenLoaded", true) === false || config.horizon || config.window?.fullscreen === true) return "";
        return path.join(GAME_DATA, "cache", `rxwindow-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}.lock`);
    };

    // Окно игры: часть экрана (три четверти, 16:9) или весь экран. Без размера Minecraft открывает крошечное окно 854×480
    static gameWindow = (gameArgs = "", screen = window.screen, ratio = window.devicePixelRatio || 1) => {
        if (RxConfig.read("gameInFullscreen", false) === true) return {fullscreen: true};
        // Размер, который игрок написал в параметрах запуска сам, не перебиваем
        if (/(?:^|\s)--(?:width|height|fullscreen)\b/.test(gameArgs)) return {fullscreen: false};
        const available = {width: Number(screen?.availWidth) * ratio, height: Number(screen?.availHeight) * ratio};
        if (!(available.width >= 640 && available.height >= 480)) return {fullscreen: false};
        const width = Math.max(854, Math.min(available.width * 0.75, available.height * 0.75 * 16 / 9));
        const even = (value) => Math.round(value / 2) * 2;
        return {fullscreen: false, width: even(width), height: even(width * 9 / 16)};
    };

    static splitServerHostPort = (server) => {
        const value = String(server || "").trim();
        if (!value) return {host: "", port: ""};
        if (value.startsWith("[")) {
            const m = value.match(/^\[([^\]]+)\](?::(\d+))?$/);
            return m ? {host: m[1], port: m[2] || ""} : {host: value, port: ""};
        }
        const idx = value.lastIndexOf(":");
        if (idx > 0 && /^\d+$/.test(value.slice(idx + 1))) {
            return {host: value.slice(0, idx), port: value.slice(idx + 1)};
        }
        return {host: value, port: ""};
    };

    // options: javaPath / javaMajor — Java, выбранная при запуске (в том числе своя Java сборки), instance — личные настройки сборки
    static createConfigForVersion = async (version, javaVersion, loaderVersion = "", options = {}) => {
        RxCollector.writeLog(`Config: Preparing launch config [version=${version}] [java=${javaVersion}]`);
        RxLaunchConfigurator.lastError = null;
        if (version.split("-").length < 2) {
            return false;
        }

        const versionParsed = RxVersionsManager.parseVersionID(version);

        const sourceId = options.sourceId || version;
        const server = options.server === undefined ? selectedServerFromList : options.server;
        const maxMemory = RxMemoryAdvisor.launchMemoryMb(sourceId);
        let resultConfig = {
            memory: {
                min: Math.min(1500, maxMemory), // -Xms не может быть больше -Xmx
                max: maxMemory
            }
        };
        RxCollector.writeLog(`Config: Memory ${maxMemory} MB [auto=${RxMemoryAdvisor.isEnabled()}]`);

        const activeAccount = options.accountId || RxAccountsManager.getActiveAccount();
        resultConfig.authorization = await RxAccountsManager.getAccountMCLCData(activeAccount);
        if (resultConfig.authorization) {
            RxCollector.addSecrets(resultConfig.authorization.access_token, resultConfig.authorization.client_token);
        }
        if (!resultConfig.authorization) {
            RxCollector.writeLog("Configurator: authorization config data is NULL!");
            return false;
        }

        if (options.javaPath) {
            resultConfig.javaPath = options.javaPath;
        } else if (RxConfig.read("autoSelectJava", true) === true) {
            resultConfig.javaPath = RxJavaManager.getPath(javaVersion);
        } else {
            resultConfig.javaPath = RxConfig.read("selectedJava");
        }

        RxCollector.writeLog("Config: Prepared first version");

        const moddedLaunchConfig = await RxLaunchConfigurator.getModdedLaunchConfig(versionParsed.type, versionParsed.name, loaderVersion);
        if (!moddedLaunchConfig || typeof moddedLaunchConfig !== "object") {
            RxCollector.writeLog("Config: Failed to get modded launch config");
            return false;
        }

        const launchRootPath = (typeof moddedLaunchConfig.root === "string" && moddedLaunchConfig.root.length > 0)
            ? moddedLaunchConfig.root
            : GAME_DATA;
        const removedCorruptedJars = RxLaunchConfigurator.cleanupCorruptedLaunchJars(launchRootPath, versionParsed.type, version);
        if (removedCorruptedJars > 0) {
            RxCollector.writeLog(`Config: Removed corrupted launch jars [count=${removedCorruptedJars}]`);
        }

        RxCollector.writeLog(`Config: Prepared modded launch config [type=${versionParsed.type}]`);
        resultConfig = {...moddedLaunchConfig, ...resultConfig};
        resultConfig.preferDiscreteGpu = RxConfig.read("preferDiscreteGpu", true) !== false;
        resultConfig = RxLaunchConfigurator.applySettingsFixesToConfig(versionParsed, resultConfig, options.instance, sourceId, server, options.quickPlayWorld || "");
        RxCollector.writeLog("Config: Fixes applied");

        if (options.instance?.optimizations !== false) {
            resultConfig = RxLaunchConfigurator.applyRuntimeEnhancements(resultConfig, "javaMajor" in options ? options.javaMajor
                : RxConfig.read("autoSelectJava", true) === true ? Number(javaVersion) || 0 : 0);
            RxCollector.writeLog("Config: Runtime enhancements applied");
        }
        // Переменные окружения сборки (ядро отбрасывает те, что подсовывают Java аргументы)
        const env = RxInstanceSettings.parseEnv(options.instance?.env);
        if (Object.keys(env).length) resultConfig.env = env;

        RxCollector.writeLog("Config: Setup of authlib-injector and resolving promises");
        resultConfig = await RxLaunchConfigurator.setupAuthlib(resultConfig, activeAccount);
        if (!resultConfig.horizon) {
            let token = "";
            if (typeof crypto !== "undefined" && crypto) {
                if (typeof crypto.randomBytes === "function") {
                    token = crypto.randomBytes(8).toString("hex");
                } else if (typeof crypto.getRandomValues === "function") {
                    const bytes = new Uint8Array(8);
                    crypto.getRandomValues(bytes);
                    token = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
                }
            } else if (typeof require === "function") {
                try {
                    const nodeCrypto = require("crypto");
                    if (typeof nodeCrypto?.randomBytes === "function") token = nodeCrypto.randomBytes(8).toString("hex");
                } catch {}
            }
            if (token) {
                resultConfig.rxStatsToken = token;
                if (typeof RxCollector !== "undefined" && typeof RxCollector?.addSecrets === "function") RxCollector.addSecrets(token);
            }
        }
        const gate = RxLaunchConfigurator.windowGate(resultConfig);
        if (gate) resultConfig.windowGate = gate;
        return RxCapes.setupLaunch(resultConfig, activeAccount, versionParsed, server);
    }

    static setupAuthlib = async (config, activeAccount) => {
        let configResult = config;
        const accountData = RxAccountsManager.getAccount(activeAccount);
        if (!accountData || accountData.type !== "elyby") {
            return configResult;
        }

        const trusted = require('../runtimeSecurity').AUTHLIB;
        const authlibInjectorPath = path.join(GAME_DATA, 'cache', 'authlib-injector-' + trusted.version + '.jar');
        const hashes = {sha256: trusted.sha256};
        if (!await RxHttp.isFileValid(authlibInjectorPath, hashes)) {
            await RxDownloader.downloadFile(trusted.url, authlibInjectorPath, 'authlib-injector ' + trusted.version, true, hashes, {expectedSize: trusted.size, maxBytes: trusted.size});
        }
        if (!await RxHttp.isFileValid(authlibInjectorPath, hashes)) throw new Error('Unverified authentication agent');

        configResult.customArgs.push(`-javaagent:${authlibInjectorPath.replaceAll(/\\/gi, "/")}=ely.by`);
        if (IS_APP_IN_DEV) {
            configResult.customArgs.push("-Dauthlibinjector.debug=verbose,authlib");
        }
        return configResult;
    }

    static applySettingsFixesToConfig = (versionData, config, instance = null, sourceId = RxVersionsManager.getActiveVersion(), server = selectedServerFromList, quickPlayWorld = "") => {
        let configResult = config;

        if (!Array.isArray(configResult.customArgs)) {
            configResult.customArgs = [];
        }
        if (!Array.isArray(configResult.customLaunchArgs)) {
            configResult.customLaunchArgs = [];
        }
        if (typeof configResult.overrides !== "object" || configResult.overrides === null) {
            configResult.overrides = {};
        }

        const mcVersion = configResult.version?.number || versionData?.name || "";
        const cleanWorld = RxLaunchConfigurator.sanitizeWorldName(quickPlayWorld);
        if (cleanWorld && RxLaunchConfigurator.isQuickPlayVersion(mcVersion)) {
            configResult.customLaunchArgs.push("--quickPlaySingleplayer", cleanWorld);
        } else if (server) {
            if (RxLaunchConfigurator.isQuickPlayVersion(mcVersion)) {
                configResult.customLaunchArgs.push("--quickPlayMultiplayer", server);
            } else {
                const {host, port} = RxLaunchConfigurator.splitServerHostPort(server);
                if (host) {
                    configResult.customLaunchArgs.push("--server", host);
                    if (port) configResult.customLaunchArgs.push("--port", port);
                }
            }
        }

        // Сборка может не брать общие аргументы Java из настроек
        let javaArgs = instance?.useGlobalArgs === false ? "" : RxConfig.read("javaStartParams", "").toString().trim();
        if (javaArgs.length > 0) {
            configResult.customArgs = configResult.customArgs.concat(javaArgs.split(/\s+/).filter(Boolean));
        }
        // Свои JVM-аргументы сборки — после общих, чтобы перекрывать их
        const instanceJavaArgs = String(RxInstancesUI.activeManifest(sourceId)?.javaArgs || "").trim();
        if (instanceJavaArgs.length > 0) {
            configResult.customArgs = configResult.customArgs.concat(instanceJavaArgs.split(/\s+/).filter(Boolean));
        }

        let gameArgs = RxConfig.read("gameStartParams", "").toString().trim();

        const xmsValue = gameArgs.match(/-Xms\d+[MG]/i);
        if (xmsValue && xmsValue.length >= 1) {
            const isGiga = xmsValue[0].slice(-1).toString().toUpperCase() === "G";
            let xmsNumVal = parseInt(xmsValue[0].replaceAll(/[^0-9]/g, ""));
            if (isGiga) {
                xmsNumVal = xmsNumVal * 1024;
            }
            // -Xms из параметров не может превышать -Xmx (иначе Java не стартует)
            configResult.memory.min = Math.min(xmsNumVal, Number(configResult.memory.max) || xmsNumVal);
            gameArgs = gameArgs.replace(xmsValue[0], "").trim();
        }

        if (gameArgs.length > 0) {
            configResult.customLaunchArgs = configResult.customLaunchArgs.concat(gameArgs.split(/\s+/).filter(Boolean));
        }

        configResult.window = RxLaunchConfigurator.gameWindow(gameArgs);

        const separatedPath = path.join(GAME_DATA, "home", "");
        if (!fs.existsSync(separatedPath)) {
            fs.mkdirSync(separatedPath, {recursive: true});
        }

        if (RxConfig.read("separatedStorage") === true && RxConfig.read("fullySeparatedStorage") === false) {
            configResult.overrides.gameDirectory = path.join(GAME_DATA, "home", versionData.id);
        }

        const parsedActive = RxVersionsManager.parseVersionID(sourceId);
        if (parsedActive.type === "pack") {
            configResult.overrides.gameDirectory = path.join(GAME_DATA, "modpacks", parsedActive.name);
        }

        // Сколько файлов MCLC качает одновременно (с 1 потоком тысячи ассетов шли по одному)
        configResult.overrides.maxSockets = RxGameFiles.CONCURRENCY;
        RxCollector.writeLog("Config: Applied user settings");
        return configResult;
    }

    static applyRuntimeEnhancements = (config, javaMajor = 0) => {
        let configResult = config;

        // Generational ZGC на Java 21+: минимальные микрофризы (применяется до G1-профилей)
        if (RxConfig.read("zgcMode", false) === true && javaMajor >= 21) {
            configResult = RxLaunchConfigurator.applyZgcProfile(configResult, javaMajor);
        }

        // Экономия ОЗУ — первой: остальные профили не перекрывают её флаги, а дополняют
        if (RxConfig.read("ramSaverMode", true) === true) {
            configResult = RxLaunchConfigurator.applyRamSaverProfile(configResult, javaMajor);
        }

        // Режим слабого ПК — раньше профиля оптимизации, чтобы его значения были главными
        if (RxConfig.read("lowEndMode", false) === true) {
            configResult = RxLaunchConfigurator.applyLowEndProfile(configResult);
        }

        if (RxConfig.read("rxPerformanceMode", false) === true) {
            configResult = RxLaunchConfigurator.applyRxPerformanceProfile(configResult);
        }

        if (RxConfig.read("networkCompatibilityMode", false) === true) {
            configResult = RxLaunchConfigurator.applyNetworkCompatibilityProfile(configResult);
        }

        return configResult;
    }

    // Generational ZGC (Java 21-22 требует -XX:+ZGenerational; на Java 23+ он включён по умолчанию и на Java 25 удалён)
    static applyZgcProfile = (config, javaMajor = 21) => {
        if (!Array.isArray(config.customArgs)) {
            config.customArgs = [];
        }
        if (config.customArgs.some(arg => /^-XX:\+Use\w+GC$/.test(arg))) {
            RxCollector.writeLog("Config: ZGC skipped (custom GC already set)");
            return config;
        }
        const flags = ["-XX:+UseZGC"];
        if (javaMajor >= 21 && javaMajor < 23) flags.push("-XX:+ZGenerational");
        flags.push("-XX:+DisableExplicitGC", "-XX:+PerfDisableSharedMem");
        flags.forEach(flag => RxLaunchConfigurator.pushUniqueJvmFlag(config.customArgs, flag));
        RxCollector.writeLog(`Config: ZGC profile enabled [java=${javaMajor}]`);
        return config;
    }

    // Экономия оперативной памяти: Java не держит лишнюю кучу. Неиспользуемая память возвращается системе
    // (периодическая сборка G1 — Java 12+), куча сжимается после сборок, одинаковые строки хранятся один раз,
    // мягкие ссылки (кеши модов) живут меньше, стартовая куча — 512 МБ вместо 1.5 ГБ (растёт по мере надобности).
    // javaMajor 0 — своя Java игрока, версия неизвестна: только флаги, которые есть и в Java 8
    static RAM_SAVER_FLAGS = ["-XX:+UseStringDeduplication", "-XX:MinHeapFreeRatio=10", "-XX:MaxHeapFreeRatio=30",
        "-XX:SoftRefLRUPolicyMSPerMB=25"];

    static applyRamSaverProfile = (config, javaMajor = 0) => {
        if (!Array.isArray(config.customArgs)) {
            config.customArgs = [];
        }
        // Другой сборщик мусора, выбранный игроком, не трогаем: флаги ниже рассчитаны на G1
        if (config.customArgs.some(arg => /^-XX:\+Use(?!G1GC)\w+GC$/.test(arg))) {
            RxCollector.writeLog("Config: RAM saver skipped (custom GC)");
            return config;
        }
        const flags = ["-XX:+UseG1GC", ...RxLaunchConfigurator.RAM_SAVER_FLAGS];
        if (javaMajor >= 12) flags.push("-XX:G1PeriodicGCInterval=30000");
        flags.forEach(flag => RxLaunchConfigurator.pushUniqueJvmFlag(config.customArgs, flag));
        if (config.memory && Number(config.memory.max) > 0) {
            config.memory.min = Math.min(Number(config.memory.min) || 512, 512, Number(config.memory.max));
        }
        RxCollector.writeLog(`Config: RAM saver profile enabled [java=${javaMajor || "custom"}]`);
        return config;
    }

    static applyNetworkCompatibilityProfile = (config) => {
        if (!Array.isArray(config.customArgs)) {
            config.customArgs = [];
        }

        const networkFlags = [
            "-Djava.net.preferIPv4Stack=true",
            "-Djava.net.preferIPv6Addresses=false",
            "-Dsun.net.client.defaultConnectTimeout=15000",
            "-Dsun.net.client.defaultReadTimeout=30000"
        ];
        networkFlags.forEach((flag) => RxLaunchConfigurator.pushUniqueJvmFlag(config.customArgs, flag));
        RxCollector.writeLog("Config: Network compatibility mode enabled (IPv4 preference and safe timeouts)");
        return config;
    }

    static applyLowEndProfile = (config) => {
        if (!Array.isArray(config.customArgs)) {
            config.customArgs = [];
        }
        // Если в параметрах выбран другой сборщик мусора, флаги G1 не добавляем — иначе Java не запустится
        const otherGc = config.customArgs.some(arg => /^-XX:\+Use(?!G1GC)\w+GC$/.test(arg));
        require("../lowEndOptions").JVM_FLAGS
            .filter(flag => !otherGc || ["-XX:+DisableExplicitGC", "-XX:+PerfDisableSharedMem"].includes(flag))
            .forEach(flag => RxLaunchConfigurator.pushUniqueJvmFlag(config.customArgs, flag));
        RxCollector.writeLog(`Config: Low-end mode JVM profile enabled [otherGc=${otherGc}]`);
        return config;
    }

    static applyRxPerformanceProfile = (config) => {
        if (!Array.isArray(config.customArgs)) {
            config.customArgs = [];
        }

        const otherGc = config.customArgs.some(arg => /^-XX:\+Use(?!G1GC)\w+GC$/.test(arg));
        const perfFlags = otherGc ? [
            "-XX:+DisableExplicitGC",
            "-XX:+PerfDisableSharedMem"
        ] : [
            "-XX:+UseG1GC",
            "-XX:+ParallelRefProcEnabled",
            "-XX:+DisableExplicitGC",
            "-XX:+UnlockExperimentalVMOptions",
            "-XX:MaxGCPauseMillis=50",
            "-XX:G1NewSizePercent=20",
            "-XX:G1MaxNewSizePercent=60",
            "-XX:G1ReservePercent=20",
            "-XX:InitiatingHeapOccupancyPercent=15",
            "-XX:G1HeapRegionSize=16M",
            "-XX:+PerfDisableSharedMem"
        ];

        perfFlags.forEach((flag) => {
            RxLaunchConfigurator.pushUniqueJvmFlag(config.customArgs, flag);
        });

        RxCollector.writeLog(`Config: Rx performance profile enabled [otherGc=${otherGc}]`);
        return config;
    }

    static pushUniqueJvmFlag = (args, flag) => {
        const normalizedTarget = RxLaunchConfigurator.normalizeJvmFlagKey(flag);
        const hasFlag = args.some((arg) => {
            if (arg === flag) {
                return true;
            }
            return RxLaunchConfigurator.normalizeJvmFlagKey(arg) === normalizedTarget;
        });

        if (!hasFlag) {
            args.push(flag);
        }
    }

    static normalizeJvmFlagKey = (arg) => {
        if (typeof arg !== "string") {
            return "";
        }
        const basePart = arg.split("=")[0].trim();
        return basePart.replace(/:\+|:\-/g, ":");
    }

    static collectJarFilesRecursive = (directoryPath, result = []) => {
        if (!fs.existsSync(directoryPath)) {
            return result;
        }

        let entries = [];
        try {
            entries = fs.readdirSync(directoryPath, {withFileTypes: true});
        } catch (e) {
            RxCollector.writeLog(`Config: Failed to read directory [dir=${directoryPath}] [error=${e}]`);
            return result;
        }

        entries.forEach((entry) => {
            const entryPath = path.join(directoryPath, entry.name);
            if (entry.isDirectory()) {
                RxLaunchConfigurator.collectJarFilesRecursive(entryPath, result);
                return;
            }
            if (entry.isFile() && entry.name.toLowerCase().endsWith(".jar")) {
                result.push(entryPath);
            }
        });

        return result;
    }

    static hasZipSignatureInBuffer = (buffer, signature) => {
        if (!Buffer.isBuffer(buffer) || !Array.isArray(signature) || signature.length !== 4) {
            return false;
        }

        for (let i = buffer.length - 4; i >= 0; i--) {
            if (
                buffer[i] === signature[0]
                && buffer[i + 1] === signature[1]
                && buffer[i + 2] === signature[2]
                && buffer[i + 3] === signature[3]
            ) {
                return true;
            }
        }

        return false;
    }

    static isJarArchiveHealthy = (jarPath) => {
        let fd = null;
        try {
            if (!fs.existsSync(jarPath)) {
                return false;
            }

            const stat = fs.statSync(jarPath);
            if (!stat.isFile() || stat.size < 22) {
                return false;
            }

            fd = fs.openSync(jarPath, "r");
            const head = Buffer.alloc(4);
            fs.readSync(fd, head, 0, 4, 0);
            if (head[0] !== 0x50 || head[1] !== 0x4b) {
                return false;
            }

            const tailSize = Math.min(stat.size, 65557);
            const tail = Buffer.alloc(tailSize);
            fs.readSync(fd, tail, 0, tailSize, stat.size - tailSize);

            const hasZipEocd = RxLaunchConfigurator.hasZipSignatureInBuffer(tail, RxLaunchConfigurator.ZIP_EOCD_SIGNATURE);
            const hasZip64Eocd = RxLaunchConfigurator.hasZipSignatureInBuffer(tail, RxLaunchConfigurator.ZIP64_EOCD_SIGNATURE);
            return hasZipEocd || hasZip64Eocd;
        } catch (e) {
            RxCollector.writeLog(`Config: Jar integrity check failed [jar=${jarPath}] [error=${e}]`);
            return false;
        } finally {
            if (fd !== null) {
                try {
                    fs.closeSync(fd);
                } catch (_) {}
            }
        }
    }

    static getCriticalLoaderLibraryRoots = (rootPath, launchType) => {
        switch (launchType) {
            case "fabric":
                return [path.join(rootPath, "libraries", "net", "fabricmc", "fabric-loader")];
            case "quilt":
                return [path.join(rootPath, "libraries", "org", "quiltmc", "quilt-loader")];
            case "forge":
            case "forgeOptiFine":
                return [path.join(rootPath, "libraries", "net", "minecraftforge", "forge")];
            case "neoforge":
                return [path.join(rootPath, "libraries", "net", "neoforged", "neoforge")];
            case "vanilla":
            default:
                return [];
        }
    }

    static cleanupCorruptedLaunchJars = (rootPath, launchType, versionId) => {
        const jarsToCheck = [];
        const libraryRoots = RxLaunchConfigurator.getCriticalLoaderLibraryRoots(rootPath, launchType);

        libraryRoots.forEach((libraryRoot) => {
            RxLaunchConfigurator.collectJarFilesRecursive(libraryRoot, jarsToCheck);
        });

        const versionJarPath = path.join(rootPath, "versions", versionId, `${versionId}.jar`);
        if (fs.existsSync(versionJarPath)) {
            jarsToCheck.push(versionJarPath);
        }

        const uniqueJars = [...new Set(jarsToCheck)];
        let removed = 0;
        uniqueJars.forEach((jarPath) => {
            if (RxLaunchConfigurator.isJarArchiveHealthy(jarPath)) {
                return;
            }

            try {
                fs.unlinkSync(jarPath);
                removed++;
                RxCollector.writeLog(`Config: Removed corrupted jar [file=${jarPath}]`);
            } catch (e) {
                RxCollector.writeLog(`Config: Failed to remove corrupted jar [file=${jarPath}] [error=${e}]`);
            }
        });

        return removed;
    }

    static getModdedLaunchConfig = async (type, version, loaderVersion = "") => {
        const separated = RxConfig.read("fullySeparatedStorage") === true;
        // Custom manifests remain in the shared versions folder.
        const gameData = type !== "custom" && separated
            ? path.join(GAME_DATA, "home", `${type}-${version}`) : GAME_DATA;
        try {
            // Без интернета ядро сразу берёт уже установленную версию с диска, не дожидаясь серверов
            const online = typeof RxNetwork === "undefined" || await RxNetwork.check();
            const result = await ipcRenderer.invoke("generate-mclc-config", {type, version, loaderVersion, gameData, offline: !online});
            if (result && type === "custom" && separated) {
                result.overrides = {...(result.overrides || {}), gameDirectory: path.join(GAME_DATA, "home", `custom-${version}`)};
            }
            RxCollector.writeLog("Config: We got modded launch config");
            return result;
        } catch (error) {
            // Код причины (version_name, version_missing, loader_offline) — игрок увидит понятное объяснение
            RxLaunchConfigurator.lastError = {code: error.code || "", message: error.message || String(error)};
            RxCollector.writeLog(`Config: Modded launch config failed [code=${error.code || "-"}] [error=${error.message}]`);
            return false;
        }
    }

    // Причина последней неудачной подготовки запуска (см. RxStarter.recoverFromLaunchFailure)
    static lastError = null;

    static failureText = (error = RxLaunchConfigurator.lastError) => {
        if (!error?.code) return "";
        const reasons = MESSAGES.starter?.reasons || {};
        return reasons[error.code] || "";
    };
}
