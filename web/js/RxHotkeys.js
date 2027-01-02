// Горячие клавиши лаунчера:
//   Ctrl+1…6 — вкладки сверху по порядку, Ctrl+, — настройки,
//   Ctrl+Z — вернуть удалённые моды (на странице «Моды»),
//   Ctrl+F — поиск в открытом окне (если поиска нет — каталог), Ctrl+Enter — «Играть»
class RxHotkeys {
    static SEARCH = "[data-catalog-search], [data-mods-search], [data-console-search], input.search, .pp-search input, .rxad-search input";

    static visible = (element) => Boolean(element) && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";

    // Пока открыт диалог или идёт заставка, клавиши не срабатывают
    static blocked = () => Boolean(RxDialog.current) || $(".loading-screen").is(":visible");

    // Меню занято переключением раздела (анимация около секунды)
    static switching = () => $(".flymenu").css("pointer-events") === "none";

    // Раздел, нажатый во время переключения, открывается сразу после него (последнее нажатие важнее)
    static pendingSection = null;
    static pendingTimer = null;

    static openSection = (modalName) => {
        // 5.0: разделы открываются вкладками сверху (Rx5.go), бокового меню нет
        if (!$(`.modal#modal-${modalName}`).length && modalName !== "versions") return false;
        const item = {click: () => Rx5.go(modalName)};
        if (RxHotkeys.switching()) {
            RxHotkeys.pendingSection = modalName;
            if (!RxHotkeys.pendingTimer) {
                const started = Date.now();
                RxHotkeys.pendingTimer = setInterval(() => {
                    if (RxHotkeys.switching() && Date.now() - started < 3000) return;
                    clearInterval(RxHotkeys.pendingTimer);
                    RxHotkeys.pendingTimer = null;
                    const next = RxHotkeys.pendingSection;
                    RxHotkeys.pendingSection = null;
                    if (next && !RxHotkeys.switching()) RxHotkeys.openSection(next);
                }, 80);
            }
            return true;
        }
        if (RxModals.shownOverlays().length) RxModals.hideCurrentOverlay();
        item.click();
        return true;
    };

    static sectionByNumber = (number) => {
        const items = [...document.querySelectorAll(".rx5-nav a[data-nav]")].filter(item => item.dataset.nav !== "more");
        return items[number - 1] ? RxHotkeys.openSection(items[number - 1].dataset.nav) : false;
    };

    // Поле поиска: сначала в окне поверх остальных, затем в открытом разделе
    static focusSearch = async () => {
        const find = () => {
            const scopes = [...RxModals.shownOverlays().toArray().reverse(), ...document.querySelectorAll(".modal:not(.overlay)")];
            for (const scope of scopes) {
                const input = [...scope.querySelectorAll(RxHotkeys.SEARCH)].find(RxHotkeys.visible);
                if (input) return input;
            }
            return null;
        };
        let input = find();
        if (!input && RxHotkeys.openSection("catalog")) {
            await new Promise(resolve => setTimeout(resolve, 450));
            input = find();
        }
        if (!input) return false;
        input.focus();
        input.select();
        return true;
    };

    static play = () => {
        const button = document.getElementById("playButton");
        if (!RxHotkeys.visible(button) || button.disabled) return false;
        button.click();
        return true;
    };

    // В поле ввода Ctrl+Z отменяет текст, в редакторе настроек модов — правку
    static undo = (target) => {
        if (target?.closest?.("input, textarea, [contenteditable]") || document.body.classList.contains("rx-cfg-open")) return false;
        if (RxModals.currentModalName() !== "mods" || RxModals.shownOverlays().length) return false;
        RxModsManager.undoDelete();
        return true;
    };

    static onKey = (event) => {
        if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat || RxHotkeys.blocked()) return;
        let handled = false;
        if (/^Digit[1-9]$/.test(event.code)) handled = RxHotkeys.sectionByNumber(Number(event.code.slice(5)));
        else if (event.code === "Comma") handled = RxHotkeys.openSection("settings");
        else if (event.code === "KeyF") handled = Boolean(RxHotkeys.focusSearch());
        else if (event.code === "Enter" || event.code === "NumpadEnter") handled = RxHotkeys.play();
        else if (event.code === "KeyZ") handled = RxHotkeys.undo(event.target);
        if (handled) event.preventDefault();
    };

    static init = () => window.addEventListener("keydown", RxHotkeys.onKey);
}
