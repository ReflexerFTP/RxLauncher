// «Что нового»: описание изменений мода или сборки до обновления — от стоящей версии до новой. В списке модов видно,
// что именно обновится, и лишнее можно снять
class RxChangelog {
    static MAX_VERSIONS = 6;
    static MAX_LINES = 60;

    static t = (key) => MESSAGES.changelog?.[key] || key;
    static escape = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);

    // Версии новее стоящей, от новых к старым. Стоящей в списке нет (снята с публикации) — только та, что ставим
    static between = (versions, currentId, latest) => {
        const list = [...(versions || [])].sort((a, b) => Date.parse(b.date_published) - Date.parse(a.date_published));
        const from = list.findIndex(version => version.id === latest.id), to = list.findIndex(version => version.id === currentId);
        return from < 0 || to <= from ? [latest] : list.slice(from, to);
    };

    static lines = (changelog) => RxCatalog.cleanText(changelog).split("\n").map(line => line.replace(/\s+/g, " ").trim())
        .filter(line => /[\p{L}\p{N}]/u.test(line)).slice(0, RxChangelog.MAX_LINES);

    static bodyHtml = (versions) => {
        const esc = RxChangelog.escape;
        const shown = versions.slice(0, RxChangelog.MAX_VERSIONS);
        const rest = versions.length - shown.length;
        return shown.map(version => {
            const lines = RxChangelog.lines(version.changelog);
            const date = Date.parse(version.date_published);
            return `<section><h4>${esc(version.version_number)}${date ? `<small>${esc(RxModsManager.formatDate(date))}</small>` : ""}</h4>
                ${lines.length ? lines.map(line => `<p>${esc(line)}</p>`).join("") : `<em>${esc(RxChangelog.t("silent"))}</em>`}</section>`;
        }).join("") + (rest > 0 ? `<em>${esc(RxChangelog.t("rest").replace("{0}", rest))}</em>` : "");
    };

    // entries: {id, title, icon, from, to, currentId, latest, load(), link}; selectable — у каждого мода галочка.
    // Ответ: id выбранных записей или null, если передумали
    static open = async ({title, text = "", confirmText, entries, selectable = false}) => {
        const esc = RxChangelog.escape;
        const content = document.createElement("div");
        content.className = "cl-list";
        content.innerHTML = entries.map((entry, index) => `<article class="cl-item" data-cl="${index}">
            <div class="cl-head">
                <button type="button" class="transparent cl-open" data-cl-open aria-expanded="false">
                    ${entry.icon ? `<img src="${esc(entry.icon)}" alt=""/>` : `<span class="material-symbols-outlined cl-icon">extension</span>`}
                    <span class="cl-copy"><b>${esc(entry.title)}</b><small>${esc([entry.from, entry.to].filter(Boolean).join(" → "))}</small></span>
                    <span class="material-symbols-outlined cl-arrow">expand_more</span>
                </button>
                ${selectable ? `<label class="switch" title="${esc(RxChangelog.t("include"))}"><input type="checkbox" data-check="${index}" checked><span class="inner"></span></label>` : ""}
            </div>
            <div class="cl-body" hidden></div>
        </article>`).join("");
        const loaded = new Set();
        const toggle = async (index, open) => {
            const card = content.querySelector(`[data-cl="${index}"]`), body = card.querySelector(".cl-body"), entry = entries[index];
            const expand = open ?? body.hidden;
            body.hidden = !expand;
            card.classList.toggle("open", expand);
            card.querySelector("[data-cl-open]").setAttribute("aria-expanded", String(expand));
            if (!expand || loaded.has(index)) return;
            loaded.add(index);
            body.innerHTML = `<em>${esc(MESSAGES.mods.catalogLoading)}</em>`;
            let versions = [entry.latest];
            try {
                versions = RxChangelog.between(await entry.load(), entry.currentId, entry.latest);
            } catch (error) {
                RxCollector.writeLog(`Changelog: Only the latest version is shown [project=${entry.title}] [error=${error?.message || error}]`);
            }
            body.innerHTML = RxChangelog.bodyHtml(versions);
            RxTextTranslate.attach(body, entry.link || "");
        };
        content.addEventListener("click", (event) => {
            const button = event.target.closest?.("[data-cl-open]");
            if (button) toggle(Number(button.closest("[data-cl]").dataset.cl));
        });
        toggle(0, true);
        const result = await RxDialog.open({
            icon: "auto_awesome", title, text, content, wide: true,
            buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}, {id: "ok", text: confirmText, icon: "download", primary: true, requiresCheck: selectable}]
        });
        if (result.button !== "ok") return null;
        return entries.filter((_, index) => !selectable || result.checks[index]).map(entry => entry.id);
    };

    // Моды, которым нашлось обновление, → выбранные или null
    static forMods = async (updates, target) => {
        const projects = new Map();
        try {
            const ids = updates.map(item => item.current.projectId);
            (await RxModrinthCatalog.call("GET", `/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`) || []).forEach(project => projects.set(project.id, project));
        } catch (error) {
            RxCollector.writeLog(`Changelog: Titles not loaded [error=${error?.message || error}]`);
        }
        const query = target?.loader ? new URLSearchParams({
            loaders: JSON.stringify(RxModrinthCatalog.loadersFor(target.loader)), game_versions: JSON.stringify([target.game])}) : "";
        const chosen = await RxChangelog.open({
            title: RxChangelog.t("title"), text: RxChangelog.t("modsText"), confirmText: RxChangelog.t("updateChosen"), selectable: true,
            entries: updates.map(item => {
                const project = projects.get(item.current.projectId);
                return {
                    id: item.current.projectId, title: project?.title || path.parse(item.current.file).name, icon: project?.icon_url || "",
                    from: item.current.versionNumber || "", to: item.version.version_number, currentId: item.current.versionId, latest: item.version,
                    load: () => RxModrinthCatalog.call("GET", `/project/${encodeURIComponent(item.current.projectId)}/version?${query}`),
                    link: `https://modrinth.com/mod/${project?.slug || item.current.projectId}/version/${item.version.id}`
                };
            })
        });
        return chosen && updates.filter(item => chosen.includes(item.current.projectId));
    };

    // Сборка с Modrinth: true — обновляем
    static forPack = async (manifest, version, text) => Boolean(await RxChangelog.open({
        title: RxCatalog.t("packUpdateTitle"), text, confirmText: RxCatalog.t("packUpdateConfirm"),
        entries: [{
            id: manifest.id, title: manifest.source.title || manifest.displayName, icon: "", from: manifest.source.versionNumber || "", to: version.version_number,
            currentId: manifest.source.versionId, latest: version,
            load: async () => (await RxCatalog.projectVersions(manifest.source.projectId, {game_versions: [manifest.baseVersion?.number]}))
                .filter(item => !(version.loaders || []).length || (item.loaders || []).some(loader => version.loaders.includes(loader))),
            link: `https://modrinth.com/modpack/${manifest.source.projectId}/version/${version.id}`
        }]
    }));
}
