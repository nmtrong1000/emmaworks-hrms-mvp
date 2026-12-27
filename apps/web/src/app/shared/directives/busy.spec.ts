import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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

describe('Busy', () => {
  let fixture: ComponentFixture<Host>;
  let button: HTMLButtonElement;

  beforeEach(() => {
    jest.useFakeTimers();
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    button = fixture.debugElement.query(By.css('button')).nativeElement as HTMLButtonElement;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('given the button is idle', () => {
    it('when it shows, then no spinner is on it', () => {
      const spinner = button.querySelector('mat-progress-spinner');

      expect(spinner).toBeNull();
      expect(button.getAttribute('aria-busy')).toBeNull();
    });
  });
  describe('given the answer comes within 300 ms', () => {
    it('when the button was busy, then no spinner ever shows', () => {
      fixture.componentInstance.busy.set(true);
      fixture.detectChanges();
      jest.advanceTimersByTime(299);
      expect(button.querySelector('mat-progress-spinner')).toBeNull();
      expect(button.getAttribute('aria-busy')).toBe('true');

      fixture.componentInstance.busy.set(false);
      fixture.detectChanges();
      jest.advanceTimersByTime(1000);

      expect(button.querySelector('mat-progress-spinner')).toBeNull();
    });
  });
  describe('given the button is busy for 300 ms', () => {
    beforeEach(() => {
      fixture.componentInstance.busy.set(true);
      fixture.detectChanges();
      jest.advanceTimersByTime(300);
    });

    it('when it shows, then a spinner comes before the label and the label stays', () => {
      const spinner = button.querySelector('mat-progress-spinner');

      expect(spinner?.nextElementSibling?.classList.contains('mdc-button__label')).toBe(true);
      expect(button.getAttribute('aria-busy')).toBe('true');
      expect(button.textContent.trim()).toBe('Lưu');
    });

    it('when it is no longer busy, then the spinner goes', () => {
      fixture.componentInstance.busy.set(false);
      fixture.detectChanges();

      expect(button.querySelector('mat-progress-spinner')).toBeNull();
      expect(button.getAttribute('aria-busy')).toBeNull();
    });
  });
});
