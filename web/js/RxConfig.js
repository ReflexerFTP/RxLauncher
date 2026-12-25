let mainConfig;
let defaultConfig = {
    accounts: [],
    theme: {
        mode: 'dark',
        color: "rgb(229, 57, 53)"
    }
};

class RxConfig {
    static getDefaultConfig() {
        return JSON.parse(JSON.stringify(defaultConfig));
    }

    // Прочитать конфиг-файл
    static readConfig() {
        try {
            let contents;
            try {
                contents = fs.readFileSync(CONFIG_PATH, "utf8");
            } catch (error) {
                if (error.code !== "ENOENT") throw error;
            }
            if (contents !== undefined) {
                let parsedConfig;
                try {
                    parsedConfig = JSON.parse(contents);
                } catch (error) {
                    if (!(error instanceof SyntaxError)) throw error;
                }
                if (!parsedConfig || typeof parsedConfig !== "object" || Array.isArray(parsedConfig)) {
                    const backup = path.join(path.dirname(CONFIG_PATH), `config.corrupt-${crypto.randomUUID()}.json`);
                    fs.copyFileSync(CONFIG_PATH, backup);
                    console.warn(`Corrupted config backed up to ${backup}`);
                } else {
                    RxConfig.savedText = contents;
                    const defaults = this.getDefaultConfig();
                    if (typeof parsedConfig.networkCompatibilityMode === "undefined" && parsedConfig.multiplayerFix === true) {
                        parsedConfig.networkCompatibilityMode = true;
                    }
                    return {...defaults, ...parsedConfig, theme: {...defaults.theme, ...parsedConfig.theme}};
                }
            }
            const clean = this.getDefaultConfig();
            this.writeConfig(clean);
            return clean;
        } catch (error) {
            console.warn("Config unavailable", error);
            return undefined;
        }
    }

    // Текст, который сейчас лежит на диске: одинаковый второй раз не пишем
    static savedText = "";

    // Записать конфиг-файл
    static writeConfig(config) {
        const data = JSON.stringify(config, null, "\t");
        if (data === RxConfig.savedText) return true;
        const temp = `${CONFIG_PATH}.${crypto.randomUUID()}.tmp`;
        try {
            fs.writeFileSync(temp, data);
            fs.renameSync(temp, CONFIG_PATH);
        } catch (error) {
            try { fs.unlinkSync(temp); } catch (_) {}
            throw error;
        }
        RxConfig.savedText = data;
        return true;
    }

    // Значение точно не изменилось. Объекты и массивы сюда не входят: их берут через read(), правят на месте
    // и пишут обратно той же ссылкой, поэтому сравнение ссылок теряло такие изменения (тема, избранные версии)
    static isUnchanged = (key, value) => Object.is(mainConfig[key], value) && (value === null || typeof value !== "object");

    // Прочитать переменную из конфига (не пишет дефолты на диск при каждом чтении — ноль лишних синхронных записей)
    static read = (key, defaultValue = true) => {
        if (!mainConfig) return this.getDefaultConfig()[key] ?? defaultValue;
        if (!this.isKeyExists(key)) {
            return defaultValue;
        }
        return mainConfig[key];
    };

    static deferredTimer = 0;
    static deferredDirty = false;

    static clearDeferredTimer = () => {
        if (RxConfig.deferredTimer && typeof clearTimeout === "function") clearTimeout(RxConfig.deferredTimer);
        RxConfig.deferredTimer = 0;
    };

    // Записать переменную в конфиг
    static write = (key, value) => {
        if (!mainConfig) mainConfig = this.readConfig();
        if (!mainConfig) return false;
        if (RxConfig.isUnchanged(key, value)) {
            if (RxConfig.deferredDirty) RxConfig.flush();
            return true;
        }
        const next = {...mainConfig, [key]: value};
        this.writeConfig(next);
        mainConfig = next;
        RxConfig.deferredDirty = false;
        RxConfig.clearDeferredTimer();
        return true;
    };

    // Отложенная запись для ползунков и текстовых полей: в памяти сразу, на диск — пачкой без фризов UI
    static writeDeferred = (key, value, delayMs = 220) => {
        if (typeof setTimeout !== "function") return RxConfig.write(key, value);
        if (!mainConfig) mainConfig = this.readConfig();
        if (!mainConfig) return false;
        if (RxConfig.isUnchanged(key, value)) return true;
        mainConfig = {...mainConfig, [key]: value};
        RxConfig.deferredDirty = true;
        RxConfig.clearDeferredTimer();
        RxConfig.deferredTimer = setTimeout(() => RxConfig.flush(), delayMs);
        return true;
    };

    static flush = () => {
        RxConfig.clearDeferredTimer();
        if (!RxConfig.deferredDirty || !mainConfig) return false;
        try {
            this.writeConfig(mainConfig);
            RxConfig.deferredDirty = false; // при ошибке остаётся true: запишется со следующей настройкой или при закрытии
            return true;
        } catch (error) {
            console.warn("Deferred config flush failed", error);
            return false;
        }
    };

    // Существует ли ключ в конфиге
    static isKeyExists = (key) => {
        if (typeof mainConfig === "undefined") {
            return false;
        }
        return typeof mainConfig[key] !== "undefined";
    }
}

mainConfig = RxConfig.readConfig();
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("beforeunload", () => RxConfig.flush());
    window.addEventListener("pagehide", () => RxConfig.flush());
}
