import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';

const ALLOWED_NODE_ENVS = ['development', 'production', 'test'] as const;

export class EnvironmentVariables {
  @IsIn(ALLOWED_NODE_ENVS)
  NODE_ENV!: (typeof ALLOWED_NODE_ENVS)[number];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT!: number;

  @IsString()
  @IsNotEmpty()
  @Matches(/^postgres(ql)?:\/\/.+/, {
    message: 'DATABASE_URL must be a valid PostgreSQL connection string',
  })
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  @IsUrl({ require_tld: false, require_protocol: true })
  FRONTEND_URL!: string;

  /** Absolute lifetime of a login session. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(720)
  SESSION_TTL_HOURS: number = 12;

  @IsOptional()
  @IsIn(['lax', 'strict', 'none'])
  COOKIE_SAMESITE: 'lax' | 'strict' | 'none' = 'lax';

  /** Private folder for ticket attachments (never served statically). */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  STORAGE_DIR: string = './storage';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  MAX_UPLOAD_MB: number = 5;

  /** Requests per minute per IP for the whole API. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT: number = 100;

  /** Requests per minute per IP for login / password reset. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  AUTH_THROTTLE_LIMIT: number = 10;

  @IsOptional()
  @IsIn(['true', 'false'])
  SLA_SCHEDULER_ENABLED: 'true' | 'false' = 'true';

  /** Set when the API runs behind a reverse proxy (so req.ip is the client). */
  @IsOptional()
  @IsIn(['true', 'false'])
  TRUST_PROXY: 'true' | 'false' = 'false';
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors
      .map((err) => Object.values(err.constraints ?? {}).join(', '))
      .filter(Boolean)
      .join('; ');
    throw new Error(`Environment validation failed: ${messages}`);
  }

  return validatedConfig;
}
