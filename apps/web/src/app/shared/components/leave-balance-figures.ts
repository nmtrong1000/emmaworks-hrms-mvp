import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '@app/core/i18n/language';
import {
  type LeaveBalance,
  formatDays,
  getTotalDays,
  toShare,
} from '@app/shared/models/leave-balance';

/** The days left of a year, and what the granted days went to. */
@Component({
  selector: 'app-leave-balance-figures',
  imports: [TranslatePipe],
  template: `
    @let value = balance();
    <dl class="key-figure">
      <dt>{{ 'common.leaveBalance.available' | translate }}</dt>
      <dd>
        {{ format(value.availableDays) }}
        <span class="of">{{
          'common.leaveBalance.ofTotal' | translate: { days: format(totalDays()) }
        }}</span>
      </dd>
    </dl>
    <div class="share-bar" aria-hidden="true">
      @for (part of parts(); track part.key) {
        @if (part.share > 0) {
          <span [class]="part.key" [style.flex-grow]="part.share"></span>
        }
      }
    </div>
    <div class="legend">
      <dl>
        @for (part of parts(); track part.key) {
          <div>
            <dt [class]="part.key">{{ 'common.leaveBalance.' + part.key | translate }}</dt>
            <dd>{{ format(part.days) }}</dd>
          </div>
        }
      </dl>
      <p class="muted">
        {{
          (value.openingBalance ? 'common.leaveBalance.opening' : 'common.leaveBalance.entitled')
            | translate: { days: format(value.entitledDays) }
        }}
        @if (hasCarriedOver()) {
          {{
            'common.leaveBalance.carriedOver' | translate: { days: format(value.carriedOverDays) }
          }}
        }
      </p>
    </div>
    @if (value.asOf !== null) {
      <p class="muted as-of">{{ 'common.leaveBalance.asOf' | translate: { date: value.asOf } }}</p>
    }
  `,
  styleUrl: './leave-balance-figures.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveBalanceFigures {
  readonly balance = input.required<LeaveBalance>();
  private readonly language = inject(LanguageService);

  protected readonly totalDays = computed(() => getTotalDays(this.balance()));
  protected readonly hasCarriedOver = computed(() => Number(this.balance().carriedOverDays) !== 0);
  protected readonly parts = computed(() => {
    const { availableDays, pendingDays, usedDays } = this.balance();
    return [
      { key: 'available', days: availableDays, share: toShare(availableDays) },
      { key: 'pending', days: pendingDays, share: toShare(pendingDays) },
      { key: 'used', days: usedDays, share: toShare(usedDays) },
    ] as const;
  });

  protected format(days: string): string {
    return formatDays(days, this.language.current());
  }
}
