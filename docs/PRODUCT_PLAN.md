# Expert Hub: product plan

Written 22 Nov 2026 from Prashant's brief; updated 23 Nov 2026 (Phase 2 built; real sign-in and sign-up, no preview or demo mode). One platform and one central database of experts, in the app's own Neon project ("expert-hub", the one real environment; every expert record in the shared "Engine" is copied in by `npm run copy:engine`, re-run until the jobs site moves over). It runs the public job board, the expert portal and the admin CRM, so that a new partner requirement can be turned into a job and filled in minutes.

## The flow we are building

1. **A requirement arrives** (Slack Connect channel, email, partner portal). Example: a partner asks for "Scientific Coding Expert, Mathematics, up to 3 people".
2. **An admin creates a job** from it: paste the requirement and the parser fills the form, or start from a job template, or ship it in code for recurring programmes. A job belongs to a partner and, optionally, a project.
3. **Auto-match.** The job page immediately shows the ranked experts already in the database, with the reasons for each (skills, domain, years, country, availability, consent, past results).
4. **Act on the matches.** For each expert: invite them to the job (email now, WhatsApp/Slack later), shortlist, put them forward to the partner, or skip.
5. **Publish to the job board** when the matches aren't enough: one switch makes the job public (or internal-only), with an optional "featured" highlight. New applicants land in the same pipeline.
6. **Pipeline per job:** applied, screening, shortlisted, submitted to partner, partner review, approved, onboarding, active, ended. Every move is logged and can trigger an action (email, Slack post, task).
7. **Placement and pay:** hours or accepted tasks, what the expert earned, what we bill, payouts.

## Who uses it

| Who | Signs in with | Sees |
|---|---|---|
| Experts | Email + password (email confirmed with a code), or Google / LinkedIn when set up | Job board, their profile, applications, projects, earnings, referrals |
| Core team (admin, recruiter, pod lead, finance, viewer) | Email + password, accounts created by an admin (temporary password, changed at first sign-in); Google when set up | Everything their role allows |
| Partners (later) | Invite link | Only their jobs and the people put forward to them |

## Expert portal (what AI-training platforms do today)

The pattern on Mercor, Outlier, micro1 and Handshake AI: a light sign-up, a profile that holds the CV and preferences, domain screening, and an onboarding checklist once a person is selected for a project.

- **Sign-up:** email and password (a 6-digit code confirms the email before any profile is shown), or Google / LinkedIn.
- **Onboarding steps:** basics, then expertise and skills, then experience and education, then CV upload (parsed to pre-fill), then availability and hours, then rate expectation (private), then consent to share the profile with partners.
- **Profile:** a completeness score, sections they can edit at any time, a public-safe summary for partners, and an optional LinkedIn import.
- **Screening:** short domain assessments per field, with results kept on the profile for reuse.
- **Jobs:** a feed with their best matches first, saved jobs, one-click apply using the profile, and the status of each application.
- **After selection:** a project onboarding checklist (agreement, platform account, guidelines, identity check through the partner flow), then hours or tasks and earnings.
- **Extras:** referrals with tracked links, notifications, and data export or deletion on request.

### Built (26 Nov 2026): the expert portal at /me

A slim rail on the left (phones: a top bar and menu) with six sections, all stacked, one column:

- **Home:** "Welcome back", important tasks (documents to sign with due dates, profile still missing, the weekly availability check-in, a course in progress), then tabs Projects (their placements: rate, status; past projects folded), Invitations and Applications.
- **Jobs:** the open roles of the public board inside the portal, marked "Applied" where they have. Each role opens inside the portal too (`/me/jobs/<slug>`: the description, where their application stands, and the form filled from their profile; "Update your answers" once applied). Signed-in, verified experts never see the public board or a public job page: the middleware sends `/`, `/jobs`, `/jobs/<slug>` and its thank-you page to `/me/jobs`, keeping the search and tracking (30 Nov 2026). Guests, the team (a preview of the public page) and accounts not yet verified still get the public pages. **Landing page and jobs page (14 Dec 2026, Prashant: "rethink this whole page"; he chose a landing page plus a separate jobs page):** `/` is the landing page: "Remote AI training jobs for experts." with the abstract drawing (`src/components/site/converge-art.tsx`, Prashant picked "Converge": many thin lines flow into one point and leave as one blue line, many experts, one better model; no labels), a search that opens `/jobs`, Create your profile, the fact line, **Fields we hire for** (eight tiles with a few role names, each opening its field on `/jobs`), **Open now** (six roles: featured ones first, then the broadest role of each field, so featuring a role in the admin puts it here), How it works, Questions, answered (with the trust points) and Four ways. `/jobs` is the board: the search, one row of field chips and every role as a row, grouped under its field (`src/app/(site)/jobs/page.tsx`). **The eight fields** (`src/components/jobs/job-area.ts`, tested in `tests/job-areas.test.ts`): Software & data, Science & maths, Medicine & health, Law & policy, Finance & business, Languages & voice, Design & media, Generalist & AI data. A role's field comes from its title first, then its own fields (11 live roles say only "Other"), else Generalist. The board's old addresses (`/?q=`, `/?domain=`, `/?area=`) go to the same view on `/jobs` with a 308 from the middleware (`src/lib/board-urls.ts`), keeping utm tags; the Vercel project route that sent `/jobs` to `/` (30 Nov, for the old jobs site) has to go when this ships. **One job row everywhere (9 Dec 2026, one layout for every job list; 14 Dec the tall cards became rows):** `src/components/jobs/job-card.tsx` (`JobRow`, `JobRowList`, `JobGroups`): the title without the repeated "(AI Training)", only the badges that matter (where the expert's application stands, New for 3 days, Closes in N days for the last 2 weeks, Featured, and where it is open when that is not everywhere, e.g. India) and one line of summary; every role is remote contract work, so rows don't repeat it. Lists that mix fields show the field. Used on `/jobs`, Open now, the portal's Jobs (grouped like `/jobs`, same chips), Similar roles on a job's page, and Home's Saved (with Remove) and Invited lists. The field chips (`src/components/jobs/field-chips.tsx`: All, then the eight fields with counts) wrap on wide screens and scroll sideways on phones; the words come from `src/components/jobs/job-card-info.ts` (tested in `tests/job-cards.test.ts`). No sparkle icons: "New" is a badge. At the bottom of the landing page, **"Four ways to stay in the loop"** (9 Dec 2026, the expert email of the same name as a section; `src/components/site/stay-in-the-loop.tsx`): 01 create your expert profile, 02 Discord, 03 the WhatsApp channel, 04 LinkedIn, then "Also on Instagram · X · YouTube · Threads". 14 Dec 2026 (Prashant: "this can be a lot better"): one panel of four linked cells, each with its line icon (`src/components/site/loop-icons.ts`, `LineTile`), number, title, one line and action; the profile cell leads in light blue and a blue bar runs along a cell's top on hover (the earlier loop drawing repeated the rows and was removed). The same section closes the expert's Home (`/me`), with "Keep your profile up to date" as the first way. All the links live in `src/lib/community.ts` (the Discord code email uses it too); WhatsApp has one link for everything (9 Dec 2026).
- **Learn:** courses, booklets and quizzes from FynoLabs's own material (the benchmark playbook, Terminal-Bench and PaperBench from zero, the video notes, the AI Trainer Quiz), progress, quizzes graded on the server (70% passes) and certificates. Team side: `/admin/learn`, with "Add the FynoLabs starter courses".
- **Payments:** paid to date, current and next payout, paid this month, earnings by month and by project, payout history, and the payout method (no bank account numbers are collected). Team side: `/admin/payouts` (money roles).
- **Documents:** what they must sign: templates marked "for every expert" (the NDA and the profile sharing consent, loaded from Company/Legal by `Load default documents.bat`) and anything the team sends one person. Signed in the portal (typed name, details the document needs, ticked boxes; the signed text, time, IP and SHA-256 are kept, with a printable certificate) or by uploading a signed PDF. Team side: `/admin/documents`. **New versions (30 Nov 2026):** every signature saves the template's version (a hash of its text and PDF). When the team changes a required document, everyone who signed the earlier version gets **Sign new version** on their Documents page (to the left of View on the signed row; it also shows under To sign and on Home). Signing adds a new signed row; the earlier signature stays on record, marked "Earlier version", and applies until they sign. Signatures from before 30 Nov are matched by their text. A save that leaves the text the same asks nobody again; the template form warns before a signed text is changed. **Project documents (SOWs, 30 Nov 2026):** one common NDA for everyone, then one SOW per project. On the project's Documents tab the team picks the SOW template, the stage that brings it up (e.g. Selected) and the project's values for its placeholders (`start_date = …`, `project_lead = …`, `number_prefix = SOW-PDFQA`). When someone reaches that stage on a role linked to the project, the SOW is on their Documents page and Home ("Sign the NDA first" until the NDA is signed); opening it then issues their copy with the next number (SOW-PDFQA-0001), the NDA's date and the project's values filled in, phone and time zone prefilled from the profile. They sign it or decline it (and can sign after all). The Documents tab shows the team who has it and where it stands (not opened yet, issued, opened, signed, signed an earlier version, declined). A change to the SOW's text or the project's values is a new version (Sign new version); the number prefix alone isn't.
- **Accepting an offer and onboarding (17 Dec 2026, Prashant: "when offer is accepted respective project to be created and in that project all onboarding details"; branch `offer-onboarding`, no migration):** signing the last document of an offer (the NDA, then every project document due, at least one) moves the application to **Signed** by itself (`acceptReadyOffers`, after each signature; a failure never undoes the signature). Signed now counts as a **project** for the expert (Home → Projects, badge "Onboarding"; Active stays "Active"), replacing the 1 Dec rule "an offer until work starts". When an application reaches Signed or Active (portal, pipeline, bulk or the applicants' status), a role with no project gets one made from it (code from the title initials, e.g. AIDTE, next free number if taken; name without "(AI Training)"; the role's partner; Managed, Active) and the role is linked. The project's new **Onboarding** tab holds the set-up (start date, project lead, channel link, guidelines link, "what to expect", the steps; saved in `projects.rules.onboarding`, checked for pay and the partner's name because experts read it) and everyone accepted, with each step's date (`applications.screening.onboarding`), ticked in bulk. The steps run from **Documents signed** (dated on acceptance) through the team's own (default: welcome email and community, platform invite, account created, assessment or bootcamp, from the New project playbook) to **Working on the project**, which moves the person to Active. The expert's project page (`/me/offers/<id>`) shows the steps (done, next, later), then Your project (what to expect, start date, lead, channel, guidelines); never the partner, pay or notes. Code: `src/lib/server/onboarding.ts`; tests: `tests/onboarding.test.ts`.
- **Profile:** Resume (personal info, CV, education, work experience, projects, certifications, links, skills), Location & work authorization, Availability (start, hours, time zone, working hours by day), Work preferences (fields, private minimum pay), Communications (looking for work, channels, kinds of opportunities) and Account (picture, payout method, password, email, sharing consent, data download, deletion).

## Admin CRM: same modules as today, then better

**Parity first.** Everything in the current Lovable admin and the current jobs site works the same way:

- **Lovable admin:** Accounts, Leads and contacts, Calendar, Campaigns and email templates, Experts and expert import, Talent profiles, Jobs (posted), Projects, Platforms and referral links, Referral groups and send referrals, Fees and earnings, My work, Visitor analytics, Settings.
- **Jobs site:** public board with role pages and Google Jobs data, sign-up, onboarding, applications with Screening 1 and 2, interviews, the identity step after selection, referrals, hours, earnings and payouts.

**Scalable patterns** (borrowed from Notion, Zoho CRM and GoHighLevel):

- **Every module is a collection of records with fields.** Standard fields live in columns. Custom fields come from a field registry and are stored in JSONB, so a new field never needs a code change.
- **Many views per collection,** each with its own filters, sorts and grouping:
  - Table
  - Board (grouped by stage or any select field)
  - Calendar (by any date field)
  - Cards or gallery (for expert profiles)
- **Saved views** (Zoho "custom views", GoHighLevel "smart lists") can be personal or shared and stay live as data changes.
- **Pipelines with stages** per job and per account, with drag-and-drop on boards.
- **Relations** link expert, job, partner, project, placement and payout records. Each record page shows the related lists and an activity timeline.
- **Record layouts:** sections per record type, configurable later.
- **Automations:** a stage change or a new record triggers actions (email, Slack message, task, field update).
- **Bulk actions, import with a dry-run preview, and export** (CSV, and a roster with CVs in each partner's format).

## Architecture

- **App:** Next.js (App Router), TypeScript, Drizzle ORM, Tailwind with the FynoLabs design system.
- **Database:** the app's own Neon project ("expert-hub"), with its tables in the `hub` schema. The old `public.xdl_jobs_*` tables in Engine are read by the import (`JOBS_DATABASE_URL`, read-only user) and never written; CVs are copied over. Development and tests use PGlite; changes are tried on a Neon branch before production.
- **Auth:** Auth.js with one accounts table (`hub.accounts`) for every method: email + password (scrypt hashes, lockout, rate limits, emailed codes and reset links), and Google / LinkedIn when their keys are set. Team accounts are created by an admin; experts sign up themselves. Roles and permissions are checked on every action.
- **Files:** CVs in the database now; object storage (Neon or R2) when volume grows.
- **Email:** Resend. Slack messages go through the Slack API, for internal channels only.

## Design system

The FynoLabs design system, from the website (`Main Website - FyonLabs/src/index.css`) and `Company/Brand/BRAND.md`:

| Element | Value |
|---|---|
| Mode | Light only |
| Font | Inter |
| Text | `hsl(225 19% 12%)`; muted `hsl(225 8% 48%)` |
| Primary | `hsl(222 90% 54%)` (FynoLabs blue, #205FF3 in documents) |
| Borders | `hsl(225 12% 89%)` |
| Soft surfaces | `hsl(60 8% 95%)`; sidebar `hsl(0 0% 98%)` |
| Radius | 4 px |
| Surfaces | Content in bordered cards with a title bar; number tiles share their borders |
| Status | Soft tints with readable text: green for placed / approved / active / won, amber for waiting or partner review, blue for open, purple for in progress, red for do not contact or rejected, grey for finished |
| Type | Light page titles with a one-line subtitle, 15px section titles, 11px letter-spaced labels, tabular figures |

Generous white space, short labels, and tables over side-by-side columns.

**Expert Hub keeps its own design; the FynoLabs admin gives features, not looks (26 Nov 2026, Prashant).** On 24 Nov the FynoLabs admin's design was copied in class for class (its kit, a 282px sidebar, square corners, uppercase outlined statuses, a dark theme). That wasn't the intent, so the look is Expert Hub's own again, as on 23 Nov, and every screen and feature that came from the FynoLabs admin stays, drawn with the hub's own components (`src/components/ui`; the ported kit in `src/components/admin` is gone).

- **Frame** (`src/components/nav.tsx`, `src/app/admin/layout.tsx`): a 224px sidebar (the FynoLabs mark with "Expert Hub"; groups Workspace · Inbox · Outreach · Talent · Jobs · Money · Settings under small labels; per-section access; the current page kept in view; the public job board at the bottom) and a top bar with where you are (Group / Page), a search field and the account menu (email and role: Settings, Change password, Public job board, Refresh, Sign out). Phones: a menu button opens the same groups. Page titles read "<Page> · Expert Hub". Light only.
- **Search** (Ctrl K, or the field in the top bar): pages, experts, accounts, leads, posted jobs, platforms and messages in one palette; arrow keys and Enter. `GET /api/admin/search` (`src/lib/server/search.ts`, tests in `tests/search.test.ts`) searches only the sections the person may open, masks emails for viewers (and doesn't search by them) and reads no money fields.
- **Dashboard**: the hub's sections plus the FynoLabs numbers and the 30-day trends (`src/components/crm/trend.tsx`, Recharts).
- **Co-founder view and a quieter frame (14 Dec 2026, Prashant: "make ui modern, for admin panel inside … do full research on best ux and view for co founder view"; branch `admin-modern`, commit 0d01011, no migration).** Research and review: the Claude doc "Expert Hub admin: modern UI and co-founder view". Rules to keep:
  - **`/admin/overview` is for admins only** (others see NoAccess) and is the first item under Home. It answers four questions in order: are we growing (applicants, profiles and agreements this week, each with a 12-week trend line and the change on last week; people active; fill rate; accounts in pipeline), money (money roles only), what needs a founder today, then the expert funnel, partners (by stage, fill rate, submissions per placement, the biggest partner's share), projects against target, team and recent activity.
  - **Every number links to the list behind it.** "Needs a founder today" shows only lines with something in them, most pressing first (deletion requests, overdue next steps, partners waiting over 5 days, request deadlines this week, due today, late next actions, messages, roles closing). Nothing due shows one calm empty state.
  - Numbers come from `src/lib/server/founder-overview.ts`, the arithmetic from `src/lib/founder.ts` (weeks run today and the 6 days before, India time; the change reads "+25% vs last week" from 10 up, "+3 vs last week" below; each funnel step counts everyone who got that far, and rejected counts only as applied). Tests: `tests/founder-overview.test.ts`.
  - **Stat tiles** (`Stat` in `src/components/ui/layout.tsx`) can carry `trend` (a sparkline, `src/components/ui/sparkline.tsx`) and `delta` (green when the move is good, red when bad). Hints wrap to two lines instead of being cut off. A new number for founders goes on this page with a link, not on the operations dashboard.
  - **Sidebar:** 16px module icons in a quiet grey; the open module and page read in the text colour, not blue, so the page's own content and actions carry the colour.
- **UI review of every admin screen (14 Dec 2026, Prashant: "go through each screen of admin panel … any overflow or any ui issues, and fix them"; branch `admin-modern`, commit 31b7e03, no migration).** 187 screens (every route, tab, view and side panel) at 1440, 1024, 768 and 390px with long-name test rows, plus 196 opened popovers, menus, the search palette, the phone drawer and bulk bars, measured in a browser and reviewed by eye. After the fixes: no page or element overflow, no cut text, no console or page errors, and every list table fits beside the sidebar from 1280px. Rules to keep:
  - **A scrolling box that can hold absolutely placed things is `relative`** (record panels, side panels, board scrollers, file-input labels). An `sr-only` file input in the expert record's left panel was placed against the page and stretched it 1,300px into blank white.
  - **Tables fit by design, not by scrolling:** cells are 12px apart below 1536px (16px from there); secondary columns pass `showFrom.xl` / `showFrom["2xl"]` (by window) or, inside record pages, `showInBox["2xl"]` (by the centre panel's width; it is an `@container`) to both the Th and the Td; a long title is `line-clamp-2` with a `min-w-*` and `max-w-*` on the text, never `truncate` on the cell (a table cell ignores max-width and widens the table). Phones still scroll sideways, with the fade.
  - **Stat tiles** are four a row only from 1280px (`StatGrid` 4), two below; three a row from 768px.
  - **FactsBar** values are one line ending in "…" with a tooltip; a logo plus a name is `FactName`. **PageHeader** keeps its actions top right however long the title.
  - **Chips on one line** show whole chips that fit about `budget` characters (default 18), then "+N", never chips squeezed to two letters.
  - **Checkbox** is its own line (flex); it used to run into a Save button or a second checkbox.
  - **Phone popovers** (Columns, Save view, Add member, bulk More) are a sheet pinned to the bottom of the screen; opened where the button was, they could land below the screen, and a fixed panel can't be scrolled to.
  - **Boards** fade at the cut-off side like tables; card footers wrap rather than clip.
  - **Record right rail:** titles take two lines and a due chip or status sits under them; record tabs are tighter and show no count of 0.
- **Site audit (9 Dec 2026, every page, desktop and phone):**
  - **Forms stay in place.** Profile saves and the CV upload (portal and the admin expert page) return a message and refresh the data without a redirect (`SectionForm`, `FileForm` in `src/components/ui/file-form.tsx`), so the page no longer goes blank, jumps to the top or hides the "uploaded" message. These forms carry `data-in-place`, which the top progress bar ignores. Where a redirect remains (consent, Learn "Mark as done", opening a job question), `RevealOnMount` (`src/components/ui/reveal.tsx`) brings the section back into view, and the short blank moment shows the pulsing mark (`main[data-frame]` in `globals.css`). Removing a profile entry asks first.
  - **Cut-off rows fade.** Tables, tab rows, saved views and the calendar strip fade on the side that has more (`ScrollFade`, `src/components/ui/scroll-fade.tsx`); tab rows slide the current tab into view.
  - **Menus stay on screen.** Popovers shift back inside the window; More filters on Experts opens under the toolbar and closes on a click outside.
  - **Same words everywhere.** Work that has started reads "Active" (and "Ended") on Jobs, the application page and Home's Projects; the application's steps go on to "Work started". On phones the offer's "Review and sign" drops under the text, and the upload box shows its whole hint.
  - **Tailwind 4 trap:** an element with both `hidden` and `inline-flex` (or `inline`, `inline-block`, `table-cell`) stays visible, because Tailwind 4 writes `.inline-flex` after `.hidden`. When a component already has a display class (Button, Person, FileDrop's button), hide it with `max-sm:hidden` / `max-md:hidden`, not `hidden sm:inline-flex`.
- **Not done yet**: drag and drop on boards; the widest tables scroll sideways on smaller screens (they fade on the side that has more).

Screenshots: `docs/screenshots/`.

## Phases

| Phase | What ships | Status |
|---|---|---|
| 1 | Internal hub: expert database, requirement matching, partner submissions, placements and pay | Built 22 Nov (v1), with roles, saved views and the FynoLabs design system |
| 2 | Requirement to job to auto-match to invite, plus public job board and expert portal (sign-up, onboarding, profile, apply) | Built 23 Nov: jobs with a form builder (17 field types, templates), public applications merged into the expert record, Matches and invites, job board with Google Jobs data, expert sign-up, onboarding, profile, data export and deletion requests; team app moved to `/admin`. Real sign-in and sign-up (23 Nov): email + password for the team and experts, email verification, password reset, Team & access with temporary passwords, `npm run admin:create` for the owner; the preview / demo mode is gone. Screening assessments and the longer job pipeline move to Phase 3 |
| 3a | The FynoLabs admin's structure and data in the hub | **Done 23 Nov**: the hub has the same tables as the Lovable admin (companies with owner, stage, next step, due date and activity; contacts; calendar; platforms and referral links; referral groups and sent referrals; projects with tracks, team, documents and fee rules; engagements and monthly earnings; campaigns, templates and the email log; messages and replies; job radar; settings; visitor analytics), one expert per person with every FynoLabs field, a pipeline per person per job with FynoLabs' stages (Applied to Active or Rejected) for every application (public forms, Engine copy, FynoLabs), the expert timeline and documents. `npm run sync:fynolabs` (`Copy FynoLabs data.bat`) copies everything through the `hub-sync` edge function and folds it in, re-runnable until the Lovable admin is retired |
| 3b | Admin parity screens on that structure, plus views, saved views, custom fields and automations | **Built 24 Nov**: the CRM and operations screens (Dashboard, My work, Accounts, Leads, Calendar, Platforms, Projects, Messages, Analytics, Settings → Email replies) and the talent and outreach screens (pipelines, applications, campaigns, referrals, groups, fees, job radar), merged into one admin (tables below) |
| 4 | Cut-over: migrate data from the Lovable admin and the jobs site, move the jobs.fynolabs.si domain, retire the old admin | Started 23 Nov: one environment (expert-hub's main branch); `npm run copy:engine` copies every expert record from Engine (replica in `engine_copy`, everything mapped into `hub`) and is re-run until jobs.fynolabs.si moves over. Lovable admin data, the domain move and retiring the old admin still to do |

## Phase 3b: the admin screens

**Done 24 Nov 2026 (talent and outreach):**

| Screen | What it does |
|---|---|
| **Experts** `/admin/experts` | Stat tiles (experts, new to review, onboarding, active); the hub's search, filters, saved views, columns, matching and CV consent, plus FynoLabs' owner, outreach, next action (due), came from, and pipeline filters (job, project, track, stage); columns Stage (bar), Owner, Outreach, Next action, Came from, Last activity. Layouts: Table, Board (by status) and **Pipelines** (one column per FynoLabs stage, a card per person and job, stage change on the card; Rejected asks why). Bulk bar (appears when rows are ticked, as on Accounts and Leads): assign owner, set outreach, add or remove tags, add to a job, add to a group, Email them (a draft campaign), Refer them, mark do not contact, add to requirement, export the ticked as CSV. Saved views sit as tabs after "All experts"; columns are remembered per person; "Total N records · Page x of y" with a page size at the top right. Clicking a name opens the side panel (facts, jobs with stage controls, latest activity) with "Open full profile". |
| **Expert page** | Tiles (status, open jobs, documents signed, last activity) and tabs: Profile (everything incl. expert_details, editable owner / outreach / next action / came from / do not contact), **Pipelines** (add to a job; per job: stage with required reject reason, owner, track, next action and due, contract dates), **Timeline** (expert_activities and the audit log, by day; add a note), Documents (status changes write the timeline), Referrals (outcome changes), Engagements & earnings (commission and earnings money-only), Applications (with sources), Submissions & placements. Every stage change writes the timeline and the audit log, keeps status in step (trigger), moves the expert's status (placed while a pipeline is Active) and adds an expected fee when the project has a fee rule for that stage. |
| **Applications** `/admin/applications` | Talent call (the internal "Talent call (FynoLabs)" job) / Job applications / All; New, Handled, All; search; mark handled or open (one or ticked); side panel with what they sent, then "Open full expert". |
| **Send emails** `/admin/campaigns` | Tiles; Campaigns, Templates (create, edit, delete), Send log, Suppressed. New campaign: who (saved view, Experts filters, a job or project with a stage, a group, people picked on Experts) → check who gets it (no email, do not contact incl. other addresses of do-not-contact records, unsubscribed, suppressed are skipped with the reason) → the email (template, merge fields, optional follow-up) → draft. Campaign page: edit the draft, approve, cancel, recipients by status, preview. **Send** says "Email isn't set up yet" (and stays off even then until the unsubscribe page exists). |
| **Send referrals** `/admin/send-referrals`, **Sent referrals** `/admin/referrals` | Platform / project / link (the saved referral link fills in), or a partner's name; method (sign-up link, their form, profile shared, introduction, other; referral email once email is set up); personal note; people by search, a group or picked on Experts (badges: do not contact, no email, no consent, already referred); preview to copy. Profile shares and introductions need consent on record, or the "they agreed" box, which records it on the timeline. Never do not contact; the same place within 30 days is skipped unless repeated on purpose. Sent list: tiles (sent, opened, clicked, working), outcome tabs, filters, bulk outcome with the partner's date; outcomes write the timeline and move the linked pipeline forward. |
| **Groups** `/admin/groups` | Active / inactive; new group; side panel then the group page: rename, status, add by pasted emails (linked to the expert with that email) or by finding experts, remove, delete (admins), Email them, Refer them. |
| **Fees** `/admin/fees` | Admins and finance. Tiles (to invoice, invoiced, overdue, paid, per currency); To invoice, Invoiced, Paid, Void, All (project and month filters, mark invoiced / paid / void, one or ticked; paid and void are final), Totals (by project, payer, month), Fee rules (one per project or track; after saving, add fees for people already past the stage), Earnings (by month, every row, engagements). |
| **Job radar** `/admin/jobs/radar` | New, Approved, Discarded, Published; search, platform, keyword; approve, discard, restore (one or ticked); **Publish as job** makes a hub job as an internal draft (apply link with the referral, company, the listing's pay in the internal rate note); side panel with the apply link. Scan settings shown read-only (scans still run in the FynoLabs admin). The job's Details tab gains the FynoLabs posting fields: company (internal), badge, apply link, project and track, ask for GitHub, pay unit (money). |

Per-section access: `team_members.sections` (the FynoLabs module keys: profiles, referrals, send-referrals, posted-jobs, job-radar, fees) limits a member to those modules (empty = what the role allows; admins everything), in the menu and on the server. No new tables: everything uses migration 0006. Not yet: sending (campaigns, referral emails), drag and drop on the boards, uploading documents from the hub, running a radar scan from the hub.

The rest of the original list:

The data and the rules are in place (Phase 3a); these screens put them in front of the team, with the same list / board / side panel patterns as Experts. Every save sets `updated_by` to the person, so the FynoLabs sync then leaves that record alone.

### Done (24 Nov 2026): CRM and operations

Matched screen by screen to the Lovable admin (`Main Website - FyonLabs/src/pages`). Clicking a row opens a side panel first, with "Open full …"; stacked sections and tabs, no side-by-side layouts, except the expert and account record pages, which use three panels (fields | activity | up next) from 1280px (Prashant, 27 Nov 2026, GHL-style); the sidebar lists about ten modules and each module's pages are tabs in the top bar; page-size empty states on main pages, one-line ones below.

| Screen | Status | What it does |
|---|---|---|
| **Dashboard** `/admin` | Done | Twelve tiles: the hub's (experts, jobs taking applications, open slots, waiting on partners, active placements) and the FynoLabs admin's (new to review, in a job pipeline, active experts, platforms, open messages, referrals sent, visitors in 30 days); then jobs taking applications, experts by status, open requirements, waiting on partners, active placements, applications / messages / referrals over 30 days, and recent activity. |
| **Co-founder view** `/admin/overview` | Done (14 Dec 2026) | Admins only. Growth this week with trend lines and the change on last week, money (money roles), "Needs a founder today", the expert funnel, partners by stage with fill rate and concentration, projects against target, team, recent activity. See Design system → Co-founder view. |
| **My work** `/admin/my-work` | Done | Today's list (India time): follow-ups due (own accounts' next steps, contacts' follow-ups, experts' and pipelines' next actions), calendar, to screen, prospects ("Contacted" sets a follow-up in 3 days), no reply, referral links, documents. Admins pick anyone, or Everyone. |
| **Accounts** `/admin/accounts` (+ `[id]`) | Done | Table (stage, then due date) or board (Not contacted, Contacted, Talking, Pilot & active, Parked); tabs Pipeline / Due now / Parked / All; filters type, stage, owner, line, tag, search; side panel; **list tools (27 Nov):** tick rows for the bulk bar (change stage, assign owner, priority, add or remove tags, export CSV, delete for admins), saved views as tabs after the built-in ones (shared with the team), Columns picker (remembered per person), "Total N records · Page x of y" with 25 / 50 / 100 per page; account page with Overview (next step and details), People (add, link, unlink), Activity (log note, email, call, meeting, LinkedIn, task; stage changes logged), Calendar, Jobs & projects (jobs, projects, requirements, referrals). `/admin/partners` redirects here. |
| **Leads** `/admin/leads` | Done | Contacts: person, role, account, stage bar, email / profile, source, next follow-up; tabs Open / Won / Lost / All; filters; board by stage; side panel with edit, link to an account, delete (admins). **List tools (27 Nov):** bulk bar (change stage, change type, set or clear the follow-up, link to an account, export CSV with emails masked for roles that can't see contacts, delete for admins), saved views as tabs, Columns picker, paging. Leads have no owner or tags in the data model, so those bulk actions aren't offered. |
| **Calendar** `/admin/calendar` | Done | Agenda (overdue, 14 days), week and month, India time; kind filter and "Only mine"; events plus read-only next steps, follow-ups and job closing dates; Unscheduled list; create, edit, mark done (a call or meeting with an account is logged there), delete (admins); someone new on their side joins Leads at Call booked. |
| **Platforms** `/admin/platforms` (+ `[id]`) | Done | Tabs All / Platforms / Agencies / No referral link; referral link (copy), jobs page, logo (upload or address), status, notes, reference links; linked accounts and projects; referrals by outcome and the people referred (read only). |
| **Projects** `/admin/projects` (+ `[id]`) | Done | Tabs Active / Planned / Paused or closed / All; project page with facts, People / Achieved / Per week / Target reached, and tabs Pipeline (by stage, 12 weeks), People, Roles (link, unlink), Team, Tracks, Documents, Fee rules (admins and finance only), Partner reports, Details (edit, rules as JSON, delete). |
| **Messages** `/admin/messages` | Done | Tabs All / Open / Handled, search; panel with the message, mark handled / open, reply with saved drafts, previous replies. Sending is off until email is set up ("Email isn't set up yet"): copy, open in the email app, "I sent it" records the reply. |
| **Analytics** `/admin/analytics` | Done | 7 / 30 / 90 days or a date range: visitors, page views, applications, messages; visitors per day by source; applications and messages per day; sources; top landing pages, pages and referrers. |
| **Settings** `/admin/settings` | Done | Email replies (company context, writing style, links, sign-off; starters until saved) and the way to Team & access. Job radar settings live with Job radar. |

Access: each module has a section key (`src/lib/auth/sections.ts`); a team member whose `team_members.sections` is filled in only opens those (the FynoLabs keys count: `leads` opens Accounts, Leads and Calendar, `contact` opens Messages). Editing is admins and recruiters; deleting is admins; fee rules are admins and finance; viewers read with contact details masked.

Still to do on these screens: editing a member's sections on Team & access, drag and drop on the boards (a stage select for now), "Add people" to a project (with the pipeline screens), AI reply drafts.

### The rest of Phase 3b

| Screen | What it shows and does |
|---|---|
| **Companies** `/admin/companies` (today's Partners, grown) | Every company with kind, owner, stage chip, next step, due date chip, best route, tags; table and board by stage; side panel with contacts, activity log (note, call, meeting, email, stage), projects, requirements, jobs and referrals; log an activity; change stage (writes an activity). |
| **Contacts** | People at companies: role, stage, source, email / LinkedIn, next follow-up; filters by company, stage and follow-up due. |
| **Calendar** | One timeline of calls, meetings, follow-ups, deadlines, tasks and posts in India time, beside companies' next steps, pipelines' next actions and job closing dates; mark done (logs it on the company). |
| **Pipelines** | Per job and per project: board by stage (Applied, Shortlisted, Proposed to client, Selected, Documents sent, Signed, Active, Ended, Rejected) with owner, track, next action and reject reason; moving a card writes the timeline; documents due by stage. |
| **Expert page** | Already shows the pipeline stage, timeline and outreach fields; next: edit owner, outreach, next action; documents (send, signed, withdraw); engagements and (money roles) earnings and commission. |
| **Projects** | Code, kind, status, company, platform, target and pace, tracks, team with roles and capacity, rules, documents, fee rules (money roles). |
| **Platforms and referrals** | Platforms with referral links; send referrals (one or a group); sent referrals with method, outcome, opens and clicks; referral groups; referral fees (money roles). |
| **Campaigns** | Templates; bulk emails with approval, follow-up, recipients and their status; the email log; suppressed addresses. |
| **Messages** | Contact-form messages and replies, with drafts; mark handled. |
| **Job radar** | Roles found on other platforms with matched keywords and status; publish one as an internal job. |
| **Analytics** | Visitors and page views per source per day, top pages. |
| **Saved views** | Translate the copied FynoLabs views (`fynolabs_experts`, `fynolabs_submissions`) into hub views. |

## Decisions needed

1. **Expert-facing brand and domain:** FynoLabs (jobs.fynolabs.si stays the public address) or Xocket Data Labs.
2. **Admin address:** for example, hub.fynolabs.si.
3. **ops.xocket.sh:** keep delivery operations (pods, the 4-level review, timesheets) in the existing ops app and connect to it, or bring it into this platform in a later phase.
4. **Engine ownership:** Prashant needs owner access to the Neon project before production.

## Sources

- Notion: [Views, filters, sorts & groups](https://notion.com/help/views-filters-and-sorts); [When to use each type of database view](https://www.notion.com/en-gb/help/guides/when-to-use-each-type-of-database-view)
- Zoho CRM: [Managing module views](https://help.zoho.com/portal/en/kb/crm/customize-crm-account/managing-module-views/articles/module-views); [Creating Kanban views](https://help.zoho.com/portal/en/kb/crm-v2-1/customize-crm-account/managing-module-views/articles/crm-v2-kanban-views)
- GoHighLevel: [Smart Lists in Opportunities](https://help.gohighlevel.com/support/solutions/articles/155000007734)
- Mercor: [Talent docs glossary](https://talent.docs.mercor.com/support/glossary); [AI interview](https://talent.docs.mercor.com/support/ai-interview)
