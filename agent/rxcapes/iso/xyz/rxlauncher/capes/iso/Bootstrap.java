package xyz.rxlauncher.capes.iso;

import java.lang.instrument.Instrumentation;
import java.util.function.BiFunction;

public final class Bootstrap {
    private Bootstrap() {
    }

    /**
     * Аргумент агента: «адрес API;capes=on;badge=on;nick=Steve». Без параметров (лаунчеры до 4.10) — только плащи.
     * Возвращает функции для Bridge: PACKED, UNPACK, TEXTURES, TAB.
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
        BiFunction<Object, Object, Object> keep = (result, argument) -> result;
        Object[] hooks = {keep, keep, keep, keep};
        if (capes) {
            CapeService service = new CapeService(base);
            instrumentation.addTransformer(new AuthlibTransformer(), false);
            hooks[0] = (BiFunction<Object, Object, Object>) service::packed;
            hooks[1] = (BiFunction<Object, Object, Object>) service::unpack;
            hooks[2] = (BiFunction<Object, Object, Object>) service::textures;
        }
        if (badge) {
            BadgeService badges = new BadgeService(base, option(parts, "nick", ""));
            badges.start();
            instrumentation.addTransformer(new TabTransformer(), false);
            hooks[3] = (BiFunction<Object, Object, Object>) badges::tab;
        }
        System.out.println("[RxCapes] Ready: " + base + (capes ? " capes" : "") + (badge ? " badge" : ""));
        return hooks;
    }

    private static String option(String[] parts, String key, String fallback) {
        for (int i = 1; i < parts.length; i++) {
            if (parts[i].startsWith(key + "=")) return parts[i].substring(key.length() + 1);
        }
        return fallback;
    }
}
