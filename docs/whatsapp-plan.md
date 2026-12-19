# WhatsApp for every school — plan

Status: **plan only, nothing built yet** (19 Dec 2026).

Each school connects **its own WhatsApp Business number** and then switches on, one by one, what it wants sent to parents:

| What | When it goes | Who gets it |
| --- | --- | --- |
| Notice to parents | when the school posts a notice and ticks "Also send on WhatsApp" | all families, or chosen classes |
| Absent alert | right after a class's attendance is submitted (or at a fixed time, e.g. 11:00) | families of students marked absent that day |
| Report card | when an exam result is published | families of that class, with a link to the child's report card |
| Fee reminder | on chosen days of the month (e.g. 5th and 15th) | families with dues above an amount the school sets |
| Fee receipt (optional) | right after a fee is collected | that family |
| Homework / holiday / PTM (later) | when posted | chosen classes |

Every item is **off until the school turns it on**, and each has a preview ("This will send 37 messages, about ₹5") before anything bulk goes out.

---

## 1. What already exists (we build on it)

- `communication` module: SMS / WhatsApp channels, audiences (all families, absent on a date, selected students, staff), placeholders `{name}`, `{class}`, `{father}`, a batch log with per-message status and **Retry**, permission per channel.
- Fee Desk "send reminder" and Homework "notify" already call `MessagingService`.
- Settings tab with provider = `none` or `webhook` (any outside gateway), test send.

Missing: a real WhatsApp provider, Meta **templates**, automatic triggers (rules + a scheduler), delivery receipts, opt-out, cost tracking.

---

## 2. What each school needs (one time)

| Item | Who | Notes |
| --- | --- | --- |
| A Meta (Facebook) Business portfolio | school | free; created during sign-up if they don't have one |
| A phone number for WhatsApp | school | a number they control that can receive an OTP. Best: a new SIM or landline used only for school messages. Their existing WhatsApp Business app number can also be connected (coexistence), but a separate number is simpler |
| Display name | school | e.g. "Greenfield Public School"; Meta checks it matches the school |
| Payment card / billing in Meta | school | Meta charges the school directly per message (see §7). We never handle message money |
| Business verification (recommended) | school | GST / registration certificate. Without it a number can message only a small number of parents per day; after verification the limit rises in steps |
| Parent consent | school | admission form gets a tick "Send me school updates on WhatsApp" (default on, can be changed); parents can reply STOP |

Time per school: about 30–45 minutes on a call, plus Meta's approval of templates (usually minutes to a day).

---

## 3. How a school connects — two ways

**Way A — paste keys (Phase 1, works immediately).**
Someone (us or the school) creates the WhatsApp app in Meta, and pastes three values into **Communication › Gateway › WhatsApp (Meta)**:
Phone number ID, WhatsApp Business Account ID, and a permanent access token. We check them with a test message.

**Way B — "Connect WhatsApp" button (Phase 4, the easy one).**
We register **School AI as a Meta Tech Provider** once. Then each school clicks *Connect WhatsApp*, logs into Facebook in a pop-up, picks or creates its number, enters the OTP, and is done — Meta's *Embedded Signup* hands our server a token for that school only. No keys to copy. (Build on the current Embedded Signup version; v2 was retired in Oct 2026.)

**Fallback — partner gateway.** A school already on Interakt / AiSensy / Gupshup etc. keeps using the existing *webhook* provider.

Recommendation: build Way A first (gets the first schools live), then Way B before rolling out widely.

---

## 4. Templates (Meta rule: school-started messages must use an approved template)

We ship a **ready template library** in English and Hindi (category *Utility*, which is the cheaper one). When a school connects, we submit them to its account automatically and show each one's approval status.

| Template | Text (English; Hindi version alongside) | Variables |
| --- | --- | --- |
| `notice_v1` | "Dear parent, a notice from {{1}}: {{2}}" | school, notice title + short text |
| `absent_v1` | "Dear parent, {{1}} of class {{2}} was marked absent today ({{3}}). Please contact the school if this is wrong. — {{4}}" | student, class, date, school |
| `report_card_v1` | "Dear parent, {{1}}'s {{2}} result is out. View the report card:" + button | student, exam; button = private link |
| `fee_due_v1` | "Dear parent, fees of ₹{{1}} for {{2}} are due (till {{3}}). Please pay at the school office. — {{4}}" | amount, student, month, school |
| `fee_receipt_v1` | "Received ₹{{1}} for {{2}}, receipt no. {{3}}. Thank you. — {{4}}" | amount, student, receipt, school |

- The school picks **language per template** (English, Hindi, or the parent's language if recorded).
- Advanced: a school may add its own template text; it goes through the same approval.
- Free-text broadcast is **not** allowed by WhatsApp; "Notice" always uses `notice_v1` with the notice text as the variable.

---

## 5. School screen: Communication › WhatsApp

1. **Connection** — status (Connected / Not connected / Number limited), number, display name, quality rating, *Send test*.
2. **Templates** — library with approval status, language choice, preview.
3. **Automations** — one card per item in the top table:
   - on/off switch;
   - when: *after attendance is submitted* or *daily at HH:MM*; fee reminder days of month; minimum due amount; not more than once in N days;
   - who: all classes or chosen classes; which number (primary mobile / father / mother; one message per mobile even with siblings);
   - quiet hours (no messages 8 pm–7 am);
   - *Preview today's run* (count, names, estimated cost).
4. **History** — the existing batch log, now with Delivered / Read / Failed per message and the reason (e.g. "not on WhatsApp").
5. **Usage** — messages this month by type and estimated cost.

Permission: only the school admin connects the number and changes automations; senders (principal, accountant) can send notices and reminders as today.

---

## 6. How it works inside (tech)

- **Provider** `whatsapp_cloud` added next to `none` / `webhook`. Credentials stored **encrypted** (AES-GCM, key from a new env `MESSAGING_KEY`), never sent back to the browser — same rule as the webhook secret today.
- **New tables** (reversible migration, all with `school_id`):
  - `whatsapp_accounts` (phone_number_id, waba_id, encrypted token, display name, status, quality);
  - `message_templates` (name, language, category, body, variables, Meta status);
  - `message_rules` (type, enabled, schedule, filters, last_run);
  - `message_opt_outs` (mobile, when, source);
  - `messages` gets `provider_message_id`, `delivered_at`, `read_at`, `error`, `cost_estimate`.
- **Triggers:**
  - *absent*: attendance submit emits an event → queued after a 10-minute grace (so a corrected mark doesn't send a wrong alert);
  - *report card*: exam publish emits an event;
  - *fee reminder / fixed-time absent*: a scheduler (`@nestjs/schedule`, India time) wakes every 5 minutes and runs due rules; a lock prevents double runs.
- **Sending:** a database outbox; a worker sends with a small pool, respects Meta's per-number limit, retries temporary errors with back-off, never sends the same (rule, student, day) twice.
- **Delivery receipts and replies:** one public endpoint `POST /webhooks/whatsapp`, checks Meta's signature, finds the school by `phone_number_id`, updates message status. A reply "STOP" adds the number to opt-outs; other replies are shown in History (no chat inbox in this plan).
- **Report card link:** a signed link that expires in 15 days and opens only that child's report card, no login (later: attach the PDF directly).
- **Isolation:** every lookup is by `school_id`; a school can never see or use another school's number, templates or logs (same tests as the multi-tenant review).

---

## 7. Cost (paid by each school to Meta)

Meta charges **per delivered template message**. For India, *Utility* is reported at roughly **₹0.12–0.15 per message + 18% GST** (Marketing is about ₹0.9–1.1, which we avoid). Confirm on Meta's current rate card before quoting schools.

Example, 800 students, one month:

| Item | Messages |
| --- | --- |
| Absent alerts (~40/day × 24 days) | ~960 |
| Fee reminders (300 families × 2) | ~600 |
| Notices (4 × 700 families) | ~2,800 |
| Report cards (twice a year, averaged) | ~130 |
| **Total** | **~4,500 ≈ ₹550–700 + GST** |

Our own pricing (include in the plan, or charge a small add-on) is a business decision — see §10.

---

## 8. Phases

| Phase | Builds | Done when |
| --- | --- | --- |
| **1. Connect & send** | Way A keys screen, encryption, test send, template library + submit to Meta + status, *Notice → WhatsApp*, manual fee reminder from Fee Desk on WhatsApp | a demo school sends a real approved notice to a test number and sees it in History |
| **2. Automations** | rules table + screen, scheduler, absent alert (after submit / fixed time), fee reminders by day of month, quiet hours, preview with count and cost, de-duplication | absent and fee rules run on their own for a week without duplicates |
| **3. Receipts, report cards, consent** | webhook endpoint (delivered/read/failed), STOP opt-out, consent tick on admission + bulk upload column, report card signed links, usage page | a failed number shows the reason; STOP stops all further messages |
| **4. Easy onboarding & SMS fallback** | Tech Provider registration, *Connect WhatsApp* button (Embedded Signup), optional SMS fallback (MSG91) for numbers not on WhatsApp, User Guide topic (EN/HI) | a new school connects with no keys copied, in one sitting |

Each phase is shippable on its own; Phase 1–2 is the useful core for schools.

---

## 9. Onboarding checklist we give each school

1. Decide the number to use (new SIM recommended) and keep it with the office.
2. Keep ready: school name exactly as on the board, address, website or Facebook page if any, GST/registration certificate.
3. Admin logs into School AI → Communication › WhatsApp → Connect (or shares keys with us in Phase 1).
4. Add a payment card in Meta Business (we show the link).
5. Wait for templates to show *Approved*; send a test to the principal's phone.
6. Turn on automations one at a time — we suggest: Notices → Absent → Fee reminders → Report cards.
7. Tell parents (circular / PTM) that school messages will come from this number; save it as a contact.

---

## 10. Decisions needed from you

1. **Whose account:** each school pays Meta itself (recommended, simplest, no money through us) — or School AI holds the accounts and bills schools?
2. **Pricing:** WhatsApp included in the School AI plan, or a paid add-on?
3. **Start with Way A (paste keys) now** and Tech Provider later — OK?
4. **Report card:** private link (Phase 3 plan) or PDF attachment from day one (more work: server-side PDF)?
5. **Replies from parents:** just log them and handle STOP (this plan), or a small inbox for the office later?

Sources checked: Meta developer docs on [Embedded Signup](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview/), [Tech Providers](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers) and [pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing); India rates from [MyOperator](https://myoperator.com/blog/whatsapp-business-api-pricing-india-2026) and [Interakt](https://www.interakt.shop/whatsapp-business-api/whatsapp-business-api-pricing/) (third-party, to be confirmed).
