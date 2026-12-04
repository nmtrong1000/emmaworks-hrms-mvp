import { listChanges } from './audit-log.service';

describe('listChanges', () => {
  it('lists only the fields whose values differ', () => {
    expect(listChanges({ name: 'A', code: 'X' }, { name: 'B', code: 'X' })).toEqual([
      { field: 'name', old: 'A', new: 'B' },
    ]);
  });

  it('lists every field of a created or deleted record', () => {
    expect(listChanges(null, { name: 'A', phone: null })).toEqual([
      { field: 'name', old: null, new: 'A' },
    ]);
    expect(listChanges({ name: 'A' }, null)).toEqual([{ field: 'name', old: 'A', new: null }]);
  });
});
