'use strict';
// Архив отладки: имя компьютера, домашняя папка и ID лаунчера не попадают в него никогда
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const web = name => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', `${name}.js`), 'utf8');

const HOME = 'C:\\Users\\Иван Петров';
const HOST = 'DESKTOP-7QX1';
const ID = '3f0c5a4e-1111-4222-8333-944445555666';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-debug-'));
const archives = [];
const config = {anonymousInstallId: ID, downloadsPath: `${HOME}\\Downloads`, lessDataCollection: false};
const context = vm.createContext({
    console, Date, JSON, Math, Set, String, RegExp, Object, Promise,
    fs, path,
    os: {homedir: () => HOME, hostname: () => HOST, cpus: () => [{model: 'CPU'}], totalmem: () => 1024 ** 3, arch: () => 'x64', release: () => '10'},
    process: {versions: {rxlauncher: '5'}},
    window: {localStorage: {last: JSON.stringify({dir: `${HOME}\\Desktop`, host: HOST})}},
    global: {IS_PORTABLE: true},
    USERDATA_PATH: temp, LAUNCHER_VERSION: '5.4.0',
    LAST_LOG: `start ${HOME}\\AppData\\Roaming\\rxclient\nhost ${HOST} c:/users/иван петров/x and C:\\Users\\Other\\y ${ID}`,
    openExternal: () => {},
    RxConfig: {read: (key, fallback) => config[key] ?? fallback, readConfig: () => ({...config})},
    RxJavaManager: {getLocal: () => []}, RxPacks: {getPacksList: () => []}, RxGameLogs: {latestFile: () => null},
    RxUtils: {compressDirectory: async (zip, dir) => {
        archives.push({zip, files: Object.fromEntries(fs.readdirSync(dir).map(name => [name, fs.readFileSync(path.join(dir, name), 'utf8')]))});
    }}
});
for (const name of ['RxPrivacy', 'RxCollector']) vm.runInContext(`${web(name)}\nthis.${name} = ${name};`, context, {filename: `${name}.js`});

(async () => {
    assert.equal(context.RxPrivacy.isParanoid(), false, 'the check is for the usual mode');
    await context.RxCollector.collectDebugData();
    assert.equal(archives.length, 1);
    const {zip, files} = archives[0];
    assert.match(path.basename(zip), /^RxLauncher-debug-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.zip$/, 'no computer id in the file name');
    assert.deepEqual(Object.keys(files).sort(), ['data.json', 'last.log', 'localStorage', 'timestamp']);
    for (const [name, text] of Object.entries(files)) {
        for (const secret of ['Иван', 'Петров', 'петров', HOST, ID, 'Other']) assert.ok(!text.includes(secret), `${name} still has ${secret}: ${text}`);
    }
    const data = JSON.parse(files['data.json']);
    for (const key of ['hostName', 'homeDir', 'uniqueId']) assert.equal(key in data, false, key);
    assert.equal(data.settings.downloadsPath, '%USERPROFILE%\\Downloads', 'the path stays readable');
    assert.match(files['last.log'], /start %USERPROFILE%\\AppData\\Roaming\\rxclient/);
    assert.deepEqual(fs.readdirSync(temp), [], 'the temporary folder is removed');
    fs.rmSync(temp, {recursive: true, force: true});
    console.log('Debug archive privacy tests passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
