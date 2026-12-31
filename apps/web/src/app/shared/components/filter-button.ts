import { A11yModule } from '@angular/cdk/a11y';
import { BreakpointObserver } from '@angular/cdk/layout';
import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import type { FilterValues, TableFilter } from '@app/shared/table-config';
import { TableFilters } from './table-filters';

export const PHONE_LAYOUT = '(max-width: 599px)';

/** The filter button and its panel, which covers the whole screen of a phone. */
@Component({
  selector: 'app-filter-button',
  imports: [A11yModule, MatButtonModule, MatIconModule, OverlayModule, TableFilters, TranslatePipe],
  template: `
    <button
      mat-stroked-button
      type="button"
      cdkOverlayOrigin
      #origin="cdkOverlayOrigin"
      aria-haspopup="dialog"
      [attr.aria-expanded]="isOpen()"
      (click)="isOpen.set(true)"
    >
      <mat-icon>filter_list</mat-icon>
      {{ 'common.table.filter' | translate }}
      @if (activeCount() > 0) {
        <span class="count">{{ activeCount() }}</span>
      }
    </button>
    <ng-template
      cdkConnectedOverlay
      cdkConnectedOverlayHasBackdrop
      cdkConnectedOverlayBackdropClass="cdk-overlay-transparent-backdrop"
      [cdkConnectedOverlayOrigin]="origin"
      [cdkConnectedOverlayOpen]="isOpen()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayPanelClass]="isPhone() ? 'table-panel-full' : 'table-panel'"
      [cdkConnectedOverlayPush]="true"
      [cdkConnectedOverlayViewportMargin]="isPhone() ? 0 : 8"
      (backdropClick)="isOpen.set(false)"
      (detach)="isOpen.set(false)"
    >
      <app-table-filters
        role="dialog"
        cdkTrapFocus
        cdkTrapFocusAutoCapture
        [attr.aria-label]="'common.table.filter' | translate"
        [filters]="filters()"
        [values]="values()"
        (applied)="apply($event)"
        (cleared)="clear()"
        (closed)="isOpen.set(false)"
      />
    </ng-template>
  `,
  styles: `
    :host {
      // As tall as a search box beside it, with the same text size.
      --mat-button-outlined-container-height: 48px;
      --mat-button-outlined-label-text-size: var(--mat-sys-body-large-size);
      display: block;
    }
    .count {
      display: inline-block;
      min-width: 20px;
      margin-left: 4px;
      border-radius: 10px;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      font: var(--mat-sys-label-small);
      line-height: 20px;
      text-align: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilterButton {
  readonly filters = input.required<readonly TableFilter[]>();
  readonly values = input.required<FilterValues>();
  readonly activeCount = input.required<number>();
  readonly applied = output<FilterValues>();
  readonly cleared = output();

  protected readonly isOpen = signal(false);
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  ];
  protected readonly isPhone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE_LAYOUT)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  protected apply(values: FilterValues): void {
    this.isOpen.set(false);
    this.applied.emit(values);
  }

  protected clear(): void {
    this.isOpen.set(false);
    this.cleared.emit();
  }
}
