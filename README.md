# 3D Periodic Table

An interactive periodic table as a desktop app, built with Tauri, React and
React Three Fiber. From above it looks like the ordinary flat table. Tilt it
and the lanthanides and actinides turn out to hang as pillars beneath their
marker cells, part of the table rather than two detached rows. Click any
element and its isotopes pop out toward you as cubes. Click an isotope to
see a model of the atom, with its proton, neutron and electron counts, its
natural abundance, and whether it is stable.

## About

While studying **Grade X Science**, the author, **Manish Majhi**, came
across a limitation of the modern periodic table is that the
f-block elements (the lanthanides and actinides) don't actually fit in
its main body, and are instead pulled out into two detached rows floating
below it. The table that every student memorizes isn't, strictly, complete
in two dimensions.

That footnote stuck with Manish. The periodic table has been revised
before: Henry Moseley refined Mendeleev's original ordering by arranging
elements by atomic number instead of atomic weight, resolving several
inconsistencies Mendeleev's version couldn't. In that same spirit — taking
a real, named limitation of the current table and designing around it
rather than around it — Manish built this project to fit the f-block
elements into the main body itself, by using the third dimension: the
lanthanides and actinides hang as pillars beneath their marker cell,
reachable from the flat 2D layout everyone already recognizes, rather than
being relegated to a separate strip underneath it.

## What it needs

- **Node.js** 20.19 or later (22.12 or later on the 22 line), for Vite.
- **Rust** 1.92 or later, through [rustup](https://rustup.rs).
- **The Tauri prerequisites for your system.** On Windows that is the
  WebView2 runtime, which Windows 10 and 11 already have, and a linker:
  the Microsoft C++ Build Tools for the usual `x86_64-pc-windows-msvc`
  toolchain, or MinGW-w64 for `x86_64-pc-windows-gnu`. macOS and Linux need
  what Tauri's [prerequisites page](https://tauri.app/start/prerequisites/)
  lists; this app has only been built and tested on Windows.
- **Google Chrome**, only for `npm run test:browser`.

## Install and run

```sh
npm install
npm run tauri dev       # the app in its window, reloading as you edit
```

The first `tauri dev` or `tauri build` compiles a few hundred Rust crates
and takes several minutes; later ones take seconds. `npm run dev` serves
the same page at http://localhost:1420 for a browser.

## Build

```sh
npm run tauri build
```

This builds the page into `dist/`, then the app, then an installer:

- `src-tauri/target/release/periodic-table-3d.exe`, the app itself;
- `src-tauri/target/release/bundle/nsis/3D Periodic Table_0.1.0_x64-setup.exe`,
  the installer, about 5 MB. On a machine without WebView2 it downloads
  and installs it first, which is Tauri's default.

Built with the GNU toolchain, the exe needs `WebView2Loader.dll`, which the
build puts beside it and the installer installs with it; with MSVC the
loader is linked in. `npm run tauri build -- --no-bundle` skips the
installer.

## Using it

- **Drag** to orbit, **scroll** or **pinch** to zoom, on a touchpad or a
  touchscreen. Drag the view upward to tilt it: the pillars fade in once
  the table is tilted far enough.
- **Click** an element to pop out its isotopes, then click an isotope to see
  its atom. **Escape** or the Back button steps back one level.
- **Keyboard:** Tab into the table, arrow keys to move between elements (up
  and down land on the nearest group in the next period), Home and End for
  the ends of a period, Enter to open. The lanthanides and actinides are
  listed after the main table, so the keyboard reaches them without tilting.
  A screen reader hears each element and isotope announced.
- **Addresses:** the page's address follows what you open. `/element/Fe`
  opens iron's isotopes; `/element/Fe/isotope/56` opens the iron-56 atom;
  the symbol is not case-sensitive. The desktop window has no address bar,
  but reloading it (F5) reopens the same view, and in a browser under
  `npm run dev` the addresses can be typed and shared.

## Tests

```sh
npm test                 # 106 tests, a few seconds, no browser
npm run test:browser     # builds the page, runs 28 checks in headless Chrome
npm run test:app         # the same 28 checks inside the built app (Windows)
```

`npm test` uses Node's built-in runner and covers the parts that decide
things: where every element sits on the floor and in the pillars, the
spacing between them, the keyboard movement through the grid, how the
isotope cubes are arranged, the camera's limits, which isotopes each element
shows and what they say, how an abundance is written, what a click can
land on, that closing a view frees its GPU memory, which addresses open
what, and that every font a label is drawn in is loaded first.

The browser suite needs Chrome and prints `SKIP` without one, which is why
it is separate. It serves a production build with `vite preview` and uses
it the way a person would: real mouse clicks computed from where each
element is drawn, real key presses, addresses. It then reads the answer
from the page, counts WebGL textures and buffers to check nothing leaks,
checks the blur behind an open element and the fonts the labels were drawn
in, and refuses any request that leaves the app. Checks named
`regression:` each guard a defect that was once in the app; `review.md`
says which.

`npm run test:app` runs the same checks against
`src-tauri/target/release/periodic-table-3d.exe`, so build it first. It
starts the app with its WebView2 DevTools port open and a throwaway
profile, and drives the real window. It prints `SKIP` off Windows or
without a build. Work files for both go in `.cache/`.

## Where the data comes from

Everything an element's panel states is generated, not typed:

| Fact | Source |
| --- | --- |
| Which isotopes occur naturally, and how abundant they are | NIST, *Atomic Weights and Isotopic Compositions for All Elements* |
| Whether a naturally occurring isotope is stable | Majority of IAEA LiveChart, NUBASE2020 and Wikipedia's *List of nuclides*: radioactive only if two of the three report a measured decay |
| The longest-lived isotope of an element with no natural ones | Majority of IAEA LiveChart, NUBASE2020 and PubChem |

`node tools/gen-isotope-data.mjs` fetches the sources (cached in
`tools/.cache/`) and writes `src/data/isotopeData.js`; `--check` reports
whether the committed file is current. The script explains each rule.
"Naturally occurring" is not the same as "stable": uranium-238,
potassium-40 and 32 others occur in nature and are radioactive, and the app
says so. Three isotopes are counted radioactive by only one source (Kr-78,
Xe-124, Ba-130). They are shown as stable, and the generator prints them
each time it runs.

Hydrogen's three isotopes and a few notable radioactive ones (carbon-14,
cobalt-60, iodine-131, technetium-99, uranium-235 and -238, plutonium-239)
have hand-written descriptions in `src/data/isotopes.js`.

Two things are simplified on purpose. The atom model fills electron shells
2, 8, 18, 32 in order, which is right up to argon and not beyond it. The
nucleus is drawn with at most 50 spheres, in the right proportion of
protons to neutrons. A few category assignments at the
metal/metalloid boundary (polonium, astatine) are conventions that sources
disagree on.

NIST data is a work of the US government and in the public domain.
NUBASE2020 is F.G. Kondev et al., *Chinese Physics C* 45, 030001 (2021).
The IAEA LiveChart of Nuclides is at nds.iaea.org/relnsd. Only facts —
stable or not, a mass number — are taken from Wikipedia and PubChem.

## How it works

- **A web page in a native window.** Tauri opens a window with the
  system's web view (WebView2 on Windows) and serves it the page Vite built
  into `dist/`, from inside the executable. Nothing is fetched from the
  network: the fonts ship with the app. The Rust side, `src-tauri/`, only
  opens the window; the app is the page.
- **Two canvases.** The table renders in one WebGL canvas, the popped
  isotopes and the atom in a second one above it, and a CSS
  `backdrop-filter` layer between them blurs the table behind whatever is
  open. Both cameras read one shared camera store every frame
  (`src/store/cameraStore.js`), so they never drift apart. The stylesheet
  ships unminified because Vite's minifier drops the unprefixed
  `backdrop-filter`, and with it the blur.
- **One hit layer.** Neither canvas handles pointer events. A transparent div
  (`src/components/HitLayer.jsx`) turns drags into camera moves and clicks
  into raycasts against the registered tiles or isotope cubes, ignoring
  anything hidden and ignoring the drawn outlines.
- **Imperative animation, React read-model.** GSAP moves the three.js objects
  directly (`src/components/scene/PoppedCuboid.jsx`, driven through
  `src/three/popController.js`); `src/store/appStore.js` only reflects the
  state (`overview`, `moving`, `popped`, `detail`) for the Back
  button and the detail panel.
- **Addresses without navigation.** `src/routes.js` reads the address once,
  at start-up, and `src/hooks/useDeepLink.js` then opens that element as a
  click would. After that the address is only rewritten, with
  `history.replaceState` (`src/three/urlSync.js`), never navigated, because
  reloading would remount both WebGL canvases.
- **Accessibility layer.** `src/components/ui/AccessibleOverlay.jsx` renders
  the whole table as visually hidden buttons in a keyboard grid
  (`src/data/gridNav.js`), with a live region for announcements; keyboard
  focus reuses the hover highlight on the real 3D tile.
- **Fonts first, then the scene.** Labels are text drawn once onto a canvas
  and kept as a texture, in whatever font is loaded at that moment. So the
  three.js bundle is loaded only after the label faces
  (`src/three/labelFonts.js`) have been loaded explicitly.

The engineering log (`docs/tracker.md`), with the reasoning behind fixes
that the code alone does not show, and the single-file prototype the app
was ported from were removed at the author's request. Both are in the git
history: `git show 64fad0a:docs/tracker.md`.

## Project structure

```
index.html                   the page; src/main.jsx mounts the app in it
src/
  main.jsx                   reads the address (routes.js) and mounts the scene
  routes.js                  /, /element/<symbol>, /element/<symbol>/isotope/<mass>
  data/                      elements, layout, keyboard grid, isotopes (no React, no three.js)
    isotopeData.js           generated by tools/gen-isotope-data.mjs
  three/                     three.js builders, textures and their fonts, shared materials, cube layout
  store/                     zustand stores, and the registries the hit layer raycasts against
  hooks/useDeepLink.js       opens the element in the address on first load
  components/                the two canvases, the hit layer, scene parts and the 2D overlay
  globals.css                all of the page's styling
src-tauri/                   the desktop shell: Rust entry point, window and bundle config, icons
tools/gen-isotope-data.mjs   regenerates the isotope data from its sources
tools/icon.html              drew the first, placeholder icon (no longer used)
tests/                       node --test suites; scene.js rebuilds the hit geometry
tests/browser/run.js         the headless-Chrome and in-app suite
```

## Known gaps

- **Touch** is tested only through Chrome's synthesised and emulated
  touch, not on a real touchscreen.
- **Only Windows** has been built and tested. Tauri builds for macOS and
  Linux too, untested here.

## Licence

This is source-available software under a personal-use licence, not open
source. You may use, study and modify it for yourself, but you may not use
it commercially, and you may not share or publish it, in its original form
or modified. See [LICENSE](LICENSE) for the full terms.

The bundled fonts, Inter, Space Grotesk and IBM Plex Mono, are third-party
and keep their own licence, the SIL Open Font License 1.1.

The app icon and favicon (`src-tauri/icons/`, `public/favicon.ico`,
`public/favicon-32.png`, `public/apple-touch-icon.png`) are the compass emoji
from [Twemoji](https://github.com/jdecked/twemoji), (c) Twitter, Inc. and
other contributors, licensed under CC-BY 4.0. Chosen by the author on
2026-12-12.
