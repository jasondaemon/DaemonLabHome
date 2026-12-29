# Media

**04 / 12**  ·  [← Hosts](hosts.md) · [All screens](../README.md#walk-through-the-dashboard) · [Development →](dev.md)

## Is the server doing extra work?

Two viewers are watching at once. Both streams use Direct Play. The server is sending 6.6 Mbps and doing no transcoding, so stream count alone would overstate the processing load.

[![Plex showing two streams, zero transcodes, playback progress and a library shelf](images/media.png)](images/media.png)

*Simulated data · [Open this screen in the interactive tour](https://jasondaemon.github.io/DaemonLabHome/#media) · [View full size](images/media.png)*

The live panel pairs player details with library counts and a release calendar. Playback progress and network use sit together so the next place to look is clear when a stream stalls.

[Check connection quality →](network.md)

**Source code** · [Playback panel](../web/media.js#L52) · [Media sessions](../backend/media.py#L99)

---

[← Hosts](hosts.md) · [All screens](../README.md#walk-through-the-dashboard) · [Development →](dev.md)
