import { BookOpen, FolderPlus, ImagePlus, Plus, Settings2, Trophy } from 'lucide-react'
import { CLASSES, STAFF, STANDARD_CLASS_OPTIONS, STUDENTS, TEACHERS, daysAgo, subjectsFor } from '@/lib/mock/data'
import { actions, editDelete, numbered, srNo } from './helpers'
import type { FieldSpec, FormSpec, ScreenRegistry, TabSpec } from './types'

// ------------------------------------------------------------------ Classes

const ADD_CLASS: FormSpec = {
  title: 'Add Class',
  sections: [
    {
      fields: [
        { name: 'class', label: 'Class', type: 'select', options: STANDARD_CLASS_OPTIONS, required: true },
        { name: 'stream', label: 'Stream', type: 'select', options: ['ALL', 'Science', 'Commerce', 'Arts', 'Other'], required: true },
        { name: 'sections', label: 'Sections', type: 'checkboxes', options: ['A', 'B', 'C', 'D'], required: true, span: 2 },
      ],
    },
  ],
}

const ADD_SUBJECT: FormSpec = {
  title: 'Add Subject',
  sections: [
    {
      fields: [
        { name: 'name', label: 'Subject', type: 'text', required: true },
        { name: 'type', label: 'Type', type: 'radio', options: ['Main', 'Optional', 'Co-scholastic'], required: true },
        { name: 'teacher', label: 'Subject Teacher', type: 'select', options: TEACHERS.map((t) => t.name) },
        { name: 'supportive', label: 'Supportive Teachers', type: 'select', options: TEACHERS.map((t) => t.name) },
      ],
    },
  ],
}

export const classScreens: ScreenRegistry = {
  '/school-management/classes': {
    title: 'Classes',
    module: 'School Management',
    description: 'Classes, sections, class teachers and subjects for the session.',
    actions: [
      { label: 'Add Section', icon: Plus, variant: 'outline', form: { title: 'Add Section', sections: [{ fields: [{ name: 'class', label: 'Class', type: 'select', options: CLASSES.map((c) => `${c.name}-${c.stream}`), required: true }, { name: 'name', label: 'Section name', type: 'text', required: true }, { name: 'teacher', label: 'Class teacher', type: 'select', options: TEACHERS.map((t) => t.name) }] }] } },
      { label: 'Add Class', icon: Plus, form: ADD_CLASS },
    ],
    tabs: [
      {
        id: 'sections',
        label: 'Classes & Sections',
        columns: [
          srNo,
          { key: 'className', header: 'Class', kind: 'strong' },
          { key: 'stream', header: 'Stream' },
          { key: 'section', header: 'Section' },
          { key: 'teacher', header: 'Class Teacher' },
          { key: 'students', header: 'Students', kind: 'number' },
          actions([{ label: 'Change class teacher' }, { label: 'Rename' }, { label: 'Delete section', destructive: true }]),
        ],
        rows: () =>
          numbered(
            CLASSES.flatMap((c) => c.sections.map((s) => ({ c, s }))).map(({ c, s }, i) => ({
              id: `${c.id}-${s}`,
              className: c.name,
              stream: c.stream,
              section: s,
              teacher: TEACHERS[i % TEACHERS.length]?.name ?? '—',
              students: STUDENTS.filter((x) => x.className === c.name && x.section === s).length,
            })),
          ),
      },
      {
        id: 'subjects',
        label: 'Subjects',
        actions: [{ label: 'Add Subject', icon: BookOpen, form: ADD_SUBJECT }],
        filters: [{ key: 'className', label: 'Class', options: CLASSES.map((c) => c.name) }],
        columns: [
          { key: 'className', header: 'Class', kind: 'muted' },
          { key: 'subject', header: 'Subject', kind: 'strong' },
          { key: 'type', header: 'Type', kind: 'status' },
          { key: 'teacher', header: 'Subject Teacher' },
          { key: 'supportive', header: 'Supportive Teachers', kind: 'tags' },
          actions(editDelete),
        ],
        rows: () =>
          CLASSES.flatMap((c, ci) =>
            subjectsFor(c.name).map((sub, si) => ({
              id: `${c.id}-${sub}`,
              className: c.name,
              subject: sub,
              type: sub === 'Drawing' || sub === 'Physical Education' ? 'Co-scholastic' : sub === 'Sanskrit' || sub === 'Biology' ? 'Optional' : 'Main',
              teacher: TEACHERS[(ci + si) % TEACHERS.length]?.name ?? '—',
              supportive: si % 3 === 0 ? [TEACHERS[(ci + si + 1) % TEACHERS.length]?.name ?? ''] : [],
            })),
          ),
      },
    ],
  },
}

// ------------------------------------------------------------------ Website builder

const showOnSite = { key: 'show', header: 'Show on website', kind: 'bool' as const }

function simpleForm(title: string, fields: FieldSpec[]): FormSpec {
  return { title, sections: [{ fields }] }
}

const photoTab = (id: string, label: string, add: string, rows: TabSpec['rows'], columns: TabSpec['columns']): TabSpec => ({
  id,
  label,
  actions: [{ label: add, icon: Plus, form: simpleForm(add, [{ name: 'name', label: 'Name', type: 'text', required: true, span: 2 }, { name: 'image', label: 'Image', type: 'file' }, { name: 'description', label: 'Description', type: 'textarea', span: 2 }, { name: 'show', label: 'Show on website', type: 'switch' }]) }],
  columns,
  rows,
})

export const websiteScreens: ScreenRegistry = {
  '/website-builder/theme': {
    title: 'Theme Setting',
    module: 'Website Builder',
    description: 'How the public school website looks.',
    tabs: [
      {
        id: 'theme',
        label: 'Theme',
        cards: [
          {
            title: 'Theme settings',
            description: 'Colour, mode, size and corner radius for the public site.',
            icon: Settings2,
            action: {
              label: 'Edit theme',
              form: {
                title: 'Theme settings',
                submitLabel: 'Save theme settings',
                sections: [
                  {
                    fields: [
                      { name: 'color', label: 'Color', type: 'radio', options: ['Default', 'Blue', 'Green', 'Purple', 'Orange'], defaultValue: 'Default', span: 2 },
                      { name: 'mode', label: 'Mode', type: 'radio', options: ['Light', 'Dark'], defaultValue: 'Light' },
                      { name: 'size', label: 'Size', type: 'radio', options: ['Small', 'Medium', 'Large'], defaultValue: 'Medium' },
                      { name: 'radius', label: 'Corner radius', type: 'radio', options: ['None', 'Small', 'Medium', 'Large', 'Extra Large'], defaultValue: 'Medium', span: 2 },
                    ],
                  },
                ],
              },
            },
          },
        ],
      },
    ],
  },

  '/website-builder/school-information': {
    title: 'School Information',
    module: 'Website Builder',
    tabs: [
      photoTab(
        'documents',
        'School Documents',
        'Add document',
        () => numbered([{ id: 'd1', name: 'Affiliation letter', description: 'Board affiliation', show: true }, { id: 'd2', name: 'Fire safety certificate', description: 'Valid till 2027', show: true }, { id: 'd3', name: 'Society registration', description: '', show: false }]),
        [srNo, { key: 'cover', header: 'Cover', kind: 'muted' }, { key: 'name', header: 'Document Name', kind: 'strong' }, { key: 'description', header: 'Description' }, showOnSite, actions(editDelete)],
      ),
      photoTab(
        'infra',
        'School Infrastructure',
        'Add infrastructure',
        () => numbered([{ id: 'i1', name: 'Smart classrooms', description: '18 rooms with projectors', show: true }, { id: 'i2', name: 'Playground', description: '2 acres', show: true }]),
        [srNo, { key: 'name', header: 'Name', kind: 'strong' }, { key: 'description', header: 'Description' }, showOnSite, actions(editDelete)],
      ),
      {
        id: 'staff',
        label: 'Staff Details',
        columns: [{ key: 'name', header: 'Staff', kind: 'strong' }, { key: 'designation', header: 'Designation' }, showOnSite],
        rows: () => STAFF.filter((s) => s.active).slice(0, 15).map((s, i) => ({ id: s.id, name: s.name, designation: s.designation, show: i % 4 !== 0 })),
      },
    ],
  },

  '/website-builder/home-page': {
    title: 'Home Page',
    module: 'Website Builder',
    tabs: [
      {
        id: 'popup',
        label: 'Popup',
        actions: [{ label: 'Add popup', icon: ImagePlus, form: simpleForm('Add popup', [{ name: 'image', label: 'Image', type: 'file', required: true, span: 2 }, { name: 'from', label: 'Show From', type: 'date', required: true }, { name: 'until', label: 'Show Until', type: 'date', required: true }, { name: 'description', label: 'Description', type: 'textarea', span: 2 }]) }],
        columns: [{ key: 'image', header: 'Image', kind: 'muted' }, { key: 'status', header: 'Status', kind: 'status' }, { key: 'from', header: 'Show From', kind: 'date' }, { key: 'until', header: 'Show Until', kind: 'date' }, { key: 'description', header: 'Description' }, actions(editDelete)],
        rows: () => [{ id: 'p1', image: 'admissions-open.jpg', status: 'Active', from: '2026-12-01', until: '2027-01-31', description: 'Admissions open for 2027-2028' }],
      },
      photoTab('sliders', 'Sliders', 'Add slider', () => numbered([{ id: 's1', name: 'Campus front', description: 'Main building', show: true }, { id: 's2', name: 'Annual day', description: '2025 function', show: true }]), [srNo, { key: 'name', header: 'Title', kind: 'strong' }, { key: 'description', header: 'Description' }, showOnSite, actions(editDelete)]),
      {
        id: 'thought',
        label: 'Thought Of Day',
        actions: [{ label: 'Add thought', icon: Plus, form: simpleForm('Add thought', [{ name: 'text', label: 'Thought', type: 'textarea', required: true, span: 2 }, { name: 'date', label: 'Date', type: 'date', required: true }]) }],
        columns: [{ key: 'date', header: 'Date', kind: 'date' }, { key: 'text', header: 'Thought', kind: 'strong' }],
        rows: () => [{ id: 't1', date: '2026-12-15', text: 'Learning never exhausts the mind.' }, { id: 't2', date: '2026-12-14', text: 'Small steps every day add up.' }],
      },
      {
        id: 'reviews',
        label: 'Reviews',
        columns: [{ key: 'name', header: 'Name', kind: 'strong' }, { key: 'relation', header: 'Relation' }, { key: 'text', header: 'Review' }, showOnSite],
        rows: () => [{ id: 'r1', name: 'A parent', relation: 'Parent of 5th student', text: 'Caring teachers and regular updates.', show: true }],
      },
    ],
  },

  '/website-builder/gallery': {
    title: 'Gallery And Links',
    module: 'Website Builder',
    tabs: [
      {
        id: 'photos',
        label: 'Photos',
        actions: [
          { label: 'New folder', icon: FolderPlus, variant: 'outline', form: simpleForm('New folder', [{ name: 'name', label: 'Folder name', type: 'text', required: true, span: 2 }]) },
          { label: 'Add photo', icon: ImagePlus, form: simpleForm('Add photo', [{ name: 'folder', label: 'Folder', type: 'text', required: true }, { name: 'photo', label: 'Photo', type: 'file', required: true }]) },
        ],
        emptyTitle: 'No folders yet',
        emptyText: 'No folders yet — create one to start uploading photos.',
        columns: [{ key: 'name', header: 'Folder', kind: 'strong' }, { key: 'photos', header: 'Photos', kind: 'number' }],
        rows: () => [],
      },
      {
        id: 'youtube',
        label: 'Youtube Videos',
        actions: [{ label: 'Add video', icon: Plus, form: simpleForm('Add video', [{ name: 'title', label: 'Title', type: 'text', required: true }, { name: 'url', label: 'YouTube link', type: 'text', required: true }]) }],
        columns: [{ key: 'title', header: 'Title', kind: 'strong' }, { key: 'url', header: 'Link', kind: 'mono' }, actions(editDelete)],
        rows: () => [{ id: 'y1', title: 'Annual Day 2025', url: 'youtube.com/watch?v=demo' }],
      },
      {
        id: 'social',
        label: 'Social Media',
        columns: [{ key: 'network', header: 'Network', kind: 'strong' }, { key: 'url', header: 'Link', kind: 'mono' }, actions([{ label: 'Edit' }])],
        rows: () => ['Facebook', 'Instagram', 'YouTube', 'X'].map((n) => ({ id: n, network: n, url: '—' })),
      },
    ],
  },

  '/website-builder/about-us': {
    title: 'About Us',
    module: 'Website Builder',
    tabs: ['About School', 'Our Leaders', 'Our Team'].map((label, i) => ({
      id: label.toLowerCase().replace(/\s+/g, '-'),
      label,
      actions: [{ label: 'Add details', icon: Plus, form: simpleForm(`Add details — ${label}`, [{ name: 'title', label: 'Title / Name', type: 'text', required: true }, { name: 'image', label: 'Image', type: 'file' }, { name: 'text', label: 'Details', type: 'textarea', span: 2 }]) }],
      columns: [{ key: 'title', header: 'Title', kind: 'strong' as const }, { key: 'text', header: 'Details' }, actions(editDelete)],
      rows: () => (i === 0 ? [{ id: 'a1', title: 'Our story', text: 'A co-educational school serving the community since 2004.' }] : i === 1 ? [{ id: 'l1', title: STAFF[0]!.name, text: STAFF[0]!.designation }] : []),
    })),
  },

  '/website-builder/academics': {
    title: 'Academics (website)',
    module: 'Website Builder',
    description: 'Public-site pages, not the timetable module.',
    tabs: [
      photoTab('labs', 'Labs', 'Add lab', () => [{ id: 'lab1', name: 'Physics lab', description: 'Senior secondary', show: true }, { id: 'lab2', name: 'Computer lab', description: '40 systems', show: true }], [{ key: 'image', header: 'Image', kind: 'muted' }, { key: 'name', header: 'Lab Name', kind: 'strong' }, { key: 'description', header: 'Description' }, showOnSite, actions(editDelete)]),
      photoTab('library', 'Library', 'Add library detail', () => [{ id: 'lib1', name: 'Main library', description: '6,000 books', show: true }], [{ key: 'name', header: 'Name', kind: 'strong' }, { key: 'description', header: 'Description' }, showOnSite, actions(editDelete)]),
      photoTab('activities', 'Activities', 'Add activity', () => [{ id: 'ac1', name: 'Music & dance', description: 'Weekly', show: true }, { id: 'ac2', name: 'Robotics club', description: 'Classes 6–10', show: false }], [{ key: 'name', header: 'Activity', kind: 'strong' }, { key: 'description', header: 'Description' }, showOnSite, actions(editDelete)]),
    ],
  },

  '/website-builder/achievements': {
    title: 'Achievements Hub',
    module: 'Website Builder',
    tabs: [
      {
        id: 'toppers',
        label: 'School Toppers',
        actions: [{ label: 'Add topper', icon: Trophy, form: simpleForm('Add topper', [{ name: 'photo', label: 'Photo', type: 'file' }, { name: 'student', label: 'Student Name', type: 'text', required: true }, { name: 'class', label: 'Class', type: 'text', required: true }, { name: 'pct', label: 'Percentage', type: 'number', required: true }]) }],
        columns: [{ key: 'photo', header: 'Photo', kind: 'muted' }, { key: 'studentName', header: 'Student Name', kind: 'strong' }, { key: 'classInfo', header: 'Class' }, { key: 'pct', header: 'Percentage', kind: 'progress' }, actions(editDelete)],
        rows: () => STUDENTS.filter((s) => s.className === '10th' || s.className === '12th').slice(0, 5).map((s, i) => ({ id: s.id, photo: '—', studentName: s.name, classInfo: s.classLabel, pct: 96 - i * 2 })),
      },
      {
        id: 'misc',
        label: 'Misc Achievements',
        columns: [{ key: 'title', header: 'Achievement', kind: 'strong' }, { key: 'date', header: 'Date', kind: 'date' }, showOnSite],
        rows: () => [{ id: 'm1', title: 'District football champions', date: daysAgo(40), show: true }],
      },
    ],
  },
}

// ------------------------------------------------------------------ Payment gateway

const PROVIDERS = ['Razorpay', 'HDFC Smart Gateway', 'Easebuzz']

export const paymentScreens: ScreenRegistry = {
  '/payment-gateway/orders': {
    title: 'Orders',
    module: 'Payment Gateway',
    description: 'Online fee payments started by families.',
    tabs: PROVIDERS.map((p) => ({
      id: p.toLowerCase().replace(/\s+/g, '-'),
      label: p,
      filters: [{ key: 'status', label: 'Status', options: ['Success', 'Pending', 'Failed'] }],
      columns: [
        { key: 'sr', header: 'Sr No', kind: 'muted' as const },
        { key: 'identity', header: 'Identity', kind: 'stacked' as const },
        { key: 'studentName', header: 'Student Name', kind: 'strong' as const },
        { key: 'classInfo', header: 'Class Info' },
        { key: 'orderId', header: 'Order Id', kind: 'mono' as const },
        { key: 'amount', header: 'Amount', kind: 'money' as const },
        { key: 'createdOn', header: 'Created On', kind: 'date' as const },
        { key: 'status', header: 'Status', kind: 'status' as const },
        actions([{ label: 'View' }, { label: 'Re-check status' }]),
      ],
      rows: () => [],
      emptyTitle: 'No orders',
      emptyText: `${p} is not configured for this school yet.`,
    })),
  },

  '/payment-gateway/configuration': {
    title: 'Configuration',
    module: 'Payment Gateway',
    tabs: [
      {
        id: 'providers',
        label: 'Providers',
        cards: PROVIDERS.map((p) => ({
          title: p,
          description: 'Not configured. Keys are entered by the school on the backend; the demo does not collect them.',
          meta: 'Not started',
          action: { label: 'Start Configuration', toast: 'Gateway configuration is a backend step and is not part of the demo.' },
        })),
      },
    ],
  },
}

// ------------------------------------------------------------------ Tickets

export const TICKET_FORM: FormSpec = {
  title: 'New ticket',
  description: 'The app also attaches the current page, browser and app version.',
  size: 'lg',
  submitLabel: 'Submit',
  sections: [
    {
      fields: [
        { name: 'kind', label: 'Kind of request', type: 'radio', options: ['Report a bug', 'Raise a complaint', 'Suggestion', 'New requirement', 'General feedback'], required: true, span: 3 },
        { name: 'module', label: 'Module', type: 'select', options: ['Admission Process', 'Student Management', 'Transportation', 'Fee Management', 'Ledger / Accounts', 'Academics', 'Examinations', 'Design Studio', 'Reception', 'Human Resources', 'Communication', 'School Management', 'Access Control', 'Bio-Metric', 'Website Builder', 'Payment Gateway'] },
        { name: 'screen', label: 'Sub-module / screen', type: 'text' },
        { name: 'severity', label: 'Severity', type: 'select', options: ['Low', 'Medium — I can work around it', 'High — blocks part of my work', "Critical — I can't work at all"], required: true },
        { name: 'title', label: 'Title', type: 'text', required: true, span: 3 },
        { name: 'what', label: 'What happened', type: 'textarea', required: true, span: 3 },
        { name: 'steps', label: 'Steps to reproduce', type: 'textarea', span: 3 },
        { name: 'expected', label: 'What you expected', type: 'textarea', span: 3 },
        { name: 'screenshots', label: 'Screenshots', type: 'file', placeholder: 'Up to 3, 2 MB each', span: 3 },
      ],
    },
  ],
}

/** /tickets is a dedicated page (app/(school)/tickets) wired to the platform ticket store. */
export const ticketScreens: ScreenRegistry = {}
