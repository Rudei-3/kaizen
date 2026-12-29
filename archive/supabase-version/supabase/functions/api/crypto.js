import { createHash, createHmac, randomBytes } from 'node:crypto';
export const crypto = {
  hmac: (text, key) => createHmac('sha256', key).update(text).digest('base64url'),
  sha256: bytes => createHash('sha256').update(bytes).digest('base64url'),
  random: n => randomBytes(n), hex: n => randomBytes(n).toString('hex')
};
