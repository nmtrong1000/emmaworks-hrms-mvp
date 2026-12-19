import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  type OnInit,
  type Signal,
  afterRenderEffect,
  computed,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  type AbstractControl,
  type ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_FORM_FIELD } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

type TimePart = 'hour' | 'minute';

interface TimeField {
  readonly value: Signal<string>;
  pick(time: string): void;
  focus(): void;
}

function listNumbers(count: number): string[] {
  return Array.from({ length: count }, (_, number) => String(number).padStart(2, '0'));
}

/** Reads `8`, `830`, `0830`, `8:30` or `8h30` as `HH:mm`; null when it is not a time of day. */
export function parseTime(text: string): string | null {
  const match = /^(\d{1,2})[:.h]?(\d{2}|)$/i.exec(text.trim());
  if (match === null || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return `${match[1].padStart(2, '0')}:${match[2].padStart(2, '0')}`;
}

/** The clock button of a time field and its two columns: the hours, then the minutes. */
@Component({
  selector: 'app-time-picker',
  imports: [MatButtonModule, MatIconModule, OverlayModule, TranslatePipe],
  template: `
    <button
      mat-icon-button
      type="button"
      aria-haspopup="dialog"
      [attr.aria-expanded]="isOpen()"
      [attr.aria-label]="'common.time.pick' | translate"
      (click)="openFromButton()"
    >
      <mat-icon>schedule</mat-icon>
    </button>
    <ng-template
      cdkConnectedOverlay
      [cdkConnectedOverlayOrigin]="origin()"
      [cdkConnectedOverlayOpen]="isOpen()"
      [cdkConnectedOverlayPositions]="positions"
      [cdkConnectedOverlayPush]="true"
      [cdkConnectedOverlayViewportMargin]="8"
      (overlayOutsideClick)="closeFromOutside($event)"
      (detach)="close()"
    >
      <div #panel class="panel" role="dialog" [attr.aria-label]="'common.time.pick' | translate">
        @for (column of columns(); track column.part) {
          <div class="column">
            <span class="heading">{{ 'common.time.' + column.part | translate }}</span>
            <div
              class="list"
              role="listbox"
              [attr.aria-label]="'common.time.' + column.part | translate"
            >
              @for (number of column.numbers; track number) {
                <button
                  type="button"
                  role="option"
                  [class.start]="number === column.start"
                  [attr.aria-selected]="number === column.selected"
                  [tabIndex]="number === column.start ? 0 : -1"
                  (mousedown)="$event.preventDefault()"
                  (click)="pick(column.part, number)"
                  (keydown)="move($event)"
                >
                  {{ number }}
                </button>
              }
            </div>
          </div>
        }
      </div>
    </ng-template>
  `,
  styleUrl: './time-input.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimePicker {
  /** Where the columns open when the field is empty. */
  readonly usualTime = input.required<string>();

  private readonly formField = inject(MAT_FORM_FIELD);
  /** Read again on opening: the box of the field exists only once the form field is drawn. */
  protected readonly origin = signal(this.formField.getConnectedOverlayOrigin());
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
  ];
  readonly isOpen = signal(false);
  private readonly field = signal<TimeField | null>(null);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  private readonly time = computed(() => parseTime(this.field()?.value() ?? ''));
  protected readonly columns = computed(() => {
    const [hour, minute] = (this.time() ?? this.usualTime()).split(':');
    const isEmpty = this.time() === null;
    return [
      { part: 'hour', numbers: listNumbers(24), start: hour, selected: isEmpty ? null : hour },
      {
        part: 'minute',
        numbers: listNumbers(60),
        start: minute,
        selected: isEmpty ? null : minute,
      },
    ] as const;
  });

  constructor() {
    // Keeps the time of the field in the middle of the columns, also while it is typed.
    afterRenderEffect(() => {
      this.columns();
      for (const option of this.listStartOptions()) {
        const list = option.parentElement;
        if (list !== null) {
          list.scrollTop = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
        }
      }
    });
  }

  connect(field: TimeField): void {
    this.field.set(field);
  }

  open(): void {
    this.origin.set(this.formField.getConnectedOverlayOrigin());
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  focusColumns(): void {
    this.listStartOptions()[0]?.focus();
  }

  protected openFromButton(): void {
    this.field()?.focus();
    this.open();
  }

  protected closeFromOutside(event: MouseEvent): void {
    const origin: unknown = this.origin().nativeElement;
    if (
      origin instanceof Element &&
      event.target instanceof Node &&
      origin.contains(event.target)
    ) {
      return;
    }
    this.close();
  }

  /** The minute ends the choice, unless the hour is still to be picked. */
  protected pick(part: TimePart, number: string): void {
    const time = this.time();
    const [hour, minute] = (time ?? `${this.usualTime().slice(0, 2)}:00`).split(':');
    this.field()?.pick(part === 'hour' ? `${number}:${minute}` : `${hour}:${number}`);
    if (part === 'minute' && time !== null) {
      this.field()?.focus();
      this.close();
    }
  }

  protected move(event: KeyboardEvent): void {
    const option = event.currentTarget;
    if (!(option instanceof HTMLElement)) return;
    const [hour, minute] = this.listStartOptions();
    const targets: Record<string, Element | null | undefined> = {
      ArrowUp: option.previousElementSibling,
      ArrowDown: option.nextElementSibling,
      ArrowLeft: hour,
      ArrowRight: minute,
    };
    if (event.key in targets) {
      event.preventDefault();
      const target = targets[event.key];
      if (target instanceof HTMLElement) target.focus();
    } else if (event.key === 'Tab' || event.key === 'Escape') {
      event.preventDefault();
      this.field()?.focus();
      this.close();
    }
  }

  private listStartOptions(): HTMLElement[] {
    const panel = this.panel()?.nativeElement;
    return Array.from(panel?.querySelectorAll<HTMLElement>('.start') ?? []);
  }
}

/**
 * A 24-hour time, typed or picked from the columns of its `app-time-picker`. The browser's own time
 * field is not used, as it shows AM and PM when the computer does. The value is `HH:mm`.
 */
@Directive({
  selector: 'input[appTimeInput]',
  host: {
    autocomplete: 'off',
    maxlength: '5',
    placeholder: 'HH:mm',
    '(click)': 'picker().open()',
    '(input)': 'type()',
    '(blur)': 'leave()',
    '(keydown.arrowdown)': 'enterColumns($event)',
    '(keydown.tab)': 'picker().close()',
  },
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimeInput), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => TimeInput), multi: true },
  ],
})
export class TimeInput implements ControlValueAccessor, OnInit, TimeField, Validator {
  readonly picker = input.required<TimePicker>({ alias: 'appTimeInput' });
  readonly value = signal('');

  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  ngOnInit(): void {
    this.picker().connect(this);
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
    this.input.value = value ?? '';
  }

  registerOnChange(onChange: (value: string) => void): void {
    this.onChange = onChange;
  }

  registerOnTouched(onTouched: () => void): void {
    this.onTouched = onTouched;
  }

  validate({ value }: AbstractControl<string | null>): ValidationErrors | null {
    return value === null || value === '' || parseTime(value) !== null ? null : { time: true };
  }

  pick(time: string): void {
    this.writeValue(time);
    this.onChange(time);
  }

  focus(): void {
    this.input.focus();
  }

  protected type(): void {
    const text = this.input.value.trim();
    this.value.set(parseTime(text) ?? text);
    this.onChange(this.value());
  }

  protected leave(): void {
    this.input.value = this.value();
    this.onTouched();
  }

  protected enterColumns(event: Event): void {
    event.preventDefault();
    if (this.picker().isOpen()) {
      this.picker().focusColumns();
    } else {
      this.picker().open();
    }
  }
}
