# Load testing with k6

`school-load.js` simulates many people using the app at the same time: each virtual user opens the dashboard, then
students, attendance, fees or notices, with a few seconds' pause between screens like a real person.
It only **opens** pages (GET requests). It never saves, changes or deletes anything, so it is safe on live data.

Install k6 once: `winget install GrafanaLabs.k6` (Windows) or see https://grafana.com/docs/k6/latest/set-up/install-k6/.

## Profiles

| Profile | What it does | Length |
|---|---|---|
| `smoke` | 1 user: checks the login and every screen work | 1 min |
| `load` | up to **100 people at once** (a busy school morning) | 10 min |
| `stress` | climbs to **300 people at once** to find the server's limit | 10 min |

100 people active at the same moment is roughly what a school with 1000 users sees at its busiest.

## Before testing the live server

The API allows 300 requests a minute from one address. A test from one laptop goes past that within seconds and gets
`429 Too Many Requests`. That's the protection working, not a slow app. The test stops by itself if that happens.
Raise the limit only while the test runs. On the VPS:

```bash
cd /opt/schoolerp/deploy
grep -q '^RATE_LIMIT_PER_MINUTE=' .env && sed -i 's/^RATE_LIMIT_PER_MINUTE=.*/RATE_LIMIT_PER_MINUTE=100000/' .env || echo 'RATE_LIMIT_PER_MINUTE=100000' >> .env
./deploy.sh api --no-pull --skip-backup
```

**Afterwards, put it back** (300 is the default):

```bash
sed -i 's/^RATE_LIMIT_PER_MINUTE=.*/RATE_LIMIT_PER_MINUTE=300/' .env
./deploy.sh api --no-pull --skip-backup
```

Also:
- Run the test **outside school hours**: the same VPS serves real users and the MSM app.
- Watch the server while the test runs: `docker stats` in an SSH window and the provider's CPU/memory graph.
- Use a staff login made for testing (school admin of a test school is best), not a real person's account.

## Running it

PowerShell, from the repo root. The password goes in an environment variable, so it isn't saved in your command history
or shown in the report:

```powershell
$s = Read-Host "Password" -AsSecureString; $env:K6_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
k6 run -e LOGIN=loadtest@yourschool.test -e PROFILE=smoke loadtest/school-load.js
```

When smoke passes (every check ✓), run `-e PROFILE=load`, then `-e PROFILE=stress` if load passes.
Other options: `-e BASE_URL=http://localhost:3001/api/v1` (another server), `-e SCHOOL_ID=<id>` (a login with several schools).

## Reading the result

At the end k6 prints a summary. The lines that matter:

- `checks` should be above 99%. A failed check names the screen that failed (e.g. `fee defaulters 200`).
- `http_req_duration p(95)` is the time 95% of requests answered in. Under 500 ms is good; the test fails above 1 s.
- `screen_load_ms` is how long a whole screen took (several requests together), which is what a person feels.
- `http_req_failed` is the share of errors. It should be under 1%.
- `server_errors` counts 5xx answers. Any at all are worth looking into (`docker logs schoolerp-api --tail 100`).
- `rate_limited`: if this is above 0, the rate limit above wasn't raised.

A ✓ or ✗ next to each threshold says whether it passed. To see where a slow-down starts, compare `load` with `stress`
and look at the server graph at the moment the times began to rise.

Limits of this test: it signs in once and shares that session, because the API allows only 10 sign-ins a minute per
address. So it doesn't measure a crowd of people signing in at the same moment. Each sign-in costs about 0.1 s of CPU by design.
