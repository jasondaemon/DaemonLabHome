"""Fixed, bounded portal queries. Only projected labels and numeric samples leave this module."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from ipaddress import ip_address
import json
import math
import re
import time
from urllib.parse import urlencode
from urllib.request import urlopen

PROM = "http://prometheus.metrics.svc.cluster.local:9090/api/v1/"
LOKI = "http://loki.metrics.svc.cluster.local:3100/loki/api/v1/"
POOL = ThreadPoolExecutor(5)
BAN = r'{namespace="demo-edge",container="crowdsec"} |= " ban on "'
GEO = (
    BAN
    + r" | regexp `crowdsecurity/(?P<scenario>[a-zA-Z0-9_-]+) by ip [^ ]+ \((?P<country>[A-Z]{2})/`"
)
ACCESS = '{job="demo-edge-access"}'
NODE = {f"192.0.2.{n}:9100": f"node{n}" for n in (11, 12, 13, 14)}

# (query, labels copied to response). Never forward a caller-provided expression.
CURRENT = {
    "security": {
        "sensor": ('up{job="crowdsec-demo-edge"}', ""),
        "decisions": ("sum by(origin,action,reason)(cs_active_decisions)", "origin action reason"),
        "alerts": ("sum by(reason)(cs_alerts)", "reason"),
        "feeds": ("sum by(source)(increase(cs_filesource_hits_total[1h]))", "source"),
        "parsed": ("sum by(source)(increase(cs_parser_hits_ok_total[1h]))", "source"),
        "polls": ("sum(increase(cs_lapi_bouncer_requests_total[1h]))", ""),
    },
    "edge": {
        "bans": ("sum by(country,scenario)(count_over_time(" + GEO + "[24h]))", "country scenario"),
        "responses": (
            "sum by(site,code)(count_over_time("
            + ACCESS
            + r' | regexp `^[^"]*"[^"]*" (?P<code>401|403|429|5[0-9]{2}) ` | code!="" [24h]))',
            "site code",
        ),
        "logs": ("sum(count_over_time(" + ACCESS + "[1h]))", ""),
    },
    "nas": {
        "system": (
            '{job="synology_snmp",__name__=~"temperature|systemStatus|systemFanStatus|powerStatus|cpuFanStatus|raidStatus"}',
            "__name__ raidName",
        ),
        "disks": (
            '{job="synology_snmp",__name__=~"disk(Model|HealthStatus|Status|BadSector|Temperature|RemainLife)"}',
            "diskID __name__ diskModel",
        ),
    },
    "infra": {
        "uptime": ('time()-node_boot_time_seconds{job="node-exporter"}', "instance"),
        "workloads": (
            'topk by(node)(8,sum by(node,namespace)(kube_pod_info and on(namespace,pod) (kube_pod_status_phase{phase="Running"} == 1)))',
            "node namespace",
        ),
        "byNode": (
            "sum by(node)(increase(kube_pod_container_status_restarts_total[24h])*on(namespace,pod) group_left(node) max by(namespace,pod,node)(kube_pod_info))",
            "node",
        ),
        "pods": (
            'count by(node)(kube_pod_info and on(namespace,pod) (kube_pod_status_phase{phase="Running"} == 1))',
            "node",
        ),
        "restart": (
            "topk(8,sum by(namespace,pod)(increase(kube_pod_container_status_restarts_total[24h])) > 0)",
            "namespace pod",
        ),
    },
    "wan": {
        "speed": ("max(unpoller_device_wan_speed_bps)/1e6", ""),
        "uptime": ("min(unpoller_wan_uptime_percentage >= 0)", ""),
        "clients": ("sum(unpoller_topology_clients_total)", ""),
    },
    "ops": {
        "build": ("publishing_build_status == 1", "status"),
        "workers": (
            "sum by(queue_name,metric)(publishing_queue_worker_health)",
            "queue_name metric",
        ),
        "failures": (
            'sum by(queue_name)(publishing_jobs{status=~"failed|error"} > 0)',
            "queue_name",
        ),
        "age": ("max(publishing_need_snapshot_age_seconds)", ""),
        "growth": (
            'max by(datname)(delta(cnpg_pg_database_size_bytes{datname!=""}[24h]))',
            "datname",
        ),
        "last": ("publishing_build_last_success_timestamp_seconds", ""),
        "jobs": ("publishing_queue_jobs", "queue_name status"),
        "runners": ("publishing_runner_health > 0", "runner_type health"),
        "size": ("max by(datname)(cnpg_pg_database_size_bytes)", "datname"),
        "sessions": ('sum by(datname)(cnpg_backends_total{datname!=""})', "datname"),
        "lag": ("max(cnpg_pg_replication_lag)", ""),
        "sites": ("sum by(site,day)(monitoring_web_visits_daily)", "site day"),
    },
}
HISTORY = {
    "security": {
        "local": ('sum(cs_active_decisions{origin="crowdsec",action="ban"})', ""),
        "lines": ("sum(rate(cs_filesource_hits_total[10m]))", ""),
    },
    "edge": {"hourly": ("sum(count_over_time(" + BAN + "[1h]))", "")},
    "nas": {
        "used": (
            'raidTotalSize{job="synology_snmp"}-raidFreeSize{job="synology_snmp"}',
            "raidName",
        ),
        "heat": ('diskTemperature{job="synology_snmp"}', "diskID"),
        "sectors": ('diskBadSector{job="synology_snmp"} >= 0', "diskID"),
    },
    "infra": {
        "tx": (
            'sum by(instance)(rate(node_network_transmit_bytes_total{job="node-exporter",device=~"en.*|eth.*"}[5m]))*8/1e6',
            "instance",
        ),
        "rx": (
            'sum by(instance)(rate(node_network_receive_bytes_total{job="node-exporter",device=~"en.*|eth.*"}[5m]))*8/1e6',
            "instance",
        ),
        "diskWrite": (
            'sum by(instance)(rate(node_disk_written_bytes_total{job="node-exporter",device=~"sd[a-z]+|nvme[0-9]+n[0-9]+|vd[a-z]+"}[5m]))/1048576',
            "instance",
        ),
        "diskRead": (
            'sum by(instance)(rate(node_disk_read_bytes_total{job="node-exporter",device=~"sd[a-z]+|nvme[0-9]+n[0-9]+|vd[a-z]+"}[5m]))/1048576',
            "instance",
        ),
        "rootUsed": (
            '(node_filesystem_size_bytes{job="node-exporter",mountpoint="/"}-node_filesystem_free_bytes{job="node-exporter",mountpoint="/"})/1073741824',
            "instance",
        ),
        "cpuSystem": (
            '100*avg by(instance)(rate(node_cpu_seconds_total{job="node-exporter",mode="system"}[10m]))',
            "instance",
        ),
        "cpuUser": (
            '100*avg by(instance)(rate(node_cpu_seconds_total{job="node-exporter",mode="user"}[10m]))',
            "instance",
        ),
        "available": ('node_memory_MemAvailable_bytes{job="node-exporter"}/1073741824', "instance"),
        "cpu": (
            '100-100*avg by(instance)(rate(node_cpu_seconds_total{job="node-exporter",mode="idle"}[10m]))',
            "instance",
        ),
        "memory": (
            '100*(1-node_memory_MemAvailable_bytes{job="node-exporter"}/node_memory_MemTotal_bytes{job="node-exporter"})',
            "instance",
        ),
    },
    "wan": {
        "download": ("sum(rate(unpoller_device_wan_receive_bytes_total[10m]))*8/1e6", ""),
        "upload": ("sum(rate(unpoller_device_wan_transmit_bytes_total[10m]))*8/1e6", ""),
    },
    "ops": {
        "sizes": CURRENT["ops"]["size"],
        "connections": ('sum(cnpg_backends_total{datname!=""})', ""),
        "backlog": ('sum(publishing_queue_jobs{status="queued"})', ""),
    },
}


def project(labels, fields):
    out = []
    for field in fields.split():
        v = labels.get(field, "")
        if field in SAFE:
            v = v if SAFE[field].fullmatch(v) else ""
        elif field == "instance":
            v = NODE.get(v, "")
        elif field == "source":
            v = v.split("/")[-1].removesuffix("-access.log")
        elif field == "diskID" and v.startswith("0x"):
            v = bytes.fromhex(v[2:]).decode("ascii")
        elif field == "country" and not re.fullmatch("[A-Z]{2}", v):
            v = "Unknown"
        elif field == "scenario" and not re.fullmatch("[a-zA-Z0-9_-]+", v):
            v = "Unclassified"
        out.append(v[:100])
    return out


def fetch(base, spec, bounds):
    q, fields = spec
    args = {"query": q}
    if bounds:
        args.update(bounds)
    url = base + ("query_range?" if bounds and "step" in bounds else "query?") + urlencode(args)
    with urlopen(url, timeout=7) as f:
        result = json.loads(f.read(2_000_000))
    if result.get("status") != "success":
        raise ValueError("Query unavailable")
    output = []
    for row in result["data"]["result"]:
        labels = project(row["metric"], fields)
        if bounds and "step" in bounds:
            points = [
                [int(t), round(float(n), 4)] for t, n in row["values"] if math.isfinite(float(n))
            ]
            if points:
                output.append([*labels, points])
        elif math.isfinite(float(row["value"][1])):
            output.append([*labels, round(float(row["value"][1]), 4)])
    return output


# Synology has an OVS mirror of its physical 10GbE uplink. Count only eth4.
NAS_TARGET = 'job="synology_snmp",instance="192.0.2.20:161"'
NAS_PORT = "{" + NAS_TARGET + ',ifName="eth4"}'


def nas_network(hours, bounds):
    window = {6: "5m", 24: "15m", 168: "1h"}[hours]
    nas = "{" + NAS_TARGET + "}"
    queries = {
        "link": (
            "{" + NAS_TARGET + ',ifName="eth4",__name__=~"ifHighSpeed|ifOperStatus"}',
            "__name__",
        ),
        "resources": (
            "{"
            + NAS_TARGET
            + ',__name__=~"ssCpuIdle|memTotalReal|memAvailReal|memCached|memBuffer"}',
            "__name__",
        ),
        "tcpSamples": (f"count_over_time(tcpRetransSegs{nas}[{hours}h])", ""),
        "retrans": (f"increase(tcpRetransSegs{nas}[{hours}h])", ""),
    }
    for direction in ("In", "Out"):
        for field in ("Discards", "Errors"):
            key = "if" + direction + field
            queries[key] = (f"increase({key}{NAS_PORT}[{hours}h])", "")
    jobs = {key: POOL.submit(fetch, PROM, spec, None) for key, spec in queries.items()}
    for key, direction in [("download", "In"), ("upload", "Out")]:
        query = f"rate(ifHC{direction}Octets{NAS_PORT}[{window}])*8/1e6"
        jobs[key] = POOL.submit(fetch, PROM, (query, ""), bounds)
    return jobs


def collect(group, hours):
    edge = group == "edge"
    step = 3600 if edge else {6: 300, 24: 900, 168: 3600}[hours]
    end = int(time.time()) - (60 if edge else 0)
    bounds = dict(start=end - hours * 3600 + (step if edge else 0), end=end, step=step)
    tasks = {
        key: POOL.submit(fetch, LOKI if edge else PROM, spec, span)
        for config, span in ((CURRENT[group], None), (HISTORY[group], bounds))
        for key, spec in config.items()
    }
    if group == "nas":
        tasks.update(nas_network(hours, bounds))
    if group == "wan":
        for direction in ("receive", "transmit"):
            for kind in ("dropped", "errors"):
                expr = f"sum(increase(unpoller_device_wan_{direction}_{kind}_total[{hours}h]))"
                tasks[direction + kind] = POOL.submit(fetch, PROM, (expr, ""), None)
    data = {"bounds": bounds, "missing": []}
    for key, job in tasks.items():
        try:
            data[key] = job.result()
        except Exception as exc:
            print("telemetry", group, key, type(exc).__name__, flush=True)
            data["missing"].append(key)
    return data


def native_wan(hours):
    with urlopen("http://flows.metrics.svc:8088/wan" + str(hours), timeout=3) as response:
        data = json.loads(response.read(64000))
    step = 3600 if hours == 168 else 300
    rows = data["rows"]
    if (
        not -60 <= time.time() - data["at"] <= (3900 if hours == 168 else 900)
        or data["step"] != step
        or not 0 < len(rows) <= hours * 3600 // step
        or any(
            len(r) != 5
            or type(r[0]) is not int
            or any(
                v is not None and (type(v) not in (float, int) or not math.isfinite(v) or v < 0)
                for v in r
            )
            for r in rows
        )
    ):
        raise ValueError("Invalid WAN samples")
    return dict(at=data["at"], step=step, rows=rows)


def connectivity(hours):
    with urlopen("http://probes.metrics.svc:8092/" + str(hours), timeout=3) as response:
        return json.loads(response.read(64000))


def wifi_history():
    hours, step = 24, 300
    with urlopen("http://flows.metrics.svc:8088/wifi24", timeout=3) as response:
        data = json.loads(response.read(200000))
    if data["step"] != step or not -60 <= time.time() - data["at"] <= step * 2 + 300:
        raise ValueError("Stale Wi-Fi history")
    bands = data["bands"]
    if "all" not in bands or set(bands) - {"all", "na", "ng", "6e"}:
        raise ValueError("Unexpected radio band")
    for rows in bands.values():
        if not 0 < len(rows) <= hours * 3600 // step or any(
            len(r) != 8
            or type(r[0]) is not int
            or any(
                v is not None and (type(v) not in (float, int) or not math.isfinite(v) or v < 0)
                for v in r
            )
            for r in rows
        ):
            raise ValueError("Invalid Wi-Fi samples")
    return dict(at=data["at"], step=step, bands=bands, health=data.get("health", {}))


def wireless():
    end = int(time.time())
    bounds = dict(start=end - 23 * 3600, end=end, step=3600)
    wifi = '{wired="false",ap_name!=""}'
    queries = {
        "quality": "100*avg by(ap_name)(unpoller_client_satisfaction_ratio" + wifi + " >= 0)",
        "signal": "avg by(ap_name)(unpoller_client_radio_signal_db" + wifi + " < 0)",
        "clients": "count by(ap_name)(unpoller_client_satisfaction_ratio" + wifi + ")",
        "weak": "count by(ap_name)(unpoller_client_radio_signal_db" + wifi + " < -70)",
    }
    jobs = {k: POOL.submit(fetch, PROM, (expr, "ap_name"), None) for k, expr in queries.items()}
    events = SYSLOG + ' |= "|WiFi Client Disconnected|"'
    jobs["leaves"] = POOL.submit(
        fetch, LOKI, ("sum(count_over_time(" + events + "[1h]))", ""), bounds
    )
    jobs["coverage"] = POOL.submit(
        fetch, LOKI, ("sum(count_over_time(" + SYSLOG + "[1h]))", ""), bounds
    )
    jobs["trend"] = POOL.submit(
        fetch, PROM, ("100*avg(unpoller_client_satisfaction_ratio" + wifi + " >= 0)", ""), bounds
    )
    out = {"bounds": bounds, "missing": []}
    for k, job in jobs.items():
        try:
            out[k] = job.result()
        except Exception:
            out["missing"].append(k)
    return out


def versions():
    url = "http://versions.metrics.svc:9112/inventory.json"
    with urlopen(url, timeout=15) as r:
        rows = json.loads(r.read(4000000))
    fields = (
        "namespace",
        "workload",
        "container",
        "image",
        "current_tag",
        "available_tag",
        "status",
    )
    nodes = fetch(
        PROM, ("max by(node,kubelet_version)(kube_node_info)", "node kubelet_version"), None
    )
    try:
        with urlopen("https://api.github.com/repos/k3s-io/k3s/releases/latest", timeout=5) as r:
            latest = json.loads(r.read(1000000))["tag_name"]
    except (OSError, KeyError, ValueError):
        latest = None
    return dict(
        rows=[{k: item.get(k) for k in fields} for item in rows], nodes=nodes, latest=latest
    )


def sources():
    return (
        {
            "svActivity": (sv_activity, 12),
            "map24": (map_day, 300),
            "waf24": (waf_day, 300),
            "wifi24": (wifi_history, 120),
            "wireless": (wireless, 120),
            "versions": (versions, 1800),
        }
        | {"nativeWan" + str(n): (lambda n=n: native_wan(n), 60) for n in (6, 24, 168)}
        | {"link" + str(n): (lambda n=n: connectivity(n), 30) for n in (6, 24, 168)}
        | {
            "contentBlocks": (content_summary, 90),
            "gateway24": (gateway, 600),
            "diskHealth": (lambda: dict(disks=fetch(PROM, CURRENT["nas"]["disks"], None)), 300),
        }
        | {
            group + str(hours): (
                lambda g=group, t=hours: collect(g, t),
                300 if group == "edge" or hours == 168 else 120,
            )
            for group in CURRENT
            for hours in ([24] if group == "edge" else [6, 24, 168])
        }
    )


# The same messages arrive in two streams. The raw relay preserves the original
# CEF event type and firewall prefix. Only aggregate series are requested.
SYSLOG = '{job="syslog",source="syslog_raw"}'
EVENTS = (
    "Threat Detected and Blocked",
    "Threat Detected",
    "Blocked by Firewall",
    "Content Filter Blocked",
    "Blocked by Content Filter",
    "Content Filtering Blocked",
    "Ad Blocked",
    "New WiFi Client Connected",
    "New Wired Client Connected",
)
CEF = (
    SYSLOG
    + ' |= "CEF:" | regexp `CEF:[0-9]+[|][^|]+[|][^|]+[|][^|]+[|][^|]+[|](?P<event>'
    + "|".join(EVENTS)
    + ')[|]` | event!=""'
)
RULE = (
    SYSLOG
    + r' |= " IN=" | regexp `\[(?P<rule>[A-Z0-9_-]+)\] (?:DESCR="(?:PortForward DNAT \[(?P<forward>HTTPS|HTTP|Minecraft TCP|Minecraft UDP)\]|[^"]*)" )?IN=` | rule!=""'
)
THREAT = (
    SYSLOG + ' |= "|Threat Detected and Blocked|"'
    " | regexp `UNIFIrisk=(?P<risk>[a-zA-Z]+) `"
    " | regexp `UNIFIsrcRegion=(?P<region>[A-Z]{2}) `"
    " | regexp `UNIFIipsSignature=(?P<signature>.+?) UNIFIipsSignatureId=`"
    " | regexp `UNIFIipsSignatureId=(?P<sid>[0-9]+) `"
)
GATEWAY = {
    "events": ("sum by(event)(count_over_time(" + CEF + "[1h]))", "event"),
    "rules": ("sum by(rule,forward)(count_over_time(" + RULE + "[1h]))", "rule forward"),
    "threats": (
        "sum by(risk,region,signature,sid)(count_over_time(" + THREAT + "[1h]))",
        "risk region signature sid",
    ),
    "stream": ("sum(count_over_time(" + SYSLOG + "[1h]))", ""),
}
# Never send free-form firewall descriptions, client names, addresses, or URLs.
SAFE = {
    "event": re.compile("|".join(EVENTS)),
    "rule": re.compile("[A-Z0-9_-]{1,50}"),
    "forward": re.compile("HTTPS|HTTP|Minecraft TCP|Minecraft UDP"),
    "risk": re.compile("low|medium|high|critical|informational", re.I),
    "region": re.compile("[A-Z]{2}"),
    "sid": re.compile("[0-9]{1,12}"),
    "signature": re.compile(r"(?:ET|GPL|SURICATA|ETPRO|UI) [A-Za-z0-9 ()_:,+-]{1,140}"),
}


RESOLVERS = {"192.0.2.13": "primary", "192.0.2.14": "secondary"}
NODES = {"192.0.2." + n: "node" + n for n in ("11", "12", "13", "14")}


def dns_matches(role):
    with urlopen("http://dns-match-" + role + ".dns.svc:8091/matches", timeout=3) as response:
        return {
            (stamp, domain, dest): client
            for stamp, domain, dest, client in json.loads(response.read(4_000_000))
        }


def name_clients(rows):
    # Use the UniFi client inventory near the event, avoiding current DHCP lease guesses.
    ips = {b["clientIp"] for b in rows if b.get("clientIp") and not b.get("clientName")}
    if not ips or len(ips) > 64:
        return
    pattern = "|".join(ip.replace(".", "[.]") for ip in sorted(ips))
    params = dict(
        query='timestamp(unpoller_client_receive_bytes_total{job="unpoller",ip=~"'
        + pattern
        + '"})',
        start=int(min(b["time"] for b in rows) / 60000) * 60,
        end=int(time.time()),
        step=60,
    )
    with urlopen(PROM + "query_range?" + urlencode(params), timeout=3) as response:
        series = json.loads(response.read(2_000_000))["data"]["result"]
    names = {}
    for s in series:
        m = s["metric"]
        for minute, sample in s["values"]:
            if 0 <= minute - float(sample) <= 90 and m.get("name"):
                names.setdefault((m["ip"], int(minute) // 60), set()).add(m["name"][:128])
    for b in rows:
        labels = names.get((b.get("clientIp"), b["time"] // 60000), set())
        if len(labels) == 1 and not b.get("clientName"):
            b["clientName"] = next(iter(labels))


def attribute(rows):
    jobs = {
        ip: POOL.submit(dns_matches, RESOLVERS[ip])
        for ip in {b["ip"] for b in rows if b.get("dns") and b["ip"] in RESOLVERS}
    }
    for ip, job in jobs.items():
        try:
            matched = job.result()
        except Exception:
            matched = None
        for b in rows:
            if not b.get("dns") or b["ip"] != ip:
                continue
            b["viaDns"] = True
            if matched is None:
                b["match"] = "Unavailable"
                continue
            client = matched.get((b["time"], b["domain"], b["address"]))
            if client == "ambiguous":
                b["match"] = "Multiple clients"
            elif client:
                b["clientIp"] = str(ip_address(client))
                b["clientName"] = NODES.get(client, "")
            else:
                b["match"] = "No match"
    try:
        name_clients(rows)
    except Exception:
        pass  # IP attribution still works without historical names.


def content_details():
    with urlopen("http://flows.metrics.svc:8088/recent", timeout=3) as response:
        data = json.loads(response.read(8_000_000))
    now = time.time()
    if not -60 <= now - data["at"] <= 1200 or len(data["rows"]) > 2000:
        raise ValueError("Invalid or stale block details")
    keys = ("time", "device", "ip", "domain", "address", "policy", "ad")
    rows = [
        dict({k: b[k] for k in keys}, dns=b.get("dns", False))
        for b in data["rows"]
        if now - 21600 <= b["time"] / 1000 <= now
    ]
    attribute(rows)
    for row in rows:
        row.pop("dns")
    return dict(at=data["at"], partial=bool(data["partial"]), rows=rows)


def content_summary():
    with urlopen("http://flows.metrics.svc:8088/summary", timeout=3) as response:
        data = json.loads(response.read(2048))
    keys = ("at", "reported", "flows", "domains", "clients", "adOverlap", "last")
    values = {k: data[k] for k in keys}
    hours = data["hourly"]
    if (
        len(hours) != 24
        or any(type(v) is not int or v < 0 for v in [*values.values(), *hours])
        or sum(hours) != data["flows"]
        or type(data["partial"]) is not bool
        or not -60 <= time.time() - data["at"] <= 1200
    ):
        raise ValueError("Invalid or stale content snapshot")
    return dict(values, hourly=hours, partial=data["partial"])


def gateway():
    end = int(time.time() - 60) // 3600 * 3600
    bounds = dict(start=end - 23 * 3600, end=end, step=3600)
    jobs = {k: POOL.submit(fetch, LOKI, spec, bounds) for k, spec in GATEWAY.items()}
    jobs["inventory"] = POOL.submit(
        fetch,
        PROM,
        (
            '{job="unpoller",__name__=~"unpoller_firewall_rules_(total|enabled|logging_enabled)"}',
            "__name__",
        ),
        None,
    )
    out = {"bounds": bounds, "missing": []}
    for key, job in jobs.items():
        try:
            out[key] = job.result()
        except Exception as exc:
            print("gateway", key, type(exc).__name__, flush=True)
            out["missing"].append(key)
    if "threats" in out:
        # Retain the existing totals contract, using the same hourly buckets as events.
        out["threatHours"] = out["threats"]
        out["threats"] = [
            [*labels, sum(n for _, n in points)] for *labels, points in out["threatHours"]
        ]
    return out


# Map coordinates are estimates. Country-only events stay separate from cities.
def locations(rows):
    countries = json.loads(Path(__file__).with_name("countries.json").read_text())
    points = []
    total = 0
    for lat, lon, city, cc, site, count in rows:
        count = int(count)
        total += count
        country_only = False
        try:
            lat, lon = float(lat), float(lon)
            if not (-90 <= lat <= 90 and -180 <= lon <= 180) or lat == lon == 0:
                raise ValueError
        except (ValueError, TypeError):
            if cc not in countries:
                continue
            lat, lon = countries[cc]
            country_only = True
        points.append(
            [
                round(lat, 2),
                round(lon, 2),
                "" if country_only else city,
                cc,
                site if re.fullmatch(r"[a-zA-Z0-9.-]{1,100}", site) else "",
                count,
                country_only,
            ]
        )
    return dict(total=total, points=points)


def geo_events(stream):
    fields = (
        "geoip_location_latitude geoip_location_longitude geoip_city_name geoip_country_code site"
    )
    query = "sum by(" + fields.replace(" ", ",") + ")(count_over_time(" + stream + "[24h]))"
    return fetch(LOKI, (query, fields), None)


def waf_day():
    # The audit stream also includes successful and application-denied requests.
    rows = geo_events(r'{job="demo-edge-modsec"} |~ `"is_interrupted":\s*true`')
    sites = {}
    for *_, site, n in rows:
        key = site if re.fullmatch(r"[a-zA-Z0-9.-]{1,100}", site) else "Unknown"
        sites[key] = sites.get(key, 0) + int(n)
    return dict(**locations(rows), sites=sorted(sites.items(), key=lambda r: -r[1]))


def firewall_day():
    stream = (
        SYSLOG + r" |~ `WAN_(LOCAL|IN)-D-|[|](Threat Detected and Blocked|Blocked by Firewall)[|]`"
    )
    return locations(geo_events(stream))


def crowd_day():
    rows = fetch(LOKI, ("sum by(country)(count_over_time(" + GEO + "[24h]))", "country"), None)
    return locations([("", "", "", cc, "", n) for cc, n in rows])


def visit_day():
    with urlopen(
        "http://visits.metrics.svc.cluster.local:9110/traffic-map.json", timeout=6
    ) as response:
        rows = json.loads(response.read(2000000))
    data = locations([(r["lat"], r["lon"], "", "", r["site"], r["Value"]) for r in rows])
    # Umami exporter supplies coordinates only. Label nearby cities within ~20 km.
    places = json.loads(Path(__file__).with_name("places.json").read_text())
    for point in data["points"]:
        lat, lon = point[:2]
        scale = math.cos(math.radians(lat))
        closest = 20 / 111
        for y, x, name in places:
            if abs(y - lat) > closest:
                continue
            distance = math.hypot(lat - y, (lon - x) * scale)
            if distance < closest:
                point[2] = "Near " + name
                closest = distance
    return data


def map_day():
    jobs = {
        k: POOL.submit(fn)
        for k, fn in [("firewall", firewall_day), ("crowd", crowd_day), ("visits", visit_day)]
    }
    result = {}
    for key, job in jobs.items():
        try:
            result[key] = job.result()
        except Exception as exc:
            print("map24", key, type(exc).__name__, flush=True)
    return result


# This feed is LAN-visible. Never return raw lines, messages, output, commands,
# URLs, source names or identifiers. Only structured operational fields qualify.
def activity_event(stamp, raw):
    try:
        row = json.loads(raw)
    except ValueError:
        return
    if not isinstance(row, dict):
        return

    def tag(key):
        v = row.get(key)
        return v if isinstance(v, str) and re.fullmatch("[a-z][a-z0-9_-]{0,55}", v) else ""

    event, service = tag("event"), tag("service")
    if not event or not service or event == "build_direct_output":
        return
    level = str(row.get("level")).upper()
    if level not in ("INFO", "DEBUG", "WARN", "WARNING", "ERROR", "FATAL", "CRITICAL"):
        level = "OTHER"
    details = []
    if event == "build_failed" and "Public report does not serve the activated revision" in str(
        row.get("output", "")
    ):
        details.append("Public report revision mismatch")
    for k in ("job_type", "queue_name", "runner_type", "status"):
        v = tag(k)
        if v and v not in details:
            details.append(v)
    for k in (
        "found_count",
        "accepted_count",
        "filtered_count",
        "error_count",
        "count",
        "scheduled_jobs",
        "launch_jobs",
        "discovery_jobs",
        "build_jobs",
        "removed",
    ):
        v = row.get(k)
        if type(v) is int and 0 <= v < 10**10:
            details.append(str(v) + " " + k.removesuffix("_count"))
    return [int(stamp) // 1000000, level, service, event, details]


def sv_activity():
    end = time.time_ns()
    args = dict(
        query='{namespace="publishing"} |= `"event"` != `"build_direct_output"`',
        start=end - 3600 * 10**9,
        end=end,
        limit=150,
        direction="backward",
    )
    with urlopen(LOKI + "query_range?" + urlencode(args), timeout=7) as response:
        result = json.loads(response.read(4000000))
    events = [
        activity_event(t, line)
        for stream in result["data"]["result"]
        for t, line in stream["values"]
    ]
    return sorted(filter(None, events), key=lambda r: r[0], reverse=True)[:100]
