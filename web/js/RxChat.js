// Переписка с друзьями (4.8): небольшое окно справа внизу, поверх любого раздела — можно писать прямо во время игры.
// Сообщения живут 6 часов, в диалоге хранятся только 7 последних (это делает сервер). Кулдаун — 5 секунд.
// Пока окно открыто, диалог обновляется раз в 3 секунды; непрочитанные приходят с синхронизацией друзей
// (RxFriends.apply → RxChat.onSync). Адрес сервера из каталога сайта сервер превращает в карточку «Играть».
// Скриншоты в сообщениях — RxChatPictures
class RxChat {
    static POLL_MS = 3000;
    static COOLDOWN_MS = 5000;
    static MAX = 300;
    static friendId = null;
    static messages = [];
    static muted = new Set();
    static unread = {};
    static timer = 0;
    static tick = 0;
    static cooldownUntil = 0;
    static sending = false;
    static loading = false;

    static t = (key, fallback) => MESSAGES.chat?.[key] || fallback;
    static esc = value => RxFriendsUI.escape(value);
    static friend = () => (RxFriends.state.friends || []).find(item => item.id === RxChat.friendId) || null;
    static $panel = () => $("#rx-chat");

    // ---------- окно ----------
    static mount = () => {
        if (RxChat.$panel().length) return;
        $("body").append(`<section class="rx-chat" id="rx-chat" hidden aria-live="polite">
            <header class="chat-head">
                <img class="chat-avatar" alt="" data-chat-avatar/>
                <div class="chat-who"><b data-chat-nick></b><span data-chat-status></span></div>
                <button type="button" class="transparent icon" data-chat-mute><span class="material-symbols-outlined">notifications</span></button>
                <button type="button" class="transparent icon" data-chat-close aria-label="${RxChat.esc(MESSAGES.commons?.close || "Закрыть")}"><span class="material-symbols-outlined">close</span></button>
            </header>
            <p class="chat-note"><span class="material-symbols-outlined">schedule</span><span data-chat-note></span></p>
            <div class="chat-list" data-chat-list></div>
            <div class="chat-tray" data-chat-tray hidden></div>
            <div class="chat-draft" data-chat-draft hidden></div>
            <form class="chat-form" data-chat-form autocomplete="off">
                <button type="button" class="transparent icon chat-attach" data-chat-attach hidden title="${RxChat.esc(RxChatPictures.t("attach"))}"><span class="material-symbols-outlined">add_photo_alternate</span></button>
                <input type="text" maxlength="${RxChat.MAX}" spellcheck="false" data-chat-input/>
                <button type="submit" class="chat-send" data-chat-send><span class="material-symbols-outlined">send</span><b data-chat-wait></b></button>
            </form>
        </section>`);
        const $panel = RxChat.$panel();
        $panel.on("submit", "[data-chat-form]", event => { event.preventDefault(); RxChat.send(); });
        $panel.on("click", "[data-chat-close]", () => RxChat.close());
        $panel.on("click", "[data-chat-mute]", () => RxChat.toggleMute());
        $panel.on("click", "[data-chat-play]", function () { RxChat.play(this.dataset.chatPlay); });
        $panel.on("click", "[data-chat-copy]", function () {
            navigator.clipboard.writeText(this.dataset.chatCopy).then(() => RxToasts.create(RxFriendsUI.t("serverCopied"), "content_copy", this.dataset.chatCopy, "success")).catch(() => {});
        });
        $panel.on("click", "[data-chat-attach]", () => RxChatPictures.toggleTray());
        $panel.on("click", "[data-chat-shot]", function () {
            const shot = RxChatPictures.shots[Number(this.dataset.chatShot)];
            if (shot) RxChatPictures.attach(shot.file);
        });
        $panel.on("click", "[data-chat-file]", () => RxChatPictures.pickFile());
        $panel.on("click", "[data-chat-draft-remove]", () => RxChatPictures.clear());
        $panel.on("click", "[data-chat-picture]", function () { RxChatPictures.open(this.dataset.chatPicture); });
        $panel.on("paste", "[data-chat-input]", event => {
            const file = [...(event.originalEvent.clipboardData?.files || [])].find(item => /^image\/(png|jpeg)$/.test(item.type));
            if (!file || !RxChatPictures.limits) return;
            event.preventDefault();
            RxChatPictures.attach(file);
        });
        $panel.on("keydown", event => {
            if (event.key !== "Escape") return;
            if ($panel.find("[data-chat-tray]").prop("hidden")) RxChat.close();
            else RxChatPictures.closeTray();
        });
        document.addEventListener("visibilitychange", () => { if (!document.hidden && RxChat.friendId) RxChat.load(); });
    };

    static open = async (friendId) => {
        RxChat.mount();
        if (RxChat.friendId !== friendId) RxChatPictures.clear();
        RxChatPictures.closeTray();
        RxChatPictures.sync();
        RxChat.friendId = friendId;
        RxChat.messages = [];
        RxChat.renderHead();
        RxChat.renderList();
        RxChat.$panel().prop("hidden", false).removeClass("closing");
        RxChat.$panel().find("[data-chat-input]").attr("placeholder", RxChat.t("placeholder", "Сообщение… адрес сервера станет карточкой")).trigger("focus");
        await RxChat.load();
        RxChat.schedule();
    };

    static close = () => {
        clearTimeout(RxChat.timer);
        clearInterval(RxChat.tick);
        RxChat.friendId = null;
        RxChatPictures.clear();
        RxChatPictures.closeTray();
        const $panel = RxChat.$panel();
        $panel.addClass("closing");
        setTimeout(() => { if (!RxChat.friendId) $panel.prop("hidden", true).removeClass("closing"); }, 160);
    };

    static schedule = () => {
        clearTimeout(RxChat.timer);
        if (!RxChat.friendId) return;
        RxChat.timer = setTimeout(async () => {
            if (!document.hidden) await RxChat.load();
            RxChat.schedule();
        }, RxChat.POLL_MS);
    };

    static load = async () => {
        const id = RxChat.friendId;
        // Открыли другого друга, пока грузился прежний, — его переписку не ждём
        if (!id || RxChat.loading === id) return;
        RxChat.loading = id;
        try {
            const data = await RxAccount.call("chat/history", {id});
            if (id !== RxChat.friendId) return;
            const changed = JSON.stringify(data.messages) !== JSON.stringify(RxChat.messages);
            RxChat.messages = Array.isArray(data.messages) ? data.messages : [];
            data.muted ? RxChat.muted.add(id) : RxChat.muted.delete(id);
            RxChatPictures.support(data.pictures);
            RxChat.setCooldown(Number(data.cooldown) || 0);
            RxChat.unread[id] = 0;
            RxChat.decorate();
            RxChat.renderHead();
            if (changed) RxChat.renderList();
        } catch (error) {
            if (error?.code === "notFriend" && id === RxChat.friendId) RxChat.close();
        } finally {
            if (RxChat.loading === id) RxChat.loading = false;
        }
    };

    // ---------- отправка ----------
    static setCooldown = (left) => {
        RxChat.cooldownUntil = Math.max(RxChat.cooldownUntil, Date.now() + left);
        clearInterval(RxChat.tick);
        const update = () => {
            const seconds = Math.ceil((RxChat.cooldownUntil - Date.now()) / 1000);
            const $send = RxChat.$panel().find("[data-chat-send]");
            $send.toggleClass("waiting", seconds > 0).find("[data-chat-wait]").text(seconds > 0 ? seconds : "");
            if (seconds <= 0) clearInterval(RxChat.tick);
        };
        update();
        if (RxChat.cooldownUntil > Date.now()) RxChat.tick = setInterval(update, 250);
    };

    static send = async () => {
        const id = RxChat.friendId;
        const $input = RxChat.$panel().find("[data-chat-input]");
        const text = String($input.val() || "").trim();
        const picture = RxChatPictures.draft;
        if (!id || !(text || picture) || RxChat.sending) return;
        if (RxChat.cooldownUntil > Date.now()) {
            const $send = RxChat.$panel().find("[data-chat-send]");
            $send.removeClass("shake");
            void $send[0].offsetWidth;
            return $send.addClass("shake");
        }
        RxChat.sending = true;
        RxChat.$panel().find("[data-chat-send], [data-chat-draft]").addClass("sending");
        try {
            const data = picture ? await RxAccount.call("profile/image", {kind: "chat", id, text, jpg: picture.base64}, {timeout: 60000})
                : await RxAccount.call("chat/send", {id, text});
            // Пока отправляли, могли начать следующее сообщение или открыть другого друга
            if (id === RxChat.friendId) {
                if (String($input.val() || "").trim() === text) $input.val("");
                if (picture && RxChatPictures.draft === picture) RxChatPictures.clear();
                RxChat.messages = [...RxChat.messages, data.message].slice(-7);
                RxChat.renderList();
            }
            RxChat.setCooldown(Number(data.cooldown) || RxChat.COOLDOWN_MS);
            RxFriends.boost();
        } catch (error) {
            if (error?.code === "cooldown") RxChat.setCooldown(RxChat.COOLDOWN_MS);
            else if (error?.code === "ipBlocked") RxToasts.create(RxChat.t("ipBlocked", "Слишком много сообщений — отправка заблокирована на 30 минут"), "block", "", "error");
            else RxToasts.create(RxAccount.errorText(error), "error", "", "error");
        } finally {
            RxChat.sending = false;
            RxChat.$panel().find(".sending").removeClass("sending");
        }
    };

    static toggleMute = async () => {
        const id = RxChat.friendId;
        if (!id) return;
        const muted = !RxChat.muted.has(id);
        try {
            await RxAccount.call("chat/mute", {id, muted});
            muted ? RxChat.muted.add(id) : RxChat.muted.delete(id);
            RxChat.renderHead();
            RxToasts.create(muted ? RxChat.t("mutedToast", "Друг заглушён") : RxChat.t("unmutedToast", "Уведомления включены"), muted ? "notifications_off" : "notifications", RxChat.friend()?.nick || "", "success");
        } catch (error) {
            RxToasts.create(RxAccount.errorText(error), "error", "", "error");
        }
    };

    static play = async (address) => {
        RxChat.close();
        await RxFriendsUI.play(address);
    };

    // ---------- отрисовка ----------
    static renderHead = () => {
        const $panel = RxChat.$panel();
        const friend = RxChat.friend();
        if (!friend) return;
        const muted = RxChat.muted.has(friend.id);
        $panel.find("[data-chat-avatar]").attr("src", RxFriendsUI.avatar(friend, 40));
        $panel.find("[data-chat-nick]").text(friend.nick);
        $panel.find("[data-chat-status]").text(RxFriendsUI.statusText(friend));
        $panel.find("[data-chat-mute]").attr("title", muted ? RxChat.t("unmute", "Включить уведомления") : RxChat.t("mute", "Заглушить друга"))
            .toggleClass("on", muted).find(".material-symbols-outlined").text(muted ? "notifications_off" : "notifications");
        $panel.find("[data-chat-note]").text(muted ? RxChat.t("mutedNote", "Друг заглушён — его новые сообщения не приходят")
            : RxChat.t("note", "Сообщения исчезают через 6 часов, хранятся 7 последних"));
    };

    static time = (at) => new Date(at).toLocaleTimeString(RxTranslator.getCurrentLanguage(), {hour: "2-digit", minute: "2-digit"});

    static serverCard = (server) => {
        const esc = RxChat.esc;
        const meta = [server.address, server.version].filter(Boolean).join(" · ");
        return `<div class="chat-server">
            <span class="material-symbols-outlined">dns</span>
            <div class="chat-server-info"><b>${esc(server.name)}</b><span>${esc(meta)}</span></div>
            <button type="button" class="transparent icon" data-chat-copy="${esc(server.address)}" title="${esc(RxChat.t("copyIp", "Скопировать адрес"))}"><span class="material-symbols-outlined">content_copy</span></button>
            <button type="button" data-chat-play="${esc(server.address)}"><span class="material-symbols-outlined">play_arrow</span><span>${esc(RxChat.t("play", "Играть"))}</span></button>
        </div>`;
    };

    static renderList = () => {
        const esc = RxChat.esc;
        const $list = RxChat.$panel().find("[data-chat-list]");
        if (!RxChat.messages.length) {
            $list.html(`<div class="chat-empty"><span class="material-symbols-outlined">forum</span><span>${esc(RxChat.t("empty", "Пока пусто. Напишите первым — например, адрес сервера"))}</span></div>`);
            return;
        }
        $list.html(RxChat.messages.map(message => `<div class="chat-msg${message.mine ? " mine" : ""}">
            <div class="chat-bubble${message.image ? " with-picture" : ""}">${RxChatPictures.view(message)}${esc(RxChatPictures.caption(message))}${message.server ? RxChat.serverCard(message.server) : ""}</div>
            <time>${esc(RxChat.time(message.at))}</time>
        </div>`).join(""));
        $list.scrollTop($list[0].scrollHeight);
    };

    // Кнопка «Написать» у друга: число непрочитанных
    static decorate = () => {
        $("[data-friend-kind='friend']").each(function () {
            const count = RxChat.unread[this.dataset.friendId] || 0;
            $(this).find('[data-friend-action="chat"]').attr("data-unread", count > 0 ? (count > 9 ? "9+" : count) : null);
        });
        const total = Object.entries(RxChat.unread).reduce((sum, [id, count]) => sum + (RxChat.muted.has(id) ? 0 : count), 0);
        $('.rx5-nav a[data-nav="friends"]').toggleClass("has-chat", total > 0);
    };

    // ---------- синхронизация ----------
    static onSync = (chat) => {
        if (!chat) return;
        RxChatPictures.support(chat.pictures);
        RxChat.muted = new Set(Array.isArray(chat.muted) ? chat.muted : []);
        const fresh = chat.unread && typeof chat.unread === "object" ? chat.unread : {};
        for (const [id, count] of Object.entries(fresh)) {
            const before = RxChat.unread[id] || 0;
            if (count > before && id !== RxChat.friendId && !RxChat.muted.has(id)) {
                const friend = (RxFriends.state.friends || []).find(item => item.id === id);
                if (friend) RxToasts.create(RxChat.t("newMessage", "Сообщение от {0}").replace("{0}", friend.nick), "chat", "",
                    {type: "info", system: "friends", action: {label: RxChat.t("openChat", "Открыть"), onClick: () => RxChat.open(id)}});
            }
        }
        RxChat.unread = {...fresh};
        if (RxChat.friendId && fresh[RxChat.friendId]) RxChat.load();
        RxChat.decorate();
    };
}
