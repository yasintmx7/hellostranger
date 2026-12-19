// Images use a separate, bounded, ordered WebRTC channel. No photo bytes go to Socket.IO.
export const MAX_PHOTO_BYTES = 300 * 1024;
export const MAX_PHOTO_DIMENSION = 1280;
export const MAX_PHOTO_MESSAGES = 30;
export const PHOTO_TTL = 10 * 60 * 1000;
export const CHUNK_BYTES = 16 * 1024;
export const TRANSFER_TIMEOUT = 25_000;
export const PHOTO_RATE = 10;
export const validPhotoId = id => typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id);

export function takePhotoAttempt(times, now = Date.now()) {
  while (times.length && times[0] <= now - 60_000) times.shift();
  if (times.length >= PHOTO_RATE) return false;
  times.push(now);
  return true;
}

// Read JPEG frame dimensions before decoding untrusted compressed bytes.
export function validPhotoBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12 || bytes.length > MAX_PHOTO_BYTES ||
      bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return false;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset++] !== 255) return false;
    while (bytes[offset] === 255) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) return false;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return false;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8) return false;
      const height = bytes[offset + 3] * 256 + bytes[offset + 4];
      const width = bytes[offset + 5] * 256 + bytes[offset + 6];
      return width > 0 && height > 0 && width <= MAX_PHOTO_DIMENSION && height <= MAX_PHOTO_DIMENSION;
    }
    offset += length;
  }
  return false;
}

export async function compressPhoto(file) {
  if (!file || !/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/i.test(file.type) || file.size > 20 * 1024 * 1024)
    throw new Error('Choose a supported image under 20 MB.');
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('This image cannot be opened. Try a JPEG or PNG.'));
      img.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 40_000_000)
      throw new Error('This image is too large to process.');
    let scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (let round = 0; round < 5; round++, scale *= 0.75) {
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.68, 0.48, 0.3]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob?.type === 'image/jpeg' && blob.size <= MAX_PHOTO_BYTES) return blob;
      }
    }
    throw new Error('Could not compress this photo. Choose a smaller image.');
  } finally {
    img.src = '';
    URL.revokeObjectURL(url);
  }
}
