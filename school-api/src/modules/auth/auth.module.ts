import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Plan } from '../platform/entities/plan.entity.js';
import { School } from '../platform/entities/school.entity.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { Membership } from './entities/membership.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { User } from './entities/user.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, Membership, RefreshToken, School, Plan, AcademicSession])],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
