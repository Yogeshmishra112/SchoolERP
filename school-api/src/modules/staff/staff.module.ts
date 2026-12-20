import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { Membership } from '../auth/entities/membership.entity.js';
import { User } from '../auth/entities/user.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { StaffPhoto } from './entities/staff-photo.entity.js';
import { Staff } from './entities/staff.entity.js';
import { PermissionsController, StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, Membership])],
  controllers: [StaffController, PermissionsController],
  providers: [scopedRepository(Staff), scopedRepository(Department), scopedRepository(StaffPhoto, { label: 'Photo' }), StaffService],
})
export class StaffModule {}
