# Security

**09 / 12**  ·  [← Updates](updates.md) · [All screens](../README.md#walk-through-the-dashboard) · [Network →](network.md)

## What does a dot represent?

Color identifies the source and size represents volume. Web sessions share the map with firewall events, application firewall events and CrowdSec decisions. A visit and a block mean different things.

[![A world map of synthetic firewall, web application firewall, CrowdSec and visitor counts](images/security.png)](images/security.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#security) · [View full size](images/security.png)*

The map uses approximate locations and aggregated counts. Several layers can describe the same activity, so adding them together would overcount. All locations in this example are simulated.

[See visits grouped by website →](operations.md)

**Source code** · [Map layers](../web/telemetry.js#L466) · [Location groups](../backend/telemetry.py#L594)

---

[← Updates](updates.md) · [All screens](../README.md#walk-through-the-dashboard) · [Network →](network.md)
