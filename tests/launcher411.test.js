// 4.11: переменные окружения сборки, очистка логов перед mclo.gs, загрузчик Technic-сборки
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {createRequire} = require('node:module');

const root = path.join(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-411-'));
const context = vm.createContext({
    fs, path, crypto, os, Buffer, console, process,
    require: createRequire(path.join(root, 'web/index.ejs')),
    GAME_DATA: temp, USERDATA_PATH: temp, MESSAGES: {},
    RxCollector: {
        writeLog: () => {},
        redact: text => String(text).replace(/(--(?:accessToken|clientId|xuid|session|proxyPass)\s+)(\S+)/g, '$1[REDACTED]')
    },
    RxPrivacy: {maskIfParanoid: text => text},
    RxPacks: {
        isSafePackId: id => /^[A-Za-z0-9_][A-Za-z0-9._+-]*$/.test(String(id)),
        safety: () => require('../modrinthPackSafety')
    },
    RxModMeta: {readEntries: async () => ({})},
    $: () => ({on() {}})
});
const load = (file, names) => vm.runInContext(`${fs.readFileSync(path.join(root, 'web/js', file), 'utf8')};${names.map(name => `this.${name} = ${name};`).join('')}`, context);
load('RxInstanceSettings.js', ['RxInstanceSettings', 'RxTemplates']);
load('RxDiagnostics.js', ['RxDiagnostics']);
load('RxPlatforms.js', ['RxPlatforms']);

(async () => {
    const {RxInstanceSettings, RxDiagnostics, RxPlatforms} = context;

    // ---------- переменные окружения ----------
    assert.deepEqual({...RxInstanceSettings.parseEnv('# comment\nMESA_GL_VERSION_OVERRIDE=4.5\n bad line \n1BAD=x\nKEY = with spaces = ok\n=empty')},
        {MESA_GL_VERSION_OVERRIDE: '4.5', KEY: 'with spaces = ok'});

    // ---------- личные настройки сборки ----------
    assert.equal(RxInstanceSettings.get('pack').javaMode, 'auto');
    RxInstanceSettings.set('pack', {javaMode: 'version', javaVersion: '17', javaPath: 'relative\\java.exe', env: 'A=1'});
    const saved = RxInstanceSettings.get('pack');
    assert.equal(saved.javaMode, 'version');
    assert.equal(saved.javaVersion, '17');
    assert.equal(saved.javaPath, '', 'only absolute Java paths are kept');
    RxInstanceSettings.set('pack', {javaVersion: '99', javaMode: 'evil'});
    assert.equal(RxInstanceSettings.get('pack').javaVersion, '21');
    assert.equal(RxInstanceSettings.get('pack').javaMode, 'auto');
    RxInstanceSettings.copy('pack', 'copy');
    assert.equal(RxInstanceSettings.get('copy').env, 'A=1');
    RxInstanceSettings.remove('pack');
    assert.equal(RxInstanceSettings.get('pack').env, '');
    assert.equal(RxInstanceSettings.set('../evil', {}), false);

    // ---------- очистка логов ----------
    const log = [
        'Setting user: Steve',
        '--accessToken eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlLXNpZ25hdHVyZQ --version 1.21',
        '[CHAT] /login hunter22',
        '[CHAT] /register secret secret',
        'Loading C:\\Users\\Maksim Ivanov\\AppData\\Roaming\\rxclient\\mods\\a.jar',
        'at /home/maksim/.minecraft/mods',
        'Session ID is token:abcdef:1234'
    ].join('\n');
    const clean = RxDiagnostics.redact(log);
    assert.ok(!clean.includes('hunter22') && !clean.includes('secret secret'), 'chat passwords are stripped');
    assert.ok(!clean.includes('eyJhbGci'), 'tokens are stripped');
    assert.ok(!clean.includes('Maksim Ivanov') && !clean.includes('/home/maksim'), 'user names in paths are stripped');
    assert.ok(!clean.includes('abcdef:1234'));
    assert.ok(clean.includes('Setting user: Steve') && clean.includes('<user>'));
    assert.equal(RxDiagnostics.trim(Array.from({length: 30000}, (_, i) => `line ${i}`).join('\n')).split('\n').length, RxDiagnostics.MAX_LINES);
    assert.ok(RxDiagnostics.trim(Array.from({length: 30000}, (_, i) => `line ${i}`).join('\n')).endsWith('line 29999'), 'the end of the log is kept');

    // ---------- загрузчик Technic-сборки ----------
    const pack = path.join(temp, 'technic');
    fs.mkdirSync(path.join(pack, 'bin'), {recursive: true});
    fs.writeFileSync(path.join(pack, 'bin', 'version.json'), JSON.stringify({libraries: [{name: 'net.minecraftforge:forge:1.12.2-14.23.5.2860'}]}));
    assert.deepEqual({...await RxPlatforms.technicLoader(pack)}, {type: 'forge', version: '14.23.5.2860'});
    fs.writeFileSync(path.join(pack, 'bin', 'version.json'), JSON.stringify({libraries: [{name: 'net.fabricmc:fabric-loader:0.16.9'}]}));
    assert.deepEqual({...await RxPlatforms.technicLoader(pack)}, {type: 'fabric', version: '0.16.9'});
    fs.rmSync(path.join(pack, 'bin', 'version.json'));
    assert.deepEqual({...await RxPlatforms.technicLoader(pack, '10.13.4.1614')}, {type: 'forge', version: '10.13.4.1614'});
    assert.equal((await RxPlatforms.technicLoader(pack)).type, 'vanilla');

    // Пул запросов держит не больше limit одновременно и не роняет всё из-за одной ошибки
    let active = 0, peak = 0;
    const results = await RxPlatforms.mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
        active++; peak = Math.max(peak, active);
        await new Promise(resolve => setTimeout(resolve, 5));
        active--;
        if (n === 3) throw new Error('fail');
        return n;
    });
    assert.equal(peak, 2);
    assert.deepEqual([...results], [1, 2, 4, 5, 6]);

    fs.rmSync(temp, {recursive: true, force: true});
    console.log('4.11 instance settings, log redaction and Technic loader tests passed');
})().catch(error => {
    console.error(error);
    process.exit(1);
});
