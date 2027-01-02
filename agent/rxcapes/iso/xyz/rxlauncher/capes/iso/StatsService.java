package xyz.rxlauncher.capes.iso;

import java.io.PrintStream;
import java.lang.ref.WeakReference;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Внутриигровой движок точной статистики убийств и смертей.
 * Принимает события напрямую из байткода клиента (DeathScreen, SetHealth, атаки + смерть сущностей,
 * StatsCounter, TranslatableContents death.attack.*, Chat, Title, Subtitle, ActionBar) и пишет
 * защищённые сессионным токеном строки в исходный stdout лаунчера.
 */
final class StatsService {
    private static final long ATTACK_TTL_MS = 8_000L;
    private static final long DEDUP_MS = 2_200L;
    private static final Pattern COLOR_CODES = Pattern.compile("\\u00a7[0-9a-fk-or]|\\u001b\\[[0-9;]*m", Pattern.CASE_INSENSITIVE);
    private static final Pattern COMBAT_HINT = Pattern.compile(
        "(убил|убит|погиб|умер|смерт|убийств|запинал|завалил|зарезал|сраж|поверж|уничтож|приконч|килл|kill|killed|slew|slain|died|dead|eliminated|shot by|blown up|fell |drowned|burned|final)",
        Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE
    );

    private final String prefix;
    private final String selfNick;
    private final PrintStream out;

    private volatile float lastHealth = -1.0f;
    private volatile long healthAt;
    private volatile long saidAt;
    private volatile String mobName = "";
    private final FrameService frames = new FrameService(this::emit, this::healthAge);
    private volatile WeakReference<Object> selfPlayer = new WeakReference<>(null);
    private final Map<Integer, AttackMark> attacked = new ConcurrentHashMap<>();
    private final Map<String, Long> recent = new ConcurrentHashMap<>();
    private final Deque<Long> recentCombatMobKills = new ArrayDeque<>();
    private final Deque<Long> recentStatMobKills = new ArrayDeque<>();
    private final Deque<Long> recentCombatPlayerKills = new ArrayDeque<>();
    private final Deque<Long> recentStatPlayerKills = new ArrayDeque<>();

    // Кэши рефлексии по классам (один раз на тип, в рантайме без аллокаций и сканирования)
    private final Map<Class<?>, Field> healthFieldCache = new ConcurrentHashMap<>();
    private final Map<Class<?>, Method> getStringCache = new ConcurrentHashMap<>();
    private final Map<Class<?>, Field> componentFieldCache = new ConcurrentHashMap<>();
    private final Map<Class<?>, Method> profileGetterCache = new ConcurrentHashMap<>();
    private final Map<Class<?>, Method> entityNameCache = new ConcurrentHashMap<>();
    private static final Field NO_FIELD;
    private static final Method NO_METHOD;

    static {
        try {
            NO_FIELD = StatsService.class.getDeclaredField("prefix");
            NO_METHOD = StatsService.class.getDeclaredMethod("noop");
        } catch (ReflectiveOperationException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    @SuppressWarnings("unused")
    private static void noop() {
    }

    StatsService(String token, String nick, PrintStream rawOut) {
        this.prefix = "[RxStats:" + token + "] ";
        this.selfNick = nick == null ? "" : nick.trim().toLowerCase(Locale.ROOT);
        this.out = rawOut;
    }

    void emitReady() {
        emit("READY");
    }

    void onHooked(String tag, String target) {
        emit("HOOK tag=" + tag + " target=" + sanitizeToken(target));
    }

    /** Сколько миллисекунд назад сервер (или свой мир) присылал здоровье; -1 — ещё ни разу, игрок в меню. */
    private long healthAge() {
        long at = healthAt;
        return at == 0 ? -1 : (System.nanoTime() - at) / 1_000_000L;
    }

    void onEvent(String event, Object payload) {
        if (event == null) return;
        try {
            switch (event) {
                case "frame":
                    frames.onFrame((Class<?>) payload);
                    break;
                case "deathScreen":
                    handleDeathScreen(payload);
                    break;
                case "setHealth":
                    handleSetHealth(payload);
                    break;
                case "attack":
                    if (payload instanceof Object[]) handleAttack((Object[]) payload);
                    break;
                case "entityEvent":
                    if (payload instanceof Object[]) handleEntityEvent((Object[]) payload);
                    break;
                case "statInc":
                    if (payload instanceof Object[]) handleStatInc((Object[]) payload);
                    break;
                case "chat":
                    handleMessage("chat", payload);
                    break;
                case "say":
                    handleSay(payload);
                    break;
                case "overlay":
                case "title":
                case "subtitle":
                    handleMessage(event, payload);
                    break;
                default:
                    break;
            }
        } catch (Throwable ignored) {
            // Любая ошибка в агенте никогда не должна мешать игре
        }
    }

    // ---------- 1. Экран смерти ----------
    private void handleDeathScreen(Object causeComponent) {
        lastHealth = 0.0f;
        emitDeath("screen");
        if (causeComponent != null) {
            String text = cleanText(extractString(causeComponent));
            if (!text.isEmpty()) emit("MSG kind=deathscreen text=" + text);
        }
    }

    // ---------- 2. Пакет SetHealth (мгновенный респавн без DeathScreen) ----------
    private void handleSetHealth(Object packet) {
        if (packet == null) return;
        healthAt = System.nanoTime();
        Field f = healthFieldCache.computeIfAbsent(packet.getClass(), StatsService::findFirstFloatField);
        if (f == NO_FIELD) return;
        try {
            float hp = f.getFloat(packet);
            float prev = this.lastHealth;
            this.lastHealth = hp;
            if (prev > 0.0f && hp <= 0.0f) {
                emitDeath("health");
            }
        } catch (Throwable ignored) {
        }
    }

    // ---------- 3. Атаки игрока и смерть живых сущностей (eventId == 3) ----------
    private void handleAttack(Object[] pair) {
        if (pair.length < 2 || pair[1] == null) return;
        Object player = pair[0];
        Object target = pair[1];
        if (player != null) {
            selfPlayer = new WeakReference<>(player);
            if (target == player) return;
        }
        long now = System.currentTimeMillis();
        if (attacked.size() > 64) pruneAttacked(now);
        String playerName = playerProfileName(target);
        boolean isPlayer = playerName != null && !playerName.isEmpty();
        String label = isPlayer ? playerName : entityDisplayName(target);
        attacked.put(System.identityHashCode(target), new AttackMark(now, isPlayer, label));
    }

    private void handleEntityEvent(Object[] pair) {
        if (pair.length < 2 || !(pair[1] instanceof Byte)) return;
        if (((Byte) pair[1]).byteValue() != 3) return; // 3 = EntityEvent.DEATH
        Object entity = pair[0];
        if (entity == null) return;
        Object self = selfPlayer.get();
        if (self != null && entity == self) {
            emitDeath("entity");
            return;
        }
        String entityPlayerName = playerProfileName(entity);
        if (entityPlayerName != null && !selfNick.isEmpty() && entityPlayerName.equalsIgnoreCase(selfNick)) {
            emitDeath("entity");
            return;
        }
        AttackMark mark = attacked.remove(System.identityHashCode(entity));
        if (mark == null) return;
        long now = System.currentTimeMillis();
        if (now - mark.at > ATTACK_TTL_MS) return;
        String victim = mark.name;
        mobName = mark.isPlayer || mark.name == null ? "" : mark.name;
        if ((victim == null || victim.isEmpty()) && entityPlayerName != null) victim = entityPlayerName;
        emitKill("combat", mark.isPlayer ? "player" : "mob", victim);
        mobName = "";
    }

    // ---------- 4. Ванильный счётчик StatsCounter.increment ----------
    private void handleStatInc(Object[] pair) {
        if (pair.length < 2 || pair[0] == null || !(pair[1] instanceof Integer)) return;
        int delta = (Integer) pair[1];
        if (delta <= 0 || delta > 10) return;
        String statName = String.valueOf(pair[0]).toLowerCase(Locale.ROOT);
        if (statName.contains("time_since_death") || statName.contains("since_death")) return;
        if (statName.contains("player_kills") || statName.contains("playerkills")) {
            for (int i = 0; i < delta; i++) emitKill("stat", "player", "");
        } else if (statName.contains("mob_kills") || statName.contains("mobkills")) {
            for (int i = 0; i < delta; i++) emitKill("stat", "mob", "");
        } else if (statName.contains(".deaths") || statName.contains(":deaths") || statName.contains("stat.deaths")) {
            emitDeath("stat");
        }
    }

    // ---------- 5. Чат, Title, Subtitle, ActionBar + TranslatableContents death.attack.* ----------
    private void handleMessage(String kind, Object raw) {
        if (raw == null) return;
        Object component = unwrapComponent(raw);
        if (component == null) return;

        // Точный разбор ванильных переводов смерти (death.attack.* / death.fell.*) — работает на ЛЮБОМ языке игры
        if ("chat".equals(kind)) {
            if (tryTranslatableDeath(component)) return;
        }

        String text = cleanText(extractString(component));
        if (text.isEmpty()) return;
        // В поток лаунчера отправляем только потенциально боевые сообщения (не засоряем stdout обычным чатом)
        if ("chat".equals(kind) && !COMBAT_HINT.matcher(text).find()) return;
        if (!"chat".equals(kind) && !COMBAT_HINT.matcher(text).find()) return;
        emit("MSG kind=" + kind + " text=" + text);
    }

    /**
     * Что игрок сам отправил в чат. У команды передаётся только имя: после /login и /register идут пароли,
     * после /msg — личная переписка. Пачка строк за один миг — мод вернул историю чата, а не игрок печатает.
     */
    private void handleSay(Object raw) {
        if (!(raw instanceof String)) return;
        long now = System.nanoTime();
        boolean burst = saidAt != 0 && now - saidAt < 200_000_000L;
        saidAt = now;
        if (burst) return;
        String text = cleanText((String) raw);
        if (text.isEmpty()) return;
        if (text.charAt(0) == '/') {
            int space = text.indexOf(' ');
            String name = space < 0 ? text : text.substring(0, space);
            if (name.length() > 1 && name.length() <= 32) emit("SAY cmd=" + name);
            return;
        }
        emit("SAY text=" + shortText(text, 200));
    }

    private static String shortText(String text, int limit) {
        return text.length() > limit ? text.substring(0, limit) : text;
    }

    private boolean tryTranslatableDeath(Object component) {
        try {
            // 1.19+: Component.contents (поле TranslatableContents), 1.13-1.18: сам TranslatableComponent
            Object[] keyAndArgs = inspectTranslatable(component);
            if (keyAndArgs == null) {
                for (Field f : component.getClass().getDeclaredFields()) {
                    if (Modifier.isStatic(f.getModifiers()) || f.getType().isPrimitive()) continue;
                    f.setAccessible(true);
                    Object inner = f.get(component);
                    if (inner == null || inner instanceof String) continue;
                    keyAndArgs = inspectTranslatable(inner);
                    if (keyAndArgs != null) break;
                }
            }
            if (keyAndArgs == null) return false;
            String key = (String) keyAndArgs[0];
            if (!key.startsWith("death.attack.") && !key.startsWith("death.fell.")) return false;
            Object[] args = (Object[]) keyAndArgs[1];
            if (args == null || args.length == 0) return false;
            String victim = cleanText(extractArgText(args[0]));
            String killer = args.length >= 2 ? cleanText(extractArgText(args[1])) : "";
            if (victim.isEmpty()) return false;
            if (!selfNick.isEmpty() && victim.equalsIgnoreCase(selfNick)) {
                emitDeath("death_msg");
                // Отдельной строкой: сама смерть уже могла прийти раньше, из экрана смерти или пакета здоровья
                if (!killer.isEmpty() && !killer.equalsIgnoreCase(selfNick)) {
                    String kind = key.startsWith("death.attack.player") ? "player" : key.startsWith("death.attack.mob") ? "mob" : "any";
                    emit("SLAIN kind=" + kind + " by=" + shortText(killer, 48));
                }
                return true;
            }
            if (!selfNick.isEmpty() && !killer.isEmpty() && killer.equalsIgnoreCase(selfNick) && !victim.equalsIgnoreCase(selfNick)) {
                emitKill("death_msg", "player", victim);
                return true;
            }
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private Object[] inspectTranslatable(Object obj) throws Exception {
        String key = null;
        Object[] args = null;
        for (Class<?> c = obj.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
            for (Field f : c.getDeclaredFields()) {
                if (Modifier.isStatic(f.getModifiers())) continue;
                if (key == null && f.getType() == String.class) {
                    f.setAccessible(true);
                    Object v = f.get(obj);
                    if (v instanceof String && (((String) v).startsWith("death.attack.") || ((String) v).startsWith("death.fell."))) {
                        key = (String) v;
                    }
                } else if (args == null && f.getType() == Object[].class) {
                    f.setAccessible(true);
                    Object v = f.get(obj);
                    if (v instanceof Object[]) args = (Object[]) v;
                }
            }
        }
        return key != null ? new Object[]{key, args} : null;
    }

    private String extractArgText(Object arg) {
        if (arg == null) return "";
        if (arg instanceof String) return (String) arg;
        String s = extractString(arg);
        return s.isEmpty() ? String.valueOf(arg) : s;
    }

    // ---------- отправка и дедупликация ----------
    private void emitDeath(String source) {
        if (isDup("death", DEDUP_MS)) return;
        emit("DEATH source=" + source);
    }

    private synchronized void emitKill(String source, String kind, String victim) {
        long now = System.currentTimeMillis();
        String cleanVictim = sanitizeToken(victim);
        if ("mob".equals(kind)) {
            if ("stat".equals(source)) {
                if (consumeRecent(recentCombatMobKills, now, 1_800L)) return;
                recentStatMobKills.addLast(now);
            } else {
                if (consumeRecent(recentStatMobKills, now, 1_800L)) return;
                recentCombatMobKills.addLast(now);
            }
            emit("KILL source=" + source + " kind=mob" + (cleanVictim.isEmpty() ? "" : " victim=" + cleanVictim)
                + (mobName.isEmpty() ? "" : " name=" + shortText(mobName, 48)));
            return;
        }
        if ("stat".equals(source)) {
            if (consumeRecent(recentCombatPlayerKills, now, DEDUP_MS)) return;
            recentStatPlayerKills.addLast(now);
            emit("KILL source=stat kind=" + kind);
            return;
        }
        if (!cleanVictim.isEmpty() && isDup("kill:player:" + cleanVictim.toLowerCase(Locale.ROOT), DEDUP_MS)) return;
        if (consumeRecent(recentStatPlayerKills, now, DEDUP_MS)) return;
        recentCombatPlayerKills.addLast(now);
        emit("KILL source=" + source + " kind=" + kind + (cleanVictim.isEmpty() ? "" : " victim=" + cleanVictim));
    }

    private static boolean consumeRecent(Deque<Long> queue, long now, long windowMs) {
        while (!queue.isEmpty() && now - queue.peekFirst() > windowMs) {
            queue.pollFirst();
        }
        if (queue.isEmpty()) return false;
        queue.pollFirst();
        return true;
    }

    private boolean isDup(String key, long windowMs) {
        long now = System.currentTimeMillis();
        Long prev = recent.put(key, now);
        if (recent.size() > 128) {
            for (Iterator<Map.Entry<String, Long>> it = recent.entrySet().iterator(); it.hasNext(); ) {
                if (now - it.next().getValue() > 10_000L) it.remove();
            }
        }
        return prev != null && now - prev < windowMs;
    }

    private void emit(String line) {
        synchronized (out) {
            out.println(prefix + line);
            out.flush();
        }
    }

    // ---------- рефлексия (кэшированная) ----------
    private Object unwrapComponent(Object obj) {
        if (obj instanceof String) return obj;
        if (findGetString(obj.getClass()) != NO_METHOD) return obj;
        Field f = componentFieldCache.computeIfAbsent(obj.getClass(), StatsService::findComponentField);
        if (f == NO_FIELD) return null;
        try {
            return f.get(obj);
        } catch (Throwable ignored) {
            return null;
        }
    }

    private String extractString(Object obj) {
        if (obj == null) return "";
        if (obj instanceof String) return (String) obj;
        Method m = findGetString(obj.getClass());
        if (m == NO_METHOD) return "";
        try {
            Object v = m.invoke(obj);
            return v instanceof String ? (String) v : "";
        } catch (Throwable ignored) {
            return "";
        }
    }

    private Method findGetString(Class<?> cls) {
        return getStringCache.computeIfAbsent(cls, type -> {
            try {
                Method m = type.getMethod("getString");
                if (m.getParameterCount() == 0 && m.getReturnType() == String.class) {
                    m.setAccessible(true);
                    return m;
                }
            } catch (NoSuchMethodException ignored) {
            }
            return NO_METHOD;
        });
    }

    private String playerProfileName(Object entity) {
        if (entity == null) return null;
        Method getter = profileGetterCache.computeIfAbsent(entity.getClass(), StatsService::findProfileGetter);
        if (getter == NO_METHOD) return null;
        try {
            Object profile = getter.invoke(entity);
            if (profile == null) return null;
            Object name;
            try {
                name = profile.getClass().getMethod("getName").invoke(profile);
            } catch (NoSuchMethodException record) {
                name = profile.getClass().getMethod("name").invoke(profile);
            }
            return name instanceof String ? (String) name : null;
        } catch (Throwable ignored) {
            return null;
        }
    }

    private String entityDisplayName(Object entity) {
        if (entity == null) return "";
        Method m = entityNameCache.computeIfAbsent(entity.getClass(), type -> {
            try {
                Method getName = type.getMethod("getName");
                if (getName.getParameterCount() == 0) {
                    getName.setAccessible(true);
                    return getName;
                }
            } catch (NoSuchMethodException ignored) {
            }
            return NO_METHOD;
        });
        if (m != NO_METHOD) {
            try {
                return cleanText(extractString(m.invoke(entity)));
            } catch (Throwable ignored) {
            }
        }
        return "";
    }

    private static Field findFirstFloatField(Class<?> type) {
        for (Class<?> c = type; c != null && c != Object.class; c = c.getSuperclass()) {
            for (Field f : c.getDeclaredFields()) {
                if (!Modifier.isStatic(f.getModifiers()) && f.getType() == float.class) {
                    f.setAccessible(true);
                    return f;
                }
            }
        }
        return NO_FIELD;
    }

    private static Field findComponentField(Class<?> type) {
        for (Class<?> c = type; c != null && c != Object.class; c = c.getSuperclass()) {
            for (Field f : c.getDeclaredFields()) {
                if (Modifier.isStatic(f.getModifiers()) || f.getType().isPrimitive() || f.getType() == String.class) continue;
                try {
                    Method m = f.getType().getMethod("getString");
                    if (m.getParameterCount() == 0 && m.getReturnType() == String.class) {
                        f.setAccessible(true);
                        return f;
                    }
                } catch (NoSuchMethodException ignored) {
                }
            }
        }
        return NO_FIELD;
    }

    private static Method findProfileGetter(Class<?> type) {
        for (Class<?> c = type; c != null && c != Object.class; c = c.getSuperclass()) {
            for (Method m : c.getDeclaredMethods()) {
                if (m.getParameterCount() == 0 && !Modifier.isStatic(m.getModifiers())
                        && "com.mojang.authlib.GameProfile".equals(m.getReturnType().getName())) {
                    m.setAccessible(true);
                    return m;
                }
            }
        }
        return NO_METHOD;
    }

    private void pruneAttacked(long now) {
        for (Iterator<Map.Entry<Integer, AttackMark>> it = attacked.entrySet().iterator(); it.hasNext(); ) {
            if (now - it.next().getValue().at > ATTACK_TTL_MS) it.remove();
        }
    }

    private static String cleanText(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        String cleaned = COLOR_CODES.matcher(raw).replaceAll("")
            .replace('\r', ' ')
            .replace('\n', ' ')
            .replaceAll("\\s+", " ")
            .trim();
        return cleaned.length() > 260 ? cleaned.substring(0, 260) : cleaned;
    }

    private static String sanitizeToken(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        String clean = cleanText(raw).replaceAll("[^A-Za-z0-9_.:/-]", "");
        return clean.length() > 64 ? clean.substring(0, 64) : clean;
    }

    private static final class AttackMark {
        final long at;
        final boolean isPlayer;
        final String name;

        AttackMark(long at, boolean isPlayer, String name) {
            this.at = at;
            this.isPlayer = isPlayer;
            this.name = name;
        }
    }
}
