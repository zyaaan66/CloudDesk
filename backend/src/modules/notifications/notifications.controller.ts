import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Query,
  Req,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Request } from 'express';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { CurrentUser } from '../../common/auth/decorators.js';
import { notFound } from '../../common/http/errors.js';
import {
  offsetOf,
  paginated,
  PaginationQueryDto,
} from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { notifications } from '../../database/schema.js';

class NotificationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  unread?: boolean;
}

const present = (n: typeof notifications.$inferSelect) => ({
  id: n.id,
  type: n.type,
  title: n.title,
  message: n.message,
  data: n.data,
  read_at: n.readAt ? n.readAt.toISOString() : null,
  created_at: n.createdAt.toISOString(),
});

/** Users only ever access their own notifications. */
@Controller('notifications')
export class NotificationsController {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query() q: NotificationsQueryDto,
    @Req() req: Request,
  ) {
    const where = and(
      eq(notifications.userId, user.id),
      q.unread ? isNull(notifications.readAt) : undefined,
    );
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(notifications)
        .where(where),
    ]);
    return paginated(
      req,
      'Notifications retrieved successfully.',
      rows.map(present),
      total,
      q,
    );
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(eq(notifications.userId, user.id), isNull(notifications.readAt)),
      );
    return { message: 'Unread count retrieved successfully.', data: { count } };
  }

  // Declared before ':id/read' so 'read-all' is never parsed as an id.
  @Patch('read-all')
  async readAll(@CurrentUser() user: AuthUser) {
    const updated = await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(eq(notifications.userId, user.id), isNull(notifications.readAt)),
      )
      .returning({ id: notifications.id });
    return {
      message: 'All notifications marked as read.',
      data: { updated: updated.length },
    };
  }

  @Patch(':id/read')
  async read(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    const [row] = await this.db
      .update(notifications)
      .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning();
    if (!row) throw notFound('Notification');
    return { message: 'Notification marked as read.', data: present(row) };
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ): Promise<void> {
    const deleted = await this.db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning({ id: notifications.id });
    if (deleted.length === 0) throw notFound('Notification');
  }
}
