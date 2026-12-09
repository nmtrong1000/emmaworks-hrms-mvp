import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';

/** Version of the master key; a stored value starts with it (ADR 0017). */
const KEY_VERSION = 'v1';
const MASTER_KEY_BYTES = 32;
const IV_BYTES = 12;
const ALGORITHM = 'aes-256-gcm';
// HKDF labels: one derived key per purpose.
const ENCRYPTION_LABEL = 'emmaworks column encryption';
const BLIND_INDEX_LABEL = 'emmaworks blind index';

interface DerivedKeys {
  readonly encryption: Buffer;
  readonly blindIndex: Buffer;
}

function deriveKey(masterKey: Buffer, label: string): Buffer {
  return Buffer.from(hkdfSync('sha256', masterKey, Buffer.alloc(0), label, MASTER_KEY_BYTES));
}

/** Reads the base64 master key; refuses anything but 32 bytes. */
export function deriveKeys(masterKeyBase64: string): DerivedKeys {
  const masterKey = Buffer.from(masterKeyBase64, 'base64');
  if (masterKey.length !== MASTER_KEY_BYTES) {
    throw new Error(`The column encryption key must be ${MASTER_KEY_BYTES} bytes in base64`);
  }
  return {
    encryption: deriveKey(masterKey, ENCRYPTION_LABEL),
    blindIndex: deriveKey(masterKey, BLIND_INDEX_LABEL),
  };
}

/**
 * Encrypts sensitive columns (BRD 5.6, NFR-11) and gives a blind index to find duplicates,
 * with keys derived from the master key in Parameter Store (ADR 0017).
 */
@Injectable()
export class ColumnCipher {
  private keys: DerivedKeys | null = null;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /** `v1:<iv>:<tag>:<ciphertext>`, base64; a new random IV each time. */
  encrypt(value: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.getKeys().encryption, iv);
    const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return [KEY_VERSION, iv, cipher.getAuthTag(), ciphertext]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64')))
      .join(':');
  }

  /** Throws if the value was changed or encrypted with another key. */
  decrypt(stored: string): string {
    const parts = stored.split(':');
    if (parts.length !== 4 || parts[0] !== KEY_VERSION) {
      throw new Error('Unknown encrypted value format');
    }
    const [, iv, tag, ciphertext] = parts;
    const decipher = createDecipheriv(
      ALGORITHM,
      this.getKeys().encryption,
      Buffer.from(iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** The same value always gives the same index; the index does not give the value back. */
  computeBlindIndex(value: string): string {
    return createHmac('sha256', this.getKeys().blindIndex).update(value, 'utf8').digest('hex');
  }

  // Derived on first use: the Scheduled Jobs have no key and never encrypt.
  private getKeys(): DerivedKeys {
    if (this.keys === null) {
      if (this.config.columnEncryptionKey === null) {
        throw new Error('The column encryption key is not set (COLUMN_KEY_PARAM or COLUMN_KEY)');
      }
      this.keys = deriveKeys(this.config.columnEncryptionKey);
    }
    return this.keys;
  }
}
