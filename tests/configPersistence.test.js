const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rx-config-test-"));
const config = path.join(dir, "config.json");
const source = fs.readFileSync(path.join(__dirname, "../web/js/RxConfig.js"), "utf8");
const initial = JSON.stringify({accounts: ["fixture"], multiplayerFix: true, theme: {color: "blue"}});
const load = io => vm.runInNewContext(source + "\nRxConfig", {fs: io, path, crypto, CONFIG_PATH: config, console: {warn() {}}});

try {
    fs.writeFileSync(config, initial);
    const io = {...fs, readFileSync() { throw Object.assign(new Error("locked"), {code: "EBUSY"}); }};
    const app = load(io);
    assert.equal(fs.readFileSync(config, "utf8"), initial);
    assert.equal(app.write("volume", 42), false);
    assert.deepEqual(fs.readdirSync(dir), ["config.json"]);
    io.readFileSync = fs.readFileSync;
    assert.equal(app.write("volume", 42), true);
    const saved = fs.readFileSync(config, "utf8");
    assert.deepEqual(JSON.parse(saved).accounts, ["fixture"]);
    assert.equal(JSON.parse(saved).networkCompatibilityMode, true);
    assert.equal(JSON.parse(saved).theme.mode, "dark");

    io.writeFileSync = (file, data) => {
        fs.writeFileSync(file, data.slice(0, 7));
        throw new Error("simulated disk full");
    };
    assert.throws(() => app.write("volume", 0), /disk full/);
    assert.equal(fs.readFileSync(config, "utf8"), saved);
    assert.equal(app.read("volume"), 42);
    assert.deepEqual(fs.readdirSync(dir), ["config.json"]);
    io.writeFileSync = fs.writeFileSync;
    io.renameSync = () => { throw new Error("simulated sharing violation"); };
    assert.throws(() => app.write("volume", 1), /sharing violation/);
    assert.equal(fs.readFileSync(config, "utf8"), saved);
    assert.deepEqual(fs.readdirSync(dir), ["config.json"]);

    fs.writeFileSync(config, "{broken");
    const blockedBackup = load({...fs, copyFileSync() { throw new Error("backup unavailable"); }});
    assert.equal(blockedBackup.write("volume", 1), false);
    assert.equal(fs.readFileSync(config, "utf8"), "{broken");
    const reset = load(fs);
    assert.equal(reset.read("accounts").length, 0);
    const backup = fs.readdirSync(dir).find(name => name.startsWith("config.corrupt-"));
    assert.equal(fs.readFileSync(path.join(dir, backup), "utf8"), "{broken");
    fs.unlinkSync(config);
    assert.equal(load(fs).read("accounts").length, 0);
    assert.deepEqual(JSON.parse(fs.readFileSync(config, "utf8")).accounts, []);
} finally {
    fs.rmSync(dir, {recursive: true, force: true});
}
