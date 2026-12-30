// Иконки сборок и версий — настоящие блоки Minecraft. Файлы игры в лаунчер не вшиты (раздавать их нельзя): текстуры
// берутся на компьютере игрока — из установленного клиента любой версии, а чего в нём нет (или игра ещё не скачана) —
// с серверов Mojang (или зеркала из настроек), только нужный кусок client.jar. Из них один раз рисуются объёмные иконки 256×256
// в userData/block-icons. Без игры и без интернета — блоки, нарисованные кодом (Rx5Art)
class RxBlockIcons {
    static VERSION = 3;
    // ключ → текстуры граней: [верх, левая, правая]; tint — цвет травы для серой текстуры, overlay — серая накладка на бока
    static BLOCKS = {
        grass_block: {top: "grass_block_top", left: "grass_block_side", overlay: "grass_block_side_overlay", tint: "#7cbd6b", ru: "Блок травы"},
        crafting_table: {top: "crafting_table_top", left: "crafting_table_front", right: "crafting_table_side", ru: "Верстак"},
        tnt: {top: "tnt_top", left: "tnt_side", ru: "Динамит"},
        diamond_ore: {top: "diamond_ore", ru: "Алмазная руда"},
        bookshelf: {top: "oak_planks", left: "bookshelf", ru: "Книжная полка"},
        furnace: {top: "furnace_top", left: "furnace_front", right: "furnace_side", ru: "Печь"},
        blast_furnace: {top: "blast_furnace_top", left: "blast_furnace_front", right: "blast_furnace_side", ru: "Плавильная печь"},
        barrel: {top: "barrel_top", left: "barrel_side", ru: "Бочка"},
        chiseled_bookshelf: {top: "chiseled_bookshelf_top", left: "chiseled_bookshelf_occupied", right: "chiseled_bookshelf_side", ru: "Резная книжная полка"},
        jukebox: {top: "jukebox_top", left: "jukebox_side", ru: "Проигрыватель"},
        note_block: {top: "note_block", ru: "Нотный блок"},
        command_block: {top: "command_block_side", left: "command_block_front", right: "command_block_side", ru: "Командный блок"},
        crafter: {top: "crafter_top", left: "crafter_north", right: "crafter_east", ru: "Автоверстак"},
        observer: {top: "observer_top", left: "observer_front", right: "observer_side", ru: "Наблюдатель"},
        target: {top: "target_top", left: "target_side", ru: "Мишень"},
        redstone_lamp: {top: "redstone_lamp_on", ru: "Лампа"},
        pumpkin: {top: "pumpkin_top", left: "carved_pumpkin", right: "pumpkin_side", ru: "Вырезанная тыква"},
        jack_o_lantern: {top: "pumpkin_top", left: "jack_o_lantern", right: "pumpkin_side", ru: "Светильник Джека"},
        melon: {top: "melon_top", left: "melon_side", ru: "Арбуз"},
        hay_block: {top: "hay_block_top", left: "hay_block_side", ru: "Сноп сена"},
        bee_nest: {top: "bee_nest_top", left: "bee_nest_front_honey", right: "bee_nest_side", ru: "Пчелиное гнездо"},
        honeycomb_block: {top: "honeycomb_block", ru: "Блок пчелиных сот"},
        oak_log: {top: "oak_log_top", left: "oak_log", ru: "Дубовое бревно"},
        jungle_log: {top: "jungle_log_top", left: "jungle_log", ru: "Тропическое бревно"},
        mangrove_log: {top: "mangrove_log_top", left: "mangrove_log", ru: "Мангровое бревно"},
        cherry_log: {top: "cherry_log_top", left: "cherry_log", ru: "Вишнёвое бревно"},
        cherry_planks: {top: "cherry_planks", ru: "Вишнёвые доски"},
        creaking_heart: {top: ["creaking_heart_top_awake", "creaking_heart_top_active"], left: ["creaking_heart_awake", "creaking_heart_active"], ru: "Сердце скрипуна"},
        oak_planks: {top: "oak_planks", ru: "Дубовые доски"},
        diamond_block: {top: "diamond_block", ru: "Алмазный блок"},
        gold_block: {top: "gold_block", ru: "Золотой блок"},
        emerald_block: {top: "emerald_block", ru: "Изумрудный блок"},
        iron_block: {top: "iron_block", ru: "Железный блок"},
        netherite_block: {top: "netherite_block", ru: "Незеритовый блок"},
        redstone_block: {top: "redstone_block", ru: "Блок редстоуна"},
        lapis_block: {top: "lapis_block", ru: "Лазуритовый блок"},
        coal_block: {top: "coal_block", ru: "Угольный блок"},
        amethyst_block: {top: "amethyst_block", ru: "Аметистовый блок"},
        copper_block: {top: "copper_block", ru: "Медный блок"},
        copper_bulb: {top: "copper_bulb_lit", ru: "Медная лампа"},
        chiseled_copper: {top: "chiseled_copper", ru: "Резной медный блок"},
        emerald_ore: {top: "emerald_ore", ru: "Изумрудная руда"},
        redstone_ore: {top: "redstone_ore", ru: "Редстоуновая руда"},
        gold_ore: {top: "gold_ore", ru: "Золотая руда"},
        deepslate_diamond_ore: {top: "deepslate_diamond_ore", ru: "Глубинносланцевая алмазная руда"},
        obsidian: {top: "obsidian", ru: "Обсидиан"},
        crying_obsidian: {top: "crying_obsidian", ru: "Плачущий обсидиан"},
        ancient_debris: {top: "ancient_debris_top", left: "ancient_debris_side", ru: "Древние обломки"},
        netherrack: {top: "netherrack", ru: "Незерак"},
        crimson_nylium: {top: "crimson_nylium", left: "crimson_nylium_side", ru: "Багровый нилий"},
        warped_nylium: {top: "warped_nylium", left: "warped_nylium_side", ru: "Искажённый нилий"},
        nether_bricks: {top: "nether_bricks", ru: "Незерские кирпичи"},
        magma: {top: "magma", ru: "Магма"},
        glowstone: {top: "glowstone", ru: "Светокамень"},
        end_stone: {top: "end_stone", ru: "Эндерняк"},
        purpur_block: {top: "purpur_block", ru: "Пурпурный блок"},
        sculk: {top: "sculk", ru: "Скалк"},
        sculk_catalyst: {top: "sculk_catalyst_top_bloom", left: "sculk_catalyst_side_bloom", ru: "Скалковый катализатор"},
        glazed_terracotta: {top: "light_blue_glazed_terracotta", ru: "Голубая глазурованная керамика"},
        orange_glazed_terracotta: {top: "orange_glazed_terracotta", ru: "Оранжевая глазурованная керамика"},
        magenta_glazed_terracotta: {top: "magenta_glazed_terracotta", ru: "Пурпурная глазурованная керамика"},
        prismarine: {top: "prismarine_bricks", ru: "Призмариновые кирпичи"},
        sea_lantern: {top: "sea_lantern", ru: "Морской фонарь"},
        tube_coral_block: {top: "tube_coral_block", ru: "Блок трубчатого коралла"},
        sponge: {top: "sponge", ru: "Губка"},
        moss_block: {top: "moss_block", ru: "Блок мха"},
        mycelium: {top: "mycelium_top", left: "mycelium_side", ru: "Мицелий"},
        podzol: {top: "podzol_top", left: "podzol_side", ru: "Подзол"},
        snow: {top: "snow", left: "grass_block_snow", ru: "Заснеженная трава"},
        packed_ice: {top: "packed_ice", ru: "Плотный лёд"},
        sandstone: {top: "sandstone_top", left: "sandstone", ru: "Песчаник"},
        sand: {top: "sand", ru: "Песок"},
        bricks: {top: "bricks", ru: "Кирпичи"},
        mossy_cobblestone: {top: "mossy_cobblestone", ru: "Замшелый булыжник"},
        cobblestone: {top: "cobblestone", ru: "Булыжник"},
        stone: {top: "stone", ru: "Камень"},
        dirt: {top: "dirt", ru: "Земля"}
    };
    // Имена файлов в клиентах до 1.13 (textures/blocks)
    static LEGACY = {
        grass_block_top: "grass_top", grass_block_side: "grass_side", grass_block_side_overlay: "grass_side_overlay", grass_block_snow: "grass_side_snowed",
        oak_planks: "planks_oak", furnace_front: "furnace_front_off", note_block: "noteblock", carved_pumpkin: "pumpkin_face_off", jack_o_lantern: "pumpkin_face_on",
        oak_log: "log_oak", oak_log_top: "log_oak_top", jungle_log: "log_jungle", jungle_log_top: "log_jungle_top", nether_bricks: "nether_brick", bricks: "brick",
        light_blue_glazed_terracotta: "glazed_terracotta_light_blue", orange_glazed_terracotta: "glazed_terracotta_orange", magenta_glazed_terracotta: "glazed_terracotta_magenta",
        podzol_top: "dirt_podzol_top", podzol_side: "dirt_podzol_side", packed_ice: "ice_packed", sandstone: "sandstone_normal", mossy_cobblestone: "cobblestone_mossy"
    };
    // Сборке без своей картинки блок достаётся по имени — из самых узнаваемых
    static DEFAULTS = ["grass_block", "crafting_table", "tnt", "diamond_ore", "bookshelf", "furnace", "pumpkin", "command_block", "cherry_log", "jukebox", "emerald_ore", "glowstone"];
    // Обычная версия — блоком, который в ней появился или стал её лицом: [номер 1.x, с какого патча, блок]
    static RELEASES = [
        [21, 11, "hay_block"], [21, 9, "copper_bulb"], [21, 6, "chiseled_copper"], [21, 4, "creaking_heart"], [21, 0, "crafter"],
        [20, 5, "chiseled_bookshelf"], [20, 0, "cherry_log"], [19, 3, "mangrove_log"], [19, 0, "sculk_catalyst"], [18, 0, "deepslate_diamond_ore"],
        [17, 0, "amethyst_block"], [16, 0, "crimson_nylium"], [15, 0, "bee_nest"], [14, 0, "barrel"], [13, 0, "tube_coral_block"],
        [12, 0, "glazed_terracotta"], [11, 0, "observer"], [10, 0, "magma"], [9, 0, "purpur_block"], [8, 0, "prismarine"], [7, 0, "podzol"],
        [6, 0, "coal_block"], [5, 0, "redstone_block"], [4, 0, "pumpkin"], [3, 0, "emerald_ore"], [2, 0, "redstone_lamp"], [1, 0, "sandstone"], [0, 0, "nether_bricks"]
    ];
    static LOADER_BADGES = new Set(["fabric", "quilt", "forge", "neoforge", "forgeOptiFine"]);

    static keys = [];
    static ready = false;
    static loading = null;
    static pending = "";
    static lastTry = 0;

    static dir = () => path.join(USERDATA_PATH, "block-icons");
    static file = (key) => path.join(RxBlockIcons.dir(), `${key}.png`);
    static has = (key) => RxBlockIcons.keys.includes(key);
    // Метка в адресе: перерисованная иконка не берётся из кеша картинок
    static stamp = 0;
    static url = (key) => RxBlockIcons.has(key) ? `${pathToFileURL(RxBlockIcons.file(key)).href}?v=${RxBlockIcons.stamp}` : "";

    static hash = (text) => {
        let value = 0;
        for (const char of String(text || "")) value = (value * 31 + char.charCodeAt(0)) >>> 0;
        return value;
    };
    // Блока может ещё не быть (в 1.12.2 нет вишни) — тогда следующий из списка
    static forSeed = (seed) => {
        const list = RxBlockIcons.DEFAULTS, start = RxBlockIcons.hash(seed) % list.length;
        for (let i = 0; i < list.length; i++) if (RxBlockIcons.has(list[(start + i) % list.length])) return list[(start + i) % list.length];
        return list[start];
    };
    static forVersion = (version) => {
        const text = String(version || ""), match = text.match(/^1\.(\d+)(?:\.(\d+))?/);
        const [, , key] = match && RxBlockIcons.RELEASES.find(([minor, patch]) => Number(match[1]) === minor && Number(match[2] || 0) >= patch) || [];
        // Снимки (25w14a) — командный блок, бета и альфа — булыжник, новая нумерация (26.1) — трава
        return key || (/^\d\dw\d/.test(text) ? "command_block" : /^(?:[abc]\d|rd-|inf-)/i.test(text) ? "cobblestone" : "grass_block");
    };
    static versionUrl = (version) => RxBlockIcons.url(RxBlockIcons.forVersion(version)) || RxBlockIcons.url("grass_block");
    // Значок загрузчика в углу блока: Fabric и Forge одной версии игры отличаются с первого взгляда
    static loaderBadge = (type) => RxBlockIcons.ready && RxBlockIcons.LOADER_BADGES.has(type) ? `assets/versions/${type}.webp` : "";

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
            // Картинку удалили из папки — показываем блок, а не пустой квадрат
            if (!stamp) return RxBlockIcons.url(RxBlockIcons.forSeed(id));
            return `${pathToFileURL(file).href}?v=${stamp}`;
        }
        if (typeof manifest?.icon === "string" && /^https:\/\//.test(manifest.icon)) return manifest.icon;
        return RxBlockIcons.url(RxBlockIcons.forSeed(id));
    };

    // ---------- источник текстур ----------
    // Установленные ванильные клиенты: сначала свежие (текстуры в textures/block), затем старые вплоть до 1.6 (textures/blocks)
    static findClientJars = async () => {
        const root = path.join(GAME_DATA, "versions");
        let files = [];
        try { files = await fsPromises.rxList(root, {depth: 2}); } catch (_) { return []; }
        const release = /^(\d+)\.(\d+)(?:\.(\d+))?$/;
        const jars = files.filter(item => item.kind !== "dir" && item.size > 1024 * 1024)
            .map(item => item.name.split(/[\\/]/))
            .filter(([name, file]) => file?.toLowerCase() === `${name}.jar`.toLowerCase())
            .map(([name, file]) => ({name, jar: path.join(root, name, file), number: release.test(name)}));
        // Чистые номера версий — от новых к старым, остальное (загрузчики, свои версии) — в конце
        jars.sort((a, b) => (Number(b.number) - Number(a.number)) || (a.number ? RxVersionsManager.compareGameVersions(b.name, a.name) : 0));
        return jars.slice(0, 6);
    };

    static list = (value) => Array.isArray(value) ? value : value ? [value] : [];
    static textureNames = () => [...new Set(Object.values(RxBlockIcons.BLOCKS)
        .flatMap(block => [block.top, block.left, block.right, block.overlay].flatMap(RxBlockIcons.list)))];

    // Путь внутри client.jar → имя текстуры (новое и старое расположение)
    static texturePaths = (names) => {
        const paths = new Map();
        for (const name of names) {
            paths.set(`assets/minecraft/textures/block/${name}.png`, name);
            paths.set(`assets/minecraft/textures/blocks/${RxBlockIcons.LEGACY[name] || name}.png`, name);
        }
        return paths;
    };

    // Блоки, которым не хватает текстур
    static missing = (textures) => Object.entries(RxBlockIcons.BLOCKS)
        .filter(([, block]) => [block.top, block.left, block.right].some(value => value && !RxBlockIcons.list(value).some(name => textures[name]))).map(([key]) => key);

    static readTextures = async () => {
        const textures = {}, sources = [];
        for (const item of await RxBlockIcons.findClientJars()) {
            const wanted = RxBlockIcons.texturePaths(RxBlockIcons.textureNames().filter(name => !textures[name]));
            const entries = await RxModMeta.readEntries(item.jar, (name) => wanted.has(name), 256 * 1024);
            let found = 0;
            for (const [file, data] of Object.entries(entries)) {
                const name = wanted.get(file);
                if (!textures[name]) { textures[name] = data; found++; }
            }
            if (found) sources.push(`${item.name}:${found}`);
            if (!RxBlockIcons.missing(textures).length) break;
        }
        return {textures, sources};
    };

    // ---------- текстуры с серверов Mojang ----------
    static MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
    static MAX_PART = 12 * 1024 * 1024;

    // Первый ответивший источник: сервер Mojang или зеркало, выбранное в настройках
    static fromMirrors = async (url, load) => {
        let failure = null;
        for (const candidate of RxGameFiles.urls(url)) {
            try { return await load(candidate); } catch (error) { failure = error; }
        }
        throw failure || new Error("No source");
    };

    // Кусок файла по адресу. Сервер, который не умеет отдавать части, не подходит: качать весь клиент ради иконок незачем
    static readRange = async (url, from, to) => {
        const size = to - from + 1;
        if (!(from >= 0) || size <= 0 || size > RxBlockIcons.MAX_PART) throw new Error("Invalid range");
        const response = await RxHttp.request(url, {headers: {Range: `bytes=${from}-${to}`}, compress: false, maxBytes: size, timeout: 30000});
        if (response.status !== 206 || response.body.length !== size) throw new Error(`Range is not supported [${response.status}]`);
        return response.body;
    };

    // Оглавление ZIP: имя → где лежит и как сжато
    static parseDirectory = (data, count) => {
        const entries = new Map();
        for (let i = 0, at = 0; i < count && at + 46 <= data.length && data.readUInt32LE(at) === 0x02014b50; i++) {
            const nameLength = data.readUInt16LE(at + 28), next = at + 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
            entries.set(data.toString("utf8", at + 46, at + 46 + nameLength), {
                method: data.readUInt16LE(at + 10), packed: data.readUInt32LE(at + 20), size: data.readUInt32LE(at + 24), at: data.readUInt32LE(at + 42)
            });
            at = next;
        }
        return entries;
    };

    static inflate = async (data) => {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return Buffer.from(await new Response(stream).arrayBuffer());
    };

    static readRemote = async (names) => {
        const manifest = await RxBlockIcons.fromMirrors(RxBlockIcons.MANIFEST_URL, url => RxHttp.json(url, {timeout: 20000}));
        const latest = manifest?.versions?.find(item => item.id === manifest.latest?.release);
        if (!latest?.url) throw new Error("Release not found");
        const client = (await RxBlockIcons.fromMirrors(latest.url, url => RxHttp.json(url, {timeout: 20000})))?.downloads?.client;
        if (!client?.url || !(client.size > 65536)) throw new Error("Client not found");
        return RxBlockIcons.fromMirrors(client.url, async (url) => {
            const tail = await RxBlockIcons.readRange(url, client.size - 65536, client.size - 1);
            let end = tail.length - 22;
            while (end >= 0 && tail.readUInt32LE(end) !== 0x06054b50) end--;
            if (end < 0) throw new Error("Archive directory not found");
            const length = tail.readUInt32LE(end + 12), start = tail.readUInt32LE(end + 16);
            const entries = RxBlockIcons.parseDirectory(await RxBlockIcons.readRange(url, start, start + length - 1), tail.readUInt16LE(end + 10));
            const files = [...RxBlockIcons.texturePaths(names)].map(([file, name]) => ({name, ...entries.get(file)}))
                .filter(item => item.size > 0 && item.size <= 256 * 1024 && item.packed <= 256 * 1024 && [0, 8].includes(item.method)).sort((a, b) => a.at - b.at);
            // Текстуры лежат в архиве рядом: соседние забираем одним запросом
            const parts = [];
            for (const file of files) {
                const stop = Math.min(start, file.at + 30 + 1024 + file.packed), last = parts.at(-1);
                if (last && file.at - last.stop < 256 * 1024 && stop - last.from <= RxBlockIcons.MAX_PART) {
                    last.stop = Math.max(last.stop, stop);
                    last.files.push(file);
                } else parts.push({from: file.at, stop, files: [file]});
            }
            const textures = {};
            for (const part of parts.slice(0, 40)) {
                const data = await RxBlockIcons.readRange(url, part.from, part.stop - 1);
                for (const file of part.files) {
                    const at = file.at - part.from;
                    if (data.readUInt32LE(at) !== 0x04034b50) continue;
                    const body = at + 30 + data.readUInt16LE(at + 26) + data.readUInt16LE(at + 28), packed = data.subarray(body, body + file.packed);
                    try {
                        const texture = file.method ? await RxBlockIcons.inflate(packed) : Buffer.from(packed);
                        if (texture.length === file.size) textures[file.name] = texture;
                    } catch (_) {}
                }
            }
            return {textures, source: `Mojang ${latest.id}:${Object.keys(textures).length}`};
        });
    };

    // ---------- отрисовка ----------
    static loadImage = (buffer) => new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        const data = require("../archiveMetadata").pngBase64(buffer);
        if (!data) return reject(new Error("Not a PNG"));
        image.src = `data:image/png;base64,${data}`;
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

    // Бок травы: поверх земли — та же зелёная накладка, что и сверху (как в инвентаре)
    static overlay = (canvas, image, tint) => {
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(RxBlockIcons.face(image, tint), 0, 0, canvas.width, canvas.height);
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

    static encode = (canvas) => new Promise((resolve, reject) => canvas.toBlob(blob => blob
        ? blob.arrayBuffer().then(data => resolve(Buffer.from(data)), reject) : reject(new Error("PNG encoding failed")), "image/png"));

    static canDownload = async () => !RxPrivacy.isParanoid() && await RxNetwork.check();

    // Нарисовать иконки из текстур. Возвращает готовые ключи; уже нарисованные блоки пропускаются
    static draw = async (textures, skip = new Set()) => {
        const images = {}, keys = [];
        for (const [name, data] of Object.entries(textures)) {
            try { images[name] = await RxBlockIcons.loadImage(data); } catch (_) {}
        }
        const pick = (value) => RxBlockIcons.list(value).map(name => images[name]).find(Boolean);
        for (const [key, block] of Object.entries(RxBlockIcons.BLOCKS)) {
            if (skip.has(key)) continue;
            const top = pick(block.top), left = pick(block.left || block.top), right = pick(block.right || block.left || block.top);
            if (!top || !left || !right) continue;
            const sides = [RxBlockIcons.face(left), RxBlockIcons.face(right)], overlay = pick(block.overlay);
            if (overlay) sides.forEach(side => RxBlockIcons.overlay(side, overlay, block.tint));
            const png = await RxBlockIcons.encode(RxBlockIcons.render(RxBlockIcons.face(top, block.tint), ...sides));
            const target = RxBlockIcons.file(key), temp = `${target}.tmp`;
            await fsPromises.writeFile(temp, png);
            await fsPromises.rename(temp, target);
            keys.push(key);
            // Между иконками управление отдаётся браузеру: интерфейс остаётся плавным
            await new Promise(resolve => setTimeout(resolve, 0));
        }
        return keys;
    };

    static save = (keys, source) => fsPromises.writeFile(path.join(RxBlockIcons.dir(), "index.json"),
        JSON.stringify({version: RxBlockIcons.VERSION, source, keys, checkedAt: Date.now()}));

    // Порядок в окне выбора — как в списке BLOCKS, а не как рисовались
    static publish = (keys, stamp = Date.now()) => {
        const present = new Set(keys);
        RxBlockIcons.keys = Object.keys(RxBlockIcons.BLOCKS).filter(key => present.has(key));
        RxBlockIcons.stamp = stamp;
        RxBlockIcons.ready = RxBlockIcons.keys.length > 0;
        if (RxBlockIcons.ready) document.dispatchEvent(new CustomEvent("rxBlockIconsReady"));
    };

    static build = async (have = []) => {
        await fsPromises.mkdir(RxBlockIcons.dir(), {recursive: true});
        const local = await RxBlockIcons.readTextures();
        let keys = [...have, ...await RxBlockIcons.draw(local.textures, new Set(have))], source = local.sources.join(", ");
        // Что есть в установленной игре — показываем сразу, остальное догружаем
        if (keys.length > have.length) {
            await RxBlockIcons.save(keys, source);
            RxBlockIcons.publish(keys);
        }
        const missing = Object.keys(RxBlockIcons.BLOCKS).filter(key => !keys.includes(key));
        if (missing.length && await RxBlockIcons.canDownload()) {
            try {
                const names = [...new Set(missing.flatMap(key => ["top", "left", "right", "overlay"].flatMap(side => RxBlockIcons.list(RxBlockIcons.BLOCKS[key][side]))))];
                const remote = await RxBlockIcons.readRemote(names);
                const added = await RxBlockIcons.draw({...local.textures, ...remote.textures}, new Set(keys));
                source = [source, remote.source].filter(Boolean).join(", ");
                keys = [...keys, ...added];
                await RxBlockIcons.save(keys, source);
                if (added.length) RxBlockIcons.publish(keys);
            } catch (error) {
                RxCollector.writeLog(`BlockIcons: download failed [error=${error?.message || error}]`);
            }
        }
        RxCollector.writeLog(`BlockIcons: ${keys.length}/${Object.keys(RxBlockIcons.BLOCKS).length} [${source || "no textures"}]`);
        return keys;
    };

    static readIndex = async () => {
        try {
            const dir = RxBlockIcons.dir();
            const [rawIndex, entries] = await Promise.all([fsPromises.readFile(path.join(dir, "index.json"), "utf8"), fsPromises.readdir(dir)]);
            const index = JSON.parse(rawIndex), present = new Set(entries.map(name => name.toLowerCase()));
            return {...index, keys: (Array.isArray(index.keys) ? index.keys : []).filter(key => RxBlockIcons.BLOCKS[key] && present.has(`${key}.png`.toLowerCase()))};
        } catch (_) {
            return {version: 0, keys: [], checkedAt: 0};
        }
    };

    static RETRY_MS = 24 * 3600e3;
    static init = () => {
        if (RxBlockIcons.loading) return RxBlockIcons.loading;
        RxBlockIcons.lastTry = Date.now();
        RxBlockIcons.loading = (async () => {
            const index = await RxBlockIcons.readIndex();
            const current = index.version === RxBlockIcons.VERSION;
            // Иконки прошлой версии лаунчера показываем, пока рисуются новые
            if (index.keys.length) RxBlockIcons.publish(index.keys, index.checkedAt || 1);
            const complete = index.keys.length === Object.keys(RxBlockIcons.BLOCKS).length;
            if (!current || !index.keys.length || (!complete && Date.now() - (index.checkedAt || 0) > RxBlockIcons.RETRY_MS)) {
                try { await RxBlockIcons.build(current ? index.keys : []); } catch (error) {
                    RxCollector.writeLog(`BlockIcons: build failed [error=${error?.message || error}]`);
                }
            }
            return RxBlockIcons.ready;
        })().finally(() => { if (!RxBlockIcons.ready) RxBlockIcons.loading = null; });
        return RxBlockIcons.loading;
    };

    // ---------- выбор иконки в окне сборки ----------
    static renderPicker = (selected) => {
        RxBlockIcons.pending = selected || "";
        const $pick = $("[data-block-pick]");
        $pick.prop("hidden", false);
        $pick.find("[data-block-grid]").html(RxBlockIcons.ready ? RxBlockIcons.gridHtml() : `<div class="block-pick-empty"><span class="material-symbols-outlined">view_in_ar</span>
            <p>${Rx5.esc(Rx5.t(RxBlockIcons.loading ? "create.picLoading" : "create.picEmpty"))}</p></div>`);
    };

    // Сначала блоки версий игры с подписью (1.12.2, 1.8.9…), затем остальные
    static gridHtml = () => {
        const versions = new Map(RxBlockIcons.RELEASES.filter(([, , key]) => RxBlockIcons.has(key)).map(release => [release[2], RxBlockIcons.releaseLabel(release)]));
        const button = (key) => {
            const label = Rx5.esc(RxBlockIcons.label(key)), version = versions.get(key);
            return `<button type="button" class="block-pick${key === RxBlockIcons.pending ? " on" : ""}${version ? " ver" : ""}" data-block-icon="${key}"
                title="${version ? `${version} · ` : ""}${label}" aria-label="${version ? `${version} · ` : ""}${label}" style="background-image:url('${RxBlockIcons.url(key)}')">${version ? `<span>${version}</span>` : ""}</button>`;
        };
        const section = (title, keys) => keys.length ? `<h3>${Rx5.esc(Rx5.t(title))}</h3>${keys.map(button).join("")}` : "";
        return section("create.picVersions", [...versions.keys()]) + section("create.picMore", RxBlockIcons.keys.filter(key => !versions.has(key)));
    };

    // Последний патч старых версий: их так и называют — 1.12.2, 1.8.9, 1.7.10
    static LAST_PATCH = {18: 2, 17: 1, 16: 5, 15: 2, 14: 4, 13: 2, 12: 2, 11: 2, 10: 2, 9: 4, 8: 9, 7: 10, 6: 4, 5: 2, 4: 7, 3: 2, 2: 5};
    static releaseLabel = ([minor, patch]) => [1, minor, patch || RxBlockIcons.LAST_PATCH[minor]].filter(part => part !== undefined && part !== 0 || part === minor).join(".");

    static label = (key) => RxTranslator.getCurrentLanguage() === "ru" && RxBlockIcons.BLOCKS[key]?.ru || key.split("_").map(part => part[0].toUpperCase() + part.slice(1)).join(" ");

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
        // Появился интернет — догружаем недостающие блоки, не дожидаясь перезапуска
        window.addEventListener("online", () => { if (!RxBlockIcons.ready) RxBlockIcons.init(); });
        // Версии появились (скачалась первая) — пробуем нарисовать иконки снова
        document.addEventListener("showModalEvent", () => {
            if (!RxBlockIcons.ready && !RxBlockIcons.loading && Date.now() - RxBlockIcons.lastTry > 60000) RxBlockIcons.init();
        });
        RxBlockIcons.init();
    };
}
