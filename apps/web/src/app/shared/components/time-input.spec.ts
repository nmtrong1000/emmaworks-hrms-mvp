import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { provideTranslateService } from '@ngx-translate/core';
import { TimeInput, TimePicker } from './time-input';

@Component({
  imports: [MatFormFieldModule, MatInputModule, ReactiveFormsModule, TimeInput, TimePicker],
  template: `
    <mat-form-field>
      <input matInput [appTimeInput]="picker" [formControl]="time" />
      <app-time-picker #picker matIconSuffix usualTime="17:00" />
    </mat-form-field>
  `,
})
class Host {
  readonly time = new FormControl('', { nonNullable: true });
}

describe('TimeInput', () => {
  let fixture: ComponentFixture<Host>;
  let time: FormControl<string>;
  let input: HTMLInputElement;

  function type(text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  function pick(column: 0 | 1, number: string): void {
    const list = document.querySelectorAll('[role=listbox]')[column];
    const option = Array.from(list.querySelectorAll<HTMLElement>('[role=option]')).find(
      (item) => item.textContent.trim() === number,
    );
    option?.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    time = fixture.componentInstance.time;
    const element: unknown = fixture.nativeElement;
    if (!(element instanceof HTMLElement)) throw new Error('No element');
    const found = element.querySelector('input');
    if (found === null) throw new Error('No input');
    input = found;
  });

  describe('given an empty field', () => {
    it.each([
      ['17:20', '17:20'],
      ['1720', '17:20'],
      ['830', '08:30'],
      ['8h30', '08:30'],
      ['8', '08:00'],
    ])('when the user types %s, then it is %s', (text, expected) => {
      type(text);

      expect(time.value).toBe(expected);
      expect(time.valid).toBe(true);
      expect(input.value).toBe(expected);
    });

    it.each(['25:00', '12:60', '2599', 'abc'])(
      'when the user types %s, then the text stays and the field is wrong',
      (text) => {
        type(text);

        expect(input.value).toBe(text);
        expect(time.hasError('time')).toBe(true);
      },
    );

    it('when the user picks the hour 18 and the minute 07, then it is 18:07 and closes', () => {
      input.click();
      fixture.detectChanges();
      pick(0, '18');
      pick(1, '07');

      expect(time.value).toBe('18:07');
      expect(input.value).toBe('18:07');
      expect(document.querySelector('[role=listbox]')).toBeNull();
    });

    it('when the user picks the minute first, then the hour can still be picked', () => {
      input.click();
      fixture.detectChanges();
      pick(1, '45');

      expect(time.value).toBe('17:45');
      expect(document.querySelector('[role=listbox]')).not.toBeNull();
    });
  });
});
