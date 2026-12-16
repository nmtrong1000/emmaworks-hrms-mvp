import { listChanges } from './audit-log.service';

describe('listChanges', () => {
  describe('given a record with a name and a code', () => {
    it('when a record is updated, then only the fields whose values differ are listed', () => {
      const changes = listChanges({ name: 'A', code: 'X' }, { name: 'B', code: 'X' });

      expect(changes).toEqual([{ field: 'name', old: 'A', new: 'B' }]);
    });

    it('when a record is created, then every field with a value is listed', () => {
      const changes = listChanges(null, { name: 'A', phone: null });

      expect(changes).toEqual([{ field: 'name', old: null, new: 'A' }]);
    });

    it('when a record is deleted, then every field is listed', () => {
      const changes = listChanges({ name: 'A' }, null);

      expect(changes).toEqual([{ field: 'name', old: 'A', new: null }]);
    });
  });
});
