import { DOCUMENT, Injectable, type OnDestroy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

/** NFR-16: signed out after 30 minutes without activity. */
export const IDLE_LIMIT_MS = 30 * 60 * 1000;
/** How often the time since the last activity is checked. */
const CHECK_EVERY_MS = 30 * 1000;
/** Activity is written at most this often, so moving the mouse does not write on every event. */
const WRITE_EVERY_MS = 5 * 1000;
/** Shared by every tab of the app: activity in one tab keeps the others logged in. Holds only a time. */
export const LAST_ACTIVITY_KEY = 'emmaworks.lastActivity';
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];

/** Signs the user out after 30 minutes without activity, in every tab. Cognito does not track idle time (ADR 0006). */
@Injectable({ providedIn: 'root' })
export class IdleSignOut implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWrite = 0;
  private readonly onActivity = (): void => {
    const now = Date.now();
    if (now - this.lastWrite >= WRITE_EVERY_MS) {
      this.lastWrite = now;
      this.getStorage()?.setItem(LAST_ACTIVITY_KEY, String(now));
    }
  };

  /** Starts watching right after a login: the login itself is the latest activity. */
  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.lastWrite = 0;
    this.onActivity();
    this.watch();
  }

  /** Starts watching a session kept from an earlier visit; it ends at once if it has been idle too long. */
  async resume(): Promise<void> {
    if (this.timer !== null) {
      return;
    }
    if (this.isIdle()) {
      await this.end();
      return;
    }
    this.start();
  }

  private watch(): void {
    for (const event of ACTIVITY_EVENTS) {
      this.document.addEventListener(event, this.onActivity, { passive: true, capture: true });
    }
    this.timer = setInterval(() => {
      if (this.isIdle()) {
        void this.end();
      }
    }, CHECK_EVERY_MS);
  }

  /** Stops watching, at logout. */
  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const event of ACTIVITY_EVENTS) {
      this.document.removeEventListener(event, this.onActivity, { capture: true });
    }
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private isIdle(): boolean {
    const last = Number(this.getStorage()?.getItem(LAST_ACTIVITY_KEY) ?? NaN);
    return Number.isFinite(last) && Date.now() - last >= IDLE_LIMIT_MS;
  }

  private async end(): Promise<void> {
    this.stop();
    this.getStorage()?.removeItem(LAST_ACTIVITY_KEY);
    await this.auth.signOut();
    await this.router.navigate(['/login'], { queryParams: { reason: 'idle' } });
  }

  private getStorage(): Storage | null {
    return this.document.defaultView?.localStorage ?? null;
  }
}
