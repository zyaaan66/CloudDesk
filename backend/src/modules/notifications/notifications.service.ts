import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { notifications } from '../../database/schema.js';
import type { Executor } from '../../common/db/executor.js';

export interface NotificationInput {
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  /** Stores one notification per distinct recipient (null ids are ignored). */
  async notify(
    userIds: Array<number | null | undefined>,
    input: NotificationInput,
    executor?: Executor,
  ): Promise<void> {
    const recipients = [
      ...new Set(userIds.filter((id): id is number => typeof id === 'number')),
    ];
    if (recipients.length === 0) return;
    await (executor ?? this.db).insert(notifications).values(
      recipients.map((userId) => ({
        userId,
        type: input.type,
        title: input.title.slice(0, 200),
        message: input.message,
        data: input.data ?? null,
      })),
    );
  }
}
