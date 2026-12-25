'use strict';
// level.dat (Tauri): тот же защищённый RxNbt с лимитами (размер, число тегов, глубина), распаковка — в ядре
// Файл читается и распаковывается в фоне: список миров не подвешивает окно
const fs = require('fs');
const zlib = require('zlib');
const unzip = (raw, options) => new Promise((resolve, reject) => zlib.unzip(raw, options, (error, data) => error ? reject(error) : resolve(data)));
exports.readLevelDat = async file => {
    const Nbt = require('./web/js/RxNbt');
    const stat = await fs.promises.stat(file);
    if (!stat.isFile() || stat.size > Nbt.MAX_OUTPUT) throw new Error('level.dat is too large');
    const raw = await fs.promises.readFile(file);
    let data;
    try {
        data = await unzip(raw, {maxOutputLength: Nbt.MAX_OUTPUT});
    } catch (error) {
        if (error.code === 'ERR_BUFFER_TOO_LARGE') throw new Error('level.dat is too large');
        // На всякий случай — несжатый NBT
        data = raw;
    }
    return Nbt.read(data);
};
