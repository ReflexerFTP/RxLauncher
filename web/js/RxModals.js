class RxModals {
    static transition = Promise.resolve();
    // Показать модальное окно
    static showModal = async (modalName) => {
        RxCollector.writeLog(`Modal: Show "${modalName}"`);

        document.dispatchEvent(new CustomEvent("showModalEvent", {
            detail: {modal: modalName}
        }));
        if (RxModals.isModalShown(modalName)) {
            return false;
        }
        let modalElem = $(`.modal#modal-${modalName}`);
        modalElem.show();
        if (modalElem[0].tagName === "DIALOG") {
            modalElem[0].showModal();
        }
        await animateCSSNode(modalElem[0], "fadeInUp");
        return true;
    }

    // Скрыть модальное окно
    static hideModal = async (modalName) => {
        RxCollector.writeLog(`Modal: Hide "${modalName}"`);

        document.dispatchEvent(new CustomEvent("hideModalEvent", {
            detail: {modal: modalName}
        }));
        if (!RxModals.isModalShown(modalName)) {
            return false;
        }
        let modalElem = $(`.modal#modal-${modalName}`);
        await animateCSSNode(modalElem[0], "fadeOutDown");
        modalElem.hide();
        if (modalElem[0].tagName === "DIALOG") {
            modalElem[0].close();
        }
        return true;
    }

    // Переключить окно (если сейчас показано какое-либо)
    static switchModal = (modalName) => {
        const transition = RxModals.transition.catch(() => {}).then(async () => {
            try {
                if (!$(`.modal#modal-${modalName}`).length) return false;
                $(`.flymenu .item[data-modal="${RxModals.currentModalName()}"]`).removeClass("active");
                $(`.flymenu .item[data-modal="${modalName}"]`).addClass("active");
                await RxModals.hideCurrentModal();
                await RxModals.showModal(modalName);
                return true;
            } finally {
                RxFlyout.unlockFlymenu();
            }
        });
        RxModals.transition = transition;
        return transition;
    }

    // Скрыть модальное окно, которое сейчас открыто
    static hideCurrentModal = async () => {
        const currentModalName = RxModals.currentModalName();
        if (!currentModalName) return false;
        await RxModals.hideModal(currentModalName);
        return true;
    }

    // Открытые overlay-окна. Смотрим на display, а не на строку style целиком:
    // у некоторых окон (выбор версий) в style ещё и координаты
    static shownOverlays = () => $(".modal.overlay").filter((_, element) => element.style.display !== "none");

    // Скрыть модальное overlay окно, которое сейчас открыто
    static hideCurrentOverlay = async () => {
        let currentModalElement = RxModals.shownOverlays().last();
        if (currentModalElement.length === 0) return false;
        let currentModalName = $(currentModalElement).attr("id").replace("modal-", "");
        await RxModals.hideModal(currentModalName);
        return true;
    }

    // Получить название modal на переднем плане
    static currentModalName = () => {
        const current = $(".modal:not(.overlay)").filter((_, element) => element.style.display !== "none").last()[0];
        return current ? current.id.replace("modal-", "") : "";
    }

    // Показано ли модальное окно (если "", то любое из окон)
    static isModalShown = (modalName = "") => {
        if (modalName !== "") {
            return $(`.modal#modal-${modalName}`).css("display") !== "none";
        } else {
            return $(`.modal[style!="display: none;"]:not(.overlay)`).length > 0;
        }
    }

    // Показано ли overlay модальное окно (если "", то любое из окон)
    static isOverlayModalShown = (modalName = "") => {
        if (modalName !== "") {
            return RxModals.isModalShown(modalName);
        } else {
            return RxModals.shownOverlays().length > 0;
        }
    }

    // Скрыть все и переключиться на контент
    static switchToContent = () => {
        $(".modal.overlay").each(function () {
            RxModals.hideModal($(this)[0].id.replace("modal-", ""));
        })
        if ($(`.modal[style!="display: none;"]:not(.overlay)`)[0].id !== "modal-content") {
            RxModals.switchModal("content");
        }
    }
}
