import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Row } from 'write-excel-file/node';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { TimesheetService } from '@api/modules/attendance/timesheet.service';
import type { TimesheetExportDto } from './dto/timesheet-export.dto';
import { type SheetCell, buildDaysRows, buildSummaryRows } from './helpers/timesheet-workbook';

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// A lifecycle rule of the bucket deletes the files of this folder after a day.
const EXPORTS_FOLDER = 'exports/';

const HEADER_ROW = 2;
const PERSON_COLUMNS = [{ width: 14 }, { width: 26 }, { width: 20 }];

function toExcelRows(rows: readonly (readonly SheetCell[])[]): Row[] {
  return rows.map((row, index): Row => {
    if (index === 0) {
      return row.map((value) => ({ value: String(value), fontWeight: 'bold', fontSize: 14 }));
    }
    if (index === HEADER_ROW) {
      return row.map((value) => ({
        value: String(value),
        fontWeight: 'bold',
        wrap: true,
        alignVertical: 'center',
        backgroundColor: '#e8eef5',
      }));
    }
    return row.map((value) => (value === '' ? null : value));
  });
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly timesheets: TimesheetService,
    private readonly files: FileService,
  ) {}

  async exportTimesheets(month: string): Promise<TimesheetExportDto> {
    const data = await this.timesheets.getExportData(month);
    const now = new Date();
    const summary = buildSummaryRows(data, now);
    const days = buildDaysRows(data, now);
    // Loaded here, so the other routes do not pay for it at a cold start.
    const { default: writeExcelFile } = await import('write-excel-file/node');
    const content = await writeExcelFile([
      {
        sheet: 'Tổng kết',
        data: toExcelRows(summary),
        columns: [
          ...PERSON_COLUMNS,
          ...summary[HEADER_ROW].slice(PERSON_COLUMNS.length).map(() => ({ width: 16 })),
        ],
        stickyRowsCount: HEADER_ROW + 1,
        stickyColumnsCount: 2,
      },
      {
        sheet: 'Chi tiết',
        data: toExcelRows(days),
        columns: [
          ...PERSON_COLUMNS,
          ...days[HEADER_ROW].slice(PERSON_COLUMNS.length).map(() => ({ width: 24 })),
        ],
        stickyRowsCount: HEADER_ROW + 1,
        stickyColumnsCount: 2,
      },
    ]).toBuffer();
    const key = `${EXPORTS_FOLDER}${randomUUID()}`;
    await this.files.saveFile(key, XLSX_CONTENT_TYPE, content);
    const fileName = `bang-cong-${month}${data.provisional ? '-tam-tinh' : ''}.xlsx`;
    return {
      fileName,
      url: await this.files.createDownloadUrl(key, fileName),
      expiresAt: new Date(now.getTime() + LINK_VALID_SECONDS * 1000).toISOString(),
    };
  }
}
