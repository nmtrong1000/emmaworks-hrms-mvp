import { LoggerService } from '@nestjs/common';
import { LogLevel } from '@api/common/config/app-config';
import { getCurrentRequestId } from './request-context';

const LEVEL_ORDER: Readonly<Record<LogLevel, number>> = { error: 0, warn: 1, info: 2, debug: 3 };

/** Extra fields of a log line: ids and counts only, never personal data or secrets. */
export type LogFields = Readonly<Record<string, string | number | boolean | null>>;

export interface LogEntry {
  readonly module: string;
  readonly event?: string;
  readonly message: string;
  readonly error?: unknown;
  readonly fields?: LogFields;
}

/** Library errors can be very long (Prisma quotes source code); keep a log line readable. */
const MAX_MESSAGE_LENGTH = 1000;
const MAX_STACK_LENGTH = 4000;

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength)}…`;
}

function describeError(error: unknown): LogFields {
  if (error instanceof Error) {
    return {
      errorName: error.name,
      errorMessage: truncate(error.message.trim(), MAX_MESSAGE_LENGTH),
      stack: error.stack === undefined ? null : truncate(error.stack, MAX_STACK_LENGTH),
    };
  }
  return { errorMessage: truncate(String(error), MAX_MESSAGE_LENGTH) };
}

/**
 * Writes one JSON object per line (docs/conventions/LOGGING.md).
 * Also serves as Nest's logger, so framework messages use the same format.
 */
export class JsonLogger implements LoggerService {
  constructor(
    private readonly minimumLevel: LogLevel = 'info',
    private readonly write: (line: string) => void = (line) => process.stdout.write(`${line}\n`),
  ) {}

  writeLogEntry(level: LogLevel, entry: LogEntry): void {
    if (LEVEL_ORDER[level] > LEVEL_ORDER[this.minimumLevel]) {
      return;
    }
    const line = {
      level,
      time: new Date().toISOString(),
      requestId: getCurrentRequestId(),
      module: entry.module,
      ...(entry.event === undefined ? {} : { event: entry.event }),
      message: entry.message,
      ...entry.fields,
      ...(entry.error === undefined ? {} : describeError(entry.error)),
    };
    this.write(JSON.stringify(line));
  }

  error(message: unknown, ...optional: unknown[]): void {
    const stack = optional.find((item): item is string => typeof item === 'string');
    this.writeLogEntry('error', {
      module: 'nest',
      event: 'nest.error',
      message: String(message),
      fields: stack === undefined ? undefined : { stack },
    });
  }

  warn(message: unknown): void {
    this.writeLogEntry('warn', { module: 'nest', event: 'nest.warning', message: String(message) });
  }

  log(message: unknown): void {
    this.writeLogEntry('debug', { module: 'nest', message: String(message) });
  }

  debug(message: unknown): void {
    this.writeLogEntry('debug', { module: 'nest', message: String(message) });
  }

  verbose(message: unknown): void {
    this.writeLogEntry('debug', { module: 'nest', message: String(message) });
  }
}
