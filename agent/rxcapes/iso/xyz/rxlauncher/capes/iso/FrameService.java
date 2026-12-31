package xyz.rxlauncher.capes.iso;

import java.lang.reflect.Method;
import java.util.function.Consumer;
import java.util.function.LongSupplier;

/**
 * Кадры в секунду: вызывается из метода, которым игра показывает готовый кадр (glfwSwapBuffers и аналоги).
 * Считается только сама игра: окно активно, а курсор захвачен — то есть не меню, не инвентарь и не экран загрузки.
 * Раз в 10 секунд уходит строка «FPS ms=… n=… fz=… mx=… b=…»; b — распределение времени кадра, по нему лаунчер
 * считает 1 % самых долгих кадров.
 */
final class FrameService {
    private static final long SECOND = 1_000_000_000L;
    private static final long CHECK = SECOND / 10;
    private static final long REPORT = 10 * SECOND;
    private static final long FREEZE = SECOND / 5;
    /** Дольше — это загрузка мира или спящий компьютер, а не кадр. */
    private static final long GAP = 5 * SECOND;
    /** Корзины: от 0,25 мс, шесть на каждое удвоение (шаг около 12 %). */
    static final int BUCKETS = 90;
    private static final double SCALE = 6.0 / Math.log(2.0);

    private final Consumer<String> emit;
    private final LongSupplier healthAge;
    private final int[] buckets = new int[BUCKETS];
    private long last;
    private long checked;
    private boolean active;
    private boolean exact;
    private long counted;
    private int frames;
    private int freezes;
    private long longest;
    private Method current;
    private Method state;
    private Method cursor;
    private int kind = -1;

    FrameService(Consumer<String> emit, LongSupplier healthAge) {
        this.emit = emit;
        this.healthAge = healthAge;
    }

    static int bucket(long nanos) {
        int index = (int) (Math.log(nanos / 250_000.0) * SCALE);
        return index < 0 ? 0 : Math.min(index, BUCKETS - 1);
    }

    void onFrame(Class<?> window) {
        frame(window, System.nanoTime());
    }

    void frame(Class<?> window, long now) {
        long previous = last;
        last = now;
        if (now - checked >= CHECK || checked == 0) {
            checked = now;
            boolean before = active;
            active = playing(window);
            // Первый кадр после меню или загрузки мира тянется с прошлого экрана
            if (!before) return;
        }
        if (previous == 0 || !active) return;
        long time = now - previous;
        if (time <= 0 || time > GAP) return;
        counted += time;
        frames++;
        buckets[bucket(time)]++;
        if (time >= FREEZE) freezes++;
        if (time > longest) longest = time;
        if (counted >= REPORT) report();
    }

    private void report() {
        // Курсор узнать не удалось (Vulkan, редкие моды): хотя бы не считаем меню до первого входа в мир
        if (exact || healthAge.getAsLong() >= 0) {
            StringBuilder line = new StringBuilder(160);
            line.append("FPS ms=").append(counted / 1_000_000L).append(" n=").append(frames).append(" fz=").append(freezes)
                    .append(" mx=").append(longest / 1_000_000L).append(" b=");
            boolean first = true;
            for (int index = 0; index < BUCKETS; index++) {
                if (buckets[index] == 0) continue;
                if (!first) line.append(',');
                line.append(index).append(':').append(buckets[index]);
                first = false;
            }
            emit.accept(line.toString());
        }
        java.util.Arrays.fill(buckets, 0);
        counted = 0;
        frames = 0;
        freezes = 0;
        longest = 0;
    }

    /** Идёт игра, а не меню? Спрашиваем у той же библиотеки окон, десять раз в секунду. Не узнали — считаем, что да. */
    private boolean playing(Class<?> window) {
        if (window == null) return true;
        try {
            if (kind == -1) prepare(window);
            if (kind == 1) {
                long handle = (Long) current.invoke(null);
                if (handle == 0) return true;
                exact = true;
                return (Integer) state.invoke(null, handle, 0x00020001) != 0 && (Integer) cursor.invoke(null, handle, 0x00033001) == 0x00034003;
            }
            if (kind == 2) {
                exact = true;
                return (Boolean) state.invoke(null) && (Boolean) cursor.invoke(null);
            }
            if (kind == 3) {
                long handle = (Long) current.invoke(null);
                if (handle == 0) return true;
                exact = true;
                return ((Long) state.invoke(null, handle) & 0x200L) != 0 && (Boolean) cursor.invoke(null, handle);
            }
        } catch (Throwable error) {
            kind = 0;
            exact = false;
        }
        return true;
    }

    private void prepare(Class<?> window) throws Exception {
        kind = 0;
        String name = window.getName();
        if (name.equals("org.lwjgl.glfw.GLFW")) {
            current = window.getMethod("glfwGetCurrentContext");
            state = window.getMethod("glfwGetWindowAttrib", long.class, int.class);
            cursor = window.getMethod("glfwGetInputMode", long.class, int.class);
            kind = 1;
        } else if (name.equals("org.lwjgl.opengl.Display")) {
            state = window.getMethod("isActive");
            cursor = Class.forName("org.lwjgl.input.Mouse", false, window.getClassLoader()).getMethod("isGrabbed");
            kind = 2;
        } else if (name.equals("org.lwjgl.sdl.SDLVideo")) {
            current = window.getMethod("SDL_GL_GetCurrentWindow");
            state = window.getMethod("SDL_GetWindowFlags", long.class);
            cursor = Class.forName("org.lwjgl.sdl.SDLMouse", false, window.getClassLoader()).getMethod("SDL_GetWindowRelativeMouseMode", long.class);
            kind = 3;
        }
    }
}
