import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { newId } from '../../common/utils/id.js';
import { AcademicSession } from '../sessions/entities/academic-session.entity.js';
import { Department } from '../setup/entities/department.entity.js';
import { SchoolClass } from '../setup/entities/school-class.entity.js';
import { FeeType } from '../fees/entities/fee-type.entity.js';

export const STANDARD_CLASSES = ['Nursery', 'LKG', 'UKG', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];
export const DEFAULT_DEPARTMENTS = ['Academic', 'Accounts', 'Administration', 'Service'];
export const DEFAULT_FEE_TYPES: Array<[string, FeeType['frequency']]> = [
  ['Tuition Fee', 'Monthly'],
  ['Admission Fee', 'One Time'],
  ['Exam Fee', 'Quarterly'],
  ['Computer Fee', 'Monthly'],
  ['Sports Fee', 'Yearly'],
  ['Development Fee', 'Yearly'],
  ['Annual Charges', 'Yearly'],
];

/** April-to-March session that contains `today`. */
export function currentSessionWindow(today: string) {
  const year = Number(today.slice(0, 4));
  const startYear = Number(today.slice(5, 7)) >= 4 ? year : year - 1;
  return { name: `${startYear}-${startYear + 1}`, startDate: `${startYear}-04-01`, endDate: `${startYear + 1}-03-31` };
}

/** What every new school starts with: an active session, standard classes, departments and fee types. */
@Injectable()
export class SchoolBootstrapService {
  async bootstrap(m: EntityManager, schoolId: string, today: string, studentLimit: number) {
    const window = currentSessionWindow(today);
    const session = m.getRepository(AcademicSession).create({
      id: newId(),
      schoolId,
      ...window,
      summerFrom: '07:30',
      summerTo: '13:30',
      winterFrom: '09:00',
      winterTo: '15:00',
      activeTiming: 'Summer',
      studentLimit,
      active: true,
    });
    await m.save(session);
    await m.getRepository(SchoolClass).save(
      STANDARD_CLASSES.map((name, i) => ({ id: newId(), schoolId, name, stream: i >= 13 ? 'Science' : 'ALL', sections: ['A'], sortOrder: i })),
    );
    await m.getRepository(Department).save(DEFAULT_DEPARTMENTS.map((name) => ({ id: newId(), schoolId, name, hodId: null })));
    await m.getRepository(FeeType).save(DEFAULT_FEE_TYPES.map(([name, frequency]) => ({ id: newId(), schoolId, name, frequency, active: true })));
    return session;
  }
}
