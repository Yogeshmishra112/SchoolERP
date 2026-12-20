import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { School } from '../platform/entities/school.entity.js';
import { SchoolImage } from '../platform/entities/school-image.entity.js';
import { ParentAccount, ParentChild, ParentRefreshToken } from './entities/parent.entities.js';
import { ParentGuard } from './parent.guard.js';
import { ParentAppController, ParentsAdminController } from './parents.controller.js';
import { ParentsService } from './parents.service.js';

/** Parent logins: one per school and mobile number, for each school's own parent app at /p/<code>. */
@Module({
  imports: [TypeOrmModule.forFeature([ParentAccount, ParentChild, ParentRefreshToken, School, SchoolImage])],
  controllers: [ParentAppController, ParentsAdminController],
  providers: [ParentsService, ParentGuard],
})
export class ParentsModule {}
