// Скриншоты в переписке с друзьями (5.4): выбрать из последних, файлом или вставить из буфера (Ctrl+V).
// Картинку уменьшает лаунчер (JPEG до 1600 px), сервер убирает метаданные и удаляет её вместе с сообщением — через 6 часов.
// Кнопки видны, только если сервер ответил, что умеет картинки (поле pictures в синхронизации друзей и в переписке)
class RxChatPictures {
    static SIDE = 1600;
    static MAX_FILE = 40 * 1024 * 1024;
    static ADDRESS = /^\/api\/chat\/img\/[0-9a-f]{32}-\d{1,4}x\d{1,4}\.jpg$/;
    static PLACEHOLDER = "📷"; // текст, который сервер отдаёт для сообщения из одной картинки
    static limits = null;     // {bytes, side} — что принимает сервер
    static draft = null;      // {base64, url, name, width, height}
    static busy = 0;
    static shots = [];

    static t = (key, ...args) => args.reduce((text, value, index) => text.replace(`{${index}}`, value), MESSAGES.chat.pictures[key] || key);
    static esc = value => RxFriendsUI.escape(value);

    // ---------- умеет ли сервер ----------
    static support = (pictures) => {
        const bytes = Number(pictures?.bytes), side = Number(pictures?.side);
        RxChatPictures.limits = bytes >= 50 * 1024 && side >= 320 ? {bytes: Math.min(bytes, 4 * 1024 * 1024), side: Math.min(side, 4096)} : null;
        RxChatPictures.sync();
    };
    static canSend = () => Boolean(RxChatPictures.limits) && RxAccount.isLoggedIn() && (RxFriends.state.friends || []).length > 0;
    static sync = () => {
        RxChat.$panel().find("[data-chat-attach]").prop("hidden", !RxChatPictures.limits);
        $('#modal-screenshots [data-shots-action="send"]').prop("hidden", !RxChatPictures.canSend());
    };

    // ---------- подготовка ----------
    static fail = (code) => Object.assign(new Error(code), {code});

    // bytes — содержимое PNG/JPEG. Подбираем качество, а затем и размер, пока картинка не влезет в лимит сервера
    static prepare = async (bytes, limits = RxChatPictures.limits) => {
        if (!limits) throw RxChatPictures.fail("unsupported");
        const bitmap = await createImageBitmap(bytes instanceof Blob ? bytes : new Blob([bytes])).catch(() => { throw RxChatPictures.fail("badPicture"); });
        try {
            if (bitmap.width < 32 || bitmap.height < 32) throw RxChatPictures.fail("badPicture");
            let scale = Math.min(1, Math.min(RxChatPictures.SIDE, limits.side) / Math.max(bitmap.width, bitmap.height));
            for (let attempt = 0; attempt < 6; attempt++, scale *= .8) {
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(16, Math.round(bitmap.width * scale));
                canvas.height = Math.max(16, Math.round(bitmap.height * scale));
                const context = canvas.getContext("2d", {alpha: false});
                context.imageSmoothingQuality = "high";
                context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
                for (const quality of [.86, .76, .64]) {
                    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
                    if (!blob || blob.size > limits.bytes) continue;
                    const base64 = Buffer.from(await blob.arrayBuffer()).toString("base64");
                    return {base64, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height, size: blob.size};
                }
            }
            throw RxChatPictures.fail("tooBig");
        } finally {
            bitmap.close?.();
        }
    };

    static readFile = async (file) => {
        const stat = await fsPromises.stat(file).catch(() => { throw RxChatPictures.fail("badPicture"); });
        if (stat.size > RxChatPictures.MAX_FILE) throw RxChatPictures.fail("tooBig");
        return fsPromises.readFile(file);
    };

    // source — путь к файлу или Blob из буфера обмена
    static attach = async (source, name = "") => {
        const token = ++RxChatPictures.busy;
        const friendId = RxChat.friendId;
        RxChatPictures.closeTray();
        RxChatPictures.renderDraft({loading: true, name: name || (typeof source === "string" ? path.basename(source) : RxChatPictures.t("clipboard"))});
        try {
            const picture = await RxChatPictures.prepare(typeof source === "string" ? await RxChatPictures.readFile(source) : source);
            // Пока готовили, выбрали другую картинку, закрыли чат или открыли другого друга
            if (token !== RxChatPictures.busy || friendId !== RxChat.friendId) return URL.revokeObjectURL(picture.url);
            RxChatPictures.release();
            RxChatPictures.draft = {...picture, name: name || (typeof source === "string" ? path.basename(source) : RxChatPictures.t("clipboard"))};
            RxChatPictures.renderDraft();
            RxChat.$panel().find("[data-chat-input]").trigger("focus");
        } catch (error) {
            if (token !== RxChatPictures.busy) return;
            RxChatPictures.renderDraft();
            RxCollector.writeLog(`RxChat: Picture failed [error=${error?.code || error}]`);
            RxToasts.create(RxChatPictures.t(["tooBig", "unsupported"].includes(error?.code) ? error.code : "badPicture"), "broken_image", "", "error");
        }
    };

    static release = () => {
        if (RxChatPictures.draft?.url) URL.revokeObjectURL(RxChatPictures.draft.url);
        RxChatPictures.draft = null;
    };
    static clear = () => {
        RxChatPictures.busy++;
        RxChatPictures.release();
        RxChatPictures.renderDraft();
    };

    static renderDraft = (pending = null) => {
        const esc = RxChatPictures.esc;
        const draft = pending || RxChatPictures.draft;
        const $draft = RxChat.$panel().find("[data-chat-draft]").prop("hidden", !draft).empty();
        if (!draft) return;
        $draft.html(`${draft.loading ? `<span class="chat-draft-wait material-symbols-outlined">progress_activity</span>` : `<img src="${esc(draft.url)}" alt=""/>`}
            <div><b>${esc(RxChatPictures.t("attached"))}</b><span>${esc(draft.name)}</span></div>
            <button type="button" class="transparent icon" data-chat-draft-remove title="${esc(RxChatPictures.t("remove"))}"><span class="material-symbols-outlined">close</span></button>`);
    };

    // ---------- последние скриншоты ----------
    static closeTray = () => RxChat.$panel().find("[data-chat-tray]").prop("hidden", true).empty();
    static toggleTray = () => {
        const $tray = RxChat.$panel().find("[data-chat-tray]");
        if (!$tray.prop("hidden")) return RxChatPictures.closeTray();
        const esc = RxChatPictures.esc;
        let shots = [];
        try { shots = RxScreenshotsUI.collect().slice(0, 11); } catch (_) {}
        RxChatPictures.shots = shots;
        $tray.html(`<div class="chat-tray-grid">
            <button type="button" class="chat-shot" data-chat-file title="${esc(RxChatPictures.t("file"))}"><span class="material-symbols-outlined">folder_open</span><small>${esc(RxChatPictures.t("fileShort"))}</small></button>
            ${shots.map((shot, index) => `<button type="button" class="chat-shot" data-chat-shot="${index}" title="${esc(`${shot.name} · ${shot.label}`)}"><span class="material-symbols-outlined">image</span></button>`).join("")}
        </div>${shots.length ? "" : `<p>${esc(RxChatPictures.t("noShots"))}</p>`}`).prop("hidden", false);
        shots.forEach(async (shot, index) => {
            const thumb = await ipcRenderer.invoke("screenshot-thumbnail", shot.file).catch(() => "");
            if (thumb && RxChatPictures.shots === shots) $tray.find(`[data-chat-shot="${index}"]`).html($("<img>").attr({src: thumb, alt: ""}));
        });
    };
    static pickFile = async () => {
        const result = await ipcRenderer.invoke("open-dialog", {properties: ["openFile"], filters: [{name: "PNG, JPG", extensions: ["png", "jpg", "jpeg"]}]});
        const file = Array.isArray(result) ? result[0] : "";
        if (file) await RxChatPictures.attach(file);
    };

    // ---------- со страницы скриншотов ----------
    static sendTo = async (file) => {
        if (!RxChatPictures.canSend()) return false;
        const friends = [...RxFriends.state.friends].sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || String(a.nick).localeCompare(String(b.nick)));
        const id = friends.length === 1 ? friends[0].id : await RxDialog.choose({
            icon: "chat", title: RxChatPictures.t("sendTitle"), text: RxChatPictures.t("sendText"),
            choices: friends.map(friend => ({value: friend.id, image: RxFriendsUI.avatar(friend, 40), title: friend.nick, text: RxFriendsUI.statusText(friend)}))
        });
        if (!id) return false;
        RxChat.open(id);
        await RxChatPictures.attach(file);
        return true;
    };

    // ---------- в переписке ----------
    static view = (message) => {
        const image = message?.image;
        const width = Number(image?.width), height = Number(image?.height);
        if (!image || !RxChatPictures.ADDRESS.test(String(image.url)) || !(width > 0) || !(height > 0)) return "";
        return `<button type="button" class="chat-picture" data-chat-picture="${RxChatPictures.esc(image.url)}" style="aspect-ratio: ${width} / ${Math.min(height, width * 1.4)}" title="${RxChatPictures.esc(RxChatPictures.t("open"))}"><img src="${RxChatPictures.esc(SITE_URL + image.url)}" alt="${RxChatPictures.esc(RxChatPictures.t("alt"))}"/></button>`;
    };
    // Подпись картинки: значок-заглушку для старых лаунчеров не показываем
    static caption = (message) => message.image && message.text === RxChatPictures.PLACEHOLDER ? "" : message.text;

    static open = (url) => {
        if (!RxChatPictures.ADDRESS.test(String(url))) return;
        RxChatPictures.closeViewer();
        const esc = RxChatPictures.esc;
        const $viewer = $(`<div class="chat-viewer" role="dialog" aria-modal="true">
            <img src="${esc(SITE_URL + url)}" alt="${esc(RxChatPictures.t("alt"))}"/>
            <div class="chat-viewer-bar">
                <button type="button" class="transparent" data-viewer-save><span class="material-symbols-outlined">download</span><span>${esc(RxChatPictures.t("save"))}</span></button>
                <button type="button" class="transparent" data-viewer-close><span class="material-symbols-outlined">close</span><span>${esc(MESSAGES.commons.close)}</span></button>
            </div>
        </div>`);
        $viewer.on("click", event => { if (event.target === $viewer[0] || $(event.target).closest("[data-viewer-close]").length) RxChatPictures.closeViewer(); });
        $viewer.on("click", "[data-viewer-save]", () => RxChatPictures.save(url));
        window.addEventListener("keydown", RxChatPictures.onKey, true);
        $("body").append($viewer);
    };
    static onKey = (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        RxChatPictures.closeViewer();
    };
    static closeViewer = () => {
        window.removeEventListener("keydown", RxChatPictures.onKey, true);
        $(".chat-viewer").remove();
    };

    // Картинка от друга живёт 6 часов — сохраняем к своим скриншотам
    static save = async (url) => {
        try {
            const response = await RxHttp.request(SITE_URL + url, {timeout: 30000, maxBytes: 4 * 1024 * 1024});
            if (!response.ok || response.body[0] !== 0xff || response.body[1] !== 0xd8) throw new Error(`status ${response.status}`);
            const dir = path.join(GAME_DATA, "screenshots");
            await fsPromises.mkdir(dir, {recursive: true});
            const file = path.join(dir, `chat_${url.split("/").pop()}`);
            await fsPromises.writeFile(file, response.body);
            RxToasts.create(RxChatPictures.t("saved"), "download_done", path.basename(file), "success");
        } catch (error) {
            RxCollector.writeLog(`RxChat: Picture was not saved [error=${error?.message || error}]`);
            RxToasts.create(RxChatPictures.t("saveFailed"), "error", "", "error");
        }
    };
}
