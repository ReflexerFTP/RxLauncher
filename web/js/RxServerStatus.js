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

// Каталог серверов с сайта (rxlauncher.xyz/api/servers): тот же список, что на странице «Серверы» сайта.
// Онлайн там проверяет сам сайт, поэтому лаунчер не стучится ни в один из этих серверов
class RxServerCatalog {
    static CATEGORIES = ["anarchy", "grief", "boxpvp", "survival", "minigames", "other"];
    static items = [];
    static loading = null;
    static failed = false;

    static file = () => path.join(USERDATA_PATH, "servers-catalog.json");

    static text = (value, limit) => String(typeof value === "string" ? value : "").replace(/§./g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").slice(0, limit);
    static count = (value) => Number.isFinite(Number(value)) && Number(value) >= 0 ? Math.floor(Number(value)) : 0;

    static status = (raw) => {
        if (!raw || typeof raw.online !== "boolean") return {online: null};
        const icon = typeof raw.favicon === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]{20,90000}$/.test(raw.favicon) ? raw.favicon : "";
        const motd = RxServerCatalog.text(raw.motd, 400).split("\n").map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 2).join("\n");
        return {online: raw.online, players: RxServerCatalog.count(raw.players?.online), max: RxServerCatalog.count(raw.players?.max), version: RxServerCatalog.text(raw.version, 60).trim(), motd, icon};
    };

    static normalize = (raw) => {
        const seen = new Set(), result = [];
        for (const item of (Array.isArray(raw?.servers) ? raw.servers : []).slice(0, 200)) {
            try {
                const {name, ip} = RxMinecraftServers.normalizeServer({name: item?.name, ip: item?.address});
                const key = RxMinecraftServers.addressKey(ip);
                if (seen.has(key)) continue;
                seen.add(key);
                result.push({name: name.slice(0, 48), ip, category: RxServerCatalog.CATEGORIES.includes(item.category) ? item.category : "other",
                    version: RxServerCatalog.text(item.version, 24).trim(), text: RxServerCatalog.text(item.text, 200).trim(), featured: item.featured === true, status: RxServerCatalog.status(item.status)});
            } catch (_) {}
        }
        return result;
    };

    // Без сети показываем прошлый список: адреса те же, а вчерашний онлайн был бы неправдой
    static restore = async () => {
        if (RxServerCatalog.items.length) return;
        try {
            const items = RxServerCatalog.normalize(JSON.parse(await fsPromises.readFile(RxServerCatalog.file(), "utf8")));
            if (!RxServerCatalog.items.length) RxServerCatalog.items = items.map(item => ({...item, status: {online: null, icon: item.status.icon || ""}}));
        } catch (_) {}
    };

    static load = () => RxServerCatalog.loading ||= (async () => {
        try {
            const data = await RxHttp.json(`${SITE_URL}/api/servers`, {timeout: 15000, maxBytes: 4 * 1024 * 1024});
            const items = RxServerCatalog.normalize(data);
            if (!items.length) throw new Error("empty");
            RxServerCatalog.items = items;
            RxServerCatalog.failed = false;
            fsPromises.writeFile(RxServerCatalog.file(), JSON.stringify(data)).catch(() => {});
        } catch (error) {
            RxServerCatalog.failed = true;
            RxCollector.writeLog(`Servers: catalog failed [error=${error?.message || error}]`);
        } finally {
            RxServerCatalog.loading = null;
        }
        return RxServerCatalog.items;
    })();
}

// Страница «Серверы»: каталог с сайта, сохранённые в лаунчере и те, что уже есть в списке самой игры
class RxServersUI {
    static servers = [];
    static view = {tab: "all", query: "", sort: "most"};
    static REFRESH = 60 * 1000;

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

    // Всё вместе: сначала свои, которых нет в каталоге, затем каталог
    static all = () => {
        const own = new Map(RxServersUI.collect().map(server => [RxMinecraftServers.addressKey(server.ip), server]));
        const catalog = RxServerCatalog.items.map(item => {
            const key = RxMinecraftServers.addressKey(item.ip), mine = own.get(key);
            own.delete(key);
            return {...item, icon: item.status.icon || mine?.icon || "", saved: Boolean(mine?.saved), inGame: Boolean(mine?.inGame), catalog: true};
        });
        return [...own.values(), ...catalog];
    };

    static statusOf = (server) => server.catalog ? server.status : RxServerStatus.cached(server.ip);
    static online = (server) => { const status = RxServersUI.statusOf(server); return status?.online ? Number(status.players) || 0 : -1; };
    static isMine = (server) => server.saved || server.inGame;

    static visible = (servers = RxServersUI.servers, {tab, query, sort} = RxServersUI.view) => {
        const words = query.toLowerCase().trim();
        return servers
            .filter(server => tab === "all" || (tab === "mine" ? RxServersUI.isMine(server) : server.catalog && server.category === tab))
            .filter(server => !words || `${server.name} ${server.ip}`.toLowerCase().includes(words))
            .map((server, index) => ({server, index}))
            .sort((a, b) => Number(Boolean(a.server.catalog)) - Number(Boolean(b.server.catalog))
                || Number(Boolean(b.server.featured)) - Number(Boolean(a.server.featured))
                || (sort === "name" ? a.server.name.localeCompare(b.server.name)
                    : (RxServersUI.online(b.server) - RxServersUI.online(a.server)) * (sort === "least" ? -1 : 1)) || a.index - b.index)
            .map(({server}) => server);
    };

    static number = (value) => RxUtils.intl("NumberFormat", RxPatchNotes.locale(), {}).format(Number(value) || 0);

    // Онлайн каталога — с сайта; для своих серверов метку заполняет RxServerStatus (он же меряет пинг)
    static state = (server) => {
        const esc = RxServerStatus.esc, t = RxServerStatus.t;
        if (!server.catalog) return `<div class="srv-state own" data-server-status="${esc(server.ip)}">${RxServerStatus.html(RxServersUI.statusOf(server))}</div>`;
        const {online, players, max} = server.status;
        if (online === null) return `<div class="srv-state"><b><i class="srv-dot wait"></i>…</b></div>`;
        if (!online) return `<div class="srv-state"><b><i class="srv-dot off"></i>—</b><small>${esc(t("offline"))}</small></div>`;
        return `<div class="srv-state"><b><i class="srv-dot"></i>${esc(RxServersUI.number(players))}</b><small>${esc(t("of", {n: RxServersUI.number(max)}))}</small></div>`;
    };

    static card = (server) => {
        const esc = RxServerStatus.esc, t = RxServerStatus.t;
        const status = RxServersUI.statusOf(server);
        const icon = status?.icon || server.icon;
        const motd = server.catalog ? status?.motd : RxServerCatalog.text(status?.motd, 300).trim();
        const tags = [server.catalog ? `<span class="main">${esc(MESSAGES.servers.cats?.[server.category] || server.category)}</span>` : `<span class="main">${esc(t(server.saved ? "tagMine" : "tagGame"))}</span>`];
        if (server.version) tags.push(`<span>${esc(t("version", {n: server.version}))}</span>`);
        if (status?.version) tags.push(`<span>${esc(status.version)}</span>`);
        const round = (action, symbol, title, cls = "") => `<button type="button" class="srv-round ${cls}" data-srv-act="${action}" title="${esc(title)}" aria-label="${esc(title)}"><span class="material-symbols-outlined">${symbol}</span></button>`;
        return `<article class="srv-card${server.featured ? " featured" : ""}" data-srv="${esc(server.ip)}">
            <div class="srv-top">
                <div class="srv-icon">${icon ? `<img src="${esc(icon)}" alt=""/>` : `<span class="material-symbols-outlined">dns</span>`}</div>
                <div class="srv-copy"><b>${esc(server.name)}</b><small>${esc(server.ip)}</small></div>
                ${RxServersUI.state(server)}
            </div>
            <div class="srv-motd${motd ? "" : " none"}">${esc(motd || server.text || t("noMotd"))}</div>
            <div class="srv-tags">${server.featured ? `<span class="star">${esc(t("featured"))}</span>` : ""}${tags.join("")}</div>
            <div class="srv-btns">
                <button type="button" class="srv-play" data-srv-act="play"><span class="material-symbols-outlined">play_arrow</span><span>${esc(t("play"))}</span></button>
                <button type="button" class="srv-copyip" data-srv-act="copy"><span class="material-symbols-outlined">content_copy</span><span>${esc(t("copyIp"))}</span></button>
                ${server.saved && !server.catalog ? round("remove", "delete", t("remove")) : round(server.saved ? "unsave" : "save", "star", t(server.saved ? "unstar" : "star"), server.saved ? "on" : "")}
            </div>
        </article>`;
    };

    static renderTabs = () => {
        const used = new Set(RxServersUI.servers.filter(server => server.catalog).map(server => server.category));
        const tabs = ["all", "mine", ...RxServerCatalog.CATEGORIES.filter(name => used.has(name))];
        if (!tabs.includes(RxServersUI.view.tab)) RxServersUI.view.tab = "all";
        const label = (tab) => tab === "all" || tab === "mine" ? RxServerStatus.t(tab) : MESSAGES.servers.cats?.[tab] || tab;
        $("#modal-servers [data-srv-tabs]").html(tabs.map(tab => `<button type="button" class="srv-chip${tab === RxServersUI.view.tab ? " active" : ""}" data-srv-tab="${tab}">${RxServerStatus.esc(label(tab))}</button>`).join(""));
    };

    static renderList = () => {
        const $modal = $("#modal-servers"), list = RxServersUI.visible(), {tab, query} = RxServersUI.view;
        const waiting = !list.length && !query && tab !== "mine" && !RxServerCatalog.items.length && Boolean(RxServerCatalog.loading);
        $modal.find("[data-srv-list]").html(waiting ? `<div class="srv-card wait"></div>`.repeat(6) : list.map(RxServersUI.card).join(""));
        const kind = query ? "notFound" : tab === "mine" ? "empty" : "failed";
        $modal.find("[data-srv-empty]").prop("hidden", waiting || list.length > 0)
            .find("h2").text(RxServerStatus.t(`${kind}Title`)).end().find("p").text(RxServerStatus.t(`${kind}Text`));
    };

    static render = () => {
        const $modal = $("#modal-servers");
        RxServersUI.servers = RxServersUI.all();
        RxServersUI.renderTabs();
        RxServersUI.renderList();
        const catalog = RxServerCatalog.items, players = catalog.reduce((sum, item) => sum + (item.status.online ? item.status.players : 0), 0);
        $modal.find("[data-srv-count]").text([catalog.length ? RxServerStatus.t("inCatalog", {n: RxServersUI.number(catalog.length)}) : "", players ? RxServerStatus.t("playersNow", {n: RxServersUI.number(players)}) : ""].filter(Boolean).join(" · "));
        $modal.find("[data-srv-note]").prop("hidden", RxConfig.read("serverPrivacyMode", false) !== true);
    };

    static refresh = async (force = false) => {
        const $button = $('#modal-servers [data-srv-act="refresh"]').addClass("spinning");
        await RxServerCatalog.restore();
        const loading = RxServerCatalog.load();
        RxServersUI.render();
        await Promise.all([loading.then(RxServersUI.render), RxServerStatus.watch(document.getElementById("modal-servers"), force).catch(() => {})]);
        $button.removeClass("spinning");
    };

    static add = async () => {
        const value = await RxDialog.prompt({icon: "dns", title: RxServerStatus.t("add"), text: RxServerStatus.t("addText"), placeholder: "mc.example.com"});
        if (!value) return;
        try {
            if (!RxMinecraftServers.add({ip: String(value).trim()})) return RxToasts.create(RxServerStatus.t("title"), "dns", RxServerStatus.t("already"));
            RxServersUI.view = {...RxServersUI.view, tab: "mine", query: ""};
            $("#modal-servers [data-srv-query]").val("");
            RxServersUI.refresh();
        } catch (_) {
            RxToasts.create(RxServerStatus.t("title"), "error", RxServerStatus.t("badAddress"));
        }
    };

    static forget = (server) => {
        const key = RxMinecraftServers.addressKey(server.ip);
        RxConfig.write(RxMinecraftServers.CONFIG_KEY, RxMinecraftServers.getSavedServers().filter(item => RxMinecraftServers.addressKey(item.ip) !== key));
        RxServersUI.render();
    };

    static remove = async (server) => {
        if (!await RxDialog.confirm({icon: "delete", title: RxServerStatus.t("removeTitle"), text: `${server.name}. ${RxServerStatus.t(server.inGame ? "removeInGame" : "removeText")}`, confirmText: RxServerStatus.t("remove"), danger: true})) return;
        RxServersUI.forget(server);
    };

    static action = (name, address) => {
        if (name === "refresh") return RxServersUI.refresh(true);
        if (name === "add") return RxServersUI.add();
        const server = RxServersUI.servers.find(item => item.ip === address);
        if (!server) return;
        if (name === "play") return RxFlyout.quickPlay({server: server.ip});
        if (name === "remove") return RxServersUI.remove(server);
        // Сервер из каталога остаётся на месте, поэтому снять звезду можно без вопросов
        if (name === "unsave") return RxServersUI.forget(server);
        if (name === "save") {
            RxMinecraftServers.add({name: server.name, ip: server.ip});
            RxToasts.create(server.name, "star", RxServerStatus.t("starred"), "success");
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
        $modal.on("click", "[data-srv-tab]", function () {
            RxServersUI.view.tab = this.dataset.srvTab;
            RxServersUI.renderTabs();
            RxServersUI.renderList();
            $modal.find("[data-srv-list]").scrollTop(0);
            RxServerStatus.watch($modal[0]);
        });
        $modal.on("input", "[data-srv-query]", function () { RxServersUI.view.query = String(this.value || ""); RxServersUI.renderList(); });
        $modal.on("change", "[data-srv-sort]", function () { RxServersUI.view.sort = String($(this).val()); RxServersUI.renderList(); });
        // Пришёл ответ своего сервера — перерисовываем только его карточку
        document.addEventListener("rx:server-status", ({detail: {address, data}}) => {
            if (!data?.online || !RxModals.isModalShown("servers")) return;
            const server = RxServersUI.servers.find(item => item.ip === address && !item.catalog);
            if (server) $modal.find("[data-srv]").filter((_, element) => element.dataset.srv === address).replaceWith(RxServersUI.card(server));
        });
        // Пока страница открыта, онлайн обновляется раз в минуту, как на сайте
        setInterval(() => {
            if (document.hidden || RxStarter.isRunning() || !RxModals.isModalShown("servers")) return;
            RxServerCatalog.load().then(RxServersUI.render);
        }, RxServersUI.REFRESH);
    };
}
$(() => { RxServerStatus.init(); RxServersUI.init(); });
