# ContRACtor stress-test prompts

Paste a prompt into Claude Code with the tool's HTML file attached. Each prompt says what to attach, what must come back, and when it counts as a pass. Run **1–3 on every new version**, **4–9 monthly** or after a big change, and **10** before any redesign.

Standing rule for every prompt (paste it once at the top):

> Test the attached ContRACtor tool in a headless browser. Do not change the original file; work on a copy. Report only aggregate numbers and account numbers, never customer names, phones, emails or addresses. Run every check once per territory: Devon, Konae, Hanif, Angela, Luis, Office and Unplaced. Treat each territory alone: only that territory ticked, the name and number boxes blank. Never test one territory and assume the rest behave the same. For every failure, give the territory, the rule, the input that broke it, what happened, what should have happened, and the smallest fix. End with a PASS/FAIL grid: rules down, territories across.

---

## 1. Release gate (every version)

> Run `ranking_stress_test.js` on the new version and on the previous version. Then export the full CSV of every account (all filters on) from both and diff them row by row. Explain every changed row by the change that caused it, and list any change nobody intended. Also confirm: no JS errors on any of the four tabs at 390 px and 1280 px wide, no horizontal scroll, startup under 6 s with CPU throttled 4×, and every built-in report loads with the SheetJS CDN blocked.

**Pass:** every rule passes in all seven territories, every CSV difference is explained, no errors.

## 1b. Territory parity (every version)

> For each HSI (Devon, Konae, Hanif, Angela, Luis), with only their territory ticked and the name and number boxes blank, check that these all use that HSI's own full name and callback number, and never another HSI's:
> - phone, voicemail, text and email scripts
> - mass emails
> - the Schedule header and the reinspection call scripts
> - the DSAR image
> - the manager email
> - the per-HSI web page
>
> Check the territory rules on sample addresses for each county and for Devon's 11 Bergen ZIPs. Check that Office and Unplaced accounts land in a queue with a named owner. Report any place one territory gets a feature, default or wording the others don't.

**Pass:** no other HSI's name or number appears anywhere in a territory's output, and every territory has the same features.

## 2. Ranking red team

> Act as an adversarial analyst trying to break the prospect ranking. Write synthetic report rows (fake accounts only) that should rank high but land low, or the reverse. Cover:
> - the same mouse problem in three reports
> - a $1,800 start on the cancel route with only an email
> - a callback from 60 days ago against one from yesterday
> - a booked callback before and after its visit date
> - a tenant account
> - a past-due account with a fresh concern
> - an account touched by another HSI
> - two accounts identical except account number
>
> For each, show its rank and its "why" line, and say whether a seasoned inspector would agree.

**Pass:** each case lands where an experienced HSI would put it, and no single extra report row moves an account more than one lane.

## 3. Feedback loop

> Simulate a two-week calling session: each day, work the top 25. Use a realistic mix of outcomes (60% no answer, 20% voicemail, 10% spoke, 5% booked, 5% not interested) and follow-up dates. Track:
> - how many accounts were never reached because they kept getting skipped
> - whether any account was called more than 3 times without a channel change
> - whether follow-ups come back on their exact date
> - whether a booked or declined account ever reappears without a due follow-up

**Pass:** the list advances every day, no account is called more than 3 times in a row on the same channel, and no follow-up is missed.

## 4. Data drift and bad files (monthly)

> Feed the tool altered exports:
> - a renamed column (`accountid` → `account_id`)
> - extra blank columns
> - a header on row 12
> - dates as text, Excel serials, and 2-digit years
> - account numbers with leading zeros, spaces and ".0"
> - duplicate rows
> - a file 10× the normal size
> - a file with only headers
> - a PDF that isn't the Backlog
> - a CSV with cells starting with `=`, `+`, `-` or `@`
> - names with emoji, accents and commas ("Smith, John")
>
> For each, report what the screen says, whether accounts were dropped silently, and whether any export contains a formula that would run in Excel.

**Pass:** nothing is dropped silently, every bad file gets a plain-English message, and no export runs a formula.

## 5. Time and calendar

> Run the tool with the clock set to:
> - 7:59 a.m. and 9:01 p.m.
> - 11:59 p.m.
> - the DST change days (3/8/2026, 11/1/2026)
> - 12/31 → 1/1
> - 2/29/2028
>
> Check calling-hours prompts, follow-up "due" counts, appointment days, schedule dates, file names, "days since sold" and "new customer within 30 days".

**Pass:** every date matches the local calendar day, and no count is off by one.

## 6. Compliance

> Verify against the tool:
> - Do-not-contact accounts never appear in any list, export, email batch, schedule or per-HSI page, including after a call-log import from another device.
> - Text links warn about opt-in.
> - Calls and texts outside 8 a.m.–9 p.m. ask first.
> - Every mass email has the branch postal address and an opt-out line.
> - Accounts flagged cancel, upset, sensitive or past-due are never emailed a sales pitch.
>
> List any path that bypasses a rule.

**Pass:** zero bypasses.

## 7. Storage and devices

> Test with:
> - IndexedDB blocked
> - localStorage blocked (private mode)
> - storage quota nearly full
> - two tabs open at once
> - import of an old call-log file
> - import of the same file twice
> - a call log with 5,000 events
>
> Confirm nothing is lost silently and the user is told what to do.

**Pass:** every failed save is shown on screen, and imports never duplicate or delete.

## 8. Monthly calibration (needs your History export)

> Using the attached call-log export (History → Export), measure for the past month:
> - reach rate and booked rate by lane, by lead signal (callback, concern, new, start, material usage, pest-only), by part of day, and by rank bucket (1–10, 11–25, 26–60, 61+)
> - how many bookings came from accounts ranked below 60
>
> Recommend weight changes only where the data supports them (at least 20 calls in a bucket), and show the expected effect on next month's top 25.

**Pass:** recommendations cite counts. Leave weights alone when the data is too thin.

## 9. Field realism

> Play three people using the tool on a phone with weak signal:
> - an HSI with 20 minutes between appointments
> - a new HSI on day one
> - a Branch Manager checking the team
>
> Walk through their real tasks, and report every place they hesitate, can't find something, tap the wrong thing, or would not trust the order. Rank the fixes by time saved per week.

**Pass:** a ranked fix list with concrete screens and taps.

## 10. Upgrade design review (before changing the ranking)

> Review the proposed ranking change against `Ranking_Review.md`. Confirm it:
> - lives in one `prioritize()` function returning lane, points and reasons
> - stores its version on each History event
> - keeps the old version available to compare
> - passes `ranking_stress_test.js`
>
> Then list what could go wrong in the first week of field use and how we would notice.

**Pass:** one ranking function, a version on every History event, all rules green, and a named early-warning sign for each risk.
