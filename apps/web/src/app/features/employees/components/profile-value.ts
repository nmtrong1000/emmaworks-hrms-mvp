import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import type { ProfileChangeField } from '@app/features/employees/models/employee';

/**
 * A personal or contract detail on "Hồ sơ của tôi". While a change request is pending, the value now is
 * struck out and followed by the proposed one: "cũ → mới (Chờ duyệt)".
 */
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
  /** The proposed value of the pending request; undefined when the field is not in it. */
  readonly proposedValue = input<string | null | undefined>(undefined);
}
