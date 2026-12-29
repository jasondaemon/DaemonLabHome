// Temporary characters are projections of observations. They never start work.
const Visitors = (() => {
  const fresh = () => !cache.visitors?.error && now() - cache.visitors?.at < 60;
  const title = (s) => s.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
  const status = (r) =>
    r.state === 'reserved' && now() - r.start >= 180 ? 'unconfirmed' : r.state;
  function log() {
    const d = $('#deskInfo'),
      v = data('visitors'),
      people = data('office') || [];
    const rows = [...(v?.helpers || []), ...(v?.calls || [])].sort(
      (a, b) => (b.end || b.start) - (a.end || a.start),
    );
    const missing = (v?.missing || []).map((id) => people.find((a) => a.id === id)?.name || id);
    d.innerHTML = `<div class="bar"><h2 id="deskName">Visitor log</h2><button autofocus>Close</button></div>
   <p class="sub">Cluster helpers · latest turn per helper within 7 days<br>Publishing · latest 100 OpenAI budget entries within 24 hours</p>
   ${!fresh() ? '<p>Visitor snapshot unavailable or stale.</p>' : ''}
   ${!v?.calls ? '<p>OpenAI feed unavailable.</p>' : ''}
   ${missing.length ? '<p>Missing desks · ' + h(missing.join(', ')) + '</p>' : ''}
   <select aria-label="Visitor type"><option value="">All visitors</option><option value="helper">Codex helpers</option><option value="api">OpenAI calls</option></select>
   <div class="visits"></div><small>Times in ET · Charges are budget estimates. Reservations do not confirm execution. Snapshot ${h(date(cache.visitors?.at))}</small>`;
    const select = d.querySelector('select');
    select.onchange = () => {
      d.querySelector('.visits').innerHTML =
        rows
          .filter((r) => !select.value || select.value === (r.owner ? 'helper' : 'api'))
          .map((r) => {
            const owner = people.find((a) => a.id === r.owner);
            const detail = owner ? owner.room + ' · ' + owner.name : 'Publishing · ' + r.model;
            const measure = r.end
              ? r.end - r.start + 's'
              : r.usd != null
                ? '$' + r.usd.toFixed(6)
                : '';
            return `<div><span><b>${h(title(r.role))}${owner ? ' · ' + h(r.key.slice(0, 4)) : ''}</b><small>${h(detail)}</small></span>
     <span>${h(title(status(r)))} ${h(measure)}<small>${h(date(r.start))}</small></span></div>`;
          })
          .join('') || '<p>No visits recorded in this view.</p>';
    };
    select.onchange();
    d.querySelector('button').onclick = () => d.close();
    d.showModal();
  }
  function mount(root, rooms) {
    const svg = root.querySelector('svg'),
      guests = new Map();
    svg.insertAdjacentHTML(
      'beforeend',
      `<g data-visits="" transform="translate(${root.classList.contains('wide') ? '1252 240' : '304 938'})" shape-rendering="crispEdges">
    <title>Open visitor log</title><rect x="-31" y="-19" width="62" height="28" fill="#182434"/>
    <rect x="-29" y="-17" width="58" height="3" fill="#527078"/>
    <rect x="-30" y="-7" width="60" height="3" fill="#edaf70"/>
    <rect x="-28" y="-4" width="56" height="10" fill="#995735"/>
    <path stroke="#ce8351" stroke-width="2" d="M-25 0h50M-25 4h50"/>
    <rect x="-23" y="-28" width="20" height="14" fill="#0e1927"/>
    <path stroke="#7c9fac" stroke-width="2" d="M-20 -24h14m-14 4h8"/>
    <rect class="bell" x="16" y="-14" width="7" height="6" fill="#ffc563"/>
    <rect x="-29" y="10" width="58" height="13" fill="#101a2b"/>
    <text text-anchor="middle" y="19" fill="#ffdaaa" font-size="8" font-weight="bold">VISITORS</text></g>`,
    );
    const bell = svg.querySelector('.bell');
    function add(r, room, slot) {
      const seat = room.seats[slot];
      const x = seat?.x ?? room.x + (room.door ? 85 : room.x < 300 ? 139 : 53) + slot * 32,
        y = room.y + 155,
        lane = room.x < 300 ? 291 : 317;
      const points = room.door
        ? [
            [1215, room.lane],
            [room.door, room.lane],
            [room.door, y],
            [x, y],
          ]
        : [
            [lane, 916],
            [lane, y],
            [x, y],
          ];
      if (seat.rear) {
        points.pop();
        points.push([seat.via, y], [seat.via, room.y + 53], [x, room.y + 53]);
      }
      points.push([x, seat.y]);
      const lengths = [0];
      for (let i = 1; i < points.length; i++)
        lengths.push(
          lengths.at(-1) +
            Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]),
        );
      const seed = parseInt(r.key.slice(0, 4), 16);
      const el = document.createElementNS(svg.namespaceURI, 'g');
      el.setAttribute('data-visits', '');
      el.innerHTML = `<ellipse rx="8" ry="3" fill="#18203455"/><image/><rect x="-14" y="1" width="28" height="9" rx="3" fill="#182434"/>
    <text text-anchor="middle" y="8" font-size="7" fill="#ffcc87">${r.owner ? 'HELP' : 'API ?'}</text>`;
      if (seat) el.querySelector('image').insertAdjacentHTML('afterend', seat.back);
      svg.append(el);
      guests.set(r.key, {
        record: r,
        el,
        points,
        room,
        slot,
        seat,
        lengths,
        d: 0,
        total: lengths.at(-1),
        appearance: HabArt.appearanceFromSeed(seed, { look: seed % 2 ? 'm' : 'f' }),
        frames: new Map(),
      });
    }
    let check = 0,
      previous;
    return (dt, ts, reduced) => {
      const v = data('visitors');
      if (ts >= check || previous !== v) {
        previous = v;
        check = ts + 1000;
        const calls = fresh() ? v?.calls || [] : [];
        const active = fresh()
          ? [
              ...(v?.helpers || []).filter((r) => r.state === 'working' && now() - r.start < 7200),
              ...calls.filter((r) => status(r) === 'reserved' && now() - r.start >= 15),
            ]
          : [];
        bell.setAttribute('fill', calls.some((r) => now() - r.start < 45) ? '#63ffbf' : '#ffc563');
        for (const [id, g] of guests) g.out = !active.some((r) => r.key === id);
        for (const r of active) {
          if (guests.has(r.key)) {
            guests.get(r.key).record = r;
            continue;
          }
          if (guests.size >= 9) continue;
          const room = rooms.find((b) => b.people.some((a) => a.id === (r.owner || 'ari')));
          if (!room) continue;
          const slot = room.seats.findIndex(
            (_, s) => ![...guests.values()].some((g) => g.room === room && g.slot === s),
          );
          if (slot >= 0) add(r, room, slot);
        }
      }
      for (const [id, g] of guests) {
        const { el, total, lengths, points, frames, out } = g;
        g.d = reduced
          ? out
            ? 0
            : total
          : Math.max(0, Math.min(total, g.d + dt * (out ? -165 : 145)));
        if (out && !g.d) {
          el.remove();
          guests.delete(id);
          continue;
        }
        let i = 1;
        while (i < lengths.length - 1 && g.d > lengths[i]) i++;
        const [x, y] = points[i - 1],
          dx = points[i][0] - x,
          dy = points[i][1] - y;
        const f = (g.d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1),
          sign = out ? -1 : 1;
        const pose = g.d === total ? (g.seat ? 'type' : 'stand') : 'walk';
        const dir =
          pose !== 'walk'
            ? g.seat.rear
              ? 'down'
              : 'up'
            : dx
              ? dx * sign > 0
                ? 'right'
                : 'left'
              : dy * sign > 0
                ? 'down'
                : 'up';
        if (pose === 'walk' || g.pose !== pose)
          el.setAttribute(
            'transform',
            `translate(${Math.round(x + dx * f)} ${Math.round(y + dy * f)})`,
          );
        if (g.pose !== pose) {
          el.querySelector('.seatBack').style.display = pose === 'type' ? '' : 'none';
          const offset = pose === 'type' && g.seat.rear ? -40 : 0;
          for (const tag of el.querySelectorAll(':scope > rect,:scope > text'))
            tag.setAttribute('transform', 'translate(0 ' + offset + ')');
        }
        const seated = pose === 'type' && g.record.owner && !out;
        if (g.record.owner && (g.pose !== pose || g.lastRecord !== g.record || out !== g.wasOut)) {
          Office.bubble(el, seated ? g.record : null, g.seat.offset);
          if (g.seat.rear)
            for (const tag of el.querySelectorAll(':scope > rect,:scope > text'))
              tag.style.display = seated ? 'none' : '';
          g.lastRecord = g.record;
          g.wasOut = out;
        }
        g.pose = pose;
        const frame = reduced
          ? 0
          : Math.floor(ts / HabArt.poseFrameDuration(pose)) % HabArt.poseFrameCount(pose);
        const key = pose + dir + frame;
        if (g.last === key) continue;
        g.last = key;
        if (!frames.has(key)) {
          const s = HabArt.characterSprite({ appearance: g.appearance, pose, dir, frame });
          frames.set(key, {
            href: s.canvas.toDataURL(),
            x: -s.ax,
            y: -s.ay,
            width: s.canvas.width,
            height: s.canvas.height,
          });
        }
        for (const [k, val] of Object.entries(frames.get(key)))
          el.querySelector('image').setAttribute(k, val);
      }
    };
  }
  return { mount, log };
})();
