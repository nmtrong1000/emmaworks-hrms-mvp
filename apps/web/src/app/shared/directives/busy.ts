import {
  type ComponentRef,
  DestroyRef,
  Directive,
  ElementRef,
  ViewContainerRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

/**
 * The loading state of a button that sends a request: while `appBusy` is true the button shows a
 * small spinner before its label and tells screen readers it is busy. Disable the button too.
 *
 * `<button mat-flat-button type="submit" [appBusy]="saving()" [disabled]="saving()">`
 */
@Directive({
  selector: 'button[appBusy]',
  host: { '[attr.aria-busy]': 'appBusy() || null' },
})
export class Busy {
  readonly appBusy = input(false);

  private readonly button = inject<ElementRef<HTMLButtonElement>>(ElementRef);
  private readonly container = inject(ViewContainerRef);
  private spinner: ComponentRef<MatProgressSpinner> | null = null;

  constructor() {
    effect(() => {
      if (this.appBusy()) {
        this.showSpinner();
      } else {
        this.hideSpinner();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.hideSpinner();
    });
  }

  private showSpinner(): void {
    if (this.spinner !== null) {
      return;
    }
    const spinner = this.container.createComponent(MatProgressSpinner);
    spinner.setInput('mode', 'indeterminate');
    spinner.setInput('diameter', 18);
    const element = spinner.injector.get<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    element.classList.add('busy-spinner');
    element.setAttribute('aria-hidden', 'true');
    // Inside the button, before the label that Material buttons wrap their text in.
    const button = this.button.nativeElement;
    button.insertBefore(element, button.querySelector('.mdc-button__label'));
    this.spinner = spinner;
  }

  private hideSpinner(): void {
    this.spinner?.destroy();
    this.spinner = null;
  }
}
