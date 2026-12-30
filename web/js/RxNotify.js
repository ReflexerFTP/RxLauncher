// Уведомления Windows — когда лаунчер свёрнут, спрятан в трей или закрыт другим окном: друг зашёл в игру, сборка докачалась,
// пришло сообщение. Пока лаунчер на экране, хватает обычных уведомлений внутри него
class RxNotify {
    static KEYS = {friends: "notifyFriends", downloads: "notifyDownloads"};
    static FRIEND_PAUSE = 10 * 60 * 1000; // друг перезапустил игру — второй раз не дёргаем
    static handlers = new Map();
    static counter = 0;
    static lastDownload = 0;
    static announced = new Map(); // id друга → время

    static enabled = (kind) => RxConfig.read(RxNotify.KEYS[kind], true) !== false;
    static away = () => document.hidden || !document.hasFocus();

    // kind: friends | downloads. onClick выполняется после того, как лаунчер открылся по нажатию
    static send = async (kind, title, text = "", onClick = null) => {
        if (!RxNotify.away() || !RxNotify.enabled(kind)) return false;
        // Одна установка сообщает о себе дважды («распакована» и «установлена») — Windows скажет один раз
        if (kind === "downloads") {
            if (Date.now() - RxNotify.lastDownload < 5000) return false;
            RxNotify.lastDownload = Date.now();
        }
        const id = `n${++RxNotify.counter}`;
        if (typeof onClick === "function") {
            RxNotify.handlers.set(id, onClick);
            if (RxNotify.handlers.size > 20) RxNotify.handlers.delete(RxNotify.handlers.keys().next().value);
        }
        try {
            return (await ipcRenderer.invoke("notify", {id, title: String(title), text: String(text ?? "")}))?.shown === true;
        } catch (error) {
            RxCollector.writeLog(`Notify: Not shown [error=${error?.message || error}]`);
            return false;
        }
    };

    static clicked = (id) => {
        const handler = RxNotify.handlers.get(id);
        RxNotify.handlers.delete(id);
        return handler?.();
    };

    // Кто из друзей начал играть между двумя обновлениями списка
    static startedPlaying = (before, after, now = Date.now()) => {
        const known = new Map((before || []).map(friend => [friend.id, friend]));
        return (after || []).filter(friend => {
            if (friend?.status !== "playing" || !friend.online || !known.has(friend.id)) return false;
            const previous = known.get(friend.id);
            if (previous.online && previous.status === "playing") return false;
            if (now - (RxNotify.announced.get(friend.id) || -Infinity) < RxNotify.FRIEND_PAUSE) return false;
            RxNotify.announced.set(friend.id, now);
            return true;
        });
    };

    static friendsChanged = (before, after) => {
        const playing = RxNotify.startedPlaying(before, after).filter(friend => !RxChat.muted?.has?.(friend.id));
        if (!playing.length) return;
        const open = () => Rx5.go("friends");
        if (playing.length > 2) return RxNotify.send("friends", MESSAGES.notify.friendsPlaying.replace("{0}", playing.length), playing.map(friend => friend.nick).join(", "), open);
        playing.forEach(friend => RxNotify.send("friends", MESSAGES.notify.friendPlaying.replace("{0}", friend.nick),
            [[RxFriendsUI.LOADERS[friend.loader] || "", friend.version].filter(Boolean).join(" "), friend.server].filter(Boolean).join(" · "), open));
    };

    static init = () => ipcRenderer.on("notification", (_event, payload) => RxNotify.clicked(String(payload?.id || "")));
}
$(RxNotify.init);
