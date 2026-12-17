// Тесты фич v5.3.0:
// 1) Облачная синхронизация статистики, бэкап/восстановление (слияние без потери прогресса), публичная карточка и лидерборд;
// 2) Предзапускная проверка зависимостей/конфликтов, маппинг Modrinth-слагов и автоустановка/отключение в 1 клик;
// 3) Живая автосинхронизация сборок по коду RXS-... в связке с RxTunnel (публикация, diff, безопасный перенос удалённых модов).
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "rx-v530-"));
const plain = v => JSON.parse(JSON.stringify(v));
const load = (name, globals = {}) => {
    const src = fs.readFileSync(path.join(root, "web", "js", `${name}.js`), "utf8");
    const ctx = vm.createContext({console, Buffer, Date, Math, JSON, Map, Set, URL, URLSearchParams, crypto, path, fs, require, ...globals});
    vm.runInContext(`${src}\nthis.${name} = ${name};`, ctx, {filename: `${name}.js`});
    return ctx[name];
};

(async () => {
    try {
        // ---------- 1. Облачная статистика и восстановление ----------
        const userData = path.join(temp, "userdata");
        fs.mkdirSync(userData, {recursive: true});
        const cfgStore = {theme: "dark", autoMemory: true, statsPublicCard: true};
        const savedServers = [{name: "FunTime", ip: "play.funtime.su"}];
        const apiCalls = [];
        const Stats = load("RxPlayStats", {
            SITE_URL: "https://rxlauncher.xyz",
            USERDATA_PATH: userData,
            setInterval: () => 1, clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
            document: {dispatchEvent() {}},
            CustomEvent: class { constructor(type) { this.type = type; } },
            RxCollector: {writeLog() {}},
            RxConfig: {read: (k, d) => (k in cfgStore ? cfgStore[k] : d), write: (k, v) => { cfgStore[k] = v; }},
            RxMinecraftServers: {
                getSavedServers: () => savedServers,
                add: (srv) => savedServers.push(srv)
            },
            RxAccount: {
                user: {nick: "StevePro"},
                isLoggedIn: () => true,
                call: async (route, body) => {
                    apiCalls.push({route, body});
                    if (route === "stats/sync") return {ok: true, stats: body, publicUrl: "https://rxlauncher.xyz/u/StevePro"};
                    if (route === "stats/backup") {
                        return {
                            ok: true,
                            stats: {updated: 1734450000000},
                            backup: {
                                v: 1,
                                stats: {
                                    totals: {playSeconds: 7200, sessions: 5, kills: 42, deaths: 8, bestKillStreak: 11},
                                    dimensions: {
                                        versions: {"fabric-1.21.4": {name: "fabric-1.21.4", playSeconds: 7200, sessions: 5, kills: 42, deaths: 8, bestKillStreak: 11, lastPlayed: 1734450000000}},
                                        nicknames: {"stevepro": {name: "StevePro", playSeconds: 7200, sessions: 5, kills: 42, deaths: 8, bestKillStreak: 11, lastPlayed: 1734450000000}},
                                        servers: {"mc.holyworld.ru": {name: "mc.holyworld.ru", playSeconds: 3600, sessions: 2, kills: 20, deaths: 3, bestKillStreak: 9, lastPlayed: 1734450000000}},
                                        worlds: {}
                                    },
                                    days: {"2026-12-17": {playSeconds: 3600, sessions: 2, kills: 20, deaths: 3, bestKillStreak: 9}},
                                    sessions: [{id: "cloud-sess-1", versionId: "fabric-1.21.4", nickname: "StevePro", startedAt: 1734440000000, endedAt: 1734443600000, playSeconds: 3600, kills: 20, deaths: 3, bestKillStreak: 9}]
                                },
                                settings: {theme: "midnight", xmxMemory: 6144, ignoredSecretKey: "nope"},
                                servers: [{name: "HolyWorld", ip: "mc.holyworld.ru"}, {name: "FunTime", ip: "play.funtime.su"}]
                            }
                        };
                    }
                    if (route === "stats/leaderboard") return {ok: true, entries: [{nick: "StevePro", kills: 42, kd: 5.25}]};
                    return {ok: true};
                }
            }
        });

        assert.equal(Stats.publicProfileUrl(), "https://rxlauncher.xyz/u/StevePro");
        const syncRes = await Stats.syncCloud({includeBackup: true, quiet: true});
        assert.equal(syncRes.ok, true);
        assert.equal(apiCalls[0].route, "stats/sync");
        assert.ok(apiCalls[0].body.backup && apiCalls[0].body.backup.v === 1, "cloud backup must be included");

        const restoreRes = await Stats.restoreCloud();
        assert.equal(restoreRes.restored, true);
        assert.equal(restoreRes.sessions, 1);
        assert.equal(restoreRes.servers, 1, "duplicate server must not be re-added");
        assert.equal(Stats.data.totals.kills, 42);
        assert.equal(Stats.data.totals.bestKillStreak, 11);
        assert.equal(cfgStore.theme, "midnight");
        assert.equal(cfgStore.ignoredSecretKey, undefined, "non-allowlisted setting keys must be ignored");

        const lb = await Stats.fetchLeaderboard();
        assert.equal(lb.entries.length, 1);

        // ---------- 2. Предзапускная проверка и автоустановка зависимостей ----------
        const modsDir = path.join(temp, "instance", "mods");
        fs.mkdirSync(modsDir, {recursive: true});
        fs.writeFileSync(path.join(modsDir, "broken-forge.jar"), "PK\x03\x04");
        const installedDeps = [];
        const LaunchCheck = load("RxLaunchCheck", {
            RxConfig: {read: (_k, d) => d},
            RxCollector: {writeLog() {}},
            RxModsManager: {getContext: () => ({versionId: "fabric-1.21.4", loader: "fabric", modsPath: modsDir, gameRoot: path.join(temp, "instance"), packId: null})},
            RxModMeta: {getTarget: () => ({loader: "fabric", mcText: "1.21.4"})},
            RxCrashAnalyzer: {
                loadMods: async () => ({
                    entries: [
                        {
                            fileName: "sodium-extra.jar", enabled: true, meta: {name: "Sodium Extra"},
                            compat: {verdict: "error", checks: [
                                {level: "error", text: "Missing fabric-resource-loader-v0", dependency: "fabric-resource-loader-v0"},
                                {level: "error", text: "Missing cloth-config2", dependency: "cloth-config2"}
                            ]}
                        },
                        {
                            fileName: "broken-forge.jar", enabled: true, meta: {name: "Broken Forge Mod"},
                            compat: {verdict: "error", checks: [{level: "error", text: "Wrong loader Forge"}]}
                        }
                    ]
                })
            },
            RxModrinthCatalog: {
                installByName: async (slug) => {
                    installedDeps.push(slug);
                    return [`${slug}.jar`];
                }
            }
        });

        assert.equal(LaunchCheck.resolveDepSlug("fabric-resource-loader-v0"), "fabric-api");
        assert.equal(LaunchCheck.resolveDepSlug("cloth-config2"), "cloth-config");
        assert.equal(LaunchCheck.resolveDepSlug("yet_another_config_lib_v3"), "yacl");
        assert.equal(LaunchCheck.resolveDepSlug("kotlinforforge"), "kotlin-for-forge");

        const analysis = await LaunchCheck.analyze("fabric-1.21.4");
        assert.equal(analysis.problems.length, 2);
        assert.deepEqual(plain(analysis.missingDeps.map(d => d.slug).sort()), ["cloth-config", "fabric-api"]);
        assert.deepEqual(plain(analysis.incompatibleFiles), ["broken-forge.jar"]);

        const depInstall = await LaunchCheck.installMissingDeps("fabric-1.21.4");
        assert.deepEqual(plain(depInstall.failed), []);
        assert.deepEqual(plain(installedDeps.sort()), ["cloth-config", "fabric-api"]);

        const disabled = LaunchCheck.disableIncompatible("fabric-1.21.4", ["broken-forge.jar", "../evil.jar"]);
        assert.deepEqual(plain(disabled), ["broken-forge.jar"]);
        assert.ok(fs.existsSync(path.join(modsDir, "broken-forge.jar.disabled")));

        // ---------- 3. Живая автосинхронизация сборок (RXS-код + RxTunnel) ----------
        const gameData = path.join(temp, "gamedata");
        const packId = "smp-friends";
        const packRoot = path.join(gameData, "modpacks", packId);
        fs.mkdirSync(path.join(packRoot, "mods"), {recursive: true});
        fs.writeFileSync(path.join(packRoot, "mods", "old-mod.jar"), "old");
        let manifest = {
            id: packId,
            displayName: "SMP Friends",
            baseVersion: {full: "fabric-1.21.4", type: "fabric", number: "1.21.4", loaderVersion: "0.16.9"},
            files: [{path: "mods/old-mod.jar", name: "old-mod.jar", url: "https://cdn.modrinth.com/old.jar", hashes: {}, size: 3}],
            source: {provider: "share", server: ""},
            syncPack: {code: "RXS-7K4M9P", role: "client", revision: 1, autoSync: true}
        };
        let verifiedCount = 0;
        let scannedCount = 0;
        const Share = load("RxShare", {
            GAME_DATA: gameData,
            SITE_URL: "https://rxlauncher.xyz",
            MESSAGES: {together: {syncedToast: "Synced #{0}"}},
            RxCollector: {writeLog() {}},
            RxToasts: {create() {}},
            RxFlyout: {changeMode: async () => {}},
            RxModScan: {reviewInstalled: async () => { scannedCount++; }},
            RxMinecraftServers: {normalizeAddress: (s) => s.toLowerCase()},
            RxPacks: {
                getModpackManifest: (id) => id === packId ? manifest : null,
                writeModpackManifest: (_id, next) => { manifest = next; },
                verifyAndInstall: async () => { verifiedCount++; return true; }
            },
            RxHttp: {
                json: async (url) => {
                    if (url.includes("/api/syncpack/get")) {
                        return {
                            ok: true, code: "RXS-7K4M9P", ownerNick: "HostUser", name: "SMP Friends", revision: 2,
                            payload: {v: 1, g: "1.21.4", l: "fabric", lv: "0.16.9", m: ["AANobbMI"], r: [], s: [], sv: "rxlauncher.xyz:25544"}
                        };
                    }
                    if (url.includes("/versions?ids=")) {
                        return [{
                            id: "AANobbMI", name: "Sodium",
                            files: [{primary: true, filename: "sodium.jar", url: "https://cdn.modrinth.com/sodium.jar", hashes: {sha1: "abc"}, size: 123}]
                        }];
                    }
                    return {};
                }
            }
        });

        assert.equal(Share.extractSyncCode("Заходи к нам! Код: rxs-7k4m9p"), "RXS-7K4M9P");
        const req = {server: ""};
        const syncPackRes = await Share.syncBeforeLaunch(`pack-${packId}`, req);
        assert.equal(syncPackRes.updated, true);
        assert.equal(syncPackRes.revision, 2);
        assert.equal(syncPackRes.added, 1);
        assert.equal(syncPackRes.removed, 1);
        assert.equal(req.server, "rxlauncher.xyz:25544", "RxTunnel address from host must auto-fill launch request");
        assert.equal(verifiedCount, 1);
        assert.equal(scannedCount, 1);
        assert.equal(manifest.syncPack.revision, 2);
        assert.ok(!fs.existsSync(path.join(packRoot, "mods", "old-mod.jar")), "removed mod must be moved out of mods/");
        assert.equal(fs.readdirSync(path.join(packRoot, ".rx-sync-removed")).length, 1, "removed mod must be safely preserved in .rx-sync-removed/");

        // Повторный запуск на той же ревизии #2 — мгновенный пропуск без перекачивания
        const secondSync = await Share.syncBeforeLaunch(`pack-${packId}`, {server: ""});
        assert.equal(secondSync.updated, false);
        assert.equal(verifiedCount, 1);

        console.log("v5.3.0 features tests passed");
    } finally {
        fs.rmSync(temp, {recursive: true, force: true});
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
