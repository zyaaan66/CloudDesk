import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { SlaModule } from '../sla/sla.module.js';
import { AttachmentsService } from './attachments.service.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [
    SlaModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        storage: memoryStorage(),
        limits: {
          fileSize: config.getOrThrow<number>('MAX_UPLOAD_MB') * 1024 * 1024,
          files: 1,
        },
      }),
    }),
  ],
  controllers: [TicketsController],
  providers: [TicketsService, AttachmentsService],
  exports: [TicketsService],
})
export class TicketsModule {}
