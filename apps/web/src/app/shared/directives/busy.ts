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

// A quick answer shows no spinner, so the button does not flash.
const SPINNER_DELAY_MS = 300;

@Directive({
  selector: 'button[appBusy]',
  host: { '[attr.aria-busy]': 'appBusy() || null' },
})
export class Busy {
  readonly appBusy = input(false);

  private readonly button = inject<ElementRef<HTMLButtonElement>>(ElementRef);
  private readonly container = inject(ViewContainerRef);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private spinner: ComponentRef<MatProgressSpinner> | null = null;

  constructor() {
    effect(() => {
      if (this.appBusy()) {
        this.timer ??= setTimeout(() => {
          this.showSpinner();
        }, SPINNER_DELAY_MS);
      } else {
        this.hideSpinner();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.hideSpinner();
    });
  }

  private showSpinner(): void {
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
    clearTimeout(this.timer);
    this.timer = undefined;
    this.spinner?.destroy();
    this.spinner = null;
  }
}
