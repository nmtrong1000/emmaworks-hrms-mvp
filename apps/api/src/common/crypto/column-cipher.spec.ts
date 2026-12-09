import type { AppConfig } from '@api/common/config/app-config';
import { ColumnCipher } from './column-cipher';

const KEY = Buffer.alloc(32, 7).toString('base64');
const OTHER_KEY = Buffer.alloc(32, 8).toString('base64');

function createCipher(columnEncryptionKey: string | null = KEY): ColumnCipher {
  return new ColumnCipher({ columnEncryptionKey } as AppConfig);
}

describe('ColumnCipher', () => {
  it('AC-4.03 gives the value back, and never stores it in clear', () => {
    const cipher = createCipher();

    const stored = cipher.encrypt('001099012345');

    expect(stored).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(stored).not.toContain('001099012345');
    expect(cipher.decrypt(stored)).toBe('001099012345');
  });

  it('encrypts the same value differently each time', () => {
    const cipher = createCipher();

    expect(cipher.encrypt('001099012345')).not.toBe(cipher.encrypt('001099012345'));
  });

  it('refuses a value changed after encryption', () => {
    const cipher = createCipher();
    const [version, iv, tag, ciphertext] = cipher.encrypt('001099012345').split(':');
    const changed = Buffer.from(ciphertext, 'base64');
    changed[0] = changed[0] ^ 1;

    expect(() =>
      cipher.decrypt([version, iv, tag, changed.toString('base64')].join(':')),
    ).toThrow();
  });

  it('refuses a value encrypted with another key', () => {
    const stored = createCipher(OTHER_KEY).encrypt('001099012345');

    expect(() => createCipher().decrypt(stored)).toThrow();
  });

  it('gives the same blind index for the same value, and another for another value', () => {
    const cipher = createCipher();

    expect(cipher.computeBlindIndex('001099012345')).toBe(cipher.computeBlindIndex('001099012345'));
    expect(cipher.computeBlindIndex('001099012345')).not.toBe(
      cipher.computeBlindIndex('001099012346'),
    );
    expect(cipher.computeBlindIndex('001099012345')).not.toBe(
      createCipher(OTHER_KEY).computeBlindIndex('001099012345'),
    );
  });

  it('refuses a master key that is not 32 bytes', () => {
    expect(() => createCipher('a2V5').encrypt('1')).toThrow('32 bytes');
  });

  it('fails on use, not on start, where no key is set', () => {
    const cipher = createCipher(null);

    expect(() => cipher.encrypt('1')).toThrow('not set');
  });
});
