import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Row } from 'write-excel-file/node';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { TimesheetQueries } from '@api/modules/attendance/timesheet.queries';
import type { TimesheetExportDto } from './dto/timesheet-export.dto';
import { type SheetCell, buildDaysRows, buildSummaryRows } from './helpers/timesheet-workbook';

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// A lifecycle rule of the bucket deletes the files of this folder after a day.
const EXPORTS_FOLDER = 'exports/';

const HEADER_ROW = 2;
const PERSON_COLUMNS = [{ width: 14 }, { width: 26 }, { width: 20 }];

const VALUE_WIDTH = 16;
const DAY_WIDTH = 26;

// Excel has no padding in a cell. About 5 px: a taller row gives it above and below, and one
// indent, the smallest step there is, at the sides.
const INDENT = 1;
const ROW_PADDING = 8;
const LINE_HEIGHT = 15;
const TITLE_LINE_HEIGHT = 19;

function getHeaderLines(header: readonly SheetCell[]): number {
  // Bold text and the indent leave room for about 12 characters on a line of a value column.
  const lengths = header.slice(PERSON_COLUMNS.length).map((name) => String(name).length);
  return Math.ceil(Math.max(...lengths, 1) / 12);
}

function getRowStyle(row: readonly SheetCell[], index: number) {
  if (index === 0) {
    return { height: TITLE_LINE_HEIGHT + ROW_PADDING, fontWeight: 'bold', fontSize: 14 } as const;
  }
  if (index === HEADER_ROW) {
    const height = getHeaderLines(row) * LINE_HEIGHT + ROW_PADDING;
    return { height, fontWeight: 'bold', wrap: true, backgroundColor: '#e8eef5' } as const;
  }
  return { height: LINE_HEIGHT + ROW_PADDING };
}

function toExcelRows(
  rows: readonly (readonly SheetCell[])[],
  { centerValues = false } = {},
): Row[] {
  const getPlace = (value: SheetCell, column: number) => {
    if (centerValues && column >= PERSON_COLUMNS.length) {
      return { align: 'center' } as const;
    }
    return { align: typeof value === 'number' ? 'right' : 'left', indent: INDENT } as const;
  };
  return rows.map((row, index): Row => {
    const style = getRowStyle(row, index);
    return row.map((value, column) =>
      value === '' || value === null
        ? null
        : { value, alignVertical: 'center', ...style, ...getPlace(value, column) },
    );
  });
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly timesheetQueries: TimesheetQueries,
    private readonly files: FileService,
  ) {}

  async exportTimesheets(month: string): Promise<TimesheetExportDto> {
    const data = await this.timesheetQueries.getExportData(month);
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
          ...summary[HEADER_ROW].slice(PERSON_COLUMNS.length).map(() => ({ width: VALUE_WIDTH })),
        ],
        stickyRowsCount: HEADER_ROW + 1,
        stickyColumnsCount: 2,
      },
      {
        sheet: 'Chi tiết',
        data: toExcelRows(days, { centerValues: true }),
        columns: [
          ...PERSON_COLUMNS,
          ...days[HEADER_ROW].slice(PERSON_COLUMNS.length).map(() => ({ width: DAY_WIDTH })),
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
