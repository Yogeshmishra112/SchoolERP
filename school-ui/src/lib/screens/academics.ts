import { BookPlus, CalendarPlus, Copy, FilePlus2, Import, Palette, Plus, Printer, Upload } from 'lucide-react'
import { CLASS_STREAM_OPTIONS, CLASSES, STAFF, STUDENTS, TEACHERS, daysAgo, subjectsFor } from '@/lib/mock/data'
import { createRng } from '@/lib/mock/random'
import { actions, classFilters, editDelete, numbered, srNo, viewEdit, viewEditDelete, withPrint } from './helpers'
import type { FormSpec, ScreenRegistry } from './types'

const rng = createRng(909)

const HOMEWORK_FORM: FormSpec = {
  title: 'Add Homework',
  description: 'Assign homework to a class-section-subject, for all students or a chosen few.',
  size: 'lg',
  sections: [
    {
      fields: [
        { name: 'classStream', label: 'Class-Stream', type: 'select', options: CLASS_STREAM_OPTIONS, required: true },
        { name: 'section', label: 'Section', type: 'select', options: ['A', 'B'], required: true },
        { name: 'subject', label: 'Subject', type: 'select', options: subjectsFor('5th'), required: true },
        { name: 'checkOn', label: 'To Be Checked On', type: 'date', required: true },
        { name: 'audience', label: 'Assign to', type: 'radio', options: ['All students', 'Chosen students'], defaultValue: 'All students' },
        { name: 'title', label: 'Assignment Title', type: 'text', required: true, span: 3 },
        { name: 'description', label: 'Description', type: 'textarea', span: 3 },
        { name: 'image', label: 'Image attachment', type: 'file', placeholder: 'Image ≤ 0.5 MB' },
        { name: 'pdf', label: 'PDF attachment', type: 'file', placeholder: 'PDF ≤ 2 MB' },
      ],
    },
  ],
}

const SYLLABUS_FORM: FormSpec = {
  title: 'Create Syllabus',
  size: 'lg',
  sections: [
    {
      fields: [
        { name: 'classStream', label: 'Class-Stream', type: 'select', options: CLASS_STREAM_OPTIONS, required: true },
        { name: 'section', label: 'Section', type: 'select', options: ['A', 'B'], required: true },
        { name: 'subject', label: 'Subject Name', type: 'select', options: subjectsFor('8th'), required: true },
      ],
    },
    {
      title: 'Units',
      description: 'Add Unit, then Add Chapter inside it. Topics and periods roll up on the list.',
      fields: [
        { name: 'unitNo', label: 'Unit Number', type: 'number', required: true },
        { name: 'unitName', label: 'Unit Name', type: 'text', required: true, span: 2 },
        { name: 'chapter', label: 'Chapter', type: 'text' },
        { name: 'topics', label: 'Topics', type: 'number' },
        { name: 'periods', label: 'Periods', type: 'number' },
      ],
    },
  ],
}

const WEEKLY_OFF_FORM: FormSpec = {
  title: 'Add Weekly Off',
  sections: [
    {
      fields: [
        { name: 'day', label: 'Day', type: 'select', options: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], required: true },
        { name: 'type', label: 'Off Type', type: 'radio', options: ['Full Day', 'Half Day'], required: true },
        { name: 'occurrence', label: 'Occurrence', type: 'select', options: ['First', 'Second', 'Third', 'Fourth', 'all'], required: true },
        { name: 'validFor', label: 'Valid For', type: 'select', options: ['Student', 'Staff', 'Whole School'], required: true },
      ],
    },
  ],
}

const EVENT_FORM: FormSpec = {
  title: 'Add Event / Activity',
  sections: [
    {
      fields: [
        { name: 'title', label: 'Title', type: 'text', required: true, span: 2 },
        { name: 'from', label: 'From', type: 'date', required: true },
        { name: 'to', label: 'To', type: 'date' },
        { name: 'holiday', label: 'Holiday', type: 'switch' },
        { name: 'description', label: 'Description', type: 'textarea', span: 2 },
      ],
    },
  ],
}

export const academicScreens: ScreenRegistry = {
  '/academics/timetable': {
    title: 'Time Table',
    module: 'Academics',
    tabs: [
      {
        id: 'available',
        label: 'Available Timetable',
        columns: [
          srNo,
          { key: 'className', header: 'Class', kind: 'strong' },
          { key: 'streamSec', header: 'Stream-Sec' },
          { key: 'validFor', header: 'Valid For' },
          { key: 'createdOn', header: 'Created On', kind: 'date' },
          { key: 'createdBy', header: 'Created By' },
          { key: 'status', header: 'Status', kind: 'status' },
          { key: 'approvedOn', header: 'Approved On', kind: 'date' },
          { key: 'remark', header: 'Remark', kind: 'muted' },
          { key: 'live', header: 'Live', kind: 'bool' },
          actions([{ label: 'Edit' }, { label: 'Copy', icon: Copy }, { label: 'Approve' }, { label: 'Make live' }]),
        ],
        rows: () =>
          numbered(
            CLASSES.flatMap((c) => c.sections.map((s) => ({ c, s }))).map(({ c, s }, i) => ({
              id: `tt-${c.id}-${s}`,
              className: c.name,
              streamSec: `${c.stream}-${s}`,
              validFor: i % 4 === 0 ? 'Summer' : 'Winter',
              createdOn: daysAgo(30 + i),
              createdBy: STAFF[0]!.name,
              status: i % 6 === 5 ? 'Draft' : 'Approved',
              approvedOn: i % 6 === 5 ? null : daysAgo(25 + i),
              remark: '',
              live: i % 6 !== 5 && i % 4 !== 0,
            })),
          ),
      },
      {
        id: 'create',
        label: 'Create New Timetable',
        notSpecified: 'The blank timetable editor did not open during the reference walk. It will be designed separately (periods × days grid per class-section, with subject and teacher per cell).',
      },
    ],
  },

  '/academics/homework': {
    title: 'Homework',
    module: 'Academics',
    dateFilter: true,
    actions: [{ label: 'Create Homework', icon: BookPlus, form: HOMEWORK_FORM }],
    tabs: [
      {
        id: 'summarized',
        label: 'Summarized',
        columns: [
          srNo,
          { key: 'className', header: 'Class Name', kind: 'strong' },
          { key: 'sections', header: 'Sections', kind: 'number' },
          { key: 'subjects', header: 'Total Subjects', kind: 'number' },
          { key: 'created', header: 'Created', kind: 'number' },
          { key: 'notCreated', header: 'Not Created', kind: 'number' },
        ],
        rows: () =>
          numbered(
            CLASSES.map((c, i) => {
              const subjects = subjectsFor(c.name).length * c.sections.length
              const created = Math.min(subjects, 2 + (i % 5))
              return { id: c.id, className: `${c.name}-${c.stream}`, sections: c.sections.length, subjects, created, notCreated: subjects - created }
            }),
          ),
      },
      {
        id: 'individual',
        label: 'Individual View',
        filters: classFilters,
        columns: [
          srNo,
          { key: 'classInfo', header: 'Class' },
          { key: 'subject', header: 'Subject', kind: 'strong' },
          { key: 'title', header: 'Assignment Title' },
          { key: 'teacher', header: 'Teacher' },
          { key: 'checkOn', header: 'To Be Checked On', kind: 'date' },
          actions(viewEditDelete),
        ],
        rows: () =>
          numbered(
            Array.from({ length: 24 }, (_, i) => {
              const c = CLASSES[i % CLASSES.length]!
              return {
                id: `hw-${i}`,
                classInfo: `${c.name}-${c.stream} A`,
                className: c.name,
                section: 'A',
                subject: rng.pick(subjectsFor(c.name)),
                title: rng.pick(['Exercise 4.2, Q1–10', 'Write an essay on My School', 'Learn the poem', 'Map work: rivers of India', 'Lab record — experiment 3']),
                teacher: rng.pick(TEACHERS).name,
                checkOn: daysAgo(-rng.int(1, 4)),
              }
            }),
          ),
      },
      {
        id: 'status',
        label: 'View Status',
        columns: [
          { key: 'studentName', header: 'Student', kind: 'strong' },
          { key: 'classInfo', header: 'Class' },
          { key: 'subject', header: 'Subject' },
          { key: 'status', header: 'Status', kind: 'status' },
        ],
        rows: () =>
          STUDENTS.slice(40, 70).map((s, i) => ({ id: s.id, studentName: s.name, classInfo: s.classLabel, subject: subjectsFor(s.className)[i % 4], status: ['Completed', 'Pending', 'Completed', 'Late'][i % 4] })),
      },
    ],
  },

  '/academics/syllabus': {
    title: 'Syllabus',
    module: 'Academics',
    actions: [{ label: 'Create Syllabus', icon: Plus, form: SYLLABUS_FORM }],
    tabs: [
      {
        id: 'list',
        label: 'Syllabus',
        columns: [
          srNo,
          { key: 'className', header: 'Class', kind: 'strong' },
          { key: 'units', header: 'Units', kind: 'number' },
          { key: 'chapters', header: 'Chapters', kind: 'number' },
          { key: 'topics', header: 'Topics', kind: 'number' },
          { key: 'periods', header: 'Periods', kind: 'number' },
          { key: 'hours', header: 'Duration (hrs)', kind: 'number' },
          { key: 'status', header: 'Status', kind: 'status' },
          actions([{ label: 'View class syllabus' }, { label: 'Edit' }]),
        ],
        rows: () =>
          numbered(
            CLASSES.map((c, i) => {
              const units = 6 + (i % 4)
              const chapters = units * 3
              return { id: c.id, className: `${c.name}-${c.stream}`, units, chapters, topics: chapters * 4, periods: chapters * 6, hours: chapters * 5, status: i % 5 === 4 ? 'Draft' : 'Published' }
            }),
          ),
      },
    ],
  },

  '/academics/academic-calendar': {
    title: 'Academic Calendar',
    module: 'Academics',
    tabs: [
      {
        id: 'weekly',
        label: 'Weekly Off',
        actions: [{ label: 'Add Weekly Off', icon: CalendarPlus, form: WEEKLY_OFF_FORM }],
        columns: [
          srNo,
          { key: 'day', header: 'Day', kind: 'strong' },
          { key: 'occurrence', header: 'Occurrence' },
          { key: 'type', header: 'Type', kind: 'status' },
          { key: 'validFor', header: 'Valid For' },
          { key: 'classes', header: 'Class List', kind: 'tags' },
          actions([{ label: 'Delete', destructive: true }]),
        ],
        rows: () =>
          numbered([
            { id: 'wo-1', day: 'Sunday', occurrence: 'all', type: 'Full Day', validFor: 'Whole School', classes: ['All'] },
            { id: 'wo-2', day: 'Saturday', occurrence: 'Second', type: 'Full Day', validFor: 'Student', classes: ['Nursery', 'LKG', 'UKG'] },
            { id: 'wo-3', day: 'Saturday', occurrence: 'Fourth', type: 'Half Day', validFor: 'Staff', classes: ['All'] },
          ]),
      },
      {
        id: 'events',
        label: 'Events / Activity',
        actions: [{ label: 'Add Event', icon: CalendarPlus, form: EVENT_FORM }],
        columns: [srNo, { key: 'title', header: 'Event', kind: 'strong' }, { key: 'from', header: 'From', kind: 'date' }, { key: 'to', header: 'To', kind: 'date' }, { key: 'holiday', header: 'Holiday', kind: 'bool' }, actions(editDelete)],
        rows: () =>
          numbered([
            { id: 'ev-1', title: 'Annual Sports Meet', from: '2026-12-19', to: '2026-12-20', holiday: false },
            { id: 'ev-2', title: 'Christmas', from: '2026-12-25', to: '2026-12-25', holiday: true },
            { id: 'ev-3', title: 'Winter vacation', from: '2026-12-31', to: '2027-01-10', holiday: true },
            { id: 'ev-4', title: 'Republic Day', from: '2027-01-26', to: '2027-01-26', holiday: true },
            { id: 'ev-5', title: 'Parent–teacher meeting', from: '2026-12-17', to: '2026-12-17', holiday: false },
          ]),
      },
    ],
  },
}

// ------------------------------------------------------------------ Examinations (one system)

const EXAM_FORM: FormSpec = {
  title: 'Create exam / test',
  size: 'lg',
  sections: [
    {
      fields: [
        { name: 'name', label: 'Exam name', type: 'select', options: ['Half Yearly', 'Annual Exam', 'Unit Test', 'Class Test', 'Other'], required: true },
        { name: 'term', label: 'Term', type: 'select', options: ['Term 1', 'Term 2'] },
        { name: 'lastDate', label: 'Last date for exam form', type: 'date' },
        { name: 'classStream', label: 'Class', type: 'select', options: CLASS_STREAM_OPTIONS, required: true },
        { name: 'sections', label: 'Sections', type: 'checkboxes', options: ['A', 'B'], required: true },
        { name: 'grading', label: 'Grading system', type: 'radio', options: ['Standard CBSE Board', 'Standard UP Board', 'Custom'], required: true, span: 3 },
      ],
    },
    {
      title: 'Subjects & marks',
      description: 'Loaded after class and section are chosen.',
      fields: [],
      table: {
        columns: ['Subject', 'Max marks', 'Pass marks', 'Exam date'],
        rows: subjectsFor('8th').map((s, i) => [s, '100', '33', `0${i + 2} Mar 2027`]),
      },
    },
  ],
}

const ADMIT_FORM: FormSpec = {
  title: 'Build a new datesheet',
  sections: [
    {
      fields: [
        { name: 'classStream', label: 'Class-Stream', type: 'select', options: CLASS_STREAM_OPTIONS, required: true },
        { name: 'section', label: 'Section', type: 'select', options: ['A', 'B'], required: true },
        { name: 'exam', label: 'Exam name', type: 'select', options: ['Half Yearly', 'Annual Exam', 'Unit Test'], required: true },
      ],
    },
  ],
}

const exams = Array.from({ length: 16 }, (_, i) => {
  const c = CLASSES[i % CLASSES.length]!
  return {
    id: `ex-${i}`,
    exam: ['Unit Test 1', 'Half Yearly', 'Unit Test 2', 'Annual Exam'][i % 4]!,
    className: `${c.name}-${c.stream}`,
    subjects: subjectsFor(c.name).length,
    session: '2026-2027',
    createdOn: daysAgo(20 + i * 5),
    createdBy: STAFF[0]!.name,
    status: i % 4 === 3 ? 'Draft' : i % 4 === 2 ? 'Pending' : 'Approved',
    approvedOn: i % 4 >= 2 ? null : daysAgo(15 + i * 5),
  }
})

const reportCardRows = () =>
  STUDENTS.filter((s) => s.className === '8th').map((s, i) => {
    const total = 700
    const obtained = 380 + ((i * 37) % 300)
    return { id: s.id, className: `${s.className}-${s.stream}`, section: s.section, exam: 'Annual Exam', regNo: s.regNo, roll: s.rollNo, studentName: s.name, gender: s.gender, mm: total, om: obtained, pct: Math.round((obtained / total) * 100), status: obtained / total >= 0.33 ? 'Pass' : 'Fail' }
  })
    .sort((a, b) => b.om - a.om)
    .map((r, i) => ({ ...r, rank: i + 1 }))

export const examScreens: ScreenRegistry = {
  '/exams/exams': {
    title: 'Exams & Tests',
    module: 'Examinations',
    description: 'One exam system: tests, exam form, marks, grading and passing rules.',
    actions: [
      {
        label: 'Create Exam',
        icon: FilePlus2,
        choice: {
          title: 'Create Exam',
          description: 'Copy an existing exam, or start blank.',
          options: [
            { label: 'Copy existing exam', description: 'Only subjects (and grading settings) are copied.', icon: Copy, form: { ...EXAM_FORM, title: 'Copy exam' } },
            { label: 'Start blank', description: 'Pick class, sections, subjects and grading.', icon: FilePlus2, form: EXAM_FORM },
          ],
        },
      },
    ],
    tabs: [
      {
        id: 'exams',
        label: 'Exams',
        selectable: true,
        filters: [{ key: 'status', label: 'Status', options: ['Approved', 'Pending', 'Draft'] }],
        columns: [
          srNo,
          { key: 'session', header: 'Session', hidden: true },
          { key: 'createdOn', header: 'Created On', kind: 'date' },
          { key: 'exam', header: 'Test Name', kind: 'strong' },
          { key: 'className', header: 'Class' },
          { key: 'subjects', header: 'Subj.', kind: 'number' },
          { key: 'createdBy', header: 'Created By' },
          { key: 'status', header: 'Status', kind: 'status' },
          { key: 'approvedOn', header: 'Approved On', kind: 'date' },
          actions([{ label: 'Enter marks' }, { label: 'Approve' }, ...viewEdit]),
        ],
        rows: () => numbered(exams),
      },
      {
        id: 'form',
        label: 'Exam Form',
        columns: [{ key: 'studentName', header: 'Student', kind: 'strong' }, { key: 'classInfo', header: 'Class' }, { key: 'exam', header: 'Exam' }, { key: 'status', header: 'Form status', kind: 'status' }],
        rows: () => STUDENTS.slice(0, 40).map((s, i) => ({ id: s.id, studentName: s.name, classInfo: s.classLabel, exam: 'Annual Exam', status: i % 5 === 0 ? 'Pending' : 'Submitted' })),
      },
      {
        id: 'grading',
        label: 'Grading',
        actions: [{ label: 'New grading', icon: Plus, form: { title: 'Custom grading', sections: [{ fields: [{ name: 'name', label: 'Grading name', type: 'text', required: true, span: 2 }, { name: 'base', label: 'Start from', type: 'radio', options: ['Standard CBSE Board', 'Standard UP Board', 'Blank'] }] }] } }],
        columns: [{ key: 'name', header: 'Grading', kind: 'strong' }, { key: 'type', header: 'Type', kind: 'status' }, { key: 'bands', header: 'Grade bands', kind: 'tags' }, { key: 'classes', header: 'Used by classes', kind: 'number' }],
        rows: () => [
          { id: 'g-cbse', name: 'Standard CBSE Board', type: 'Preset', bands: ['A1 91–100', 'A2 81–90', 'B1 71–80', 'B2 61–70', 'C1 51–60', 'C2 41–50', 'D 33–40', 'E <33'], classes: 9 },
          { id: 'g-up', name: 'Standard UP Board', type: 'Preset', bands: ['A 75+', 'B 60–74', 'C 45–59', 'D 33–44', 'E <33'], classes: 4 },
          { id: 'g-pre', name: 'Pre-primary stars', type: 'Custom', bands: ['★★★', '★★', '★'], classes: 3 },
        ],
      },
    ],
  },

  '/exams/admit-card': {
    title: 'Admit Card',
    module: 'Examinations',
    actions: [
      {
        label: 'Add New',
        icon: Plus,
        choice: {
          title: 'Create admit card',
          options: [
            { label: 'Copy an existing datesheet', description: 'Copy from a class-section admit card to another class and exam.', icon: Copy, form: { ...ADMIT_FORM, title: 'Copy datesheet' } },
            { label: 'Build a new one', description: 'Start a fresh datesheet.', icon: FilePlus2, form: ADMIT_FORM },
          ],
        },
      },
    ],
    tabs: [
      {
        id: 'admit',
        label: 'Admit - Attendance',
        columns: [
          srNo,
          { key: 'classSec', header: 'Class-Stream-Sec', kind: 'strong' },
          { key: 'term', header: 'Term' },
          { key: 'exam', header: 'Exam' },
          { key: 'createdBy', header: 'Created By' },
          { key: 'createdOn', header: 'Created On', kind: 'date' },
          { key: 'status', header: 'Status', kind: 'status' },
          actions(withPrint),
        ],
        rows: () => numbered(exams.slice(0, 10).map((e, i) => ({ ...e, classSec: `${e.className} A`, term: i % 2 ? 'Term 2' : 'Term 1' }))),
      },
      {
        id: 'desk',
        label: 'Desk Slip',
        actions: [{ label: 'Print desk slips', icon: Printer, variant: 'outline', toast: 'Desk slips (demo)' }],
        filters: classFilters,
        columns: [{ key: 'roll', header: 'Roll', kind: 'number', align: 'left' }, { key: 'studentName', header: 'Student', kind: 'strong' }, { key: 'classInfo', header: 'Class' }, { key: 'room', header: 'Room' }],
        rows: () => STUDENTS.slice(0, 60).map((s, i) => ({ id: s.id, roll: s.rollNo, studentName: s.name, classInfo: s.classLabel, className: s.className, section: s.section, room: `R-${10 + (i % 6)}` })),
      },
    ],
  },

  '/exams/report-card': {
    title: 'Report Card',
    module: 'Examinations',
    tabs: [
      {
        id: 'cards',
        label: 'Report Cards',
        views: ['Exam-wise', 'Term-wise', 'Combined', 'Cross List', 'Limitations'],
        note: 'Showing 8th-ALL A · Annual Exam. Use Filter to pick Class-Stream, Section and Exam.',
        filters: [
          { key: 'className', label: 'Class-Stream', options: CLASS_STREAM_OPTIONS },
          { key: 'section', label: 'Section', options: ['A', 'B'] },
          { key: 'exam', label: 'Select Exam', options: ['Unit Test 1', 'Half Yearly', 'Annual Exam'] },
        ],
        columns: [
          { key: 'regNo', header: 'Reg.no', kind: 'mono' },
          { key: 'roll', header: 'Roll', kind: 'number', align: 'left' },
          { key: 'studentName', header: 'Student Name', kind: 'strong' },
          { key: 'gender', header: 'Gender' },
          { key: 'mm', header: 'Total MM', kind: 'number' },
          { key: 'om', header: 'Total OM', kind: 'number' },
          { key: 'pct', header: '%', kind: 'progress' },
          { key: 'rank', header: 'Class Rank', kind: 'number' },
          { key: 'status', header: 'Status', kind: 'status' },
          actions([{ label: 'Print report card', icon: Printer }, { label: 'View' }]),
        ],
        rows: reportCardRows,
      },
      {
        id: 'marks',
        label: 'Marks By Subject',
        columns: [
          { key: 'studentName', header: 'Student', kind: 'strong' },
          ...subjectsFor('8th').map((s) => ({ key: s, header: s, kind: 'number' as const })),
        ],
        rows: () =>
          STUDENTS.filter((s) => s.className === '8th').map((s, i) => ({
            id: s.id,
            studentName: s.name,
            ...Object.fromEntries(subjectsFor('8th').map((sub, j) => [sub, 45 + ((i * 7 + j * 13) % 55)])),
          })),
      },
      {
        id: 'templates',
        label: 'Templates',
        actions: [
          { label: 'Import', icon: Import, variant: 'outline', toast: 'Template import (demo)' },
          { label: 'New Template', icon: Plus, form: { title: 'New report template', description: 'Create blank for a class, or copy a template’s design to another class with a new name.', sections: [{ fields: [{ name: 'mode', label: 'Start', type: 'radio', options: ['Blank', 'Copy design'], required: true }, { name: 'name', label: 'Template name', type: 'text', required: true }, { name: 'classStream', label: 'Create for class', type: 'select', options: CLASS_STREAM_OPTIONS, required: true }, { name: 'sections', label: 'Sections', type: 'checkboxes', options: ['A', 'B'] }] }] } },
        ],
        columns: [{ key: 'name', header: 'Template', kind: 'strong' }, { key: 'className', header: 'Class' }, { key: 'sections', header: 'Sections', kind: 'tags' }, { key: 'status', header: 'Status', kind: 'status' }, actions([{ label: 'Open designer', href: '/design-studio/templates' }, { label: 'Copy' }])],
        rows: () => CLASS_STREAM_OPTIONS.slice(3, 11).map((c, i) => ({ id: `tpl-${i}`, name: i < 5 ? 'Primary Report Card' : 'Middle Report Card', className: c, sections: ['A'], status: 'Active' })),
      },
      {
        id: 'bands',
        label: 'Grade Bands',
        columns: [{ key: 'grade', header: 'Grade', kind: 'strong' }, { key: 'from', header: 'From %', kind: 'number' }, { key: 'to', header: 'To %', kind: 'number' }, { key: 'remark', header: 'Remark' }],
        rows: () =>
          [
            ['A1', 91, 100, 'Outstanding'],
            ['A2', 81, 90, 'Excellent'],
            ['B1', 71, 80, 'Very good'],
            ['B2', 61, 70, 'Good'],
            ['C1', 51, 60, 'Fair'],
            ['C2', 41, 50, 'Average'],
            ['D', 33, 40, 'Pass'],
            ['E', 0, 32, 'Needs improvement'],
          ].map(([grade, from, to, remark]) => ({ id: String(grade), grade, from, to, remark })),
      },
      {
        id: 'passing',
        label: 'Passing',
        columns: [{ key: 'rule', header: 'Rule', kind: 'strong' }, { key: 'value', header: 'Value' }, { key: 'appliesTo', header: 'Applies to' }],
        rows: () => [
          { id: 'p1', rule: 'Minimum per subject', value: '33%', appliesTo: 'All classes' },
          { id: 'p2', rule: 'Minimum aggregate', value: '33%', appliesTo: 'All classes' },
          { id: 'p3', rule: 'Grace marks', value: 'Up to 5 in one subject', appliesTo: '9th–12th' },
        ],
      },
    ],
  },
}

// ------------------------------------------------------------------ Design Studio

const DESIGN_CATEGORIES = [
  'ID Card',
  'School Header Card',
  'Student Information Card',
  'Invoices',
  'Transfer Certificate',
  'Certificate',
  'Admit Card',
  'Due List Receipt',
  'Gate Pass',
  'Desk Slip',
  'Transport Card',
  'Joining Letter',
  'Termination Letter',
  'Custom',
]

export const designScreens: ScreenRegistry = {
  '/design-studio/templates': {
    title: 'Design Studio',
    module: 'Design Studio',
    description: 'Print layouts for ID cards, receipts, certificates, admit cards, gate passes and letters.',
    actions: [
      { label: 'Import', icon: Upload, variant: 'outline', toast: 'Design import (demo)' },
      {
        label: 'New Design',
        icon: Palette,
        form: {
          title: 'New design',
          description: 'Choose a category for the right data fields, then set the frame size.',
          submitLabel: 'Open editor',
          sections: [
            {
              fields: [
                { name: 'name', label: 'Template name', type: 'text', required: true, span: 2 },
                { name: 'category', label: 'Category', type: 'select', options: DESIGN_CATEGORIES, required: true },
                { name: 'sub', label: 'Subcategory', type: 'select', options: ['Student', 'Staff'] },
                { name: 'frame', label: 'Frame size', type: 'radio', options: ['Preset', 'Custom'], defaultValue: 'Preset' },
                { name: 'preset', label: 'Preset', type: 'select', options: ['Portrait 208×325 px', 'Landscape 325×208 px', 'A4', 'A5'] },
              ],
            },
          ],
        },
      },
    ],
    tabs: [
      {
        id: 'all',
        label: 'All',
        filters: [{ key: 'category', label: 'Category', options: DESIGN_CATEGORIES }],
        columns: [
          { key: 'name', header: 'Name', kind: 'strong' },
          { key: 'category', header: 'Category', kind: 'status' },
          { key: 'size', header: 'Size' },
          { key: 'updated', header: 'Updated', kind: 'date' },
          { key: 'created', header: 'Created', kind: 'date' },
          actions([{ label: 'Open editor' }, { label: 'Duplicate' }, { label: 'Delete', destructive: true }]),
        ],
        rows: () =>
          DESIGN_CATEGORIES.slice(0, 11).map((c, i) => ({
            id: `ds-${i}`,
            name: c === 'School Header Card' ? 'School Header' : c === 'Student Information Card' ? 'Student Info Card' : `${c} — default`,
            category: c,
            size: c === 'ID Card' ? '208×325 px' : 'A4',
            updated: daysAgo(i * 4),
            created: daysAgo(90 + i * 4),
          })),
      },
    ],
  },
}
