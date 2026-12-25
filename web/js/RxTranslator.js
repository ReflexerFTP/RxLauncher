global.MESSAGES = {};

class RxTranslator {
    // Поиск и замена значений в HTML (быстрый пропуск узлов без «{{» — без лишнего перебора innerHTML)
    static translateAllNodes = () => {
        let currentLangData = RxTranslator.getCurrentLanguageData().translations;
        let nodes = document.querySelectorAll("button,option,strong,b,small,span:not(.material-symbols-outlined):not(.icon):not(.avatar),p,h1,h2,h3,h4,h5,dt,dd,div.description");
        for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            if (el.tagName === "BUTTON") {
                const title = el.getAttribute("title");
                if (title && title.includes("{{")) {
                    const trTitle = RxTranslator.translateText(currentLangData, title);
                    if (trTitle !== false) el.setAttribute("title", trTitle);
                }
            }
            if ((el.tagName === "BUTTON" && el.children.length === 0) || el.tagName !== "BUTTON") {
                const rawText = el.textContent;
                if (!rawText || !rawText.includes("{{")) continue;
                const itemText = el.innerHTML;
                const translated = RxTranslator.translateText(currentLangData, itemText);
                if (translated !== false) {
                    el.innerHTML = translated;
                }
            }
        }

        // Переводим плейсхолдеры полей ввода
        let inputs = document.getElementsByTagName("input");
        for (let index = 0; index < inputs.length; ++index) {
            const el = inputs[index];
            const itemText = el.getAttribute("placeholder");
            if (itemText && itemText.includes("{{")) {
                const translated = RxTranslator.translateText(currentLangData, itemText);
                if (translated !== false) el.setAttribute("placeholder", translated);
            }
        }

        let divs = document.querySelectorAll("div[data-text]");
        for (let index = 0; index < divs.length; ++index) {
            const el = divs[index];
            const itemText = el.getAttribute("data-text");
            if (itemText && itemText.includes("{{")) {
                const translated = RxTranslator.translateText(currentLangData, itemText);
                if (translated !== false) {
                    $(el).data("text", translated);
                    el.setAttribute("data-text", translated);
                    if (el.closest(".flymenu")) {
                        el.setAttribute("aria-label", translated);
                        el.setAttribute("tabindex", "0");
                        el.setAttribute("role", "button");
                    }
                }
            }
        }

        // Доступные подписи не видны как обычный текст, но тоже должны
        // переключаться вместе с языком интерфейса.
        document.querySelectorAll("[aria-label], [alt]").forEach((element) => {
            ["aria-label", "alt"].forEach((attribute) => {
                const val = element.getAttribute(attribute);
                if (!val || !val.includes("{{")) return;
                const translated = RxTranslator.translateText(currentLangData, val);
                if (translated !== false) element.setAttribute(attribute, translated);
            });
        });
    }

    // Загрузить список языков в UI
    static loadLanguagesList = async () => {
        // Файлы языков (сотни килобайт) читаются в фоне: синхронно они задерживали первый кадр главной
        await Promise.all(RxTranslator.getAvailableLanguages().filter(item => !RxTranslator.langDataCache.has(item)).map(async (item) => {
            try {
                RxTranslator.langDataCache.set(item, JSON.parse(await fsPromises.readFile(path.join(__dirname, "languages", `${item}.json`), "utf8")));
            } catch (error) {
                RxCollector.writeLog(`Translator: Could not read language [id=${item}] [error=${error?.message || error}]`);
            }
        }));
        let langData = Object.values(RxTranslator.getAvailableLanguagesDetails());
        // Получаем код placeholder`а
        let placeholder = $("#modal-settings #languages-list .item.placeholder")[0].outerHTML;
        placeholder = placeholder.replaceAll(' placeholder', "").replaceAll(' display: none', "");
        // По placeholder`у добавляем новые элементы
        Object.values(langData).forEach((lang) => {
            let preparedPlaceholder = placeholder.replaceAll("$1", lang.displayName).replaceAll("$2", lang.displayNameEnglish).replaceAll("$4", lang.id);
            $("#modal-settings #languages-list").append(preparedPlaceholder);
        })

        // Помечаем нужные аккаунты в списке активными
        $("#modal-settings #languages-list .item").each(function () {
            if (!$(this).hasClass("placeholder")) {
                if ($(this).data("lang") === RxTranslator.getCurrentLanguage()) {
                    $(this).addClass("active");
                }
                $(this).show();
            }
        })
    }

    // Перевести текст
    static translateText = (languageData, text) => {
        text = text.toString();
        // Ищем все совпадения по тегу {{..]}
        let itemMatches = text.match(/\{{[0-9a-zA-Z\-_.]+\}}/gm);
        if (itemMatches !== null) {
            itemMatches.forEach(match => {
                // Чистим match-и от скобок и делим на категорию и ключ
                let matchClear = match.replaceAll("{", "").replaceAll("}", "");

                // Если нашли перевод в данных - меняем текст
                let messageByKey = RxUtils.parseNestedObjectPath(matchClear, languageData);
                if (messageByKey !== false) {
                    text = text.replaceAll(match, messageByKey);
                }
            })
            return text;
        }
        return false;
    }

    // Получить текущий язык
    static getCurrentLanguage = () => {
        let rdValue = RxConfig.read("language", false);
        // Язык не выбран или удалён из лаунчера (ua/de/cn) — переходим на язык по умолчанию
        if (rdValue === false || !RxTranslator.isLanguageExists(rdValue)) {
            return RxTranslator.setDefaultLanguage();
        }
        return rdValue;
    }

    // Задать стандартный язык лаунчера: английский или польский — по языку системы, иначе русский
    static setDefaultLanguage = () => {
        const system = String(RxTranslator.getSystemLanguage() || "").slice(0, 2).toLowerCase();
        const defaultValue = ["en", "pl"].includes(system) && RxTranslator.isLanguageExists(system) ? system : "ru";
        RxConfig.write("language", defaultValue);
        return defaultValue;
    }

    // Получить данные для текущего языка (кэшируем распарсенный JSON в памяти)
    static langDataCache = new Map();
    static getCurrentLanguageData = () => {
        let currentLang = RxTranslator.getCurrentLanguage();
        if (RxTranslator.langDataCache.has(currentLang)) return RxTranslator.langDataCache.get(currentLang);
        let langPath = path.join(__dirname, "languages", `${currentLang}.json`);
        const parsed = JSON.parse(fs.readFileSync(langPath, "utf8"));
        RxTranslator.langDataCache.set(currentLang, parsed);
        return parsed;
    }

    // Загрузить данные языка в переменную (для JS)
    static loadCurrentLanguageToGlobalVariable = () => {
        global.MESSAGES = RxTranslator.getCurrentLanguageData().translations;
    }

    // Задать текущий язык
    static setCurrentLanguage = (language) => {
        if (RxTranslator.isLanguageExists(language)) {
            RxConfig.write("language", language);
            RxUI.reloadMainWindow();
            return true;
        }
        return false;
    }

    // Получить список доступных языков в деталях (кэшируем, чтобы не читать 3 JSON-файла повторно)
    static availableDetailsCache = null;
    static getAvailableLanguagesDetails = () => {
        if (RxTranslator.availableDetailsCache) return {...RxTranslator.availableDetailsCache};
        let result = {};
        let languagesList = RxTranslator.getAvailableLanguages();

        languagesList.forEach((item) => {
            let langFile = RxTranslator.langDataCache.get(item);
            if (!langFile) {
                langFile = JSON.parse(fs.readFileSync(path.join(__dirname, "languages", `${item}.json`), "utf8"));
                RxTranslator.langDataCache.set(item, langFile);
            }
            if (typeof langFile.info.code !== "undefined" && typeof langFile.info.id !== "undefined" && typeof langFile.info.displayNameEnglish !== "undefined") {
                result[langFile.info.code] = langFile.info;
            }
        })
        RxTranslator.availableDetailsCache = result;
        return {...result};
    }

    // Получить список доступных языков
    // Список языков не меняется, пока лаунчер запущен: папку читаем один раз (getCurrentLanguage зовут тысячи раз)
    static availableCache = null;
    static getAvailableLanguages = () => {
        if (RxTranslator.availableCache) return [...RxTranslator.availableCache];
        let result = [];
        let languagesPath = path.join(__dirname, "languages");
        if (fs.existsSync(languagesPath)) {
            fs.readdirSync(languagesPath).forEach(file => {
                if (path.extname(file) === ".json") {
                    result.push(path.basename(file).split(".")[0]);
                }
            })
            RxTranslator.availableCache = result;
            return [...result];
        }
        return false;
    }

    // Получить язык в системе
    static getSystemLanguage = () => {
        return navigator.language;
    }

    // Существует ли такой язык
    static isLanguageExists = (language) => {
        return RxTranslator.getAvailableLanguages().includes(language);
    }
}
