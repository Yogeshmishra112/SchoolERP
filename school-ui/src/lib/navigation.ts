import {
  LayoutDashboard,
  LifeBuoy,
  BookOpen,
  ClipboardList,
  GraduationCap,
  Bus,
  IndianRupee,
  BookOpenCheck,
  CalendarDays,
  CalendarCheck,
  FileSpreadsheet,
  Palette,
  ConciergeBell,
  Users,
  Megaphone,
  School,
  ShieldCheck,
  Fingerprint,
  Globe,
  CreditCard,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  title: string
  href: string
  permission?: string
  /** Highlight only on this exact path, not its children. */
  exact?: boolean
}

export interface NavGroup {
  title: string
  icon: LucideIcon
  href?: string
  items?: NavItem[]
  permission?: string
  exact?: boolean
}

export interface NavSection {
  title: string
  groups: NavGroup[]
}

/**
 * Sidebar of the reference product (feature-notes §2), with Exam Control and
 * Exam V2 merged into one Examinations module (CONTEXT.md "What better means").
 * Permission keys are module.screen strings; Admin short-circuits them all.
 */
export const schoolNavigation: NavSection[] = [
  {
    title: 'Overview',
    groups: [
      { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { title: 'Tickets', href: '/tickets', icon: LifeBuoy },
      // Everyone: how to use the app, in English and Hindi.
      { title: 'User Guide', href: '/user-guide', icon: BookOpen },
    ],
  },
  {
    title: 'Admissions & Students',
    groups: [
      {
        title: 'Admission Process',
        icon: ClipboardList,
        items: [
          { title: 'Visuals', href: '/admission-enquiry/visuals', permission: 'admission.view' },
          { title: 'Enquiry', href: '/admission-enquiry/enquiry', permission: 'admission.view' },
          { title: 'Counselor', href: '/admission-enquiry/counselor', permission: 'admission.manage' },
          { title: 'Form Fee Structure', href: '/admission-enquiry/form-fee-structure', permission: 'admission.manage' },
          { title: 'Previous School', href: '/admission-enquiry/previous-school', permission: 'admission.manage' },
        ],
      },
      {
        title: 'Student Management',
        icon: GraduationCap,
        items: [
          { title: 'Students', href: '/student-management/students', permission: 'students.view' },
          { title: 'Student Report', href: '/student-management/student-report', permission: 'students.view' },
          { title: 'Bulk Edit', href: '/student-management/bulk-edit', permission: 'students.edit' },
          { title: 'Id Card', href: '/student-management/id-card', permission: 'students.view' },
          { title: 'Promotion & Migration', href: '/student-management/promotion-and-migration', permission: 'students.promote' },
          { title: 'Transfer Certificate', href: '/student-management/alumni', permission: 'students.tc' },
          { title: 'Misc. Certificate', href: '/student-management/certificate', permission: 'students.certificate' },
          { title: 'Parent Logins', href: '/student-management/parent-logins', permission: 'students.parents' },
        ],
      },
      {
        title: 'Attendance',
        icon: CalendarCheck,
        items: [
          { title: 'Mark Attendance', href: '/attendance/mark', permission: 'attendance.mark' },
          { title: 'Dashboard', href: '/attendance', permission: 'attendance.view', exact: true },
          { title: 'Class Teachers', href: '/attendance/class-teachers', permission: 'attendance.manage' },
        ],
      },
    ],
  },
  {
    title: 'Operations',
    groups: [
      {
        title: 'Transportation',
        icon: Bus,
        items: [
          { title: 'Transport Detail', href: '/transportation/transport-detail', permission: 'transport.view|transport.fee' },
          { title: 'Route Detail', href: '/transportation/route-detail', permission: 'transport.view|transport.fee' },
          { title: 'Fee Structure', href: '/transportation/fee-structure', permission: 'transport.fee' },
          { title: 'Transport Student', href: '/transportation/transport-student', permission: 'transport.view|transport.fee' },
        ],
      },
    ],
  },
  {
    title: 'Finance',
    groups: [
      {
        title: 'Fee Management',
        icon: IndianRupee,
        items: [
          { title: 'Visuals', href: '/fee-management/visuals', permission: 'fees.view' },
          { title: 'Fee Structure', href: '/fee-management/fee-structure', permission: 'fees.structure' },
          { title: 'Collect Fee', href: '/fee-management/collect-fee', permission: 'fees.collect' },
          { title: 'Due List', href: '/fee-management/due-list', permission: 'fees.view' },
          { title: 'Due Slip', href: '/fee-management/due-slip', permission: 'fees.view' },
          { title: 'Old Dues', href: '/fee-management/old-dues', permission: 'fees.report' },
          { title: 'Fee Report', href: '/fee-management/fee-report', permission: 'fees.report' },
          { title: 'Fee Invoice/Receipt', href: '/fee-management/fee-invoice', permission: 'fees.view' },
          { title: 'Discount', href: '/fee-management/discount', permission: 'fees.discount' },
        ],
      },
      {
        title: 'Ledger / Accounts',
        icon: BookOpenCheck,
        items: [
          { title: 'Collections', href: '/ledger-account/collections', permission: 'ledger.view' },
          { title: 'Expenses', href: '/ledger-account/expenses', permission: 'ledger.view' },
          { title: 'Ledger Report', href: '/ledger-account/ledger-report', permission: 'ledger.report' },
        ],
      },
    ],
  },
  {
    title: 'Academics',
    groups: [
      {
        title: 'Academics',
        icon: CalendarDays,
        items: [
          { title: 'Time Table', href: '/academics/timetable', permission: 'academics.view' },
          { title: 'Homework', href: '/academics/homework', permission: 'academics.view' },
          { title: 'Syllabus', href: '/academics/syllabus', permission: 'academics.view' },
          { title: 'Academic Calendar', href: '/academics/academic-calendar', permission: 'academics.view' },
        ],
      },
      {
        title: 'Examinations',
        icon: FileSpreadsheet,
        items: [
          { title: 'Exams & Tests', href: '/exams/exams', permission: 'exams.view' },
          { title: 'Date Sheet', href: '/exams/date-sheet', permission: 'exams.view' },
          { title: 'Admit Card', href: '/exams/admit-card', permission: 'exams.view' },
          { title: 'Report Card', href: '/exams/report-card', permission: 'exams.view' },
        ],
      },
      {
        title: 'Design Studio',
        icon: Palette,
        items: [{ title: 'Templates', href: '/design-studio/templates', permission: 'design.view' }],
      },
    ],
  },
  {
    title: 'Administration',
    groups: [
      {
        title: 'Reception',
        icon: ConciergeBell,
        items: [
          // Teachers raise complaints too; the API limits what each person sees.
          { title: 'Complaints', href: '/reception/complaints', permission: 'students.view' },
          { title: 'Staff Attendance', href: '/reception/staff-attendance', permission: 'reception.view' },
          { title: 'Visitor Control', href: '/reception/visitor-control', permission: 'reception.view' },
        ],
      },
      {
        title: 'Human Resources',
        icon: Users,
        items: [
          { title: 'Joining Approval', href: '/hr/joining-approval', permission: 'hr.view' },
          { title: 'Staff Management', href: '/hr/staff-management', permission: 'hr.view' },
          { title: 'Staff Attendance', href: '/hr/staff-attendance', permission: 'hr.view' },
          // Every staff login applies for their own leave here; HR also approves.
          { title: 'Staff Leave', href: '/hr/staff-leave' },
          { title: 'Payroll', href: '/hr/payroll', permission: 'hr.payroll' },
        ],
      },
      {
        title: 'Communication',
        icon: Megaphone,
        items: [
          { title: "What's New", href: '/communication/whats-new' },
          { title: 'Notice Board', href: '/communication/notice-board', permission: 'communication.notice' },
          { title: 'Text SMS', href: '/communication/text-sms', permission: 'communication.sms' },
          { title: 'WhatsApp Message', href: '/communication/whatsapp', permission: 'communication.whatsapp' },
        ],
      },
      {
        title: 'School Management',
        icon: School,
        items: [
          { title: 'Getting Started', href: '/school-management/getting-started', permission: 'school.manage' },
          { title: 'Session Setting', href: '/school-management/session-settings', permission: 'school.manage' },
          { title: 'Bills & Usage', href: '/school-management/bills-usage', permission: 'school.manage' },
          { title: 'Classes', href: '/school-management/classes', permission: 'school.manage' },
          { title: 'Departments', href: '/school-management/departments', permission: 'school.manage' },
        ],
      },
      {
        title: 'Access Control',
        icon: ShieldCheck,
        items: [{ title: 'Permission', href: '/access-control/permission', permission: 'access.manage' }],
      },
      {
        title: 'Bio-Metric',
        icon: Fingerprint,
        items: [
          { title: 'Device Detail', href: '/bio-metric/device-detail', permission: 'biometric.view' },
          { title: 'Punch Log', href: '/bio-metric/punch-log', permission: 'biometric.view' },
          { title: 'User Detail', href: '/bio-metric/user-detail', permission: 'biometric.view' },
        ],
      },
    ],
  },
  {
    title: 'Tools',
    groups: [
      {
        title: 'Website Builder',
        icon: Globe,
        items: [
          { title: 'Theme Setting', href: '/website-builder/theme', permission: 'website.manage' },
          { title: 'School Information', href: '/website-builder/school-information', permission: 'website.manage' },
          { title: 'Home Page', href: '/website-builder/home-page', permission: 'website.manage' },
          { title: 'Gallery And Links', href: '/website-builder/gallery', permission: 'website.manage' },
          { title: 'About Us', href: '/website-builder/about-us', permission: 'website.manage' },
          { title: 'Academics', href: '/website-builder/academics', permission: 'website.manage' },
          { title: 'Achievements Hub', href: '/website-builder/achievements', permission: 'website.manage' },
        ],
      },
      {
        title: 'Payment Gateway',
        icon: CreditCard,
        items: [
          { title: 'Orders', href: '/payment-gateway/orders', permission: 'gateway.view' },
          { title: 'Configuration', href: '/payment-gateway/configuration', permission: 'gateway.manage' },
        ],
      },
      { title: 'Settings', href: '/settings', icon: Settings, permission: 'settings.manage' },
    ],
  },
]

/** Flat list of every page, for the Ctrl+K "Pages" tab. */
export const allPages: { title: string; href: string; group: string }[] = schoolNavigation.flatMap((section) =>
  section.groups.flatMap((g) =>
    g.href ? [{ title: g.title, href: g.href, group: section.title }] : (g.items ?? []).map((i) => ({ title: i.title, href: i.href, group: g.title })),
  ),
)

/** Vendor (Ribhava) super admin area — modelled on MSM's /super-admin. */
export const superAdminNavigation: NavSection[] = [
  {
    title: 'Platform',
    groups: [
      { title: 'Dashboard', href: '/super-admin', icon: LayoutDashboard, exact: true },
      {
        title: 'Schools',
        icon: School,
        items: [
          { title: 'All Schools', href: '/super-admin/schools' },
          { title: 'Register School', href: '/super-admin/schools/new' },
        ],
      },
      { title: 'Subscriptions', href: '/super-admin/subscriptions', icon: CreditCard },
      { title: 'Plans', href: '/super-admin/plans', icon: FileSpreadsheet },
      { title: 'Tickets', href: '/super-admin/tickets', icon: LifeBuoy },
    ],
  },
  {
    title: 'Account',
    groups: [{ title: 'Settings', href: '/super-admin/settings', icon: Settings }],
  },
]
