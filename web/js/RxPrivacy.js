// Режим паранойи (настройка lessDataCollection): лаунчер ничего не отправляет о себе
// и не обращается к сторонним сервисам аватарок, а личные пути скрываются в логах.
class RxPrivacy {
    static isParanoid = () => typeof RxConfig !== "undefined" && RxConfig.read("lessDataCollection", false) === true;

    // C:\Users\Имя\... -> C:\Users\***\...
    static maskUserPaths = (text) => String(text).replace(/([A-Za-z]:[\\/]+Users[\\/]+)([^\\/\s"'<>|]+)/gi, "$1***");

    // Для архива отладки, который человек отправляет другим: имя компьютера, домашняя папка (в том числе с пробелом
    // в имени), имя пользователя в путях и ID лаунчера заменяются всегда, а не только в режиме паранойи
    static anonymize = (text) => {
        let result = String(text);
        const hide = (value, mask) => {
            if (typeof value !== "string" || value.length < 3) return;
            // Один и тот же путь в журнале, в JSON (\\ удваиваются на каждом уровне) и с прямыми слешами
            const pattern = value.split(/[\\/]+/).map(part => part.replace(/[.*+?^${}()|[\]]/g, "\\$&")).join("[\\\\/]+");
            result = result.replace(new RegExp(`(?:(?<![\\p{L}\\p{N}_-])|(?<=\\\\[nrt]))${pattern}(?![\\p{L}\\p{N}_-])`, "giu"), mask);
        };
        hide(os.homedir(), "%USERPROFILE%");
        hide(os.hostname(), "***");
        hide(RxConfig.read("anonymousInstallId", ""), "***");
        return RxPrivacy.maskUserPaths(result);
    };

    static maskIfParanoid = (text) => RxPrivacy.isParanoid() ? RxPrivacy.maskUserPaths(text) : String(text);

    // Внешние головы скинов (minotar.net видит IP и ник) — в режиме паранойи только локальная заглушка
    static remoteAvatar = (url, fallback = "assets/skins/steve-head.png") => RxPrivacy.isParanoid() ? fallback : url;
}
