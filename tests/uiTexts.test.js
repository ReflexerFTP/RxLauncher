'use strict';
// Каждая подпись, к которой обращается интерфейс, есть в файлах языков. Иначе в английской и польской версиях
// молча появлялся запасной русский текст, а в шаблонах — сам ключ {{…}}
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const webDir = path.join(__dirname, '..', 'web');
const texts = JSON.parse(fs.readFileSync(path.join(webDir, 'languages', 'ru.json'), 'utf8')).translations;
const has = keys => {
    let node = texts;
    for (const key of keys) {
        if (node === null || typeof node !== 'object' || node[key] === undefined) return false;
        node = node[key];
    }
    return true;
};

const files = [];
const walk = dir => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(?:js|ejs)$/.test(entry.name) && !/\.min\.js$/.test(entry.name)) files.push(full);
    }
};
['js', 'modals', 'sections', 'views'].forEach(dir => walk(path.join(webDir, dir)));
files.push(path.join(webDir, 'index.ejs'));

// Методы строк и массивов в конце цепочки: MESSAGES.versions.shown.replace(…)
const methods = new Set([...Object.getOwnPropertyNames(String.prototype), ...Object.getOwnPropertyNames(Array.prototype)]);
// Помощники вида RxTunnel.t("ключ", "запасной текст") и раздел, из которого они читают
const helpers = new Map();
const sources = files.map(file => [path.relative(webDir, file), fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '')]);
for (const [, source] of sources) {
    for (const body of source.split(/^class /m).slice(1)) {
        const name = body.match(/^\w+/)[0];
        for (const [, method, section] of body.matchAll(/static (\w+) = \(key[^)]*\) => [^\n]*?MESSAGES\??\.([\w.]+?)\??\.?\[key]/g)) {
            helpers.set(`${name}.${method}`, section.split('.'));
        }
    }
}
assert.ok(helpers.size >= 15, `text helpers are recognized (${helpers.size})`);

const missing = new Set();
let checked = 0;
for (const [file, source] of sources) {
    for (const [, key] of source.matchAll(/\{\{([\w-]+(?:\.[\w-]+)+)}}/g)) {
        checked++;
        if (!has(key.split('.'))) missing.add(`${file}: {{${key}}}`);
    }
    for (const [, chain] of source.matchAll(/\bMESSAGES((?:\??\.[A-Za-z_]\w*)+)/g)) {
        const keys = chain.replace(/\?/g, '').slice(1).split('.');
        while (keys.length > 1 && methods.has(keys.at(-1)) && !has(keys)) keys.pop();
        checked++;
        if (!has(keys)) missing.add(`${file}: MESSAGES.${keys.join('.')}`);
    }
    for (const [helper, section] of helpers) {
        for (const [, key] of source.matchAll(new RegExp(`\\b${helper.replace('.', '\\.')}\\(\\s*["']([\\w]+)["']\\s*[,)]`, 'g'))) {
            checked++;
            if (!has([...section, key])) missing.add(`${file}: ${helper}("${key}") → ${section.join('.')}.${key}`);
        }
    }
}
assert.ok(checked > 1500, `most texts are checked (${checked})`);
assert.deepEqual([...missing].sort(), []);
console.log(`UI texts: ${checked} references, ${helpers.size} helpers`);
