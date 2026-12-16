import type { AppConfig } from '@api/common/config/app-config';
import { ColumnCipher } from './column-cipher';

const KEY = Buffer.alloc(32, 7).toString('base64');
const OTHER_KEY = Buffer.alloc(32, 8).toString('base64');

function createCipher(columnEncryptionKey: string | null): ColumnCipher {
  return new ColumnCipher({ columnEncryptionKey } as AppConfig);
}

let cipher: ColumnCipher;

beforeEach(() => {
  cipher = createCipher(KEY);
});

describe('AC-4.03 the national ID and bank account are encrypted', () => {
  describe('given the 32-byte column key', () => {
    it('when a value is encrypted, then it is never stored in clear', () => {
      const stored = cipher.encrypt('001099012345');

      expect(stored).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
      expect(stored).not.toContain('001099012345');
    });

    it('when a stored value is decrypted, then the value comes back', () => {
      const stored = cipher.encrypt('001099012345');

      const value = cipher.decrypt(stored);

      expect(value).toBe('001099012345');
    });
  });
});

describe('ColumnCipher', () => {
  describe('given the 32-byte column key', () => {
    it('when the same value is encrypted twice, then the results differ', () => {
      const first = cipher.encrypt('001099012345');
      const second = cipher.encrypt('001099012345');

      expect(first).not.toBe(second);
    });

    it('when a stored value that was changed is decrypted, then it is refused', () => {
      const [version, iv, tag, ciphertext] = cipher.encrypt('001099012345').split(':');
      const changed = Buffer.from(ciphertext, 'base64');
      changed[0] = changed[0] ^ 1;

      const decrypt = () =>
        cipher.decrypt([version, iv, tag, changed.toString('base64')].join(':'));

      expect(decrypt).toThrow();
    });

    it('when a value encrypted with another key is decrypted, then it is refused', () => {
      const stored = createCipher(OTHER_KEY).encrypt('001099012345');

      const decrypt = () => cipher.decrypt(stored);

      expect(decrypt).toThrow();
    });

    it('when the same value is indexed twice, then the blind index is the same', () => {
      const first = cipher.computeBlindIndex('001099012345');
      const second = cipher.computeBlindIndex('001099012345');

      expect(first).toBe(second);
    });

    it('when another value is indexed, then the blind index differs', () => {
      const first = cipher.computeBlindIndex('001099012345');
      const second = cipher.computeBlindIndex('001099012346');

      expect(first).not.toBe(second);
    });

    it('when a value is indexed with another key, then the blind index differs', () => {
      const first = cipher.computeBlindIndex('001099012345');
      const second = createCipher(OTHER_KEY).computeBlindIndex('001099012345');

      expect(first).not.toBe(second);
    });
  });

  describe('given a master key that is not 32 bytes', () => {
    beforeEach(() => {
      cipher = createCipher('a2V5');
    });

    it('when a value is encrypted, then it is refused', () => {
      const encrypt = () => cipher.encrypt('1');

      expect(encrypt).toThrow('32 bytes');
    });
  });

  describe('given no key is set', () => {
    beforeEach(() => {
      cipher = createCipher(null);
    });

    it('when a value is encrypted, then it fails on use rather than on start', () => {
      const encrypt = () => cipher.encrypt('1');

      expect(encrypt).toThrow('not set');
    });
  });
});
