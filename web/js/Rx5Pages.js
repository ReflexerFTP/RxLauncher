// Разделы 5.0 собраны заново по прототипу. Логика остаётся в прежних модулях (RxInstancesUI, RxCatalog, RxModsManager…):
// здесь новая раскладка страниц и шаблоны карточек, а настоящие кнопки, поля и переключатели переносятся в неё как есть
const Rx5Pages = {};

// ---------- Настройки: слева категории, справа строки без карточек ----------
Rx5Pages.Settings = class {
    // Категория → строки: [настройка | "g:группа:значок"]. Настройка находится по data-setting, "#id" или "@селектору".
    // Группа свёрнута в одну строку: нажал — открылся список её переключателей
    static CATS = [
        {key: "game", icon: "sports_esports", rows: [
            "#autoMemorySwitch",
            "g:launch:rocket_launch", "gameInFullscreen", "showGameWhenLoaded", "hideLauncherOnStart", "consoleOnStart", "consoleOnCrash",
            "g:perf:speed", "lowEndMode", "ramSaverMode", "rxPerformanceMode", "preferDiscreteGpu", "zgcMode", "fpsMeter",
            "g:options:tune", "commonGameOptions", "commonGameOptionsEverywhere",
            "g:mods:extension", "autoInstallDeps", "checkModsBeforeLaunch", "autoBackupWorlds", "separatedStorage", "fullySeparatedStorage", "*",
            "g:ingame:checkroom", "rxCapesInGame", "rxBadgeInGame", "horizonEnabled",
            "g:discord:forum", "discordRpcEnabled", "discordRpcShowNickname", "discordRpcShowServer", "discordRpcShowTime",
            "g:notify:notifications", "notifyFriends", "notifyDownloads"]},
        {key: "java", icon: "coffee", rows: ["autoSelectJava", "#javaDirectoryInput", "#javaStartParams", "#gameStartParams"]},
        {key: "look", icon: "palette", from: "personalization", open: "colors", rows: [
            "g:colors:palette", "@[data-rx5-accents]", "@[data-rx5-bgs]", "@[data-rx5-bgimgs]", "@.wallpaper-appearance-controls",
            "g:motion:animation", "@[data-rx5-anim]", "sfx5", "disableCssEffects", "disableStartupAnimation",
            "g:song:music_note", "mediaIsland", "homeLyrics",
            "g:text:translate", "#languages-list", "#fontFamily"]},
        // Музыка: только пока включён текст песни на главной (строки помечены data-p5-cat="music")
        {key: "music", icon: "music_note", pick: "music", when: () => RxConfig.read("homeLyrics", true) !== false},
        {key: "downloads", icon: "download", rows: ["#downloadSourceSelect", "autoDownloadUpdates", "#gameDirectoryInput", "#cleanupBtn", "networkCompatibilityMode"]},
        {key: "security", icon: "shield", rows: [
            "g:shield:shield", "scanModsForStealers", "antiTheftCommandHistory", "stripCommandPasswords",
            "g:private:visibility_off", "serverPrivacyMode", "lessDataCollection", "yearStats", "sendTechnicalStats"]},
        {key: "import", icon: "move_to_inbox", from: "import"},
        {key: "about", icon: "info", from: "about"}
    ];

    static item = ($modal, ref) => {
        const $control = ref.startsWith("#") ? $modal.find(ref) : ref.startsWith("@") ? $modal.find(ref.slice(1)) : $modal.find(`[data-setting="${ref}"]`);
        return $control.first().closest(".settings-item");
    };

    // Свёрнутая группа: шапка со счётчиком включённого и список под ней
    static group = (key, icon) => $(`<section class="p5-group" data-p5-group="${key}">
        <button type="button" class="p5-ghead" aria-expanded="false">
            <span class="material-symbols-outlined">${icon}</span>
            <span class="p5-gcopy"><b><span>{{rx5.set.g.${key}}}</span></b><small data-p5-gcount></small></span>
            <span class="material-symbols-outlined p5-garrow">expand_more</span>
        </button>
        <div class="p5-gbody"><div class="p5-glist"></div></div>
    </section>`);

    static countGroup = (element) => {
        const switches = [...element.querySelectorAll(".p5-glist .switch input[type=checkbox]")];
        const rows = element.querySelectorAll(".p5-glist > .settings-item").length;
        const onlySwitches = switches.length >= rows;
        element.querySelector("[data-p5-gcount]").textContent = onlySwitches
            ? Rx5.t("set.onCount").replace("{0}", switches.filter(input => input.checked).length).replace("{1}", switches.length)
            : Rx5.t("set.itemCount").replace("{0}", rows);
    };

    static toggleGroup = (element, open = !element.classList.contains("open"), animate = true) => {
        element.classList.toggle("still", !animate);
        element.classList.toggle("open", open);
        element.querySelector(".p5-ghead").setAttribute("aria-expanded", String(open));
        // Строки свёрнутой группы недоступны с клавиатуры
        element.querySelector(".p5-gbody").inert = !open;
    };

    // Открыть группу, в которой лежит нужная настройка (переход из поиска)
    static reveal = (ref) => {
        const $item = Rx5Pages.Settings.item($("#modal-settings"), ref);
        const key = $item.closest(".p5-cat").attr("data-p5cat");
        if (!key) return false;
        Rx5Pages.Settings.show(key, false);
        const group = $item.closest(".p5-group")[0];
        if (group) Rx5Pages.Settings.toggleGroup(group, true, false);
        $item[0].scrollIntoView({block: "center"});
        return true;
    };

    static mount = () => {
        const $modal = $("#modal-settings");
        if ($modal.hasClass("p5-settings")) return;
        $modal.addClass("p5-settings");
        const $layout = $modal.find(".settings-layout");
        const used = new Set();
        const cats = Rx5Pages.Settings.CATS.map(cat => {
            const $cat = $(`<div class="layout-tab p5-cat" data-tab="${cat.key === "import" ? "import" : `p5-${cat.key}`}" data-p5cat="${cat.key}">
                <h4><span>{{rx5.set.${cat.key}}}</span></h4><p class="p5-cat-sub"><span>{{rx5.set.${cat.key}Sub}}</span></p><div class="p5-rows"></div></div>`);
            const $rows = $cat.find(".p5-rows");
            if (cat.pick) {
                $modal.find(`.settings-item[data-p5-cat="${cat.pick}"]`).each(function () { used.add(this); $rows.append(this); });
                return $cat;
            }
            let $target = $rows;
            for (const ref of cat.rows || []) {
                if (ref === "*") { $target.attr("data-p5-rest", ""); continue; }
                if (ref.startsWith("g:")) {
                    const [, key, icon] = ref.split(":");
                    const $group = Rx5Pages.Settings.group(key, icon);
                    $rows.append($group);
                    Rx5Pages.Settings.toggleGroup($group[0], cat.open === key, false);
                    $target = $group.find(".p5-glist");
                    continue;
                }
                const $item = Rx5Pages.Settings.item($modal, ref);
                if ($item.length && !used.has($item[0])) { used.add($item[0]); $target.append($item); }
            }
            if (cat.from) {
                $layout.children(`.layout-tab[data-tab="${cat.from}"]`).children().not("[data-p5-cat]").each(function () { used.add(this); $rows.append(this); });
            }
            return $cat;
        });
        // Всё, что не попало в список, — в «Игру», в группу с пометкой "*", чтобы ни одна настройка не потерялась
        const $rest = cats[0].find("[data-p5-rest]");
        $layout.children(".layout-tab").not(".p5-cat").find(".settings-item").each(function () {
            if (!used.has(this)) $rest.append(this);
        });
        $layout.children(".layout-tab").not(".p5-cat").remove();
        cats.forEach($cat => $layout.append($cat));

        // Боковая колонка как в прототипе: большой заголовок и категории
        const $tabs = $modal.find(".content > .tabs").first();
        $tabs.addClass("p5-sside").html(`<h3><span>{{settings.title}}</span></h3>` + Rx5Pages.Settings.CATS.map((cat, i) =>
            `<div class="tab p5-sitem${i ? "" : " active"}" data-tab="${cat.key === "import" ? "import" : `p5-${cat.key}`}" data-p5go="${cat.key}">
                <span class="material-symbols-outlined">${cat.icon}</span><span>{{rx5.set.${cat.key}}}</span></div>`).join(""));
        $modal.on("click", "[data-p5go]", function () { Rx5Pages.Settings.show(this.dataset.p5go); });
        $modal.on("click", ".p5-ghead", function () {
            const group = this.parentElement;
            const open = !group.classList.contains("open");
            // Открыта одна группа: список не растягивается на несколько экранов
            $(group).siblings(".p5-group.open").each(function () { Rx5Pages.Settings.toggleGroup(this, false); });
            Rx5Pages.Settings.toggleGroup(group, open);
            if (open) Rx5.sfx.open(); else Rx5.sfx.close();
        });
        $modal.on("change", ".p5-group input[type=checkbox]", function () {
            const group = this.closest(".p5-group");
            setTimeout(() => Rx5Pages.Settings.countGroup(group));
        });
        Rx5Pages.Settings.sync();
        $modal.on("change", '[data-setting="homeLyrics"] input', () => setTimeout(Rx5Pages.Settings.sync));
        // Настройки — окно поверх всего, как на консоли: крестик возвращает туда, откуда пришли
        $modal.append(`<button type="button" class="rx5-cb p5-sclose" data-p5-sclose aria-label="${Rx5.esc(MESSAGES.commons?.close || "Close")}"><span class="material-symbols-outlined">close</span></button>`);
        // Закрыть плавно: окно гаснет, затем переход в раздел, откуда пришли
        $modal.on("click", "[data-p5-sclose]", () => {
            $modal.addClass("p5-closing");
            setTimeout(async () => {
                await Rx5.go(Rx5Pages.Settings.back || "content");
                $modal.removeClass("p5-closing");
            }, 200);
        });
        const go = Rx5.go;
        Rx5.go = async (name) => {
            if (name === "settings" && Rx5.current !== "settings") Rx5Pages.Settings.back = Rx5.current === "more" ? "content" : Rx5.current;
            return go(name);
        };
        Rx5Pages.Settings.show("game", false);
        RxTranslator.translateAllNodes();
    };

    static back = "content";

    // Разделы с условием (when): пункт меню появляется, только пока условие выполнено
    static sync = () => {
        const $modal = $("#modal-settings");
        for (const cat of Rx5Pages.Settings.CATS.filter(cat => cat.when)) {
            const on = cat.when();
            const $item = $modal.find(`[data-p5go="${cat.key}"]`);
            if (on && $item.is("[hidden]")) {
                $item.removeAttr("hidden").removeClass("p5-appear");
                void $item[0].offsetWidth;
                $item.addClass("p5-appear");
            } else if (!on) {
                $item.attr("hidden", "");
                if ($item.hasClass("active")) Rx5Pages.Settings.show("look", false);
            }
        }
    };

    static show = (key, animate = true) => {
        const $modal = $("#modal-settings");
        $modal.find("[data-p5go]").each(function () { this.classList.toggle("active", this.dataset.p5go === key); });
        $modal.find(".p5-cat").each(function () { this.classList.toggle("active", this.dataset.p5cat === key); });
        const $cat = $modal.find(`.p5-cat[data-p5cat="${key}"]`);
        $cat.parent().scrollTop(0);
        $cat.find(".p5-group").each(function () { Rx5Pages.Settings.countGroup(this); });
        if (animate) {
            const $rows = $cat.find(".p5-rows > *");
            $rows.removeClass("p5-in").each(function (i) {
                this.style.animationDelay = `${Math.min(i, 12) * 28}ms`;
            });
            // Выезжают только видимые сразу строки: когда анимировались все 30+, нижние (Discord, «В игре»)
            // поверх видеофона долго оставались прозрачными
            if ($rows.length) {
                void $cat[0].offsetWidth;
                $rows.slice(0, 10).addClass("p5-in");
            }
            Rx5.sfx.swipe();
        }
        if (key === "look") Rx5.renderSettings();
    };
};

// ---------- Сборки: крупная обложка, «Играть» и одно меню «⋯» вместо россыпи значков ----------
Rx5Pages.Packs = class {
    static menuId = "";
    static MENU = [["mods", "extension"], ["configs", "settings_suggest"], ["folder", "folder_open"], ["edit", "tune"], ["safe", "extension_off"], ["migrate", "upgrade"], ["share", "ios_share"], ["group", "create_new_folder"], ["shortcut", "add_to_home_screen"], ["duplicate", "content_copy"], ["delete", "delete"]];

    static mount = () => {
        RxInstancesUI.render = Rx5Pages.Packs.render;
        RxWorldsUI.render = Rx5Pages.Worlds.render;
        const titles = {mods: MESSAGES.instances.openMods, configs: MESSAGES.configs.title, folder: MESSAGES.instances.openFolder, edit: MESSAGES.instances.settings, safe: MESSAGES.safeStart.short,
            migrate: MESSAGES.instances.migrate || "Обновить версию MC", share: MESSAGES.instances.share, group: MESSAGES.packFolders.menu, shortcut: MESSAGES.instances.shortcut || "Ярлык на рабочий стол", duplicate: MESSAGES.instances.duplicate, delete: MESSAGES.instances.delete};
        $("body").append(`<div class="rx5-pop menu" id="rx5-pop-inst">${Rx5Pages.Packs.MENU.map(([action, icon]) =>
            `${action === "delete" ? `<div class="rx5-pp-sep"></div>` : ""}<button type="button" class="rx5-pp-row${action === "delete" ? " danger" : ""}" data-p5-inst="${action}">
                <span class="material-symbols-outlined">${icon}</span><span>${Rx5.esc(titles[action])}</span></button>`).join("")}</div>`);
        const $modal = $("#modal-instances");
        $modal.on("click", "[data-p5-instmenu]", function (event) {
            event.stopPropagation();
            Rx5Pages.Packs.menuId = $(this).closest("[data-instance]").attr("data-instance");
            Rx5.pop("inst", this);
        });
        Rx5Pages.Packs.bindDrag($modal);
        // Обложка — выбрать сборку и открыть главную, как на консоли
        $modal.on("click", ".p5-prow[data-instance] .p5-pcover", async function () {
            RxVersionsManager.setActiveVersion(`pack-${$(this).closest("[data-instance]").attr("data-instance")}`);
            await Rx5.go("content");
        });
        $(document).on("click", "[data-p5-inst]", async function () {
            const id = Rx5Pages.Packs.menuId, action = this.dataset.p5Inst;
            Rx5.closeAll();
            if (!id) return;
            if (action !== "delete") return RxInstancesUI.action(id, action, $(this));
            const name = RxPacks.getModpackManifest(id)?.displayName || id;
            const result = await RxDialog.open({icon: "delete", title: MESSAGES.instances.delete, text: Rx5.fmt(Rx5.t("packs.deleteText"), name),
                buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}, {id: "delete", text: MESSAGES.instances.delete, primary: true}]});
            if (result.button === "delete") RxInstancesUI.action(id, "delete", $("<i>").addClass("confirm"));
        });
        // Ушли из «Сборок» — недоделанное окно создания не должно встречать при следующем входе
        document.addEventListener("hideModalEvent", (event) => {
            if (event.detail?.modal === "instances" && !$modal.find("[data-instance-dialog]").prop("hidden")) RxInstancesUI.closeDialog();
        });
    };

    // Зажать сборку и тянуть вверх-вниз: строка поднимается, остальные расступаются; порядок сохраняется
    static bindDrag = ($modal) => {
        let drag = null, dropped = 0;
        const rows = () => [...$modal[0].querySelectorAll(".p5-prow[data-instance]")].filter(row => !row.hidden);
        // Папки над списком: на них сборку можно бросить
        const chipAt = (event) => drag.chips.find(({box}) => event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top - 6 && event.clientY <= box.bottom + 6)?.chip || null;
        $modal[0].addEventListener("click", (event) => {
            if (Date.now() - dropped < 350) { event.stopPropagation(); event.preventDefault(); }
        }, true);
        $modal.on("pointerdown", ".p5-prow[data-instance]", function (event) {
            if (event.button !== 0 || $(event.target).closest("button, a, input").length) return;
            drag = {row: this, id: event.pointerId, y: event.clientY, started: false, chip: null, chips: []};
        });
        document.addEventListener("pointermove", (event) => {
            if (!drag || event.pointerId !== drag.id) return;
            const dy = event.clientY - drag.y;
            if (!drag.started) {
                if (Math.abs(dy) < 6) return;
                const list = rows();
                drag.started = true;
                drag.list = list;
                drag.from = list.indexOf(drag.row);
                drag.to = drag.from;
                drag.boxes = list.map(row => row.getBoundingClientRect());
                drag.chips = [...$modal[0].querySelectorAll('[data-packs-folder]:not([data-packs-folder=""])')].map(chip => ({chip, box: chip.getBoundingClientRect()}));
                drag.step = list.length > 1 ? drag.boxes[1].top - drag.boxes[0].top : drag.boxes[0].height + 8;
                drag.row.classList.add("p5-dragging");
                $modal[0].classList.add("p5-sorting");
                try { drag.row.setPointerCapture(drag.id); } catch (_) {}
            }
            drag.row.style.transform = `translateY(${dy}px) scale(1.015)`;
            const chip = chipAt(event);
            if (chip !== drag.chip) {
                drag.chip?.classList.remove("drop");
                chip?.classList.add("drop");
                drag.chip = chip;
            }
            const center = drag.boxes[drag.from].top + drag.boxes[drag.from].height / 2 + dy;
            let to = drag.boxes.findIndex(box => center < box.top + box.height / 2);
            if (to < 0) to = drag.list.length - 1;
            if (to > drag.from && center < drag.boxes[to].top + drag.boxes[to].height / 2) to--;
            drag.to = chip ? drag.from : Math.max(0, Math.min(drag.list.length - 1, to));
            drag.list.forEach((row, index) => {
                if (row === drag.row) return;
                const shift = drag.from < drag.to && index > drag.from && index <= drag.to ? -drag.step
                    : drag.from > drag.to && index < drag.from && index >= drag.to ? drag.step : 0;
                row.style.transform = shift ? `translateY(${shift}px)` : "";
            });
        });
        const end = (event) => {
            if (!drag || event.pointerId !== drag.id) return;
            const state = drag;
            drag = null;
            if (!state.started) return;
            // Клик, который закончил перетаскивание, не должен открыть сборку
            dropped = Date.now();
            state.chip?.classList.remove("drop");
            if (state.chip && event.type === "pointerup") {
                RxPackFolders.move(state.row.dataset.instance, state.chip.dataset.packsFolder);
                state.row.classList.add("p5-dropped");
                setTimeout(() => {
                    $modal[0].classList.remove("p5-sorting");
                    state.row.classList.remove("p5-dropped", "p5-dragging");
                    state.row.style.transform = "";
                    RxPackFolders.refresh();
                }, 180);
                return;
            }
            const order = state.list.map(row => row.dataset.instance);
            const [moved] = order.splice(state.from, 1);
            order.splice(state.to, 0, moved);
            RxConfig.write("packsOrder", RxPackFolders.mergeOrder(RxInstancesUI.list().map(item => item.id), order));
            // Строка доезжает до своего места, потом список перерисовывается уже в новом порядке
            const settle = state.boxes[state.to].top - state.boxes[state.from].top;
            state.row.style.transition = "transform .22s cubic-bezier(.2, .9, .25, 1)";
            state.row.style.transform = `translateY(${settle}px)`;
            setTimeout(() => {
                $modal[0].classList.remove("p5-sorting");
                Rx5Pages.Packs.render();
                Rx5.renderCards?.();
                if (state.from !== state.to) Rx5.sfx.swipe();
            }, 220);
        };
        document.addEventListener("pointerup", end);
        document.addEventListener("pointercancel", end);
    };

    static render = () => {
        const $modal = $("#modal-instances");
        const instances = RxInstancesUI.list();
        RxPackFolders.adopt(instances.map(instance => instance.id));
        const active = RxVersionsManager.getActiveVersion();
        const esc = Rx5.esc;
        $modal.find("[data-instances-count]").text(MESSAGES.instances.count.replace("{0}", instances.length));
        $modal.find("[data-instances-empty]").prop("hidden", true);
        $modal.find("[data-instances-grid]").removeClass("p5-pgrid").addClass("p5-plist").html(`<button type="button" class="p5-prow p5-pnew" data-instances-create>
            <div class="p5-pthumb"><span class="material-symbols-outlined">add</span></div>
            <div class="p5-wcopy"><b>${esc(Rx5.t("home.newPack"))}</b><small>${esc(Rx5.t("packs.newSub"))}</small></div>
        </button>` + instances.map((instance, index) => {
            const isActive = active === `pack-${instance.id}`;
            let versionLabel = instance.baseVersion?.full || "—";
            try { versionLabel = RxVersionsManager.versionToDisplayName(instance.baseVersion.full); } catch (_) {}
            const own = (instance.icon === "pack" && !instance.blockIcon) || /^https:\/\//.test(instance.icon || "");
            const find = `${instance.displayName} ${versionLabel} ${instance.baseVersion?.type || ""}`.toLowerCase();
            return `<article class="inst-card p5-prow${isActive ? " active" : ""}" data-instance="${esc(instance.id)}" data-find="${esc(find)}" style="animation-delay:${Math.min(index + 1, 12) * 35}ms">
                <div class="p5-pcover p5-pthumb${own ? " own" : ""}" title="${esc(Rx5.t("packs.pick"))}" style="background-image:url('${esc(RxInstancesUI.iconFor(instance))}')"></div>
                <div class="p5-wcopy">
                    <b title="${esc(instance.displayName)}">${esc(instance.displayName)}${isActive ? `<span class="p5-ptag">${esc(MESSAGES.instances.active)}</span>` : ""}</b>
                    <small>${esc(versionLabel)} · <span data-inst-mods>…</span></small>
                    <small>${esc(RxInstancesUI.relative(instance.lastPlayed))}</small>
                    <div class="inst-stats"></div>
                </div>
                <button type="button" class="inst-play rx5-pill sm" data-instance-action="play"><span class="material-symbols-outlined">play_arrow</span><span>${esc(MESSAGES.flyout.play)}</span></button>
                <button type="button" class="p5-ic" data-instance-action="mods" title="${esc(MESSAGES.instances.openMods)}"><span class="material-symbols-outlined">extension</span></button>
                <button type="button" class="p5-ic" data-instance-action="edit" title="${esc(MESSAGES.instances.settings)}"><span class="material-symbols-outlined">tune</span></button>
                <button type="button" class="p5-ic" data-p5-instmenu title="${esc(Rx5.t("pack.menu"))}"><span class="material-symbols-outlined">more_horiz</span></button>
            </article>`;
        }).join("") + `<div class="packs-none" data-packs-none hidden><span class="material-symbols-outlined">folder_open</span><b></b><small></small></div>`);
        RxPackFolders.render(instances.map(instance => instance.id));
        // Число модов приходит в фоне в формате «Модов: N» — в карточке оставляем только «N модов»
        instances.forEach(async (instance) => {
            let count = 0;
            try { count = (await fsPromises.readdir(path.join(RxInstancesUI.dirFor(instance.id), "mods"))).filter(name => /\.jar$/i.test(name)).length; } catch (_) {}
            $modal.find(`.p5-prow[data-instance="${CSS.escape(instance.id)}"] [data-inst-mods]`).text(`${count} ${Rx5.plural(count, Rx5.t("home.modsForms"))}`);
        });
        RxInstancesUI.checkUpdates(instances);
    };
};

// ---------- О лаунчере: крупная карточка с логотипом, версией и быстрыми действиями ----------
Rx5Pages.About = class {
    static mount = () => {
        const $item = $("#aboutItem");
        if (!$item.length) return;
        $item.addClass("p5-about").append(`<div class="p5-about-acts">
            <button type="button" class="rx5-pill sm" data-p5-about="diag"><span class="material-symbols-outlined">health_and_safety</span><span>{{rx5.more.diag}}</span></button>
            <button type="button" class="rx5-pill sm ghost" data-p5-about="logs"><span class="material-symbols-outlined">description</span><span>{{rx5.about.logs}}</span></button>
        </div>`);
        $(document).on("click", "[data-p5-about]", function () {
            const action = this.dataset.p5About;
            if (action === "diag") return RxDiagnostics.open();
            if (action === "logs") return openExternal(path.join(USERDATA_PATH, "logs"));
        });
    };
};

// ---------- Миры: превью мира (или блок, если снимка нет), копии в одну строку ----------
Rx5Pages.Worlds = class {
    static render = async (reload = true) => {
        const $modal = $("#modal-instances");
        if (reload && !await RxWorldsUI.load()) return;
        const esc = Rx5.esc;
        const locations = [...new Map(RxWorldsUI.worlds.map(world => [world.savesDir, world.location])).entries()];
        if (RxWorldsUI.filter.location && !locations.some(([dir]) => dir === RxWorldsUI.filter.location)) RxWorldsUI.filter.location = "";
        $modal.find("[data-worlds-location]").html([`<option value="">${esc(RxWorldsUI.t("allLocations", "Все сборки"))}</option>`,
            ...locations.map(([dir, label]) => `<option value="${esc(dir)}">${esc(label)}</option>`)].join("")).val(RxWorldsUI.filter.location);
        $modal.find("[data-worlds-keep]").val(String(RxWorldBackups.keepAuto()));
        const query = RxWorldsUI.filter.query.toLocaleLowerCase();
        const worlds = RxWorldsUI.worlds.filter(world => (!RxWorldsUI.filter.location || world.savesDir === RxWorldsUI.filter.location)
            && (!query || String(world.name || path.basename(world.path)).toLocaleLowerCase().includes(query) || world.location.toLocaleLowerCase().includes(query)));
        $modal.find("[data-worlds-empty]").prop("hidden", worlds.length > 0);
        const fallback = RxBlockIcons.url("grass_block") || "assets/icon.png";
        $modal.find("[data-worlds-list]").addClass("p5-wlist").html(worlds.map((world, index) => {
            // Снимок уже найден при чтении мира; assets/world.webp — его замена
            const hasIcon = Boolean(world.icon) && world.icon !== "assets/world.webp";
            const last = world.backups[0];
            const busy = RxWorldsUI.busy.has(world.path);
            return `<article class="world-row p5-wrow" data-world="${esc(world.path)}" style="animation-delay:${Math.min(index, 12) * 40}ms">
                <div class="p5-wthumb${hasIcon ? "" : " block"}" style="background-image:url('${esc(hasIcon ? RxScreenshotsUI.fileUrl(world.icon) : fallback)}')"></div>
                <div class="p5-wcopy">
                    <b title="${esc(world.name)}">${esc(world.name || path.basename(world.path))}</b>
                    <small>${esc([world.location, world.version, world.played ? RxWorldsUI.relativeTime(world.played) : ""].filter(Boolean).join(" · "))}</small>
                    <small class="${last ? "ok" : ""}">${esc(last ? MESSAGES.worlds.backupsCount.replace("{0}", world.backups.length).replace("{1}", RxWorldsUI.relativeTime(last.time)) : MESSAGES.worlds.noBackups)}</small>
                </div>
                <button type="button" class="rx5-pill sm" data-world-action="backup"${busy ? " disabled" : ""}><span class="material-symbols-outlined${busy ? " spin" : ""}">${busy ? "progress_activity" : "backup"}</span><span>${esc(busy ? MESSAGES.worlds.saving : MESSAGES.worlds.backup)}</span></button>
                <button type="button" class="rx5-pill sm ghost" data-world-action="restore"${world.backups.length && !busy ? "" : " disabled"}><span class="material-symbols-outlined">settings_backup_restore</span><span>${esc(MESSAGES.worlds.restore)}</span></button>
                <button type="button" class="p5-ic" data-world-action="folder" title="${esc(MESSAGES.instances.openFolder)}"><span class="material-symbols-outlined">folder_open</span></button>
                <button type="button" class="p5-ic" data-world-action="more" title="${esc(RxWorldsUI.t("more", "Ещё"))}"${busy ? " disabled" : ""}><span class="material-symbols-outlined">more_horiz</span></button>
            </article>`;
        }).join(""));
        RxWorldsUI.renderUsage();
    };
};

// ---------- Моды: строка с переключателем, зона «перетащи .jar», фильтр Все / Включены / Выключены ----------
Rx5Pages.Mods = class {
    static mount = () => {
        const $modal = $("#modal-mods");
        $modal.find(".mods-toolbar:not(.mc-toolbar) .mods-sort").after(`<i class="p5-break"></i>`);
        $modal.find(".mods-toolbar:not(.mc-toolbar) .mods-search").after(`<div class="rx5-minis p5-mfilter" data-p5-mfilter>
            <button type="button" class="on" data-f="all"><span>{{rx5.mods.all}}</span></button><button type="button" data-f="on"><span>{{rx5.mods.on}}</span></button><button type="button" data-f="off"><span>{{rx5.mods.off}}</span></button></div>`);
        $modal.find(".mods-overview").before(`<button type="button" class="p5-drop" data-mods-action="add">
            <span class="material-symbols-outlined">upload</span><div><b><span>{{rx5.mods.dropTitle}}</span></b><small><span>{{rx5.mods.dropText}}</span></small></div></button>`);
        $modal.attr("data-p5-filter", "all");
        $modal.on("click", "[data-p5-mfilter] button", function () {
            $(this).addClass("on").siblings().removeClass("on");
            $modal.attr("data-p5-filter", this.dataset.f);
        });
        RxModsManager.buildRow = Rx5Pages.Mods.buildRow;
    };

    static buildRow = (file) => {
        const meta = file.meta;
        const status = RxModsManager.statusFor(file);
        const expanded = RxModsManager.expanded.has(file.fileName);
        const locked = RxModsManager.isLocked(file);
        const $row = $("<article>")
            .addClass(`mods-row p5-mod${file.enabled ? "" : " disabled"}${file.valid ? "" : " invalid"}${expanded ? " expanded" : ""}${locked ? " locked" : ""}`)
            .attr("data-mod-file", file.fileName);
        const $icon = $("<div>").addClass("p5-mi");
        const letter = () => $icon.text(String(meta?.name || file.title || "?").trim().charAt(0).toUpperCase());
        const $image = RxModsManager.iconImage(file, letter);
        if ($image) $icon.append($image);
        else letter();
        const $title = $("<b>").text(meta?.name || file.title);
        if (file.modrinth) $title.append($("<span>").addClass("material-symbols-outlined p5-verified").text("verified")
            .attr("title", RxModsManager.message("verified", "Проверено Modrinth: файл совпадает с опубликованным")));
        const $copy = $("<div>").addClass("p5-mt").append($title, $("<small>").attr("title", file.fileName)
            .text([meta?.version ? `v${meta.version}` : "", RxModsManager.readableSize(file.bytes), file.fileName].filter(Boolean).join(" · ")));
        const $status = $("<span>").addClass(`p5-tag ${status.cls}`).text(status.text);
        const button = (cls, icon, title, run) => $("<button>").attr({type: "button", title}).addClass(`p5-ic ${cls}`)
            .append($("<span>").addClass("material-symbols-outlined").text(icon)).on("click", run);
        const $actions = $("<div>").addClass("p5-macts").append(
            button("", expanded ? "expand_less" : "info", RxModsManager.message("info", "Подробнее"), () => RxModsManager.toggleInfo(file.fileName)),
            button(`mods-row-lock${locked ? " active" : ""}`, locked ? "lock" : "lock_open", locked ? RxModsManager.message("unlockUpdates", "Разрешить обновления") : RxModsManager.message("lockUpdates", "Не обновлять этот мод"), () => RxModsManager.toggleLock(file)),
            button("mods-row-delete", "delete", RxModsManager.message("delete", "Удалить"), () => RxModsManager.remove(file.fileName)));
        const $toggle = $("<button>").attr({type: "button", title: file.enabled ? RxModsManager.message("disabled", "Отключён") : RxModsManager.message("enabled", "Включён")})
            .addClass(`p5-tog${file.enabled ? " on" : ""}`).prop("disabled", !file.valid).on("click", () => RxModsManager.toggle(file.fileName));
        $row.append($icon, $copy, $status, $actions, $toggle);
        if (expanded) $row.append(RxModsManager.buildInfo(file));
        return $row;
    };
};

// ---------- Каталог: «Выбор недели» и сетка карточек ----------
Rx5Pages.Catalog = class {
    static slide = 0;
    static slideTimer = 0;
    static swapTimer = 0;

    static mount = () => {
        const $modal = $("#modal-catalog");
        $modal.find("[data-catalog-scroll]").prepend(`<div class="p5-feat" data-p5-feat hidden></div>`);
        RxCatalog.cardHtml = Rx5Pages.Catalog.cardHtml;
        const search = RxCatalog.search;
        RxCatalog.search = async (...args) => {
            const request = search(...args);
            if (!args[0]) Rx5Pages.Catalog.renderFeat();
            const result = await request;
            if (!args[0]) Rx5Pages.Catalog.renderFeat();
            return result;
        };
        $modal.on("click", "[data-p5-slide]", function (event) {
            event.stopPropagation();
            Rx5Pages.Catalog.slide = Number(this.dataset.p5Slide);
            Rx5Pages.Catalog.renderFeat();
        });
        $modal.on("click", "[data-p5-feat-open]", function (event) {
            event.stopPropagation();
            RxCatalog.openDetails(this.dataset.p5FeatOpen);
        });
        document.addEventListener("visibilitychange", Rx5Pages.Catalog.syncCarousel);
        document.addEventListener("showModalEvent", event => {
            if (event.detail?.modal === "catalog") setTimeout(Rx5Pages.Catalog.syncCarousel, 0);
        });
        document.addEventListener("hideModalEvent", event => {
            if (event.detail?.modal === "catalog") Rx5Pages.Catalog.stopCarousel();
        });
    };

    static stopCarousel = () => {
        clearTimeout(Rx5Pages.Catalog.slideTimer);
        clearTimeout(Rx5Pages.Catalog.swapTimer);
        $("#modal-catalog [data-p5-feat] > .out").removeClass("out");
    };

    static syncCarousel = () => {
        Rx5Pages.Catalog.stopCarousel();
        if (document.hidden || !RxModals.isModalShown("catalog") || Rx5Pages.Catalog.featured().length < 2) return;
        Rx5Pages.Catalog.slideTimer = setTimeout(() => {
            if (document.hidden || !RxModals.isModalShown("catalog")) return;
            if (RxCatalog.details) return Rx5Pages.Catalog.syncCarousel();
            Rx5Pages.Catalog.slide++;
            Rx5Pages.Catalog.renderFeat(true);
        }, 7000);
    };

    // Три самых популярных из выдачи (или рекомендованные сборки) — крупно сверху
    static featured = () => {
        if (RxCatalog.state.query || RxCatalog.state.category || RxCatalog.state.favorites) return [];
        const recommended = RxCatalog.state.type === "modpack" ? RxCatalog.recommendedCache.hits : [];
        const items = new Map();
        for (const list of [recommended, RxCatalog.hits.values()]) {
            for (const hit of list) {
                if (!items.has(hit.project_id)) items.set(hit.project_id, hit);
                if (items.size === 3) return [...items.values()];
            }
        }
        return [...items.values()];
    };

    static hue = (text) => RxBlockIcons.hash(text) % 360;

    static renderFeat = (animate = false) => {
        Rx5Pages.Catalog.syncCarousel();
        const $feat = $("#modal-catalog [data-p5-feat]");
        const items = Rx5Pages.Catalog.featured();
        $feat.prop("hidden", items.length === 0);
        if (!items.length) return;
        const index = Rx5Pages.Catalog.slide % items.length;
        const hit = items[index], esc = Rx5.esc;
        const html = `<div class="p5-fslide" style="--h:${Rx5Pages.Catalog.hue(hit.title)}" data-p5-feat-open="${esc(hit.project_id)}">
            <div class="p5-fbig">${hit.icon_url ? `<img src="${esc(hit.icon_url)}" alt=""/>` : esc(String(hit.title).charAt(0))}</div>
            <div class="p5-ftxt"><small>${esc(Rx5.t("catalog.pick"))}</small><b>${esc(hit.title)}</b><p>${esc(hit.description)}</p>
                <div class="p5-frow"><button type="button" class="rx5-pill" data-p5-feat-open="${esc(hit.project_id)}"><span>${esc(Rx5.t("catalog.more"))}</span></button>
                <span class="p5-fmeta"><span class="material-symbols-outlined">download</span>${RxCatalog.compact(hit.downloads)}</span></div></div>
            <div class="p5-fdots">${items.map((_, i) => `<i class="${i === index ? "on" : ""}" data-p5-slide="${i}"></i>`).join("")}</div>
        </div>`;
        // Тот же слайд не перерисовываем: картинка мигала при каждом поиске
        if (!animate) {
            if ($feat.data("slide") !== html || !$feat.children().length) $feat.data("slide", html).html(html);
            return;
        }
        $feat.children().addClass("out");
        Rx5Pages.Catalog.swapTimer = setTimeout(() => $feat.data("slide", html).html(html), 300);
    };

    static cardHtml = (hit) => {
        const esc = Rx5.esc;
        const type = RxCatalog.state.type;
        const icon = hit.icon_url
            ? `<img src="${esc(hit.icon_url)}" alt="" loading="lazy"/>`
            : `<span class="p5-letter" style="--h:${Rx5Pages.Catalog.hue(hit.title)}">${esc(String(hit.title || "?").charAt(0))}</span>`;
        const game = type === "modpack" ? RxCatalog.latestGameVersion(hit) : "";
        const skip = ["fabric", "forge", "neoforge", "quilt", "minecraft", "iris", "optifine", "vanilla", "canvas", "datapack"];
        const tags = (hit.display_categories || hit.categories || []).filter(tag => !skip.includes(tag)).slice(0, 3);
        const installed = type === "modpack" && RxCatalog.installed.has(hit.project_id) ? `<em class="ok">${esc(RxCatalog.t("inInstances"))}</em>`
            : hit.misfit ? `<em class="misfit">${esc(MESSAGES.favorites.misfit.replace("{0}", RxCatalog.target()?.game || ""))}</em>` : "";
        return `<article class="mc-card cat-card p5-ci" data-project="${esc(hit.project_id)}" title="${esc(RxCatalog.t("details"))}">
            <div class="p5-ci-top">
                <div class="mc-icon p5-cicon">${icon}</div>
                <div class="p5-ci-copy"><b>${esc(hit.title)}</b>${hit.author ? `<span class="p5-au">${esc(hit.author)}</span>` : ""}<p>${esc(hit.description)}</p></div>
            </div>
            <div class="p5-tags">${installed}${tags.map(tag => `<em>${esc(RxCatalog.categoryName(tag))}</em>`).join("")}${game ? `<em>${esc(game)}</em>` : ""}</div>
            <div class="mc-actions p5-cf">
                ${RxCatalog.buttonHtml(hit.project_id)}
                <small><span class="material-symbols-outlined">download</span>${RxCatalog.compact(hit.downloads)}</small>
                ${RxFavorites.buttonHtml(hit.project_id)}
                <button class="transparent mc-open p5-ic" data-catalog-open="${esc(hit.project_id)}" title="Modrinth"><span class="material-symbols-outlined">open_in_new</span></button>
            </div>
        </article>`;
    };
};

// ---------- Создание и настройка сборки: большое окно, слева поля, справа карточка с блоком и сводкой ----------
Rx5Pages.CreatePack = class {
    static mount = () => {
        const $dialog = $("#modal-instances [data-instance-dialog]");
        const $box = $dialog.find(".inst-dialog");
        if (!$box.length || $box.hasClass("p5-create")) return;
        $box.addClass("p5-create");
        // Левая колонка — все прежние поля; справа — карточка; действия — внизу карточки
        const $main = $(`<div class="p5-cmain"></div>`);
        $box.children().not(".inst-dialog-actions, .inst-dialog-icon").appendTo($main);
        const $side = $(`<aside class="p5-cside">
            <button type="button" class="p5-cart" data-p5-cpic title="${Rx5.esc(Rx5.t("create.changePic"))}"><i data-p5-cart></i><span class="p5-cart-edit"><span class="material-symbols-outlined">edit</span></span></button>
            <b class="p5-cname" data-p5-cname></b>
            <div class="p5-crows">
                <div><span>${Rx5.esc(Rx5.t("create.version"))}</span><b data-p5-cver>—</b></div>
                <div><span>${Rx5.esc(Rx5.t("create.loader"))}</span><b data-p5-cloader>—</b></div>
                <div><span>${Rx5.esc(Rx5.t("create.memory"))}</span><b data-p5-cmem>—</b></div>
            </div>
            <div class="p5-cpics">
                <button type="button" class="rx5-pill sm ghost" data-p5-cpic><span class="material-symbols-outlined">view_in_ar</span><span>${Rx5.esc(Rx5.t("create.changePic"))}</span></button>
            </div>
        </aside>`);
        const $icons = $box.find(".inst-dialog-icon");
        $side.find(".p5-cpics").append($icons.children());
        $icons.remove();
        $side.append($box.find(".inst-dialog-actions"));
        $box.append($main, $side);
        $box.prepend(`<button type="button" class="rx5-cb p5-cclose" data-instance-cancel aria-label="${Rx5.esc(MESSAGES.instances.cancel)}"><span class="material-symbols-outlined">close</span></button>`);

        // Выбор блока — отдельное большое окно поверх
        const $pick = $dialog.find("[data-block-pick]");
        const $picker = $(`<div class="p5-bpick" data-p5-bpick hidden>
            <div class="p5-bpick-head">
                <div><h2>${Rx5.esc(Rx5.t("create.picTitle"))}</h2><p>${Rx5.esc(Rx5.t("create.picSub"))}</p></div>
                <button type="button" class="rx5-pill" data-p5-bdone><span>${Rx5.esc(Rx5.t("create.done"))}</span></button>
            </div>
        </div>`);
        $picker.append($pick);
        $dialog.append($picker);

        $dialog.on("click", "[data-p5-cpic]", () => {
            // Блоков ещё нет — пробуем получить их снова, окно само обновится, когда они появятся
            if (!RxBlockIcons.ready && !RxBlockIcons.loading) {
                RxBlockIcons.init().then(ready => { if (!ready) RxBlockIcons.renderPicker(RxBlockIcons.pending); });
                RxBlockIcons.renderPicker(RxBlockIcons.pending);
            }
            $picker.prop("hidden", false);
            $picker.find(".block-pick.on")[0]?.scrollIntoView({block: "nearest"});
            Rx5.sfx.open();
        });
        $dialog.on("click", "[data-p5-bdone]", () => $picker.prop("hidden", true));
        // Двойной клик по блоку — выбрать и закрыть
        $dialog.on("dblclick", "[data-block-icon]", () => $picker.prop("hidden", true));
        $dialog.on("click", "[data-block-icon]", () => setTimeout(Rx5Pages.CreatePack.sync, 0));
        $dialog.on("input change", "[data-instance-name], [data-instance-version], [data-instance-memory-mode], [data-instance-memory]", Rx5Pages.CreatePack.sync);

        const open = RxInstancesUI.openDialog;
        RxInstancesUI.openDialog = (...args) => {
            const result = open(...args);
            $picker.prop("hidden", true);
            Rx5Pages.CreatePack.sync();
            return result;
        };
        const changeIcon = RxInstancesUI.changeIcon;
        RxInstancesUI.changeIcon = async (...args) => {
            const result = await changeIcon(...args);
            Rx5Pages.CreatePack.sync();
            return result;
        };
    };

    // Карточка справа повторяет то, что выбрано слева
    static sync = () => {
        const $dialog = $("#modal-instances [data-instance-dialog]");
        const id = RxInstancesUI.editingId;
        const instance = id ? RxPacks.getModpackManifest(id) : null;
        let art = RxBlockIcons.pending ? RxBlockIcons.url(RxBlockIcons.pending) : "";
        if (!art && instance) art = RxInstancesUI.iconFor({...instance, id});
        if (!art) art = RxBlockIcons.url("grass_block") || "assets/icon.png";
        $dialog.find("[data-p5-cart]").css("background-image", `url('${art}')`)
            .toggleClass("own", !RxBlockIcons.pending && Boolean(instance) && !(instance.icon === "pack" && instance.blockIcon));
        $dialog.find("[data-p5-cname]").text(String($dialog.find("[data-instance-name]").val() || "").trim() || Rx5.t("create.unnamed"));
        const versionId = $dialog.find("[data-instance-version]").val() || "";
        let number = "—", loader = "—";
        try {
            const parsed = RxVersionsManager.parseVersionID(versionId);
            const version = RxVersionsUI.allVersions.find(ver => ver.id === versionId);
            number = version?.version || parsed.name || "—";
            loader = RxVersionsUI.TYPE_LABELS[parsed.type] || parsed.type || "—";
        } catch (_) {}
        $dialog.find("[data-p5-cver]").text(number);
        $dialog.find("[data-p5-cloader]").text(loader);
        const mode = $dialog.find("[data-instance-memory-mode]").val();
        const mb = Number($dialog.find("[data-instance-memory]").val()) || 0;
        $dialog.find("[data-p5-cmem]").text(mode === "manual" && mb ? `${(mb / 1024).toFixed(mb % 1024 ? 1 : 0)} ${Rx5.t("units.gb", "ГБ")}`
            : $dialog.find("[data-instance-memory-mode] option:selected").text() || "—");
    };
};

// ---------- Консоль как в прототипе: «Игра / Лаунчер / Прошлые запуски», фильтр уровнями, ровный лог ----------
Rx5Pages.Console = class {
    static mount = () => {
        const $modal = $("#modal-console");
        if (!$modal.length || $modal.hasClass("p5-console")) return;
        $modal.addClass("p5-console");
        const t = (key) => Rx5.esc(Rx5.t(`console.${key}`));
        $modal.find(".console-header").append(`<div class="rx5-minis p5-csrc" data-p5-csrc>
            <button type="button" data-src="game"><span>${t("game")}</span></button>
            <button type="button" data-src="launcher"><span>${t("launcher")}</span></button>
            <button type="button" data-src="history"><span>${t("history")}</span></button>
        </div>`);
        $modal.find(".console-search").after(`<div class="rx5-minis p5-cfilt" data-p5-cfilt>
            <button type="button" data-f="all" class="on"><span>${t("all")}</span></button>
            <button type="button" data-f="game"><span>${t("gameOnly")}</span></button>
            <button type="button" data-f="warn"><span>${t("warn")}</span></button>
            <button type="button" data-f="error"><span>${t("error")}</span></button>
        </div><i class="p5-cspacer"></i>`);
        // «Поделиться логом» (mclo.gs) — главная кнопка справа, как в прототипе
        $modal.find('[data-console-action="mclogs"]').addClass("p5-cshare").find("span:last-child").text(Rx5.t("console.share"));
        $modal.find('[data-console-action="copy"]').after($modal.find('[data-console-action="mclogs"]'));

        const pick = (value) => {
            const select = $modal.find("[data-console-source]")[0];
            if (!select || ![...select.options].some(option => option.value === value)) return;
            select.value = value;
            RxSelect.refresh(select);
            $(select).trigger("change");
        };
        $modal.on("click", "[data-p5-csrc] button", function () {
            const running = [...RxGameLogs.running.values()];
            const history = RxGameLogs.history(RxConsoleUI.sort);
            if (this.dataset.src === "launcher") pick("launcher");
            else if (this.dataset.src === "game") pick((running[running.length - 1] || history[0])?.id);
            else if (history[0]) pick(RxConsoleUI.current() !== "launcher" && !RxGameLogs.running.has(RxConsoleUI.current()) ? RxConsoleUI.current() : history[0].id);
        });
        $modal.on("click", "[data-p5-cfilt] button", function () {
            $(this).addClass("on").siblings().removeClass("on");
            const select = $modal.find("[data-console-filter]")[0];
            select.value = this.dataset.f;
            RxSelect.refresh(select);
            $(select).trigger("change");
        });
        const renderSources = RxConsoleUI.renderSources;
        RxConsoleUI.renderSources = (...args) => {
            const result = renderSources(...args);
            Rx5Pages.Console.sync();
            return result;
        };
        Rx5Pages.Console.sync();
    };

    // Подсветить источник; список прошлых запусков виден только в режиме «Прошлые запуски»
    static sync = () => {
        const $modal = $("#modal-console");
        const current = RxConsoleUI.current();
        const running = RxGameLogs.running.has(current);
        const mode = current === "launcher" ? "launcher" : running ? "game" : "history";
        const hasHistory = RxGameLogs.history(RxConsoleUI.sort).length > 0;
        $modal.find("[data-p5-csrc] button").each(function () {
            this.classList.toggle("on", this.dataset.src === mode);
            this.disabled = this.dataset.src === "game" ? !RxGameLogs.running.size && !hasHistory : this.dataset.src === "history" ? !hasHistory : false;
        });
        $modal.attr("data-p5-mode", mode);
        const filter = String($modal.find("[data-console-filter]").val() || "all");
        $modal.find("[data-p5-cfilt] button").each(function () { this.classList.toggle("on", this.dataset.f === filter); });
    };
};

// ---------- Профили игроков: экран «Кто играет?», как на консоли — крупные лица сеткой ----------
Rx5Pages.Who = class {
    static mount = () => {
        const $modal = $("#modal-accounts");
        if (!$modal.length || $modal.hasClass("p5-who")) return;
        $modal.addClass("p5-who");
        $modal.find(".accounts-heading").html(`<div><h2>${Rx5.esc(Rx5.t("who.title"))}</h2><p>${Rx5.esc(Rx5.t("who.sub"))}</p></div>
            <button type="button" class="rx5-cb p5-whoclose" aria-label="${Rx5.esc(MESSAGES.commons?.close || "Close")}"><span class="material-symbols-outlined">close</span></button>`);
        $modal.on("click", ".p5-whoclose", () => RxModals.hideModal("accounts"));
        // В сетке порядок не перетаскивается (он был для вертикального списка): нажатие просто выбирает профиль
        let press = null;
        RxAccountsUI.onPointerDown = (event) => {
            if (event.button !== 0) return;
            const row = event.currentTarget;
            if ($(event.target).closest(".acc-actions, .acc-rename").length || row.classList.contains("editing")) return;
            press = {row, id: event.pointerId, x: event.clientX, y: event.clientY};
        };
        document.addEventListener("pointerup", event => {
            if (!press || event.pointerId !== press.id) return;
            const {row, x, y} = press;
            press = null;
            if (row.isConnected && RxModals.isModalShown("accounts") && Math.hypot(event.clientX - x, event.clientY - y) < 8) {
                RxAccountsUI.selectAccount(row.dataset.uuid);
            }
        });
        document.addEventListener("pointercancel", event => {
            if (press?.id === event.pointerId) press = null;
        });
        window.addEventListener("blur", () => { press = null; });
    };
};

// ---------- Текст песни на главной: строки как в Apple Music, но свободно по пустому месту экрана ----------
// Каждая новая строка встаёт в новое свободное место, с наклоном и изгибом; слова появляются по одному
// и загораются по ходу строки; старая строка растворяется вверх. Включается в настройках (homeLyrics)
Rx5Pages.Lyrics = class {
    static index = -1;
    static key = "";
    static last = null;
    static timers = [];

    static enabled = () => RxConfig.read("homeLyrics", true) !== false && RxMediaIsland.enabled();

    static mount = () => {
        $("#modal-content").prepend(`<div class="p5-lyrics" data-p5-lyrics aria-hidden="true"></div>`);
        setInterval(Rx5Pages.Lyrics.tick, 200);
        $(document).on("change", '[data-setting="homeLyrics"] input', () => Rx5Pages.Lyrics.clear());
    };

    // Текущая строка: та же логика, что у острова (двоичный поиск по времени)
    static current = () => {
        const track = RxMediaIsland.track;
        if (!track || !track.playing) return null;
        const lines = RxMediaIsland.lyrics.get(track.key)?.lines || [];
        if (!lines.length) return null;
        const position = RxMediaIsland.position() + RxMediaIsland.LEAD_MS;
        let low = 0, high = lines.length - 1, found = -1;
        while (low <= high) {
            const middle = (low + high) >> 1;
            if (lines[middle].ms <= position) { found = middle; low = middle + 1; } else high = middle - 1;
        }
        if (found < 0) return null;
        const next = lines[found + 1];
        return {key: track.key, index: found, text: String(lines[found].text || "").trim(), duration: next ? Math.max(1200, next.ms - lines[found].ms) : 4000};
    };

    static tick = () => {
        const visible = Rx5Pages.Lyrics.enabled() && !document.hidden && RxModals.currentModalName() === "content"
            && !document.body.classList.contains("rx5-onboarding");
        const line = visible ? Rx5Pages.Lyrics.current() : null;
        if (!line || !line.text || line.text === "♪") {
            if (Rx5Pages.Lyrics.index !== -1) Rx5Pages.Lyrics.clear();
            return;
        }
        if (line.key === Rx5Pages.Lyrics.key && line.index === Rx5Pages.Lyrics.index) return;
        Rx5Pages.Lyrics.key = line.key;
        Rx5Pages.Lyrics.index = line.index;
        Rx5Pages.Lyrics.show(line);
    };

    static clear = () => {
        Rx5Pages.Lyrics.index = -1;
        Rx5Pages.Lyrics.timers.forEach(clearTimeout);
        Rx5Pages.Lyrics.timers = [];
        $("[data-p5-lyrics] .p5-lyr").addClass("out");
        setTimeout(() => $("[data-p5-lyrics] .p5-lyr.out").remove(), 900);
        Rx5Pages.Lyrics.last = null;
    };

    // Свободное место главной: справа от названия сборки, между рядом плиток и карточками; новое место — подальше от прошлого
    static place = (width, height) => {
        const box = document.querySelector("[data-p5-lyrics]").getBoundingClientRect();
        // Над названием сборки: нижняя граница — верх блока с названием, с запасом под изгиб строки
        const hero = document.querySelector("#modal-content [data-rx5-hero]")?.getBoundingClientRect();
        const floor = hero ? hero.top - box.top - 30 : box.height * .55;
        const left = box.width * .34, right = box.width - 60 - width, top = box.height * .22, bottom = Math.max(top, floor - height);
        let best = null;
        for (let i = 0; i < 12; i++) {
            const spot = {x: left + Math.random() * Math.max(1, right - left), y: top + Math.random() * Math.max(1, bottom - top)};
            const far = Rx5Pages.Lyrics.last ? Math.hypot(spot.x - Rx5Pages.Lyrics.last.x, spot.y - Rx5Pages.Lyrics.last.y) : 999;
            if (!best || far > best.far) best = {...spot, far};
            if (far > 260) break;
        }
        Rx5Pages.Lyrics.last = best;
        return best;
    };

    static show = (line) => {
        const $layer = $("[data-p5-lyrics]");
        Rx5Pages.Lyrics.timers.forEach(clearTimeout);
        Rx5Pages.Lyrics.timers = [];
        $layer.find(".p5-lyr").addClass("out");
        setTimeout(() => $layer.find(".p5-lyr.out").remove(), 900);

        const words = line.text.split(/\s+/).filter(Boolean);
        const size = words.join(" ").length > 42 ? 36 : words.join(" ").length > 24 ? 44 : 54;
        const curve = RxConfig.read("homeLyricsCurve", true) !== false;
        const scale = ({s: .8, m: 1, l: 1.22})[RxConfig.read("homeLyricsSize", "m")] || 1;
        const tilt = curve ? (Math.random() * 12 - 6).toFixed(1) : 0;
        const arc = curve ? (Math.random() < .5 ? -1 : 1) * (10 + Math.random() * 18) : 0;
        const el = document.createElement("div");
        el.className = "p5-lyr";
        el.style.fontSize = `${Math.round(size * scale * Number($layer.attr("data-scale") || 1))}px`;
        el.style.setProperty("--tilt", `${tilt}deg`);
        words.forEach((word, i) => {
            const t = words.length > 1 ? i / (words.length - 1) : .5;
            const span = document.createElement("span");
            span.textContent = word;
            // Изгиб: слова идут по дуге, каждое чуть повёрнуто вдоль неё
            span.style.setProperty("--y", `${(Math.sin(t * Math.PI) * arc).toFixed(1)}px`);
            span.style.setProperty("--r", `${(Math.cos(t * Math.PI) * arc * -.18).toFixed(1)}deg`);
            span.style.animationDelay = `${i * 70}ms`;
            el.appendChild(span);
        });
        $layer.append(el);
        el.style.maxWidth = `${$layer.width() * .52}px`;
        const width = Math.min(el.offsetWidth, $layer.width() * .52);
        const spot = Rx5Pages.Lyrics.place(width, el.offsetHeight);
        el.style.left = `${spot.x}px`;
        el.style.top = `${spot.y}px`;
        // Слова загораются по ходу строки, как караоке (выключено — вся строка горит сразу)
        if (RxConfig.read("homeLyricsKaraoke", true) === false) return [...el.children].forEach(span => span.classList.add("lit"));
        const spans = el.children, step = line.duration * .85 / Math.max(1, spans.length);
        [...spans].forEach((span, i) => Rx5Pages.Lyrics.timers.push(setTimeout(() => span.classList.add("lit"), 160 + i * step)));
    };
};

// ---------- Шрифт текста песни: «Топ RxLauncher» сверху и все шрифты компьютера с русским и английским ----------
Rx5Pages.LyricsFont = class {
    // Топ: шрифт → как он смотрится лучше всего (насыщенность, курсив, масштаб — у Gabriola маленький глаз букв)
    static TOP = [
        {family: "Unbounded", weight: 600},
        {family: "Manrope", weight: 800},
        {family: "Segoe Script", weight: 700},
        {family: "Segoe Print", weight: 700},
        {family: "Gabriola", weight: 400, scale: 1.8},
        {family: "Georgia", weight: 700, style: "italic"},
        {family: "Constantia", weight: 700, style: "italic"},
        {family: "Bahnschrift", weight: 700},
        {family: "Segoe UI Variable Display", weight: 700},
        {family: "Candara", weight: 700},
        {family: "Cambria", weight: 700, style: "italic"},
        {family: "Comic Sans MS", weight: 700}
    ];
    // Старые значения настройки (до выбора конкретного шрифта)
    static LEGACY = {unbounded: "Unbounded", script: "Segoe Script", calli: "Gabriola", serif: "Georgia"};
    static SAMPLE = "Привет, ночь · Hello, night";
    // Иероглифические и значковые шрифты: кириллица в них есть, но для текста песни они не годятся
    static SKIP = /MingLiU|SimSun|SimHei|KaiTi|FangSong|DengXian|YaHei|JhengHei|Yu Gothic|Yu Mincho|Meiryo|MS Gothic|MS PGothic|MS UI Gothic|MS Mincho|Malgun|Gulim|Batang|Dotum|Gungsuh|Yi Baiti|ExtB|Symbol|Wingdings|Webdings|Marlett|Emoji|MDL2|Fluent Icons|HoloLens|Material|Fira Code|Himalaya|PhagsPa|Mongolian|Javanese|Myanmar|Tai Le|Tai Lue|Historic|Cambria Math/i;
    static all = [];
    static canvas = null;

    static family = () => {
        const saved = String(RxConfig.read("homeLyricsFont", "Unbounded") || "Unbounded");
        return Rx5Pages.LyricsFont.LEGACY[saved] || saved;
    };
    static tune = (family) => Rx5Pages.LyricsFont.TOP.find(font => font.family === family) || {family, weight: 700};
    static css = (family) => `"${String(family).replace(/["\\]/g, "")}", Manrope, sans-serif`;

    // Есть ли в шрифте и кириллица, и латиница: текст в нём должен мериться иначе, чем в запасном шрифте
    static supports = (family) => {
        const ctx = (Rx5Pages.LyricsFont.canvas ||= document.createElement("canvas")).getContext("2d");
        const differs = (text) => ["monospace", "serif"].some(fallback => {
            ctx.font = `40px ${fallback}`;
            const base = ctx.measureText(text).width;
            ctx.font = `40px "${family}", ${fallback}`;
            return Math.abs(ctx.measureText(text).width - base) > .5;
        });
        return differs("Жизнь щёлк ЮЯФЭ ёжик") && differs("Quick brown fox WAVY");
    };

    // Применить шрифт к строкам на главной
    static apply = () => {
        const font = Rx5Pages.LyricsFont.tune(Rx5Pages.LyricsFont.family());
        const layer = document.querySelector("[data-p5-lyrics]");
        if (!layer) return;
        layer.style.setProperty("--lyr-font", Rx5Pages.LyricsFont.css(font.family));
        layer.style.setProperty("--lyr-weight", String(font.weight || 700));
        layer.style.setProperty("--lyr-style", font.style || "normal");
        layer.dataset.scale = String(font.scale || 1);
    };

    static pick = (family) => {
        RxConfig.write("homeLyricsFont", family);
        Rx5Pages.LyricsFont.apply();
        Rx5Pages.LyricsFont.mark();
        Rx5.sfx.swipe();
    };

    static mark = () => {
        const family = Rx5Pages.LyricsFont.family();
        $("[data-p5-lyrfont] [data-lf]").each(function () { this.classList.toggle("on", this.dataset.lf === family); });
    };

    static card = (font, big) => `<button type="button" class="${big ? "p5-lf-card" : "p5-lf-row"}" data-lf="${Rx5.esc(font.family)}" title="${Rx5.esc(font.family)}">
        <span class="p5-lf-name">${Rx5.esc(font.family)}</span>
        <span class="p5-lf-sample" style="font-family:${Rx5.esc(Rx5Pages.LyricsFont.css(font.family))};font-weight:${font.weight || 700};font-style:${font.style || "normal"};--s:${font.scale ? Math.min(font.scale, 1.5) : 1}">${Rx5.esc(Rx5Pages.LyricsFont.SAMPLE)}</span>
        <span class="material-symbols-outlined p5-lf-check">check</span>
    </button>`;

    static renderAll = () => {
        const query = String($("[data-p5-lf-search]").val() || "").trim().toLowerCase();
        const list = Rx5Pages.LyricsFont.all.filter(family => !query || family.toLowerCase().includes(query)).slice(0, 80);
        $("[data-p5-lf-all]").html(list.length ? list.map(family => Rx5Pages.LyricsFont.card({family, weight: 700}, false)).join("")
            : `<p class="p5-lf-empty">${Rx5.esc(Rx5.t("lyricsFont.empty"))}</p>`);
        Rx5Pages.LyricsFont.mark();
    };

    static render = async () => {
        const $root = $("[data-p5-lyrfont]");
        if (!$root.length) return;
        await document.fonts.load('40px "Unbounded"', "Жизнь Quick").catch(() => {});
        const top = Rx5Pages.LyricsFont.TOP.filter(font => Rx5Pages.LyricsFont.supports(font.family));
        $root.html(`<div class="p5-lf-sec"><span class="material-symbols-outlined">workspace_premium</span><span>${Rx5.esc(Rx5.t("lyricsFont.top"))}</span></div>
            <div class="p5-lf-grid">${top.map(font => Rx5Pages.LyricsFont.card(font, true)).join("")}</div>
            <div class="p5-lf-sec"><span class="material-symbols-outlined">font_download</span><span>${Rx5.esc(Rx5.t("lyricsFont.all"))}</span>
                <label class="p5-lf-search"><span class="material-symbols-outlined">search</span><input type="text" spellcheck="false" data-p5-lf-search placeholder="${Rx5.esc(Rx5.t("lyricsFont.search"))}"/></label></div>
            <div class="p5-lf-list" data-p5-lf-all><p class="p5-lf-empty">…</p></div>`);
        Rx5Pages.LyricsFont.mark();
        // Шрифты компьютера: только с русскими и английскими буквами, без повторов и без тех, что уже в топе
        let fonts = [];
        try { fonts = await RxUI.getFontsAvailable(); } catch (_) {}
        const inTop = new Set(top.map(font => font.family));
        // Шрифтов бывает несколько сотен: проверяем порциями, чтобы окно не замирало
        const candidates = [...new Set(fonts)].filter(family => family && !inTop.has(family) && !Rx5Pages.LyricsFont.SKIP.test(family));
        const usable = [];
        let started = performance.now();
        for (const family of candidates) {
            if (Rx5Pages.LyricsFont.supports(family)) usable.push(family);
            if (performance.now() - started < 10) continue;
            await new Promise(resolve => setTimeout(resolve));
            started = performance.now();
        }
        Rx5Pages.LyricsFont.all = usable.sort((a, b) => a.localeCompare(b));
        Rx5Pages.LyricsFont.renderAll();
    };

    static mount = () => {
        Rx5Pages.LyricsFont.apply();
        $(document).on("click", "[data-p5-lyrfont] [data-lf]", function () { Rx5Pages.LyricsFont.pick(this.dataset.lf); });
        $(document).on("input", "[data-p5-lf-search]", Rx5Pages.LyricsFont.renderAll);
        const markSize = () => {
            const size = RxConfig.read("homeLyricsSize", "m");
            $("[data-p5-lyrsize] button").each(function () { this.classList.toggle("on", this.dataset.size === size); });
        };
        markSize();
        $(document).on("click", "[data-p5-lyrsize] button", function () {
            RxConfig.write("homeLyricsSize", this.dataset.size);
            markSize();
            Rx5.sfx.swipe();
        });
        // Список строится, когда открывают «Музыку» (шрифты компьютера запрашиваются один раз)
        let rendered = false;
        const show = Rx5Pages.Settings.show;
        Rx5Pages.Settings.show = (key, ...rest) => {
            const result = show(key, ...rest);
            if (key === "music" && !rendered) {
                rendered = true;
                Rx5Pages.LyricsFont.render();
            }
            return result;
        };
    };
};

// Остров с музыкой — на главной, в ряду кнопок рядом с «⋯», а не в шапке
Rx5Pages.Island = class {
    static mount = () => {
        const $island = $("[data-media-island]");
        const $acts = $(".rx5-acts");
        if ($island.length && $acts.length) $acts.append($island);
    };
};

Rx5Pages.mount = () => {
    for (const page of ["Settings", "Packs", "CreatePack", "Mods", "Catalog", "About", "Console", "Island", "Who", "Lyrics", "LyricsFont"]) {
        try { Rx5Pages[page].mount(); } catch (error) { RxCollector.writeLog(`Rx5Pages: ${page} mount failed [error=${error?.stack || error}]`); }
    }
};
