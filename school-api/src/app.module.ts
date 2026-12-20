import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { RequestContextMiddleware } from './core/context/request-context.middleware.js';
import { DatabaseModule } from './core/database/database.module.js';
import { HealthController } from './core/health/health.controller.js';
import { SecurityModule } from './core/security/security.module.js';
import { AdmissionsModule } from './modules/admissions/admissions.js';
import { AttendanceModule } from './modules/attendance/attendance.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.js';
import { FeesModule } from './modules/fees/fees.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { PayrollModule } from './modules/payroll/payroll.module.js';
import { AcademicsModule } from './modules/academics/academics.module.js';
import { ExamsModule } from './modules/exams/exams.module.js';
import { RolloverModule } from './modules/rollover/rollover.module.js';
import { TimetableModule } from './modules/timetable/timetable.module.js';
import { HrModule } from './modules/hr/hr.module.js';
import { CommunicationModule } from './modules/communication/communication.module.js';
import { HomeworkModule } from './modules/homework/homework.module.js';
import { ComplaintsModule } from './modules/complaints/complaints.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { TransportModule } from './modules/transport/transport.module.js';
import { ParentsModule } from './modules/parents/parents.module.js';
import { OnboardingModule } from './modules/onboarding/onboarding.module.js';
import { CertificatesModule } from './modules/certificates/certificates.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { SetupModule } from './modules/setup/setup.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { StudentsModule } from './modules/students/students.module.js';
import { SupportModule } from './modules/support/support.module.js';

@Module({
  imports: [
    DatabaseModule,
    SecurityModule,
    AuthModule,
    PlatformModule,
    SupportModule,
    SessionsModule,
    SetupModule,
    StaffModule,
    PayrollModule,
    CertificatesModule,
    AcademicsModule,
    ExamsModule,
    RolloverModule,
    TimetableModule,
    HrModule,
    CommunicationModule,
    HomeworkModule,
    ComplaintsModule,
    AccountsModule,
    TransportModule,
    ParentsModule,
    OnboardingModule,
    AdmissionsModule,
    StudentsModule,
    AttendanceModule,
    FeesModule,
    DashboardModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*path');
  }
}
