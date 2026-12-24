import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '@app/core/i18n/language';
import type { ProfileContractChange } from '@app/features/employees/models/contract';
import { listProposedRows } from '@app/features/employees/models/proposed-contract';

/** The change of a contract that a profile change request asks for. */
@Component({
  selector: 'app-proposed-contract',
  imports: [NgTemplateOutlet, TranslatePipe],
  template: `
    <ng-template #shown let-value>
      @if (value === null) {
        <span class="muted">{{ 'employees.approvals.emptyValue' | translate }}</span>
      } @else if ('key' in value) {
        {{ value.key | translate }}
      } @else {
        {{ value.text }}
      }
    </ng-template>

    @let request = change();
    <p class="title">
      {{ 'enums.ContractChangeAction.' + request.action | translate }}:
      {{ request.contractNumber ?? ('employees.contracts.gone' | translate) }}
      @if (request.appendixId !== null) {
        ({{ 'employees.contracts.appendix' | translate }})
      }
    </p>
    <ul>
      @for (row of rows(); track row.field) {
        <li>
          <span class="field">{{ 'employees.contracts.fields.' + row.field | translate }}:</span>
          @if (hasCurrent()) {
            <span class="muted">
              <ng-container *ngTemplateOutlet="shown; context: { $implicit: row.current }" />
            </span>
            →
          }
          <ng-container *ngTemplateOutlet="shown; context: { $implicit: row.proposed }" />
        </li>
      }
      @if (request.signedCopy; as signedCopy) {
        <li>
          <span class="field">{{ 'employees.contracts.signedCopy' | translate }}:</span>
          @if (canDownload()) {
            <button
              type="button"
              class="link"
              [disabled]="busy()"
              [attr.aria-label]="
                ('common.actions.download' | translate) + ': ' + signedCopy.fileName
              "
              (click)="downloadClick.emit()"
            >
              {{ signedCopy.fileName }}
            </button>
          } @else {
            {{ signedCopy.fileName }}
          }
        </li>
      }
    </ul>
  `,
  styleUrl: './proposed-contract.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposedContract {
  readonly change = input.required<ProfileContractChange>();
  /** Only the signed copy of a pending request is kept apart from the contract. */
  readonly canDownload = input(false);
  readonly busy = input(false);

  readonly downloadClick = output();

  private readonly language = inject(LanguageService);
  protected readonly rows = computed(() =>
    listProposedRows(this.change(), this.language.current()),
  );
  protected readonly hasCurrent = computed(
    () => this.change().currentContract !== null || this.change().currentAppendix !== null,
  );
}
