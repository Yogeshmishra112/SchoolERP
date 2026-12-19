// End-to-end smoke test against a running, seeded API.  Usage: node scripts/smoke.mjs [baseUrl]
const BASE = process.argv[2] ?? 'http://localhost:3001/api/v1';
let failures = 0;
const ok = (cond, label, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra ? `  (${extra})` : ''}`);
  if (!cond) failures++;
};

function client() {
  let token = null;
  let cookie = '';
  let sessionId = null;
  const call = async (method, path, body, extraHeaders = {}) => {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-requested-with': 'schoolerp',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { cookie } : {}),
        ...(sessionId ? { 'x-session-id': sessionId } : {}),
        ...extraHeaders,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    if (json?.accessToken) token = json.accessToken;
    return { status: res.status, body: json, headers: res.headers };
  };
  return { call, setSession: (id) => (sessionId = id), get cookie() { return cookie; }, set cookie(v) { cookie = v; }, get token() { return token; } };
}

// ---- health and security headers
const anon = client();
const health = await anon.call('GET', '/health');
ok(health.status === 200 && health.body.database === 'up', 'health');
ok(health.headers.get('x-powered-by') === null, 'no x-powered-by');
ok(!!health.headers.get('x-request-id'), 'request id header');
ok((await anon.call('GET', '/students')).status === 401, 'students without token -> 401');
const bad = await anon.call('POST', '/auth/login', { login: 'admin@greenfield.test', password: 'wrong' });
ok(bad.status === 401 && bad.body.code === 'INVALID_CREDENTIALS', 'wrong password -> 401', bad.body.code);
ok((await anon.call('POST', '/auth/login', { login: 'x', password: 'y', extra: 1 })).status === 400, 'unknown field rejected (strict schema)');

// ---- super admin
const sa = client();
const saLogin = await sa.call('POST', '/auth/login', { login: 'superadmin@schoolerp.test', password: 'SuperAdmin@123' });
ok(saLogin.status === 200 && !!saLogin.body.accessToken, 'super admin login');
ok(sa.cookie.startsWith('serp_rt='), 'refresh cookie set');
const state = await sa.call('GET', '/platform/state');
ok(state.status === 200 && state.body.schools.length === 9 && state.body.plans.length === 3, 'platform state', `${state.body.schools?.length} schools`);
const greenfield = state.body.schools.find((s) => s.name.startsWith('Greenfield'));
const sunrise = state.body.schools.find((s) => s.name.startsWith('Sunrise'));
ok(greenfield.subscription === 'expired' && greenfield.studentsUsed > 100, 'greenfield expired + usage', `${greenfield.studentsUsed} students`);
const dash = await sa.call('GET', '/platform/dashboard');
ok(dash.status === 200 && dash.body.schools === 9, 'platform dashboard');
ok((await sa.call('GET', '/students')).status === 403, 'super admin cannot open school data');
const tickets = await sa.call('GET', '/platform/tickets');
ok(tickets.status === 200 && tickets.body.length === 4, 'platform tickets');

// ---- school admin (two schools -> picks one)
const admin = client();
const login = await admin.call('POST', '/auth/login', { login: 'admin@greenfield.test', password: 'Admin@123' });
ok(login.status === 200 && login.body.schoolId === null, 'admin login (needs school pick)');
const schools = await admin.call('GET', '/auth/schools');
ok(schools.status === 200 && schools.body.length === 2, 'admin has two schools');
ok((await admin.call('GET', '/students')).status === 403, 'no school picked -> 403 SCHOOL_REQUIRED');
ok((await admin.call('GET', '/platform/state')).status === 403, 'school admin blocked from platform');
await admin.call('POST', '/auth/select-school', { schoolId: greenfield.id });
const me = await admin.call('GET', '/auth/me');
ok(me.status === 200 && me.body.school?.id === greenfield.id && me.body.sessions.length === 2, 'me after select-school', me.body.school?.subscription);

const students = await admin.call('GET', '/students?pageSize=5');
ok(students.status === 200 && students.body.total > 100 && students.body.items.length === 5, 'students list', `${students.body.total} total`);
const st = students.body.items[0];
ok(st.aadhaarMasked.startsWith('XXXX') && !('aadhaar' in st), 'aadhaar masked');
ok(typeof st.annualFee === 'number' && st.annualFee > 0, 'fee summary on student', `annual ${st.annualFee} dues ${st.dues}`);
const search = await admin.call('GET', `/students?q=${encodeURIComponent(st.firstName)}`);
ok(search.body.items.some((s) => s.id === st.id), 'student search');
const stats = await admin.call('GET', '/students/stats');
ok(stats.status === 200 && stats.body.byClass.length === 15, 'student stats');

const classes = await admin.call('GET', '/classes');
const nursery = classes.body.items.find((c) => c.name === 'Nursery');
ok(classes.status === 200 && classes.body.items.length === 15, 'classes');
const newStudent = { firstName: 'Smoke', lastName: 'Tester', dob: '2022-05-01', mobile: '9000012345', admissionDate: '2026-12-15', classId: nursery.id, section: 'A', gender: 'Male', aadhaar: `8${String(Date.now()).slice(-11)}` };
// Mid-session admission under the default 'ask' policy: the school must say when fees start.
const unanswered = await admin.call('POST', '/students', newStudent);
ok(unanswered.status === 422 && unanswered.body.details?.[0]?.path === 'feeStart', 'mid-session admission asks when fees start', unanswered.body.code);
const created = await admin.call('POST', '/students', { ...newStudent, feeStart: 'admission' });
ok(created.body.feeStartMonth === '2026-12', 'fees start from the admission month', created.body.feeStartMonth);
ok(created.status === 201 && created.body.admissionNo.startsWith('ADM/2026/'), 'admit student', created.body.admissionNo ?? JSON.stringify(created.body));
const missing = await admin.call('POST', '/students', { firstName: 'No', classId: nursery.id, section: 'A' });
ok(missing.status === 400 && missing.body.code === 'VALIDATION_FAILED', 'required fields enforced');

// Classes master: overview counts, and guards on deleting what is in use.
const overview = await admin.call('GET', '/classes/overview');
const nurseryRow = overview.body.items?.find((c) => c.id === nursery.id);
ok(overview.status === 200 && nurseryRow?.sections.find((x) => x.name === 'A')?.students > 0, 'class overview counts students', `Nursery ${nurseryRow?.students}`);
const delUsed = await admin.call('DELETE', `/classes/${nursery.id}`);
ok(delUsed.status === 422, 'class with students cannot be deleted');
const dropUsed = await admin.call('PATCH', `/classes/${nursery.id}`, { sections: nursery.sections.filter((x) => x !== 'A') });
ok(dropUsed.status === 422 && dropUsed.body.details?.[0]?.path === 'sections', 'section with students cannot be removed');
const tmp = await admin.call('POST', '/classes', { name: 'Smoke Class', stream: 'ALL', sections: ['A', 'B'] });
const dupe = await admin.call('POST', '/classes', { name: 'Smoke Class', stream: 'ALL', sections: ['A'] });
const shrunk = await admin.call('PATCH', `/classes/${tmp.body.id}`, { sections: ['A'] });
const renamedOnto = await admin.call('PATCH', `/classes/${tmp.body.id}`, { name: 'Nursery' });
const delEmpty = await admin.call('DELETE', `/classes/${tmp.body.id}`);
ok(tmp.status === 201 && dupe.status === 422 && shrunk.status === 200 && renamedOnto.status === 422 && delEmpty.status === 204, 'empty class: add, shrink, no clashing rename, delete');

const dues = await admin.call('GET', `/fees/students/${created.body.id}/dues`);
ok(dues.status === 200 && dues.body.totals.due > 0, 'dues for new student', `₹${dues.body.totals.due}`);
const firstMonths = await admin.call('GET', `/fees/students/${created.body.id}/dues?upto=2027-03`);
ok(firstMonths.body.lines.filter((l) => l.month && l.month < '2026-12' && l.label !== 'Annual Charges').length === 0, 'no recurring fee before the admission month');
const wholeSession = await admin.call('PATCH', `/students/${created.body.id}`, { feeStart: 'session' });
const allMonths = await admin.call('GET', `/fees/students/${created.body.id}/dues`);
ok(wholeSession.body.feeStartMonth === null && allMonths.body.lines.some((l) => l.month === '2026-04' && l.label.startsWith('Tuition')), 'switching to session start bills from April');
await admin.call('PATCH', `/students/${created.body.id}`, { feeStart: 'admission' });
const line = dues.body.lines[0];
const receipt = await admin.call('POST', '/fees/receipts', {
  studentId: created.body.id, paidOn: '2026-12-15', mode: 'Cash', lines: [{ structureId: line.structureId, month: line.month, paid: line.due }],
});
ok(receipt.status === 201 && receipt.body.receiptNo.startsWith('R/2627/'), 'collect fee', receipt.body.receiptNo ?? JSON.stringify(receipt.body));
const over = await admin.call('POST', '/fees/receipts', {
  studentId: created.body.id, paidOn: '2026-12-15', mode: 'Cash', lines: [{ structureId: line.structureId, month: line.month, paid: 1 }],
});
ok(over.status === 422, 'cannot pay a settled line twice', over.body.message);
const report = await admin.call('GET', '/fees/reports/collection?from=2026-12-01&to=2026-12-15');
ok(report.status === 200 && report.body.total > 0, 'collection report', `₹${report.body.total}`);
const defaulters = await admin.call('GET', '/fees/reports/defaulters');
ok(defaulters.status === 200 && defaulters.body.length > 0, 'defaulters', `${defaulters.body.length}`);
ok((await admin.call('GET', '/enquiries')).body.total === 36, 'enquiries');
// the HR block keeps one de-activated "Smoke Leave" staff member of its own
ok((await admin.call('GET', '/staff?pageSize=100')).body.items.filter((x) => !x.name.startsWith('Smoke')).length === 28, 'staff');
const d = await admin.call('GET', '/dashboard');
ok(d.status === 200 && d.body.fees.last7Days.length === 7, 'school dashboard', `today ₹${d.body.fees.today}`);
ok((await admin.call('GET', '/school/billing')).body.payments.length === 2, 'bills & usage');
const ticket = await admin.call('POST', '/support/tickets', { kind: 'Report a bug', module: 'Fees', title: 'Smoke test ticket', severity: 'Low', text: 'Created by the smoke test.' });
ok(ticket.status === 201 && ticket.body.number.startsWith('TKT-'), 'raise ticket', ticket.body.number);

// session switch: last session has no structures -> no receipts
const prev = me.body.sessions.find((s) => !s.active);
admin.setSession(prev.id);
const prevStudents = await admin.call('GET', '/students?pageSize=1');
ok(prevStudents.status === 200 && prevStudents.body.total < students.body.total, 'x-session-id switches session', `${prevStudents.body.total} last year`);
admin.setSession(null);

// student profile: photos, parent Aadhaar masking, verification reset, medical, Aadhaar check, re-enrol, ID card design
{
  const list = await admin.call('GET', '/students?pageSize=2&withFees=false');
  // Only the smoke test's own student is changed, never a seeded one.
  const sid = created.body.id;
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  ok((await admin.call('PUT', `/students/${sid}/photos/student`, { dataUrl: tinyPng })).status === 200, 'student photo saved');
  ok((await admin.call('PUT', `/students/${sid}/photos/father`, { dataUrl: tinyPng.replace('image/png', 'image/jpeg') })).status === 422, 'photo that is not really a JPG refused');
  const photo = await admin.call('GET', `/students/${sid}/photos/student`);
  ok(photo.status === 200 && photo.headers.get('content-type') === 'image/png', 'student photo served');
  ok((await admin.call('GET', `/students/${sid}/photos/mother`)).status === 404, 'missing photo is 404');
  const verified = await admin.call('PATCH', `/students/${sid}`, { verified: true });
  const edited = await admin.call('PATCH', `/students/${sid}`, { parents: { fatherAadhaar: '123412341234' }, medical: { allergies: 'Peanuts' }, address: { sameAsCurrent: true } });
  ok(verified.body.verified === true && edited.status === 200 && edited.body.verified === false, 'editing a verified profile sends it back for checking');
  ok(edited.body.parents.fatherAadhaar === 'XXXX-XXXX-1234' && edited.body.medical.allergies === 'Peanuts', 'parent Aadhaar masked, medical saved');
  ok(edited.body.photos.some((p) => p.startsWith('student:')) && Array.isArray(edited.body.subjects), 'photos and subjects on the profile');
  const kept = await admin.call('PATCH', `/students/${sid}`, { parents: { fatherAadhaar: 'XXXX-XXXX-1234', fatherOccupation: 'Farmer' } });
  ok(kept.body.parents.fatherAadhaar === 'XXXX-XXXX-1234' && kept.body.parents.fatherOccupation === 'Farmer', 'masked parent Aadhaar round-trips unchanged');
  ok((await admin.call('PATCH', `/students/${sid}`, { parents: { motherAadhaar: '123' } })).status === 422, 'bad parent Aadhaar refused');
  // A partial edit must not reset fields it did not send (Zod's partial() keeps defaults).
  await admin.call('PATCH', `/students/${sid}`, { documents: ['Aadhar Card'], house: { name: 'Tagore', color: 'Blue', role: 'Member' }, relaxation: 'EWS' });
  const partial = await admin.call('PATCH', `/students/${sid}`, { caste: 'Test' });
  ok(partial.body.documents.length === 1 && partial.body.house.name === 'Tagore' && partial.body.relaxation === 'EWS', 'partial student edit keeps other fields');
  const anyStaff = (await admin.call('GET', '/staff?pageSize=1')).body.items[0];
  const staffBefore = await admin.call('GET', `/staff/${anyStaff.id}`);
  const staffAfter = await admin.call('PATCH', `/staff/${anyStaff.id}`, { designation: staffBefore.body.designation ?? 'Teacher' });
  ok(staffAfter.status === 200 && Number(staffAfter.body.salary) === Number(staffBefore.body.salary) && staffAfter.body.employmentType === staffBefore.body.employmentType, 'partial staff edit keeps salary', `₹${staffAfter.body.salary}`);
  const hist = await admin.call('GET', `/students/${sid}/history`);
  ok(hist.status === 200 && hist.body.items.some((h) => h.action === 'photo.saved'), 'student history', `${hist.body.items.length} entries`);
  ok((await admin.call('DELETE', `/students/${sid}/photos/student`)).status === 204, 'student photo removed');
  ok((await admin.call('GET', '/students/aadhaar-check?aadhaar=12345')).status === 400, 'Aadhaar check needs 12 digits');
  const dupe = await admin.call('POST', '/students', { ...newStudent, firstName: 'Smoke Twin', admissionNo: undefined });
  ok(dupe.status === 409 && /already belongs/.test(dupe.body.message), 'same Aadhaar cannot be admitted twice');
  const found = await admin.call('GET', `/students/aadhaar-check?aadhaar=${newStudent.aadhaar}`);
  ok(found.body.matches.length === 1 && found.body.matches[0].enrolledThisSession, 'Aadhaar check finds the student');
  const none = await admin.call('GET', '/students/aadhaar-check?aadhaar=999999999999');
  ok(none.status === 200 && none.body.matches.length === 0, 'Aadhaar check: no match');
  const again = await admin.call('POST', `/students/${sid}/enrol`, { classId: list.body.items[0].classId, section: list.body.items[0].section });
  ok(again.status === 409, 'cannot enrol a student twice in one session');
  const card = await admin.call('GET', '/school/id-card');
  const savedCard = await admin.call('PUT', '/school/id-card', { ...card.body, design: 'vertical', accent: '#0f766e' });
  ok(card.status === 200 && savedCard.body.design === 'vertical', 'ID card design saved');
  ok((await admin.call('PUT', '/school/id-card', { ...card.body, accent: 'blue' })).status === 400, 'ID card colour must be a hex colour');
  await admin.call('PUT', '/school/id-card', card.body);
  ok((await admin.call('PUT', '/school/images/stamp', { dataUrl: tinyPng })).status === 400, 'unknown school image kind refused');
  // Never overwrite a school's real signature: only test upload and removal when there is none.
  if (card.body.signature) {
    ok((await admin.call('GET', '/school/images/signature')).status === 200, 'existing signature served (left as it is)');
  } else {
    ok((await admin.call('PUT', '/school/images/signature', { dataUrl: tinyPng })).status === 200, 'principal signature saved');
    const withSign = await admin.call('GET', '/school/id-card');
    ok(!!withSign.body.signature && withSign.body.design === card.body.design, 'ID card settings carry the signature version');
    ok((await admin.call('DELETE', '/school/images/signature')).status === 204, 'signature removed');
    ok((await admin.call('GET', '/school/images/signature')).status === 404, 'no signature is 404');
  }
}

// fee collection: dues till today, advance months, amount received → advance credit, credit used,
// short payment, cancel order, cheque bounce with charge, refund, advance-payment discount.
{
  const sid = created.body.id;
  const today = new Date().toISOString().slice(0, 10);
  const d0 = await admin.call('GET', `/fees/students/${sid}/dues?upto=2027-03`);
  ok(d0.status === 200 && d0.body.credit === 0 && Array.isArray(d0.body.sessionMonths) && typeof d0.body.dueTillToday === 'number', 'dues show till-today total and credit', `₹${d0.body.dueTillToday} due today`);
  const monthly = d0.body.lines.filter((l) => l.month && l.due > 0 && l.structureId !== 'transport');
  const first = monthly[0];
  const pay1 = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cash', lines: [{ structureId: first.structureId, month: first.month, paid: first.due }], received: first.due + 500 });
  ok(pay1.status === 201 && pay1.body.total === first.due + 500 && pay1.body.creditAdded === 500 && pay1.body.summary.creditAfter === 500, 'extra money kept as advance credit', pay1.body.receiptNo);
  ok((await admin.call('GET', `/fees/students/${sid}/credit`)).body.balance === 500, 'credit balance 500');
  const second = monthly[1];
  const short = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cash', lines: [{ structureId: second.structureId, month: second.month, paid: second.due }], received: 1 });
  ok(short.status === 422 && /short/.test(short.body.message), 'paying less than the months picked is refused', short.body.message);
  const fromCredit = Math.min(500, second.due);
  const pay2 = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cheque', reference: 'CHQ-1', lines: [{ structureId: second.structureId, month: second.month, paid: second.due }], received: Math.round((second.due - fromCredit) * 100) / 100, useCredit: true });
  ok(pay2.status === 201 && pay2.body.creditUsed === fromCredit && pay2.body.summary?.creditAfter === 500 - fromCredit, 'advance credit used on the next month', pay2.body.summary?.paidTill ?? pay2.body.message);
  const early = await admin.call('POST', `/fees/receipts/${pay1.body.id}/cancel`, { reason: 'smoke test' });
  ok(early.status === 422 && /Cancel that receipt first/.test(early.body.message), 'cannot cancel a receipt whose credit was used later');
  ok((await admin.call('POST', `/fees/receipts/${pay1.body.id}/bounce`, { reason: 'smoke' })).status === 422, 'only a cheque can bounce');
  const bounced = await admin.call('POST', `/fees/receipts/${pay2.body.id}/bounce`, { reason: 'Insufficient funds', charge: 300 });
  ok(bounced.status === 200 && bounced.body.status === 'Bounced', 'cheque bounced');
  const d1 = await admin.call('GET', `/fees/students/${sid}/dues?upto=2027-03`);
  const charge = d1.body.lines.find((l) => l.label === 'Cheque bounce charge');
  ok(charge?.due === 300 && d1.body.credit === 500 && d1.body.lines.find((l) => l.structureId === second.structureId && l.month === second.month).due === second.due, 'bounce: dues back, credit returned, bounce charge added');
  const payCharge = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cash', lines: [{ structureId: charge.structureId, month: null, paid: 300 }] });
  ok(payCharge.status === 201, 'bounce charge collected');
  ok((await admin.call('POST', `/fees/students/${sid}/credit/refund`, { amount: 900, mode: 'Cash', onDate: today, reason: 'smoke' })).status === 422, 'cannot refund more than the credit');
  const refund = await admin.call('POST', `/fees/students/${sid}/credit/refund`, { amount: 200, mode: 'Cash', onDate: today, reason: 'Parent asked' });
  ok(refund.status === 200 && refund.body.balance === 300, 'credit refunded', `₹${refund.body.balance} left`);
  const deposit = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'UPI', reference: 'UPI-1', lines: [], received: 1000 });
  ok(deposit.status === 201 && deposit.body.creditAdded === 1000, 'money with no months picked is kept as advance');
  ok((await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cash', lines: [{ ...{ structureId: second.structureId, month: second.month }, paid: 0, waiveFine: true }] })).status === 422, 'waiving a fine needs a reason');

  // Advance-payment discount: switch it on for the monthly fee, pay the rest of the session in one go.
  const prof = await admin.call('GET', '/school/profile');
  const types = new Set(monthly.map((l) => l.feeTypeId));
  const rule = { enabled: true, percent: 10, feeTypeIds: [...types], lastDate: null };
  ok((await admin.call('PATCH', '/school/profile', { advanceDiscount: { ...rule, percent: 0 } })).status === 400, 'advance discount needs a percentage');
  ok((await admin.call('PATCH', '/school/profile', { advanceDiscount: rule })).status === 200, 'advance discount rule saved');
  const d2 = await admin.call('GET', `/fees/students/${sid}/dues?upto=2027-03`);
  const open = d2.body.lines.filter((l) => l.due > 0 && types.has(l.feeTypeId));
  const thisMonth = d2.body.thisMonth;
  const expectOff = open.filter((l) => l.month > thisMonth).reduce((a, l) => a + Math.round((l.due - l.fine) * 10) / 100, 0);
  const lines = open.map((l) => ({ structureId: l.structureId, month: l.month, paid: l.month > thisMonth ? Math.round((l.due - Math.round((l.due - l.fine) * 10) / 100) * 100) / 100 : l.due }));
  const full = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cash', lines, useCredit: true, received: Math.max(0, lines.reduce((a, l) => a + l.paid, 0) - 1300) });
  ok(full.status === 201 && Math.abs(full.body.summary.autoDiscount - expectOff) < 0.02 && full.body.creditUsed === 1300, 'full-session advance gets the school discount', `₹${full.body.summary?.autoDiscount ?? full.body.message} off, expected ₹${expectOff}; credit used ₹${full.body.creditUsed}`);
  await admin.call('PATCH', '/school/profile', { advanceDiscount: prof.body.advanceDiscount });
}

// transport: charged only in the months used, at that month's fee; paid months stay (smoke student only)
{
  const sid = created.body.id;
  const today = new Date().toISOString().slice(0, 10);
  const dues = (await admin.call('GET', `/fees/students/${sid}/dues`)).body;
  // The smoke student joins today, so it is billed from this month: test on this month and the next three.
  const ahead = dues.sessionMonths.filter((m) => m >= dues.thisMonth);
  const before = dues.sessionMonths.filter((m) => m < dues.thisMonth).at(-1);
  if (ahead.length < 4 || !before) ok(true, 'transport checks skipped near the end of the session');
  else {
    const [m0, m1, m2] = ahead;
    const last = dues.sessionMonths.at(-1);
    const tLines = async () => (await admin.call('GET', `/fees/students/${sid}/dues?upto=${last}`)).body.lines.filter((l) => l.structureId === 'transport');
    const bus = { vehicle: 'Smoke Bus', route: 'Smoke Route', stop: 'Gate', fee: 500 };
    const on = await admin.call('PATCH', `/students/${sid}`, { transport: { ...bus, from: m1 } });
    let t = await tLines();
    ok(on.status === 200 && t.length === ahead.length - 1 && t[0].month === m1 && t.every((l) => l.amount === 500), 'transport billed only from its start month', t.map((l) => l.month).join(','));
    ok(on.body.transportPeriods?.length === 1 && on.body.transport.from === undefined, 'transport period stored, month kept off the details');
    const pay = await admin.call('POST', '/fees/receipts', { studentId: sid, paidOn: today, mode: 'Cash', lines: [{ structureId: 'transport', month: m1, paid: 500 }] });
    ok(pay.status === 201, 'first transport month paid', pay.body?.message);
    await admin.call('PATCH', `/students/${sid}`, { transport: { ...bus, fee: 600, from: ahead[3] } });
    t = await tLines();
    ok(t.filter((l) => l.amount === 500).length === 2 && t.filter((l) => l.amount === 600).length === ahead.length - 3, 'new transport fee applies only from its month', t.map((l) => `${l.month}:${l.amount}`).join(','));
    ok((await admin.call('PATCH', `/students/${sid}`, { transport: { ...bus, from: '2099-01' } })).status === 422, 'transport month outside the session refused');
    await admin.call('PATCH', `/students/${sid}`, { transport: null, transportUntil: m2 });
    t = await tLines();
    ok(t.length === 2 && t.at(-1).month === m2, 'stopping transport keeps the months used', t.map((l) => l.month).join(','));
    await admin.call('PATCH', `/students/${sid}`, { transport: null, transportUntil: m0 });
    t = await tLines();
    ok(t.length === 1 && t[0].month === m1 && t[0].due === 0 && t[0].paid === 500, 'a paid transport month stays on the ledger', JSON.stringify(t.map((l) => [l.month, l.paid, l.due])));
  }
}

// fee structure guards (every request here is refused, so nothing changes)
{
  const list = await admin.call('GET', '/fees/structures');
  ok(list.status === 200 && Array.isArray(list.body) && list.body.every((x) => Array.isArray(x.collectedMonths)), 'structures list where fees were collected');
  const paid = list.body.find((x) => x.active && x.months.length > 1 && x.collectedMonths.length);
  if (paid) {
    const { id, finalAmount, collectedMonths, collectedClassIds, ...input } = paid;
    const dup = await admin.call('POST', '/fees/structures', { ...input, name: 'Smoke duplicate', classIds: [input.classIds[0]] });
    ok(dup.status === 409, 'same fee twice in a month for a class refused', dup.body?.message);
    const drop = await admin.call('PUT', `/fees/structures/${id}`, { ...input, months: input.months.filter((m) => m !== collectedMonths[0]) });
    ok(drop.status === 422, 'month with fees collected cannot be dropped', drop.body?.message);
    ok((await admin.call('DELETE', `/fees/structures/${id}`)).status === 422, 'structure with fees collected cannot be deleted');
  } else ok(false, 'a structure with collections to test against');
}

// student management: report, bulk edit, promotion guard, certificates (only Smoke records change)
{
  const sid = created.body.id;
  const rep = await admin.call('GET', '/students/report');
  ok(rep.status === 200 && rep.body.total > 0 && rep.body.sections.length > 0 && rep.body.verified + rep.body.notVerified === rep.body.total, 'student report summary', `${rep.body.total} students`);
  const unverified = await admin.call('GET', '/students?pageSize=1&verified=false&withFees=false&withSessions=true');
  ok(unverified.status === 200 && unverified.body.total === rep.body.notVerified && Array.isArray(unverified.body.items[0]?.sessions), 'list filter by verification, with sessions');

  const bad = await admin.call('POST', '/students/bulk', { dryRun: true, rows: [{ firstName: 'Smoke', dob: '2019-13-40', mobile: '12', admissionDate: '2026-12-15', classId: nursery.id, section: 'A' }] });
  ok(bad.status === 422 && bad.body.details.some((d) => d.row === 1 && d.path === 'dob'), 'bulk admission check names the row and field', bad.body.message);
  const row = { firstName: 'Smoke', lastName: 'Bulk', dob: '2021-02-03', mobile: '9000012345', admissionDate: '2026-12-15', classId: nursery.id, section: 'A', feeStart: 'admission', aadhaar: `7${String(Date.now()).slice(-11)}` };
  const dry = await admin.call('POST', '/students/bulk', { dryRun: true, rows: [row] });
  ok(dry.status === 201 && dry.body.ok === 1 && dry.body.created === 0, 'bulk admission dry run saves nothing');
  const made = await admin.call('POST', '/students/bulk', { rows: [row] });
  ok(made.status === 201 && made.body.created === 1, 'bulk admission creates', made.body.items?.[0]?.admissionNo);
  const bulkId = made.body.items?.[0]?.id;
  ok((await admin.call('DELETE', `/students/${bulkId}`)).status === 204, 'delete a record made by mistake');
  const del = await admin.call('GET', '/students/deleted?q=Bulk&pageSize=100');
  ok(del.status === 200 && del.body.items.some((x) => x.id === bulkId), 'deleted students list');
  const restored = await admin.call('POST', `/students/${bulkId}/restore`);
  ok(restored.status === 201 && restored.body.id === bulkId, 'restore a deleted student');
  await admin.call('DELETE', `/students/${bulkId}`);

  const before = await admin.call('GET', `/students/${sid}`);
  const sectionA = (await admin.call('GET', `/students?classId=${nursery.id}&section=A&pageSize=100&withFees=false`)).body.items;
  const freeRoll = Math.max(0, ...sectionA.map((x) => x.rollNo ?? 0)) + 1;
  const upd = await admin.call('POST', '/students/bulk-update', { items: [{ id: sid, rollNo: freeRoll, house: { name: 'Smoke House', color: 'Grey', role: 'Member' } }] });
  const after = await admin.call('GET', `/students/${sid}`);
  ok(upd.status === 201 && after.body.rollNo === freeRoll && after.body.house.name === 'Smoke House' && after.body.verified === before.body.verified, 'bulk roll number and house (verification kept)');
  const mate = sectionA.find((x) => x.id !== sid && x.rollNo);
  const clash = await admin.call('POST', '/students/bulk-update', { items: [{ id: sid, rollNo: mate.rollNo }] });
  ok(clash.status === 409 && (await admin.call('GET', `/students/${sid}`)).body.rollNo === freeRoll, 'duplicate roll number refused, nothing saved', clash.body?.message);

  ok((await admin.call('POST', '/students/promote', { toSessionId: prev.id, moves: [{ studentId: sid, classId: nursery.id, section: 'A' }] })).status === 422, 'cannot promote into an earlier session');
  ok((await admin.call('GET', `/students/promotion-targets?toSessionId=${prev.id}&classId=${nursery.id}&section=A`)).status === 200, 'promotion targets lookup');

  const dues = await admin.call('GET', `/fees/students/${sid}/dues`);
  if (dues.body.dueTillToday > 0) {
    const refused = await admin.call('POST', '/certificates', { type: 'TC', studentId: sid, details: {} });
    ok(refused.status === 422 && refused.body.details?.[0]?.path === 'allowDues', 'TC refused while fees are due', refused.body.message);
  }
  const tc = await admin.call('POST', '/certificates', { type: 'TC', studentId: sid, details: { reason: 'Smoke test', leavingDate: '2026-12-16' }, allowDues: true });
  ok(tc.status === 201 && /^TC\/\d{4}\/\d{4}$/.test(tc.body.certNo) && tc.body.details.fatherName !== undefined, 'issue TC', tc.body.certNo);
  ok((await admin.call('GET', `/students/${sid}`)).body.status === 'Left', 'TC marks the student as left');
  ok((await admin.call('POST', '/certificates', { type: 'TC', studentId: sid, details: {}, allowDues: true })).status === 409, 'one TC per student');
  const cancel = await admin.call('POST', `/certificates/${tc.body.id}/cancel`, { reason: 'Smoke test' });
  ok(cancel.status === 200 && cancel.body.status === 'Cancelled' && cancel.body.reactivated && (await admin.call('GET', `/students/${sid}`)).body.status === 'Active', 'cancel TC brings the student back');
  const bc = await admin.call('POST', '/certificates', { type: 'Bonafide', studentId: sid, details: { purpose: 'smoke test' } });
  ok(bc.status === 201 && bc.body.certNo.startsWith('BC/'), 'bonafide certificate', bc.body.certNo);
  const offNo = `SMOKE-${Date.now()}`;
  ok((await admin.call('POST', '/certificates/offline', { certNo: offNo, issueDate: '2020-04-10', studentName: 'Smoke Old Pupil' })).status === 201, 'offline TC added');
  ok((await admin.call('POST', '/certificates/offline', { certNo: offNo, issueDate: '2020-04-10', studentName: 'Smoke Again' })).status === 409, 'offline TC number cannot repeat');
  const reg = await admin.call('GET', '/certificates?type=TC&q=Smoke');
  ok(reg.status === 200 && reg.body.items.length >= 2, 'certificate register');
}

// admission process: masters, counselor assignment, follow-ups, visuals
const prevSchools = await admin.call('GET', '/previous-schools');
ok(prevSchools.status === 200 && prevSchools.body.items.length >= 6 && prevSchools.body.items.some((x) => x.enquiryCount > 0), 'previous schools with enquiry counts', `${prevSchools.body.items?.length} schools`);
const ps = await admin.call('POST', '/previous-schools', { name: 'Smoke Test School', address: '1, Test Road', state: 'Uttar Pradesh', district: 'Lucknow', pin: '226001' });
ok(ps.status === 201, 'add previous school');
ok((await admin.call('POST', '/previous-schools', { name: 'smoke test school', address: 'x road', state: 'Uttar Pradesh', district: 'Lucknow' })).status === 422, 'previous school name is unique (any case)');
const counselorsRes = await admin.call('GET', '/counselors');
ok(counselorsRes.status === 200 && counselorsRes.body.items.length >= 2 && counselorsRes.body.items.some((c) => c.assigned > 0), 'counselors with assigned counts', counselorsRes.body.items?.map((c) => `${c.name} ${c.assigned}`).join(', '));
const fees = await admin.call('GET', '/admission-form-fees');
ok(fees.status === 200 && fees.body.items.length > 10, 'form fee structure', `${fees.body.items?.length} classes`);
ok((await admin.call('POST', '/admission-form-fees', { classId: fees.body.items[0].classId, amount: 100, commission: 10 })).status === 422, 'one form fee per class');
ok((await admin.call('PATCH', `/admission-form-fees/${fees.body.items[0].id}`, { classId: fees.body.items[0].classId, amount: 100, commission: 200 })).status === 400, 'commission cannot exceed form amount');
const classesRes = await admin.call('GET', '/classes');
const nurseryClass = (classesRes.body.items ?? classesRes.body).find((c) => c.name === 'Nursery');
const enq = await admin.call('POST', '/enquiries', { enquiryDate: '2026-12-16', classId: nurseryClass.id, firstName: 'Smoke', lastName: 'Child', mobile: '9000012345', previousSchoolId: ps.body.id });
ok(enq.status === 201 && !!enq.body.counselorId && enq.body.previousSchool === 'Smoke Test School', 'new enquiry gets a counselor and previous school', enq.body.counselor);
ok((await admin.call('POST', `/enquiries/${enq.body.id}/followups`, { followUpDate: '2026-12-16', note: 'Called', outcome: 'Follow Up' })).status === 400, 'follow-up needs the next date');
const fu = await admin.call('POST', `/enquiries/${enq.body.id}/followups`, { followUpDate: '2026-12-16', note: 'Called the father', outcome: 'Follow Up', nextFollowUp: '2026-12-18' });
ok(fu.status === 201 && fu.body.status === 'Follow Up' && fu.body.followUps === 1 && fu.body.history.length === 1 && fu.body.nextFollowUp === '2026-12-18', 'log a follow-up');
const closed = await admin.call('POST', `/enquiries/${enq.body.id}/followups`, { followUpDate: '2026-12-16', note: 'Chose another school', outcome: 'Closed' });
ok(closed.status === 201 && closed.body.status === 'Closed' && closed.body.nextFollowUp === null, 'close an enquiry by follow-up');
ok((await admin.call('POST', `/enquiries/${enq.body.id}/followups`, { followUpDate: '2026-12-16', note: 'again', outcome: 'Closed' })).status === 422, 'no follow-up on a closed enquiry');
ok((await admin.call('DELETE', `/previous-schools/${ps.body.id}`)).status === 422, 'previous school in use cannot be deleted');
const vis = await admin.call('GET', '/enquiries/visuals?date=2026-12-16');
ok(vis.status === 200 && vis.body.principalView.length >= 1 && vis.body.managementView.some((r) => r.what.startsWith('Follow-up')), 'admission visuals', `${vis.body.stats.enquiries} today, ${vis.body.stats.followUpsDue} due`);

// payroll: heads, month view, payslip workflow, advances
const heads = await admin.call('GET', '/payroll/heads');
const basicHead = heads.body.items?.find((h) => h.system === 'basic');
ok(heads.status === 200 && basicHead && heads.body.items.length >= 6, 'salary heads', `${heads.body.items?.length} heads`);
ok((await admin.call('DELETE', `/payroll/heads/${basicHead.id}`)).status === 422, 'system head cannot be deleted');
const nov = await admin.call('GET', '/payroll?month=2026-11');
ok(nov.status === 200 && nov.body.summary.paid > 0 && nov.body.items.length > 10, 'payroll month view', `paid ${nov.body.summary.paid}, requested ${nov.body.summary.requested}`);
const dec = await admin.call('GET', '/payroll?month=2026-12');
const due = dec.body.items.find((i) => i.status === 'Not Created' && i.hasStructure);
if (due) {
  ok(dec.body.summary.notCreated > 0, 'current month not created yet', `${dec.body.summary.notCreated} to create`);
  ok((await admin.call('POST', '/payroll/payslips', { staffId: due.staffId, month: '2027-01' })).status === 422, 'no payslip for a month not started');
  const slip = await admin.call('POST', '/payroll/payslips', { staffId: due.staffId, month: '2026-12', unpaidDays: 1 });
  ok(slip.status === 201 && slip.body.status === 'Requested' && Number(slip.body.payDays) === 30, 'create payslip with unpaid day', `${slip.body.slipNo} net ₹${slip.body.net}`);
  ok((await admin.call('POST', '/payroll/payslips', { staffId: due.staffId, month: '2026-12' })).status === 409, 'one payslip per staff per month');
  ok((await admin.call('POST', `/payroll/payslips/${slip.body.id}/pay`, { paidOn: '2026-12-15', mode: 'Cash' })).status === 422, 'cannot pay before approval');
  const appr = await admin.call('POST', '/payroll/payslips/approve', { ids: [slip.body.id] });
  ok(appr.status === 200 && appr.body.approved === 1, 'approve payslip');
  ok((await admin.call('POST', `/payroll/payslips/${slip.body.id}/pay`, { paidOn: '2026-12-15', mode: 'UPI' })).status === 400, 'UPI payout needs a reference');
  const part = await admin.call('POST', `/payroll/payslips/${slip.body.id}/pay`, { paidOn: '2026-12-15', mode: 'UPI', reference: 'SMOKE1', amount: 1000 });
  ok(part.status === 200 && part.body.status === 'Approved' && part.body.paid === 1000, 'part payment keeps it approved');
  const rest = await admin.call('POST', `/payroll/payslips/${slip.body.id}/pay`, { paidOn: '2026-12-15', mode: 'UPI', reference: 'SMOKE2' });
  ok(rest.status === 200 && rest.body.status === 'Paid' && rest.body.payments.length === 2, 'balance paid, slip Paid');
  ok((await admin.call('POST', `/payroll/payslips/${slip.body.id}/reject`, { reason: 'too late' })).status === 422, 'paid slip cannot be rejected');
} else {
  // every staff member already has this month's payslip from earlier smoke runs (payslips cannot be deleted)
  console.log('SKIP  payslip workflow: everyone already has a December payslip');
}
const openAdv = await admin.call('GET', '/payroll/advances');
const owing = new Set(openAdv.body.items.filter((x) => x.status === 'Open').map((x) => x.staffId));
const borrower = dec.body.items.find((i) => !owing.has(i.staffId));
if (borrower) {
  const adv = await admin.call('POST', '/payroll/advances', { staffId: borrower.staffId, amount: 5000, monthlyRecovery: 1000, givenOn: '2026-12-15', mode: 'Cash' });
  const adv2 = await admin.call('POST', '/payroll/advances', { staffId: borrower.staffId, amount: 500, monthlyRecovery: 100, givenOn: '2026-12-15', mode: 'Cash' });
  ok(adv.status === 201 && adv2.status === 422, 'one open advance per staff member');
} else {
  // every staff member already owes (advances cannot be deleted): check the rule without creating one
  const again = await admin.call('POST', '/payroll/advances', { staffId: [...owing][0], amount: 500, monthlyRecovery: 100, givenOn: '2026-12-15', mode: 'Cash' });
  ok(again.status === 422, 'one open advance per staff member', 'everyone already owes');
}
const txns = await admin.call('GET', '/payroll/transactions?month=2026-12&pageSize=5');
ok(txns.status === 200 && txns.body.items.some((t) => t.kind === 'Advance'), 'salary transactions list', `₹${txns.body.totalAmount} this month`);

// tenancy: Sunrise ids are invisible from Greenfield
const sr = client();
await sr.call('POST', '/auth/login', { login: 'principal@sunrise.test', password: 'Principal@123' });
const srStudent = (await sr.call('GET', '/students?pageSize=1')).body.items[0];
ok(!!srStudent, 'principal lands in Sunrise directly');
ok((await admin.call('GET', `/students/${srStudent.id}`)).status === 404, "another school's student -> 404");
ok((await sr.call('PUT', `/staff/${srStudent.id}/access`, { enabled: true, permissions: [] })).status === 403, 'principal lacks access.manage');

// permissions: teacher cannot collect fees
const teacher = client();
await teacher.call('POST', '/auth/login', { login: 'teacher@greenfield.test', password: 'Teacher@123' });
ok((await teacher.call('GET', '/students?pageSize=1')).status === 200, 'teacher can view students');
ok((await teacher.call('PUT', '/school/images/signature', { dataUrl: 'data:image/png;base64,iVBORw0KGgo=' })).status === 403, 'teacher cannot change the signature');
ok((await teacher.call('GET', '/fees/receipts')).status === 403, 'teacher cannot see fees');
ok((await teacher.call('GET', '/classes/overview')).status === 403, 'class overview needs School Management');
ok((await teacher.call('GET', '/payroll?month=2026-12')).status === 403, 'teacher cannot open payroll');
ok((await teacher.call('POST', '/previous-schools', { name: 'X School', address: 'x road', state: 'Uttar Pradesh', district: 'Lucknow' })).status === 403, 'teacher cannot edit admission masters');

// syllabus: plan, subject teacher, progress, tracker (on a throwaway Smoke subject only)
{
  const classes = (await admin.call('GET', '/classes')).body.items;
  const cls = classes.find((c) => c.name === '9th') ?? classes[0];
  const sec = cls.sections[0];
  // a run that crashed midway may have left its subject behind
  for (const old of (await admin.call('GET', '/subjects?q=Smoke%20Subject&pageSize=50')).body.items) {
    for (const classId of old.classIds) {
      for (const section of classes.find((c) => c.id === classId)?.sections ?? []) {
        const pr = await admin.call('GET', `/academics/syllabus/progress?classId=${classId}&section=${section}&subjectId=${old.id}`);
        for (const c of pr.body?.chapters ?? []) if (c.status !== 'NotStarted') await admin.call('PUT', '/academics/syllabus/progress', { chapterId: c.id, section, status: 'NotStarted' });
        await admin.call('PUT', '/academics/subject-teachers', { classId, section, items: [{ subjectId: old.id, staffId: null }] });
      }
      await admin.call('PUT', '/academics/syllabus', { classId, subjectId: old.id, chapters: [] });
    }
    await admin.call('DELETE', `/subjects/${old.id}`);
  }
  const subj = await admin.call('POST', '/subjects', { name: `Smoke Subject ${Date.now()}`, classIds: [cls.id] });
  ok(subj.status === 201, 'smoke subject created');
  const sid = subj.body.id;
  const anil = (await admin.call('GET', '/staff?q=Anil&pageSize=20')).body.items.find((x) => x.name === 'Anil Verma');
  const thisYear = '2026';
  const plan = await admin.call('PUT', '/academics/syllabus', {
    classId: cls.id, subjectId: sid,
    chapters: [
      { unitNo: 1, unitName: 'Smoke Unit', name: 'Smoke Chapter 1', topics: ['a', 'b'], periods: 5, targetMonth: `${thisYear}-05` },
      { unitNo: 1, unitName: 'Smoke Unit', name: 'Smoke Chapter 2', topics: [], periods: null, targetMonth: `${thisYear}-06` },
      { unitNo: 2, unitName: 'Smoke Unit 2', name: 'Smoke Chapter 3', topics: [], periods: null, targetMonth: null },
    ],
  });
  ok(plan.status === 200 && plan.body.length === 3, 'syllabus saved', `${plan.body.length} chapters`);
  ok((await admin.call('PUT', '/academics/syllabus', { classId: cls.id, subjectId: sid, chapters: [{ unitNo: 1, unitName: 'U', name: 'X', topics: [], periods: null, targetMonth: '2030-01' }] })).status === 422, 'target month outside the session refused');
  const [c1, c2, c3] = plan.body;
  ok((await teacher.call('PUT', '/academics/syllabus', { classId: cls.id, subjectId: sid, chapters: [] })).status === 403, 'teacher cannot change the syllabus plan');
  ok((await teacher.call('PUT', '/academics/syllabus/progress', { chapterId: c1.id, section: sec, status: 'Completed' })).status === 403, 'teacher not assigned cannot update progress');
  const st = await admin.call('PUT', '/academics/subject-teachers', { classId: cls.id, section: sec, items: [{ subjectId: sid, staffId: anil.id }] });
  ok(st.status === 200 && st.body.find((r) => r.subjectId === sid)?.staffName, 'subject teacher assigned');
  const done = await teacher.call('PUT', '/academics/syllabus/progress', { chapterId: c1.id, section: sec, status: 'Completed' });
  ok(done.status === 200 && done.body.chapters[0].status === 'Completed', 'assigned teacher marks a chapter completed');
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  ok((await teacher.call('PUT', '/academics/syllabus/progress', { chapterId: c2.id, section: sec, status: 'Completed', completedOn: tomorrow })).status === 422, 'completion date in the future refused');
  ok((await teacher.call('PUT', '/academics/syllabus/progress', { chapterId: c2.id, section: sec, status: 'InProgress' })).status === 200, 'chapter in progress');
  const mineT = await teacher.call('GET', '/academics/syllabus/tracker');
  const row = mineT.body.rows?.find((r) => r.subjectId === sid);
  ok(mineT.status === 200 && row && row.completed === 1 && row.inProgress === 1 && row.total === 3 && row.expected === 2 && row.behind === 1, 'teacher tracker shows own subject with plan vs done', JSON.stringify(row && { c: row.completed, e: row.expected, b: row.behind }));
  const dropStarted = await admin.call('PUT', '/academics/syllabus', { classId: cls.id, subjectId: sid, chapters: [c2, c3].map(({ sectionsStarted, position, ...c }) => c) });
  ok(dropStarted.status === 422, 'removing a chapter that was taught is refused', dropStarted.body?.message);
  ok((await admin.call('DELETE', `/subjects/${sid}`)).status === 422, 'subject with a syllabus cannot be deleted');
  // clean up: undo progress, unassign, empty the plan, delete the subject
  for (const c of [c1, c2]) await admin.call('PUT', '/academics/syllabus/progress', { chapterId: c.id, section: sec, status: 'NotStarted' });
  await admin.call('PUT', '/academics/subject-teachers', { classId: cls.id, section: sec, items: [{ subjectId: sid, staffId: null }] });
  ok((await admin.call('PUT', '/academics/syllabus', { classId: cls.id, subjectId: sid, chapters: [] })).status === 200, 'syllabus emptied once progress is undone');
  ok((await admin.call('DELETE', `/subjects/${sid}`)).status === 204, 'smoke subject deleted');
}

// exams: setup, marks by the subject teacher, lock/publish, results, final result, report card (a Smoke Exam only)
{
  const classes = (await admin.call('GET', '/classes')).body.items;
  const cls = classes.find((c) => c.name === '10th') ?? classes.at(-1);
  const sec = cls.sections[0];
  // undo a Smoke Exam left by a crashed run: unpublish, clear marks, back to draft, delete
  const unwind = async (id) => {
    let d = (await admin.call('GET', `/exams/${id}`)).body;
    if (d.status === 'Published') d = (await admin.call('PATCH', `/exams/${id}/status`, { status: 'Locked' })).body;
    if (d.status === 'Locked') d = (await admin.call('PATCH', `/exams/${id}/status`, { status: 'Open' })).body;
    if (d.status === 'Open') {
      for (const p of d.subjects) for (const x of p.sections) {
        const sh = (await admin.call('GET', `/exams/${id}/marks?section=${x.section}&subjectId=${p.subjectId}`)).body;
        await admin.call('PUT', `/exams/${id}/marks`, { section: x.section, subjectId: p.subjectId, rows: sh.rows.map((r) => ({ studentId: r.studentId, theory: null, practical: null, absent: false })) });
      }
      await admin.call('PATCH', `/exams/${id}/status`, { status: 'Draft' });
    }
    return admin.call('DELETE', `/exams/${id}`);
  };
  for (const old of (await admin.call('GET', `/exams?classId=${cls.id}`)).body.filter((e) => e.name.startsWith('Smoke Exam'))) await unwind(old.id);

  const settings = await admin.call('GET', '/exams/settings');
  ok(settings.status === 200 && settings.body.passPercent >= 0 && settings.body.grades.length > 0, 'exam rules readable', `pass ${settings.body.passPercent}%`);
  const subs = (await admin.call('GET', '/subjects?pageSize=100')).body.items.filter((x) => !x.classIds.length || x.classIds.includes(cls.id)).slice(0, 2);
  const [s1, s2] = subs;
  const name = `Smoke Exam ${Date.now()}`;
  const body = { name, kind: 'Annual', classId: cls.id, sections: [sec], weight: 100, note: null, startDate: null, subjects: [{ subjectId: s1.id, maxTheory: 80, maxPractical: 20 }, { subjectId: s2.id, maxTheory: 100 }] };
  ok((await teacher.call('POST', '/exams', body)).status === 403, 'teacher cannot create an exam');
  const ex = await admin.call('POST', '/exams', body);
  ok(ex.status === 201 && ex.body.status === 'Draft' && ex.body.subjects.length === 2, 'exam created as draft');
  const eid = ex.body.id;
  ok((await admin.call('POST', '/exams', body)).status === 409, 'same exam name in a class refused');

  // Anil Verma (the teacher login) takes subject 1 in this section for the test; the old assignment is put back after
  const anil = (await admin.call('GET', '/staff?q=Anil&pageSize=20')).body.items.find((x) => x.name === 'Anil Verma');
  const before = (await admin.call('GET', `/academics/subject-teachers?classId=${cls.id}&section=${sec}`)).body.find((r) => r.subjectId === s1.id)?.staffId ?? null;
  await admin.call('PUT', '/academics/subject-teachers', { classId: cls.id, section: sec, items: [{ subjectId: s1.id, staffId: anil.id }] });

  const sheet = (await teacher.call('GET', `/exams/${eid}/marks?section=${sec}&subjectId=${s1.id}`)).body;
  const kids = sheet.rows.filter((r) => r.status !== 'Left');
  ok(kids.length >= 3, 'marks sheet lists the section', `${kids.length} students`);
  ok((await teacher.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s1.id, rows: [{ studentId: kids[0].studentId, theory: 50, practical: 10 }] })).status === 422, 'marks refused while the exam is a draft');
  ok((await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Published' })).status === 422, 'draft cannot jump to published');
  ok((await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Open' })).body.status === 'Open', 'marks entry opened');
  const mine = (await teacher.call('GET', '/exams/my-papers')).body;
  ok(mine.some((x) => x.examId === eid && x.subjectId === s1.id), 'teacher sees the paper in My marks entry');
  ok((await teacher.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s1.id, rows: [{ studentId: kids[0].studentId, theory: 81, practical: 10 }] })).status === 422, 'marks above the maximum refused');
  ok((await teacher.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s2.id, rows: [{ studentId: kids[0].studentId, theory: 50 }] })).status === 403, 'teacher cannot enter another subject');
  // student 0 fails subject 1 (15/100), student 1 is absent in subject 2, everyone else passes
  const m1 = kids.map((k, i) => ({ studentId: k.studentId, theory: i === 0 ? 10 : 60, practical: i === 0 ? 5 : 15 }));
  const saved = await teacher.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s1.id, rows: m1.slice(0, -1) });
  ok(saved.status === 200 && saved.body.saved === kids.length - 1, 'subject teacher saves marks', `${saved.body.saved} saved`);
  const m2 = kids.map((k, i) => (i === 1 ? { studentId: k.studentId, theory: null, absent: true } : { studentId: k.studentId, theory: 70 + (i % 5) }));
  ok((await admin.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s2.id, rows: m2 })).status === 200, 'admin enters the other subject');
  ok((await admin.call('PUT', `/exams/${eid}`, { ...body, subjects: [{ subjectId: s1.id, maxTheory: 50, maxPractical: 20 }, body.subjects[1]] })).status === 422, 'maximum below entered marks refused');
  const pend = (await admin.call('GET', `/exams/results?classId=${cls.id}&section=${sec}&examId=${eid}`)).body;
  ok(pend.summary.pending === 1, 'a missing mark keeps that student pending', JSON.stringify(pend.summary));
  ok((await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Locked' })).body.status === 'Locked', 'marks locked');
  ok((await teacher.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s1.id, rows: m1.slice(-1) })).status === 422, 'locked marks cannot change');
  const pub1 = await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Published' });
  ok(pub1.status === 422, 'publish refused while marks are missing', pub1.body?.message);
  await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Open' });
  await teacher.call('PUT', `/exams/${eid}/marks`, { section: sec, subjectId: s1.id, rows: m1.slice(-1) });
  await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Locked' });
  ok((await admin.call('PATCH', `/exams/${eid}/status`, { status: 'Published' })).body.status === 'Published', 'result published');
  const res = (await admin.call('GET', `/exams/results?classId=${cls.id}&section=${sec}&examId=${eid}`)).body;
  const r0 = res.rows.find((r) => r.studentId === kids[0].studentId);
  const r1 = res.rows.find((r) => r.studentId === kids[1].studentId);
  ok(r0.result === 'Compartment' && r0.failed.length === 1 && r1.result === 'Compartment' && r1.cells.includes('AB'), 'failed paper and absent give compartment', `${r0.percent}% / ${r1.percent}%`);
  ok(res.summary.pass === kids.length - 2 && res.summary.pending === 0, 'everyone else passes', JSON.stringify(res.summary));
  ok(res.rows.some((r) => r.rank === 1), 'ranks given');
  // Other weighted exams of the class (e.g. the demo Annual still being planned) keep the final result Pending until they are final too.
  const others = (await admin.call('GET', `/exams?classId=${cls.id}`)).body.filter((e) => e.id !== eid && Number(e.weight) > 0);
  const finalPending = others.some((e) => e.status !== 'Published');
  const cardPending = others.some((e) => e.status !== 'Published' && e.status !== 'Locked');
  const fin = (await admin.call('GET', `/exams/final-results?classId=${cls.id}`)).body.find((r) => r.studentId === kids[2].studentId);
  ok(fin?.result === (finalPending ? 'Pending' : 'Pass'), finalPending ? 'final result waits for the class\'s other exams' : 'final result from the published exam', JSON.stringify(fin));
  const card = await admin.call('GET', `/exams/report-card/${kids[0].studentId}`);
  ok(card.status === 200 && card.body.exams.some((e) => e.id === eid) && card.body.final?.result === (cardPending ? 'Pending' : 'Compartment'), 'report card with the exam and final result');
  ok((await admin.call('PUT', `/exams/${eid}/remarks?section=${sec}`, { items: [{ studentId: kids[2].studentId, remark: 'Smoke remark' }] })).status === 422, 'remarks locked once published');
  ok((await admin.call('DELETE', `/exams/${eid}`)).status === 422, 'exam with marks cannot be deleted');

  // clean up: everything this block made goes away, and the subject teacher is put back
  const gone = await unwind(eid);
  ok(gone.status === 204, 'smoke exam unwound and deleted');
  await admin.call('PUT', '/academics/subject-teachers', { classId: cls.id, section: sec, items: [{ subjectId: s1.id, staffId: before }] });
}


// timetable: conflicts, a teacher's day, substitutes; date sheet, invigilation, admit cards (Smoke Room, Smoke Exam DS and two empty sections only, all put back)
{
  // undo what a crashed run left
  const sweepRooms = async () => {
    for (const r of (await admin.call('GET', '/timetable/rooms')).body.filter((x) => x.name.startsWith('Smoke Room'))) await admin.call('DELETE', `/timetable/rooms/${r.id}`);
  };
  const ov = (await admin.call('GET', '/timetable/overview')).body;
  ok(Array.isArray(ov.sections) && ov.teaching > 0, 'timetable overview', `${ov.sections.length} sections, ${ov.teaching} periods a week each`);
  const empty = ov.sections.filter((s) => s.filled === 0);
  const [x, y] = [empty[0], empty.find((s) => s !== empty[0] && s.classId !== empty[0].classId) ?? empty[1]];
  const bell = (await admin.call('GET', '/timetable/bell')).body;
  const day = bell.days[0];
  const [p1, p2] = bell.now.filter((p) => !p.isBreak).map((p) => p.no);
  const subjectOf = async (classId) => (await admin.call('GET', `/subjects?pageSize=100`)).body.items.find((s) => !s.classIds.length || s.classIds.includes(classId));
  const sx = await subjectOf(x.classId);
  const sy = await subjectOf(y.classId);
  const staff = (await admin.call('GET', '/staff?pageSize=100&active=true')).body.items;
  const busy = new Set(ov.teachers.map((t) => t.staffId));
  const [t1, t2] = staff.filter((s) => !busy.has(s.id));
  const clear = async () => {
    await admin.call('PUT', '/timetable/class', { classId: x.classId, section: x.section, slots: [] });
    await admin.call('PUT', '/timetable/class', { classId: y.classId, section: y.section, slots: [] });
  };
  await sweepRooms();
  const room = await admin.call('POST', '/timetable/rooms', { name: `Smoke Room ${Date.now() % 100000}`, capacity: 30, note: null });
  ok(room.status === 201, 'room added');
  ok((await admin.call('POST', '/timetable/rooms', { name: room.body.name.toLowerCase(), capacity: 10 })).status === 409, 'same room name refused');
  ok((await teacher.call('POST', '/timetable/rooms', { name: 'Smoke Room T', capacity: 1 })).status === 403, 'teacher cannot add a room');

  const gx = await admin.call('PUT', '/timetable/class', { classId: x.classId, section: x.section, slots: [{ day, period: p1, subjectId: sx.id, staffId: t1.id, roomId: room.body.id }] });
  ok(gx.status === 200 && gx.body.slots.length === 1, 'section timetable saved', `${x.classLabel} ${x.section}`);
  const clashT = await admin.call('PUT', '/timetable/class', { classId: y.classId, section: y.section, slots: [{ day, period: p1, subjectId: sy.id, staffId: t1.id, roomId: null }] });
  ok(clashT.status === 422 && clashT.body.details?.[0]?.kind === 'teacher', 'teacher double-booked refused', clashT.body.message);
  const clashR = await admin.call('PUT', '/timetable/class', { classId: y.classId, section: y.section, slots: [{ day, period: p1, subjectId: sy.id, staffId: t2.id, roomId: room.body.id }] });
  ok(clashR.status === 422 && clashR.body.details?.some((d) => d.kind === 'room'), 'busy room refused');
  const brk = bell.now.find((p) => p.isBreak);
  if (brk) ok((await admin.call('PUT', '/timetable/class', { classId: y.classId, section: y.section, slots: [{ day, period: brk.no, subjectId: sy.id, staffId: null, roomId: null }] })).status === 422, 'no lesson in a break');
  const gy = await admin.call('PUT', '/timetable/class', { classId: y.classId, section: y.section, slots: [{ day, period: p2, subjectId: sy.id, staffId: t2.id, roomId: null }] });
  ok(gy.status === 200, 'another teacher in another period is fine');
  ok((await admin.call('DELETE', `/timetable/rooms/${room.body.id}`)).status === 422, 'room in use cannot be deleted');

  // a school date in the session that falls on `day`
  let date = new Date();
  while ((date.getDay() || 7) !== day) date.setDate(date.getDate() + 1);
  const iso = date.toLocaleDateString('en-CA');
  const tv = await admin.call('GET', `/timetable/teacher?staffId=${t1.id}&date=${iso}`);
  ok(tv.status === 200 && tv.body.today.find((p) => p.no === p1)?.own?.section === x.section && tv.body.free.length > 0, "teacher's day shows the period and free periods");
  ok((await teacher.call('GET', `/timetable/teacher?staffId=${t1.id}&date=${iso}`)).status === 403, "teacher cannot open someone else's timetable");
  const plan = await admin.call('GET', `/timetable/substitutions/plan?date=${iso}&absentStaffId=${t1.id}`);
  const cand = plan.body.periods?.[0]?.candidates ?? [];
  ok(plan.status === 200 && cand.some((c) => c.staffId === t2.id) && !cand.some((c) => c.staffId === t1.id), 'free teacher suggested as substitute');
  const item = { classId: x.classId, section: x.section, period: p1, note: null };
  const subOk = await admin.call('PUT', '/timetable/substitutions', { date: iso, absentStaffId: t1.id, items: [{ ...item, staffId: t2.id }] });
  ok(subOk.status === 200 && subOk.body.periods[0].substituteId === t2.id, 'substitute saved');
  const tv2 = await admin.call('GET', `/timetable/teacher?staffId=${t2.id}&date=${iso}`);
  ok(tv2.body.today.find((p) => p.no === p1)?.substitution?.for, "the substitute's day shows the extra period");
  const self = await admin.call('PUT', '/timetable/substitutions', { date: iso, absentStaffId: t1.id, items: [{ ...item, staffId: t1.id }] });
  ok(self.status === 422, 'cannot substitute for yourself');
  await admin.call('PUT', '/timetable/substitutions', { date: iso, absentStaffId: t1.id, items: [] });
  ok(!(await admin.call('GET', `/timetable/substitutions?date=${iso}`)).body.some((a) => a.absentStaffId === t1.id), 'absence cleared');

  // date sheet on a throwaway draft exam
  const classes = (await admin.call('GET', '/classes')).body.items;
  const cls = classes.find((c) => c.id === x.classId);
  for (const old of (await admin.call('GET', `/exams?classId=${cls.id}`)).body.filter((e) => e.name.startsWith('Smoke Exam DS'))) await admin.call('DELETE', `/exams/${old.id}`);
  const subs = (await admin.call('GET', '/subjects?pageSize=100')).body.items.filter((s) => !s.classIds.length || s.classIds.includes(cls.id)).slice(0, 3);
  const exName = `Smoke Exam DS ${Date.now() % 100000}`;
  const ex = await admin.call('POST', '/exams', { name: exName, kind: 'Unit Test', classId: cls.id, sections: [x.section], weight: 0, subjects: subs.map((s) => ({ subjectId: s.id, maxTheory: 25 })) });
  ok(ex.status === 201, 'draft exam for the date sheet');
  const twice = await admin.call('PUT', `/exams/${ex.body.id}`, { name: exName, kind: 'Unit Test', classId: cls.id, sections: [x.section], weight: 0, subjects: subs.map((s) => ({ subjectId: s.id, maxTheory: 25, examDate: iso })) });
  ok(twice.status === 422, 'two papers on one day refused');
  const gen = { examIds: [ex.body.id], from: iso, gapDays: 1, offDays: [7], holidays: [], startTime: '09:00', endTime: '10:30' };
  const prev = await admin.call('POST', '/exam-plan/date-sheet/generate', { ...gen, dryRun: true });
  ok(prev.status === 200 && prev.body.preview && prev.body.dates.length === subs.length && new Set(prev.body.dates).size === subs.length && !prev.body.dates.some((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0), 'date sheet preview: one paper a day, no Sunday', prev.body.dates?.join(' '));
  ok(!(await admin.call('GET', `/exams/${ex.body.id}`)).body.subjects.some((p) => p.examDate), 'preview saved no dates');
  ok((await admin.call('POST', '/exam-plan/date-sheet/generate', { ...gen, to: iso, dryRun: true })).status === 422, 'papers that do not fit by the last date refused');
  const real = await admin.call('POST', '/exam-plan/date-sheet/generate', { ...gen, dryRun: false });
  const det = (await admin.call('GET', `/exams/${ex.body.id}`)).body;
  ok(real.status === 200 && det.subjects.every((p) => p.examDate && p.startTime === '09:00') && det.startDate === prev.body.dates[0], 'date sheet set on the exam');
  const sheet = await admin.call('GET', `/exam-plan/date-sheet?name=${encodeURIComponent(exName)}`);
  ok(sheet.status === 200 && sheet.body.dates.length === subs.length, 'date sheet view');
  const auto = await admin.call('POST', '/exam-plan/duties/auto', { name: exName, roomIds: [room.body.id], perRoom: 1, dryRun: false });
  const duties = (await admin.call('GET', `/exam-plan/duties?name=${encodeURIComponent(exName)}`)).body;
  ok(auto.status === 200 && duties.sittings.every((s) => s.duties.length === 1), 'invigilators assigned to every sitting', `${duties.teachers.length} teachers`);
  const ownSubject = await admin.call('GET', `/academics/subject-teachers?classId=${cls.id}&section=${x.section}`);
  const teachesIt = new Map(ownSubject.body.filter((r) => r.staffId).map((r) => [r.subjectId, r.staffId]));
  // nobody sits in a room while a subject they teach (to this section) is being written
  const ownPaper = (date, staffId) => det.subjects.some((p) => p.examDate === date && teachesIt.get(p.subjectId) === staffId);
  ok(duties.sittings.every((s) => s.duties.every((d) => !ownPaper(s.date, d.staffId))), 'nobody invigilates their own subject');
  const admit = await admin.call('GET', `/exam-plan/admit-cards/${ex.body.id}?section=${x.section}`);
  ok(admit.status === 200 && admit.body.papers.every((p) => p.examDate) && admit.body.undated.length === 0, 'admit cards carry the dates', `${admit.body.students?.length} students`);
  ok((await teacher.call('POST', '/exam-plan/date-sheet/generate', { ...gen, dryRun: true })).status === 403, 'teacher cannot make the date sheet');

  // put everything back
  for (const s of duties.sittings) await admin.call('PUT', '/exam-plan/duties', { date: s.date, startTime: s.startTime, items: [] });
  ok((await admin.call('DELETE', `/exams/${ex.body.id}`)).status === 204, 'smoke date-sheet exam deleted');
  await clear();
  ok((await admin.call('DELETE', `/timetable/rooms/${room.body.id}`)).status === 204, 'smoke room removed, sections cleared');
}
// staff HR: register, leave with balances, payroll unpaid days, substitutes, joining requests
// (one de-activated "Smoke Leave" staff member of its own; leave on future dates, cancelled after; marks cleared)
{
  const today = new Date().toLocaleDateString('en-CA');
  const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  let monday = addDays(today, 7);
  while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) monday = addDays(monday, 1);
  const thursday = addDays(monday, 3);

  // the smoke staff member: made once, re-activated for the run, de-activated after
  let smoke = (await admin.call('GET', '/staff?q=Smoke&pageSize=20')).body.items.find((x) => x.name === 'Smoke Leave');
  if (!smoke) {
    const pin = { line: null, city: 'Lucknow', state: 'Uttar Pradesh', pin: '226001' };
    const made = await admin.call('POST', '/staff', {
      firstName: 'Smoke', lastName: 'Leave', email: 'smoke.leave@example.test', mobile: '9000054321', joiningDate: '2026-04-01',
      primaryRole: 'Teacher', designation: 'Smoke', address: { current: pin, sameAddress: true, permanent: pin },
    });
    smoke = made.body;
  }
  await admin.call('PATCH', `/staff/${smoke.id}`, { active: true, leaveBalance: { cl: 2, sl: 1, pl: 0 } });
  // undo what a crashed run left: open leave cancelled, today's mark cleared
  for (const l of (await admin.call('GET', `/hr/leave?staffId=${smoke.id}`)).body.items) if (l.canCancel) await admin.call('POST', `/hr/leave/${l.id}/cancel`);
  await admin.call('PUT', '/hr/attendance', { date: today, rows: [{ staffId: smoke.id, status: null }] });

  // register
  const reg = await admin.call('GET', `/hr/attendance?date=${today}`);
  ok(reg.status === 200 && reg.body.rows.some((r) => r.staffId === smoke.id), 'staff register for today', `${reg.body.counts?.total} staff`);
  ok((await teacher.call('GET', `/hr/attendance?date=${today}`)).status === 403, 'teacher cannot open the staff register');
  ok((await admin.call('PUT', '/hr/attendance', { date: addDays(today, 1), rows: [{ staffId: smoke.id, status: 'P' }] })).status === 422, 'no staff attendance for a future date');
  ok((await admin.call('PUT', '/hr/attendance', { date: today, rows: [{ staffId: smoke.id, status: 'P', inTime: '10:00', outTime: '09:00' }] })).status === 400, 'out time before in time refused');
  const marked = await admin.call('PUT', '/hr/attendance', { date: today, rows: [{ staffId: smoke.id, status: 'A', note: 'Smoke' }] });
  ok(marked.status === 200 && marked.body.rows.find((r) => r.staffId === smoke.id)?.status === 'A', 'staff marked absent');
  const month = today.slice(0, 7);
  const sheet = await admin.call('GET', `/hr/attendance/monthly?month=${month}&staffId=${smoke.id}`);
  ok(sheet.status === 200 && sheet.body.rows[0]?.totals.unpaid >= 1, 'monthly sheet counts the absence as unpaid', `${sheet.body.rows[0]?.totals.unpaid} unpaid`);
  const pay = await admin.call('GET', `/payroll?month=${month}`);
  ok(pay.body.items.find((i) => i.staffId === smoke.id)?.unpaidSuggested >= 1, 'payroll suggests the unpaid day');
  const away = await admin.call('GET', `/timetable/away?date=${today}`);
  ok(away.status === 200 && away.body.some((a) => a.staffId === smoke.id && a.why === 'Absent'), 'substitutes see who is away');

  // leave
  ok((await teacher.call('POST', '/hr/leave', { staffId: smoke.id, type: 'CL', fromDate: monday, toDate: monday, reason: 'Smoke' })).status === 403, "teacher cannot apply for someone else's leave");
  const tooMuch = await admin.call('POST', '/hr/leave', { staffId: smoke.id, type: 'CL', fromDate: monday, toDate: thursday, reason: 'Smoke run' });
  ok(tooMuch.status === 422, 'leave beyond the balance refused', tooMuch.body.message);
  const sunday = addDays(monday, -1);
  ok((await admin.call('POST', '/hr/leave', { staffId: smoke.id, type: 'CL', fromDate: sunday, toDate: sunday, reason: 'Smoke run' })).status === 422, 'leave on an off day only is refused');
  const cl = await admin.call('POST', '/hr/leave', { staffId: smoke.id, type: 'CL', fromDate: sunday, toDate: monday, reason: 'Smoke run' });
  ok(cl.status === 201 && cl.body.status === 'Pending' && cl.body.days === 1, 'leave applied; Sunday not counted', `${cl.body.days} day`);
  ok((await admin.call('POST', '/hr/leave', { staffId: smoke.id, type: 'LWP', fromDate: monday, toDate: thursday, reason: 'Smoke run' })).status === 409, 'overlapping leave refused');
  const half = await admin.call('POST', '/hr/leave', { staffId: smoke.id, type: 'SL', fromDate: thursday, toDate: thursday, halfDay: 'Second', reason: 'Smoke run' });
  ok(half.status === 201 && half.body.days === 0.5, 'half-day leave is half a day');
  ok((await teacher.call('POST', `/hr/leave/${cl.body.id}/approve`, {})).status === 403, 'teacher cannot approve leave');
  const appr = await admin.call('POST', `/hr/leave/${cl.body.id}/approve`, { note: 'Smoke ok' });
  ok(appr.status === 200 && appr.body.status === 'Approved', 'leave approved');
  ok((await admin.call('POST', `/hr/leave/${cl.body.id}/approve`, {})).status === 422, 'cannot decide a leave twice');
  const bal = (await admin.call('GET', `/hr/leave/balance/${smoke.id}`)).body.balances;
  ok(bal.find((b) => b.type === 'CL')?.left === 1 && bal.find((b) => b.type === 'SL')?.pending === 0.5, 'balance after approval', `CL left ${bal.find((b) => b.type === 'CL')?.left}`);
  const onLeave = await admin.call('GET', `/hr/attendance?date=${monday}`);
  ok(onLeave.body.rows.find((r) => r.staffId === smoke.id)?.leave?.type === 'CL' && onLeave.body.counts.leave >= 1, 'register shows the approved leave');
  ok((await admin.call('GET', `/timetable/away?date=${monday}`)).body.some((a) => a.staffId === smoke.id && a.fullDay), 'approved leave reaches Substitutes');
  const rej = await admin.call('POST', `/hr/leave/${half.body.id}/reject`, { note: 'Smoke no' });
  ok(rej.status === 200 && rej.body.status === 'Rejected', 'leave rejected');
  const mine = await teacher.call('GET', '/hr/leave');
  const meT = await teacher.call('GET', '/hr/me');
  ok(mine.status === 200 && mine.body.items.every((l) => l.staffId === meT.body.staffId) && !!meT.body.staffId, 'teacher sees only their own leave');
  const can = await admin.call('POST', `/hr/leave/${cl.body.id}/cancel`);
  ok(can.status === 200 && can.body.status === 'Cancelled', 'approved future leave cancelled');

  // joining requests
  const jr = await admin.call('POST', '/hr/joining', { firstName: 'Smoke', lastName: 'Joiner', mobile: '9000067890', primaryRole: 'Teacher', designation: 'PRT', salaryOffered: 18000, note: 'Smoke run' });
  ok(jr.status === 201 && jr.body.status === 'Pending' && /^JR-\d{4}$/.test(jr.body.requestNo), 'joining request added', jr.body.requestNo);
  ok((await teacher.call('GET', '/hr/joining')).status === 403, 'teacher cannot see joining requests');
  const edited = await admin.call('PUT', `/hr/joining/${jr.body.id}`, { firstName: 'Smoke', lastName: 'Joiner', mobile: '9000067890', primaryRole: 'Teacher', designation: 'TGT', salaryOffered: 20000, note: 'Smoke run' });
  ok(edited.status === 200 && edited.body.designation === 'TGT' && edited.body.salaryOffered === 20000, 'joining request edited');
  const linked = (await admin.call('GET', '/hr/joining?status=Approved')).body.items.some((r) => r.staff?.id === smoke.id);
  const approve = await admin.call('POST', `/hr/joining/${jr.body.id}/approve`, { staffId: smoke.id });
  if (linked) ok(approve.status === 409, 'a staff member links to one joining request only');
  else ok(approve.status === 200 && approve.body.status === 'Approved' && approve.body.staff?.id === smoke.id, 'joining request approved and linked');
  const done = (await admin.call('GET', `/hr/joining/${jr.body.id}`)).body;
  if (done.status === 'Pending') ok((await admin.call('POST', `/hr/joining/${jr.body.id}/reject`, { note: 'Smoke run' })).body.status === 'Rejected', 'joining request rejected');
  else ok((await admin.call('POST', `/hr/joining/${jr.body.id}/reject`, { note: 'x' })).status === 422, 'a decided request cannot be rejected');

  // put back
  await admin.call('PUT', '/hr/attendance', { date: today, rows: [{ staffId: smoke.id, status: null }] });
  ok(!(await admin.call('GET', `/hr/attendance?date=${today}`)).body.rows.find((r) => r.staffId === smoke.id)?.status, 'smoke mark cleared');
  await admin.call('PATCH', `/staff/${smoke.id}`, { active: false });
}

// communication: notices with attachments, SMS/WhatsApp through a local test gateway, homework with checking, complaints
// (Smoke-titled notices and homework, deleted after; complaints only on this run's Smoke Tester; the gateway is put back to "none")
{
  const { createServer } = await import('node:http');
  const { createHmac } = await import('node:crypto');
  const today = new Date().toLocaleDateString('en-CA');
  const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const pdf = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n% smoke\n').toString('base64')}`;

  // notices
  ok((await admin.call('POST', '/attachments', { name: 'smoke.exe', dataUrl: `data:application/pdf;base64,${Buffer.from('MZ smoke').toString('base64')}` })).status === 422, 'a file that is not PDF/PNG/JPG is refused');
  const att = await admin.call('POST', '/attachments', { name: 'Smoke circular.pdf', dataUrl: pdf });
  ok(att.status === 201 && att.body.mime === 'application/pdf', 'attachment uploaded');
  ok((await admin.call('POST', '/notices', { title: 'Smoke Bad', body: 'x', category: 'General', audience: 'all', publishOn: today, expiresOn: addDays(today, -1) })).status === 400, 'notice expiring before it is published refused');
  const notice = await admin.call('POST', '/notices', { title: 'Smoke Notice', body: 'Smoke run notice', category: 'Event', audience: 'all', publishOn: today, expiresOn: addDays(today, 3), attachmentIds: [att.body.id] });
  ok(notice.status === 201 && notice.body.status === 'Live' && notice.body.attachments.length === 1, 'notice posted with an attachment');
  const later = await admin.call('POST', '/notices', { title: 'Smoke Later', body: 'Scheduled', category: 'General', audience: 'staff', publishOn: addDays(today, 2) });
  ok(later.body.status === 'Scheduled', 'notice with a later date is scheduled');
  ok((await admin.call('POST', '/notices', { title: 'Smoke Reuse', body: 'x', category: 'General', audience: 'all', publishOn: today, attachmentIds: [att.body.id] })).status === 422, 'a file on one notice cannot be reused on another');
  const board = await teacher.call('GET', '/notices');
  ok(board.status === 200 && board.body.items.some((n) => n.id === notice.body.id && !n.read) && !board.body.items.some((n) => n.id === later.body.id), 'teacher board shows live notices, not scheduled ones');
  ok((await teacher.call('GET', `/notices/${later.body.id}`)).status === 200, 'someone who may post can open a scheduled notice');
  ok((await teacher.call('GET', '/notices?view=all')).status === 200, 'a teacher who may post sees all notices');
  await teacher.call('GET', `/notices/${notice.body.id}`);
  const afterRead = (await admin.call('GET', '/notices?view=all')).body.items.find((n) => n.id === notice.body.id);
  ok(afterRead.reads >= 1 && (await teacher.call('GET', '/notices')).body.items.find((n) => n.id === notice.body.id)?.read === true, 'opening a notice marks it read', `${afterRead.reads} of ${afterRead.readers}`);
  const file = await fetch(`${BASE}/attachments/${att.body.id}`, { headers: { authorization: `Bearer ${teacher.token}`, cookie: teacher.cookie, 'x-requested-with': 'schoolerp' } });
  ok(file.status === 200 && file.headers.get('content-type') === 'application/pdf', 'attachment downloads as a PDF');
  ok((await teacher.call('PUT', `/notices/${notice.body.id}`, { title: 'Hacked', body: 'x', category: 'General', audience: 'all', publishOn: today })).status === 403, "teacher cannot edit the admin's notice");
  const tNotice = await teacher.call('POST', '/notices', { title: 'Smoke Teacher Notice', body: 'From a teacher', category: 'General', audience: 'staff', publishOn: today });
  ok(tNotice.status === 201 && tNotice.body.canEdit, 'teacher posts a notice of their own');

  // messaging: preview, a send with no gateway, then a local signed gateway with a failure and a retry
  const settings = await admin.call('GET', '/messaging/settings');
  ok(settings.status === 200 && !('webhookSecret' in settings.body), 'gateway settings never return the secret');
  ok((await teacher.call('GET', '/messaging/settings')).status === 403, 'teacher cannot see the gateway');
  ok((await teacher.call('POST', '/messages/preview', { channel: 'SMS', audience: { type: 'staff' }, body: 'x' })).status === 403, 'teacher cannot send SMS');
  const prev = await admin.call('POST', '/messages/preview', { channel: 'SMS', audience: { type: 'students', classes: [{ classId: nursery.id, section: 'A' }] }, body: 'Dear {father}, {name} of {class}' });
  ok(prev.status === 200 && prev.body.total > 0 && prev.body.sample[0].body.includes('Nursery'), 'preview personalises messages for a section', `${prev.body.total} people`);
  const selected = { type: 'selected', studentIds: [created.body.id] };
  const one = await admin.call('POST', '/messages/preview', { channel: 'SMS', audience: selected, body: 'Smoke {name}' });
  if (one.body.total !== 1) console.log('SKIP messaging sends: the Smoke Tester is no longer active');
  else if (settings.body.provider !== 'none') console.log('SKIP gateway test: this school has its own gateway set up');
  else {
    const noGw = await admin.call('POST', '/messages', { channel: 'SMS', audience: selected, body: 'Smoke {name} no gateway' });
    ok(noGw.status === 201 && noGw.body.notSent === 1 && noGw.body.messages[0].body === 'Smoke Smoke Tester no gateway', 'with no gateway a send is kept as not sent');
    ok((await admin.call('PUT', '/messaging/settings', { provider: 'webhook', webhookUrl: 'http://example.com/hook', smsEnabled: true, whatsappEnabled: true })).status === 422, 'a plain http gateway URL is refused');
    const secret = 'smoke-secret-0123456789';
    const got = [];
    let failNext = true;
    const server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const sig = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
        got.push({ ok: req.headers['x-signature'] === sig, body: JSON.parse(raw) });
        if (failNext) {
          failNext = false;
          res.writeHead(503).end();
        } else res.writeHead(200).end('{}');
      });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    try {
      const url = `http://127.0.0.1:${server.address().port}/hook`;
      const saved = await admin.call('PUT', '/messaging/settings', { provider: 'webhook', webhookUrl: url, webhookSecret: secret, smsSender: 'SMOKES', smsEnabled: true, whatsappEnabled: true });
      ok(saved.status === 200 && saved.body.hasSecret && !('webhookSecret' in saved.body), 'gateway saved; secret kept back');
      const sent = await admin.call('POST', '/messages', { channel: 'WhatsApp', audience: selected, body: 'Smoke {name} via gateway' });
      ok(sent.status === 201 && sent.body.failed === 1, 'a gateway error is recorded as failed', sent.body.messages?.[0]?.error);
      const retried = await admin.call('POST', `/messages/${sent.body.id}/retry`);
      ok(retried.status === 200 && retried.body.sent === 1 && retried.body.failed === 0, 'retry sends the failed message');
      ok(got.length === 2 && got.every((g) => g.ok) && got[1].body.to === '+919000012345' && got[1].body.channel === 'WhatsApp', 'gateway gets signed JSON with the number in +91 form');
      ok((await admin.call('POST', `/messages/${sent.body.id}/retry`)).status === 422, 'nothing left to retry');
      const test = await admin.call('POST', '/messaging/test', { channel: 'SMS', mobile: '9000012345' });
      ok(test.status === 200 && test.body.status === 'Sent' && got.at(-1).body.sender === 'SMOKES', 'test message goes through with the sender ID');
      const history = await admin.call('GET', '/messages?channel=WhatsApp');
      ok(history.status === 200 && history.body.some((b) => b.id === sent.body.id && b.sent === 1), 'send history lists the send');
    } finally {
      const back = await admin.call('PUT', '/messaging/settings', { provider: 'none', webhookUrl: null, webhookSecret: null, smsSender: settings.body.smsSender, smsEnabled: settings.body.smsEnabled, whatsappEnabled: settings.body.whatsappEnabled });
      ok(back.status === 200 && back.body.provider === 'none' && !back.body.hasSecret, 'gateway put back to none');
      server.close();
    }
  }
  ok((await admin.call('POST', '/messages', { channel: 'SMS', audience: { type: 'absent', date: '2020-01-01' }, body: 'x' })).status === 422, 'nobody to send to is refused');

  // homework: set by the subject teacher, refused elsewhere, checked student by student
  const myRows = (await teacher.call('GET', '/academics/syllabus/tracker')).body.rows ?? [];
  const mine = myRows[0];
  const classesAll = (await admin.call('GET', '/classes')).body.items;
  const notMine = classesAll.flatMap((c) => c.sections.map((s) => ({ classId: c.id, section: s }))).find((x) => !myRows.some((r) => r.classId === x.classId && r.section === x.section));
  const anySubject = (await admin.call('GET', '/subjects?pageSize=100')).body.items.find((s) => !s.classIds.length || s.classIds.includes(notMine.classId));
  ok((await teacher.call('POST', '/homework', { classId: notMine.classId, section: notMine.section, subjectId: anySubject.id, title: 'Smoke HW', assignedOn: today, dueOn: today })).status === 403, 'teacher cannot set homework for a section they do not teach');
  if (!mine) console.log('SKIP homework by the teacher: no subject assigned to them');
  else {
    ok((await teacher.call('POST', '/homework', { classId: mine.classId, section: mine.section, subjectId: mine.subjectId, title: 'Smoke HW', assignedOn: today, dueOn: addDays(today, -1) })).status === 400, 'due before it is set refused');
    const before = (await teacher.call('GET', '/hr/me')).body.homeworkToCheck;
    const hw = await teacher.call('POST', '/homework', { classId: mine.classId, section: mine.section, subjectId: mine.subjectId, title: 'Smoke HW', details: 'Smoke run', assignedOn: today, dueOn: today });
    ok(hw.status === 201 && hw.body.canEdit && hw.body.toCheck, 'subject teacher sets homework');
    ok((await teacher.call('GET', '/hr/me')).body.homeworkToCheck === before + 1, 'My day counts homework to check');
    const sum = await admin.call('GET', `/homework/summary?date=${today}`);
    ok(sum.body.rows.find((r) => r.classId === mine.classId && r.section === mine.section)?.created >= 1, 'day summary shows the section has homework');
    const sheet = await teacher.call('GET', `/homework/${hw.body.id}/checks`);
    const [s1, s2] = sheet.body.students;
    if (s1 && s2) {
      const saved = await teacher.call('PUT', `/homework/${hw.body.id}/checks`, { rows: [{ studentId: s1.studentId, status: 'Done' }, { studentId: s2.studentId, status: 'Not done', remark: 'Smoke' }] });
      ok(saved.status === 200 && saved.body.homework.done === 1 && saved.body.homework.notDone === 1, 'homework checked student by student');
      ok((await teacher.call('PUT', `/homework/${hw.body.id}/checks`, { rows: [{ studentId: created.body.id, status: 'Done' }] })).status === 422 || mine.classId === nursery.id, 'a student from another section is refused');
      ok((await teacher.call('GET', '/hr/me')).body.homeworkToCheck === before, 'checked homework leaves My day');
      await teacher.call('PUT', `/homework/${hw.body.id}/checks`, { rows: [s1, s2].map((s) => ({ studentId: s.studentId, status: null })) });
    }
    ok((await teacher.call('POST', `/homework/${hw.body.id}/notify`, { channel: 'SMS' })).status === 403, 'teacher without SMS rights cannot send homework to families');
    const future = await teacher.call('POST', '/homework', { classId: mine.classId, section: mine.section, subjectId: mine.subjectId, title: 'Smoke HW later', assignedOn: addDays(today, 1), dueOn: addDays(today, 2) });
    ok((await teacher.call('PUT', `/homework/${future.body.id}/checks`, { rows: [] })).status === 422, 'homework not yet set cannot be checked');
    for (const id of [hw.body.id, future.body.id]) await teacher.call('DELETE', `/homework/${id}`);
    ok(!(await teacher.call('GET', `/homework?from=${today}&to=${addDays(today, 1)}`)).body.items.some((h) => h.title.startsWith('Smoke')), 'smoke homework deleted');
  }

  // complaints on this run's Smoke Tester
  const anil = (await admin.call('GET', '/staff?q=Anil&pageSize=20')).body.items.find((x) => x.name === 'Anil Verma');
  ok((await teacher.call('POST', '/complaints', { studentId: created.body.id, category: 'Discipline', source: 'Teacher', severity: 'Low', incidentDate: addDays(today, 1), title: 'Smoke', description: 'x' })).status === 422, 'complaint about a future incident refused');
  ok((await teacher.call('POST', '/complaints', { studentId: created.body.id, category: 'Discipline', source: 'Teacher', severity: 'Low', incidentDate: today, title: 'Smoke', description: 'x', assignedToStaffId: anil.id })).status === 403, 'a teacher cannot assign a complaint');
  const raised = await teacher.call('POST', '/complaints', { studentId: created.body.id, category: 'Uniform', source: 'Teacher', severity: 'Low', incidentDate: today, title: 'Smoke complaint', description: 'Smoke run' });
  ok(raised.status === 201 && /^CMP-\d{4}$/.test(raised.body.complaintNo) && raised.body.status === 'Open', 'teacher raises a complaint', raised.body.complaintNo);
  const secret = await admin.call('POST', '/complaints', { studentId: created.body.id, category: 'Bullying', source: 'Parent', severity: 'High', incidentDate: today, title: 'Smoke confidential', description: 'Smoke run', confidential: true });
  ok(secret.status === 201, 'office raises a confidential complaint');
  const tList = await teacher.call('GET', `/complaints?studentId=${created.body.id}`);
  ok(tList.body.items.some((c) => c.id === raised.body.id) && !tList.body.items.some((c) => c.id === secret.body.id), 'teacher does not see a confidential complaint');
  ok((await teacher.call('GET', `/complaints/${secret.body.id}`)).status === 404, 'teacher cannot open a confidential complaint');
  ok((await teacher.call('POST', `/complaints/${raised.body.id}/action`, { action: 'resolve', note: 'x' })).status === 403, 'a teacher it is not given to cannot resolve it');
  const assigned = await admin.call('POST', `/complaints/${secret.body.id}/action`, { action: 'assign', assignedToStaffId: anil.id, dueOn: addDays(today, 2) });
  ok(assigned.status === 200 && assigned.body.assignedTo === 'Anil Verma', 'office assigns the complaint');
  ok((await teacher.call('GET', `/complaints/${secret.body.id}`)).status === 200 && (await teacher.call('GET', '/hr/me')).body.complaintsAssigned >= 1, 'the assignee sees it, and My day counts it');
  ok((await teacher.call('POST', `/complaints/${secret.body.id}/action`, { action: 'resolve' })).status === 400, 'resolving needs a note');
  ok((await teacher.call('POST', `/complaints/${secret.body.id}/action`, { action: 'start' })).body.status === 'In Progress', 'assignee takes it up');
  ok((await teacher.call('POST', `/complaints/${secret.body.id}/action`, { action: 'resolve', note: 'Spoke to both; Smoke run' })).body.status === 'Resolved', 'assignee resolves it');
  ok((await teacher.call('POST', `/complaints/${secret.body.id}/action`, { action: 'close' })).status === 403, 'only the office closes');
  const closed = await admin.call('POST', `/complaints/${secret.body.id}/action`, { action: 'close' });
  ok(closed.body.status === 'Closed' && closed.body.notes.length >= 5, 'office closes it; history kept', `${closed.body.notes.length} notes`);
  ok((await admin.call('PUT', `/complaints/${secret.body.id}`, { studentId: created.body.id, category: 'Bullying', source: 'Parent', severity: 'High', incidentDate: today, title: 'x', description: 'x' })).status === 422, 'a closed complaint cannot be edited');
  ok((await admin.call('POST', `/complaints/${raised.body.id}/action`, { action: 'close', note: 'Smoke run' })).body.status === 'Closed', 'smoke complaint closed');

  // put back
  for (const id of [notice.body.id, later.body.id]) await admin.call('DELETE', `/notices/${id}`);
  ok((await admin.call('DELETE', `/notices/${tNotice.body.id}`)).status === 204, "admin can delete a teacher's notice");
  ok(!(await admin.call('GET', '/notices?view=all')).body.items.some((n) => n.title.startsWith('Smoke')), 'smoke notices deleted');
}

// accounts: concessions, due slips, fee report, discounts, reminders, expenses and the day book; transport: vehicles, routes, riders
// (concessions and transport only on this run's Smoke Tester; a Smoke vehicle and route, removed after; Smoke expense entries are
// cancelled after, since entries are never deleted; the opening balance is saved back unchanged)
{
  const sid = created.body.id;
  const today = new Date().toLocaleDateString('en-CA');
  const dues = (await admin.call('GET', `/fees/students/${sid}/dues`)).body;
  const month = dues.thisMonth;
  const last = dues.sessionMonths.at(-1);
  const lines = async () => (await admin.call('GET', `/fees/students/${sid}/dues?upto=${last}`)).body.lines;

  // concessions: a scholarship lowers the unpaid months of one fee from its month on
  // (run after the smoke student is put on a stop: its other fees are already paid ahead, so the transport fee is the unpaid one)
  const concessionChecks = async (target) => {
    const same = (ls) => ls.filter((l) => l.feeTypeId === target.feeTypeId && l.month >= target.month);
    const c = { studentId: sid, feeTypeId: target.feeTypeId, kind: 'Percent', value: 50, fromMonth: target.month, untilMonth: null, reason: 'Smoke scholarship', approvedByName: 'Smoke Principal' };
    ok((await admin.call('POST', '/fees/concessions', { ...c, value: 150 })).status === 400, 'a concession over 100% is refused');
    ok((await teacher.call('POST', '/fees/concessions', c)).status === 403, 'teacher cannot give a concession');
    const add = await admin.call('POST', '/fees/concessions', c);
    ok(add.status === 201 && add.body.saving > 0, 'concession added with its saving for the session', add.body?.message ?? String(add.body?.saving));
    const after = await lines();
    const hit = after.find((l) => l.structureId === target.structureId && l.month === target.month);
    ok(hit && hit.amount === Math.round(target.amount * 50) / 100 && hit.concession === target.amount - hit.amount, 'the month is charged half', JSON.stringify(hit));
    ok(same(after).every((l) => (l.concession ?? 0) > 0 || l.paid > 0), 'every later unpaid month of that fee is lowered');
    ok((await admin.call('POST', '/fees/concessions', { ...c, value: 10 })).status === 422, 'an overlapping concession on the same fee is refused');
    const list = await admin.call('GET', `/fees/concessions?studentId=${sid}`);
    ok(list.status === 200 && list.body.length === 1 && list.body[0].reason === 'Smoke scholarship', 'concession listed for the student');
    ok((await admin.call('POST', `/fees/concessions/${add.body.id}/end`, { untilMonth: null })).status === 204, 'concession removed');
    const back = (await lines()).find((l) => l.structureId === target.structureId && l.month === target.month);
    ok(back && back.amount === target.amount, 'removing it charges the full fee again');
  }

  // due slips, reports and reminders
  const slips = await admin.call('GET', `/fees/due-slips?studentIds=${sid}&minDue=0`);
  ok(slips.status === 200 && slips.body.slips.length <= 1 && slips.body.upto === month, 'due slip for one student', `${slips.body?.count}`);
  if (slips.body?.slips?.[0]) {
    const s = slips.body.slips[0];
    ok(Math.abs(s.total - s.lines.reduce((a, l) => a + l.due, 0)) < 0.01 && s.payable === Math.max(0, Math.round((s.total - s.credit) * 100) / 100), 'slip total, advance and amount to pay add up');
  }
  ok((await admin.call('GET', '/fees/due-slips?studentIds=nope')).status === 400, 'bad student list on due slips refused');
  const from = dues.sessionMonths[0] + '-01';
  const rep = await admin.call('GET', `/fees/reports/summary?from=${from}&to=${today}`);
  ok(rep.status === 200 && rep.body.byClass.length > 0, 'fee report with class-wise position');
  ok(rep.status === 200 && Math.abs(rep.body.byClass.reduce((a, c) => a + c.dues, 0) - rep.body.session.dues) < 1, 'class dues add up to the session dues');
  ok((await admin.call('GET', `/fees/reports/summary?from=${today}&to=${from}`)).status === 400, 'report with From after To refused');
  ok((await teacher.call('GET', `/fees/reports/summary?from=${from}&to=${today}`)).status === 403, 'teacher cannot open the fee report');
  const disc = await admin.call('GET', `/fees/reports/discounts?from=${from}&to=${today}`);
  ok(disc.status === 200 && typeof disc.body.totals.advance === 'number', 'discount report');
  const remind = { channel: 'SMS', classIds: [], minDue: 1, studentIds: [sid], body: 'Smoke reminder {name}: {due} for {months}' };
  const pre = await admin.call('POST', '/fees/reminders/preview', remind);
  ok(pre.status === 200 && pre.body.students <= 1 && (pre.body.total === 0 || /Rs [\d,]+/.test(pre.body.sample[0].body)), 'reminder preview carries the family’s own amount', pre.body?.sample?.[0]?.body);
  ok((await teacher.call('POST', '/fees/reminders/preview', remind)).status === 403, 'teacher cannot send fee reminders');

  // heads and entries
  const heads = await admin.call('POST', '/accounts/heads/defaults', {});
  const electricity = heads.body.find?.((h) => h.kind === 'Expense' && h.name === 'Electricity');
  const donation = heads.body.find?.((h) => h.kind === 'Income' && h.name === 'Donation');
  ok(heads.status === 200 && electricity && donation, 'common heads added');
  ok((await admin.call('POST', '/accounts/heads/defaults', {})).body.length === heads.body.length, 'adding common heads again adds nothing');
  ok((await admin.call('POST', '/accounts/heads', { kind: 'Expense', name: 'Electricity' })).status === 409, 'duplicate head refused');
  const entry = { kind: 'Expense', date: today, headId: electricity.id, amount: 123.45, mode: 'Cash', party: 'Smoke Vendor', reference: 'SMK-1', note: 'Smoke expense' };
  ok((await admin.call('POST', '/accounts/entries', { ...entry, headId: donation.id })).status === 422, 'expense on an income head refused');
  ok((await admin.call('POST', '/accounts/entries', { ...entry, date: '2099-01-01' })).status === 422, 'entry outside the session refused');
  ok((await teacher.call('POST', '/accounts/entries', entry)).status === 403, 'teacher cannot enter expenses');
  const dayBefore = (await admin.call('GET', `/accounts/day-book?date=${today}`)).body;
  const bill = await admin.call('POST', '/attachments', { name: 'Smoke bill.pdf', dataUrl: `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n% smoke bill\n').toString('base64')}` });
  const exp = await admin.call('POST', '/accounts/entries', { ...entry, attachmentIds: [bill.body.id] });
  ok(exp.status === 201 && /^EXP-\d+/.test(exp.body.entryNo) && exp.body.attachments.length === 1, 'expense voucher saved with its bill', exp.body?.entryNo ?? exp.body?.message);
  ok((await teacher.call('GET', `/attachments/${bill.body.id}`)).status === 404, 'a bill is hidden from staff without accounts access');
  ok((await admin.call('GET', `/attachments/${bill.body.id}`)).status === 200, 'accounts staff can open the bill');
  const inc = await admin.call('POST', '/accounts/entries', { ...entry, kind: 'Income', headId: donation.id, amount: 50, mode: 'UPI', note: 'Smoke income' });
  ok(inc.status === 201 && /^INC-\d+/.test(inc.body.entryNo), 'other income saved');
  const dayAfter = (await admin.call('GET', `/accounts/day-book?date=${today}`)).body;
  ok(Math.abs(dayAfter.paid.cash - dayBefore.paid.cash - 123.45) < 0.01 && Math.abs(dayAfter.received.bank - dayBefore.received.bank - 50) < 0.01, 'day book counts the expense as cash out and the income as bank in');
  ok(Math.abs(dayAfter.closing.cash - (dayAfter.opening.cash + dayAfter.received.cash - dayAfter.paid.cash)) < 0.01, 'day book closing = opening + in − out');
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const next = (await admin.call('GET', `/accounts/day-book?date=${tomorrow}`)).body;
  ok(next && Math.abs(next.opening.cash - dayAfter.closing.cash) < 0.01, 'the next day opens with this day’s closing cash');
  const led = await admin.call('GET', `/accounts/ledger?from=${from}&to=${today}`);
  ok(led.status === 200 && led.body.expense.some((x) => x.head === 'Electricity') && led.body.income.some((x) => x.head === 'Fee collection'), 'ledger shows fees and expense heads');
  ok(led.status === 200 && Math.abs(led.body.net - (led.body.inflow - led.body.outflow)) < 0.01, 'ledger net = in − out');
  ok((await teacher.call('GET', `/accounts/ledger?from=${from}&to=${today}`)).status === 403, 'teacher cannot open the ledger');
  for (const e of [exp, inc]) ok((await admin.call('POST', `/accounts/entries/${e.body.id}/cancel`, { reason: 'Smoke run' })).body?.status === 'Cancelled', `smoke ${e.body.kind.toLowerCase()} cancelled`);
  ok((await admin.call('POST', `/accounts/entries/${exp.body.id}/cancel`, { reason: 'again' })).status === 422, 'a cancelled entry cannot be cancelled again');
  const dayEnd = (await admin.call('GET', `/accounts/day-book?date=${today}`)).body;
  ok(Math.abs(dayEnd.paid.cash - dayBefore.paid.cash) < 0.01, 'cancelled entries leave the day book');
  const open = (await admin.call('GET', '/accounts/opening')).body;
  ok((await teacher.call('PUT', '/accounts/opening', { cash: 0, bank: 0 })).status === 403, 'teacher cannot set the opening balance');
  if (open.set) ok((await admin.call('PUT', '/accounts/opening', { cash: open.cash, bank: open.bank })).status === 200, 'opening balance saved back unchanged');

  // transport: vehicle, route with stops, putting the smoke student on a stop, a fee change applied, removal guards
  const veh = await admin.call('POST', '/transport/vehicles', { regNo: 'smoke 0001', type: 'Van', capacity: 12, driverName: 'Smoke Driver', driverMobile: '9000012399', insuranceUntil: today });
  ok(veh.status === 201 && veh.body.regNo === 'SMOKE 0001' && veh.body.alert === 'Due soon', 'vehicle added; insurance ending soon is flagged');
  ok((await admin.call('POST', '/transport/vehicles', { regNo: 'SMOKE 0001', type: 'Van', capacity: 12 })).status === 409, 'the same registration twice is refused');
  ok((await teacher.call('POST', '/transport/vehicles', { regNo: 'SMOKE 0002', type: 'Van', capacity: 12 })).status === 403, 'teacher cannot add vehicles');
  const stops = [{ name: 'Smoke Gate', pickup: '07:10', drop: '14:20', fee: 700 }, { name: 'Smoke Market', pickup: '07:20', drop: '14:10', fee: 900 }];
  ok((await admin.call('POST', '/transport/routes', { name: 'Smoke Line', vehicleId: veh.body.id, stops: [stops[0], stops[0]] })).status === 400, 'two stops with the same name refused');
  const route = await admin.call('POST', '/transport/routes', { name: 'Smoke Line', vehicleId: veh.body.id, stops });
  ok(route.status === 201 && route.body.stops.length === 2 && route.body.vehicle.regNo === 'SMOKE 0001', 'route with stops and a vehicle saved');
  const [gate, market] = route.body.stops;
  const put = await admin.call('POST', '/transport/assign', { studentIds: [sid], routeId: route.body.id, stopId: gate.id, from: month });
  ok(put.status === 200 && put.body.assigned === 1, 'smoke student put on a stop', put.body?.message);
  let rider = (await admin.call('GET', `/transport/riders?routeId=${route.body.id}`)).body.find((r) => r.studentId === sid);
  ok(rider && rider.fee === 700 && rider.stop === 'Smoke Gate' && rider.pickup === '07:10', 'rider listed on the route with the stop fee and times');
  const tline = (await lines()).find((l) => l.structureId === 'transport' && l.month === month);
  ok(tline && tline.amount === 700, 'the stop fee is charged this month');
  if (tline && tline.paid === 0) await concessionChecks(tline);
  else ok(false, 'concession checks need an unpaid transport month');
  ok((await admin.call('PUT', `/transport/routes/${route.body.id}`, { name: 'Smoke Line', vehicleId: veh.body.id, stops: [{ id: market.id, name: market.name, pickup: market.pickup, drop: market.drop, fee: market.fee }] })).status === 422, 'a stop with riders cannot be removed');
  const renamed = await admin.call('PUT', `/transport/routes/${route.body.id}`, { name: 'Smoke Line 2', vehicleId: veh.body.id, stops: [{ id: gate.id, name: 'Smoke Gate', pickup: '07:10', drop: '14:20', fee: 750 }, { id: market.id, name: 'Smoke Market', pickup: '07:20', drop: '14:10', fee: 900 }] });
  rider = (await admin.call('GET', `/transport/riders?routeId=${route.body.id}`)).body.find((r) => r.studentId === sid);
  ok(renamed.status === 200 && rider?.route === 'Smoke Line 2' && rider.fee === 700 && rider.feeDiffers, 'renaming carries to riders; a new stop fee waits to be applied');
  const applied = await admin.call('POST', `/transport/routes/${route.body.id}/apply-fees`, { from: month });
  rider = (await admin.call('GET', `/transport/riders?routeId=${route.body.id}`)).body.find((r) => r.studentId === sid);
  ok(applied.body?.updated === 1 && rider?.fee === 750 && !rider.feeDiffers, 'stop fee applied from this month');
  ok((await admin.call('DELETE', `/transport/routes/${route.body.id}`)).status === 422, 'a route with riders cannot be removed');
  ok((await admin.call('DELETE', `/transport/vehicles/${veh.body.id}`)).status === 422, 'a vehicle on a route cannot be removed');
  const lastMonth = dues.sessionMonths.filter((m) => m < month).at(-1) ?? month;
  const off = await admin.call('POST', '/transport/unassign', { studentIds: [sid], until: lastMonth });
  ok(off.status === 200 && !(await admin.call('GET', `/transport/riders?routeId=${route.body.id}`)).body.some((r) => r.studentId === sid), 'transport stopped for the smoke student');
  ok((await admin.call('DELETE', `/transport/routes/${route.body.id}`)).status === 204, 'smoke route removed');
  ok((await admin.call('DELETE', `/transport/vehicles/${veh.body.id}`)).status === 204, 'smoke vehicle removed');
}

// go-live: health probes, the setup checklist and the staff import check (dry runs only: no staff are created here)
{
  const anon = client();
  const live = await anon.call('GET', '/health/live');
  ok(live.status === 200 && live.body.status === 'ok' && typeof live.body.uptimeSeconds === 'number', 'liveness probe needs no sign-in');
  const ready = await anon.call('GET', '/health/ready');
  ok(ready.status === 200 && ready.body.database === 'up' && ready.body.migrations > 0, 'readiness: database up, every migration applied', `${ready.body?.migrations}`);
  ok(Boolean(live.headers.get('x-request-id')), 'probes answer with a request id');

  const list = await admin.call('GET', '/onboarding/checklist');
  const keys = list.body?.steps?.map((s) => s.key) ?? [];
  ok(list.status === 200 && ['profile', 'session', 'classes', 'subjects', 'staff', 'logins', 'class-teachers', 'fees', 'students', 'opening'].every((k) => keys.includes(k)), 'setup checklist lists every go-live step');
  ok(list.status === 200 && list.body.total === list.body.steps.filter((s) => !s.optional).length && list.body.done === list.body.steps.filter((s) => !s.optional && s.done).length, 'checklist counts only the required steps');
  ok(list.body?.steps?.find((s) => s.key === 'students')?.done === true && list.body.steps.find((s) => s.key === 'session')?.done === true, 'a school with students and a session has those steps ticked');
  ok((await teacher.call('GET', '/onboarding/checklist')).status === 403, 'teacher cannot see the setup checklist');

  const tail = String(Date.now()).slice(-8);
  const person = (n, over = {}) => ({
    firstName: 'Smoke', lastName: `Import ${n}`, mobile: `7${n}${tail}`.slice(0, 10), email: `smoke.import.${tail}.${n}@example.com`, primaryRole: 'Teacher',
    joiningDate: '2026-04-01', salary: 21000, address: { current: { line: 'Smoke Lane', city: 'Lucknow', state: 'Uttar Pradesh', pin: '226001' }, sameAddress: true, permanent: { pin: '226001' } }, ...over,
  });
  const before = (await admin.call('GET', '/staff?pageSize=1')).body.total;
  const dry = await admin.call('POST', '/staff/bulk', { rows: [person(1), person(2)], dryRun: true });
  ok(dry.status === 200 && dry.body.ok === 2 && dry.body.created === 0, 'staff import check passes clean rows', dry.body?.message);
  ok((await admin.call('GET', '/staff?pageSize=1')).body.total === before, 'checking an import saves nothing');
  const twice = await admin.call('POST', '/staff/bulk', { rows: [person(1), person(2, { mobile: person(1).mobile })], dryRun: true });
  ok(twice.status === 422 && twice.body.details.some((d) => d.row === 2 && d.path === 'mobile'), 'the same mobile twice in a file points at the row');
  const taken = (await admin.call('GET', '/staff?pageSize=1')).body.items[0];
  const clash = await admin.call('POST', '/staff/bulk', { rows: [person(1, { email: taken.email })], dryRun: true });
  ok(clash.status === 422 && clash.body.details.some((d) => d.row === 1 && /already uses/.test(d.message)), 'a mobile or email already on another staff member is caught');
  const bad = await admin.call('POST', '/staff/bulk', { rows: [person(1, { joiningDate: '01-04-2026', address: { current: { pin: '22' }, sameAddress: true, permanent: { pin: '22' } } })], dryRun: true });
  ok(bad.status === 422 && bad.body.details.some((d) => d.path === 'joiningDate') && bad.body.details.some((d) => d.path.includes('pin')), 'bad dates and PINs are reported by field');
  ok((await teacher.call('POST', '/staff/bulk', { rows: [person(1)], dryRun: true })).status === 403, 'teacher cannot import staff');
}

// year end: every step previewed only (rolled back), so no session or enrolment is ever created here
{
  const all = (await admin.call('GET', '/rollover/sessions')).body;
  ok(Array.isArray(all) && all.length === 2 && all.some((s) => s.active && s.counts), 'session overview with counts', all?.map((s) => s.name).join(', '));
  const cur = all.find((s) => s.viewing);
  const old = all.find((s) => !s.viewing);
  const y = Number(cur.startDate.slice(0, 4)) + 1;
  const prep = await admin.call('POST', '/rollover/next-session', { create: { name: `${y}-${y + 1}`, startDate: `${y}-04-01`, endDate: `${y + 1}-03-31` }, copy: {}, dryRun: true });
  ok(prep.status === 200 && prep.body.preview && prep.body.created && prep.body.steps.feeStructures.copied > 0, 'next session preview copies fee structures', `${prep.body.steps?.feeStructures?.copied} structures`);
  ok((await admin.call('GET', '/sessions')).body.length === 2, 'preview created no session');
  const dup = await admin.call('POST', '/rollover/next-session', { create: { name: cur.name, startDate: `${y}-04-01`, endDate: `${y + 1}-03-31` }, copy: {}, dryRun: true });
  ok(dup.status === 409, 'duplicate session name refused');
  const overlap = await admin.call('POST', '/rollover/next-session', { create: { name: `${y}-${y + 1}`, startDate: cur.endDate, endDate: `${y + 1}-03-31` }, copy: {}, dryRun: true });
  ok(overlap.status === 422, 'overlapping dates refused');
  const back = await admin.call('POST', '/rollover/promote-all', { toSessionId: old.id, dryRun: true });
  ok(back.status === 422, 'cannot promote into an earlier session');
  admin.setSession(old.id);
  const promote = await admin.call('POST', '/rollover/promote-all', { toSessionId: cur.id, dryRun: true });
  ok(promote.status === 200 && promote.body.preview && promote.body.totals.alreadyPlaced > 0, 'promote-all preview leaves placed students alone', JSON.stringify(promote.body.totals));
  const rolls = await admin.call('POST', '/rollover/roll-numbers', { toSessionId: cur.id, dryRun: true });
  ok(rolls.status === 200 && rolls.body.preview, 'roll numbers preview', `${rolls.body.assigned} to give`);
  admin.setSession(cur.id);
  const dues = await admin.call('GET', '/rollover/old-dues');
  ok(dues.status === 200 && dues.body.from?.id === old.id && Array.isArray(dues.body.rows), 'old dues of the previous session', dues.body.note ?? `${dues.body.rows?.length} students`);
  const tDues = await teacher.call('GET', '/rollover/old-dues');
  ok(tDues.status === 403, 'teacher cannot see old dues');
  admin.setSession(null);
}

// attendance: the class teacher takes today's register; others cannot
const mine = await teacher.call('GET', '/attendance/my-classes');
const myClass = mine.body?.sections?.[0];
ok(mine.status === 200 && mine.body.sections.length === 1 && !myClass.register, 'teacher sees only their own class, not yet marked', myClass?.label);
const reg = await teacher.call('GET', `/attendance/register?classId=${myClass.classId}&section=${myClass.section}`);
ok(reg.status === 200 && reg.body.editable && reg.body.students.length > 0, 'register opens with the class list', `${reg.body.students?.length} students`);
const marks = reg.body.students.map((s, i) => ({ studentId: s.studentId, status: i === 0 ? 'A' : i === 1 ? 'L' : 'P' }));
ok((await teacher.call('PUT', '/attendance/register', { ...reg.body, marks: marks.slice(1), classId: myClass.classId, section: myClass.section, date: reg.body.date })).status === 400, 'register rejects unknown fields');
const partial = await teacher.call('PUT', '/attendance/register', { classId: myClass.classId, section: myClass.section, date: reg.body.date, marks: marks.slice(1) });
ok(partial.status === 422, 'incomplete register refused', partial.body?.message);
const saved = await teacher.call('PUT', '/attendance/register', { classId: myClass.classId, section: myClass.section, date: reg.body.date, marks });
ok(saved.status === 200 && saved.body.register.absent === 1 && saved.body.register.leave === 1, 'register submitted', `${saved.body.register?.present} present`);
const resaved = await teacher.call('PUT', '/attendance/register', { classId: myClass.classId, section: myClass.section, date: reg.body.date, marks: marks.map((m) => ({ ...m, status: 'P' })) });
ok(resaved.status === 200 && resaved.body.register.absent === 0, 'same-day correction replaces marks');
const yesterday = new Date(Date.parse(`${reg.body.date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
ok((await teacher.call('PUT', '/attendance/register', { classId: myClass.classId, section: myClass.section, date: yesterday, marks })).status === 422, 'teacher cannot backfill');
const board = (await admin.call('GET', '/classes')).body;
const other = (Array.isArray(board) ? board : board?.items ?? []).find((c) => c.id !== myClass.classId);
if (other) ok((await teacher.call('GET', `/attendance/register?classId=${other.id}&section=A`)).status === 403, "teacher cannot open another class's register");
const summary = await admin.call('GET', '/attendance/summary');
ok(summary.status === 200 && summary.body.sectionsMarked > 0 && summary.body.sections.length > 10 && summary.body.trend.length === 7, 'class-wise summary', `${summary.body.sectionsMarked}/${summary.body.sectionsTotal} marked, ${summary.body.percent}%`);
const absentees = await admin.call('GET', `/attendance/absentees?date=${yesterday}`);
ok(absentees.status === 200 && Array.isArray(absentees.body.items), 'absentee list', `${absentees.body.items?.length} absent`);
const monthly = await admin.call('GET', `/attendance/monthly?classId=${myClass.classId}&section=${myClass.section}&month=${reg.body.date.slice(0, 7)}`);
ok(monthly.status === 200 && monthly.body.students.length === marks.length && monthly.body.takenDays.length > 0, 'monthly register grid');
const history = await admin.call('GET', `/attendance/students/${marks[0].studentId}`);
ok(history.status === 200 && history.body.total > 0 && history.body.months.length > 0, 'student attendance history', `${history.body.percent}%`);
ok((await teacher.call('GET', '/attendance/class-teachers')).status === 403, 'teacher cannot assign class teachers');
ok((await admin.call('GET', '/attendance/class-teachers')).status === 200, 'admin lists class teachers');

// refresh rotation + reuse detection
const oldCookie = admin.cookie;
const r1 = await admin.call('POST', '/auth/refresh');
ok(r1.status === 200 && admin.cookie !== oldCookie, 'refresh rotates token');
const thief = client();
thief.cookie = oldCookie;
ok((await thief.call('POST', '/auth/refresh')).status === 401, 'reused refresh token rejected');
ok((await admin.call('POST', '/auth/refresh')).status === 401, 'reuse revokes the whole family');
ok((await anon.call('POST', '/auth/refresh', null, { 'x-requested-with': '' })).status === 403, 'refresh needs CSRF header');

// suspension blocks the school at once
await sa.call('PATCH', `/platform/schools/${sunrise.id}/status`, { status: 'suspended', reason: 'Smoke test suspension' });
const blocked = await sr.call('GET', '/students?pageSize=1');
ok(blocked.status === 403 && blocked.body.code === 'SCHOOL_SUSPENDED', 'suspended school blocked');
await sa.call('PATCH', `/platform/schools/${sunrise.id}/status`, { status: 'active' });
ok((await sr.call('GET', '/students?pageSize=1')).status === 200, 'reactivated school works');

// renewal clears the expired state
const plan = state.body.plans.find((p) => p.code === 'STANDARD');
const renew = await sa.call('POST', `/platform/schools/${greenfield.id}/renew`, { planId: plan.id, studentLimit: 600, start: '2026-12-01', months: 12, amount: 108000, mode: 'UPI', reference: 'SMOKE' });
ok(renew.status === 201 && renew.body.school.subscription === 'active', 'renewal', renew.body.invoice?.invoiceNo);

// lockout after repeated failures (uses a non-demo admin so demo logins stay usable)
let last;
for (let i = 0; i < 6; i++) last = await anon.call('POST', '/auth/login', { login: 'admin@cedar.demo.schoolerp.test', password: 'nope' });
ok(last.status === 423 || last.status === 429, 'account lock / rate limit after failures', String(last.status));

console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
