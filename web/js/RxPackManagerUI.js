let packman__currentMode = "mods";
let packman__currentModpack = "";

const packManagerEscape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[char]));
$(function () {
    $("#modal-packManager").on("click", "[data-pack-remove]", function () { RxPackManagerUI.removeFile(this); });
    $("#modal-packManager").on("change", "[data-pack-toggle]", function () { RxPackManagerUI.toggleMod(this); });
    $("#modal-packManager .tabs .tab").click(function () {
        if (!$(this).hasClass("active")) {
            $("#modal-packManager .tabs .tab.active").removeClass("active");
            $(this).addClass("active");

            packman__currentMode = $(this).data("tab");

            if (packman__currentMode === "updates" && mods__currentModpackId !== packman__currentModpack.id) {
                RxModsUpdater.checkUpdates();
            }

            let $tab = $(`#modal-packManager .layout-tab[data-tab="${packman__currentMode}"]`);
            $("#modal-packManager .layout-tab.active").removeClass("active");
            $tab.addClass("active");
            animateCSSNode($tab[0], "fadeIn");

            // Анимация плашки с каждой настройкой
            if (RxConfig.read("disableAnimations", false) !== true) {
                $tab.find(".item").each(function (index) {
                    $(this).css("opacity", 0);
                    setTimeout(() => {
                        animateCSSNode($(this)[0], "fadeIn").then(() => {
                            $(this).css("opacity", 1);
                        })
                    }, 45 * index)
                })
            }

            RxPackManagerUI.reloadAll(false);
        }
    })

    // Установить из репозитория
    $("#modal-packManager button.install").click(async function () {
        $("#modal-installMods .search").val("");
        RxPacksUI.refreshDirectorySelect();
        $(`#modal-installMods #packs_dirList`).val(packman__currentModpack.id);
        RxPacksUI.setCurrentMode(packman__currentMode);
        await RxPacksUI.setProvider(RxConfig.read("catalogProvider", "modrinth"));
        await RxPacksUI.reloadAll(true, true, true);
        RxModals.hideModal("packManager");
        RxModals.switchModal("installMods");
    })

    // Выбрать файл
    $("#modal-packManager button.add").click(function () {
        let properties = {
            filters: [{name: "Zip file", extensions: ["zip"]}]
        }
        if (packman__currentMode === "mods") {
            properties = {
                filters: [{name: "Jar file", extensions: ["jar"]}]
            }
        }
        ipcRenderer.invoke("open-dialog", properties).then(result => {
            if (result === false) {
                return;
            }
            let fileName = path.basename(result[0]);
            if (packman__currentMode !== "worlds") {
                let fileNewPath = path.join(GAME_DATA, "modpacks", packman__currentModpack.id, packman__currentMode, fileName);
                if (!fs.existsSync(path.dirname(fileNewPath))) {
                    fs.mkdirSync(path.dirname(fileNewPath), {recursive: true});
                }
                // Копируем: раньше файл пропадал из папки, где его выбрали
                return fsPromises.copyFile(result[0], fileNewPath).then(() => {
                    RxToasts.create(fileName, "download_done", MESSAGES.packManager.installed);
                    return RxPackManagerUI.reloadAll();
                }).catch(error => {
                    RxCollector.writeLog(`PackManager: Copy failed [file=${fileName}] [error=${error?.message || error}]`);
                    RxToasts.create(fileName, "error", String(error?.message || error), "error");
                });
            } else {
                let savesDirectory = path.join(GAME_DATA, "modpacks", packman__currentModpack.id, "saves");
                if (!fs.existsSync(savesDirectory)) {
                    fs.mkdirSync(savesDirectory);
                }
                RxWorldsManager.installFromZip(savesDirectory, result[0]).then(result => {
                    if (!result) {
                        RxToasts.create(fileName, "error", MESSAGES.packManager.failedWorld);
                    } else {
                        RxToasts.create(fileName, "download_done", MESSAGES.packManager.successWorld);
                    }
                    return RxPackManagerUI.loadWorldsList();
                }).catch(error => RxToasts.create(fileName, "error", error.message));
            }
        })
    })
})

class RxPackManagerUI {
    // Перезагрузить всё
    static reloadAll = (reloadLists = true) => {
        if (packman__currentMode === "worlds") {
            $("#modal-packManager .tabs button.install").hide();
        } else {
            $("#modal-packManager .tabs button.install").show();
        }
        if (reloadLists) {
            RxPackManagerUI.loadModsList();
            RxPackManagerUI.loadWorldsList();
            RxPackManagerUI.loadShadersList();
            setTimeout(() => {
                RxPackManagerUI.loadRPList();
            }, 250);
        }
    }

    // Загрузить список ресурс-паков в UI
    static loadRPList = async () => {
        const generation = RxPackManagerUI.rpGeneration = (RxPackManagerUI.rpGeneration || 0) + 1;
        const $list = $('#modal-packManager .layout-tab .rps-list').empty();
        const dir = path.join(GAME_DATA, 'modpacks', packman__currentModpack.id, 'resourcepacks');
        let entries;
        try { entries = fs.readdirSync(dir, {withFileTypes: true}).filter(item => item.isFile() && /\.zip$/i.test(item.name)); }
        catch (_) { return false; }
        for (const entry of entries) {
            let result = false;
            try { result = await RxAssetsParsers.readResourcePackV2(path.join(dir, entry.name)); } catch (_) {}
            if (generation !== RxPackManagerUI.rpGeneration) return false;
            const icon = result?.icon ? 'data:image/png;base64,' + result.icon : 'assets/modIcon.webp';
            const description = result ? RxUtils.removeColorsFromString(result.mcmeta.description) : '';
            $list.append(`<div data-filename="${packManagerEscape(entry.name)}" class="item custom-select icon-and-description">
                <img class="icon" src="${packManagerEscape(icon)}" />
                <span class="title">${packManagerEscape(entry.name)}</span>
                <span class="description">${packManagerEscape(description)}</span>
                <button class="square small button" data-pack-remove><span class="material-symbols-outlined">delete</span></button>
            </div>`);
        }
        return true;
    };

    // Загрузить список модов в UI
    static loadModsList = () => {
        const generation = RxPackManagerUI.modsGeneration = (RxPackManagerUI.modsGeneration || 0) + 1;
        let $modsList = $("#modal-packManager .layout-tab .mods-list");
        let modsPath = path.join(GAME_DATA, "modpacks", packman__currentModpack.id);
        if (!fs.existsSync(modsPath)) {
            return false;
        }
        let modsPathFull = path.join(GAME_DATA, "modpacks", packman__currentModpack.id, "mods");
        if (!fs.existsSync(modsPathFull)) {
            return false;
        }
        const modList = fs.readdirSync(modsPathFull).filter(RxModsManager.isJarFileName).map(name => ({path: "mods/" + name}));
        const present = new Set(modList.map(file => RxPacks.modKey(file.path)));
        for (const entry of RxPacks.getModpackManifest(packman__currentModpack.id)?.files || []) {
            let relative;
            try { relative = RxPacks.safety().safePackPath(entry.path || entry.name, {allowBackslashes: true}).replaceAll("\\", "/"); }
            catch (_) { continue; }
            const key = RxPacks.modKey(relative);
            if (key.startsWith("mods/") && RxModsManager.isJarFileName(relative) && !present.has(key)) {
                modList.push({path: relative});
                present.add(key);
            }
        }
        let currentMod = -1;

        $modsList.html("");
        loadNextMod();

        function loadNextMod() {
            currentMod++;
            if (typeof modList[currentMod] !== "undefined" && modList[currentMod].path.indexOf("mods/") !== -1) {
                let modFullPath = path.join(modsPath, modList[currentMod].path);
                if (!fs.existsSync(modFullPath)) {
                    $modsList.append(`<div data-filename="${packManagerEscape(modList[currentMod].path)}" class='item custom-select icon-and-description'>
                    <img class="icon" src="assets/modIcon.webp" />
                    <div class="title flex flex-gap-4 flex-align-center">
                        <span>${packManagerEscape(path.basename(modList[currentMod].path))}</span>
                    </div>
                    <button class="square small button" data-pack-remove><span class="material-symbols-outlined">delete</span></button>
                    </div>`);
                    return loadNextMod();
                }
                if (fs.existsSync(modFullPath) && RxModsManager.isJarFileName(modFullPath)) {
                    RxAssetsParsers.readModInfo(modFullPath).then(result => {
                        if (generation !== RxPackManagerUI.modsGeneration) return;
                        let icon = "assets/modIcon.webp";
                        let description = "";
                        let title = path.parse(modList[currentMod].path).base;
                        let titleChips = "";
                        let $switch = `<label class="switch">
        <input type="checkbox" checked data-pack-toggle>
        <span class="inner"></span>
    </label>`;
                        if (!/\.jar$/i.test(modFullPath)) {
                            $switch = $switch.replace(" checked", "");
                        }
                        if (result !== false) {
                            icon = "data:image/png;base64," + result.icon;
                            if (!result.icon) {
                                icon = "assets/modIcon.webp";
                            }
                            description = RxUtils.removeColorsFromString(result.description);
                            title = result.name;
                            let authorsList = [];
                            if (typeof result.authors === "string") {
                                authorsList = result.authors;
                            } else if (Array.isArray(result.authors)) {
                                result.authors.forEach((author) => {
                                    authorsList.push(author?.name || author);
                                })
                                authorsList = authorsList.join(" ,");
                            }
                            authorsList.length === 0 ? authorsList = "" : authorsList;

                            titleChips = `<div class="chip small">${packManagerEscape(result.version)}</div>
                            <div class="chip small">${packManagerEscape(authorsList)}</div>`;
                        }
                        $modsList.append(`<div data-filename="${packManagerEscape(modList[currentMod].path)}" class='item custom-select icon-and-description'>
                    <img class="icon" src="${packManagerEscape(icon)}" />
                    ${$switch}
                    <div class="title flex flex-gap-4 flex-align-center">
                        <span>${packManagerEscape(title)}</span>
                        ${titleChips}
                    </div>
                    ${description !== "" ? `<span class="description">${packManagerEscape(description)}</span>` : ""}
                    <button class="square small button" data-pack-remove>
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                    </div>`);
                        loadNextMod();
                    })
                } else {
                    loadNextMod();
                }
            }
        }
    }

    // Загрузить список миров в UI
    static loadWorldsList = () => {
        let $worldsList = $("#modal-packManager .layout-tab .worlds-list");
        let worldsPath = path.join(GAME_DATA, "modpacks", packman__currentModpack.id, "saves");
        if (!fs.existsSync(worldsPath)) {
            return false;
        }
        $worldsList.html("");
        RxWorldsManager.savesFromDirectory(worldsPath).then(result => {
            if (result !== false) {
                result.forEach(item => {
                    let icon = "assets/modIcon.webp";
                    if (item.icon !== false) {
                        icon = item.icon;
                    }
                    $worldsList.append(`<div data-filename="${packManagerEscape(item.path)}" class='item custom-select icon-and-description'>
                    <img class="icon" src="${packManagerEscape(icon)}" />
                    <span class="title">${packManagerEscape(item.name)}</span>
                    <div class="description flex flex-align-center flex-gap-8">
                        <span>${packManagerEscape(MESSAGES.packManager.gamemodes[item.gamemode])}</span>
                        <div class="microdot"><div class="dot"></div></div>
                        <span>${packManagerEscape(MESSAGES.packManager.difficulty[item.difficulty])}</span>
                        <div class="microdot"><div class="dot"></div></div>
                        <span>${packManagerEscape(item.version)}</span>
                    </div>
                    <button class="square small button" data-pack-remove>
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                    </div>`);
                })
            }
        });
    }

    // Загрузить список шейдеров
    static loadShadersList = () => {
        let $list = $("#modal-packManager .layout-tab .shaders-list");
        let shadersPath = path.join(GAME_DATA, "modpacks", packman__currentModpack.id, "shaderpacks");
        if (!fs.existsSync(shadersPath)) {
            return false;
        }
        let shadersList = fs.readdirSync(shadersPath);
        $list.html("");
        shadersList.forEach(item => {
            $list.append(`<div data-filename="${packManagerEscape(item)}" class='item custom-select icon-and-description'>
                    <img class="icon" src="assets/modIcon.webp" />
                    <span class="title">${packManagerEscape(path.parse(item).base)}</span>
                    <button class="square small button" data-pack-remove>
                        <span class="material-symbols-outlined">delete</span>
                    </button>
                    </div>`);
        })
    }

    // Загрузить иконку модпака
    static loadModpackIcon = (manifest) => {
        if (manifest.icon === "pack") {
            manifest.icon = path.join(GAME_DATA, "modpacks", manifest.id, "icon.png");
        }
        $("#modal-packManager .title-wrapper img.icon").attr("src", manifest.icon || "assets/icon.png");
        return true;
    }

    // Загрузить пак в модальное окно. ID — только проверенное имя папки сборки:
    // id внутри manifest.json — чужие данные, по нему строятся пути (удаление, файлы, папка)
    static loadPackByManifest = (manifest, packId) => {
        if (!RxPacks.isSafePackId(packId)) return false;
        manifest = {...manifest, id: packId};
        packman__currentModpack = manifest;
        // Название и иконка
        RxPackManagerUI.loadModpackIcon(manifest);
        let versionDisplayName = RxVersionsManager.versionToDisplayName(manifest.baseVersion.full);
        $("#modal-packManager .title-wrapper .title").text(manifest.displayName);
        $("#modal-packManager .title-wrapper .description").text(versionDisplayName);

        // Бинды кнопок
        $("#modal-packManager .title-wrapper button").off("click");
        $("#modal-packManager .title-wrapper button.delete").click(() => {
            RxModals.hideModal("packManager");
            RxFlyout.setText(MESSAGES.packManager.deleting);
            RxFlyout.changeMode("spinner").then(async () => {
                // Как в новом разделе «Сборки»: в корзину через главный процесс, он сам проверяет путь
                const ok = await ipcRenderer.invoke("trash-instance-folder", {root: GAME_DATA, id: packman__currentModpack.id}).catch(() => false);
                RxPacks.forgetManifest(packman__currentModpack.id);
                RxFlyout.changeMode("idle");
                if (!ok) return RxToasts.create(MESSAGES.instances.deleteFailed, "error", packman__currentModpack.displayName, "error");
                RxPacksUI.refreshDirectorySelect();
                RxToasts.create(MESSAGES.packManager.deleted, "delete", packman__currentModpack.displayName);
            });
        })
        $("#modal-packManager .title-wrapper button.icon").click(() => {
            RxPacks.changePackIcon(packman__currentModpack.id);
        })
        $("#modal-packManager .title-wrapper button.export").click(() => {
            RxPacks.exportModpack(packman__currentModpack.id);
        })
        $("#modal-packManager .title-wrapper button.folder").click(() => {
            let folderPath = path.join(GAME_DATA, "modpacks", manifest.id);
            openExternal(folderPath);
        })
        $("#modal-packManager .title-wrapper button.play").click(() => {
            RxStarter.simpleStart("pack-" + manifest.id);
            RxModals.hideModal("packManager");
        })
        RxPackManagerUI.reloadAll();
        return true;
    }

    // Загрузить пак и показать окно
    static loadAndShow = async (packId) => {
        if (!RxPacks.isSafePackId(packId) || !RxPacks.isModpackExists(packId)) {
            return false;
        }

        let modpackManifest = RxPacks.getModpackManifest(packId);
        if (!modpackManifest || !RxPackManagerUI.loadPackByManifest(modpackManifest, packId)) return false;
        await RxModals.showModal("packManager");
        return true;
    }

    // Удалить файл по кнопке
    static removeFile = async (elem) => {
        const filename = String($(elem).parent().data("filename") || "");
        if (packman__currentMode === "mods") {
            const packId = packman__currentModpack.id;
            const root = path.resolve(GAME_DATA, "modpacks", packId);
            const modPath = path.resolve(root, filename);
            if (!modPath.startsWith(path.join(root, "mods") + path.sep)) return false;
            const ok = await RxPacks.deleteFileFromModpack(modPath, true, packId);
            if (!ok) RxToasts.create(MESSAGES.mods.deleteFailed, "error", path.basename(modPath), "error");
            if (packman__currentModpack.id === packId) RxPackManagerUI.loadModsList();
            return ok;
        }
        const directory = path.resolve(GAME_DATA, "modpacks", packman__currentModpack.id, packman__currentMode === "worlds" ? "saves" : packman__currentMode);
        const fullPath = path.resolve(directory, packman__currentMode === "worlds" ? filename : path.basename(filename));
        if (!fullPath.startsWith(directory + path.sep)) return false;
        if (packman__currentMode === "worlds") {
            fsExtra.remove(fullPath).then(() => { $(elem).parent().remove(); RxToasts.create(MESSAGES.packManager.worldDeleted, "delete", path.basename(fullPath)); }).catch(error => RxToasts.create(error.message, "error"));
            return;
        }
        let fullPathDis = fullPath + ".dis";
        if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
        }
        if (fs.existsSync(fullPathDis)) {
            fs.unlinkSync(fullPathDis);
        }
        $(elem).parent().remove();
    }

    // Включить/выключить мод
    static toggleMod = (elem) => {
        let filename = $(elem).parent().parent().data("filename");

        let fullPath = path.join(GAME_DATA, "modpacks", packman__currentModpack.id, packman__currentMode, path.basename(filename).replace(/\.(?:dis|disabled)$/i, ""));
        let fullPathDis = /\.disabled$/i.test(filename) ? fullPath + ".disabled" : fullPath + ".dis";
        if ($(elem).is(":checked") && fs.existsSync(fullPathDis)) {
            fs.renameSync(fullPathDis, fullPath);
        }
        if (!$(elem).is(":checked") && fs.existsSync(fullPath)) {
            fs.renameSync(fullPath, fullPathDis);
        }
    }
}
