import { randomUUID } from 'node:crypto';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JsonLogger } from '@api/common/logging/json-logger';
import { requestContext } from '@api/common/logging/request-context';
import { CleanupJob } from './cleanup.job';
import { CheckoutReminderJob } from './checkout-reminder.job';
import { LeaveYearlyJob } from './leave-yearly.job';
import { JobsModule } from './jobs.module';

/** The event EventBridge Scheduler sends (infra/lib/scheduled-jobs.ts). */
export interface JobEvent {
  readonly job: string;
}

/** Each job by the name a schedule sends. */
const JOBS: Readonly<
  Partial<Record<string, (context: INestApplicationContext) => Promise<unknown>>>
> = {
  cleanup: (context) => context.get(CleanupJob).run(),
  'checkout-reminder': (context) => context.get(CheckoutReminderJob).run(),
  'leave-yearly': (context) => context.get(LeaveYearlyJob).run(),
};

// Created once per Lambda instance and reused by every run.
const contextPromise: Promise<INestApplicationContext> = NestFactory.createApplicationContext(
  JobsModule,
  { logger: new JsonLogger('warn') },
).then((context) => {
  context.useLogger(context.get(JsonLogger));
  return context;
});

/** Lambda handler of the Scheduled Jobs function. Each run logs with its own run id. */
export async function handler(event: JobEvent): Promise<void> {
  const context = await contextPromise;
  await requestContext.run({ requestId: randomUUID() }, async () => {
    const run = JOBS[event.job];
    if (run === undefined) {
      throw new Error(`Unknown job ${event.job}`);
    }
    await run(context);
  });
}
