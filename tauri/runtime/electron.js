// Замена модуля electron: IPC идёт в Rust-ядро, события ядра приходят как Tauri events «rx:<канал>»
const bridge = require("./bridge");

const subscriptions = new Map(); // канал -> (listener -> отписка)
const remember = (channel, listener, off) => {
    if (!subscriptions.has(channel)) subscriptions.set(channel, new Map());
    const channelListeners = subscriptions.get(channel);
    if (channelListeners.has(listener)) channelListeners.get(listener)();
    channelListeners.set(listener, off);
};
// Часть каналов обслуживает сам интерфейс (services.js), остальные — ядро
let services = null;
const local = channel => {
    services = services || require("./services");
    return Object.prototype.hasOwnProperty.call(services, channel) ? services[channel] : null;
};
const ipcRenderer = {
    invoke: (channel, ...args) => {
        const handler = local(channel);
        return handler ? Promise.resolve().then(() => handler(...args)) : bridge.value("ipc", {channel, args});
    },
    send: (channel, ...args) => {
        const handler = local(channel);
        if (handler) {
            Promise.resolve().then(() => handler(...args)).catch(error => console.warn(`IPC ${channel} failed:`, error && error.message ? error.message : error));
            return;
        }
        bridge.value("ipc", {channel, args}).catch(error => console.warn(`IPC ${channel} failed:`, error && error.message ? error.message : error));
    },
    sendSync: (channel, ...args) => bridge.syncValue("ipc", {channel, args}),
    on(channel, listener) {
        const off = bridge.listen(`rx:${channel}`, payload => listener({sender: ipcRenderer}, ...(Array.isArray(payload) ? payload : [payload])));
        remember(channel, listener, off);
        return ipcRenderer;
    },
    once(channel, listener) {
        const off = bridge.listen(`rx:${channel}`, payload => {
            ipcRenderer.removeListener(channel, listener);
            listener({sender: ipcRenderer}, ...(Array.isArray(payload) ? payload : [payload]));
        });
        remember(channel, listener, off);
        return ipcRenderer;
    },
    removeListener(channel, listener) {
        const off = subscriptions.get(channel)?.get(listener);
        if (off) off();
        subscriptions.get(channel)?.delete(listener);
        return ipcRenderer;
    },
    off(channel, listener) {
        return ipcRenderer.removeListener(channel, listener);
    },
    // Без канала — все подписки, с каналом — только его
    removeAllListeners(channel) {
        for (const name of channel === undefined ? [...subscriptions.keys()] : [channel]) {
            for (const off of subscriptions.get(name)?.values() || []) off();
            subscriptions.delete(name);
        }
        return ipcRenderer;
    }
};

const shell = {
    openExternal: url => bridge.value("shell.openExternal", {url: String(url)}),
    openPath: async target => {
        try { await bridge.value("shell.openPath", {path: String(target)}); return ""; } catch (error) { return error.message || "Failed to open"; }
    },
    showItemInFolder: target => bridge.value("shell.showItemInFolder", {path: String(target)}),
    trashItem: target => bridge.value("shell.trash", {path: String(target)})
};

const clipboard = {
    writeText: text => bridge.syncValue("clipboard.writeText", {text: String(text ?? "")}),
    readText: () => bridge.syncValue("clipboard.readText", {}) || ""
};

const webFrame = {
    clearCache: () => {},
    setZoomFactor: () => {},
    getZoomFactor: () => 1
};

// Путь перетащенного файла: Tauri сообщает пути сам (см. dragDrop в core.js), у File в WebView пути нет
const webUtils = {
    getPathForFile: file => (file && (file.rxPath || file.path)) || ""
};

module.exports = {ipcRenderer, shell, clipboard, webFrame, webUtils};
