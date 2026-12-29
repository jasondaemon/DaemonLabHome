// Shared movement and seat handling for both pixel themes.
const Floor = (() => {
  function draw(t, rows) {
    return t.draw(
      t,
      rows.map((a) => ({ ...a })),
      mount,
    );
  }
  function mount(rooms, route, paint, tickRoom) {
    const root = document.querySelector('#campus');
    if (!root) return;
    const visit = Visitors.mount(root, rooms);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function setPath(a, path) {
      const distance = [0];
      for (let k = 1; k < path.length; k++)
        distance.push(
          distance[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]),
        );
      Object.assign(a, {
        path,
        distance,
        length: distance.at(-1),
        meet: path === a.homePath ? distance[a.meetIndex] : -1,
      });
    }
    const actors = rooms.flatMap((r, i) =>
      r.people.map((a, j) => {
        const el = root.querySelector(`[data-desk="${CSS.escape(a.id)}"]`);
        const station = root.querySelector(`[data-owner="${CSS.escape(a.id)}"]`);
        const { path, side, target, external, meetIndex } = route(a, r, i, j, rooms);
        const actor = {
          person: a,
          el,
          station,
          homePath: path,
          side,
          target,
          meetIndex,
          d: 0,
          external,
        };
        setPath(actor, path);
        return actor;
      }),
    );
    let last = 0,
      clock = 0;
    function frame(ts) {
      if (!root.isConnected) return;
      requestAnimationFrame(frame);
      if (ts - last < 48) return;
      const dt = Math.min(0.12, (ts - last) / 1000);
      last = ts;
      if (document.hidden) return;
      Monitor.camera(root);
      clock += dt;
      visit(dt, ts, reduced.matches);
      if (tickRoom) tickRoom(actors, clock, reduced.matches, setPath, root);
      Games.update(actors, clock);
      for (const a of actors) {
        const { el, station, path, distance, length, side, target } = a;
        const state = el.dataset.state;
        if (station.dataset.state !== state) station.dataset.state = state;
        const idle = state === 'idle' && !reduced.matches;
        const phase = (clock + ((target * 5.3) % 13)) % 46;
        // Paired desks share an outing window. A busy turn reverses the actual path.
        let goal = 0;
        if (idle) {
          if (a.trip) goal = a.trip.goal;
          else if (a.person.owner) goal = 0;
          else if (a.external) {
            if (phase > 1 + side * 1.7 && phase < 29 + side * 2) goal = length;
          } else {
            const local = phase - side * 1.6;
            if (local > 1 && local < 6) goal = distance[2];
            if (local >= 6 && local < 18) goal = a.meet;
            if (local >= 18 && local < 32) goal = length;
            if (local >= 25 && local < 29) goal = distance.at(-2);
          }
        }
        const before = a.d;
        a.d = reduced.matches
          ? 0
          : a.d + Math.sign(goal - a.d) * Math.min(Math.abs(goal - a.d), dt * (idle ? 69 : 298));
        const meeting =
          a.d === a.meet && actors.some((b) => b !== a && b.target === target && b.d === b.meet);
        const motion =
          a.d === 0 ? 'seated' : a.d === goal ? (meeting ? 'chat' : 'rest') : idle ? 'walk' : 'run';
        if (el.dataset.motion === motion && before === a.d) {
          paint(a, motion, state, 0, 0, ts, reduced.matches);
          continue;
        }
        el.dataset.motion = motion;
        let k = 1;
        while (k < distance.length - 1 && distance[k] < a.d) k++;
        const f = (a.d - distance[k - 1]) / (distance[k] - distance[k - 1] || 1);
        const [x, y] = path[k - 1],
          dx = path[k][0] - x,
          dy = path[k][1] - y;
        const [px, py] = [x + dx * f, y + dy * f];
        el.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
        paint(a, motion, state, dx * (a.d - before), dy * (a.d - before), ts, reduced.matches);
      }
    }
    requestAnimationFrame(frame);
  }
  return { draw };
})();

// Games belong to this display. They never wake a worker or alter a task.
const Games = (() => {
  const key = 'daemonLab.records.v1';
  let scores = {};
  try {
    scores = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  const record = (id, game) => scores[id]?.[game] || [0, 0];
  const coins = (id) => scores[id]?.coins ?? 100;
  function icon(name, size = 22) {
    const sprite = HabArt.iconSprite(name);
    return `<image x="${-size / 2}" y="${-size / 2 - 4}" width="${size}" height="${size}" href="${sprite.canvas.toDataURL()}"/>`;
  }
  function finish(players, game, winner) {
    const bet = Math.min(5, ...players.map((p) => coins(p.person.id)));
    players.forEach((p, i) => {
      const id = p.person.id;
      const result = winner === i ? 0 : 1;
      const row = record(id, game);
      row[result]++;
      (scores[id] ??= {})[game] = row;
      scores[id].coins = coins(id) + (result ? -bet : bet);
      if (result && bet) {
        const to = players[winner].el.transform.baseVal.getItem(0).matrix;
        const from = p.el.transform.baseVal.getItem(0).matrix;
        p.el.insertAdjacentHTML(
          'beforeend',
          `<g class="payout" pointer-events="none">${icon('coin', 13)}
     <animateTransform attributeName="transform" type="translate" values="0 -20;${(to.e - from.e) / 2} -61;${to.e - from.e} -20" dur="0.95s" begin="indefinite"/></g>`,
        );
        const coin = p.el.lastElementChild;
        coin.lastElementChild.beginElement();
        setTimeout(() => coin.remove(), 970);
      }
      p.el.dataset.result = (result ? 'Loss' : 'Win!') + (bet ? (result ? ' −' : ' +') + bet : '');
    });
    try {
      localStorage.setItem(key, JSON.stringify(scores));
    } catch {}
  }
  const moves = ['rock', 'paper', 'scissors'];
  function update(actors, clock) {
    for (const a of actors) {
      const b = actors.find(
        (b) => b !== a && b.target === a.target && b.meet > 0 && b.d === b.meet && !b.trip,
      );
      if (
        !b ||
        a.trip ||
        a.meet <= 0 ||
        a.d !== a.meet ||
        [a, b].some((p) => p.el.dataset.state !== 'idle')
      ) {
        if (a.duel) {
          delete a.duel;
          delete a.hand;
          delete a.el.dataset.duel;
          delete a.el.dataset.result;
          a.el.querySelector('.throw')?.remove();
        }
        continue;
      }
      if (a.side) continue;
      const game = (a.duel ??= {
        start: clock,
        x: Math.floor(Math.random() * 3),
        y: Math.floor(Math.random() * 3),
      });
      b.duel = game;
      if (game.x === game.y && clock - game.start > 3.2) {
        Object.assign(game, {
          start: clock,
          x: Math.floor(Math.random() * 3),
          y: Math.floor(Math.random() * 3),
        });
      }
      const t = clock - game.start;
      if (t >= 2 && !game.scored && game.x !== game.y) {
        game.scored = true;
        finish([a, b], 'rps', (game.x - game.y + 3) % 3 === 1 ? 0 : 1);
      }
      for (const p of [a, b]) {
        const stage = t < 2 ? Math.floor(t * 1.5) : t < 5 ? 3 : 4;
        const el = p.el;
        if (el.dataset.duel === String(stage)) continue;
        el.dataset.duel = stage;
        el.querySelector('.throw')?.remove();
        if (stage === 4) {
          delete p.hand;
          continue;
        }
        p.hand = stage === 3 ? moves[p === a ? game.x : game.y] : 'rock';
        const label =
          stage === 3
            ? game.scored
              ? el.dataset.result
              : 'Tie!'
            : ['Rock', 'Paper', 'Scissors'][stage];
        const sign = icon('hand_' + p.hand, 25);
        el.insertAdjacentHTML(
          'beforeend',
          `<g class="throw" pointer-events="none" transform="translate(${p.side ? -13 : 13} -40)">
     <rect x="-19" y="-18" width="38" height="36" rx="6" fill="#142039" stroke="${label.startsWith('Win') ? '#ffc664' : '#9acabf'}"/>
     ${sign}<text text-anchor="middle" font-size="7" fill="white" y="14">${label}</text></g>`,
        );
      }
    }
  }
  return { record, coins, icon, finish, update };
})();
