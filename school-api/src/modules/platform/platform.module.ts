import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Membership } from '../auth/entities/membership.entity.js';
import { User } from '../auth/entities/user.entity.js';
import { Student } from '../students/entities/student.entity.js';
import { SupportModule } from '../support/support.module.js';
import { Plan } from './entities/plan.entity.js';
import { PlatformSetting } from './entities/platform-setting.entity.js';
import { School } from './entities/school.entity.js';
import { SubscriptionPayment } from './entities/subscription-payment.entity.js';
import { PlatformController } from './platform.controller.js';
import { PlatformService } from './platform.service.js';
import { SchoolBootstrapService } from './school-bootstrap.service.js';
import { SchoolAccountController } from './school-account.controller.js';
import { SchoolImage } from './entities/school-image.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([School, SchoolImage, Plan, SubscriptionPayment, PlatformSetting, Student, User, Membership]), SupportModule],
  controllers: [PlatformController, SchoolAccountController],
  providers: [PlatformService, SchoolBootstrapService],
  exports: [PlatformService, SchoolBootstrapService],
})
export class PlatformModule {}
