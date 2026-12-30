# Test report

## Works
| Check | Result |
|---|---|
| Calculation tests (`npm test`) | 106 of 106 pass |
| Pages without script errors or missing files (Chromium) | 83 of 83 |
| Internal links and anchors | No broken links |
| Layout at 1280, 720 and 360 px | No sideways page scroll |
| Accessibility scan (axe-core, WCAG A and AA plus best practice, 1280 and 360 px) | No issues found |
| Bad input and reset | Checked on every tool with a data box, on 13 inputs of the reorder model, and on every slider and field of the business analytics page |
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

### Business analytics models
| Model | Checked against |
|---|---|
| Decision digital twin | A one-product case worked by hand; 400,000 random months for expected profit, range and chance of a loss |
| Growth and profit strategies | A fine grid of prices, discounts and marketing budgets |
| Revenue decomposition | 300 random tables with three allocation rules; the effects always add up to the change |
| Best price | 200,000 prices, with constant elasticity and linear demand, with and without a capacity limit |
| Elasticity estimate, break-even, lifetime value | Hand-worked cases and direct sums |
| Customer segments | Full search of small cases for k-means |
| Project choice | Every combination of projects, with two limits |
| Net present value and rate of return | Textbook cash flows |
| Diagnostics | A sample file with planted errors, duplicates, outliers and missing costs |

### Movement
| Check | Result |
|---|---|
| 12 looping illustrations | All move, and all stop with their pause button |
| Device set to reduced motion | Everything starts still and moves after Play |
| Speed of the 900-point picture (Chromium, desktop) | About 60 frames a second |
| Result charts | Drawn once when they appear, then glide to each new result |

Between two market situations, the 900 points move along a straight path. The positions at each stop are calculated by the model.

## Known approximations
- The cost formula assumes normal demand during the lead time and an order exactly at the reorder point. Stock is checked daily in the simulation, so simulated service is somewhat lower (91% against 95% in the base case).
- In seasonal, surge and disruption scenarios, the formulas use average values. The page says so and points to the simulation.
- The decision twin assumes constant elasticity, lognormal demand, falling returns on marketing, and equal cuts for all products when capacity is full. Competitors, stock, seasons and taxes are left out.
- The revenue split gives the joint effect of price and quantity to price by default. Two other rules can be chosen.
- Diagnostics use a trend test at the 5% level and mark a unit price as unusual when its robust z-score is above 5. If a few unit costs are missing in a group, the average of the others is used. The text comes from fixed rules and describes associations, not causes.
- Lifetime value assumes the same retention every year. Project value ignores taxes and inflation.
- The budget plan can miss the exact optimum by less than the value of one unit when unit costs differ a lot.

## Experimental
- Every tool is educational. None was validated on real company data.
- The supply chain simulator is a teaching model, not a digital twin. The business decision twin is a simulated business with sample data. It is not linked to live systems.
- The machine learning model is real but learns from simulated customers.
- Forecast ranges assume roughly bell-shaped errors.

## Not tested
- Safari and Firefox, which could not be installed in the build environment
- Real phones, and screen readers with a person
- The moving illustrations on the live GitHub Pages address, until their branch is merged
