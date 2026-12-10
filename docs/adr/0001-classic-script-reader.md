# The reader ships as a classic script built from ES modules

The **reader site** must keep working from `file://` — GitHub Pages, a USB stick, or a double-click (README, "without a server"). Browsers block ES module imports over `file://`, so the published asset cannot be a module. The reader's source is still written as ES modules under `reader/`, and `buildSite` reads them, strips `export` keywords, and concatenates them in a fixed order into one classic script. The build asserts that the emitted `assets/site.js` contains no `import` or `export` tokens.

**Considered options**: keeping the source inside a template string and serializing functions with `.toString()` (rejected: it forces every helper to be self-contained and forbids backticks); shipping `<script type="module">` (rejected: it breaks the `file://` promise).
