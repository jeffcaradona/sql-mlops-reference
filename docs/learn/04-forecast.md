[Learning path](README.md) / Lesson 4 of 5

# Can we trust the next five minutes?

The first rows of the [sample](../../examples/proxmox-cpu/synthetic.csv) give us a forecasting problem we can solve by hand. At 00:15 UTC, estimate node-a's CPU use for the five-minute window ending at 00:20. Assume each completed reading is available immediately.

| Window end | CPU fraction | CPU percent |
|---|---:|---:|
| 00:05 | 0.05646 | 5.646% |
| 00:10 | 0.05900 | 5.900% |
| 00:15 | 0.05608 | 5.608% |
| 00:20 | Hidden until we score | ? |

## Make a prediction before looking ahead

A **baseline** is a simple rule we use as a point of comparison. Try two.

1. **Persistence** carries the most recent reading forward. It predicts 5.608%.
2. **Moving average** takes the mean of the last three readings. It predicts (5.646 + 5.900 + 5.608) / 3 = 5.718%.

The three-reading window keeps the arithmetic short. Its length is a choice we would evaluate on historical data. Which rule do you expect to win if the CPU load starts falling?

<details>
<summary>Reveal the actual reading and score both forecasts</summary>

The actual value was 0.04947, or 4.947%. **Absolute error** is the distance between a prediction and the observation. A miss in either direction counts.

| Rule | Forecast | Absolute error in percentage points |
|---|---:|---:|
| Persistence | 5.608% | 0.661 |
| Moving average | 5.718% | 0.771 |

Persistence was closer for this window. A single result cannot establish which rule usually wins. To compare the rules, score both at the same eligible times and average each rule's absolute errors. This is **mean absolute error**, often abbreviated MAE.

</details>

## Move the clock forward five minutes

The 00:20 reading is now known. Use it to predict 00:25. For the moving average, drop 00:05 and use 00:10, 00:15 and 00:20.

<details>
<summary>Check your arithmetic</summary>

The observed value at 00:25 was 4.319%. Persistence predicted 4.947%, an error of 0.628 percentage points. The moving average predicted 5.485%, an error of 1.166 points.

Across these two windows, persistence has MAE (0.661 + 0.628) / 2 = 0.6445 points. The moving average has MAE (0.771 + 1.166) / 2 = 0.9685 points.

For a case where smoothing wins, use the spike in the sample. At 01:00 the three most recent values were 5.890%, 5.526% and 26.843%. The 01:05 observation was 4.255%. The three-point mean predicts 12.753%, closer than persistence at 26.843%. Both miss by a wide margin.

</details>

## Now remove 00:10

Imagine the collector stopped sending data for one interval. The remaining times are 00:05, 00:15, 00:20 and 00:25.

Every timestamp still lands on a five-minute boundary. The dry run can report `offGrid: 0` and the series can still have a gap. **Alignment** asks whether each reported time belongs on the schedule. **Completeness** asks whether all the expected times are present.

A row-based average over the three readings preceding 00:25 would quietly reach back to 00:05. Its input now spans a different period. One defensible first policy is to skip that forecast until there are three consecutive readings. Report how many predictions the policy excludes.

## From a calculation to an experiment

To reproduce this comparison later, record the dataset version and digest, code revision, host, forecast horizon, history length, gap policy, evaluation dates and metric units. A useful question for review is "What could the predictor have known at that instant?"

Including the value at 00:20 in a prediction **for** 00:20 is called **data leakage**. The computation uses an answer it would not have in service. Sorting by time helps, but the exact boundary of the calculation still matters.

These calculations are exercises. The application currently imports observations. Building and evaluating forecasting rules is future work.

[Next / Implement a gap detector](05-extension.md)
