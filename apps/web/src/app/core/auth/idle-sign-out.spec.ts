import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { IDLE_LIMIT_MS, IdleSignOut, LAST_ACTIVITY_KEY } from './idle-sign-out';

function setUp() {
  const auth = { signOut: jest.fn().mockResolvedValue(undefined) };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
  });
  const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { idle: TestBed.inject(IdleSignOut), auth, navigate };
}

describe('IdleSignOut', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-02T02:00:00Z') });
    localStorage.clear();
  });

  afterEach(() => {
    TestBed.inject(IdleSignOut).stop();
    jest.useRealTimers();
  });

  it('AC-2.06 signs out after 30 minutes without activity', async () => {
    const { idle, auth, navigate } = setUp();
    idle.start();

    await jest.advanceTimersByTimeAsync(IDLE_LIMIT_MS - 60_000);
    expect(auth.signOut).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(60_000);
    expect(auth.signOut).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'idle' } });
  });

  it('AC-2.06 keeps the session while the user is active', async () => {
    const { idle, auth } = setUp();
    idle.start();

    await jest.advanceTimersByTimeAsync(20 * 60_000);
    document.dispatchEvent(new KeyboardEvent('keydown'));
    await jest.advanceTimersByTimeAsync(20 * 60_000);

    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('AC-2.06 ends a kept session at once when it has been idle too long', async () => {
    const { idle, auth } = setUp();
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - IDLE_LIMIT_MS - 1));

    await idle.resume();

    expect(auth.signOut).toHaveBeenCalled();
  });

  it('a new login starts a fresh 30 minutes, whatever was stored before', async () => {
    const { idle, auth } = setUp();
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now() - 2 * IDLE_LIMIT_MS));

    idle.start();
    await jest.advanceTimersByTimeAsync(60_000);

    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
