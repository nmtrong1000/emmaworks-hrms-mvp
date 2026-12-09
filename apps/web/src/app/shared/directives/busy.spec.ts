import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatButtonModule } from '@angular/material/button';
import { Busy } from './busy';

@Component({
  imports: [Busy, MatButtonModule],
  template: `<button mat-flat-button type="submit" [appBusy]="busy()">Lưu</button>`,
})
class Host {
  readonly busy = signal(false);
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const button = fixture.debugElement.query(By.css('button')).nativeElement as HTMLButtonElement;
  return { fixture, button };
}

describe('Busy', () => {
  it('shows a spinner before the label while busy, and removes it after', () => {
    const { fixture, button } = render();
    expect(button.querySelector('mat-progress-spinner')).toBeNull();
    expect(button.getAttribute('aria-busy')).toBeNull();

    fixture.componentInstance.busy.set(true);
    fixture.detectChanges();
    const spinner = button.querySelector('mat-progress-spinner');
    expect(spinner?.nextElementSibling?.classList.contains('mdc-button__label')).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.textContent.trim()).toBe('Lưu');

    fixture.componentInstance.busy.set(false);
    fixture.detectChanges();
    expect(button.querySelector('mat-progress-spinner')).toBeNull();
    expect(button.getAttribute('aria-busy')).toBeNull();
  });
});
