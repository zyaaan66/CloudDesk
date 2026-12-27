import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthUser } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import {
  AssetDto,
  AssetsQueryDto,
  AssetStatusDto,
  AssignAssetDto,
  MaintenanceDto,
  ReturnAssetDto,
} from './assets.dto.js';
import { AssetsService } from './assets.service.js';

/**
 * Listing and detail are open to `assets.view` (everything) and
 * `assets.view_own` (only assets the user currently holds); the service
 * applies that scope.
 */
@Controller('assets')
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get()
  async list(
    @CurrentUser() user: AuthUser,
    @Query() q: AssetsQueryDto,
    @Req() req: Request,
  ) {
    this.assertCanView(user);
    const { rows, total } = await this.assets.list(user, q);
    return paginated(req, 'Assets retrieved successfully.', rows, total, q);
  }

  private assertCanView(user: AuthUser) {
    if (
      !user.permissions.has('assets.view') &&
      !user.permissions.has('assets.view_own')
    ) {
      throw new ForbiddenException(
        'You do not have permission to perform this action.',
      );
    }
  }

  @Post()
  @RequirePermissions('assets.create')
  async create(@CurrentUser() user: AuthUser, @Body() dto: AssetDto) {
    return {
      message: 'Asset created successfully.',
      data: await this.assets.create(user, dto),
    };
  }

  @Get(':id')
  async show(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    this.assertCanView(user);
    return {
      message: 'Asset retrieved successfully.',
      data: await this.assets.get(user, id),
    };
  }

  @Put(':id')
  @RequirePermissions('assets.update')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AssetDto,
  ) {
    return {
      message: 'Asset updated successfully.',
      data: await this.assets.update(user, id, dto),
    };
  }

  @Patch(':id/status')
  @RequirePermissions('assets.update')
  async status(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AssetStatusDto,
  ) {
    return {
      message: 'Asset status updated successfully.',
      data: await this.assets.setStatus(user, id, dto.status, dto.reason),
    };
  }

  @Post(':id/assign')
  @HttpCode(200)
  @RequirePermissions('assets.assign')
  async assign(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: AssignAssetDto,
  ) {
    return {
      message: 'Asset assigned successfully.',
      data: await this.assets.assign(user, id, dto),
    };
  }

  @Post(':id/return')
  @HttpCode(200)
  @RequirePermissions('assets.assign')
  async returnAsset(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: ReturnAssetDto,
  ) {
    return {
      message: 'Asset returned successfully.',
      data: await this.assets.returnAsset(user, id, dto),
    };
  }

  @Get(':id/assignments')
  @RequirePermissions('assets.view')
  async assignments(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Asset assignments retrieved successfully.',
      data: await this.assets.assignments(user, id),
    };
  }

  @Get(':id/maintenance')
  @RequirePermissions('assets.view')
  async maintenance(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    return {
      message: 'Maintenance records retrieved successfully.',
      data: await this.assets.maintenanceList(user, id),
    };
  }

  @Post(':id/maintenance')
  @RequirePermissions('assets.maintenance')
  async createMaintenance(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: MaintenanceDto,
  ) {
    return {
      message: 'Maintenance record created successfully.',
      data: await this.assets.maintenanceCreate(user, id, dto),
    };
  }

  @Put(':id/maintenance/:maintenanceId')
  @RequirePermissions('assets.maintenance')
  async updateMaintenance(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Param('maintenanceId', ParseIdPipe) maintenanceId: number,
    @Body() dto: MaintenanceDto,
  ) {
    return {
      message: 'Maintenance record updated successfully.',
      data: await this.assets.maintenanceUpdate(user, id, maintenanceId, dto),
    };
  }
}
