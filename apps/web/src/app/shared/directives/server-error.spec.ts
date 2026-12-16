import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { By } from '@angular/platform-browser';
import { provideTranslateService } from '@ngx-translate/core';
import { ServerError } from './server-error';

@Component({
  imports: [MatFormFieldModule, MatInputModule, ReactiveFormsModule, ServerError],
  template: `
    <mat-form-field>
      <mat-label>Số CCCD</mat-label>
      <input matInput [formControl]="control" />
      <mat-error [appServerError]="control" />
    </mat-form-field>
  `,
})
class Host {
  readonly control = new FormControl('001195012345');
}

describe('ServerError', () => {
  let fixture: ComponentFixture<Host>;

  const readErrors = () =>
    fixture.debugElement
      .queryAll(By.css('mat-error'))
      .map((error) => (error.nativeElement as HTMLElement).textContent.trim());

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
  });

  describe('given the field holds a national ID', () => {
    it('when the API refuses the field, then its message shows under the field', () => {
      const { control } = fixture.componentInstance;

      control.setErrors({ server: 'errors.EMPLOYEES_NATIONAL_ID_MISMATCH' });
      control.markAsTouched();
      fixture.detectChanges();

      expect(readErrors()).toEqual(['errors.EMPLOYEES_NATIONAL_ID_MISMATCH']);
    });
  });
  describe('given the API refused the field', () => {
    beforeEach(() => {
      const { control } = fixture.componentInstance;
      control.setErrors({ server: 'errors.EMPLOYEES_NATIONAL_ID_MISMATCH' });
      control.markAsTouched();
      fixture.detectChanges();
    });

    it('when the field is edited, then the message hides', () => {
      fixture.componentInstance.control.setValue('001095012345');
      fixture.detectChanges();

      expect(readErrors()).toEqual([]);
    });
  });
});
