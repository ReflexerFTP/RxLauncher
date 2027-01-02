// Итоги года на карточках. Данные считает RxYear.summary, здесь — колода и листание.
// Карточка, для которой нет данных, в колоду не попадает.
class RxYearUI {
    static WHEEL_PAUSE = 520;
    static THROW = 110;             // столько пикселей нужно протащить карточку, чтобы она улетела

    static cards = [];
    static index = 0;
    static year = 0;
    static lastWheel = 0;
    static drag = null;
    static opener = null;

    static t = (key) => key.split(".").reduce((node, part) => node?.[part], MESSAGES.year) ?? key;
    static fill = (key, ...values) => values.reduce((text, value, i) => text.replaceAll(`{${i}}`, value), String(RxYearUI.t(key)));
    static esc = (value) => String(value ?? "").replace(/[&<>"']/g, char => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[char]);
    static num = (value) => RxUtils.intl("NumberFormat", RxTranslator.getCurrentLanguage(), {maximumFractionDigits: 0}).format(value);
    static many = (count, key) => `${RxYearUI.num(count)} ${Rx5.plural(count, RxYearUI.t(key))}`;
    static date = (day, options = {day: "numeric", month: "long"}) => {
        const [year, month, date] = day.split("-").map(Number);
        return RxUtils.intl("DateTimeFormat", RxTranslator.getCurrentLanguage(), options).format(new Date(year, month - 1, date, 12));
    };
    static still = () => document.documentElement.classList.contains("noAnimations");

    static $root = () => $("#rx-year");
    static isOpen = () => Boolean(document.querySelector("#rx-year:not([hidden])"));

    // ---------- карточки ----------
    static head = (name) => `<img class="ry-head" src="${RxYearUI.esc(RxFriendsUI.head(name, 96))}" onerror="this.onerror=null;this.src='assets/skins/steve-head.png'" alt=""/>`;
    static icon = (name) => `<span class="ry-sym material-symbols-outlined">${name}</span>`;
    static word = (text) => `<h2 class="ry-main" data-fit>${RxYearUI.esc(text)}</h2>`;
    static hours = (seconds) => seconds < 3600
        ? `${Math.max(1, Math.round(seconds / 60))} ${Rx5.t("units.min")}`
        : `${RxUtils.intl("NumberFormat", RxTranslator.getCurrentLanguage(), {maximumFractionDigits: seconds < 36000 ? 1 : 0}).format(seconds / 3600)} ${Rx5.t("units.h")}`;

    // Длинное имя уменьшается целиком, а не рвётся посреди слова и не вылезает за карточку
    static fit = () => {
        for (const node of document.querySelectorAll("#rx-year [data-fit]")) {
            node.style.setProperty("--fit", 1);
            const limit = node.parentElement.clientWidth;
            if (!limit) continue;
            let size = Math.min(1, limit / Math.max(node.scrollWidth, 1));
            node.style.setProperty("--fit", size.toFixed(3));
            // Больше трёх строк — тоже мельче
            for (let i = 0; i < 8 && node.offsetHeight > parseFloat(getComputedStyle(node).fontSize) * 3.2; i++) node.style.setProperty("--fit", (size *= .88).toFixed(3));
        }
    };
    static number = (value, unit) => `<h2 class="ry-main ry-number"><b data-count="${Math.round(value)}">${RxYearUI.num(value)}</b><small>${RxYearUI.esc(unit)}</small></h2>`;

    // Остальные места после первого
    static rest = (items, label) => {
        if (items.length < 2) return "";
        const top = items[0].n;
        return `<ol class="ry-rest">${items.slice(1, 5).map((item, i) => `<li style="--w:${Math.max(6, item.n / top * 100).toFixed(1)}%;--d:${i}"><i></i><span>${RxYearUI.esc(item.name)}</span><b>${RxYearUI.esc(label(item.n))}</b></li>`).join("")}</ol>`;
    };

    static stairs = (count, down = false) => {
        const steps = Math.min(Math.max(count, 3), 9);
        return `<div class="ry-stairs${down ? " down" : ""}">${Array.from({length: steps}, (_, i) => `<i style="--h:${down ? steps - i : i + 1};--n:${steps};--d:${i}"></i>`).join("")}</div>`;
    };

    static monthBars = (days) => {
        const months = new Array(12).fill(0);
        for (const [day, seconds] of Object.entries(days)) months[Number(day.slice(5, 7)) - 1] += seconds;
        const top = Math.max(...months, 1);
        return `<div class="ry-months">${months.map((seconds, i) => `<div class="${seconds === top ? "top" : ""}"><i style="--h:${Math.max(2, seconds / top * 100).toFixed(1)}%;--d:${i}"></i><span>${RxYearUI.esc(RxYearUI.date(`2027-${String(i + 1).padStart(2, "0")}-15`, {month: "short"}).replace(".", "").slice(0, 3))}</span></div>`).join("")}</div>`;
    };

    static clock = (hours, part) => {
        const top = Math.max(...hours, 1), ranges = {night: [23, 5], morning: [5, 11], day: [11, 17], evening: [17, 23]}[part.name];
        const inside = hour => ranges[0] < ranges[1] ? hour >= ranges[0] && hour < ranges[1] : hour >= ranges[0] || hour < ranges[1];
        const rays = hours.map((seconds, hour) => {
            const length = 6 + seconds / top * 42;
            return `<rect class="${inside(hour) ? "on" : ""}" x="-4.5" y="${-(50 + length)}" width="9" height="${length.toFixed(1)}" rx="2" transform="rotate(${hour * 15 + 7.5})" style="--d:${hour}"/>`;
        }).join("");
        return `<svg class="ry-clock" viewBox="-112 -112 224 224" aria-hidden="true">${rays}${[0, 6, 12, 18].map(hour => `<text x="${(Math.sin(hour * Math.PI / 12) * 34).toFixed(1)}" y="${(-Math.cos(hour * Math.PI / 12) * 34 + 4).toFixed(1)}">${hour}</text>`).join("")}</svg>`;
    };

    static calendar = (year, days) => {
        const top = Math.max(...Object.values(days), 1), first = (new Date(year, 0, 1).getDay() + 6) % 7, cells = [];
        for (let i = 0; i < first; i++) cells.push("<i class=\"off\"></i>");
        for (const date = new Date(year, 0, 1, 12); date.getFullYear() === year; date.setDate(date.getDate() + 1)) {
            const seconds = days[RxPlayStats.dayKey(date.getTime())] || 0;
            cells.push(`<i class="l${seconds ? Math.min(4, 1 + Math.floor(Math.sqrt(seconds / top) * 3.99)) : 0}"></i>`);
        }
        return `<div class="ry-calendar">${cells.join("")}</div>`;
    };

    static person = (list, sym) => list[0].player ? RxYearUI.head(list[0].name) : RxYearUI.icon(sym);

    static build = (sum, now = Date.now()) => {
        const {esc, fill, many, t, word, number, rest} = RxYearUI, cards = [];
        const hoursOf = RxYearUI.hours, times = n => many(n, "times");
        const add = (id, kicker, main, text, art) => cards.push({id, html: `<div class="ry-copy"><p class="ry-kicker">${esc(kicker)}</p>${main}<p class="ry-text">${esc(text)}</p></div><div class="ry-art">${art}</div>`});

        const nick = RxPlayStats.cleanText((() => { const active = RxAccountsManager.getActiveAccount(); return RxAccountsManager.getAccount(active)?.nickname || ""; })(), 32) || "Player";
        const running = sum.year === RxYear.yearOf(now) && !RxYear.season(now);
        const own = document.querySelector(".title-wrapper .account-chip img")?.src || "assets/skins/steve-head.png";
        add("intro", fill("intro.kicker", nick), `<h2 class="ry-main ry-year">${sum.year}</h2>`, t(running ? "intro.running" : "intro.text"), `<img class="ry-head own" src="${esc(own)}" alt=""/>`);

        const hours = sum.seconds / 3600;
        add("time", t("time.kicker"), hours >= 1 ? number(hours, Rx5.plural(Math.round(hours), t("hours"))) : number(sum.seconds / 60, Rx5.plural(Math.round(sum.seconds / 60), t("minutes"))),
            hours >= 48 ? fill("time.long", many(Math.round(hours / 24), "days"), times(sum.sessions)) : fill("time.short", times(sum.sessions)), RxYearUI.monthBars(sum.days));

        if (sum.servers[0]) add("server", t("server.kicker"), word(sum.servers[0].name), fill("server.text", hoursOf(sum.servers[0].n)), rest(sum.servers, hoursOf) || RxYearUI.icon("dns"));
        if (sum.versions[0]) {
            const name = sum.versions[0].name, block = RxBlockIcons.versionUrl(name);
            add("version", t("version.kicker"), word(name), fill("version.text", hoursOf(sum.versions[0].n)), `${block ? `<img class="ry-block" src="${esc(block)}" alt=""/>` : RxYearUI.icon("deployed_code")}${rest(sum.versions.slice(0, 4), hoursOf)}`);
        }
        if (sum.packs[0]) {
            let cover = "";
            try { const item = Rx5.itemFor(`pack-${sum.packs[0].id}`); cover = item ? Rx5.cover(item) : ""; } catch (_) {}
            add("pack", t("pack.kicker"), word(sum.packs[0].name), fill("pack.text", hoursOf(sum.packs[0].n)), `${cover ? `<img class="ry-block" src="${esc(cover)}" alt=""/>` : RxYearUI.icon("inventory_2")}${rest(sum.packs.slice(0, 4), hoursOf)}`);
        }
        if (sum.words[0]) {
            const top = sum.words[0].n;
            add("word", t("word.kicker"), word(sum.words[0].name), fill("word.text", times(top), many(sum.messages, "messages")),
                `<div class="ry-cloud">${sum.words.slice(1).map((item, i) => `<span style="--s:${(.34 + item.n / top * .66).toFixed(2)};--d:${i}">${esc(item.name)}</span>`).join("")}</div>`);
        }
        if (sum.commands[0]) {
            add("command", t("command.kicker"), word(`/${sum.commands[0].name}`), fill("command.text", times(sum.commands[0].n), many(sum.commandCount, "commands")),
                `<div class="ry-chat"><p class="typed"><span style="--n:${sum.commands[0].name.length + 1}">/${esc(sum.commands[0].name)}</span><i></i></p>${sum.commands.slice(1, 6).map((item, i) => `<p style="--d:${i}"><span>/${esc(item.name)}</span><b>${esc(times(item.n))}</b></p>`).join("")}</div>`);
        }
        if (sum.prey[0]) add("prey", t("prey.kicker"), word(sum.prey[0].name), fill(sum.prey[0].player ? "prey.player" : "prey.mob", times(sum.prey[0].n)), `${RxYearUI.person(sum.prey, "swords")}${rest(sum.prey.slice(0, 4), times)}`);
        if (sum.killers[0]) add("killer", t("killer.kicker"), word(sum.killers[0].name), fill(sum.killers[0].player ? "killer.player" : "killer.mob", times(sum.killers[0].n)), `${RxYearUI.person(sum.killers, "skull")}${rest(sum.killers.slice(0, 4), times)}`);
        if (sum.wins.n >= 2) add("wins", t("wins.kicker"), number(sum.wins.n, Rx5.plural(sum.wins.n, t(sum.wins.player ? "playersKilled" : "kills"))), fill("wins.text", many(sum.kills, "kills")), RxYearUI.stairs(sum.wins.n));
        if (sum.losses >= 2) add("losses", t("losses.kicker"), number(sum.losses, Rx5.plural(sum.losses, t("deaths"))), fill("losses.text", many(sum.deaths, "deaths")), RxYearUI.stairs(sum.losses, true));
        if (sum.part) add(`part ${sum.part.name}`, t("part.kicker"), word(t(`part.${sum.part.name}`)), fill("part.text", Math.round(sum.part.share * 100), `${sum.part.hour}:00`), RxYearUI.clock(sum.hours, sum.part));
        if (sum.activeDays >= 3) add("days", t("run.kicker"), number(sum.run.n, Rx5.plural(sum.run.n, t("days"))),
            fill("run.text", RxYearUI.date(sum.run.from), RxYearUI.date(sum.run.to), RxYearUI.date(sum.topDay.day), hoursOf(sum.topDay.seconds)), RxYearUI.calendar(sum.year, sum.days));

        const facts = [[hoursOf(sum.seconds), "facts.time"], [RxYearUI.num(sum.activeDays), "facts.days"], [hoursOf(sum.longest.seconds), "facts.longest"]];
        if (sum.kills) facts.push([RxYearUI.num(sum.kills), "facts.kills"]);
        if (sum.deaths) facts.push([RxYearUI.num(sum.deaths), "facts.deaths"]);
        if (sum.messages) facts.push([RxYearUI.num(sum.messages), "facts.messages"]);
        add("persona", t("persona.kicker"), word(t(`persona.${sum.persona}.name`)), t(`persona.${sum.persona}.text`),
            `<dl class="ry-facts">${facts.map(([value, key], i) => `<div style="--d:${i}"><dd>${esc(value)}</dd><dt>${esc(t(key))}</dt></div>`).join("")}</dl>`);
        if (!sum.words.length && !sum.commands.length) cards.at(-1).html += `<p class="ry-note">${esc(t("since"))}</p>`;
        return cards;
    };

    static empty = (year) => [{id: "intro empty", html: `<div class="ry-copy"><p class="ry-kicker">${RxYearUI.esc(year)}</p>${RxYearUI.word(RxYearUI.t("empty.title"))}<p class="ry-text">${RxYearUI.esc(RxYearUI.t("empty.text"))}</p></div><div class="ry-art">${RxYearUI.icon("hourglass_empty")}</div>`}];

    // Россыпь блоков в углу карточки: у каждой своя, но всегда одна и та же
    static pixels = (seed) => {
        let value = seed * 7919 + 17;
        const random = () => (value = (value * 16807) % 2147483647) / 2147483647;
        return `<div class="ry-pixels" aria-hidden="true">${Array.from({length: 26}, (_, i) => {
            const x = Math.floor(random() ** 1.9 * 11), y = Math.floor(random() ** 1.7 * 6);
            return `<i style="--x:${x};--y:${y};--o:${(.05 + random() * .13).toFixed(2)};--d:${i % 9}"></i>`;
        }).join("")}</div>`;
    };

    // ---------- окно ----------
    static mount = () => {
        if (document.getElementById("rx-year")) return;
        const {esc, t} = RxYearUI;
        $("body").append(`<div id="rx-year" role="dialog" aria-modal="true" aria-label="${esc(t("title"))}" tabindex="-1" hidden>
            <header class="ry-top">
                <div class="ry-years" data-ry-years></div>
                <div class="ry-bar" data-ry-bar></div>
                <button type="button" class="ry-btn" data-ry-remove title="${esc(t("remove.button"))}" aria-label="${esc(t("remove.button"))}"><span class="material-symbols-outlined">delete</span></button>
                <button type="button" class="ry-btn" data-ry-close title="${esc(MESSAGES.commons.close)}" aria-label="${esc(MESSAGES.commons.close)}"><span class="material-symbols-outlined">close</span></button>
            </header>
            <div class="ry-stage" data-ry-stage></div>
            <button type="button" class="ry-nav prev" data-ry-go="-1" aria-label="${esc(t("prev"))}"><span class="material-symbols-outlined">arrow_back</span></button>
            <button type="button" class="ry-nav next" data-ry-go="1" aria-label="${esc(t("next"))}"><span class="material-symbols-outlined">arrow_forward</span></button>
        </div>`);
        const $root = RxYearUI.$root(), root = $root[0];
        $root.on("click", "[data-ry-close]", RxYearUI.close);
        $root.on("click", "[data-ry-remove]", RxYearUI.remove);
        $root.on("click", "[data-ry-go]", event => RxYearUI.go(RxYearUI.index + Number(event.currentTarget.dataset.ryGo)));
        $root.on("click", "[data-ry-to]", event => RxYearUI.go(Number(event.currentTarget.dataset.ryTo)));
        $root.on("click", "[data-ry-year]", event => RxYearUI.show(Number(event.currentTarget.dataset.ryYear)));
        root.addEventListener("wheel", event => {
            const now = Date.now(), delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
            if (Math.abs(delta) < 8 || now - RxYearUI.lastWheel < RxYearUI.WHEEL_PAUSE) return;
            RxYearUI.lastWheel = now;
            RxYearUI.go(RxYearUI.index + Math.sign(delta));
        }, {passive: true});
        // Раньше остальных: стрелки и Esc не должны дойти до страницы под итогами
        window.addEventListener("keydown", event => {
            if (!RxYearUI.isOpen() || document.querySelector(".rx-dialog")) return;
            const step = {ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1}[event.key];
            if (event.key === "Escape") RxYearUI.close();
            else if (step) RxYearUI.go(RxYearUI.index + step);
            else if (event.key === "Home") RxYearUI.go(0);
            else if (event.key === "End") RxYearUI.go(RxYearUI.cards.length - 1);
            else if (event.key === "Tab") return RxYearUI.keepFocus(event);
            else if (!event.ctrlKey && !event.altKey && !event.metaKey) { if (event.key !== "Enter" && event.key !== " ") event.stopPropagation(); return; }
            else return event.stopPropagation();
            event.preventDefault();
            event.stopPropagation();
        }, true);
        window.addEventListener("resize", () => { if (RxYearUI.isOpen()) RxYearUI.fit(); });
        RxYearUI.bindDrag(root.querySelector("[data-ry-stage]"));
    };

    static keepFocus = (event) => {
        const items = [...RxYearUI.$root()[0].querySelectorAll("button:not([disabled])")].filter(item => item.offsetParent);
        if (!items.length) return;
        const at = items.indexOf(document.activeElement), next = (at + (event.shiftKey ? -1 : 1) + items.length) % items.length;
        event.preventDefault();
        event.stopPropagation();
        items[at < 0 ? 0 : next].focus();
    };

    // Карточку можно смахнуть мышью, простой щелчок листает вперёд
    static bindDrag = (stage) => {
        const card = () => stage.querySelector(".ry-card.now");
        const end = (event) => {
            const drag = RxYearUI.drag;
            RxYearUI.drag = null;
            if (!drag) return;
            const node = card(), shift = event.clientX - drag.x;
            stage.classList.remove("dragging");
            node?.style.removeProperty("--dx");
            node?.style.removeProperty("--tilt");
            if (event.type === "pointercancel") return;
            if (Math.abs(shift) > RxYearUI.THROW) RxYearUI.go(RxYearUI.index + (shift < 0 ? 1 : -1));
            else if (Math.abs(shift) < 6) RxYearUI.go(RxYearUI.index + 1);
        };
        stage.addEventListener("pointerdown", event => {
            if (event.button !== 0 || !event.target.closest(".ry-card.now")) return;
            RxYearUI.drag = {x: event.clientX};
            stage.setPointerCapture?.(event.pointerId);
        });
        stage.addEventListener("pointermove", event => {
            if (!RxYearUI.drag) return;
            const shift = event.clientX - RxYearUI.drag.x;
            if (Math.abs(shift) < 6) return;
            stage.classList.add("dragging");
            card()?.style.setProperty("--dx", `${shift}px`);
            card()?.style.setProperty("--tilt", `${(shift * .016).toFixed(2)}deg`);
        });
        stage.addEventListener("pointerup", end);
        stage.addEventListener("pointercancel", end);
    };

    static open = async (year) => {
        RxYearUI.mount();
        if (!RxYearUI.isOpen()) RxYearUI.opener = document.activeElement;
        const $root = RxYearUI.$root();
        $root.prop("hidden", false).removeClass("leaving");
        RxYearUI.show(year);
        $root[0].focus({preventScroll: true});
        // Логи прошлых запусков читаются один раз; если игрок ещё на первой карточке, колода обновится
        try {
            if (await RxYear.readLogs() && RxYearUI.isOpen() && RxYearUI.index === 0) RxYearUI.show(RxYearUI.year);
        } catch (error) {
            RxCollector.writeLog(`Year: Old logs were not read [error=${error?.message || error}]`);
        }
    };

    static show = (year) => {
        const {esc} = RxYearUI, sum = RxYear.summary(year), $root = RxYearUI.$root(), years = RxYear.years();
        RxYearUI.year = year;
        RxYearUI.index = 0;
        RxYearUI.cards = sum.seconds >= 600 ? RxYearUI.build(sum) : RxYearUI.empty(year);
        $root.find("[data-ry-years]").html(years.slice(0, 4).map(item => `<button type="button" data-ry-year="${item}"${item === year ? " class=\"on\" aria-current=\"true\"" : ""}>${item}</button>`).join(""));
        $root.find("[data-ry-bar]").html(RxYearUI.cards.length > 1 ? RxYearUI.cards.map((_, i) => `<button type="button" data-ry-to="${i}" tabindex="-1" aria-label="${i + 1}"><i></i></button>`).join("") : "");
        $root.find("[data-ry-remove]").prop("hidden", sum.seconds < 600);
        $root.find("[data-ry-stage]").html(RxYearUI.cards.map((card, i) => `<article class="ry-card ${esc(card.id)}" data-i="${i}">${RxYearUI.pixels(i + year)}${card.html}</article>`).join(""));
        RxYearUI.fit();
        RxYearUI.place();
    };

    static place = () => {
        const $root = RxYearUI.$root(), at = RxYearUI.index, last = RxYearUI.cards.length - 1;
        $root.find(".ry-card").each((i, node) => {
            const shift = i - at;
            for (const [name, on] of Object.entries({past: shift < 0, now: shift === 0, next: shift === 1, later: shift === 2, far: shift > 2 || shift < -1})) node.classList.toggle(name, on);
            node.setAttribute("aria-hidden", String(shift !== 0));
        });
        $root.find("[data-ry-to]").each((i, node) => { node.classList.toggle("done", i < at); node.classList.toggle("on", i === at); });
        $root.find(".ry-nav.prev").prop("disabled", at === 0);
        $root.find(".ry-nav.next").prop("disabled", at === last);
        RxYearUI.countUp($root.find(".ry-card.now [data-count]")[0]);
    };

    static countUp = (node) => {
        const target = Number(node?.dataset.count);
        if (!node || !target || RxYearUI.still()) return;
        const from = performance.now(), time = 900;
        const tick = (now) => {
            if (!node.isConnected || !node.closest(".now")) { node.textContent = RxYearUI.num(target); return; }
            const part = Math.min(1, Math.max(0, (now - from) / time));
            node.textContent = RxYearUI.num(Math.round(target * (1 - (1 - part) ** 4)));
            if (part < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    };

    static go = (index) => {
        const next = Math.max(0, Math.min(RxYearUI.cards.length - 1, index));
        if (next === RxYearUI.index) return false;
        RxYearUI.index = next;
        RxYearUI.place();
        return true;
    };

    static remove = async () => {
        const {fill, t} = RxYearUI, year = RxYearUI.year;
        const sure = await RxDialog.confirm({icon: "delete", title: fill("remove.title", year), text: t("remove.text"), confirmText: t("remove.confirm"), danger: true});
        if (!sure) return;
        const done = RxYear.remove(year);
        RxYearUI.show(RxYear.years().includes(year) ? year : RxYear.defaultYear());
        RxToasts.create(done ? fill("remove.done", year) : t("remove.failed"), done ? "delete" : "error");
    };

    static close = () => {
        const $root = RxYearUI.$root();
        if (!RxYearUI.isOpen() || $root.hasClass("leaving")) return;
        const finish = () => {
            if (!$root.hasClass("leaving")) return;
            $root.prop("hidden", true).removeClass("leaving").find("[data-ry-stage]").empty();
            RxYearUI.opener?.focus?.({preventScroll: true});
            RxYearUI.opener = null;
        };
        $root.addClass("leaving");
        if (RxYearUI.still()) finish();
        else setTimeout(finish, 180);
    };
}
