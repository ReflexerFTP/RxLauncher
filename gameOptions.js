'use strict';
// Личные настройки игры (options.txt): управление, мышь, громкость, язык, чат. Настраиваются один раз и переезжают
// в новые сборки. Графика сюда не входит: она зависит от сборки и слабого ПК (lowEndOptions.js).
// Форматы разные: до 1.13 клавиши — номера LWJGL 2 (30, -100), позже — имена (key.keyboard.a, key.mouse.left)
const PERSONAL = new Set([
    'mouseSensitivity', 'invertYMouse', 'invertXMouse', 'mouseWheelSensitivity', 'discrete_mouse_scroll', 'rawMouseInput', 'touchscreen',
    'autoJump', 'toggleCrouch', 'toggleSprint', 'mainHand', 'attackIndicator',
    'fov', 'fovEffectScale', 'bobView', 'gamma', 'guiScale', 'maxFps', 'enableVsync', 'lang', 'narrator', 'showSubtitles', 'soundDevice',
    'chatVisibility', 'chatColors', 'chatLinks', 'chatLinksPrompt', 'chatOpacity', 'chatScale', 'chatWidth', 'chatHeightFocused',
    'chatHeightUnfocused', 'chatLineSpacing', 'chatDelay', 'textBackgroundOpacity', 'autoSuggestions', 'reducedDebugInfo',
    'advancedItemTooltips', 'pauseOnLostFocus', 'tutorialStep', 'skipMultiplayerWarning', 'joinedFirstServer', 'onboardAccessibility'
]);
const PATTERN = /^(?:soundCategory_[A-Za-z_]+|modelPart_[A-Za-z_]+)$/;
const isKey = name => /^key_[\w.$-]+$/.test(name);
const isPersonal = name => PERSONAL.has(name) || PATTERN.test(name) || isKey(name);

// Номер клавиши LWJGL 2 → имя, как в преобразовании самой игры (OptionsKeyLwjgl3Fix)
const NAMES = {
    0: 'unknown', 1: 'escape', 12: 'minus', 13: 'equal', 14: 'backspace', 15: 'tab', 26: 'left.bracket', 27: 'right.bracket', 28: 'enter',
    29: 'left.control', 39: 'semicolon', 40: 'apostrophe', 41: 'grave.accent', 42: 'left.shift', 43: 'backslash', 51: 'comma', 52: 'period',
    53: 'slash', 54: 'right.shift', 55: 'keypad.multiply', 56: 'left.alt', 57: 'space', 58: 'caps.lock', 69: 'num.lock', 70: 'scroll.lock',
    71: 'keypad.7', 72: 'keypad.8', 73: 'keypad.9', 74: 'keypad.subtract', 75: 'keypad.4', 76: 'keypad.5', 77: 'keypad.6', 78: 'keypad.add',
    79: 'keypad.1', 80: 'keypad.2', 81: 'keypad.3', 82: 'keypad.0', 83: 'keypad.decimal', 87: 'f11', 88: 'f12', 100: 'f13', 101: 'f14', 102: 'f15',
    141: 'keypad.equal', 156: 'keypad.enter', 157: 'right.control', 181: 'keypad.divide', 183: 'print.screen', 184: 'right.alt', 197: 'pause',
    199: 'home', 200: 'up', 201: 'page.up', 203: 'left', 205: 'right', 207: 'end', 208: 'down', 209: 'page.down', 210: 'insert', 211: 'delete',
    219: 'left.win', 220: 'right.win'
};
'1234567890'.split('').forEach((name, index) => { NAMES[2 + index] = name; });
[['qwertyuiop', 16], ['asdfghjkl', 30], ['zxcvbnm', 44]].forEach(([row, from]) => row.split('').forEach((name, index) => { NAMES[from + index] = name; }));
for (let n = 1; n <= 10; n++) NAMES[58 + n] = `f${n}`;
const MOUSE = ['left', 'right', 'middle'];
const NUMBERS = Object.fromEntries(Object.entries(NAMES).map(([number, name]) => [`key.keyboard.${name}`, Number(number)]));

exports.keyName = number => {
    const code = Number(number);
    if (!Number.isInteger(code)) return null;
    if (code < 0) return code >= -100 && code < -84 ? `key.mouse.${MOUSE[code + 100] || code + 101}` : null;
    return NAMES[code] ? `key.keyboard.${NAMES[code]}` : null;
};
exports.keyNumber = name => {
    const mouse = /^key\.mouse\.(\w+)$/.exec(name);
    if (mouse) {
        const index = MOUSE.includes(mouse[1]) ? MOUSE.indexOf(mouse[1]) : Number(mouse[1]) - 1;
        return Number.isInteger(index) && index >= 0 && index < 16 ? index - 100 : null;
    }
    return NUMBERS[name] ?? null;
};

// '1.12.2' < 1.13. Снимки (24w14a) и номера вида 26.1 — новые
const minor = version => { const match = /^1\.(\d+)/.exec(String(version || '')); return match ? Number(match[1]) : 99; };
const isLegacy = version => minor(version) < 13;
const NAMED_KEYS_VERSION = 1519; // версия данных 1.13: с неё клавиши записаны именами

const parse = text => {
    const values = new Map();
    for (const line of String(text || '').split(/\r?\n/)) {
        const index = line.indexOf(':');
        if (index > 0) values.set(line.slice(0, index), line.slice(index + 1));
    }
    return values;
};
const unquote = value => value.replace(/^"(.*)"$/, '$1');

// Личные настройки из options.txt в общем виде: {version, options: {ключ: значение}}
exports.collect = text => {
    const options = {};
    const values = parse(text);
    for (const [name, raw] of values) {
        if (!isPersonal(name) || raw.length > 200) continue;
        let value = raw;
        if (isKey(name)) {
            // Forge дописывает «:CONTROL» — такие сочетания другие загрузчики не читают
            if (/^-?\d+$/.test(raw)) value = exports.keyName(raw);
            else if (!/^key\.(?:keyboard|mouse)\.[a-z0-9.]+$/.test(raw)) value = null;
            if (value === null) continue;
        } else if (name === 'mainHand') value = unquote(raw);
        else if (name === 'lang') value = unquote(raw).toLowerCase();
        options[name] = value;
    }
    // Одна и та же клавиша в разных версиях называется по-разному
    if (options['key_key.swapHands'] && !options['key_key.swapOffhand']) options['key_key.swapOffhand'] = options['key_key.swapHands'];
    delete options['key_key.swapHands'];
    return {version: Math.max(NAMED_KEYS_VERSION, Number.parseInt(values.get('version'), 10) || 0), options};
};

// Что поменялось за игру: только это попадает в общие настройки, иначе старая сборка вернула бы свои прежние значения
exports.changes = (before, after, common = {}) => Object.fromEntries(Object.entries(after)
    .filter(([name, value]) => name in before ? before[name] !== value && common[name] !== value : !(name in common)));

// Значения под нужную версию игры
const convert = (common, mcVersion, keys) => {
    const legacy = isLegacy(mcVersion);
    const result = new Map();
    for (const [name, value] of Object.entries(common.options || {})) {
        if (!isPersonal(name) || typeof value !== 'string' || /[\r\n]/.test(value)) continue;
        if (isKey(name)) {
            if (!keys) continue;
            const code = legacy ? exports.keyNumber(value) : value;
            if (code === null) continue;
            result.set(name, String(code));
            if (name === 'key_key.swapOffhand' && minor(mcVersion) < 16) result.set('key_key.swapHands', String(code));
        } else if (name === 'lang' && minor(mcVersion) < 11) result.set(name, value.replace(/_(\w+)$/, (_, region) => `_${region.toUpperCase()}`));
        else result.set(name, value);
    }
    return result;
};

// text === null — новый файл. {text, changed: [...]}
exports.apply = (text, common, {mcVersion = '', keys = true} = {}) => {
    const values = convert(common, mcVersion, keys);
    if (text === null) {
        // Без номера версии новая игра решит, что клавиши записаны номерами, и не прочитает файл
        const head = isLegacy(mcVersion) ? [] : [`version:${Math.max(NAMED_KEYS_VERSION, Number(common.version) || 0)}`];
        return {text: [...head, ...[...values].map(([name, value]) => `${name}:${value}`)].join('\n') + '\n', changed: [...values.keys()]};
    }
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const changed = [];
    const seen = new Set();
    const lines = text.split(/\r?\n/).map(line => {
        const index = line.indexOf(':');
        const name = index > 0 ? line.slice(0, index) : '';
        if (!values.has(name)) return line;
        seen.add(name);
        const next = values.get(name);
        const old = line.slice(index + 1);
        if (old === next || unquote(old) === next) return line;
        changed.push(name);
        return `${name}:${next}`;
    });
    while (lines.length && !lines.at(-1)) lines.pop();
    for (const [name, value] of values) {
        if (seen.has(name)) continue;
        changed.push(name);
        lines.push(`${name}:${value}`);
    }
    return changed.length ? {text: lines.join(eol) + eol, changed} : {text, changed};
};

// Игра запоминает F11 в options.txt и в следующий раз снова открывается на весь экран, что бы ни стояло в лаунчере.
// Меняем только готовую строку: нового файла и лишних настроек не создаём
exports.setFullscreen = (text, enabled) => String(text).replace(/^fullscreen:(?:true|false)(\r?)$/m, `fullscreen:${enabled ? 'true' : 'false'}$1`);

// ---------- все клавиши, вместе с клавишами модов ----------
exports.NO_KEY = 'key.keyboard.unknown';
// «key_key.modid:zoom:key.keyboard.z:CONTROL»: в имени действия бывает двоеточие, поэтому клавишу ищем с конца строки
const KEY_LINE = /^key_(.+?):(key\.(?:keyboard|mouse)\.[a-z0-9.]+|scancode\.\d+|-?\d+)(?::([A-Z_]+))?$/;

exports.keys = text => String(text || '').split(/\r?\n/).map(line => {
    const match = KEY_LINE.exec(line);
    if (!match) return null;
    const key = /^-?\d+$/.test(match[2]) ? exports.keyName(match[2]) || exports.NO_KEY : match[2];
    return {name: match[1], key, modifier: match[3] && match[3] !== 'NONE' ? match[3] : ''};
}).filter(Boolean);

exports.usesNumbers = text => /^key_[^:]+:-?\d+\r?$/m.test(String(text || ''));

// Не мешают другим: сочетания с F3 (1.21.9+) записаны простыми буквами, а C и X для панелей работают только в инвентаре творчества
exports.isRealAction = name => !/^key\.(?:debug\..+|saveToolbarActivator|loadToolbarActivator)$/.test(name);

// Одна клавиша на два и больше действий
exports.keyConflicts = keys => {
    const groups = new Map();
    for (const {name, key, modifier} of keys) {
        if (key === exports.NO_KEY || !exports.isRealAction(name)) continue;
        const id = `${key}+${modifier}`;
        if (!groups.has(id)) groups.set(id, {key, modifier, names: []});
        groups.get(id).names.push(name);
    }
    return [...groups.values()].filter(group => group.names.length > 1);
};

// Новая клавиша одного действия. Остальные строки остаются как есть
exports.setKey = (text, name, key) => {
    if (!/^key\.(?:keyboard|mouse)\.[a-z0-9.]+$/.test(key)) return text;
    return String(text).split('\n').map(line => {
        const clean = line.replace(/\r$/, '');
        const match = KEY_LINE.exec(clean);
        if (!match || match[1] !== name) return line;
        const number = /^-?\d+$/.test(match[2]);
        const value = number ? (key === exports.NO_KEY ? 0 : exports.keyNumber(key)) : key;
        return value === null ? line : `key_${name}:${value}${line.endsWith('\r') ? '\r' : ''}`;
    }).join('\n');
};

exports.isLegacy = isLegacy;
