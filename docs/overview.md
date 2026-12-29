# Overview

**01 / 12**  ·  [All screens](../README.md#walk-through-the-dashboard) · [Services →](services.md)

## What needs attention?

All four nodes are ready and all eight public monitors are up. But look at Needs attention. The archive index failed at 6:02 PM. A green cluster can still miss a job.

[![A sunset clock, three gauges, four node graphs and one failed job](images/overview.png)](images/overview.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#overview) · [View full size](images/overview.png)*

I put exceptions next to the gauges so a single failure stays visible. The clock has a quieter job. It follows the local sky, with drifting clouds and rain that splashes off the digits in the running dashboard.

[Trace the failed job →](tasks.md)

**Source code** · [Weather scene](../web/weather.js#L146) · [Observations](../backend/weather.py#L21)

---

[All screens](../README.md#walk-through-the-dashboard) · [Services →](services.md)
