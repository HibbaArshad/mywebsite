# Test report

## Works
| Check | Result |
|---|---|
| Calculation tests (`npm test`) | 83 of 83 pass |
| Pages without script errors or missing files (Chromium) | 73 of 73 |
| Internal links and anchors | No broken links |
| Layout at 1280, 720 and 360 px | No sideways page scroll |
| Accessibility scan (axe-core, WCAG A and AA plus best practice, 1280 and 360 px) | No issues found |
| Bad input and reset | Checked on every tool with a data box, and on 13 inputs of the main model |
| Excel upload, CSV download and text report | Work in Chromium |

The tests compare results with published or independent values: normal tables, the Wyndor Glass linear programme, random linear programmes against a fine grid, a transport problem against a full search, the Erlang C formula, a long queue simulation, Anscombe's regression data, a published survival curve, and conservation of units in the supply chain model.

### Inventory and supply chain models
| Model | Checked against |
|---|---|
| Optimizer for Q and R | A search of every whole-number policy, with six sets of limits; the Hadley–Whitin method without limits |
| Expected shortage | Numerical integration and published loss-function values |
| Four ordering policies | Units in = units out + stock, on every simulated day |
| Simulation | Theory, when its assumptions hold |
| Random demand and lead time | Mean and variation of the gamma distribution; never negative |
| TOPSIS, discounts, classification | Hand calculations, including missing and zero demand |
| Warehouse balancing and budget allocation | Full search of small cases |
| Multi-warehouse simulator | Every whole-unit plan in 60 random networks with 2 or 3 warehouses; same cost each time |
| Simulated service in the network | The normal model, with fixed lead times |
| Dead stock: keep or release | Every possible quantity to keep; step-by-step integration |
| Safety stock investment | 40,000 random splits of the same budget |
| Purchase plan | Every combination of orders for 25 random lists |
| Supplier records | Hand-worked example; published Wilson interval |

## Known approximations
- The cost formula assumes normal demand during the lead time and an order exactly at the reorder point. Stock is checked daily in the simulation, so simulated service is somewhat lower (91% against 95% in the base case).
- In seasonal, surge and disruption scenarios, the formulas use average values. The page says so and points to the simulation.
- The budget plan can miss the exact optimum by less than the value of one unit when unit costs differ a lot.

## Experimental
- Every tool is educational. None was validated on real company data.
- The supply chain simulator is a teaching model, not a digital twin.
- The machine learning model is real but learns from simulated customers.
- Forecast ranges assume roughly bell-shaped errors.

## Not tested
- Safari and Firefox, which could not be installed in the build environment
- Real phones, and screen readers with a person
- The live GitHub Pages address, because nothing was published
