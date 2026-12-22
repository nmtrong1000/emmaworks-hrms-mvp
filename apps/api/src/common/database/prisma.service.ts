import { AsyncLocalStorage } from 'node:async_hooks';
import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { type Prisma, PrismaClient } from '@api/generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';

const openTransaction = new AsyncLocalStorage<Prisma.TransactionClient>();

/**
 * Inside `transaction`, every query of this client runs in that transaction, whichever class sends
 * it; outside, on any free connection.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({
      adapter: new PrismaPg({ connectionString: config.databaseUrl, max: config.databasePoolMax }),
    });
    return new Proxy(this, {
      get(pool, name): unknown {
        const client = openTransaction.getStore();
        return Reflect.get(client !== undefined && name in client ? client : pool, name);
      },
    });
  }

  /** Commits what `work` changes, or none of it if `work` throws. Inside another one, joins it. */
  transaction<T>(work: () => Promise<T>): Promise<T> {
    if (openTransaction.getStore() !== undefined) {
      return work();
    }
    return this.$transaction((client) => openTransaction.run(client, work));
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
