class RxAssets {
    // Скачать/перенести нужный файл OptiFine
    static isValidOptiFineJar = (filePath) => {
        let descriptor;
        try {
            const stat = fs.statSync(filePath);
            if (!stat.isFile() || stat.size < 100 * 1024) return false;

            const header = Buffer.alloc(4);
            descriptor = fs.openSync(filePath, "r");
            if (fs.readSync(descriptor, header, 0, header.length, 0) !== header.length) return false;
            if (header[0] !== 0x50 || header[1] !== 0x4b || header[2] !== 0x03 || header[3] !== 0x04) return false;

            const tailLength = Math.min(stat.size, 65557);
            const tail = Buffer.alloc(tailLength);
            if (fs.readSync(descriptor, tail, 0, tailLength, stat.size - tailLength) !== tailLength) return false;
            return tail.indexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])) !== -1;
        } catch (_) {
            return false;
        } finally {
            if (typeof descriptor === "number") {
                try { fs.closeSync(descriptor); } catch (_) {}
            }
        }
    }

    static removeFileQuietly = (filePath) => {
        try {
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        } catch (_) {}
    }

    static setupOptiFine = async (ofVersion, gamePath) => {
        let temporaryPath = false;
        try {
            const entry = await RxVersionsManager.getOptiFineEntry(ofVersion);
            if (!entry) {
                RxCollector.writeLog(`OF: No supported OptiFine release [version=${ofVersion}]`);
                return false;
            }

            const ofCacheDirname = path.join(GAME_DATA, "cache", "of");
            const ofCachePath = path.join(ofCacheDirname, entry.file);
            const ofPathDirname = path.join(gamePath, "mods");
            const ofPath = path.join(ofPathDirname, entry.file);

            fs.mkdirSync(ofCacheDirname, {recursive: true});
            fs.mkdirSync(ofPathDirname, {recursive: true});

            if (RxAssets.isValidOptiFineJar(ofCachePath)) {
                RxAssets.removeFileQuietly(ofPath);
                fs.copyFileSync(ofCachePath, ofPath);
                const copied = RxAssets.isValidOptiFineJar(ofPath);
                RxCollector.writeLog(`OF: Using verified cached file [success=${copied}]`);
                return copied;
            }

            RxAssets.removeFileQuietly(ofCachePath);
            const resolved = await RxVersionsManager.resolveOptiFineDownload(ofVersion);
            if (!resolved?.url || resolved.file !== entry.file) {
                RxCollector.writeLog(`OF: Failed to resolve official download [version=${ofVersion}]`);
                return false;
            }

            temporaryPath = `${ofCachePath}.${typeof process !== "undefined" ? process.pid : "rx"}.part`;
            RxAssets.removeFileQuietly(temporaryPath);
            RxCollector.writeLog(`OF: Starting official file download [url=${resolved.url}]`);

            const dlResult = await RxDownloader.downloadFile(
                resolved.url,
                temporaryPath,
                `OptiFine ${ofVersion}`,
                true
            );
            await new Promise(resolve => setTimeout(resolve, 0));
            if (!dlResult || !RxAssets.isValidOptiFineJar(temporaryPath)) {
                RxCollector.writeLog(`OF: Downloaded file is missing or is not a valid JAR`);
                return false;
            }

            fs.renameSync(temporaryPath, ofCachePath);
            temporaryPath = false;
            fs.copyFileSync(ofCachePath, ofPath);
            if (!RxAssets.isValidOptiFineJar(ofPath)) {
                RxAssets.removeFileQuietly(ofPath);
                RxCollector.writeLog(`OF: Failed to verify copied mod file`);
                return false;
            }

            RxCollector.writeLog(`OF: Copying verified JAR to mods done`);
            return true;
        } catch (error) {
            RxCollector.writeLog(`OF: Setup failed [error=${error.message}]`);
            return false;
        } finally {
            if (temporaryPath) RxAssets.removeFileQuietly(temporaryPath);
        }
    }

    // Удалить OptiFine (после завершения игры)
    static removeOptiFine = (ofVersion, gamePath) => {
        const entry = RxVersionsManager.getCachedOptiFineEntry(ofVersion);
        if (!entry) return false;
        const ofPath = path.join(gamePath, "mods", entry.file);

        if(fs.existsSync(ofPath)){
            RxCollector.writeLog(`OF: OptiFine found in mods, removing...`);
            try {
                fs.unlinkSync(ofPath);
            } catch (error) {
                RxCollector.writeLog(`OF: Failed to remove OptiFine [error=${error.message}]`);
                return false;
            }
        }
        return true;
    }
}
