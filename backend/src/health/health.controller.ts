import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/auth/decorators.js';
import { ControllerResponseEnvelope } from '../common/interceptors/transform-response.interceptor.js';
import { HealthService, HealthStatus } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  async check(): Promise<ControllerResponseEnvelope<HealthStatus>> {
    const data = await this.healthService.check();
    return {
      message: 'Service is healthy',
      data,
    };
  }
}
