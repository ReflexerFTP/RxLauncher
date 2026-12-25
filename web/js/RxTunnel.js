// RxTunnel: открыть локальный мир Minecraft (Open to LAN) друзьям в 1 клик без Hamachi/Radmin и модов
class RxTunnel {
    static state = {state: "closed", address: "", port: 0, localPort: 0, players: 0, maxPlayers: 3, ttlSec: 7200};
    static lanPort = 0;
    static busy = false;
    static isPlus = false;
    static publishedAddress = "";
    static initialized = false;

    static t = (key, fallback = "") => MESSAGES.tunnel?.[key] || fallback;
    static esc = (value) => RxInstancesUI.escape(value);

    static errorText = (error) => {
        const code = error?.code || error?.message || "";
        return MESSAGES.tunnel?.errors?.[code] || RxAccount.errorText(error);
    };

    static publishToFriends = (address) => {
        if (typeof RxFriends === "undefined" || !RxFriends.game) return;
        if (address) {
            RxTunnel.publishedAddress = address;
            RxFriends.game.server = address;
            RxFriends.sync();
        } else if (RxTunnel.publishedAddress && RxFriends.game.server === RxTunnel.publishedAddress) {
            RxTunnel.publishedAddress = "";
            RxFriends.game.server = "";
            RxFriends.sync();
        }
    };

    static open = async (portOverride = null) => {
        if (RxTunnel.busy) return false;
        if (!RxAccount.isLoggedIn()) {
            RxToasts.create(RxTunnel.t("needAccount", "Войдите в аккаунт RxLauncher"), "person", RxTunnel.t("needAccountHint", ""), "warning");
            if (typeof RxFriendsUI !== "undefined") RxFriendsUI.openAccount("login");
            return false;
        }
        const rawPort = portOverride !== null ? portOverride : ($("#modal-together [data-tunnel-port]").val() || RxTunnel.lanPort);
        const localPort = Number(String(rawPort || "").trim());
        if (!Number.isInteger(localPort) || localPort < 1024 || localPort > 65535) {
            RxToasts.create(RxTunnel.t("badPort", "Укажите порт мира (1024–65535)"), "warning", RxTunnel.t("lanHint", ""), "warning");
            return false;
        }
        RxTunnel.busy = true;
        RxTunnel.render();
        try {
            const ticketData = await RxAccount.call("tunnel/open", {});
            RxTunnel.isPlus = Boolean(ticketData.isPlus);
            const opened = await ipcRenderer.invoke("tunnel-open", {
                host: ticketData.host || "rxlauncher.xyz",
                controlPort: Number(ticketData.controlPort) || 25500,
                localPort,
                ticket: ticketData.ticket
            });
            RxTunnel.state = {
                state: "open",
                address: opened.address,
                port: opened.port,
                localPort: opened.localPort || localPort,
                players: Number(opened.players) || 0,
                maxPlayers: Number(opened.maxPlayers) || Number(ticketData.maxPlayers) || 3,
                ttlSec: Number(opened.ttlSec) || Number(ticketData.ttlSec) || 7200
            };
            RxTunnel.publishToFriends(opened.address);
            if (typeof RxShare !== "undefined" && typeof RxShare.updateHostTunnelAddress === "function") {
                RxShare.updateHostTunnelAddress(opened.address).catch(() => {});
            }
            $("#modal-together [data-share-server]").val(opened.address);
            try { require("electron").clipboard.writeText(opened.address); } catch (_) {}
            RxToasts.create(RxTunnel.t("opened", "Мир открыт для друзей"), "public", opened.address, "success");
            RxCollector.writeLog(`RxTunnel: opened ${opened.address} -> 127.0.0.1:${localPort}`);
            return true;
        } catch (error) {
            RxCollector.writeLog(`RxTunnel: open failed [code=${error?.code || "-"}] [error=${error?.message || error}]`);
            RxToasts.create(RxTunnel.t("openFailed", "Не удалось открыть мир"), "error", RxTunnel.errorText(error), "error");
            return false;
        } finally {
            RxTunnel.busy = false;
            RxTunnel.render();
        }
    };

    static close = async () => {
        if (RxTunnel.busy) return false;
        RxTunnel.busy = true;
        RxTunnel.render();
        try {
            await ipcRenderer.invoke("tunnel-close");
            RxTunnel.state = {state: "closed", address: "", port: 0, localPort: 0, players: 0, maxPlayers: 3, ttlSec: 7200};
            RxTunnel.publishToFriends("");
            RxToasts.create(RxTunnel.t("closed", "Доступ к миру закрыт"), "link_off");
            return true;
        } catch (error) {
            RxCollector.writeLog(`RxTunnel: close failed [error=${error?.message || error}]`);
            return false;
        } finally {
            RxTunnel.busy = false;
            RxTunnel.render();
        }
    };

    static copyAddress = () => {
        if (RxTunnel.state.state !== "open" || !RxTunnel.state.address) return;
        require("electron").clipboard.writeText(RxTunnel.state.address);
        RxToasts.create(RxTunnel.t("addressCopied", "Адрес скопирован"), "content_copy", RxTunnel.state.address, "success");
    };

    static copyLink = () => {
        if (RxTunnel.state.state !== "open" || !RxTunnel.state.address) return;
        const link = `rxlauncher://play/${RxTunnel.state.address}`;
        require("electron").clipboard.writeText(link);
        RxToasts.create(RxTunnel.t("linkCopied", "Ссылка скопирована"), "link", link, "success");
    };

    static inviteFriend = async () => {
        if (RxTunnel.state.state !== "open" || !RxTunnel.state.address) return;
        const online = (typeof RxFriends !== "undefined" ? RxFriends.state.friends || [] : []).filter(f => f.online);
        if (!online.length) {
            RxToasts.create(RxTunnel.t("noOnlineFriends", "Нет друзей в сети"), "group", RxTunnel.t("shareAddressHint", ""), "warning");
            return;
        }
        const friendId = await RxDialog.choose({
            icon: "send",
            title: RxTunnel.t("inviteTitle", "Позвать друга в мир"),
            text: RxTunnel.state.address,
            choices: online.map(f => ({value: f.id, icon: "person", title: f.nick, text: f.status === "playing" ? (f.title || f.version || "") : ""}))
        });
        if (!friendId) return;
        try {
            RxTunnel.publishToFriends(RxTunnel.state.address);
            await RxFriends.invite(friendId);
            const friend = online.find(f => f.id === friendId);
            RxToasts.create(RxTunnel.t("invited", "Приглашение отправлено"), "send", friend?.nick || "", "success");
        } catch (error) {
            RxToasts.create(RxTunnel.t("inviteFailed", "Не удалось отправить приглашение"), "error", RxAccount.errorText(error), "error");
        }
    };

    static onLanPort = (port) => {
        const num = Number(port) || 0;
        if (num < 1024 || num > 65535) return;
        RxTunnel.lanPort = num;
        const $input = $("#modal-together [data-tunnel-port]");
        if ($input.length && !$input.val()) $input.val(String(num));
        RxTunnel.render();
        if (RxTunnel.state.state !== "open") {
            RxToasts.create(
                RxTunnel.t("lanDetected", "Мир открыт по LAN (порт {0})").replace("{0}", num),
                "lan",
                RxTunnel.t("lanDetectedHint", "Можно открыть друзьям без Hamachi и Radmin"),
                {
                    type: "info",
                    duration: 12000,
                    action: {
                        label: RxTunnel.t("openNow", "Открыть друзьям"),
                        onClick: async () => {
                            await RxModals.switchModal("together");
                            $("#modal-together [data-tunnel-port]").val(String(num));
                            RxTunnel.open(num);
                        }
                    }
                }
            );
        }
    };

    // Игра закрылась — её LAN-мира больше нет: старый порт не предлагаем
    static onGameClosed = () => {
        if (!RxTunnel.lanPort) return;
        const $input = $("#modal-together [data-tunnel-port]");
        if (String($input.val() || "") === String(RxTunnel.lanPort)) $input.val("");
        RxTunnel.lanPort = 0;
        RxTunnel.render();
    };

    static onTunnelEvent = (data) => {
        if (!data || typeof data !== "object") return;
        if (data.state === "open") {
            RxTunnel.state = {
                state: "open",
                address: data.address || RxTunnel.state.address,
                port: Number(data.port) || RxTunnel.state.port,
                localPort: Number(data.localPort) || RxTunnel.state.localPort,
                players: Number(data.players) || 0,
                maxPlayers: Number(data.maxPlayers) || RxTunnel.state.maxPlayers || 3,
                ttlSec: Number(data.ttlSec) || RxTunnel.state.ttlSec || 7200
            };
        } else {
            const wasOpen = RxTunnel.state.state === "open";
            RxTunnel.state = {state: "closed", address: "", port: 0, localPort: 0, players: 0, maxPlayers: 3, ttlSec: 7200};
            if (wasOpen) {
                RxTunnel.publishToFriends("");
                if (data.reason && !["user", "stopped", "gameClosed"].includes(data.reason)) {
                    RxToasts.create(RxTunnel.t("disconnected", "Туннель закрылся"), "link_off", RxTunnel.errorText({code: data.reason}), "warning");
                }
            }
        }
        RxTunnel.render();
    };

    static render = () => {
        const $card = $("#modal-together [data-tunnel-card]");
        if (!$card.length) return;
        const open = RxTunnel.state.state === "open";
        const plus = RxTunnel.isPlus || ["plus", "vip", "admin", "owner", "mod"].includes(String(RxAccount?.user?.group || "").toLowerCase());
        $card.toggleClass("is-open", open);
        $card.find("[data-tunnel-status]")
            .toggleClass("live", open)
            .text(open ? RxTunnel.t("statusLive", "В сети") : RxTunnel.t("statusOff", "Выключен"));
        $card.find("[data-tunnel-idle]").prop("hidden", open);
        $card.find("[data-tunnel-live]").prop("hidden", !open);
        const $port = $card.find("[data-tunnel-port]");
        if (!open && RxTunnel.lanPort && !$port.val()) $port.val(String(RxTunnel.lanPort));
        const $detected = $card.find("[data-tunnel-detected]");
        if (RxTunnel.lanPort) {
            $detected.prop("hidden", false).text(RxTunnel.t("portDetectedBadge", "Найден LAN-порт: {0}").replace("{0}", RxTunnel.lanPort));
        } else {
            $detected.prop("hidden", true);
        }
        $card.find('[data-tunnel-action="open"]').prop("disabled", RxTunnel.busy);
        $card.find('[data-tunnel-action="close"]').prop("disabled", RxTunnel.busy);
        if (open) {
            $card.find("[data-tunnel-address]").text(RxTunnel.state.address);
            $card.find("[data-tunnel-players]").text(
                RxTunnel.t("playersCount", "Игроков: {0} / {1}")
                    .replace("{0}", RxTunnel.state.players)
                    .replace("{1}", RxTunnel.state.maxPlayers)
            );
            const hours = Math.max(1, Math.round((RxTunnel.state.ttlSec || 7200) / 3600));
            $card.find("[data-tunnel-ttl]").text(RxTunnel.t("ttlHours", "Лимит сессии: {0} ч").replace("{0}", hours));
        }
        $card.find("[data-tunnel-plus-hint]").prop("hidden", plus);
    };

    static init = async () => {
        if (RxTunnel.initialized) return;
        RxTunnel.initialized = true;
        const $modal = $("#modal-together");
        if ($modal.length) {
            $modal.on("click", '[data-tunnel-action="open"]', () => RxTunnel.open());
            $modal.on("click", '[data-tunnel-action="close"]', () => RxTunnel.close());
            $modal.on("click", '[data-tunnel-action="copy"]', () => RxTunnel.copyAddress());
            $modal.on("click", '[data-tunnel-action="copy-link"]', () => RxTunnel.copyLink());
            $modal.on("click", '[data-tunnel-action="invite"]', () => RxTunnel.inviteFriend());
            $modal.on("click", '[data-tunnel-action="plus"]', () => {
                const nick = RxAccount?.user?.nick ? `?nick=${encodeURIComponent(RxAccount.user.nick)}` : "";
                openExternal(`${SITE_URL}/plus/${nick}`);
            });
            $(document).on("showModalEvent", (event) => {
                if (event.originalEvent?.detail?.modal === "together") RxTunnel.render();
            });
        }
        document.addEventListener("rxAccountChanged", RxTunnel.render);
        if (typeof ipcRenderer !== "undefined") {
            ipcRenderer.on("lan-port", (_event, data) => RxTunnel.onLanPort(data?.port));
            ipcRenderer.on("tunnel", (_event, data) => RxTunnel.onTunnelEvent(data));
            try {
                const [lanPort, status] = await Promise.all([
                    ipcRenderer.invoke("lan-port").catch(() => null),
                    ipcRenderer.invoke("tunnel-status").catch(() => null)
                ]);
                if (lanPort) RxTunnel.lanPort = Number(lanPort) || 0;
                if (status && status.state === "open") RxTunnel.onTunnelEvent(status);
                else RxTunnel.render();
            } catch (_) {
                RxTunnel.render();
            }
        }
    };
}

if (typeof $ === "function") $(RxTunnel.init);
