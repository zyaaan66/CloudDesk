import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import { IsNumber } from 'class-validator';
import { eq } from 'drizzle-orm';
import type { AuthUser } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { fieldError, notFound } from '../../common/http/errors.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { systemSettings } from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { SETTINGS_REGISTRY } from './settings.registry.js';

class SettingDto {
  @IsNumber({ allowNaN: false, allowInfinity: false }) value!: number;
}

@Controller('settings')
export class SettingsController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
  ) {}

  private async view(key: string) {
    const def = SETTINGS_REGISTRY.find((s) => s.key === key);
    if (!def) throw notFound('Setting');
    const [row] = await this.db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, key));
    return {
      key,
      value: typeof row?.value === 'number' ? row.value : def.default,
      description: def.description,
      min: def.min,
      max: def.max,
      updated_at: row ? row.updatedAt.toISOString() : null,
    };
  }

  @Get()
  @RequirePermissions('settings.view')
  async list() {
    const data = await Promise.all(
      SETTINGS_REGISTRY.map((s) => this.view(s.key)),
    );
    return { message: 'Settings retrieved successfully.', data };
  }

  @Get(':key')
  @RequirePermissions('settings.view')
  async show(@Param('key') key: string) {
    return {
      message: 'Setting retrieved successfully.',
      data: await this.view(key),
    };
  }

  @Put(':key')
  @RequirePermissions('settings.manage')
  async update(
    @CurrentUser() actor: AuthUser,
    @Param('key') key: string,
    @Body() dto: SettingDto,
  ) {
    const def = SETTINGS_REGISTRY.find((s) => s.key === key);
    if (!def) throw notFound('Setting');
    if (
      !Number.isInteger(dto.value) ||
      dto.value < def.min ||
      dto.value > def.max
    ) {
      throw fieldError(
        'value',
        `The value must be an integer between ${def.min} and ${def.max}.`,
      );
    }
    const before = await this.view(key);
    await this.db
      .insert(systemSettings)
      .values({
        key,
        value: dto.value,
        description: def.description,
        updatedBy: actor.id,
      })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value: dto.value, updatedBy: actor.id, updatedAt: new Date() },
      });
    await this.audit.log({
      action: 'setting.updated',
      entityType: 'setting',
      oldValues: { key, value: before.value },
      newValues: { key, value: dto.value },
    });
    return {
      message: 'Setting updated successfully.',
      data: await this.view(key),
    };
  }
}
