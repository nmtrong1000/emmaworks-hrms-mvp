import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiClient } from '@app/core/api/api-client';
import { loadValue } from '@app/core/api/load-state';
import { AuthService } from '@app/core/auth/auth.service';
import { ROLES } from '@app/core/auth/role';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { CompanyDetailsForm } from '@app/features/administration/components/company-details-form';
import { COMPANY_FIELDS } from '@app/features/administration/models/company-details';

@Component({
  selector: 'app-company-details-page',
  imports: [CompanyDetailsForm, MatProgressBarModule, PageTabs, TranslatePipe],
  templateUrl: './company-details-page.html',
  styleUrl: './company-details-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyDetailsPage {
  protected readonly canEdit = inject(AuthService).user()?.role === ROLES.ADMIN;
  protected readonly policyTabs = POLICY_TABS;
  protected readonly fields = COMPANY_FIELDS;
  protected readonly state = toSignal(
    loadValue(inject(ApiClient).get('/administration/company-details')),
    { initialValue: { kind: 'loading' } as const },
  );
}
