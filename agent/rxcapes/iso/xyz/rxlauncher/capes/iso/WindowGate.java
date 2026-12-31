package xyz.rxlauncher.capes.iso;

import java.io.File;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

/**
 * Окно игры не показывается, пока она загружается. Лаунчер создаёт файл-задвижку и удаляет его, когда игра готова;
 * после этого ждём, пока кадры пойдут ровно, и показываем окно. Лаунчер раз в пару секунд обновляет файл: если он закрылся
 * или завис, файл устаревает и окно открывается само — невидимой игра остаться не может.
 * Все вызовы приходят из потока, который владеет окном.
 */
final class WindowGate {
    private static final int VISIBLE = 0x00020004;
    private static final long MS = 1_000_000L;
    private static final long CHECK = 100 * MS;
    /** Файл не обновлялся дольше — лаунчера больше нет. */
    private static final long STALE_MS = 20_000L;
    /** Кадр дольше этого — игра ещё подвисает. */
    private static final long HITCH = 150 * MS;
    private static final long SMOOTH = 600 * MS;
    private static final long SMOOTH_LIMIT = 8_000 * MS;

    private final File gate;
    private final PrintStream out;
    private final List<Long> windows = new ArrayList<>();
    private Class<?> glfw;
    private boolean wanted = true;
    private boolean own;
    private boolean open;
    private long checked;
    private long released;
    private long smoothSince;
    private long last;

    private WindowGate(File gate, PrintStream out) {
        this.gate = gate;
        this.out = out;
    }

    /** Путь к файлу — base64url. Файла нет — окно ведёт себя как обычно. */
    static WindowGate create(String option, PrintStream out) {
        if (option.isEmpty()) return null;
        try {
            File file = new File(new String(Base64.getUrlDecoder().decode(option), StandardCharsets.UTF_8));
            return file.isFile() ? new WindowGate(file, out) : null;
        } catch (RuntimeException error) {
            return null;
        }
    }

    synchronized void onEvent(String event, Object payload) {
        if (open || own) return;
        own = true;
        try {
            handle(event, payload);
        } catch (Throwable error) {
            // Что-то пошло не так — окно важнее
            out.println("[RxWindow] failed: " + error);
            show("error");
        } finally {
            own = false;
        }
    }

    private void handle(String event, Object payload) throws Exception {
        switch (event) {
            case "hint":
                long pair = (Long) payload;
                if ((int) (pair >>> 32) == VISIBLE) wanted = (int) pair != 0;
                break;
            case "defaults":
                wanted = true;
                break;
            case "create":
                glfw = (Class<?>) payload;
                glfw.getMethod("glfwWindowHint", int.class, int.class).invoke(null, VISIBLE, 0);
                break;
            case "created":
                long created = (Long) payload;
                if (created != 0 && wanted) add(created);
                break;
            case "shown":
                long shown = (Long) payload;
                add(shown);
                call("glfwHideWindow", shown);
                break;
            case "destroy":
                windows.remove(payload);
                break;
            case "poll":
                poll(System.nanoTime());
                break;
            default:
                break;
        }
    }

    private void add(long window) {
        if (!windows.contains(window)) {
            if (windows.isEmpty()) out.println("[RxWindow] hidden");
            windows.add(window);
        }
    }

    private void poll(long now) {
        long gap = last == 0 ? Long.MAX_VALUE : now - last;
        last = now;
        if (windows.isEmpty()) return;
        if (released == 0) {
            if (now - checked < CHECK && checked != 0) return;
            checked = now;
            long modified = gate.lastModified();
            if (modified != 0 && Math.abs(System.currentTimeMillis() - modified) < STALE_MS) return;
            if (modified != 0) {
                show("launcher is gone");
                return;
            }
            released = now;
            smoothSince = now;
            return;
        }
        if (gap > HITCH) smoothSince = now;
        if (now - smoothSince >= SMOOTH) show("ready");
        else if (now - released >= SMOOTH_LIMIT) show("limit");
    }

    private void show(String reason) {
        open = true;
        for (Long window : windows) {
            try {
                call("glfwShowWindow", window);
                call("glfwFocusWindow", window);
            } catch (Throwable error) {
                out.println("[RxWindow] not shown: " + error);
            }
        }
        windows.clear();
        out.println("[RxWindow] shown: " + reason);
    }

    private void call(String method, long window) throws Exception {
        glfw.getMethod(method, long.class).invoke(null, window);
    }
}
