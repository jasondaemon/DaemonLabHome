// Fixed sources shared with the portal cache. No browser credentials or query proxy.
const Telemetry = (() => {
  const groups = {
    security: 'security',
    storage: 'nas',
    hosts: 'infra',
    network: 'wan',
    operations: 'ops',
  };
  const hours = () => ([6, 24, 168].includes(+filters.range) ? +filters.range : 24);
  const key = () => groups[view] + hours();
  const extra = () =>
    view === 'operations' && filters.panel === 'activity'
      ? pausedFeed
        ? []
        : ['svActivity']
      : view === 'security'
        ? tabNeeds()
        : view === 'network'
          ? filters.panel === 'wireless'
            ? ['wireless', 'wifi24']
            : filters.panel === 'nac'
              ? ['nac']
              : [key(), 'link' + hours(), 'nativeWan' + hours()]
          : view === 'updates' && filters.panel === 'versions'
            ? ['versions']
            : view === 'operations' && filters.panel === 'databases'
              ? [key(), 'tasks']
              : groups[view]
                ? [key()]
                : [];
  const value = (rows) => rows?.[0]?.at(-1);
  const fmt = (v, unit = '', digits = 0) =>
    Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: digits }) + unit : '—';
  const num = (rows, pred = () => true) => rows?.filter(pred).reduce((a, r) => a + r.at(-1), 0);
  const sort = (rows) => [...rows].sort((a, b) => b.at(-1) - a.at(-1));
  const stat = (k, v, caption, c = '') =>
    `<div class="tStat"><small>${h(k)}</small><strong class="${c}">${h(v)}</strong><small>${h(caption)}</small></div>`;
  const box = (title, body, sub = '') =>
    `<div class="box tBox"><h2>${h(title)}</h2><small>${h(sub)}</small>${body}</div>`;
  const pair = (a, b) => `<div class="tPair">${a}${b}</div>`;
  const line = (k, v, detail = '', c = '') =>
    `<div class="tLine"><span>${h(k)}${detail ? `<small>${h(detail)}</small>` : ''}</span><b class="${c}">${h(v)}</b></div>`;
  function header(title, d) {
    const ranges = [
      [6, '6h'],
      [24, '24h'],
      [168, '7d'],
    ]
      .map(([n, t]) => {
        const params = new URLSearchParams({ ...filters, range: n });
        return `<a href="#${view}?${h(params)}" ${n === hours() ? 'aria-current="true"' : ''}>${t}</a>`;
      })
      .join('');
    return (
      `<div class="tHead"><div><h2>${h(title)}</h2><small>${cache[key()]?.at ? 'Sampled ' + date(cache[key()].at) + ' ET' : 'Reading metrics…'}</small></div>
   <div class="tRanges" aria-label="Trend window">${ranges}</div></div>` + missing(d)
    );
  }
  function missing(d) {
    return d?.missing?.length
      ? `<p class="warn">Unavailable readings · ${h(d.missing.join(', '))}</p>`
      : '';
  }
  const series = (rows, id) => rows?.find((r) => r[0] === id)?.at(-1);
  function plot(title, points, bounds, unit = '', color = 'var(--mint)', digits = 1) {
    if (!points?.length) return box(title, empty('No samples in this window'));
    const vals = points.map((r) => r[1]),
      lo = Math.min(...vals),
      hi = Math.max(...vals);
    const floor = unit === '%' || lo === hi ? 0 : Math.max(0, lo - (hi - lo) * 0.1);
    const top = unit === '%' ? 100 : hi || 1;
    let path = '',
      last;
    const hits = points
      .map(([t, v], i) => {
        const x = ((t - bounds.start) / (bounds.end - bounds.start)) * 400;
        const y = 77 - (70 * (v - floor)) / (top - floor);
        path +=
          (last == null || t - last > bounds.step * 1.5 ? 'M' : 'L') +
          x.toFixed(2) +
          ' ' +
          y.toFixed(2);
        last = t;
        const text = date(t) + ' ET · ' + fmt(v, unit, digits);
        return `<rect x="${x - (205 * bounds.step) / (bounds.end - bounds.start)}" width="${(410 * bounds.step) / (bounds.end - bounds.start)}" height="84" data-sample="${h(text)}"/>`;
      })
      .join('');
    const readout = 'Low ' + fmt(lo, unit, digits) + '  ·  High ' + fmt(hi, unit, digits);
    return `<div class="tChart" style="--trace:${color}"><div class="tLine"><span>${h(title)}</span><b>${fmt(vals.at(-1), unit, digits)}</b></div>
   <svg viewBox="0 0 400 84" preserveAspectRatio="none" role="img" aria-label="${h(title + ' ' + readout)}">
   <path d="M0 7h400M0 42h400M0 77h400" stroke="#ffffff13"/>
   <path d="${path}" stroke="currentColor" fill="none" stroke-width="2" vector-effect="non-scaling-stroke"/>${hits}</svg>
   <div class="tAxis"><span>${date(bounds.start)}</span><span>${date(bounds.end)} ET</span></div>
   <small data-default="${h(readout)}">${h(readout)}</small></div>`;
  }
  document.addEventListener('pointerover', (e) => {
    if (e.target.dataset?.sample)
      e.target.closest('.tChart').querySelector('small').textContent = e.target.dataset.sample;
  });
  document.addEventListener('pointerout', (e) => {
    if (e.target.dataset?.sample) {
      const s = e.target.closest('.tChart').querySelector('small');
      s.textContent = s.dataset.default;
    }
  });
  function ranked(rows, unit = '') {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return (
      rows
        .map(
          ([k, v]) =>
            `<div class="tRank" style="--level:${(100 * v) / max}%">${line(k, fmt(v, unit))}</div>`,
        )
        .join('') || empty('No reported entries')
    );
  }
  function group(rows, index) {
    const m = new Map();
    for (const r of rows || []) m.set(r[index], (m.get(r[index]) || 0) + r.at(-1));
    return sort(m);
  }
  const clean = (s) =>
    s
      .replace(/^crowdsecurity\//, '')
      .replace(/^http-/, '')
      .replaceAll(/[-_]/g, ' ');
  const tabs = {
    overview: 'Overview',
    perimeter: 'Perimeter',
    map: 'Map',
    firewall: 'Firewall',
    threats: 'Threats',
    content: 'Content',
  };
  const panel = () =>
    Object.hasOwn(tabs, filters.panel) ? filters.panel : filters.country ? 'perimeter' : 'overview';
  const tabNeeds = () =>
    ({
      overview: ['security24', 'gateway24', 'contentBlocks', 'updateSummary'],
      perimeter: [key(), 'edge24', 'waf24'],
      map: ['map24', 'waf24'],
      threats: ['gateway24'],
      firewall: ['gateway24'],
      content: ['contentBlocks', 'contentDetails'],
    })[panel()];
  const flowLink = () => ext('https://unifi.ui.com/', 'Open UniFi Flows');
  const sumPoints = (pts) => pts?.reduce((sum, [t, v]) => sum + v, 0);
  function hourly(g, rows) {
    const streams = value(g.stream);
    if (!streams || !rows) return [];
    const totals = new Map(streams.map(([t]) => [t, 0]));
    for (const row of rows)
      for (const [t, n] of row.at(-1)) if (totals.has(t)) totals.set(t, totals.get(t) + n);
    return [...totals];
  }
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
  function blockSource(b) {
    if (!b.viaDns) return `<div>${h(b.device || 'Unknown device')}<small>${h(b.ip)}</small></div>`;
    const client = b.clientIp
      ? `<b>${h(b.clientName || b.clientIp)}</b>${b.clientName ? '<small>' + h(b.clientIp) + '</small>' : ''}`
      : h(b.match);
    return `<div>${client}<small class="blockVia">via ${h(b.device || 'Pi-hole')} · ${h(b.ip)}</small></div>`;
  }
  function blockRows(rows, q) {
    const term = q.trim().toLowerCase();
    const matches = rows.filter((b) =>
      [
        b.clientName,
        b.clientIp,
        b.match,
        b.device,
        b.ip,
        b.domain,
        b.address,
        b.policy,
        b.ad ? 'Ad blocking' : '',
        'Content filtering',
      ]
        .join(' ')
        .toLowerCase()
        .includes(term),
    );
    const count = term ? fmt(matches.length) + ' of ' + fmt(rows.length) : fmt(rows.length);
    return (
      `<small aria-live="polite">${count} blocked flows · newest first</small>` +
      (matches.length
        ? `<div class="blockScroll" data-scroll="contentFlows">
    <div class="blockGrid blockHeader"><span>Time (ET)</span><span>Requesting device</span><span>Destination</span><span>Policy</span></div>
    ${matches
      .map(
        (b) => `<div class="blockGrid">
     <time datetime="${new Date(b.time).toISOString()}">${clock.format(b.time)}</time>
     ${blockSource(b)}
     <div><strong>${h(b.domain || b.address || 'Unknown destination')}</strong>${b.domain ? '<small>' + h(b.address) + '</small>' : ''}</div>
     <div>${h(b.policy || 'Content filtering')}${b.ad ? '<small>Also matched ad blocking</small>' : ''}</div>
    </div>`,
      )
      .join('')}</div>`
        : empty(rows.length ? 'No matching flows' : 'No content blocks in the last six hours'))
    );
  }
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'blockSearch') return;
    $('#blockList').innerHTML = blockRows(data('contentDetails').rows, e.target.value);
  });
  document.addEventListener('click', (e) => {
    const selected = e.target.closest('[data-block]')?.dataset.block,
      el = $('#blockSearch');
    if (!selected || !el) return;
    el.value = el.value === selected ? '' : selected;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  function recentBlocks() {
    const d = data('contentDetails'),
      q = $('#blockSearch')?.value || '';
    const title = 'Blocked traffic · Last 6 hours';
    if (cache.contentDetails?.error || (d && now() - d.at > 1200))
      return box(title, empty('Recent details unavailable'));
    if (!d) return box(title, empty('Reading recent blocks…'));
    return `<section class="box tBox"><div class="tHead"><div><h2>${title}</h2><small>${d.partial ? 'Partial results · ' : ''}Updated ${date(d.at)} ET</small></div>
   <input id="blockSearch" type="search" autocomplete="off" aria-label="Filter blocked traffic" placeholder="Device, IP, domain or policy" value="${h(q)}"></div>
   ${d.rows.some((b) => b.viaDns) ? '<small>For forwarded DNS, the first device is the client Pi-hole saw. It may be another resolver. The “via” line shows the forwarder UniFi blocked.</small>' : ''}
   <div class="leaders">${['device', 'domain']
     .map((field) => {
       const labels = d.rows
         .map((b) => [
           field === 'domain'
             ? b.domain || b.address
             : b.clientName || b.clientIp || (b.viaDns ? '' : b.device || b.ip),
           1,
         ])
         .filter((r) => r[0]);
       return `<div><small>Top ${field}s</small>${group(labels, 0)
         .slice(0, 3)
         .map(
           ([label, count]) =>
             `<button type="button" data-block="${h(label)}">${h(label)} <b>${count}</b></button>`,
         )
         .join('')}</div>`;
     })
     .join('')}</div>
   <div id="blockList">${blockRows(d.rows, q)}</div></section>`;
  }
  const threatKinds = [
    [
      /^ET CINS Active Threat Intelligence Poor Reputation IP group \d+$/i,
      'CINS reputation list',
      'The source IP matched a reputation list. Group numbers identify parts of that list. They do not count individual attackers.',
      'Review repeated activity against the same service in UniFi before changing a rule.',
    ],
    [
      /^ET DROP Dshield Block Listed Source group \d+$/i,
      'DShield blocklist',
      'The source address appeared on the DShield list. The match alone does not identify a specific exploit.',
      'Check the destination service if the volume rises.',
    ],
    [
      /^GPL WEB_SERVER 403 Forbidden$/i,
      'HTTP 403 responses',
      'This rule matched a forbidden response. An access denial can also come from normal authentication or permission checks.',
      'Compare the busiest hour with web access logs for unexpected denials.',
    ],
    [
      /^ET SCAN .*Webcrawler User-Agent/i,
      'Search crawler requests',
      'The request claimed a crawler identity. A user-agent string cannot verify who sent it.',
      'Verify the source before allowing a crawler.',
    ],
    [
      /^ET SCAN LeakIX Inbound User-Agent$/i,
      'LeakIX scanner requests',
      'The client identified itself as a service discovery scanner.',
      'Confirm the destination was meant to be publicly reachable.',
    ],
    [
      /^ET SCAN WordPress Scanner Performing Multiple Requests to Windows Live Writer XML$/i,
      'WordPress discovery probes',
      'Repeated requests matched a WordPress discovery pattern. This can happen on sites that do not use WordPress.',
      'Check the web logs for unexpected successful responses.',
    ],
    [
      /^ET WEB_SERVER WEB-PHP phpinfo access$/i,
      'PHP diagnostics requests',
      'A request matched the PHP diagnostic page signature. The alert does not establish that the page was served.',
      'Check that the destination does not expose a diagnostic page.',
    ],
  ];
  const threatOrder = ['critical', 'high', 'medium', 'low', 'informational', 'unrated'];
  function threatView(g) {
    if (!g.threats)
      return empty(
        g.missing?.includes('threats')
          ? 'Signature data unavailable'
          : 'Reading blocked detections…',
      );
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    const region = (c) => (/^[A-Z]{2}$/.test(c) ? names.of(c) || c : 'Unknown');
    const rows = g.threats.map(([risk, code, sig, sid, n]) => [
      (risk || 'unrated').toLowerCase(),
      code,
      sig,
      sid,
      n,
    ]);
    const levels = group(rows, 0).sort(
      (a, b) => threatOrder.indexOf(a[0]) - threatOrder.indexOf(b[0]),
    );
    const selected = levels.some(([r]) => r === filters.risk) ? filters.risk : '';
    const visible = rows.filter((r) => !selected || r[0] === selected),
      total = num(visible);
    const buckets = new Map();
    for (const row of visible) {
      const [, , sig, sid] = row;
      const kind = threatKinds.find((k) => k[0].test(sig));
      const title = kind?.[1] || sig || 'Unclassified rule ' + sid;
      if (!buckets.has(title)) buckets.set(title, { title, kind, items: [] });
      buckets.get(title).items.push(row);
    }
    const times = new Map(
      (g.threatHours || []).map((r) => [
        JSON.stringify([(r[0] || 'unrated').toLowerCase(), ...r.slice(1, 4)]),
        r[4],
      ]),
    );
    const seriesFor = (items) =>
      hourly(
        g,
        items.map((r) => [times.get(JSON.stringify(r.slice(0, 4))) || []]),
      );
    const hour = (t) =>
      new Date((t - 3600) * 1000).toLocaleString('en-US', {
        timeZone: 'America/New_York',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        timeZoneName: 'short',
      });
    const groups = [...buckets.values()]
      .map((b) => {
        b.count = num(b.items);
        b.level = threatOrder.find((l) => b.items.some((r) => r[0] === l)) || 'unrated';
        return b;
      })
      .sort(
        (a, b) => threatOrder.indexOf(a.level) - threatOrder.indexOf(b.level) || b.count - a.count,
      );

    const cards = groups.map(({ title, kind, items, count, level }) => {
      const geo = group(items, 1),
        pts = seriesFor(items),
        active = pts.filter((r) => r[1] > 0);
      const rules = new Map();
      for (const r of items) {
        const key = r[3] + ' ' + r[2];
        if (!rules.has(key)) rules.set(key, []);
        rules.get(key).push(r);
      }
      const max = Math.max(1, ...pts.map((r) => r[1]));
      const bars = active.length
        ? `<div class="ipsBars" role="img" aria-label="${active.length} active hours">${pts.map(([t, n]) => `<i title="${h(hour(t))} · ${n} blocks" style="height:${n ? Math.max(15, (n * 100) / max) : 6}%;opacity:${n ? 1 : 0.18}"></i>`).join('')}</div>`
        : '';
      const breakdown = [...rules.values()]
        .sort((a, b) => num(b) - num(a))
        .map((set) => {
          const [, , sig, sid] = set[0];
          return line(
            sig || 'Unclassified signature',
            fmt(num(set)),
            [
              sid ? 'SID ' + sid : '',
              ...new Set(set.map((r) => r[0])),
              ...group(set, 1).map(([c, n]) => region(c) + ' × ' + fmt(n)),
            ]
              .filter(Boolean)
              .join(' · '),
          );
        })
        .join('');
      const top = geo
        .slice(0, 2)
        .map(([c, n]) => region(c) + ' × ' + fmt(n))
        .join(' · ');
      const recent = active.length ? 'Last active hour · ' + hour(active.at(-1)[0]) : '';
      return [
        title,
        `<details class="ipsGroup" data-id="ips-${h(title)}" data-level="${h(level)}" data-hits="${count}">
    <summary><span class="ipsLevel">${h(level)}</span>
    <span class="ipsTitle"><strong>${h(title)}</strong><small>${rules.size} rule${rules.size === 1 ? '' : 's'} · ${h(top)}${geo.length > 2 ? ' + ' + (geo.length - 2) + ' more' : ''}</small></span>
    <span class="ipsTime">${bars}<small>${active.length ? active.length + ' active ' + (active.length === 1 ? 'hour' : 'hours') : 'Timing unavailable'}</small></span>
    <span class="ipsShare"><strong>${fmt(count)}</strong> <small>${fmt((100 * count) / total, '%')}</small><i style="width:${(100 * count) / total}%"></i></span></summary>
    <div class="ipsDetail">${kind ? `<p>${h(kind[2])} ${h(kind[3])}</p>` : ''}
    ${active.length ? `<small>${h(recent)} · Peak ${max} in one hour</small>` : ''}${breakdown}</div></details>`,
      ];
    });
    const controls = [['', num(rows)], ...levels]
      .map(
        ([level, n]) =>
          `<a class="${level === selected ? 'chosen' : ''}" href="#security?panel=threats${level && level !== selected ? '&risk=' + encodeURIComponent(level) : ''}">${h(level || 'all')} <b>${fmt(n)}</b></a>`,
      )
      .join('');
    const pts = seriesFor(visible);
    return `<div class="ipsPanel"><div class="tTags">${controls}</div>
   ${
     total
       ? box(
           'Blocked activity',
           inventory('signatures', 'Severity first', cards),
           fmt(total) +
             ' blocks · ' +
             groups.length +
             ' groups · expand for exact rules and estimated regions',
         ) +
         (pts.length && sumPoints(pts) === total
           ? fold(
               'ipsTrend',
               'Hourly totals · ' + (selected || 'all severities'),
               plot('Blocked per hour', pts, g.bounds, '', 'var(--accent)', 0),
             )
           : '')
       : empty('No blocked detections recorded')
   }
   ${flowLink()}</div>`;
  }
  function wafPanel() {
    const d = data('waf24');
    if (!d) return empty(cache.waf24?.error ? 'WAF unavailable' : 'Reading WAF events…');
    const regions = {};
    let located = 0;
    for (const [, , , cc, , n] of d.points) {
      const name = regionName(cc) || 'Unknown';
      regions[name] = (regions[name] || 0) + n;
      located += n;
    }
    return (
      `<div class="tHead"><div><h2>Web application firewall · ${fmt(d.total)} blocks</h2><small>ModSecurity interrupted requests · last 24 hours · ${fmt(d.total - located)} unlocated</small></div><div class="tRanges"><a href="#security?panel=map&layer=waf">View WAF map ↗</a></div></div>` +
      pair(
        box('Protected sites', ranked(d.sites), 'Blocked requests by destination'),
        box(
          'Top source countries',
          ranked(sort(Object.entries(regions)).slice(0, 5)),
          'Estimated from source IP',
        ),
      )
    );
  }
  const regionsIntl = new Intl.DisplayNames(['en'], { type: 'region' });
  const regionName = (cc) => (/^[A-Z]{2}$/.test(cc) ? regionsIntl.of(cc) : '');
  const geoLayers = {
    firewall: ['Firewall / IPS', '#ff706e'],
    waf: ['WAF', '#ffc15e'],
    crowd: ['CrowdSec', '#bd94ff'],
    visits: ['Web sessions', '#42e2cb'],
  };
  const layerKeys = Object.keys(geoLayers);
  let mapFilter,
    enabled,
    zoom = 1,
    selected = '',
    markers = [];
  function securityMap() {
    const sources = { ...data('map24'), waf: data('waf24') };
    const requested = Object.hasOwn(geoLayers, filters.layer) ? filters.layer : 'all';
    if (requested !== mapFilter) {
      mapFilter = requested;
      enabled = new Set(requested === 'all' ? layerKeys : [requested]);
      selected = '';
      zoom = 1;
    }
    const groups = new Map(),
      notes = [];
    const legend = layerKeys
      .map((k) => {
        const [name, color] = geoLayers[k],
          source = sources[k],
          on = enabled.has(k);
        let mapped = 0;
        if (on && source) {
          for (const [lat, lon, city, cc, site, n, country] of source.points) {
            const id = [k, lat, lon].join(',');
            const label =
              [city, regionName(cc)].filter(Boolean).join(', ') || lat + '°, ' + lon + '°';
            const g = groups.get(id) || {
              id,
              k,
              lat,
              lon,
              label: label + (country ? ' · country estimate' : ''),
              sites: new Map(),
              n: 0,
            };
            g.n += n;
            mapped += n;
            if (site) g.sites.set(site, (g.sites.get(site) || 0) + n);
            groups.set(id, g);
          }
          if (mapped < source.total)
            notes.push(fmt(source.total - mapped) + ' ' + name + ' unlocated');
        }
        const pending = !cache[k === 'waf' ? 'waf24' : 'map24'];
        return `<button style="--ink:${color}" data-layer="${k}" aria-pressed="${on}"><i></i>${name}<b>${source ? fmt(source.total) : pending ? '…' : 'Unavailable'}</b></button>`;
      })
      .join('');
    markers = [...groups.values()].sort((a, b) => b.n - a.n);
    const controls = [
      ['all', 'All'],
      ['blocks', 'Blocks only'],
      ['visits', 'Visitors only'],
    ]
      .map(([k, label]) => `<button data-preset="${k}">${label}</button>`)
      .join('');
    const dots = markers
      .map((g, i) => {
        const [name, color] = geoLayers[g.k],
          size = Math.min(52, 8 + 5 * Math.sqrt(g.n));
        const title = name + ' · ' + g.label + ' · ' + fmt(g.n);
        return `<button class="geoDot" data-marker="${i}" style="left:${(g.lon + 180) / 3.6}%;top:${(90 - g.lat) / 1.8}%;--ink:${color};width:${size}px;height:${size}px" aria-label="${h(title)}" title="${h(title)}" aria-pressed="${selected === g.id}"></button>`;
      })
      .join('');
    const focus = markers.find((g) => g.id === selected);
    const activity = markers
      .map(
        (g, i) =>
          `<button data-marker="${i}" style="--ink:${geoLayers[g.k][1]}" aria-pressed="${selected === g.id}"><i></i><span>${h(g.label)}<small>${geoLayers[g.k][0]} ${h([...g.sites.keys()].join(', '))}</small></span><b>${fmt(g.n)}</b></button>`,
      )
      .join('');
    return `<div class="box tBox geo">
   <div class="tHead"><div><h2>Security map · last 24 hours</h2><small>Marker size shows volume at each estimated location</small></div><div class="geoTools">${controls}</div></div>
   <div class="geoLegend">${legend}</div>
   <div class="geoLayout"><div class="geoFrame">
    <div class="geoScroll" data-scroll="security-map"><div class="geoWorld" style="width:${zoom * 100}%">${dots}</div></div>
    <div class="geoZoom"><button data-scale="2" aria-label="Zoom in">+</button><button data-scale=".5" aria-label="Zoom out">−</button><button data-scale="0">Reset</button></div>
    <div class="geoInfo" aria-live="polite">${focus ? geoDetails(focus) : markers.length ? 'Select a marker or location for details' : !cache.map24 || !cache.waf24 ? 'Loading locations…' : 'No mapped events for this selection'}</div>
   </div><div class="geoList" data-scroll="geo-list"><h3>Locations · ${fmt(markers.length)}</h3>${activity}</div></div>
   <small>${h(notes.join(' · '))}${notes.length ? '. ' : ''}Firewall includes logged WAN drops and UniFi blocks. CrowdSec shows local ban events by country. Web sessions include only geolocated visits. Layers can overlap.</small>
   <small>Map data · Natural Earth</small></div>`;
  }
  function geoDetails(g) {
    return `<b style="color:${geoLayers[g.k][1]}">${geoLayers[g.k][0]} · ${fmt(g.n)}</b> · ${h(g.label)} ${h([...g.sites].map(([s, n]) => s + ' × ' + fmt(n)).join(' · '))}`;
  }
  function scaleMap(scale, point) {
    const el = document.querySelector('.geoScroll');
    const x = point
      ? (point.lon + 180) / 360
      : (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
    const y = point
      ? (90 - point.lat) / 180
      : (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    zoom = scale ? Math.min(16, Math.max(1, zoom * scale)) : 1;
    el.firstElementChild.style.width = zoom * 100 + '%';
    el.scrollTo(x * el.scrollWidth - el.clientWidth / 2, y * el.scrollHeight - el.clientHeight / 2);
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.geo button');
    if (!btn) return;
    const { layer, preset, scale, marker } = btn.dataset;
    if (scale) return scaleMap(+scale);
    if (marker !== undefined) {
      const g = markers[+marker];
      selected = g.id;
      document
        .querySelectorAll('.geo [data-marker]')
        .forEach((b) => b.setAttribute('aria-pressed', b.dataset.marker === marker));
      document.querySelector('.geoInfo').innerHTML = geoDetails(g);
      if (btn.closest('.geoList')) scaleMap(Math.max(1, 2 / zoom), g);
      return;
    }
    if (preset)
      enabled = new Set(
        preset === 'visits'
          ? ['visits']
          : layerKeys.filter((k) => preset === 'all' || k !== 'visits'),
      );
    if (layer) enabled.has(layer) ? enabled.delete(layer) : enabled.add(layer);
    selected = '';
    render();
  });
  // Touch uses native two-axis scrolling. Desktop users can drag the ocean.
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.geoScroll');
    if (
      !el ||
      zoom === 1 ||
      e.pointerType !== 'mouse' ||
      e.button !== 0 ||
      e.target.closest('button')
    )
      return;
    const x = el.scrollLeft + e.clientX,
      y = el.scrollTop + e.clientY;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (p) => el.scrollTo(x - p.clientX, y - p.clientY);
    el.onlostpointercapture = () => {
      el.onpointermove = null;
    };
  });
  function securityPage() {
    const current = panel();
    const nav = `<div class="securityTabs" aria-label="Security views">${Object.entries(tabs)
      .map(
        ([id, title]) =>
          `<a href="#security?panel=${id}" ${id === current ? 'aria-current="page"' : ''}>${title}</a>`,
      )
      .join('')}</div>`;
    if (current === 'map') return nav + securityMap();
    if (current === 'perimeter')
      return nav + (data(key()) ? security(data(key())) : empty('Reading perimeter metrics…'));
    const g = data('gateway24') || {},
      c = data('contentBlocks');
    if (current === 'content') {
      const guide = flowLink();
      if (!c)
        return (
          nav +
          empty(
            cache.contentBlocks?.error
              ? 'Gateway flow summary unavailable'
              : 'Reading gateway flows…',
          ) +
          recentBlocks() +
          guide
        );
      const pts = c.hourly.map((n, i) => [c.at - (23 - i) * 3600, n]);
      return (
        nav +
        `<div class="tHead"><div><h2>Content filtering · UniFi</h2><small>Rolling 24 hours ending ${date(c.at)} ET · refreshed every 10 minutes</small></div>${pill(now() - c.at > 1200 ? 'Stale' : c.partial ? 'Partial' : 'Gateway flows', now() - c.at > 1200 || c.partial ? 'warn' : 'good')}</div>
    <div class="tStats tShield">${stat('Blocked flows', fmt(c.flows), 'Matched content filtering', 'warn')}${stat('Domains', fmt(c.domains), 'Distinct destinations')}${stat('Clients', fmt(c.clients), 'Sources seen by UniFi')}${stat('Ad block overlap', fmt(c.adOverlap), 'Included in blocked flows')}</div>
    ${c.partial ? '<div class="tWarning">Partial results · ' + fmt(c.reported) + ' gateway records reported. Counts use the verified subset.</div>' : ''}
    ${recentBlocks()}
    ${fold('blockHistory', 'Hourly trend · latest block ' + date(c.last) + ' ET', plot('Blocked flows by hour', pts, { start: pts[0][0], end: c.at, step: 3600 }, '', 'var(--accent)', 0))}
    ${guide}`
      );
    }
    const eventCounts = g.events?.map(([name, pts]) => [name, sumPoints(pts)]);
    const blocked = num(eventCounts, (r) => r[0] === 'Threat Detected and Blocked');
    const newClients = num(eventCounts, (r) => r[0].startsWith('New '));
    const rules = sort((g.rules || []).map(([id, label, pts]) => [id, label, sumPoints(pts)]));
    const enabled = g.inventory?.find(([name]) => name === 'unpoller_firewall_rules_enabled')?.[1];
    const logged = g.inventory?.find(
      ([name]) => name === 'unpoller_firewall_rules_logging_enabled',
    )?.[1];
    const total = num(g.rules?.map((r) => [sumPoints(r[2])]));
    const stream = value(g.stream)?.length;
    const head =
      nav +
      `<div class="tHead"><div><h2>${current === 'overview' ? 'Security overview' : current === 'firewall' ? 'Firewall & forwarding' : 'Intrusion prevention'}</h2>
    <small>UniFi · 24 complete hours ${g.bounds ? 'ending ' + date(g.bounds.end) + ' ET' : ''}</small></div>${pill(stream ? stream + ' / 24 hours of logs' : 'Waiting for logs', stream === 24 ? 'good' : 'warn')}</div>` +
      missing(g);

    const high = num(g.threats, (r) => ['high', 'critical'].includes(r[0].toLowerCase()));
    const threatChart = plot(
      'Threats blocked per hour',
      hourly(
        g,
        g.events?.filter((r) => r[0] === 'Threat Detected and Blocked'),
      ),
      g.bounds,
      '',
      'var(--accent)',
      0,
    );
    const ruleChart = plot(
      'Logged rule hits per hour',
      hourly(g, g.rules),
      g.bounds,
      '',
      'var(--blue)',
      0,
    );
    if (current === 'firewall') {
      const chosen = rules.find((r) => r[0] === filters.rule);
      const buttons = rules
        .map(
          ([id, label, n]) =>
            `<a href="#security?panel=firewall${chosen?.[0] === id ? '' : '&rule=' + encodeURIComponent(id)}" class="${chosen?.[0] === id ? 'chosen' : ''}">${h(label || id)} ${label ? h(id) : ''} <b>${fmt(n)}</b></a>`,
        )
        .join('');
      return (
        head +
        `<div class="tStats">${stat('Enabled rules', fmt(enabled), 'UniFi inventory')}${stat('Logging enabled', fmt(logged), 'Configured rules', 'blue')}${stat('Rule hits', fmt(total), 'Logged packets')}${stat('Firewall blocks', num(eventCounts, (r) => r[0] === 'Blocked by Firewall') || '—', 'Explicit block events only')}</div>
   ${box('Rule activity', '<div class="tTags">' + (buttons || empty('No matching rule logs')) + '</div>', 'Select a rule to isolate its trend. Port forwards can include legitimate connections.')}
   ${
     chosen
       ? plot(
           (chosen[1] || chosen[0]) + ' · hits per hour',
           hourly(
             g,
             g.rules.filter((r) => r[0] === chosen[0]),
           ),
           g.bounds,
           '',
           'var(--blue)',
           0,
         )
       : ruleChart
   }
   <div class="profileLinks">${flowLink()}</div>`
      );
    }
    if (current === 'threats') return head + threatView(g);
    const sec = data('security24'),
      running = data('updateSummary')?.rows?.filter((r) => r.basis === 'Running');
    const card = (tab, name, v, desc) =>
      `<a class="securityCard" href="#security?panel=${tab}">${stat(name, fmt(v), desc)}<b>↗</b></a>`;
    return (
      head +
      `<div class="tStats tShield">${card(
        'perimeter',
        'Local bans',
        num(sec?.decisions, (r) => r[0] === 'crowdsec' && r[1] === 'ban'),
        'CrowdSec · active now',
      )}${card('firewall', 'Rule hits', total, 'Logged packets · 24h')}${card('threats', 'Threats blocked', blocked, 'UniFi IPS · 24h')}${card('content', 'Content blocks', c?.flows, c?.partial ? 'Partial · rolling 24h' : 'Flows · rolling 24h')}</div>
   <div class="tActions"><a href="#updates?coverage=Running&fix=KEV+match">Running images with KEV matches <b>${fmt(running?.filter((r) => r.kev).length)} →</b></a>
   <a href="#updates?coverage=Running&priority=Urgent">Urgent running images <b>${fmt(running?.filter((r) => r.priority === 'Urgent').length)} →</b></a></div>
   ${pair(threatChart, ruleChart)}
   <div class="tActions"><a href="#security?panel=threats">High or critical detections <b>${fmt(high)} →</b></a><span>New client events <b>${fmt(newClients)}</b></span></div>`
    );
  }
  function security(d) {
    const edge = data('edge24') || {},
      ok = value(d.sensor) === 1;
    const bans = ok ? d.decisions : undefined;
    const local = num(bans, (r) => r[0] === 'crowdsec' && r[1] === 'ban');
    const community = num(bans, (r) => r[0] === 'CAPI' && r[1] === 'ban');

    const localRows = sort((bans || []).filter((r) => r[0] === 'crowdsec')).map((r) => [
      clean(r[2]) + ' · ' + r[1],
      r[3],
    ]);
    const countries = group(edge.bans, 0);
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    const country = countries.some(([k]) => k === filters.country) ? filters.country : '';
    const countryName = (x) => (/^[A-Z]{2}$/.test(x) ? names.of(x) : 'Unknown');
    const activity = country ? edge.bans?.filter((r) => r[0] === country) : edge.bans;
    const ips = countries
      .map(
        ([code, n]) =>
          `<a href="#security?panel=perimeter&range=${hours()}${code === country ? '' : '&country=' + encodeURIComponent(code)}" class="${country === code ? 'chosen' : ''}">${h(countryName(code))} <b>${fmt(n)}</b></a>`,
      )
      .join('');
    const sites = group(edge.responses, 0)
      .map(([site]) => {
        const counts = edge.responses.filter((r) => r[0] === site);
        return line(site, fmt(num(counts)), counts.map((r) => r[1] + ' × ' + r[2]).join(' · '));
      })
      .join('');
    return (
      header('CrowdSec · public edge', d) +
      `
   <div class="tStats tShield">${stat('Sensor', ok ? 'Online' : value(d.sensor) === 0 ? 'Down' : 'Unknown', 'Prometheus scrape', ok ? 'good' : 'warn')}
   ${stat('Local bans', fmt(local), 'Active decisions', 'warn')}${stat('Community bans', fmt(community), 'Imported from CAPI', 'blue')}
   ${stat('Bouncer queries', fmt(value(d.polls)), 'Estimated in the last hour')}</div>
   ${plot('Active local bans', value(d.local), d.bounds, '', 'var(--warm)', 0)}
   ${fold('reasons', 'Decision reasons and retained alerts', pair(box('Current local decisions', ranked(localRows) + '<h3 class="tSecond">Community bans by reason</h3>' + ranked(sort((bans || []).filter((r) => r[0] === 'CAPI' && r[1] === 'ban')).map((r) => [r[2].replace('http:', ''), r[3]])), 'By reason and action · excludes imported lists'), box('CrowdSec alerts', ranked(group(d.alerts, 0).map(([s, n]) => [clean(s), n])), 'Retained alerts · separate from active bans')))}
   ${wafPanel()}
   <div class="tHead"><div><h2>Edge events · last 24 hours</h2><small>Log aggregates · repeat decisions can involve the same source</small></div>${pill(value(edge.logs) > 0 ? 'Access logs flowing' : 'Access logs unverified', value(edge.logs) > 0 ? 'good' : 'warn')}</div>
   ${missing(edge)}
   ${pair(
     box(
       'Ban events by origin',
       `<div class="tTags">${ips || empty('No location data')}</div>`,
       'Select a country to filter scenarios · estimated IP location',
     ),
     box(
       country ? countryName(country) + ' · scenarios' : 'Ban scenarios',
       ranked(group(activity, 1).map(([s, n]) => [clean(s), n])),
       fmt(num(activity)) + ' logged ban events',
     ),
   )}
   ${pair(plot('Ban events per hour', value(edge.hourly), edge.bounds, '', 'var(--accent)', 0), box('Website responses', sites || empty('No matching responses'), '401, 403, 429 and 5xx · includes ordinary errors'))}
   ${fold(
     'logging',
     'Log collection and ingestion',
     plot('Lines read per second', value(d.lines), d.bounds, '', 'var(--mint)', 2) +
       box(
         'Log collection',
         sort(d.feeds || [])
           .map(([s, n]) =>
             line(s, fmt(n) + ' read', fmt(d.parsed?.find((r) => r[0] === s)?.[1]) + ' parsed'),
           )
           .join('') || empty('No source readings'),
         'Estimated lines over the last hour · quiet sources may be idle',
       ),
   )}
   `
    );
  }
  function disks(d) {
    const records = new Map();
    for (const [name, k, model, n] of d?.disks || []) {
      if (!records.has(name)) records.set(name, { name });
      records.get(name)[k] = k === 'diskModel' ? model : n < 0 ? null : n;
    }
    return [...records.values()].sort((a, b) =>
      a.name.localeCompare(b.name, 'en', { numeric: true }),
    );
  }
  function diskWarnings(d) {
    return disks(d).filter(
      (x) => x.diskBadSector > 0 || x.diskHealthStatus > 1 || x.diskStatus > 1,
    );
  }
  function warning() {
    const d = data('diskHealth'),
      bad = diskWarnings(d);
    return bad.length
      ? `<a class="row" href="#storage"><span>Synology · ${h(bad.map((x) => x.name).join(', '))}<small>Review disk health and bad sectors</small></span><span class="warn">Storage →</span></a>`
      : '';
  }
  function nasNetwork(d) {
    const speed = series(d.link, 'ifHighSpeed'),
      status = series(d.link, 'ifOperStatus');
    const link =
      status === 1
        ? fmt(speed == null ? null : speed / 1000, ' GbE', 2)
        : status === 2
          ? 'Link down'
          : 'Link unknown';
    const resource = (k) => series(d.resources, k);
    const total = resource('memTotalReal'),
      used = total - resource('memAvailReal') - resource('memCached') - resource('memBuffer');
    function barMeter(name, n, color, caption) {
      const valid = Number.isFinite(n) && n >= 0 && n <= 100;
      return `<div class="nasMeter"><div class="bar"><strong>${name}</strong><b>${valid ? fmt(n, '%', 1) : '—'}</b></div>
    <div class="nasTrack">${valid ? `<div style="width:${n}%;background:${color}"></div>` : ''}</div><small>${valid ? caption : 'Reading unavailable'}</small></div>`;
    }
    const resources =
      barMeter('CPU', 100 - resource('ssCpuIdle'), 'var(--mint)', 'Current utilization') +
      barMeter(
        'Memory',
        (100 * used) / total,
        '#bca0ff',
        fmt(used / 1048576, '', 1) +
          ' / ' +
          fmt(total / 1048576, ' GiB', 1) +
          ' · excl. cache & buffers',
      );
    const count = (title, n, note) =>
      `<div><small>${title}</small><b class="${n > 0 ? 'warn' : ''}">${fmt(n)}</b><small>${note}</small></div>`;
    const portCount = (label, field) => {
      const rx = value(d['ifIn' + field]),
        tx = value(d['ifOut' + field]);
      return count(label, rx + tx, 'RX ' + fmt(rx) + ' · TX ' + fmt(tx));
    };
    const samples = value(d.tcpSamples);
    const coverage =
      samples == null
        ? 'Unavailable'
        : samples < 2
          ? 'Collecting…'
          : samples < hours() * 59
            ? '~' + fmt(samples, ' min') + ' sampled'
            : 'Full window';
    const network = `<div class="nasTraffic">${bandwidth(d, true)}
   <div class="nasCounters">${portCount('Drops', 'Discards')}${portCount('Errors', 'Errors')}${count('TCP retransmits', value(d.retrans), 'NAS-wide · ' + coverage)}</div></div>`;
    return `<div class="nasNetwork"><div>${box('Network · eth4 · ' + link, network, 'Physical port · ' + (hours() === 168 ? '7d' : hours() + 'h') + ' · estimated counter increases')}</div>
   ${box('Synology resources', resources, 'Latest SNMP readings')}</div>`;
  }
  function nas(d) {
    const list = disks(d),
      bad = diskWarnings(d);
    const system = (k, id = '') => d.system?.find((r) => r[0] === k && r[1] === id)?.at(-1);
    const status = (v) => (v === 1 ? 'Normal' : v == null ? 'Unknown' : 'Check DSM · ' + v);
    const systemRows = [
      ['System', 'systemStatus'],
      ['Power', 'powerStatus'],
      ['Fans', 'systemFanStatus'],
      ['CPU fan', 'cpuFanStatus'],
    ]
      .map(([k, id]) => {
        const n = system(id);
        return stat(
          k,
          status(n),
          id === 'systemStatus' ? fmt(system('temperature'), ' °C') : 'DSM status',
          n === 1 ? 'good' : 'warn',
        );
      })
      .join('');
    const volumes = ['Volume 1', 'Volume 2'].map((name) => {
      const samples = series(d.used, name),
        delta = samples?.at(-1)[1] - samples?.[0][1];
      const change =
        samples?.length > 1
          ? (delta > 0 ? '+' : '') + fmt(delta / 2 ** 30, ' GiB', 2) + ' used since first sample'
          : 'Change unavailable';
      const code = system('raidStatus', name);
      const volume = data('capacity')?.nas?.find((x) => x.name === name);
      const rate =
        samples?.length > 1 ? (delta * 86400) / (samples.at(-1)[0] - samples[0][0]) : null;
      const days =
        volume && hours() === 168 && samples?.length > 130 && rate > 0
          ? Math.ceil(volume.available / rate)
          : null;
      return `<div class="volume">${volume ? drive(volume, true) : h(name)}
    <div class="tFoot">${pill(status(code), code === 1 ? 'good' : 'warn')} · ${change}</div>
    ${fold(
      'volume-' + name,
      'Usage history' + (days ? ' · ~' + fmt(days) + ' days free at this rate' : ''),
      plot(
        name + ' · used',
        samples?.map(([t, n]) => [t, n / 2 ** 40]),
        d.bounds,
        ' TiB',
        'var(--blue)',
        3,
      ) +
        line('Average change per day', fmt(rate == null ? null : rate / 2 ** 30, ' GiB', 2)) +
        '<small>Projection requires a week of growth. Short-term changes may not persist.</small>',
    )}</div>`;
    });
    const tiles = list
      .map((x) => {
        const n = x.diskBadSector,
          w = bad.includes(x),
          temps = series(d.heat, x.name);
        const selected = filters.disk === x.name;
        return `<a class="bay ${w ? 'inspect' : ''} ${selected ? 'selected' : ''}" href="#storage?range=${hours()}${selected ? '' : '&disk=' + encodeURIComponent(x.name)}">
    <div>${pill(x.name, w ? 'warn' : x.diskHealthStatus === 1 ? 'good' : '')}<b>${fmt(x.diskTemperature, '°')}</b></div>

    <span>${n != null ? fmt(n) + ' bad sectors' : x.diskRemainLife != null ? fmt(x.diskRemainLife, '% life left') : 'Bad sectors unknown'}</span>
    <div class="heatStrip">${(temps || [])
      .slice(-36)
      .map(([, v]) => `<i style="height:${Math.min(100, Math.max(5, 4 * (v - 20)))}%"></i>`)
      .join('')}</div></a>`;
      })
      .join('');
    const disk = list.find((x) => x.name === filters.disk);
    const name = disk?.name;
    const detail = disk
      ? box(
          name + ' · ' + disk.diskModel,
          pair(
            plot('Temperature', series(d.heat, name), d.bounds, ' °C'),
            plot('Bad sectors', series(d.sectors, name), d.bounds, '', 'var(--warm)', 0),
          ) +
            line('DSM health', status(disk.diskHealthStatus)) +
            line('Drive status', status(disk.diskStatus)) +
            (disk.diskRemainLife != null
              ? line('Remaining life', fmt(disk.diskRemainLife, '%'))
              : ''),
          'Select a drive above for its history · missing counters appear as unavailable',
        )
      : '';
    return (
      header('Synology health', d) +
      `<div class="tStats">${systemRows}</div>` +
      (bad.length
        ? `<div class="tWarning">${bad.map((x) => `<b>${h(x.name)} · ${x.diskBadSector > 0 ? fmt(x.diskBadSector) + ' bad sectors' : 'Check drive'}</b>`).join(' · ')}<br>Review the drive in DSM Storage Manager, even if its overall status is normal.</div>`
        : '') +
      pair(...volumes) +
      nasNetwork(d) +
      '<h2>Drive bays · select for history</h2>' +
      `<div class="tBays">${tiles || empty('No disk readings')}</div>` +
      (detail ? '<div class="driveDetail">' + detail + '</div>' : '')
    );
  }
  // Keep filter text local to the page, including during automatic refreshes.
  function inventory(label, order, rows) {
    const term = $('#invSearch')?.value || '',
      chosen = $('#invOrder')?.value || '';
    return `<div class="inventory"><div class="invTools"><input id="invSearch" type="search" aria-label="Filter ${h(label)}" placeholder="Filter ${h(label)}" value="${h(term)}"><select id="invOrder" aria-label="Sort ${h(label)}"><option value="">${h(order)}</option><option value="name" ${chosen === 'name' ? 'selected' : ''}>Name A–Z</option>${order === 'Severity first' ? `<option value="hits" ${chosen === 'hits' ? 'selected' : ''}>Most blocks</option>` : `<option value="reverse" ${chosen === 'reverse' ? 'selected' : ''}>Reverse ranking</option>`}</select></div>
   <div class="invRows">${rows.map(([name, html], i) => `<div data-rank="${i}" data-keyword="${h(name)}">${html}</div>`).join('')}</div><small class="invEmpty" hidden>No matching entries</small></div>`;
  }
  function filterInventory() {
    const list = $('.invRows');
    if (!list) return;
    const term = $('#invSearch').value.toLowerCase().trim(),
      order = $('#invOrder').value;
    const nodes = [...list.children].sort((a, b) =>
      order === 'hits'
        ? b.firstElementChild.dataset.hits - a.firstElementChild.dataset.hits
        : order === 'name'
          ? a.dataset.keyword.localeCompare(b.dataset.keyword)
          : (a.dataset.rank - b.dataset.rank) * (order === 'reverse' ? -1 : 1),
    );
    for (const node of nodes) {
      node.hidden = !node.textContent.toLowerCase().includes(term);
      list.append(node);
    }
    $('.invEmpty').hidden = nodes.some((node) => !node.hidden);
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'invSearch' || e.target.id === 'invOrder') filterInventory();
  });
  function fold(id, title, body, open = false) {
    return `<details class="fold" data-id="${h(id)}" ${open ? 'open' : ''}><summary>${h(title)}</summary>${body}</details>`;
  }
  function spark(pts, color = 'var(--mint)') {
    if (!pts?.length) return '';
    const a = pts.map((r) => r[1]),
      low = Math.min(...a),
      span = Math.max(1, Math.max(...a) - low);
    return `<svg class="tinyTrend" aria-hidden="true" viewBox="0 0 100 24" preserveAspectRatio="none"><polyline points="${a.map((n, i) => [(100 * i) / Math.max(1, a.length - 1), 21 - (18 * (n - low)) / span].join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function hostTraces(d, name, cpu) {
    const { start, end, step } = d.bounds;
    function chart(title, unit, fields) {
      const traces = fields.map(([key, label], i) => ({
        label,
        color: i ? '#c5a0ff' : '#52dfcf',
        points: new Map(series(d[key], name) || []),
      }));
      const peak = Math.max(0, ...traces.flatMap((t) => [...t.points.values()]));
      const x = (t) => (400 * (t - start)) / (end - start);
      const legend = traces
        .map(
          ({ label, points, color }) =>
            `<span style="color:${color}">${label} <b>${fmt(points.get(end), '', 2)}</b></span>`,
        )
        .join('');
      const lines = traces
        .map(({ label, points, color }) => {
          let last,
            path = '';
          for (const [t, v] of points) {
            path +=
              (last == null || t - last > step * 1.5 ? 'M' : 'L') +
              x(t).toFixed(2) +
              ' ' +
              (74 - (67 * v) / (peak || 1)).toFixed(2);
            last = t;
          }
          return `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
        })
        .join('');
      const width = (400 * step) / (end - start);
      let hits = '';
      for (let t = start; t <= end; t += step) {
        const text =
          date(t) +
          ' ET · ' +
          traces.map((r) => r.label + ' ' + fmt(r.points.get(t), '', 2)).join(' · ');
        hits += `<rect x="${x(t) - width / 2}" width="${width}" height="80" data-sample="${h(text)}"/>`;
      }
      const caption = traces.some((r) => r.points.size)
        ? 'Peak ' + fmt(peak, ' ' + unit, 2) + (cpu ? ' · 10 min averages' : ' · 5 min averages')
        : 'No samples in this window';
      return `<div class="tChart hostTrace"><div class="ioKey"><strong>${title} · ${unit}</strong>${legend}</div>
    <svg viewBox="0 0 400 80" preserveAspectRatio="none" role="img" aria-label="${title} · ${caption}">
     <path d="M0 7H400M0 40H400M0 74H400" stroke="#ffffff18"/>${lines}${hits}</svg>
    <div class="tAxis"><span>${date(start)}</span><span>${date(end)} ET</span></div>
    <small data-default="${caption}">${caption}</small></div>`;
    }
    if (cpu)
      return chart('CPU modes', '%', [
        ['cpuUser', 'User'],
        ['cpuSystem', 'System'],
      ]);
    return (
      chart('Disk', 'MiB/s', [
        ['diskRead', 'Read'],
        ['diskWrite', 'Write'],
      ]) +
      chart('Network', 'Mbps', [
        ['rx', 'Receive'],
        ['tx', 'Transmit'],
      ])
    );
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#hostDetail .tChart')) {
      e.preventDefault();
      if (e.target.dataset.sample)
        e.target.closest('.tChart').querySelector('small').textContent = e.target.dataset.sample;
    }
  });
  function uptimeLabel(seconds) {
    if (!Number.isFinite(seconds)) return '—';
    return seconds >= 86400
      ? Math.floor(seconds / 86400) + 'd ' + (Math.floor(seconds / 3600) % 24) + 'h'
      : Math.floor(seconds / 3600) + 'h ' + (Math.floor(seconds / 60) % 60) + 'm';
  }
  function databaseRows(d) {
    const rows = sort(d.size || []),
      max = rows[0]?.[1] || 1;
    return inventory(
      'databases',
      'Largest first',
      rows.map(([name, n]) => {
        const samples = series(d.sizes, name) || [],
          delta = series(d.growth, name);
        const change = (bytes) =>
          Number.isFinite(bytes) ? (bytes > 0 ? '+' : '') + fmt(bytes / 2 ** 20, ' MiB', 2) : '—';
        const color = delta < 0 ? 'var(--blue)' : delta > 0 ? 'var(--mint)' : 'var(--muted)';
        const start = samples[0]?.[1],
          end = samples.at(-1)?.[1];
        return [
          name,
          `<details data-id="db-${h(name)}" class="dbSize"><summary>
    <span><strong>${h(name)}</strong><small>${fmt(series(d.sessions, name))} connections</small></span>
    <span><b>${fmt(n / 2 ** 20, ' MiB', 1)}</b><i><i style="width:${(100 * n) / max}%"></i></i></span>
    <span>${spark(samples, color)}<small>${hours() === 168 ? '7d' : hours() + 'h'} trend</small></span>
    <span><b style="color:${color}">${change(delta)}</b><small>24h change</small></span></summary>
    ${plot(
      'Database size',
      samples.map(([t, v]) => [t, v / 2 ** 20]),
      d.bounds,
      ' MiB',
      'var(--blue)',
      2,
    )}
    ${line('Net change', samples.length > 1 ? change(end - start) : '—', 'First to last available sample')}
   </details>`,
        ];
      }),
    );
  }
  let pausedFeed = null,
    feedFilter = 'all',
    feedService = '';
  const human = (s) => s.replaceAll('_', ' ');
  function activity() {
    const snapshot = pausedFeed || cache.svActivity;
    if (!snapshot?.data)
      return empty(snapshot?.error ? 'Activity unavailable' : 'Reading Publishing activity…');
    const events = snapshot.data;
    const services = [
      ...new Set(
        events
          .map((r) => r[2])
          .concat(feedService)
          .filter(Boolean),
      ),
    ].sort();
    const options = services
      .map((s) => `<option ${s === feedService ? 'selected' : ''}>${h(s)}</option>`)
      .join('');
    const time = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const error = (l) => ['ERROR', 'FATAL', 'CRITICAL'].includes(l);
    const flagged = (l) => error(l) || l.startsWith('WARN');
    const rows = events.filter(
      ([, level, service]) =>
        (!feedService || service === feedService) && (feedFilter === 'all' || flagged(level)),
    );
    const html = rows
      .map(
        ([ts, level, service, event, details]) => `<div class="svEvent">
   <time>${time.format(ts)}</time><b class="${error(level) ? 'bad' : flagged(level) ? 'warn' : 'good'}">${h(level)}</b>
   <span>${h(service)}</span><div>${h(human(event))}${details.length ? `<small>${h(details.map(human).join(' · '))}</small>` : ''}</div></div>`,
      )
      .join('');
    return box(
      'Publishing activity',
      `<div class="svControls">
   <button id="svPause">${pausedFeed ? 'Resume' : 'Pause'}</button>
   <select id="svService" aria-label="Service"><option value="">All services</option>${options}</select>
   <button id="svWarnings" aria-pressed="${feedFilter === 'alerts'}">Warnings &amp; errors (${events.filter((r) => flagged(r[1]) && (!feedService || feedService === r[2])).length})</button>
   <small>${rows.length} events · ${time.format(snapshot.at * 1000)} ET</small></div>
   <div class="svFeed" data-scroll="svFeed">${html || empty('No matching activity')}</div>`,
      (pausedFeed
        ? 'Paused'
        : snapshot.error
          ? 'Refresh failed · showing cached events'
          : 'Refreshes every 15 seconds') +
        ' · Up to 100 structured events from the last hour · newest first',
    );
  }
  document.addEventListener('change', (e) => {
    if (e.target.id === 'svService') {
      feedService = e.target.value;
      render();
    }
  });
  document.addEventListener('click', (e) => {
    if (e.target.id === 'svPause') {
      pausedFeed = pausedFeed ? null : cache.svActivity;
      render();
      if (!pausedFeed) load();
    }
    if (e.target.id === 'svWarnings') {
      feedFilter = feedFilter === 'all' ? 'alerts' : 'all';
      render();
    }
  });
  const hostDialog = document.createElement('dialog');
  hostDialog.id = 'hostDetail';
  hostDialog.setAttribute('aria-labelledby', 'hostTitle');
  document.body.append(hostDialog);
  window.addEventListener('hashchange', () => hostDialog.close());
  hostDialog.addEventListener('click', (e) => {
    if (e.target === hostDialog) {
      const r = hostDialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        hostDialog.close();
    }
  });
  function hostOverview(name, d) {
    const x = data('hosts')?.find((r) => r.name === name);
    const disk = data('capacity')?.nodes?.find((r) => r.name === name);
    const points = (k) => series(d[k], name);
    const root = points('rootUsed') || [];
    const growth = root.length > 1 ? root.at(-1)[1] - root[0][1] : null;
    const change = growth == null ? '—' : (growth > 0 ? '+' : '') + fmt(growth * 1024, ' MiB', 1);
    const workloads = (d.workloads || [])
      .filter((r) => r[0] === name)
      .map(([, ns, n]) => line(ns, fmt(n)))
      .join('');
    return (
      missing(d) +
      `<div class="tStats">
   ${stat('Uptime', uptimeLabel(points('uptime')), x.ready ? 'Ready' : 'Check node')}
   ${stat('RAM used', fmt(x.used, ' GiB', 1), 'of ' + fmt(x.total, ' GiB', 1))}
   ${stat('Root available', disk?.total ? space(disk.available) : '—', 'of ' + (disk?.total ? space(disk.total) : '—'))}
   ${stat('Root change', change, 'First to last sample')}</div>` +
      pair(
        plot('CPU · 10 min average', points('cpu'), d.bounds, '%'),
        plot('RAM used', points('memory'), d.bounds, '%', 'var(--blue)'),
      ) +
      pair(
        hostTraces(d, name, true),
        plot('Available memory', points('available'), d.bounds, ' GiB', 'var(--blue)', 2),
      ) +
      '<div class="tPair">' +
      hostTraces(d, name, false) +
      '</div>' +
      plot('Root storage used', root, d.bounds, ' GiB', 'var(--warm)', 3) +
      fold(
        'ns-' + name,
        'Running workloads · ' +
          fmt(points('pods')) +
          ' pods · ' +
          fmt(points('byNode')) +
          ' restarts in 24h',
        workloads || empty('Unavailable'),
      ) +
      ext(x.url, 'Open Netdata')
    );
  }
  document.addEventListener('click', async (e) => {
    const row = e.target.closest('[data-node-detail]');
    const range = e.target.closest('#hostDetail [data-period]');
    if (!row && !range) return;
    if (row) {
      hostDialog.dataset.node = row.dataset.nodeDetail;
      hostDialog.innerHTML = `<div class="hostHead"><h2 id="hostTitle">${h(row.dataset.nodeDetail)}</h2>
    <div class="tRanges">${[6, 24, 168].map((t) => `<button data-period="${t}">${t === 168 ? '7d' : t + 'h'}</button>`).join('')}</div>
    <form method="dialog"><button aria-label="Close host details">✕</button></form></div><div class="telemetry"></div>`;
      hostDialog.showModal();
      hostDialog.scrollTop = 0;
    }
    const period = range ? +range.dataset.period : hours();
    const k = 'infra' + period,
      body = hostDialog.querySelector('.telemetry');
    hostDialog
      .querySelectorAll('[data-period]')
      .forEach((b) => b.setAttribute('aria-current', String(+b.dataset.period === period)));
    body.dataset.period = period;
    if (!data(k) || cache[k].until <= now()) {
      body.innerHTML = empty('Reading host metrics…');
      try {
        const res = await fetch('/api/' + k);
        if (!res.ok) throw Error();
        cache[k] = await res.json();
      } catch {
        if (+body.dataset.period === period) body.innerHTML = empty('Unable to load host metrics');
        return;
      }
    }
    if (+body.dataset.period === period)
      body.innerHTML = data(k)
        ? (cache[k].error ? empty('Showing cached host metrics') : '') +
          hostOverview(hostDialog.dataset.node, data(k))
        : empty('Host metrics unavailable');
  });
  function infra(d) {
    const hosts = data('hosts') || [],
      roots = data('capacity')?.nodes || [];
    const rows = hosts.map((x) => {
      const name = x.name,
        disk = roots.find((r) => r.name === name);
      const used = disk?.total ? (100 * disk.used) / disk.total : null;
      const pct = x.total ? (100 * x.used) / x.total : series(d.memory, name)?.at(-1)?.[1];
      const count = series(d.byNode, name),
        load = x.cpu?.at(-1) ?? series(d.cpu, name)?.at(-1)?.[1];
      const cell = (title, label, alert = false) =>
        `<span class="${alert ? 'warn' : ''}"><small>${title}</small>${label}</span>`;
      return {
        rank: !x.ready ? 3 : used >= 85 || pct >= 90 || load >= 90 ? 2 : count > 0 ? 1 : 0,
        html: `<button class="machine" data-node-detail="${h(name)}" aria-haspopup="dialog">
    <strong>${pill(name, x.ready ? 'good' : 'warn')}</strong>
    ${cell('Uptime', uptimeLabel(series(d.uptime, name)))}
    ${cell('CPU', fmt(load, '%', 1), load >= 90)}${cell('RAM', fmt(pct, '%', 1), pct >= 90)}
    ${cell('Storage · /', fmt(used, '%'), used >= 85)}${cell('Pods', fmt(series(d.pods, name)))}${cell('Restarts · 24h', fmt(count), count > 0)}
   </button>`,
      };
    });
    const avg = (k) => {
      const vals = (d[k] || []).map((r) => r.at(-1).at(-1)[1]);
      return vals.length ? fmt(vals.reduce((a, b) => a + b, 0) / vals.length, '%', 1) : '—';
    };
    return (
      header('Cluster health', d) +
      `<div class="tStats">${stat('Ready', hosts.length ? hosts.filter((x) => x.ready).length + ' / ' + hosts.length : '—', 'Nodes')}${stat('CPU', avg('cpu'), 'Node mean · 10 min')}${stat('Memory', avg('memory'), 'Node mean')}${stat('Running pods', fmt(num(d.pods)), 'Cluster')}</div>` +
      box(
        'Nodes',
        rows
          .sort((a, b) => b.rank - a.rank)
          .map((r) => r.html)
          .join('') || empty('Waiting for nodes'),
        'Select a node for trends and workloads',
      ) +
      fold(
        'restarts',
        'Container restarts · highest counts in 24h',
        sort(d.restart || [])
          .map(([ns, pod, n]) => line(pod, fmt(n), ns, 'warn'))
          .join('') || empty(d.restart ? 'No restarts reported' : 'Unavailable'),
      ) +
      ext('https://app.netdata.cloud', 'Netdata Cloud')
    );
  }
  const layers = { latency: true, loss: true };
  document.addEventListener('change', (e) => {
    const layer = e.target.dataset?.wanLayer;
    if (Object.hasOwn(layers, layer)) {
      layers[layer] = e.target.checked;
      e.target.closest('.wanChart').classList.toggle('hide-' + layer, !layers[layer]);
    }
  });
  function primaryChart(d) {
    const source = 'nativeWan' + hours(),
      native = data(source);
    if (!native || cache[source]?.error || now() - native.at > (hours() === 168 ? 3900 : 900)) {
      return `<div><small class="warn">UniFi history unavailable · Prometheus bandwidth only</small>${bandwidth(d)}</div>`;
    }
    const { rows, step } = native,
      end = rows.at(-1)[0],
      start = end - hours() * 3600 + step;
    const vals = (i) => rows.map((r) => r[i]).filter(Number.isFinite);
    const peak = (i) => (vals(i).length ? Math.max(...vals(i)) : null);
    const scale = Math.max(1, peak(1), peak(2)),
      ms = Math.max(1, peak(3)),
      pct = Math.max(1, peak(4));
    const x = (t) => 4 + (592 * (t - start)) / (end - start);
    function path(i, max, color, cls = '') {
      let last;
      const points = rows
        .map((r) => {
          if (r[i] == null) return '';
          const cmd = !last || r[0] - last > step * 1.5 ? 'M' : 'L';
          last = r[0];
          return cmd + x(last).toFixed(2) + ' ' + (143 - (132 * r[i]) / max).toFixed(2);
        })
        .join('');
      return `<path class="${cls}" d="${points}" stroke="${color}" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/>`;
    }
    const loss = rows.filter((r) => r[4] > 0);
    const bars = loss
      .map((r) => `M${x(r[0]).toFixed(2)} 143v-${Math.max(2, (132 * r[4]) / pct).toFixed(2)}`)
      .join('');
    const width = (592 * step) / (end - start);
    const describe = (r) =>
      date(r[0]) +
      ' ET · ↓ ' +
      fmt(r[1], '', 2) +
      ' ↑ ' +
      fmt(r[2], ' Mbps', 2) +
      ' · ' +
      fmt(r[3], ' ms', 2) +
      ' · ' +
      fmt(r[4], '% loss', 2);
    const hits = rows
      .map(
        (r) =>
          `<rect x="${x(r[0]) - width / 2}" width="${width + 0.08}" height="146" data-sample="${h(describe(r))}"/>`,
      )
      .join('');
    const toggle = (layer, label) =>
      `<label class="wan-${layer}"><input type="checkbox" data-wan-layer="${layer}" ${layers[layer] ? 'checked' : ''}>${label}</label>`;
    const current = rows.at(-1);
    const summary =
      peak(4) == null
        ? 'Loss unavailable'
        : loss.length
          ? fmt(loss.length) + ' intervals with loss · peak ' + fmt(peak(4), '%', 2)
          : 'No loss in recorded samples';
    const legend = describe(current);
    return `<div class="tChart wanChart ${layers.latency ? '' : 'hide-latency'} ${layers.loss ? '' : 'hide-loss'}">
   <div class="wanControls"><strong>UniFi · ${step === 300 ? '5 min' : 'hourly'} averages</strong>
    ${toggle('latency', 'Avg. latency')}${toggle('loss', 'Packet loss')}</div>
   <div class="wanLegend"><b class="good">↓ ${fmt(current[1], ' Mbps', 1)}</b><b class="blue">↑ ${fmt(current[2], ' Mbps', 1)}</b>
    <b class="wan-latency">${fmt(current[3], ' ms', 1)}</b><b class="wan-loss">${fmt(current[4], '% loss', 2)}</b></div>
   <div class="wanScale"><span>0–${fmt(scale, ' Mbps', 1)}</span><span class="wan-latency">0–${fmt(ms, ' ms', 1)}</span><span class="wan-loss">0–${fmt(pct, '%', 2)}</span></div>
   <svg viewBox="0 0 600 148" preserveAspectRatio="none" role="img" aria-label="UniFi internet activity · ${h(summary)}">
    <path d="M4 11H596M4 44H596M4 77H596M4 110H596M4 143H596M152 11V143M300 11V143M448 11V143" stroke="#ffffff16"/>
    <path class="wan-loss" d="${bars}" stroke="currentColor" stroke-width="${Math.max(2, width * 0.6)}"/>
    ${path(1, scale, 'var(--mint)')}${path(2, scale, 'var(--blue)')}${path(3, ms, 'currentColor', 'wan-latency')}${hits}</svg>
   <div class="tAxis"><span>${date(start)}</span><span>${date(end)} ET</span></div>
   <small data-default="${h(legend)}">${h(legend)}</small>
   <div class="wanFoot">Peak ↓ ${fmt(peak(1), '', 1)} ↑ ${fmt(peak(2), ' Mbps', 1)} · ${h(summary)}${rows.length < (hours() * 3600) / step ? ' · Partial history' : ''}</div></div>`;
  }
  function bandwidth(d, nas = false) {
    const down = value(d.download) || [],
      up = value(d.upload) || [],
      bounds = d.bounds;
    const points = new Map();
    const peak = (series) => (series.length ? Math.max(...series.map((x) => x[1])) : null);
    const max = Math.max(peak(down), peak(up), 1);
    const pos = (t) => (400 * (t - bounds.start)) / (bounds.end - bounds.start);
    function trace(rows, idx, color) {
      let prev;
      const path = rows
        .map(([t, v]) => {
          if (!points.has(t)) points.set(t, []);
          points.get(t)[idx] = v;
          const move = !prev || t - prev > bounds.step * 1.5 ? 'M' : 'L';
          prev = t;
          return move + pos(t).toFixed(1) + ' ' + (78 - (v / max) * 71).toFixed(2);
        })
        .join('');
      return `<path d="${path}" stroke="${color}" fill="none" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
    }
    const paths = trace(down, 0, 'var(--mint)') + trace(up, 1, 'var(--blue)');
    const step = (400 * bounds.step) / (bounds.end - bounds.start);
    const hits = [...points]
      .map(
        ([t, v]) =>
          `<rect x="${pos(t) - step / 2}" width="${step}" height="84" data-sample="${h(date(t))} ET · ↓ ${fmt(v[0], '', 1)} ↑ ${fmt(v[1], ' Mbps', 1)}"/>`,
      )
      .join('');
    const legend =
      'Peak ↓ ' +
      fmt(peak(down), '', 1) +
      ' ↑ ' +
      fmt(peak(up), ' Mbps', 1) +
      ' · ' +
      (nas ? bounds.step / 60 : 10) +
      ' min averages';
    return `<div class="tChart"><div class="tLine"><strong class="good">↓ ${nas ? 'RX ' : ''}${fmt(nas && down.at(-1)?.[0] !== bounds.end ? null : down.at(-1)?.[1], ' Mbps', 1)}</strong><strong class="blue">↑ ${nas ? 'TX ' : ''}${fmt(nas && up.at(-1)?.[0] !== bounds.end ? null : up.at(-1)?.[1], ' Mbps', 1)}</strong></div>
  <svg viewBox="0 0 400 84" preserveAspectRatio="none" role="img" aria-label="Download and upload in Mbps"><path d="M0 7h400M0 42h400M0 78h400" stroke="#ffffff18"/>${paths}${hits}</svg>
  <div class="tAxis"><span>${date(bounds.start)}</span><span>${date(bounds.end)} ET</span></div><small data-default="${legend}">${legend}</small></div>`;
  }
  function wan(d) {
    const k = 'link' + hours(),
      p = data(k),
      fresh = p && !cache[k]?.error && now() - p.at < 120;
    const counters = (kind) =>
      ['receive', 'transmit'].map((dir) => fmt(value(d[dir + kind]))).join(' / ');
    const monitors = [...(data('uptime') || [])].sort(
      (a, b) => Number(a.state === 'success') - Number(b.state === 'success') || a.ratio - b.ratio,
    );
    const probes = fresh
      ? box(
          'Independent probes',
          line(
            'Latest check',
            p.replies + '/3 responding · DNS ' + (p.dns ? 'OK' : 'failed'),
            date(p.at) + ' ET',
            p.replies < 3 || !p.dns ? 'warn' : 'good',
          ) +
            p.targets
              .map((x) =>
                line(
                  x.ip,
                  fmt(x.latency, ' ms', 1),
                  fmt(x.jitter, ' ms jitter', 1) + ' · ' + fmt(x.loss, '% loss', 2),
                  x.loss > 0 ? 'warn' : '',
                ),
              )
              .join(''),
          'ICMP averages · ' + fmt(p.count) + ' checks since ' + date(p.first) + ' ET',
        )
      : empty('Connectivity readings unavailable');
    const timeline = fresh
      ? fold(
          'incidents',
          'Connectivity incidents · ' + p.events,
          p.incidents
            .map((x) =>
              line(
                x.issue,
                fmt(((x.end || p.at) - x.start) / 60, ' min', 1),
                date(x.start) +
                  ' ET · ' +
                  (x.uncertain ? 'gap in samples' : x.end ? 'ended ' + date(x.end) : 'ongoing'),
                'warn',
              ),
            )
            .join('') ||
            empty(
              'No simultaneous loss of all three targets or DNS failures during observed checks',
            ),
          p.events > 0,
        )
      : '';
    return (
      header('Internet connection', d) +
      `<div class="tStats">${stat('Link speed', fmt(value(d.speed), ' Mbps'), fmt(value(d.clients)) + ' clients')}${stat('WAN uptime', fmt(value(d.uptime), '%', 3), 'UniFi reported')}${stat('Dropped', counters('dropped'), 'RX / TX · ' + hours() + 'h')}${stat('Errors', counters('errors'), 'RX / TX · ' + hours() + 'h')}</div>` +
      `<div class="wanPair">${primaryChart(d)}${probes}</div>` +
      timeline +
      box(
        'Public endpoints',
        monitors.length
          ? inventory(
              'endpoints',
              'Health first',
              monitors.map((m) => [
                m.name,
                `<div class="monitorRow"><strong>${h(m.name)}</strong><div class="days">${m.days.map((x) => `<i title="${h(x)}%" class="${x == null ? '' : +x === 100 ? 'good' : +x >= 95 ? 'warn' : 'bad'}"></i>`).join('')}</div><span>${h(m.ratio ?? '—')}%</span>${pill(m.state === 'success' ? 'Up' : m.state, m.state === 'success' ? 'good' : 'warn')}</div>`,
              ]),
            )
          : empty('No monitor data'),
        'UptimeRobot · last 30 days, oldest first',
      ) +
      ext('https://stats.uptimerobot.com/example-status', 'UptimeRobot')
    );
  }
  function ops(d) {
    const dates = [...new Set((d.sites || []).map((r) => r[1]))].sort().slice(-7);
    const visits = group(
      (d.sites || []).filter((r) => dates.includes(r[1])),
      0,
    );
    const daily = visits
      .map(
        ([site, total]) =>
          `<tr><th>${h(site)}</th>${dates
            .map((day) => {
              const n = d.sites.find(([s, t]) => s === site && t === day)?.[2];
              return `<td style="background:rgba(88,225,191,${n ? Math.min(0.52, 0.09 + ((0.42 * n) / Math.max(1, total)) * 3) : 0})">${fmt(n)}</td>`;
            })
            .join(
              '',
            )}<td>${fmt(total)}</td><td>${spark(dates.map((day) => [day, d.sites.find(([s, t]) => s === site && t === day)?.[2] || 0]))}</td></tr>`,
      )
      .join('');
    const section = ['websites', 'databases', 'activity'].includes(filters.panel)
      ? filters.panel
      : 'applications';
    const tabs = `<div class="securityTabs">${['Applications', 'Websites', 'Databases', 'Activity'].map((label) => `<a href="#operations?panel=${label.toLowerCase()}&range=${hours()}" ${section === label.toLowerCase() ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</div>`;
    if (section === 'activity') return tabs + activity();
    if (section === 'websites')
      return (
        tabs +
        box(
          'Website visits',
          daily
            ? `<div class="tScroll"><table><thead><tr><th>Umami</th>${dates.map((d) => `<th>${h(d.slice(5))}</th>`).join('')}<th>Total</th><th>Trend</th></tr></thead><tbody>${daily}</tbody></table></div>`
            : empty('No site data'),
          'Ranked by visits · last seven reported dates · today may be partial',
        )
      );
    if (section === 'databases') {
      const backup = data('tasks')?.find((t) => t.name === 'example-db-backup');
      const databases = databaseRows(d);
      return (
        tabs +
        header('Utility PostgreSQL', d) +
        pair(
          plot('Connections', value(d.connections), d.bounds, '', 'var(--blue)', 0),
          box(
            'Cluster',
            line('Maximum replica lag', fmt(value(d.lag), ' s', 2)) +
              line('Database size', fmt(num(d.size) / 2 ** 30, ' GiB', 2)) +
              `<a href="#tasks?q=example-db-backup">${line('Last backup job ↗', backup?.result || 'Unknown', date(backup?.last), backup?.result === 'Failed' ? 'warn' : '')}</a>`,
          ),
        ) +
        box(
          'Databases',
          databases || empty('No database data'),
          'Largest copy per database · connections across replicas · select a row for size history',
        )
      );
    }
    const blocked = (d.workers || []).filter((r) => r[1] === 'blocked' && r[2] > 0);
    const alerts =
      blocked.map(([name]) => line(name, 'Blocked', 'Worker report', 'warn')).join('') +
      (d.failures || []).map(([name, n]) => line(name, fmt(n) + ' failed', '', 'bad')).join('');
    const queues = group(d.jobs, 0)
      .filter(([, n]) => n > 0)
      .map(([name]) =>
        line(
          name,
          d.jobs
            .filter((r) => r[0] === name && r[2] > 0)
            .map((r) => fmt(r[2]) + ' ' + r[1])
            .join(' · '),
        ),
      )
      .join('');
    return (
      tabs +
      header('Publishing', d) +
      `<div class="tStats">
   ${stat('Build', d.build?.[0]?.[0] || 'Unknown', 'Last success · ' + date(value(d.last)), d.build?.[0]?.[0] === 'error' ? 'bad' : '')}
   ${stat('Snapshot', fmt(value(d.age) / 60, ' min', 1), 'Age of demand data')}
   ${stat('Blocked queues', fmt(num(d.workers, (r) => r[1] === 'blocked')), 'Worker health', blocked.length ? 'warn' : '')}
   ${stat('Stale runners', fmt(num(d.runners, (r) => r[1] === 'stale')), 'Reported by Publishing')}</div>` +
      pair(
        box('Active queues', alerts + queues || empty(d.jobs ? 'No active work' : 'Unavailable')),
        plot('Queued work', value(d.backlog), d.bounds, '', 'var(--accent)', 0),
      )
    );
  }
  function navTabs(page, options, current) {
    return `<div class="securityTabs">${Object.entries(options)
      .map(
        ([id, label]) =>
          `<a href="#${page}?panel=${id}" ${current === id ? 'aria-current="page"' : ''}>${label}</a>`,
      )
      .join('')}</div>`;
  }
  const wifiBands = { all: 'All radios', ng: '2.4 GHz', na: '5 GHz', '6e': '6 GHz' };
  const wifiLayers = { 3: true, 4: true };
  document.addEventListener('change', (e) => {
    const id = e.target.dataset?.wifiLayer;
    if (Object.hasOwn(wifiLayers, id)) {
      wifiLayers[id] = e.target.checked;
      const chart = e.target.closest('.wifiChart');
      for (const el of chart.querySelectorAll('.layer' + id))
        el.style.display = e.target.checked ? '' : 'none';
    }
  });
  function radioHealth(info) {
    if (!info) return '';
    const names = ['Association', 'Authentication', 'DHCP', 'DNS'];
    const stages = info.stages
      .map(
        (v, i) =>
          `<div><span>${names[i]}</span><i style="--p:${v ?? 0}%;--c:${v < 95 ? 'var(--warm)' : 'var(--mint)'}"></i><b>${fmt(v, '%', 1)}</b></div>`,
      )
      .join('');
    const buckets = info.buckets
      .map(
        ([v, n], i, a) =>
          `<div style="--c:${v >= 20 ? '#ff8686' : v >= 10 ? '#ffc06d' : 'var(--mint)'}"><b class="${n ? 'occupied' : ''}">${n}</b><span>${v}${a[i + 1] ? '–' + a[i + 1][0] : '+'}%</span></div>`,
      )
      .join('');
    const pos = (v) => Math.min(100, Math.max(0, ((v + 90) * 100) / 60));
    const aps = [...info.aps]
      .sort((a, b) => (a.weak ?? 0) - (b.weak ?? 0))
      .map(
        (a) => `<div class="wifiAP">
    <strong>${h(a.name)}</strong><div class="wifiMeter" role="img" aria-label="Weakest clients ${fmt(a.weak, ' dBm')}, average ${fmt(a.signal, ' dBm')}">
    ${a.weak != null ? `<i style="left:${pos(a.weak)}%"></i>` : ''}${a.signal != null ? `<b style="left:${pos(a.signal)}%"></b>` : ''}</div>
    <span class="${a.weak != null && a.weak < -75 ? 'warn' : ''}">${fmt(a.weak)} / ${fmt(a.signal, ' dBm')}</span>
    <span class="${a.retry >= 15 ? 'warn' : ''}">${fmt(a.retry, '%', 1)} retries</span><span>${fmt(a.share, '%', 1)} traffic</span></div>`,
      )
      .join('');
    const drop = info.stages.findIndex((v, i) => v != null && v < (i ? info.stages[i - 1] : 100));
    const note = drop < 0 ? '' : ' · First drop at ' + names[drop].toLowerCase();
    return `<div class="wifiHealth">${box('Connection success · ' + fmt(info.success, '%', 1), `<div class="wifiStages">${stages}</div>`, fmt(info.attempts) + ' attempts · ' + fmt(info.failed) + ' failed connections' + note)}
   ${box('AP radio TX retries', `<div class="wifiBuckets">${buckets || 'No samples'}</div>`, 'Number of radios in each retry range')}</div>
   ${box('Coverage by access point', aps || empty('No signal samples'), '○ Weakest clients / ● average signal · −90 dBm on the left, −30 dBm on the right')}`;
  }
  function wifiPanel() {
    const d = data('wifi24');
    if (!d)
      return empty(
        cache.wifi24?.error ? 'UniFi radio history unavailable' : 'Loading radio history…',
      );
    const band = Object.hasOwn(wifiBands, filters.band) ? filters.band : 'all',
      air = filters.mode === 'airtime';
    const period = [1, 6, 24].includes(+filters.period) ? +filters.period : 24;
    function choices(key, options, active) {
      return (
        '<div class="tRanges">' +
        Object.entries(options)
          .map(([id, label]) => {
            const query = new URLSearchParams({
              panel: 'wireless',
              band,
              period,
              mode: air ? 'airtime' : 'activity',
              [key]: id,
            });
            return `<a href="#network?${h(query)}" aria-current="${id === String(active)}">${label}</a>`;
          })
          .join('') +
        '</div>'
      );
    }
    const tabs = `<div class="wifiToolbar">${choices('band', wifiBands, band)}${choices('mode', { activity: 'Activity', airtime: 'Airtime' }, air ? 'airtime' : 'activity')}${choices('period', { 1: '1h', 6: '6h', 24: '24h' }, period)}</div>`;
    const end = Math.floor(d.at / d.step) * d.step,
      start = end - period * 3600;
    const rows = (d.bands[band] || []).filter((r) => r[0] > start);
    const health =
      bar('Radio health · ' + wifiBands[band] + ' · 24h') + radioHealth(d.health?.[band]);
    if (!rows.length) return tabs + empty('No samples for this radio band') + health;
    const peak = (i) => Math.max(0, ...rows.map((r) => r[i] ?? 0));
    const scale = Math.max(1, Math.ceil(Math.max(peak(1), peak(2)) * 1.05));
    const count = Math.max(10, Math.ceil(peak(4) / 10) * 10);
    const width = (600 * d.step) / (end - start),
      x = (t) => ((t - start) * 600) / (end - start) - width / 2;
    const series = air
      ? [
          [5, 'Busy', '#61cbff'],
          [6, 'Own traffic', '#53e1bb'],
          [7, 'Interference', '#ffae60'],
        ]
      : [
          [1, '↓ To clients', '#61cbff'],
          [2, '↑ From clients', '#c395ff'],
          [3, 'TX retries', '#ffc063'],
          [4, 'Clients', '#bbc6dd'],
        ];
    const units = (i) => (i < 3 ? ' Mbps' : i === 4 ? '' : '%');
    const max = (i) => (i < 3 ? scale : i === 4 ? count : 100);
    const draw = ([i, label, color]) => {
      let last;
      const path = rows
        .map((r) => {
          if (r[i] == null) return '';
          const cmd = i === 4 || !last || r[0] - last > d.step * 1.5 ? 'M' : 'L';
          last = r[0];
          return (
            cmd +
            x(last).toFixed(2) +
            ' ' +
            (154 - (r[i] * 144) / max(i)).toFixed(2) +
            (i === 4 ? 'V154' : '')
          );
        })
        .join('');
      return `<path class="layer${i}" d="${path}" style="${wifiLayers[i] === false ? 'display:none' : ''}" fill="none" stroke="${color}" ${i === 4 ? `stroke-width="${width * 0.82}" opacity=".19"` : `stroke-width="1.8" vector-effect="non-scaling-stroke" ${i === 3 ? 'stroke-dasharray="4 3"' : ''}`}/>`;
    };
    const legend = series
      .map(
        ([i, label, color]) =>
          `<label style="color:${color}">${Object.hasOwn(wifiLayers, i) ? `<input type="checkbox" data-wifi-layer="${i}" ${wifiLayers[i] ? 'checked' : ''}>` : ''}${label} <b>${fmt(rows.at(-1)[i], units(i), 2)}</b></label>`,
      )
      .join('');
    const describe = (r) =>
      date(r[0]) +
      ' ET · ' +
      series.map(([i, label]) => label + ' ' + fmt(r[i], units(i), 2)).join(' · ');
    const hits = rows
      .map(
        (r) =>
          `<rect x="${x(r[0]) - width / 2}" width="${width + 0.05}" height="156" data-sample="${h(describe(r))}"/>`,
      )
      .join('');
    const current = describe(rows.at(-1));
    const ticks = Array.from(
      { length: 5 },
      (_, i) =>
        `<span>${date(start + (i * (end - start)) / 4)
          .split(', ')
          .at(-1)}</span>`,
    ).join('');
    return (
      tabs +
      `<div class="tChart wanChart wifiChart"><div class="wanControls">${legend}</div>
   <div class="wanScale"><span>${air ? '0–100%' : '0–' + scale + ' Mbps'}</span>${air ? '' : '<span class="layer3" ' + (wifiLayers[3] ? '' : 'style="display:none"') + '>0–100% retries</span><span class="layer4" ' + (wifiLayers[4] ? '' : 'style="display:none"') + '>0–' + count + ' clients</span>'}</div>
   <svg viewBox="0 0 600 156" preserveAspectRatio="none" role="img" aria-label="${wifiBands[band]} ${air ? 'airtime' : 'activity'} over ${period} hours">
   <path d="M0 10H600M0 46H600M0 82H600M0 118H600M0 154H600M150 10V154M300 10V154M450 10V154" stroke="#ffffff16"/>
   ${[...series].reverse().map(draw).join('')}${hits}</svg>
   <div class="tAxis">${ticks}</div><small data-default="${h(current)}">${h(current)}</small>
   <div class="wanFoot">UniFi · 5 min samples · Eastern time${rows.length < period * 12 ? ' · Partial history' : ''}</div></div>` +
      health
    );
  }
  function wireless(d) {
    const leaves = hourly({ ...d, stream: d.coverage }, d.leaves);
    const count = num(d.clients),
      affected = num(d.weak);
    const aps = sort(d.clients || [])
      .map(([name, n]) => {
        const score = series(d.quality, name),
          signal = series(d.signal, name),
          weak = series(d.weak, name) ?? (d.weak ? 0 : null);
        return `<div class="radioAP"><strong>${h(name)}</strong><span>${fmt(n)} clients</span><span class="${score < 90 ? 'warn' : 'good'}">${fmt(score, '%', 1)} quality</span><span>${fmt(signal, ' dBm', 1)} avg.</span><span class="${weak ? 'warn' : ''}">${fmt(weak)} weak</span></div>`;
      })
      .join('');
    return (
      missing(d) +
      `<div class="tStats">${stat('Wi-Fi clients', fmt(count), 'Reporting now')}${stat('Access points', fmt(d.clients?.length), 'With clients')}${stat('Weak signals', fmt(affected), 'Below −70 dBm', affected ? 'warn' : '')}${stat('Disconnects', leaves.length ? fmt(sumPoints(leaves)) : '—', '24h · logged events')}</div>` +
      wifiPanel() +
      box(
        'Access points · live · all radios',
        aps || empty('No active AP readings'),
        'UniFi client experience and mean signal strength',
      ) +
      pair(
        plot('Client experience · 24h', value(d.trend), d.bounds, '%'),
        plot('Disconnects per hour', leaves, d.bounds, '', 'var(--warm)', 0),
      ) +
      `<small>${leaves.length} of 24 hours with gateway logs. Disconnects include ordinary departures and reconnects. See the device registry for association history.</small>`
    );
  }
  function registry(d) {
    const groups = {
      pending: 'Pending',
      approved: 'Approved',
      rejected: 'Rejected',
      history: 'History',
    };
    const current = Object.hasOwn(groups, filters.state) ? filters.state : 'pending';
    const nav = Object.entries(groups)
      .map(
        ([id, title]) =>
          `<a class="${current === id ? 'chosen' : ''}" href="#network?panel=nac&state=${id}">${title} <b>${id === 'history' ? d.events.length : d.devices.filter((x) => x.status === id).length}</b></a>`,
      )
      .join('');
    const actions = {
      pending: ['approve', 'reject'],
      approved: ['rename', 'revoke'],
      rejected: ['reconsider'],
    };
    const when = (t) => date(Date.parse(t) / 1000) + ' ET';
    const rows = d.devices
      .filter((x) => x.status === current)
      .map((x) => {
        const name = x.name || x.vendor || x.mac;
        const info = [x.ssid, x.band, x.ap, x.signal_dbm != null ? x.signal_dbm + ' dBm' : '']
          .filter(Boolean)
          .join(' · ');
        const form = admin
          ? `<form class="nacEdit" data-previous="${h(x.name)}" data-mac="${h(x.mac)}"><input aria-label="Device name" name="name" maxlength="90" value="${h(x.name)}" placeholder="Device name">${actions[current].map((a) => `<button value="${a}" class="${a === 'reject' || a === 'revoke' ? 'warn' : 'primary'}">${a}</button>`).join('')}<small role="status"></small></form>`
          : '';
        return [
          name,
          `<details class="nacDevice" data-id="nac-${h(x.mac)}"><summary><strong>${h(name)}<small>${h(x.mac)} · ${h(x.ip || 'No IP')}</small></strong><span>${h(info)}<small>${h(x.connection_state.replaceAll('_', ' '))}</small></span><span>${when(x.last_seen)}<small>Last seen</small></span></summary>
   ${line('Vendor', x.vendor || 'Unknown')}${line('First seen', when(x.first_seen))}${line('Associations', fmt(x.association_count))}${line('Last session', fmt(x.last_duration_seconds, ' s'))}${form}</details>`,
        ];
      });
    const history = d.events.map((x) => [
      x.mac,
      line(
        (d.devices.find((r) => r.mac === x.mac)?.name || x.mac) + ' · ' + x.event,
        when(x.at),
        [
          x.mac,
          x.ap,
          x.ssid,
          x.band,
          x.ip,
          x.signal_dbm != null ? x.signal_dbm + ' dBm' : '',
          x.duration_seconds != null ? x.duration_seconds + 's' : '',
          x.reason,
        ]
          .filter(Boolean)
          .join(' · '),
      ),
    ]);
    const items = current === 'history' ? history : rows;
    return box(
      'Device registry',
      `<div class="tTags">${nav}</div><p class="sub">Approval controls the trusted list and Home Assistant alerts. Rejected devices can still connect and trigger alerts on return. ${admin ? 'Select a device to manage it.' : loginLink('network?panel=nac')}</p>` +
        (items.length
          ? inventory(current === 'history' ? 'events' : 'devices', 'Latest first', items)
          : empty('No entries in this group')),
      'Network access control · last 100 association events retained in this view',
    );
  }
  function network() {
    const panel = ['wireless', 'nac'].includes(filters.panel) ? filters.panel : 'internet';
    const key = panel === 'internet' ? 'wan' + hours() : panel,
      d = data(key);
    const body =
      !d || cache[key]?.error
        ? empty(cache[key]?.error ? 'Source unavailable' : 'Loading…')
        : panel === 'internet'
          ? wan(d)
          : panel === 'wireless'
            ? wireless(d)
            : registry(d);
    return (
      '<div class="telemetry">' +
      navTabs('network', { internet: 'Internet', wireless: 'Wireless', nac: 'NAC' }, panel) +
      body +
      '</div>'
    );
  }
  function versions() {
    const nav = navTabs(
      'updates',
      { images: 'Image updates', versions: 'Platform versions' },
      filters.panel === 'versions' ? 'versions' : 'images',
    );
    if (filters.panel !== 'versions') return nav;
    const d = data('versions');
    if (!d)
      return nav + empty(cache.versions?.error ? 'Inventory unavailable' : 'Loading inventory…');
    const workloads = d.rows.map((x) => [
      x.workload,
      line(
        x.workload + ' / ' + x.container,
        x.available_tag ? 'Latest ' + x.available_tag : x.status,
        x.namespace + ' · ' + x.image,
      ),
    ]);
    const covered = new Set(d.rows.map((x) => [x.namespace, x.workload, x.container].join('/')));
    for (const x of data('updates')?.rows || []) {
      for (const loc of new Set(Object.values(x.scopes || {}).flat())) {
        const [ns, kind, workload, container] = loc.split('/');
        if (covered.has([ns, workload, container].join('/'))) continue;
        covered.add([ns, workload, container].join('/'));
        workloads.push([
          workload,
          line(
            workload + ' / ' + container,
            x.target ? 'Target ' + x.target : x.state,
            ns + ' · ' + kind + ' · ' + x.image,
          ),
        ]);
      }
    }
    return (
      nav +
      box(
        'K3s · kubelet',
        d.nodes.map(([name, v]) => line(name, v)).join(''),
        d.latest ? 'Latest published release · ' + d.latest : 'Upstream release unavailable',
      ) +
      box(
        'Workload versions',
        inventory('workloads', 'Inventory order', workloads),
        fmt(workloads.length) +
          ' entries · templates and observed images · registry comparisons where available',
      )
    );
  }
  function draw() {
    if (view === 'operations' && filters.panel === 'activity')
      return '<div class="telemetry">' + ops({}) + '</div>';
    if (view === 'network') return network();
    if (view === 'security') return '<div class="telemetry">' + securityPage() + '</div>';
    const d = data(key());
    if (!d) return empty(cache[key()]?.error ? 'Metrics unavailable' : 'Reading metrics…');
    return `<div class="telemetry">${{ security, nas, infra, wan, ops }[groups[view]](d)}</div>`;
  }
  let devSource = 'all',
    devRepo = '',
    devView = 'commits';
  const forges = { forgejo: 'Forgejo', github: 'GitHub' };
  function development() {
    const d = data('development');
    if (!d)
      return empty(
        cache.development?.error ? 'Repository data unavailable' : 'Loading repository activity…',
      );
    const keys = Object.keys(forges).filter((k) => devSource === 'all' || devSource === k);
    const all = keys.flatMap((k) =>
      (d[k]?.rows || []).map((r) => ({
        ...r,
        k,
        id: k + '/' + r.name,
        url:
          (k === 'github' ? 'https://github.com/' : 'https://git.example.org/') +
          'example-owner/' +
          encodeURIComponent(r.name),
      })),
    );
    if (!all.some((r) => r.id === devRepo)) devRepo = '';
    const repos = all.filter((r) => !devRepo || devRepo === r.id);
    const choose = (values, chosen, key) =>
      Object.entries(values)
        .map(
          ([id, label]) =>
            `<button data-${key}="${id}" aria-pressed="${chosen === id}">${label}</button>`,
        )
        .join('');
    const options = all
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(
        (r) =>
          `<option value="${h(r.id)}" ${devRepo === r.id ? 'selected' : ''}>${h(r.name)} · ${forges[r.k]}</option>`,
      )
      .join('');
    const age = keys.map((k) => d[k]?.at).filter(Boolean);
    const sampled = age.length ? Math.min(...age) : 0;
    const warnings = keys.filter(
      (k) =>
        !d[k]?.at ||
        d[k].error ||
        now() - d[k].at > 4200 ||
        d[k].skipped ||
        d[k].limited ||
        d[k].rows.some((r) => r.missing.length),
    );
    const missing = warnings.length
      ? `<small class="warn">Stale or incomplete data · ${warnings.map((k) => forges[k]).join(', ')}</small>`
      : '';
    const commits = [],
      pulls = [],
      runs = [],
      inventory = [];
    const days = Array.from({ length: 7 }, () => ({ github: 0, forgejo: 0 }));
    const failed = (s) =>
      ['failure', 'failed', 'timed_out', 'action_required', 'startup_failure', 'error'].includes(s);
    for (const r of repos) {
      for (const [at, sha, msg] of r.commits) {
        commits.push([at, r, msg || 'Commit', sha.slice(0, 7), '/commit/' + sha, 'blue']);
        const index = 6 - Math.min(6, Math.floor((d[r.k].at - at) / 86400));
        if (days[index]) days[index][r.k]++;
      }
      for (const [at, n, title, draft] of r.pulls)
        pulls.push([
          at,
          r,
          title,
          (draft ? 'Draft ' : '') + '#' + n,
          (r.k === 'github' ? '/pull/' : '/pulls/') + n,
          draft ? '' : 'blue',
        ]);
      if (r.run) {
        const [at, n, status, workflow] = r.run;
        runs.push([
          at,
          r,
          (workflow || 'Actions') + ' #' + n,
          status,
          '/actions/runs/' + n,
          failed(status) ? 'bad' : status === 'success' ? 'good' : 'warn',
        ]);
      }
      inventory.push([
        r.last || 0,
        r,
        r.branch + ' · ' + fmt(r.open) + ' open PRs',
        r.commits.length + (r.capped ? '+' : '') + ' commits',
        '',
        'blue',
      ]);
    }
    const failures = runs.filter((r) => failed(r[3]));
    const views = {
      commits: 'Commits',
      pulls: 'Open PRs',
      runs: 'Latest runs',
      inventory: 'Repositories',
    };
    const list = { commits, pulls, runs, inventory }[devView].sort((a, b) => b[0] - a[0]);
    const row = ([
      at,
      r,
      title,
      status,
      path,
      color,
    ]) => `<a class="devLine" target="_blank" rel="noopener noreferrer" href="${h(r.url + path)}">
   <span><small class="${r.k}">${forges[r.k]} · ${h(r.name)}${r.private ? ' · Private' : ''}</small>${h(title)}</span>
   <b class="${color}">${h(status)}</b><time>${at ? date(at) : '—'} ↗</time></a>`;
    const max = Math.max(1, ...days.map((x) => x.github + x.forgejo));
    const bars = days
      .map(
        (x, i) =>
          `<div><b>${x.github + x.forgejo}</b><div class="devStack">${keys.map((k) => `<i class="${k}" style="height:${(100 * x[k]) / max}%"></i>`).join('')}</div><small>${i === 6 ? '24h' : 7 - i + 'd'}</small></div>`,
      )
      .join('');
    const subtitle = keys
      .map((k) => forges[k] + ' · ' + commits.filter((r) => r[1].k === k).length)
      .join('   /   ');
    const hidden = keys.some((k) => d[k]?.hidden);
    return `<div class="telemetry devMetrics">
   <div class="tHead"><div><h2>Repository activity</h2><small>Updated ${date(sampled)} ET · every 30 min</small>${missing}</div>
   <div class="devFilters">${choose({ all: 'All', ...forges }, devSource, 'forge')}<select aria-label="Repository" id="devRepo"><option value="">All repositories</option>${options}</select></div></div>
   ${hidden ? '<small>Showing public repositories. ' + loginLink('dev') + ' for private activity.</small>' : ''}
   <div class="tStats">
    ${stat('Repositories', repos.length, repos.filter((r) => r.commits.length).length + ' active in 7 days')}
    ${stat('Commits · 7d', fmt(commits.length) + (repos.some((r) => r.capped) ? '+' : ''), 'Default branches', 'good')}
    ${stat('Open PRs', fmt(repos.reduce((s, r) => s + (r.open || 0), 0)) + (repos.some((r) => r.more) ? '+' : ''), pulls.filter((p) => p[3].startsWith('Draft')).length + ' drafts', 'blue')}
    ${stat('Latest run failed', runs.length ? failures.length : '—', runs.length + ' repos with runs', failures.length ? 'bad' : 'good')}
   </div>
   <div class="devGrid">
   <div class="box tBox"><div class="devFilters">${choose(views, devView, 'dev-view')}</div>
    <div class="devFeed" data-scroll="dev-${devView}">${list.map(row).join('') || empty('No matching activity')}</div></div>
   <div>${box('Daily commits', `<div class="devBars">${bars}</div><small>Rolling 24-hour periods · newest at right</small>`, subtitle)}
    ${box(
      'Latest failures',
      failures
        .sort((a, b) => b[0] - a[0])
        .slice(0, 4)
        .map(row)
        .join('') ||
        empty(runs.length ? 'No failures in latest runs' : 'No workflow runs available'),
      'Most recent Actions run per repository',
    )}</div>
   </div></div>`;
  }
  document.addEventListener('click', (e) => {
    const { forge, devView: tab } = e.target.dataset || {};
    if (forge) {
      devSource = forge;
      devRepo = '';
    }
    if (tab) devView = tab;
    if (forge || tab) render();
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'devRepo') {
      devRepo = e.target.value;
      render();
    }
  });
  return { extra, draw, warning, filterInventory, versions, development };
})();
