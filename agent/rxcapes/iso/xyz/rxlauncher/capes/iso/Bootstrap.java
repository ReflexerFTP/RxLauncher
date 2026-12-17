package xyz.rxlauncher.capes.iso;

import java.io.PrintStream;
import java.lang.instrument.Instrumentation;
import java.util.function.BiConsumer;
import java.util.function.BiFunction;

public final class Bootstrap {
    private Bootstrap() {
    }

    /**
     * Аргумент агента: «адрес API;capes=on;badge=on;stats=<токен>;nick=Steve».
     * Без параметров (лаунчеры до 4.10) — только плащи.
     * Возвращает функции для Bridge: PACKED, UNPACK, TEXTURES, TAB, STATS.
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

        BiFunction<Object, Object, Object> keep = (result, argument) -> result;
        BiConsumer<String, Object> noop = (event, payload) -> {};
        Object[] hooks = {keep, keep, keep, keep, noop};
        if (capes) {
            CapeService service = new CapeService(base);
            instrumentation.addTransformer(new AuthlibTransformer(), false);
            hooks[0] = (BiFunction<Object, Object, Object>) service::packed;
            hooks[1] = (BiFunction<Object, Object, Object>) service::unpack;
            hooks[2] = (BiFunction<Object, Object, Object>) service::textures;
        }
        if (badge) {
            BadgeService badges = new BadgeService(base, nick);
            badges.start();
            instrumentation.addTransformer(new TabTransformer(), false);
            hooks[3] = (BiFunction<Object, Object, Object>) badges::tab;
        }
        if (stats) {
            // Сохраняем исходный stdout процесса до того, как Minecraft заменит System.out на LoggedPrintStream
            PrintStream rawOut = System.out;
            StatsService service = new StatsService(statsToken, nick, rawOut);
            instrumentation.addTransformer(new StatsTransformer(service), false);
            hooks[4] = (BiConsumer<String, Object>) service::onEvent;
            service.emitReady();
        }
        System.out.println("[RxCapes] Ready: " + base + (capes ? " capes" : "") + (badge ? " badge" : "") + (stats ? " stats" : ""));
        return hooks;
    }

    private static String option(String[] parts, String key, String fallback) {
        for (int i = 1; i < parts.length; i++) {
            if (parts[i].startsWith(key + "=")) return parts[i].substring(key.length() + 1);
        }
        return fallback;
    }
}
