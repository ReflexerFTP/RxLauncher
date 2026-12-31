// «Сообщить о проблеме»: пара слов от игрока, а данные о компьютере, сборке и конец логов прикладываются сами (если он не против).
// Уходит на сервер лаунчера, читает разработчик (админка → «Сообщения»). Ответ приходит сюда же, вход в аккаунт не нужен
class RxReport {
    static SENT_KEY = "sentReports";
    static MAX_TEXT = 3000;
    static MAX_DATA = 27000;           // сжатые данные вместе с текстом должны пройти в лимит сервера (40 КБ)
    static KEEP_MS = 60 * 86400e3;
    static CHECK_MS = 30 * 60e3;
    static checkTimer = 0;
    static draft = ""; // закрыли окно случайно — написанное на месте

    static t = (key) => MESSAGES.report[key];

    // Что приложится: диагностика, разбор вылета, конец лога игры и самого лаунчера. Токены, пароли и имя пользователя вырезаны
    static details = async (crash = null) => {
        const parts = [await RxDiagnostics.collect().catch(error => `diagnostics failed: ${error?.message || error}`)];
        if (crash?.findings?.length) parts.push(`===== Crash =====\n${crash.findings.map(item => `[${item.severity}] ${item.title} — ${item.fix}`).join("\n")}`);
        const tail = (text, lines) => String(text || "").split("\n").slice(-lines).join("\n");
        const game = RxDiagnostics.latestGameLog();
        if (game) parts.push(`===== Latest game log =====\n${tail(game, 1500)}`);
        const core = RxCrashAnalyzer.readTail(path.join(USERDATA_PATH, "logs", "core.log"), 64 * 1024);
        if (core) parts.push(`===== Launcher log =====\n${tail(core, 250)}`);
        return RxDiagnostics.redact(parts.join("\n\n"));
    };

    // Сжать и уместить: начало (система, сборка, моды) важнее, поэтому режем логи с их начала
    static pack = (text, limit = RxReport.MAX_DATA) => {
        const zlib = require("zlib");
        const encode = (value) => zlib.gzipSync(Buffer.from(typeof value.toWellFormed === "function" ? value.toWellFormed() : value, "utf8")).toString("base64");
        const at = text.indexOf("===== Latest game log =====");
        const head = at < 0 ? text : text.slice(0, at);
        let rest = at < 0 ? "" : text.slice(at);
        let packed = encode(head + rest);
        while (packed.length > limit && rest.length > 2000) {
            rest = `…\n${rest.slice(Math.ceil(rest.length * 0.35))}`;
            packed = encode(head + rest);
        }
        let short = head;
        while (packed.length > limit) {
            short = short.slice(0, Math.floor(short.length * 0.7));
            packed = encode(short);
        }
        return packed;
    };

    static open = async ({crash = null, text = RxReport.draft} = {}) => {
        const esc = Rx5.esc;
        const contact = RxConfig.read("reportContact", "");
        const $content = $(`<div class="rx-report">
            <textarea data-report-text rows="5" maxlength="${RxReport.MAX_TEXT}" placeholder="${esc(RxReport.t("placeholder"))}">${esc(text)}</textarea>
            <input type="text" data-report-contact maxlength="80" spellcheck="false" placeholder="${esc(RxReport.t("contact"))}" value="${esc(contact)}"/>
            <label class="rx-dialog-check">
                <span class="material-symbols-outlined">attach_file</span>
                <div><b>${esc(RxReport.t("attach"))}</b><span>${esc(RxReport.t("attachText"))}</span></div>
                <button type="button" class="transparent" data-report-show>${esc(RxReport.t("show"))}</button>
                <span class="switch"><input type="checkbox" data-check="data" checked><span class="inner"></span></span>
            </label>
            <pre data-report-preview hidden></pre>
        </div>`);
        // Собираем сразу: к нажатию «Отправить» всё уже готово, и можно посмотреть, что уйдёт
        const collected = RxReport.details(crash).catch(() => "");
        $content.on("click", "[data-report-show]", async (event) => {
            event.preventDefault();
            const $preview = $content.find("[data-report-preview]");
            $preview.prop("hidden", !$preview.prop("hidden")).text(RxReport.t("collecting"));
            $preview.text(await collected || "—");
            $preview[0].scrollIntoView({block: "nearest", behavior: "smooth"});
        });
        const sync = () => {
            RxReport.draft = String($content.find("[data-report-text]").val() || "");
            $(".rx-dialog [data-dialog-button=send]").prop("disabled", !RxReport.draft.trim());
        };
        $content.on("input", "[data-report-text]", sync);
        const dialog = RxDialog.open({icon: "support_agent", wide: true, title: RxReport.t("title"), text: RxReport.t("text"), content: $content,
            buttons: [{id: "cancel", text: MESSAGES.dialog.cancel}, {id: "send", text: RxReport.t("send"), icon: "send", primary: true}]});
        sync();
        setTimeout(() => $content.find("[data-report-text]").trigger("focus"), 60);
        const result = await dialog;
        const message = String($content.find("[data-report-text]").val() || "").trim();
        if (result.button !== "send" || !message) return false;
        const reach = String($content.find("[data-report-contact]").val() || "").trim();
        RxConfig.write("reportContact", reach);
        RxToasts.create(RxReport.t("sending"), "send", "", 2500);
        const data = result.checks.data ? await collected : "";
        try {
            await RxReport.send({text: message, contact: reach, data});
            RxReport.draft = "";
            RxToasts.create(RxReport.t("sent"), "check_circle", RxReport.t("sentText"), "success");
            return true;
        } catch (error) {
            RxCollector.writeLog(`Report: not sent [error=${error?.code || error?.message || error}]`);
            // Сервер недоступен — написанное не пропадает: его можно скопировать и отправить самому
            const again = await RxDialog.open({icon: "cloud_off", title: RxReport.t("failed"),
                text: error?.code === "tooMany" ? RxReport.t("tooMany") : RxReport.t("failedText"),
                buttons: [{id: "close", text: MESSAGES.commons.close}, {id: "copy", text: RxReport.t("copy"), icon: "content_copy", primary: true}]});
            if (again.button === "copy") {
                require("electron").clipboard.writeText([message, data].filter(Boolean).join("\n\n"));
                RxToasts.create(RxReport.t("copied"), "content_copy", "", "success");
            }
            return false;
        }
    };

    static send = async ({text, contact = "", data = ""}) => {
        const answer = await RxAccount.call("report", {
            text: text.slice(0, RxReport.MAX_TEXT), contact, version: LAUNCHER_VERSION, lang: RxTranslator.getCurrentLanguage(),
            os: `${process.platform} ${os.release?.() || ""}`.trim(), data: data ? RxReport.pack(data) : ""
        }, {timeout: 30000});
        const sent = [{id: answer.id, key: answer.key, at: Date.now(), text: text.slice(0, 160)}, ...RxReport.sent()].slice(0, 10);
        RxConfig.write(RxReport.SENT_KEY, sent);
        RxReport.schedule();
        return answer;
    };

    // ---------- ответы ----------
    static sent = (now = Date.now()) => {
        const list = RxConfig.read(RxReport.SENT_KEY, []);
        return Array.isArray(list) ? list.filter(item => item && typeof item.id === "string" && typeof item.key === "string" && now - item.at < RxReport.KEEP_MS) : [];
    };

    // Спрашиваем об ответе, только пока он ожидается: у остальных лаунчер ничего не запрашивает
    static check = async () => {
        const waiting = RxReport.sent();
        if (!waiting.length) return false;
        const data = await RxAccount.call("report/replies", {items: waiting.map(({id, key}) => ({id, key}))}).catch(() => null);
        if (!data) return false;
        for (const reply of data.replies || []) {
            const source = waiting.find(item => item.id === reply.id);
            if (!source) continue;
            RxConfig.write(RxReport.SENT_KEY, RxReport.sent().filter(item => item.id !== reply.id));
            RxToasts.create(RxReport.t("reply"), "support_agent", String(reply.text).slice(0, 120), {duration: 20000,
                action: {label: RxReport.t("read"), onClick: () => RxReport.showReply(source, reply)}, onClick: () => RxReport.showReply(source, reply)});
        }
        return true;
    };

    static showReply = async (source, reply) => {
        const result = await RxDialog.open({icon: "support_agent", title: RxReport.t("reply"), text: reply.text,
            items: [{icon: "chat", title: RxReport.t("yourMessage"), text: source.text}],
            buttons: [{id: "again", text: RxReport.t("writeMore"), icon: "edit"}, {id: "close", text: MESSAGES.commons.close, primary: true}]});
        if (result.button === "again") RxReport.open();
    };

    static schedule = () => {
        clearInterval(RxReport.checkTimer);
        if (!RxReport.sent().length) return;
        RxReport.checkTimer = setInterval(() => RxReport.sent().length ? RxReport.check() : clearInterval(RxReport.checkTimer), RxReport.CHECK_MS);
    };

    static init = () => {
        if (!RxReport.sent().length) return;
        setTimeout(RxReport.check, 15000);
        RxReport.schedule();
    };
}

$(RxReport.init);
