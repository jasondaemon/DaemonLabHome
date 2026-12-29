# Scheduled tasks

**07 / 12**  ·  [← Office](office.md) · [All screens](../README.md#walk-through-the-dashboard) · [Updates →](updates.md)

## Did the job run where it should?

Find archive-index in the first row. Its assigned host and execution host both say atlas. The job ran where expected but failed. The next run is due at 6:30 PM.

[![A schedule table showing archive-index failed on atlas at 6:02 PM](images/tasks.png)](images/tasks.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#tasks) · [View full size](images/tasks.png)*

The assignment comes from a saved inventory. Execution comes from the observed run. Keeping those columns separate helps distinguish a scheduling surprise from a job that failed after starting.

[Inspect atlas in the host list →](hosts.md)

**Source code** · [Schedule filters](../web/app.js#L319) · [Job history](../backend/server.py#L81)

---

[← Office](office.md) · [All screens](../README.md#walk-through-the-dashboard) · [Updates →](updates.md)
