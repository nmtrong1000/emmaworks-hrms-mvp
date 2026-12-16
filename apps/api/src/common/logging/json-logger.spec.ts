import { JsonLogger } from './json-logger';
import { requestContext } from './request-context';

describe('JsonLogger', () => {
  let lines: string[];

  beforeEach(() => {
    lines = [];
  });

  describe('given the minimum level is info', () => {
    let logger: JsonLogger;

    beforeEach(() => {
      logger = new JsonLogger('info', (line) => lines.push(line));
    });

    it('when a line is written in a request, then it is one JSON line with the request id', () => {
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
  });

  describe('given the minimum level is warn', () => {
    let logger: JsonLogger;

    beforeEach(() => {
      logger = new JsonLogger('warn', (line) => lines.push(line));
    });

    it('when info and warn lines are written, then only the warn line is kept', () => {
      logger.writeLogEntry('info', { module: 'app', message: 'ignored' });
      logger.writeLogEntry('warn', { module: 'app', message: 'kept' });

      expect(lines).toHaveLength(1);
    });
  });

  describe('given the minimum level is error', () => {
    let logger: JsonLogger;

    beforeEach(() => {
      logger = new JsonLogger('error', (line) => lines.push(line));
    });

    it('when an error message is very long, then it is cut', () => {
      logger.writeLogEntry('error', {
        module: 'app',
        message: 'failed',
        error: new Error('x'.repeat(5000)),
      });

      const entry = JSON.parse(lines[0] ?? '') as { errorMessage: string };
      expect(entry.errorMessage.length).toBe(1001);
    });
  });
});
