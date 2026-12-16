// Иконки сборок — настоящие блоки Minecraft. Текстуры берутся из клиента, который уже установлен у игрока
// (в лаунчер они не вшиты: раздавать файлы игры нельзя), из них один раз рисуются объёмные иконки 256×256
// в userData/block-icons. Пока ни одной версии нет — на главной блоки, нарисованные кодом (Rx5Art)
class RxBlockIcons {
    static VERSION = 2;
    // ключ → текстуры граней: [верх, левая, правая]; tint — цвет травы для серой текстуры
    static BLOCKS = {
        grass_block: {top: "grass_block_top", left: "grass_block_side", tint: "#91bd59"},
        crafting_table: {top: "crafting_table_top", left: "crafting_table_front", right: "crafting_table_side"},
        tnt: {top: "tnt_top", left: "tnt_side"},
        diamond_ore: {top: "diamond_ore"},
        bookshelf: {top: "oak_planks", left: "bookshelf"},
        furnace: {top: "furnace_top", left: "furnace_front", right: "furnace_side"},
        oak_log: {top: "oak_log_top", left: "oak_log"},
        cherry_log: {top: "cherry_log_top", left: "cherry_log"},
        pumpkin: {top: "pumpkin_top", left: "carved_pumpkin", right: "pumpkin_side"},
        jack_o_lantern: {top: "pumpkin_top", left: "jack_o_lantern", right: "pumpkin_side"},
        melon: {top: "melon_top", left: "melon_side"},
        command_block: {top: "command_block_side", left: "command_block_front", right: "command_block_side"},
        jukebox: {top: "jukebox_top", left: "jukebox_side"},
        emerald_ore: {top: "emerald_ore"},
        diamond_block: {top: "diamond_block"},
        gold_block: {top: "gold_block"},
        emerald_block: {top: "emerald_block"},
        redstone_block: {top: "redstone_block"},
        lapis_block: {top: "lapis_block"},
        amethyst_block: {top: "amethyst_block"},
        copper_block: {top: "copper_block"},
        obsidian: {top: "obsidian"},
        crying_obsidian: {top: "crying_obsidian"},
        ancient_debris: {top: "ancient_debris_top", left: "ancient_debris_side"},
        netherrack: {top: "netherrack"},
        magma: {top: "magma"},
        glowstone: {top: "glowstone"},
        end_stone: {top: "end_stone"},
        sculk: {top: "sculk"},
        moss_block: {top: "moss_block"},
        snow: {top: "snow", left: "grass_block_snow"},
        packed_ice: {top: "packed_ice"},
        sand: {top: "sand"},
        bricks: {top: "bricks"},
        cobblestone: {top: "cobblestone"},
        stone: {top: "stone"},
        dirt: {top: "dirt"},
        oak_planks: {top: "oak_planks"}
    };
    // Сборке без своей картинки блок достаётся по имени — из самых узнаваемых
    static DEFAULTS = ["grass_block", "crafting_table", "tnt", "diamond_ore", "bookshelf", "furnace", "pumpkin", "command_block", "cherry_log", "jukebox", "emerald_ore", "glowstone"];
    // Обычная версия — по загрузчику
    static LOADERS = {vanilla: "grass_block", fabric: "crafting_table", quilt: "amethyst_block", forge: "furnace", neoforge: "copper_block", forgeOptiFine: "glowstone", horizon: "command_block", custom: "bookshelf"};

    static keys = [];
    static ready = false;
    static loading = null;
    static pending = "";
    static lastTry = 0;

    static dir = () => path.join(USERDATA_PATH, "block-icons");
    static file = (key) => path.join(RxBlockIcons.dir(), `${key}.png`);
    static has = (key) => RxBlockIcons.keys.includes(key);
    static url = (key) => RxBlockIcons.has(key) ? pathToFileURL(RxBlockIcons.file(key)).href : "";

    static hash = (text) => {
        let value = 0;
        for (const char of String(text || "")) value = (value * 31 + char.charCodeAt(0)) >>> 0;
        return value;
    };
    static forSeed = (seed) => RxBlockIcons.DEFAULTS[RxBlockIcons.hash(seed) % RxBlockIcons.DEFAULTS.length];
    static forLoader = (type) => RxBlockIcons.LOADERS[type] || "grass_block";

    static iconStampCache = new Map(); // file → {stamp, at}
    static forgetIconStamp = (id) => {
        if (!id) RxBlockIcons.iconStampCache.clear();
        else RxBlockIcons.iconStampCache.delete(path.join(GAME_DATA, "modpacks", id, "icon.png").toLowerCase());
    };

    // Иконка сборки: своя картинка, картинка с Modrinth или блок по имени (без синхронного statSync на каждый кадр)
    static packIcon = (manifest, id = manifest?.id) => {
        if (manifest?.icon === "pack") {
            const file = path.join(GAME_DATA, "modpacks", id, "icon.png");
            const cacheKey = file.toLowerCase();
            const cached = RxBlockIcons.iconStampCache.get(cacheKey);
            let stamp = cached && Date.now() - cached.at < 30000 ? cached.stamp : -1;
            if (stamp < 0) {
                stamp = 0;
                try { stamp = Math.round(fs.statSync(file).mtimeMs); } catch (_) {}
                RxBlockIcons.iconStampCache.set(cacheKey, {stamp, at: Date.now()});
            }
            return `${pathToFileURL(file).href}?v=${stamp}`;
        }
        if (typeof manifest?.icon === "string" && /^https:\/\//.test(manifest.icon)) return manifest.icon;
        return RxBlockIcons.url(RxBlockIcons.forSeed(id));
    };

    // ---------- источник текстур ----------
    // Свежий установленный ванильный клиент (1.14+: текстуры в textures/block), иначе любой jar из versions
    static findClientJars = () => {
        const root = path.join(GAME_DATA, "versions");
        let dirs = [];
        try { dirs = fs.readdirSync(root); } catch (_) { return []; }
        const jars = dirs.map(name => ({name, jar: path.join(root, name, `${name}.jar`)})).filter(item => {
            try { return fs.statSync(item.jar).size > 1024 * 1024; } catch (_) { return false; }
        });
        const release = /^(\d+)\.(\d+)(?:\.(\d+))?$/;
        const modern = (name) => {
            const match = name.match(release);
            return match && (Number(match[1]) > 1 || Number(match[2]) >= 14);
        };
        jars.sort((a, b) => (Number(Boolean(modern(b.name))) - Number(Boolean(modern(a.name))))
            || (modern(a.name) && modern(b.name) ? RxVersionsManager.compareGameVersions(b.name, a.name) : 0));
        return jars.slice(0, 4);
    };

    static textureNames = () => [...new Set(Object.values(RxBlockIcons.BLOCKS).flatMap(block => [block.top, block.left, block.right].filter(Boolean)))];

    static readTextures = async () => {
        const wanted = new Set(RxBlockIcons.textureNames().map(name => `assets/minecraft/textures/block/${name}.png`));
        for (const item of RxBlockIcons.findClientJars()) {
            const entries = await RxModMeta.readEntries(item.jar, (name) => wanted.has(name), 64 * 1024);
            const found = Object.keys(entries).length;
            if (found >= wanted.size * .8) {
                RxCollector.writeLog(`BlockIcons: textures from ${item.name} [${found}/${wanted.size}]`);
                return {source: item.name, textures: Object.fromEntries(Object.entries(entries).map(([name, data]) => [path.basename(name, ".png"), data]))};
            }
        }
        return null;
    };

    // ---------- отрисовка ----------
    static loadImage = (buffer) => new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = `data:image/png;base64,${buffer.toString("base64")}`;
    });

    // Кадр 16×16 (у анимированных текстур кадры идут столбиком — берём первый), при надобности — с оттенком травы
    static face = (image, tint = "") => {
        const size = image.width;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, 0, 0, size, size, 0, 0, size, size);
        if (tint) {
            ctx.globalCompositeOperation = "multiply";
            ctx.fillStyle = tint;
            ctx.fillRect(0, 0, size, size);
            ctx.globalCompositeOperation = "destination-in";
            ctx.drawImage(image, 0, 0, size, size, 0, 0, size, size);
        }
        return canvas;
    };

    // Изометрический блок как в инвентаре: верх светлый, левая грань темнее, правая — ещё темнее.
    // Рисуем в 2× (512×512) и уменьшаем до 256×256 со сглаживанием: в 16 раз меньше пикселей, без фризов
    static SIZE = 256;
    static render = (top, left, right) => {
        const S = RxBlockIcons.SIZE * 2, k = S / 36.5, v = k * 1.225, cx = S / 2, y0 = (S - 16 * k - 16 * v) / 2, n = top.width;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = S;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        const draw = (face, matrix, shade) => {
            ctx.save();
            ctx.setTransform(...matrix);
            ctx.drawImage(face, 0, 0, n, n, 0, 0, 16.04, 16.04);
            if (shade) {
                ctx.globalCompositeOperation = "source-atop";
                ctx.fillStyle = `rgba(0, 0, 0, ${shade})`;
                ctx.fillRect(0, 0, 16.04, 16.04);
            }
            ctx.restore();
        };
        draw(left, [k, k / 2, 0, v, cx - 16 * k, y0 + 8 * k], .2);
        draw(right, [k, -k / 2, 0, v, cx, y0 + 16 * k], .4);
        draw(top, [k, k / 2, -k, k / 2, cx, y0], 0);
        const out = document.createElement("canvas");
        out.width = out.height = RxBlockIcons.SIZE;
        const small = out.getContext("2d");
        small.imageSmoothingEnabled = true;
        small.imageSmoothingQuality = "high";
        small.drawImage(canvas, 0, 0, out.width, out.height);
        return out;
    };

    static build = async () => {
        const found = await RxBlockIcons.readTextures();
        if (!found) return false;
        await fsPromises.mkdir(RxBlockIcons.dir(), {recursive: true});
        const images = {};
        for (const [name, data] of Object.entries(found.textures)) {
            try { images[name] = await RxBlockIcons.loadImage(data); } catch (_) {}
        }
        const keys = [];
        let rendered = 0;
        for (const [key, block] of Object.entries(RxBlockIcons.BLOCKS)) {
            const top = images[block.top], left = images[block.left || block.top], right = images[block.right || block.left || block.top];
            if (!top || !left || !right) continue;
            const canvas = RxBlockIcons.render(RxBlockIcons.face(top, block.tint), RxBlockIcons.face(left), RxBlockIcons.face(right));
            await fsPromises.writeFile(RxBlockIcons.file(key), Buffer.from(canvas.toDataURL("image/png").split(",")[1], "base64"));
            keys.push(key);
            // Отдаём управление браузеру между иконками, чтобы интерфейс оставался плавным
            if (++rendered % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
        await fsPromises.writeFile(path.join(RxBlockIcons.dir(), "index.json"), JSON.stringify({version: RxBlockIcons.VERSION, source: found.source, keys}));
        return keys;
    };

    static init = () => {
        if (RxBlockIcons.loading) return RxBlockIcons.loading;
        RxBlockIcons.lastTry = Date.now();
        RxBlockIcons.loading = (async () => {
            try {
                const dir = RxBlockIcons.dir();
                const [rawIndex, entries] = await Promise.all([
                    fsPromises.readFile(path.join(dir, "index.json"), "utf8"),
                    fsPromises.readdir(dir)
                ]);
                const index = JSON.parse(rawIndex);
                const present = new Set(entries.map(name => name.toLowerCase()));
                if (index.version === RxBlockIcons.VERSION && Array.isArray(index.keys) && index.keys.every(key => present.has(`${key}.png`.toLowerCase()))) {
                    RxBlockIcons.keys = index.keys.filter(key => RxBlockIcons.BLOCKS[key]);
                }
            } catch (_) {}
            if (!RxBlockIcons.keys.length) {
                try { RxBlockIcons.keys = await RxBlockIcons.build() || []; } catch (error) {
                    RxCollector.writeLog(`BlockIcons: build failed [error=${error?.message || error}]`);
                }
            }
            RxBlockIcons.ready = RxBlockIcons.keys.length > 0;
            if (RxBlockIcons.ready) document.dispatchEvent(new CustomEvent("rxBlockIconsReady"));
            return RxBlockIcons.ready;
        })().finally(() => { if (!RxBlockIcons.ready) RxBlockIcons.loading = null; });
        return RxBlockIcons.loading;
    };

    // ---------- выбор иконки в окне сборки ----------
    static renderPicker = (selected) => {
        RxBlockIcons.pending = selected || "";
        const $pick = $("[data-block-pick]");
        $pick.prop("hidden", !RxBlockIcons.ready);
        $pick.find("[data-block-grid]").html(RxBlockIcons.keys.map(key => `<button type="button" class="block-pick${key === RxBlockIcons.pending ? " on" : ""}"
            data-block-icon="${key}" title="${RxBlockIcons.label(key)}" style="background-image:url('${RxBlockIcons.url(key)}')"></button>`).join(""));
    };

    static label = (key) => key.split("_").map(part => part[0].toUpperCase() + part.slice(1)).join(" ");

    // Поставить блок картинкой сборки: файл icon.png в папке сборки, как у своей картинки
    static applyToPack = (id, key) => {
        if (!RxBlockIcons.has(key) || !RxPacks.isModpackExists(id)) return false;
        fs.copyFileSync(RxBlockIcons.file(key), path.join(GAME_DATA, "modpacks", id, "icon.png"));
        RxBlockIcons.forgetIconStamp(id);
        RxPacks.writeModpackManifest(id, {...RxPacks.getModpackManifest(id), icon: "pack", blockIcon: key});
        return true;
    };

    static bind = () => {
        $(document).on("click", "[data-block-icon]", function () {
            RxBlockIcons.pending = this.dataset.blockIcon;
            $("[data-block-icon]").removeClass("on");
            this.classList.add("on");
        });
        // Версии появились (скачалась первая) — пробуем нарисовать иконки снова
        document.addEventListener("showModalEvent", () => {
            if (!RxBlockIcons.ready && !RxBlockIcons.loading && Date.now() - RxBlockIcons.lastTry > 60000) RxBlockIcons.init();
        });
        RxBlockIcons.init();
    };
}
