import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
  it('shows the message of the API error under the field until the field is edited', () => {
    TestBed.configureTestingModule({
      providers: [provideTranslateService()],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const { control } = fixture.componentInstance;
    const readError = () =>
      fixture.debugElement.queryAll(By.css('mat-error')).map((error) => {
        const element = error.nativeElement as HTMLElement;
        return element.textContent.trim();
      });

    control.setErrors({ server: 'errors.EMPLOYEES_NATIONAL_ID_MISMATCH' });
    control.markAsTouched();
    fixture.detectChanges();
    expect(readError()).toEqual(['errors.EMPLOYEES_NATIONAL_ID_MISMATCH']);

    control.setValue('001095012345');
    fixture.detectChanges();
    expect(readError()).toEqual([]);
  });
});
