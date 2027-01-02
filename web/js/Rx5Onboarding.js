// Обложки-блоки для сборок без своей картинки: изометрический пиксельный блок, нарисованный кодом
class Rx5Art {
    static FACES = {
        grass: ["#5d9a3a", "#4f8a30", "#6eaa45", "#7bb552"], dirt: ["#866043", "#74513a", "#946b4b", "#6b4b34"],
        stone: ["#7d7d7d", "#6e6e6e", "#8a8a8a", "#929292"], tnt: ["#c6372a", "#b02e22", "#d8453a", "#a32a1f"],
        sand: ["#dccf9a", "#d2c48d", "#e6daa8", "#cfc08a"]
    };
    static BG = {grass: ["#1f3d24", "#0a120c"], tnt: ["#4a1512", "#120606"], stone: ["#2a2a30", "#0b0b0e"], diamond: ["#0f3a40", "#061114"], sand: ["#4a3f22", "#13100a"], redstone: ["#3d0f0c", "#100404"]};

    static random = (seed) => {
        let state = seed >>> 0 || 1;
        return () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
    };

    static face = (kind, side, seed) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 16;
        const ctx = canvas.getContext("2d"), rnd = Rx5Art.random(seed);
        const speckle = (palette, count) => {
            ctx.fillStyle = palette[0];
            ctx.fillRect(0, 0, 16, 16);
            for (let i = 0; i < count; i++) {
                ctx.fillStyle = palette[1 + ((rnd() * 3) | 0)];
                ctx.fillRect((rnd() * 16) | 0, (rnd() * 16) | 0, 1, 1);
            }
        };
        if (kind === "grass") {
            if (side === "top") speckle(Rx5Art.FACES.grass, 150);
            else {
                speckle(Rx5Art.FACES.dirt, 120);
                ctx.fillStyle = "#5d9a3a";
                ctx.fillRect(0, 0, 16, 3);
                for (let i = 0; i < 16; i++) if (rnd() < .5) ctx.fillRect(i, 3, 1, 1 + ((rnd() * 2) | 0));
            }
        } else if (kind === "tnt") {
            speckle(Rx5Art.FACES.tnt, side === "top" ? 60 : 70);
            if (side === "top") {
                ctx.fillStyle = "#ddd"; ctx.fillRect(5, 5, 6, 6);
                ctx.fillStyle = "#222"; ctx.fillRect(7, 7, 2, 2);
            } else {
                ctx.fillStyle = "#eee"; ctx.fillRect(0, 5, 16, 6);
                ctx.fillStyle = "#222";
                for (let i = 2; i < 14; i += 4) ctx.fillRect(i, 7, 2, 2);
            }
        } else if (kind === "diamond" || kind === "redstone") {
            speckle(Rx5Art.FACES.stone, 130);
            const colors = kind === "diamond" ? ["#5ee7e0", "#b6fff9"] : ["#e02a1c", "#ff7a6b"];
            for (let i = 0; i < 5; i++) {
                const x = (rnd() * 13) | 0, y = (rnd() * 13) | 0;
                ctx.fillStyle = colors[0]; ctx.fillRect(x, y, 2, 2);
                ctx.fillStyle = colors[1]; ctx.fillRect(x, y, 1, 1);
            }
        } else speckle(Rx5Art.FACES[kind] || Rx5Art.FACES.stone, 130);
        return canvas;
    };

    static cover = (kind, size = 200) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        const bg = Rx5Art.BG[kind] || Rx5Art.BG.stone;
        const gradient = ctx.createRadialGradient(size / 2, size * .42, 4, size / 2, size / 2, size * .75);
        gradient.addColorStop(0, bg[0]);
        gradient.addColorStop(1, bg[1]);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
        const k = size / 40, cx = size / 2, y0 = size * .2;
        ctx.imageSmoothingEnabled = false;
        const top = Rx5Art.face(kind, "top", 7), side = Rx5Art.face(kind, "side", 9);
        ctx.save(); ctx.setTransform(k, k / 2, -k, k / 2, cx, y0); ctx.drawImage(top, 0, 0); ctx.restore();
        ctx.save(); ctx.setTransform(k, k / 2, 0, k, cx - 16 * k, y0 + 8 * k); ctx.drawImage(side, 0, 0); ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(0, 0, 16, 16); ctx.restore();
        ctx.save(); ctx.setTransform(k, -k / 2, 0, k, cx, y0 + 16 * k); ctx.drawImage(side, 0, 0); ctx.fillStyle = "rgba(0,0,0,.42)"; ctx.fillRect(0, 0, 16, 16); ctx.restore();
        ctx.globalCompositeOperation = "lighter";
        const glow = ctx.createRadialGradient(cx, size * .35, 2, cx, size * .35, size * .5);
        glow.addColorStop(0, "rgba(255,255,255,.08)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, size, size);
        return canvas.toDataURL();
    };
}

// Первый запуск: hello → аккаунт RxLauncher → фон → акцент и анимации → ник → «оптимизировать под ПК?» → тур.
// Каждый шаг можно пропустить; шаг «ник» открывается и отдельно (профиль → «Сменить ник»)
Rx5.Onboarding = class {
    static DONE_KEY = "onboarding5";
    static STEPS = 7;
    static step = 0;
    static single = false;
    static nickKind = "local";
    // Ники, добавленные на шаге «ник» кнопкой «Ещё ник»: {uuid, nick, created}; main — какой станет активным
    static nicks = [];
    static mainNick = "";

    static $ = () => $("[data-rx5-onb]");

    static shouldRun = () => RxConfig.read(Rx5.Onboarding.DONE_KEY, false) !== true && !IS_APP_IN_TEST;

    static start = (step = 0, single = false) => {
        Rx5.closeAll();
        Rx5.Onboarding.nicks = [];
        Rx5.Onboarding.mainNick = "";
        // Окна поверх (люди, аккаунт, профиль) не должны висеть над знакомством
        document.querySelectorAll(".modal.overlay.centered").forEach(modal => {
            const name = modal.id.replace("modal-", "");
            if (RxModals.isModalShown(name)) RxModals.hideModal(name);
        });
        Rx5.Onboarding.single = single;
        document.body.classList.add("rx5-onboarding");
        Rx5.Onboarding.$().addClass("on").toggleClass("single", single);
        Rx5.Onboarding.go(step, true);
        if (step === 0) setTimeout(() => Rx5.sfx.hello(), 500);
        if (step === 0) Rx5.Onboarding.helloCycle();
        if (step === 0) {
            Rx5.Onboarding.renderLanguages();
            // Вернулись после смены языка — сразу шаг выбора языка, без повторного «hello»
            const resume = RxConfig.read("onboarding5Resume", "") === "lang";
            if (resume) RxConfig.write("onboarding5Resume", "");
            Rx5.Onboarding.langPhase(resume);
        }
    };

    static langPhase = (on) => {
        Rx5.Onboarding.$().find('.rx5-ob[data-ob="0"]').toggleClass("lang", Boolean(on));
        if (on) Rx5.Onboarding.renderLanguages();
    };

    // Языки на первом экране: выбор перезагружает лаунчер уже на нём, знакомство начинается заново
    static renderLanguages = () => {
        const current = RxTranslator.getCurrentLanguage();
        const list = Object.values(RxTranslator.getAvailableLanguagesDetails());
        $("[data-rx5-langs]").html(list.map((lang, index) => `<button type="button" class="${lang.id === current ? "on" : ""}" data-rx5-lang="${Rx5.esc(lang.id)}" style="animation-delay:${120 + index * 90}ms">
            <span class="rx5-lang-circle"><img src="assets/flags/${Rx5.esc(lang.id)}.svg" alt=""/><i class="material-symbols-outlined">check</i></span>
            <b>${Rx5.esc(lang.displayName)}</b><small>${Rx5.esc(lang.displayNameEnglish)}</small></button>`).join(""));
    };

    // «hello» на разных языках: слово дописывается, держится, растворяется вверх — и следующее
    static HELLO = ["hello", "привет", "hola", "bonjour", "привіт", "ciao", "cześć", "hallo"];
    static helloTimer = 0;
    static helloCycle = () => {
        clearInterval(Rx5.Onboarding.helloTimer);
        const word = document.querySelector("[data-rx5-hello]");
        if (!word) return;
        let index = 0;
        const write = () => {
            word.classList.remove("write", "out");
            void word.offsetWidth;
            word.classList.add("write");
        };
        word.textContent = Rx5.Onboarding.HELLO[0];
        write();
        Rx5.Onboarding.helloTimer = setInterval(() => {
            if (Rx5.Onboarding.step !== 0 || !document.body.classList.contains("rx5-onboarding")) return clearInterval(Rx5.Onboarding.helloTimer);
            word.classList.add("out");
            setTimeout(() => {
                index = (index + 1) % Rx5.Onboarding.HELLO.length;
                word.textContent = Rx5.Onboarding.HELLO[index];
                write();
            }, 700);
        }, 5200);
    };

    static go = (step, instant = false) => {
        const total = Rx5.Onboarding.STEPS;
        Rx5.Onboarding.step = step;
        Rx5.Onboarding.$().find(".rx5-ob").each(function () {
            const index = Number(this.dataset.ob);
            this.classList.toggle("on", index === step);
            this.classList.toggle("gone", index < step);
        });
        $("[data-rx5-dots]").html(Array.from({length: total}, (_, i) => `<i class="${i === step ? "on" : i < step ? "done" : ""}"></i>`).join(""));
        if (!instant) Rx5.sfx.swipe();
        Rx5.Onboarding.enter(step);
    };

    // Подготовить шаг, когда он появляется
    static enter = (step) => {
        if (step === 1) {
            const logged = RxAccount.isLoggedIn();
            $("[data-rx5-auth]").prop("hidden", logged);
            $("[data-rx5-auth-done]").prop("hidden", !logged);
            if (logged) $("[data-rx5-auth-done-text]").text(Rx5.fmt(Rx5.t("onb.accDone"), RxAccount.user.nick));
            $("[data-rx5-auth-skip]").text(logged ? Rx5.t("onb.next") : Rx5.t("onb.skip"));
            RxAccount.discordEnabled().then(on => $("[data-rx5-act='discordLogin']").prop("hidden", !on)).catch(() => {});
        }
        if (step === 2) {
            Rx5.Onboarding.carIndex = -1;
            Rx5.Onboarding.renderCarousel();
        }
        if (step === 3) { Rx5.renderAccents(); Rx5.setAnimLevel(Rx5.animLevel() === "off" ? "lite" : Rx5.animLevel()); }
        if (step === 4) Rx5.Onboarding.prepareNick();
        if (step === 5) Rx5.Onboarding.renderSpecs();
    };

    static next = () => {
        if (Rx5.Onboarding.single) return Rx5.Onboarding.finish(null);
        if (Rx5.Onboarding.step >= Rx5.Onboarding.STEPS - 1) return Rx5.Onboarding.finish(null);
        Rx5.Onboarding.go(Rx5.Onboarding.step + 1);
    };


    // ---------- выбор фона: одна большая обоя, по бокам соседние, листать стрелками или ← → ----------
    static carIndex = -1;

    static carKeys = () => Rx5.bgKeys();

    static renderCarousel = (direction = 0) => {
        const $car = $("[data-rx5-bgcar]");
        if (!$car.length) return;
        const keys = Rx5.Onboarding.carKeys();
        if (Rx5.Onboarding.carIndex < 0) Rx5.Onboarding.carIndex = Math.max(0, keys.indexOf(RxBackdrop.trialKey || RxBackdrop.current()));
        const at = (offset) => keys[(Rx5.Onboarding.carIndex + offset + keys.length) % keys.length];
        const locked = (key) => RxBackdrop.isPremium(key) && !RxBackdrop.hasPlus();
        const card = (key, cls) => {
            const thumb = RxBackdrop.bigThumb(key);
            const own = key === "image:custom" && !thumb;
            return `<div class="rx5-car-card ${cls}${locked(key) ? " plus" : ""}${own ? " own" : ""}" data-car-key="${Rx5.esc(key)}" style="${thumb ? `background-image:url('${Rx5.esc(thumb)}')` : ""}">
                ${own ? `<span class="material-symbols-outlined">add_photo_alternate</span>` : ""}
                ${locked(key) ? `<span class="rx5-car-lock"><span class="material-symbols-outlined">lock</span><span>Игрок+</span></span>` : ""}
            </div>`;
        };
        const key = at(0);
        $car.find("[data-car-stage]").html(card(at(-1), "prev") + card(key, `cur${direction ? (direction > 0 ? " in-r" : " in-l") : ""}`) + card(at(1), "next"));
        $car.find("[data-car-name]").text(RxBackdrop.label(key));
        $car.find("[data-car-pos]").text(`${Rx5.Onboarding.carIndex + 1} / ${keys.length}`);
        $car.find("[data-car-dots]").html(keys.map((_, i) => `<i class="${i === Rx5.Onboarding.carIndex ? "on" : ""}" data-car-dot="${i}"></i>`).join(""));
    };

    // Перелистнуть: доступный фон сразу ставится за интерфейс, «Игрок+» — только показывается с замком
    static carStep = (delta, absolute = null) => {
        const keys = Rx5.Onboarding.carKeys();
        const from = Rx5.Onboarding.carIndex;
        Rx5.Onboarding.carIndex = absolute !== null ? absolute : (from + delta + keys.length) % keys.length;
        if (Rx5.Onboarding.carIndex === from) return;
        Rx5.Onboarding.renderCarousel(absolute !== null ? Math.sign(absolute - from) : delta);
        Rx5.sfx.swipe();
        const key = keys[Rx5.Onboarding.carIndex];
        if (key === "image:custom" && !RxBackdrop.thumb(key)) return;
        if (!(RxBackdrop.isPremium(key) && !RxBackdrop.hasPlus())) RxBackdrop.set(key);
    };

    static carPick = async (key) => {
        if (key === "image:custom") {
            await RxBackdrop.chooseImage();
            return Rx5.Onboarding.renderCarousel();
        }
        if (RxBackdrop.isPremium(key) && !RxBackdrop.hasPlus()) Rx5.plusOffer(key);
    };

    // ---------- аккаунт RxLauncher ----------
    // Вход и регистрация — вкладки одной формы
    static authMode = (mode) => {
        const $form = $("[data-rx5-auth]").attr("data-mode", mode);
        $form.find("[data-auth-tab]").each(function () { this.classList.toggle("on", this.dataset.authTab === mode); });
        $form.find("[data-rx5-auth-repeat]").prop("hidden", mode !== "register").val("");
        $form.find("[data-rx5-auth-submit]").text(Rx5.t(mode === "register" ? "onb.accCreate" : "onb.accLogin"));
        $form.find("[data-rx5-act=discordLogin]").toggleClass("p5-off", mode === "register");
        $("[data-rx5-auth-hint]").attr("class", "rx5-nhint").text("");
    };

    static login = async () => {
        const register = $("[data-rx5-auth]").attr("data-mode") === "register";
        const nick = String($("[data-rx5-auth-nick]").val() || "").trim();
        const password = String($("[data-rx5-auth-pass]").val() || "");
        const $hint = $("[data-rx5-auth-hint]");
        const bad = (key) => {
            $hint.attr("class", "rx5-nhint bad").text(Rx5.t(key));
            Rx5.sfx.err();
        };
        if (!RxAccount.NICK_REGEX.test(nick) || !password) return bad("onb.accBad");
        if (register && password.length < 6) return bad("onb.accShort");
        if (register && password !== String($("[data-rx5-auth-repeat]").val() || "")) return bad("onb.accDiffer");
        $hint.attr("class", "rx5-nhint").text(Rx5.t("onb.accWait"));
        try {
            await (register ? RxAccount.register(nick, password) : RxAccount.login(nick, password));
            $("[data-rx5-auth-repeat]").val("");
            $("[data-rx5-auth-pass]").val("");
            RxAccountsUI.reloadAccountSelect();
            Rx5.sfx.ok();
            Rx5.Onboarding.enter(1);
            setTimeout(() => Rx5.Onboarding.step === 1 && Rx5.Onboarding.next(), 900);
        } catch (error) {
            $hint.attr("class", "rx5-nhint bad").text(RxAccount.errorText(error));
            Rx5.sfx.err();
        }
    };

    static discord = async () => {
        const $hint = $("[data-rx5-auth-hint]");
        $hint.attr("class", "rx5-nhint").text(Rx5.t("onb.accDiscordWait"));
        try {
            const user = await RxAccount.loginDiscord();
            if (!user) return $hint.text("");
            RxAccountsUI.reloadAccountSelect();
            Rx5.sfx.ok();
            Rx5.Onboarding.enter(1);
        } catch (error) {
            $hint.attr("class", "rx5-nhint bad").text(RxAccount.errorText(error));
        }
    };

    // ---------- ник ----------
    static prepareNick = () => {
        const active = RxAccountsManager.getAccount(RxAccountsManager.getActiveAccount());
        const suggested = RxAccount.isLoggedIn() ? RxAccount.user.nick : (active?.type === "local" ? active.nickname : "");
        const $input = $("[data-rx5-nick-in]");
        if (!$input.val()) $input.val(suggested);
        Rx5.Onboarding.setNickKind("local");
        $("[data-rx5-nick-ideas]").html(RxAccountsUI.nickIdeas().map(nick => `<button type="button" data-rx5-nick-idea="${Rx5.esc(nick)}">${Rx5.esc(nick)}</button>`).join(""));
        Rx5.Onboarding.renderNicks();
        Rx5.Onboarding.checkNick();
        setTimeout(() => $input.trigger("focus"), 650);
    };

    static setNickKind = (kind) => {
        Rx5.Onboarding.nickKind = kind;
        const $seg = $("[data-rx5-nick-seg]");
        $seg.find("button").each(function () { this.classList.toggle("on", this.dataset.kind === kind); });
        $seg.toggleClass("r", kind === "elyby");
        $(".rx5-nickbox, [data-rx5-nick-ideas]").toggle(kind === "local");
        $("[data-rx5-nicks]").toggle(kind === "local" && !Rx5.Onboarding.single);
        $("[data-rx5-nick-hint]").attr("class", "rx5-nhint").text(kind === "elyby" ? Rx5.t("onb.nickElyby") : Rx5.t("onb.nickRule"));
        $("[data-rx5-nick-next]").html(kind === "elyby"
            ? `${Rx5.esc(Rx5.t("onb.nickElybyBtn"))}<span class="material-symbols-outlined">open_in_new</span>`
            : `${Rx5.esc(Rx5.Onboarding.single ? Rx5.t("onb.save") : Rx5.t("onb.next"))}<span class="material-symbols-outlined">chevron_right</span>`);
        if (kind === "local") Rx5.Onboarding.checkNick();
    };

    static checkNick = () => {
        const $input = $("[data-rx5-nick-in]");
        const value = String($input.val() || "").replace(/ /g, "_");
        if ($input.val() !== value) $input.val(value);
        const ok = /^[A-Za-z0-9_]{3,16}$/.test(value);
        $("[data-rx5-nick-hint]").attr("class", `rx5-nhint ${value ? (ok ? "ok" : "bad") : ""}`)
            .text(!value ? Rx5.t("onb.nickRule") : ok ? Rx5.t("onb.nickOk") : Rx5.t("onb.nickBad"));
        $("[data-rx5-nick-face]").attr("src", RxPrivacy.remoteAvatar(`https://minotar.net/helm/${encodeURIComponent(ok ? value : "MHF_Steve")}/86`));
        return ok;
    };

    // Найти или создать локальный аккаунт с таким ником
    static ensureLocal = (nick) => {
        const find = () => Object.values(RxAccountsManager.getAccounts()).find(acc => acc.type === "local" && acc.nickname.toLowerCase() === nick.toLowerCase());
        const existing = find();
        if (existing) return {uuid: existing.uuid, nick: existing.nickname, created: false};
        if (RxAccountsManager.addLocalAccount(nick) === false) return null;
        const account = find();
        return account ? {uuid: account.uuid, nick: account.nickname, created: true} : null;
    };

    static renderNicks = () => {
        const list = Rx5.Onboarding.nicks;
        if (list.length && !list.some(item => item.uuid === Rx5.Onboarding.mainNick)) Rx5.Onboarding.mainNick = list[0].uuid;
        $("[data-rx5-nick-list]").html(list.map(item => {
            const main = item.uuid === Rx5.Onboarding.mainNick;
            return `<div class="rx5-nickchip${main ? " main" : ""}" data-rx5-nick-uuid="${Rx5.esc(item.uuid)}" title="${Rx5.esc(main ? "" : Rx5.t("onb.nickMakeMain"))}">
                <img alt="" src="${Rx5.esc(RxPrivacy.remoteAvatar(`https://minotar.net/helm/${encodeURIComponent(item.nick)}/40`))}"/>
                <b>${Rx5.esc(item.nick)}</b>${main ? `<small>${Rx5.esc(Rx5.t("onb.nickMain"))}</small>` : ""}
                <button type="button" data-rx5-nick-drop aria-label="${Rx5.esc(Rx5.t("onb.nickRemove"))}"><span class="material-symbols-outlined">close</span></button>
            </div>`;
        }).join(""));
        $("[data-rx5-nick-in]").attr("placeholder", list.length ? Rx5.fmt(Rx5.t("onb.nickN"), list.length + 1) : Rx5.t("onb.nickPh"));
        $("[data-rx5-nick-more]").toggle(list.length < 8);
    };

    // «Ещё ник»: сохранить то, что в поле, плашкой и очистить поле под следующий
    static addMoreNick = () => {
        const $input = $("[data-rx5-nick-in]");
        if (!Rx5.Onboarding.checkNick()) {
            $input.removeClass("bad");
            void $input[0].offsetWidth;
            $input.addClass("bad");
            return Rx5.sfx.err();
        }
        const nick = String($input.val());
        if (Rx5.Onboarding.nicks.some(item => item.nick.toLowerCase() === nick.toLowerCase())) {
            $("[data-rx5-nick-hint]").attr("class", "rx5-nhint bad").text(Rx5.t("onb.nickTaken"));
            return Rx5.sfx.err();
        }
        const item = Rx5.Onboarding.ensureLocal(nick);
        if (!item) return Rx5.sfx.err();
        Rx5.Onboarding.nicks.push(item);
        $input.val("");
        Rx5.Onboarding.renderNicks();
        Rx5.Onboarding.checkNick();
        RxAccountsUI.reloadAccountSelect();
        Rx5.sfx.swipe();
        $input.trigger("focus");
    };

    // Убрать плашку; аккаунт удаляем, только если его создали здесь же
    static dropNick = (uuid) => {
        const item = Rx5.Onboarding.nicks.find(entry => entry.uuid === uuid);
        if (!item) return;
        if (item.created) RxAccountsManager.deleteAccount(uuid);
        Rx5.Onboarding.nicks = Rx5.Onboarding.nicks.filter(entry => entry.uuid !== uuid);
        Rx5.Onboarding.renderNicks();
        RxAccountsUI.reloadAccountSelect();
    };

    static saveNick = async () => {
        if (Rx5.Onboarding.nickKind === "elyby") {
            await RxModals.showModal("elybyLogin");
            return;
        }
        const $input = $("[data-rx5-nick-in]");
        // Поле пустое, но ники уже добавлены «Ещё ником» — идём дальше с основным из них
        if (!String($input.val() || "").trim() && Rx5.Onboarding.nicks.length) {
            RxAccountsManager.setActiveAccount(Rx5.Onboarding.mainNick || Rx5.Onboarding.nicks[0].uuid);
            RxAccountsUI.reloadAccountSelect();
            Rx5.renderCards();
            return Rx5.Onboarding.next();
        }
        if (!Rx5.Onboarding.checkNick()) {
            $input.removeClass("bad");
            void $input[0].offsetWidth;
            $input.addClass("bad");
            return Rx5.sfx.err();
        }
        const nick = String($input.val());
        const existing = Object.values(RxAccountsManager.getAccounts()).find(acc => acc.type === "local" && acc.nickname.toLowerCase() === nick.toLowerCase());
        if (!existing && RxAccountsManager.addLocalAccount(nick) === false) return Rx5.sfx.err();
        const account = existing || Object.values(RxAccountsManager.getAccounts()).find(acc => acc.type === "local" && acc.nickname.toLowerCase() === nick.toLowerCase());
        // Основной — выбранная плашка; если плашек нет, то ник из поля
        const main = Rx5.Onboarding.nicks.length ? Rx5.Onboarding.mainNick : account?.uuid;
        if (main) RxAccountsManager.setActiveAccount(main);
        RxAccountsUI.reloadAccountSelect();
        Rx5.renderCards();
        Rx5.Onboarding.next();
    };

    // ---------- оптимизация под ПК ----------
    static renderSpecs = () => {
        const cpus = os.cpus();
        const model = String(cpus[0]?.model || "CPU").replace(/\(R\)|\(TM\)|CPU|Processor|\d+-Core|@.*$/gi, "").replace(/\s+/g, " ").trim();
        const ram = Math.round(os.totalmem() / 1024 ** 3);
        $("[data-rx5-specs]").html([
            ["memory", `${model} · ${Rx5.fmt(Rx5.t("onb.threads"), cpus.length)}`],
            ["memory_alt", `${ram} ${MESSAGES.units?.gb || "ГБ"} ${Rx5.t("onb.ram")}`],
            ["computer", `${os.platform() === "win32" ? "Windows" : os.platform()} · ${os.arch()}`]
        ].map(([icon, text]) => `<span><span class="material-symbols-outlined">${icon}</span>${Rx5.esc(text)}</span>`).join(""));
        $("[data-rx5-optprog]").removeClass("on");
    };

    static optimize = () => {
        const $progress = $("[data-rx5-optprog]").addClass("on");
        const totalMb = RxMemoryAdvisor.totalMb();
        const weak = totalMb <= 6 * 1024 || os.cpus().length <= 2;
        const memory = RxMemoryAdvisor.recommend({totalMb, modded: true, modsCount: 40});
        const steps = [
            Rx5.t("onb.optStep1"),
            Rx5.fmt(Rx5.t("onb.optStep2"), Rx5.gb(memory)),
            Rx5.t("onb.optStep3"),
            weak ? Rx5.t("onb.optStep4weak") : Rx5.t("onb.optStep4")
        ];
        RxConfig.write("autoMemory", true);
        RxConfig.write("selectedJava", "");
        if (weak) {
            RxConfig.write("lowEndMode", true);
            RxOptimizer.setLowEndMode(true);
            Rx5.setAnimLevel("lite");
        }
        let index = 0;
        $("[data-rx5-opt-yes]").prop("disabled", true);
        const timer = setInterval(() => {
            $progress.find("i").css("width", `${(index + 1) / steps.length * 100}%`);
            $progress.find("span").text(steps[index]);
            if (++index === steps.length) {
                clearInterval(timer);
                Rx5.sfx.ok();
                Rx5.renderCards();
                setTimeout(() => {
                    $("[data-rx5-opt-yes]").prop("disabled", false);
                    // Пока шла настройка, шаг могли пропустить — тогда дальше не перелистываем
                    if (Rx5.Onboarding.step === 5 && document.body.classList.contains("rx5-onboarding")) Rx5.Onboarding.next();
                }, 900);
            }
        }, 600);
    };

    static finish = (mode) => {
        const wasSingle = Rx5.Onboarding.single;
        if (!wasSingle) RxConfig.write(Rx5.Onboarding.DONE_KEY, true);
        Rx5.Onboarding.$().removeClass("on");
        document.body.classList.remove("rx5-onboarding");
        setTimeout(() => Rx5.Onboarding.$().find(".rx5-ob").removeClass("on gone"), 900);
        Rx5.renderHome();
        if (wasSingle) return;
        Rx5.sfx.ok();
        if (mode === "tour") setTimeout(() => Rx5.Tour.start(), 1000);
        // Соглашение и перенос из TLauncher — после знакомства, как и раньше на первом запуске
        setTimeout(async () => {
            if (!(await RxEula.ensure())) return;
            RxImportUI.offerFirstRun().catch(error => RxCollector.writeLog(`Import: first-run offer failed [error=${error?.message || error}]`));
        }, mode === "tour" ? 600 : 900);
    };

    static bind = () => {
        $(document).on("click", "[data-ob-next]", function () { Rx5.Onboarding.single ? Rx5.Onboarding.finish(null) : Rx5.Onboarding.go(Number(this.dataset.obNext)); });
        $(document).on("click", "[data-rx5-ob-skipall]", () => Rx5.Onboarding.finish(null));
        $(document).on("submit", "[data-rx5-auth]", (event) => { event.preventDefault(); Rx5.Onboarding.login(); });
        $(document).on("click", "[data-rx5-lang]", function () {
            if (this.classList.contains("on")) return;
            Rx5.sfx.ok();
            if (document.body.classList.contains("rx5-onboarding")) RxConfig.write("onboarding5Resume", "lang");
            RxTranslator.setCurrentLanguage(this.dataset.rx5Lang);
        });
        $(document).on("click", "[data-rx5-lang-open]", () => { Rx5.sfx.swipe(); Rx5.Onboarding.langPhase(true); });
        $(document).on("click", "[data-car-step]", function () { Rx5.Onboarding.carStep(Number(this.dataset.carStep)); });
        $(document).on("click", "[data-car-dot]", function () { Rx5.Onboarding.carStep(0, Number(this.dataset.carDot)); });
        $(document).on("click", "[data-rx5-bgcar] .rx5-car-card.prev", () => Rx5.Onboarding.carStep(-1));
        $(document).on("click", "[data-rx5-bgcar] .rx5-car-card.next", () => Rx5.Onboarding.carStep(1));
        $(document).on("click", "[data-rx5-bgcar] .rx5-car-card.cur", function () { Rx5.Onboarding.carPick(this.dataset.carKey); });
        $(document).on("click", "[data-auth-tab]", function () { Rx5.Onboarding.authMode(this.dataset.authTab); });
        $(document).on("click", "[data-rx5-nick-seg] button", function () { Rx5.Onboarding.setNickKind(this.dataset.kind); });
        $(document).on("input", "[data-rx5-nick-in]", Rx5.Onboarding.checkNick);
        $(document).on("keydown", "[data-rx5-nick-in]", (event) => { if (event.key === "Enter") Rx5.Onboarding.saveNick(); });
        $(document).on("click", "[data-rx5-nick-idea]", function () { $("[data-rx5-nick-in]").val(this.dataset.rx5NickIdea).trigger("focus"); Rx5.Onboarding.checkNick(); });
        $(document).on("click", "[data-rx5-nick-next]", () => Rx5.Onboarding.saveNick());
        $(document).on("click", "[data-rx5-nick-more]", () => Rx5.Onboarding.addMoreNick());
        $(document).on("click", "[data-rx5-nick-drop]", function (event) {
            event.stopPropagation();
            Rx5.Onboarding.dropNick($(this).closest("[data-rx5-nick-uuid]").attr("data-rx5-nick-uuid"));
        });
        $(document).on("click", "[data-rx5-nick-uuid]", function () {
            Rx5.Onboarding.mainNick = this.dataset.rx5NickUuid;
            Rx5.Onboarding.renderNicks();
            Rx5.sfx.swipe();
        });
        $(document).on("click", "[data-rx5-opt-yes]", () => Rx5.Onboarding.optimize());
        $(document).on("click", "[data-rx5-finish]", function () { Rx5.Onboarding.finish(this.dataset.rx5Finish); });
        // Ely.by: окно входа закрылось с новым аккаунтом — шаг выполнен
        document.addEventListener("hideModalEvent", (event) => {
            if (event.detail?.modal !== "elybyLogin" || !document.body.classList.contains("rx5-onboarding") || Rx5.Onboarding.step !== 4) return;
            const active = RxAccountsManager.getAccount(RxAccountsManager.getActiveAccount());
            if (active?.type === "elyby") setTimeout(() => Rx5.Onboarding.next(), 300);
        });
        window.addEventListener("keydown", (event) => {
            if (!document.body.classList.contains("rx5-onboarding")) return;
            if (event.key === "Escape" && Rx5.Onboarding.single && !RxModals.shownOverlays().length) { event.stopPropagation(); Rx5.Onboarding.finish(null); }
            if (event.key === "Enter" && Rx5.Onboarding.step === 0 && !Rx5.Onboarding.single) {
                if (Rx5.Onboarding.$().find('.rx5-ob[data-ob="0"]').hasClass("lang")) Rx5.Onboarding.go(1);
                else Rx5.Onboarding.langPhase(true);
            }
            if (Rx5.Onboarding.step === 2 && (event.key === "ArrowLeft" || event.key === "ArrowRight") && !$(event.target).is("input, textarea")) {
                event.preventDefault();
                Rx5.Onboarding.carStep(event.key === "ArrowLeft" ? -1 : 1);
            }
        }, true);
    };
};

// Тур: подсказки прямо по экрану
Rx5.Tour = class {
    static STEPS = [
        {sel: "[data-rx5-row] .rx5-tw.on .rx5-tile", key: "row"},
        {sel: ".flyout #playButton", key: "play"},
        {sel: ".rx5-nav", key: "nav"},
        {sel: ".account-chip", key: "profile"},
        {sel: '.rx5-ib[data-rx5-act="cc"]', key: "cc"}
    ];
    static index = 0;

    static start = async () => {
        if (RxModals.currentModalName() !== "content") await Rx5.go("content");
        document.body.classList.add("rx5-touring");
        $("[data-rx5-tour]").addClass("on");
        Rx5.Tour.show(0);
    };

    static show = (index) => {
        const steps = Rx5.Tour.STEPS.filter(step => document.querySelector(step.sel)?.getClientRects().length);
        if (index >= steps.length) return Rx5.Tour.stop();
        Rx5.Tour.index = index;
        const step = steps[index];
        const rect = document.querySelector(step.sel).getBoundingClientRect(), pad = 10;
        $("[data-rx5-spot]").css({left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2});
        $("[data-rx5-tip-t]").text(Rx5.t(`tour.${step.key}.t`));
        $("[data-rx5-tip-p]").text(Rx5.t(`tour.${step.key}.p`));
        $("[data-rx5-tip-n]").text(Rx5.fmt(Rx5.t("tour.of"), index + 1, steps.length));
        $("[data-rx5-tip-next]").text(index === steps.length - 1 ? Rx5.t("tour.done") : Rx5.t("onb.next"));
        const below = rect.bottom + 20 + 200 < innerHeight;
        $("[data-rx5-tip]").css({
            top: below ? rect.bottom + 20 : Math.max(20, rect.top - 210),
            left: Math.min(innerWidth - 350, Math.max(20, rect.left + rect.width / 2 - 165))
        });
    };

    static stop = () => {
        $("[data-rx5-tour]").removeClass("on");
        document.body.classList.remove("rx5-touring");
        RxToasts.create(Rx5.t("tour.bye"), "sports_esports");
    };

    static bind = () => {
        $(document).on("click", "[data-rx5-tip-next]", () => { Rx5.sfx.swipe(); Rx5.Tour.show(Rx5.Tour.index + 1); });
        window.addEventListener("keydown", (event) => {
            if (!document.body.classList.contains("rx5-touring")) return;
            if (event.key === "Escape") { event.stopPropagation(); Rx5.Tour.stop(); }
            if (event.key === "Enter" || event.key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); Rx5.Tour.show(Rx5.Tour.index + 1); }
        }, true);
    };
};

// Заставка при запуске: после завершения первого знакомства открываем главную мгновенно (без клика «Далее»),
// заставку «hello» можно вернуть настройкой repeatSplash5
RxUI.wantsSplash = () => RxConfig.read("disableStartupAnimation", false) !== true
    && RxConfig.read("repeatSplash5", false) === true && !Rx5.Onboarding.shouldRun();
RxUI.startLoadScreenAnimation = () => {
    const $screen = $(".loading-screen");
    const done = () => {
        $screen.hide();
        $(".hide-on-loading").removeClass("hide-on-loading");
    };
    if (!RxUI.wantsSplash()) return done();
    $screen.addClass("rx5-splash");
    // Слово пишется и сменяется на другие языки, как на первом экране знакомства; дальше — по «Далее» или Enter
    const word = $screen.find(".rx5-splash-word")[0];
    let index = 0;
    const write = () => {
        word.classList.remove("write", "out");
        void word.offsetWidth;
        word.classList.add("write");
    };
    requestAnimationFrame(write);
    const timer = setInterval(() => {
        word.classList.add("out");
        setTimeout(() => {
            index = (index + 1) % Rx5.Onboarding.HELLO.length;
            word.textContent = Rx5.Onboarding.HELLO[index];
            write();
        }, 700);
    }, 5200);
    setTimeout(() => new Howl({src: "assets/sounds/start.mp3", volume: 0.2}).play(), 250);
    let leaving = false;
    const leave = () => {
        if (leaving) return;
        leaving = true;
        clearInterval(timer);
        window.removeEventListener("keydown", onKey, true);
        $screen.addClass("out");
        setTimeout(done, 650);
    };
    const onKey = (event) => {
        if (event.key !== "Enter" || !$screen.is(":visible")) return;
        event.preventDefault();
        leave();
    };
    $screen.on("click", "[data-rx5-splash-next]", leave);
    window.addEventListener("keydown", onKey, true);
};
