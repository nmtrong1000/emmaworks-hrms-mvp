import { isNationalIdOfHolder, maskLastFour } from './national-id';

describe('isNationalIdOfHolder', () => {
  describe('given a national ID and the birth date and gender of its holder', () => {
    it.each([
      ['male born 1980', '034080001961', '1980-05-01', 'MALE'],
      ['female born 1995', '001195012345', '1995-04-12', 'FEMALE'],
      ['male born 2000', '079200000001', '2000-01-01', 'MALE'],
      ['female born 2005', '079305000001', '2005-12-31', 'FEMALE'],
      ['male born 1900', '001000000001', '1900-01-01', 'MALE'],
      ['female born 1999', '001199000001', '1999-12-31', 'FEMALE'],
    ] as const)(
      'when the number fits a %s, then it is accepted',
      (_case, number, dateOfBirth, gender) => {
        const result = isNationalIdOfHolder(number, { dateOfBirth, gender });

        expect(result).toBe(true);
      },
    );

    it.each([
      ['11 digits', '03408000196', '1980-05-01', 'MALE'],
      ['13 digits', '0340800019611', '1980-05-01', 'MALE'],
      ['a letter', '03408000196A', '1980-05-01', 'MALE'],
      ['the female code for a man', '034180001961', '1980-05-01', 'MALE'],
      ['the male code for a woman', '001095012345', '1995-04-12', 'FEMALE'],
      ['the 21st century code for 1999', '001299000001', '1999-12-31', 'MALE'],
      ['the 20th century code for 2000', '079000000001', '2000-01-01', 'MALE'],
      ['another year of birth', '034081001961', '1980-05-01', 'MALE'],
    ] as const)(
      'when the number has %s, then it is refused',
      (_case, number, dateOfBirth, gender) => {
        const result = isNationalIdOfHolder(number, { dateOfBirth, gender });

        expect(result).toBe(false);
      },
    );

    it.each([
      ['there is no date of birth, the gender code alone fits', '034280001961', null, 'MALE', true],
      [
        'there is no date of birth, the gender code does not fit',
        '034380001961',
        null,
        'MALE',
        false,
      ],
      [
        'there is no gender, the century and year alone fit',
        '034180001961',
        '1980-05-01',
        null,
        true,
      ],
      ['there is no gender, the century does not fit', '034280001961', '1980-05-01', null, false],
      ['there is neither, any 12 digits fit', '999999999999', null, null, true],
    ] as const)(
      'when %s, then the result is %s',
      (_case, number, dateOfBirth, gender, accepted) => {
        const result = isNationalIdOfHolder(number, { dateOfBirth, gender });

        expect(result).toBe(accepted);
      },
    );
  });
});

describe('AC-4.04 the audit log shows only the last 4 digits', () => {
  describe('given a national ID or bank account number', () => {
    it.each([
      ['0123456789', '******6789'],
      ['001099012345', '********2345'],
    ])('when %s is masked, then it shows as %s', (value, masked) => {
      const result = maskLastFour(value);

      expect(result).toBe(masked);
    });

    it.each([
      ['1234', '1234'],
      [null, null],
    ])('when %s is masked, then it stays %s', (value, masked) => {
      const result = maskLastFour(value);

      expect(result).toBe(masked);
    });
  });
});
