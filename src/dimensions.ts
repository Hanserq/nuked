export function dimensions(bytes: ArrayBuffer) {
  const view = new DataView(bytes);
  if (bytes.byteLength < 24) throw Error();
  if (
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49484452
  )
    return [view.getUint32(16), view.getUint32(20)];
  if (view.getUint16(0) !== 0xffd8) throw Error();
  let pos = 2;
  while (pos + 9 < bytes.byteLength && view.getUint8(pos) === 255) {
    const tag = view.getUint8(pos + 1);
    const size = view.getUint16(pos + 2);
    if (size < 2 || tag === 0xda) throw Error();
    if (tag === 0xc0 || tag === 0xc2)
      return [view.getUint16(pos + 7), view.getUint16(pos + 5)];
    pos += 2 + size;
  }
  throw Error();
}
export function checkSize(width: number, height: number) {
  if (
    !width ||
    !height ||
    width > 10000 ||
    height > 10000 ||
    width * height > 25000000
  )
    throw Error();
}
