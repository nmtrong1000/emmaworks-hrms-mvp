import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Avatar } from './avatar';

/** Avatar, name and a second line, as in the lists of docs/ui-mockup.html. */
@Component({
  selector: 'app-person',
  imports: [Avatar],
  template: `
    <span class="person">
      <app-avatar [name]="name()" />
      <span class="text">
        <span class="name">{{ name() }}</span>
        @if (detail(); as detail) {
          <span class="detail">{{ detail }}</span>
        }
      </span>
    </span>
  `,
  styles: `
    .person {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .text {
      display: grid;
      min-width: 0;
    }
    .name {
      font: var(--mat-sys-title-small);
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .detail {
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Person {
  readonly name = input.required<string>();
  readonly detail = input<string | null>(null);
}
