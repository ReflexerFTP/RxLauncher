let javaInstallationDirectory;

class RxJavaManager {
    // Установить версию Java
    static install = async (version, restoreStartMode = false) => {
        const integrity = require('../runtimeSecurity');
        // Нужная Java уже установлена и цела (сверена по квитанции) — ею и пользуемся.
        // Раньше лаунчер при каждом запуске спрашивал Adoptium и качал всю Java (~190 МБ) заново из-за новой патч-сборки
        if (await RxJavaManager.check(version)) return true;
        let info = RxJavaManager.getByVersion(version);
        if (!info) throw new Error('Unsupported Java platform');
        info = await integrity.resolveJavaRelease(info, RxHttp.json);
        // Готовим UI
        RxFlyout.setUIStartMode(true);
        RxFlyout.setText();
        RxFlyout.setProgress(-1);
        await RxFlyout.changeMode("spinner");
        // Получаем информацию
        // Release metadata and checksum have already been validated.
        // Скачиваем
        await RxDownloader.downloadFile(info.url, info.downloadPath, `Java ${version}`, true, {sha256: info.sha256}, {expectedSize: info.size, maxBytes: 2 * 1024 ** 3});
        // Меняем UI
        await RxFlyout.changeMode("spinner");
        RxFlyout.setText(`${MESSAGES.java.unpacking} ${version}`);
        // Publish only a complete runtime. A failed extraction must not look installed.
        const destination = path.resolve(info.unpackPath);
        const staging = fs.mkdtempSync(path.join(javaInstallationDirectory, ".java-install-"));
        const previous = destination + ".previous-" + crypto.randomUUID();
        let installed = false;
        try {
            await RxUtils.unpackArchive(info.downloadPath, staging);
            if (!RxJavaManager.findJava(staging)) throw new Error("Java executable is missing from the archive");
            integrity.writeRuntimeReceipt(staging, info, await integrity.runtimeFilesAsync(staging));
            if (fs.existsSync(destination)) fs.renameSync(destination, previous);
            fs.renameSync(staging, destination);
            installed = true;
            // Файлы только что сверены при записи квитанции — перед запуском второй раз не пересчитываем
            RxJavaManager.remember(destination);
        } catch (error) {
            if (fs.existsSync(previous) && !fs.existsSync(destination)) {
                try { fs.renameSync(previous, destination); }
                catch (_) { error.message += `; previous runtime preserved at ${previous}`; }
            }
            throw error;
        } finally {
            await fsPromises.rm(staging, {recursive: true, force: true}).catch(() => {});
            if (installed) await fsPromises.rm(previous, {recursive: true, force: true}).catch(() => {});
        }
        // Удаляем temp файлы
        // Java уже на месте: если архив держит антивирус, это не повод срывать запуск
        try { fs.unlinkSync(info.downloadPath); } catch (_) {}
        if (restoreStartMode) {
            RxFlyout.setUIStartMode(false);
            RxFlyout.changeMode("idle");
        }
        RxToasts.create(`Java ${version}`, "info", MESSAGES.java.installed);
        return true;
    }

    // Инициализация директории
    static init = () => {
        javaInstallationDirectory = path.join(GAME_DATA, "javaDownloads");
        RxUtils.createMissingDirectories(javaInstallationDirectory);
        // Не при открытии окна: на каждую Java уходит по три обращения к диску
        setTimeout(RxJavaManager.adoptLegacy, 3000);
    };

    // Java от старых версий лаунчера без квитанции — не скачиваем заново, а принимаем после проверки (один раз за сеанс)
    static adopted = false;
    static adoptLegacy = () => {
        if (RxJavaManager.adopted) return;
        RxJavaManager.adopted = true;
        try {
            fs.readdirSync(javaInstallationDirectory).filter(entry => /^\d+$/.test(entry)).forEach(major => {
                if (require('../runtimeSecurity').adoptLegacyRuntime(path.join(javaInstallationDirectory, major), major)) {
                    RxCollector.writeLog(`Java: Adopted Java ${major} installed by an older launcher`);
                }
            });
        } catch (_) {}
    };

    // Скачанные версии Java — для диагностики и отчётов. Каждый файл здесь не сверяем (это сотни мегабайт на версию,
    // окно замирало на секунды): полная проверка идёт перед запуском игры
    static getLocal = () => {
        RxJavaManager.adoptLegacy();
        const list = fs.existsSync(javaInstallationDirectory) ? fs.readdirSync(javaInstallationDirectory) : [];
        const {readReceipt} = require('../runtimeSecurity');
        return list.filter(entry => {
            if (!/^\d+$/.test(entry)) return false;
            const dir = path.join(javaInstallationDirectory, entry);
            return Boolean(readReceipt(dir, entry) && RxJavaManager.findJava(dir));
        });
    }

    // Проверить, скачана ли требуемая версия Java
    static isInstalled = (version) => {
        return Boolean(this.getPath(String(version)));
    }

    // Получить информацию о Java по версии
    static getByVersion = (javaVersion) => {
        let platformName = "";
        let fileExtension = "";
        let platformArch = "";

        if (process.platform === "win32") {
            platformName = "windows";
            fileExtension = ".zip";
        } else if (process.platform === "linux") {
            platformName = "linux";
            fileExtension = ".tar.gz";
        } else {
            return false;
        }

        if (process.arch === "x64") {
            platformArch = "x64";
        } else if (process.arch === "ia32" || process.arch === "x32") {
            platformArch = "x86";
        } else if (process.arch === 'arm64') {
            platformArch = 'aarch64';
        } else {
            return false;
        }

        if (!/^\d{1,2}$/.test(String(javaVersion))) return false;
        const resultURL = 'https://api.adoptium.net/v3/binary/latest/' + javaVersion + '/ga/'
            + platformName + '/' + platformArch + '/jdk/hotspot/normal/eclipse?project=jdk';

        let filename = "Java-" + javaVersion + "-" + platformArch + fileExtension;
        return {
            url: resultURL,
            filename: filename,
            version: javaVersion,
            platformArch: platformArch,
            platformName: platformName,
            downloadPath: path.join(javaInstallationDirectory, filename),
            unpackPath: path.join(javaInstallationDirectory, javaVersion) + path.sep
        }
    };

    // Получить список доступных на сервере версий Java
    static getDownloadableVersions = async () => {
        let [isSuccess, data] = await RxRequests.get(JAVA_LIST_URL);
        if (isSuccess && data) {
            let availReleases = data.available_releases;
            availReleases.forEach((release, i) => {
                availReleases[i] = release.toString();
            });
            return availReleases;
        }
        return false;
    };

    // Получить путь к скачанной версии Java (возвращает false, если версия не существует)
    // Проверенная Java запоминается на 5 минут, пока java.exe не менялся: за один запуск игры
    // все файлы не пересчитываются дважды, а подмена исполняемого файла сразу ведёт к полной проверке
    static verified = new Map(); // каталог → {at, stamp}
    static stamp = (file) => {
        try { const stat = fs.statSync(file); return `${stat.size}:${stat.mtimeMs}`; } catch (_) { return ""; }
    };

    static dirOf = (javaVersion) => /^\d+$/.test(String(javaVersion)) ? path.join(javaInstallationDirectory, String(javaVersion)) : "";

    // Запомнить каталог как проверенный; возвращает путь к java
    static remember = (dir) => {
        dir = path.join(dir, ".");
        const exe = RxJavaManager.findJava(dir);
        if (exe) RxJavaManager.verified.set(dir, {at: Date.now(), stamp: RxJavaManager.stamp(exe)});
        return exe;
    };

    // Недавно проверенная Java, у которой java.exe не менялся
    static fresh = (dir) => {
        const cached = RxJavaManager.verified.get(dir);
        if (cached && Date.now() - cached.at < 5 * 60e3) {
            const exe = RxJavaManager.findJava(dir);
            if (exe && RxJavaManager.stamp(exe) === cached.stamp) return exe;
        }
        RxJavaManager.verified.delete(dir);
        return false;
    };

    static getPath = (javaVersion) => {
        const dir = RxJavaManager.dirOf(javaVersion);
        if (!dir) return false;
        const exe = RxJavaManager.fresh(dir);
        if (exe) return exe;
        RxJavaManager.adoptLegacy();
        if (!require('../runtimeSecurity').validateRuntime(dir, javaVersion)) return false;
        return RxJavaManager.remember(dir);
    }

    // Полная проверка в фоне; после неё getPath отвечает сразу. Одну и ту же Java два раза одновременно не сверяем
    static checking = new Map();
    static check = async (javaVersion) => {
        const dir = RxJavaManager.dirOf(javaVersion);
        if (!dir) return false;
        const exe = RxJavaManager.fresh(dir);
        if (exe) return exe;
        if (!RxJavaManager.checking.has(dir)) {
            RxJavaManager.adoptLegacy();
            const work = require('../runtimeSecurity').validateRuntimeAsync(dir, javaVersion)
                .then(valid => valid ? RxJavaManager.remember(dir) : false)
                .finally(() => RxJavaManager.checking.delete(dir));
            RxJavaManager.checking.set(dir, work);
        }
        return RxJavaManager.checking.get(dir);
    };

    static findJava = (javaDirPath) => {
        let javaSearchPath1 = path.join(javaDirPath, "bin", "java");
        if (process.platform === "win32") {
            javaSearchPath1 += ".exe";
        }
        if (fs.existsSync(javaDirPath) && fs.lstatSync(javaDirPath).isDirectory()) {
            if (fs.existsSync(javaSearchPath1) && fs.statSync(javaSearchPath1).isFile()) {
                return javaSearchPath1;
            } else {
                let javaReaddir = fs.readdirSync(javaDirPath).filter(name => {
                    const full = path.join(javaDirPath, name);
                    return fs.lstatSync(full).isDirectory() && !fs.lstatSync(full).isSymbolicLink();
                });
                if (javaReaddir.length === 1) {
                    let javaChkPath = path.join(javaDirPath, javaReaddir[0], "bin", "java");
                    if (process.platform === "win32") {
                        javaChkPath += ".exe";
                    }
                    if (fs.existsSync(javaChkPath) && fs.statSync(javaChkPath).isFile()) {
                        return javaChkPath;
                    }
                }
            }
        }
        return false;
    }

    // Версия игры -> версия Java
    static gameVersionToJavaVersion = async (version) => {
        let manifest = await RxVersionsManager.getVersionManifest(version);
        if (manifest !== false) {
            // У старых и сторонних версий поле javaVersion бывает пустым — им подходит Java 8
            return String(manifest.javaVersion?.majorVersion || 8);
        } else {
            return false;
        }
    }
}
