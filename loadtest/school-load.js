// k6 load test for the School ERP API. Read-only: it only opens pages (GET requests), it never saves or changes anything.
//
// Run from the repo root (see loadtest/README.md):
//   k6 run -e LOGIN=<email> -e PROFILE=smoke loadtest/school-load.js
// The password is read from the K6_PASSWORD environment variable, so it never appears in the command line or the report.
//
// How it works: setup() signs in ONCE and every virtual user shares that session. The API allows only 10 sign-ins
// a minute from one address, so signing in per user would only test the rate limiter. Each virtual user then
// walks through the screens a school admin opens all day, with a few seconds' pause between pages like a person.

import http from 'k6/http'
import { check, group, sleep, fail } from 'k6'
import { Counter, Rate, Trend } from 'k6/metrics'

const BASE = (__ENV.BASE_URL || 'https://schoolapi.ribhavasoftwaretechnologies.com/api/v1').replace(/\/$/, '')
const LOGIN = __ENV.LOGIN
const PASSWORD = __ENV.K6_PASSWORD
const SCHOOL_ID = __ENV.SCHOOL_ID // only needed when the login belongs to more than one school
const PROFILE = __ENV.PROFILE || 'smoke'

// The access token lasts 15 minutes and is not renewed during the run, so every profile finishes within 13.
const PROFILES = {
  // 1 user for 1 minute: checks the script, the login and every page work before any real load.
  smoke: { stages: [{ duration: '1m', target: 1 }] },
  // A busy school morning: up to 100 people using the app at the same moment.
  load: {
    stages: [
      { duration: '2m', target: 50 },
      { duration: '2m', target: 100 },
      { duration: '5m', target: 100 },
      { duration: '1m', target: 0 },
    ],
  },
  // Keeps adding users until something gives: shows where the server's limit is.
  stress: {
    stages: [
      { duration: '2m', target: 100 },
      { duration: '2m', target: 200 },
      { duration: '2m', target: 300 },
      { duration: '3m', target: 300 },
      { duration: '1m', target: 0 },
    ],
  },
  // Every one of 1000 users active at the same moment: far beyond a normal day, a worst case.
  peak1000: {
    stages: [
      { duration: '2m', target: 250 },
      { duration: '2m', target: 500 },
      { duration: '3m', target: 1000 },
      { duration: '2m', target: 1000 },
      { duration: '1m', target: 0 },
    ],
  },
}
if (!PROFILES[PROFILE]) throw new Error(`PROFILE must be one of: ${Object.keys(PROFILES).join(', ')}`)

export const options = {
  stages: PROFILES[PROFILE].stages,
  thresholds: {
    http_req_failed: ['rate<0.01'], // fewer than 1% of requests fail
    http_req_duration: ['p(95)<1000'], // 95% of requests answer within 1 second
    checks: ['rate>0.99'],
    // Rate-limited answers mean the test is measuring the limiter, not the app: stop early.
    rate_limited: [{ threshold: 'rate<0.02', abortOnFail: true, delayAbortEval: '20s' }],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  userAgent: 'schoolerp-loadtest/1.0',
}

const rateLimited = new Rate('rate_limited')
const serverErrors = new Counter('server_errors')
const pageTime = new Trend('screen_load_ms', true)

const today = () => new Date().toISOString().slice(0, 10)
const monthStart = () => today().slice(0, 8) + '01'
const pause = (min, max) => sleep(min + Math.random() * (max - min))

export function setup() {
  if (!LOGIN || !PASSWORD) fail('Set LOGIN (-e LOGIN=...) and the K6_PASSWORD environment variable first.')
  const json = { headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'schoolerp' } }

  const res = http.post(`${BASE}/auth/login`, JSON.stringify({ login: LOGIN, password: PASSWORD }), json)
  if (res.status !== 200) fail(`Sign-in failed: HTTP ${res.status} ${res.body ? String(res.body).slice(0, 200) : ''}`)
  let { accessToken, schoolId } = res.json()

  if (!schoolId) {
    // A login with several schools picks one; the refresh cookie from the sign-in above is sent automatically.
    const auth = { headers: { ...json.headers, Authorization: `Bearer ${accessToken}` } }
    const schools = http.get(`${BASE}/auth/schools`, auth).json()
    const list = Array.isArray(schools) ? schools : schools.items || []
    const pick = SCHOOL_ID ? list.find((s) => (s.id || s.schoolId) === SCHOOL_ID) : list[0]
    if (!pick) fail('This login has no school to open (pass -e SCHOOL_ID=<id> if it has several).')
    const sel = http.post(`${BASE}/auth/select-school`, JSON.stringify({ schoolId: pick.id || pick.schoolId }), auth)
    if (sel.status !== 200) fail(`Opening the school failed: HTTP ${sel.status}`)
    accessToken = sel.json().accessToken
  }

  // A few student ids, so the "open a student" step opens real profiles.
  const headers = { Authorization: `Bearer ${accessToken}` }
  const students = http.get(`${BASE}/students?page=1&pageSize=50`, { headers })
  const ids = students.status === 200 ? (students.json().items || []).map((s) => s.id) : []
  console.log(`Signed in. ${ids.length} students found for the "open a student" step. Profile: ${PROFILE}, API: ${BASE}`)
  return { token: accessToken, studentIds: ids }
}

// Opens one screen the way the web app does (several requests at once) and records how long the whole screen took.
function screen(name, requests) {
  group(name, () => {
    const t = Date.now()
    const responses = http.batch(requests.map(([, path, p]) => ['GET', `${BASE}${path}`, null, p]))
    responses.forEach((res, i) => {
      const tag = requests[i][0]
      rateLimited.add(res.status === 429)
      if (res.status >= 500) serverErrors.add(1, { name: tag })
      check(res, { [`${tag} 200`]: (r) => r.status === 200 })
      if (res.status === 401) fail('The session expired or was signed out: a run must finish within 13 minutes.')
    })
    pageTime.add(Date.now() - t, { screen: name })
  })
}

export default function (data) {
  const p = (name) => ({ headers: { Authorization: `Bearer ${data.token}` }, tags: { name } })

  // Every visit starts on the dashboard.
  screen('Dashboard', [
    ['auth/me', '/auth/me', p('auth/me')],
    ['dashboard', '/dashboard', p('dashboard')],
  ])
  pause(2, 5)

  // Then one of the jobs people do most, picked at random with these weights.
  const r = Math.random()
  if (r < 0.35) {
    screen('Students', [
      ['students list', '/students?page=1&pageSize=20', p('students list')],
      ['students stats', '/students/stats', p('students stats')],
    ])
    pause(2, 4)
    screen('Student search', [['students search', '/students?page=1&pageSize=20&q=a', p('students search')]])
    pause(1, 3)
    if (data.studentIds.length) {
      const id = data.studentIds[Math.floor(Math.random() * data.studentIds.length)]
      screen('Student profile', [
        ['student', `/students/${id}`, p('student')],
        ['student dues', `/fees/students/${id}/dues`, p('student dues')],
      ])
      pause(3, 6)
    }
  } else if (r < 0.6) {
    screen('Attendance', [
      ['attendance summary', `/attendance/summary?date=${today()}`, p('attendance summary')],
      ['attendance my-classes', `/attendance/my-classes?date=${today()}`, p('attendance my-classes')],
      ['attendance absentees', `/attendance/absentees?date=${today()}`, p('attendance absentees')],
    ])
    pause(3, 6)
  } else if (r < 0.85) {
    screen('Fees', [
      ['fee receipts', '/fees/receipts?page=1&pageSize=20', p('fee receipts')],
      ['fee collection', `/fees/reports/collection?from=${monthStart()}&to=${today()}`, p('fee collection')],
    ])
    pause(2, 5)
    screen('Defaulters', [['fee defaulters', '/fees/reports/defaulters', p('fee defaulters')]])
    pause(2, 5)
  } else {
    screen('Notices and timetable', [
      ['notices', '/notices', p('notices')],
      ['bell', '/timetable/bell', p('bell')],
      ['transport routes', '/transport/routes', p('transport routes')],
      ['enquiry stats', '/enquiries/stats', p('enquiry stats')],
    ])
    pause(3, 6)
  }
}
