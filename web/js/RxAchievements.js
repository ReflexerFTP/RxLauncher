// Достижения аккаунта RxLauncher: часы в игре (10 / 100 / 1000), возраст аккаунта (1–8 лет) и награды от админа
// («Благодарность от админа», «Тестер+», «Тестер»). Считает сервер; здесь — карточка в профиле (вкладка «Друзья»),
// уведомление о новом достижении и переключатели наград в админке
class RxAchievements {
    static REFRESH_MS = 15 * 60 * 1000;
    static SEEN_KEY = "achievementsSeen";
    static ICONS = {play: "schedule", age: "cake", admin_thanks: "volunteer_activism", tester_plus: "science", tester: "bug_report"};
    static BADGES = ["admin_thanks", "tester_plus", "tester"];

    static list = [];
    static timer = 0;

    static t = (key, fallback = "") => MESSAGES.achievements?.[key] || fallback;
    static esc = (value) => RxDialog.escape(value);

    static years = (n) => {
        const forms = RxAchievements.t("yearForms", "год|года|лет").split("|");
        const mod10 = n % 10, mod100 = n % 100;
        const form = mod10 === 1 && mod100 !== 11 ? 0 : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 1 : 2;
        return `${n} ${forms[form] || forms[0]}`;
    };

    static number = (id) => Number(String(id).split("_")[1]) || 0;

    static icon = (item) => RxAchievements.ICONS[item.kind === "badge" ? item.id : item.kind] || "emoji_events";

    static name = (item) => {
        if (item.kind === "play") return RxAchievements.t("playName", "{0} часов в игре").replace("{0}", RxAchievements.number(item.id));
        if (item.kind === "age") return RxAchievements.t("ageName", "Аккаунту {0}").replace("{0}", RxAchievements.years(RxAchievements.number(item.id)));
        return RxAchievements.t(item.id, item.id);
    };

    static text = (item) => {
        if (item.kind === "play") return RxAchievements.t("playText", "Наиграть {0} часов с RxLauncher").replace("{0}", RxAchievements.number(item.id));
        if (item.kind === "age") return RxAchievements.t("ageText", "Аккаунту RxLauncher исполнилось {0}").replace("{0}", RxAchievements.years(RxAchievements.number(item.id)));
        return RxAchievements.t(`${item.id}Text`, "");
    };

    // Подпись под значком: коротко, чтобы влезло в плитку
    static short = (item) => {
        if (item.kind === "play") return RxAchievements.t("playShort", "{0} ч").replace("{0}", RxAchievements.number(item.id));
        if (item.kind === "age") return RxAchievements.years(RxAchievements.number(item.id));
        return RxAchievements.t(`${item.id}Short`, RxAchievements.name(item));
    };

    static load = async () => {
        if (typeof RxAccount === "undefined" || !RxAccount.isLoggedIn()) {
            RxAchievements.list = [];
            RxAchievements.render();
            return [];
        }
        try {
            const data = await RxAccount.call("account/achievements");
            RxAchievements.list = Array.isArray(data?.achievements) ? data.achievements : [];
            RxAchievements.render();
            RxAchievements.notifyNew();
        } catch (error) {
            RxCollector.writeLog(`Achievements: Load failed [error=${error?.code || error?.message || error}]`);
        }
        return RxAchievements.list;
    };

    // Новое достижение — уведомление (в первый раз только запоминаем, что уже есть)
    static notifyNew = () => {
        const userId = RxAccount.user?.id;
        if (!userId) return;
        const seenAll = RxConfig.read(RxAchievements.SEEN_KEY, {}) || {};
        const got = RxAchievements.list.filter(item => item.got).map(item => item.id);
        const seen = Array.isArray(seenAll[userId]) ? seenAll[userId] : null;
        if (seen) {
            got.filter(id => !seen.includes(id)).forEach(id => {
                const item = RxAchievements.list.find(entry => entry.id === id);
                RxToasts.create(RxAchievements.t("unlocked", "Новое достижение!"), RxAchievements.icon(item), RxAchievements.name(item), "success");
            });
        }
        RxConfig.write(RxAchievements.SEEN_KEY, {...seenAll, [userId]: got});
    };

    static tile = (item) => {
        const esc = RxAchievements.esc;
        const progress = item.kind === "play" && !item.got && item.target
            ? `<i class="fx-ach-bar"><i style="width:${Math.max(3, Math.min(100, item.progress / item.target * 100))}%"></i></i>` : "";
        const mark = item.kind === "age" ? `<b>${RxAchievements.number(item.id)}</b>` : "";
        return `<button type="button" class="fx-ach-tile${item.got ? " got" : ""} kind-${esc(item.kind)}" data-achievement="${esc(item.id)}" aria-label="${esc(RxAchievements.name(item))}">
            <span class="fx-ach-icon"><span class="material-symbols-outlined">${RxAchievements.icon(item)}</span>${mark}</span>
            <span class="fx-ach-name">${esc(RxAchievements.short(item))}</span>${progress}
        </button>`;
    };

    // Трофеи как на консоли: кольцо «получено из всех», шкала часов в игре с отметками 10/100/1000,
    // медали за годы аккаунта и награды от админа. attr — атрибут для нажатия (в профиле свой)
    static board = (list, attr = "data-achievement") => {
        const esc = RxAchievements.esc;
        const number = RxAchievements.number;
        const byNumber = (a, b) => number(a.id) - number(b.id);
        const got = list.filter(item => item.got).length;
        const percent = list.length ? Math.round(got / list.length * 100) : 0;
        const play = list.filter(item => item.kind === "play").sort(byNumber);
        const age = list.filter(item => item.kind === "age").sort(byNumber);
        const badges = list.filter(item => item.kind === "badge");
        const hours = Math.max(0, ...play.map(item => Number(item.progress) || 0), ...play.filter(item => item.got).map(item => number(item.id)));
        // Отметки стоят через равные промежутки, заполнение внутри промежутка — по часам между отметками
        let fill = 0;
        play.forEach((item, index) => {
            const from = index ? number(play[index - 1].id) : 0, to = number(item.id);
            fill += Math.max(0, Math.min(1, (hours - from) / Math.max(1, to - from))) / play.length;
        });
        const open = (item) => `${attr}="${esc(item.id)}" aria-label="${esc(RxAchievements.name(item))}" title="${esc(RxAchievements.name(item))}"`;
        const section = (icon, title, extra, body) => `<div class="p5-tro-sec"><div class="p5-tro-t"><span class="material-symbols-outlined">${icon}</span>
            <span>${esc(title)}</span>${extra ? `<em>${esc(extra)}</em>` : ""}</div>${body}</div>`;
        return `<div class="p5-tro">
            <div class="p5-tro-head">
                <div class="p5-tro-ring" style="--p:${percent}"><b>${percent}%</b></div>
                <div class="p5-tro-sum"><b>${got} / ${list.length}</b><small>${esc(RxAchievements.t("gotTotal", "трофеев получено"))}</small></div>
            </div>
            ${play.length ? section("schedule", RxAchievements.t("secPlay", "Время в игре"), RxAchievements.t("playShort", "{0} ч").replace("{0}", Math.floor(hours)),
                `<div class="p5-tro-track" style="--f:${(fill * 100).toFixed(1)}%"><i class="p5-tro-fill"></i>${play.map((item, index) =>
                    `<button type="button" class="p5-tro-node${item.got ? " got" : ""}" style="left:${((index + 1) / play.length * 100).toFixed(2)}%" ${open(item)}>
                        <i></i><span>${esc(RxAchievements.short(item))}</span></button>`).join("")}</div>`) : ""}
            ${age.length ? section("cake", RxAchievements.t("secAge", "Возраст аккаунта"), "", `<div class="p5-tro-medals">${age.map(item =>
                `<button type="button" class="p5-tro-medal${item.got ? " got" : ""}" ${open(item)}><b>${number(item.id)}</b></button>`).join("")}</div>`) : ""}
            ${badges.length ? section("military_tech", RxAchievements.t("secBadges", "Награды"), "", `<div class="p5-tro-badges">${badges.map(item =>
                `<button type="button" class="p5-tro-badge${item.got ? " got" : ""}" ${open(item)}><span class="material-symbols-outlined">${RxAchievements.icon(item)}</span>
                    <span>${esc(RxAchievements.short(item))}</span></button>`).join("")}</div>`) : ""}
        </div>`;
    };

    static render = () => {
        const $card = $("[data-achievements-card]");
        if (!$card.length) return;
        const list = RxAchievements.list;
        $card.prop("hidden", !list.length);
        $card.find("[data-achievements-count]").text(`${list.filter(item => item.got).length} / ${list.length}`);
        $card.find("[data-achievements]").html(RxAchievements.board(list));
    };

    // Нажали на значок — что это за достижение и как его получить
    static details = (id) => {
        const item = RxAchievements.list.find(entry => entry.id === id);
        if (!item) return;
        const items = [];
        if (item.got && item.at) items.push({icon: "event", title: RxAchievements.t("gotAt", "Получено"), text: new Date(item.at).toLocaleDateString()});
        if (item.kind === "play" && !item.got) {
            items.push({icon: "hourglass_top", title: RxAchievements.t("progress", "Прогресс"),
                text: RxAchievements.t("progressText", "{0} из {1} ч").replace("{0}", item.progress).replace("{1}", item.target)});
        }
        if (item.kind === "badge" && !item.got) items.push({icon: "shield_person", title: RxAchievements.t("byAdmin", "Выдаёт администратор")});
        RxDialog.open({
            icon: RxAchievements.icon(item),
            title: RxAchievements.name(item),
            text: `${item.got ? RxAchievements.t("got", "Получено") : RxAchievements.t("locked", "Ещё не получено")} · ${RxAchievements.text(item)}`,
            items
        });
    };

    // Админка: награды, которые выдаёт админ (кнопки-переключатели в карточке игрока)
    static adminHtml = (achievements = []) => {
        const esc = RxAchievements.esc;
        const got = achievements.filter(item => item.got && item.kind !== "badge").map(item => RxAchievements.short(item));
        return `<div class="rxad-badges">${RxAchievements.BADGES.map(badge => {
            const item = achievements.find(entry => entry.id === badge) || {id: badge, kind: "badge", got: false, granted: false};
            const auto = item.got && !item.granted;
            return `<button type="button" class="transparent${item.got ? " on" : ""}" data-admin-badge="${esc(badge)}" data-granted="${item.granted ? 1 : 0}"${auto ? " disabled" : ""}>
                <span class="material-symbols-outlined">${RxAchievements.icon(item)}</span><span>${esc(RxAchievements.name(item))}</span>
                <span class="material-symbols-outlined">${item.got ? "check_circle" : "add_circle"}</span>
            </button>`;
        }).join("")}</div>${got.length ? `<div class="rxad-people">${got.map(name => `<span>${esc(name)}</span>`).join("")}</div>` : ""}`;
    };

    static bindAdmin = ($pane, userId, reload) => {
        $pane.find("[data-admin-badge]").on("click", async function () {
            const granted = this.dataset.granted !== "1";
            try {
                await RxAccount.call("admin/badge", {id: userId, badge: this.dataset.adminBadge, granted});
                reload();
            } catch (error) {
                RxToasts.create(RxAccount.errorText(error), "error", "", "error");
            }
        });
    };

    static init = () => {
        $(document).on("click", "[data-achievement]", function () { RxAchievements.details(this.dataset.achievement); });
        document.addEventListener("rxAccountChanged", () => RxAchievements.load());
        document.addEventListener("showModalEvent", event => {
            if (event.detail?.modal === "friends") RxAchievements.load();
        });
        RxAchievements.timer = setInterval(() => { if (!document.hidden || RxStarter.isRunning()) RxAchievements.load(); }, RxAchievements.REFRESH_MS);
        setTimeout(RxAchievements.load, 4000);
    };
}

$(RxAchievements.init);
