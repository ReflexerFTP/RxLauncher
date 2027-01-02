// Итоги года: что игрок говорил в чате, какие команды вводил, кого убивал и кто убивал его.
// Время, серверы, версии и сборки берутся из RxPlayStats, здесь — только то, чего там нет.
// Всё лежит в USERDATA_PATH/year-stats.json и никуда не отправляется: ни на сайт, ни в облачную копию.
// Сами сообщения не хранятся, только счётчики слов; у команд — только имя, без того, что после него.
class RxYear {
    static FIRST_YEAR = 2027;       // первые итоги выходят 12 декабря 2027
    static OPEN_MONTH = 11;         // декабрь (с нуля)
    static OPEN_DAY = 12;
    static MAX_WORDS = 3000;
    static MAX_NAMES = 600;
    static MIN_REPEATS = 3;         // слово, сказанное раз-другой, — не любимое
    static SAVE_DELAY = 4000;
    static LOG_BYTES = 6 * 1024 * 1024;

    // Команды входа: самые частые на серверах, но любимой такую не назовёшь
    static AUTH = new Set(["l", "login", "log", "reg", "register", "changepassword", "changepass", "cp", "premium", "unregister", "2fa", "captcha"]);
    static SECRET = /парол|haslo|hasło|passw|\bpass\b|\blogin\b|логин/iu;
    static STOP = new Set((
        "а б в и к о с у я бы во вы да до ее ей ею же за из им их ко ли мы на не ни но ну об он от по со та те то ту ты уж эй это этот эта эти этого этой " +
        "без был была были было быть вам вас ваш весь все всё всех всем вот где для его если есть еще или как кто куда мне мой моя мое мои меня мной над нам нас наш него нее нет них нибудь " +
        "она они оно под при про раз сам себе себя так там тебе тебя тебе твой твоя тем того тоже той только том тот тут уже хоть чего чем что чтоб чтобы чо шо где когда потом просто тогда " +
        "можно надо нужно буду будет будешь будем очень какой какая какие через после перед между ваще вообще типа короче сейчас щас " +
        "the an and are as at be but by can did do does for from get go had has have he her him his how if in is it its just like me my no not of on or our out she so than that their them then " +
        "there they this to too up us was we were what when where which who why will with would you your yes im ill dont cant a i u r " +
        "na nie to jest że ze się sie jak co ale czy tak już juz dla po do od za jestem ja ty on ona my wy oni mnie mi ci cię cie ten ta te tam tu w z o i"
    ).split(" "));

    static data = null;
    static saveTimer = null;
    static recentSlain = new Map();

    static file = () => path.join(USERDATA_PATH, "year-stats.json");
    static enabled = () => RxConfig.read("yearStats", true) !== false;
    static yearOf = (timestamp = Date.now()) => new Date(timestamp).getFullYear();

    // ---------- хранилище ----------
    static counters = (value, limit) => {
        const result = Object.create(null);
        const source = value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];
        for (const [key, raw] of source.slice(0, limit * 2)) {
            const count = Math.floor(Number(raw));
            if (key && key.length <= 64 && count > 0 && Number.isSafeInteger(count)) result[key] = count;
        }
        return result;
    };

    static names = (value) => {
        const result = Object.create(null);
        const source = value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];
        for (const [key, raw] of source.slice(0, RxYear.MAX_NAMES * 2)) {
            const count = Math.floor(Number(raw?.n));
            const name = RxYear.cleanName(raw?.name);
            if (name && count > 0) result[key.slice(0, 64)] = {name, n: count, player: raw.player === true};
        }
        return result;
    };

    static streak = (value) => ({
        now: Math.max(0, Math.floor(Number(value?.now)) || 0),
        best: Math.max(0, Math.floor(Number(value?.best)) || 0),
        at: Math.max(0, Number(value?.at) || 0)
    });

    static bucketFrom = (raw = {}) => ({
        words: RxYear.counters(raw.words, RxYear.MAX_WORDS),
        commands: RxYear.counters(raw.commands, RxYear.MAX_NAMES),
        messages: Math.max(0, Math.floor(Number(raw.messages)) || 0),
        prey: RxYear.names(raw.prey),
        killers: RxYear.names(raw.killers),
        wins: RxYear.streak(raw.wins),       // убийства подряд без смерти
        duels: RxYear.streak(raw.duels),     // то же, но только игроки
        losses: RxYear.streak(raw.losses)    // смерти подряд без единого убийства
    });

    static load = () => {
        if (RxYear.data) return RxYear.data;
        let raw = null;
        try {
            raw = JSON.parse(fs.readFileSync(RxYear.file(), "utf8"));
        } catch (_) {}
        const fresh = !raw || typeof raw !== "object";
        const data = {v: 1, since: Number(raw?.since) || Date.now(), logsRead: raw?.logsRead === true, years: Object.create(null), from: Object.create(null), packs: Object.create(null)};
        for (const [year, bucket] of Object.entries(raw?.years || {})) if (/^20\d\d$/.test(year)) data.years[year] = RxYear.bucketFrom(bucket || {});
        for (const [year, at] of Object.entries(raw?.from || {})) if (/^20\d\d$/.test(year) && Number(at) > 0) data.from[year] = Number(at);
        for (const [id, pack] of Object.entries(raw?.packs || {}).slice(0, 400)) {
            if (pack && typeof pack === "object") data.packs[id] = {name: String(pack.name || "").slice(0, 80), version: String(pack.version || "").slice(0, 24), type: String(pack.type || "").slice(0, 16)};
        }
        RxYear.data = data;
        if (fresh) RxYear.saveSoon();
        return data;
    };

    static bucket = (timestamp = Date.now()) => {
        const years = RxYear.load().years, year = String(RxYear.yearOf(timestamp));
        return years[year] || (years[year] = RxYear.bucketFrom());
    };

    // Редкие слова уходят первыми: файл не растёт, а любимое слово от этого не меняется
    static trim = (map, limit, count = value => value) => {
        const keys = Object.keys(map);
        if (keys.length <= limit * 1.25) return;
        keys.sort((a, b) => count(map[b]) - count(map[a])).slice(limit).forEach(key => { delete map[key]; });
    };

    static saveSoon = () => {
        if (RxYear.saveTimer) return;
        RxYear.saveTimer = setTimeout(RxYear.save, RxYear.SAVE_DELAY);
    };

    static save = () => {
        clearTimeout(RxYear.saveTimer);
        RxYear.saveTimer = null;
        if (!RxYear.data) return false;
        for (const bucket of Object.values(RxYear.data.years)) {
            RxYear.trim(bucket.words, RxYear.MAX_WORDS);
            RxYear.trim(bucket.commands, RxYear.MAX_NAMES);
            RxYear.trim(bucket.prey, RxYear.MAX_NAMES, item => item.n);
            RxYear.trim(bucket.killers, RxYear.MAX_NAMES, item => item.n);
        }
        const temp = `${RxYear.file()}.tmp`;
        try {
            fs.writeFileSync(temp, JSON.stringify(RxYear.data));
            fs.renameSync(temp, RxYear.file());
            return true;
        } catch (error) {
            RxCollector.writeLog(`Year: Save failed [error=${error?.message || error}]`);
            return false;
        }
    };

    // ---------- что пишет игрок ----------
    static laugh = (word) => {
        if (word.length >= 3 && /^[ахэы]+$/u.test(word) && word.includes("х") && /[аэы]/u.test(word)) return "ахах";
        if (word.length >= 4 && /^[ha]+$/.test(word) && /h.*h/.test(word)) return "haha";
        return word;
    };

    static wordsOf = (text, nickname = "") => {
        const clean = String(text || "").normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/§./g, "");
        if (!clean || RxYear.SECRET.test(clean)) return [];
        const nick = String(nickname).toLocaleLowerCase("ru-RU");
        const result = [];
        for (const part of clean.split(/[\s,;!?()«»"…]+/u)) {
            const word = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
            // Ники, ссылки, координаты и похожее на пароль содержат не только буквы
            if (word.length < 2 || word.length > 20 || word === nick || !/^\p{L}[\p{L}'’-]*$/u.test(word)) continue;
            const plain = RxYear.laugh(word.replace(/(\p{L})\1{2,}/gu, "$1"));
            if (plain.length >= 2 && !RxYear.STOP.has(plain)) result.push(plain);
        }
        return result;
    };

    static say = ({text = "", command = ""} = {}, timestamp = Date.now(), nickname = "", bucket = null) => {
        if (!RxYear.enabled()) return false;
        const target = bucket || RxYear.bucket(timestamp);
        if (command) {
            const name = String(command).replace(/^\/+/, "").toLocaleLowerCase("en-US");
            if (!/^[\p{L}\p{N}_:.+-]{1,31}$/u.test(name) || RxYear.AUTH.has(name.split(":").pop())) return false;
            target.commands[name] = (target.commands[name] || 0) + 1;
        } else {
            const words = RxYear.wordsOf(text, nickname);
            if (!words.length && !String(text).trim()) return false;
            target.messages++;
            words.forEach(word => { target.words[word] = (target.words[word] || 0) + 1; });
        }
        RxYear.saveSoon();
        return true;
    };

    static escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    // Своё сообщение в логе: «<Ник> текст», «[Клан] Ник » текст». Чужой ник перед разделителем — не своё
    static ownChat = (message, nickname) => {
        if (!nickname) return "";
        const match = String(message).match(new RegExp(`^(?:[^>:»›→➤]{0,40}[^\\p{L}\\p{N}_>:»›→➤])?${RxYear.escapeRegExp(nickname)}(?:[^\\p{L}\\p{N}_>:»›→➤][^>:»›→➤]{0,20})?[>:»›→➤]+\\s*(\\S.*)$`, "iu"));
        return match ? match[1].slice(0, 200) : "";
    };

    // ---------- бои ----------
    static cleanName = (name) => String(name || "").replace(/§./g, "").replace(/[^\p{L}\p{N}_ .'’-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 48);

    static count = (map, name, player) => {
        const clean = RxYear.cleanName(name);
        if (!clean || !/\p{L}/u.test(clean)) return false;
        const key = clean.toLocaleLowerCase("ru-RU");
        const item = map[key] || (map[key] = {name: clean, n: 0, player: false});
        item.n++;
        if (player) item.player = true;
        return true;
    };

    static grow = (streak, timestamp) => {
        streak.now++;
        if (streak.now > streak.best) Object.assign(streak, {best: streak.now, at: timestamp});
    };

    static kill = ({name = "", player = false} = {}, timestamp = Date.now()) => {
        if (!RxYear.enabled()) return;
        const bucket = RxYear.bucket(timestamp);
        RxYear.count(bucket.prey, name, player);
        RxYear.grow(bucket.wins, timestamp);
        if (player) RxYear.grow(bucket.duels, timestamp);
        bucket.losses.now = 0;
        RxYear.saveSoon();
    };

    static death = (timestamp = Date.now()) => {
        if (!RxYear.enabled()) return;
        const bucket = RxYear.bucket(timestamp);
        RxYear.grow(bucket.losses, timestamp);
        bucket.wins.now = 0;
        bucket.duels.now = 0;
        RxYear.saveSoon();
    };

    // Об одной смерти сервер пишет несколько раз, а сама игра — ещё раз
    static slain = (name, player, timestamp = Date.now()) => {
        if (!RxYear.enabled()) return;
        const key = RxYear.cleanName(name).toLocaleLowerCase("ru-RU");
        if (!key || timestamp - (RxYear.recentSlain.get(key) || 0) < 2500) return;
        RxYear.recentSlain.clear();
        RxYear.recentSlain.set(key, timestamp);
        if (RxYear.count(RxYear.bucket(timestamp).killers, name, player)) RxYear.saveSoon();
    };

    // Сборку могут удалить до конца года: имя и версия запоминаются при запуске
    static launch = (versionId) => {
        if (!RxYear.enabled() || !String(versionId).startsWith("pack-")) return;
        const id = String(versionId).slice(5), known = RxYear.packInfo(id);
        if (!known?.name) return;
        RxYear.load().packs[id] = known;
        RxYear.saveSoon();
    };

    static packInfo = (id) => {
        try {
            const manifest = typeof RxPacks !== "undefined" && RxPacks.getPackInfo(id);
            if (manifest) return {name: manifest.displayName || id, version: manifest.baseVersion?.number || "", type: manifest.baseVersion?.type || ""};
        } catch (_) {}
        return RxYear.load().packs[id] || null;
    };

    // ---------- прошлые запуски ----------
    // До этой версии слова не считались. То, что осталось в логах игры, разбирается один раз, при первом открытии итогов
    static readLogs = async () => {
        const data = RxYear.load();
        if (data.logsRead || !RxYear.enabled() || typeof RxGameLogs === "undefined") return false;
        data.logsRead = true;
        for (const log of RxGameLogs.readIndex().slice(0, 60)) {
            const startedAt = Number(log.startedAt) || 0;
            if (!startedAt || startedAt >= data.since || !log.nickname || startedAt < (data.from[RxYear.yearOf(startedAt)] || 0)) continue;
            let handle = null;
            try {
                handle = await fs.promises.readFile(RxGameLogs.fileOf(log.id), "utf8");
            } catch (_) { continue; }
            if (handle.length > RxYear.LOG_BYTES) handle = handle.slice(-RxYear.LOG_BYTES);
            RxYear.readLog(handle, log.nickname, startedAt);
            await new Promise(resolve => setTimeout(resolve));
        }
        RxYear.save();
        return true;
    };

    static readLog = (text, nickname, startedAt) => {
        const bucket = RxYear.bucket(startedAt), nick = nickname.toLocaleLowerCase("en-US");
        for (const line of text.split(/\r?\n/)) {
            const at = line.indexOf("[CHAT]");
            if (at < 0) continue;
            const message = RxPlayStats.normalizeChatText(line.slice(at + 6));
            const own = RxYear.ownChat(message, nickname);
            if (own) { RxYear.say({text: own}, startedAt, nickname, bucket); continue; }
            for (const [pattern, killerGroup, victimGroup] of RxPlayStats.COMBAT_PATTERNS) {
                const match = message.match(pattern);
                if (!match) continue;
                const killer = match[killerGroup].toLocaleLowerCase("en-US"), victim = match[victimGroup].toLocaleLowerCase("en-US");
                if (killer === nick && victim !== nick) RxYear.count(bucket.prey, match[victimGroup], true);
                else if (victim === nick && killer !== nick) RxYear.count(bucket.killers, match[killerGroup], true);
                break;
            }
        }
    };

    // ---------- когда показывать ----------
    // С 12 декабря — итоги этого года, в январе — ещё и прошлого. Из настроек открываются всегда
    static season = (now = Date.now()) => {
        const date = new Date(now), month = date.getMonth();
        const year = month === RxYear.OPEN_MONTH && date.getDate() >= RxYear.OPEN_DAY ? date.getFullYear() : month === 0 ? date.getFullYear() - 1 : 0;
        return year >= RxYear.FIRST_YEAR ? year : 0;
    };

    static sessions = () => {
        const stats = RxPlayStats.getAllStats();
        return [...(stats.sessions || []), ...(RxPlayStats.currentSession ? [RxPlayStats.currentSession] : [])];
    };

    static sessionSeconds = (session, prefix) => Object.entries(session.dailySeconds || {})
        .reduce((sum, [day, seconds]) => day.startsWith(prefix) ? sum + seconds : sum, 0);

    static sessionsOf = (year) => {
        const from = RxYear.load().from[year] || 0, prefix = `${year}-`;
        return RxYear.sessions().filter(session => session.startedAt >= from && RxYear.sessionSeconds(session, prefix) > 0);
    };

    static years = (now = Date.now()) => {
        const found = new Set([RxYear.yearOf(now)]);
        for (const session of RxYear.sessions()) {
            for (const day of Object.keys(session.dailySeconds || {})) found.add(Number(day.slice(0, 4)));
        }
        return [...found].filter(year => year === RxYear.yearOf(now) || RxYear.sessionsOf(year).length).sort((a, b) => b - a);
    };

    // В начале января этот год ещё пустой — открывается прошлый
    static defaultYear = (now = Date.now()) => {
        const season = RxYear.season(now), years = RxYear.years(now);
        if (season && years.includes(season)) return season;
        const seconds = year => RxYear.sessionsOf(year).reduce((sum, session) => sum + RxYear.sessionSeconds(session, `${year}-`), 0);
        return years.find(year => seconds(year) >= 3600) || years[0];
    };

    // ---------- подсчёт ----------
    static top = (map, {min = 1, limit = 8} = {}) => Object.entries(map)
        .map(([key, value]) => typeof value === "number" ? {name: key, n: value} : {...value})
        .filter(item => item.n >= min)
        .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
        .slice(0, limit);

    static nextDay = (day) => {
        const [year, month, date] = day.split("-").map(Number);
        return RxPlayStats.dayKey(new Date(year, month - 1, date + 1, 12).getTime());
    };

    static longestRun = (days) => {
        const best = {n: 0, from: "", to: ""};
        let run = 0, start = "", previous = "";
        for (const day of Object.keys(days).sort()) {
            if (previous && RxYear.nextDay(previous) === day) run++;
            else { run = 1; start = day; }
            if (run > best.n) Object.assign(best, {n: run, from: start, to: day});
            previous = day;
        }
        return best;
    };

    static summary = (year) => {
        const prefix = `${year}-`, bucket = RxYear.load().years[year] || RxYear.bucketFrom();
        const days = Object.create(null), servers = Object.create(null), versions = Object.create(null), packs = Object.create(null);
        const hours = new Array(24).fill(0);
        const result = {year, seconds: 0, sessions: 0, kills: 0, deaths: 0, worldSeconds: 0, serverSeconds: 0, longest: {seconds: 0, at: 0}, best: 0};
        const add = (map, key, seconds) => { if (key && seconds > 0) map[key] = (map[key] || 0) + seconds; };

        for (const session of RxYear.sessionsOf(year)) {
            const seconds = RxYear.sessionSeconds(session, prefix);
            result.seconds += seconds;
            result.sessions++;
            if (seconds > result.longest.seconds) result.longest = {seconds, at: session.startedAt};
            for (const [day, value] of Object.entries(session.dailySeconds)) if (day.startsWith(prefix)) add(days, day, value);
            for (const [day, combat] of Object.entries(session.dailyCombat || {})) {
                if (!day.startsWith(prefix)) continue;
                result.kills += combat.kills || 0;
                result.deaths += combat.deaths || 0;
                result.best = Math.max(result.best, combat.bestKillStreak || 0);
            }
            for (const [day, context] of Object.entries(session.dailyContexts || {})) {
                if (!day.startsWith(prefix)) continue;
                for (const [name, value] of Object.entries(context.servers || {})) {
                    result.serverSeconds += value;
                    // Мир друга открывается через адрес на своём же компьютере
                    if (!/^(?:localhost|127\.|\[?::1)/i.test(name)) add(servers, name, value);
                }
                for (const value of Object.values(context.worlds || {})) result.worldSeconds += value;
            }
            // По часам: от начала запуска подряд, столько, сколько сыграно
            for (let left = seconds, cursor = session.startedAt; left > 0;) {
                const step = Math.min(left, 3600 - Math.floor(cursor / 1000) % 3600);
                hours[new Date(cursor).getHours()] += step;
                left -= step;
                cursor += step * 1000;
            }
            const id = String(session.versionId || "");
            if (id.startsWith("pack-")) {
                add(packs, id.slice(5), seconds);
                add(versions, RxYear.packInfo(id.slice(5))?.version, seconds);
            } else if (/^[a-z]+-./i.test(id)) {
                add(versions, id.slice(id.indexOf("-") + 1), seconds);
            }
        }

        const dayList = Object.entries(days).sort((a, b) => b[1] - a[1]);
        const wins = Math.max(bucket.wins.best, result.best);
        Object.assign(result, {
            days, hours, messages: bucket.messages,
            activeDays: dayList.length,
            topDay: dayList.length ? {day: dayList[0][0], seconds: dayList[0][1]} : null,
            run: RxYear.longestRun(days),
            servers: RxYear.top(servers), versions: RxYear.top(versions),
            packs: RxYear.top(packs).map(item => ({...item, id: item.name, name: RxYear.packInfo(item.name)?.name || item.name.replace(/_/g, " ")})),
            words: RxYear.top(bucket.words, {min: RxYear.MIN_REPEATS, limit: 14}),
            commands: RxYear.top(bucket.commands, {min: 2, limit: 6}),
            commandCount: Object.values(bucket.commands).reduce((sum, n) => sum + n, 0),
            prey: RxYear.top(bucket.prey, {min: 2, limit: 5}),
            killers: RxYear.top(bucket.killers, {min: 2, limit: 5}),
            wins: bucket.duels.best >= 2 ? {n: bucket.duels.best, player: true} : {n: wins, player: false},
            losses: bucket.losses.best,
            serverCount: Object.keys(servers).length, packCount: Object.keys(packs).length
        });
        result.part = RxYear.dayPart(hours);
        result.persona = RxYear.persona(result);
        return result;
    };

    // Любимое время суток — шесть часов подряд, на которые пришлось больше всего игры
    static dayPart = (hours) => {
        const total = hours.reduce((sum, value) => sum + value, 0);
        if (!total) return null;
        const parts = {night: [23, 5], morning: [5, 11], day: [11, 17], evening: [17, 23]};
        const share = ([from, to]) => {
            let sum = 0;
            for (let hour = from; hour !== to; hour = (hour + 1) % 24) sum += hours[hour];
            return sum / total;
        };
        const [name, value] = Object.entries(parts).map(([key, range]) => [key, share(range)]).sort((a, b) => b[1] - a[1])[0];
        return {name, share: value, hour: hours.indexOf(Math.max(...hours))};
    };

    // Кто ты как игрок: у каждой роли свой порог, побеждает та, где он перекрыт сильнее
    static persona = (sum) => {
        const hours = Math.max(sum.seconds / 3600, .1);
        if (hours < 5) return "newcomer";
        const top = sum.servers[0]?.n || 0;
        const scores = {
            fighter: sum.kills >= 30 ? sum.kills / hours / 6 : 0,
            talker: sum.messages >= 100 ? sum.messages / hours / 15 : 0,
            owl: sum.part?.name === "night" ? sum.part.share / .4 : 0,
            early: sum.part?.name === "morning" ? sum.part.share / .4 : 0,
            marathon: sum.longest.seconds / 3600 / 6,
            explorer: sum.serverCount / 8,
            collector: sum.packCount / 6,
            loyal: top >= 15 * 3600 ? top / sum.seconds / .7 : 0,
            builder: sum.worldSeconds >= 10 * 3600 ? sum.worldSeconds / sum.seconds / .65 : 0
        };
        const [name, score] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
        return score >= 1 ? name : "survivor";
    };

    // ---------- удаление ----------
    // Общая статистика и достижения остаются: стираются слова, команды и имена, а сам год считается заново с этой минуты
    static remove = (year, now = Date.now()) => {
        const data = RxYear.load();
        delete data.years[year];
        data.from[year] = now;
        return RxYear.save();
    };

    // ---------- вход ----------
    static open = (year = 0) => RxYearUI.open(Number(year) || RxYear.defaultYear());

    static syncEntry = (now = Date.now()) => {
        const year = RxYear.season(now);
        $("[data-year-entry]").prop("hidden", !year);
        if (year) $("[data-year-entry-sub]").text(MESSAGES.year.ready.replace("{0}", year));
    };

    // Один раз за сезон — уведомление, что итоги готовы
    static announce = (now = Date.now()) => {
        const year = RxYear.season(now);
        if (!year || RxConfig.read("yearSeen", 0) === year) return false;
        if (RxYear.summary(year).seconds < 3600) return false;
        RxConfig.write("yearSeen", year);
        RxToasts.create(MESSAGES.year.toast.replace("{0}", year), "auto_awesome", MESSAGES.year.toastText,
            {duration: 15000, onClick: () => RxYear.open(year), action: {label: MESSAGES.year.show, onClick: () => RxYear.open(year)}});
        return true;
    };
}
