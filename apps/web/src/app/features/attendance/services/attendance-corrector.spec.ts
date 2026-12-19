import { Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog, type MatDialogConfig } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { Notifier } from '@app/core/ui/notifier';
import type { AttendanceTimesDialogData } from '@app/features/attendance/components/attendance-times-dialog';
import type { AttendanceDay } from '@app/features/attendance/models/attendance';
import { AttendanceCorrector } from './attendance-corrector';

const DAY: AttendanceDay = {
  date: '2027-03-11',
  dayType: 'WORKING_DAY',
  dayName: null,
  shiftName: 'Hành chính',
  shiftStartTime: '08:00',
  shiftEndTime: '17:00',
  checkInAt: null,
  checkOutAt: null,
  status: 'ABSENT',
  late: false,
};

describe('AttendanceCorrector', () => {
  const open = jest.fn();
  const put = jest.fn(() => of(DAY));
  const show = jest.fn();
  const saved = jest.fn();

  const correct = (result: true | undefined) => {
    open.mockReturnValue({ afterClosed: () => of(result) });
    TestBed.inject(AttendanceCorrector)
      .correct({ id: 'an', fullName: 'An' }, DAY, TestBed.inject(Injector))
      .subscribe(saved);
    const [, config] = open.mock.calls[0] as [unknown, MatDialogConfig<AttendanceTimesDialogData>];
    return config.data;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiClient, useValue: { put } },
        { provide: MatDialog, useValue: { open } },
        { provide: Notifier, useValue: { show } },
      ],
    });
  });

  describe('given a day without a check-in', () => {
    it('when HR opens it, then the dialog starts with the start of the shift', () => {
      expect(correct(undefined)).toMatchObject({ workDate: '2027-03-11', start: '08:00', end: '' });
    });

    it('when HR closes the dialog without saving, then nothing is reported', () => {
      correct(undefined);

      expect(saved).not.toHaveBeenCalled();
      expect(show).not.toHaveBeenCalled();
    });

    it('when HR saves, then the times go to that day and a toast says so', () => {
      const data = correct(true);
      data?.save({ workDate: '2027-03-11', startAt: 'in', endAt: null, reason: 'Quên' });

      expect(put).toHaveBeenCalledWith(
        '/employees/{employeeId}/attendance-days/{date}',
        { checkInAt: 'in', checkOutAt: null, note: 'Quên' },
        { path: { employeeId: 'an', date: '2027-03-11' } },
      );
      expect(show).toHaveBeenCalledWith('attendance.requests.corrected');
      expect(saved).toHaveBeenCalledTimes(1);
    });
  });
});
