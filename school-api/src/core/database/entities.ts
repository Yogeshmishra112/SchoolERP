import { AuditLog } from '../audit/audit-log.entity.js';
import { DocumentSequence } from '../sequences/document-sequence.entity.js';
import { Membership } from '../../modules/auth/entities/membership.entity.js';
import { RefreshToken } from '../../modules/auth/entities/refresh-token.entity.js';
import { User } from '../../modules/auth/entities/user.entity.js';
import { Plan } from '../../modules/platform/entities/plan.entity.js';
import { PlatformSetting } from '../../modules/platform/entities/platform-setting.entity.js';
import { School } from '../../modules/platform/entities/school.entity.js';
import { SubscriptionPayment } from '../../modules/platform/entities/subscription-payment.entity.js';
import { Ticket } from '../../modules/support/entities/ticket.entity.js';
import { TicketMessage } from '../../modules/support/entities/ticket-message.entity.js';
import { AcademicSession } from '../../modules/sessions/entities/academic-session.entity.js';
import { Department } from '../../modules/setup/entities/department.entity.js';
import { SchoolClass } from '../../modules/setup/entities/school-class.entity.js';
import { Subject } from '../../modules/setup/entities/subject.entity.js';
import { Staff } from '../../modules/staff/entities/staff.entity.js';
import { StaffPhoto } from '../../modules/staff/entities/staff-photo.entity.js';
import { Enquiry } from '../../modules/admissions/entities/enquiry.entity.js';
import { AdmissionFormFee, Counselor, EnquiryFollowUp, PreviousSchool } from '../../modules/admissions/entities/admission-masters.entities.js';
import { Student } from '../../modules/students/entities/student.entity.js';
import { Enrolment } from '../../modules/students/entities/enrolment.entity.js';
import { StudentPhoto } from '../../modules/students/entities/student-photo.entity.js';
import { SchoolImage } from '../../modules/platform/entities/school-image.entity.js';
import { StudentCredit } from '../../modules/fees/entities/student-credit.entity.js';
import { StudentCharge } from '../../modules/fees/entities/student-charge.entity.js';
import { FeeType } from '../../modules/fees/entities/fee-type.entity.js';
import { FeeStructure } from '../../modules/fees/entities/fee-structure.entity.js';
import { FeeReceipt } from '../../modules/fees/entities/fee-receipt.entity.js';
import { AttendanceRegister } from '../../modules/attendance/entities/attendance-register.entity.js';
import { AttendanceMark } from '../../modules/attendance/entities/attendance-mark.entity.js';
import { ClassTeacher } from '../../modules/attendance/entities/class-teacher.entity.js';
import { Exam, ExamMark, ExamRemark, ExamSettings, ExamSubject } from '../../modules/exams/entities/exams.entities.js';
import { BellSchedule, ExamDuty, Room, Substitution, TimetableSlot } from '../../modules/timetable/entities/timetable.entities.js';
import { JoiningRequest, LeaveApplication, StaffAttendance } from '../../modules/hr/entities/hr.entities.js';
import { Attachment, Message, MessageBatch, MessagingSettings, Notice, NoticeRead } from '../../modules/communication/entities/communication.entities.js';
import { Homework, HomeworkCheckRow } from '../../modules/homework/entities/homework.entities.js';
import { Complaint, ComplaintNote } from '../../modules/complaints/entities/complaints.entities.js';
import { FeeConcession } from '../../modules/fees/entities/fee-concession.entity.js';
import { AccountHead, LedgerEntry, LedgerOpening } from '../../modules/accounts/entities/accounts.entities.js';
import { TransportRoute, Vehicle } from '../../modules/transport/entities/transport.entities.js';
import { SubjectTeacher, SyllabusChapter, SyllabusProgress } from '../../modules/academics/entities/academics.entities.js';
import { Certificate } from '../../modules/certificates/entities/certificate.entity.js';
import { Payslip, SalaryAdvance, SalaryHead, SalaryStructure, SalaryTransaction, SecurityDeposit } from '../../modules/payroll/entities/payroll.entities.js';
import { ParentAccount, ParentChild, ParentRefreshToken } from '../../modules/parents/entities/parent.entities.js';

/** Every entity, in one list: the app, the migration CLI and the seed share it. */
export const ENTITIES = [
  AuditLog,
  DocumentSequence,
  User,
  Membership,
  RefreshToken,
  Plan,
  School,
  SubscriptionPayment,
  PlatformSetting,
  Ticket,
  TicketMessage,
  AcademicSession,
  Department,
  SchoolClass,
  Subject,
  Staff,
  StaffPhoto,
  Enquiry,
  PreviousSchool,
  Counselor,
  AdmissionFormFee,
  EnquiryFollowUp,
  Student,
  Enrolment,
  StudentPhoto,
  SchoolImage,
  StudentCredit,
  StudentCharge,
  FeeType,
  FeeStructure,
  FeeReceipt,
  AttendanceRegister,
  AttendanceMark,
  ClassTeacher,
  SalaryHead,
  SalaryStructure,
  Payslip,
  SalaryAdvance,
  SecurityDeposit,
  SalaryTransaction,
  Certificate,
  SubjectTeacher,
  SyllabusChapter,
  SyllabusProgress,
  ExamSettings,
  Exam,
  ExamSubject,
  ExamMark,
  ExamRemark,
  BellSchedule,
  Room,
  TimetableSlot,
  Substitution,
  ExamDuty,
  StaffAttendance,
  LeaveApplication,
  JoiningRequest,
  Notice,
  NoticeRead,
  Attachment,
  MessagingSettings,
  MessageBatch,
  Message,
  Homework,
  HomeworkCheckRow,
  Complaint,
  ComplaintNote,
  FeeConcession,
  AccountHead,
  LedgerEntry,
  LedgerOpening,
  Vehicle,
  TransportRoute,
  ParentAccount,
  ParentChild,
  ParentRefreshToken,
];
