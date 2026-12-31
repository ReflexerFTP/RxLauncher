// Установщик не видит портативную копию лаунчера и ставит рядом пустую: сборки и аккаунты будто пропали.
// Если эта копия пустая, а на компьютере есть та, которой уже пользовались, — предлагаем открыть её
class RxCopies {
    static ANSWER_KEY = "otherCopyKept"; // копия, про которую уже ответили «остаться здесь»

    static others = () => Array.isArray(global.OTHER_COPIES) ? global.OTHER_COPIES.filter(exe => typeof exe === "string" && exe) : [];

    static isEmpty = () => Object.keys(RxAccountsManager.getAccounts() || {}).length === 0 && RxPacks.getPacksList().length === 0;

    // true — лаунчер закрывается и открывает другую копию, продолжать запуск не нужно
    static offer = async () => {
        const exe = RxCopies.others()[0];
        if (!exe || !RxCopies.isEmpty() || RxConfig.read(RxCopies.ANSWER_KEY, "") === exe) return false;
        const t = MESSAGES.copies;
        const result = await RxDialog.open({
            icon: "folder_copy",
            title: t.title,
            text: t.text,
            items: [{icon: "folder", title: path.dirname(exe), text: t.where}],
            checks: [{id: "shortcuts", icon: "shortcut", title: t.shortcuts, text: t.shortcutsText, checked: true}],
            buttons: [{id: "stay", text: t.stay}, {id: "open", text: t.open, icon: "open_in_new", primary: true}]
        });
        if (result.button === "stay") RxConfig.write(RxCopies.ANSWER_KEY, exe);
        if (result.button !== "open") return false;
        try {
            await ipcRenderer.invoke("open-other-copy", {exe, shortcuts: result.checks.shortcuts === true});
            return true;
        } catch (error) {
            RxCollector.writeLog(`Copies: Could not open the other copy [error=${error?.message || error}]`);
            RxToasts.create(t.failed, "error", path.dirname(exe), "error");
            return false;
        }
    };
}
