// Минимальная сборка MP4 из кадров H.264 (WebCodecs, формат avc): одна видеодорожка, один кусок данных.
// Нужна живому фону: MediaRecorder сам занижает битрейт, а VideoEncoder отдаёт кадры с заданным качеством
class RxMp4 {
    static u8 = (n) => Uint8Array.of(n & 255);
    static u16 = (n) => Uint8Array.of((n >>> 8) & 255, n & 255);
    static u32 = (n) => Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
    static str = (text) => Uint8Array.from(text, char => char.charCodeAt(0));
    static zeros = (count) => new Uint8Array(count);

    static concat = (parts) => {
        const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
        let offset = 0;
        for (const part of parts) {
            out.set(part, offset);
            offset += part.length;
        }
        return out;
    };

    static box = (type, ...parts) => {
        const body = RxMp4.concat(parts);
        return RxMp4.concat([RxMp4.u32(body.length + 8), RxMp4.str(type), body]);
    };

    static full = (type, version, flags, ...parts) => RxMp4.box(type, RxMp4.u8(version), RxMp4.u8(flags >>> 16), RxMp4.u16(flags & 0xffff), ...parts);

    // Единичная матрица преобразования (дробные 16.16 и 2.30)
    static MATRIX = RxMp4.concat([0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000].map(RxMp4.u32));

    // samples: [{data: Uint8Array, key: boolean}], description — avcC из метаданных кодировщика
    static build = ({width, height, fps, samples, description}) => {
        const {u16, u32, box, full, zeros, str, concat} = RxMp4;
        const timescale = fps * 1000, delta = 1000;
        const duration = samples.length * delta;
        const durationMs = Math.round(samples.length * 1000 / fps);
        const ftyp = box("ftyp", str("isom"), u32(512), str("isomiso2avc1mp41"));
        const mdatHeader = concat([u32(samples.reduce((sum, sample) => sum + sample.data.length, 0) + 8), str("mdat")]);
        const avc1 = box("avc1", zeros(6), u16(1), u16(0), u16(0), zeros(12), u16(width), u16(height),
            u32(0x00480000), u32(0x00480000), u32(0), u16(1), zeros(32), u16(0x18), u16(0xffff), box("avcC", new Uint8Array(description)));
        const keys = samples.map((sample, index) => sample.key ? index + 1 : 0).filter(Boolean);
        const stbl = box("stbl",
            full("stsd", 0, 0, u32(1), avc1),
            full("stts", 0, 0, u32(1), u32(samples.length), u32(delta)),
            full("stss", 0, 0, u32(keys.length), ...keys.map(u32)),
            full("stsc", 0, 0, u32(1), u32(1), u32(samples.length), u32(1)),
            full("stsz", 0, 0, u32(0), u32(samples.length), ...samples.map(sample => u32(sample.data.length))),
            full("stco", 0, 0, u32(1), u32(ftyp.length + mdatHeader.length)));
        const minf = box("minf", full("vmhd", 0, 1, zeros(8)), box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))), stbl);
        const mdia = box("mdia",
            full("mdhd", 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u16(0x55c4), u16(0)),
            full("hdlr", 0, 0, u32(0), str("vide"), zeros(12), str("RxBackdrop\0")),
            minf);
        const tkhd = full("tkhd", 0, 3, u32(0), u32(0), u32(1), u32(0), u32(durationMs), zeros(8), u16(0), u16(0), u16(0), u16(0),
            RxMp4.MATRIX, u32(width * 65536), u32(height * 65536));
        const mvhd = full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(durationMs), u32(0x00010000), u16(0x0100), zeros(10),
            RxMp4.MATRIX, zeros(24), u32(2));
        const moov = box("moov", mvhd, box("trak", tkhd, mdia));
        return concat([ftyp, mdatHeader, ...samples.map(sample => sample.data), moov]);
    };
}
