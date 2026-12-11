# SPCF Class Scheduler

### College Timetable & Auto-Scheduler

A zero-backend scheduling workspace for a college department. It turns sections, professors, rooms, and availability into a conflict-free weekly timetable, then publishes the result as a static site that anyone can browse, search, and personalize.

[**Live Demo →**](https://hannicode.github.io/Class-Scheduler/)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white&style=flat-square)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white&style=flat-square)
![Vanilla JavaScript](https://img.shields.io/badge/Vanilla_JavaScript-F7DF1E?logo=javascript&logoColor=111&style=flat-square)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?logo=github&logoColor=white&style=flat-square)

![App Screenshot](./screenshot.png)

## Key Features

### Smart Auto-Scheduler

- Three-step guided wizard: configure sections and meeting patterns, generate a draft, then preview and apply.
- Supports 1×/week blocks and 2×/week paired days (M/W, T/Th, F/S), keeping both sessions at the same time in the same room.
- Matches LAB classes to Computer Lab rooms and LEC classes to Lecture Rooms.
- Enforces professor availability and detects room, professor, section, and course conflicts.
- Respects existing saved classes, includes an optional lunch break, and defaults to a 7:30 AM–8:30 PM school-hours window.

### Multi-View Timetable Explorer

- Interactive weekly grid (7:00 AM–9:00 PM) with 30-minute rows and exact minute-level class geometry.
- Section view with a year-grouped, auto-hiding drawer, plus My Timetable, All Classes, By Professor, and By Room.
- Live search, workload stats, conflict badges, and click-to-edit class blocks.
- Share a section as a read-only compressed link, or export `.ics` and print-ready PDFs.

### Zero-Backend Data Management

- Full CRUD for sections, professors, subjects, rooms, and classes, persisted in `localStorage`.
- JSON export/import, per-tab bulk CSV import, and a randomized SPCF demo-term generator.
- Reader data never leaves the browser — no account, database, or upload.
- Works from `file://`, a USB stick, or GitHub Pages.

### Modern Tactile Bento UI

- Warm beige light mode, slate dark mode, and four school color themes, including SPCF Blue & Gold.
- Crisp 1px hairlines, soft ambient shadows, rounded bento cards, and Apple-inspired spring motion.
- Click-to-edit header labels and class cards, day pills, live counts, and clear empty states.
- Print-ready timetable and personal-schedule exports.

## How to Run Locally

No `npm install`, bundler, or database is required.

1. **Clone the repository**

   ```bash
   git clone https://github.com/hannicode/Class-Scheduler.git
   cd Class-Scheduler
   ```

2. **Open the reader or start the admin app**
   - Reader: open `index.html` directly in a browser.
   - Admin scheduler: run `node server.js` (Node.js 22+ recommended).

3. **Use the app**
   - The reader works immediately from the file.
   - The admin server prints a local URL such as `http://127.0.0.1:8000/timetable`; open it in your browser.

Optional checks:

```bash
npm test             # 45 Node checks
npm run test:browser # headless Chrome boot test
```

## Project Structure

```text
Class-Scheduler/
├── index.html              # Published reader site (open directly)
├── schedule.html           # Same reader site for legacy links
├── availability.html       # No-login professor availability form
├── assets/                 # Generated reader CSS and JS
├── reader/
│   ├── core.js             # Reader document, storage, sharing, stats
│   ├── timetable.js        # Shared timetable geometry model
│   └── demo.js             # Randomized demo-term generator
├── data/                   # Source-of-truth CSV data
├── server.js               # Local Node server and page routes
├── solver.js               # Greedy + local-search scheduler
├── pages.js                # Admin HTML and timetable renderers
├── data.js                 # CSV data loading and writes
├── csv.js                  # CSV parsing and atomic file writes
├── validate.js             # Form validation rules
├── import.js               # Import diffing and merging
├── publish.js              # GitHub Pages publishing
├── backup.js               # Backup and restore
├── availability.js         # Availability-code parsing
├── web/
│   └── app.css             # Admin shell styles
├── test.js                 # Node test suite
├── browser-test.mjs        # Headless Chrome harness
├── build-site.mjs          # Rebuilds the published static assets
├── test-fixtures/sample/   # Sample department used by tests
└── docs/                   # Architecture decisions and project docs
```
