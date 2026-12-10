# Class Scheduler

A small local web app that builds a college timetable. It places course
sections into rooms and time slots while respecting room capacity, room clashes,
instructor clashes, course clashes, each professor's availability, and each
professor's section limit. It also tries to keep classes inside the hours each
professor prefers.

Everything runs on your own machine. There are **no dependencies** — no
`npm install`, no build step, no database. The admin app reads and writes plain
CSV files in the `data/` folder, so you can always open them in a text editor.
The published reader site is a separate, self-contained page: visitors add their
own timetable data through its **Manage Data** tab, and it is saved in their
browser's `localStorage`. The admin side starts empty — no sample college,
professors, courses or rooms in `data/` — while the published reader site
generates a realistic SPCF demo term the first time a browser opens it.

---

## Quick start

1. Install [Node.js](https://nodejs.org) (this project was built on Node 26).
2. Open a terminal in this folder.
3. Run:

   ```powershell
   node server.js
   ```

4. Your browser opens at `http://127.0.0.1:8000/timetable`.
5. Press `Ctrl+C` in the terminal to stop the server.

If port 8000 is busy, the server tries the next port and prints the address it
actually used.

---

## The flow

The sidebar is the flow, in four numbered steps:

1. **Data** — add sections, professors, subjects, and rooms. Type them in, or
   import a CSV from a spreadsheet. Set the teaching grid (days and hours), and
   paste back any availability codes professors send you.
2. **Generate** — the solver runs in the server and takes up to ~5 seconds.
   Locked classes stay put; everything else is placed around them.
3. **Review** — save the result as a **draft**, inspect it, click classes to
   lock them, and regenerate. Named **versions** are checkpoints you can
   restore.
4. **Publish and share** - publish the draft: it writes `schedule.csv`, builds
   the static reader site (`index.html`, `schedule.html`, `availability.html`,
   `assets/`), commits those files and pushes. Readers need no login and no
   server. A published schedule is offered once as a starting point; readers
   can then keep and edit their own copy in the browser.

A generated preview lives only in the server's memory. Press **Save as draft**
to write it to `data/drafts/current.csv`; nothing becomes visible to readers
until you press **Publish**. A bad run can never destroy a good timetable.

---

## Draft, publish, versions

The app keeps three states:

| State | Where it lives | Who sees it |
| --- | --- | --- |
| **Preview** | server memory | you, until you save or discard |
| **Draft** | `data/drafts/current.csv` | only you — the working copy |
| **Published** | `schedule.csv` | readers; this is the real timetable |

**Publishing** copies the draft to `schedule.csv`, saves a named snapshot, builds
the reader site and pushes it. A pre-flight checklist warns about unplaced
sections, deleted rooms, missing settings and git problems; warnings never stop
you. If the push cannot finish, the page shows the exact commands to run by
hand.

**Locking.** On the draft timetable, click a class (on the grid or in the table)
to pin it. Generate again: locked classes stay exactly where they are, and the
solver rebuilds everything else around them. Click again to unlock. Locks are
re-checked every time — if a room is deleted or a professor's availability
changes, a lock that no longer fits is dropped with the reason shown, rather
than forcing an impossible schedule.

**Versions** are named snapshots under `data/schedules/`. Publishing creates one
automatically. You can also save one at any time from the Versions page, and
restore it into the draft later. Restoring clears locks; the published
timetable is not touched until you publish again.

---

## What the solver guarantees

Hard constraints (it never breaks these):

| Constraint | Meaning |
| --- | --- |
| Room capacity | A section only goes into a room with at least as many seats |
| Room clash | Two sections cannot share a room at the same time |
| Instructor clash | One person cannot teach two sections at once |
| Course clash | Two sections of the same course cannot run at the same time |
| Availability | A section must fit inside its professor's available days and hours |
| Section limit | A professor never gets more than `max_sections` |

Soft preferences (it tries, but can't always succeed):

- Classes inside a professor's preferred days and hours.
- Earlier days and earlier start times.
- The smallest room that fits.

When a section cannot be placed, the preview explains the exact reason (no room
big enough, no free slot inside the availability window, the section limit, or
every remaining slot clashing with something else).

---

## Files

| File | Purpose |
| --- | --- |
| `server.js` | Starts the local web server and routes each page |
| `solver.js` | Greedy placement + local search, plus "why unplaced" answers |
| `pages.js` | All the HTML, including the timetable renderer |
| `data.js` | Reads and writes the CSV data |
| `csv.js` | CSV parsing and safe (atomic) file writing |
| `validate.js` | Rules that decide whether a form may be saved |
| `import.js` | Parsing, merging and diffing an imported CSV |
| `backup.js` | The one-file backup and its restore |
| `site.js` | Builds the static reader site (`index.html`, CSS, JS) |
| `reader/` | Reader source, concatenated into `assets/site.js`; never shipped as modules |
| `publish.js` | Pre-flight checks, git commands and the Pages address |
| `availability.js` | Parses the codes professors send and saves them |
| `upload.js` | Reading a file out of a form |
| `test.js` | The checks behind `npm test` |
| `browser-test.mjs` | The boot harness behind `npm run test:browser` |
| `build-site.mjs` | Rebuilds the published reader site behind `npm run build:site` |
| `test-fixtures/sample/` | The realistic sample department used only by the tests |
| `web/app.css` | Styling for the app shell |
| `data/` | Your data — this is the source of truth |
| `data/drafts/` | Private working draft and locks (not committed) |
| `data/schedules/` | Named snapshots and their index |
| `schedule.csv` | The published schedule |
| `index.html` | The published reader site |
| `schedule.html` | The same reader site, so old links keep working |
| `availability.html` | The no-login availability form for professors |
| `assets/site.css` | Styles for the reader site |
| `assets/site.js` | Tabs, search, personal builder, calendar, and the browser-local Manage Data editor |

The app writes each CSV safely: a temporary file is written first, the previous
version is kept as `.bak`, and only then does it replace the original.

`npm test` runs the Node checks. `npm run test:browser` boots the published
reader page in headless Chrome and exercises the first visit, reload, demo
generation, sharing, availability and the mobile grid. Set `CHROME_PATH` if
Chrome is not in a standard location. `npm run build:site` rebuilds
`index.html`, `schedule.html`, `availability.html` and `assets/` from `data/`
and the saved schedule.

---

## Starting empty

The repository ships with an empty timetable: `data/sections.csv` and
`data/rooms.csv` contain only their headers, and the `data/professors/` and
`data/subjects/` folders are empty. The reader site therefore opens on a clean
"No classes yet" state.

You can fill it in two ways:

- **Admin app (CSV):** edit the files in `data/` directly, use **Data** in the
  admin app, or import a spreadsheet. This is the source of truth for the
  solver and for what gets published.
- **Published reader site (browser):** open the **Manage Data** tab and add
  professors, subjects, rooms and classes through its sub-tabs and modals. This
  data is saved in `localStorage` in that browser only. It is never uploaded.

A browser that has never saved reader data starts with a freshly generated
**SPCF CCIS demo term**: 6–8 sections spanning all four year levels, 8–12
professors, 6–10 rooms and an 18-course subject pool. Each section receives 4–6
subjects, mixing weekly 3-hour lab blocks with paired 1.5-hour lectures, and
every meeting is placed conflict-free while respecting professor availability
and room type. It fills the Timetable, My timetable, All classes, By professor
and By room views, and every row is editable in **Manage Data**.

If you publish a schedule, the published timetable seeds that first visit
instead. After that, the browser's own saved copy wins, so returning visitors
are never overwritten. Use **Generate Random Demo Data** in **Manage Data** to
replace the demo with a brand-new randomized semester at any time (with a
confirmation when data already exists), **Export JSON** to keep a backup,
**Import JSON** to move a timetable to another browser, and **Reset all data**
to start over. The larger sample department used by the test suite still lives
in `test-fixtures/sample/`.

---

## Manage Data on the reader site

The published page has seven tabs: **Timetable**, **My timetable**, **All
classes**, **By professor**, **By room**, **Manage Data** and **Auto-Generate**.
Each has its own address (`#timetable`, `#my-timetable`, `#all-classes`,
`#professors`, `#rooms`, `#manage-data`, `#auto-generate`), so a shared or
refreshed link reopens the same view. Timetable is the default.

**Manage Data** is a tabbed workspace: **Sections**, **Professors**, **Subjects**,
**Rooms** and **Class Schedules** each carry a live count, and only the selected
sub-tab is shown. A compact toolbar in the corner keeps **Export JSON**, **Import
JSON**, **Generate Random Demo Data** and **Reset all data** out of the way.

Each sub-tab is one elevated card with a live search box, **Import CSV** and an
**+ Add ...** button. Add and Edit open a centered modal with a blurred backdrop;
saving, pressing Escape or clicking outside closes it. Tables use generous rows,
subtle hover highlights, day pills for professor availability, formatted time
badges and quiet Edit/Delete actions. Empty states tell the reader what to do
next.

| Sub-tab | CSV columns |
| --- | --- |
| Sections | `Name, Program, Year, Term` |
| Professors | `Name, Days, StartTime, EndTime` |
| Subjects | `Code, Name, Professor` |
| Rooms | `Name, Capacity, Type` |
| Class Schedules | `Section, Subject, Professor, Room, Day, StartTime, EndTime, ClassType, Category` |

Professor days can be separated by commas, semicolons or pipes. Times accept
24-hour or AM/PM values. Import CSV adds every valid row to this browser's data,
skips duplicates and conflicts, and reports the added and skipped counts in the
status line.

Rooms carry a **Room type** — **Lecture Room** by default or **Computer Lab** —
so the Auto-Generate wizard can match LAB classes to lab rooms. The type is also
shown in the Rooms table and in the By room view.

Every row in each table has **Edit** and **Delete**. A class immediately appears
in Timetable, All classes, By professor and By room. Deleting a section also
deletes its classes. A class with no professor is shown as **FACULTY TBD** and
skips the availability check. Delete asks for confirmation first.

Time fields are dropdowns, not native browser pickers: they offer every
half-hour slot from 7:00 AM to 9:00 PM, so a class can never be saved with an
odd minute that the timetable cannot draw.

The forms refuse bad input instead of saving it:

- a class whose end time is not after its start time;
- a class that overlaps another class in the same section;
- a professor or room booked twice at overlapping times;
- a class outside the professor's available days or time window;
- duplicate section names, professor names, course codes or room names.

Two professors can still share a room only when their times do not overlap —
that is exactly the room-clash check. Professors with no saved availability are
treated as available at any time.

### Auto-generate schedules

**Auto-Generate** is a three-step wizard that builds a conflict-free draft in
this browser:

1. **Setup** — tick target sections (with **Select all**) and configure every
   subject per section: **LEC** or **LAB**, a **1x / week** single block (1, 1.5,
   2 or 3 hours) or a **2x / week** pair (**M/W**, **T/Th** or **F/S**, with equal
   sessions at the same time and in the same room on both days). Rule toggles
   cover professor availability, double-booking, LAB-to-Computer-Lab matching and
   a 12:00 PM–1:00 PM lunch break. The school-hours window defaults to 7:30 AM –
   8:30 PM.
2. **Generate** — the engine schedules the hardest classes first: LAB classes,
   paired 2x meetings and professors with tight availability. A 2x pair is only
   locked in when the exact time and room are free on both days. **Shuffle /
   Regenerate** re-runs the engine with fresh choices among equally valid slots.
   Anything that cannot be placed appears in the **Unscheduled / conflict report**
   with a specific reason, such as *No matching M/W, T/Th or F/S slot available
   for Prof. X* or *No Computer Lab free*.
3. **Preview and publish** — review the draft in the shared timetable grid with a
   section switcher and a summary banner. Choose **Append to existing schedule**
   or **Replace schedules for selected sections**, then **Apply to timetable** to
   save into localStorage and jump to the Timetable tab. Append keeps every other
   class intact; Replace clears only the selected sections' old classes first.

The wizard respects existing saved classes as well as the classes it places, so
a generated draft never double-books a room, professor or section. LAB classes
use rooms marked **Computer Lab**; LEC classes prefer **Lecture Room** spaces and
fall back to any room when no lecture room exists.

### Sections and the timetable

The Timetable tab is a split view. A slim **Sections** strip on the left expands
to a searchable list when you hover or focus it. On a phone the strip becomes a
tap-to-open **Sections** drawer above the schedule, so the grid keeps the full
width. Sections are grouped under **1ST YEAR** through **4TH YEAR**; each card
shows the section name, its program and its year badge, and the selected card is
highlighted in blue. The choice is remembered in this browser.

The main panel shows the selected section's full schedule, with its program,
year level and term underneath the heading. The layout is full-bleed with a
20px page gutter; the six day columns share the space evenly while the two
80px TIME gutters stay compact. The grid runs Monday to Saturday and 7:00 AM to 9:00 PM
in 30px half-hour rows, so the whole school day is visible without much
scrolling. Each class block shows the subject code, LEC/LAB and MAJOR/MINOR
badges, room, time range and professor.

The header carries a dark mode toggle and a color-theme menu. The institution
name and the term subtitle are click-to-edit inline labels; custom text is saved
in this browser, and an older `Fall 2026`-style title is migrated to the
current default automatically. The four themes are **SPCF Blue & Gold** (navy
with gold highlights), **Classic Indigo**, **Emerald Green** and **Crimson**.
Both choices are saved in this browser, and the page applies them before the
stylesheet loads so there is no flash of the wrong theme. Light mode uses a warm
beige/sand palette — oatmeal page, cream cards, sand headers and espresso ink —
with translucent green, blue, amber and purple Calendar-style class cards, dark
text and a 3.5px colour edge. Dark mode repaints the whole site in slate, with
translucent class blocks that keep their subject colors readable.

Visually the reader follows Apple's Human Interface Guidelines: an SF-style
system font stack, tight letter-spacing on large headings, tabular numerals for
times and stats, solid matte surfaces separated by 1px hairlines, ultra-soft
ambient shadows, and no gradients anywhere. The tab bar is an Apple segmented
control inside a frosted, sticky glass track; the Sections drawer and the sticky
day header are frosted too. Class blocks look like Calendar events with 8px
corners and capsule badges, while the stats are 14px squircle widgets using
Apple's green, blue and amber status colours. Motion uses Apple's
`cubic-bezier(.22, 1, .36, 1)` spring: class cards fade and scale in with a
25ms stagger, hover with a gentle lift, press in slightly, tabs fade-slide,
modals spring up and fade out, and the Sections drawer glides open with its
items easing in.

The schedule sits in an elevated card. Its TIME and MON-SAT header stays in place
while the grid scrolls, full hours use solid lines and half hours use dashed
ones. Every half-hour row is exactly 30px, so class blocks are positioned at one
pixel per minute and their edges land flush on the start and end time lines.
**Print / Save PDF** prints just the schedule in light mode and hides the
sidebar, tabs and theme controls; the translucent class fills and colour edges
are kept in PDF exports with `print-color-adjust: exact`.

A compact strip above the grid shows the number of **Classes**, the **Weekly
hours**, **Total units**, the **Busiest day** and a **Conflicts** badge. Units
follow the contact-hour rule: one lecture hour is one unit, and three lab hours
are one unit. The badge is green when nothing overlaps and turns amber if a room
or professor is double-booked, or if a professor is scheduled for more than 24
teaching hours in a week.

Click any class block on the grid to open a **quick edit** modal. Change its day,
start or end time, room or professor, and the modal warns you in real time if the
new slot overlaps another class or falls outside the professor's availability.
Saving writes straight to this browser's localStorage. The schedule toolbar
carries **Share link** and **Print / Save PDF**. Share link packs the visible
timetable into the URL, and opening that link shows a read-only copy with a
**Save a copy to my browser** button.

Every other tab uses the same elevated cards and theme tokens. Manage Data is a
sub-tabbed workspace with one card per data type, live counts, live search,
centered add/edit modals and per-tab CSV import. By professor and By room each
open with a selector and reuse the same full-width timetable, while All classes
is a searchable table with star buttons that feed My timetable.

### Export, import and reset

**Export JSON** downloads a single backup file with all five lists. **Import
JSON** replaces the browser's data after a confirmation. **Reset all data**
deletes everything saved in this browser; it does not touch any file on the
server. **Import CSV** inside each sub-tab adds rows of that one type without
replacing the rest. If an older backup has classes but no sections, those classes
are kept in an **Unassigned** section instead of being dropped.

The reader site never sends this data anywhere. Clearing your browser's site
data, or using Reset, is the only way to lose it — so export a backup first if
it matters.

---

## Importing from a spreadsheet

**Import & backup → Import.** Choose what you are importing, then upload a CSV
or paste it. In Excel: *File → Save as → CSV*.

You will see a diff before anything is written:

| | Meaning |
| --- | --- |
| **New** | In your file, not on disk yet |
| **Changed** | In both, with different values — the page shows each field |
| **Unchanged** | Identical, nothing to do |
| **Not in your file** | On disk but missing from the file |

Then pick one:

- **Merge** updates what was in the file and keeps everything else. This is the
  normal choice — a file with just `section_id,instructor` reassigns teachers
  without touching anything else.
- **Replace** makes the file the whole list, deleting rows it does not mention.

Only the id column is required. Columns you leave out keep their current values
on a merge, so partial files are the easy path. An import that would produce a
broken file — a missing course id, a duplicate id, an unknown day — is refused
as a whole, with the line number. Nothing is ever half-written.

---

## Backups

**Import & backup → Backups.** *Download backup* writes one JSON file holding
every CSV in `data/` (sections, rooms, grid, settings, one entry per professor
and subject, plus the draft and any saved versions).

Restoring is also two steps: choose the file, see which files would be changed,
added or removed, then confirm. A restore deletes data files that are not in the
backup, because that is what "restore" means — they are listed before you
confirm. Each file keeps a `.bak` copy of its previous version either way.

The zero-tech option still works: copy the whole `data` folder somewhere safe.

---

## Tests

```powershell
npm test
```

Thirty-six checks, no framework: the data folder is complete, every section
points at a real professor and subject, the solver places all 60 sections
without breaking a hard constraint, a locked section stays pinned, a professor's
available days are enforced, availability codes round-trip, the forms refuse
broken input, CSV survives commas and quotes, an import changes nothing until
it is applied, a backup restores exactly what it captured, a version round-trips
through its index, the reader site is static and complete, its page sections
stay out of the timetable styles, its tabs route by hash, its layout fills the
screen with compact shared cards, its dark mode and color themes are wired to
storage, its warm light mode, quick edit, workload strip, share link and print
are present, its Apple HIG typography, segmented navigation, frosted surfaces,
spring motion and gradient-free Calendar blocks hold together, class blocks sit
on exact 30px time lines with a 25ms stagger, the pre-flight
checklist blocks only a missing draft, every page answers, and the network
password protects editing while the published timetable stays public. It never
writes to the repo, so it is safe to run at any time.

---

## Data files

Every save rewrites these files. You can also edit them by hand.

### `data/grid.csv`

| Column | Example | Meaning |
| --- | --- | --- |
| `first_day` | `Mon` | First teaching day |
| `last_day` | `Sat` | Last teaching day |
| `start` | `07:00` | Earliest start |
| `end` | `21:00` | Latest end |
| `slot_minutes` | `30` | How finely starts are spaced |

### `data/rooms.csv`

| Column | Example |
| --- | --- |
| `room_id` | `R101` |
| `room_name` | `Room 101` |
| `building` | `Main Building` |
| `capacity` | `30` |

### `data/sections.csv`

One row per class meeting.

| Column | Example | Notes |
| --- | --- | --- |
| `section_id` | `CS101-L1` | Unique |
| `course_id` | `CS101` | Matches a subject file |
| `course_name` | `Introduction to Programming` | Shown on the timetable |
| `instructor` | `Dr. Amara Okafor` | Matches a professor's `name` |
| `capacity_needed` | `30` | Blank = subject default, then any room |
| `duration_minutes` | `90` | Blank = subject default |
| `allowed_days` | `Mon,Wed,Fri` | Blank = any day in the grid |

### `data/professors/<id>.csv` (one file per professor)

| Column | Example | Notes |
| --- | --- | --- |
| `professor_id` | `P101` | Also the file name |
| `name` | `Dr. Amara Okafor` | Sections match on this exact text |
| `preferred_days` | `Mon,Wed,Fri` | Soft preference |
| `preferred_start` | `08:00` | Soft preference |
| `preferred_end` | `16:00` | Soft preference |
| `availability_days` | `Mon,Wed` | Hard limit; blank = any day |
| `availability_start` | `07:00` | Hard limit |
| `availability_end` | `20:00` | Hard limit |
| `max_sections` | `4` | Hard limit; blank = no limit |

### `data/subjects/<id>.csv` (one file per subject)

| Column | Example | Notes |
| --- | --- | --- |
| `subject_id` | `CS101` | Matches a section's `course_id` |
| `course_name` | `Introduction to Programming` | Shown on the timetable |
| `default_duration_minutes` | `90` | Used when a section leaves duration blank |
| `default_capacity` | `30` | Used when a section leaves capacity blank |

### `data/settings.csv`

One row: what the published timetable says about itself.

| Column | Example | Meaning |
| --- | --- | --- |
| `school_name` | `Systems Plus College Foundation` | Shown in the heading |
| `term_label` | `Fall 2026` | Term used for stored sections and calendar exports; the reader header has its own editable subtitle |
| `term_start` | `2026-09-07` | Term dates, for reference |
| `term_end` | `2026-12-18` | Term dates, for reference |

---

## Command line flags

```powershell
node server.js                    # 127.0.0.1:8000, opens the browser
node server.js --port 9000        # start on another port
node server.js --no-browser       # do not open the browser
node server.js --budget 10000     # give the solver 10 seconds per generate
node server.js --data data-demo   # use another data folder (see below)
node server.js --lan              # listen on 0.0.0.0 (other devices on your network)
node server.js --lan --password "our-term-2026"   # choose the network password
```

`--data <folder>` points the app at a different data folder and keeps the
schedule it produces **inside that folder**, so a demo run can never overwrite
your real `schedule.csv`. Copy `data/` somewhere, run with `--data`, and the two
sets stay independent.

`--lan` exposes the app to your local network. The editing pages then ask for
one password; readers still open the published timetable with no login. If you
do not pass `--password` (or set `SCHEDULER_PASSWORD`), the server prints a
random one when it starts. Sessions last 12 hours and are kept in memory, so
restarting the server signs everyone out. The connection is plain HTTP, so use
this on a network you trust — the password stops accidents and casual visitors,
not a determined attacker.

---

## How the solver works

1. **Greedy**: sort sections by the hardest to place (most seats, then longest),
   and give each one the cheapest feasible slot. For each section it keeps only
   the few smallest rooms that fit — rooms are interchangeable apart from
   capacity.
2. **Local search**: move one section at a time to a different slot while that
   reduces the number of clashes.
3. **Restarts**: repeat with different random tie-breaks and keep the best
   result.

A time budget (5 seconds by default) keeps the page responsive. On a synthetic
test with 150 sections and 60 rooms it places every section in about 0.3
seconds with zero clashes.

---

## Troubleshooting

**The page does not load.** Check the terminal where you ran `node server.js`.
If it printed a different port, use that address.

**My change did not appear.** Every page reads the CSV files fresh, so a browser
refresh is enough. If you edited a CSV by hand, make sure the file is still
valid CSV.

**I want the previous version of a file.** The app keeps a `.bak` copy next to
each file it writes (for example `data/sections.csv.bak`).

**A professor's classes are outside their preferred hours.** That is allowed —
preferences are soft. The professor view flags them in amber. The usual cause is
`allowed_days` or the availability window leaving no better option.

**A section is never placed.** Open the preview: the "Not placed" table gives the
reason for each one.

---

## Publishing the reader site

**Publish** (step 4) does four things:

1. Writes `schedule.csv` — the published timetable.
2. Saves a snapshot under `data/schedules/` and marks it current.
3. Writes the reader site: `index.html`, `schedule.html` (the same page, so old
   links keep working), `availability.html` and `assets/`.
4. Stages only those files, commits them, and pushes `main`.

The reader site is plain HTML, CSS and a little JavaScript: the timetable grid,
all classes, a view by professor, a view by room, a **Manage Data** editor and an
**Auto-Generate** wizard, shown as separate tabbed views rather than one long
page. Each tab has its own address (`#timetable`, `#my-timetable`,
`#all-classes`, `#professors`, `#rooms`, `#manage-data`, `#auto-generate`), so a
shared or refreshed link opens the same view, with Timetable as the default.
Readers can click a class to quick-edit it, read the workload strip, share the
visible timetable as a read-only link, search the class list, tick classes to
build a personal week, copy a shareable link, download a `.ics` calendar file
and print just their own timetable. Dark mode and four color themes are saved in
the browser and shared by the timetable and availability pages. It has no login
and no server, so it works on GitHub Pages, on a USB stick, or by double-clicking.

A published schedule is embedded once as a starting point. A browser that has
never saved reader data adopts it and then keeps its own copy in `localStorage`.
A fresh install with an empty `schedule.csv` ships no starting data at all, so
readers see the empty state until they add something in **Manage Data**.

### Professor availability

`availability.html` is a second public page. A professor picks their name, ticks
the days they can teach, chooses a window, and gets a code like:

```
P101|Mon,Wed|09:00|17:00
```

With no professors saved in the browser and none in `data/`, the page shows an
empty state and links back to **Manage Data** instead of an unusable form. When
the browser has professors, it lists those first; otherwise it falls back to the
professors embedded from the published CSV.

They send that line to the registrar, who opens **Availability codes** (step 1),
pastes one or more lines, checks the before/after preview, and applies them. The
professor files then carry `availability_days` and the window; the next generate
treats both as hard limits. The page saves nothing itself, so there is no login
and no student data anywhere.

### Pre-flight checklist

Before publishing, the page checks the things that usually cause a bad publish:

- every section in the data is in the draft;
- every class and room in the draft still exists;
- instructors and course ids point at real files;
- school name and term are set;
- the draft is newer than the data;
- every lock still fits;
- the folder is a git repository with an `origin` remote, on `main`.

Only a missing draft blocks. Everything else is a warning, because the registrar
may know something the app does not. The page also tells you how many classes
would be published and how many are missing.

### Git and GitHub Pages

Publishing needs a git repository with a remote named `origin`, and credentials
that work without prompting. The page shows every command and its output. If
the push cannot finish, run the three commands shown on the page by hand:

```powershell
git add -- schedule.csv index.html schedule.html availability.html assets data/schedules
git commit -m "Publish Fall 2026 — 2026-09-01"
git push origin main
```

GitHub Pages only needs to be enabled once: repository **Settings → Pages →
Deploy from branch → `main` / root**. After that the site is at:

```
https://<your-username>.github.io/<repository>/
```

`schedule.html` keeps working, so links you shared before still open the
timetable.

### Reader site without git

**Reader site** (also step 4) rebuilds `index.html`, `schedule.html`,
`availability.html` and `assets/` from the published schedule without committing
or pushing. Useful for checking the result locally, or copying the files to a USB
stick.

---

## Project history

The first version of the solver was written in Python with a compiled
TypeScript front end. It was rewritten in JavaScript so the whole project —
solver, server and pages — uses one language and runs with nothing but Node.js.
