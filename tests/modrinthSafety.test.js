const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {createRequire} = require('node:module');
const fsExtra = require('fs-extra');
const safety = require('../modrinthPackSafety');

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-mrpack-'));
const requireFromRenderer = createRequire(path.join(__dirname, '..', 'web/index.ejs'));
let failIndexCopy = true;
const context = vm.createContext({
    fs, path, crypto, fsExtra, GAME_DATA: fixture, require: requireFromRenderer,
    fsPromises: {
        copyFile: async (from, to) => {
            if (failIndexCopy && from.endsWith('modrinth.index.json') && to.endsWith('modrinth.index.json')) throw new Error('simulated disk error');
            return fs.promises.copyFile(from, to);
        },
        rm: fs.promises.rm
    },
    RxCollector: {writeLog: () => {}},
    RxToasts: {create: () => {}},
    RxUtils: {translit: value => value},
    console
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web/js/RxPacks.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web/js/RxSnapshots.js'), 'utf8') + ';this.RxSnapshots = RxSnapshots; this.RxModLocks = RxModLocks;', context);
const RxSnapshots = context.RxSnapshots;
const RxPacks = vm.runInContext('RxPacks', context);
const valid = {
    name: 'Example', versionId: '1.0', dependencies: {minecraft: '1.20.1'},
    files: [{path: 'mods/example.jar', downloads: ['https://cdn.modrinth.com/data/example.jar'],
        hashes: {sha1: 'a'.repeat(40)}, fileSize: 10}]
};

(async () => {
    try {
        assert.equal(RxPacks.parseModrinthIndex(valid).files[0].name, 'example.jar');
        for (const badPath of ['../saves/world.dat', 'saves/world/level.dat', 'C:\\outside.txt',
            'mods/CON.jar', 'mods/bad.', 'manifest.json']) {
            const pack = {...valid, files: [{...valid.files[0], path: badPath}]};
            assert.throws(() => RxPacks.parseModrinthIndex(pack), /path|data|Invalid/i, badPath);
        }
        assert.throws(() => RxPacks.parseModrinthIndex({...valid, files: [valid.files[0], valid.files[0]]}), /Duplicate/);
        assert.throws(() => RxPacks.parseModrinthIndex({...valid, files: [{...valid.files[0], hashes: {}}]}), /hash/);
        assert.throws(() => safety.safePackUrl('https://127.0.0.1/a.jar'), /local network/);

        const root = path.join(fixture, 'modpacks');
        const pack = path.join(root, 'existing');
        const temporary = path.join(root, '.rx-test-unpack');
        fs.mkdirSync(path.join(pack, 'mods'), {recursive: true});
        fs.mkdirSync(path.join(pack, 'config'), {recursive: true});
        fs.mkdirSync(path.join(pack, 'saves', 'MyWorld'), {recursive: true});
        fs.mkdirSync(path.join(temporary, 'overrides', 'config'), {recursive: true});
        fs.writeFileSync(path.join(pack, 'mods', 'old.jar'), 'old mod');
        fs.writeFileSync(path.join(pack, 'config', 'settings.txt'), 'old config');
        fs.writeFileSync(path.join(pack, 'saves', 'MyWorld', 'level.dat'), 'world');
        fs.writeFileSync(path.join(pack, 'manifest.json'), JSON.stringify({
            id: 'existing', displayName: 'Existing', files: [{path: 'mods/old.jar'}], source: {packName: 'Old', packVersion: '1'}
        }));
        fs.writeFileSync(path.join(pack, 'modrinth.index.json'), 'old index');
        fs.writeFileSync(path.join(temporary, 'overrides', 'config', 'settings.txt'), 'new config');
        fs.writeFileSync(path.join(temporary, 'modrinth.index.json'), JSON.stringify(valid));
        RxPacks.unpackModrinthPack = async () => ({
            decompPath: temporary, indexPath: path.join(temporary, 'modrinth.index.json'),
            index: valid, files: [], baseVersion: {full: 'vanilla-1.20.1', type: 'vanilla', number: '1.20.1'}
        });
        assert.equal(await RxPacks.updateModrinthPack('existing', 'unused.mrpack'), false);
        assert.equal(fs.readFileSync(path.join(pack, 'mods', 'old.jar'), 'utf8'), 'old mod');
        assert.equal(fs.readFileSync(path.join(pack, 'config', 'settings.txt'), 'utf8'), 'old config');
        assert.equal(fs.readFileSync(path.join(pack, 'saves', 'MyWorld', 'level.dat'), 'utf8'), 'world');
        assert.equal(fs.readFileSync(path.join(pack, 'modrinth.index.json'), 'utf8'), 'old index');
        assert.equal(JSON.parse(fs.readFileSync(path.join(pack, 'manifest.json'))).displayName, 'Existing');
        assert.equal(fs.existsSync(temporary), false);
        failIndexCopy = false;
        fs.mkdirSync(path.join(temporary, 'overrides', 'config'), {recursive: true});
        fs.writeFileSync(path.join(temporary, 'overrides', 'config', 'settings.txt'), 'new config');
        fs.writeFileSync(path.join(temporary, 'modrinth.index.json'), JSON.stringify(valid));
        assert.equal(await RxPacks.updateModrinthPack('existing', 'unused.mrpack'), true);
        assert.equal(fs.readFileSync(path.join(pack, 'config', 'settings.txt'), 'utf8'), 'new config');
        assert.equal(fs.readFileSync(path.join(pack, 'saves', 'MyWorld', 'level.dat'), 'utf8'), 'world');
        assert.equal(fs.existsSync(path.join(pack, 'mods', 'old.jar')), false);
        // Убранные файлы и старые настройки лежат в снимке; откат возвращает сборку как была
        const snapshots = RxSnapshots.list(pack);
        assert.equal(snapshots.length, 1, 'the failed update left no snapshot, the successful one did');
        assert.equal(snapshots[0].kind, 'pack');
        assert.ok(fs.existsSync(path.join(snapshots[0].dir, 'files', 'mods', 'old.jar')));
        assert.ok(snapshots[0].replaced.includes('config/settings.txt'));
        assert.equal(await RxSnapshots.rollback(pack, snapshots[0].id), true);
        assert.equal(fs.readFileSync(path.join(pack, 'mods', 'old.jar'), 'utf8'), 'old mod');
        assert.equal(fs.readFileSync(path.join(pack, 'config', 'settings.txt'), 'utf8'), 'old config');
        assert.equal(fs.readFileSync(path.join(pack, 'modrinth.index.json'), 'utf8'), 'old index');
        assert.equal(JSON.parse(fs.readFileSync(path.join(pack, 'manifest.json'))).displayName, 'Existing');
        assert.equal(fs.readFileSync(path.join(pack, 'saves', 'MyWorld', 'level.dat'), 'utf8'), 'world');
        // Сам откат тоже можно отменить
        const undo = RxSnapshots.list(pack);
        assert.equal(undo.length, 1);
        assert.equal(undo[0].kind, 'rollback');
        assert.equal(await RxSnapshots.rollback(pack, undo[0].id), true);
        assert.equal(fs.readFileSync(path.join(pack, 'config', 'settings.txt'), 'utf8'), 'new config');
        assert.equal(fs.existsSync(path.join(pack, 'mods', 'old.jar')), false);
        // Неполный снимок и ошибка записи не должны менять текущие файлы.
        const scratch = path.join(fixture, 'rollback-fault');
        fs.mkdirSync(scratch);
        const broken = RxSnapshots.begin(scratch, {kind: 'mods'});
        const paths = ['first.jar', 'second.jar', 'added.jar'].map(name => path.join(scratch, name));
        for (const file of paths.slice(0, 2)) {
            fs.writeFileSync(file, 'previous');
            RxSnapshots.keepCopy(broken, file);
        }
        for (const file of paths) fs.writeFileSync(file, 'current');
        RxSnapshots.added(broken, paths[2]);
        RxSnapshots.commit(broken);
        const source = path.join(broken.dir, 'files', 'second.jar');
        fs.unlinkSync(source);
        await assert.rejects(RxSnapshots.rollback(scratch, broken.id));
        for (const file of paths) assert.equal(fs.readFileSync(file, 'utf8'), 'current');
        fs.writeFileSync(source, 'previous');
        context.fs = {...fs, copyFileSync(from, to) {
            if (from === source && to === paths[1]) {
                fs.writeFileSync(to, 'partial');
                throw new Error('simulated disk full');
            }
            return fs.copyFileSync(from, to);
        }};
        await assert.rejects(RxSnapshots.rollback(scratch, broken.id), /simulated disk full/);
        for (const file of paths) assert.equal(fs.readFileSync(file, 'utf8'), 'current');
        assert.equal(RxSnapshots.list(scratch).length, 1);
        context.fs = fs;
        assert.equal(await RxSnapshots.rollback(scratch, broken.id), true);
        for (const file of paths.slice(0, 2)) assert.equal(fs.readFileSync(file, 'utf8'), 'previous');
        assert.equal(fs.existsSync(paths[2]), false);
        assert.equal(await RxSnapshots.rollback(scratch, RxSnapshots.list(scratch)[0].id), true);
        for (const file of paths) assert.equal(fs.readFileSync(file, 'utf8'), 'current');

        // Путь из снимка не может выйти за папку сборки.
        assert.throws(() => RxSnapshots.target(pack, '../outside.txt'), /Unsafe/);
        assert.throws(() => RxSnapshots.target(pack, 'rx-snapshots/x/snapshot.json'), /Unsafe/);
        // Заблокированный мод: ключ по ID мода, проекту Modrinth или имени файла
        context.RxModLocks.toggle(pack, {id: 'sodium', project: 'AANobbMI', fileName: 'sodium-0.5.jar.disabled', name: 'Sodium'});
        assert.equal(context.RxModLocks.isLocked(pack, {fileName: 'sodium-0.5.jar'}), true);
        assert.equal(context.RxModLocks.isLocked(pack, {id: 'sodium', fileName: 'sodium-0.6.jar'}), true);
        assert.equal(context.RxModLocks.isLocked(pack, {project: 'AANobbMI'}), true);
        assert.equal(context.RxModLocks.isLocked(pack, {id: 'lithium', fileName: 'lithium.jar'}), false);
        assert.equal(context.RxModLocks.projectOfUrl('https://cdn.modrinth.com/data/AANobbMI/versions/x/sodium.jar'), 'AANobbMI');
        assert.equal(context.RxModLocks.toggle(pack, {id: 'sodium'}), false, 'second toggle unlocks');
        console.log('Modrinth index validation, path checks, successful update and rollback tests passed');
    } finally {
        fs.rmSync(fixture, {recursive: true, force: true});
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
