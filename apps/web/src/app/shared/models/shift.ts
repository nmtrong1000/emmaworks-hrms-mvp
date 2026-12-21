import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type Shift = Schemas['ShiftDto'];
export type SaveShift = Schemas['SaveShiftDto'];
export type ShiftAssignment = Schemas['ShiftAssignmentDto'];

/** A time of day as `HH:mm`, the same rule as the API. */
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
