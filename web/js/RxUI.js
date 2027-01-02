class RxUI {
    // Скрыть главное окно
    static disappearMainWindow() {
        RxCollector.writeLog(`IPC: Disappear main window`);
        ipcRenderer.send("disappear-main-window");
    };

    // Показать главное окно
    static appearMainWindow() {
        RxCollector.writeLog(`IPC: Appear main window`);
        ipcRenderer.send("appear-main-window");
    };

    // Свернуть главное окно
    static minimizeMainWindow = () => {
        RxCollector.writeLog(`IPC: Hide main window`);
        ipcRenderer.send("hide-main-window");
    };

    // Развернуть на весь экран главное окно
    static maximizeMainWindow = () => {
        RxCollector.writeLog(`IPC: Maximize main window`);
        ipcRenderer.send("maximize-main-window");
    };

    // Закрыть главное окно -> закрыть лаунчер
    static closeMainWindow = () => {
        ipcRenderer.send("close-main-window");
    };

    // Перезагрузить главное окно (по сути - рестарт лаунчера)
    static reloadMainWindow = () => {
        RxCollector.writeLog(`Reloading main window!`);
        ipcRenderer.send("reload-main-window");
    }

    // Показать окно (Tauri создаёт его скрытым) и дождаться, пока оно нарисует первый кадр
    static revealWindow = async () => {
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        try {
            await Promise.race([ipcRenderer.invoke("rx-window-show"), wait(1000)]);
        } catch (_) {}
        await Promise.race([new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))), wait(250)]);
    };

    // Показывать ли заставку при этом запуске
    static wantsSplash = () => RxConfig.read("disableStartupAnimation", false) !== true;

    // Начать загрузочную анимацию
    static startLoadScreenAnimation = () => {
        let loadingScreenElem = $(".loading-screen");
        loadingScreenElem.addClass("animateIn");
        setTimeout(() => {
            let introSound = new Howl({
                src: 'assets/sounds/start.mp3',
                volume: 0.2
            });
            introSound.play();
            $(".loading-screen img").addClass("uncircle");
        }, 200);
        setTimeout(() => {
            let sweepSound = new Howl({
                src: 'assets/sounds/sweep.mp3',
                volume: 0.1
            });
            sweepSound.play();
        }, 900);
        setTimeout(() => {
            loadingScreenElem.removeClass("animateIn");
            loadingScreenElem.addClass("animateOut");
            setTimeout(() => {
                $(".loading-screen").hide();
                $(".hide-on-loading").removeClass("hide-on-loading");
                $("body *")[0].getAnimations().forEach((anim) => {
                    anim.cancel();
                    anim.play();
                });
            }, 950);
        }, 1200);
    }

    // Диалог выбора мира и получить результат
    static selectWorld = async () => {
        // Загружаем миры в список
        let worlds = await RxWorldsManager.getAllWorlds();
        worlds.forEach(world => {
            if (world.worlds.length > 0) {
                let subWorlds = "";
                world.worlds.forEach(item => {
                    subWorlds += `<div class='item sub' data-path="${item.path}">${item.name}</div>`;
                });
                let worldShortPath = world.path.replace(GAME_DATA + path.sep, "");
                $(".worlds-list").append(`<div class='item'>${worldShortPath}</div>${subWorlds}`);
            }
        })

        // Выбор активного
        $("#modal-selectWorld .worlds-list .item.sub").click(function () {
            if (!$(this).hasClass("active")) {
                $("#modal-selectWorld .worlds-list .item.active").removeClass("active");
                $(this).addClass("active");
            }
        })

        // Возвращаем результат
        $("#modal-selectWorld .select").one("click", function () {
            let $activeItem = $("#modal-selectWorld .worlds-list .item.active");
            if ($activeItem.length === 1) {
                RxModals.hideModal("selectWorld");
                return $activeItem.data("path");
            }
        })

        // Отмена выбора
        $("#modal-selectWorld .square").one("click", function () {
            return false;
        })

        await RxModals.showModal("selectWorld");
    }

    // Получить список доступных шрифтов
    static getFontsAvailable = async () => {
        let stockFontsList = ["Manrope", "Fira Code"];
        // Если есть такая функция
        if ("queryLocalFonts" in window) {
            try {
                // Получаем список шрифтов
                let fonts = await window.queryLocalFonts();
                let fontsList = stockFontsList;
                fonts.forEach(font  => {
                    fontsList.push(font.family);
                })
                return [...new Set(fontsList)];
            } catch {
                return stockFontsList;
            }
        } else {
            return stockFontsList;
        }
    }
}
