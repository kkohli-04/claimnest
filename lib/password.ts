import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 32768, r = 8, p = 1;
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? reject(e) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${(await derive(password, salt)).toString('base64')}`;
}
export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [salt, key] = stored.split('.').map((x) => Buffer.from(x, 'base64'));
  return timingSafeEqual(await derive(password, salt), key);
}
