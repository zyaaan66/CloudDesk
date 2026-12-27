import { Module } from '@nestjs/common';
import { SlaController } from './sla.controller.js';
import { SlaScheduler } from './sla.scheduler.js';
import { SlaService } from './sla.service.js';

@Module({
  controllers: [SlaController],
  providers: [SlaService, SlaScheduler],
  exports: [SlaService],
})
export class SlaModule {}
