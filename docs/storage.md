# Storage

**12 / 12**  ·  [← Operations](operations.md) · [All screens](../README.md#walk-through-the-dashboard) · [Start again →](overview.md)

## Where is space running low?

Volume 1 is 62.3% full with 3.02 TiB available. Volume 2 has 5.35 TiB free. Both grew by 2 GiB in this window. The network chart below shows how busy the storage server was.

[![Two healthy storage volumes with available capacity, traffic and CPU and memory meters](images/storage.png)](images/storage.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#storage) · [View full size](images/storage.png)*

Home separates shared volumes from node root filesystems. Several Kubernetes claims can use the same filesystem, so summing their reported capacity would count the same space more than once.

[Compare the node filesystems →](hosts.md)

**Source code** · [Storage panels](../web/telemetry.js#L864) · [Capacity math](../backend/server.py#L223)

---

[← Operations](operations.md) · [All screens](../README.md#walk-through-the-dashboard) · [Start again →](overview.md)
