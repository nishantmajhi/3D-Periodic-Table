# Code Review — 3D Periodic Table

First reviewed 2026-09-04. Remediated 2026-10-01 on `cleanup/2026-10-01`,
ten commits, not pushed. Ported from Next.js to a Tauri desktop app on
2026-12-02 (below). This file is the record of both passes; the original
findings are summarised under "The first review, summarised" at the end.

## 2026-12-02: the Tauri port

The author asked for the app, then a Next.js site at
`Web/Next.js/3D Periodic Table`, to be rewritten as a Tauri desktop app in
`Tauri/3D Periodic Table`, looking and behaving exactly as before. Their
answers to the four questions it raised: **Vite + React** as the frontend,
reusing `src/` (not a Next.js static export); **desktop only**, so no web
build, SEO or Pages workflow; identifier **`com.manishmajhi.periodictable`**,
window title "3D Periodic Table"; and **bundle the fonts** rather than fetch
them from Google at every start. Later, yes to downloading NSIS for the
installer, through a junction to `D:\dev-tools\tauri`.

This repository started with `git init`. Its first commit, `c3b8973`, is the
Next.js repository's `845ba0b` ("Initial commit") exported untouched with
`git archive`, tree hash identical (`4590757`), so `git diff c3b8973` is the
port. Branch `cleanup/2026-12-02`, not pushed. The Next.js folder was only
read; the author deletes it.

### Commits

| Commit | What |
| --- | --- |
| `c3b8973` | The Next.js code, untouched |
| `edd20b8` | Next.js replaced by Vite + React; routes parsed by `src/routes.js` |
| `da5fc37` | Fonts shipped in the app (`@fontsource`), not fetched from Google |
| `23c9b6a` | **Bug from the port:** the blur behind an open element was gone |
| `ff4f6ca` | **Latent bug:** tile labels could be baked in a fallback font |
| `9082189` | The Tauri shell, icon, capability, CSP |
| `ac973c7` | CI: Windows build of the app and installer, the suite inside it |
| `4b8b48a` | README, line endings, tidy, this record |
| `9dd9c9c` | **UI change, by request:** a category key that can be read |
| `cebc746` | **UI change, by request:** `🡠 Back` |
| `148892e` | **UI change, by request:** `🡨 Back`, the heavy weight |
| `1db9656` | **UI change, by request:** the key's text in the guide panel's size and weight |
| `69e3910` | The key's text as sharp and light as the panel's: sRGB, not tone-mapped, 4x |
| `228c564` | **UI change, by request:** the key with square corners and no border |
| `4a97c6f` | **UI change, by request:** key text at 92% so it looks the panel's size; darker plaque; square swatches |
| `e3e9159` | **UI change, by request:** guide panel removed, details in its corner; pinch zoom; `docs/` deleted |
| `d08e19a` | The nucleus packed as touching spheres |
| `640fafe` | An atom icon instead of Tauri's default |
| `1bd56ba` | Comments re-pointed at `docs/` in history; this record |
| `7729476` | Touchpad pinch inside the app (WebView2's pinch setting); no page zoom over the panel; a touch-drag check that tests something |

### What changed, and what did not

Nothing in `src/data`, `src/store`, `src/three` (bar `urlSync.js`) or the
scene and UI components changed, apart from dropping Next's `'use client'`
line. React 18.3.1, React Three Fiber 8.18, three 0.160.1 and zustand 4.5.7
are the versions the Next.js build shipped; gsap moved 3.15.0 to 3.15.1. So
the drawing code is the same code on the same libraries.

- **Routing.** Next served three page files. `src/routes.js` now reads the
  address once at start-up into the same `initialTarget` those pages built
  (symbol as written, mass through `parseInt`, `null` if not a number), and
  `urlSync.js` writes addresses through the same module. Tauri, like
  `vite preview`, answers `/element/fe` with `index.html`, so a reload at an
  element's address reopens it. Differences, all unreachable in the desktop
  window: an unknown path opens the table instead of Next's 404 page, and a
  trailing slash is accepted instead of redirected.
- **Lazy loading.** `next/dynamic({ ssr: false })` became `React.lazy` with
  the same loading screen.
- **Fonts.** Same families, weights, subsets and `font-display`, from local
  files (SIL Open Font License 1.1). The app makes no network request at all
  now, which the browser suite checks.
- **Shell.** `src-tauri/` is the minimum: `main.rs` builds the default
  window, the page makes no calls into Rust, and the one capability grants
  Tauri's `core:default` only. A CSP allows only the app's own files (plus
  inline styles, which React's `style` props need, and `data:` fonts, which
  Vite may inline). The window opens at 1280×800 on the scene's background
  colour, minimum 640×480.
- **Icon.** The Next.js app had none and Tauri requires one. `tools/icon.html`
  draws iron's tile as the table draws it, on the scene background; it says
  how to regenerate the sizes. **Replace it if you want a different one.**

### Two bugs found by comparing screenshots

Every one of the 20 browser checks passed on the first Vite build. Side-by-side
screenshots of the Next.js build and the Vite build, at `/`, `/element/Fe` and
`/element/Fe/isotope/56`, then showed two differences no check looked at.

1. **The blur behind an open element was gone** (`23c9b6a`, caused by the
   port). `globals.css` writes `backdrop-filter` and then
   `-webkit-backdrop-filter`. Vite 8's CSS minifier, Lightning CSS, treats
   the pair as one property and keeps only the last spelling; Chromium, and
   so WebView2, ignores the prefixed one. The stylesheet now ships
   unminified (22 kB, read from disk). A browser check reads the computed
   `backdrop-filter` of the overlay and the four panels; it failed against
   the minified build.
2. **Tile labels drawn in a fallback font** (`ff4f6ca`, in the original
   too). The scene waits for `document.fonts.ready` before mounting, on the
   grounds, in a comment and in the tracker's 2026-08-19 entry, that this
   guarantees every label is drawn in its font. It does not: `fonts.ready`
   waits only for fonts something has asked for, and nothing asks for Space
   Grotesk 700 before the tiles draw. With local fonts the race was lost
   every time; the Next.js build won it in every run here, by timing. The
   gate now loads the five label faces (`src/three/labelFonts.js`)
   explicitly. A browser check records any `fillText` made while its font
   had an unloaded face (it caught H, He, Li, ...), and a node test keeps
   the list in step with what `textures.js` draws.

After both, the overview differs from the Next.js build's in 74 bytes of
3 MB of image data, and the detail view only in where the electrons are.

### Five UI changes the author asked for

After trying the app in a maximised window on a 1366×768 screen, the author
asked for these. **They change the UI, by request**, so the port no longer
matches the Next.js app pixel for pixel in these places.

1. **The category key could not be read.** The plaque on the floor in the
   empty groups 3–12 was 4.2 units wide in a gap of 10.7. From the starting
   view that is about 170 px across, which put its labels at about 4 px.
   "Transition metal" also ran into "Post-transition" at any size, and the
   texture had no mipmaps, so shrinking it dropped rows of pixels instead of
   averaging them. It now fills the gap at 9.8 × 2.94. Its three columns
   fill downwards: the metals, then the rest, then the f-block. The texture
   is mipmapped. Colours, title, swatches and wording are unchanged.
   `tests/categoryKey.test.js` failed on all four counts against the old key.
2. **Back button arrow:** `← Back` became `🡨 Back` (U+1F868). The author
   first asked for `🡠` (U+1F860). Inter has neither glyph, so Windows draws
   both from Segoe UI Symbol, where U+1F860 is the *light* weight and
   renders about as thin as `←`. Shown both in the button, the author chose
   the heavy weight, U+1F868, which matches the text.
3. **The key's text matches the guide panel's.** The author asked for the
   key's text to be the size of the top-left guide panel's (`#hud`). From
   the starting view in their window, the plaque is 402 px across. The
   canvas is laid out in those pixels, so the labels use the panel's own
   Inter 400 at 12.5 px, and the title its Space Grotesk 600 at 13 px with
   0.26 px letter-spacing. Before this, the labels were Inter 500 at about
   12.3 px and the title about 13.8 px. The weight was the visible
   difference. The test projects the key through the real camera and reads
   the sizes from `globals.css`, so moving the camera, resizing the plaque
   or restyling the panel fails it. The match holds only at that window size:
   the panel is fixed in CSS pixels, while the key scales with the window's
   height (about 13.7 px in the default 1280×800 window) and with zoom.

   **That alone did not make it look the same** (`69e3910`). The author
   said so, and their screenshot showed why. The sizes matched to the
   pixel, but magnified, the key's strokes were twice as heavy and had a
   dark halo. React Three Fiber tone-maps the scene (ACES filmic) and treats
   a texture with no colour space as linear. That crushed the plaque from a
   brightness of 14 to 3 and brightened the edges of every letter. The key
   is now an sRGB texture on a material that is not tone-mapped
   (`buildKeyMaterial`), so it reaches the screen as painted. The canvas
   also went from 7x to 4x. At 7x the GPU sampled a mip level narrower than
   the key on screen and magnified it; at 4x, level 2 is exactly the on-screen
   size. A side effect: the swatches now show their true category colours,
   which tone mapping had washed out. A slight softness remains, which is
   inherent to text on a surface in the 3D scene.

   My earlier comparisons missed this because their close-ups were
   re-rendered at 3x resolution. Compare at 1x and magnify afterwards.
4. **Square corners, no border** (`228c564`). The author asked for the
   plaque to have pointed corners like the element cubes, and no rounded
   border.
5. **Smaller text, darker plaque, square swatches** (`4a97c6f`).
   - **Text.** The author still saw the key's text as larger and asked for
     it to be reduced. It was exactly as wide as the panel's, but a DOM copy
     in the panel's font, placed beside it, covered 9 pixel rows to the
     key's 11, and the key carried 20% more ink (16% for the title). Sizes
     were stepped down until the ink matched; at 92% of the panel's sizes,
     11.5 px and 12 px, it is within 3%. So the key's text *looks* the
     panel's size rather than *being* it, and the test is written that way.
   - **Plaque.** Without its border, and once drawn as painted (`69e3910`),
     the plaque had faded into the floor. It is now painted about as dark as
     it used to appear, and a test keeps it clearly darker than `--bg`.
   - **Swatches.** Square, like the tiles.

   One browser run here hung for 22 minutes in "opening and closing atom
   views frees their buffers". The rerun passed 22 of 22, and the check has
   never hung before or since. The runner has no overall time limit, so
   run it under `timeout` if this recurs.

### Guide panel removed, details moved, pinch zoom, packed nucleus, new icon

In one request, the author asked to remove the guide panel from the top-left
corner, put the element and isotope details there instead, add pinch zoom
"for that", pack the nucleus more tightly, use a different icon, and delete
`docs/` with its two files.

1. **The guide panel is gone, and the detail panel takes its corner**
   (**UI change, by request**). `Hud.jsx` and its CSS are deleted.
   `#detailPanel` is anchored 16 px from the top-left corner instead of the
   bottom-left, and slides down into place rather than up. Its contents,
   size and style are unchanged. The panel's "Drag to orbit · Scroll to zoom
   · Click an element" line went with it. The README's "Using it" already
   says the same. The panel's state line (`overview`, `popped`, ...) was also
   the browser tests' only view of the app's state, so `CanvasStack` now
   writes that state to `<html data-state>`. Nothing visible reads it.
   The browser suite checks that the panel's top-left corner is at 16, 16.
2. **Pinch to zoom, both ways** (`src/input/gestures.js`). A touchpad pinch
   reaches a web page as `wheel` events with `ctrlKey` set, `deltaY` summing
   to -100 · ln(scale). Before this change it went to `zoom(deltaY)` like a
   wheel, at 0.045 units per delta: doubling the pinch moved the camera
   about 3 units in 26, and the camera's speed did not depend on how close
   it was. It now goes to `zoomBy(e^(-deltaY/100))`, so the camera's
   distance changes by the same factor as the pinch. As before, the event
   is cancelled so the page itself does not zoom. A
   mouse wheel turned with Ctrl held sends ±100 per notch, so a `deltaY` of
   50 or more is treated as an ordinary wheel step. A touchscreen pinch
   is two pointers. `PinchTracker` turns the change in their distance into
   the same factor. `#hit-layer` has `touch-action: none`, so the web view
   leaves the gesture to the page, and a `pointercancel` handler ends a
   drag the browser does take. The radius limits, 6 to 26, are
   unchanged. `tests/gestures.test.js` has the unit tests. Two browser
   checks pinch out and back in, through Chrome's own synthesised touchpad
   and touchscreen gestures. Each checks that the camera follows the pinch
   to within 3% and that the page itself never zooms.
3. **A packed nucleus.** The nucleons were placed on a Fibonacci sphere of
   radius 0.16 · ∛A, about one point per 0.13 units of surface. With
   radius-0.1 spheres, that left Po-209 a hollow, gappy shell nearly a
   unit across, with nothing inside. They are now the 50 points of a
   face-centred cubic lattice nearest the centre, spaced so neighbouring
   spheres touch (2r apart), and recentred. That is the densest way to
   stack equal spheres, so it reads as a solid ball about half the old
   width. Protons are spread evenly through the neutrons, not grouped.
   The display limit of 50 nucleons, the sphere size and the electron
   shells are unchanged. The shells still sit at 0.16 · ∛A plus a margin,
   so the gap between nucleus and first shell is now wider. Six new
   `tests/builders.test.js` checks, run for He-4, deuterium, Fe-56,
   Po-209 and U-238 (neighbours touching, the ball's reach, centred), plus
   one that protons and neutrons are mixed. All six failed against the
   Fibonacci shell.
4. **A new icon.** The old one was the default Tauri icon. `tools/icon.html`
   now draws an atom in the app's own colours: seven nucleons (red protons,
   grey neutrons) packed in a hexagon, three electron orbits and their
   electrons, on the scene's background. `npx tauri icon` regenerated
   `src-tauri/icons/`. It also wrote Android and iOS sets, which were
   deleted because the app is desktop only. It is a generic atom; swapping
   it is one SVG edit and the two commands in `tools/icon.html`.
5. **`docs/` deleted:** `tracker.md`, the engineering log, and
   `periodic-table-prototype.html`, the single-file prototype. Both are in the
   history (`git show 64fad0a:docs/tracker.md`). The comments that sent
   readers to `docs/tracker.md` now say "the engineering log, in git
   history". The README says where to find both.

**Inside the app, a touchpad pinch never reached the page.** The checks
above passed in Chrome, but in the built app the camera did not move. wry
turns on WebView2's `IsPinchZoomEnabled` only together with its Ctrl+/-
zoom keys (`zoomHotkeysEnabled`, off by default). With it off, WebView2
drops a touchpad pinch before the page sees it: a probe counted no events
at all. Turning on `zoomHotkeysEnabled` made the pinch arrive as ctrl+wheel
events and the camera follow it to the third decimal place. But it would
also let Ctrl+= and Ctrl+- zoom the whole window, which nobody asked for.
So `src-tauri/src/main.rs` turns on only the pinch setting, through
`with_webview`. That needs `webview2-com` and `windows` as direct
dependencies, at the versions tauri already builds. With pinch on, a pinch
over the detail panel would have zoomed the page itself: two new checks
failed at a page scale of 1.5. Now `html` has `touch-action: pan-x pan-y`,
and ctrl+wheel is cancelled everywhere, not just over the table.

**A finger can now drag the table.** This is a side effect of
`touch-action: none`, which the pinch needed, and it fixes the touch gap
measured on 2026-10-01: a vertical touch drag got two pointer moves before
the browser cancelled the pointer and took the gesture as a pan, so a
finger could not tilt the table. A browser check drags one finger upwards
through Chrome's touch emulation, the way the gap was measured. Without
`touch-action: none` the tilt stopped after two moves (0.12 to 0.24
radians) and the check failed. With it, the check passes. A synthesised
touch scroll gesture passed either way, so it is not the one used.

**The browser suite's "hangs" were time limits.** One run, recorded above,
and two this round stopped mid-suite. The two this round ran under a
10-minute `timeout`, and with the machine busy, `vite build` alone took
6 minutes of that. Every CDP call now fails after 60 s instead of waiting
for ever, so a page that really stops answering fails one check and the
suite carries on.

### Tests

- `npm test`: 73 before, **106** now: the route parser (8), the label
  fonts (2), the category key (9), the gestures (8) and the packed nucleus
  (6) added; the other 73 unchanged.
- `npm run test:browser`: 20 before, **28** now, in headless Chrome against
  `vite build` + `vite preview`. Added: the blur check, the font check, two
  pinch checks, two over the detail panel, the top-left panel check and the
  touch drag; the network check tightened from "nothing but Google Fonts" to "nothing".
- `npm run test:app`: **new**, the same checks inside the built
  `periodic-table-3d.exe`, its WebView2 opened with a DevTools port and a
  throwaway profile. 28 of 28 in the release build at `7729476`, on this
  machine.
- **`--original` dropped.** It rebuilt commit `af3f66d` in a worktree and
  required every `regression:` check to fail there. That commit is not in
  this repository, and the brief's trap applies: any baseline found by
  history does not survive the author's quick push. The checks now assert
  only the fixed behaviour; the `regression:` prefix marks which defect
  each guards (the 2026-10-01 table below). No original code is kept as a
  fixture, because the runner would have to build a second, Next.js, app.
- Two runner fixes: `load()` waited for two canvases and 600 ms, and with
  the blur rendering, clicks on H and Og arrived before the tiles had
  registered for hit-testing; it now waits until the table's textures have
  been uploaded and hold. And Vite 8 refuses a second preview server per
  project; the runner now passes on Vite's message.

### Toolchain, and the installer

Built here with Rust 1.99 on the **GNU** host (`x86_64-pc-windows-gnu`,
`D:\dev-tools\rustup` and `D:\dev-tools\cargo`), linking with MSYS2's
MinGW-w64 (`D:\dev-tools\msys64\mingw64\bin` first on `PATH`, ahead of
TDM-GCC). There are no MSVC build tools on this machine, which is Tauri's
usual Windows toolchain. Everything worked: `cargo build` with
`RUSTFLAGS=-D warnings`, clippy `-D warnings` and rustfmt are clean; the
first release build took 17 minutes, later ones under a minute.
`npm run tauri dev` was checked too: a 5-minute debug build, then the
window opened on the Vite dev server with the table drawn. The release
target directory is 2.6 GB on E: (gitignored); the 1.8 GB debug one was
deleted afterwards.

One GNU difference matters to anyone shipping the bare exe: it loads
`WebView2Loader.dll` at run time, so the DLL must sit beside it. The build
puts it there and the installer installs it.

**Produced:** `src-tauri/target/release/periodic-table-3d.exe` (22 MB, with
`WebView2Loader.dll`) and
`src-tauri/target/release/bundle/nsis/3D Periodic Table_0.1.0_x64-setup.exe`
(4.96 MB, NSIS, per-user install, WebView2 bootstrapper). The installer's
contents were listed and hold both files; it was **not run**, as installing
would write to the registry and Start Menu.

**NSIS**, which the bundler fetches itself, now lives at
`D:\dev-tools\tauri` behind a junction at `%LOCALAPPDATA%\tauri`, as the
author approved. The bundler could not set it up through the junction: it
extracts `nsis-3.13` and renames it to `NSIS-3.13`, and Windows refuses to
rename a directory through a junction ("could not find a part of the path",
by hand too). So the folder was renamed on D: directly. The bundler then
accepted it (it checks only `NSIS.exe`'s SHA-1, which matched
`6D45D4E8…`) and downloaded its plugin, `nsis_tauri_utils` 0.6.1, into
`NSIS-plugins\` itself, hash-checked. An earlier attempt left a copy of the
plugin zip in `D:\dev-tools\downloads\nsis_tauri_utils-v0.6.1`, sha256
`83AEDE92…DB96`, matching the CLI's. A later NSIS version in a Tauri update
will hit the same rename; do the rename on D: again.

Running the app creates an empty `%LOCALAPPDATA%\com.manishmajhi.periodictable`
on first start, plus WebView2's profile inside it; that is Tauri's normal
app-data folder. The test runner points WebView2 at a throwaway profile in
`.cache\` instead, and the empty folder its runs left was removed.

### Deliberately not done, or for the author

- **Touch** is tested only through Chrome's emulated and synthesised
  touch, not on a real touchscreen.
- **`docs/tracker.md`** was kept through the port as the engineering log,
  then deleted with the prototype at the author's request (above). Read it
  with `git show 64fad0a:docs/tracker.md`.
- **`npm run lint`** is gone with Next; there was never an ESLint config.
- **macOS and Linux** are not built or tested. Tauri supports both; CI
  builds Windows only, as asked.
- **A deep link from outside the app** (a `periodictable://` URL scheme, or
  a link opening the app at an element) would be a new feature. Inside the
  window the address still follows what is open, as before.
- **The README's "About"** keeps the author's words, including the two slips
  noted on 2026-10-01.

---

**Everything below is the 2026-10-01 record of the Next.js version.** Where it
mentions Next.js, `next build`, `npm run lint`, `test:original`, the worktree
notes or the Next.js advisories, the 2026-12-02 section above supersedes it.

## Corrections to the first review

**"There is nothing here I would call a bug" was wrong, twice over, and
both were visible on screen.** Clicking the middle of any floor tile opened a
different element: Fe opened Rh, H opened Be, Cs opened Sr, Og opened At.
Measured from each tile's drawn center at the default view, that is all 88
floor tiles. And the detail panel called uranium-238 "Stable: Yes", "a
stable, naturally occurring form of Uranium", along with 33 other
radioactive isotopes. Neither could be seen by reading the code, because the
first comes from a three.js default and the second from the data. Both
reproduce on the original build in headless Chrome.

**It praised a data file as real NIST data, and the data was mostly right.
The part that was wrong was how the code read it.** The NIST transcription
matches NIST, apart from three abundances rounded to six decimals. But the
file listed *naturally occurring* isotopes, its own header said so, and
`getIsotopesFor` stamped every one `stable: true`. The "longest-lived"
fallback masses, which the code said were "exactly this NIST figure", are
not NIST figures past plutonium, and 13 were out of date. tracker.md had
already admitted the superheavy ones were "from memory, not verified".

**Its two "open items the tracker already names" are both still open, and
one is now measured.** Touch was checked in emulation: a tap works; a drag
gets two pointer moves before the browser sends `pointercancel` and takes
the gesture, so touch orbiting does not work at all. Not fixed, because it
is interaction. See "Deliberately not done".

## What was fixed

| # | Defect | How it showed | Commit |
| --- | --- | --- | --- |
| 1 | **P1.** `HitLayer` raycast into each tile's outline (`LineSegments`); three counts a line as hit within `params.Line.threshold`, 1 world unit by default, and tiles are 1.05 apart | A click or hover on any tile picked the neighbour nearest the camera; all 88 tiles at the default view | `f081901` |
| 2 | **P1.** Every natural isotope was `stable: true`, with the matching note | U-238, U-235, Th-232, K-40, Rb-87, Pa-231 and 28 more shown and announced as stable | `a70fbc6` |
| 3 | 13 "longest-lived" fallback isotopes were out of date | Tc-98, Lr-262, Sg-271, Bh-272, Hs-270, Mt-276, Ds-281, Rg-280, Cn-285, Nh-284, Fl-289, Mc-288, Og-294 shown; now 97, 266, 269, 270, 269, 277, 282, 282, 286, 286, 290, 290, 295 | `a70fbc6` |
| 4 | The lost generator had rounded abundances to six decimals | He-3 shown as 0.000100% (it is 0.000134%) | `a70fbc6` |
| 5 | Three's raycaster ignores `visible`; the pillar cubes are hidden until the view is tilted | A click in the gap between tiles could open an invisible lanthanide or actinide; the cursor offered a pointer there | `fb516a3` |
| 6 | Popped cubes and atom views were removed from the scene and never `dispose()`d | One ~1.7 MB texture per isotope cube and three buffers per atom view kept for the life of the page | `f60eee5` |
| 7 | Abundance written with `toPrecision(3)` | He-4 and Ta-181 shown as 100% beside He-3 and Ta-180 | `927c408` |
| 8 | Hydrogen's hand-written isotopes had no abundance field | The only natural isotopes with no abundance row | `927c408` |
| 9 | The second commit deleted `.gitignore` | `node_modules/` and `.next/` untracked and one `git add .` from being committed | `f4e33c3` |

Also: `src/three/screenProject.js`, unused since the Initial commit, removed;
`CUBE_SIZE` defined once (builders.js had its own copy of the number the
layout spaces cubes by); `hasNoStableIsotopes()`, unused, which returned
`false` for uranium, removed; the prototype labelled as history (`562fc8a`).

**The isotope data is now generated.** The original generator was never
committed, so its output could not be re-run or checked.
`tools/gen-isotope-data.mjs` replaces it and writes `src/data/isotopeData.js`:

- natural isotopes and abundances from NIST, at full precision;
- stable or not by majority of IAEA LiveChart, NUBASE2020 and Wikipedia's
  *List of nuclides*: radioactive only with a *measured* decay from two of
  three; a lower bound is not a measurement. Ta-180 stays stable because
  what occurs in nature is the isomer Ta-180m, never seen to decay. The vote
  reads each source's isomer row when NUBASE says the natural form is one,
  which is how the first draft of the generator was caught calling it
  radioactive;
- longest-lived isotope by majority of IAEA, NUBASE2020 (estimates marked
  `#` excluded) and PubChem. The generator refuses to write if any element
  has no majority. None has.

**Where the sources stop agreeing**, which is where to look first if a
reader disputes something: Kr-78, Xe-124 and Ba-130 are radioactive by
Wikipedia alone (Xe-124's decay was observed by XENON1T in 2019; the IAEA
table still gives a bound) and are shown as stable. Tc-97 and Tc-98 have
half-lives of 4.21 and 4.2 million years; all three sources say 97. For the
superheavy elements the IAEA table's longest-lived bohrium, hassium,
meitnerium and roentgenium (Bh-278, Hs-278, Mt-282, Rg-286) disagree with
both NUBASE and PubChem, and were outvoted.

**On-screen changes**, all listed in the archive's `CLEANUP-LOG.md`: the
Stable row and note for 34 isotopes; the fallback isotope of 13 elements;
He-3's abundance; He-4 and Ta-181 written to more digits; an abundance row
for protium and deuterium. And clicks and hovers now land on the tile under
the pointer. No layout, styling, copy or interaction changed.

## Tests

There were none. Now:

- `npm test`: 73 tests, `node --test`, no dependencies. Layout (every
  element placed once, the period 1–3 gaps, the marker-to-pillar gap equal
  to the grid gap, the category key clear of every tile), keyboard
  movement, the cube arrangement, the camera's clamps and its matrixWorld
  refresh, the isotope rules and data, abundance formatting, hit-testing,
  and disposal. `tests/scene.js` rebuilds the overview's hit geometry the
  way the app registers it (box, outline and label sprite per tile) and
  projects it through the store's camera. That is how a click target
  becomes "where Fe is drawn" and not a guess.
- `npm run test:browser`: 20 checks in headless Chrome over the DevTools
  protocol, no dependencies. Production build, real mouse and keys, deep
  links, the detail panel read back, WebGL textures and buffers counted.
- `npm run test:original`: the same against `af3f66d` in a temporary
  worktree. All 14 `regression:` checks fail there and the other 6 pass,
  which the runner enforces. Node regression tests were each run against
  the commit before their fix and failed.

Each commit was checked out into its own worktree and tested there.

## Deliberately not done

- **Touch (the first review's first P2).** Measured, not fixed. In Chrome's
  touch emulation a tap on Fe opens Fe, but a vertical drag produces two
  `pointermove`s and then `pointercancel`, because `#hit-layer` has the
  default `touch-action`, so the browser claims the pan. `HitLayer` also
  never listens for `pointercancel`, so after one, `dragging` stays true
  until the next press. On a device with both touch and a mouse, moving the
  mouse would then orbit the view with no button held. The fix is
  `touch-action: none` on the hit layer and a `pointercancel` handler, plus
  pinch-to-zoom if wanted. That is how the page responds to a hand, which is
  interface, so it is the author's call.
- **The performance check in a live session (second P2).** Needs eyes on a
  real GPU. The headless suite runs on SwiftShader and says nothing about
  frame times. What it does show is that the GPU memory the tracker never
  measured was leaking (fixed above).
- **Upgrading three, React Three Fiber and Next (P3).** Asked on
  2026-10-01; the author chose to document only. Next 14.2.35 is the last
  14.x and `npm audit` reports 23 Next.js advisories, two critical (RCE on
  Windows-hosted servers; RCE in the Image Optimization API with AVIF), all
  fixed only in 15.5.24 or later. That needs React 19 and R3F 9 together. The
  app uses no `next/image`, middleware, rewrites or Server Actions, which
  narrows the exposure, but `next start` still serves the image endpoint.
  Nothing in this repository deploys it. Also flagged: PostCSS and nanoid
  advisories, which come in through Next.
- **The atom's shell filling.** 2, 8, 18, 32 in order, right to argon and
  wrong after (potassium is drawn 2-8-9, not 2-8-8-1). tracker.md lists
  it under "simplifications (flagged intentionally, not bugs)", and the
  README now says so.
- **`PoppedCuboid.selectIsotope` with a bad index** sets the state to
  `moving` before checking the index, which would lock the app. No caller
  can pass one (every index comes from the same isotope list the cubes were
  built from), so it is noted, not changed.
- **`npm run lint`** is the Next scaffold's: with no ESLint config it opens
  an interactive setup prompt. Left; the README does not advertise it.
- **The README's "About".** Kept in the author's words, with two slips for
  the author: "came across a limitation of the modern periodic table is
  that the f-block…", and "designing around it rather than around it",
  where one of the two "around"s was meant to be another word.
- **A licence.** Not chosen. The README credits the data sources; NIST's
  data is public domain, and only facts are taken from the others.

## Notes for the next session

- **Run the generator's check before touching isotope data:**
  `node tools/gen-isotope-data.mjs --check`. It fetches five sources the
  first time, into `tools/.cache/`.
- **three.js hit-testing has two defaults that work against this scene,
  and both bit:** `Raycaster` ignores `visible`, and it hits lines within 1
  world unit. `hittable()` and `solidHits()` in `src/store/registry.js`
  are the guards; anything new that gets registered for raycasting goes
  through both.
- **A label sprite is hit-tested as a camera-facing square.** When the view
  is tilted, a tile's label stands up and covers part of the tile behind
  it, and each pillar cube is partly covered by the one above. A test that
  clicks "an element" has to find a point the model says is clear, as
  `tests/browser/run.js` does.
- **The browser suite's worktree must be on the project's drive.** With the
  worktree on D: and `node_modules` resolving to E:, webpack fails with
  "Can't resolve './E:/...'". Work files go in `.cache/`.
- **Remove a `node_modules` junction before deleting its worktree.**
  `git worktree remove --force` on a directory still holding a junction
  could follow it. The runner checks the link is gone first.

## The first review, summarised

Verdict: "nothing here I would call a bug", what follows "is about
finishing". It praised `docs/tracker.md` highly, rightly. Findings: (1)
test and tune touch input, P2, measured above and left; (2) verify the
atom-dissolve performance fix live, P2, left; (3) dependencies a year
behind, P3, documented with the advisories; (4) the prototype may be
redundant, label it, P3, done; (5) split the tracker's status wall into
dated entries, P3, done, every sentence kept; (6) no tests, add them for
the grid maths and isotope lookup, P3, done, along with the rest; (7) no
LICENSE, P3, data attribution added, the licence left to the author.

## Licence, 2026-10-02

The author chose one licence for all of their projects: free for personal,
non-commercial use, modifiable for the user's own use, and not to be
distributed, original or modified. No standard licence says that, so `LICENSE`
is a short custom text, the same in every project apart from the year and what
it excludes. The README's licence section says the same, and `package.json`
declares `SEE LICENSE IN LICENSE`, npm's form for a licence with no SPDX
identifier. Anything above that calls the licence an open question, or calls
the project MIT, is superseded.

## CI, 2026-10-02

`.github/workflows/ci.yml` runs `npm test`, and the browser suite (which runs
`next build` first) as a second job, on `ubuntu-latest`. Nothing has been
pushed, so it has not run on GitHub yet. Every job was run before committing,
from a fresh clone of this branch, the way a runner would run it: Linux jobs
in a throwaway Ubuntu 24.04 (the image `ubuntu-latest` uses) with the same
tool versions. 73, and 20 in the browser, with WebGL on SwiftShader.

The browser job fails if the runner prints `SKIP`, which it does when it finds
no Chrome; otherwise a missing browser would read as a pass.
