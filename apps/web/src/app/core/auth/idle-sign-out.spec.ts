import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { IDLE_LIMIT_MS, IdleSignOut, LAST_ACTIVITY_KEY } from './idle-sign-out';

describe('AC-2.06 the session ends after 30 minutes without activity', () => {
  let idle: IdleSignOut;
  let auth: { signOut: jest.Mock };
  let navigate: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-02T02:00:00Z') });
    localStorage.clear();
    auth = { signOut: jest.fn().mockResolvedValue(undefined) };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    idle = TestBed.inject(IdleSignOut);
  });

  afterEach(() => {
    idle.stop();
    jest.useRealTimers();
  });

  describe('given the session started', () => {
    beforeEach(() => {
      idle.start();
    });

    it('when 1 minute is left before the limit, then the session stays', async () => {
      await jest.advanceTimersByTimeAsync(IDLE_LIMIT_MS - 60_000);

      expect(auth.signOut).not.toHaveBeenCalled();
    });

    it('when the limit passes, then the user is signed out and sees the login page with the reason', async () => {
      await jest.advanceTimersByTimeAsync(IDLE_LIMIT_MS);

      expect(auth.signOut).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'idle' } });
    });

    it('when the user is active before the limit, then the session stays past it', async () => {
      await jest.advanceTimersByTimeAsync(20 * 60_000);
      document.dispatchEvent(new KeyboardEvent('keydown'));
      await jest.advanceTimersByTimeAsync(20 * 60_000);

      expect(auth.signOut).not.toHaveBeenCalled();
    });
  });

  describe('given a kept session was idle too long', () => {
    beforeEach(() => {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - IDLE_LIMIT_MS - 1));
    });

    it('when the app resumes, then the user is signed out at once', async () => {
      await idle.resume();

      expect(auth.signOut).toHaveBeenCalled();
    });
  });

  describe('given an activity from an hour ago is stored', () => {
    beforeEach(() => {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - 2 * IDLE_LIMIT_MS));
    });

    it('when a new login starts, then a fresh 30 minutes start', async () => {
      idle.start();
      await jest.advanceTimersByTimeAsync(60_000);

      expect(auth.signOut).not.toHaveBeenCalled();
    });
  });
});
