// Онлайн серверов: сколько игроков, пинг, версия. Спрашивает сам сервер — тем же запросом, что и список серверов в игре.
// Приватный режим серверов отключает проверки целиком (настройка «Приватный режим серверов»)
class RxServerStatus {
    static FRESH = 60 * 1000;
    static PARALLEL = 4;
    static cache = new Map(); // адрес → {at, data}
    static pending = new Map(); // адрес → Promise
    static queue = [];
    static active = 0;

    static t = (key, vars = {}) => Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), MESSAGES.servers?.[key] || key);
    static esc = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);
    static allowed = () => RxConfig.read("serverPrivacyMode", false) !== true && navigator.onLine !== false;

    // Не больше четырёх проверок разом: пачка соединений заметна на слабом канале
    static slot = async (action) => {
        if (RxServerStatus.active >= RxServerStatus.PARALLEL) await new Promise(resolve => RxServerStatus.queue.push(resolve));
        RxServerStatus.active++;
        try { return await action(); } finally {
            RxServerStatus.active--;
            RxServerStatus.queue.shift()?.();
        }
    };

    static cached = (address) => RxServerStatus.cache.get(address)?.data || null;

    // {online, players, max, ping, version, motd, icon} или null — проверка отключена либо не удалась
    static get = (address, force = false) => {
        if (!RxServerStatus.allowed()) return Promise.resolve(null);
        const saved = RxServerStatus.cache.get(address);
        if (!force && saved && Date.now() - saved.at < RxServerStatus.FRESH) return Promise.resolve(saved.data);
        if (RxServerStatus.pending.has(address)) return RxServerStatus.pending.get(address);
        const request = RxServerStatus.slot(() => ipcRenderer.invoke("server-status", address)).then(data => {
            if (!data || typeof data.online !== "boolean") return null;
            RxServerStatus.cache.set(address, {at: Date.now(), data});
            return data;
        }).catch(() => null).finally(() => RxServerStatus.pending.delete(address));
        RxServerStatus.pending.set(address, request);
        return request;
    };

    static quality = (ping) => (ping < 80 ? "good" : ping < 180 ? "mid" : "bad");

    // Содержимое метки рядом с сервером
    static html = (data) => {
        if (!data) return "";
        if (!data.online) return `<i class="srv-dot off"></i><span>${RxServerStatus.esc(RxServerStatus.t("offline"))}</span>`;
        const players = Number.isFinite(data.players) ? `${data.players}${Number.isFinite(data.max) ? `/${data.max}` : ""}` : RxServerStatus.t("online");
        const ping = Number.isFinite(data.ping) ? `<small class="${RxServerStatus.quality(data.ping)}">${RxServerStatus.esc(RxServerStatus.t("ms", {n: data.ping}))}</small>` : "";
        return `<i class="srv-dot"></i><span>${RxServerStatus.esc(players)}</span>${ping}`;
    };

    static paint = (address, data) => {
        document.querySelectorAll("[data-server-status]").forEach(element => {
            if (element.dataset.serverStatus !== address) return;
            element.innerHTML = RxServerStatus.html(data);
            element.classList.toggle("ready", Boolean(data));
        });
        document.dispatchEvent(new CustomEvent("rx:server-status", {detail: {address, data}}));
    };

    // Заполнить все метки внутри блока: сразу из памяти, затем свежим ответом
    static watch = (root, force = false) => {
        const addresses = new Set([...(root?.querySelectorAll?.("[data-server-status]") || [])].map(element => element.dataset.serverStatus));
        return Promise.all([...addresses].map(async address => {
            const known = RxServerStatus.cached(address);
            if (known) RxServerStatus.paint(address, known);
            const data = await RxServerStatus.get(address, force);
            if (data) RxServerStatus.paint(address, data);
        }));
    };

    // Раз в минуту — только то, что сейчас на экране, и не во время игры
    static tick = () => {
        if (document.hidden || RxStarter.isRunning()) return;
        const page = document.getElementById(`modal-${RxModals.currentModalName()}`);
        if (page) RxServerStatus.watch(page);
    };

    static init = () => {
        setInterval(RxServerStatus.tick, RxServerStatus.FRESH + 5000);
        $(document).on("showModalEvent", (event) => {
            if (["content", "together"].includes(event.originalEvent?.detail?.modal)) setTimeout(RxServerStatus.tick, 400);
        });
    };
}

// Страница «Серверы»: сохранённые в лаунчере и те, что уже есть в списке самой игры
class RxServersUI {
    static servers = [];

    // Список игры (servers.dat) активной версии: названия, адреса, значки
    static gameServers = () => {
        const result = [];
        const dirs = new Set([RxMinecraftServers.resolveCurrentGameDirectory(), GAME_DATA].map(dir => path.resolve(dir)));
        for (const dir of dirs) {
            try {
                const file = path.join(dir, "servers.dat");
                if (!fs.existsSync(file) || fs.statSync(file).size > 4 * 1024 * 1024) continue;
                const list = RxMinecraftServers.getServersList(RxMinecraftServers.parseDocument(fs.readFileSync(file)));
                for (let index = 0; index < Math.min(list.count(), 100); index++) {
                    const tag = list.selectAt(index);
                    try {
                        const server = RxMinecraftServers.normalizeServer({ip: String(tag.select("ip")?.getValue?.() || ""), name: String(tag.select("name")?.getValue?.() || "")});
                        const icon = String(tag.select("icon")?.getValue?.() || "");
                        result.push({...server, icon: /^[A-Za-z0-9+/=]{20,90000}$/.test(icon) ? `data:image/png;base64,${icon}` : ""});
                    } catch (_) {}
                }
            } catch (error) {
                RxCollector.writeLog(`RxServers: servers.dat skipped [error=${error?.message || error}]`);
            }
        }
        return result;
    };

    static collect = () => {
        const found = new Map();
        RxMinecraftServers.getSavedServers().forEach(server => found.set(RxMinecraftServers.addressKey(server.ip), {...server, icon: "", saved: true, inGame: false}));
        RxServersUI.gameServers().forEach(server => {
            const key = RxMinecraftServers.addressKey(server.ip);
            const known = found.get(key);
            if (known) Object.assign(known, {inGame: true, icon: known.icon || server.icon});
            else found.set(key, {...server, saved: false, inGame: true});
        });
        return [...found.values()];
    };

    static row = (server) => {
        const esc = RxServerStatus.esc;
        const known = RxServerStatus.cached(server.ip);
        const icon = known?.icon || server.icon;
        return `<div class="srv-row" data-srv="${esc(server.ip)}">
            <div class="srv-icon">${icon ? `<img src="${esc(icon)}" alt=""/>` : `<span class="material-symbols-outlined">dns</span>`}</div>
            <div class="srv-copy"><b>${esc(server.name)}</b><small data-srv-line>${esc(RxServersUI.line(server, known))}</small></div>
            <div class="srv-state" data-server-status="${esc(server.ip)}">${RxServerStatus.html(known)}</div>
            <button type="button" class="srv-round" data-srv-act="copy" title="${esc(RxServerStatus.t("copy"))}"><span class="material-symbols-outlined">content_copy</span></button>
            ${server.saved ? `<button type="button" class="srv-round" data-srv-act="remove" title="${esc(RxServerStatus.t("remove"))}"><span class="material-symbols-outlined">delete</span></button>`
            : `<button type="button" class="srv-round" data-srv-act="save" title="${esc(RxServerStatus.t("save"))}"><span class="material-symbols-outlined">bookmark_add</span></button>`}
            <button type="button" class="srv-play" data-srv-act="play"><span class="material-symbols-outlined">play_arrow</span><span>${esc(RxServerStatus.t("play"))}</span></button>
        </div>`;
    };

    static line = (server, data) => [server.name === server.ip ? "" : server.ip, data?.version, data?.motd].filter(Boolean).join(" · ") || server.ip;

    static render = () => {
        const $modal = $("#modal-servers");
        RxServersUI.servers = RxServersUI.collect();
        $modal.find("[data-srv-list]").html(RxServersUI.servers.map(RxServersUI.row).join(""));
        $modal.find("[data-srv-empty]").prop("hidden", RxServersUI.servers.length > 0);
        $modal.find("[data-srv-count]").text(RxServersUI.servers.length || "");
        const privacy = RxConfig.read("serverPrivacyMode", false) === true;
        $modal.find("[data-srv-note]").prop("hidden", !privacy);
        $modal.find('[data-srv-act="refresh"]').prop("disabled", privacy || !RxServersUI.servers.length);
    };

    static refresh = async (force = false) => {
        const $button = $('#modal-servers [data-srv-act="refresh"]').addClass("spinning");
        await RxServerStatus.watch(document.getElementById("modal-servers"), force).catch(() => {});
        $button.removeClass("spinning");
    };

    static add = async () => {
        const value = await RxDialog.prompt({icon: "dns", title: RxServerStatus.t("add"), text: RxServerStatus.t("addText"), placeholder: "mc.example.com"});
        if (!value) return;
        try {
            if (!RxMinecraftServers.add({ip: String(value).trim()})) return RxToasts.create(RxServerStatus.t("title"), "dns", RxServerStatus.t("already"));
            RxServersUI.render();
            RxServersUI.refresh();
        } catch (_) {
            RxToasts.create(RxServerStatus.t("title"), "error", RxServerStatus.t("badAddress"));
        }
    };

    static remove = async (server) => {
        if (!await RxDialog.confirm({icon: "delete", title: RxServerStatus.t("removeTitle"), text: `${server.name}. ${RxServerStatus.t(server.inGame ? "removeInGame" : "removeText")}`, confirmText: RxServerStatus.t("remove"), danger: true})) return;
        const key = RxMinecraftServers.addressKey(server.ip);
        RxConfig.write(RxMinecraftServers.CONFIG_KEY, RxMinecraftServers.getSavedServers().filter(item => RxMinecraftServers.addressKey(item.ip) !== key));
        RxServersUI.render();
    };

    static action = (name, address) => {
        const server = RxServersUI.servers.find(item => item.ip === address);
        if (name === "refresh") return RxServersUI.refresh(true);
        if (name === "add") return RxServersUI.add();
        if (!server) return;
        if (name === "play") return RxFlyout.quickPlay({server: server.ip});
        if (name === "remove") return RxServersUI.remove(server);
        if (name === "save") {
            RxMinecraftServers.add({name: server.name, ip: server.ip});
            return RxServersUI.render();
        }
        if (name === "copy") {
            require("electron").clipboard.writeText(server.ip);
            RxToasts.create(RxServerStatus.t("copied"), "content_copy", server.ip, "success");
        }
    };

    static init = () => {
        const $modal = $("#modal-servers");
        $(document).on("showModalEvent", (event) => {
            if (event.originalEvent?.detail?.modal !== "servers") return;
            RxServersUI.render();
            RxServersUI.refresh();
        });
        $modal.on("click", "[data-srv-act]", function () { RxServersUI.action($(this).attr("data-srv-act"), $(this).closest("[data-srv]").attr("data-srv")); });
        // Пришёл ответ — обновляем значок и подпись, не перерисовывая строку
        document.addEventListener("rx:server-status", ({detail: {address, data}}) => {
            if (!data?.online || !RxModals.isModalShown("servers")) return;
            const server = RxServersUI.servers.find(item => item.ip === address);
            const $row = $modal.find("[data-srv]").filter((_, element) => element.dataset.srv === address);
            if (!server || !$row.length) return;
            $row.find("[data-srv-line]").text(RxServersUI.line(server, data));
            if (data.icon) $row.find(".srv-icon").empty().append($("<img alt=''/>").attr("src", data.icon));
        });
    };
}
$(() => { RxServerStatus.init(); RxServersUI.init(); });
