import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExamsModule } from '../exams/exams.module.js';
import { FeesModule } from '../fees/fees.module.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { RolloverController } from './rollover.controller.js';
import { RolloverService } from './rollover.service.js';

/** Year-end: prepare the next session, promote the school, roll numbers, old dues. */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession]), ExamsModule, FeesModule],
  controllers: [RolloverController],
  providers: [RolloverService],
})
export class RolloverModule {}
