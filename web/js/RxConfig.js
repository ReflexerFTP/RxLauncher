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

    // Записать конфиг-файл
    static writeConfig(config) {
        const data = JSON.stringify(config, null, "\t");
        const temp = `${CONFIG_PATH}.${crypto.randomUUID()}.tmp`;
        try {
            fs.writeFileSync(temp, data);
            fs.renameSync(temp, CONFIG_PATH);
        } catch (error) {
            try { fs.unlinkSync(temp); } catch (_) {}
            throw error;
        }
        return true;
    }

    // Прочитать переменную из конфига
    static read = (key, defaultValue = true) => {
        if (!mainConfig) return this.getDefaultConfig()[key] ?? defaultValue;
        if (!this.isKeyExists(key)) {
            this.write(key, defaultValue);
            return defaultValue;
        }
        return mainConfig[key];
    };

    // Записать переменную в конфиг
    static write = (key, value) => {
        if (!mainConfig) mainConfig = this.readConfig();
        if (!mainConfig) return false;
        const next = {...mainConfig, [key]: value};
        this.writeConfig(next);
        mainConfig = next;
        return true;
    }

    // Существует ли ключ в конфиге
    static isKeyExists = (key) => {
        if (typeof mainConfig === "undefined") {
            return false;
        }
        return typeof mainConfig[key] !== "undefined";
    }
}

mainConfig = RxConfig.readConfig();
