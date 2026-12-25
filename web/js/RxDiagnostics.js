// Логи на mclo.gs (короткая ссылка, чтобы попросить помощи) и подробная диагностика:
// система, Java, сборка, моды, последние запуски и сбой. Перед отправкой вырезаются токены, пароли и имя пользователя в путях
class RxDiagnostics {
    static API = "https://api.mclo.gs/1";
    static MAX_LINES = 24000;
    static MAX_CHARS = 9 * 1024 * 1024;

    static t = (key, fallback) => MESSAGES.diagnostics?.[key] || fallback;

    static redact = (text) => {
        let result = String(text || "").split("\n").map(line => RxCollector.redact(line)).join("\n")
            .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[REDACTED]")
            .replace(/(Session ID is token:)\S+/gi, "$1[REDACTED]")
            // Пароли из команд авторизации на серверах
            .replace(/(^|[\s"'>])(\/(?:login|l|log|reg|register|changepassword|changepass|cp|premium|unregister))\s+\S+(\s+\S+)?/gim, "$1$2 [REDACTED]")
            .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\r\n"']+/gi, "$1<user>")
            .replace(/(\/(?:home|Users)\/)[^/\r\n"']+/g, "$1<user>");
        if (typeof RxPrivacy !== "undefined") result = RxPrivacy.maskIfParanoid(result);
        return result;
    };

    // mclo.gs принимает до 25 000 строк и 10 МБ: оставляем конец лога — там ошибка
    static trim = (text) => {
        let lines = String(text).split("\n");
        if (lines.length > RxDiagnostics.MAX_LINES) lines = lines.slice(-RxDiagnostics.MAX_LINES);
        let result = lines.join("\n");
        if (result.length > RxDiagnostics.MAX_CHARS) {
            result = result.slice(-RxDiagnostics.MAX_CHARS);
            // Первая строка обрезана посередине — от неё могла остаться половина токена, убираем целиком
            const start = result.indexOf("\n");
            if (start >= 0) result = result.slice(start + 1);
        }
        return result;
    };

    static upload = async (text) => {
        // Сначала оставляем конец лога, потом чистим: на огромном логе не проверяем строки, которые всё равно не уйдут
        const cleaned = RxDiagnostics.trim(RxDiagnostics.redact(RxDiagnostics.trim(text)));
        // Половинка эмодзи в логе (игра обрезала строку) роняла encodeURIComponent
        const content = typeof cleaned.toWellFormed === "function" ? cleaned.toWellFormed() : cleaned;
        if (!content.trim()) throw new Error(RxDiagnostics.t("empty", "Лог пустой"));
        const response = await RxHttp.request(`${RxDiagnostics.API}/log`, {
            method: "POST",
            headers: {"Content-Type": "application/x-www-form-urlencoded"},
            body: `content=${encodeURIComponent(content)}`,
            timeout: 45000
        });
        let data = {};
        try { data = JSON.parse(response.body.toString("utf8")); } catch (_) {}
        if (!data.success || typeof data.url !== "string" || !/^https:\/\/mclo\.gs\/[A-Za-z0-9]+$/.test(data.url)) {
            throw new Error(data.error || `HTTP ${response.status}`);
        }
        return data;
    };

    // Что mclo.gs нашёл в логе сам: проблемы и решения
    static insights = async (id) => {
        if (!/^[A-Za-z0-9]+$/.test(String(id || ""))) return [];
        try {
            const data = await RxHttp.json(`${RxDiagnostics.API}/insights/${id}`, {timeout: 20000});
            return (data?.analysis?.problems || []).slice(0, 6).map(problem => ({
                title: String(problem.message || "").slice(0, 300),
                text: String(problem.solutions?.[0]?.message || "").slice(0, 300)
            })).filter(problem => problem.title);
        } catch (_) {
            return [];
        }
    };

    // Спросить, загрузить, показать ссылку (она уже в буфере обмена)
    static share = async (text, title = "") => {
        const confirmed = await RxDialog.confirm({
            icon: "cloud_upload",
            title: RxDiagnostics.t("uploadTitle", "Загрузить лог на mclo.gs?"),
            text: RxDiagnostics.t("uploadText", "Лог станет доступен по ссылке (хранится 90 дней) — её удобно отправить тому, кто помогает. Токены, пароли и имя пользователя Windows будут вырезаны."),
            confirmText: RxDiagnostics.t("upload", "Загрузить")
        });
        if (!confirmed) return false;
        RxToasts.create(RxDiagnostics.t("uploading", "Загружаем лог…"), "cloud_upload", title, 2500);
        let data;
        try {
            data = await RxDiagnostics.upload(text);
        } catch (error) {
            RxCollector.writeLog(`Diagnostics: mclo.gs upload failed [error=${error.message}]`);
            RxToasts.create(RxDiagnostics.t("uploadFailed", "Не удалось загрузить лог"), "cloud_off", error.message, "error");
            return false;
        }
        require("electron").clipboard.writeText(data.url);
        RxCollector.writeLog(`Diagnostics: Uploaded to ${data.url}`);
        const problems = await RxDiagnostics.insights(data.id);
        const result = await RxDialog.open({
            icon: "link",
            title: RxDiagnostics.t("uploaded", "Ссылка скопирована"),
            text: data.url,
            items: problems.length
                ? problems.map(problem => ({icon: "report", level: "warn", title: problem.title, text: problem.text}))
                : [{icon: "check_circle", title: RxDiagnostics.t("noProblems", "mclo.gs не нашёл известных проблем"), text: RxDiagnostics.t("noProblemsText", "Ссылку можно отправить в поддержку или другу")}],
            buttons: [{id: "close", text: MESSAGES.commons?.close || "OK"}, {id: "open", text: RxDiagnostics.t("open", "Открыть"), icon: "open_in_new", primary: true}]
        });
        if (result.button === "open") openExternal(data.url);
        return data.url;
    };

    // ---------- подробная диагностика ----------
    static yesNo = (value) => value ? "on" : "off";

    static collect = async () => {
        const lines = [];
        const section = (name) => lines.push("", `===== ${name} =====`);
        const row = (key, value) => lines.push(`${key}: ${value ?? "—"}`);
        lines.push(`RxLauncher ${LAUNCHER_VERSION} diagnostics · ${new Date().toISOString()}`);

        section("System");
        const cpus = os.cpus?.() || [];
        row("OS", `${process.platform} ${os.release?.() || ""} ${process.arch}`);
        row("CPU", cpus.length ? `${cpus[0].model} × ${cpus.length}` : "");
        row("RAM", `${Math.round(os.totalmem() / 1048576)} MB total, ${Math.round(os.freemem() / 1048576)} MB free`);
        row("Language", RxTranslator.getCurrentLanguage());
        row("Download source", RxConfig.read("downloadSource", "auto"));
        row("Offline", typeof RxNetwork !== "undefined" ? RxDiagnostics.yesNo(RxNetwork.offline) : "");

        section("Game");
        const active = RxVersionsManager.getActiveVersion();
        row("Active version", `${active} (${(() => { try { return RxVersionsManager.versionToDisplayName(active); } catch (_) { return ""; } })()})`);
        const context = RxModsManager.getContext();
        row("Game folder", context?.gameRoot);
        const packId = RxInstanceSettings.activeId();
        if (packId) {
            const manifest = RxPacks.getModpackManifest(packId) || {};
            const settings = RxInstanceSettings.get(packId);
            row("Instance", `${manifest.displayName} · ${manifest.baseVersion?.full || ""}${manifest.baseVersion?.loaderVersion ? ` (loader ${manifest.baseVersion.loaderVersion})` : ""}`);
            row("Instance source", manifest.source?.provider || "local");
            row("Instance Java", settings.javaMode === "path" ? `custom ${settings.javaPath}` : settings.javaMode === "version" ? `Java ${settings.javaVersion}` : "auto");
            row("Instance JVM args", manifest.javaArgs || "—");
            row("Instance options", `globalArgs=${RxDiagnostics.yesNo(settings.useGlobalArgs)} optimizations=${RxDiagnostics.yesNo(settings.optimizations)} env=${Object.keys(RxInstanceSettings.parseEnv(settings.env)).join(",") || "—"}`);
        }
        try { row("Memory (launch)", `${RxMemoryAdvisor.launchMemoryMb()} MB`); } catch (_) {}
        row("Java (auto)", RxDiagnostics.yesNo(RxConfig.read("autoSelectJava", true) === true));
        row("Installed Java", (RxJavaManager.getLocal() || []).join(", ") || "—");
        row("Global JVM args", RxConfig.read("javaStartParams", "") || "—");
        row("Profiles", ["ramSaverMode", "lowEndMode", "rxPerformanceMode", "networkCompatibilityMode"].map(key => `${key}=${RxDiagnostics.yesNo(RxConfig.read(key, key === "ramSaverMode"))}`).join(" "));

        if (context) {
            const files = RxModsManager.scan();
            section(`Mods (${files.length}, enabled ${files.filter(file => file.enabled).length})`);
            for (const file of files.slice(0, 500)) {
                let meta = null;
                try { meta = file.valid ? await RxModMeta.read(file.fullPath, {size: file.bytes, mtimeMs: file.modified}) : null; } catch (_) {}
                lines.push(`${file.enabled ? "+" : "-"} ${meta?.name || file.title} ${meta?.version || ""} [${file.fileName}]${file.valid ? "" : " INVALID"}`);
            }
            const locks = RxModLocks.read(context.gameRoot);
            if (locks.length) row("Locked updates", locks.map(lock => lock.name || lock.file).join(", "));
            const snapshots = RxSnapshots.list(context.gameRoot);
            if (snapshots.length) row("Rollback points", snapshots.map(snap => `${new Date(snap.time).toISOString().slice(0, 16)} ${snap.kind}`).join(", "));
        }

        section("Recent launches");
        RxGameLogs.history().slice(0, 6).forEach(item => {
            const minutes = Math.round(((item.endedAt || item.startedAt) - item.startedAt) / 60000);
            lines.push(`${new Date(item.startedAt).toISOString().slice(0, 16)} ${item.title} ${item.loader || ""} · exit ${item.exitCode ?? "?"} · ${minutes} min`);
        });

        const crash = typeof RxCrashAnalyzer !== "undefined" ? RxCrashAnalyzer.loadLastReport() : null;
        if (crash) {
            section("Last crash");
            row("Version", crash.versionId);
            row("Exit", `${crash.exitCode} ${crash.exitHex || ""}`);
            if (crash.exceptionLine) row("Exception", crash.exceptionLine);
            (crash.findings || []).forEach(finding => lines.push(`[${finding.severity}] ${finding.title}${finding.detail ? ` — ${finding.detail}` : ""}`));
        }
        return RxDiagnostics.redact(lines.join("\n"));
    };

    // Лог для отправки: выбранный запуск или последний
    static latestGameLog = () => {
        const latest = RxGameLogs.history()[0];
        return latest ? RxGameLogs.read(latest.id) : "";
    };

    static open = async () => {
        RxToasts.create(RxDiagnostics.t("collecting", "Собираем диагностику…"), "monitor_heart", "", 1500);
        const report = await RxDiagnostics.collect();
        const cpus = os.cpus?.() || [];
        const context = RxModsManager.getContext();
        const crash = typeof RxCrashAnalyzer !== "undefined" ? RxCrashAnalyzer.loadLastReport() : null;
        const modsCount = context ? RxModsManager.scan().length : 0;
        const freeMb = Math.round(os.freemem() / 1048576);
        const items = [
            {icon: "computer", title: `${process.platform} ${process.arch} · ${cpus[0]?.model || ""}`.trim(), text: `RAM ${Math.round(os.totalmem() / 1073741824)} GB, ${RxDiagnostics.t("free", "свободно")} ${freeMb} MB`, level: freeMb < 1500 ? "warn" : ""},
            {icon: "deployed_code", title: context?.displayName || MESSAGES.commons?.notSelected || "—", text: `${RxDiagnostics.t("mods", "Модов")}: ${modsCount}`},
            {icon: "coffee", title: `Java: ${(RxJavaManager.getLocal() || []).join(", ") || "—"}`, text: RxConfig.read("javaStartParams", "") || RxDiagnostics.t("noArgs", "без своих аргументов")}
        ];
        if (crash) items.push({icon: "heart_broken", level: "error", title: `${RxDiagnostics.t("lastCrash", "Последний сбой")}: ${crash.versionId}`, text: crash.findings?.[0]?.title || crash.exceptionLine || ""});
        const result = await RxDialog.open({
            icon: "monitor_heart",
            title: RxDiagnostics.t("title", "Диагностика"),
            text: RxDiagnostics.t("text", "Отчёт о системе, Java, сборке, модах и последних запусках. Его можно скопировать или загрузить на mclo.gs вместе с последним логом игры."),
            items,
            buttons: [
                {id: "close", text: MESSAGES.commons?.close || "OK"},
                {id: "copy", text: RxDiagnostics.t("copy", "Скопировать"), icon: "content_copy"},
                {id: "upload", text: "mclo.gs", icon: "cloud_upload", primary: true}
            ]
        });
        if (result.button === "copy") {
            require("electron").clipboard.writeText(report);
            RxToasts.create(RxDiagnostics.t("copied", "Отчёт скопирован"), "content_copy", "", "success");
        }
        if (result.button === "upload") {
            const log = RxDiagnostics.latestGameLog();
            return RxDiagnostics.share(log ? `${report}\n\n===== Latest game log =====\n${log}` : report, RxDiagnostics.t("title", "Диагностика"));
        }
        return true;
    };
}
