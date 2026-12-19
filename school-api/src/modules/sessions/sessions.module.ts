import { Module } from '@nestjs/common';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { AcademicSession } from './entities/academic-session.entity.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';

@Module({
  controllers: [SessionsController],
  providers: [scopedRepository(AcademicSession, { label: 'Session' }), SessionsService],
  exports: [SessionsService],
})
export class SessionsModule {}
