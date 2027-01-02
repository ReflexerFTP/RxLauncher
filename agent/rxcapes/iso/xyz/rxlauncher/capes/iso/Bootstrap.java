package xyz.rxlauncher.capes.iso;

import java.io.PrintStream;
import java.lang.instrument.Instrumentation;
import java.util.function.BiConsumer;
import java.util.function.BiFunction;

public final class Bootstrap {
    private Bootstrap() {
    }

    /**
     * Аргумент агента: «адрес API;capes=on;badge=on;stats=<токен>;skin=slim:<путь>;window=<файл>;join=lan;nick=Steve».
     * Без параметров (лаунчеры до 4.10) — только плащи.
     * Возвращает функции для Bridge: PACKED, UNPACK, TEXTURES, TAB, STATS, WINDOW.
     */
    public static Object[] install(String args, Instrumentation instrumentation) {
        String[] parts = (args == null ? "" : args.trim()).split(";");
        String base = parts[0];
        // http — только для локальной проверки (API на этом же компьютере)
        if (!base.matches("https://[A-Za-z0-9.-]+(:\\d{1,5})?") && !base.matches("http://127\\.0\\.0\\.1:\\d{1,5}")) {
            throw new IllegalArgumentException("Bad API address: " + base);
        }
        boolean capes = parts.length == 1 || option(parts, "capes", "off").equals("on");
        boolean badge = option(parts, "badge", "off").equals("on");
        String statsToken = option(parts, "stats", "");
        boolean stats = statsToken.matches("[0-9a-fA-F]{12,64}");
        String nick = option(parts, "nick", "");
        LocalSkin skin = LocalSkin.open(option(parts, "skin", ""), nick);

        BiFunction<Object, Object, Object> keep = (result, argument) -> result;
        BiConsumer<String, Object> noop = (event, payload) -> {};
        Object[] hooks = {keep, keep, keep, keep, noop, noop};

        // 1. Сначала синхронно создаём все сервисы, трансформеры и прогреваем классы поиска
        //    ДО регистрации трансформеров и запуска фоновых потоков — полностью исключает дедлок загрузчика классов.
        AuthlibTransformer authlibTransformer = null;
        BadgeService badges = null;
        TabTransformer tabTransformer = null;
        StatsService statsService = null;
        StatsTransformer statsTransformer = null;

        if (capes || skin != null) {
            CapeService service = new CapeService(base, capes, skin);
            authlibTransformer = new AuthlibTransformer();
            hooks[0] = (BiFunction<Object, Object, Object>) service::packed;
            hooks[1] = (BiFunction<Object, Object, Object>) service::unpack;
            hooks[2] = (BiFunction<Object, Object, Object>) service::textures;
        }
        if (badge) {
            badges = new BadgeService(base, nick);
            tabTransformer = new TabTransformer();
            TabFinder.find(new byte[0]);
            hooks[3] = (BiFunction<Object, Object, Object>) badges::tab;
        }
        if (stats) {
            // Сохраняем исходный stdout процесса до того, как Minecraft заменит System.out на LoggedPrintStream
            PrintStream rawOut = System.out;
            statsService = new StatsService(statsToken, nick, rawOut);
            statsTransformer = new StatsTransformer(statsService, !option(parts, "fps", "on").equals("off"));
            StatsFinder.find("", new byte[0]);
            hooks[4] = (BiConsumer<String, Object>) statsService::onEvent;
        }

        WindowGate gate = WindowGate.create(option(parts, "window", ""), System.out);
        WindowTransformer windowTransformer = null;
        if (gate != null) {
            windowTransformer = new WindowTransformer();
            hooks[5] = (BiConsumer<String, Object>) gate::onEvent;
        }

        JoinTransformer joinTransformer = option(parts, "join", "").equals("lan") ? new JoinTransformer() : null;

        // 2. Регистрируем трансформеры только после загрузки всех классов агента
        if (authlibTransformer != null) instrumentation.addTransformer(authlibTransformer, false);
        if (joinTransformer != null) instrumentation.addTransformer(joinTransformer, false);
        if (tabTransformer != null) instrumentation.addTransformer(tabTransformer, false);
        if (statsTransformer != null) instrumentation.addTransformer(statsTransformer, false);

        if (windowTransformer != null) instrumentation.addTransformer(windowTransformer, false);

        // 3. Фоновые потоки и вывод запускаем в самом конце
        if (badges != null) badges.start();
        if (skin != null) skin.start();
        if (statsService != null) statsService.emitReady();
        System.out.println("[RxCapes] Ready: " + base + (capes ? " capes" : "") + (badge ? " badge" : "") + (stats ? " stats" : "") + (skin != null ? " skin" : "") + (gate != null ? " window" : "") + (joinTransformer != null ? " join" : ""));
        return hooks;
    }

    private static String option(String[] parts, String key, String fallback) {
        for (int i = 1; i < parts.length; i++) {
            if (parts[i].startsWith(key + "=")) return parts[i].substring(key.length() + 1);
        }
        return fallback;
    }
}
