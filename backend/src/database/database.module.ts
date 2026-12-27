import {
  Global,
  Inject,
  Logger,
  Module,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export const PG_POOL = Symbol('PG_POOL');
export const DRIZZLE_DB = Symbol('DRIZZLE_DB');

export type DrizzleDB = NodePgDatabase<typeof schema>;

const logger = new Logger('DatabaseModule');

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Pool => {
        const pool = new Pool({
          connectionString: configService.getOrThrow<string>('DATABASE_URL'),
          // Fail fast instead of hanging when the database host is
          // unreachable (for example a paused or stopped database), so the
          // health endpoint can answer 503 quickly.
          connectionTimeoutMillis: 5000,
        });

        // An idle client can lose its connection (database restart, network
        // drop). The pool re-emits that as an 'error' event; without a
        // listener Node treats it as uncaught and the whole API crashes.
        pool.on('error', (error) => {
          logger.error(`Idle PostgreSQL client error: ${error.message}`);
        });

        return pool;
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): DrizzleDB => {
        return drizzle(pool, { schema });
      },
    },
  ],
  exports: [PG_POOL, DRIZZLE_DB],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
