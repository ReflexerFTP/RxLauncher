// Сборка портативного ZIP-архива (для флешки / отдельного диска без установки):
//   node tauri/build-portable.cjs [папка вывода]
// Внутри: RxLauncher.exe + resources/ + portable.txt (включает хранение data/ и minecraft/ рядом с exe).
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");

const root = path.resolve(__dirname, "..");
const version = require(path.join(root, "src-tauri", "tauri.conf.json")).version;
const exePath = path.join(root, "src-tauri", "target", "release", "RxLauncher.exe");
const resourcesPath = path.join(root, "src-tauri", "resources");
const outDir = path.resolve(process.argv[2] || path.join(root, "out"));
const outZip = path.join(outDir, `RxLauncher-${version}-portable-x64.zip`);

if (!fs.existsSync(exePath)) throw new Error(`Release binary not found: ${exePath}`);
if (!fs.existsSync(resourcesPath)) throw new Error(`Resources directory not found: ${resourcesPath}`);

const copyDir = (from, to) => {
    fs.mkdirSync(to, {recursive: true});
    for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
        const src = path.join(from, entry.name);
        const dst = path.join(to, entry.name);
        if (entry.isDirectory()) copyDir(src, dst);
        else fs.copyFileSync(src, dst);
    }
};

const stage = fs.mkdtempSync(path.join(os.tmpdir(), "rx-portable-"));
try {
    fs.copyFileSync(exePath, path.join(stage, "RxLauncher.exe"));
    copyDir(resourcesPath, path.join(stage, "resources"));
    fs.writeFileSync(
        path.join(stage, "portable.txt"),
        [
            `RxLauncher ${version} Portable Mode`,
            "",
            "Пока этот файл находится рядом с RxLauncher.exe, все настройки (data/) и игра (minecraft/)",
            "хранятся прямо в этой папке — можно переносить на флешке или втором диске без установки.",
            "",
            "While this file sits next to RxLauncher.exe, launcher data (data/) and Minecraft files (minecraft/)",
            "are stored inside this folder instead of %APPDATA%."
        ].join("\r\n") + "\r\n",
        "utf8"
    );

    fs.mkdirSync(outDir, {recursive: true});
    if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

    if (process.platform === "win32") {
        const ps = [
            "Add-Type -AssemblyName System.IO.Compression.FileSystem",
            `[System.IO.Compression.ZipFile]::CreateFromDirectory('${stage.replace(/'/g, "''")}', '${outZip.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`
        ].join("; ");
        execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], {stdio: "inherit"});
    } else {
        execFileSync("zip", ["-r", "-9", outZip, "."], {cwd: stage, stdio: "inherit"});
    }

    const sizeMb = (fs.statSync(outZip).size / 1024 / 1024).toFixed(1);
    console.log(`PORTABLE OK ${outZip} (${sizeMb} MB)`);
} finally {
    fs.rmSync(stage, {recursive: true, force: true});
}
