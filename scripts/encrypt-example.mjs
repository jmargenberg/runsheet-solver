#!/usr/bin/env node
/**
 * Encrypt the real (gitignored) roster CSV into a committable bundle asset.
 *
 *   node scripts/encrypt-example.mjs '<password>' \
 *     [docs/reference/2026 AUGUST CHERRY POPPERS RUNNING ORDER.csv-path] \
 *     [src/assets/real-example.enc.json]
 *
 * Scheme: PBKDF2-SHA-256 (310,000 iterations) -> AES-256-GCM.
 * The output JSON {v, iterations, salt, iv, data} is safe to commit; without the
 * password the plaintext is not recoverable. Decryption happens in-browser via
 * WebCrypto (see src/io/crypto.ts).
 */
import { webcrypto } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [password, inFile, outFile] = process.argv.slice(2);
if (!password) {
  console.error("usage: node scripts/encrypt-example.mjs '<password>' [in.csv] [out.json]");
  process.exit(1);
}
const input = inFile ?? 'docs/reference/2026-august-cherry-poppers-running-order.csv';
const output = outFile ?? 'src/assets/real-example.enc.json';

const ITERATIONS = 310_000;
const plaintext = readFileSync(input);
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const iv = webcrypto.getRandomValues(new Uint8Array(12));

const keyMaterial = await webcrypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(password),
  'PBKDF2',
  false,
  ['deriveKey'],
);
const key = await webcrypto.subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
  keyMaterial,
  { name: 'AES-GCM', length: 256 },
  false,
  ['encrypt'],
);
const ciphertext = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

const b64 = (buf) => Buffer.from(buf).toString('base64');
writeFileSync(
  output,
  JSON.stringify(
    {
      v: 1,
      kdf: 'PBKDF2-SHA-256',
      iterations: ITERATIONS,
      salt: b64(salt),
      iv: b64(iv),
      data: b64(ciphertext),
    },
    null,
    2,
  ),
);
console.log(`Encrypted ${input} -> ${output}`);
