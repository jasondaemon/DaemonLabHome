# Network

**10 / 12**  ·  [← Security](security.md) · [All screens](../README.md#walk-through-the-dashboard) · [Operations →](operations.md)

## Can the lab reach the internet?

The gateway reports a 1,000 Mbps link. The lines show actual traffic and latency over time. On the right, all three independent targets responded and the DNS check passed.

[![A WAN history chart alongside three successful independent connectivity probes](images/network.png)](images/network.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#network) · [View full size](images/network.png)*

A fast link can coexist with a DNS failure. The portal keeps the two checks separate and breaks incident timelines at gaps in sampling.

[Compare public monitor status →](overview.md)

**Source code** · [WAN chart](../web/telemetry.js#L1445) · [Probe history](../collectors/connectivity.py#L56)

---

[← Security](security.md) · [All screens](../README.md#walk-through-the-dashboard) · [Operations →](operations.md)
