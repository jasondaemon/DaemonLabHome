// Shares the portal's escaping, controls and view cache.
const countText = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
const mediaFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const dayKey = (d) => mediaFormatter.format(d);
const dayAt = (key, n) =>
  new Date(Date.parse(key + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dayLabel = (k) =>
  new Date(k + 'T12:00:00Z').toLocaleDateString('en-US', {
    ...eastern,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
const poster = (x) =>
  `<div class="cover">${icon('media')}${x.art ? `<img src="${h(x.art)}" alt="" loading="lazy">` : ''}</div>`;
const line = (x) =>
  `<span class="filmTitle"><strong>${h(x.title)}</strong><small>${h(x.detail)}</small></span>`;
const progress = (v) =>
  `<div class="meter"><div style="width:${Math.min(100, Math.max(0, Number(v) || 0))}%"></div></div>`;
const mediaApps = () =>
  links().filter((x) => ['Downloading', 'Media Management'].includes(x.category));
const serviceLink = (name) => mediaApps().find((x) => x.name === name)?.url;
const sourceRows = (k) =>
  Object.values(data(k) || {})
    .flat()
    .filter(Boolean);
function missing(k) {
  const value = data(k);
  if (!value) return empty(cache[k]?.error ? 'Unavailable' : 'Loading…');
  const absent = Object.keys(value).filter((a) => value[a] == null);
  return absent.length ? `<p class="warn">Unavailable · ${h(absent.join(', '))}</p>` : '';
}
function switcher(key, choices, current) {
  return `<div class="categories">${choices.map(([v, label]) => `<button data-media="${key}" data-choice="${h(v)}" aria-pressed="${v === current}">${h(label)}</button>`).join('')}</div>`;
}
function playing(compact = false) {
  const p = data('media');
  if (!p?.sessions?.length) return '';
  return `<div class="playing">${p.sessions
    .map(
      (x) => `<a class="stream" href="${compact ? '#media' : '/tautulli/'}">${poster(x)}<div>
 <small class="good">${h(x.state)} · ${h(x.viewer)} · ${h(x.player)} ${h(x.location?.toUpperCase())}</small>
 ${line(x)}${progress(x.progress)}<small>${h(x.progress)}% · ${h(x.decision)} · ${h(x.quality || '')} · ${(x.bandwidth / 1000).toFixed(1)} Mbps</small></div></a>`,
    )
    .join('')}</div>`;
}
function theater() {
  const p = data('media'),
    lib = data('library') || {},
    shelf = data('recent') || [];
  const episodes = lib.sonarr_episode_downloaded_total;
  const numbers = [
    ['Series', lib.sonarr_series_total],
    ['Episodes', episodes, episodes + lib.sonarr_episode_missing_total],
    ['Movies', lib.radarr_movie_downloaded_total, lib.radarr_movie_total],
  ];
  const status = !p
    ? 'Connecting'
    : p.streams == null
      ? 'Activity unavailable'
      : p.streams
        ? `${p.streams} playing · ${p.transcodes} transcoding · ${(p.bandwidth / 1000).toFixed(1)} Mbps`
        : 'No active streams';
  return `<div class="cinema">
 <div class="marquee"><div><div class="plexName"><i></i>Plex</div>
 <div>${pill(p ? 'Online' : cache.media?.error ? 'Unavailable' : 'Checking', p ? 'good' : 'warn')} · ${h(status)}</div>
 <div class="ticket">${ext('https://app.plex.tv/', 'Open Plex')} ${ext('/tautulli/', 'Tautulli')}</div></div>
 <div class="filmStats">${numbers.map(([title, n, total]) => `<span><strong>${countText(n)}</strong>${title}${total ? `<div class="fillGauge" title="${title === 'Episodes' ? 'Downloaded vs. downloaded + missing' : 'Downloaded vs. tracked'} · ${((100 * n) / total).toFixed(1)}%">${progress((100 * n) / total)}</div>` : ''}</span>`).join('')}</div></div>
 ${playing()}
 <div class="reelLabel">Recently added</div>
 <div class="reel" data-scroll="shelf">${shelf.map((x) => `<div class="film" title="${h(x.title)} · ${h(x.detail)}">${poster(x)}${line(x)}</div>`).join('') || empty(cache.recent ? 'No recent additions available' : 'Loading…')}</div>
 </div>`;
}
function calendarView() {
  const today = dayKey(new Date()),
    range = filters.range || 'month',
    kind = filters.kind || 'All';
  const days = { today: 1, tomorrow: 2, week: 7, month: 30 }[range] || 30;
  const start = range === 'tomorrow' ? dayAt(today, 1) : today,
    end = dayAt(today, days);
  const items = sourceRows('calendar')
    .map((x) => ({ ...x, day: x.kind === 'TV' ? dayKey(new Date(x.when)) : x.when }))
    .filter((x) => x.day >= start && x.day < end && (kind === 'All' || x.kind === kind))
    .sort((a, b) => a.day.localeCompare(b.day) || a.when.localeCompare(b.when));
  const groups = new Map();
  for (const i of items) {
    if (!groups.has(i.day)) groups.set(i.day, []);
    groups.get(i.day).push(i);
  }
  return `<div class="box">${bar('Release calendar', '<small>Eastern time · Monitored titles</small>')}
 <div class="bar switches">${switcher(
   'range',
   [
     ['today', 'Today'],
     ['tomorrow', 'Tomorrow'],
     ['week', '7 days'],
     ['month', '30 days'],
   ],
   range,
 )}
 ${switcher(
   'kind',
   [
     ['All', 'All'],
     ['TV', 'TV'],
     ['Movie', 'Movies'],
   ],
   kind,
 )}</div>
 ${missing('calendar')}
 ${
   [...groups]
     .map(
       ([day, entries]) =>
         `<section class="screenDay"><h3>${day === today ? 'Today' : dayLabel(day)}</h3><div class="screenings">${entries
           .map((x) => {
             const time =
               x.kind === 'TV'
                 ? new Date(x.when).toLocaleTimeString('en-US', {
                     ...eastern,
                     hour: 'numeric',
                     minute: '2-digit',
                   })
                 : x.release;
             const state = x.downloaded
               ? 'Downloaded'
               : x.kind === 'TV' && Date.parse(x.when) < Date.now()
                 ? 'Missing'
                 : 'Upcoming';
             return `<div class="showing">${poster(x)}<div><small class="${x.kind === 'TV' ? 'blue' : 'warn'}">${x.kind} · ${h(time)}</small>${line(x)}<small class="${state === 'Downloaded' ? 'good' : state === 'Missing' ? 'bad' : ''}">${state}</small></div></div>`;
           })
           .join('')}</div></section>`,
     )
     .join('') || (data('calendar') ? empty('Nothing scheduled for this selection.') : '')
 }</div>`;
}
const timeSlot = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
});
function heatmap(rows) {
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cells = weekdays.map(() => Array(12).fill(0));
  for (const row of rows) {
    const parts = Object.fromEntries(
      timeSlot.formatToParts(new Date(row.at * 1000)).map((x) => [x.type, x.value]),
    );
    cells[weekdays.indexOf(parts.weekday)][Math.floor(+parts.hour / 2)]++;
  }
  const peak = Math.max(1, ...cells.flat());
  return `<details class="heat" data-id="heat"><summary>Viewing times · Eastern</summary>
 <div><small></small>${Array.from({ length: 12 }, (_, i) => `<small>${i * 2}</small>`).join('')}
 ${cells.map((slots, i) => `<small>${weekdays[i]}</small>${slots.map((n, j) => `<span title="${weekdays[i]} ${2 * j}:00–${2 * j + 2}:00 · ${n} plays" style="--strength:${Math.round(10 + (90 * n) / peak)}%">${n || ''}</span>`).join('')}`).join('')}</div></details>`;
}
function failedTransfers() {
  const failures = sourceRows('failedDownloads').sort((a, b) => b.when.localeCompare(a.when));
  return `<details class="queue" data-id="failed-transfers"><summary>Failed downloads · Last 30 days</summary>${missing('failedDownloads')}
 ${failures.map((x) => `<div class="row">${line(x)}<span class="right bad">${x.kind === 'Movie' ? 'Radarr' : 'Sonarr'}<small>${date(Date.parse(x.when) / 1000)}</small></span></div>`).join('') || (data('failedDownloads') ? empty('No recent failures') : '')}
 <small>Up to six recent events per service. Retries may have succeeded.</small></details>`;
}
function downloadsView() {
  const queues = data('downloads') || {};
  const imports = sourceRows('imports').sort((a, b) => b.when.localeCompare(a.when));
  return `<div class="columns"><div class="box">${bar('Download queue')}${missing('downloads')}
 ${Object.entries(queues)
   .filter(([, v]) => v)
   .map(([app, v]) => {
     const blocked = v.records.filter((r) => r.status === 'Import blocked').length;
     const name = app === 'sonarr' ? 'Sonarr' : 'Radarr';
     return `<details data-id="queue-${app}" class="queue"><summary>${name} · ${v.total} ${blocked ? `<span class="warn"> · ${blocked} blocked at import</span>` : ''}</summary>
 <div class="mediaScroll" data-scroll="${app}">${v.records.map((x) => `<div class="row">${line(x)}<div class="right"><small class="${x.warning ? 'warn' : 'good'}">${h(x.status)} ${x.progress != null ? x.progress + '%' : ''}</small>${x.progress != null ? progress(x.progress) : ''}${x.eta && x.progress !== 100 ? `<small>ETA ${date(Date.parse(x.eta) / 1000)}</small>` : ''}</div></div>`).join('') || empty('Queue clear')}</div>
 ${v.total > v.records.length ? '<small>First 100 records</small>' : ''}${serviceLink(name) ? ext(serviceLink(name), 'Open ' + name) : ''}</details>`;
   })
   .join(
     '',
   )}${failedTransfers()}</div><div class="box">${bar('Recent imports')}${missing('imports')}<div class="mediaScroll" data-scroll="imports">${imports.map((x) => `<div class="row shortFilm">${poster(x)}${line(x)}<small class="right">${date(Date.parse(x.when) / 1000)}</small></div>`).join('')}</div></div></div>`;
}
function ranking(rows, key) {
  const counts = new Map();
  for (const x of rows) counts.set(x[key], (counts.get(x[key]) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
function viewingView() {
  const days = filters.days === '7' ? 7 : 30,
    today = dayKey(new Date());
  const all = data('history') || [],
    stats = data('viewing')?.[days];
  const keys = Array.from({ length: days }, (_, i) => dayAt(today, i - days + 1));
  const rows = all
    .filter((r) => r.at >= Date.parse(keys[0]) / 1000)
    .filter((r) => keys.includes(dayKey(new Date(1000 * r.at))));
  const viewers = ranking(rows, 'viewer'),
    who = filters.viewer || '';
  const limit = Number(filters.limit) || 20;
  const subset = rows.filter((x) => !who || x.viewer === who);
  const byDay = new Map(
    ranking(
      subset.map((x) => ({ day: dayKey(new Date(1000 * x.at)) })),
      'day',
    ),
  );
  const peak = Math.max(1, ...byDay.values());
  const top = (kind) =>
    ranking(
      subset.filter((x) => x.kind === kind),
      'title',
    )
      .slice(0, 3)
      .map(([title, n]) => `<div class="row">${h(title)} <strong>${n}</strong></div>`)
      .join('') || empty('No plays');
  if (!data('history'))
    return empty(cache.history?.error ? 'Plex history unavailable' : 'Loading history…');
  return `<div class="box">${bar(
    'Viewing activity',
    switcher(
      'days',
      [
        ['7', '7 days'],
        ['30', '30 days'],
      ],
      String(days),
    ),
  )}
 <div class="bar"><span>${subset.length} plays · ${h(who || 'All viewers')}</span><select id="viewer" aria-label="Viewer"><option value="">All viewers</option>${viewers.map(([name]) => `<option ${who === name ? 'selected' : ''}>${h(name)}</option>`).join('')}</select></div>
 <div class="playChart">${keys.map((day) => `<i title="${dayLabel(day)} · ${byDay.get(day) || 0} plays" style="height:${Math.max(3, (100 * (byDay.get(day) || 0)) / peak)}%;opacity:${byDay.has(day) ? 1 : 0.2}"></i>`).join('')}</div>
 <div class="bar"><small>${dayLabel(keys[0])}</small><small>${dayLabel(today)}</small></div>
 <small>Counts use the latest ${all.length} Plex history entries. ${stats?.peak ? 'Peak concurrent streams · ' + stats.peak : 'Watch time and concurrency start with new Tautulli sessions.'}</small>${heatmap(subset)}</div>
 <div class="columns"><div class="box">${bar('Viewing history')}<div class="mediaScroll" data-scroll="history">${
   subset
     .slice(0, limit)
     .map(
       (x) =>
         `<div class="row shortFilm">${poster(x)}${line(x)}<span class="right">${h(x.viewer)}<small>${date(x.at)}</small></span></div>`,
     )
     .join('') || empty('No plays in this period')
 }${subset.length > limit ? `<button data-media="limit" data-choice="${limit + 20}">Show more</button>` : ''}</div></div>
 <div class="box rankings">${bar('Viewers', '<small>Plays · Recorded time</small>')}${viewers
   .map(([name, n]) => {
     const t = stats?.users.find((u) => u.name === name);
     return `<div class="row"><span>${h(name)}</span><span>${n} · ${t ? Math.round(t.seconds / 60) + ' min' : '—'}</span></div>`;
   })
   .join('')}${bar('Top TV series')}${top('TV')}${bar('Top movies')}${top('Movie')}</div></div>`;
}
function mediaPage() {
  const panel = filters.panel || 'calendar';
  const queued = sourceRows('downloads').reduce((n, x) => n + x.total, 0);
  const health = data('health') || {};
  return (
    theater() +
    switcher(
      'panel',
      [
        ['calendar', 'Calendar'],
        ['downloads', 'Downloads' + (queued ? ' · ' + queued : '')],
        ['activity', 'Viewing activity'],
        ['services', 'Services'],
      ],
      panel,
    ) +
    (panel === 'activity'
      ? viewingView()
      : panel === 'downloads'
        ? downloadsView()
        : panel === 'services'
          ? tiles(mediaApps())
          : calendarView()) +
    `<div class="mediaHealth">${Object.entries(health)
      .map(([app, issues]) =>
        pill(
          app +
            ' · ' +
            (issues
              ? issues.map((i) => i.source.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ') ||
                'Healthy'
              : 'Unavailable'),
          !issues ? 'bad' : issues.length ? 'warn' : 'good',
        ),
      )
      .join('')}</div>`
  );
}
function mediaChange(key, value) {
  filters[key] = value;
  if (key === 'days') delete filters.viewer;
  if (key === 'days' || key === 'viewer') delete filters.limit;
  if (key === 'panel') filters = { panel: value };
  history.replaceState(
    null,
    '',
    '#media?' +
      new URLSearchParams(
        Object.entries(filters).filter(([k, v]) => k !== 'viewer' && k !== 'limit' && v),
      ),
  );
  render();
  load();
}
