package xyz.rxlauncher.capes;

import java.util.function.BiConsumer;
import java.util.function.BiFunction;

/**
 * Точка входа для кода, вставленного в authlib и клиент игры. Он находит этот класс через системный загрузчик
 * (там лежит агент) и вызывает функции — так вставка работает и в Fabric, и в Forge, и в vanilla.
 */
public final class Bridge {
    /** getPackedTextures(GameProfile) → Property */
    public static volatile BiFunction<Object, Object, Object> PACKED = (result, profile) -> result;
    /** unpackTextures(Property) → MinecraftProfileTextures (authlib 5+) */
    public static volatile BiFunction<Object, Object, Object> UNPACK = (result, property) -> result;
    /** getTextures(GameProfile, boolean) → Map (authlib до 4 включительно) */
    public static volatile BiFunction<Object, Object, Object> TEXTURES = (result, profile) -> result;
    /** Ник игрока для таба (строка или текстовый компонент) → со значком Rx */
    public static volatile BiFunction<Object, Object, Object> TAB = (result, info) -> result;
    /** Игровые события статистики: (тип события, объект/массив аргументов) */
    public static volatile BiConsumer<String, Object> STATS = (event, payload) -> {};
    /** Окно игры, пока она загружается: (событие GLFW, номер окна) */
    public static volatile BiConsumer<String, Object> WINDOW = (event, payload) -> {};

    private Bridge() {
    }
}
