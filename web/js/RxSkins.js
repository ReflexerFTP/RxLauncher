// Скины прямо в лаунчере: 3D-модель, свой файл или скин по нику, коллекция и «Надеть».
// Аккаунт Microsoft — скин загружается в Mojang и виден всем. Остальные профили — скин лежит на этом ПК
// (<данные лаунчера>/skins), в игре его показывает агент rxcapes.jar; другим игрокам с RxLauncher — через rxlauncher.xyz
class RxSkins {
    static NICK = /^[A-Za-z0-9_]{1,16}$/;
    static MAX_BYTES = 256 * 1024;
    static MAX_ITEMS = 60;
    static library = {items: [], worn: {}};
    static current = null; // {id, name, model, canvas}
    static view = null;
    static busy = false;

    static t = (key, vars = {}) => Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), MESSAGES.skins?.[key] || key);
    static esc = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);
    static dir = () => path.join(USERDATA_PATH, "skins");
    static file = (id) => path.join(RxSkins.dir(), `${id}.png`);
    static libraryFile = () => path.join(RxSkins.dir(), "library.json");

    // ---------- коллекция ----------
    static load = () => {
        let data = null;
        try { data = JSON.parse(fs.readFileSync(RxSkins.libraryFile(), "utf8")); } catch (_) {}
        const items = (Array.isArray(data?.items) ? data.items : []).filter(item => /^[0-9a-f]{40}$/.test(item?.id) && fs.existsSync(RxSkins.file(item.id)))
            .map(item => ({id: item.id, name: String(item.name || "").slice(0, 40), model: item.model === "slim" ? "slim" : "classic", added: Number(item.added) || 0}));
        const known = new Set(items.map(item => item.id));
        const worn = Object.fromEntries(Object.entries(data?.worn && typeof data.worn === "object" ? data.worn : {})
            .filter(([nick, id]) => RxSkins.NICK.test(nick) && known.has(id)));
        RxSkins.library = {items, worn};
        return RxSkins.library;
    };

    static store = () => {
        fs.mkdirSync(RxSkins.dir(), {recursive: true});
        fs.writeFileSync(RxSkins.libraryFile(), JSON.stringify(RxSkins.library, null, 2));
    };

    static account = () => RxAccountsManager.getAccount(RxAccountsManager.getActiveAccount());
    static wornId = (account = RxSkins.account()) => RxSkins.library.worn[String(account?.nickname || "").toLowerCase()] || "";

    // Для запуска игры: «slim:<путь в base64url>» или "" — скин не надет либо его уже отдаёт Mojang
    static launchOption = (account) => {
        if (!account || account.type === "microsoft" || !RxSkins.NICK.test(String(account.nickname || ""))) return "";
        const {items} = RxSkins.load();
        const item = items.find(entry => entry.id === RxSkins.wornId(account));
        return item ? `${item.model}:${Buffer.from(RxSkins.file(item.id), "utf8").toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}` : "";
    };

    // ---------- картинка ----------
    static canvas = (width, height) => Object.assign(document.createElement("canvas"), {width, height});

    // Размер из заголовка PNG; null — это не PNG
    static pngSize = (buffer) => {
        if (buffer.length < 33 || !Buffer.from(buffer.subarray(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null;
        return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)};
    };

    static fail = (code) => Object.assign(new Error(code), {code});

    // PNG → развёртка 64×64. Старый скин 64×32 дополняется левыми рукой и ногой, как это делает игра
    static decode = async (buffer) => {
        const size = buffer.length <= RxSkins.MAX_BYTES ? RxSkins.pngSize(buffer) : null;
        if (!size) throw RxSkins.fail("notPng");
        if (size.width !== 64 || ![32, 64].includes(size.height)) throw RxSkins.fail("badSize");
        const image = await createImageBitmap(new Blob([buffer], {type: "image/png"})).catch(() => { throw RxSkins.fail("notPng"); });
        const canvas = RxSkins.canvas(64, 64);
        const context = canvas.getContext("2d", {willReadFrequently: true});
        context.drawImage(image, 0, 0);
        image.close?.();
        if (size.height === 32) RxSkins.upgradeLegacy(context);
        return canvas;
    };

    static upgradeLegacy = (context) => {
        // Непрозрачный слой шляпы в старых скинах — просто фон, а не шапка
        const hat = context.getImageData(32, 0, 32, 16).data;
        let clear = false;
        for (let i = 3; i < hat.length; i += 4) if (hat[i] < 128) { clear = true; break; }
        if (!clear) context.clearRect(32, 0, 32, 16);
        const mirror = (x, y, w, h, dx, dy) => {
            const part = context.getImageData(x, y, w, h);
            const out = context.createImageData(w, h);
            for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
                const from = (row * w + col) * 4, to = (row * w + (w - 1 - col)) * 4;
                for (let k = 0; k < 4; k++) out.data[to + k] = part.data[from + k];
            }
            context.putImageData(out, x + dx, y + dy);
        };
        // Те же куски, что копирует сама игра: нога → (16,48), рука → (32,48)
        [[4, 16, 4, 4, 16, 32], [8, 16, 4, 4, 16, 32], [0, 20, 4, 12, 24, 32], [4, 20, 4, 12, 16, 32], [8, 20, 4, 12, 8, 32], [12, 20, 4, 12, 16, 32],
            [44, 16, 4, 4, -8, 32], [48, 16, 4, 4, -8, 32], [40, 20, 4, 12, 0, 32], [44, 20, 4, 12, -8, 32], [48, 20, 4, 12, -16, 32], [52, 20, 4, 12, -8, 32]
        ].forEach(part => mirror(...part));
    };

    // Тонкие руки: последние столбцы развёртки рук у таких скинов пустые
    static isSlim = (canvas) => {
        const context = canvas.getContext("2d", {willReadFrequently: true});
        return [[50, 16, 2, 4], [54, 20, 2, 12], [42, 48, 2, 4], [46, 52, 2, 12]].every(area => {
            const data = context.getImageData(...area).data;
            for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return false;
            return true;
        });
    };

    static bytes = (canvas) => new Promise((resolve, reject) => canvas.toBlob(async blob => (blob
        ? resolve(Buffer.from(await blob.arrayBuffer())) : reject(RxSkins.fail("notPng"))), "image/png"));

    // Голова со вторым слоем — аватарка профиля в самом лаунчере
    static head = (canvas, size = 64) => {
        const out = RxSkins.canvas(size, size);
        const context = out.getContext("2d");
        context.imageSmoothingEnabled = false;
        context.drawImage(canvas, 8, 8, 8, 8, 0, 0, size, size);
        context.drawImage(canvas, 40, 8, 8, 8, 0, 0, size, size);
        return out;
    };

    // Манекен, пока скина нет: не картинка Mojang, а рисунок кодом
    static mannequin = () => {
        const canvas = RxSkins.canvas(64, 64);
        const context = canvas.getContext("2d", {willReadFrequently: true});
        const fill = (color, ...areas) => { context.fillStyle = color; areas.forEach(area => context.fillRect(...area)); };
        fill("#8e8e99", [0, 0, 32, 16]);
        fill("#5c5c68", [16, 16, 24, 16]);
        fill("#77778a", [40, 16, 16, 16], [32, 48, 16, 16]);
        fill("#43434d", [0, 16, 16, 16], [16, 48, 16, 16]);
        fill("#1d1d22", [10, 12, 1, 2], [13, 12, 1, 2]);
        return canvas;
    };

    // ---------- добавить скин ----------
    static add = async (buffer, name) => {
        const canvas = await RxSkins.decode(buffer);
        const png = await RxSkins.bytes(canvas);
        const id = require("crypto").createHash("sha1").update(png).digest("hex");
        const model = RxSkins.isSlim(canvas) ? "slim" : "classic";
        let item = RxSkins.library.items.find(entry => entry.id === id);
        if (!item) {
            if (RxSkins.library.items.length >= RxSkins.MAX_ITEMS) throw RxSkins.fail("full");
            fs.mkdirSync(RxSkins.dir(), {recursive: true});
            fs.writeFileSync(RxSkins.file(id), png);
            item = {id, name: String(name || "").trim().slice(0, 40) || RxSkins.t("unnamed"), model, added: Date.now()};
            RxSkins.library.items.unshift(item);
            RxSkins.store();
        }
        await RxSkins.select(item.id);
        return item;
    };

    static addFile = async (file) => {
        try {
            if (fs.statSync(file).size > RxSkins.MAX_BYTES) throw RxSkins.fail("notPng");
            await RxSkins.add(Buffer.from(fs.readFileSync(file)), path.basename(file).replace(/\.png$/i, ""));
        } catch (error) {
            RxSkins.toastError(error);
        }
    };

    static pickFile = async () => {
        const result = await ipcRenderer.invoke("open-dialog", {properties: ["openFile"], filters: [{name: "PNG", extensions: ["png"]}]});
        const file = Array.isArray(result) ? result[0] : "";
        if (file) await RxSkins.addFile(file);
    };

    // Скин по нику: Ely.by, Mojang и плащи RxLauncher сводит наш сайт — тот же ответ, что на странице скинов
    static fetchNick = async (nick) => {
        const data = await RxHttp.json(`${SITE_URL}/api/skins?nick=${encodeURIComponent(nick)}`, {timeout: 15000, maxBytes: 1024 * 1024});
        const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(data?.skin || ""));
        if (!match) throw RxSkins.fail("noSkin");
        return {buffer: Buffer.from(match[1], "base64"), model: data.model === "slim" ? "slim" : "classic"};
    };

    static addNick = async (nick) => {
        const name = String(nick || "").trim();
        if (!RxSkins.NICK.test(name)) return RxToasts.create(RxSkins.t("title"), "badge", RxSkins.t("errors.badNick"));
        await RxSkins.work(async () => {
            const {buffer, model} = await RxSkins.fetchNick(name).catch(error => { throw error.code ? error : RxSkins.fail(error.status === 404 ? "noSkin" : "offline"); });
            const item = await RxSkins.add(buffer, name);
            if (item.model !== model) { item.model = model; RxSkins.store(); await RxSkins.select(item.id); }
        });
    };

    // ---------- надеть и снять ----------
    static wear = async () => {
        const account = RxSkins.account();
        const item = RxSkins.library.items.find(entry => entry.id === RxSkins.current?.id);
        if (!item) return;
        if (!account) return RxAccountsUI.open();
        const nick = String(account.nickname || "");
        if (!RxSkins.NICK.test(nick)) return RxToasts.create(RxSkins.t("title"), "badge", RxSkins.t("errors.badNick"));
        await RxSkins.work(async () => {
            const png = Buffer.from(fs.readFileSync(RxSkins.file(item.id)));
            if (account.type === "microsoft") await RxSkins.uploadMojang(account, png, item.model);
            RxSkins.library.worn[nick.toLowerCase()] = item.id;
            RxSkins.store();
            await RxSkins.saveHead(account, RxSkins.current.canvas);
            const shared = account.type !== "microsoft" && await RxSkins.share(png, item.model, nick);
            RxSkins.refreshFaces();
            RxSkins.render();
            RxToasts.create(RxSkins.t("worn"), "checkroom", RxSkins.t(account.type === "microsoft" ? "wornAll" : shared ? "wornShared" : "wornSelf")
                + (RxStarter.isRunning() ? ` ${RxSkins.t("afterRestart")}` : ""), "success");
        });
    };

    static takeOff = async () => {
        const account = RxSkins.account();
        if (!account || !RxSkins.wornId(account)) return;
        await RxSkins.work(async () => {
            if (account.type === "microsoft") await RxSkins.mojang(account, "DELETE", "/minecraft/profile/skins/active");
            delete RxSkins.library.worn[String(account.nickname).toLowerCase()];
            RxSkins.store();
            try { fs.rmSync(RxSkins.headFile(account), {force: true}); } catch (_) {}
            if (account.type !== "microsoft" && RxAccount.isLoggedIn()) await RxAccount.call("skins/delete").catch(() => {});
            RxSkins.refreshFaces();
            RxSkins.render();
            RxToasts.create(RxSkins.t("title"), "checkroom", RxSkins.t("takenOff"));
        });
    };

    static headFile = (account) => path.join(RxSkins.dir(), "heads", `${String(account.uuid || "").toLowerCase()}.png`);
    static saveHead = async (account, canvas) => {
        if (!/^[\w-]{1,64}$/.test(String(account.uuid || ""))) return;
        const png = await RxSkins.bytes(RxSkins.head(canvas));
        fs.mkdirSync(path.dirname(RxSkins.headFile(account)), {recursive: true});
        fs.writeFileSync(RxSkins.headFile(account), png);
    };

    static refreshFaces = () => {
        try { RxAccountsUI.reloadAccountsManager(); } catch (_) {}
        try { RxAccountsUI.reloadAccountSelect(); } catch (_) {}
        try { Rx5.renderProfile?.(); } catch (_) {}
    };

    // Показать скин другим игрокам RxLauncher. Нужен аккаунт RxLauncher; старый сервер маршрута не знает — скин остаётся на этом ПК
    static share = async (png, model, nick) => {
        if (typeof RxAccount === "undefined" || !RxAccount.isLoggedIn()) return false;
        try {
            await RxAccount.call("skins/save", {png: png.toString("base64"), model});
            if (nick.toLowerCase() !== String(RxAccount.user?.nick || "").toLowerCase()) await RxAccount.call("capes/nick", {nick});
            return true;
        } catch (error) {
            RxCollector.writeLog(`RxSkins: Not shared [error=${error?.code || error}]`);
            return false;
        }
    };

    static mojang = async (account, method, route, body = null, headers = {}) => {
        const session = await RxMicrosoft.getAccountForAuth(account.uuid).catch(() => null);
        if (!session?.access_token) throw RxSkins.fail("relogin");
        const response = await RxHttp.request(`${RxMicrosoft.MINECRAFT}${route}`, {method, body, timeout: 20000, maxBytes: 1024 * 1024,
            headers: {"Authorization": `Bearer ${session.access_token}`, ...headers}}).catch(() => { throw RxSkins.fail("offline"); });
        if (response.status === 401) throw RxSkins.fail("relogin");
        if (response.status === 429) throw RxSkins.fail("tooMany");
        if (!response.ok) throw RxSkins.fail("mojang");
    };

    static multipart = (png, model) => {
        const boundary = `----rx${require("crypto").randomBytes(12).toString("hex")}`;
        const body = Buffer.concat([
            Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="variant"\r\n\r\n${model}\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="skin.png"\r\nContent-Type: image/png\r\n\r\n`),
            png, Buffer.from(`\r\n--${boundary}--\r\n`)
        ]);
        return {body, type: `multipart/form-data; boundary=${boundary}`};
    };

    static uploadMojang = (account, png, model) => {
        const {body, type} = RxSkins.multipart(png, model);
        return RxSkins.mojang(account, "POST", "/minecraft/profile/skins", body, {"Content-Type": type});
    };

    // ---------- прочее ----------
    static setModel = async (model) => {
        const item = RxSkins.library.items.find(entry => entry.id === RxSkins.current?.id);
        if (!item || item.model === model) return;
        item.model = model;
        RxSkins.store();
        await RxSkins.select(item.id);
    };

    static download = () => {
        const item = RxSkins.library.items.find(entry => entry.id === RxSkins.current?.id);
        if (!item) return;
        Object.assign(document.createElement("a"), {href: RxSkins.current.canvas.toDataURL("image/png"), download: `${item.name.replace(/[^\p{L}\p{N}_ -]/gu, "").trim() || "skin"}.png`}).click();
    };

    static remove = async (id) => {
        const item = RxSkins.library.items.find(entry => entry.id === id);
        if (!item || !await RxDialog.confirm({icon: "delete", title: RxSkins.t("removeTitle"), text: RxSkins.t("removeText", {name: item.name}), confirmText: RxSkins.t("remove"), danger: true})) return;
        RxSkins.library.items = RxSkins.library.items.filter(entry => entry.id !== id);
        for (const [nick, worn] of Object.entries(RxSkins.library.worn)) if (worn === id) delete RxSkins.library.worn[nick];
        RxSkins.store();
        try { fs.rmSync(RxSkins.file(id), {force: true}); } catch (_) {}
        if (RxSkins.current?.id === id) await RxSkins.showWorn();
        RxSkins.render();
    };

    static toastError = (error) => {
        const known = MESSAGES.skins.errors || {};
        if (!known[error?.code]) RxCollector.writeLog(`RxSkins: ${error?.message || error}`);
        RxToasts.create(RxSkins.t("title"), "error", known[error?.code] || known.unknown);
    };

    // Одно действие за раз: пока идёт сеть, кнопки выключены
    static work = async (action) => {
        if (RxSkins.busy) return;
        RxSkins.busy = true;
        RxSkins.renderButtons();
        try { await action(); } catch (error) { RxSkins.toastError(error); } finally {
            RxSkins.busy = false;
            RxSkins.renderButtons();
        }
    };

    // ---------- страница ----------
    static $ = (selector) => $("#modal-skins").find(selector);

    static select = async (id) => {
        const item = RxSkins.library.items.find(entry => entry.id === id);
        if (!item) return;
        const canvas = await RxSkins.decode(Buffer.from(fs.readFileSync(RxSkins.file(id))));
        RxSkins.current = {id, name: item.name, model: item.model, canvas};
        RxSkins.view?.setSkin(canvas, item.model === "slim");
        RxSkins.render();
    };

    // Надетый скин; нет своего — тот, что игра и так показывает этому нику; нет и его — манекен
    static showWorn = async () => {
        const worn = RxSkins.wornId();
        if (worn) return RxSkins.select(worn).catch(RxSkins.toastError);
        const account = RxSkins.account();
        RxSkins.current = {id: "", name: account?.nickname || "", model: "classic", canvas: RxSkins.mannequin()};
        RxSkins.view?.setSkin(RxSkins.current.canvas, false);
        RxSkins.render();
        const nick = String(account?.nickname || "");
        if (!RxSkins.NICK.test(nick) || RxConfig.read("serverPrivacyMode", false) === true) return;
        try {
            const {buffer, model} = await RxSkins.fetchNick(nick);
            const canvas = await RxSkins.decode(buffer);
            if (RxSkins.current?.id !== "" || RxSkins.account()?.nickname !== nick) return;
            RxSkins.current = {id: "", name: nick, model, canvas};
            RxSkins.view?.setSkin(canvas, model === "slim");
            RxSkins.render();
        } catch (_) {}
    };

    static renderButtons = () => {
        const saved = Boolean(RxSkins.current?.id), worn = saved && RxSkins.wornId() === RxSkins.current.id;
        RxSkins.$("[data-skins-act='wear']").prop("disabled", RxSkins.busy || !saved || worn).find("[data-skins-wear-text]").text(RxSkins.t(worn ? "isWorn" : "wear"));
        RxSkins.$("[data-skins-act='off']").prop("disabled", RxSkins.busy).toggle(Boolean(RxSkins.wornId()));
        RxSkins.$("[data-skins-act='download']").prop("disabled", !saved);
        RxSkins.$("[data-skins-act='nick'], [data-skins-act='file']").prop("disabled", RxSkins.busy);
        RxSkins.$("[data-skins-model]").each(function () {
            $(this).toggleClass("on", $(this).attr("data-skins-model") === RxSkins.current?.model).prop("disabled", !saved);
        });
    };

    static render = () => {
        if (!RxModals.isModalShown("skins")) return;
        const account = RxSkins.account();
        const worn = RxSkins.wornId(account);
        RxSkins.$("[data-skins-name]").text(RxSkins.current?.name || "");
        RxSkins.$("[data-skins-who]").text(account ? RxSkins.t("whoFor", {nick: account.nickname}) : RxSkins.t("noAccount"));
        RxSkins.$("[data-skins-note]").text(RxSkins.t(!account ? "noteNone" : account.type === "microsoft" ? "noteMicrosoft" : account.type === "elyby" ? "noteElyby" : "noteLocal"));
        RxSkins.$("[data-skins-act='elyby']").toggle(account?.type === "elyby");
        const $grid = RxSkins.$("[data-skins-grid]").empty();
        RxSkins.library.items.forEach(item => {
            const $card = $(`<div class="skins-item" data-skins-id="${item.id}" role="button" tabindex="0"><canvas width="102" height="198"></canvas><b></b>
                <span class="skins-worn material-symbols-outlined">check</span>
                <button type="button" class="skins-del" data-skins-del="${item.id}"><span class="material-symbols-outlined">delete</span></button></div>`)
                .toggleClass("on", item.id === RxSkins.current?.id).toggleClass("worn", item.id === worn);
            $card.find("b").text(item.name);
            $card.attr("aria-label", item.name).find(".skins-del").attr("title", RxSkins.t("remove"));
            $grid.append($card);
            RxSkins.thumb($card.find("canvas")[0], item);
        });
        RxSkins.$("[data-skins-empty]").prop("hidden", RxSkins.library.items.length > 0);
        RxSkins.$("[data-skins-count]").text(RxSkins.library.items.length || "");
        RxSkins.renderButtons();
    };

    static thumbs = new Map(); // id → развёртка: сетка перерисовывается без повторного чтения файлов
    static thumb = async (canvas, item) => {
        try {
            if (!RxSkins.thumbs.has(item.id)) RxSkins.thumbs.set(item.id, await RxSkins.decode(Buffer.from(fs.readFileSync(RxSkins.file(item.id)))));
            RxSkinView.flat(canvas, RxSkins.thumbs.get(item.id), item.model === "slim");
        } catch (_) {}
    };

    static open = async () => {
        RxSkins.load();
        RxSkins.view ||= new RxSkinView(RxSkins.$("[data-skins-canvas]")[0]);
        RxSkins.view.spin = true;
        await RxSkins.showWorn();
        if (RxModals.isModalShown("skins")) RxSkins.view.start();
    };

    static action = (name) => {
        switch (name) {
            case "file": return RxSkins.pickFile();
            case "nick": return RxSkins.addNick(RxSkins.$("[data-skins-nick]").val());
            case "wear": return RxSkins.wear();
            case "off": return RxSkins.takeOff();
            case "download": return RxSkins.download();
            case "site": return openExternal(`${SITE_URL}/skins/`);
            case "elyby": return openExternal("https://ely.by/skins");
            case "walk": {
                RxSkins.view.walking = !RxSkins.view.walking;
                RxSkins.$("[data-skins-act='walk']").toggleClass("on", RxSkins.view.walking);
                return RxSkins.view.frame ? undefined : RxSkins.view.draw();
            }
        }
    };

    static init = () => {
        const $modal = $("#modal-skins");
        $(document).on("showModalEvent", (event) => { if (event.originalEvent?.detail?.modal === "skins") RxSkins.open(); });
        $(document).on("hideModalEvent", (event) => { if (event.originalEvent?.detail?.modal === "skins") { RxSkins.view?.stop(); RxSkins.thumbs.clear(); } });
        $modal.on("click", "[data-skins-act]", function () { RxSkins.action($(this).attr("data-skins-act")); });
        $modal.on("click", "[data-skins-model]", function () { RxSkins.setModel($(this).attr("data-skins-model")); });
        $modal.on("click", "[data-skins-del]", function (event) { event.stopPropagation(); RxSkins.remove($(this).attr("data-skins-del")); });
        $modal.on("click", "[data-skins-id]", function () { RxSkins.select($(this).attr("data-skins-id")).catch(RxSkins.toastError); });
        $modal.on("keydown", "[data-skins-id]", function (event) { if (event.target === this && ["Enter", " "].includes(event.key)) { event.preventDefault(); this.click(); } });
        $modal.on("keydown", "[data-skins-nick]", (event) => { if (event.key === "Enter") RxSkins.action("nick"); });
        window.addEventListener("resize", () => { if (RxModals.isModalShown("skins") && !RxSkins.view?.frame) RxSkins.view?.draw(); });
        // Файл скина можно просто перетащить на страницу
        const hasFiles = event => [...(event.originalEvent?.dataTransfer?.types || [])].includes("Files");
        $modal.on("dragenter dragover", (event) => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            event.originalEvent.dataTransfer.dropEffect = "copy";
            $modal.addClass("dropping");
        });
        $modal.on("dragleave", (event) => { if (!$modal[0].contains(event.relatedTarget)) $modal.removeClass("dropping"); });
        $modal.on("drop", (event) => {
            if (!hasFiles(event)) return;
            event.preventDefault();
            $modal.removeClass("dropping");
            const file = RxModsManager.droppedPaths(event).find(item => /\.png$/i.test(item));
            file ? RxSkins.addFile(file) : RxSkins.toastError(RxSkins.fail("notPng"));
        });
    };
}
$(RxSkins.init);
