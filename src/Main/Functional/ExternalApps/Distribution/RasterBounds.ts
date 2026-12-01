const PNG_SIGNATURE = '89504e470d0a1a0a';
const JPEG_FRAME_MARKERS = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
    0xcf,
]);
const JPEG_STANDALONE_MARKERS = new Set([
    0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7,
]);

/** Reads raster dimensions before native decoding, bounding decompression work for remote icons. */
export function rasterDimensions(bytes: Buffer): readonly [number, number] {
    const dimensions =
        readPngDimensions(bytes) ??
        readJpegDimensions(bytes) ??
        readWebpDimensions(bytes);
    if (!dimensions) throw new Error('Supported raster icon header required.');
    return dimensions;
}

function readPngDimensions(
    bytes: Buffer,
): readonly [number, number] | undefined {
    if (bytes.length < 24) return undefined;
    if (bytes.subarray(0, 8).toString('hex') !== PNG_SIGNATURE)
        return undefined;
    if (bytes.toString('ascii', 12, 16) !== 'IHDR') return undefined;
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

function readJpegDimensions(
    bytes: Buffer,
): readonly [number, number] | undefined {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8)
        return undefined;
    let offset = 2;
    while (offset + 4 < bytes.length) {
        if (bytes[offset++] !== 0xff) return undefined;
        while (bytes[offset] === 0xff) offset++;
        const marker = bytes[offset++];
        if (marker === 0xda || marker === 0xd9) return undefined;
        if (JPEG_STANDALONE_MARKERS.has(marker)) continue;
        if (offset + 2 > bytes.length) return undefined;
        const length = bytes.readUInt16BE(offset);
        if (length < 2 || offset + length > bytes.length) return undefined;
        if (JPEG_FRAME_MARKERS.has(marker) && length >= 7) {
            return [
                bytes.readUInt16BE(offset + 5),
                bytes.readUInt16BE(offset + 3),
            ];
        }
        offset += length;
    }
    return undefined;
}

function readWebpDimensions(
    bytes: Buffer,
): readonly [number, number] | undefined {
    if (bytes.length < 30) return undefined;
    if (
        bytes.toString('ascii', 0, 4) !== 'RIFF' ||
        bytes.toString('ascii', 8, 12) !== 'WEBP'
    )
        return undefined;
    switch (bytes.toString('ascii', 12, 16)) {
        case 'VP8X':
            return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
        case 'VP8 ':
            if (bytes.subarray(23, 26).toString('hex') !== '9d012a')
                return undefined;
            return [
                bytes.readUInt16LE(26) & 0x3fff,
                bytes.readUInt16LE(28) & 0x3fff,
            ];
        case 'VP8L': {
            if (bytes[20] !== 0x2f) return undefined;
            const bits = bytes.readUInt32LE(21);
            return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
        }
        default:
            return undefined;
    }
}
