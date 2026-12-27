import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth/auth.service.js';
import { SlaService } from './sla.service.js';

/** Runs SLA breach/warning checks every minute and housekeeping hourly. */
@Injectable()
export class SlaScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SlaScheduler.name);
  private timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(
    private readonly sla: SlaService,
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get('SLA_SCHEDULER_ENABLED') !== 'true') return;
    this.timers.push(setInterval(() => void this.tick(), 60_000).unref());
    this.timers.push(
      setInterval(() => void this.housekeeping(), 3_600_000).unref(),
    );
  }

  onModuleDestroy(): void {
    this.timers.forEach(clearInterval);
    this.timers = [];
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.sla.runChecks();
      if (result.breached || result.warned) {
        this.logger.log(
          `SLA check: ${result.breached} breached, ${result.warned} warned`,
        );
      }
    } catch (error) {
      this.logger.error(`SLA check failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  async housekeeping(): Promise<void> {
    try {
      await this.auth.purgeExpired();
    } catch (error) {
      this.logger.error(`Housekeeping failed: ${(error as Error).message}`);
    }
  }
}
