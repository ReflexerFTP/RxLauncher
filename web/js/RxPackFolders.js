// Поиск и папки на странице «Сборки». Папка — только раскладка в лаунчере: файлы сборок на диске остаются на своих местах
class RxPackFolders {
    static KEY = "packFolders"; // [{id, name, packs: [id сборки]}]
    static MAX = 40;
    static SHOW_FROM = 5; // при меньшем числе сборок искать нечего
    static active = "";
    static query = "";
    static known = null; // сборки, которые были на странице в прошлый раз

    static t = (key) => MESSAGES.packFolders?.[key] || key;
    static cleanName = (name) => String(name || "").replace(/\s+/g, " ").trim().slice(0, 32);

    static list = () => {
        const saved = RxConfig.read(RxPackFolders.KEY, []);
        return (Array.isArray(saved) ? saved : [])
            .filter(folder => folder && typeof folder.id === "string" && folder.id && typeof folder.name === "string")
            .map(folder => ({id: folder.id, name: folder.name, packs: (Array.isArray(folder.packs) ? folder.packs : []).filter(id => typeof id === "string")}))
            .slice(0, RxPackFolders.MAX);
    };
    static save = (folders) => RxConfig.write(RxPackFolders.KEY, folders);
    static of = (packId) => RxPackFolders.list().find(folder => folder.packs.includes(packId)) || null;

    // folderId "" — убрать из папок
    static move = (packId, folderId) => RxPackFolders.save(RxPackFolders.list().map(folder => {
        const packs = folder.packs.filter(id => id !== packId);
        return {...folder, packs: folder.id === folderId ? [...packs, packId] : packs};
    }));
    // Сборку удалили: новая с таким же id не должна попасть в её папку
    static forget = (packId) => { if (RxPackFolders.of(packId)) RxPackFolders.move(packId, ""); };

    static create = (name) => {
        const clean = RxPackFolders.cleanName(name), folders = RxPackFolders.list();
        if (!clean) return null;
        const same = folders.find(folder => folder.name.toLowerCase() === clean.toLowerCase());
        if (same) return same;
        if (folders.length >= RxPackFolders.MAX) return null;
        const folder = {id: crypto.randomUUID().slice(0, 8), name: clean, packs: []};
        RxPackFolders.save([...folders, folder]);
        return folder;
    };

    // Созданное или импортированное, пока открыта папка, ложится в неё — иначе новая сборка сразу пропала бы с глаз
    static adopt = (ids) => {
        const known = RxPackFolders.known;
        RxPackFolders.known = new Set(ids);
        if (!known || !RxPackFolders.active) return;
        ids.filter(id => !known.has(id) && !RxPackFolders.of(id)).forEach(id => RxPackFolders.move(id, RxPackFolders.active));
    };

    static matches = (text, query) => query.toLowerCase().split(/\s+/).filter(Boolean).every(word => text.includes(word));

    // Порядок после перетаскивания: видимые сборки меняются местами между собой, спрятанные фильтром остаются где были
    static mergeOrder = (all, visible) => {
        const moved = new Set(visible);
        let next = 0;
        return all.map(id => (moved.has(id) ? visible[next++] : id));
    };

    // ---------- страница ----------
    static $modal = () => $("#modal-instances");
    static render = (ids) => {
        const folders = RxPackFolders.list(), alive = new Set(ids), esc = RxInstancesUI.escape;
        if (RxPackFolders.active && !folders.some(folder => folder.id === RxPackFolders.active)) RxPackFolders.active = "";
        const $bar = RxPackFolders.$modal().find("[data-packs-toolbar]");
        const shown = ids.length >= RxPackFolders.SHOW_FROM || folders.length > 0;
        $bar.prop("hidden", !shown);
        if (!shown) RxPackFolders.query = "";
        const $search = $bar.find("[data-packs-search]");
        if ($search.val() !== RxPackFolders.query) $search.val(RxPackFolders.query);
        const chip = (id, name, count, icon) => `<button type="button" class="${RxPackFolders.active === id ? "active" : ""}" data-packs-folder="${esc(id)}">${icon ? `<span class="material-symbols-outlined">${icon}</span>` : ""}<span>${esc(name)}</span><b>${count}</b></button>`;
        $bar.find("[data-packs-folders]").html([
            folders.length ? chip("", RxPackFolders.t("all"), ids.length, "") : "",
            ...folders.map(folder => chip(folder.id, folder.name, folder.packs.filter(id => alive.has(id)).length, "folder")),
            RxPackFolders.active ? `<button type="button" class="icon" data-packs-folder-edit title="${esc(RxPackFolders.t("edit"))}"><span class="material-symbols-outlined">edit</span></button>` : "",
            `<button type="button" class="${folders.length ? "icon" : ""}" data-packs-folder-new title="${esc(RxPackFolders.t("create"))}"><span class="material-symbols-outlined">create_new_folder</span>${folders.length ? "" : `<span>${esc(RxPackFolders.t("create"))}</span>`}</button>`
        ].join(""));
        RxPackFolders.apply();
    };

    // Фильтр прячет строки, а не рисует список заново: при наборе ничего не мигает
    static apply = () => {
        const $modal = RxPackFolders.$modal(), folder = RxPackFolders.list().find(item => item.id === RxPackFolders.active);
        const inFolder = folder ? new Set(folder.packs) : null;
        let shown = 0;
        $modal.find("[data-instances-grid] [data-instance]").each(function () {
            const visible = (!inFolder || inFolder.has(this.dataset.instance)) && RxPackFolders.matches(this.dataset.find || "", RxPackFolders.query);
            this.hidden = !visible;
            if (visible) shown++;
        });
        $modal.find("[data-instances-grid] [data-instances-create]").prop("hidden", Boolean(RxPackFolders.query));
        const $none = $modal.find("[data-packs-none]");
        $none.prop("hidden", shown > 0 || (!RxPackFolders.query && !folder));
        $none.find("b").text(RxPackFolders.t(RxPackFolders.query ? "notFound" : "empty"));
        $none.find("small").text(RxPackFolders.t(RxPackFolders.query ? "notFoundText" : "emptyText"));
    };

    // Сборки те же, поменялась раскладка: список не перерисовываем, чтобы он не мигал
    static refresh = () => RxPackFolders.render(RxPackFolders.$modal().find("[data-instances-grid] [data-instance]").get().map(row => row.dataset.instance));

    static open = (folderId) => {
        RxPackFolders.active = folderId;
        RxPackFolders.refresh();
        RxPackFolders.$modal().find('.inst-scroll[data-inst-view="instances"]').scrollTop(0);
    };

    static askName = async (title, value = "") => RxPackFolders.cleanName(await RxDialog.prompt({
        icon: "folder", title, placeholder: RxPackFolders.t("placeholder"), value, confirmText: value ? RxPackFolders.t("save") : RxPackFolders.t("createShort")}) || "");

    static createDialog = async () => {
        const name = await RxPackFolders.askName(RxPackFolders.t("create"));
        return name ? RxPackFolders.create(name) : null;
    };

    // «В папку…» из меню сборки
    static pick = async (packId, title) => {
        const folders = RxPackFolders.list(), current = RxPackFolders.of(packId);
        let target = "new";
        if (folders.length) {
            target = await RxDialog.choose({
                icon: "folder", title: RxPackFolders.t("moveTitle"), text: title,
                choices: [
                    ...folders.map(folder => ({value: `f:${folder.id}`, icon: folder.id === current?.id ? "check_circle" : "folder", title: folder.name})),
                    {value: "new", icon: "create_new_folder", title: RxPackFolders.t("create")},
                    ...(current ? [{value: "out", icon: "folder_off", title: RxPackFolders.t("takeOut"), text: RxPackFolders.t("takeOutText")}] : [])
                ]
            });
        }
        if (!target) return;
        const folderId = target === "new" ? (await RxPackFolders.createDialog())?.id : target === "out" ? "" : target.slice(2);
        if (folderId === undefined) return;
        RxPackFolders.move(packId, folderId);
        RxPackFolders.refresh();
    };

    static edit = async (folderId) => {
        const folder = RxPackFolders.list().find(item => item.id === folderId);
        if (!folder) return;
        const result = await RxDialog.open({
            icon: "folder", title: RxPackFolders.t("edit"), text: RxPackFolders.t("editText"), input: {value: folder.name, placeholder: RxPackFolders.t("placeholder")},
            buttons: [{id: "remove", text: RxPackFolders.t("remove"), icon: "delete"}, {id: "cancel", text: MESSAGES.dialog.cancel}, {id: "ok", text: RxPackFolders.t("save"), primary: true}]
        });
        if (result.button === "remove") {
            RxPackFolders.save(RxPackFolders.list().filter(item => item.id !== folderId));
            RxPackFolders.active = "";
        } else if (result.button === "ok" && RxPackFolders.cleanName(result.input)) {
            RxPackFolders.save(RxPackFolders.list().map(item => (item.id === folderId ? {...item, name: RxPackFolders.cleanName(result.input)} : item)));
        } else return;
        RxPackFolders.refresh();
    };

    static init = () => {
        const $modal = RxPackFolders.$modal();
        $modal.on("input", "[data-packs-search]", function () {
            RxPackFolders.query = String($(this).val() || "").trim();
            RxPackFolders.apply();
        });
        $modal.on("click", "[data-packs-folder]", function () { RxPackFolders.open(this.dataset.packsFolder); });
        $modal.on("click", "[data-packs-folder-edit]", () => RxPackFolders.edit(RxPackFolders.active));
        $modal.on("click", "[data-packs-folder-new]", async () => {
            const folder = await RxPackFolders.createDialog();
            if (folder) RxPackFolders.open(folder.id);
        });
        // Что поставили на других страницах, в открытую папку не складываем
        document.addEventListener("hideModalEvent", (event) => { if (event.detail?.modal === "instances") RxPackFolders.known = null; });
    };
}

$(RxPackFolders.init);
