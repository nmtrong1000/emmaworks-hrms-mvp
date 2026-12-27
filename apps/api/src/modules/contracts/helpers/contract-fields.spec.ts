import type { FieldDefinition } from '@api/common/document-template/fields';
import { ContractTemplateKind } from '@api/generated/prisma/enums';
import { getFields } from './contract-fields';

describe('getFields', () => {
  describe.each(Object.values(ContractTemplateKind))('given a template for %s', (kind) => {
    it('when a field is worked out from another one, then that one is in the list too', () => {
      const fields = getFields(kind);
      const sources = Object.values<FieldDefinition>(fields).flatMap(({ source }) => source ?? []);

      expect(sources.filter((source) => !Object.hasOwn(fields, source))).toEqual([]);
    });
  });

  describe('given the terms of a contract', () => {
    it('when the template is for an appendix, then only the changed terms are in the list', () => {
      const fields = Object.keys(getFields(ContractTemplateKind.APPENDIX));

      expect(fields).toContain('appendix.changed_terms');
      expect(fields).not.toContain('contract.base_salary');
    });
  });
});
