// Обновляет SHA-256 и версию в WinGet-манифестах под выпущенный NSIS-установщик:
//   node tauri/update-winget.cjs <путь к RxLauncher_<ver>_x64-setup.exe>
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const root = path.resolve(__dirname, "..");
const version = require(path.join(root, "src-tauri", "tauri.conf.json")).version;
const installer = path.resolve(process.argv[2] || "");
if (!installer || !fs.existsSync(installer)) {
    throw new Error("Pass path to RxLauncher_<version>_x64-setup.exe");
}
const sha256 = crypto.createHash("sha256").update(fs.readFileSync(installer)).digest("hex").toUpperCase();
const dir = path.join(root, "winget", "manifests", "r", "ReflexerFTP", "RxLauncher", version);
const installerYaml = path.join(dir, "ReflexerFTP.RxLauncher.installer.yaml");
if (!fs.existsSync(installerYaml)) throw new Error(`Manifest not found: ${installerYaml}`);
let content = fs.readFileSync(installerYaml, "utf8");
content = content.replace(/^(\s*InstallerSha256:\s*).+$/m, `$1${sha256}`);
fs.writeFileSync(installerYaml, content, "utf8");
console.log(`WINGET UPDATED ${installerYaml} sha256=${sha256}`);
