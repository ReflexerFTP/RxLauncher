// Вкладка «Друзья» и окно аккаунта RxLauncher (вход, пароль, удаление). Регистрация — на сайте
class RxFriendsUI {
    static t = (key) => MESSAGES.friends[key];
    static escape = (value) => RxDialog.escape(value);
    static $card = () => $("#modal-friends");
    static $account = () => $("#modal-rxAccount");
    // Своя аватарка игрока (профиль RxLauncher), иначе голова скина
    static avatar = (person, size = 32) => person?.avatar
        ? (/^https?:/.test(person.avatar) ? person.avatar : `${SITE_URL}${person.avatar}`)
        : RxFriendsUI.head(person?.nick, size);
    // Лицо скина — 8×8 пикселей: просим размер, кратный 8, и вдвое больше показанного — иначе квадраты выходят разной ширины
    static head = (nick, size = 32) => RxPrivacy.remoteAvatar(`https://minotar.net/helm/${encodeURIComponent(nick || "Steve")}/${Math.ceil(size * 2 / 8) * 8}`);

    static LOADERS = {vanilla: "Vanilla", fabric: "Fabric", quilt: "Quilt", forge: "Forge", forgeOptiFine: "OptiFine", neoforge: "NeoForge"};

    static duration = (since) => {
        const minutes = Math.max(1, Math.round((Date.now() - Number(since || Date.now())) / 60000));
        return minutes < 60 ? RxFriendsUI.t("minutes").replace("{0}", minutes)
            : RxFriendsUI.t("hours").replace("{0}", Math.floor(minutes / 60)).replace("{1}", minutes % 60);
    };

    // Статус одной строкой (подсказка и тесты)
    static statusText = (friend) => {
        if (!friend.online) return RxFriendsUI.t("offline");
        if (friend.status !== "playing") return RxFriendsUI.t("inLauncher");
        const version = [RxFriendsUI.LOADERS[friend.loader] || "", friend.version].filter(Boolean).join(" ");
        return [RxFriendsUI.t("playing"), version, friend.server, RxFriendsUI.duration(friend.since)].filter(Boolean).join(" · ");
    };

    static GROUPS = ["developer", "admin", "tester_plus", "tester", "player_plus", "player"];
    static GROUP_ICONS = {developer: "code", admin: "shield_person", tester_plus: "verified", tester: "science", player_plus: "star", player: "person"};
    static STAFF = ["developer", "admin"];
    static isStaff = (group) => RxFriendsUI.STAFF.includes(group);
    static groupName = (group) => RxFriendsUI.t("groups")[group] || RxFriendsUI.t("groups").player;
    // Значок группы с иконкой (у обычных игроков не показывается)
    static groupBadge = (group) => RxFriendsUI.GROUPS.includes(group) && group !== "player"
        ? `<span class="rx-group" data-group="${group}"><span class="material-symbols-outlined">${RxFriendsUI.GROUP_ICONS[group]}</span>${RxFriendsUI.escape(RxFriendsUI.groupName(group))}</span>` : "";

    // «5 мин назад», «3 ч назад», «вчера», «4 дн. назад»
    static ago = (time) => {
        const minutes = Math.max(0, Math.round((Date.now() - Number(time || 0)) / 60000));
        const t = RxFriendsUI.t("ago");
        if (minutes < 2) return t.now;
        if (minutes < 60) return t.minutes.replace("{0}", minutes);
        if (minutes < 24 * 60) return t.hours.replace("{0}", Math.round(minutes / 60));
        const days = Math.round(minutes / 1440);
        return days === 1 ? t.yesterday : t.days.replace("{0}", days);
    };

    static loaderIcon = (loader) => RxFriendsUI.LOADERS[loader] ? `assets/versions/${loader}.webp` : "";

    // Чипы «во что играет»: загрузчик + версия, сборка, сервер
    static gameChips = (game) => {
        const esc = RxFriendsUI.escape;
        const chips = [];
        const version = [RxFriendsUI.LOADERS[game.loader] || "", game.version].filter(Boolean).join(" ");
        if (version) {
            const icon = RxFriendsUI.loaderIcon(game.loader);
            chips.push(`<span class="fr-chip">${icon ? `<img src="${icon}" alt=""/>` : '<span class="material-symbols-outlined">deployed_code</span>'}${esc(version)}</span>`);
        }
        if (game.title) chips.push(`<span class="fr-chip"><span class="material-symbols-outlined">stacks</span>${esc(game.title)}</span>`);
        if (game.server) chips.push(`<span class="fr-chip server"><span class="material-symbols-outlined">dns</span>${esc(game.server)}</span>`);
        return chips.join("");
    };

    static statusHtml = (friend) => {
        const esc = RxFriendsUI.escape;
        if (friend.online && friend.status === "playing") {
            return `<span class="fr-state playing"><i></i>${esc(RxFriendsUI.t("playing"))}</span>${RxFriendsUI.gameChips(friend)}<span class="fr-time">${esc(RxFriendsUI.duration(friend.since))}</span>`;
        }
        if (friend.online) return `<span class="fr-state launcher"><i></i>${esc(RxFriendsUI.t("inLauncher"))}</span>`;
        const seen = friend.seen ? `<span class="fr-time">${esc(RxFriendsUI.t("wasOnline").replace("{0}", RxFriendsUI.ago(friend.seen)))}</span>` : "";
        const last = friend.last?.version
            ? `<span class="fr-last">${esc(RxFriendsUI.t("lastPlayed"))}</span>${RxFriendsUI.gameChips(friend.last)}` : "";
        return `<span class="fr-state"><i></i>${esc(RxFriendsUI.t("offline"))}</span>${seen}${last}`;
    };

    static stateOf = (friend) => !friend.online ? "offline" : friend.status === "playing" ? "playing" : "launcher";
    static rank = (friend) => ({playing: 0, launcher: 1, offline: 2})[RxFriendsUI.stateOf(friend)];

    // Кнопка с подписью (главные действия) или только значок (второстепенные)
    static button = (action, icon, title, {primary = false, label = ""} = {}) =>
        `<button class="${primary ? "" : "transparent"}${label ? " with-label" : " icon"}" data-friend-action="${action}" title="${RxFriendsUI.escape(title)}"><span class="material-symbols-outlined">${icon}</span>${label ? `<span>${RxFriendsUI.escape(label)}</span>` : ""}</button>`;

    static row = (person, kind) => {
        const esc = RxFriendsUI.escape;
        const b = RxFriendsUI.button;
        let state = "", status, actions = "";
        if (kind === "friend") {
            state = RxFriendsUI.stateOf(person);
            status = RxFriendsUI.statusHtml(person);
            if (person.online && person.server) actions += b("join", "login", RxFriendsUI.t("join"), {primary: true, label: RxFriendsUI.t("joinShort")});
            if (person.canCopy) actions += b("pack", "file_copy", RxFriendsUI.t("copyPack").replace("{0}", person.packName || RxFriendsUI.t("packFallback")), {label: RxFriendsUI.t("packShort")});
            if (person.online && person.server) actions += b("copy", "content_copy", RxFriendsUI.t("copyServer"));
            const mine = RxFriends.myServer();
            if (person.online && mine && person.server !== mine) actions += b("invite", "send", RxFriendsUI.t("invite").replace("{0}", mine));
            actions += b("chat", "chat", MESSAGES.chat?.open || "Написать");
            actions += b("send", "forward_to_inbox", RxFriendsUI.t("send"));
            actions += b("remove", "person_remove", RxFriendsUI.t("remove"));
        } else if (kind === "incoming") {
            status = esc(RxFriendsUI.t("wantsToBeFriends"));
            actions = b("accept", "check", RxFriendsUI.t("accept"), {primary: true, label: RxFriendsUI.t("accept")}) + b("decline", "close", RxFriendsUI.t("decline"));
        } else {
            state = "offline";
            status = esc(RxFriendsUI.t("requestSent"));
            actions = b("cancel", "close", RxFriendsUI.t("cancelRequest"));
        }
        return `<div class="fx-friend ${state}" data-friend-id="${esc(person.id)}" data-friend-kind="${kind}">
            <div class="fx-avatar"><img alt="" loading="lazy" src="${esc(RxFriendsUI.avatar(person, 46))}"/>${kind === "friend" ? "<i></i>" : ""}</div>
            <div class="fx-info">
                <div class="fx-name"><span>${esc(person.nick)}</span>${RxFriendsUI.groupBadge(person.group)}</div>
                <div class="fr-status" title="${kind === "friend" ? esc(RxFriendsUI.statusText(person)) : ""}">${status}</div>
            </div>
            <div class="fx-actions">${actions}</div>
        </div>`;
    };

    static shareRow = (item) => {
        const esc = RxFriendsUI.escape;
        const what = RxFriendsUI.t(item.kind === "pack" ? "sharePackFrom" : "shareModFrom").replace("{0}", item.nick);
        return `<div class="fx-friend" data-share-id="${esc(item.id)}">
            <div class="fx-avatar"><img alt="" loading="lazy" src="${esc(RxFriendsUI.head(item.nick, 46))}"/></div>
            <div class="fx-info">
                <div class="fx-name"><span>${esc(item.title || RxFriendsUI.t(item.kind === "pack" ? "packFallback" : "modFallback"))}</span></div>
                <div class="fr-status"><span class="material-symbols-outlined">${item.kind === "pack" ? "inventory_2" : "extension"}</span> ${esc(what)} · ${esc(RxFriendsUI.ago(item.at))}</div>
            </div>
            <div class="fx-actions">
                <button class="with-label" data-share-action="open" title="${esc(RxFriendsUI.t(item.kind === "pack" ? "shareOpen" : "shareInstall"))}"><span class="material-symbols-outlined">${item.kind === "pack" ? "visibility" : "download"}</span><span>${esc(RxFriendsUI.t(item.kind === "pack" ? "shareOpen" : "shareInstall"))}</span></button>
                <button class="transparent icon" data-share-action="drop" title="${esc(RxFriendsUI.t("shareDrop"))}"><span class="material-symbols-outlined">close</span></button>
            </div>
        </div>`;
    };

    // Открыть присланное: сборка — превью «Играть вместе» (там видно, что внутри, и есть «Установить»), мод — установка в текущую версию
    static openShare = async (id) => {
        const item = RxFriends.shares().find(share => share.id === id);
        if (!item) return;
        if (item.kind === "pack") {
            await RxModals.switchModal("together");
            const $modal = RxTogetherUI.$modal();
            $modal.find("[data-join-code]").val(item.code);
            // Не открылось (нет сети) — присланное остаётся в списке, можно попробовать ещё раз
            if (!await RxTogetherUI.check(item.code)) return;
            setTimeout(() => RxUtils.scrollWithin($modal.find("[data-join-preview]")[0]), 200);
            RxFriends.dropShare(id);
            return;
        }
        const context = RxModsManager.getContext();
        if (!context || !RxModrinthCatalog.target()?.loader) return RxToasts.create(MESSAGES.mods.catalogNoLoader, "info");
        const confirmed = await RxDialog.confirm({
            icon: "extension", title: RxFriendsUI.t("shareModTitle").replace("{0}", item.title || RxFriendsUI.t("modFallback")),
            text: RxFriendsUI.t("shareModText").replace("{0}", item.nick).replace("{1}", context.displayName),
            confirmText: RxFriendsUI.t("shareInstall")
        });
        if (!confirmed) return;
        RxFriends.dropShare(id);
        await RxModrinthCatalog.install(item.project);
    };

    // Отправить другу: свою сборку (как код «Играть вместе») или мод с Modrinth из текущей версии
    static send = async (friend) => {
        const kind = await RxDialog.open({
            icon: "forward_to_inbox", title: RxFriendsUI.t("sendTitle").replace("{0}", friend.nick), text: RxFriendsUI.t("sendText"),
            choices: [
                {icon: "inventory_2", title: RxFriendsUI.t("sendPack"), text: RxFriendsUI.t("sendPackText"), value: "pack"},
                {icon: "extension", title: RxFriendsUI.t("sendMod"), text: RxFriendsUI.t("sendModText"), value: "mod"}
            ],
            buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}]
        });
        if (kind?.value === "pack") return RxFriendsUI.sendPack(friend);
        if (kind?.value === "mod") return RxFriendsUI.sendMod(friend);
    };

    static sendPack = async (friend) => {
        const sources = RxInstancesUI.list().map(instance => ({icon: "inventory_2", title: instance.displayName, text: RxFriendsUI.t("instance"), value: `pack-${instance.id}`}));
        (RxVersionsUI.allVersions || []).filter(version => version.installed && RxShare.LOADERS.includes(version.type))
            .forEach(version => sources.push({icon: "deployed_code", title: version.displayName, text: RxFriendsUI.t("version"), value: version.id}));
        if (!sources.length) return RxToasts.create(RxFriendsUI.t("nothingToSend"), "info");
        const picked = await RxDialog.open({icon: "inventory_2", title: RxFriendsUI.t("sendPackTitle").replace("{0}", friend.nick), choices: sources.slice(0, 30),
            buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}]});
        if (!picked?.value) return;
        try {
            const {code} = await RxShare.createCode(picked.value, "", {remember: false});
            const title = sources.find(source => source.value === picked.value)?.title || "";
            await RxFriends.share(friend.id, {kind: "pack", code, title});
            RxToasts.create(RxFriendsUI.t("sent"), "forward_to_inbox", `${title} → ${friend.nick}`, "success");
        } catch (error) {
            RxCollector.writeLog(`Friends: Send pack failed [error=${error?.message || error?.code || error}]`);
            RxToasts.create(error?.code ? RxAccount.errorText(error) : RxTogetherUI.errorText(error), "error", "", "error");
        }
    };

    static sendMod = async (friend) => {
        const context = RxModsManager.getContext();
        if (!context) return RxToasts.create(RxFriendsUI.t("nothingToSend"), "info");
        const installed = await RxModrinthCatalog.loadInstalled(true);
        const names = new Map(RxModsManager.files.map(file => [path.resolve(file.fullPath), file.meta?.name || file.title]));
        const mods = [...installed.entries()].map(([project, item]) => ({icon: "extension", title: names.get(path.resolve(item.file)) || RxModsManager.displayName(path.basename(item.file)),
            text: path.basename(item.file), value: project, version: item.versionId})).sort((a, b) => a.title.localeCompare(b.title));
        if (!mods.length) return RxToasts.create(RxFriendsUI.t("noModrinthMods"), "info");
        const picked = await RxDialog.open({icon: "extension", title: RxFriendsUI.t("sendModTitle").replace("{0}", friend.nick), text: RxFriendsUI.t("sendModHint"),
            choices: mods.slice(0, 60), buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}]});
        if (!picked?.value) return;
        const mod = mods.find(item => item.value === picked.value);
        const sent = await RxFriendsUI.busy($(), () => RxFriends.share(friend.id, {kind: "mod", project: mod.value, version: mod.version || "", title: mod.title}));
        if (sent) RxToasts.create(RxFriendsUI.t("sent"), "forward_to_inbox", `${mod.title} → ${friend.nick}`, "success");
    };

    static section = (title, count) => `<div class="fx-section">${RxFriendsUI.escape(title)}<b>${count}</b></div>`;

    // force === true — раздел вот-вот покажут (событие приходит раньше, чем он становится видимым)
    static render = (force = false) => {
        const $card = RxFriendsUI.$card();
        if (!$card.length) return;
        const paranoid = RxPrivacy.isParanoid();
        const logged = RxAccount.isLoggedIn();
        $card.find("[data-friends-guest]").prop("hidden", logged || paranoid);
        $card.find("[data-friends-paranoid]").prop("hidden", !paranoid);
        $card.find("[data-friends-body]").prop("hidden", !logged || paranoid);
        RxFriendsUI.renderBadge();
        // Синхронизация приходит каждые несколько секунд: раздел закрыт — строки не строим, при открытии нарисуем
        if (force !== true && $card.css("display") === "none") return;

        if (paranoid) return $card.find("[data-friends-sub]").text(RxFriendsUI.t("paranoidShort"));
        if (!logged) return $card.find("[data-friends-sub]").text(RxFriendsUI.t("text"));

        // Профиль и настройки
        const user = RxAccount.user;
        $card.find("[data-friends-me-nick]").text(user.nick);
        $card.find("[data-friends-me-group]").html(RxFriendsUI.groupBadge(user.group) || `<span class="rx-group" data-group="player"><span class="material-symbols-outlined">person</span>${RxFriendsUI.escape(RxFriendsUI.groupName("player"))}</span>`);
        $card.find("[data-friends-me-head]").attr("src", RxFriendsUI.avatar(user, 54));
        $card.find('[data-friends-action="admin"]').prop("hidden", !RxFriendsUI.isStaff(user.group));
        $card.find("[data-friends-password-text]").text(user.hasPassword === false ? RxFriendsUI.t("setPassword") : RxFriendsUI.t("short").password);
        const mode = RxFriends.copyMode();
        $card.find("[data-copy-mode]").each(function () { $(this).toggleClass("active", this.dataset.copyMode === mode); });
        $card.find("[data-friends-copy-pick]").prop("hidden", mode !== "selected");
        $card.find("[data-friends-option]").each(function () {
            const key = this.dataset.friendsOption;
            this.checked = RxConfig.read(key, key === "friendsShowServer") === true;
        });

        const {friends, incoming, outgoing} = RxFriends.state;
        const online = friends.filter(friend => friend.online).length;
        $card.find("[data-friends-sub]").text(RxFriends.loaded
            ? RxFriendsUI.t("onlineCount").replace("{0}", online).replace("{1}", friends.length)
            : RxFriendsUI.t("loading"));
        const error = RxFriends.error;
        $card.find("[data-friends-error]").prop("hidden", !error).text(error ? RxAccount.errorText(error) : "");

        const requests = [
            ...(incoming.length ? [RxFriendsUI.section(RxFriendsUI.t("incoming"), incoming.length)] : []),
            ...incoming.map(item => RxFriendsUI.row(item, "incoming")),
            ...(outgoing.length ? [RxFriendsUI.section(RxFriendsUI.t("outgoing"), outgoing.length)] : []),
            ...outgoing.map(item => RxFriendsUI.row(item, "outgoing"))
        ];
        // Присланное друзьями: сборки и моды
        const shares = RxFriends.shares();
        if (shares.length) {
            requests.push(RxFriendsUI.section(RxFriendsUI.t("sharesTitle"), shares.length));
            shares.forEach(item => requests.push(RxFriendsUI.shareRow(item)));
        }
        RxFriendsUI.put($card.find("[data-friends-requests]"), requests.join(""));

        // Список по группам: в игре, в лаунчере, не в сети
        const sorted = [...friends].sort((a, b) => RxFriendsUI.rank(a) - RxFriendsUI.rank(b) || a.nick.localeCompare(b.nick));
        const groups = ["playing", "launcher", "offline"].map(state => [state, sorted.filter(friend => RxFriendsUI.stateOf(friend) === state)]);
        const titles = {playing: RxFriendsUI.t("sectionPlaying"), launcher: RxFriendsUI.t("sectionLauncher"), offline: RxFriendsUI.t("sectionOffline")};
        RxFriendsUI.put($card.find("[data-friends-list]"), sorted.length
            ? groups.filter(([, list]) => list.length).map(([state, list]) => RxFriendsUI.section(titles[state], list.length) + list.map(friend => RxFriendsUI.row(friend, "friend")).join("")).join("")
            : (RxFriends.loaded ? `<div class="fx-empty"><span class="material-symbols-outlined">group_add</span><b>${RxFriendsUI.escape(RxFriendsUI.t("emptyTitle"))}</b><span>${RxFriendsUI.escape(RxFriendsUI.t("empty"))}</span></div>` : ""));
        if (typeof RxChat !== "undefined") RxChat.decorate();
    };

    // Ничего не изменилось — не перерисовываем: аватарки не мигают, наведённая кнопка не пропадает под курсором
    static put = ($element, html) => {
        if (!$element.length || $element[0].rxHtml === html) return;
        $element.html(html);
        $element[0].rxHtml = html;
    };

    // Значок на вкладке меню: заявки в друзья (красный) или сколько друзей в игре (зелёный)
    static renderBadge = () => {
        const $badge = $("[data-friends-badge]");
        if (!RxFriends.enabled()) return $badge.prop("hidden", true);
        const requests = RxFriends.state.incoming.length;
        const playing = RxFriends.state.friends.filter(friend => friend.online).length;
        const value = requests || playing;
        $badge.prop("hidden", !value).text(value > 9 ? "9+" : value).toggleClass("online", !requests && Boolean(playing));
    };

    // ---------- действия ----------
    static busy = async ($element, action) => {
        $element.prop("disabled", true);
        try {
            return await action();
        } catch (error) {
            RxToasts.create(RxAccount.errorText(error), "error", "", "error");
            return null;
        } finally {
            $element.prop("disabled", false);
        }
    };

    static addFriend = async () => {
        const $card = RxFriendsUI.$card();
        const $input = $card.find("[data-friends-nick]");
        const nick = String($input.val() || "").trim();
        if (!RxAccount.NICK_REGEX.test(nick)) return RxToasts.create(MESSAGES.friends.errors.badNick, "warning");
        const result = await RxFriendsUI.busy($card.find(".fx-add button"), () => RxFriends.request(nick));
        if (!result) return;
        $input.val("");
        // Ник так, как он записан у игрока (поиск без учёта регистра)
        const shown = [...RxFriends.state.friends, ...RxFriends.state.outgoing].find(item => item.nick.toLowerCase() === nick.toLowerCase())?.nick || nick;
        RxToasts.create(result.accepted ? RxFriendsUI.t("accepted") : RxFriendsUI.t("requestSent"), result.accepted ? "handshake" : "send", shown, "success");
    };

    static friendAction = async ($button, id, action) => {
        const person = [...RxFriends.state.friends, ...RxFriends.state.incoming, ...RxFriends.state.outgoing].find(item => item.id === id);
        if (!person) return;
        if (action === "accept") return RxFriendsUI.busy($button, () => RxFriends.accept(id));
        if (action === "decline") return RxFriendsUI.busy($button, () => RxFriends.decline(id));
        if (action === "cancel") return RxFriendsUI.busy($button, () => RxFriends.remove(id));
        if (action === "copy") {
            require("electron").clipboard.writeText(person.server);
            return RxToasts.create(RxFriendsUI.t("serverCopied"), "content_copy", person.server, "success");
        }
        if (action === "join") return RxFriendsUI.join(person);
        if (action === "chat") return RxChat.open(person.id);
        if (action === "send") return RxFriendsUI.send(person);
        if (action === "invite") {
            const sent = await RxFriendsUI.busy($button, () => RxFriends.invite(id));
            if (sent) RxToasts.create(RxFriendsUI.t("inviteSent"), "send", person.nick, "success");
            return;
        }
        if (action === "pack") return RxFriendsUI.copyPack($button, person);
        if (action === "remove") {
            const confirmed = await RxDialog.confirm({icon: "person_remove", title: RxFriendsUI.t("removeTitle").replace("{0}", person.nick),
                text: RxFriendsUI.t("removeText"), confirmText: RxFriendsUI.t("remove"), danger: true});
            if (confirmed) return RxFriendsUI.busy($button, () => RxFriends.remove(id));
        }
    };

    // Сборка друга → «Играть вместе» с превью: видно, что внутри, и кнопки «Установить»
    static copyPack = async ($button, friend) => {
        const code = await RxFriendsUI.busy($button, () => RxFriends.copyPack(friend.id));
        if (!code) return;
        await RxModals.switchModal("together");
        const $modal = RxTogetherUI.$modal();
        $modal.find("[data-join-code]").val(code);
        if (await RxTogetherUI.check(code)) {
            setTimeout(() => RxUtils.scrollWithin($modal.find("[data-join-preview]")[0]), 200);
            RxToasts.create(RxFriendsUI.t("packReady"), "file_copy", friend.nick, "success");
        }
    };

    static setCopyMode = async (mode) => {
        try {
            if (mode === "selected") return await RxFriendsUI.pickCopyFriends();
            await RxFriends.saveCopySettings(mode);
            RxToasts.create(RxFriendsUI.t("copySaved"), "file_copy", RxFriendsUI.t("copyModes")[mode], "success");
        } catch (error) {
            RxToasts.create(RxAccount.errorText(error), "error", "", "error");
        }
        RxFriendsUI.render();
    };

    // «Выбранные друзья»: галочки по списку друзей
    static pickCopyFriends = async () => {
        const settings = await RxFriends.copySettings();
        if (!settings.friends.length) {
            RxToasts.create(RxFriendsUI.t("empty"), "group", "", "warning");
            return RxFriendsUI.render();
        }
        const allowed = new Set(settings.copyMode === "selected" ? settings.allowed : []);
        const result = await RxDialog.open({
            icon: "file_copy", title: RxFriendsUI.t("copyPickTitle"), text: RxFriendsUI.t("copyPickText"),
            checks: settings.friends.map(friend => ({id: friend.id, icon: "person", title: friend.nick, checked: allowed.has(friend.id)})),
            buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}, {id: "ok", text: MESSAGES.accounts.save, primary: true}]
        });
        if (result.button === "ok") {
            const chosen = Object.entries(result.checks).filter(([, on]) => on).map(([id]) => id);
            await RxFriends.saveCopySettings("selected", chosen);
            RxToasts.create(RxFriendsUI.t("copySaved"), "file_copy", RxFriendsUI.t("copySelectedCount").replace("{0}", chosen.length), "success");
        }
        RxFriendsUI.render();
    };

    // Зайти к другу на сервер своей выбранной версией (версию друга показываем, чтобы было видно, совпадает ли)
    static join = async (friend) => {
        const active = RxVersionsManager.getActiveVersion();
        const mine = (RxVersionsUI.allVersions || []).find(version => version.id === active)?.displayName || active || "—";
        const theirs = [RxFriendsUI.LOADERS[friend.loader] || "", friend.version].filter(Boolean).join(" ") || "—";
        const confirmed = await RxDialog.confirm({
            icon: "login", title: RxFriendsUI.t("joinTitle").replace("{0}", friend.nick),
            text: RxFriendsUI.t("joinText").replace("{0}", friend.server),
            items: [
                {icon: "person", title: RxFriendsUI.t("friendVersion"), text: theirs},
                {icon: "deployed_code", title: RxFriendsUI.t("yourVersion"), text: mine}
            ],
            confirmText: RxFriendsUI.t("joinPlay")
        });
        if (!confirmed) return;
        await RxFriendsUI.play(friend.server);
    };

    static play = async (server) => {
        selectedServerFromList = server;
        await RxModals.switchModal("content");
        RxFlyout.startSelectedVersion();
    };

    // Друг позвал на свой сервер: в игре — только уведомление, иначе окно «Играть»
    static showInvite = async (invite) => {
        if (RxFriends.game) return RxToasts.create(RxFriendsUI.t("inviteToast").replace("{0}", invite.nick), "send", invite.server, "info");
        RxNotify.send("friends", RxFriendsUI.t("inviteToast").replace("{0}", invite.nick), invite.server);
        const active = RxVersionsManager.getActiveVersion();
        const mine = (RxVersionsUI.allVersions || []).find(version => version.id === active)?.displayName || active || "—";
        const theirs = [RxFriendsUI.LOADERS[invite.loader] || "", invite.version].filter(Boolean).join(" ") || "—";
        const confirmed = await RxDialog.confirm({
            icon: "send", title: RxFriendsUI.t("inviteTitle").replace("{0}", invite.nick),
            text: RxFriendsUI.t("inviteText").replace("{0}", invite.server),
            items: [
                {icon: "person", title: RxFriendsUI.t("friendVersion"), text: theirs},
                {icon: "deployed_code", title: RxFriendsUI.t("yourVersion"), text: mine}
            ],
            confirmText: RxFriendsUI.t("joinPlay")
        });
        if (confirmed && !RxFriends.game) await RxFriendsUI.play(invite.server);
    };

    // ---------- профиль ----------
    static profileAction = async (action) => {
        if (action === "admin") return RxAdminUI.open();
        if (action === "profile") return RxProfiles.open({id: RxAccount.user?.id});
        if (action === "backups") return RxBackups.open();
        if (action === "rename") return RxFriendsUI.rename();
        if (action === "site") return openExternal(`${SITE_URL}/account/`);
        if (action === "password" || action === "delete") return RxFriendsUI.openAccount(action);
        if (action === "logout") {
            await RxAccount.logout();
            RxToasts.create(RxFriendsUI.t("loggedOut"), "logout");
        }
    };

    static rename = async () => {
        const nick = await RxDialog.prompt({icon: "edit", title: RxFriendsUI.t("rename"), text: RxFriendsUI.t("renameText"),
            value: RxAccount.user.nick, placeholder: RxFriendsUI.t("account").nick, confirmText: MESSAGES.accounts.save});
        if (nick === null || nick === RxAccount.user.nick) return;
        if (!RxAccount.NICK_REGEX.test(nick)) return RxToasts.create(MESSAGES.friends.errors.badNick, "warning");
        try {
            await RxAccount.rename(nick);
            RxToasts.create(RxFriendsUI.t("renamed"), "edit", nick, "success");
            RxFriends.sync();
        } catch (error) {
            RxToasts.create(RxAccount.errorText(error), "error", "", "error");
        }
    };

    static openRegister = () => RxFriendsUI.openAccount("register");

    // ---------- вход через Discord ----------
    static loginDiscord = async () => {
        const $modal = RxFriendsUI.$account();
        const $button = $modal.find("[data-account-discord]");
        if ($button.hasClass("waiting")) {
            RxAccount.cancelDiscord();
            return RxFriendsUI.discordWaiting(false);
        }
        RxFriendsUI.accountError("");
        RxFriendsUI.discordWaiting(true);
        try {
            const user = await RxAccount.loginDiscord();
            if (!user) return;
            RxToasts.create(RxFriendsUI.t("loggedIn"), "login", user.nick, "success");
            await RxModals.hideModal("rxAccount");
        } catch (error) {
            RxFriendsUI.accountError(RxAccount.errorText(error));
        } finally {
            RxFriendsUI.discordWaiting(false);
        }
    };

    static discordWaiting = (waiting) => {
        const $button = RxFriendsUI.$account().find("[data-account-discord]").toggleClass("waiting", waiting);
        $button.find("[data-discord-text]").text(waiting ? RxFriendsUI.t("account").discordWaiting : RxFriendsUI.t("account").discord);
    };

    // ---------- окно аккаунта: вход, пароль, удаление ----------
    static MODES = {
        login: {icon: "login", submitIcon: "arrow_forward"},
        register: {icon: "person_add", submitIcon: "arrow_forward"},
        password: {icon: "key", submitIcon: "check"},
        delete: {icon: "delete_forever", submitIcon: "delete_forever"}
    };

    static setMode = (mode) => {
        const $modal = RxFriendsUI.$account();
        const texts = RxFriendsUI.t("account")[mode];
        // Аккаунт из Discord без пароля: пароль задаётся без старого, удаление подтверждается ником
        const noPassword = mode !== "login" && RxAccount.user?.hasPassword === false;
        $modal.attr("data-mode", mode);
        $modal.find("[data-account-title]").text(noPassword && mode === "password" ? RxFriendsUI.t("setPassword") : texts.title);
        $modal.find("[data-account-hint]").text(noPassword ? RxFriendsUI.t("account")[`${mode}NoPassword`] : texts.hint);
        $modal.find("[data-account-submit]").text(texts.submit);
        $modal.find("[data-account-icon]").text(RxFriendsUI.MODES[mode].icon);
        $modal.find("[data-account-submit-icon]").text(RxFriendsUI.MODES[mode].submitIcon).removeClass("spin");
        $modal.find("[data-account-discord-wrap]").prop("hidden", mode !== "login");
        $modal.find("[data-account-foot]").prop("hidden", true);
        // Вход и регистрация — две вкладки одного окна
        $modal.find("[data-account-tabs]").prop("hidden", mode !== "login" && mode !== "register")
            .find("button").each(function () { this.classList.toggle("on", this.dataset.accountTab === mode); });
        $modal.find('[data-field="repeat"]').attr("placeholder", mode === "register" ? RxFriendsUI.t("account").repeatPassword : RxFriendsUI.t("account").repeat)
            .closest(".rxa-field").find(".rxa-label").text(mode === "register" ? RxFriendsUI.t("account").repeatPassword : RxFriendsUI.t("account").repeat);
        $modal.find("[data-modes]").each(function () {
            const current = this.querySelector('[data-field="password"]') && noPassword && mode === "password";
            this.hidden = !this.dataset.modes.split(" ").includes(mode) || Boolean(current);
        });
        $modal.find("input").val("").attr("type", function () { return this.dataset.field === "nick" || (noPassword && mode === "delete") ? "text" : "password"; });
        $modal.find('[data-field="password"]').attr("placeholder", noPassword && mode === "delete" ? RxFriendsUI.t("account").nick : RxFriendsUI.t("account").passwordField);
        $modal.find("[data-account-eye]").removeClass("on").find(".material-symbols-outlined").text("visibility");
        RxFriendsUI.accountError("");
        $modal.find(".rxa-submit").prop("disabled", false);
    };

    static accountError = (text) => {
        const $error = RxFriendsUI.$account().find("[data-account-error]");
        $error.prop("hidden", !text).find("[data-account-error-text]").text(text || "");
        // Перезапуск анимации «встряски» при повторной ошибке
        if (text) { $error[0].style.animation = "none"; void $error[0].offsetWidth; $error[0].style.animation = ""; }
    };

    static openAccount = async (mode) => {
        RxFriendsUI.setMode(mode);
        if (mode === "login") {
            const $wrap = RxFriendsUI.$account().find("[data-account-discord-wrap]").prop("hidden", true);
            RxAccount.discordEnabled().then(on => $wrap.prop("hidden", !on || RxFriendsUI.$account().attr("data-mode") !== "login"));
        }
        await RxModals.showModal("rxAccount");
        setTimeout(() => RxFriendsUI.$account().find("[data-modes]:not([hidden]) input").first().trigger("focus"), 60);
    };

    static submitAccount = async () => {
        const $modal = RxFriendsUI.$account();
        const mode = $modal.attr("data-mode");
        const field = name => String($modal.find(`[data-field="${name}"]`).val() || "");
        const errors = MESSAGES.friends.errors;
        const nick = field("nick").trim();
        const password = field("password");
        const fresh = field("newPassword");
        const noPassword = mode === "password" && RxAccount.user?.hasPassword === false;

        if ((mode === "login" || mode === "register") && !RxAccount.NICK_REGEX.test(nick)) return RxFriendsUI.accountError(errors.badNick);
        if (mode === "register" && (password.length < 6 || password.length > 128)) return RxFriendsUI.accountError(errors.badPassword);
        if (mode === "register" && password !== field("repeat")) return RxFriendsUI.accountError(errors.passwordsDiffer);
        if (!password && !noPassword) return RxFriendsUI.accountError(errors.badPassword);
        if (mode === "password" && (fresh.length < 6 || fresh.length > 128)) return RxFriendsUI.accountError(errors.badPassword);
        if (mode === "password" && fresh !== field("repeat")) return RxFriendsUI.accountError(errors.passwordsDiffer);

        RxFriendsUI.accountError("");
        const $submit = $modal.find(".rxa-submit").prop("disabled", true);
        const $icon = $modal.find("[data-account-submit-icon]").text("progress_activity").addClass("spin");
        try {
            if (mode === "login") {
                const user = await RxAccount.login(nick, password);
                RxToasts.create(RxFriendsUI.t("loggedIn"), "login", user.nick, "success");
            } else if (mode === "register") {
                const user = await RxAccount.register(nick, password);
                RxToasts.create(RxFriendsUI.t("registered"), "person_add", user.nick, "success");
            } else if (mode === "password") {
                await RxAccount.changePassword(password, fresh);
                RxAccount.setUser({...RxAccount.user, hasPassword: true});
                RxToasts.create(RxFriendsUI.t("passwordChanged"), "key", "", "success");
            } else if (mode === "delete") {
                await RxAccount.deleteAccount(password);
                RxToasts.create(RxFriendsUI.t("deleted"), "delete_forever");
            }
            $modal.find("input").val("");
            await RxModals.hideModal("rxAccount");
        } catch (error) {
            RxFriendsUI.accountError(RxAccount.errorText(error));
        } finally {
            $submit.prop("disabled", false);
            $icon.text(RxFriendsUI.MODES[mode].submitIcon).removeClass("spin");
        }
    };

    static init = () => {
        const $card = RxFriendsUI.$card();
        if (!$card.length) return;
        const $account = RxFriendsUI.$account();

        document.addEventListener("rxFriendsChanged", RxFriendsUI.render);
        document.addEventListener("rxAccountChanged", RxFriendsUI.render);
        $(document).on("showModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal !== "friends") return;
            RxFriendsUI.render(true);
            RxFriends.sync();
            if (!RxAccount.isLoggedIn()) RxAccount.discordEnabled().then(on => $card.find("[data-discord-only]").prop("hidden", !on));
        });

        $card.on("click", '[data-friends-action="register"]', () => RxFriendsUI.openRegister());
        $card.on("click", '[data-friends-action="login"]', () => RxFriendsUI.openAccount("login"));
        $card.on("click", '[data-friends-action="discord"]', async () => {
            await RxFriendsUI.openAccount("login");
            RxFriendsUI.loginDiscord();
        });
        $card.on("click", '[data-friends-action]', function () {
            const action = this.dataset.friendsAction;
            if (["admin", "rename", "password", "site", "logout", "delete"].includes(action)) RxFriendsUI.profileAction(action);
        });
        $card.on("submit", "[data-friends-add]", (event) => { event.preventDefault(); RxFriendsUI.addFriend(); });
        $card.on("click", "[data-friend-action]", function () {
            RxFriendsUI.friendAction($(this), $(this).closest("[data-friend-id]").attr("data-friend-id"), $(this).attr("data-friend-action"));
        });
        $card.on("click", "[data-share-action]", function () {
            const id = $(this).closest("[data-share-id]").attr("data-share-id");
            if (this.dataset.shareAction === "open") RxFriendsUI.openShare(id);
            else RxFriends.dropShare(id);
        });
        $card.on("click", "[data-copy-mode]", function () { RxFriendsUI.setCopyMode(this.dataset.copyMode); });
        $card.on("click", "[data-friends-copy-pick]", () => RxFriendsUI.pickCopyFriends().catch(error => RxToasts.create(RxAccount.errorText(error), "error", "", "error")));
        $card.on("change", "[data-friends-option]", function () {
            RxConfig.write(this.dataset.friendsOption, this.checked);
            RxFriends.sync();
        });

        $account.on("submit", "[data-account-form]", (event) => { event.preventDefault(); RxFriendsUI.submitAccount(); });
        $account.on("click", "[data-account-register]", () => RxFriendsUI.openRegister());
        $account.on("click", "[data-account-tab]", function () {
            const nick = RxFriendsUI.$account().find('[data-field="nick"]').val();
            RxFriendsUI.setMode(this.dataset.accountTab);
            RxFriendsUI.$account().find('[data-field="nick"]').val(nick).trigger("focus");
        });
        $account.on("click", "[data-account-discord]", () => RxFriendsUI.loginDiscord());
        $(document).on("hideModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal !== "rxAccount") return;
            RxAccount.cancelDiscord();
            RxFriendsUI.discordWaiting(false);
        });
        $account.on("click", "[data-account-eye]", function () {
            const $input = $(this).siblings("input");
            const show = $input.attr("type") === "password";
            $input.attr("type", show ? "text" : "password");
            $(this).toggleClass("on", show).find(".material-symbols-outlined").text(show ? "visibility_off" : "visibility");
        });
        RxFriendsUI.render();
    };
}

$(RxFriendsUI.init);
