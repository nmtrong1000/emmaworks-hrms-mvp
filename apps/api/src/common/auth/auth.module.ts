import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MeController } from './me.controller';
import { RoleGuard } from './role.guard';
import { TokenVerifier } from './token-verifier';

@Module({
  controllers: [MeController],
  providers: [TokenVerifier, { provide: APP_GUARD, useClass: RoleGuard }],
})
export class AuthModule {}
