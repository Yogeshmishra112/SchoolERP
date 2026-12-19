import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { ExamsModule } from '../exams/exams.module.js';
import { FeesModule } from '../fees/fees.module.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { StudentsModule } from '../students/students.module.js';
import { CertificatesController } from './certificates.controller.js';
import { CertificatesService } from './certificates.service.js';
import { Certificate } from './entities/certificate.entity.js';

/** Certificate register: Transfer Certificates and Bonafide, Character and Fee certificates. */
@Module({
  imports: [TypeOrmModule.forFeature([AcademicSession]), FeesModule, StudentsModule, ExamsModule],
  controllers: [CertificatesController],
  providers: [scopedRepository(Certificate, { label: 'Certificate' }), CertificatesService],
})
export class CertificatesModule {}
