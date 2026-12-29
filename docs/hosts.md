# Hosts

**03 / 12**  ·  [← Services](services.md) · [All screens](../README.md#walk-through-the-dashboard) · [Media →](media.md)

## Why is echo at the top?

Echo is ready now, yet it recorded two container restarts in the last day. Its row rises above the others for review. The failure on Overview ran on atlas, so these restarts alone don’t explain it.

[![Four ready nodes with echo showing two container restarts in 24 hours](images/hosts.png)](images/hosts.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#hosts) · [View full size](images/hosts.png)*

Current readiness and recent restarts answer different questions. The host view keeps both in sight and shows CPU, RAM, root storage and pod counts for each machine.

[Compare local and shared storage →](storage.md)

**Source code** · [Node rows](../web/telemetry.js#L1277) · [Host readings](../backend/server.py#L152)

---

[← Services](services.md) · [All screens](../README.md#walk-through-the-dashboard) · [Media →](media.md)
