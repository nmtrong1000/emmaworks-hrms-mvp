import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { CONTRACT_CHANGE_ACTIONS } from '@app/core/api/enums';
import { keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { AuthService } from '@app/core/auth/auth.service';
import { hasHrPermissions } from '@app/core/auth/role';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier } from '@app/core/ui/notifier';
import { Breadcrumb } from '@app/shared/components/breadcrumb';
import { StatusChip } from '@app/shared/components/status-chip';
import type { AllowanceType } from '@app/shared/models/allowance-type';
import { AllowanceTypesStore } from '@app/shared/services/allowance-types-store';
import { PositionsStore } from '@app/shared/services/positions-store';
import { ContractForm, type ContractInput } from '@app/features/employees/components/contract-form';
import { ContractTermsView } from '@app/features/employees/components/contract-terms-view';
import {
  CONTRACT_STATUS_TONE,
  type Contract,
  type ContractAppendix,
  type ContractsMode,
  type PaperAction,
  findPaperInEffect,
  listOfferedTypes,
  listPaperActions,
} from '@app/features/employees/models/contract';
import { ContractActions } from '@app/features/employees/services/contract-actions';
import { ContractsStore } from '@app/features/employees/services/contracts-store';

interface ShownContract {
  readonly contract: Contract;
  readonly mode: ContractsMode;
  readonly hasPendingRequest: boolean;
  readonly allowanceTypes: readonly AllowanceType[];
}

type ActionPlace = 'appendices' | 'form' | 'signedCopy';

/** Where the page shows each action of the contract itself. */
const CONTRACT_ACTIONS: Readonly<Record<ActionPlace, readonly PaperAction['kind'][]>> = {
  appendices: [CONTRACT_CHANGE_ACTIONS.ADD_APPENDIX],
  form: [CONTRACT_CHANGE_ACTIONS.DELETE_CONTRACT],
  signedCopy: [CONTRACT_CHANGE_ACTIONS.ADD_SIGNED_COPY, CONTRACT_CHANGE_ACTIONS.DELETE_SIGNED_COPY],
};

@Component({
  selector: 'app-contract-page',
  imports: [
    Breadcrumb,
    ContractForm,
    ContractTermsView,
    MatButtonModule,
    MatProgressBarModule,
    NgTemplateOutlet,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './contract-page.html',
  styleUrl: './contract-page.scss',
  providers: [ContractActions],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractPage {
  readonly id = input.required<string>();
  /** From the route: opened from one's own profile. */
  readonly isOwn = input.required<boolean>();

  private readonly store = inject(ContractsStore);
  private readonly allowanceTypes = inject(AllowanceTypesStore);
  private readonly positions = inject(PositionsStore);
  private readonly notifier = inject(Notifier);
  private readonly router = inject(Router);
  private readonly isHr = hasHrPermissions(inject(AuthService).user()?.role);
  protected readonly actions = inject(ContractActions);

  protected readonly today = getCompanyToday();
  protected readonly statusTone = CONTRACT_STATUS_TONE;
  private readonly version = signal(0);

  private readonly source = computed(() => ({
    id: this.id(),
    isOwn: this.isOwn(),
    version: this.version(),
  }));
  protected readonly state = toSignal(
    toObservable(this.source).pipe(
      switchMap(({ id, isOwn }) => loadValue(this.load(id, isOwn))),
      keepValueWhileLoading<ShownContract>(),
    ),
    { initialValue: { kind: 'loading' } as const },
  );

  constructor() {
    this.actions.saved.pipe(takeUntilDestroyed()).subscribe(({ kind, mode }) => {
      if (kind === CONTRACT_CHANGE_ACTIONS.DELETE_CONTRACT && mode === 'direct') {
        void this.router.navigate(['/contracts'], { replaceUrl: true });
      } else {
        this.reload();
      }
    });
  }

  protected listAppendixActions(shown: ShownContract, appendix: ContractAppendix): PaperAction[] {
    return shown.mode === 'view' ? [] : listPaperActions(shown.contract, appendix);
  }

  protected listContractActions(shown: ShownContract, place: ActionPlace): PaperAction[] {
    return shown.mode === 'view'
      ? []
      : listPaperActions(shown.contract, null).filter(({ kind }) =>
          CONTRACT_ACTIONS[place].includes(kind),
        );
  }

  protected isInEffect(contract: Contract, paperId: string): boolean {
    return findPaperInEffect(contract, this.today) === paperId;
  }

  protected buildSave({
    contract: { id },
    mode,
  }: ShownContract): (input: ContractInput) => Observable<unknown> {
    return ({ contract, signedCopy }) => {
      const isRequest = mode === 'request';
      const saved = isRequest
        ? this.store.requestChange(
            { action: CONTRACT_CHANGE_ACTIONS.UPDATE_CONTRACT, contractId: id, contract },
            signedCopy,
          )
        : this.store.update(id, contract);
      return saved.pipe(
        tap(() => {
          this.notifier.show(
            isRequest ? 'employees.profile.submitted' : 'employees.contracts.saved',
          );
          this.reload();
        }),
      );
    };
  }

  private reload(): void {
    this.version.update((version) => version + 1);
  }

  private load(id: string, isOwn: boolean): Observable<ShownContract> {
    return this.store.get(id, isOwn).pipe(
      switchMap((contract) => {
        const mode = this.getMode(contract);
        return forkJoin([
          mode === 'request' ? this.store.hasPendingRequest() : of(false),
          mode === 'view'
            ? of(null)
            : forkJoin([this.allowanceTypes.load(), this.positions.load()]),
        ]).pipe(
          map(([hasPendingRequest]) => ({
            contract,
            mode,
            hasPendingRequest,
            allowanceTypes: listOfferedTypes(this.allowanceTypes.items(), contract),
          })),
        );
      }),
    );
  }

  private getMode({ canEdit, isOwn }: Contract): ContractsMode {
    if (canEdit) {
      return 'direct';
    }
    return isOwn && this.isHr ? 'request' : 'view';
  }
}
