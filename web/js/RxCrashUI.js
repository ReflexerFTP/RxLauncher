// Окно разбора вылета: причины, шаги решения и быстрые действия
class RxCrashUI {
    static report = null;

    static message = (key, fallback) => MESSAGES.crash?.[key] || fallback;

    static show = async (report) => {
        if (!report) return false;
        RxCrashUI.report = report;
        RxCrashUI.render();
        await RxModals.showModal("crash");
        return true;
    };

    static hide = () => RxModals.hideModal("crash");

    static render = () => {
        const report = RxCrashUI.report;
        const $modal = $("#modal-crash");
        const time = new Intl.DateTimeFormat(RxPatchNotes.locale(), {hour: "2-digit", minute: "2-digit", day: "numeric", month: "short"}).format(new Date(report.time));
        $modal.find("[data-crash-meta]").text(`${RxCrashUI.message("exitCode", "Код выхода")} ${report.exitCode}${report.exitHex ? ` (${report.exitHex})` : ""} · ${time}`);
        const exception = report.description || report.exceptionLine;
        // Без модов уже пробовали — предлагать это ещё раз и искать виновный мод бессмысленно
        $modal.find('[data-crash-action="safe"], [data-crash-action="bisect"]').prop("hidden", report.safe === true || !RxSafeStart.modCount(report.sourceId || RxVersionsManager.getActiveVersion()));
        $modal.find("[data-crash-exception]").prop("hidden", !exception).text(exception || "");
        $modal.find('[data-crash-action="report"]').prop("disabled", !(report.crashReportPath || report.hsErrPath));

        const $list = $modal.find("[data-crash-findings]").empty();
        const ordered = [...report.findings].sort((a, b) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1));
        ordered.forEach((finding) => $list.append(RxCrashUI.buildFinding(finding)));
    };

    static relaunch = async (report = RxCrashUI.report) => {
        await RxCrashUI.hide();
        await RxModals.switchModal("content");
        if (!report?.versionId || report.versionId === RxVersionsManager.getActiveVersion()) {
            RxFlyout.startSelectedVersion();
        }
    };

    // Авто-фикс ОЗУ в 1 клик: для OutOfMemory добавляем +2 ГБ (не выше 72% всей ОЗУ ПК),
    // для reserveMemory — переводим на безопасный авто-подбор памяти
    static applyMemoryFix = (report = RxCrashUI.report, mode = "increase") => {
        const totalMb = Math.round(os.totalmem() / 1024 / 1024);
        const maxSafeMb = Math.max(2048, Math.min(16384, Math.floor((totalMb * 0.72) / 512) * 512));
        const versionId = String(report?.versionId || "");
        const packId = versionId.startsWith("pack-") ? versionId.slice(5) : "";

        if (mode === "auto") {
            if (packId && typeof RxPacks !== "undefined") {
                const manifest = RxPacks.getModpackManifest(packId);
                if (manifest) {
                    RxPacks.writeModpackManifest(packId, {...manifest, memory: {...(manifest.memory || {}), mode: "auto"}});
                }
            }
            RxConfig.write("autoMemory", true);
            return {mode: "auto", nextMb: 0};
        }

        let currentMb = Number(RxConfig.read("xmxMemory", 4096)) || 4096;
        if (typeof RxMemoryAdvisor !== "undefined") {
            try { currentMb = RxMemoryAdvisor.launchMemoryMb(versionId || undefined) || currentMb; } catch (_) {}
        }
        if (packId && typeof RxPacks !== "undefined") {
            const manifest = RxPacks.getModpackManifest(packId);
            if (manifest) {
                if (manifest.memory?.mode === "manual" && Number(manifest.memory.mb) > 0) currentMb = Number(manifest.memory.mb);
                const nextMb = Math.min(maxSafeMb, Math.max(currentMb + 2048, 4096));
                RxPacks.writeModpackManifest(packId, {...manifest, memory: {mode: "manual", mb: nextMb}});
                return {mode: "manual", nextMb, packId};
            }
        }
        const nextMb = Math.min(maxSafeMb, Math.max(currentMb + 2048, 4096));
        RxConfig.write("autoMemory", false);
        RxConfig.write("xmxMemory", nextMb);
        return {mode: "manual", nextMb, packId: ""};
    };

    // Авто-фикс Java в 1 клик: сбрасываем ручной путь Java на автоматический подбор под версию игры
    static applyJavaAutoFix = (report = RxCrashUI.report) => {
        const versionId = String(report?.versionId || "");
        const packId = versionId.startsWith("pack-") ? versionId.slice(5) : "";
        if (packId && typeof RxInstanceSettings !== "undefined") {
            const current = RxInstanceSettings.get(packId) || {};
            RxInstanceSettings.set(packId, {...current, javaMode: "auto", javaPath: ""});
        }
        RxConfig.write("autoSelectJava", true);
        RxConfig.write("selectedJava", "");
        return true;
    };

    // Авто-фикс конфликта OptiFine + Sodium/Iris: отключаем все активные OptiFine/OptiFabric JAR
    static applyOptifineFix = (report = RxCrashUI.report) => {
        const modsDir = report?.modsDir || "";
        if (!modsDir || !fs.existsSync(modsDir)) return [];
        const disabled = [];
        try {
            for (const name of fs.readdirSync(modsDir)) {
                if (/\.jar$/i.test(name) && /optifine|optifabric/i.test(name)) {
                    if (RxCrashAnalyzer.disableMod(report, name)) disabled.push(name);
                }
            }
        } catch (_) {}
        return disabled;
    };

    static buildFinding = (finding) => {
        const $card = $("<article>").addClass(`crash-finding ${finding.severity}`);
        $card.append($("<span>").addClass("material-symbols-outlined crash-finding-icon").text(finding.severity === "error" ? "error" : "help"));
        const $body = $("<div>").addClass("crash-finding-body");
        $body.append($("<b>").text(finding.title), $("<p>").text(finding.fix));
        if (finding.detail) $body.append($("<code>").text(finding.detail));

        const $actions = $("<div>").addClass("crash-finding-actions");
        const modsDir = RxCrashUI.report.modsDir;
        if (finding.fileName && modsDir && fs.existsSync(path.join(modsDir, finding.fileName))) {
            $actions.append(RxCrashUI.actionButton("block", RxCrashUI.message("disableMod", "Отключить мод"), function () {
                if (RxCrashAnalyzer.disableMod(RxCrashUI.report, finding.fileName)) {
                    $(this).prop("disabled", true).find("span:last").text(RxCrashUI.message("disabled", "Отключён"));
                    RxToasts.create(RxCrashUI.message("modDisabled", "Мод отключён"), "block", finding.fileName, "success");
                }
            }));
        }
        // Главная кнопка для мода-виновника: отключить и сразу запустить снова
        if (finding.fileName && modsDir && ["stackCulprit", "suspect", "mixin"].includes(finding.rule) && fs.existsSync(path.join(modsDir, finding.fileName))) {
            $actions.prepend(RxCrashUI.actionButton("restart_alt", RxCrashUI.message("disableRelaunch", "Отключить и запустить снова"), async () => {
                if (!RxCrashAnalyzer.disableMod(RxCrashUI.report, finding.fileName)) return;
                RxToasts.create(RxCrashUI.message("modDisabled", "Мод отключён"), "block", finding.fileName, "success");
                await RxCrashUI.relaunch();
            }).removeClass("transparent"));
        }
        // Авто-фиксы системных проблем в 1 клик
        if (finding.rule === "outOfMemory") {
            $actions.prepend(RxCrashUI.actionButton("memory", RxCrashUI.message("fixRamAdd", "+2 ГБ ОЗУ и запустить"), async () => {
                const res = RxCrashUI.applyMemoryFix(RxCrashUI.report, "increase");
                RxToasts.create(RxCrashUI.message("fixRamApplied", "Память увеличена"), "memory", `${(res.nextMb / 1024).toFixed(1).replace(/\.0$/, "")} ${MESSAGES.units?.gb || "ГБ"}`, "success");
                await RxCrashUI.relaunch();
            }).removeClass("transparent"));
        }
        if (finding.rule === "reserveMemory") {
            $actions.prepend(RxCrashUI.actionButton("memory", RxCrashUI.message("fixRamAuto", "Авто-ОЗУ и запустить"), async () => {
                RxCrashUI.applyMemoryFix(RxCrashUI.report, "auto");
                RxToasts.create(RxCrashUI.message("fixRamAutoApplied", "Включён авто-подбор ОЗУ"), "memory", "", "success");
                await RxCrashUI.relaunch();
            }).removeClass("transparent"));
        }
        if (finding.rule === "javaVersion") {
            $actions.prepend(RxCrashUI.actionButton("coffee", RxCrashUI.message("fixJavaAuto", "Java: Авто и запустить"), async () => {
                RxCrashUI.applyJavaAutoFix(RxCrashUI.report);
                RxToasts.create(RxCrashUI.message("fixJavaApplied", "Включён авто-подбор Java"), "coffee", "", "success");
                await RxCrashUI.relaunch();
            }).removeClass("transparent"));
        }
        if (finding.rule === "optifineSodium" && modsDir) {
            $actions.prepend(RxCrashUI.actionButton("block", RxCrashUI.message("fixOptifine", "Отключить OptiFine и запустить"), async () => {
                const removed = RxCrashUI.applyOptifineFix(RxCrashUI.report);
                if (!removed.length) return RxToasts.create(RxCrashUI.message("openMods", "Открыть моды"), "info");
                RxToasts.create(RxCrashUI.message("modDisabled", "Мод отключён"), "block", removed.join(", "), "success");
                await RxCrashUI.relaunch();
            }).removeClass("transparent"));
        }
        if (finding.dependency && modsDir) {
            const $install = RxCrashUI.actionButton("download", RxCrashUI.message("installMod", "Установить"), async () => {
                $install.prop("disabled", true).find("span:last").text(RxCrashUI.message("installing", "Устанавливаем…"));
                try {
                    const files = await RxModrinthCatalog.installByName(finding.dependency, modsDir);
                    $install.find(".material-symbols-outlined").text("check");
                    $install.find("span:last").text(RxCrashUI.message("installed", "Установлено"));
                    RxToasts.create(RxCrashUI.message("installed", "Установлено"), "download_done", files.reverse().join(", ") || finding.dependency, "success");
                    if (!$actions.find("[data-crash-relaunch]").length) {
                        $actions.prepend(RxCrashUI.actionButton("play_arrow", RxCrashUI.message("relaunchNow", "Запустить снова"), () => RxCrashUI.relaunch())
                            .removeClass("transparent").attr("data-crash-relaunch", "1"));
                    }
                } catch (error) {
                    RxCollector.writeLog(`Crash: Dependency install failed [dep=${finding.dependency}] [error=${error.message}]`);
                    $install.prop("disabled", false).find("span:last").text(RxCrashUI.message("installMod", "Установить"));
                    RxToasts.create(RxCrashUI.message("installFailed", "Не удалось установить автоматически"), "error", finding.dependency, "error");
                }
            });
            $actions.append($install.removeClass("transparent"));
        }
        if (finding.dependency) {
            $actions.append(RxCrashUI.actionButton("search", RxCrashUI.message("findMod", "Найти на Modrinth"), () => {
                openExternal(`https://modrinth.com/mods?q=${encodeURIComponent(finding.dependency)}`);
            }));
        }
        if (["missingDep", "wrongMinecraft", "incompatible", "duplicate", "modProblem", "missingLibrary", "optifineSodium"].includes(finding.rule)) {
            $actions.append(RxCrashUI.actionButton("extension", RxCrashUI.message("openMods", "Открыть моды"), async () => {
                await RxCrashUI.hide();
                RxModals.switchModal("mods");
            }));
        }
        if (["outOfMemory", "reserveMemory", "javaVersion"].includes(finding.rule)) {
            $actions.append(RxCrashUI.actionButton("settings", RxCrashUI.message("openSettings", "Открыть настройки"), async () => {
                await RxCrashUI.hide();
                RxModals.switchModal("settings");
            }));
        }
        if ($actions.children().length) $body.append($actions);
        return $card.append($body);
    };

    static actionButton = (icon, text, handler) => $("<button>").addClass("transparent")
        .append($("<span>").addClass("material-symbols-outlined").text(icon), $("<span>").text(text))
        .on("click", handler);

    // Текстовая версия отчёта — чтобы отправить в чат поддержки
    static asText = () => {
        const report = RxCrashUI.report;
        const lines = [
            `RxLauncher ${LAUNCHER_VERSION} · ${report.versionId} · exit ${report.exitCode} ${report.exitHex}`,
            report.description || report.exceptionLine || "",
            ""
        ];
        report.findings.forEach((finding) => {
            lines.push(`[${finding.severity}] ${finding.title}`, `  ${finding.fix}`);
            if (finding.detail) lines.push(`  ${finding.detail}`);
        });
        return RxPrivacy.maskIfParanoid(lines.join("\n"));
    };

    static bind = () => {
        $("#modal-crash").on("click", "[data-crash-action]", async function () {
            const action = $(this).data("crash-action");
            const report = RxCrashUI.report;
            if (action === "close") return RxCrashUI.hide();
            if (action === "safe") {
                await RxCrashUI.hide();
                return RxSafeStart.launch(report?.sourceId || undefined);
            }
            if (action === "send") return RxReport.open({crash: report});
            if (action === "bisect" && typeof RxModBisect !== "undefined") {
                await RxCrashUI.hide();
                await RxModals.switchModal("mods");
                return RxModBisect.start();
            }
            if (action === "report" && report) openExternal(report.crashReportPath || report.hsErrPath);
            if (action === "console") {
                await RxCrashUI.hide();
                RxModals.switchModal("console");
            }
            if (action === "mclogs" && report) {
                // Отчёт о сбое игры (или hs_err), а если его нет — лог последнего запуска
                const file = report.crashReportPath || report.hsErrPath;
                const text = file ? RxCrashAnalyzer.readTail(file, 4 * 1024 * 1024) : RxDiagnostics.latestGameLog();
                return RxDiagnostics.share(`${RxCrashUI.asText()}

${text}`, report.versionId);
            }
            if (action === "copy") {
                require("electron").clipboard.writeText(RxCrashUI.asText());
                RxToasts.create(RxCrashUI.message("copied", "Отчёт скопирован"), "content_copy", "", "success");
            }
        });
    };
}

$(RxCrashUI.bind);
