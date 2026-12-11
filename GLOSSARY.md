# Class Scheduler

A scheduling tool for one college department. Staff plan a term in the admin app; readers open the published static site to browse, search and keep a personal timetable.

## Language

**Reader site**:
The published static pages that need no server — the timetable, the browser-local Manage Data editor, and the availability form.
_Avoid_: front end, client, published site

**Reader document**:
The professors, sections, subjects, rooms and assignments one browser holds for the reader site. It is what the reader loads at start and saves on every edit.
_Avoid_: local data, browser data, state, store

**Seed**:
A **reader document** published with the **reader site**, used only when the browser has no saved **reader document** of its own.
_Avoid_: published data, SCHEDULER_SEED, default data

**Share payload**:
One section and its assignments, enough to render a read-only timetable without the rest of a **reader document**.
_Avoid_: shared timetable, share data

**Share token**:
The URL-safe encoding of a **share payload**, carried in the `#share=` part of a reader link.
_Avoid_: share code, share hash

**Demonstration term**:
A randomized, conflict-free **reader document** generated to fill a **reader site** that has neither a saved **reader document** nor a **seed**.
_Avoid_: sample data, demo dataset, generated schedule

**Timetable view model**:
The shared calculation that turns a grid and timed items into days, slots, columns, blocks and bands, with both CSS grid rows and one-pixel-per-minute offsets. The admin HTML adapter and the reader DOM adapter render it; neither recomputes geometry.
_Avoid_: timetable component, grid builder, layout helper
