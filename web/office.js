const Office = (() => {
  const paperclipDashboard = 'https://paperclip.example.org/DEMO/dashboard';
  const officeThemes = { lab: { ...Classic, label: Lab.label, art: Lab }, classic: Classic };
  let map = localStorage.getItem('officeLayout') !== 'desks';
  let theme = localStorage.getItem('officeTheme');
  if (localStorage.getItem('officeArtVersion') !== '2' || !Object.hasOwn(officeThemes, theme)) {
    theme = 'lab';
    map = true;
    localStorage.setItem('officeArtVersion', '2');
    localStorage.setItem('officeLayout', 'map');
    localStorage.setItem('officeTheme', theme);
  }
  const labels = {
    idle: 'Idle',
    working: 'Working',
    complete: 'Finished',
    stopped: 'Stopped',
    unavailable: 'No signal',
    unconfirmed: 'Unconfirmed',
  };
  const source = (a) => ({ desktop: 'Codex Desktop', paperclip: 'Paperclip' })[a.client] || '';
  const state = (a) =>
    cache.office?.error || now() - cache.office?.at > 60
      ? 'unavailable'
      : a.state === 'complete' && now() - a.end > 90
        ? 'idle'
        : a.state;
  const ago = (t) => {
    if (!t) return '';
    const n = Math.max(0, now() - t);
    return n < 60
      ? 'just now'
      : n < 3600
        ? Math.floor(n / 60) + 'm ago'
        : n < 86400
          ? Math.floor(n / 3600) + 'h ago'
          : Math.floor(n / 86400) + 'd ago';
  };
  const actions = {
    thinking: 'Thinking',
    analyzing: 'Analyzing',
    coding: 'Coding',
    testing: 'Testing',
    building: 'Building',
    searching: 'Searching',
    reading: 'Reading',
    planning: 'Planning',
    writing: 'Writing',
    coordinating: 'Coordinating',
    working: 'Working',
  };
  function action(a) {
    return Object.hasOwn(actions, a.phase) ? actions[a.phase] : actions.working;
  }
  function bubble(el, a, offset = 0) {
    const text = a ? action(a) : '';
    const key = text ? text + offset : '';
    if ((el.dataset.bubble || '') === key) return;
    el.dataset.bubble = key;
    el.querySelector('.workBubble')?.remove();
    if (!text) return;
    const tail = -offset;
    el.insertAdjacentHTML(
      'beforeend',
      `<g class="workBubble" transform="translate(${offset} -43)" pointer-events="none">
   <path d="M-25 0H25V2H27V11H25V13H${tail + 3}l-3 4-3-4H-25V11H-27V2H-25Z" fill="#132b37" stroke="#82eccc" stroke-width="1" stroke-linejoin="round"/>
   <text x="-5" y="9.1" font-size="${text.length > 9 ? 6.3 : 7.2}" font-weight="700" text-anchor="middle">${text}</text>
   <g fill="#76f6c4">${[15, 18.5, 22].map((x) => `<rect x="${x}" y="7" width="2" height="2"/>`).join('')}</g></g>`,
    );
  }
  function label(a) {
    const s = state(a);
    if (s === 'working') return action(a) + '…';
    return labels[s] + (s === 'idle' && a.end ? ' · ' + ago(a.end) : '');
  }
  function summary(rows) {
    const count = (s) => rows.filter((a) => state(a) === s).length;
    const lost = count('unavailable') + count('unconfirmed');
    return `<b>${count('working')} working</b> · ${rows.length} desks${lost ? ' · ' + lost + ' unverified' : ''} · Checked ${h(ago(cache.office.at))}`;
  }
  function meters() {
    const v = !cache.visitors?.error && now() - cache.visitors?.at < 60 ? data('visitors') : null;
    function meter(name, percent, amount, detail) {
      const color = percent >= 90 ? '#ff9388' : percent >= 75 ? '#ffcb74' : 'var(--accent)';
      return `<div><strong>${h(name)}</strong><b>${h(amount)}</b>
    <div class="meterTrack" ${percent == null ? '' : 'role="meter" aria-label="' + h(name) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.min(100, percent) + '"'}>
    <div style="width:${Math.min(100, percent || 0)}%;background:${color}"></div></div><small>${h(detail)}</small></div>`;
    }
    const windows = v?.limits?.filter((w) => w.reset > now()) || [],
      b = v?.budget;
    const codex = windows
      .map((w) =>
        meter(
          'Codex · ' +
            (w.minutes === 10080
              ? 'Weekly'
              : w.minutes % 60
                ? w.minutes + ' min'
                : w.minutes / 60 + 'h'),
          w.used,
          w.used + '% used',
          'Reported ' + ago(w.at) + ' · Resets ' + date(w.reset) + ' ET',
        ),
      )
      .join('');
    const usd = (n) => '$' + n.toFixed(2);
    const used = b && ((b.charged + b.reserved) * 100) / b.cap;
    return (
      (codex || meter('Codex', null, '—', 'Awaiting a current limit report')) +
      (b
        ? meter(
            'OpenAI API · ' + b.period,
            used,
            used.toFixed(1) + '% · ' + usd(b.charged + b.reserved) + ' / $' + b.cap,
            'Publishing · ' + usd(b.charged) + ' charged · ' + usd(b.reserved) + ' reserved',
          )
        : meter('OpenAI API', null, '—', 'Monthly budget unavailable'))
    );
  }
  Classic.landscape.addEventListener('change', () => {
    if (map && document.querySelector('#campus')) $('#page').innerHTML = draw();
  });
  function draw() {
    const rows = data('office');
    if (!rows)
      return (
        '<p class="sub">' +
        (cache.office?.error ? 'Office unavailable' : 'Checking desks…') +
        '</p>'
      );
    const rooms = new Map(),
      t = officeThemes[theme];
    for (const a of rows) {
      if (!rooms.has(a.room)) rooms.set(a.room, []);
      rooms.get(a.room).push(a);
    }
    const markup = `<div id="officeUsage">${meters()}</div><div class="officeBar"><span id="deskCounts">${summary(rows)}</span>
    ${map ? `<select id="findDesk" aria-label="Follow an agent"><option value="">Follow agent…</option><option value="ceo">Demo · CEO</option>${rows.map((a) => `<option value="${h(a.id)}">${h(a.name)}</option>`).join('')}</select>` : ''}
     ${!map && Classic.loaded() ? '<button data-owner="ceo">Demo · CEO</button>' : ''}<button data-visits>Visitor log</button><button id="switchLayout">${map ? 'Desk view' : 'Floor plan'}</button><label>Theme <select id="studioTheme">${Object.entries(
       officeThemes,
     )
       .map(
         ([id, item]) =>
           `<option value="${h(id)}" ${item === t ? 'selected' : ''}>${h(item.label)}</option>`,
       )
       .join('')}</select></label>${Monitor.controls(map)}</div>
   ${
     !Classic.loaded()
       ? Classic.loadingMessage()
       : map
         ? Floor.draw(t, rows)
         : `<div class="studios" data-theme="${h(theme)}">${[...rooms]
             .map(
               ([room, agents], i) => `
    <div class="studio" data-count="${agents.length}" style="--size:${Math.min(3, agents.length)};--paint:${t.art?.colors[i] || '#78e7cb'}">
     <h2><span>${String(i + 1).padStart(2, '0')}</span>${h(room)}</h2><div class="desks">
     ${agents
       .map(
         (a) => `<button class="desk" data-desk="${h(a.id)}" data-state="${state(a)}">
      ${Classic.portrait(t, a)}<strong>${h(a.name)}</strong><small>${h(a.role)}</small><span>${h(label(a))}</span></button>`,
       )
       .join('')}
    </div></div>`,
             )
             .join('')}</div>`
   }
    <small>${map ? '<a href="/Habblaud-LICENSE" target="_blank">Habblaud artwork · MIT ↗</a> · ' : ''}Select an agent for its latest turn. Finished means the session responded. Task status lives in Paperclip.</small>`;
    queueMicrotask(() => {
      if (view === 'office') {
        update();
        Monitor.mount();
      }
    });
    return markup;
  }
  function update() {
    const rows = data('office'),
      buttons = rows?.map((a) =>
        document.querySelector('#page [data-desk="' + CSS.escape(a.id) + '"]'),
      );
    if (
      !rows ||
      !buttons.length ||
      buttons.some((b) => !b) ||
      buttons.length !== document.querySelectorAll('#page [data-desk]:not([data-desk=ceo])').length
    )
      return false;
    $('#officeUsage').innerHTML = meters();
    $('#deskCounts').innerHTML = summary(rows);
    buttons.forEach((b, i) => {
      b.dataset.state = state(rows[i]);
      if (map) {
        bubble(b, b.dataset.state === 'working' ? rows[i] : null, Number(b.dataset.offset || 0));
        b.setAttribute('aria-label', rows[i].name + ' · ' + label(rows[i]));
      } else b.querySelector('span').textContent = label(rows[i]);
    });
    Monitor.update(rows);
    return true;
  }
  const dialog = document.querySelector('#deskInfo');
  function team() {
    const rows = data('office');
    const active = rows.filter((a) => state(a) === 'working').sort((a, b) => b.start - a.start);
    const recent = rows
      .filter((a) => a.end)
      .sort((a, b) => b.end - a.end)
      .slice(0, 5);
    const list = (items) =>
      items
        .map(
          (a) => `<button class="teamTurn" data-turn="${h(a.id)}">
   <span><b>${h(a.name)}</b> · ${h(a.room)}<small>${h(source(a))}</small></span>
   <span>${a.end ? (a.state === 'stopped' ? 'Stopped' : 'Finished') : 'Started'} ${h(ago(a.end || a.start))} ↗</span></button>`,
        )
        .join('');
    dialog.innerHTML = `<div class="bar"><h2 id="deskName">Demo · CEO</h2><button autofocus>Close</button></div>
   <div class="profileHero"><img alt="Demo" src="${Executive.headshot()}">
    <div><strong>Chief Executive Officer</strong><div class="sub">Daemon Lab</div>
    <b class="profileNow"></b></div></div>
   <p>Sets project priorities, works with the leads on development and operations, and makes final editorial and release decisions.</p>
   <div class="profileLinks">${ext(paperclipDashboard, 'Paperclip dashboard')}</div>
   <h3>Team tokens</h3><div class="usageTotals"></div>
   <h3>Rec Room <span class="wallet"></span></h3><div class="standings"></div>
   <small>Simulated matches on this browser</small>
   <h3>Working now · ${active.length}</h3>${list(active) || '<p class="sub">No active turns reported.</p>'}
   <h3>Recent activity</h3>${list(recent) || '<p class="sub">No completed turns reported.</p>'}
   <small>${summary(rows)} · ${date(cache.office.at)} ET</small>`;
    dialog.querySelector('button').onclick = () => dialog.close();
    for (const b of dialog.querySelectorAll('[data-turn]'))
      b.onclick = () => {
        dialog.close();
        show(b.dataset.turn);
      };
    dialog.showModal();
    profile('ceo');
  }
  function atPlay(id) {
    const d = document.querySelector('#campus [data-desk="' + CSS.escape(id) + '"]')?.dataset;
    if (!d) return '';
    if (d.duel && d.duel !== '4') return 'Playing rock, paper, scissors';
    return (
      {
        cheer: 'Celebrating a ping pong win',
        sulk: 'Asking for a rematch',
        pingLeft: 'Playing ping pong',
        pingRight: 'Playing ping pong',
        waiting: 'Waiting for a ping pong partner',
        coffee: 'Taking a coffee break',
        arcade: 'Playing arcade games',
        tv: 'Watching TV',
        carrying: 'Carrying lunch',
        fridge: 'Raiding the fridge',
        heating: 'Heating lunch',
        eating: 'Eating lunch',
        dining: 'Eating lunch',
      }[d.activity] ||
      {
        seated: 'At the desk',
        walk: 'Taking a walk',
        chat: 'Talking with a colleague',
        rest: 'Stretching',
      }[d.motion] ||
      ''
    );
  }
  function standings(id) {
    const rows = ['pong', 'rps'].map((game) => Games.record(id, game));
    return ['Ping pong', 'Rock, paper, scissors', 'Overall']
      .map((name, i) => {
        const [w, l] = rows[i] || [0, 1].map((k) => rows[0][k] + rows[1][k]);
        return `<div><span>${name}</span><b>${w} W · ${l} L</b></div>`;
      })
      .join('');
  }
  function profile(id) {
    const el = dialog.querySelector('.profileNow');
    function refresh() {
      if (!dialog.open || !el.isConnected) return;
      const a = data('office')?.find((x) => x.id === id);
      el.textContent =
        id === 'ceo'
          ? atPlay(id) || 'Team overview'
          : !a
            ? 'Unknown'
            : state(a) === 'idle'
              ? atPlay(id) || 'Idle'
              : label(a);
      dialog.querySelector('.standings').innerHTML = standings(id);
      dialog.querySelector('.wallet').textContent = Games.coins(id) + ' coins';
      setTimeout(refresh, 1000);
    }
    refresh();
    const target = dialog.querySelector('.usageTotals');
    function runsFor(records, select) {
      if (id !== 'ceo') return select(records?.[id]);
      const sets = Object.values(records || {})
        .map(select)
        .filter(Array.isArray);
      return sets.length ? sets.flat() : null;
    }
    const pc = runsFor(data('visitors')?.activity, (a) => a?.runs);
    function totals(desktop) {
      if (!target.isConnected) return;
      const runs = [...(pc || []), ...(desktop || [])].filter((r) => Number.isFinite(r.tokens));
      target.innerHTML =
        [24, 168]
          .map((hours) => {
            const items = runs.filter((r) => r.start >= now() - hours * 3600);
            const sum = items.reduce((n, r) => n + r.tokens, 0);
            return `<div><span>${hours === 24 ? 'Last 24 hours' : 'Last 7 days'}</span><b>${items.length ? sum.toLocaleString() : '—'}</b></div>`;
          })
          .join('') +
        `<small>${[pc && 'Paperclip', desktop && 'Desktop'].filter(Boolean).join(' + ') || 'No history available'} · Includes cached tokens where reported. Up to 300 runs per source per agent. Subscription pricing unavailable.</small>`;
    }
    totals();
    fetch('/api/timeline')
      .then((r) => r.json())
      .then((r) => totals(runsFor(r.data, (rows) => rows)))
      .catch(() => {});
  }
  function show(id) {
    if (id === 'ceo') return team();
    const a = data('office').find((x) => x.id === id);
    if (!a) return;
    const s = state(a);
    dialog.innerHTML = `<div class="bar"><h2 id="deskName">${h(a.name)}</h2><button autofocus>Close</button></div>
   <div class="profileHero">${Classic.portrait(officeThemes[theme], a)}
    <div><strong>${h(a.role)}</strong><div class="sub">${h(a.room)}</div>
    <b class="profileNow"></b></div></div>
   <div class="profileLinks">${Monitor.chatLink(a)}${ext(paperclipDashboard, 'Example dashboard')}</div>
   <h3>Latest turn</h3>
   ${Monitor.notes(a).length ? '<p class="attention">' + Monitor.alertDetails(a) + '</p>' : ''}
   <p><b>${s === 'working' ? action(a) + '…' : labels[s]}</b> ${source(a) ? ' · ' + source(a) : ''}</p>
   ${
     s === 'unavailable'
       ? '<p>Could not verify this desk. Its current activity is unknown.</p>'
       : s === 'unconfirmed'
         ? '<p>Over two hours since the start without an end event.</p>'
         : !a.start
           ? '<p>No recorded turn.</p>'
           : ''
   }
   ${a.start ? `<p>Started ${date(a.start)} ET<br>${a.end ? (a.state === 'stopped' ? 'Stopped' : 'Finished') + ' ' + date(a.end) + ' ET · ' + Math.max(0, a.end - a.start) + 's' : ''}</p>` : ''}
   <h3>Reported tokens</h3><div class="usageTotals"></div>
   <h3>Rec Room <span class="wallet"></span></h3><div class="standings"></div>
   <small>Simulated matches on this browser</small>
   ${a.client === 'desktop' ? '<p>Open the original Codex Desktop thread for the response.</p>' : ''}
   <small>Snapshot from ${date(cache.office.at)} ET</small>`;
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.showModal();
    profile(id);
  }
  document.querySelector('#page').addEventListener('click', (e) => {
    if (e.target.closest('[data-visits]')) return Visitors.log();
    if (e.target.id === 'switchLayout') {
      map = !map;
      localStorage.setItem('officeLayout', map ? 'map' : 'desks');
      $('#page').innerHTML = draw();
      $('#switchLayout').focus({ preventScroll: true });
      return;
    }
    const b = e.target.closest('[data-desk],[data-owner]');
    if (b) show(b.dataset.desk || b.dataset.owner);
  });
  document.querySelector('#page').addEventListener('keydown', (e) => {
    if (e.target.matches('.walker') && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      show(e.target.dataset.desk);
    }
  });
  document.querySelector('#page').addEventListener('change', (e) => {
    if (e.target.id === 'findDesk') {
      Monitor.track(e.target.value);
      return;
    }
    if (e.target.id !== 'studioTheme') return;
    theme = e.target.value;
    localStorage.setItem('officeTheme', theme);
    $('#page').innerHTML = draw();
    $('#studioTheme').focus({ preventScroll: true });
  });
  return { draw, update, bubble };
})();
