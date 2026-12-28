# V5 execution results — December 27, 2026
The same 19 snapped origins × four distances as V4 (76 scenarios).
- >=1 route: 72/76 (94.7%)
- 3 routes: 71/76 (93.4%); 3km 16/19, 5km 17/19, 8km 19/19, 10km 19/19.
- 215 total candidates returned. Node.js independently verified graph adjacency, closure, 5% distance, <=10% repeated edge distance, <=70% pairwise overlap and time limit. Browser and Node matched scenario counts.
- Following completion of app startup, actual headless Chromium worker computation: median 76.05ms, P95 206.95ms, max 481.9ms. Download, startup, rendering excluded. These are environment-specific measurements.
- Chromium UI checks passed: three initial routes, selecting route B, GPX download, rejected over-budget plan, Easy/Hill changes, map origin click, narrow viewport, no page errors.

## Different actual paces
10 minutes @6:15/km, 20 minutes @5:15/km, 10 minutes @6:15/km; 42-minute budget.
18 common successful origins across all three objective settings. Same duration and pace inputs.

| Objective | Mean distance km | Total estimated ascent m | Work phase ascent m | Work-phase signal groups |
|---|---:|---:|---:|---:|
| Easy | 7.016 | 122.0 | 62.6 | 0.889 |
| Tempo | 7.023 | 126.9 | 67.1 | 0.667 |
| Hill | 7.011 | 149.2 | 113.2 | 1.222 |

Hill ranking prioritized work-phase ascent, with increased mapped signal interruptions; Tempo reduced interruptions. These are modeled outcomes based on recorded nodes and estimated terrain, not verified real-world runs. No new geographic validation was run. See the accompanying bellevue-*.json records for test results.
