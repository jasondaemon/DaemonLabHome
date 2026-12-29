# DaemonLab Home

I built a dashboard for my home lab to answer a deceptively simple question. Did everything make it through the night?

**[Launch the interactive tour →](https://jasondaemon.github.io/DaemonLabHome/)** · [Browse the source](#inside-the-code) · [Run the demo](#run-the-demo)

All four nodes are ready and every public monitor is green. One scheduled job still failed. Can you spot it?

[![Open the dashboard tour. The overview shows a sunset clock, cluster gauges and a failed indexing job.](docs/images/overview.png)](https://jasondaemon.github.io/DaemonLabHome/)

## Walk through the dashboard

Use the sidebar or arrow keys in the interactive tour. To stay on GitHub, pick a screen below and follow the links between views. All readings are simulated. Each screen links to the code that renders it and the Python that supplies its data.

| | | |
| --- | --- | --- |
| [01 · Overview](docs/overview.md) | [02 · Services](docs/services.md) | [03 · Hosts](docs/hosts.md) |
| [04 · Media](docs/media.md) | [05 · Development](docs/dev.md) | [06 · Office](docs/office.md) |
| [07 · Scheduled tasks](docs/tasks.md) | [08 · Updates](docs/updates.md) | [09 · Security](docs/security.md) |
| [10 · Network](docs/network.md) | [11 · Operations](docs/operations.md) | [12 · Storage](docs/storage.md) |

## A different kind of status page

[![Explore the pixel office with agents grouped by project](docs/images/office.png)](https://jasondaemon.github.io/DaemonLabHome/#office)

The [Office](docs/office.md) gives each agent a desk. Brief activity reports drive the characters, so I can see who is working without opening individual sessions.

## Inside the code

The live portal runs on Kubernetes. A Python service collects and caches readings for an HTML, CSS and JavaScript frontend. I used SVG for the weather scene and charts, and pixel artwork for the office. This public snapshot uses example addresses, a fictional roster and synthetic readings. The production configuration stays private.

| Start here | What to look for |
| --- | --- |
| [Weather animation](web/weather.js) | How the renderer measures the clock digits to place raindrop splashes |
| [Office floor](web/floor.js) and [desk status](backend/office.py) | How short status reports become movement and activity bubbles |
| [HTTP server](backend/server.py) | Per-source caching, stale readings and the static asset allowlist |
| [Collectors](collectors/) | Connectivity checks, traffic summaries and DNS correlation |
| [Image review](backend/advisories.py) | How the review queue accounts for a running build’s exposure |
| [Tests](tests/) | Fixtures for failed refreshes, missing telemetry and access decisions |

## Run the demo

The [hosted tour](https://jasondaemon.github.io/DaemonLabHome/) uses screenshots. To see the animations and interact with the dashboard, run the read-only sample server from the repository root with Python 3.12 or newer. It uses the standard library.

```sh
python3 backend/demo.py
```

Open [localhost:8080](http://127.0.0.1:8080/). Watch the rain hit the clock, select a desk in Office or open a review in Updates. The demo serves [sample responses](backend/sample.json) without contacting the lab. Sign-in, edits and live integrations are disabled. Some secondary views have no sample data.

[Deployment example and checks](deploy/README.md) · [Kustomize entry point](kustomization.yaml)

## Credits

Office artwork adapted from [Habblaud](https://github.com/marmottajr/habblaud) under its [MIT license](docs/Habblaud-LICENSE.txt). The [security map](docs/security.md) uses [Natural Earth](https://www.naturalearthdata.com/) geography. The weather scene uses [SunCalc](https://github.com/mourner/suncalc).
