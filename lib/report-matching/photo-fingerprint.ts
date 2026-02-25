import sharp from 'sharp';

export const PHOTO_FINGERPRINT_ALGORITHM = 'dhash_v1';
export const PHOTO_FINGERPRINT_HEX_LENGTH = 16;

function bitsToHex(bits: string): string {
  let out = '';

  for (let i = 0; i < bits.length; i += 4) {
    const chunk = bits.slice(i, i + 4);
    out += Number.parseInt(chunk, 2).toString(16);
  }

  return out;
}

export function isValidPhotoFingerprint(value: string | null | undefined): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  return new RegExp(`^[0-9a-f]{${PHOTO_FINGERPRINT_HEX_LENGTH}}$`, 'i').test(value.trim());
}

export async function buildPhotoFingerprintFromBuffer(imageBuffer: Buffer): Promise<string | null> {
  if (!imageBuffer || imageBuffer.length === 0) {
    return null;
  }

  try {
    const resized = await sharp(imageBuffer, { failOn: 'none' })
      .resize(9, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();

    if (resized.length < 9 * 8) {
      return null;
    }

    let bits = '';
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const left = resized[y * 9 + x] ?? 0;
        const right = resized[y * 9 + x + 1] ?? 0;
        bits += left > right ? '1' : '0';
      }
    }

    const hex = bitsToHex(bits);
    return hex.length === PHOTO_FINGERPRINT_HEX_LENGTH ? hex : null;
  } catch (error) {
    console.error('Failed to build photo fingerprint from buffer:', error);
    return null;
  }
}

export async function buildPhotoFingerprintFromUrl(url: string): Promise<string | null> {
  if (!url || typeof url !== 'string') {
    return null;
  }

  try {
    const timeout = AbortSignal.timeout(10_000);
    const response = await fetch(url, {
      method: 'GET',
      signal: timeout,
    });

    if (!response.ok) {
      return null;
    }

    const arrayBuffer = await response.arrayBuffer();
    return buildPhotoFingerprintFromBuffer(Buffer.from(arrayBuffer));
  } catch (error) {
    console.error('Failed to build photo fingerprint from url:', error);
    return null;
  }
}

export function hammingDistanceHex(left: string, right: string): number {
  if (!isValidPhotoFingerprint(left) || !isValidPhotoFingerprint(right)) {
    return PHOTO_FINGERPRINT_HEX_LENGTH * 4;
  }

  let distance = 0;
  for (let i = 0; i < left.length; i += 1) {
    const leftBits = Number.parseInt(left[i], 16).toString(2).padStart(4, '0');
    const rightBits = Number.parseInt(right[i], 16).toString(2).padStart(4, '0');

    for (let bitIndex = 0; bitIndex < 4; bitIndex += 1) {
      if (leftBits[bitIndex] !== rightBits[bitIndex]) {
        distance += 1;
      }
    }
  }

  return distance;
}

export function photoFingerprintSimilarity(left: string, right: string): number {
  const maxBits = PHOTO_FINGERPRINT_HEX_LENGTH * 4;
  const distance = hammingDistanceHex(left, right);
  const similarity = Math.max(0, (1 - distance / maxBits) * 100);
  return Number(similarity.toFixed(2));
}
