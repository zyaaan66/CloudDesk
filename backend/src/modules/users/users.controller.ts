import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { Request } from 'express';
import type { AuthUser } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { paginated, PaginationQueryDto } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { UsersService } from './users.service.js';

const PASSWORD_MESSAGE =
  'The password must be 10-128 characters and contain letters and numbers.';

class UsersQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) department_id?: number;
  @IsOptional() @IsString() role?: string;
  @IsOptional()
  @Transform(({ value }: { value: unknown }): unknown =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  is_active?: boolean;
}

class CreateUserDto {
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsEmail() @MaxLength(191) email!: string;
  @IsString()
  @MinLength(10, { message: PASSWORD_MESSAGE })
  @MaxLength(128)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: PASSWORD_MESSAGE })
  password!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) department_id?: number;
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  role_ids?: number[];
  @IsOptional() @IsBoolean() is_active?: boolean;
}

class UpdateUserDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(150) name?: string;
  @IsOptional() @IsEmail() @MaxLength(191) email?: string;
}

class UserStatusDto {
  @IsBoolean() is_active!: boolean;
}

class UserRolesDto {
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  role_ids!: number[];
}

class UserDepartmentDto {
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id!: number | null;
}

@Controller()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('technicians')
  @RequirePermissions('users.view')
  async technicians() {
    return {
      message: 'Technicians retrieved successfully.',
      data: await this.users.technicians(),
    };
  }

  @Get('users')
  @RequirePermissions('users.view')
  async list(@Query() q: UsersQueryDto, @Req() req: Request) {
    const { rows, total } = await this.users.list(q);
    return paginated(req, 'Users retrieved successfully.', rows, total, q);
  }

  @Post('users')
  @RequirePermissions('users.create')
  async create(@CurrentUser() actor: AuthUser, @Body() dto: CreateUserDto) {
    return {
      message: 'User created successfully.',
      data: await this.users.create(actor, dto),
    };
  }

  @Get('users/:id')
  @RequirePermissions('users.view')
  async show(@Param('id', ParseIdPipe) id: number) {
    return {
      message: 'User retrieved successfully.',
      data: await this.users.get(id),
    };
  }

  @Put('users/:id')
  @RequirePermissions('users.update')
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateUserDto,
  ) {
    return {
      message: 'User updated successfully.',
      data: await this.users.update(id, dto),
    };
  }

  @Patch('users/:id/status')
  @RequirePermissions('users.update')
  async status(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UserStatusDto,
  ) {
    return {
      message: 'User status updated successfully.',
      data: await this.users.setStatus(actor, id, dto.is_active),
    };
  }

  @Put('users/:id/roles')
  @RequirePermissions('users.assign_roles')
  async roles(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UserRolesDto,
  ) {
    return {
      message: 'User roles updated successfully.',
      data: await this.users.setRoles(actor, id, dto.role_ids),
    };
  }

  @Put('users/:id/department')
  @RequirePermissions('users.update')
  async department(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UserDepartmentDto,
  ) {
    return {
      message: 'User department updated successfully.',
      data: await this.users.setDepartment(id, dto.department_id),
    };
  }

  @Delete('users/:id')
  @HttpCode(204)
  @RequirePermissions('users.delete')
  async remove(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseIdPipe) id: number,
  ) {
    await this.users.remove(actor, id);
  }
}
