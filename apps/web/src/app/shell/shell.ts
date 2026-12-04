import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  type OnDestroy,
  type OnInit,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { AuthService } from '@app/core/auth/auth.service';
import { IdleSignOut } from '@app/core/auth/idle-sign-out';
import { TranslatedTitleStrategy } from '@app/core/i18n/translated-title-strategy';
import { ThemeService } from '@app/core/ui/theme';
import { UI_PROVIDERS } from '@app/core/ui/ui-providers';
import { Avatar } from '@app/shared/components/avatar';
import { LanguageSwitch } from '@app/shared/components/language-switch';
import { type MenuItem, buildMenu } from './menu';

/** DESIGN.md Layout: the side menu stays open from this width; below it, it is a drawer. */
const WIDE_LAYOUT = '(min-width: 900px)';

interface MenuGroup {
  readonly id: MenuItem['group'];
  readonly items: readonly MenuItem[];
}

/** HLD C3 "App Shell": layout of every page after login, with the menu of the user's role. */
@Component({
  selector: 'app-shell',
  imports: [
    Avatar,
    LanguageSwitch,
    MatButtonModule,
    MatDividerModule,
    MatIconModule,
    MatMenuModule,
    MatSidenavModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslatePipe,
  ],
  providers: UI_PROVIDERS,
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly idle = inject(IdleSignOut);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly theme = inject(ThemeService);
  protected readonly pageTitleKey = inject(TranslatedTitleStrategy).pageTitleKey;
  protected readonly year = new Date().getFullYear();
  protected readonly isWide = toSignal(
    inject(BreakpointObserver)
      .observe(WIDE_LAYOUT)
      .pipe(map((state) => state.matches)),
    { initialValue: true },
  );

  protected readonly menuGroups = computed((): readonly MenuGroup[] => {
    const role = this.user()?.role;
    if (role === undefined) {
      return [];
    }
    const items = buildMenu(role);
    return (['own', 'manage', 'admin'] as const)
      .map((id) => ({ id, items: items.filter((item) => item.group === id) }))
      .filter((group) => group.items.length > 0);
  });

  ngOnInit(): void {
    void this.idle.resume();
  }

  /** Leaving the app, for any reason (logout, a rejected token), ends the idle watch. */
  ngOnDestroy(): void {
    this.idle.stop();
  }

  protected async logOut(): Promise<void> {
    this.idle.stop();
    await this.auth.signOut();
    // Replace the history entry, so Back does not return to the app (AC-2.05).
    await this.router.navigate(['/login'], { replaceUrl: true });
  }
}
