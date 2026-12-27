import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { AssetsModule } from './modules/assets/assets.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthGuard, PermissionsGuard } from './modules/auth/auth.guards.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DepartmentsModule } from './modules/departments/departments.module.js';
import { KnowledgeModule } from './modules/knowledge/knowledge.module.js';
import { LookupsModule } from './modules/lookups/lookups.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { SlaModule } from './modules/sla/sla.module.js';
import { TicketsModule } from './modules/tickets/tickets.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        { ttl: 60000, limit: config.getOrThrow<number>('THROTTLE_LIMIT') },
      ],
    }),
    DatabaseModule,
    HealthModule,
    AuditModule,
    NotificationsModule,
    SettingsModule,
    AuthModule,
    UsersModule,
    DepartmentsModule,
    LookupsModule,
    SlaModule,
    TicketsModule,
    AssetsModule,
    KnowledgeModule,
    ReportsModule,
  ],
  // Order matters: throttle first, then authenticate, then check permissions.
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
