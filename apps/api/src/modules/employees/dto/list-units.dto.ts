import { buildSearchQuery } from '@api/common/http/list-query';

const SORT_FIELDS = ['name', 'employeeCount'] as const;
export type UnitSortField = (typeof SORT_FIELDS)[number];

export class ListUnitsQueryDto extends buildSearchQuery(SORT_FIELDS, ['name']) {}
