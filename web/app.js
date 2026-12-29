'use strict';
const $ = (s) => document.querySelector(s),
  h = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const pages = {
  overview: 'Overview',
  services: 'Services',
  hosts: 'Hosts',
  media: 'Media',
  dev: 'Development',
  office: 'Office',
  tasks: 'Scheduled tasks',
  updates: 'Updates',
  security: 'Security',
  network: 'Network',
  operations: 'Operations',
  storage: 'Storage',
};
const paths = {
  security: 'M12 2l9 4v6q-1 6-9 10Q4 18 3 12V6Z M8 12l3 3 5-6',
  operations: 'M3 20V4M3 20h18M7 16V9m5 7V4m5 12v-6',
  office: 'M4 21V4h11v17M15 11h5v10H2M8 8h3M8 12h3M8 16h3',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  services: 'M5 3h14v18l-7-4-7 4z',
  hosts: 'M3 3h18v7H3z M3 14h18v7H3z M6 6h2 M6 17h2',
  media: 'M5 3l15 9-15 9z',
  dev: 'M7 6l-5 6 5 6 M17 6l5 6-5 6 M14 4l-4 16',
  tasks: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2',
  updates: 'M3 12a9 9 0 1 0 3-7L3 8 M3 3v5h5 M12 16V8m-4 4 4-4 4 4',
  network: 'M1 12h5l4-9 4 18 4-9h5',
  storage: 'M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6 M3 12a9 3 0 0 0 18 0',
};
const icon = (k) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const cache = {},
  now = () => Date.now() / 1000,
  date = (t) =>
    t
      ? new Date(t * 1000).toLocaleString('en-US', {
          timeZone: 'America/New_York',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        })
      : '—';
const needs = {
  security: [],
  operations: [],
  office: ['office', 'visitors'],
  overview: ['directory', 'hosts', 'media', 'tasks', 'uptime', 'updateSummary', 'diskHealth'],
  services: ['directory'],
  dev: ['directory', 'development'],
  hosts: ['hosts', 'capacity', 'directory'],
  media: ['media', 'directory', 'library', 'recent', 'calendar', 'health', 'downloads'],
  tasks: ['tasks'],
  network: ['directory'],
  storage: ['storage', 'capacity'],
  updates: ['updates'],
};
let view = 'overview',
  filters = {},
  sortBy = '',
  asc = true,
  generation = 0;
const defaults = ['Plex', 'Internal Git', 'Unifi', 'Headlamp', 'Synology', 'Radarr', 'Sonarr'];
let favorites = JSON.parse(localStorage.getItem('homeFavorites') || 'null') || defaults;
const data = (k) => cache[k]?.data,
  links = () => data('directory')?.links || [],
  projects = () => data('directory')?.dev || [];
const ext = (url, text) =>
  `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${h(text)} ↗</a>`;
const bar = (label, action = '') => `<div class="bar"><h2>${h(label)}</h2>${action}</div>`;
const empty = (s) => `<p class="empty">${h(s)}</p>`;
const pill = (text, color = 'good') =>
  `<span class="${color}"><i class="dot"></i>${h(text)}</span>`;
function bookmarkIcon(x) {
  if (x.path)
    return `<svg viewBox="0 0 24 24" width="23" height="23" fill="currentColor" aria-hidden="true"><path d="${h(x.path)}"/></svg>`;
  if (x.png) return `<img width="23" height="23" alt="" src="data:image/png;base64,${h(x.png)}">`;
  return h(
    x.name
      .split(/[\s-]+/)
      .slice(0, 2)
      .map((i) => i[0])
      .join('')
      .toUpperCase(),
  );
}
function tiles(items, stars = true) {
  return `<div class="tiles">${items.map((x) => `<div class="tile" style="--hue:${[...x.name].reduce((a, c) => ((a * 31) % 360) + c.charCodeAt(0), 0) % 360}"><span class="initial">${bookmarkIcon(x)}</span><a href="${h(x.url)}" target="_blank" rel="noopener noreferrer">${h(x.name)}<small>${h(x.description || new URL(x.url).hostname)}</small></a>${view === 'services' ? `<button class="editLink" data-edit="${h(x.id)}" title="Edit ${h(x.name)}" aria-label="Edit ${h(x.name)}"><svg width="15" height="15" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2"><path d="m4 16 12-12 4 4-12 12H4zM14 6l4 4"/></svg></button>` : ''}${stars ? `<button class="star ${favorites.includes(x.name) ? 'on' : ''}" data-star="${h(x.name)}" aria-label="Toggle favorite ${h(x.name)}" aria-pressed="${favorites.includes(x.name)}">${favorites.includes(x.name) ? '★' : '☆'}</button>` : ''}</div>`).join('')}</div>`;
}
function hostRows() {
  const nodes = data('hosts') || [];
  const ceiling = Math.max(
    25,
    Math.ceil(Math.max(0, ...nodes.flatMap((n) => n.cpu || [])) / 25) * 25,
  );
  return nodes
    .map((x, index) => {
      const cpu = x.cpu || [],
        points = cpu.map((v, i) => `${i * 10},${31 - (v * 29) / ceiling}`).join(' ');
      return `<a class="row host" target="_blank" rel="noopener noreferrer" href="${h(x.url)}"><strong>${pill(x.name, x.ready === false ? 'bad' : x.error || !x.ready ? 'warn' : 'good')}</strong>${x.error ? empty(x.error) : `<svg class="graph" viewBox="0 0 110 32" preserveAspectRatio="none"><defs><linearGradient id="trace${index}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".48"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><title>CPU · last minute · 0–${ceiling}%</title><polygon fill="url(#trace${index})" points="0,32 ${points} 110,32"/><polyline points="${points}" stroke="currentColor" stroke-width="1.8" fill="none" vector-effect="non-scaling-stroke"/></svg><span class="right">${cpu.at(-1)}%<small>CPU</small></span><span class="right">${x.used} / ${x.total}<small>GiB RAM</small></span>`}</a>`;
    })
    .join('');
}
const metric = (k, label, num, caption, tone = '') =>
  `<a class="metric" href="#${k}"><span class="label">${icon(k)}${label}</span><strong class="${tone}">${num}</strong><small>${h(caption)}</small></a>`;
const status = (x) =>
  pill(x, x === 'Failed' ? 'bad' : x === 'Succeeded' ? 'good' : x === 'Running' ? 'blue' : 'warn');
const timeCard = (t, upcoming = false) =>
  `<a class="row" href="#tasks?q=${encodeURIComponent(t.name)}"><span>${h(t.name)}<small>${h(t.namespace)}</small></span><span class="right">${upcoming ? date(t.next_schedule_time) : status(t.result)}<small>${upcoming ? 'Eastern' : date(t.last)}</small></span></a>`;
const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const lastReading = new Map();
function dial(key, title, value, caption, color, precision = 1) {
  const level = value == null ? 0 : Math.max(0, Math.min(100, value));
  const start = lastReading.get(title) ?? 0;
  if (value != null) lastReading.set(title, level);
  const reading = value == null ? '—' : value.toFixed(precision);
  return `<a href="#${key}" class="dial" aria-label="${title} ${reading}${value == null ? '' : '%'}, ${h(caption)}" style="--signal:${color}">
 <svg viewBox="0 0 160 142" aria-hidden="true">
 <defs><mask id="scale-${title}"><circle cx="80" cy="80" r="66" fill="none" stroke="white" stroke-width="12" pathLength="88" stroke-dasharray=".72 .28"/></mask></defs>
 <g mask="url(#scale-${title})" fill="none" stroke-width="14" transform="rotate(135 80 80)">
 <circle cx="80" cy="80" r="66" stroke="#333845" pathLength="100" stroke-dasharray="75 100"/>
 <circle class="sweep" cx="80" cy="80" r="66" stroke="currentColor" pathLength="100" style="--from:${start * 0.75};--to:${level * 0.75}"/>
 </g>
 ${Array.from({ length: 11 }, (_, i) => `<path d="M80 24v5" transform="rotate(${27 * i - 135} 80 80)" stroke="#8993a3"/>`).join('')}
 <g class="pointer" style="--start:${start * 2.7 - 135}deg;--angle:${level * 2.7 - 135}deg"><path d="M76 34l4-8 4 8Z" fill="currentColor"/></g>
 <text x="80" y="87" text-anchor="middle" fill="#fffbf3" font-size="${precision === 2 ? 24 : 30}" font-weight="600" letter-spacing="-1">${reading}${value == null ? '' : '<tspan font-size="14" fill="currentColor">%</tspan>'}</text>
 <text x="80" y="107" text-anchor="middle" font-size="11" letter-spacing="1.4" fill="currentColor">${title}</text>
 </svg><small>${h(caption)}</small></a>`;
}
const eastern = { timeZone: 'America/New_York' };
const clockTime = new Intl.DateTimeFormat('en-US', {
  ...eastern,
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
const clockDate = new Intl.DateTimeFormat('en-US', {
  ...eastern,
  weekday: 'long',
  month: 'short',
  day: 'numeric',
});
function tick() {
  const clock = $('#clock');
  if (!clock || document.hidden) return;
  const d = new Date(),
    stamp = clockTime.format(d);
  clock.innerHTML = `${stamp.slice(0, 5)}<span>${stamp.slice(6)}</span>`;
  $('#today').textContent = clockDate.format(d);
  Weather.tick(d);
}
setInterval(tick, 1000);
const landscape = `<svg class="scene" viewBox="0 0 480 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
 <defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#161832"/><stop offset=".38" stop-color="#594073"/><stop offset=".64" stop-color="#ec746a"/><stop offset=".79" stop-color="#ffbe70"/></linearGradient>
 <linearGradient id="shade"><stop stop-color="#111329" stop-opacity=".68"/><stop offset=".62" stop-color="#25183f" stop-opacity="0"/></linearGradient>
 <radialGradient id="sun"><stop stop-color="#ff9e48"/><stop offset="1" stop-color="#ff8750" stop-opacity="0"/></radialGradient>
 <path id="pine" d="M0 0l-4 12h2l-5 12h3l-6 13H10L4 24h3L2 12h2Z"/>
 </defs>
 <path fill="url(#sky)" d="M0 0h480v220H0z"/>
 <g id="wxStars"></g>
 <g id="wxSky"></g>
 <path fill="#a05170" d="M0 143l71-27 58 31 81-38 20 11 15-4 57 34 37-12 9 4 75-40 57 15V220H0Z"/>
 <path fill="#693f68" d="M0 113l24 6 15-5 60 30 29-8 59 23 70-28 18 8 33 18 19-3 74-41 26 12 53-30V220H0Z"/>
 <path fill="#392d55" d="M0 148l52-15 68 17 33-5 56 17 20-8 51 19 46-13 21-3 66-25 67 24v64H0Z"/>
 <path fill="#231e40" d="M0 145l77 11 54 20 56-4 78 27 85-34 54-9 76-35v99H0Z"/>
 <g stroke="#141629" fill="none" stroke-width="2"><path d="M374 166l10-88 10 88m-15-30 14 19h-18l14-19h-10l9-14h-7l6-10h-6m3-34V65m-7 38h14m-19 15h24"/></g>
 <circle class="beacon" cx="384" cy="65" r="3" fill="#ff5543"/><circle cx="384" cy="65" r="1.5" fill="#fff2bb"/>
 <path fill="url(#shade)" d="M0 0h480v220H0z"/>
 <g fill="#101423"><path d="M0 161l70 24 74 3 109 26 93-20 70-16 64-30v72H0Z"/>
 ${Array.from({ length: 96 }, (_, i) => {
   const height = 0.2 + ((((i * 37) % 29) / 35) * Math.abs(i - 50)) / 50;
   return `<use href="#pine" transform="translate(${i * 5} ${218 - Math.abs(i - 50) * 1.11 - height * 31}) scale(${height})"/>`;
 }).join('')}</g>
<g id="wxRain"></g></svg>`;
function instruments(hosts, up) {
  const cpus = hosts.map((x) => x.cpu?.at(-1)).filter(Number.isFinite);
  const memory = hosts.filter((x) => x.total > 0 && Number.isFinite(x.used));
  const sum = (k) => memory.reduce((n, x) => n + x[k], 0);
  const ratios = up
    .filter((x) => x.ratio != null)
    .map((x) => Number(x.ratio))
    .filter(Number.isFinite);
  return `<div class="instruments">
 <div class="station">${landscape}<button id="wxOpen" aria-haspopup="dialog" aria-label="Washington, DC forecast and radar"><span id="wxBadge"></span></button><div class="stamp"><div id="today"></div><time id="clock"></time><div class="zone">Eastern time</div></div></div>
 <div class="dials">
 ${dial('hosts', 'CPU', mean(cpus), cpus.length ? 'Avg · ' + cpus.length + ' nodes' : 'No samples', '#56e4cd')}
 ${dial('hosts', 'RAM', memory.length ? (100 * sum('used')) / sum('total') : null, memory.length ? sum('used').toFixed(1) + ' / ' + Math.round(sum('total')) + ' GiB' : 'No samples', '#c1a1ff')}
 ${dial('network', 'UPTIME', mean(ratios), '30-day average', '#ffaf65', 2)}
 </div></div>`;
}

function overview() {
  const tasks = data('tasks') || [],
    active = tasks.filter((t) => !t.spec_suspend),
    failed = active.filter((t) => t.result === 'Failed').sort((a, b) => b.last - a.last),
    upcoming = active
      .filter((t) => t.next_schedule_time >= now())
      .sort((a, b) => a.next_schedule_time - b.next_schedule_time);
  const hosts = data('hosts') || [],
    up = data('uptime') || [],
    media = data('media'),
    updates = data('updateSummary')?.rows || [],
    fav = favorites.map((n) => links().find((l) => l.name === n)).filter(Boolean);
  return `${instruments(hosts, up)}<div class="grid status">
 ${metric('hosts', 'Cluster', hosts.length ? hosts.filter((x) => x.ready).length + ' / ' + hosts.length : '—', 'Nodes ready')}
 ${metric('network', 'External', up.length ? up.filter((x) => x.state === 'success').length + ' / ' + up.length : '—', 'UptimeRobot monitors up')}
 ${metric('media', 'Plex', media ? 'Online' : '—', media?.streams != null ? media.streams + ' active streams' : media?.version || 'Checking server', media ? 'good' : '')}
 ${metric('tasks', 'Scheduled tasks', tasks.length || '—', active.length + ' enabled · ' + failed.length + ' failed', failed.length ? 'warn' : '')}
 </div>
 <div class="columns"><div class="box">${bar('Cluster performance', '<a href="#hosts">Hosts →</a>')}${hostRows()}</div>
 <div class="box">${bar('Needs attention', '<a href="#tasks?state=Failed">Failures →</a>')}
 ${hosts
   .filter((x) => x.ready === false || x.error)
   .map((x) => `<a class="row warn" href="#hosts">${h(x.name)} · check node →</a>`)
   .join('')}
 ${up
   .filter((x) => x.state !== 'success')
   .map((x) => `<a class="row warn" href="#network">${h(x.name)} · ${h(x.state)} →</a>`)
   .join('')}
 ${Telemetry.warning()}${auditAlert(updates)}
 ${
   failed
     .slice(0, 3)
     .map((t) => timeCard(t))
     .join('') ||
   empty(tasks.length ? 'No failed last runs on enabled schedules' : 'Waiting for task data')
 }
 <a class="row" href="#updates"><span>Image updates<small>Daily registry comparison</small></span><span class="blue">${updates.length ? updates.filter((r) => ['newer-tag', 'major-review'].includes(r.state)).length + ' newer tags →' : 'View →'}</span></a></div></div>
 ${playing(true)}
 <div class="launch">${bar('Favorites', '<a href="#services">All services →</a>')}${fav.length ? tiles(fav) : empty('Star a service to pin it here.')}</div>
 <div class="columns"><div class="box">${bar('Next scheduled runs', '<a href="#tasks">All tasks →</a>')}${upcoming
   .slice(0, 4)
   .map((t) => timeCard(t, true))
   .join('')}</div>
 <div class="box">${bar('Development', '<a href="#dev">All projects →</a>')}${projects()
   .slice(0, 4)
   .map(
     (p) =>
       `<a class="row" href="${h(p.url)}" target="_blank" rel="noopener"><span>${h(p.name)}<small>${h(p.description)}</small></span>↗</a>`,
   )
   .join('')}</div></div>`;
}
function options(name, label, values) {
  return `<select aria-label="${label}" data-key="${name}"><option value="">${label}</option>${[
    ...new Set(values),
  ]
    .filter(Boolean)
    .sort()
    .map((v) => `<option ${filters[name] === v ? 'selected' : ''} value="${h(v)}">${h(v)}</option>`)
    .join('')}</select>`;
}
function controls(extra = '') {
  return `<div class="filters"><input aria-label="Filter" id="filter" type="search" placeholder="Filter ${pages[view].toLowerCase()}…" value="${h(filters.q)}">${extra}<button data-reset>Clear</button><small id="count"></small></div><div id="list"></div>`;
}
const allRows = () => (view === 'updates' ? data('updates')?.rows || [] : data(view) || []);
const names = {
  'newer-tag': 'Newer tag',
  'major-review': 'Major review',
  'different-digest': 'Digest changed',
  match: 'Matches',
  'no-baseline': 'No baseline',
  unverified: 'Unverified',
};
function space(bytes) {
  const large = bytes >= 2 ** 40;
  return (bytes / (large ? 2 ** 40 : 2 ** 30)).toFixed(large ? 2 : 1) + (large ? ' TiB' : ' GiB');
}
function drive(x, nas) {
  const title = `<h3>${icon(nas ? 'storage' : 'hosts')}${h(x.name)}</h3>`;
  if (!x.total && !nas)
    return `<div class="tLine">${h(x.name)}<small>Reading unavailable</small></div>`;
  if (!x.total) return `<div class="box drive">${title}${empty('Reading unavailable')}</div>`;
  const used = (100 * x.used) / x.total,
    available = (100 * x.available) / x.total;
  const tint =
    available < 10
      ? 'var(--bad)'
      : available < 20
        ? 'var(--warm)'
        : nas
          ? '#b59aff'
          : 'var(--mint)';
  const reserved = x.total - x.used - x.available;
  const meter = `<div class="allocation" role="meter" aria-label="${h(x.name)} space used" aria-valuenow="${used.toFixed(1)}" title="${space(x.used)} used of ${space(x.total)} · ${space(reserved)} reserved"><i style="width:${used}%"></i><i style="width:${(100 * reserved) / x.total}%"></i></div>`;
  if (!nas)
    return `<div class="nodeCapacity" style="--tint:${tint}"><a href="#hosts">${h(x.name)}</a>${meter}<span>${space(x.available)} free</span><b>${used.toFixed(1)}%</b></div>`;
  return `<div class="box drive" style="--tint:${tint}">
 <div class="bar">${title}<b>${used.toFixed(1)}%</b></div>
 ${meter}
 <small>${space(x.used)} used of ${space(x.total)}</small>
 <div class="remaining"><strong>${space(x.available)}</strong> available</div>
 ${reserved ? `<small>${space(reserved)} reserved</small>` : ''}</div>`;
}
function storageView(rows) {
  const stats = data('capacity');
  return (
    Telemetry.draw() +
    `<div class="box tBox"><h2>Node storage · root</h2>${(stats?.nodes || []).map((x) => drive(x, false)).join('') || empty('Capacity unavailable')}</div>` +
    `<details data-id="claims" class="box claims" ${filters.q || filters.ns ? 'open' : ''}><summary>Kubernetes claims (${rows.length})</summary>
 <p class="sub">Each percentage describes the underlying filesystem. Claims on the same NFS volume share that reading.</p>
 ${controls(
   options(
     'ns',
     'All namespaces',
     rows.map((r) => r.namespace),
   ),
 )}</details>`
  );
}

function taskCategories(rows) {
  const counts = new Map();
  for (const t of rows) {
    const key = t.category || 'Other';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const categories = [['', rows.length], ...[...counts].sort(([a], [b]) => a.localeCompare(b))];
  return `<div class="categories" role="group" aria-label="Task categories">${categories
    .map(
      ([name, count]) =>
        `<button data-category="${h(name)}" aria-pressed="${(filters.category || '') === name}">${h(name || 'All')} <span>${count}</span></button>`,
    )
    .join('')}</div>`;
}
function applyFilters() {
  if (view === 'tasks' || view === 'updates') {
    const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
    history.replaceState(null, '', '#' + view + (query ? '?' + query : ''));
    for (const b of document.querySelectorAll('[data-priority]'))
      b.setAttribute('aria-pressed', String(b.dataset.priority === (filters.priority || '')));
    for (const b of document.querySelectorAll('[data-category]'))
      b.setAttribute('aria-pressed', String(b.dataset.category === (filters.category || '')));
  }
  drawList();
}
const taskHosts = (t) => [t.assigned, ...t.hosts].filter(Boolean);
function assignmentNote(rows) {
  const checked = Date.parse(rows[0]?.assignmentChecked) / 1000;
  const stamp = checked
    ? 'Assignments checked ' + date(checked) + (now() - checked > 30 * 3600 ? ' (stale)' : '')
    : 'Assignment snapshot unavailable';
  return rows.length
    ? stamp +
        ' · Eastern time · Host filter matches assigned or last observed run host. A dash means no placement was recorded.'
    : 'Loading schedules…';
}
const auditColors = {
  Urgent: 'urgent',
  Critical: 'bad',
  High: 'warn',
  Medium: 'blue',
  Low: '',
  Unknown: '',
  'No findings': 'good',
};
const priorityLevels = Object.keys(auditColors);
function priorityAdjustment(row) {
  const baseline = priorityLevels.indexOf(row.base);
  return baseline < 0 || row.rank === baseline
    ? 'Unadjusted'
    : row.rank < baseline
      ? 'Raised'
      : 'Lowered';
}
function auditHeader(rows) {
  const info = data('updates')?.audit;
  const runningKev = rows.filter((x) => x.kev && x.basis === 'Running').length;
  const exposed = rows.filter((x) => x.publicServices?.length).length;
  const internal = rows.filter((x) => x.exposure === 'Internal').length;
  const incomplete = rows.filter((x) => x.notes.length).length;
  const stamp = info?.started
    ? `${info.checked} / ${info.total} digests checked · ${info.finished ? 'Finished ' + date(info.finished) : now() - info.started > 3600 ? 'Incomplete' : 'Started ' + date(info.started)} ET · Trivy DB ${h(info.db.slice(0, 10))} · CISA KEV ${h(info.catalog || 'unavailable')}`
    : 'Waiting for the first scan';
  return (
    `<div class="box audit">
 ${bar('Vulnerability review', '<small>Trivy · Linux amd64</small>')}
 <div class="categories">${['', ...Object.keys(auditColors)].map((p) => `<button class="${auditColors[p] || ''}" data-priority="${p}" aria-pressed="${(filters.priority || '') === p}">${p || 'All images'} <span>${rows.filter((x) => !p || x.priority === p).length}</span></button>`).join('')}</div>
 <div class="auditMeta"><span>${stamp}</span><a href="#updates?fix=KEV+match&coverage=Running">${runningKev} running with KEV matches →</a><a href="#updates?exposure=External">${exposed} external →</a><a href="#updates?exposure=Internal">${internal} internal →</a><a href="#updates?fix=Incomplete+coverage">${incomplete} incomplete →</a></div>
 <details data-id="audit-guide"><summary>How priorities work</summary>
 <p>External services move up one level per affected digest. Low → Medium → High → Critical → Urgent. Urgent means an external build matches CISA’s known exploited catalog. Unknown and No findings remain unranked.</p>
 <p>Images used only by verified internal workloads move down one level, with a floor of Low. Shared images with an external or unclassified workload keep their baseline priority or higher. The CVE severity and KEV flags stay visible.</p>
 <p>Before exposure is considered, Critical means a package matches CISA’s known exploited catalog. Review exposure first. A match does not establish exploitability here. High includes critical or high advisories and unsupported operating systems. Medium and Low follow the highest remaining severity.</p>
 <p>Unknown includes missing, stale or incomplete results. Partial coverage never clears a known urgent finding. No findings only applies to packages the scanner identified. Counts reflect package and advisory pairs per digest.</p>
 <p>Running digests take precedence over deployment pins. A package fix may require a new image build. Decisions apply to the selected workload and digest. An image stays in the remediation counts while any matching workload still needs review.</p></details>
 ${decisionHistory(data('updates')?.history || [])}</div>
 <small>Registry checked ${date(Date.parse(data('updates')?.started) / 1000)} ET · Select an image to review findings</small>` +
    updateToolbar(rows)
  );
}
const compactUpdates = matchMedia('(max-width:1100px)');
const review = $('#review');
let reviewImage;
const decisionHistory = (history) =>
  history.length
    ? `<details data-id="finding-history">
 <summary>Decision history · ${history.length}</summary><div class="decisionHistory">${history
   .map(
     (item) => `<article>
 <strong>${h(item.id)} · ${h(item.package)} · ${h(item.status)}</strong>
 <small>${h(item.workload)} · ${h(item.version)} · ${date(item.at)} ET</small>
 <small>${h(item.digest)}</small><p>${h(item.reason)}</p></article>`,
   )
   .join('')}</div></details>`
    : '';
const imageLabel = (r) => h(r.image.split('@')[0]);
const digestLabel = (r) =>
  h(r.installed || r.observed?.[0]?.slice(0, 19) || r.image.split('@')[1]?.slice(0, 19) || '—');
const priorityLabel = (r) =>
  pill(r.priority, auditColors[r.priority]) +
  (r.publicServices?.length
    ? ` <span class="publicFlag">External${r.base !== r.priority ? ' ↑' : ''}</span>`
    : r.exposure === 'Internal'
      ? ` <span class="internalFlag">Internal${r.base !== r.priority ? ' ↓' : ''}</span>`
      : '');
const baselineLabel = (r) =>
  r.base !== r.priority ? `<small>Baseline · ${h(r.base)}</small>` : '';
function imageCard(r) {
  const label = r.image.split('@')[0],
    slash = label.lastIndexOf('/');
  return `<button class="imageCard" data-image="${h(r.image)}" aria-haspopup="dialog">
 <span class="cardTop">${priorityLabel(r)}<small>${r.kev ? `${r.kev} KEV · ` : ''}${h(r.basis)} ›</small></span>
 <strong>${h(label.slice(slash + 1))}</strong>
 ${baselineLabel(r)}
 <small>${h(label.slice(0, slash))} · ${h(r.namespaces.join(', '))}</small>
 ${r.notes.length ? `<small class="warn">${h(r.notes.join(' · '))}</small>` : ''}
 ${r.scans.length ? `<span class="cardNumbers"><span>${countText(r.total)} findings</span><span>${countText(r.counts.CRITICAL)} critical</span><span>${countText(r.fixable)} fixable</span></span>` : ''}
 <span class="cardTail"><small>${h(names[r.state])} · ${h(r.change)}</small><span>Review →</span></span></button>`;
}
function updateToolbar(rows) {
  const extra =
    options('exposure', 'All exposure', ['External', 'Internal', 'Unclassified']) +
    options('coverage', 'All sources', ['Running', 'Pinned', 'Unknown']) +
    options('adjustment', 'All adjustments', ['Unadjusted', 'Raised', 'Lowered']) +
    options('fix', 'All findings', ['Package fix available', 'Incomplete coverage', 'KEV match']) +
    options(
      'state',
      'All comparisons',
      rows.map((r) => names[r.state]),
    ) +
    options(
      'ns',
      'All namespaces',
      rows.flatMap((r) => r.namespaces),
    );
  if (!compactUpdates.matches) return controls(extra);
  return `<div class="scanTools"><div class="scanSearch"><input type="search" id="filter" aria-label="Filter" placeholder="Image, CVE or package…" value="${h(filters.q)}">
 <button id="showFilters" aria-expanded="false" aria-controls="scanOptions">Filters</button></div>
 <div id="scanOptions" hidden>${extra}</div>
 <div class="sortLine"><select id="imageSort" aria-label="Sort images"><option value="">Priority first</option>
 ${updateColumns()
   .map(
     ([label, key]) =>
       `<option value="${key}" ${sortBy === key ? 'selected' : ''}>${label}</option>`,
   )
   .join('')}</select>
 <button id="direction" aria-label="Reverse sort">${!sortBy || asc ? '↑' : '↓'}</button>
 <button data-reset>Clear</button><small id="count"></small></div></div><div id="list"></div>`;
}
function drawCards(rows) {
  const active = ['exposure', 'coverage', 'adjustment', 'fix', 'state', 'ns'].filter(
    (k) => filters[k],
  ).length;
  $('#showFilters').textContent = 'Filters' + (active ? ' · ' + active : '');
  $('#imageSort').value = sortBy;
  $('#direction').textContent = !sortBy || asc ? '↑' : '↓';
  $('#list').innerHTML = rows.length
    ? `<div class="imageCards">${rows.map(imageCard).join('')}</div>`
    : empty('No matching records');
}
function findingGroups(s) {
  const groups = new Map();
  for (const issue of s.issues) {
    if (!groups.has(issue.id)) groups.set(issue.id, []);
    groups.get(issue.id).push(issue);
  }
  return [...groups.values()];
}
function dispositionForm(scan, p) {
  if (!scan.workloads.length) return '';
  const decisions = Object.values(p.decisions);
  return `<details class="findingDecision">
 <summary>${decisions.length ? `Review saved · ${decisions.length} workload${decisions.length === 1 ? '' : 's'}` : 'Mark disposition'}</summary>
 ${decisions.map((d) => `<div class="savedDecision"><small>${h(d.workload)} · ${h(d.status)}</small><p>${h(d.reason)}</p></div>`).join('')}
 ${
   !admin
     ? loginLink('updates')
     : `<form data-decision data-digest="${h(scan.digest)}" data-id="${h(p.id)}" data-package="${h(p.package)}" data-version="${h(p.version)}">
 <label>Workload<select name="workload">${scan.workloads.map((w) => `<option value="${h(w)}" data-revision="${p.decisions[w]?.revision || 0}">${h(w)}</option>`).join('')}</select></label>
 <label>Disposition<select name="status"><option>Not applicable</option><option>False positive</option><option value="Open">Reopen</option></select></label>
 <label>Reason<textarea name="reason" required maxlength="600" rows="2" placeholder="What did you verify?"></textarea></label>
 <div><button class="primary" type="submit">Save decision</button><small role="status"></small></div>
 </form>`
 }</details>`;
}
function finding(scan, group) {
  const i = group[0];
  const id = /^CVE-\d{4}-\d+$/.test(i.id)
    ? ext('https://www.cve.org/CVERecord?id=' + i.id, i.id)
    : h(i.id);
  return `<article class="finding" data-kev="${!!i.kev}" data-fix="${group.some((p) => p.fix)}">
 <div><span class="blue">${id}</span><small class="${i.severity === 'CRITICAL' ? 'bad' : 'warn'}">${i.kev ? 'CISA KEV · ' : ''}${h(i.severity)}</small></div>
 <div>${group
   .map(
     (
       p,
     ) => `<div class="packageLine" data-fixed="${!!p.fix}"><div><strong>${h(p.package)}</strong><small>Installed · ${h(p.version)}</small></div>
 <div class="${p.fix ? 'good' : 'sub'}">${p.fix ? 'Package fix' : 'No listed fix'}<small>${h(p.fix)}</small></div>${dispositionForm(scan, p)}</div>`,
   )
   .join('')}</div></article>`;
}
function openReview(r, refresh = false) {
  reviewImage = r.image;
  const issues = r.scans.flatMap(findingGroups);
  const summary = [
    ['Findings', r.total],
    ['Critical', r.counts.CRITICAL],
    ['High', r.counts.HIGH],
    ['With a fix', r.fixable],
  ];
  review.innerHTML = `<div class="reviewTop">
 <div><small>${priorityLabel(r)} · ${h(r.basis)}${r.kev ? ` · ${r.kev} KEV` : ''}</small><h2 id="reviewName">${imageLabel(r)}</h2></div>
 <button autofocus id="dismiss">Close</button></div>
 <div class="reviewBody" tabindex="0">
 <p class="sub">${h(r.namespaces.join(', '))}${r.reviewed ? ` · ${r.reviewed} reviewed` : ''}</p>
 <p id="decisionNotice" role="status" ${refresh ? '' : 'hidden'}>Decision saved.</p>
 <p class="reviewPriorities"><span>Baseline ${pill(r.base, auditColors[r.base])}</span>
 <span>Adjusted ${pill(r.priority, auditColors[r.priority])}</span><small>${priorityAdjustment(r)}</small></p>
 ${r.publicServices?.length ? `<div class="exposureNote"><strong>External exposure</strong><small>${r.publicServices.map(h).join(' · ')}</small></div>` : ''}
 ${r.exposure === 'Internal' ? '<p class="sub">Verified internal workloads</p>' : ''}
 ${r.scans.length ? `<div class="reviewStats">${summary.map(([label, n]) => `<div><strong>${countText(n)}</strong><small>${label}</small></div>`).join('')}</div>` : ''}
 ${r.notes.length ? `<p class="warn">${h(r.notes.join(' · '))}</p>` : ''}
 <div class="reviewVersion"><span>${h(names[r.state])} · ${h(r.change)}</span><small>Registry · ${h(r.available || r.target || r.reason || '—')}</small></div>
 <details data-id="reviewMetadata"><summary>Image and registry digests</summary><small>${h(r.image)}<br>Registry · ${h(r.digest || r.reason || '—')}</small>${r.scans.map((s) => `<small>${h(r.basis)} · ${h(s.digest)}</small>`).join('')}</details>
 ${
   issues.length
     ? `<div class="categories" aria-label="Filter displayed findings">${[
         ['all', 'All shown'],
         ['kev', 'CISA KEV'],
         ['fix', 'With a fix'],
       ]
         .map(
           ([k, label]) =>
             `<button data-scope="${k}" aria-pressed="${k === 'all'}">${label} <span>${issues.filter((group) => k === 'all' || group.some((p) => p[k])).length}</span></button>`,
         )
         .join('')}</div>
 <small>Up to 16 package findings per digest, grouped by advisory. A newer image may not include every fix.</small>`
     : ''
 }
 ${r.scans
   .map(
     (
       s,
     ) => `<section class="scanGroup"><h3>${h(s.digest.slice(0, 19))}… · ${date(s.at)} ET${s.routes?.length ? ' · External' : ''}${s.eol ? ' · Unsupported OS' : ''}</h3>
 ${
   findingGroups(s)
     .map((group) => finding(s, group))
     .join('') || empty('No reported findings')
 }</section>`,
   )
   .join('')}
 <p id="noIssues" class="empty" hidden>No displayed findings match this filter.</p></div>`;
  if (!review.open) review.showModal();
  if (!refresh) review.querySelector('.reviewBody').scrollTop = 0;
}
review.onsubmit = async (e) => {
  const form = e.target.closest('[data-decision]');
  if (!form) return;
  e.preventDefault();
  const message = form.querySelector('[role=status]');
  const image = reviewImage;
  const { digest, id, package: pkg, version } = form.dataset;
  const fields = new FormData(form);
  const payload = {
    digest,
    id,
    package: pkg,
    version,
    workload: fields.get('workload'),
    status: fields.get('status'),
    reason: fields.get('reason'),
    revision: Number(form.elements.workload.selectedOptions[0].dataset.revision),
  };
  const buttons = [...review.querySelectorAll('form button[type=submit]')];
  buttons.forEach((b) => (b.disabled = true));
  try {
    const response = await fetch('/api/finding-decisions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Home-Edit': '1' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Could not save decision.');
    cache.updates = result;
    delete cache.updateSummary;
    const row = result.data.rows.find((r) => r.image === image);
    render();
    if (review.open && row && reviewImage === image) {
      openReview(row, true);
      $('#dismiss').focus();
    }
  } catch (error) {
    message.textContent = error.message;
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
};
review.onclick = (e) => {
  const b = e.target.closest('button');
  if (b?.id === 'dismiss' || e.target === review) {
    review.close();
    return;
  }
  if (!b?.dataset.scope) return;
  const key = b.dataset.scope;
  for (const btn of review.querySelectorAll('[data-scope]'))
    btn.setAttribute('aria-pressed', String(b === btn));
  for (const row of review.querySelectorAll('.finding'))
    row.hidden = key !== 'all' && row.dataset[key] !== 'true';
  for (const row of review.querySelectorAll('.packageLine'))
    row.hidden = key === 'fix' && row.dataset.fixed !== 'true';
  $('#noIssues').hidden = !!review.querySelector('.finding:not([hidden])');
};
compactUpdates.addEventListener('change', () => {
  if (view === 'updates') render();
});

function updateColumns() {
  return [
    [
      'Image',
      'image',
      (r) =>
        `<button class="imageLink" data-image="${h(r.image)}" aria-haspopup="dialog">${imageLabel(r)} ↗</button><small>${h(r.basis)} · ${digestLabel(r)}</small>`,
    ],
    [
      'Priority',
      'rank',
      (r) =>
        `${priorityLabel(r)}${baselineLabel(r)}<small>${r.kev ? `${r.kev} KEV ${r.kev === 1 ? 'match' : 'matches'}` : r.scans.some((s) => s.eol) ? 'Unsupported OS' : ''}${r.notes.length ? '<br>' + h(r.notes.join(' · ')) : ''}</small>`,
    ],
    [
      'Findings',
      'total',
      (r) =>
        r.scans.length
          ? `${r.total}<small>${r.counts.CRITICAL} critical · ${r.counts.HIGH} high<br>${r.fixable} with package fix</small>`
          : '—',
    ],
    [
      'Comparison',
      'state',
      (r) =>
        `<span class="${r.state === 'match' ? 'good' : ['major-review', 'unverified'].includes(r.state) ? 'warn' : 'blue'}">${h(names[r.state])}</span>`,
    ],
    ['Registry', 'target', (r) => h(r.available || r.target || r.reason)],
    ['Change', 'change', (r) => h(r.change)],
    ['Namespace', 'namespaces', (r) => h(r.namespaces.join(', '))],
  ];
}
function auditAlert(rows) {
  const urgent = rows.filter((r) => r.priority === 'Urgent').length;
  const count = rows.filter((r) => r.kev).length;
  const running = rows.filter((r) => r.kev && r.basis === 'Running').length;
  if (urgent)
    return `<a class="row" href="#updates?priority=Urgent"><span>Security review<small>External images with CISA matches</small></span><span class="urgent">${urgent} urgent →</span></a>`;
  return count
    ? `<a class="row" href="#updates?fix=KEV+match"><span>Security review<small>CISA matches · ${running} running</small></span><span class="bad">${count} images →</span></a>`
    : '';
}

function content() {
  const rows = allRows();
  switch (view) {
    case 'security':
    case 'operations':
      return Telemetry.draw();
    case 'office':
      return Office.draw();
    case 'overview':
      return overview();
    case 'services':
      return (
        '<div class="bar"><span class="sub">Shared bookmarks · Stars are personal</span><button class="primary" data-add>+ Add bookmark</button></div>' +
        controls(
          options(
            'category',
            'All categories',
            links().map((l) => l.category),
          ),
        )
      );
    case 'dev':
      return (
        Telemetry.development() +
        `<div class="box">${bar('Development hub', ext('https://dev.example.org/', 'Open hub'))}${tiles(projects(), false)}</div><div class="box">${bar('Tools')}${tiles(links().filter((x) => ['Internal Git', 'Headlamp', 'Infra Docs', 'OpenAI Token Use', 'Codex Token Count'].includes(x.name)))}<br>${ext('https://dev.example.org/QA/', 'Development QA reports')}</div>`
      );
    case 'hosts':
      return (
        Telemetry.draw() +
        tiles(links().filter((l) => ['Headlamp', 'Synology', 'NAC', 'Infra Docs'].includes(l.name)))
      );
    case 'media':
      return mediaPage();
    case 'network':
      return (
        Telemetry.draw() +
        tiles(
          links().filter((x) =>
            ['Unifi', 'Unifi Protect', 'PiHole', 'CloudFlare DNS'].includes(x.name),
          ),
        )
      );
    case 'tasks':
      return (
        taskCategories(rows) +
        `<p class="sub">${assignmentNote(rows)}</p>` +
        controls(
          options(
            'state',
            'All results',
            rows.map((t) => t.result),
          ) +
            options('enabled', 'All schedules', ['Enabled', 'Suspended']) +
            options('host', 'All hosts', rows.flatMap(taskHosts)) +
            options(
              'ns',
              'All namespaces',
              rows.map((t) => t.namespace),
            ) +
            options(
              'agent',
              'All owners',
              rows.map((t) => t.agent || 'Unassigned'),
            ),
        )
      );
    case 'updates':
      return Telemetry.versions() + (filters.panel === 'versions' ? '' : auditHeader(rows));
    case 'storage':
      return storageView(rows);
  }
}

function drawList() {
  if (!$('#list')) return;
  const f = filters,
    q = (f.q || '').trim().toLowerCase(),
    matches = (s) => s.toLowerCase().includes(q);
  if (view === 'services') {
    const filtered = links().filter(
      (l) =>
        (!f.category || l.category === f.category) &&
        matches([l.name, l.category, l.url].join(' ')),
    );
    $('#count').textContent = filtered.length + ' services';
    $('#list').innerHTML =
      [...new Set(filtered.map((x) => x.category))]
        .map((c) => bar(c) + tiles(filtered.filter((l) => l.category === c)) + '<br>')
        .join('') || empty('No services match');
    return;
  }
  let rows = allRows(),
    cols;
  if (view === 'tasks') {
    rows = rows.filter(
      (t) =>
        (!f.category || t.category === f.category) &&
        matches(
          [t.name, t.namespace, t.category, taskHosts(t).join(' '), t.agent, t.schedule].join(' '),
        ) &&
        (!f.state || t.result === f.state) &&
        (!f.ns || t.namespace === f.ns) &&
        (!f.host || taskHosts(t).includes(f.host)) &&
        (!f.enabled || f.enabled === (t.spec_suspend ? 'Suspended' : 'Enabled')) &&
        (!f.agent || f.agent === (t.agent || 'Unassigned')),
    );
    cols = [
      [
        'Task',
        'name',
        (t) =>
          `<details data-id="${h(t.namespace + '/' + t.name)}"><summary>${h(t.name)}</summary><small>${h(t.schedule)} · ${h(t.zone)}<br>Last success · ${date(t.status_last_successful_time)}<br>Owner · ${h(t.agent || 'Unassigned')}</small>${t.history.map((j) => `<small>${date(j.start)} · ${h(j.result || 'No final result')} · ${h(j.hosts.join(', ') || '—')}</small>`).join('')}</details><small><span class="taskCategory">${h(t.category)}</span> · ${h(t.namespace)}${t.spec_suspend ? ' · Suspended' : ''}</small>`,
      ],
      [
        'Assigned host',
        'assigned',
        (t) => h(t.assigned === undefined ? 'Unknown' : t.assigned || 'Not pinned'),
      ],
      ['Execution host', 'hosts', (t) => h(t.hosts.join(', ') || '—')],
      ['Last run', 'last', (t) => date(t.last)],
      ['Result', 'result', (t) => status(t.result)],
      [
        'Next run',
        'next_schedule_time',
        (t) => (t.spec_suspend ? 'Suspended' : date(t.next_schedule_time)),
      ],
    ];
  } else if (view === 'storage') {
    rows = rows.filter(
      (r) => matches(r.name + ' ' + r.namespace) && (!f.ns || r.namespace === f.ns),
    );
    cols = [
      ['Claim', 'name', (r) => h(r.name)],
      ['Namespace', 'namespace', (r) => h(r.namespace)],
      [
        'Filesystem used',
        'percent',
        (r) =>
          `${r.percent}%<div class="meter ${r.percent > 90 ? 'bad' : r.percent > 80 ? 'warn' : 'good'}"><div style="width:${Math.min(100, r.percent)}%"></div></div>`,
      ],
    ];
  } else {
    rows = rows.filter(
      (r) =>
        (!q ||
          matches(
            [
              r.image,
              r.namespaces.join(' '),
              r.target,
              r.priority,
              r.change,
              ...(r.publicServices || []),
              ...r.scans.flatMap((s) => s.issues.map((i) => i.id + ' ' + i.package)),
            ].join(' '),
          )) &&
        (!f.exposure ||
          (f.exposure === 'Not marked external'
            ? r.exposure !== 'External'
            : r.exposure === f.exposure)) &&
        (!f.adjustment || priorityAdjustment(r) === f.adjustment) &&
        (!f.priority || r.priority === f.priority) &&
        (!f.coverage || f.coverage === r.basis) &&
        (!f.fix ||
          (f.fix === 'KEV match'
            ? r.kev
            : f.fix === 'Incomplete coverage'
              ? r.notes.length
              : r.fixable)) &&
        (!f.ns || r.namespaces.includes(f.ns)) &&
        (!f.state || names[r.state] === f.state),
    );
    cols = updateColumns();
  }
  if (sortBy)
    rows.sort((a, b) => {
      let x = a[sortBy],
        y = b[sortBy];
      return (
        (asc ? 1 : -1) *
        (typeof x === 'number' || typeof y === 'number'
          ? (x || 0) - (y || 0)
          : String(x || '').localeCompare(String(y || '')))
      );
    });
  $('#count').textContent = rows.length + ' of ' + allRows().length;
  if (view === 'updates' && compactUpdates.matches) return drawCards(rows);
  $('#list').innerHTML = rows.length
    ? `<div class="sheet"><table><thead><tr>${cols.map(([name, key]) => `<th><button class="sort" data-sort="${key}">${name} ${sortBy === key ? (asc ? '↑' : '↓') : '↕'}</button></th>`).join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + cols.map((c) => '<td>' + c[2](r) + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
    : empty('No matching records');
}
function needed() {
  if (view !== 'media')
    return [
      ...needs[view],
      ...Telemetry.extra(),
      ...(view === 'network' && !['wireless', 'nac'].includes(filters.panel) ? ['uptime'] : []),
    ];
  const extra =
    filters.panel === 'activity'
      ? ['history', 'viewing']
      : filters.panel === 'downloads'
        ? ['imports', 'failedDownloads']
        : [];
  return [...needs.media, ...extra];
}
function render() {
  const filtersOpen = $('#scanOptions')?.hidden === false;
  const positions = new Map(
    [...document.querySelectorAll('[data-scroll]')].map((e) => [
      e.dataset.scroll,
      [e.scrollLeft, e.scrollTop],
    ]),
  );
  const focus = document.activeElement,
    old = $('.sheet'),
    scroll = old?.scrollTop,
    left = old?.scrollLeft;
  const opened = new Set([...document.querySelectorAll('details[open]')].map((d) => d.dataset.id));
  if (view !== 'office' || !Office.update()) {
    $('#page').innerHTML = content();
    tick();
    drawList();
    Telemetry.filterInventory();
  }
  if (filtersOpen && $('#scanOptions')) {
    $('#scanOptions').hidden = false;
    $('#showFilters').setAttribute('aria-expanded', 'true');
  }
  document.querySelectorAll('[data-scroll]').forEach((e) => {
    const pos = positions.get(e.dataset.scroll);
    if (pos) e.scrollTo(...pos);
  });
  document
    .querySelectorAll('details')
    .forEach((d) => (d.open = d.open || opened.has(d.dataset.id)));
  if ($('.sheet') && old) {
    $('.sheet').scrollTop = scroll;
    $('.sheet').scrollLeft = left;
  }
  if (['filter', 'blockSearch', 'invSearch'].includes(focus?.id)) {
    const next = document.getElementById(focus.id);
    next?.focus({ preventScroll: true });
    next?.setSelectionRange(focus.selectionStart, focus.selectionEnd);
  }
  const stale = needed().filter((k) => cache[k]?.error);
  $('#notice').textContent = stale.length
    ? 'Source unavailable or stale · ' + stale.join(', ')
    : '';
}
async function load(force = false) {
  const previous = cache.media;
  const keys = needed().filter((k) => force || !cache[k] || cache[k].until <= now());
  if (!keys.length) return;
  const id = ++generation;
  $('#refresh').textContent = 'Refreshing…';
  await Promise.all(
    keys.map(async (k) => {
      try {
        const r = await fetch('/api/' + k);
        if (!r.ok) throw Error();
        cache[k] = await r.json();
      } catch {
        cache[k] = { ...(k === 'development' ? {} : cache[k]), error: true, until: now() + 25 };
      }
    }),
  );
  if (id === generation) {
    const changed =
      view !== 'media' ||
      keys.some((k) => k !== 'media') ||
      previous?.error ||
      cache.media?.error ||
      JSON.stringify(previous?.data) !== JSON.stringify(data('media'));
    if (changed) render();
    $('#refresh').textContent = '↻ Refresh';
  }
}
function route() {
  if (review.open) review.close();
  delete cache.contentDetails;
  delete cache.nac;
  delete cache.development;
  $('#deskInfo').close();
  const [key, query] = location.hash.slice(1).split('?');
  view = Object.hasOwn(pages, key) ? key : 'overview';
  filters = Object.fromEntries(new URLSearchParams(query));
  sortBy = '';
  asc = true;
  generation++;
  $('#refresh').textContent = '↻ Refresh';
  $('h1').textContent = pages[view];
  document.title = pages[view] + ' · Home Lab';
  $('#jump').innerHTML = Object.entries(pages)
    .map(([k, v]) => `<option value="${k}" ${k === view ? 'selected' : ''}>${v}</option>`)
    .join('');
  $('#jump').onchange = (e) => (location.hash = e.target.value);
  $('nav').innerHTML = Object.entries(pages)
    .map(([k, v]) => `<a href="#${k}" class="${k === view ? 'current' : ''}">${icon(k)}${v}</a>`)
    .join('');
  window.scrollTo(0, 0);
  render();
  load().then(() => {
    if (view !== key) return;
    const anchor =
      view === 'storage' && filters.disk
        ? '.driveDetail'
        : view === 'security' && filters.country
          ? '.tTags'
          : null;
    if (anchor) $(anchor)?.scrollIntoView({ block: 'center' });
  });
}
$('#page').oninput = (e) => {
  if (e.target.id === 'filter') {
    filters.q = e.target.value;
    applyFilters();
  }
};
$('#page').onchange = (e) => {
  if (e.target.id === 'imageSort') {
    sortBy = e.target.value;
    asc = true;
    drawList();
    return;
  }
  if (e.target.id === 'viewer') return mediaChange('viewer', e.target.value);
  if (e.target.dataset.key) {
    filters[e.target.dataset.key] = e.target.value;
    applyFilters();
  }
};
$('#page').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.image) {
    const row = allRows().find((x) => x.image === b.dataset.image);
    if (row) openReview(row);
    return;
  }
  if (b.id === 'showFilters') {
    const panel = $('#scanOptions');
    panel.hidden = !panel.hidden;
    b.setAttribute('aria-expanded', String(!panel.hidden));
    return;
  }
  if (b.id === 'direction') {
    if (!sortBy) sortBy = 'rank';
    asc = !asc;
    drawList();
    return;
  }
  if (b.hasAttribute('data-priority')) {
    filters.priority = b.dataset.priority;
    applyFilters();
    return;
  }
  if (b.dataset.media) return mediaChange(b.dataset.media, b.dataset.choice);
  if (b.hasAttribute('data-category')) {
    filters.category = b.dataset.category;
    applyFilters();
    return;
  }
  if (b.hasAttribute('data-add')) openEditor();
  if (b.dataset.edit) openEditor(links().find((x) => x.id === b.dataset.edit));
  if (b.dataset.star) {
    const n = b.dataset.star;
    favorites = favorites.includes(n) ? favorites.filter((i) => i !== n) : [...favorites, n];
    localStorage.setItem('homeFavorites', JSON.stringify(favorites));
    render();
  }
  if (b.dataset.sort) {
    asc = b.dataset.sort === sortBy ? !asc : true;
    sortBy = b.dataset.sort;
    drawList();
  }
  if (b.hasAttribute('data-reset')) {
    filters = {};
    sortBy = '';
    history.replaceState(null, '', '#' + view);
    render();
  }
};
function lookup() {
  const q = $('#lookup').value.toLowerCase();
  $('#results').innerHTML =
    [
      ...Object.entries(pages).map(([k, name]) => ({ name, url: '#' + k })),
      ...links(),
      ...projects(),
    ]
      .filter((x) => x.name.toLowerCase().includes(q))
      .map(
        (x) =>
          `<a href="${h(x.url)}" ${x.url.startsWith('#') ? '' : 'target="_blank" rel="noopener"'}>${h(x.name)}</a>`,
      )
      .join('') || empty('No results');
}
$('#lookup').oninput = lookup;
$('#search').onclick = async () => {
  if (!data('directory')) cache.directory = await (await fetch('/api/directory')).json();
  $('#lookup').value = '';
  lookup();
  $('dialog').showModal();
  $('#lookup').focus();
};
$('#close').onclick = () => $('dialog').close();
$('#results').onclick = () => $('dialog').close();
document.onkeydown = (e) => {
  if ($('#forecast').open || $('#deskInfo').open || $('#editor').open || review.open) return;
  if (e.key === '/' && !/INPUT|SELECT/.test(e.target.tagName)) {
    e.preventDefault();
    $('#search').click();
  } else if (e.key === 'Enter' && e.target.id === 'lookup') $('#results a')?.click();
};
$('#refresh').onclick = () => load(true);
$('#page').addEventListener(
  'error',
  (e) => {
    if (e.target.matches('.cover img')) e.target.hidden = true;
  },
  true,
);
let admin = false;
const loginLink = (next) =>
  `<a class="signIn" href="/auth/login?next=${encodeURIComponent(next)}">Sign in with Authentik</a>`;
async function session() {
  const was = admin;
  try {
    admin = (await (await fetch('/api/session', { cache: 'no-store' })).json()).admin === true;
  } catch {
    admin = false;
  }
  $('#account').textContent = admin ? 'Sign out' : 'Sign in';
  if (was !== admin) {
    delete cache.development;
    render();
    if (view === 'dev') load();
  }
}
$('#account').onclick = async () => {
  if (!admin) {
    location.href =
      '/auth/login?next=' +
      encodeURIComponent(
        view === 'network' && filters.panel ? 'network?panel=' + filters.panel : view,
      );
    return;
  }
  const r = await fetch('/api/logout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Home-Edit': '1' },
    body: '{}',
  });
  if (r.ok) location.reload();
};
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('.nacEdit');
  if (!form) return;
  e.preventDefault();
  const mac = form.dataset.mac,
    action = e.submitter?.value,
    name = form.elements.namedItem('name').value;
  const previous = form.dataset.previous;
  const notice = form.querySelector('[role=status]');
  if (!action || !confirm(action + ' ' + (name || mac) + ' (' + mac + ')?')) return;
  form.querySelectorAll('button').forEach((b) => (b.disabled = true));
  try {
    const r = await fetch('/api/nac', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Home-Edit': '1' },
      body: JSON.stringify({ mac, name, action, previous }),
    });
    if (!r.ok) throw Error((await r.json()).error || 'Change failed.');
    delete cache.nac;
    await load(true);
    $('#notice').textContent = 'Device registry updated.';
  } catch (err) {
    notice.textContent = err.message;
    form.querySelectorAll('button').forEach((b) => (b.disabled = false));
  }
});
window.onhashchange = route;
setInterval(() => {
  if (
    !document.hidden &&
    !$('dialog[open]') &&
    (view === 'office' || !$('select:focus,.nacEdit:focus-within'))
  )
    load();
}, 15000);
document.onvisibilitychange = () => {
  if (!document.hidden && !review.open) {
    session();
    load();
  }
};
route();
session();
