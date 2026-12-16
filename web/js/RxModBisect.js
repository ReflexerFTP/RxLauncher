// Мастер «Найти сломанный мод (50/50 Bisect)»: бинарный поиск конфликтного JAR с гарантированным откатом
class RxModBisect {
    static CONFIG_KEY = "modBisectSession";

    static t = (key, fallback = "") => MESSAGES.bisect?.[key] || fallback;

    static estimateSteps = (count) => count <= 1 ? 0 : Math.ceil(Math.log2(count));

    static createSession = ({versionId, modsPath, enabledFiles}) => {
        const list = [...new Set((enabledFiles || []).map(String).filter(name => /\.jar$/i.test(name)))].sort((a, b) => a.localeCompare(b));
        if (list.length < 2) return null;
        const mid = Math.ceil(list.length / 2);
        return {
            versionId: String(versionId || ""),
            modsPath: String(modsPath || ""),
            originalEnabled: list,
            suspects: list,
            testing: list.slice(0, mid),
            step: 1,
            totalSteps: RxModBisect.estimateSteps(list.length),
            culprit: ""
        };
    };

    static advance = (session, crashed) => {
        if (!session || !Array.isArray(session.suspects) || session.culprit) return session;
        const testSet = new Set(session.testing || []);
        const nextSuspects = crashed
            ? session.suspects.filter(name => testSet.has(name))
            : session.suspects.filter(name => !testSet.has(name));
        if (nextSuspects.length <= 1) {
            return {
                ...session,
                suspects: nextSuspects,
                testing: [],
                culprit: nextSuspects[0] || ""
            };
        }
        const mid = Math.ceil(nextSuspects.length / 2);
        return {
            ...session,
            suspects: nextSuspects,
            testing: nextSuspects.slice(0, mid),
            step: Number(session.step || 1) + 1,
            culprit: ""
        };
    };

    static load = () => {
        const s = typeof RxConfig !== "undefined" ? RxConfig.read(RxModBisect.CONFIG_KEY, null) : null;
        return s && Array.isArray(s.originalEnabled) && s.modsPath ? s : null;
    };

    static save = (session) => {
        if (typeof RxConfig !== "undefined") RxConfig.write(RxModBisect.CONFIG_KEY, session || null);
    };

    static applyEnabledSet = (modsPath, originalEnabled, enabledList) => {
        const want = new Set(enabledList || []);
        let changed = 0;
        for (const baseName of originalEnabled || []) {
            if (!/\.jar$/i.test(baseName) || path.basename(baseName) !== baseName) continue;
            const onPath = path.join(modsPath, baseName);
            const offPath = `${onPath}.disabled`;
            try {
                if (want.has(baseName)) {
                    if (!fs.existsSync(onPath) && fs.existsSync(offPath)) {
                        fs.renameSync(offPath, onPath);
                        changed++;
                    }
                } else if (fs.existsSync(onPath) && !fs.existsSync(offPath)) {
                    fs.renameSync(onPath, offPath);
                    changed++;
                }
            } catch (error) {
                RxCollector.writeLog(`Bisect: rename failed [file=${baseName}] [error=${error?.message || error}]`);
            }
        }
        return changed;
    };

    static activeForContext = (context = RxModsManager.getContext()) => {
        const session = RxModBisect.load();
        if (!session || !context) return null;
        if (path.resolve(session.modsPath).toLowerCase() !== path.resolve(context.modsPath).toLowerCase()) return null;
        return session;
    };

    static start = async () => {
        const context = RxModsManager.getContext();
        if (!context) return false;
        const existing = RxModBisect.load();
        if (existing) {
            const restoreOld = await RxDialog.confirm({
                icon: "troubleshoot",
                title: RxModBisect.t("alreadyTitle", "Уже запущен поиск виновника"),
                text: RxModBisect.t("alreadyText", "Сначала вернуть все моды из прошлой проверки и начать заново?"),
                confirmText: RxModBisect.t("restart", "Вернуть и начать заново")
            });
            if (!restoreOld) return false;
            RxModBisect.applyEnabledSet(existing.modsPath, existing.originalEnabled, existing.originalEnabled);
            RxModBisect.save(null);
        }
        const enabledFiles = RxModsManager.scan().filter(f => f.enabled && f.valid).map(f => f.fileName);
        if (enabledFiles.length < 2) {
            RxToasts.create(RxModBisect.t("needTwo", "Нужно минимум 2 включённых мода"), "info", "", "warning");
            return false;
        }
        const session = RxModBisect.createSession({versionId: context.versionId, modsPath: context.modsPath, enabledFiles});
        RxModBisect.save(session);
        RxModBisect.applyEnabledSet(session.modsPath, session.originalEnabled, session.testing);
        RxCollector.writeLog(`Bisect: Started [version=${session.versionId}] [mods=${session.originalEnabled.length}] [steps=${session.totalSteps}]`);
        RxToasts.create(
            RxModBisect.t("started", "Поиск 50/50 запущен"),
            "troubleshoot",
            RxModBisect.t("startedHint", "Половина модов отключена. Запустите игру и отметьте результат."),
            "info"
        );
        RxModsManager.refresh();
        return true;
    };

    static mark = (crashed) => {
        const session = RxModBisect.activeForContext();
        if (!session || session.culprit) return false;
        const next = RxModBisect.advance(session, Boolean(crashed));
        RxModBisect.save(next);
        if (next.culprit) {
            RxCollector.writeLog(`Bisect: Culprit found [file=${next.culprit}] [steps=${next.step}]`);
            RxToasts.create(RxModBisect.t("found", "Виновник найден!"), "bug_report", next.culprit, "success");
        } else {
            RxModBisect.applyEnabledSet(next.modsPath, next.originalEnabled, next.testing);
        }
        RxModsManager.refresh();
        return true;
    };

    static finishDisableCulprit = () => {
        const session = RxModBisect.activeForContext();
        if (!session || !session.culprit) return false;
        const keepEnabled = session.originalEnabled.filter(name => name !== session.culprit);
        RxModBisect.applyEnabledSet(session.modsPath, session.originalEnabled, keepEnabled);
        const culprit = session.culprit;
        RxModBisect.save(null);
        RxCollector.writeLog(`Bisect: Disabled culprit and restored others [culprit=${culprit}]`);
        RxToasts.create(RxModBisect.t("culpritDisabled", "Виновник отключён, остальные моды возвращены"), "check_circle", culprit, "success");
        RxModsManager.refresh();
        return true;
    };

    static cancel = () => {
        const session = RxModBisect.load();
        if (!session) return false;
        RxModBisect.applyEnabledSet(session.modsPath, session.originalEnabled, session.originalEnabled);
        RxModBisect.save(null);
        RxCollector.writeLog("Bisect: Cancelled and restored all mods");
        RxToasts.create(RxModBisect.t("restored", "Все моды возвращены в исходное состояние"), "restart_alt", "", "info");
        RxModsManager.refresh();
        return true;
    };

    static launchTest = async () => {
        await RxModals.switchModal("content");
        RxFlyout.startSelectedVersion();
    };

    static render = () => {
        const $banner = $("#modal-mods [data-mods-bisect]");
        if (!$banner.length) return;
        const session = RxModBisect.activeForContext();
        if (!session) {
            $banner.prop("hidden", true).empty();
            return;
        }
        const esc = RxInstancesUI.escape;
        if (session.culprit) {
            $banner.prop("hidden", false).addClass("is-found").html(`
                <span class="material-symbols-outlined">bug_report</span>
                <div class="mods-bisect-copy">
                    <strong>${esc(RxModBisect.t("foundTitle", "Проблемный мод найден"))}</strong>
                    <span><code>${esc(session.culprit)}</code></span>
                </div>
                <div class="mods-bisect-actions">
                    <button data-bisect-action="disable-culprit"><span class="material-symbols-outlined">block</span><span>${esc(RxModBisect.t("disableCulprit", "Отключить и вернуть остальные"))}</span></button>
                    <button class="transparent" data-bisect-action="cancel"><span class="material-symbols-outlined">restart_alt</span><span>${esc(RxModBisect.t("restoreAll", "Вернуть все"))}</span></button>
                </div>
            `);
            return;
        }
        const title = RxModBisect.t("stepTitle", "Поиск виновника (50/50) · Шаг {0} из ~{1}")
            .replace("{0}", session.step)
            .replace("{1}", Math.max(session.step, session.totalSteps));
        const sub = RxModBisect.t("stepSub", "Сейчас включено {0} из {1} подозреваемых модов. Запустите игру и выберите результат:")
            .replace("{0}", session.testing.length)
            .replace("{1}", session.suspects.length);
        $banner.prop("hidden", false).removeClass("is-found").html(`
            <span class="material-symbols-outlined">troubleshoot</span>
            <div class="mods-bisect-copy">
                <strong>${esc(title)}</strong>
                <span>${esc(sub)}</span>
            </div>
            <div class="mods-bisect-actions">
                <button data-bisect-action="launch"><span class="material-symbols-outlined">play_arrow</span><span>${esc(RxModBisect.t("launch", "Запустить"))}</span></button>
                <button class="transparent danger" data-bisect-action="crashed"><span class="material-symbols-outlined">heart_broken</span><span>${esc(RxModBisect.t("crashed", "Вылетело"))}</span></button>
                <button class="transparent ok" data-bisect-action="worked"><span class="material-symbols-outlined">check_circle</span><span>${esc(RxModBisect.t("worked", "Работает"))}</span></button>
                <button class="transparent" data-bisect-action="cancel" title="${esc(RxModBisect.t("restoreAll", "Вернуть все"))}"><span class="material-symbols-outlined">close</span></button>
            </div>
        `);
    };

    static bind = () => {
        $("#modal-mods").on("click", "[data-bisect-action]", function () {
            const action = $(this).attr("data-bisect-action");
            if (action === "launch") RxModBisect.launchTest();
            if (action === "crashed") RxModBisect.mark(true);
            if (action === "worked") RxModBisect.mark(false);
            if (action === "disable-culprit") RxModBisect.finishDisableCulprit();
            if (action === "cancel") RxModBisect.cancel();
        });
    };
}

if (typeof $ === "function") $(RxModBisect.bind);
