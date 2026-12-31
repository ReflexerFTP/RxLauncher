const TOOLTIP_PLACEHOLDER = `<div class="flymenu-tooltip chip animate__animated animate__fadeIn animate__faster">$1</div>`;
let tooltipShowed = false;

class RxFlyout {
    // Сменить режим панели
    static changeMode = async (mode) => {
        if (!["idle", "progress", "spinner"].includes(mode) || RxFlyout.getCurrentMode() === mode) return false;
        const next = $(`.flyout > div[data-mode="${mode}"]`);
        if (!next.length) return false;
        RxCollector.writeLog(`Flyout: New mode - "${mode}"`);
        if (mode === "idle") RxFlyout.stopWatch();
        else if (!RxFlyout.watch) RxFlyout.startWatch();
        $(".flyout .flyout-mode").addClass("hidden");
        next.removeClass("hidden");
        await animateCSSNode(next[0], "fadeIn");
        return true;
    }

    // Секундомер рядом со значком загрузки: идёт от «Играть» до готовой игры
    static watch = null;
    static watchText = (ms) => {
        const seconds = ms / 1000;
        if (seconds < 60) return `${seconds.toFixed(1)} ${MESSAGES.starter.sec}`;
        return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
    };

    static startWatch = () => {
        const started = Date.now();
        const draw = () => { if (!document.hidden) $(".flyout .rx-watch").text(RxFlyout.watchText(Date.now() - started)); };
        $(".flyout .flyout-mode").removeClass("done");
        draw();
        RxFlyout.watch = setInterval(draw, 100);
    };

    static stopWatch = () => {
        clearInterval(RxFlyout.watch);
        RxFlyout.watch = null;
    };

    // Готово: точки собираются в галочку, секундомер замирает
    static done = (text) => {
        RxFlyout.stopWatch();
        RxFlyout.setText(text);
        $("#spinnerWrapper_flyout").addClass("done");
    };

    // Получить режим UI в настоящее время
    static getCurrentMode = () => {
        return $(".flyout .flyout-mode:not(.hidden)").data("mode");
    }

    // Прогресс запуска не меняет открытую вкладку.
    static setUIStartMode = (startMode) => {
        // Скрываем все кнопки Play в списке версий на главном экране
        startMode ? $(".versionsPosters").addClass("start-mode") : $(".versionsPosters").removeClass("start-mode");
        RxCollector.writeLog(`Flyout: UI in start mode: ${startMode}`);
        startMode ? $(".flyout").addClass("start-mode") : $(".flyout").removeClass("start-mode");
    }

    // Задать текст (задаётся во всех режимах сразу)
    static setText = (text = "", description = "") => {
        if (text !== "") {
            $(".flyout .flyout-mode:not(#versionSelect) .title").text(text);
        }
        if (description !== "") {
            $(".flyout .flyout-mode:not(#versionSelect) .description").show().text(description);
        } else {
            $(".flyout .flyout-mode:not(#versionSelect) .description").hide();
        }
    };

    // Задать значение прогресс бара (-1 - бесконечный)
    static setProgress = (progress) => {
        let progressElem = $(".flyout .progress-pill .inner");
        if (!Number.isFinite(progress) || progress < -1 || progress > 100) {
            return false;
        }

        if (progress === -1) {
            progressElem.addClass("indeterminate");
            return true;
        }

        progressElem.removeClass("indeterminate");
        progressElem.css("width", `${progress}%`);
        return true;
    }

    // Показать tooltip
    static showTooltip = (menuElement, text) => {
        if (tooltipShowed === true) {
            return false;
        }

        tooltipShowed = true;
        let elementPos = $(menuElement)[0].getBoundingClientRect();
        $("html").append(TOOLTIP_PLACEHOLDER.replaceAll("$1", text))
        let tooltipElement = $(".flymenu-tooltip");
        let tooltipPos = $(tooltipElement)[0].getBoundingClientRect();

        let left = elementPos.left + elementPos.width + 18;
        let top = elementPos.top + (elementPos.height / 2 - tooltipPos.height / 2);

        $(tooltipElement).css("top", top);
        $(tooltipElement).css("left", left);
        return true;
    }

    // Скрыть tooltip
    static hideTooltip = () => {
        tooltipShowed = false;
        return $(".flymenu-tooltip").remove();
    }

    // Заблокировать для взаимодействия FlyMenu
    static lockFlymenu = () => {
        $(".flymenu").css("pointer-events", "none");
    }

    // Разблокировать для взаимодействия FlyMenu
    static unlockFlymenu = () => {
        $(".flymenu").css("pointer-events", "initial");
    }

    // Запустить выбранную версию
    static startSelectedVersion = async () => {
        if (RxAccountsManager.getActiveAccount() === "none") {
            // Ник вводится прямо на главной — подсвечиваем карточку, а не прячем её за окном аккаунтов
            await RxModals.switchModal("content");
            if (RxAccountsUI.shakeNick()) {
                RxToasts.create(MESSAGES.home.nickFirst, "badge");
                return false;
            }
            RxToasts.create(MESSAGES.flyout.selectAccount, "manage_accounts");
            RxAccountsUI.open();
            return false;
        }

        let activeVersion = RxVersionsManager.getActiveVersion();
        if (activeVersion === "none") {
            RxToasts.create(MESSAGES.flyout.selectVersion, "deployed_code");
            RxVersionsUI.open();
            return false;
        }

        const request = {accountId: RxAccountsManager.getActiveAccount(), server: selectedServerFromList || "", world: ""};
        if (typeof RxShare !== "undefined" && typeof RxShare.syncBeforeLaunch === "function") {
            await RxShare.syncBeforeLaunch(activeVersion, request);
        }
        if (!(await RxLaunchCheck.run(activeVersion))) {
            return false;
        }

        return RxStarter.simpleStart(activeVersion, request);
    }

    // Быстрый вход прямо в мир или на сервер (Quick Play)
    static quickPlay = async ({versionId = "", world = "", server = ""} = {}) => {
        if (RxAccountsManager.getActiveAccount() === "none") {
            await RxModals.switchModal("content");
            if (RxAccountsUI.shakeNick()) {
                RxToasts.create(MESSAGES.home.nickFirst, "badge");
                return false;
            }
            RxToasts.create(MESSAGES.flyout.selectAccount, "manage_accounts");
            RxAccountsUI.open();
            return false;
        }
        if (versionId && versionId !== RxVersionsManager.getActiveVersion()) {
            RxVersionsManager.setActiveVersion(versionId);
        }
        const activeVersion = versionId || RxVersionsManager.getActiveVersion();
        if (!activeVersion || activeVersion === "none") {
            RxToasts.create(MESSAGES.flyout.selectVersion, "deployed_code");
            RxVersionsUI.open();
            return false;
        }
        const request = {accountId: RxAccountsManager.getActiveAccount(), server: server || "", world: world || ""};
        if (typeof RxShare !== "undefined" && typeof RxShare.syncBeforeLaunch === "function") {
            await RxShare.syncBeforeLaunch(activeVersion, request);
        }
        if (!(await RxLaunchCheck.run(activeVersion))) {
            return false;
        }
        return RxStarter.simpleStart(activeVersion, request);
    }
}
