import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { type Observable, Subject, filter, map, switchMap } from 'rxjs';
import { ApiError, getErrorKey } from '@app/core/api/api-error';
import { CONTRACT_CHANGE_ACTIONS } from '@app/core/api/enums';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import type { AllowanceType } from '@app/shared/models/allowance-type';
import { AllowanceTypesStore } from '@app/shared/services/allowance-types-store';
import {
  AppendixDialog,
  type AppendixDialogData,
} from '@app/features/employees/components/appendix-dialog';
import {
  SignedCopyDialog,
  type SignedCopyDialogData,
} from '@app/features/employees/components/signed-copy-dialog';
import {
  type Contract,
  type ContractAppendix,
  type ContractTerms,
  type ContractsMode,
  type DeleteAction,
  type PaperAction,
  listOfferedTypes,
} from '@app/features/employees/models/contract';
import { ContractsStore, type PaperId } from './contracts-store';

@Injectable()
export class ContractActions {
  private readonly store = inject(ContractsStore);
  private readonly allowanceTypes = inject(AllowanceTypesStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);
  /** After a change or a request was saved. */
  readonly saved = new Subject<{
    readonly kind: PaperAction['kind'];
    readonly mode: ContractsMode;
  }>();
  private mode: ContractsMode = 'view';

  run(action: PaperAction, mode: ContractsMode): void {
    this.mode = mode;
    this.errorKey.set(null);
    switch (action.kind) {
      case CONTRACT_CHANGE_ACTIONS.ADD_APPENDIX:
        this.openAppendix(action.kind, action.contract, null);
        return;
      case CONTRACT_CHANGE_ACTIONS.UPDATE_APPENDIX:
        this.openAppendix(action.kind, action.contract, action.appendix);
        return;
      case CONTRACT_CHANGE_ACTIONS.ADD_SIGNED_COPY:
        this.openSignedCopy(action.contract, action.appendix);
        return;
      default:
        this.confirmDelete(action);
    }
  }

  download(paper: PaperId, isOwn: boolean): void {
    this.busy.set(true);
    this.errorKey.set(null);
    this.store
      .downloadSignedCopy(paper, isOwn)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.fail(error);
        },
      });
  }

  /** Its error is a toast: the button of an appendix can be far below the notice of the page. */
  downloadWordFile(paper: PaperId): void {
    // A double click comes before the button is disabled, and would make two files.
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.store
      .downloadWordFile(paper)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          const isAppendixTemplateMissing =
            paper.appendixId !== null &&
            error instanceof ApiError &&
            error.code === 'CONTRACTS_TEMPLATE_MISSING';
          this.notifier.showError(
            isAppendixTemplateMissing
              ? 'employees.contracts.appendixTemplateMissing'
              : getErrorKey(error),
          );
        },
      });
  }

  private openAppendix(
    kind: 'ADD_APPENDIX' | 'UPDATE_APPENDIX',
    contract: Contract,
    appendix: ContractAppendix | null,
  ): void {
    const isRequest = this.mode === 'request';
    const terms = appendix ?? contract.currentTerms;
    this.openWithTypes(kind, terms, (allowanceTypes) =>
      this.dialog
        .open<AppendixDialog, AppendixDialogData, true>(
          AppendixDialog,
          createDialogConfig<AppendixDialogData>(
            {
              title:
                appendix === null
                  ? 'employees.contracts.addAppendixTitle'
                  : 'employees.contracts.editAppendixTitle',
              confirm: this.getConfirmKey('common.actions.save'),
              contractNumber: contract.number,
              appendix,
              terms,
              allowanceTypes,
              hasSignedCopy: isRequest,
              save: (form, signedCopy) => {
                if (appendix === null) {
                  return isRequest
                    ? this.store.requestChange(
                        {
                          action: CONTRACT_CHANGE_ACTIONS.ADD_APPENDIX,
                          contractId: contract.id,
                          appendix: form,
                        },
                        signedCopy,
                      )
                    : this.store.addAppendix(contract.id, form);
                }
                return isRequest
                  ? this.store.requestChange(
                      {
                        action: CONTRACT_CHANGE_ACTIONS.UPDATE_APPENDIX,
                        contractId: contract.id,
                        appendixId: appendix.id,
                        appendix: form,
                      },
                      signedCopy,
                    )
                  : this.store.updateAppendix(contract.id, appendix.id, form);
              },
            },
            this.injector,
          ),
        )
        .afterClosed(),
    );
  }

  private openSignedCopy(contract: Contract, appendix: ContractAppendix | null): void {
    const paper = { contractId: contract.id, appendixId: appendix?.id ?? null };
    this.finish(
      CONTRACT_CHANGE_ACTIONS.ADD_SIGNED_COPY,
      this.dialog
        .open<SignedCopyDialog, SignedCopyDialogData, true>(
          SignedCopyDialog,
          createDialogConfig<SignedCopyDialogData>(
            {
              name: contract.number,
              confirm: this.getConfirmKey('common.actions.upload'),
              save: (signedCopy) =>
                this.mode === 'request'
                  ? this.store.requestChange(
                      {
                        action: CONTRACT_CHANGE_ACTIONS.ADD_SIGNED_COPY,
                        contractId: contract.id,
                        appendixId: appendix?.id,
                      },
                      signedCopy,
                    )
                  : this.store.attachSignedCopy(paper, signedCopy),
            },
            this.injector,
          ),
        )
        .afterClosed(),
    );
  }

  private confirmDelete(action: DeleteAction): void {
    const { kind, contract } = action;
    const appendix = 'appendix' in action ? action.appendix : null;
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig<ConfirmDialogData>(
          {
            title: `employees.contracts.confirm.${kind}`,
            message:
              this.mode === 'request'
                ? 'employees.contracts.requestHint'
                : `employees.contracts.confirm.${kind}_HINT`,
            confirm: this.getConfirmKey('common.actions.delete'),
            parameters: { name: contract.number, date: appendix?.effectiveFrom ?? '' },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return this.mode === 'request'
            ? this.store.requestChange(
                { action: kind, contractId: contract.id, appendixId: appendix?.id },
                null,
              )
            : this.deleteNow(action);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.succeed(kind, 'employees.contracts.deleted');
        },
        error: (error: unknown) => {
          this.fail(error);
        },
      });
  }

  private deleteNow(action: DeleteAction): Observable<unknown> {
    const { id } = action.contract;
    switch (action.kind) {
      case CONTRACT_CHANGE_ACTIONS.DELETE_CONTRACT:
        return this.store.delete(id);
      case CONTRACT_CHANGE_ACTIONS.DELETE_APPENDIX:
        return this.store.deleteAppendix(id, action.appendix.id);
      case CONTRACT_CHANGE_ACTIONS.DELETE_SIGNED_COPY:
        return this.store.deleteSignedCopy({
          contractId: id,
          appendixId: action.appendix?.id ?? null,
        });
    }
  }

  private openWithTypes(
    kind: PaperAction['kind'],
    terms: ContractTerms,
    open: (types: readonly AllowanceType[]) => Observable<true | undefined>,
  ): void {
    this.finish(
      kind,
      this.allowanceTypes.load().pipe(
        map(() => listOfferedTypes(this.allowanceTypes.items(), terms)),
        switchMap(open),
      ),
    );
  }

  private finish(kind: PaperAction['kind'], closed: Observable<true | undefined>): void {
    closed
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.succeed(kind, 'employees.contracts.saved');
        },
        error: (error: unknown) => {
          this.fail(error);
        },
      });
  }

  private succeed(kind: PaperAction['kind'], directKey: string): void {
    this.busy.set(false);
    this.notifier.show(this.mode === 'request' ? 'employees.profile.submitted' : directKey);
    this.saved.next({ kind, mode: this.mode });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.errorKey.set(getErrorKey(error));
  }

  private getConfirmKey(directKey: string): string {
    return this.mode === 'request' ? 'employees.profile.submit' : directKey;
  }
}
