import { JsonLogger } from './json-logger';
import { requestContext } from './request-context';

describe('JsonLogger', () => {
  it('writes one JSON line with the request id of the current request', () => {
    const lines: string[] = [];
    const logger = new JsonLogger('info', (line) => lines.push(line));

    requestContext.run({ requestId: 'req-1' }, () => {
      logger.writeLogEntry('info', {
        module: 'leave',
        event: 'leave_request.approved',
        message: 'Leave request approved',
        fields: { count: 2 },
      });
    });

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? '') as unknown).toEqual({
      level: 'info',
      time: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      requestId: 'req-1',
      module: 'leave',
      event: 'leave_request.approved',
      message: 'Leave request approved',
      count: 2,
    });
  });

  it('skips lines below the minimum level', () => {
    const lines: string[] = [];
    const logger = new JsonLogger('warn', (line) => lines.push(line));

    logger.writeLogEntry('info', { module: 'app', message: 'ignored' });
    logger.writeLogEntry('warn', { module: 'app', message: 'kept' });

    expect(lines).toHaveLength(1);
  });

  it('cuts very long error messages', () => {
    const lines: string[] = [];
    const logger = new JsonLogger('error', (line) => lines.push(line));

    logger.writeLogEntry('error', {
      module: 'app',
      message: 'failed',
      error: new Error('x'.repeat(5000)),
    });

    const entry = JSON.parse(lines[0] ?? '') as { errorMessage: string };
    expect(entry.errorMessage.length).toBe(1001);
  });
});
