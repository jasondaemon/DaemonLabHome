# DaemonLab Home

I built a dashboard for my home lab to answer a deceptively simple question. Did everything make it through the night?

**[Launch the interactive tour →](https://jasondaemon.github.io/DaemonLabHome/)** · [Browse the screenshots on GitHub](#walk-through-the-dashboard)

All four nodes are ready and every public monitor is green. One scheduled job still failed. Can you spot it?

[![Open the dashboard tour. The overview shows a sunset clock, cluster gauges and a failed indexing job.](docs/images/overview.png)](https://jasondaemon.github.io/DaemonLabHome/)

## Walk through the dashboard

Use the sidebar or arrow keys in the interactive tour. To stay on GitHub, pick a screen below and follow the links between views. All readings are simulated.

| | | |
| --- | --- | --- |
| [01 · Overview](docs/overview.md) | [02 · Services](docs/services.md) | [03 · Hosts](docs/hosts.md) |
| [04 · Media](docs/media.md) | [05 · Development](docs/dev.md) | [06 · Office](docs/office.md) |
| [07 · Scheduled tasks](docs/tasks.md) | [08 · Updates](docs/updates.md) | [09 · Security](docs/security.md) |
| [10 · Network](docs/network.md) | [11 · Operations](docs/operations.md) | [12 · Storage](docs/storage.md) |

## A different kind of status page

[![Explore the pixel office with agents grouped by project](docs/images/office.png)](https://jasondaemon.github.io/DaemonLabHome/#office)

The [Office](docs/office.md) gives each agent a desk. Brief activity reports drive the characters, so I can see who is working without opening individual sessions.

## Behind the screens

The live portal runs on Kubernetes. A Python service collects and caches readings for an HTML, CSS and JavaScript frontend. I used SVG for the weather scene and charts, and pixel artwork for the office. This repository contains the guided tour. The live installation, its data and its deployment configuration stay private.

Office artwork adapted from [Habblaud](https://github.com/marmottajr/habblaud) under its [MIT license](docs/Habblaud-LICENSE.txt). The [security map](docs/security.md) uses [Natural Earth](https://www.naturalearthdata.com/) geography. The weather scene uses [SunCalc](https://github.com/mourner/suncalc).
