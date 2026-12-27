import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { asc, eq, sql } from 'drizzle-orm';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { conflict, fieldError, notFound } from '../../common/http/errors.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  assetCategories,
  assets,
  ticketCategories,
  ticketPriorities,
  ticketStatuses,
  tickets,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';

class TicketCategoryDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

class AssetCategoryDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsOptional() @IsString() description?: string;
}

const shapeTicketCategory = (c: typeof ticketCategories.$inferSelect) => ({
  id: c.id,
  name: c.name,
  description: c.description,
  is_active: c.isActive,
});

/**
 * Reference data. Reading is open to every signed-in user (forms need it);
 * changing it needs `categories.manage`.
 */
@Controller()
export class LookupsController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
  ) {}

  // ---- ticket categories
  @Get('ticket-categories')
  async ticketCategories() {
    const rows = await this.db
      .select()
      .from(ticketCategories)
      .orderBy(asc(ticketCategories.name));
    return {
      message: 'Ticket categories retrieved successfully.',
      data: rows.map(shapeTicketCategory),
    };
  }

  private async assertTicketCategoryNameFree(name: string, exceptId?: number) {
    const [dup] = await this.db
      .select({ id: ticketCategories.id })
      .from(ticketCategories)
      .where(eq(ticketCategories.name, name));
    if (dup && dup.id !== exceptId)
      throw fieldError('name', 'The name has already been taken.');
  }

  @Post('ticket-categories')
  @RequirePermissions('categories.manage')
  async createTicketCategory(@Body() dto: TicketCategoryDto) {
    const name = dto.name.trim();
    await this.assertTicketCategoryNameFree(name);
    const [row] = await this.db
      .insert(ticketCategories)
      .values({
        name,
        description: dto.description ?? null,
        isActive: dto.is_active ?? true,
      })
      .returning();
    await this.audit.log({
      action: 'ticket_category.created',
      entityType: 'ticket_category',
      entityId: row.id,
      newValues: dto,
    });
    return {
      message: 'Ticket category created successfully.',
      data: shapeTicketCategory(row),
    };
  }

  @Put('ticket-categories/:id')
  @RequirePermissions('categories.manage')
  async updateTicketCategory(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: TicketCategoryDto,
  ) {
    const [before] = await this.db
      .select()
      .from(ticketCategories)
      .where(eq(ticketCategories.id, id));
    if (!before) throw notFound('Ticket category');
    const name = dto.name.trim();
    await this.assertTicketCategoryNameFree(name, id);
    const [row] = await this.db
      .update(ticketCategories)
      .set({
        name,
        description: dto.description ?? null,
        isActive: dto.is_active ?? before.isActive,
      })
      .where(eq(ticketCategories.id, id))
      .returning();
    await this.audit.log({
      action: 'ticket_category.updated',
      entityType: 'ticket_category',
      entityId: id,
      oldValues: shapeTicketCategory(before),
      newValues: shapeTicketCategory(row),
    });
    return {
      message: 'Ticket category updated successfully.',
      data: shapeTicketCategory(row),
    };
  }

  @Delete('ticket-categories/:id')
  @HttpCode(204)
  @RequirePermissions('categories.manage')
  async deleteTicketCategory(@Param('id', ParseIdPipe) id: number) {
    const [before] = await this.db
      .select()
      .from(ticketCategories)
      .where(eq(ticketCategories.id, id));
    if (!before) throw notFound('Ticket category');
    const [used] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(tickets)
      .where(eq(tickets.categoryId, id));
    if (used.count > 0) {
      throw conflict(
        'The category is used by existing tickets. Deactivate it instead.',
      );
    }
    await this.db.delete(ticketCategories).where(eq(ticketCategories.id, id));
    await this.audit.log({
      action: 'ticket_category.deleted',
      entityType: 'ticket_category',
      entityId: id,
      oldValues: shapeTicketCategory(before),
    });
  }

  // ---- priorities & statuses (read-only)
  @Get('ticket-priorities')
  async priorities() {
    const rows = await this.db
      .select()
      .from(ticketPriorities)
      .orderBy(asc(ticketPriorities.level));
    return {
      message: 'Ticket priorities retrieved successfully.',
      data: rows.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        level: p.level,
        is_active: p.isActive,
      })),
    };
  }

  @Get('ticket-statuses')
  async statuses() {
    const rows = await this.db
      .select()
      .from(ticketStatuses)
      .orderBy(asc(ticketStatuses.sortOrder));
    return {
      message: 'Ticket statuses retrieved successfully.',
      data: rows.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        is_final: s.isFinal,
      })),
    };
  }

  // ---- asset categories
  @Get('asset-categories')
  async assetCategories() {
    const rows = await this.db
      .select()
      .from(assetCategories)
      .orderBy(asc(assetCategories.name));
    return {
      message: 'Asset categories retrieved successfully.',
      data: rows.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
      })),
    };
  }

  private async assertAssetCategoryNameFree(name: string, exceptId?: number) {
    const [dup] = await this.db
      .select({ id: assetCategories.id })
      .from(assetCategories)
      .where(eq(assetCategories.name, name));
    if (dup && dup.id !== exceptId)
      throw fieldError('name', 'The name has already been taken.');
  }

  @Post('asset-categories')
  @RequirePermissions('categories.manage')
  async createAssetCategory(@Body() dto: AssetCategoryDto) {
    const name = dto.name.trim();
    await this.assertAssetCategoryNameFree(name);
    const [row] = await this.db
      .insert(assetCategories)
      .values({ name, description: dto.description ?? null })
      .returning();
    await this.audit.log({
      action: 'asset_category.created',
      entityType: 'asset_category',
      entityId: row.id,
      newValues: dto,
    });
    return {
      message: 'Asset category created successfully.',
      data: { id: row.id, name: row.name, description: row.description },
    };
  }

  @Put('asset-categories/:id')
  @RequirePermissions('categories.manage')
  async updateAssetCategory(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AssetCategoryDto,
  ) {
    const [before] = await this.db
      .select()
      .from(assetCategories)
      .where(eq(assetCategories.id, id));
    if (!before) throw notFound('Asset category');
    const name = dto.name.trim();
    await this.assertAssetCategoryNameFree(name, id);
    const [row] = await this.db
      .update(assetCategories)
      .set({ name, description: dto.description ?? null })
      .where(eq(assetCategories.id, id))
      .returning();
    await this.audit.log({
      action: 'asset_category.updated',
      entityType: 'asset_category',
      entityId: id,
      oldValues: before,
      newValues: row,
    });
    return {
      message: 'Asset category updated successfully.',
      data: { id: row.id, name: row.name, description: row.description },
    };
  }

  @Delete('asset-categories/:id')
  @HttpCode(204)
  @RequirePermissions('categories.manage')
  async deleteAssetCategory(@Param('id', ParseIdPipe) id: number) {
    const [before] = await this.db
      .select()
      .from(assetCategories)
      .where(eq(assetCategories.id, id));
    if (!before) throw notFound('Asset category');
    const [used] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(assets)
      .where(eq(assets.categoryId, id));
    if (used.count > 0)
      throw conflict('The category is used by existing assets.');
    await this.db.delete(assetCategories).where(eq(assetCategories.id, id));
    await this.audit.log({
      action: 'asset_category.deleted',
      entityType: 'asset_category',
      entityId: id,
      oldValues: before,
    });
  }
}
