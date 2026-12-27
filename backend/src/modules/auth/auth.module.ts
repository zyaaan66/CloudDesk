import { Global, Module } from '@nestjs/common';
import { AccessService } from './access.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, AccessService],
  exports: [AuthService, AccessService],
})
export class AuthModule {}
