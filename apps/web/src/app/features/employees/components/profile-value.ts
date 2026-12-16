import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import type { ProfileChangeField } from '@app/features/employees/models/employee';

@Component({
  selector: 'app-profile-value',
  imports: [MatIconModule, NgTemplateOutlet, TranslatePipe],
  templateUrl: './profile-value.html',
  styleUrl: './profile-value.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileValue {
  readonly field = input.required<ProfileChangeField>();
  readonly value = input.required<string | null>();
  readonly proposedValue = input<string | null | undefined>(undefined);
}
