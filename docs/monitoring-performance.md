# Phase 11 benchmark notes

Single Windows x64 development laptop. The baseline used the Phase 10 build. Desktop controls, profile and encryption tests ran in disposable profiles. Gradle and Metro were active during parts of this run. These short samples measure this machine and do not establish an improvement or regression across devices.

| Measurement | Alpha.2 | Alpha.3 |
| --- | ---: | ---: |
| Fresh Home / warm Home | 18.386 / 6.339 s | 9.169 / 7.522 s |
| Visible Home CPU | 0.18% | 0.18% |
| Hidden Home CPU | 0.92% | 0.28% |
| Visible combined working set | 538.70 MiB | 543.13 MiB |
| Hidden combined working set | 527.73 MiB | 537.87 MiB |
| Primary helper visible / hidden | 45.74 / 45.90 MiB | 45.97 / 46.27 MiB |
| First basic response | 213.02 ms | 260.59 ms |
| One / three clients, basic payload | 356 / 1,068 B/s | 343 / 1,029 B/s |
| Three clients, additional CPU page | unavailable | 4,208 B/s across three |
| Control readback and reconnect | 77.6–130.3 ms / 661 ms | 73.9–109.3 ms / 570 ms |

The Home benchmark includes the primary helper in its working set. The isolated System test measured **0.58% combined Electron CPU and 518.46 MiB Electron working set** while History was visible. That test excludes helper memory. Its first CPU card was observed after 2,088 ms, including polling, with 421 active process rows, 176 available measurements, three recorded CPU points and 122,880 bytes of active SQLite pages over 42.86 seconds. No physical GPU rendering benchmark was performed. The test environment disables GPU acceleration.

A one-hour synthetic trace compressed into 360 immediate writes of 48 gauges produced 17,280 raw rows plus aggregates. The database grew from 81,920 to 1,126,400 bytes after checkpoint. Mean batch time was 66.65 ms and p95 was 216.22 ms after the Android build. Under competing release work an earlier run measured 88.75 ms mean and 292.98 ms p95. The synchronous disk path can cause visible pauses on slower hardware. Further profiling and moving writes off the main event loop are recommended before wider distribution.

Keep recording off by default. The service skips empty batches, limits series, uses a 10-second minimum target, retains at most 24 raw hours by default and expires old records under a 128 MiB active-page target. Actual retention depends on available metrics, gaps and database layout. The fixture is not a month-long reliability test. No mobile energy or memory estimate can be inferred from desktop simulation.

Network results count application payload bytes in the local TLS benchmark and exclude handshake, framing and TLS overhead. Simulated clients share one host. The interactive monitor fetches one page at a time. Each update can omit unchanged rows and retains their original timestamps. Permission or device changes invalidate the cache.

The initial three-client CPU page benchmark used 9.08% main-process CPU on the process.cpuUsage scale, including three simulated clients. That measurement exposed repeated SQLite grant decoding for each metric. The corrected engine loads the authorized grant set once per synchronous response, then discards it. See the generated Phase-11-report.md for the final retest. These process CPU figures use a single logical processor as 100% and are separate from the Home figures.
