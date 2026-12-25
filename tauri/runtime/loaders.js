// Замена tomate-loaders в интерфейсе: списки версий (сеть — через ядро). Установку и конфиг запуска
// делает ядро (generate-mclc-config → loaders.rs)
const bridge = require("./bridge");
const {Buffer} = require("buffer");
// Свой номер у каждого запроса: с общим 0 параллельные запросы отменяли друг друга в ядре.
// Диапазон отдельный, чтобы не пересечься с RxHttp.nextId и соседним модулем
let nextRequestId = 1e12;

const getOnce = async (url, maxBytes) => {
    const {value, payload} = await bridge.call("http.request", {id: nextRequestId++, url, method: "GET", timeout: 45000, maxBytes, compress: true, headers: {"User-Agent": "RxLauncher (https://rxlauncher.xyz)"}});
    if (value.status < 200 || value.status >= 300) throw Object.assign(new Error(`HTTP ${value.status}`), {status: value.status});
    return Buffer.from(payload).toString("utf8");
};
// Списки версий — через те же источники, что и файлы игры: если Mojang или Fabric не открываются, берём с зеркала
const get = async (url, maxBytes = 32 * 1024 * 1024) => {
    const urls = typeof RxGameFiles !== "undefined" ? RxGameFiles.urls(url) : [url];
    let last;
    for (const candidate of urls) {
        try {
            return await getOnce(candidate, maxBytes);
        } catch (error) {
            last = error;
        }
    }
    throw last;
};
const getJson = async url => JSON.parse(await get(url));
const xmlVersions = xml => [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map(match => match[1].trim());
// Номер NeoForge → версия Minecraft: 21.1.77 → 1.21.1, 21.0.167 → 1.21. С 2026 года игра нумеруется по годам: 26.1.2.5 → 26.1.2, 26.1.0.7 → 26.1
const neoForgeGame = version => {
    const [major, minor, patch] = version.split(".");
    const tail = value => value && value !== "0" ? `.${value}` : "";
    return Number(major) >= 26 ? `${major}.${minor}${tail(patch)}` : `1.${major}${tail(minor)}`;
};
const unique = list => [...new Set(list)].map(version => ({version, stable: true}));
const configViaCore = type => async ({gameVersion, rootPath}) => bridge.value("ipc", {channel: "generate-mclc-config", args: [{type, version: gameVersion, gameData: rootPath}]});

module.exports = {
    neoForgeGame,
    vanilla: {
        id: "vanilla",
        getVersionManifest: () => getJson("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"),
        getMCLCLaunchConfig: configViaCore("vanilla")
    },
    fabric: {
        id: "fabric",
        listSupportedVersions: () => getJson("https://meta.fabricmc.net/v2/versions/game"),
        getMCLCLaunchConfig: configViaCore("fabric")
    },
    quilt: {
        id: "quilt",
        listSupportedVersions: () => getJson("https://meta.quiltmc.org/v3/versions/game"),
        getMCLCLaunchConfig: configViaCore("quilt")
    },
    forge: {
        id: "forge",
        listSupportedVersions: async () => unique(xmlVersions(await get("https://maven.minecraftforge.net/net/minecraftforge/forge/maven-metadata.xml")).map(version => version.split("-")[0])),
        getMCLCLaunchConfig: configViaCore("forge")
    },
    neoforge: {
        id: "neoforge",
        listSupportedVersions: async () => unique(xmlVersions(await get("https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml"))
            .filter(version => /^\d+(\.\d+)+$/.test(version))
            .map(neoForgeGame)),
        getMCLCLaunchConfig: configViaCore("neoforge")
    },
    liner: {id: "liner"}
};
