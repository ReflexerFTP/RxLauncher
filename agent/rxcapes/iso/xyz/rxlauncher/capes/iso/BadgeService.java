package xyz.rxlauncher.capes.iso;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Executable;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Значок Rx в табе у тех, кто сейчас играет с RxLauncher.
 * Игра раз в минуту сообщает API свой ник, ники из таба проверяются пачкой в фоне.
 * В потоке отрисовки — только кэш; любая ошибка оставляет таб как есть.
 */
final class BadgeService {
    static final String BADGE = "§c§lRx§r ";
    private static final Pattern NICK = Pattern.compile("[A-Za-z0-9_]{1,16}");
    private static final Pattern RX_LIST = Pattern.compile("\"rx\"\\s*:\\s*\\[([^\\]]*)\\]");
    private static final Pattern QUOTED = Pattern.compile("\"([A-Za-z0-9_]{1,16})\"");
    private static final String PROBE = "RxBadgeProbe";
    private static final long FOUND_MS = 90_000L;
    private static final long MISSING_MS = 60_000L;
    private static final long ERROR_MS = 30_000L;
    private static final long HELLO_MS = 60_000L;
    private static final int BATCH = 100;

    private final String base;
    private final String self;
    private final Map<String, Entry> cache = new ConcurrentHashMap<>();
    private final Set<String> wanted = ConcurrentHashMap.newKeySet();
    private final Map<Class<?>, Method> profileGetters = new ConcurrentHashMap<>();
    private final Map<Class<?>, Kit> kits = new ConcurrentHashMap<>();
    private volatile long lastError;

    /** nick — свой ник: его видно сразу, и он отмечается в API, пока игра запущена. */
    BadgeService(String base, String nick) {
        this.base = base;
        this.self = nick != null && NICK.matcher(nick).matches() ? nick.toLowerCase(Locale.ROOT) : null;
    }

    void start() {
        Thread worker = new Thread(this::run, "RxCapes badges");
        worker.setDaemon(true);
        worker.start();
        if (self != null) {
            Runtime.getRuntime().addShutdownHook(new Thread(() -> post("/api/badges/bye", "{\"nick\":\"" + self + "\"}", 1500), "RxCapes badges bye"));
        }
    }

    // ---------- хук таба ----------

    /** Результат метода «ник для таба»: строка (1.8–1.12) или текстовый компонент (1.13+). */
    Object tab(Object result, Object info) {
        if (result == null || info == null) return result;
        try {
            String name = nameOf(info);
            if (name == null || !isRx(name)) return result;
            if (result instanceof String) return BADGE + result;
            Kit kit = kits.computeIfAbsent(result.getClass(), Kit::discover);
            return kit.ready() ? kit.prefix(BADGE, result) : result;
        } catch (Throwable error) {
            report(error);
            return result;
        }
    }

    boolean isRx(String name) {
        String key = name.toLowerCase(Locale.ROOT);
        if (key.equals(self)) return true;
        Entry entry = cache.get(key);
        if ((entry == null || entry.expires < System.currentTimeMillis()) && wanted.size() < 1000) wanted.add(key);
        return entry != null && entry.rx;
    }

    /** Ник из данных игрока: метод без аргументов, который возвращает GameProfile. */
    private String nameOf(Object info) throws Exception {
        Method getter = profileGetters.computeIfAbsent(info.getClass(), BadgeService::findProfileGetter);
        if (getter.getDeclaringClass() == BadgeService.class) return null;
        Object profile = getter.invoke(info);
        if (profile == null) return null;
        Object name;
        try {
            name = profile.getClass().getMethod("getName").invoke(profile);
        } catch (NoSuchMethodException record) {
            name = profile.getClass().getMethod("name").invoke(profile);
        }
        return name instanceof String && NICK.matcher((String) name).matches() ? (String) name : null;
    }

    private static Method findProfileGetter(Class<?> type) {
        for (Class<?> current = type; current != null && current != Object.class; current = current.getSuperclass()) {
            for (Method method : current.getDeclaredMethods()) {
                if (method.getParameterCount() == 0 && !Modifier.isStatic(method.getModifiers())
                        && "com.mojang.authlib.GameProfile".equals(method.getReturnType().getName())) {
                    method.setAccessible(true);
                    return method;
                }
            }
        }
        try {
            return BadgeService.class.getDeclaredMethod("noProfile");
        } catch (NoSuchMethodException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    @SuppressWarnings("unused")
    private static Object noProfile() {
        return null;
    }

    // ---------- сеть ----------

    private void run() {
        long nextHello = 0;
        while (true) {
            try {
                long now = System.currentTimeMillis();
                if (self != null && now >= nextHello) {
                    post("/api/badges/hello", "{\"nick\":\"" + self + "\"}", 4000);
                    nextHello = now + HELLO_MS;
                }
                if (!wanted.isEmpty()) check();
                Thread.sleep(700);
            } catch (InterruptedException stop) {
                return;
            } catch (Throwable error) {
                report(error);
            }
        }
    }

    private void check() {
        List<String> batch = new ArrayList<>();
        for (Iterator<String> iterator = wanted.iterator(); iterator.hasNext() && batch.size() < BATCH; ) {
            String key = iterator.next();
            iterator.remove();
            if (NICK.matcher(key).matches()) batch.add(key);
        }
        if (batch.isEmpty()) return;
        StringBuilder json = new StringBuilder("{\"names\":[");
        for (int i = 0; i < batch.size(); i++) json.append(i == 0 ? "\"" : ",\"").append(batch.get(i)).append('"');
        String body = post("/api/badges/check", json.append("]}").toString(), 4000);
        long now = System.currentTimeMillis();
        Set<String> rx = new HashSet<>();
        Matcher list = body == null ? null : RX_LIST.matcher(body);
        if (list != null && list.find()) {
            for (Matcher quoted = QUOTED.matcher(list.group(1)); quoted.find(); ) rx.add(quoted.group(1).toLowerCase(Locale.ROOT));
        }
        for (String key : batch) {
            if (body == null) {
                Entry old = cache.get(key);
                cache.put(key, new Entry(old != null && old.rx, now + ERROR_MS));
            } else {
                boolean found = rx.contains(key);
                cache.put(key, new Entry(found, now + (found ? FOUND_MS : MISSING_MS)));
            }
        }
    }

    /** POST JSON на наш API (адрес base проверен при запуске). Тело ответа или null. */
    private String post(String path, String json, int timeout) {
        try {
            HttpURLConnection connection = (HttpURLConnection) new URL(base + path).openConnection();
            connection.setConnectTimeout(timeout);
            connection.setReadTimeout(timeout);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("User-Agent", "RxCapes/1.1");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Accept", "application/json");
            try (OutputStream output = connection.getOutputStream()) {
                output.write(json.getBytes(StandardCharsets.UTF_8));
            }
            if (connection.getResponseCode() != 200) return null;
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                int count;
                while ((count = input.read(buffer)) > 0) {
                    output.write(buffer, 0, count);
                    if (output.size() > 16384) return null;
                }
                return new String(output.toByteArray(), StandardCharsets.UTF_8);
            }
        } catch (Throwable error) {
            report(error);
            return null;
        }
    }

    private void report(Throwable error) {
        long now = System.currentTimeMillis();
        if (now - lastError < 60_000L) return;
        lastError = now;
        System.err.println("[RxCapes] Badges: " + error);
    }

    private static final class Entry {
        final boolean rx;
        final long expires;

        Entry(boolean rx, long expires) {
            this.rx = rx;
            this.expires = expires;
        }
    }

    /**
     * Как собрать «значок + имя» из текстовых компонентов игры, не зная их имён.
     * Фабрику простого текста ищем среди статических методов интерфейсов (1.19+: literal, nullToEmpty)
     * и конструкторов (String) (1.13–1.18), метод «добавить потомка» — по форме. Всё проверяем на пробе:
     * toString() у компонентов игры не обфусцирован — «literal{…}» или «text='…'».
     */
    static final class Kit {
        private final Executable literal;
        private final Method append;

        private Kit(Executable literal, Method append) {
            this.literal = literal;
            this.append = append;
        }

        boolean ready() {
            return literal != null && append != null;
        }

        Object prefix(String text, Object name) throws Exception {
            return append.invoke(make(literal, text), name);
        }

        static Kit discover(Class<?> type) {
            try {
                Set<Class<?>> faces = new LinkedHashSet<>();
                for (Class<?> current = type; current != null && current != Object.class; current = current.getSuperclass()) interfaces(current, faces);
                List<Executable> factories = new ArrayList<>();
                for (Class<?> face : faces) {
                    for (Method method : face.getMethods()) {
                        if (Modifier.isStatic(method.getModifiers()) && method.getDeclaringClass() == face && takesString(method.getParameterTypes())) factories.add(method);
                    }
                }
                for (Class<?> current = type; current != null && current != Object.class; current = current.getSuperclass()) {
                    for (Constructor<?> constructor : current.getConstructors()) if (takesString(constructor.getParameterTypes())) factories.add(constructor);
                }
                for (Executable factory : factories) {
                    Object probe;
                    try {
                        probe = make(factory, PROBE);
                    } catch (Throwable notThis) {
                        continue;
                    }
                    if (probe == null || !isLiteral(probe, PROBE)) continue;
                    Method append = findAppend(probe, type, factory);
                    if (append != null) return new Kit(factory, append);
                }
                System.err.println("[RxCapes] Badges: no text factory for " + type.getName());
            } catch (Throwable error) {
                System.err.println("[RxCapes] Badges: " + error);
            }
            return new Kit(null, null);
        }

        /** Единственный метод «добавить компонент»: принимает имя из таба и возвращает компонент. Проверяется на пробе. */
        private static Method findAppend(Object root, Class<?> nameType, Executable factory) {
            List<Method> found = new ArrayList<>();
            for (Method method : root.getClass().getMethods()) {
                if (Modifier.isStatic(method.getModifiers()) || method.getParameterCount() != 1) continue;
                Class<?> parameter = method.getParameterTypes()[0];
                if (parameter == Object.class || !parameter.isInterface() || !parameter.isAssignableFrom(nameType)) continue;
                if (!method.getReturnType().isAssignableFrom(root.getClass()) || method.getDeclaringClass().getName().startsWith("java.")) continue;
                found.add(method);
            }
            for (Method method : found) {
                try {
                    Object parent = make(factory, PROBE + "A");
                    Object child = make(factory, PROBE + "B");
                    if (!method.getParameterTypes()[0].isInstance(child)) continue;
                    Object joined = method.invoke(parent, child);
                    String text = String.valueOf(joined);
                    if (text.indexOf(PROBE + "A") >= 0 && text.indexOf(PROBE + "B") > text.indexOf(PROBE + "A")) return method;
                } catch (Throwable notThis) {
                    // следующий кандидат
                }
            }
            return null;
        }

        private static boolean isLiteral(Object component, String text) {
            String shown = String.valueOf(component);
            return shown.contains("literal{" + text + "}") || shown.contains("text='" + text + "'");
        }

        private static Object make(Executable factory, String text) throws Exception {
            return factory instanceof Method ? ((Method) factory).invoke(null, text) : ((Constructor<?>) factory).newInstance(text);
        }

        private static boolean takesString(Class<?>[] parameters) {
            return parameters.length == 1 && parameters[0] == String.class;
        }

        private static void interfaces(Class<?> type, Set<Class<?>> into) {
            for (Class<?> face : type.getInterfaces()) {
                if (face.getName().startsWith("java.")) continue;
                if (into.add(face)) interfaces(face, into);
            }
        }
    }
}
