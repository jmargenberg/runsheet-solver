/** In-browser decryption of the bundled real-example roster (D-ENCRYPT).
 *  PBKDF2-SHA-256 -> AES-256-GCM; a wrong password fails GCM authentication. */

export interface EncryptedPayload {
  readonly v: number;
  readonly kdf: string;
  readonly iterations: number;
  readonly salt: string; // base64
  readonly iv: string; // base64
  readonly data: string; // base64
}

const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const decryptText = async (payload: EncryptedPayload, password: string): Promise<string> => {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: fromB64(payload.salt) as BufferSource,
      iterations: payload.iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(payload.iv) as BufferSource },
    key,
    fromB64(payload.data) as BufferSource,
  );
  return new TextDecoder().decode(plaintext);
};
