import { Module } from '@nestjs/common';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { ComplaintsController } from './complaints.controller.js';
import { ComplaintsService } from './complaints.service.js';
import { Complaint, ComplaintNote } from './entities/complaints.entities.js';

/** Complaints about students and behaviour records. */
@Module({
  controllers: [ComplaintsController],
  providers: [scopedRepository(Complaint, { session: true, label: 'Complaint' }), scopedRepository(ComplaintNote, { label: 'Complaint note' }), ComplaintsService],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
