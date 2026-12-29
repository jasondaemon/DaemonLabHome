// Office instrumentation. All sound is synthesized locally on explicit user input.
const Monitor = (() => {
  const page = document.querySelector('#page'),
    dialog = document.querySelector('#deskInfo');
  let ctx,
    noise,
    previous,
    zoom = 0,
    follow = '',
    screen = false,
    drag,
    lock,
    latest = 0;
  const levels = { activity: 45, fun: 15 },
    cooldown = {};
  for (const k in levels)
    levels[k] = Math.max(
      0,
      Math.min(100, Number(localStorage.getItem('office-' + k) ?? levels[k])),
    );
  const enabled = () => localStorage.getItem('office-audio') === 'yes';
  function unlock() {
    if (!enabled() || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  page.addEventListener('pointerdown', () => {
    if (view === 'office') unlock();
  });
  function play(kind, preview = false) {
    const group = ['pong', 'arcade', 'coffee'].includes(kind) ? 'fun' : 'activity';
    if (
      !enabled() ||
      !ctx ||
      ctx.state !== 'running' ||
      !levels[group] ||
      document.hidden ||
      view !== 'office'
    )
      return;
    const t = ctx.currentTime;
    if (!preview && t < (cooldown[kind] || 0)) return;
    cooldown[kind] = t + ({ pong: 0.38, coffee: 15, arcade: 10 }[kind] || 1.5);
    function tone(hz, end, delay, duration, gain, type = 'sine') {
      const start = t + delay,
        amp = ctx.createGain();
      const src = type === 'steam' ? ctx.createBufferSource() : ctx.createOscillator();
      if (type === 'steam') {
        src.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = hz;
        src.connect(filter).connect(amp);
      } else {
        src.type = type;
        src.frequency.setValueAtTime(hz, start);
        src.frequency.exponentialRampToValueAtTime(end, start + duration);
        src.connect(amp);
      }
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.linearRampToValueAtTime(
        (gain * levels[group]) / 100,
        start + Math.min(0.012, duration / 4),
      );
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      amp.connect(ctx.destination);
      src.start(start);
      src.stop(start + duration + 0.01);
    }
    if (kind === 'pong') {
      const f = 490 + Math.random() * 180;
      tone(f, f * 0.6, 0, 0.085, 0.32);
      tone(1800, 0, 0, 0.03, 0.32, 'steam');
    } else if (kind === 'coffee') {
      tone(1200, 0, 0, 0.97, 0.39, 'steam');
      for (let i = 0; i < 5; i++) tone(280 + i * 30, 540, 0.18 + i * 0.13, 0.11, 0.22);
    } else if (kind === 'arcade') {
      [440, 660, 880].forEach((f, i) => tone(f, f * 1.03, 0.09 * i, 0.14, 0.12, 'triangle'));
    } else if (kind === 'attention') {
      tone(460, 420, 0, 0.26, 0.22);
      tone(460, 420, 0.25, 0.34, 0.19);
    } else if (kind === 'enter' || kind === 'exit') {
      const up = kind === 'enter';
      tone(up ? 440 : 710, up ? 710 : 440, 0, 0.22, 0.18, 'triangle');
    } else {
      const f = kind === 'done' ? 784 : 523;
      tone(f, f, 0, 0.34, 0.16);
      tone(f * 1.5, f * 1.5, 0.09, 0.45, 0.09);
    }
  }
  function open(title, html) {
    dialog.innerHTML = `<div class="bar"><h2 id="deskName">${title}</h2><button autofocus>Close</button></div>${html}`;
    dialog.querySelector('button').onclick = () => dialog.close();
    dialog.showModal();
  }
  function audio() {
    open(
      'Office sounds',
      `<p class="soundSetting"><label><input type="checkbox" ${enabled() ? 'checked' : ''}> Enable sound on this device</label></p>` +
        Object.entries(levels)
          .map(
            ([
              k,
              n,
            ]) => `<div class="soundSetting"><label>${k === 'fun' ? 'Fun · Arcade, ping pong and coffee' : 'Activity · Work, attention and helper arrivals / departures'}<input type="range" min="0" max="100" value="${n}" data-volume="${k}"></label>
    <output>${n}%</output> <button data-preview="${k}">Preview</button></div>`,
          )
          .join('') +
        '<small>Hidden tabs stay quiet. After reloading, click the office to resume sound.</small>',
    );
    dialog.querySelector('input').onchange = (e) => {
      localStorage.setItem('office-audio', e.target.checked ? 'yes' : 'no');
      if (e.target.checked) unlock();
      else ctx?.suspend();
      paintAudio();
    };
    for (const el of dialog.querySelectorAll('[data-volume]'))
      el.oninput = () => {
        levels[el.dataset.volume] = +el.value;
        localStorage.setItem('office-' + el.dataset.volume, el.value);
        el.closest('div').querySelector('output').value = el.value + '%';
      };
    for (const b of dialog.querySelectorAll('[data-preview]'))
      b.onclick = async () => {
        const toggle = dialog.querySelector('input');
        if (!toggle.checked) toggle.click();
        unlock();
        if (ctx) {
          await ctx.resume();
          play(b.dataset.preview === 'fun' ? 'arcade' : 'done', true);
        }
      };
  }
  function paintAudio() {
    const b = $('#soundSettings');
    if (b) b.textContent = enabled() ? '⚙ Sound on' : '⚙ Sound off';
  }
  const flags = {
    approvals: 'Pending approval',
    error: 'Error',
    blocked: 'Blocked',
    review: 'In review',
  };
  const feed = () =>
    !cache.visitors?.error && now() - cache.visitors?.at < 60 ? data('visitors') : null;
  function notes(a) {
    const record = feed()?.activity?.[a.id];
    const f = { ...record?.flags };
    const chatReview = record?.tasks?.review?.includes('chat') && f.review > 0;
    if (chatReview) --f.review;
    const messages = Object.keys(flags)
      .filter((k) => f[k])
      .map((k) => flags[k] + (f[k] > 1 ? ' ×' + f[k] : ''));
    if (chatReview) messages.push('Chat in review');
    if (['stopped', 'unconfirmed', 'unavailable'].includes(a.state)) messages.push(title(a.state));
    return messages;
  }
  const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function issueLink(id) {
    return /^DEMO-[0-9]{1,10}$/.test(id)
      ? ext('https://paperclip.example.org/DEMO/issues/' + id, id)
      : '';
  }
  function chatLink(a) {
    const slug = a.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return ext('https://paperclip.example.org/DEMO/chats/' + slug, 'Chat with ' + a.name);
  }
  function alertDetails(a) {
    const tasks = feed()?.activity?.[a.id]?.tasks || {};
    return notes(a)
      .map((note) => {
        if (note === 'Chat in review') return h(note) + ' · ' + chatLink(a);
        const kind = Object.keys(flags).find((k) => note.startsWith(flags[k]));
        const links = (tasks[kind] || [])
          .map((id) => (id === 'chat' ? (kind === 'review' ? '' : chatLink(a)) : issueLink(id)))
          .filter(Boolean);
        return h(note) + (links.length ? ' · ' + links.join(', ') : '');
      })
      .join('<br>');
  }
  function update(rows) {
    const v = feed(),
      events = new Set();
    let n = 0;
    for (const a of rows) {
      const list = notes(a),
        el = page.querySelector('[data-desk="' + CSS.escape(a.id) + '"]');
      if (!el) continue;
      if (list.length) n++;
      const msg = list.join(' · ');
      el.setAttribute('title', msg || a.name);
      if (msg) el.setAttribute('aria-label', a.name + ' · ' + msg);
      el.querySelector('.attention')?.remove();
      if (msg)
        el.insertAdjacentHTML(
          'beforeend',
          el.matches('.walker')
            ? `<g class="attention" transform="translate(8 -35)"><title>${h(msg)}</title><path fill="#ffbd68" d="M0 0h12v12H5l-4 4v-4H0Z"/><text x="6" y="10" text-anchor="middle" fill="#151820" font-weight="bold" font-size="10">!</text></g>`
            : `<small class="attention">${h(msg)}</small>`,
        );
      if (a.start && a.client !== 'paperclip' && a.state !== 'unavailable')
        events.add((a.end ? 'done' : 'start') + '/' + a.id + '/' + a.start);
      if (msg) events.add('attention/' + a.id + '/' + msg);
    }
    for (const r of v?.helpers || [])
      events.add((r.end ? 'exit' : 'enter') + '/' + r.key + '/' + r.start);
    for (const [id, a] of Object.entries(v?.activity || {})) {
      const run = a.runs[0];
      if (run) events.add((run.finish ? 'done' : 'start') + '/' + id + '/' + run.start);
    }
    if (
      previous &&
      v?.activity &&
      now() - latest < 45 &&
      v.missing?.length === 0 &&
      !cache.office.error
    ) {
      const changed = new Set(
        [...events].filter((e) => !previous.has(e)).map((e) => e.split('/')[0]),
      );
      const kind = ['attention', 'exit', 'enter', 'done', 'start'].find((k) => changed.has(k));
      if (kind) play(kind);
    }
    previous = v?.activity && !v.missing?.length ? events : null;
    latest = now();
    $('#activityLog').textContent =
      'Activity' + (n ? ' · ' + n + ' ⚠' : '') + (v?.activity ? '' : ' · Partial');
    paintAudio();
  }
  async function activity() {
    open('Office activity', '<div class="activityBody">Reading session history…</div>');
    const body = dialog.querySelector('.activityBody'),
      people = data('office'),
      pc = feed()?.activity;
    let desktop;
    try {
      desktop = (await (await fetch('/api/timeline')).json()).data;
    } catch {}
    if (!body.isConnected) return;
    body.innerHTML = `<div class="activityControls"><select aria-label="Time window"><option value="24">Last 24 hours</option><option value="168">Last 7 days</option></select>
    <select aria-label="Group by"><option value="name">By agent</option><option value="room">By project</option></select>
    <select aria-label="Filter activity"></select></div><div class="activityRows"></div>`;
    const [period, by, filter] = body.querySelectorAll('select');
    function draw() {
      const cutoff = now() - Number(period.value) * 3600;
      const selected = people.filter((a) => !filter.value || a[by.value] === filter.value);
      const totals = new Map(),
        runs = [],
        alerts = [];
      for (const a of selected) {
        const group = a[by.value],
          items = [...(pc?.[a.id]?.runs || []), ...(desktop?.[a.id] || [])];
        if (notes(a).length) alerts.push(h(a.name) + ' · ' + alertDetails(a));
        for (const r of items)
          if (r.start >= cutoff) {
            runs.push({ ...r, name: a.name });
            if (r.tokens != null) totals.set(group, (totals.get(group) || 0) + r.tokens);
          }
      }
      const fmt = (n) => n.toLocaleString('en-US'),
        sum = [...totals.values()].reduce((x, y) => x + y, 0);
      const incomplete = selected.some(
        (a) => !pc?.[a.id] || (a.id !== 'kiosk' && !desktop?.[a.id]),
      );
      body.querySelector('.activityRows').innerHTML = `
    ${incomplete ? '<p>Some sources are unavailable.</p>' : ''}
    ${alerts.length ? '<p class="attention">' + alerts.join('<br>') + '</p>' : ''}
    <h3>${fmt(sum)} reported tokens · ${runs.length} runs</h3>
    <div class="tokenRows">${[...totals]
      .sort((a, b) => b[1] - a[1])
      .map(
        ([key, n]) =>
          `<div><span>${h(key)}</span><progress value="${n}" max="${sum || 1}"></progress>${fmt(n)}</div>`,
      )
      .join('')}</div>
    <small>Includes cached input. Desktop figures are estimates. Up to 300 runs per source per desk. TV PC covers Paperclip only. Times in ET.</small>
    <h3>Timeline</h3>${
      runs
        .sort((a, b) => b.start - a.start)
        .map(
          (r) =>
            `<div class="eventRow"><span><b>${h(r.name)}</b> · ${h(r.source)} ${issueLink(r.issue)}<small>${date(r.start)} ${r.finish ? ' · ' + (r.finish - r.start) + 's' : ''}</small></span><span>${h(title(r.state))}<small>${r.tokens == null ? '—' : fmt(r.tokens) + ' tokens'}</small></span></div>`,
        )
        .join('') || '<p>No recorded turns.</p>'
    }`;
    }
    by.onchange = () => {
      filter.innerHTML =
        '<option value="">All</option>' +
        [...new Set(people.map((a) => a[by.value]))]
          .map((a) => `<option>${h(a)}</option>`)
          .join('');
      draw();
    };
    period.onchange = filter.onchange = draw;
    by.onchange();
  }
  function controls(map) {
    return `<div class="monitorTools"><button id="activityLog">Activity</button>
   <button id="soundSettings" title="Sound settings">⚙ Sound</button>
   ${
     map
       ? `<button data-zoom="-1" aria-label="Zoom out">−</button><button data-zoom="0">Fit</button><button data-zoom="1" aria-label="Zoom in">+</button>
    <button id="fullOffice">${screen ? 'Exit full screen' : '⛶ Full screen'}</button>`
       : ''
   }</div>`;
  }
  function resize() {
    const root = $('#campus'),
      svg = $('#campus>svg');
    if (!svg) return;
    if (!screen && !zoom && !root.dataset.fit) {
      svg.style.cssText = '';
      return;
    }
    const v = svg.viewBox.baseVal;
    const width = Math.min(
      root.clientWidth,
      ((screen ? root.clientHeight : innerHeight * 0.7) * v.width) / v.height,
    );
    svg.style.cssText =
      'min-width:0;max-width:none;width:' +
      Math.floor(width * Math.pow(1.35, zoom)) +
      'px;flex:none';
  }
  function cancelFollow() {
    follow = '';
    if ($('#findDesk')) $('#findDesk').value = '';
  }
  function camera(root) {
    if (!follow) return;
    const el = root.querySelector('[data-desk="' + CSS.escape(follow) + '"]');
    if (!el) return;
    const p = el.getBoundingClientRect(),
      r = root.getBoundingClientRect();
    root.scrollLeft += p.left + p.width / 2 - r.left - r.width / 2;
    root.scrollTop += p.top + p.height / 2 - r.top - r.height / 2;
  }
  async function full(on) {
    screen = on;
    document.documentElement.classList.toggle('wall', on);
    if ($('#fullOffice')) $('#fullOffice').textContent = on ? 'Exit full screen' : '⛶ Full screen';
    if (on) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        if ($('#fullOffice')) {
          $('#fullOffice').textContent = 'Exit focus mode';
          $('#fullOffice').title =
            'Browser declined full screen. Use the browser’s View menu to hide its controls.';
        }
      }
      try {
        if (screen) lock = await navigator.wakeLock?.request('screen');
      } catch {}
    } else {
      lock?.release().catch(() => {});
      lock = null;
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    }
    resize();
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && screen) full(false);
  });
  document.addEventListener('visibilitychange', async () => {
    previous = null;
    if (screen && !document.hidden && navigator.wakeLock && (!lock || lock.released)) {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {}
    }
  });
  window.addEventListener('hashchange', () => {
    if (screen) full(false);
    cancelFollow();
    previous = null;
  });
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', (e) => {
    if (screen && e.key === 'Escape' && !document.querySelector('dialog[open]')) full(false);
  });
  page.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || view !== 'office') return;
    if (b.id === 'activityLog') activity();
    if (b.id === 'soundSettings') audio();
    if (b.id === 'fullOffice') full(!screen);
    if (b.id === 'switchLayout') {
      cancelFollow();
      if (screen) full(false);
    }
    if (b.dataset.zoom) {
      const root = $('#campus'),
        svg = $('#campus>svg');
      const x = (root.scrollLeft + root.clientWidth / 2) / svg.clientWidth,
        y = (root.scrollTop + root.clientHeight / 2) / svg.clientHeight;
      if (!+b.dataset.zoom) {
        zoom = 0;
        root.dataset.fit = '1';
        cancelFollow();
      } else zoom = Math.max(0, Math.min(7, zoom + Number(b.dataset.zoom)));
      resize();
      root.scrollLeft = x * svg.clientWidth - root.clientWidth / 2;
      root.scrollTop = y * svg.clientHeight - root.clientHeight / 2;
    }
  });
  page.addEventListener('pointerdown', (e) => {
    const root = e.target.closest('#campus');
    if (!root || e.button || e.pointerType === 'touch') return;
    drag = { root, x: e.clientX, y: e.clientY, left: root.scrollLeft, top: root.scrollTop };
  });
  page.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { root, x, y, left, top } = drag;
    if (!drag.moved && Math.hypot(x - e.clientX, y - e.clientY) < 5) return;
    drag.moved = true;
    cancelFollow();
    root.setPointerCapture(e.pointerId);
    root.scrollLeft = left + x - e.clientX;
    root.scrollTop = top + y - e.clientY;
  });
  for (const event of ['pointerup', 'pointercancel', 'blur'])
    window.addEventListener(event, () => (drag = null));
  for (const event of ['wheel', 'touchmove'])
    page.addEventListener(
      event,
      (e) => {
        if (e.target.closest('#campus')) cancelFollow();
      },
      { passive: true },
    );
  function track(id) {
    follow = id;
    if (id) {
      zoom = Math.max(zoom, 2);
      resize();
      camera($('#campus'));
    }
  }
  function mount() {
    if ($('#findDesk')) $('#findDesk').value = follow;
    resize();
  }
  return { controls, update, play, mount, camera, track, notes, alertDetails, chatLink };
})();
