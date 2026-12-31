let gameStarting = false;      // последний запуск дошёл до старта процесса Java
let launchInProgress = false;  // идёт подготовка запуска (загрузки) — одновременно только одна
let assetsVerifyOffset = 0;
let startAssetsInterval = 0;
let gamePid = false;           // PID последнего запущенного клиента или false, если игра не идёт

// Запуск Minecraft. Клиентов можно запустить сколько угодно: пока один играет, кнопка «Играть» снова доступна.
// Готовится к запуску одновременно только один (иначе две загрузки пишут в одни файлы).
// «Главный» клиент — первый из запущенных: по нему статистика, статус в Discord и у друзей;
// когда он закрывается, главным становится следующий.
class RxStarter {
    static running = new Map(); // pid → RxStarter

    constructor(versionId, versionType, versionNumber) {
        this.versionId = versionId
        this.versionType = versionType;
        this.versionNumber = versionNumber;
        this.config = {};
        this.gameRoot = "";
        this.gameDirectory = "";
        this.launchNickname = "Player";
        this.launchServer = "";
        this.sourceId = "";
        this.displayName = "";
        this.statsSessionStarted = false;
        this.gamePid = 0;
        this.killedManually = false;
        this.crashSession = null;
        this.logSession = null;
        this.request = null;
    }

    // Отмена запуска до старта игры. Загрузки прерываются, интерфейс сразу возвращается в обычный режим,
    // а процесс игры, если он всё же появится, тут же закрывается.
    // Новый запуск возможен, когда отменённый действительно завершится — чтобы две загрузки не писали в одни файлы.
    static cancelRequested = false;

    static cancel = async () => {
        if (!launchInProgress || gameStarting || RxStarter.cancelRequested) return false;
        RxStarter.cancelRequested = true;
        RxCollector.writeLog("Starter: Launch cancelled by user");
        RxDownloader.abortAll();
        if (typeof RxHorizon !== "undefined") RxHorizon.abort(); // подготовка ресурсов Horizon идёт в ядре
        $("#cancelLaunchButton").hide();
        RxFlyout.setUIStartMode(false);
        await RxFlyout.changeMode("idle");
        RxStarter.updateRunningUI();
        RxToasts.create(MESSAGES.starter.cancelled, "cancel");
        return true;
    }

    static finishCancel = () => {
        RxStarter.cancelRequested = false;
        launchInProgress = false;
        gameStarting = false;
        assetsVerifyOffset = 0;
        startAssetsInterval = 0;
        RxCollector.writeLog("Starter: Cancelled launch settled");
    }

    static runningList = () => [...RxStarter.running.values()];

    static isRunning = () => RxStarter.running.size > 0;

    static primary = () => RxStarter.runningList()[0] || null;

    // Кнопка «Закрыть игру»: один клиент — закрыть его, несколько — выбрать какой
    static kill = async () => {
        const list = RxStarter.runningList();
        if (!list.length) return false;
        if (list.length === 1) return list[0].stop();
        const t = MESSAGES.starter.stopChoice || {};
        const result = await RxDialog.open({
            icon: "stop_circle",
            title: t.title || "Какой клиент закрыть?",
            choices: list.map((starter, index) => ({icon: "sports_esports", title: starter.displayName, value: index,
                text: `${starter.launchNickname} · ${new Date(starter.logSession?.startedAt || Date.now()).toLocaleTimeString().slice(0, 5)}`})),
            buttons: [{id: "all", text: t.all || "Закрыть все", danger: true}, {id: "cancel", text: MESSAGES.commons?.cancel || "Отмена"}]
        });
        if (result?.button === "all") {
            list.forEach(starter => starter.stop());
            return true;
        }
        if (result?.button === "choice" && list[result.value]) return list[result.value].stop();
        return false;
    }

    static killPid = (pid) => RxStarter.running.get(Number(pid))?.stop() || false;

    stop = () => {
        if (!this.gamePid) return false;
        this.killedManually = true;
        treeKill(this.gamePid);
        return true;
    }

    // Под кнопкой «Играть»: пока идут клиенты — «Закрыть игру» (с числом, если их несколько)
    static updateRunningUI = () => {
        const count = RxStarter.running.size;
        const $stop = $("#stopGameButton");
        $(".flyout").toggleClass("games-running", count > 0);
        $stop.toggle(count > 0);
        $stop.find("span:last-child").text(count > 1
            ? (MESSAGES.flyout.stopMany || "Закрыть ({0})").replace("{0}", count)
            : MESSAGES.flyout.stop);
        gamePid = count ? RxStarter.runningList()[count - 1].gamePid : false;
        if (typeof RxConsoleUI !== "undefined") RxConsoleUI.renderSources();
    }

    static loaderTypeToDisplay = (loaderType) => {
        switch (loaderType) {
            case "forge":
                return "Forge";
            case "forgeOptiFine":
                return "Forge + OptiFine";
            case "neoforge":
                return "NeoForge";
            case "fabric":
                return "Fabric";
            case "quilt":
                return "Quilt";
            case "horizon":
                return "Horizon (Rust)";
            case "vanilla":
            default:
                return "Vanilla";
        }
    }

    // Долгая часть подготовки — заранее, пока игрок тянется к кнопке «Играть»: сверяем файлы Java (сотни мегабайт),
    // проверяем сеть и выбираем, откуда качать. Запуск потом берёт готовый ответ
    static warmedAt = 0;
    static warmUp = async () => {
        if (launchInProgress || Date.now() - RxStarter.warmedAt < 60e3) return false;
        const active = RxVersionsManager.getActiveVersion();
        if (!active) return false;
        RxStarter.warmedAt = Date.now();
        try {
            let {type, name} = RxVersionsManager.parseVersionID(active);
            const instance = type === "pack" ? RxInstanceSettings.get(name) : null;
            if (type === "pack") ({type, number: name} = RxPacks.getModpackManifest(name)?.baseVersion || {});
            const jobs = [RxNetwork.check(), RxGameFiles.refreshOrder()];
            const automatic = instance?.javaMode === "path" ? false : instance?.javaMode === "version" || RxConfig.read("autoSelectJava", true) === true;
            // Не установленную версию не ищем в сети — это сделает сам запуск
            const manifest = type && !["horizon", "custom"].includes(type) && RxVersionsManager.findLocalGameManifest(name);
            const java = instance?.javaMode === "version" ? instance.javaVersion : manifest && (manifest.javaVersion?.majorVersion || 8);
            if (automatic && java) jobs.push(RxJavaManager.check(String(java)));
            await Promise.all(jobs);
            return true;
        } catch (error) {
            RxCollector.writeLog(`Starter: warm-up skipped [error=${error?.message || error}]`);
            return false;
        }
    }

    static bindWarmUp = () => {
        $(document).on("pointerenter focusin", "#playButton", RxStarter.warmUp);
        // Чаще всего лаунчер открывают, чтобы сразу играть. На слабом ПК диск при старте не занимаем
        setTimeout(() => { if (!document.hidden && !RxOptimizer.isLowEnd()) RxStarter.warmUp(); }, 4000);
    }

    prepare = async () => {
        this.gameRoot = RxUtils.getGameRoot(this.versionId);
        this.sourceId = this.sourceId || this.versionId;
        RxCollector.writeLog(`Starter: Preparing UI to start / prepare()`);

        this.request = this.request || {accountId: RxAccountsManager.getActiveAccount(), server: typeof selectedServerFromList === "undefined" ? "" : selectedServerFromList || ""};
        let accData = RxAccountsManager.getAccount(this.request.accountId);
        if (!accData) {
            RxCollector.writeLog("Starter: Active account is missing");
            return false;
        }
        RxCollector.writeLog(`Starter: Account [type=${accData.type}] [username=${accData.nickname}]`);
        this.launchNickname = accData.nickname;

        // Получить версию игры для пака
        if (this.versionType === "pack") {
            let verSplit = this.versionId.toString().split("-");
            verSplit.shift();
            this.packId = verSplit.join("-");
            let modpackData = RxPacks.getModpackManifest(this.packId);
            RxInstancesUI.markPlayed(this.packId);
            // Без списка файлов: у больших сборок это сотни килобайт в журнале на каждый запуск
            RxCollector.writeLog(`Starter: Starting pack [id=${this.packId}] [base=${modpackData?.baseVersion?.full}] [files=${modpackData?.files?.length || 0}]`);
            this.versionNumber = modpackData.baseVersion.number;
            this.versionId = modpackData.baseVersion.full;
            this.versionType = modpackData.baseVersion.type;
            this.loaderVersion = modpackData.baseVersion.loaderVersion || "";
        }

        // Horizon (Minecraft на Rust): своя подготовка, Java нужна только для сборки ресурсов
        if (this.versionType === "horizon") {
            RxFlyout.setUIStartMode(true);
            this.displayName = RxVersionsManager.versionToDisplayName(this.sourceId);
            await RxFlyout.changeMode("progress");
            const horizonConfig = await RxHorizon.createConfig(this);
            if (!horizonConfig) return false;
            this.config = horizonConfig;
            return horizonConfig;
        }

        // Своя версия: Java и Discord берут номер базовой версии Minecraft
        let customJava = "";
        if (this.versionType === "custom") {
            const customInfo = RxCustomVersions.getInfo(this.versionNumber);
            if (!customInfo) {
                RxCollector.writeLog(`Starter: Custom version manifest is missing [name=${this.versionNumber}]`);
                return false;
            }
            this.versionNumber = customInfo.baseVersion;
            customJava = customInfo.javaVersion;
        }

        // Готовим UI
        RxCollector.writeLog(`Starter: id=${this.versionId}; version=${this.versionNumber} type=${this.versionType}`);
        RxFlyout.setUIStartMode(true);
        this.displayName = RxVersionsManager.versionToDisplayName(this.sourceId);
        RxFlyout.setText(MESSAGES.starter.configuring, this.displayName);
        // Ответы понадобятся ниже: спрашиваем сразу, а не по очереди
        RxNetwork.check();
        RxGameFiles.refreshOrder();
        await RxFlyout.changeMode("spinner");

        // Получаем версию Java
        RxCollector.writeLog(`Starter: Gathering Java`);
        // Своя Java сборки: версия (скачается сама) или путь к java.exe
        const instanceJava = this.packId ? RxInstanceSettings.get(this.packId) : null;
        const automaticJava = instanceJava?.javaMode === "path" ? false
            : instanceJava?.javaMode === "version" ? true : RxConfig.read("autoSelectJava", true) === true;
        let javaVersion = instanceJava?.javaMode === "version" ? instanceJava.javaVersion
            : customJava || await RxJavaManager.gameVersionToJavaVersion(this.versionNumber);
        if (javaVersion === false) {
            return false;
        }
        RxCollector.writeLog(`Starter: Using Java ${javaVersion}`);
        RxCollector.writeLog(`Starter: Trying to install Java`);

        // Скачиваем, если нужно
        if (automaticJava) await RxJavaManager.install(javaVersion, false);

        // Установка Java завершена, получаем к ней путь
        let javaPath = instanceJava?.javaMode === "path" ? instanceJava.javaPath
            : automaticJava ? RxJavaManager.getPath(javaVersion) : RxConfig.read("selectedJava", "");
        if (!javaPath || !fs.existsSync(javaPath) || !fs.statSync(javaPath).isFile()) {
            RxCollector.writeLog(`Starter: Java installation failed! ${javaPath}`);
            return false;
        }
        RxCollector.writeLog(`Starter: Java installation completed`);

        // Получаем конфигурацию
        let configuration = await RxLaunchConfigurator.createConfigForVersion(this.versionId, javaVersion, this.loaderVersion || "",
            {javaPath, javaMajor: automaticJava ? Number(javaVersion) || 0 : 0, instance: instanceJava,
                sourceId: this.sourceId, accountId: this.request.accountId, server: this.request.server,
                quickPlayWorld: this.request.world || ""});
        if(!configuration){
            RxCollector.writeLog(`Starter: Error happend with launch config!`);
            return false;
        }
        // Запуск без модов: та же версия и загрузчик, но в своей чистой папке
        if (this.request.safe) {
            configuration.overrides.gameDirectory = RxSafeStart.prepare(this.versionId, configuration.overrides.gameDirectory || configuration.root || this.gameRoot);
            this.displayName += ` · ${MESSAGES.safeStart.badge}`;
        }
        RxStarter.fitMemory(configuration);
        this.config = configuration;
        RxCollector.writeLog(`Starter: Configuration ready`);

        // Библиотеки и ассеты — заранее и параллельно, ядро затем только проверит их
        await RxGameFiles.prepare(configuration);
        if (RxStarter.cancelRequested) return false;

        // Если версия ForgeOptiFine - скачиваем/переносим файл в моды
        if(this.versionType === "forgeOptiFine" && !this.request.safe){
            RxCollector.writeLog(`Starter: Preparing OptiFine`);
            const optiFineReady = await RxAssets.setupOptiFine(this.versionNumber, this.gameRoot);
            if (!optiFineReady) {
                RxCollector.writeLog(`Starter: OptiFine preparation failed [version=${this.versionNumber}]`);
                return false;
            }
        }

        // Launch configuration contains access tokens; never log it.
        return configuration;
    }

    // Второй и следующие клиенты: памяти даём не больше, чем сейчас свободно (с запасом 1 ГБ системе),
    // иначе Windows начнёт сбрасывать игру в файл подкачки и тормозить будут все клиенты
    static fitMemory = (config) => {
        if (!RxStarter.isRunning() || !config?.memory) return;
        const freeMb = Math.floor(os.freemem() / 1024 / 1024);
        const fit = Math.max(1024, Math.floor((freeMb - 1024) / 512) * 512);
        const max = Number(config.memory.max) || 0;
        if (max > fit) {
            config.memory.max = fit;
            config.memory.min = Math.min(Number(config.memory.min) || 512, fit);
            RxCollector.writeLog(`Starter: Memory lowered for an extra client [${max} -> ${fit} MB] [free=${freeMb} MB]`);
            RxToasts.create((MESSAGES.starter.memoryLowered || "Свободно мало памяти — этому клиенту выделено {0} МБ").replace("{0}", fit), "memory");
        }
    }

    // Этот клиент становится главным: статистика, Discord, друзья
    becomePrimary = () => {
        this.statsSessionStarted = RxPlayStats.onGameLaunch({
            versionId: this.sourceId,
            nickname: this.launchNickname,
            server: this.launchServer,
            gameDirectory: this.gameDirectory,
            playerUuid: this.config?.authorization?.uuid || "",
            pid: this.gamePid,
            agentToken: this.config?.rxStatsToken || ""
        });
        RxDiscordRpc.startGame({
            nickname: this.launchNickname,
            server: this.launchServer,
            version: this.versionNumber,
            loaderType: this.versionType
        });
        RxFriends.gameStarted({version: this.versionNumber, loaderType: this.versionType, server: this.launchServer, sourceId: this.sourceId});
    }

    isPrimary = () => RxStarter.primary() === this;

    launch = async () => {
        let useProgress = false;
        this.launchServer = RxDiscordRpc.sanitizeServer(this.request?.server || "");
        // Готовим UI
        RxFlyout.setUIStartMode(true);
        const versionDisplayName = this.displayName || RxVersionsManager.versionToDisplayName(this.sourceId);
        RxFlyout.setText(MESSAGES.starter.preparingGame, versionDisplayName);
        await RxFlyout.changeMode("progress");

        // Создаём клиент игры
        RxCollector.writeLog(`Starter: UI preparation completed, starting game`);
        let launcher = new Client();
        const gameDirectory = this.config?.overrides?.gameDirectory || this.config?.root || this.gameRoot;
        this.gameDirectory = gameDirectory;
        try {
            if (this.launchServer && !RxMinecraftServers.isSaved(this.launchServer)) {
                RxMinecraftServers.add({name: this.launchServer, address: this.launchServer});
            }
            const syncResult = RxMinecraftServers.syncToDirectory(gameDirectory);
            if (syncResult.changed) {
                RxCollector.writeLog(`Servers: Synced Minecraft list [added=${syncResult.added}] [path=${syncResult.path}]`);
            }
        } catch (error) {
            RxCollector.writeLog(`Servers: Could not sync Minecraft list [error=${error}]`);
            RxToasts.create(MESSAGES.starter.serversSyncFailed || "Не удалось обновить список серверов Minecraft", "warning");
        }
        // Моды проверяются на стилеры прямо перед стартом — в той папке, которую загрузит игра
        if (!(await RxModScan.beforeLaunch(path.join(gameDirectory, "mods")))) {
            RxCollector.writeLog("Starter: Launch stopped by mod scan");
            $("#cancelLaunchButton").hide();
            RxFlyout.setUIStartMode(false);
            await RxFlyout.changeMode("idle");
            RxStarter.finishCancel();
            RxStarter.updateRunningUI();
            return false;
        }
        RxFlyout.setText(MESSAGES.starter.preparingGame, versionDisplayName);
        // Управление, громкость и другие личные настройки — из общих, чтобы не настраивать каждую сборку заново
        const safe = this.request?.safe === true;
        try {
            if (!safe) this.optionsBefore = RxGameOptions.beforeLaunch(gameDirectory, this.versionNumber);
            RxGameOptions.applyWindow(gameDirectory, this.config?.window?.fullscreen === true);
        } catch (error) {
            RxCollector.writeLog(`GameOptions: not applied [error=${error?.message || error}]`);
        }
        // Режим слабого ПК: облегчённая графика (только понижаем то, что выше)
        if (RxOptimizer.isLowEnd()) {
            try {
                const changed = require("../lowEndOptions").applyToGameDirectory(gameDirectory);
                if (changed?.length) RxCollector.writeLog(`LowEnd: options.txt [${changed.join(",")}]`);
            } catch (error) {
                RxCollector.writeLog(`LowEnd: options.txt failed [error=${error?.message || error}]`);
            }
        }
        // Замер без модов не сравнить с обычной игрой — в историю FPS он не идёт
        if (!safe) RxFps.begin(this.config?.rxStatsToken, gameDirectory);
        // История команд (command_history.txt) возвращается в папку игры только на время игры
        try {
            await ipcRenderer.invoke("command-history-prepare", {gameDirectory});
        } catch (error) {
            RxCollector.writeLog(`CommandHistory: prepare failed [error=${error?.message || error}]`);
        }

        // Команда сборки перед запуском: ошибка останавливает запуск
        if (this.packId && !safe) {
            RxFlyout.setText(MESSAGES.instances?.hookRunning || "Выполняется команда сборки…", versionDisplayName);
            if (!(await RxInstanceSettings.runHook(this, "pre")) || RxStarter.cancelRequested) {
                RxCollector.writeLog("Starter: Launch stopped by pre-launch command");
                $("#cancelLaunchButton").hide();
                RxFlyout.setUIStartMode(false);
                await RxFlyout.changeMode("idle");
                RxStarter.finishCancel();
                RxStarter.updateRunningUI();
                return false;
            }
            RxFlyout.setText(MESSAGES.starter.preparingGame, versionDisplayName);
        }

        this.crashSession = RxCrashAnalyzer.beginSession({gameRoot: this.gameRoot, gameDirectory, versionId: this.versionId});
        Object.assign(this.crashSession, {sourceId: this.sourceId, safe});
        this.logSession = RxGameLogs.begin({
            title: versionDisplayName, version: this.versionNumber, loader: RxStarter.loaderTypeToDisplay(this.versionType),
            nickname: this.launchNickname, gameDirectory
        });
        try {
            launcher.launch(this.config).then(childProcess => {
                // Запуск отменили, пока шли загрузки — игру не показываем
                if (RxStarter.cancelRequested) {
                    if (childProcess?.pid) {
                        this.killedManually = true;
                        treeKill(Number(childProcess.pid));
                    }
                    return RxStarter.finishCancel();
                }
                if (!childProcess || !Number.isInteger(Number(childProcess.pid)) || Number(childProcess.pid) <= 0) {
                    throw new Error("Minecraft process was not created");
                }
                $("#cancelLaunchButton").hide();
                this.gamePid = Number(childProcess.pid);
                RxStarter.running.set(this.gamePid, this);
                RxGameLogs.setPid(this.logSession, this.gamePid);
                if (RxStarter.running.size === 1) this.becomePrimary();
                if (typeof RxTray !== "undefined") RxTray.sync();
                // Процесс запущен — можно готовить следующий клиент
                launchInProgress = false;
                gameStarting = false;
                // Ядро уже сказало, что игра готова (или закрылась), — экран загрузки не нужен
                if (this.ready) this.finishLoading();
                // У Horizon нет строк загрузки как у Java-клиента: игра уже открывает окно
                else if (this.config?.horizon) setTimeout(this.finishLoading, 1500);
                else if (this.config?.windowGate) {
                    RxFlyout.setText(MESSAGES.starter.loadingGame, MESSAGES.starter.loadingGameHint);
                    $("#showGameButton").show();
                }
                RxStarter.updateRunningUI();
            }).catch(error => {
                RxStarter.recoverFromLaunchFailure(error, this);
            });
        } catch (error) {
            return RxStarter.recoverFromLaunchFailure(error, this);
        }

        launcher.on('debug', (e) => {
            RxCrashAnalyzer.record(e, this.crashSession);
            RxGameLogs.append(this.logSession, e);
            if (IS_APP_IN_DEV) {
                console.log(e);
            }
            RxCollector.writeLog(e);
        });
        launcher.on('data', (e) => {
            const raw = String(e || "");
            if (this.isPrimary()) {
                RxPlayStats.handleGameLog(raw, "stdout");
            }
            if (raw.includes("FPS ms=")) RxFps.feed(raw, RxStarter.running.size);
            // Внутренние строки телеметрии агента не засоряют консоль и не попадают в отчёты о вылетах
            const visible = raw.includes("[RxStats:")
                ? raw.split(/\r?\n/).filter(line => !/^\s*\[RxStats:[0-9a-fA-F]{12,64}\]/.test(line)).join("\n")
                : raw;
            if (!visible) return;
            RxCrashAnalyzer.record(visible, this.crashSession);
            RxGameLogs.append(this.logSession, visible);
            if (this.isPrimary()) {
                RxDiscordRpc.handleGameLog(visible);
                RxFriends.handleGameLog(visible);
            }
            if (IS_APP_IN_DEV) {
                console.log(visible);
            }
            if (visible.match(/Sound engine started/gim) !== null || visible.match(/OpenAL initialized/gim) !== null || visible.match(/Created\: 512x512 textures-atlas/gim) !== null) {
                this.loaded = true;
            }
            if (visible.match(/Stopping!/gim) !== null && RxStarter.running.size <= 1) {
                RxUI.appearMainWindow();
            }
        });
        launcher.on('ready', () => {
            this.ready = true;
            if (this.gamePid) this.finishLoading();
        });
        launcher.on('close', (exitCode) => {
            this.finished = true;
            const closedPid = this.gamePid;
            const wasPrimary = this.isPrimary();
            RxStarter.running.delete(closedPid);
            RxGameLogs.end(this.logSession, exitCode);
            if (this.statsSessionStarted) {
                RxPlayStats.onGameClose({exitCode, reason: this.killedManually ? "stopped" : "closed", pid: closedPid});
                this.statsSessionStarted = false;
            }
            // Главный клиент закрылся — статус берёт следующий из запущенных
            const next = RxStarter.primary();
            if (wasPrimary && next) next.becomePrimary();
            if (!next) {
                RxDiscordRpc.stopGame();
                RxFriends.gameStopped();
                if (typeof RxTunnel !== "undefined") RxTunnel.onGameClosed();
            }
            // Удаляем OptiFine, если этой версией больше никто не играет
            if (this.versionType === "forgeOptiFine"
                && !RxStarter.runningList().some(other => other.versionType === "forgeOptiFine" && other.versionNumber === this.versionNumber)) {
                RxAssets.removeOptiFine(this.versionNumber, this.gameRoot);
            }
            try {
                if (!safe && Number(exitCode) === 0) RxKeybinds.afterGame(this.sourceId, gameDirectory);
            } catch (error) {
                RxCollector.writeLog(`Keybinds: not checked [error=${error?.message || error}]`);
            }
            try {
                RxGameOptions.afterGame(gameDirectory, this.optionsBefore);
            } catch (error) {
                RxCollector.writeLog(`GameOptions: not saved [error=${error?.message || error}]`);
            }
            try {
                RxFps.report(this.sourceId, RxFps.finish(this.config?.rxStatsToken, this.sourceId, gameDirectory));
            } catch (error) {
                RxCollector.writeLog(`FPS: not saved [error=${error?.message || error}]`);
            }
            // Команда сборки после выхода — в фоне
            if (this.packId && !safe) {
                this.exitCode = exitCode;
                RxInstanceSettings.runHook(this, "post").catch(() => {});
            }
            // Копии миров, в которых играли, — в фоне, игра уже закрыта и файлы не заняты
            if (!safe) RxWorldBackups.afterGame(gameDirectory, this.crashSession?.startedAt || Date.now()).catch(error => {
                RxCollector.writeLog(`WorldBackups: After-game backup failed [error=${error}]`);
            });

            this.gamePid = 0;
            if (!next) {
                RxUI.appearMainWindow();
            }
            RxStarter.updateRunningUI();
            if (!launchInProgress) {
                setTimeout(() => {
                    if (!launchInProgress) RxStarter.showIdle();
                }, 1000);
            }

            // Игра упала (не остановлена вручную) — разбираем причину и показываем окно с решением
            if(!this.killedManually && Number(exitCode) !== 0){
                if (RxConfig.read("consoleOnCrash") === true) {
                    RxConsoleUI.showSession(this.logSession?.id);
                }
                RxCrashAnalyzer.onGameExit(exitCode, this.crashSession).catch(error => {
                    RxCollector.writeLog(`Crash: Analysis failed [error=${error?.stack || error}]`);
                });
            } else if (safe) {
                RxSafeStart.finished(this.sourceId, {loaded: this.loaded}).catch(error => {
                    RxCollector.writeLog(`SafeStart: ${error?.stack || error}`);
                });
            }
            if (IS_APP_IN_DEV) {
                console.log("Game exit code: " + exitCode);
            }
            RxCollector.writeLog(`Game exit code: ${exitCode} [pid=${closedPid}] [running=${RxStarter.running.size}]`);
        });
        launcher.on("arguments", (e) => {
            if (RxStarter.cancelRequested) return;
            $("#cancelLaunchButton").hide();
            gameStarting = true;
            // Показываем консоль с логом этого клиента
            if (RxConfig.read("consoleOnStart", false) === true) {
                RxConsoleUI.showSession(this.logSession?.id);
            }
            RxFlyout.changeMode("spinner");
            RxFlyout.setText(MESSAGES.starter.starting, versionDisplayName);
        });
        launcher.on('horizon', (e) => {
            if (RxStarter.cancelRequested) return;
            RxHorizon.onPrepare(e);
        });
        launcher.on('progress', (e) => {
            if (RxStarter.cancelRequested) return;
            if (e.type === "assets") {
                if (startAssetsInterval === 0) {
                    startAssetsInterval = Date.now();
                }
                if (assetsVerifyOffset === 0 && (Date.now() - startAssetsInterval) > 1000) {
                    assetsVerifyOffset = (e.task - 1);
                }
            } else {
                assetsVerifyOffset = 0;
            }
            if (useProgress === true) {
                let taskOffset = e.task - assetsVerifyOffset;
                let totalOffset = e.total - assetsVerifyOffset;
                let percent = totalOffset > 0 ? Math.min(100, Math.max(0, Math.round((taskOffset * 100) / totalOffset))) : 0;
                RxDownloader.updateDownloadUIText(e.type, percent, taskOffset, totalOffset);
            }
        });
        launcher.on('download-status', (e) => {
            if (RxStarter.cancelRequested) return;
            if ((e.total / 1024 / 1024) >= 4) {
                useProgress = false;
                let percent = Math.round((e.current * 100) / e.total);
                RxDownloader.updateDownloadUI(e.name, percent, e.current, e.total);
            } else {
                useProgress = true;
            }
        });
        return true;
    }

    // Игра загрузилась и показала окно: галочка вместо значка загрузки, лаунчер уходит, панель снова в обычном виде
    finishLoading = () => {
        this.ready = true;
        if (this.finished || launchInProgress) return;
        $("#showGameButton").hide();
        RxFlyout.done(MESSAGES.starter.gameReady);
        if (RxConfig.read("hideLauncherOnStart", true) === true) RxUI.disappearMainWindow();
        setTimeout(() => { if (!launchInProgress) RxStarter.showIdle(); }, 1200);
    };

    // «Показать сейчас»: файл-задвижка исчезает, и агент открывает окно, не дожидаясь конца загрузки
    static showGameNow = () => {
        $("#showGameButton").hide();
        RxStarter.runningList().filter(starter => !starter.ready && starter.config?.windowGate)
            .forEach(starter => fs.rmSync(starter.config.windowGate, {force: true}));
    };

    // Обычный вид панели: выбор версии и «Играть» (и «Закрыть игру», если клиенты запущены)
    static showIdle = () => {
        $("#showGameButton").hide();
        RxFlyout.setUIStartMode(false);
        RxFlyout.changeMode("idle");
        RxStarter.updateRunningUI();
    }

    static recoverFromLaunchFailure = async (error, starter = null) => {
        const errorText = error instanceof Error ? error.stack || error.message : String(error);
        $("#cancelLaunchButton").hide();
        if (starter?.logSession) RxGameLogs.end(starter.logSession, -1);
        if (!starter?.gamePid && starter?.gameDirectory) ipcRenderer.send("command-history-launch-failed", starter.gameDirectory);
        // Ошибка — следствие отмены (прерванная загрузка): интерфейс уже сброшен, тост не нужен
        if (RxStarter.cancelRequested) {
            RxCollector.writeLog(`Starter: Cancelled launch stopped [error=${errorText}]`);
            return RxStarter.finishCancel();
        }
        RxCollector.writeLog(`Starter: Launch failed [error=${errorText}]`);
        // Причина от ядра Horizon (подготовка ресурсов не удалась и т. п.)
        if (/^horizon_/.test(String(error?.code || ""))) RxLaunchConfigurator.lastError = {code: error.code};
        gameStarting = false;
        launchInProgress = false;
        assetsVerifyOffset = 0;
        startAssetsInterval = 0;
        if (starter?.gamePid) RxStarter.running.delete(starter.gamePid);
        if (!RxStarter.isRunning()) {
            RxDiscordRpc.stopGame();
            RxFriends.gameStopped();
            RxUI.appearMainWindow();
        }
        RxFlyout.setUIStartMode(false);
        await RxFlyout.changeMode("idle");
        RxStarter.updateRunningUI();
        // Понятная причина, если ядро её назвало (версия повреждена, нет сети для загрузчика)
        const reason = RxLaunchConfigurator.failureText();
        RxToasts.create(MESSAGES.starter.failed, "error", reason, reason ? {duration: 12000} : {});
        return false;
    }

    // Просто запустить версию по ID
    static simpleStart = async (versionId, request = null) => {
        try {
            if (RxStarter.cancelRequested) {
                RxToasts.create(MESSAGES.starter.cancelWait, "hourglass_top");
                return false;
            }
            if (launchInProgress) {
                RxCollector.writeLog("Starter: Ignored launch while another client is still preparing");
                RxToasts.create(MESSAGES.starter.busy || "Подождите — предыдущий клиент ещё запускается", "hourglass_top");
                return false;
            }
            launchInProgress = true;
            gameStarting = false;
            $("#showGameButton").hide();
            $("#cancelLaunchButton").show();
            if (typeof versionId !== "string" || versionId === "none") {
                return RxStarter.recoverFromLaunchFailure("No active version selected");
            }

            let parsedVersion = RxVersionsManager.parseVersionID(versionId);
            if (!parsedVersion || !parsedVersion.type || !parsedVersion.name) {
                return RxStarter.recoverFromLaunchFailure(`Invalid version id: ${versionId}`);
            }

            let starter = new RxStarter(versionId, parsedVersion.type, parsedVersion.name);
            starter.request = request || {accountId: RxAccountsManager.getActiveAccount(), server: selectedServerFromList || ""};
            selectedServerFromList = false;
            starter.sourceId = versionId;
            const configuration = await starter.prepare();
            if (RxStarter.cancelRequested) return RxStarter.finishCancel();
            if (!configuration) {
                return RxStarter.recoverFromLaunchFailure("Launch configuration was not created");
            }

            if (parsedVersion.type === "pack" && !starter.request.safe) {
                const packReady = await RxPacks.verifyAndInstall(parsedVersion.name);
                if (packReady === false) {
                    return RxStarter.recoverFromLaunchFailure("Modpack verification failed");
                }
            }
            if (RxStarter.cancelRequested) return RxStarter.finishCancel();
            return starter.launch();
        } catch (error) {
            return RxStarter.recoverFromLaunchFailure(error);
        }
    }
}
