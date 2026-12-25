class RxVersionsUI {
    static offlineNoticeShown = false;
    static offlineRetried = false;
    static allVersions = [];
    static loaderTab = "all";
    static sortMode = "newest";
    static searchTimer = 0;
    static loadGeneration = 0;
    static renderGeneration = 0;
    static renderRaf = 0;

    static LOADER_TABS = [
        {id: "all", label: () => MESSAGES.versions.all},
        {id: "vanilla", label: () => "Vanilla"},
        {id: "fabric", label: () => "Fabric"},
        {id: "forge", label: () => "Forge"},
        {id: "neoforge", label: () => "NeoForge"},
        {id: "quilt", label: () => "Quilt"},
        {id: "forgeOptiFine", label: () => "OptiFine"},
        {id: "horizon", label: () => "Horizon (Rust)"},
        {id: "custom", label: () => MESSAGES.versions.custom},
        {id: "pack", label: () => MESSAGES.versions.pack}
    ];

    static TYPE_LABELS = {
        vanilla: "Vanilla", fabric: "Fabric", forge: "Forge", neoforge: "NeoForge",
        quilt: "Quilt", forgeOptiFine: "Forge + OptiFine", horizon: "Horizon · Rust"
    };

    static init = () => {
        const $modal = $("#modal-versions");
        RxVersionsUI.sortMode = RxConfig.read("versionsSort", "newest");
        RxVersionsUI.loaderTab = RxConfig.read("versionsLoaderTab", "all");
        $modal.find("[data-versions-sort]").val(RxVersionsUI.sortMode).on("change", function () {
            RxVersionsUI.sortMode = $(this).val();
            RxConfig.write("versionsSort", RxVersionsUI.sortMode);
            RxVersionsUI.render();
        });

        $modal.find("input.search").on("input", () => {
            clearTimeout(RxVersionsUI.searchTimer);
            RxVersionsUI.searchTimer = setTimeout(RxVersionsUI.render, 100);
        }).on("keydown", (e) => {
            if (e.key !== "Enter") return;
            if (RxVersionsUI.searchTimer) RxVersionsUI.render();
            $modal.find(".versions-list .item").first().trigger("click");
        });

        // Типы vanilla меняют загружаемый список, избранные/установленные — только фильтр
        $modal.find("#versionTypeSelect .chip").on("click", function () {
            $(this).toggleClass("active");
            if (["favorite", "installed"].includes($(this).data("type"))) RxVersionsUI.render();
            else RxVersionsUI.loadVersions();
        });

        $modal.find("[data-versions-tabs]").on("click", ".vp-tab", function () {
            RxVersionsUI.loaderTab = $(this).attr("data-tab");
            RxConfig.write("versionsLoaderTab", RxVersionsUI.loaderTab);
            RxVersionsUI.render();
        });

        const $list = $modal.find(".versions-list");
        $list.on("click", ".item", function () {
            const versionId = $(this).attr("data-version");
            $list.find(".item.active").removeClass("active");
            $(this).addClass("active");
            RxVersionsManager.setActiveVersion(versionId);
            RxVersionsUI.clearSearch();
            RxModals.hideModal("versions");
        });
        $list.on("click", ".favorite", function (e) {
            e.stopPropagation();
            const versionId = $(this).closest(".item").attr("data-version");
            RxVersionsManager.addOrRemoveFavorite(versionId);
            $(this).toggleClass("active");
            if (RxVersionsUI.sortMode === "favorites" || RxVersionsUI.isChipActive("favorite")) RxVersionsUI.render();
        });
        $list.on("click", ".vp-delete", async function (e) {
            e.stopPropagation();
            const $button = $(this);
            // Двойное нажатие: первое — подтверждение
            if (!$button.hasClass("confirm")) {
                $button.addClass("confirm").attr("title", MESSAGES.versions.deleteConfirm);
                setTimeout(() => $button.removeClass("confirm"), 3000);
                return;
            }
            const versionId = $button.closest(".item").attr("data-version");
            const name = RxVersionsManager.parseVersionID(versionId).name;
            if (await RxCustomVersions.remove(name)) {
                if (RxVersionsManager.getActiveVersion() === versionId) RxConfig.write("activeVersion", "none");
                RxToasts.create(MESSAGES.versions.deleted, "delete", name);
                RxVersionsUI.loadVersions();
            } else {
                RxToasts.create(MESSAGES.versions.errDelete, "error", name, "error");
            }
        });

        // Своя версия: меню «папка / файл»
        const $menu = $modal.find(".vp-add-menu");
        $modal.find("[data-versions-add]").on("click", (e) => {
            e.stopPropagation();
            $menu.prop("hidden", !$menu.prop("hidden"));
        });
        $modal.on("click", (e) => {
            if (!$(e.target).closest(".vp-add").length) $menu.prop("hidden", true);
        });
        $modal.find("[data-versions-import]").on("click", async function () {
            $menu.prop("hidden", true);
            const folder = $(this).attr("data-versions-import") === "folder";
            const result = await ipcRenderer.invoke("open-dialog", folder
                ? {properties: ["openDirectory"]}
                : {properties: ["openFile"], filters: [{name: "Minecraft version", extensions: ["json", "zip"]}]});
            if (Array.isArray(result) && result[0]) RxVersionsUI.importCustom([result[0]]);
        });

        // Закрыть: крестик или Esc (Esc сначала закрывает меню «Своя версия»)
        $modal.find("[data-versions-close]").on("click", () => RxModals.hideModal("versions"));
        window.addEventListener("keydown", (e) => {
            if (e.key !== "Escape" || !RxModals.isModalShown("versions") || $menu.prop("hidden")) return;
            e.stopPropagation(); // на фазе захвата: общий обработчик Esc не закроет всё окно
            $menu.prop("hidden", true);
        }, true);

        RxVersionsUI.bindDragAndDrop($modal);
    };

    static bindDragAndDrop = ($modal) => {
        const $drop = $modal.find(".vp-drop");
        const hasFiles = (e) => [...(e.originalEvent?.dataTransfer?.types || [])].includes("Files");
        let depth = 0;
        $modal.on("dragenter", (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth++;
            $drop.prop("hidden", false);
        }).on("dragover", (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            e.originalEvent.dataTransfer.dropEffect = "copy";
        }).on("dragleave", (e) => {
            if (!hasFiles(e)) return;
            depth = Math.max(0, depth - 1);
            if (depth === 0) $drop.prop("hidden", true);
        }).on("drop", (e) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth = 0;
            $drop.prop("hidden", true);
            const {webUtils} = require("electron");
            const paths = [...e.originalEvent.dataTransfer.files].map(file => {
                try { return webUtils.getPathForFile(file); } catch (_) { return ""; }
            }).filter(Boolean);
            if (paths.length) RxVersionsUI.importCustom(paths);
        });
    };

    static importCustom = async (paths) => {
        let lastImported = "";
        for (const sourcePath of paths) {
            const result = await RxCustomVersions.importFrom(sourcePath);
            if (result.ok) {
                lastImported = result.name;
                RxToasts.create(MESSAGES.versions.imported, "add_circle", result.name, "success");
            } else {
                const messages = {
                    noManifest: MESSAGES.versions.errNoManifest,
                    exists: MESSAGES.versions.errExists.replace("{0}", result.name || ""),
                    unsupported: MESSAGES.versions.errUnsupported
                };
                RxToasts.create(messages[result.error] || MESSAGES.versions.errFailed, "error", path.basename(sourcePath), "error");
            }
        }
        if (lastImported) {
            RxVersionsUI.loaderTab = "custom";
            RxConfig.write("activeVersion", `custom-${lastImported}`);
            await RxVersionsUI.loadVersions();
        }
    };

    // Открыть UI версий
    static open = () => {
        if (RxModals.isModalShown("versions")) {
            return RxModals.hideModal("versions");
        }
        RxVersionsUI.position();
        return RxModals.showModal("versions");
    }

    // Окно появляется над кнопкой выбора версии
    static position = () => {
        const anchor = document.querySelector("#versionSelect:not([style*='display: none'])") || document.querySelector("#versionSelectPlaceholder");
        if (!anchor) return;
        const rect = anchor.getBoundingClientRect();
        if (!rect.width) return;
        const width = Math.min(780, window.innerWidth - rect.left - 24);
        $("#modal-versions").css({
            left: `${Math.max(12, rect.left)}px`,
            bottom: `${Math.max(12, window.innerHeight - rect.top + 10)}px`,
            width: `${Math.max(520, width)}px`
        });
    };

    // Загрузить список версий в UI (мгновенно из кэша/диска, затем тихое обновление из сети)
    static loadVersions = async () => {
        const generation = ++RxVersionsUI.loadGeneration;
        const cached = RxVersionsUI.allVersions.length === 0 && typeof RxVersionsManager.getCachedPreparedVersions === "function"
            ? RxVersionsManager.getCachedPreparedVersions()
            : RxVersionsUI.allVersions;
        const hasInstant = Array.isArray(cached) && cached.length > 0;

        if (hasInstant) {
            RxVersionsUI.allVersions = cached;
            RxVersionsUI.render();
            $("#modal-versions .preloader").hide();
            RxVersionsUI.reloadButtonUI();
            if (typeof RxVersionArtwork !== "undefined") RxVersionArtwork.update(RxVersionsManager.getActiveVersion());
        } else {
            $(".flyout #versionSelectPlaceholder").show();
            $(".flyout #versionSelect, .flyout #playButton").hide();
            $("#modal-versions .preloader").show();
            $("#modal-versions .versions-list").hide();
            $("#modal-versions .vp-empty").prop("hidden", true);
        }

        try {
            const versions = await RxVersionsManager.getPreparedVersions();
            if (generation !== RxVersionsUI.loadGeneration) return false;
            RxVersionsUI.allVersions = versions;
            RxVersionsUI.render();

            // Список не пришёл: при запуске лаунчер занят и запрос мог просто не успеть — сначала тихо пробуем ещё раз,
            // и только если и повтор без ответа, один раз за запуск объясняем, почему в списке только установленные
            if (RxVersionsManager.lastListOffline && !RxVersionsUI.offlineNoticeShown) {
                if (!RxVersionsUI.offlineRetried) {
                    RxVersionsUI.offlineRetried = true;
                    setTimeout(() => {
                        if (generation === RxVersionsUI.loadGeneration) RxVersionsUI.loadVersions();
                    }, 5000);
                } else {
                    RxVersionsUI.offlineNoticeShown = true;
                    RxToasts.create(MESSAGES.versions.offlineTitle, "wifi_off", MESSAGES.versions.offlineText, "warning");
                }
            }

            $("#modal-versions .preloader").hide();
            RxVersionsUI.reloadButtonUI();
            if (typeof RxVersionArtwork !== "undefined") RxVersionArtwork.update(RxVersionsManager.getActiveVersion());
            return true;
        } catch (error) {
            if (generation !== RxVersionsUI.loadGeneration) return false;
            $("#modal-versions .preloader").hide();
            RxVersionsUI.render();
            RxVersionsUI.reloadButtonUI();
            console.error("Error loading versions:", error);
            if (!hasInstant) RxAlerts.create(MESSAGES.errors.title, MESSAGES.versions.errList, MESSAGES.commons.close, "error");
            return false;
        }
    };

    static isChipActive = (type) => $(`#modal-versions #versionTypeSelect .chip[data-type="${type}"]`).hasClass("active");

    static iconFor = (ver) => {
        // У сборки — её собственная картинка (блок), а не блок загрузчика
        if (ver.type === "pack") {
            try {
                const id = ver.id.replace("pack-", "");
                return RxInstancesUI.iconFor({...RxPacks.getPackInfo(id), id});
            } catch (_) {}
        }
        // У каждой версии игры — свой блок
        if (ver.type !== "pack" && RxBlockIcons.ready) return RxBlockIcons.versionUrl(ver.version);
        if (ver.type === "custom") return "assets/versions/3rdparty.webp";
        if (ver.type === "horizon") return "assets/versions/vanilla.webp";
        if (ver.type !== "pack") return `assets/versions/${ver.type}.webp`;
        try {
            const modpackData = RxPacks.getPackInfo(ver.id.replace("pack-", ""));
            const icon = RxBlockIcons.packIcon(modpackData, modpackData.id);
            if (icon) return icon;
        } catch (_) {}
        return "assets/icon.png";
    };

    static escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);

    static sortVersions = (list, favorites) => {
        const byNewest = (a, b) => RxVersionsManager.compareGameVersions(b.version, a.version) || a.order - b.order;
        const sorters = {
            newest: byNewest,
            oldest: (a, b) => -byNewest(a, b),
            name: (a, b) => a.displayName.localeCompare(b.displayName, undefined, {numeric: true, sensitivity: "base"}),
            installed: (a, b) => (b.installed - a.installed) || byNewest(a, b),
            favorites: (a, b) => (favorites.has(b.id) - favorites.has(a.id)) || byNewest(a, b)
        };
        return list.sort(sorters[RxVersionsUI.sortMode] || byNewest);
    };

    // Нарисовать список с учётом поиска, вкладки, фильтров и сортировки
    static render = () => {
        clearTimeout(RxVersionsUI.searchTimer);
        RxVersionsUI.searchTimer = 0;
        const $modal = $("#modal-versions");
        const $list = $modal.find(".versions-list");
        const activeVersion = RxVersionsManager.getActiveVersion();
        const favorites = new Set(RxVersionsManager.getFavoriteVersions());
        const query = String($modal.find("input.search").val() || "").trim().toLowerCase();
        const onlyFavorites = RxVersionsUI.isChipActive("favorite");
        const onlyInstalled = RxVersionsUI.isChipActive("installed");

        const filtered = [];
        const counts = Object.create(null);
        RxVersionsUI.allVersions.forEach((ver, order) => {
            if (onlyFavorites && !favorites.has(ver.id) || onlyInstalled && !ver.installed) return;
            if (query && !`${ver.displayName} ${ver.version}`.toLowerCase().includes(query)) return;
            filtered.push({...ver, order});
            counts[ver.type] = (counts[ver.type] || 0) + 1;
        });

        // Вкладки загрузчиков с количеством; пустые прячем, кроме «Все» и активной
        if (RxVersionsUI.loaderTab !== "all" && !counts[RxVersionsUI.loaderTab] && !query && !onlyFavorites && !onlyInstalled) {
            RxVersionsUI.loaderTab = "all";
        }
        $modal.find("[data-versions-tabs]").html(RxVersionsUI.LOADER_TABS
            .filter(tab => tab.id === "all" || counts[tab.id] || tab.id === RxVersionsUI.loaderTab)
            .map(tab => `<button type="button" class="vp-tab${tab.id === RxVersionsUI.loaderTab ? " active" : ""}" data-tab="${tab.id}">
                <span>${RxVersionsUI.escape(tab.label())}</span><small>${tab.id === "all" ? filtered.length : (counts[tab.id] || 0)}</small></button>`)
            .join(""));

        const visible = RxVersionsUI.sortVersions(
            filtered.filter(ver => RxVersionsUI.loaderTab === "all" || ver.type === RxVersionsUI.loaderTab),
            favorites
        );

        const rx5 = typeof Rx5 !== "undefined";
        const escape = RxVersionsUI.escape;
        const play = rx5 ? escape(MESSAGES.flyout.play) : "";
        const pick = rx5 ? escape(Rx5.t("versions.pick")) : "";
        const pack = rx5 ? escape(Rx5.t("versions.pack")) : "";
        const installedRows = [], availableRows = [];
        const renderRow = (ver) => {
            const isCustom = ver.type === "custom";
            const title = isCustom || ver.type === "pack" ? ver.displayName : ver.version;
            const subtitle = isCustom
                ? MESSAGES.versions.baseVersion.replace("{0}", ver.version)
                : ver.type === "pack" ? MESSAGES.versions.pack : (RxVersionsUI.TYPE_LABELS[ver.type] || ver.type);
            const badges = [
                ver.installed ? `<span class="vp-badge installed"><span class="material-symbols-outlined">download_done</span>${escape(MESSAGES.versions.installedBadge)}</span>` : "",
                isCustom ? `<span class="vp-badge custom">${escape(MESSAGES.versions.customBadge)}</span>` : ""
            ].join("");
            const actions = rx5 ? `<div class="rx5-vbtns">
                ${ver.installed ? `<button type="button" class="rx5-pill sm" data-rx5-vact="play"><span class="material-symbols-outlined">play_arrow</span><span>${play}</span></button>`
                    : `<button type="button" class="rx5-pill sm ghost" data-rx5-vact="pick"><span>${pick}</span></button>`}
                ${ver.type === "pack" ? "" : `<button type="button" class="rx5-cb sm" data-rx5-vact="pack" title="${pack}"><span class="material-symbols-outlined">add</span></button>`}
            </div>` : "";
            return `<div class="item${ver.id === activeVersion ? " active" : ""}" data-version="${escape(ver.id)}"
                    data-display="${escape(ver.displayName)}" data-installed="${ver.installed}">
                <span class="vp-ico"><img class="icon" src="${escape(RxVersionsUI.iconFor(ver))}" loading="lazy" alt=""/>${RxBlockIcons.loaderBadge(ver.type) ? `<img class="vp-loader" src="${RxBlockIcons.loaderBadge(ver.type)}" loading="lazy" alt=""/>` : ""}</span>
                <div class="vp-item-copy">
                    <span class="title">${escape(title)}</span>
                    <span class="vp-item-sub">${escape(subtitle)}</span>
                </div>
                <div class="vp-badges">${badges}</div>
                ${isCustom ? `<span class="vp-delete material-symbols-outlined" title="${escape(MESSAGES.versions.delete)}">delete</span>` : ""}
                <span class="favorite material-symbols-outlined${favorites.has(ver.id) ? " active" : ""}">star</span>
                <span class="vp-check material-symbols-outlined">check_circle</span>
                ${actions}
            </div>`;
        };

        const installedItems = [], availableItems = [];
        for (const ver of visible) {
            if (rx5 && ver.installed) installedItems.push(ver);
            else availableItems.push(ver);
        }

        const CHUNK = 80;
        const renderGen = ++RxVersionsUI.renderGeneration;
        if (RxVersionsUI.renderRaf && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(RxVersionsUI.renderRaf);
            RxVersionsUI.renderRaf = 0;
        }
        const initialAvailable = typeof requestAnimationFrame === "function" && availableItems.length > CHUNK
            ? availableItems.slice(0, CHUNK)
            : availableItems;
        for (const ver of installedItems) installedRows.push(renderRow(ver));
        for (const ver of initialAvailable) availableRows.push(renderRow(ver));

        const installed = installedRows.join(""), available = availableRows.join("");
        const heading = key => `<div class="rx5-vgroup">${escape(Rx5.t(`versions.${key}`))}</div>`;
        $list.html(installed && available ? heading("installedGroup") + installed + heading("availableGroup") + available : installed + available);

        // Остальные версии дорисовываем порциями по кадрам, чтобы окно и поиск не подвисали на 700+ элементах
        if (initialAvailable.length < availableItems.length) {
            let offset = initialAvailable.length;
            const listEl = $list[0];
            const pump = () => {
                if (renderGen !== RxVersionsUI.renderGeneration || !listEl) return;
                const slice = availableItems.slice(offset, offset + CHUNK);
                offset += slice.length;
                if (slice.length) listEl.insertAdjacentHTML("beforeend", slice.map(renderRow).join(""));
                if (offset < availableItems.length) RxVersionsUI.renderRaf = requestAnimationFrame(pump);
                else RxVersionsUI.renderRaf = 0;
            };
            RxVersionsUI.renderRaf = requestAnimationFrame(pump);
        }

        $list.toggle(visible.length > 0);
        $modal.find(".vp-empty").prop("hidden", visible.length > 0);
        $modal.find("[data-versions-count]").text(MESSAGES.versions.shown
            .replace("{0}", visible.length)
            .replace("{1}", RxVersionsUI.allVersions.length));
        return visible.length;
    };

    // Перезагрузить кнопку в Flyout (при смене активной версии)
    static reloadButtonUI = () => {
        let $activeVersionItem = $("#modal-versions .versions-list .item.active");
        const activeVersion = RxVersionsManager.getActiveVersion();
        // Активная версия может быть скрыта фильтром — берём её данные из полного списка
        const activeData = RxVersionsUI.allVersions.find(ver => ver.id === activeVersion);
        if ($activeVersionItem.length === 0 && !activeData) {
            $("#versionSelect .title").text(MESSAGES.commons.notSelected);
            $("#versionSelect .icon").hide();
        } else {
            // Проверяем на модпак и на его существование
            if (RxVersionsManager.parseVersionID(activeVersion).type === "pack") {
                if (!RxPacks.isModpackExists(activeVersion.replace("pack-", ""))) {
                    return RxVersionsManager.setActiveVersion("none");
                }
            }
            const displayName = activeData ? activeData.displayName : $activeVersionItem.first().attr("data-display");
            const icon = activeData ? RxVersionsUI.iconFor(activeData) : $activeVersionItem.first().find("img.icon").attr("src");
            $("#versionSelect .title").text(displayName);
            $("#versionSelect .icon").show().attr("src", icon);
        }
        $(".flyout #versionSelectPlaceholder").hide();
        $(".flyout #versionSelect").show();
        $(".flyout #playButton").show();
        return true;
    }

    // Искать по версиям
    static searchByInput = () => RxVersionsUI.render();

    // Сбросить поиск
    static clearSearch = () => {
        const $search = $("#modal-versions input.search");
        if (!$search.val()) return; // список уже полный — не перерисовываем сотни строк зря
        $search.val("");
        RxVersionsUI.render();
    }

    // Получить выбранные типы версий
    static getVersionsTypeSelected = () => {
        let selectedList = [];
        $("#modal-versions #versionTypeSelect .chip.active").each(function () {
            selectedList.push($(this).data("type"));
        })
        return selectedList;
    }
}
