# UI V2 – Phase 2.6: landing hero and visual consistency

Apply over the Phase 2.5 project root. The version marker is V11.1 ·
UI V2.2.6. This is a single-run planning UI refinement, not new
collaboration logic.

## Design

The sticky navigation stays compact; the larger header requested is
the product hero beneath it. It has one natural reading order without
CSS visual reordering:

1. Wide, centered headline “Your workout. Your loop.”, both words inline
   at desktop widths. Short existing product explanation.
2. Primary Try a sample run, secondary Plan my own run, then existing
   sample provenance and local-history notice.
3. The existing live, interactive mini-demo (not a prerecorded video),
   enlarged to a maximum 1120px wide. The map height is designed for
   244–308px on wide screens versus 142px in Phase 2.5. The route panel,
   stage controls, chart, labels and typography scale up too.
4. The real planner, with its existing map + candidate rail + full-width
   workout panel, remains an independent surface below.

At narrow widths the heading wraps normally, the actions wrap as needed
while staying before the preview, and at <=620px the map and detail
panel stack. The hero uses intrinsic sizing, not a fixed viewport height;
if the optional demo fails, the hidden section takes no space. A modest
consistency pass uses existing forest/lime color tokens, aligned secondary
surface radii and disclosure spacing. Existing disclosures and
progressive reduction of text remain.

The enlarged map still uses the same actual Bellevue data, timeline and
distance/phase/elevation logic. Only pixel stroke and marker sizes, chart
labels, and canvas dimensions change. Animation stops when the demo is
out of view, including when it is hidden under the sticky navbar. The
header geometry is measured; the demo does not read the real planner
controls, user data or routes, request external data, or start a worker.

## Sample CTA

The guided sample was already wired in Phase 2.5. Phase 2.6 makes the
handoff explicit: immediately focus the real planner without a focus
jump, scroll it into view smoothly (non-animated for reduced motion),
then run the existing asynchronous sample loading logic. The planner
has sticky-header clearance and a focus indicator. No second late
scroll after computation; the user may navigate while loading.

It still creates the actual public Bellevue 45-minute-budget tempo
workout and illustrative weather without modifying private imported
history. The secondary CTA only navigates to the planner; it does not
apply the sample or reset any inputs.

## Validation

- 55/55 Node tests PASS; two new Phase 2.6 tests, the existing real-worker
  DOM/canvas shim now asserts immediate scroll/focus, reduced motion,
  history preservation and local-only sample computation. Existing demo
  shim validates larger and smaller canvases, sticky navigation offset
  changes and paused/resumed animation.
- Source fixture verified (65,548 bytes); public-assets release preflight
  PASS (168 files, retained runtime inventory). Verified original engine,
  region data, worker, public/agent contracts and actual planner
  application source remain byte-identical to Phase 2.5.
- Browser test syntax PASS; launch attempted but Chromium's actual
  executable is missing in this environment. **Real visual geometry,
  mobile fit, smooth scrolling and canvas output remain pending local
  Chrome acceptance.** No actual screenshot is claimed.
- Intentional tradeoff: larger hero takes more of the initial viewport,
  particularly on narrow screens. The CTA appears before the demo and
  jumps to the working area. The previous Phase 2.4 browser test's upper
  hero-height limit is adapted to this intentional change. The existing
  map/workout/rail regression checks remain.

## Local acceptance

Extract into the existing Phase 2.5 GitHub repository root.

```powershell
git status
python tools/sync_regions.py
node tools/build_product_demo.mjs --check
node --test tests/*.test.mjs
python tools/audit_release.py --public-assets
.\serve.bat
```

In a second PowerShell window:

```powershell
python tests/ui-phase26-browser.py --screenshots ui-phase26-screenshots
python tests/ui-phase25-browser.py
python tests/ui-phase24-browser.py
```

If Chrome is not auto-detected, add `--chromium-path "C:\Program Files\Google\Chrome\Application\chrome.exe"`.
The new test uses 1440, 1280, 1024, 768, 390, and 320px widths; checks
actual title/demo/CTA/component sizes, no text clipping/overflow,
the real sample handoff without any test-induced scrolling after click,
focus, real route result, demo pause, secondary link isolation and
absence of external requests. Screenshots are local review artifacts.

## GitHub

After visual acceptance, using the actual branch name if not main:

```powershell
git add runweave/index.html runweave/styles.css runweave/product-demo.mjs runweave/context-ui.mjs
git add tests/ui-phase1-dom.test.mjs tests/ui-phase23.test.mjs tests/ui-phase24-browser.py tests/ui-phase25-dom.test.mjs tests/ui-phase26.test.mjs tests/ui-phase26-browser.py docs/UI-V2-PHASE2.6.md
git diff --cached --stat
git commit -m "refactor(ui): enlarge product hero and improve sample handoff (Phase 2.6)"
git tag -a ui-v2-phase2.6 -m "RunWeave UI V2 Phase 2.6"
git push origin main
git push origin ui-v2-phase2.6
```

A push may trigger Cloudflare Pages deployment; retain the Phase 2.5
tag for rollback. No commit, push or deploy performed in this task.
