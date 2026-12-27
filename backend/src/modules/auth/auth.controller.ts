import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request, Response } from 'express';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { CurrentUser, Public } from '../../common/auth/decorators.js';
import { AuthService, SESSION_COOKIE } from './auth.service.js';

// Read at request time so the limit follows the environment (and tests).
const authLimit = (): number => Number(process.env.AUTH_THROTTLE_LIMIT ?? 10);

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).+$/;
const PASSWORD_MESSAGE =
  'The password must be 10-128 characters and contain letters and numbers.';

export class LoginDto {
  @IsEmail() @MaxLength(191) email!: string;
  @IsString() @IsNotEmpty() @MaxLength(128) password!: string;
}

export class ChangePasswordDto {
  @IsString() @IsNotEmpty() current_password!: string;
  @IsString()
  @MinLength(10, { message: PASSWORD_MESSAGE })
  @MaxLength(128)
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password!: string;
}

export class ForgotPasswordDto {
  @IsEmail() @MaxLength(191) email!: string;
}

export class ResetPasswordDto {
  @IsString() @IsNotEmpty() @MaxLength(200) token!: string;
  @IsString()
  @MinLength(10, { message: PASSWORD_MESSAGE })
  @MaxLength(128)
  @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE })
  password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle({ default: { limit: authLimit, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(
      dto.email,
      dto.password,
      req.ip ?? null,
      req.get('user-agent')?.slice(0, 500) ?? null,
    );
    res.cookie(SESSION_COOKIE, result.token, {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: this.config.getOrThrow<'lax' | 'strict' | 'none'>(
        'COOKIE_SAMESITE',
      ),
      maxAge: this.auth.sessionTtlMs,
      path: '/',
    });
    return {
      message: 'Login successful.',
      data: { user: result.user, csrf_token: result.csrfToken },
    };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(user);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { message: 'Logout successful.', data: null };
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    return {
      message: 'User retrieved successfully.',
      data: {
        user: await this.auth.userPayload(user.id),
        csrf_token: user.csrfToken,
      },
    };
  }

  @Public()
  @Throttle({ default: { limit: authLimit, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(200)
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.auth.requestPasswordReset(dto.email);
    return {
      message:
        'If the e-mail address is registered, a reset link has been issued.',
      data: null,
    };
  }

  @Public()
  @Throttle({ default: { limit: authLimit, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.password);
    return { message: 'Password has been reset.', data: null };
  }

  @Put('password')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.auth.changePassword(user, dto.current_password, dto.password);
    return { message: 'Password changed successfully.', data: null };
  }
}
