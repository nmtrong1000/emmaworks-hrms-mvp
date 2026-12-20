import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { UI_PROVIDERS } from '@app/core/ui/ui-providers';
import { TableFilters } from './table-filters';

describe('AC-12.11 columns with fixed values and dates have a filter', () => {
  describe('given a list is filtered from 2027-03-10 to 2027-03-12', () => {
    let fixture: ComponentFixture<TableFilters>;
    let from: HTMLInputElement;
    let to: HTMLInputElement;

    beforeEach(async () => {
      TestBed.configureTestingModule({
        providers: [provideTranslateService(), UI_PROVIDERS],
      });
      fixture = TestBed.createComponent(TableFilters);
      fixture.componentRef.setInput('filters', [{ kind: 'dates', label: 'leave.date' }]);
      fixture.componentRef.setInput('values', { from: ['2027-03-10'], to: ['2027-03-12'] });
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      [from, to] = Array.from(element.querySelectorAll('input'));
    });

    it('when one day changes while the other is being typed, then the typed text stays', async () => {
      from.value = '';
      from.dispatchEvent(new Event('input'));
      from.dispatchEvent(new Event('change'));
      to.value = '2027-03';
      to.dispatchEvent(new Event('input'));
      await fixture.whenStable();

      expect(to.value).toBe('2027-03');
    });
  });
});
