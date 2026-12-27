import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Executor } from '../../common/db/executor.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { systemSettings } from '../../database/schema.js';
import { SETTINGS_REGISTRY } from './settings.registry.js';

@Injectable()
export class SettingsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  async getNumber(key: string, executor?: Executor): Promise<number> {
    const def = SETTINGS_REGISTRY.find((s) => s.key === key);
    if (!def) throw new Error(`Unknown setting ${key}`);
    const [row] = await (executor ?? this.db)
      .select({ value: systemSettings.value })
      .from(systemSettings)
      .where(eq(systemSettings.key, key));
    return typeof row?.value === 'number' ? row.value : def.default;
  }
}
