# College & University Class Scheduler

A zero-backend scheduling workspace for any college, university, or department. Turn sections, professors, rooms, and availability into a conflict-free weekly timetable, then publish it as a static site that anyone can browse, filter, and personalize.

[**Live Demo →**](https://hannicode.github.io/Class-Scheduler/)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white&style=flat-square)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white&style=flat-square)
![Vanilla JavaScript](https://img.shields.io/badge/Vanilla_JavaScript-F7DF1E?logo=javascript&logoColor=111&style=flat-square)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?logo=github&logoColor=white&style=flat-square)

![App Preview](./screenshot.png)

## Features

### 3-Step Smart Auto-Scheduler

- Guided wizard: set sections and meeting patterns, generate a draft, then preview and apply.
- Supports 1×/week blocks and 2×/week paired days (M/W, T/Th, F/S), keeping both sessions in the same slot and room.
- Matches LAB classes to computer labs and LEC classes to lecture rooms.
- Enforces professor availability and checks for room, professor, section, and course conflicts before anything is saved.

### Multi-View Timetable

- Interactive weekly grid with 30-minute rows and minute-accurate class blocks.
- Browse by Section, Professor, Room, or your own Personal Timetable.
- Section view groups classes by year level in an auto-hiding drawer.
- Live search, workload stats, conflict badges, and click-to-edit class cards.

### Zero-Backend Storage

- Full CRUD for sections, professors, subjects, rooms, and classes, persisted in `localStorage`.
- JSON export/import and per-tab bulk CSV import.
- Shareable URL links that compress a timetable into the hash.
- Randomized demo generator with universal department codes (CS, IT, IS, ENG, BA).
- No account, database, or upload — data stays in the browser.

### Tactile Bento UI

- Warm beige light mode, dark mode, and four accent themes, including Royal Blue & Gold.
- Click-to-edit institution header and term label — type your school name and it is saved locally.
- Crisp 1px hairlines, soft ambient shadows, rounded bento cards, and spring motion.
- Print-ready PDF export for the full timetable and personal schedules.

## Getting Started

1. **Clone the repository**

   ```bash
   git clone https://github.com/hannicode/Class-Scheduler.git
   cd Class-Scheduler
   ```

2. **Open the app**

   Open `index.html` in any modern browser. No install, build step, or server is required.

3. **Make it yours**

   Click the header title and term label to enter your institution, then use **Manage Data** to add your sections, professors, rooms, and classes.

Optional checks:

```bash
npm test             # Node test suite
npm run test:browser # headless Chrome boot test
```
