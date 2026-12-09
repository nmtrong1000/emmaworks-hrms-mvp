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
  styleUrl: './person.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Person {
  readonly name = input.required<string>();
  readonly detail = input<string | null>(null);
}
