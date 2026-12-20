import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import {
  type FilterOption,
  type FilterValues,
  type TableFilter,
  getFilterKeys,
  getFilterOptions,
} from '@app/shared/table-config';

/** The filters of a table as a form: the list changes only when the user applies them. */
@Component({
  selector: 'app-table-filters',
  imports: [
    FormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
  ],
  templateUrl: './table-filters.html',
  styleUrl: './table-filters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableFilters {
  readonly filters = input.required<readonly TableFilter[]>();
  readonly values = input.required<FilterValues>();
  readonly applied = output<FilterValues>();
  readonly cleared = output();
  readonly closed = output();

  protected readonly draft = linkedSignal(() => this.values());

  protected getOptions(filter: TableFilter): readonly FilterOption[] {
    return getFilterOptions(filter);
  }

  /**
   * The Date of a day stays the same object until the day changes: with a new one, ngModel writes
   * the field again, over what the user is typing in it.
   */
  protected readonly dates = linkedSignal<FilterValues, Readonly<Record<string, Date | null>>>({
    source: this.draft,
    computation: (draft, previous) =>
      Object.fromEntries(
        this.filters()
          .filter(({ kind }) => kind === 'dates' || kind === 'day')
          .flatMap((filter) => getFilterKeys(filter))
          .map((key) => {
            const day = draft[key]?.[0];
            if (previous !== undefined && previous.source[key]?.[0] === day) {
              return [key, previous.value[key] ?? null];
            }
            return [key, day === undefined ? null : fromDay(day)];
          }),
      ),
  }).asReadonly();

  protected readonly maxDates = computed<Readonly<Record<string, Date | null>>>(() =>
    Object.fromEntries(
      this.filters().flatMap((filter) =>
        filter.kind === 'day' && filter.max !== undefined
          ? [[filter.key, fromDay(filter.max)]]
          : [],
      ),
    ),
  );

  protected set(key: string, values: readonly string[]): void {
    this.draft.update((draft) => ({ ...draft, [key]: values }));
  }

  protected setDate(key: string, date: Date | null): void {
    this.set(key, date === null ? [] : [toDay(date)]);
  }

  /** A day that is always set keeps its value when its field is empty or past the last day. */
  protected apply(): void {
    const days = this.filters().flatMap((filter): [string, readonly string[]][] => {
      if (filter.kind !== 'day') {
        return [];
      }
      const value = this.draft()[filter.key]?.[0];
      const isAllowed = value !== undefined && (filter.max === undefined || value <= filter.max);
      return isAllowed ? [] : [[filter.key, this.values()[filter.key] ?? []]];
    });
    this.applied.emit({ ...this.draft(), ...Object.fromEntries(days) });
  }
}
