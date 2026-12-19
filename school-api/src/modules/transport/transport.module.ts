import { Module } from '@nestjs/common';
import { scopedRepository } from '../../core/tenancy/scoped.repository.js';
import { StudentsModule } from '../students/students.module.js';
import { TransportRoute, Vehicle } from './entities/transport.entities.js';
import { TransportController } from './transport.controller.js';
import { TransportService } from './transport.service.js';

@Module({
  imports: [StudentsModule],
  controllers: [TransportController],
  providers: [scopedRepository(Vehicle, { label: 'Vehicle' }), scopedRepository(TransportRoute, { label: 'Route' }), TransportService],
})
export class TransportModule {}
