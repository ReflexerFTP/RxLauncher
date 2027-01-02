// Игра с другом по одной ссылке: ссылка открывает мир хозяина, у друга лаунчер сам ставит ту же версию и моды и заходит в мир.
// По этой же ссылке приходят новые игроки: за них и хозяин, и друг получают дни «Игрок+» (считает сервер)
class RxJoin {
    static CODES_KEY = "joinCodes"; // ID версии → {code, owner}: вторая ссылка на ту же сборку обновляет первую
    static INVITED_KEY = "invitedBy";
    static SEEN_KEY = "referralSeen";
    static NEW_FOR = 7 * 86400e3;
    static LINK_RE = /^join\/(RXS-[A-Z0-9]{6,10})(?:\/([A-Za-z0-9_]{3,16}))?$/i;
    static INVITE_RE = /^invite\/([A-Za-z0-9_]{3,16})$/;
    static busy = false;
    static info = null;      // ответ referral/me
    static checkedFor = "";  // для какого аккаунта уже спрашивали

    static t = (key, ...values) => values.reduce((text, value, index) => text.replaceAll(`{${index}}`, value), MESSAGES.join?.[key] || "");

    static errorText = (error) => MESSAGES.join?.errors?.[error?.code] || (error?.code ? RxTunnel.errorText(error) : RxTogetherUI.errorText(error));

    // ---------- ссылка ----------
    static link = (code = "", nick = RxAccount.user?.nick || "") =>
        `${SITE_URL}/j/?${[code && `c=${code}`, nick && `by=${encodeURIComponent(nick)}`].filter(Boolean).join("&")}`;

    // Во что играют сейчас; игра закрыта — выбранная версия
    static source = () => RxStarter.runningList().filter(starter => starter.sourceId).at(-1)?.sourceId || RxVersionsManager.getActiveVersion();

    static ownCode = (versionId) => {
        const parsed = RxVersionsManager.parseVersionID(versionId);
        const sync = parsed.type === "pack" ? RxPacks.getModpackManifest(parsed.name)?.syncPack : null;
        if (sync?.role === "host" && sync.code) return sync.code;
        const saved = (RxConfig.read(RxJoin.CODES_KEY, {}) || {})[versionId];
        return saved?.owner === RxAccount.user?.id ? saved.code : "";
    };

    static publish = async (versionId, address) => {
        const own = RxJoin.ownCode(versionId);
        const run = (code) => RxShare.publishLivePack(versionId, address, {existingCode: code, link: true});
        let result;
        try {
            result = await run(own);
        } catch (error) {
            if (!own || !["notOwner", "badCode", "notFound"].includes(error?.code)) throw error;
            result = await run(""); // код удалили или он остался от другого аккаунта
        }
        RxConfig.write(RxJoin.CODES_KEY, {...(RxConfig.read(RxJoin.CODES_KEY, {}) || {}), [versionId]: {code: result.code, owner: RxAccount.user.id}});
        return result;
    };

    // Одна кнопка: открыть мир, собрать ссылку и положить её в буфер обмена
    static share = async (port = null) => {
        if (RxJoin.busy) return false;
        if (!RxAccount.isLoggedIn()) {
            RxToasts.create(RxTunnel.t("needAccount"), "person", RxTunnel.t("needAccountHint"), "warning");
            RxFriendsUI.openAccount("login");
            return false;
        }
        const versionId = RxJoin.source();
        if (!versionId || versionId === "none") {
            RxToasts.create(RxTogetherUI.t("noSource"), "warning");
            return false;
        }
        RxJoin.busy = true;
        RxJoin.renderBusy();
        try {
            if (RxTunnel.state.state !== "open" && !await RxTunnel.open(port, {quiet: true})) return false;
            const address = RxTunnel.state.address;
            const result = await RxJoin.publish(versionId, address);
            require("electron").clipboard.writeText(RxJoin.link(result.code));
            const unknown = result.unknown.length;
            RxToasts.create(RxJoin.t("linkReady"), unknown ? "warning" : "link", unknown ? RxJoin.t("linkUnknown", unknown) : RxJoin.t("linkReadyText"),
                {type: unknown ? "warning" : "success", duration: unknown ? 12000 : 6000});
            return true;
        } catch (error) {
            RxCollector.writeLog(`Join: Link failed [code=${error?.code || "-"}] [error=${error?.message || error}]`);
            RxToasts.create(RxJoin.t("linkFailed"), "error", RxJoin.errorText(error), "error");
            return false;
        } finally {
            RxJoin.busy = false;
            RxJoin.renderBusy();
        }
    };

    static renderBusy = () => $('#modal-together [data-tunnel-action="share"]').prop("disabled", RxJoin.busy)
        .find(".material-symbols-outlined").text(RxJoin.busy ? "progress_activity" : "link").toggleClass("spin", RxJoin.busy);

    // ---------- друг открыл ссылку ----------
    static handleLink = async (rest) => {
        const join = rest.match(RxJoin.LINK_RE), invite = rest.match(RxJoin.INVITE_RE);
        if (!join && !invite) return false;
        const counted = RxJoin.rememberInviter(join ? join[2] || "" : invite[1]);
        // Первый запуск: сначала знакомство с лаунчером, приглашение откроется сразу после него
        while (["rx5-onboarding", "rx5-touring"].some(name => document.body.classList.contains(name))) await new Promise(resolve => setTimeout(resolve, 700));
        if (join) return RxJoin.accept(join[1].toUpperCase(), join[2] || "");
        if (RxAccount.isLoggedIn()) {
            if (!counted) RxToasts.create(RxJoin.t("alreadyPlayer"), "waving_hand", RxJoin.t("alreadyPlayerText"));
            return true;
        }
        await RxFriendsUI.openAccount("register");
        return true;
    };

    static instanceOf = (code) => RxPacks.getPacksList().find(id => {
        try { return RxPacks.getModpackManifest(id)?.syncPack?.code === code; } catch (_) { return false; }
    }) || "";

    // Мир друга отвечает? Проверка выключена в настройках — считаем, что открыт
    static isOpen = async (address) => {
        if (!address) return false;
        if (!RxShare.isTunnel(address)) return true;
        return (await RxServerStatus.get(address, true))?.online !== false;
    };

    static askNick = async () => {
        if (Object.keys(RxAccountsManager.getAccounts()).length) return true;
        let value = RxAccount.user?.nick || "";
        for (;;) {
            value = await RxDialog.prompt({icon: "badge", title: RxJoin.t("nickTitle"), text: RxJoin.t("nickText"), placeholder: "Steve", value, confirmText: RxJoin.t("next")});
            if (value === null) return false;
            if (!/^[A-Za-z0-9_]{3,16}$/.test(value)) {
                RxToasts.create(MESSAGES.home.nickInvalid, "badge", "", "warning");
                continue;
            }
            RxAccount.useProfile(value);
            RxAccountsUI.reloadAccountSelect();
            return true;
        }
    };

    static accept = async (code, by = "") => {
        if (RxJoin.busy) return false;
        RxJoin.busy = true;
        try {
            const data = await RxShare.fetchLivePack(code);
            const open = await RxJoin.isOpen(data.sv);
            const ready = RxJoin.instanceOf(data.syncCode);
            const files = data.m.length + data.r.length + data.s.length;
            const confirmed = await RxDialog.confirm({
                icon: "sports_esports", title: RxJoin.t("playTitle", data.by || by || RxTogetherUI.t("fromFriend")), text: data.n,
                items: [
                    {icon: "deployed_code", title: `${RxTogetherUI.loaderLabel(data.l)} ${data.g}`, text: files ? RxJoin.t("files", files) : RxJoin.t("noFiles")},
                    open ? {icon: "public", level: "ok", title: RxJoin.t("worldOpen"), text: data.sv}
                        : {icon: "public_off", level: "warn", title: RxJoin.t("worldClosed"), text: RxJoin.t("worldClosedText")}
                ],
                confirmText: RxJoin.t(open ? (ready ? "enter" : "installEnter") : (ready ? "play" : "installPlay"))
            });
            if (!confirmed || !await RxJoin.askNick()) return false;
            await RxModals.switchModal("content");
            let id = ready;
            if (!id) {
                RxToasts.create(RxJoin.t("installing"), "download", data.n);
                id = (await RxShare.installLivePack(data)).id;
            }
            return await RxFlyout.quickPlay({versionId: `pack-${id}`, server: open ? data.sv : ""});
        } catch (error) {
            RxCollector.writeLog(`Join: Link not opened [code=${code}] [error=${error?.stack || error}]`);
            RxToasts.create(RxJoin.t("openFailed"), "error", error?.message === "badCode" ? RxJoin.t("gone") : RxJoin.errorText(error), "error");
            return false;
        } finally {
            RxJoin.busy = false;
        }
    };

    // ---------- «Игрок+» за друзей ----------
    // Кто позвал: пригодится, когда новый игрок создаст аккаунт. Давним игрокам приглашение не засчитывается
    static rememberInviter = (nick) => {
        const user = RxAccount.isLoggedIn() ? RxAccount.user : null;
        if (!RxAccount.NICK_REGEX.test(nick) || (user && (user.nick.toLowerCase() === nick.toLowerCase() || !RxJoin.isNew(user)))) return false;
        RxConfig.write(RxJoin.INVITED_KEY, {nick, at: Date.now()});
        if (user) RxJoin.claim();
        return true;
    };

    static isNew = (user) => Date.now() - Number(user?.created || 0) < RxJoin.NEW_FOR;

    static claim = async () => {
        const invited = RxConfig.read(RxJoin.INVITED_KEY, null);
        if (!invited?.nick || !RxAccount.isLoggedIn()) return false;
        const forget = () => RxConfig.write(RxJoin.INVITED_KEY, null);
        if (!RxJoin.isNew(RxAccount.user) || Date.now() - Number(invited.at || 0) > 30 * 86400e3) return forget(), false;
        try {
            const info = await RxAccount.call("referral/claim", {by: invited.nick});
            forget();
            RxJoin.apply(info);
            if (info.invitedBy && !info.invitedBy.done) {
                RxToasts.create(RxJoin.t("claimed", info.invitedBy.nick), "redeem", RxJoin.t("claimedText", RxJoin.hours(info.rules.needSeconds), info.rules.friendDays), {type: "success", duration: 9000});
            }
            return true;
        } catch (error) {
            // Сервер отказал насовсем — больше не спрашиваем; нет связи — попробуем в следующий раз
            if (/^(referral|notFound$|badNick$)/.test(error?.code || "")) forget();
            RxCollector.writeLog(`Join: Invitation not counted [code=${error?.code || error}]`);
            return false;
        }
    };

    static hours = (seconds) => String(Math.round(seconds / 360) / 10);

    static refresh = async () => {
        if (!RxAccount.isLoggedIn() || RxPrivacy.isParanoid()) {
            RxJoin.info = null;
            return RxJoin.render();
        }
        try {
            RxJoin.apply(await RxAccount.call("referral/me"));
        } catch (_) {} // старый сервер или нет связи — карточки просто нет
    };

    static apply = (info) => {
        if (!info?.rules) return;
        RxJoin.info = info;
        const id = RxAccount.user.id, seen = RxConfig.read(RxJoin.SEEN_KEY, null);
        const now = {id, rewarded: Number(info.rewarded) || 0, done: info.invitedBy?.done === true};
        if (seen?.id === id) {
            const friends = now.rewarded - Number(seen.rewarded || 0);
            if (friends > 0) RxToasts.create(RxJoin.t("rewardTitle", friends * info.rules.inviterDays), "redeem", RxJoin.t("rewardText"), {type: "success", duration: 12000});
            if (now.done && !seen.done) RxToasts.create(RxJoin.t("rewardTitle", info.rules.friendDays), "redeem", RxJoin.t("rewardFriendText", info.invitedBy.nick), {type: "success", duration: 12000});
        }
        if (JSON.stringify(seen) !== JSON.stringify(now)) RxConfig.write(RxJoin.SEEN_KEY, now);
        if (info.group && info.group !== RxAccount.user.group) RxAccount.setUser({...RxAccount.user, group: info.group});
        RxJoin.render();
    };

    static render = () => {
        const $card = $("#modal-friends [data-invite-card]");
        const info = RxJoin.info;
        $card.prop("hidden", !info);
        if (!info || !$card.length) return;
        const esc = RxDialog.escape, {rules} = info;
        $card.find("[data-invite-text]").text(RxJoin.t("cardText", RxJoin.hours(rules.needSeconds), rules.inviterDays, rules.friendDays));
        const minutes = (seconds) => Math.max(1, Math.ceil((rules.needSeconds - seconds) / 60));
        const rows = [];
        if (info.invitedBy && !info.invitedBy.done) rows.push(["redeem", RxJoin.t("mineLeft", minutes(info.invitedBy.seconds), rules.friendDays)]);
        (info.waiting || []).forEach(item => rows.push(["hourglass_top", item.queued ? RxJoin.t("queued", item.nick) : RxJoin.t("waiting", item.nick, minutes(item.seconds))]));
        if (info.rewarded) rows.push(["check_circle", RxJoin.t("rewarded", info.rewarded, info.rewarded * rules.inviterDays)]);
        if (info.plusUntil > Date.now()) rows.push(["star", RxJoin.t("until", new Intl.DateTimeFormat(RxPatchNotes.locale(), {day: "numeric", month: "long"}).format(new Date(info.plusUntil)))]);
        $card.find("[data-invite-rows]").html(rows.map(([icon, text]) => `<li><span class="material-symbols-outlined">${icon}</span><span>${esc(text)}</span></li>`).join("")).prop("hidden", !rows.length);
    };

    static copyInvite = () => {
        require("electron").clipboard.writeText(RxJoin.link());
        RxToasts.create(RxJoin.t("inviteCopied"), "link", RxJoin.t("inviteCopiedText"), "success");
    };

    static onAccount = async () => {
        const id = RxAccount.isLoggedIn() ? RxAccount.user.id : "";
        if (id === RxJoin.checkedFor) return;
        RxJoin.checkedFor = id;
        RxJoin.info = null;
        RxJoin.render();
        if (!id) return;
        await RxJoin.claim();
        await RxJoin.refresh();
    };

    static init = () => {
        $("#modal-friends").on("click", "[data-invite-copy]", RxJoin.copyInvite);
        $("#modal-together").on("click", '[data-tunnel-action="share"]', () => RxJoin.share());
        document.addEventListener("rxAccountChanged", RxJoin.onAccount);
        $(document).on("showModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal === "friends") RxJoin.refresh();
        });
        RxJoin.onAccount();
    };
}

$(RxJoin.init);
