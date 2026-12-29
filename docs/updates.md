# Updates

**08 / 12**  ·  [← Scheduled tasks](tasks.md) · [All screens](../README.md#walk-through-the-dashboard) · [Security →](security.md)

## Which image should get reviewed first?

Three images have newer tags. The gateway stands out because its external exposure raises its review priority from Medium to High. The original severity counts remain visible beside it.

[![An image review table with an external gateway raised from Medium to High priority](images/updates.png)](images/updates.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#updates) · [View full size](images/updates.png)*

Home matches advisory reports to deployed image digests. A newer tag and a package fix are separate signals. The tag alone cannot tell you whether that build includes the fix.

[Explore the security map →](security.md)

**Source code** · [Review dialog](../web/app.js#L519) · [Priority rules](../backend/advisories.py#L87)

---

[← Scheduled tasks](tasks.md) · [All screens](../README.md#walk-through-the-dashboard) · [Security →](security.md)
