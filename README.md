# Hibba Arshad: business analytics and applied mathematics

Plain HTML, CSS and JavaScript for GitHub Pages. No framework, no backend, no paid service and no outside requests.

## Preview it
Run `python3 -m http.server` in this folder and visit http://localhost:8000, or open `index.html`.

## Change something
| To change | Edit | Then |
|---|---|---|
| Contact email | `EMAIL` at the top of `js/site.js` | nothing else |
| Page text | the matching file in `_build/pages/` | run `python3 _build/build.py` |
| Menu or footer | `_build/layout.html` | run `python3 _build/build.py` |
| Colors and type | `css/style.css` | nothing else |
| A formula | `js/calc.js`, `js/supply.js` or `js/biz.js` | run `npm test` |
| Related articles on the supply chain page | `_build/articles.json` | run `python3 _build/build.py` |

Do not edit the `.html` files in the main folder: the build script overwrites them. It needs only Python 3.8 or later. The tests need Node 18 or later and no packages.

## Folders
- `_build/`: page content, layout and build script (not published by GitHub Pages)
- `js/calc.js`: general formulas, with no page code; `js/supply.js`: inventory and supply chain models. `tests/` checks both
- `js/plan.js`: multi-warehouse plan, supplier records, dead stock, safety stock investment and purchase plan
- `js/network-ui.js`: the multi-warehouse simulator; `js/plan-tools.js`: its related tools
- `js/biz.js`: business analytics models; `js/biz-hub.js`: the decision twin, growth, pricing and questionnaire; `js/biz-tools.js`: nine tools; `js/biz-cases.js`: four cases; `js/charts.js`: shared charts
- `js/flagship.js`: the reorder policy optimizer; `js/decision-tools.js`: supply chain tools
- `js/xlsx.js`: reads Excel files in the browser; `js/math.js`: draws equations
- `vendor/katex/`: KaTeX 0.19.4 for equations, with its license
- `_build/cases.js`: recalculates the figures in the case studies (`node _build/cases.js`)
- `js/motion.js`: movement for all illustrations, with pause buttons. Add `data-move="slope"`, `curve`, `plan`, `strategies` or `futures` to a picture
- `js/site.js`: menu, contact address and filters
- `js/tools.js`, `js/lab-tools.js`, `js/studio.js`: tool interfaces
- `js/surface.js`: the 3D cost surface on the home page
- `js/lab-home.js`, `js/visuals.js`: lab search, and interactive mathematics
- `fonts/`: Figtree and Red Hat Display, with their open licenses
- `_originals/`: photos from the first site
- `_docs/`: audit, architecture and test report

## Rules for content
Use public or made-up data only, and label examples as made up. Keep "in progress" on the PhD until it is awarded. Never add employer, supplier or customer data.
