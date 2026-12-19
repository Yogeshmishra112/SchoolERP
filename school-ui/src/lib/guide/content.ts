/**
 * The in-app User Guide (Overview › User Guide), in English and Hindi. Menu and button names stay in English in the Hindi
 * text too, because that is how they read on screen. Keep the steps in step with the screens they describe.
 */

export type Lang = 'en' | 'hi'
export type Text = Record<Lang, string>
export type GuideRole = 'admin' | 'principal' | 'accountant' | 'teacher' | 'reception'

export interface GuideTopic {
  id: string
  part: string
  roles: GuideRole[]
  title: Text
  summary: Text
  /** Where it is in the menu, as on screen. */
  where?: string
  href?: string
  steps: Text[]
  tips?: Text[]
}

const t = (en: string, hi: string): Text => ({ en, hi })

export const ROLE_LABEL: Record<GuideRole, Text> = {
  admin: t('School admin', 'स्कूल एडमिन'),
  principal: t('Principal', 'प्रिंसिपल'),
  accountant: t('Accountant', 'अकाउंटेंट'),
  teacher: t('Teacher', 'शिक्षक'),
  reception: t('Reception', 'रिसेप्शन'),
}

export const PARTS: { id: string; title: Text }[] = [
  { id: 'start', title: t('Getting started', 'शुरुआत') },
  { id: 'setup', title: t('Setting up the school', 'स्कूल की सेटिंग') },
  { id: 'students', title: t('Admissions and students', 'एडमिशन और छात्र') },
  { id: 'daily', title: t('Daily classroom work', 'रोज़ का कक्षा का काम') },
  { id: 'exams', title: t('Examinations', 'परीक्षाएँ') },
  { id: 'fees', title: t('Fees and accounts', 'फीस और हिसाब') },
  { id: 'staff', title: t('Staff and payroll', 'स्टाफ और वेतन') },
  { id: 'more', title: t('Communication and help', 'सूचना और सहायता') },
]

/** "Your first week" paths: the topics each role should read first, in order. */
export const ROLE_PATHS: Record<GuideRole, string[]> = {
  admin: ['sign-in', 'first-setup', 'session', 'classes-subjects', 'staff-logins', 'class-teachers-timetable', 'fee-structure', 'add-students', 'new-year'],
  principal: ['sign-in', 'dashboard', 'enquiry-admission', 'attendance', 'exams', 'staff-leave', 'notices', 'new-year'],
  accountant: ['sign-in', 'fee-structure', 'collect-fee', 'dues', 'expenses-daybook', 'transport', 'payroll'],
  teacher: ['sign-in', 'dashboard', 'attendance', 'homework-syllabus', 'marks-entry', 'staff-leave', 'complaints'],
  reception: ['sign-in', 'enquiry-admission', 'add-students', 'complaints', 'notices'],
}

export const GUIDE: GuideTopic[] = [
  // ---- Getting started -------------------------------------------------------------------------------------------------
  {
    id: 'sign-in',
    part: 'start',
    roles: ['admin', 'principal', 'accountant', 'teacher', 'reception'],
    title: t('Signing in for the first time', 'पहली बार साइन इन करना'),
    summary: t(
      'Your school admin gives you a login. You sign in with your email or mobile number and choose your own password.',
      'आपके स्कूल के एडमिन आपको लॉगिन देते हैं। आप अपने ईमेल या मोबाइल नंबर से साइन इन करते हैं और अपना पासवर्ड खुद चुनते हैं।',
    ),
    steps: [
      t('Open the School AI address your school gave you, in Chrome on your phone or computer.', 'स्कूल द्वारा दिया गया School AI का पता अपने फ़ोन या कंप्यूटर के Chrome में खोलें।'),
      t('Type your email or mobile number and the temporary password, then tap "Sign in".', 'अपना ईमेल या मोबाइल नंबर और अस्थायी पासवर्ड लिखें, फिर "Sign in" दबाएँ।'),
      t('The first time, the app asks you to choose a new password. Use at least 8 characters with a capital letter, a small letter and a number.', 'पहली बार ऐप नया पासवर्ड चुनने को कहेगा। कम से कम 8 अक्षर रखें, जिसमें एक बड़ा अक्षर, एक छोटा अक्षर और एक अंक हो।'),
      t('Tick "Keep me signed in on this device" only on your own phone or computer, never on a shared one.', '"Keep me signed in on this device" केवल अपने फ़ोन या कंप्यूटर पर चुनें, किसी साझा कंप्यूटर पर नहीं।'),
      t('If you work in two schools, pick the school from the list after signing in. You can switch later from the top-left of the screen.', 'अगर आप दो स्कूलों में काम करते हैं, तो साइन इन के बाद स्कूल चुनें। बाद में स्क्रीन के ऊपर बाएँ कोने से बदल सकते हैं।'),
      t('Install the app: when the "Install School AI" card appears at the bottom, tap "Install". On iPhone, use Safari › Share › Add to Home Screen. Then open School AI from its icon.', 'ऐप इंस्टॉल करें: नीचे "Install School AI" कार्ड दिखे तो "Install" दबाएँ। iPhone पर Safari › Share › Add to Home Screen चुनें। फिर School AI उसके आइकन से खोलें।'),
    ],
    tips: [
      t('Forgot your password? Tell your school admin; they raise it with the School AI team (Overview › Tickets). There is no reset by email yet.', 'पासवर्ड भूल गए? अपने स्कूल एडमिन को बताएँ; वे School AI टीम से बात करेंगे (Overview › Tickets)। ईमेल से पासवर्ड रीसेट की सुविधा अभी नहीं है।'),
      t('Too many wrong passwords lock the login for 15 minutes. Wait, then try again.', 'कई बार गलत पासवर्ड डालने पर लॉगिन 15 मिनट के लिए बंद हो जाता है। रुकें, फिर दोबारा कोशिश करें।'),
      t('To change your password later: Settings › "Change your password" (Settings is shown to the school admin). Changing it signs you out on every device.', 'बाद में पासवर्ड बदलने के लिए: Settings › "Change your password" (Settings स्कूल एडमिन को दिखता है)। पासवर्ड बदलते ही सभी डिवाइस से साइन आउट हो जाता है।'),
    ],
  },
  {
    id: 'dashboard',
    part: 'start',
    roles: ['admin', 'principal', 'accountant', 'teacher', 'reception'],
    title: t('The dashboard, menu and search', 'डैशबोर्ड, मेनू और खोज'),
    summary: t(
      'The dashboard shows what needs your attention today. The menu on the left shows only the screens your login may use.',
      'डैशबोर्ड पर आज के ज़रूरी काम दिखते हैं। बाईं ओर के मेनू में केवल वही स्क्रीन दिखती हैं जिनकी आपको अनुमति है।',
    ),
    where: 'Overview › Dashboard',
    href: '/dashboard',
    steps: [
      t('Teachers see "My day": the current and next class, attendance still to take, and homework to check.', 'शिक्षकों को "My day" दिखता है: अभी की और अगली कक्षा, बाकी हाज़िरी, और जाँचने वाला होमवर्क।'),
      t('The principal and admin see today\'s attendance by class, fee collection, dues, leave requests and open complaints. Tap any card to open its screen.', 'प्रिंसिपल और एडमिन को आज की कक्षावार हाज़िरी, फीस संग्रह, बकाया, छुट्टी के आवेदन और खुली शिकायतें दिखती हैं। किसी भी कार्ड को दबाकर उसकी स्क्रीन खोलें।'),
      t('Press Ctrl + K (or tap the search box at the top) to find any student, staff member or screen by name.', 'Ctrl + K दबाएँ (या ऊपर के खोज बॉक्स पर टैप करें) और किसी भी छात्र, स्टाफ या स्क्रीन को नाम से खोजें।'),
      t('The session (for example 2026-2027) is shown at the top. Everything you see and enter belongs to that session. Change it only to look at an earlier year.', 'ऊपर सत्र (जैसे 2026-2027) दिखता है। आप जो भी देखते और भरते हैं, वह उसी सत्र का होता है। इसे केवल पिछला साल देखने के लिए बदलें।'),
      t('On a phone, open the menu with the button at the top-left.', 'फ़ोन पर मेनू ऊपर बाईं ओर के बटन से खोलें।'),
    ],
    tips: [t('A screen you cannot see in the menu needs a permission. Ask your admin.', 'जो स्क्रीन मेनू में नहीं दिखती, उसके लिए अनुमति चाहिए। अपने एडमिन से पूछें।')],
  },

  // ---- Setting up the school -------------------------------------------------------------------------------------------
  {
    id: 'first-setup',
    part: 'setup',
    roles: ['admin'],
    title: t('First-time setup: the Getting started checklist', 'पहली सेटिंग: Getting started चेकलिस्ट'),
    summary: t(
      'A checklist of everything a school sets up before its first day. Each step ticks itself when the work is done.',
      'स्कूल के पहले दिन से पहले की सभी सेटिंग की सूची। काम पूरा होते ही हर कदम अपने आप टिक हो जाता है।',
    ),
    where: 'School Management › Getting Started',
    href: '/school-management/getting-started',
    steps: [
      t('School profile (Settings): name, address, phone, logo and board. These print on receipts, slips and certificates.', 'School profile (Settings): नाम, पता, फ़ोन, लोगो और बोर्ड। ये रसीद, पर्ची और प्रमाणपत्रों पर छपते हैं।'),
      t('Academic session: create this year\'s session and make it active.', 'Academic session: इस साल का सत्र बनाएँ और उसे सक्रिय (active) करें।'),
      t('Classes and sections: add your classes (Nursery to 12) and their sections (A, B…).', 'Classes and sections: अपनी कक्षाएँ (नर्सरी से 12) और उनके सेक्शन (A, B…) जोड़ें।'),
      t('Subjects for every class (Academics › Syllabus).', 'हर कक्षा के विषय (Academics › Syllabus)।'),
      t('Staff: add every teacher and staff member, one by one or from a spreadsheet.', 'Staff: हर शिक्षक और कर्मचारी को जोड़ें, एक-एक करके या स्प्रेडशीट से।'),
      t('Staff logins: give each person who uses the app a login.', 'Staff logins: ऐप इस्तेमाल करने वाले हर व्यक्ति को लॉगिन दें।'),
      t('Class teachers: one for every section (Attendance › Class Teachers).', 'Class teachers: हर सेक्शन के लिए एक (Attendance › Class Teachers)।'),
      t('Fee structure: the fees of every class and the months they are charged in.', 'Fee structure: हर कक्षा की फीस और किन महीनों में लगती है।'),
      t('Students: admit them one by one or import a spreadsheet (Bulk Edit › Bulk Admission).', 'Students: एक-एक करके एडमिशन करें या स्प्रेडशीट इम्पोर्ट करें (Bulk Edit › Bulk Admission)।'),
      t('Opening cash and bank: the money in hand on your first day, so the day book balances.', 'Opening cash and bank: पहले दिन हाथ में और बैंक में जमा रकम, ताकि डे-बुक का हिसाब मिले।'),
      t('Can wait: the timetable, and your own SMS / WhatsApp gateway.', 'बाद में भी कर सकते हैं: टाइम टेबल, और अपना SMS / WhatsApp गेटवे।'),
    ],
    tips: [t('Each step has a "Set up" button that opens the right screen. Work from top to bottom: later steps need the earlier ones.', 'हर कदम पर "Set up" बटन सही स्क्रीन खोलता है। ऊपर से नीचे क्रम में करें: बाद के कदम पहले वालों पर निर्भर हैं।')],
  },
  {
    id: 'session',
    part: 'setup',
    roles: ['admin'],
    title: t('Academic session (school year)', 'शैक्षणिक सत्र (स्कूल वर्ष)'),
    summary: t(
      'Every student, fee and mark belongs to a session. Exactly one session is active; it opens for everyone after sign-in.',
      'हर छात्र, फीस और अंक किसी सत्र से जुड़े होते हैं। एक समय पर केवल एक सत्र सक्रिय होता है; साइन इन के बाद वही सबके लिए खुलता है।',
    ),
    where: 'School Management › Session Setting',
    href: '/school-management/session-settings',
    steps: [
      t('Open Session Setting and create the session with its start and end dates (for example 1 April 2026 to 31 March 2027).', 'Session Setting खोलें और शुरू व अंत की तारीख के साथ सत्र बनाएँ (जैसे 1 अप्रैल 2026 से 31 मार्च 2027)।'),
      t('Make it active. Everyone now works in this session.', 'इसे सक्रिय (active) करें। अब सभी इसी सत्र में काम करेंगे।'),
      t('Before the new year starts, create the next session, then promote classes into it (see "Promoting students to the next class").', 'नया साल शुरू होने से पहले अगला सत्र बनाएँ, फिर कक्षाओं को उसमें प्रमोट करें ("छात्रों को अगली कक्षा में प्रमोट करना" देखें)।'),
    ],
    tips: [t('Old sessions stay readable: choose one in the header to see last year\'s records or collect old dues.', 'पुराने सत्र देखे जा सकते हैं: पिछले साल का रिकॉर्ड देखने या पुराना बकाया लेने के लिए ऊपर से सत्र चुनें।')],
  },
  {
    id: 'classes-subjects',
    part: 'setup',
    roles: ['admin'],
    title: t('Classes, sections and subjects', 'कक्षाएँ, सेक्शन और विषय'),
    summary: t('Classes and sections hold the students; subjects drive the timetable, syllabus, homework and exams.', 'कक्षाओं और सेक्शनों में छात्र रहते हैं; विषयों से टाइम टेबल, सिलेबस, होमवर्क और परीक्षाएँ चलती हैं।'),
    where: 'School Management › Classes; Academics › Syllabus',
    href: '/school-management/classes',
    steps: [
      t('Open School Management › Classes. Add each class and its sections (A, B, C…).', 'School Management › Classes खोलें। हर कक्षा और उसके सेक्शन (A, B, C…) जोड़ें।'),
      t('Open Academics › Syllabus and add the subjects each class studies (English, Hindi, Mathematics…).', 'Academics › Syllabus खोलें और हर कक्षा के विषय जोड़ें (English, Hindi, Mathematics…)।'),
      t('Add departments if you use them (School Management › Departments): they group staff for reports and payroll.', 'अगर विभाग रखते हैं तो जोड़ें (School Management › Departments): इनसे रिपोर्ट और वेतन में स्टाफ समूहों में दिखता है।'),
    ],
  },
  {
    id: 'staff-logins',
    part: 'setup',
    roles: ['admin'],
    title: t('Adding staff, logins and permissions', 'स्टाफ जोड़ना, लॉगिन और अनुमतियाँ'),
    summary: t(
      'Every teacher and staff member has a profile. Those who use the app also get a login, and permissions decide what they can see.',
      'हर शिक्षक और कर्मचारी की प्रोफ़ाइल होती है। जो ऐप चलाते हैं उन्हें लॉगिन भी मिलता है, और अनुमतियाँ तय करती हैं कि वे क्या देख सकते हैं।',
    ),
    where: 'Human Resources › Staff Management; Access Control › Permission',
    href: '/hr/staff-management',
    steps: [
      t('Open Human Resources › Staff Management and tap "Add Staff". Fill in name, mobile, email, designation, department and joining date.', 'Human Resources › Staff Management खोलें और "Add Staff" दबाएँ। नाम, मोबाइल, ईमेल, पद, विभाग और जॉइनिंग तारीख भरें।'),
      t('Open the person\'s profile › Salary to set their monthly salary (needed for payroll), and their yearly leave allowance.', 'व्यक्ति की प्रोफ़ाइल › Salary खोलें और मासिक वेतन (पेरोल के लिए ज़रूरी) तथा सालाना छुट्टियाँ सेट करें।'),
      t('To give a login: profile › Login & access › "Create login". Their email becomes the login. Set a temporary password and tell them; they choose their own at first sign-in.', 'लॉगिन देने के लिए: प्रोफ़ाइल › Login & access › "Create login"। उनका ईमेल ही लॉगिन बनता है। अस्थायी पासवर्ड सेट करके उन्हें बताएँ; पहली बार साइन इन पर वे अपना पासवर्ड चुनेंगे।'),
      t('Open Access Control › Permission › "Edit permissions" to choose which screens a person may use (for example: a teacher marks attendance and enters marks; an accountant collects fees).', 'Access Control › Permission › "Edit permissions" खोलकर चुनें कि व्यक्ति कौन-सी स्क्रीन चला सकता है (जैसे: शिक्षक हाज़िरी और अंक भरता है; अकाउंटेंट फीस लेता है)।'),
      t('When someone leaves, switch their login off in Login & access. Their records stay.', 'कोई स्कूल छोड़े तो Login & access में उसका लॉगिन बंद कर दें। उसका रिकॉर्ड सुरक्षित रहता है।'),
    ],
    tips: [
      t('People who apply to join appear in Human Resources › Joining Approval. "Approve" opens Add Staff with their details filled in.', 'जॉइन करने के आवेदन Human Resources › Joining Approval में आते हैं। "Approve" दबाने पर Add Staff उनकी जानकारी के साथ खुलता है।'),
      t('Give each person only the permissions their work needs.', 'हर व्यक्ति को केवल उसके काम के लिए ज़रूरी अनुमतियाँ दें।'),
    ],
  },
  {
    id: 'class-teachers-timetable',
    part: 'setup',
    roles: ['admin', 'principal'],
    title: t('Class teachers, subject teachers and the timetable', 'कक्षा अध्यापक, विषय अध्यापक और टाइम टेबल'),
    summary: t(
      'Class teachers take attendance. Subject allocation says who teaches what, and the timetable is built from it.',
      'कक्षा अध्यापक हाज़िरी लेते हैं। Subject allocation बताता है कौन क्या पढ़ाता है, और उसी से टाइम टेबल बनता है।',
    ),
    where: 'Attendance › Class Teachers; Academics › Time Table',
    href: '/academics/timetable',
    steps: [
      t('Attendance › Class Teachers: pick a class teacher for every section. The teacher needs a login first.', 'Attendance › Class Teachers: हर सेक्शन के लिए कक्षा अध्यापक चुनें। उस शिक्षक का लॉगिन पहले बना होना चाहिए।'),
      t('Academics › Time Table › "Bell & rooms": set the periods and their timings. Mark a period as summer-only or winter-only if your school changes timings by season.', 'Academics › Time Table › "Bell & rooms": पीरियड और उनका समय सेट करें। अगर मौसम के अनुसार समय बदलता है, तो पीरियड को केवल गर्मी या केवल सर्दी का चिह्नित करें।'),
      t('"Subject allocation": for each section, choose the teacher of each subject and how many periods a week it gets.', '"Subject allocation": हर सेक्शन के लिए हर विषय का शिक्षक और हफ़्ते में कितने पीरियड, यह चुनें।'),
      t('"Class timetable": fill the week, or use "Suggest week" to place the allocated periods for you, then adjust. A teacher or room can never be in two places in the same period.', '"Class timetable": हफ़्ता भरें, या "Suggest week" से बाँटे गए पीरियड अपने आप लगवाएँ और फिर बदलाव करें। एक शिक्षक या कमरा एक पीरियड में दो जगह नहीं हो सकता।'),
      t('When a teacher is on leave, give their periods to a substitute from the "Teachers" tab. The substitute sees it in "My timetable".', 'जब कोई शिक्षक छुट्टी पर हो, तो "Teachers" टैब से उसके पीरियड किसी दूसरे शिक्षक (substitute) को दें। उसे यह "My timetable" में दिखेगा।'),
    ],
  },

  // ---- Admissions and students ---------------------------------------------------------------------------------------
  {
    id: 'enquiry-admission',
    part: 'students',
    roles: ['principal', 'reception', 'admin'],
    title: t('Admission enquiries and admitting from an enquiry', 'एडमिशन पूछताछ और उससे एडमिशन'),
    summary: t('Record every enquiry, follow it up, and admit the child when the family decides.', 'हर पूछताछ दर्ज करें, उसका फ़ॉलो-अप करें, और परिवार के तय करने पर बच्चे का एडमिशन करें।'),
    where: 'Admission Process › Enquiry',
    href: '/admission-enquiry/enquiry',
    steps: [
      t('Open Admission Process › Enquiry and add the enquiry: child\'s name, class wanted, parent\'s name and mobile, previous school.', 'Admission Process › Enquiry खोलें और पूछताछ जोड़ें: बच्चे का नाम, कक्षा, माता-पिता का नाम और मोबाइल, पिछला स्कूल।'),
      t('The enquiry goes to a counselor automatically (Admission Process › Counselor sets who covers which class).', 'पूछताछ अपने आप किसी काउंसलर को जाती है (Admission Process › Counselor में तय होता है कौन किस कक्षा को देखता है)।'),
      t('Add a follow-up after every call or visit, with the next follow-up date.', 'हर कॉल या मुलाकात के बाद फ़ॉलो-अप लिखें, अगली तारीख के साथ।'),
      t('When the family confirms, open the enquiry and admit the student. The form opens with the enquiry\'s details filled in; choose the month fees start from.', 'परिवार के तय करने पर पूछताछ खोलें और छात्र का एडमिशन करें। फ़ॉर्म पूछताछ की जानकारी के साथ खुलता है; फीस किस महीने से शुरू हो, वह चुनें।'),
      t('Admission Process › Visuals shows the day\'s pipeline: new, in follow-up, admitted and lost.', 'Admission Process › Visuals में दिन की स्थिति दिखती है: नई, फ़ॉलो-अप में, एडमिशन हुआ और छूट गई।'),
    ],
    tips: [t('Set the admission form fee in Form Fee Structure; it is separate from tuition.', 'एडमिशन फ़ॉर्म की फीस Form Fee Structure में सेट करें; यह ट्यूशन फीस से अलग है।')],
  },
  {
    id: 'add-students',
    part: 'students',
    roles: ['admin', 'principal', 'reception'],
    title: t('Adding students', 'छात्र जोड़ना'),
    summary: t('Add a student with the admission form, find a returning child by Aadhaar, or import a whole spreadsheet.', 'एडमिशन फ़ॉर्म से छात्र जोड़ें, लौटकर आए बच्चे को आधार से खोजें, या पूरी स्प्रेडशीट इम्पोर्ट करें।'),
    where: 'Student Management › Students',
    href: '/student-management/students',
    steps: [
      t('Open Student Management › Students and tap "Add New Student".', 'Student Management › Students खोलें और "Add New Student" दबाएँ।'),
      t('Choose "Check Aadhar" first: if the child studied here before, their old record is found and reused, so there are no duplicates.', 'पहले "Check Aadhar" चुनें: अगर बच्चा पहले यहाँ पढ़ चुका है तो उसका पुराना रिकॉर्ड मिल जाएगा, जिससे दोहरी एंट्री नहीं होगी।'),
      t('Otherwise choose "Fill A Fresh Form": student details, class and section, parents, address, and the month fees start. A brother or sister already in school can fill the family details in one tap.', 'नहीं तो "Fill A Fresh Form" चुनें: छात्र की जानकारी, कक्षा और सेक्शन, माता-पिता, पता, और फीस किस महीने से। अगर भाई या बहन पहले से स्कूल में है तो परिवार की जानकारी एक टैप में भर जाती है।'),
      t('Many students at once: "Bulk Admission" › Download template, fill it in Excel, then Upload CSV.', 'एक साथ कई छात्र: "Bulk Admission" › Download template, Excel में भरें, फिर Upload CSV करें।'),
      t('After saving, open the student\'s profile to upload photos (student, father, mother, guardian) and documents.', 'सेव करने के बाद छात्र की प्रोफ़ाइल खोलें और फ़ोटो (छात्र, पिता, माता, अभिभावक) व दस्तावेज़ अपलोड करें।'),
    ],
    tips: [t('Photos: PNG or JPG. Large phone photos are shrunk automatically.', 'फ़ोटो: PNG या JPG। फ़ोन की बड़ी फ़ोटो अपने आप छोटी हो जाती है।')],
  },
  {
    id: 'student-records',
    part: 'students',
    roles: ['admin', 'principal', 'reception', 'teacher'],
    title: t('Student profile, bulk changes and ID cards', 'छात्र प्रोफ़ाइल, एक साथ बदलाव और आईडी कार्ड'),
    summary: t('Everything about a student is on one profile: details, fees, attendance, marks and history.', 'छात्र की सारी जानकारी एक प्रोफ़ाइल पर है: विवरण, फीस, हाज़िरी, अंक और इतिहास।'),
    where: 'Student Management › Students / Bulk Edit / Id Card',
    href: '/student-management/students',
    steps: [
      t('Search the student (by name, admission number or parent\'s mobile) and open the profile. The tabs show details, fee ledger, attendance, report card and the change history.', 'छात्र को खोजें (नाम, एडमिशन नंबर या माता-पिता के मोबाइल से) और प्रोफ़ाइल खोलें। टैब में विवरण, फीस लेजर, हाज़िरी, रिपोर्ट कार्ड और बदलावों का इतिहास दिखता है।'),
      t('Bulk Edit: give roll numbers to a whole section ("Number by admission no"), set houses, or correct many records from a sheet ("Upload edited sheet").', 'Bulk Edit: पूरे सेक्शन को रोल नंबर दें ("Number by admission no"), हाउस सेट करें, या शीट से कई रिकॉर्ड सुधारें ("Upload edited sheet")।'),
      t('Id Card: pick the students, choose a card design, then print ID cards or QR stickers.', 'Id Card: छात्र चुनें, कार्ड का डिज़ाइन चुनें, फिर आईडी कार्ड या QR स्टिकर प्रिंट करें।'),
      t('Student Report: lists of students by class, gender, category and more, ready to download.', 'Student Report: कक्षा, लिंग, श्रेणी आदि के अनुसार छात्रों की सूचियाँ, डाउनलोड के लिए तैयार।'),
    ],
  },
  {
    id: 'new-year',
    part: 'students',
    roles: ['admin', 'principal'],
    title: t('Starting the new academic year', 'नया शैक्षणिक सत्र शुरू करना'),
    summary: t(
      'Once the annual results are published, five steps on one screen move the whole school into the next year: set-up, promotion, roll numbers, switch-over and old dues.',
      'वार्षिक परिणाम प्रकाशित होने के बाद, एक ही स्क्रीन के पाँच कदम पूरे स्कूल को अगले साल में ले जाते हैं: सेटअप, प्रमोशन, रोल नंबर, सत्र बदलना और पुराना बकाया।',
    ),
    where: 'School Management › Session Setting › Year end',
    href: '/school-management/session-settings',
    steps: [
      t(
        'Publish the final result of every class first (Exams). Promotion goes by it: pass moves up, fail stays.',
        'पहले हर कक्षा का अंतिम परिणाम प्रकाशित करें (Exams)। प्रमोशन उसी से होता है: पास आगे बढ़ता है, फेल उसी कक्षा में रहता है।',
      ),
      t(
        'Open Session Setting while the current year is selected at the top. Scroll to "Year end". Every step shows a Preview first and can be run again safely.',
        'ऊपर मौजूदा साल चुना रहते हुए Session Setting खोलें। नीचे "Year end" तक जाएँ। हर कदम पहले Preview दिखाता है और दोबारा चलाने पर भी कुछ बिगड़ता नहीं।',
      ),
      t(
        'Step 1, Prepare next session: tap "Create", choose what to copy (fee structures, admission form fees, syllabus, subject and class teachers, exam rules), tap "Preview", then "Create … and copy". Nothing has to be typed again.',
        'कदम 1, Prepare next session: "Create" दबाएँ, चुनें क्या कॉपी करना है (फीस स्ट्रक्चर, एडमिशन फ़ॉर्म फीस, सिलेबस, विषय और कक्षा अध्यापक, परीक्षा नियम), "Preview" दबाएँ, फिर "Create … and copy"। कुछ भी दोबारा भरना नहीं पड़ता।',
      ),
      t(
        'Step 2, Promote students: choose what happens to failed students ("Keep in the same class" or "Leave for me to decide"), and to compartment and pending results. Tap "Preview" to see, class by class, who goes where, then "Place … students".',
        'कदम 2, Promote students: चुनें कि फेल छात्रों का क्या हो ("Keep in the same class" या "Leave for me to decide"), और कम्पार्टमेंट व पेंडिंग परिणाम वालों का भी। "Preview" दबाकर कक्षा-वार देखें कौन कहाँ जाएगा, फिर "Place … students" दबाएँ।',
      ),
      t(
        'Students marked "Waiting for you" (and 10th students going into an 11th class with streams) are placed one by one in Student Management › Promotion & Migration. The last class is counted as "Passed out" and stays in last year\'s records.',
        '"Waiting for you" वाले छात्र (और स्ट्रीम वाली 11वीं में जाने वाले 10वीं के छात्र) Student Management › Promotion & Migration में एक-एक करके रखे जाते हैं। आख़िरी कक्षा "Passed out" गिनी जाती है और पिछले साल के रिकॉर्ड में रहती है।',
      ),
      t(
        'Step 3, Roll numbers: pick "Student name" or "Admission number" and give new roll numbers to every section. Numbers already given never change.',
        'कदम 3, Roll numbers: "Student name" या "Admission number" चुनें और हर सेक्शन को नए रोल नंबर दें। पहले से दिए नंबर नहीं बदलते।',
      ),
      t(
        'Step 4, Make it active: tap "Activate". From now on everyone opens the new year after signing in.',
        'कदम 4, Make it active: "Activate" दबाएँ। अब से सब लोग साइन इन करने पर नया साल खोलेंगे।',
      ),
      t(
        'Step 5, Old dues: open the list of who still owes last year\'s fees. To collect, switch the year at the top back to last year and use Collect Fee.',
        'कदम 5, Old dues: पिछले साल की फीस किन पर बाकी है, उसकी सूची खोलें। वसूलने के लिए ऊपर साल को पिछले साल पर बदलें और Collect Fee से लें।',
      ),
    ],
    tips: [
      t(
        'Admissions for next year can start before the switch-over: after step 1, choose the new year in the year picker at the top and take enquiries and admissions as usual. The child is placed straight into next year\'s class.',
        'अगले साल के एडमिशन सत्र बदलने से पहले भी शुरू हो सकते हैं: कदम 1 के बाद ऊपर साल चुनने वाले बटन में नया साल चुनें और सामान्य रूप से पूछताछ और एडमिशन लें। बच्चा सीधे अगले साल की कक्षा में जाता है।',
      ),
      t(
        'Last year never closes: pick it at the top any time for late fees, certificates, TCs and old report cards.',
        'पिछला साल कभी बंद नहीं होता: देर से आई फीस, प्रमाणपत्र, TC और पुराने रिपोर्ट कार्ड के लिए उसे कभी भी ऊपर से चुनें।',
      ),
    ],
  },
  {
    id: 'promotion',
    part: 'students',
    roles: ['admin', 'principal'],
    title: t('Promoting one class or one student; changing section', 'एक कक्षा या एक छात्र को प्रमोट करना; सेक्शन बदलना'),
    summary: t('For the students left waiting after "Starting the new academic year", or to move a class by hand. Dues are shown before anyone moves.', '"नया शैक्षणिक सत्र शुरू करना" के बाद बचे "waiting" छात्रों के लिए, या किसी कक्षा को खुद आगे बढ़ाने के लिए। किसी को भी आगे बढ़ाने से पहले बकाया दिखाया जाता है।'),
    where: 'Student Management › Promotion & Migration',
    href: '/student-management/promotion-and-migration',
    steps: [
      t('Make sure the next session exists (School Management › Session Setting) and the year\'s results are published.', 'पक्का करें कि अगला सत्र बना है (School Management › Session Setting) और साल का परिणाम प्रकाशित हो चुका है।'),
      t('Open Promotion & Migration, pick the class to promote and the class it moves into.', 'Promotion & Migration खोलें, प्रमोट होने वाली कक्षा और जिस कक्षा में जानी है, वह चुनें।'),
      t('Untick any student who stays back or is leaving. Check the dues shown for each student.', 'जो छात्र उसी कक्षा में रहेगा या स्कूल छोड़ रहा है, उसका टिक हटाएँ। हर छात्र का बकाया जाँचें।'),
      t('Tap "Promote". Do this class by class, starting from the highest class.', '"Promote" दबाएँ। यह कक्षा-दर-कक्षा करें, सबसे ऊँची कक्षा से शुरू करके।'),
      t('Migration moves a student to another section during the year.', 'Migration से साल के बीच किसी छात्र का सेक्शन बदला जाता है।'),
    ],
    tips: [t('Unpaid fees stay in the old session as old dues. Collect them from Fee Management › Old Dues.', 'बकाया फीस पुराने सत्र में "पुराना बकाया" बनकर रहती है। इसे Fee Management › Old Dues से लें।')],
  },
  {
    id: 'tc-certificates',
    part: 'students',
    roles: ['admin', 'principal'],
    title: t('Transfer certificate (TC) and other certificates', 'ट्रांसफर सर्टिफ़िकेट (TC) और अन्य प्रमाणपत्र'),
    summary: t('Issue numbered certificates from the student record, printed with the principal\'s signature.', 'छात्र रिकॉर्ड से क्रमांकित प्रमाणपत्र जारी करें, प्रिंसिपल के हस्ताक्षर के साथ।'),
    where: 'Student Management › Transfer Certificate / Misc. Certificate',
    href: '/student-management/alumni',
    steps: [
      t('Transfer Certificate: find the student, check the dues shown, fill the date of issue and reason, then "Issue certificate" and print.', 'Transfer Certificate: छात्र खोजें, दिखाया गया बकाया जाँचें, जारी करने की तारीख और कारण भरें, फिर "Issue certificate" दबाकर प्रिंट करें।'),
      t('A TC marks the student as left. Paper TCs issued earlier can be entered in the same register.', 'TC जारी होने पर छात्र "स्कूल छोड़ चुका" माना जाता है। पहले दिए गए कागज़ी TC भी इसी रजिस्टर में दर्ज किए जा सकते हैं।'),
      t('Misc. Certificate: bonafide, character and fee certificates. Pick the student and the type, fill the purpose, then print.', 'Misc. Certificate: बोनाफ़ाइड, चरित्र और फीस प्रमाणपत्र। छात्र और प्रकार चुनें, उद्देश्य भरें, फिर प्रिंट करें।'),
    ],
    tips: [t('Upload the principal\'s signature once in Settings; it prints on every certificate.', 'प्रिंसिपल के हस्ताक्षर एक बार Settings में अपलोड करें; यह हर प्रमाणपत्र पर छपेंगे।')],
  },

  // ---- Daily classroom work ------------------------------------------------------------------------------------------
  {
    id: 'attendance',
    part: 'daily',
    roles: ['teacher', 'principal', 'admin'],
    title: t('Taking student attendance', 'छात्रों की हाज़िरी लेना'),
    summary: t('Class teachers mark attendance once a day, best on a phone in the classroom.', 'कक्षा अध्यापक दिन में एक बार हाज़िरी लगाते हैं, सबसे आसान कक्षा में फ़ोन से।'),
    where: 'Attendance › Mark Attendance',
    href: '/attendance/mark',
    steps: [
      t('Open Attendance › Mark Attendance (or tap it on "My day"). Your section opens for today.', 'Attendance › Mark Attendance खोलें (या "My day" पर टैप करें)। आपका सेक्शन आज की तारीख के साथ खुलेगा।'),
      t('Tap "Mark all present", then change the few who are absent or on leave.', '"Mark all present" दबाएँ, फिर जो अनुपस्थित या छुट्टी पर हैं उन्हें बदलें।'),
      t('Tap "Submit attendance".', '"Submit attendance" दबाएँ।'),
      t('Made a mistake? Open the same day again, change the student, and tap "Save changes".', 'गलती हो गई? वही दिन फिर खोलें, छात्र बदलें, और "Save changes" दबाएँ।'),
      t('The principal sees which classes have not marked yet on Attendance › Dashboard and on the main dashboard.', 'किन कक्षाओं की हाज़िरी बाकी है, यह प्रिंसिपल को Attendance › Dashboard और मुख्य डैशबोर्ड पर दिखता है।'),
    ],
  },
  {
    id: 'homework-syllabus',
    part: 'daily',
    roles: ['teacher'],
    title: t('Homework and syllabus progress', 'होमवर्क और सिलेबस की प्रगति'),
    summary: t('Set homework for your sections, check it student by student, and mark chapters as you finish them.', 'अपने सेक्शन के लिए होमवर्क दें, हर छात्र का जाँचें, और अध्याय पूरे होते ही चिह्नित करें।'),
    where: 'Academics › Homework; Academics › Syllabus',
    href: '/academics/homework',
    steps: [
      t('Academics › Homework: choose the section and subject, write the homework, set the due date, and attach a photo of the page if you like.', 'Academics › Homework: सेक्शन और विषय चुनें, होमवर्क लिखें, जमा करने की तारीख रखें, और चाहें तो पेज की फ़ोटो लगाएँ।'),
      t('Next day, open it and mark each student Done, Partly or Not done.', 'अगले दिन उसे खोलें और हर छात्र को Done, Partly या Not done चिह्नित करें।'),
      t('Academics › Syllabus: open your subject\'s progress and mark the chapter you taught as covered. The principal sees how far each class has reached.', 'Academics › Syllabus: अपने विषय की प्रगति खोलें और पढ़ाया गया अध्याय "covered" चिह्नित करें। प्रिंसिपल देख सकते हैं कि हर कक्षा कहाँ तक पहुँची।'),
      t('Academics › Academic Calendar shows holidays and school events.', 'Academics › Academic Calendar में छुट्टियाँ और स्कूल के कार्यक्रम दिखते हैं।'),
    ],
  },

  // ---- Examinations --------------------------------------------------------------------------------------------------
  {
    id: 'exams',
    part: 'exams',
    roles: ['principal', 'admin'],
    title: t('Setting up an exam, results and report cards', 'परीक्षा बनाना, परिणाम और रिपोर्ट कार्ड'),
    summary: t(
      'An exam moves through four stages: Draft (being planned), Open (teachers enter marks), Locked (marks final, report cards print) and Published (final result).',
      'परीक्षा चार चरणों से गुज़रती है: Draft (तैयारी), Open (शिक्षक अंक भरते हैं), Locked (अंक पक्के, रिपोर्ट कार्ड छपते हैं) और Published (अंतिम परिणाम)।',
    ),
    where: 'Examinations › Exams & Tests',
    href: '/exams/exams',
    steps: [
      t('Examinations › Exams & Tests › "Create exam": pick the class, the name (Unit Test 1, Half Yearly…), the dates and its weight in the final result.', 'Examinations › Exams & Tests › "Create exam": कक्षा, नाम (Unit Test 1, Half Yearly…), तारीखें और अंतिम परिणाम में उसका भार (weight) चुनें।'),
      t('Open the exam and set the papers: maximum theory and practical marks for each subject. Use copy to create the same exam for other classes.', 'परीक्षा खोलें और पेपर सेट करें: हर विषय के थ्योरी और प्रैक्टिकल के पूर्णांक। दूसरी कक्षाओं के लिए वही परीक्षा कॉपी करके बनाएँ।'),
      t('Examinations › Date Sheet: the date of each paper and who invigilates where. Admit Card prints admit cards for a whole section.', 'Examinations › Date Sheet: हर पेपर की तारीख और कौन कहाँ निरीक्षक है। Admit Card से पूरे सेक्शन के प्रवेश पत्र छपते हैं।'),
      t('Move the exam to Open: subject teachers can now enter marks.', 'परीक्षा को Open करें: अब विषय अध्यापक अंक भर सकते हैं।'),
      t('When every mark is in, move it to Locked: marks can no longer change, and report cards can be printed. "Reopen marks entry" opens it again if needed.', 'सभी अंक भर जाने पर Locked करें: अब अंक नहीं बदलेंगे और रिपोर्ट कार्ड छप सकते हैं। ज़रूरत हो तो "Reopen marks entry" से फिर खोलें।'),
      t('"Publish result" makes it final: it counts for promotion and the TC.', '"Publish result" से परिणाम अंतिम हो जाता है: यह प्रमोशन और TC में गिना जाता है।'),
      t('Examinations › Report Card: print report cards for a section or one student, for one exam or the final result.', 'Examinations › Report Card: एक सेक्शन या एक छात्र के रिपोर्ट कार्ड प्रिंट करें, एक परीक्षा के या अंतिम परिणाम के।'),
    ],
    tips: [t('Grades and pass marks are set once in Exams & Tests › "Grading & passing".', 'ग्रेड और पास अंक Exams & Tests › "Grading & passing" में एक बार सेट होते हैं।')],
  },
  {
    id: 'marks-entry',
    part: 'exams',
    roles: ['teacher'],
    title: t('Entering marks (for teachers)', 'अंक भरना (शिक्षकों के लिए)'),
    summary: t('Subject teachers enter marks for their own sections while the exam is Open.', 'परीक्षा Open रहने तक विषय अध्यापक अपने सेक्शनों के अंक भरते हैं।'),
    where: 'Examinations › Exams & Tests › My marks entry',
    href: '/exams/exams',
    steps: [
      t('Open Examinations › Exams & Tests › "My marks entry". Your papers that are open for marks are listed.', 'Examinations › Exams & Tests › "My marks entry" खोलें। जिन पेपरों के अंक भरने हैं, उनकी सूची दिखेगी।'),
      t('Tap "Enter marks" on a paper. Type each student\'s marks; mark a student absent instead of typing zero.', 'पेपर पर "Enter marks" दबाएँ। हर छात्र के अंक लिखें; अनुपस्थित छात्र को शून्य लिखने की बजाय absent चिह्नित करें।'),
      t('Save. You can come back and correct marks until the exam is Locked.', 'सेव करें। परीक्षा Locked होने तक आप वापस आकर अंक सुधार सकते हैं।'),
      t('Class teachers also add remarks for the report card.', 'कक्षा अध्यापक रिपोर्ट कार्ड के लिए टिप्पणी भी लिखते हैं।'),
    ],
  },

  // ---- Fees and accounts ---------------------------------------------------------------------------------------------
  {
    id: 'fee-structure',
    part: 'fees',
    roles: ['admin', 'accountant'],
    title: t('Fee structure, scholarships and discounts', 'फीस ढाँचा, छात्रवृत्ति और छूट'),
    summary: t('Set each class\'s fees once; every student\'s dues follow at once.', 'हर कक्षा की फीस एक बार सेट करें; हर छात्र का बकाया तुरंत उसी के अनुसार बन जाता है।'),
    where: 'Fee Management › Fee Structure / Discount',
    href: '/fee-management/fee-structure',
    steps: [
      t('Open Fee Management › Fee Structure. Pick a class, then add each fee (tuition, admission, exam…) with its amount and the months it is charged in.', 'Fee Management › Fee Structure खोलें। कक्षा चुनें, फिर हर फीस (ट्यूशन, एडमिशन, परीक्षा…) उसकी रकम और लगने वाले महीनों के साथ जोड़ें।'),
      t('Repeat for every class. Students\' dues update straight away.', 'हर कक्षा के लिए दोहराएँ। छात्रों का बकाया तुरंत अपडेट हो जाता है।'),
      t('Fee Management › Discount: give a scholarship or concession to a student (for example 25% of tuition from next month). It lowers their fee every month.', 'Fee Management › Discount: किसी छात्र को छात्रवृत्ति या रियायत दें (जैसे अगले महीने से ट्यूशन में 25%)। इससे हर महीने उसकी फीस कम हो जाती है।'),
      t('Late fines and counter discounts given while collecting are listed here too, with who gave them.', 'फीस लेते समय दी गई छूट और माफ़ किया गया जुर्माना भी यहाँ दिखता है, देने वाले के नाम के साथ।'),
    ],
  },
  {
    id: 'collect-fee',
    part: 'fees',
    roles: ['accountant'],
    title: t('Collecting fees and printing receipts', 'फीस लेना और रसीद छापना'),
    summary: t('Find the student, choose the months, take the payment and print the receipt.', 'छात्र खोजें, महीने चुनें, भुगतान लें और रसीद छापें।'),
    where: 'Fee Management › Collect Fee',
    href: '/fee-management/collect-fee',
    steps: [
      t('Open Fee Management › Collect Fee and search the student by name, admission number or the parent\'s mobile.', 'Fee Management › Collect Fee खोलें और छात्र को नाम, एडमिशन नंबर या माता-पिता के मोबाइल से खोजें।'),
      t('The dues till today are shown. To take advance, choose "Also pay for the months up to" and the last month.', 'आज तक का बकाया दिखता है। एडवांस लेना हो तो "Also pay for the months up to" में आखिरी महीना चुनें।'),
      t('Choose the mode: Cash, UPI, Card, Cheque (with cheque number) or NEFT. Enter "Amount received from parent". A smaller amount is saved as part paid.', 'भुगतान का तरीका चुनें: Cash, UPI, Card, Cheque (चेक नंबर के साथ) या NEFT। "Amount received from parent" भरें। कम रकम होने पर आंशिक भुगतान (part paid) दर्ज होता है।'),
      t('A discount or a waived fine needs a reason in Remarks.', 'छूट या जुर्माना माफ़ करने पर Remarks में कारण लिखें।'),
      t('Tap "Collect ₹… & print receipt". The receipt opens, ready to print or share.', '"Collect ₹… & print receipt" दबाएँ। रसीद खुलेगी, प्रिंट या शेयर करने के लिए तैयार।'),
      t('Wrong receipt? Open it in Fee Invoice/Receipt and use "Cancel receipt" with a reason. A bounced cheque: "Mark bounced"; the dues come back.', 'गलत रसीद? उसे Fee Invoice/Receipt में खोलें और कारण लिखकर "Cancel receipt" करें। चेक बाउंस हो तो "Mark bounced"; बकाया वापस जुड़ जाता है।'),
    ],
    tips: [t('Receipts are never deleted, only cancelled with a reason, so the books always match.', 'रसीदें कभी डिलीट नहीं होतीं, केवल कारण के साथ रद्द होती हैं, ताकि हिसाब हमेशा सही रहे।')],
  },
  {
    id: 'dues',
    part: 'fees',
    roles: ['accountant', 'principal'],
    title: t('Dues, due slips, reminders and fee reports', 'बकाया, बकाया पर्ची, रिमाइंडर और फीस रिपोर्ट'),
    summary: t('See who owes what, print slips, remind families, and see the collection report.', 'देखें किसका कितना बकाया है, पर्ची छापें, परिवारों को याद दिलाएँ, और संग्रह रिपोर्ट देखें।'),
    where: 'Fee Management › Due List / Due Slip / Fee Report / Old Dues',
    href: '/fee-management/due-slip',
    steps: [
      t('Due List: every student who owes fees, with a class-wise summary.', 'Due List: हर बकायादार छात्र, कक्षावार सारांश के साथ।'),
      t('Due Slip: pick a class and a minimum amount (for example more than ₹500), then print slips, two to a page, or send a reminder.', 'Due Slip: कक्षा और न्यूनतम रकम चुनें (जैसे ₹500 से अधिक), फिर पर्चियाँ प्रिंट करें (एक पेज पर दो), या रिमाइंडर भेजें।'),
      t('Before sending a reminder, preview it and check one family\'s amount.', 'रिमाइंडर भेजने से पहले उसका प्रीव्यू देखें और किसी एक परिवार की रकम जाँचें।'),
      t('Fee Report: collection by day, month, class and fee type; download the sheet for Excel.', 'Fee Report: दिन, महीने, कक्षा और फीस के प्रकार के अनुसार संग्रह; Excel के लिए शीट डाउनलोड करें।'),
      t('Old Dues: fees of an earlier session still unpaid. To collect, switch the header to that session and use Collect Fee there.', 'Old Dues: पिछले सत्र की बकाया फीस। लेने के लिए ऊपर से वह सत्र चुनें और वहाँ Collect Fee करें।'),
    ],
  },
  {
    id: 'expenses-daybook',
    part: 'fees',
    roles: ['accountant'],
    title: t('Expenses, other income and closing the day', 'खर्च, अन्य आय और दिन का हिसाब बंद करना'),
    summary: t('Enter what the school spends and receives, and match the cash drawer every evening.', 'स्कूल का खर्च और आय दर्ज करें, और हर शाम कैश गिनकर मिलाएँ।'),
    where: 'Ledger / Accounts › Expenses / Collections / Ledger Report',
    href: '/ledger-account/expenses',
    steps: [
      t('First day only: enter the opening cash and bank balance (Ledger Report › Opening balance).', 'केवल पहले दिन: शुरुआती नकद और बैंक बैलेंस दर्ज करें (Ledger Report › Opening balance)।'),
      t('Ledger / Accounts › Expenses › "Add expense": head (electricity, stationery…), amount, mode and a photo of the bill.', 'Ledger / Accounts › Expenses › "Add expense": मद (बिजली, स्टेशनरी…), रकम, तरीका और बिल की फ़ोटो।'),
      t('Donations and other money received go in as "Other income".', 'दान और अन्य प्राप्त रकम "Other income" में दर्ज करें।'),
      t('Every evening open Collections (the day book) for today and match "Cash in hand" with the cash drawer.', 'हर शाम आज की Collections (डे-बुक) खोलें और "Cash in hand" को कैश ड्रॉअर से मिलाएँ।'),
      t('Ledger Report shows fees, other income, salaries, refunds and expenses together: what came in, what went out and what is left.', 'Ledger Report में फीस, अन्य आय, वेतन, रिफ़ंड और खर्च एक साथ दिखते हैं: क्या आया, क्या गया और क्या बचा।'),
    ],
    tips: [t('Salaries and fee refunds come into the books by themselves; do not enter them again as expenses.', 'वेतन और फीस रिफ़ंड अपने आप हिसाब में आ जाते हैं; इन्हें दोबारा खर्च में न डालें।')],
  },
  {
    id: 'transport',
    part: 'fees',
    roles: ['accountant', 'admin'],
    title: t('School transport', 'स्कूल परिवहन'),
    summary: t('Vehicles, routes and stops. Putting a student on a stop sets their monthly transport fee.', 'वाहन, रूट और स्टॉप। छात्र को किसी स्टॉप पर जोड़ते ही उसकी मासिक परिवहन फीस लग जाती है।'),
    where: 'Transportation',
    href: '/transportation/transport-student',
    steps: [
      t('Transport Detail: add each bus or van with driver, attendant and paper validity. Papers expiring within 30 days are flagged.', 'Transport Detail: हर बस या वैन को ड्राइवर, सहायक और कागज़ों की वैधता के साथ जोड़ें। 30 दिन में खत्म होने वाले कागज़ चिह्नित होते हैं।'),
      t('Route Detail: add routes and their stops.', 'Route Detail: रूट और उनके स्टॉप जोड़ें।'),
      t('Fee Structure (Transportation): the monthly fee of each stop.', 'Fee Structure (Transportation): हर स्टॉप की मासिक फीस।'),
      t('Transport Student: put a student on a stop from a chosen month. Their transport fee appears in their dues.', 'Transport Student: छात्र को किसी महीने से स्टॉप पर जोड़ें। परिवहन फीस उसके बकाये में दिखने लगेगी।'),
    ],
  },

  // ---- Staff and payroll ---------------------------------------------------------------------------------------------
  {
    id: 'staff-leave',
    part: 'staff',
    roles: ['teacher', 'principal', 'admin', 'accountant', 'reception'],
    title: t('Staff attendance and leave', 'स्टाफ की हाज़िरी और छुट्टी'),
    summary: t('Every staff member applies for leave in the app; HR or the principal approves.', 'हर कर्मचारी ऐप में छुट्टी के लिए आवेदन करता है; HR या प्रिंसिपल मंज़ूरी देते हैं।'),
    where: 'Human Resources › Staff Leave / Staff Attendance',
    href: '/hr/staff-leave',
    steps: [
      t('To apply: Human Resources › Staff Leave › "Apply for leave". Choose the leave type (casual, sick, privilege or leave without pay), the dates and the reason.', 'आवेदन के लिए: Human Resources › Staff Leave › "Apply for leave"। छुट्टी का प्रकार (casual, sick, privilege या बिना वेतन), तारीखें और कारण चुनें।'),
      t('Principal or HR: open the request and "Approve leave" or "Reject leave". Then give the teacher\'s periods to a substitute (Time Table › Teachers).', 'प्रिंसिपल या HR: आवेदन खोलें और "Approve leave" या "Reject leave" करें। फिर उस शिक्षक के पीरियड किसी और को दें (Time Table › Teachers)।'),
      t('Human Resources › Staff Attendance: mark staff present, absent or half day each day. Approved leave fills in by itself.', 'Human Resources › Staff Attendance: हर दिन स्टाफ को उपस्थित, अनुपस्थित या आधा दिन चिह्नित करें। मंज़ूर छुट्टी अपने आप भर जाती है।'),
      t('Absent days, half days and leave without pay become unpaid days in payroll.', 'अनुपस्थित दिन, आधे दिन और बिना वेतन की छुट्टी पेरोल में बिना वेतन के दिन बन जाते हैं।'),
    ],
  },
  {
    id: 'payroll',
    part: 'staff',
    roles: ['accountant', 'admin'],
    title: t('Monthly salaries (payroll)', 'मासिक वेतन (पेरोल)'),
    summary: t('Create the month\'s payslips, approve them, pay, and print payslips.', 'महीने की वेतन पर्चियाँ बनाएँ, मंज़ूर करें, भुगतान करें और पर्चियाँ छापें।'),
    where: 'Human Resources › Payroll',
    href: '/hr/payroll',
    steps: [
      t('Check that each person\'s salary is set (staff profile › Salary) and that staff attendance for the month is complete.', 'जाँचें कि हर व्यक्ति का वेतन सेट है (स्टाफ प्रोफ़ाइल › Salary) और महीने की स्टाफ हाज़िरी पूरी है।'),
      t('Human Resources › Payroll: pick the month and "Create payslips". Unpaid days are deducted automatically.', 'Human Resources › Payroll: महीना चुनें और "Create payslips" दबाएँ। बिना वेतन के दिनों की कटौती अपने आप होती है।'),
      t('Check the list, select the payslips and "Approve".', 'सूची जाँचें, पर्चियाँ चुनें और "Approve" करें।'),
      t('Record the payment of approved payslips. The salary goes into the books by itself.', 'मंज़ूर पर्चियों का भुगतान दर्ज करें। वेतन अपने आप हिसाब में चला जाता है।'),
      t('"View / Print" opens the payslip to print or share.', '"View / Print" से वेतन पर्ची प्रिंट या शेयर करने के लिए खुलती है।'),
    ],
    tips: [t('Advances and security money have their own tabs in Payroll and are adjusted in the payslip.', 'एडवांस और सिक्योरिटी राशि के लिए Payroll में अलग टैब हैं, और ये वेतन पर्ची में समायोजित होते हैं।')],
  },

  // ---- Communication and help ----------------------------------------------------------------------------------------
  {
    id: 'notices',
    part: 'more',
    roles: ['principal', 'admin', 'reception'],
    title: t('Notices, SMS and WhatsApp', 'सूचनाएँ, SMS और WhatsApp'),
    summary: t('Post notices for staff, students and parents, and send them to families by SMS or WhatsApp.', 'स्टाफ, छात्रों और अभिभावकों के लिए सूचना लगाएँ, और परिवारों को SMS या WhatsApp से भेजें।'),
    where: 'Communication › Notice Board / Text SMS / WhatsApp Message',
    href: '/communication/notice-board',
    steps: [
      t('Communication › Notice Board › "New notice": write it, choose who it is for (all staff, a class, all parents…), then "Post notice".', 'Communication › Notice Board › "New notice": सूचना लिखें, किसके लिए है चुनें (सभी स्टाफ, एक कक्षा, सभी अभिभावक…), फिर "Post notice" दबाएँ।'),
      t('Staff see notices on the board and on their dashboard. You can see how many staff have read a notice.', 'स्टाफ को सूचना बोर्ड और डैशबोर्ड पर दिखती है। आप देख सकते हैं कितने स्टाफ ने सूचना पढ़ी।'),
      t('To reach families by SMS or WhatsApp, the school connects its own provider in Text SMS. Until then, messages are only logged, not sent.', 'परिवारों तक SMS या WhatsApp भेजने के लिए स्कूल Text SMS में अपना प्रोवाइडर जोड़ता है। तब तक संदेश केवल दर्ज होते हैं, भेजे नहीं जाते।'),
    ],
  },
  {
    id: 'complaints',
    part: 'more',
    roles: ['teacher', 'principal', 'reception'],
    title: t('Complaints and visitors', 'शिकायतें और आगंतुक'),
    summary: t('Record complaints about students or school matters, assign them and close them; keep a visitor register.', 'छात्रों या स्कूल से जुड़ी शिकायतें दर्ज करें, सौंपें और बंद करें; आगंतुक रजिस्टर रखें।'),
    where: 'Reception › Complaints / Visitor Control',
    href: '/reception/complaints',
    steps: [
      t('Reception › Complaints › "Add complaint": the student or matter, what happened, and how serious it is.', 'Reception › Complaints › "Add complaint": छात्र या विषय, क्या हुआ, और कितना गंभीर है।'),
      t('The principal assigns it to a teacher ("Assign to") with a follow-up date, then closes it when it is resolved.', 'प्रिंसिपल इसे किसी शिक्षक को सौंपते हैं ("Assign to") फ़ॉलो-अप तारीख के साथ, और हल होने पर बंद करते हैं।'),
      t('Reception › Visitor Control: write down each visitor, whom they meet and when they leave.', 'Reception › Visitor Control: हर आगंतुक, किससे मिले और कब गए, यह दर्ज करें।'),
    ],
  },
  {
    id: 'help',
    part: 'more',
    roles: ['admin', 'principal', 'accountant', 'teacher', 'reception'],
    title: t('Getting help from the School AI team', 'School AI टीम से मदद लेना'),
    summary: t('Raise a ticket for a problem, a question or a new requirement, and follow the reply in the app.', 'किसी समस्या, सवाल या नई ज़रूरत के लिए टिकट बनाएँ, और ऐप में ही जवाब देखें।'),
    where: 'Overview › Tickets',
    href: '/tickets',
    steps: [
      t('Open Overview › Tickets › "New ticket".', 'Overview › Tickets › "New ticket" खोलें।'),
      t('Choose the kind (bug, complaint, requirement, suggestion), the module, and how serious it is. Describe what you did and what you saw; add a screenshot if you can.', 'प्रकार (bug, complaint, requirement, suggestion), मॉड्यूल और गंभीरता चुनें। आपने क्या किया और क्या दिखा, यह लिखें; हो सके तो स्क्रीनशॉट लगाएँ।'),
      t('The reply appears in the same ticket. You can add more messages until it is resolved.', 'जवाब उसी टिकट में आता है। हल होने तक आप और संदेश जोड़ सकते हैं।'),
      t('If a screen shows "This screen ran into a problem", tap "Try again". If it keeps happening, raise a ticket and include the reference shown.', 'अगर स्क्रीन पर "This screen ran into a problem" दिखे तो "Try again" दबाएँ। बार-बार हो तो टिकट बनाएँ और दिखाया गया रेफ़रेंस लिखें।'),
    ],
  },
]

export const FAQ: { q: Text; a: Text }[] = [
  {
    q: t('Is our data safe? Can another school see it?', 'क्या हमारा डेटा सुरक्षित है? क्या दूसरा स्कूल इसे देख सकता है?'),
    a: t(
      'Each school sees only its own data. Every record carries the school it belongs to, and the server checks it on every request. Data is backed up every day.',
      'हर स्कूल केवल अपना डेटा देखता है। हर रिकॉर्ड पर उसके स्कूल की पहचान होती है, और सर्वर हर अनुरोध पर इसकी जाँच करता है। डेटा का रोज़ बैकअप होता है।',
    ),
  },
  {
    q: t('Can I use it on my phone?', 'क्या मैं इसे फ़ोन पर चला सकता हूँ?'),
    a: t('Yes. Open it in Chrome and install it from the "Install School AI" card. Teachers usually take attendance and set homework on the phone.', 'हाँ। इसे Chrome में खोलें और "Install School AI" कार्ड से इंस्टॉल करें। शिक्षक आमतौर पर हाज़िरी और होमवर्क फ़ोन से ही करते हैं।'),
  },
  {
    q: t('I cannot see a screen my colleague can see.', 'जो स्क्रीन मेरे साथी को दिखती है, वह मुझे नहीं दिखती।'),
    a: t('Screens depend on your permissions. Ask your school admin to add the permission in Access Control › Permission.', 'स्क्रीन आपकी अनुमतियों पर निर्भर हैं। अपने स्कूल एडमिन से Access Control › Permission में अनुमति जुड़वाएँ।'),
  },
  {
    q: t('What happens when the subscription ends?', 'सब्सक्रिप्शन खत्म होने पर क्या होता है?'),
    a: t('You keep working; nothing is locked. The admin sees the plan and bills in School Management › Bills & Usage. Renewals are arranged with the School AI team, who record your payment.', 'काम चलता रहता है; कुछ भी बंद नहीं होता। एडमिन School Management › Bills & Usage में प्लान और बिल देख सकते हैं। रिन्यूअल School AI टीम के साथ होता है, जो आपका भुगतान दर्ज करती है।'),
  },
  {
    q: t('A parent paid but the receipt was wrong. Can I delete it?', 'अभिभावक ने भुगतान किया पर रसीद गलत बन गई। क्या उसे डिलीट कर सकते हैं?'),
    a: t('Receipts are cancelled, not deleted: open the receipt, "Cancel receipt" with a reason, then collect again correctly.', 'रसीदें डिलीट नहीं, रद्द होती हैं: रसीद खोलें, कारण लिखकर "Cancel receipt" करें, फिर सही तरीके से दोबारा फीस लें।'),
  },
  {
    q: t('Can last year\'s records still be seen after promotion?', 'प्रमोशन के बाद क्या पिछले साल का रिकॉर्ड दिखता है?'),
    a: t('Yes. Choose the old session in the header to see its students, fees, attendance and results.', 'हाँ। ऊपर से पुराना सत्र चुनें और उसके छात्र, फीस, हाज़िरी और परिणाम देखें।'),
  },
]
