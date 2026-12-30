// Избранное в каталоге: моды, сборки, шейдеры и паки, отложенные на потом. Хранится в папке данных лаунчера,
// поэтому список есть и без сети; свежие загрузки и версии игры подтягиваются с Modrinth при открытии
class RxFavorites {
    static FILE = "favorites.json";
    static LIMIT = 500;
    static REFRESH_MS = 6 * 60 * 60 * 1000;
    static LOADERS = ["fabric", "quilt", "forge", "neoforge", "liteloader", "rift", "iris", "optifine", "oculus", "canvas", "vanilla", "datapack"];
    static items = null;

    static file = () => path.join(USERDATA_PATH, RxFavorites.FILE);
    static valid = (item) => item && typeof item === "object" && /^[A-Za-z0-9]{8}$/.test(item.id || "") && typeof item.type === "string" && typeof item.title === "string";
    static all = () => {
        if (!RxFavorites.items) {
            try {
                const saved = JSON.parse(fs.readFileSync(RxFavorites.file(), "utf8"));
                RxFavorites.items = (Array.isArray(saved?.items) ? saved.items : []).filter(RxFavorites.valid).slice(0, RxFavorites.LIMIT);
            } catch (_) {
                RxFavorites.items = [];
            }
        }
        return RxFavorites.items;
    };
    static save = () => {
        const temporary = `${RxFavorites.file()}.tmp`;
        fs.writeFileSync(temporary, JSON.stringify({version: 1, items: RxFavorites.items}));
        fs.renameSync(temporary, RxFavorites.file());
    };

    static has = (id) => RxFavorites.all().some(item => item.id === id);
    static count = (type) => RxFavorites.all().filter(item => item.type === type).length;

    // Из ответа поиска (hit) или из карточки проекта (project) — одни и те же поля
    static fromHit = (type, hit, previous = {}) => {
        const categories = hit.categories || [];
        return {
            id: hit.project_id || hit.id, type, slug: hit.slug || previous.slug || "", title: String(hit.title || previous.title || ""),
            description: String(hit.description || "").slice(0, 400), author: hit.author || previous.author || "", icon_url: hit.icon_url || "",
            downloads: hit.downloads || 0, follows: hit.follows ?? hit.followers ?? 0, date_modified: hit.date_modified || hit.updated || "",
            versions: (hit.versions || hit.game_versions || []).filter(version => /^\d+(\.\d+)+$/.test(version)),
            loaders: hit.loaders || categories.filter(name => RxFavorites.LOADERS.includes(name)),
            categories: categories.filter(name => !RxFavorites.LOADERS.includes(name)),
            at: previous.at || Date.now(), checked: Date.now()
        };
    };
    static toHit = (item) => ({...item, project_id: item.id, project_type: item.type});

    // true — теперь в избранном
    static toggle = (type, hit) => {
        const id = hit?.project_id || hit?.id;
        const items = RxFavorites.all();
        const index = items.findIndex(item => item.id === id);
        if (index >= 0) items.splice(index, 1);
        else {
            const item = RxFavorites.fromHit(type, hit || {});
            if (!RxFavorites.valid(item)) return false;
            items.unshift(item);
            items.length = Math.min(items.length, RxFavorites.LIMIT);
        }
        RxFavorites.save();
        return index < 0;
    };

    static SORTS = {
        relevance: (a, b) => b.at - a.at, newest: (a, b) => b.at - a.at,
        downloads: (a, b) => b.downloads - a.downloads, follows: (a, b) => b.follows - a.follows,
        updated: (a, b) => (Date.parse(b.date_modified) || 0) - (Date.parse(a.date_modified) || 0)
    };
    static list = (type, {query = "", game = "", sort = "relevance"} = {}) => {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        return RxFavorites.all().filter(item => item.type === type && (!game || item.versions.includes(game))
            && words.every(word => `${item.title} ${item.description} ${item.author}`.toLowerCase().includes(word)))
            .sort(RxFavorites.SORTS[sort] || RxFavorites.SORTS.relevance);
    };

    // Есть ли у проекта файл для выбранной версии игры и загрузчика; сборки ставятся со своей версией — им подходит всё
    static fits = (item, target, loaders = []) => {
        if (item.type === "modpack" || !target?.game || !item.versions.length) return true;
        // Паки и шейдеры часто не отмечают новые версии игры, хотя работают на них
        if (item.type !== "mod" && item.type !== "datapack") return true;
        return item.versions.includes(target.game) && (item.type !== "mod" || !loaders.length || !item.loaders.length || item.loaders.some(loader => loaders.includes(loader)));
    };

    // Свежие данные о проектах раздела; true — что-то поменялось и список стоит перерисовать
    static refresh = async (type) => {
        const stale = RxFavorites.all().filter(item => item.type === type && Date.now() - (item.checked || 0) > RxFavorites.REFRESH_MS);
        if (!stale.length) return false;
        let changed = false;
        for (let from = 0; from < stale.length; from += 100) {
            const ids = stale.slice(from, from + 100).map(item => item.id);
            const projects = await RxHttp.json(`https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`);
            for (const project of projects || []) {
                const index = RxFavorites.all().findIndex(item => item.id === project.id);
                if (index < 0) continue;
                RxFavorites.items[index] = RxFavorites.fromHit(type, project, RxFavorites.items[index]);
                changed = true;
            }
        }
        if (changed) RxFavorites.save();
        return changed;
    };

    // ---------- кнопки ----------
    static escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);
    static buttonHtml = (id) => {
        const on = RxFavorites.has(id);
        return `<button class="transparent mc-open p5-ic mc-fav${on ? " on" : ""}" data-favorite="${RxFavorites.escape(id)}" aria-pressed="${on}" title="${RxFavorites.escape(MESSAGES.favorites[on ? "remove" : "add"])}"><span class="material-symbols-outlined">bookmark</span></button>`;
    };
    static chipHtml = (type, active) => {
        const count = RxFavorites.count(type);
        return `<button type="button" class="mc-fav-chip${active ? " active" : ""}" data-favorites-view><span class="material-symbols-outlined">bookmark</span>${RxFavorites.escape(MESSAGES.favorites.title)}${count ? `<b>${count}</b>` : ""}</button>`;
    };

    // Нажатие на закладку в любом из каталогов: одинаковые кнопки обновляются все сразу
    static click = (type, hit) => {
        const id = hit.project_id || hit.id;
        try {
            RxFavorites.toggle(type, hit);
        } catch (error) {
            RxCollector.writeLog(`Favorites: Not saved [error=${error?.message || error}]`);
            RxFavorites.items = null;
            RxToasts.create(MESSAGES.favorites.failed, "error", "", "error");
        }
        $(`[data-favorite="${CSS.escape(id)}"]`).each(function () { $(this).replaceWith(RxFavorites.buttonHtml(id)); });
        const count = RxFavorites.count(type);
        $(`#modal-catalog [data-favorites-view], #modal-mods [data-favorites-view]`).each(function () {
            const own = this.closest("#modal-mods") ? "mod" : RxCatalog.state.type;
            if (own === type) $(this).replaceWith(RxFavorites.chipHtml(type, this.classList.contains("active")));
        });
        return count;
    };
}
