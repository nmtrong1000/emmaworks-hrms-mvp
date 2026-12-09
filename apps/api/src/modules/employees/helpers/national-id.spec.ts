import { isNationalIdOfHolder, maskLastFour } from './national-id';

describe('isNationalIdOfHolder', () => {
  it.each([
    ['male born 1980', '034080001961', '1980-05-01', 'MALE'],
    ['female born 1995', '001195012345', '1995-04-12', 'FEMALE'],
    ['male born 2000', '079200000001', '2000-01-01', 'MALE'],
    ['female born 2005', '079305000001', '2005-12-31', 'FEMALE'],
    ['male born 1900', '001000000001', '1900-01-01', 'MALE'],
    ['female born 1999', '001199000001', '1999-12-31', 'FEMALE'],
    ['other gender born 1990', '001190000001', '1990-06-01', 'OTHER'],
  ] as const)('accepts a %s', (_case, number, dateOfBirth, gender) => {
    expect(isNationalIdOfHolder(number, { dateOfBirth, gender })).toBe(true);
  });

  it.each([
    ['11 digits', '03408000196', '1980-05-01', 'MALE'],
    ['13 digits', '0340800019611', '1980-05-01', 'MALE'],
    ['a letter', '03408000196A', '1980-05-01', 'MALE'],
    ['the female code for a man', '034180001961', '1980-05-01', 'MALE'],
    ['the male code for a woman', '001095012345', '1995-04-12', 'FEMALE'],
    ['the 21st century code for 1999', '001299000001', '1999-12-31', 'MALE'],
    ['the 20th century code for 2000', '079000000001', '2000-01-01', 'MALE'],
    ['another year of birth', '034081001961', '1980-05-01', 'MALE'],
    ['the 21st century code for 1995, gender other', '001295012345', '1995-04-12', 'OTHER'],
  ] as const)('refuses %s', (_case, number, dateOfBirth, gender) => {
    expect(isNationalIdOfHolder(number, { dateOfBirth, gender })).toBe(false);
  });

  it('checks only the gender when the profile has no date of birth', () => {
    expect(isNationalIdOfHolder('034280001961', { dateOfBirth: null, gender: 'MALE' })).toBe(true);
    expect(isNationalIdOfHolder('034380001961', { dateOfBirth: null, gender: 'MALE' })).toBe(false);
  });

  it('checks only the year and century when the profile has no gender', () => {
    expect(isNationalIdOfHolder('034180001961', { dateOfBirth: '1980-05-01', gender: null })).toBe(
      true,
    );
    expect(isNationalIdOfHolder('034280001961', { dateOfBirth: '1980-05-01', gender: null })).toBe(
      false,
    );
  });

  it('checks only the 12 digits when the profile has neither', () => {
    expect(isNationalIdOfHolder('999999999999', { dateOfBirth: null, gender: null })).toBe(true);
  });
});

describe('maskLastFour', () => {
  it('AC-4.04 keeps only the last 4 digits', () => {
    expect(maskLastFour('0123456789')).toBe('******6789');
    expect(maskLastFour('001099012345')).toBe('********2345');
  });

  it('leaves a short value and an empty value as they are', () => {
    expect(maskLastFour('1234')).toBe('1234');
    expect(maskLastFour(null)).toBeNull();
  });
});
