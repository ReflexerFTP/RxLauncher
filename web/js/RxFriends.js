// Друзья: раз в 30 секунд лаунчер сообщает свой статус (в лаунчере / играет: версия, сервер)
// и получает список друзей с их статусами и заявки. В режиме паранойи ничего не отправляется
class RxFriends {
    static INTERVAL = 30000;
    static FAST_INTERVAL = 8000;
    // После своей или чужой реплики пару минут синхронизируемся чаще: ответ друга приходит быстрее
    static fastUntil = 0;
    static interval = () => (Date.now() < RxFriends.fastUntil ? RxFriends.FAST_INTERVAL : RxFriends.INTERVAL);
    static boost = () => {
        const wasSlow = Date.now() >= RxFriends.fastUntil;
        RxFriends.fastUntil = Date.now() + 2 * 60e3;
        if (wasSlow && RxFriends.enabled() && !RxFriends.syncing) {
            clearTimeout(RxFriends.timer);
            RxFriends.timer = setTimeout(RxFriends.sync, RxFriends.FAST_INTERVAL);
        }
    };
    static state = {friends: [], incoming: [], outgoing: []};
    static game = null; // {version, loader, server} пока игра запущена
    static timer = null;
    static syncing = null;
    static again = false;
    static error = null;
    static loaded = false;
    static seenIncoming = null; // id заявок, о которых уже показали уведомление
    static outgoingIds = new Set();
    static seenInvites = new Set(); // приглашения на сервер, которые уже показали
    static SHARES_KEY = "friendShares"; // присланные сборки и моды: хранятся, пока игрок не откроет или не уберёт

    static enabled = () => RxAccount.isLoggedIn() && !RxPrivacy.isParanoid();
    static invisible = () => RxConfig.read("friendsInvisible", false) === true;
    static showServer = () => RxConfig.read("friendsShowServer", true) === true && RxConfig.read("serverPrivacyMode", false) !== true;
    static changed = () => document.dispatchEvent(new CustomEvent("rxFriendsChanged"));

    static presence = () => {
        if (RxFriends.invisible()) return {status: "invisible"};
        if (!RxFriends.game) return {status: "launcher"};
        return {status: "playing", version: RxFriends.game.version, loader: RxFriends.game.loader, title: RxFriends.game.title,
            server: RxFriends.showServer() ? RxFriends.game.server : ""};
    };

    // ---------- «Кто может копировать мою сборку» ----------
    static COPY_MODES = ["nobody", "friends", "selected"];
    static copyMode = () => RxFriends.COPY_MODES.includes(RxAccount.user?.copyMode) ? RxAccount.user.copyMode : "nobody";

    static saveCopySettings = async (copyMode, allowed = null) => {
        const data = await RxAccount.call("account/settings", {copyMode, ...(allowed ? {allowed} : {})});
        RxAccount.setUser({...RxAccount.user, copyMode: data.settings.copyMode});
        // Разрешили копировать во время игры — отправим сборку сразу
        if (copyMode !== "nobody" && RxFriends.game?.sourceId) RxFriends.uploadPack(RxFriends.game.sourceId);
        return data.settings;
    };

    static copySettings = () => RxAccount.call("account/me").then(data => ({...data.settings, friends: data.friends}));

    // Код запущенной сборки (только файлы с Modrinth) — отправляется, если копировать разрешено хоть кому-то
    static lastPack = "";
    static uploadPack = async (sourceId) => {
        if (!RxFriends.enabled() || RxFriends.copyMode() === "nobody" || !sourceId) return false;
        try {
            const {code, data} = await RxShare.createCode(sourceId, "", {remember: false});
            if (code === RxFriends.lastPack) return true;
            await RxAccount.call("friends/pack", {code, name: data.n});
            RxFriends.lastPack = code;
            RxCollector.writeLog(`Friends: Pack shared [name=${data.n}] [files=${data.m.length + data.r.length + data.s.length}]`);
            return true;
        } catch (error) {
            // Своя версия, Modrinth недоступен и т.п. — просто не делимся
            RxCollector.writeLog(`Friends: Pack not shared [error=${error?.message || error}]`);
            return false;
        }
    };

    // Скопировать сборку друга: код → превью в «Принять приглашение»
    static copyPack = async (id) => (await RxAccount.call("friends/copy", {id})).code;

    static apply = (data) => {
        if (!data || !Array.isArray(data.friends)) return;
        if (data.user) RxAccount.setUser(data.user);
        const incoming = Array.isArray(data.incoming) ? data.incoming : [];
        const outgoing = Array.isArray(data.outgoing) ? data.outgoing : [];
        // Новые заявки и принятые наши — короткое уведомление
        if (RxFriends.seenIncoming) {
            incoming.filter(item => !RxFriends.seenIncoming.has(item.id))
                .forEach(item => RxToasts.create(MESSAGES.friends.newRequest, "person_add", item.nick, {type: "success", system: "friends", onClick: () => Rx5.go("friends")}));
            data.friends.filter(friend => RxFriends.outgoingIds.has(friend.id))
                .forEach(friend => RxToasts.create(MESSAGES.friends.accepted, "handshake", friend.nick, "success"));
        }
        // Приглашения на сервер приходят один раз
        (Array.isArray(data.invites) ? data.invites : []).filter(item => item?.id && item.server && !RxFriends.seenInvites.has(item.id)).forEach(item => {
            RxFriends.seenInvites.add(item.id);
            if (typeof RxFriendsUI !== "undefined") RxFriendsUI.showInvite(item);
        });
        const shares = (Array.isArray(data.shares) ? data.shares : []).filter(RxFriends.validShare);
        if (shares.length) {
            const known = new Set(RxFriends.shares().map(item => item.id));
            const fresh = shares.filter(item => !known.has(item.id));
            RxConfig.write(RxFriends.SHARES_KEY, [...fresh.reverse(), ...RxFriends.shares()].slice(0, 30));
            fresh.forEach(item => RxToasts.create(MESSAGES.friends[item.kind === "pack" ? "sharePackToast" : "shareModToast"].replace("{0}", item.nick),
                item.kind === "pack" ? "inventory_2" : "extension", item.title || "", {type: "success", system: "friends", action: {label: MESSAGES.friends.shareOpen, onClick: () => RxFriendsUI.openShare(item.id)}}));
        }
        RxFriends.seenIncoming = new Set(incoming.map(item => item.id));
        RxFriends.outgoingIds = new Set(outgoing.map(item => item.id));
        if (RxFriends.loaded) RxNotify.friendsChanged(RxFriends.state.friends, data.friends);
        RxFriends.state = {friends: data.friends, incoming, outgoing};
        RxFriends.error = null;
        RxFriends.loaded = true;
        RxFriends.changed();
        if (data.chat && typeof RxChat !== "undefined") {
            if (Object.values(data.chat.unread || {}).some(count => count > 0)) RxFriends.boost();
            RxChat.onSync(data.chat);
        }
    };

    static sync = async () => {
        clearTimeout(RxFriends.timer);
        if (!RxFriends.enabled()) return false;
        // Статус поменялся, пока шёл запрос, — отправим ещё раз сразу после него
        if (RxFriends.syncing) {
            RxFriends.again = true;
            return RxFriends.syncing;
        }
        RxFriends.again = false;
        RxFriends.syncing = (async () => {
            try {
                RxFriends.apply(await RxAccount.call("friends/sync", {presence: RxFriends.presence()}));
                return true;
            } catch (error) {
                RxFriends.error = error;
                RxFriends.changed();
                return false;
            } finally {
                RxFriends.syncing = null;
                if (RxFriends.again) RxFriends.sync();
                else if (RxFriends.enabled()) RxFriends.timer = setTimeout(RxFriends.sync, RxFriends.interval());
            }
        })();
        return RxFriends.syncing;
    };

    static reset = () => {
        clearTimeout(RxFriends.timer);
        RxFriends.state = {friends: [], incoming: [], outgoing: []};
        RxFriends.seenIncoming = null;
        RxFriends.outgoingIds = new Set();
        RxFriends.loaded = false;
        RxFriends.error = null;
        RxFriends.changed();
    };

    // Действия: после каждого сервер возвращает свежий список
    static act = async (route, body) => {
        const data = await RxAccount.call(route, body);
        RxFriends.apply(data);
        return data;
    };
    static request = (nick) => RxFriends.act("friends/request", {nick});
    static accept = (id) => RxFriends.act("friends/accept", {id});
    static decline = (id) => RxFriends.act("friends/decline", {id});
    static remove = (id) => RxFriends.act("friends/remove", {id});
    // Присланное: сборка — код RX1-…, мод — проект Modrinth
    static validShare = item => item && typeof item.id === "string" && typeof item.nick === "string"
        && ((item.kind === "pack" && /^RX1-[A-Za-z0-9_-]{8,}$/.test(item.code || "")) || (item.kind === "mod" && /^[A-Za-z0-9]{8}$/.test(item.project || "")));
    static shares = () => (RxConfig.read(RxFriends.SHARES_KEY, []) || []).filter(RxFriends.validShare);
    static dropShare = (id) => {
        RxConfig.write(RxFriends.SHARES_KEY, RxFriends.shares().filter(item => item.id !== id));
        RxFriends.changed();
    };
    static share = (id, body) => RxAccount.call("friends/share", {id, ...body});

    // Позвать на свой сервер: сервер RxLauncher берёт адрес из нашего статуса
    static invite = (id) => RxAccount.call("friends/invite", {id});
    static myServer = () => RxFriends.presence().server || "";

    // ---------- игра ----------
    static gameStarted = ({version = "", loaderType = "", server = "", sourceId = ""} = {}) => {
        let title = "";
        try {
            const parsed = RxVersionsManager.parseVersionID(sourceId);
            if (parsed.type === "pack") title = RxPacks.getPackInfo(parsed.name)?.displayName || "";
        } catch (_) {}
        RxFriends.game = {
            version: String(version || "").slice(0, 40),
            loader: String(loaderType || ""),
            server: RxDiscordRpc.sanitizeServer(server),
            title: String(title).slice(0, 48),
            sourceId
        };
        RxFriends.sync();
        RxFriends.uploadPack(sourceId);
    };

    static gameStopped = () => {
        if (!RxFriends.game) return;
        RxFriends.game = null;
        RxFriends.sync();
        if (typeof RxJoin !== "undefined") RxJoin.refresh(); // время в игре могло принести «Игрок+»
    };

    // Сервер берём из лога игры, как и для Discord
    static handleGameLog = (line) => {
        // Приходит пачка строк: разбираем по порядку, синхронизируем один раз, если сервер изменился
        if (!RxFriends.game || !RxDiscordRpc.SERVER_LINE.test(line)) return;
        const before = RxFriends.game.server;
        for (const part of String(line).split("\n")) {
            if (!RxDiscordRpc.SERVER_LINE.test(part)) continue;
            let server = RxDiscordRpc.detectServerFromLog(part);
            if (server === false && /\bDisconnected from server\b|\bConnection lost\b|\bDisconnecting from\b/i.test(part)) server = "";
            if (server !== false) RxFriends.game.server = server;
        }
        if (RxFriends.game.server !== before) RxFriends.sync();
    };

    static init = async () => {
        await RxAccount.load();
        document.addEventListener("rxAccountChanged", () => RxFriends.enabled() ? RxFriends.sync() : RxFriends.reset());
        // Закрыли лаунчер — сразу «не в сети», не дожидаясь таймаута на сервере
        window.addEventListener("beforeunload", () => {
            if (RxFriends.enabled()) RxAccount.call("friends/offline").catch(() => {});
        });
        if (RxFriends.enabled()) RxFriends.sync();
    };
}

$(RxFriends.init);
