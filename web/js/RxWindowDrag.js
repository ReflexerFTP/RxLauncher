// Окно тянется за верх в любом разделе. Системная область (-webkit-app-region) есть только у шапки главной,
// а настройки, «Кто играет?», редактор и окна поверх её закрывают — там перетаскивание начинает этот модуль
class RxWindowDrag {
    static HEIGHT = 84;      // как --top: высота шапки
    static THRESHOLD = 4;    // столько пикселей мышь должна пройти, чтобы обычный клик остался кликом
    static BUSY = "button, a, input, select, textarea, label, canvas, video, summary, [contenteditable], [role=button], [role=slider], [role=listbox], .switch, .windowButtons";

    static start = null;

    // Можно ли тянуть окно за этот элемент: всё, на что нажимают, — нельзя
    static grabs = (target) => {
        if (!(target instanceof Element) || target.closest(RxWindowDrag.BUSY)) return false;
        return !["pointer", "text", "grab", "grabbing", "ew-resize", "col-resize"].includes(getComputedStyle(target).cursor);
    };

    static init = () => {
        const reset = () => { RxWindowDrag.start = null; };
        addEventListener("pointerdown", event => {
            RxWindowDrag.start = event.button === 0 && event.clientY <= RxWindowDrag.HEIGHT && RxWindowDrag.grabs(event.target)
                ? {x: event.clientX, y: event.clientY} : null;
        }, true);
        addEventListener("pointermove", event => {
            const start = RxWindowDrag.start;
            if (!start) return;
            if (!(event.buttons & 1)) return reset();
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < RxWindowDrag.THRESHOLD) return;
            reset();
            ipcRenderer.send("drag-main-window");
        }, true);
        addEventListener("pointerup", reset, true);
        addEventListener("pointercancel", reset, true);
        // Двойной клик по верху разворачивает окно, как у обычных программ
        addEventListener("dblclick", event => {
            if (event.clientY <= RxWindowDrag.HEIGHT && RxWindowDrag.grabs(event.target)) RxUI.maximizeMainWindow();
        }, true);
    };
}

$(RxWindowDrag.init);
