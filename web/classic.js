// Habblaud's MIT art module is isolated from the portal status and movement logic.
const Classic = (() => {
  const landscape = matchMedia('(orientation: landscape)');
  const order = [
    'Information Technology',
    'Arcade',
    'Static Websites',
    'Publishing',
    'Collections',
    'Workshop',
    'Studio',
    null,
  ];
  // Palette, flooring, rug, project furniture, wall pattern
  const decor = [
    [8, 'carpet', '#536f8c', 'servers', 'tiles'],
    [3, 'carpet', '#754680', 'arcade', 'plain'],
    [7, 'marble', '#d0a1bc', 'whiteboard', 'stripes'],
    [4, 'wood', '#8a4149', 'printer', 'wood_panel'],
    [0, 'marble', '#9aaaba', 'bookshelf', 'plain'],
    [2, 'carpet', '#729054', 'blocks', 'brick'],
    [9, 'wood', '#478281', 'music', 'wood_panel'],
    [5, 'wood', '#478881', 'recreation', 'tiles'],
  ];
  const cast = {
    infra: [52, 'f'],
    leo: [12, 'm'],
    sam: [42, 'f'],
    kiosk: [87, 'm'],
    rae: [33, 'm'],
    kai: [78, 'f'],
    alex: [62, 'm'],
    jo: [10, 'm'],
    max: [95, 'f'],
    ari: [57, 'f'],
    sky: [24, 'm'],
    ash: [17, 'f'],
  };
  // Furniture anchors are at the bottom of the footprint. Seated feet are
  // three pixels higher. Use the same anchors for drawing, paths and poses.
  const seatInset = 3,
    sofa = { x: 214, y: 96, inset: 8 },
    chairY = 132;
  const sprites = new WeakMap();
  function url(c) {
    if (!sprites.has(c)) sprites.set(c, c.toDataURL());
    return sprites.get(c);
  }
  let loading = false;
  function loadingMessage() {
    if (!loading) {
      loading = true;
      const script = document.createElement('script');
      script.src = '/hab-art.js';
      script.onload = () => {
        if (document.querySelector('#classicLoading')) render();
      };
      script.onerror = () => {
        loading = false;
        const el = document.querySelector('#classicLoading');
        if (el) el.textContent = 'Artwork unavailable. Refresh or select another theme.';
      };
      document.head.append(script);
    }
    return '<div id="classicLoading">Loading office artwork…</div>';
  }
  function portrait(t, a) {
    const [seed, look] = t.cast[a.id] || [Aseed(a.id), 'm'];
    const s = HabArt.characterSprite({
      appearance: HabArt.appearanceFromSeed(seed, { look }),
      pose: 'stand',
      dir: 'down',
      frame: 0,
    });
    return `<img alt="" width="72" height="102" src="${url(s.canvas)}">`;
  }
  function draw(t, rows, mount) {
    const lab = t.art;
    const A = HabArt,
      canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    const slots = [...order, ...new Set(rows.map((a) => a.room).filter((n) => !order.includes(n)))];
    const wide = landscape.matches && slots.length === 8,
      width = wide ? 1296 : 608;
    const height = wide ? 480 : Math.ceil((slots.length + 2) / 2) * 192 + 16;
    const header = lab ? 74 : 0;
    canvas.width = width;
    canvas.height = height + header;
    ctx.imageSmoothingEnabled = false;
    const box = (x, y, w, d, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, d);
    };
    function sprite(s, x, y) {
      ctx.drawImage(s.canvas, x - s.ax, y - s.ay);
      const result = {};
      for (const [key, r] of Object.entries(s.rects || {}))
        result[key] = { ...r, x: r.x + x - s.ax, y: r.y + y - s.ay };
      return result;
    }
    function frontImage(s, x, y) {
      return `<image class="seatBack" pointer-events="none" x="${x - s.ax}" y="${y - s.ay}" width="${s.canvas.width}" height="${s.canvas.height}" href="${url(s.canvas)}"/>`;
    }
    let foreground = '';
    function prop(kind, x, y, v, seed = 0) {
      const f = A.furnitureSprites(kind, v, 0, { seed });
      const r = sprite(f.base, x, y);
      if (f.front && kind === 'sofa') {
        const m = ctx.getTransform();
        foreground += frontImage(f.front, m.e + x, m.f + y - header);
      } else if (f.front) sprite(f.front, x, y);
      if (r.face && kind === 'clock') A.drawClock(ctx, r.face, new Date());
      if (r.board)
        A.drawBoard(
          ctx,
          r.board,
          [{ status: 'completed' }, { status: 'in_progress' }, { status: 'pending' }],
          0,
        );
      if (r.screen) A.drawScreen(ctx, r.screen, kind === 'arcade' ? 'game' : 'off', 0, seed);
      return r;
    }
    if (wide) {
      if (lab) {
        const source = document.createElement('canvas');
        source.width = 608;
        source.height = 554;
        lab.landscape(source.getContext('2d'), 480);
        box(0, 0, width, 554, '#101723');
        // Mirror the western ridge to extend the skyline without stretching the sun.
        ctx.drawImage(source, 0, 0, 608, 74, width - 608, 0, 608, 74);
        ctx.save();
        ctx.translate(width - 608, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(source, 0, 0, 344, 74, 0, 0, 344, 74);
        ctx.restore();
        ctx.drawImage(source, 0, 0, 344, 74, 0, 0, 344, 74);
        ctx.translate(0, header);
        ctx.drawImage(source, 344, 354, 256, 192, 1032, 280, 256, 192);
      } else A.drawFloor(ctx, 'grass', 0, 0, width, height, { seed: 15 });
      A.drawFloor(ctx, 'concrete', 0, 200, width, 80, { seed: 2 });
      if (lab) box(0, 200, width, 80, '#101e33da');
      for (let x = 0; x < width; x += 32) {
        box(x, 200, 1, 80, lab ? '#16202d' : '#abc0d1');
        for (const y of [204, 274]) box(x + 4, y, 23, 2, lab ? '#ffb476' : '#f2f8ff');
      }
      box(0, 238, width, 4, lab ? '#142131' : '#a0b2c4');
      box(0, 239, width, 1, lab ? '#46657a' : '#e3edf9');
    } else if (lab) {
      lab.landscape(ctx, height);
      ctx.translate(0, header);
    } else {
      A.drawFloor(ctx, 'grass', 0, 0, 608, height, { seed: 15 });
      A.drawFloor(ctx, 'concrete', 264, 0, 80, height, { seed: 2 });
      box(299, 0, 10, height, '#99a6bb');
      box(300, 0, 8, height, '#b2bfd1');
    }
    const screens = [];
    let signs = '',
      stations = '',
      actors = '';
    const rooms = slots.map((name, i) => {
      const x = wide ? 8 + 256 * (Math.floor(i / 2) + (i % 2 ? 0 : 1)) : i % 2 ? 344 : 8,
        y = wide ? (i % 2 ? 280 : 8) : 8 + 192 * (Math.floor(i / 2) + (i % 2 ? 0 : 1));
      const [palette, floor, rug, feature, pattern] = t.decor[i] || decor[0];
      const project = [
        'example-platform',
        'Arcade',
        null,
        'publishing',
        null,
        'workshop',
        'studio',
      ][i];
      const custom = project && A.configuredRoomTheme('/example/rooms/' + project);
      const style = custom || A.roomTheme(palette);
      const seats = [],
        people = rows.filter((a) => a.room === name);
      const right = i % 2 === 0,
        bank = right ? 171 : 85,
        other = i === 6 ? 63 : right ? 54 : 202;
      ctx.save();
      ctx.translate(x, y);
      if (lab) lab.surface(ctx, i, bank, other);
      else {
        box(0, 0, 256, 192, '#494957');
        const tiles = {
          0: ['#a4b1bf', '#93a4b6'],
          1: ['#3d3652', '#514866'],
          5: ['#b2ac96', '#928d7b'],
        }[i];
        A.drawFloor(ctx, tiles ? 'tile_check' : floor, 8, 40, 240, 146, {
          seed: i,
          tint: tiles?.[0] || style.carpet,
          tint2: tiles?.[1] || style.carpet2,
        });
        A.drawWallFace(ctx, 8, 8, 240, { ...style.wall, pattern });
        box(8, 1, 240, 6, style.wall.trim);
        box(8, 39, 240, 2, style.wall.trim);
        const door = right ? 248 : 0;
        A.drawFloor(ctx, 'concrete', door, 141, 8, 30, { seed: 1 });
        box(door, 141, 8, 30, rug + '88');
        // Complete the entire floor pass before placing any furniture.
        if (name) {
          A.drawRug(ctx, bank - 56, 63, 112, 78, rug, i);
          if (feature === 'music' || feature === 'blocks') {
            A.drawRug(ctx, other - 38, 63, 77, 74, feature === 'music' ? '#786d77' : '#ac997a', i);
          }
        } else {
          A.drawRug(ctx, 180, 45, 64, 68, '#76557d', i);
          A.drawRug(ctx, 29, 94, 94, 47, rug, i);
        }
      }
      prop('clock', 83, 39);
      if (i === 0) {
        prop('poster', 210, 34, 'tron');
        prop('whiteboard', 55, 38);
      } else if (i === 3) {
        prop('poster', 205, 39, 'front-page');
        prop('whiteboard', wide ? 54 : 34, 39, 'assignment');
      } else if (!custom && i !== 7) prop('shelf_wall', 221, 40);
      if (i === 4) prop('poster', 58, 39, 'cat');
      if (i === 6 || i === 5 || i === 1) {
        const posters =
          i === 6
            ? ['electric-guitar', 'bass-guitar', 'acoustic-panel']
            : i === 5
              ? ['block-map', 'block-tools']
              : ['arcade-flyer', 'arcade-flyer'];
        posters.forEach((v, j) => prop('poster', (i === 6 ? 33 : wide ? 39 : 23) + 20 * j, 39, v));
      }
      if (lab) signs += lab.plaque(ctx, x, y, name, i);
      else {
        box(95, 11, name ? 105 : 80, 24, '#363547');
        box(96, 12, name ? 103 : 78, 22, '#fcf0da');
        box(97, 13, name ? 101 : 76, 2, rug);
        signs += `<text x="${x + (name ? 147 : 135)}" y="${y + 26}" font-size="${name?.length > 18 ? 7.5 : 9}" text-anchor="middle" font-weight="750" fill="#24273a">${h(name || 'Rec Room')}</text>`;
      }
      // Cache tiny pixel frames once. The shared animation loop only swaps changed frames.
      function screen(r, mode, seed, activity) {
        const c = document.createElement('canvas');
        c.width = r.w;
        c.height = r.h;
        const target = c.getContext('2d'),
          rack = mode === 'rack';
        function frames(kind, n) {
          return Array.from({ length: n }, (_, k) => {
            target.clearRect(0, 0, r.w, r.h);
            if (rack) A.drawRackLights(target, 0, 0, seed === 0, k * (seed ? 325 : 165), seed * 31);
            else A.drawScreen(target, { x: 0, y: 0, w: r.w, h: r.h }, kind, k * 140, seed);
            return c.toDataURL();
          });
        }
        const idle = frames(mode, rack ? 11 : mode === 'show' ? 1 : seed === 2 ? 60 : 8);
        const id = 'panel' + screens.length;
        screens.push({
          id,
          activity,
          idle,
          active: activity ? frames(activity === 'tv' ? 'show' : 'game', 40) : null,
          ms: rack ? (seed ? 325 : 165) : 140,
        });
        signs += `<image class="${id}" x="${x + r.x}" y="${y + r.y}" width="${r.w}" height="${r.h}" href="${idle[0]}"/>`;
      }
      function cabinet(cx, cy, j, playable = false) {
        const r = prop('arcade', cx, cy, ['orbit', 'circuit', 'drift'][j], j);
        screen(r.screen, 'attract', j, playable ? 'arcade' : null);
      }
      if (!name) {
        prop('poster', wide ? 46 : 26, 39, 'coffee');
        ['fridge', 'coffee_machine', 'counter_sink', 'counter', 'microwave'].forEach((k, j) =>
          prop(k, (wide ? 38 : 28) + j * 16, 64),
        );
        for (const [j, cx] of [114, 132, 150].entries()) {
          cabinet(cx, 75, j, j === 1);
        }
        screen(prop('tv', 222, 39).tv, 'show', 0, 'tv');
        prop('coffee_table', sofa.x, 60);
        prop('sofa', sofa.x, sofa.y, 'up');
        prop('floor_lamp', 184, 65);
        prop('pingpong_table', 76, 133);
        for (const cx of [152, 212]) {
          prop('cafe_table', cx, 133);
          for (const dx of [-17, 17]) prop('stool', cx + dx, 133);
        }
        signs += `<g class="pongScore" transform="translate(${x + 76} ${y + 141})" pointer-events="none"></g>`;
        prop('plant_small', 234, 105, 'fern');
        signs +=
          '<circle class="rally" style="display:none" r="2.3" fill="#fff8c5" stroke="#542b1e" stroke-width=".6"/>';
      } else {
        if (feature === 'servers') {
          prop('vending_machine', 19, 66, 'mountain-dew');
          for (let j = 0; j < 3; j++)
            screen(prop('network_rack', 36 + j * 16, 66, j ? 'server' : 'switch').face, 'rack', j);
          prop('bookshelf', 229, 63);
        } else if (feature === 'music') {
          prop('studio_keys', 221, 61);
          prop('studio_mic', 17, 48);
          prop('floor_lamp', 23, 86);
          prop('studio_rack', 23, 115);
          prop('plant_tall', 23, 151, 'bonsai');
        } else if (feature === 'blocks') {
          prop('block_bench', 43, 62);
          prop('block_planter', 227, 61);
          prop('block_kiln', 236, 133);
        } else if (feature === 'arcade') {
          cabinet(205, 61, 0);
          cabinet(223, 61, 1);
          cabinet(wide ? 158 : 19, 118, 2);
        } else if (i === 3) {
          prop('bookshelf', 222, 65);
          prop('printer', wide ? 152 : 23, 67);
        } else {
          prop(feature, 34, feature === 'whiteboard' ? 39 : 59);
          prop('binder_shelf', 224, 60);
        }
        if (i === 0 || i === 4 || i === 1) {
          prop('meeting_table', other, 114);
          for (const dx of [-16, 16]) for (const dy of [77, 129]) prop('stool', other + dx, dy);
        } else if (i === 2 || i === 3) {
          for (const dy of [84, 122]) {
            prop('cafe_table', other, dy, i === 3 ? 'proofs' : undefined);
            for (const dx of [-17, 17]) prop('stool', other + dx, dy);
          }
        } else {
          prop('beanbag', other, 70, 'green');
          prop('coffee_table', other, 100, i === 5 ? 'block-model' : 'proofs');
          prop('armchair', other - 24, 100, 'right');
          prop('armchair', other + 24, 100, 'left');
          prop('beanbag', other, 132, 'green');
          prop('beanbag', other + 16, 132, 'yellow');
        }
        if (i !== 6 && i !== 0) prop('floor_lamp', other - 37, 93);
        if (i === 0) {
          prop('filing_cabinet', 24, 123);
          prop('filing_cabinet', 24, 183);
        }
        prop('trash_bin', i === 5 ? 158 : i === 6 ? 89 : other + 33, i === 6 ? 115 : 133);
        const rear = [];
        for (let j = 0; j < 3; j++) {
          const cx = bank + (j - 1) * 32;
          const a =
            people.length === 2
              ? people[j / 2]
              : people.length === 1
                ? j === 1
                  ? people[0]
                  : null
                : people[j];
          prop('office_chair_front', cx, 85, style.chairVariant);
          prop('desk_back', cx, 99, style.deskVariant, j + i);
          if (lab && i !== 6) lab.bench(ctx, i, cx, false);
          else prop('desk', cx, 114, style.deskVariant, j + i);
          rear.push({
            x: x + cx,
            y: y + 82,
            rear: true,
            offset: (j - 1) * 23,
            via: x + bank + (right ? 60 : -60),
          });
          prop('office_chair', cx, chairY, style.chairVariant);
          if (!a) {
            seats.push({
              offset: (j - 1) * 23,
              x: x + cx,
              y: y + chairY - seatInset,
              back: frontImage(
                A.furnitureSprites('office_chair', style.chairVariant).front,
                0,
                seatInset,
              ),
            });
            continue;
          }
          const [seed, look] = t.cast[a.id] || [Aseed(a.id), 'm'];
          a.appearance = A.appearanceFromSeed(seed, { look });
          a.seat = [x + cx, y + chairY - seatInset];
          const back = frontImage(
            A.furnitureSprites('office_chair', style.chairVariant).front,
            0,
            seatInset,
          );
          a.offset = people.length === 3 ? (j - 1) * 13 : people.length === 2 ? (j - 1) * 3 : 0;
          const id = h(a.id),
            w = Math.max(29, a.name.length * 4.3 + 11);
          const modern = lab && i !== 6;
          const lamp = modern
            ? `<rect x="-10" y="91" width="20" height="10" fill="#142b39"/><path stroke="#73ffbc" d="M-8 93h9m-7 2h12m-12 2h6"/>`
            : '<rect x="-7" y="91" width="14" height="9" fill="#153949"/><path stroke="#7dffd2" d="M-6 93h9m-7 2h10m-10 2h5"/>';
          stations += `<g data-owner="${id}" class="stationArt" transform="translate(${x + cx} ${y + (modern ? -10 : 0)})"><rect x="-16" y="79" width="32" height="55" fill="transparent"/><g class="consoleLight">${lamp}</g></g>`;
          actors += `<g data-desk="${id}" class="walker" data-offset="${(j - 1) * 23}" role="button" tabindex="0" transform="translate(${a.seat.join(' ')})"><ellipse rx="8" ry="3" fill="#15102c44"/><image class="bodyArt"/>${back}<g class="greeting"><rect x="6" y="-34" width="17" height="9" rx="4" fill="#fff6da"/><text x="9" y="-29" font-size="8" fill="#272535">...</text></g><g class="nameTag"><rect x="${-w / 2}" y="1" width="${w}" height="10" fill="#232332ee" rx="5"/><circle cx="${5 - w / 2}" cy="6" r="2"/><text x="3" y="8.5" text-anchor="middle" font-size="7.5" font-weight="650" fill="white">${h(a.name)}</text></g></g>`;
        }
        seats.push(...rear);
      }
      if (i !== 0 && i !== 6)
        prop('plant_tall', wide && !right ? 47 : 23, 184, i % 2 ? 'palm' : 'ficus');
      prop('plant_small', i === 0 ? 82 : 45, 184, 'flower');
      prop('beanbag', 185, 184, 'blue');
      prop('beanbag', 205, 184, 'red');
      prop('plant_tall', 231, 184, 'monstera');
      ctx.restore();
      if (right && !wide) prop('water_cooler', 273, y + 83);
      for (const seat of seats.filter((s) => s.rear)) {
        // Occlude the seated figure below the desktop edge.
        const patch = document.createElement('canvas');
        patch.width = 30;
        patch.height = 12;
        patch
          .getContext('2d')
          .drawImage(canvas, seat.x - 15, seat.y + header - 5, 30, 12, 0, 0, 30, 12);
        seat.back = frontImage({ canvas: patch, ax: 15, ay: 5 }, 0, 0);
      }
      return { x, y, people, seats };
    });
    const suite = Executive.draw(ctx, prop, screens, lab);
    rooms.push(suite.room);
    signs += suite.layers;
    stations += suite.station;
    actors += suite.actor;
    if (wide)
      for (const [i, r] of rooms.entries()) {
        const top = r.y === 8,
          c = lab ? lab.colors[i] || '#9ad395' : '#d9e8ee';
        const dx = top ? 136 : 17;
        r.door = r.x + dx;
        r.lane = top ? 222 : 258;
        box(r.x + (top ? 248 : 0), r.y + 139, 8, 35, lab ? '#192433' : '#494957');
        const y = r.y + (top ? 185 : 0),
          depth = top ? 7 : 42;
        box(r.door - 12, y, 24, depth, '#243647');
        box(r.door - 10, y, 20, depth, lab ? '#435264' : '#b2becd');
        for (const offset of [-12, 10]) box(r.door + offset, y, 2, depth, c);
        for (const offset of [-8, -2, 4]) box(r.door + offset, top ? 194 : 282, 4, 2, c);
      }
    queueMicrotask(() => mount(rooms, classicPath, paint, recreation(rooms[7], screens, rooms)));
    const brand = lab
      ? `<g transform="translate(${width / 2 - 73} -56)">
   <rect width="146" height="34" rx="4" fill="#101927ee" stroke="#faad7266"/>
   <circle cx="27" cy="11" r="5" fill="#ffb568"/>
   <path d="M6 25 17 8l11 17M14 25l10-13 10 13" stroke="#ffab64" fill="#18212d" stroke-width="2.2"/>
   <text x="41" y="23" font-weight="750" font-size="18" letter-spacing="-.6" fill="#fff1df">Daemon<tspan fill="#ffac69">Lab</tspan></text>
   </g>`
      : '';
    return `<div id="campus" class="classic ${wide ? 'wide' : ''} ${lab ? 'lab' : ''}"><svg viewBox="0 ${-header} ${width} ${height + header}" aria-label="Daemon Lab offices"><image y="${-header}" width="${width}" height="${height + header}" href="${canvas.toDataURL()}"/>${brand}${lab ? lab.ambience(height, wide) : ''}${signs}${stations}${actors}${foreground}</svg></div>`;
  }
  function Aseed(id) {
    return Array.from(id).reduce((v, c) => (v * 31 + c.charCodeAt(0)) | 0, 0) >>> 0;
  }
  // Each round books at most one visitor per station. Paths stay fixed until
  // the visitor gets back to their own chair, including on an interrupted turn.
  function recreation(room, screens, rooms) {
    const stops = [
      ['pingLeft', [[44, 122]]],
      ['pingRight', [[108, 122]]],
      [
        'coffee',
        [
          [18, 97],
          [44, 97],
          [44, 79],
        ],
      ],
      [
        'arcade',
        [
          [149, 96],
          [132, 96],
          [132, 89],
        ],
      ],
      [
        'tv',
        [
          [171, 74],
          [sofa.x, 74],
          [sofa.x, sofa.y - sofa.inset],
        ],
      ],
    ];
    const fridge = room.door ? 38 : 28;
    stops[2][1] = [
      [fridge + 16, 96],
      [fridge + 16, 78],
    ];
    const thoughts = [
      'Mmm… leftover kung pao.',
      'Ramen again…',
      'Who peeled my grapes?',
      'This soup has a fork in it.',
      'My burrito has a cold core.',
      'That was my emergency pie.',
      'Is this a family heirloom?',
      'The rice is still compiling.',
      'I packed a single olive.',
      'Freezer burn. Very vintage.',
      'The label says Thursday.',
      'Tacos count as a folder.',
      'My salad has crouton Wi-Fi.',
      'Plot twist… cake!',
      'That egg looked at me.',
      'Finally, a quiet bag of chips.',
    ];
    let round = -1,
      match;
    function lunch(trip, a, setPath, clock) {
      if (!trip.started || trip.returning) return;
      const point = trip.step === 0 ? trip.fridge : trip.step === 1 ? trip.microwave : a.length;
      trip.goal = point;
      if (a.d !== point) return trip.step ? 'carrying' : '';
      trip.arrived ??= clock;
      const elapsed = clock - trip.arrived;
      if (trip.step < 2 && elapsed > (trip.step ? 2.6 : 1.4)) {
        trip.step++;
        trip.arrived = null;
        return 'carrying';
      } else if (trip.step === 2) {
        // Return directly through the dining aisle, without revisiting appliances.
        if (!trip.seated) {
          trip.seated = true;
          setPath(a, trip.direct);
          a.d = trip.goal = a.length;
        }
        return elapsed % 10 < 4 ? 'eating' : 'dining';
      } else return trip.step ? 'heating' : 'fridge';
    }
    return (actors, clock, reduced, setPath, root) => {
      const cycle = Math.floor(clock / 56),
        phase = clock % 56;
      if (round !== cycle && !reduced) {
        round = cycle;
        match = null;
        root.querySelector('.pongScore').replaceChildren();
        const available = actors.filter(
          (a) => !a.person.owner && !a.trip && a.el.dataset.state === 'idle',
        );
        const start = (cycle * 5 + 6) % Math.max(available.length, 1);
        const visitors = available.slice(start).concat(available.slice(0, start));
        // Join a game every fourth round when a partner is free.
        const owner = actors.find((a) => a.person.owner);
        if (cycle % 4 === 2 && visitors.length && owner && !owner.trip) visitors.unshift(owner);
        const meals = [0, 1].map((j) => {
          const seat = [152, 212][j] + ((cycle + j) % 2 ? 17 : -17);
          return [
            'lunch',
            [
              [fridge, 96],
              [fridge, 78],
              [fridge, 96],
              [fridge + 64, 96],
              [fridge + 64, 78],
              [fridge + 64, 96],
              [122, 96],
              [122, 155],
              [seat, 155],
              [seat, 130],
            ],
          ];
        });
        const solo = [
          meals[0],
          stops[2 + (cycle % 3)],
          meals[1],
          stops[2 + ((cycle + 1) % 3)],
          stops[2 + ((cycle + 2) % 3)],
        ];
        const choices =
          visitors.length < 2 || (visitors.length <= 3 && cycle % 2)
            ? solo
            : [...stops.slice(0, 2), ...solo];
        visitors.slice(0, choices.length).forEach((a, k) => {
          const [activity, points] = choices[k];
          const [sx, sy] = a.person.seat,
            lane = sx < 300 ? 320 : 288;
          const y = room.y + 155;
          const aisle = sy + (a.person.owner ? 22 : 26);
          const home = rooms.find((r) => r.people.includes(a.person));
          const hall = room.door
            ? [
                [home.door, aisle],
                [home.door, home.lane],
                [room.door, home.lane],
                ...(home.lane === room.lane ? [] : [[room.door, room.lane]]),
                [room.door, y],
              ]
            : [
                [lane, aisle],
                [lane, y],
              ];
          const path = [
            a.person.seat,
            [sx, aisle],
            ...hall,
            [room.x + points[0][0], y],
            ...points.map(([x, y]) => [room.x + x, room.y + y]),
          ];
          a.trip = { activity, path, depart: k * 1.2, leave: 33 + k * 0.9 };
          if (activity === 'lunch') {
            const seat = points.at(-1)[0];
            Object.assign(a.trip, {
              step: 0,
              seat,
              depart: seat < 180 ? 0 : 6,
              leave: 39,
              direct: [...path.slice(0, -points.length - 1), ...path.slice(-2)],
              thought: thoughts[(cycle * 3 + (seat < 180 ? 0 : 1)) % thoughts.length],
            });
          }
        });
      }
      const ready = (activity) =>
        actors.some(
          (a) =>
            a.trip?.activity === activity &&
            a.trip.started &&
            !a.trip.returning &&
            a.d === a.length &&
            a.el.dataset.state === 'idle' &&
            phase < a.trip.leave &&
            !reduced,
        );
      const game = ready('pingLeft') && ready('pingRight');
      const pair = actors.filter(
        (a) =>
          a.trip?.activity.startsWith('ping') && !a.trip.returning && a.el.dataset.state === 'idle',
      );
      if (pair.length === 1) pair[0].trip.returning = true;
      const ball = root.querySelector('.rally');
      const board = root.querySelector('.pongScore');
      if (!game && match) {
        board.replaceChildren();
        match = null;
      }
      if (game && !match) match = { score: [0, 0], next: clock + 1.35 };
      if (game && clock >= match.next && !match.done) {
        const side = Math.random() < 0.5 ? 0 : 1;
        match.next = clock + 1.35;
        if (++match.score[side] === 5) {
          match.done = true;
          Games.finish(pair, 'pong', side);
          for (const p of pair) p.trip.leave = Math.min(p.trip.leave, phase + 3);
        }
        const score =
          pair[0].trip.activity === 'pingLeft' ? match.score : [...match.score].reverse();
        board.innerHTML = `<rect x="-18" y="-8" width="36" height="13" rx="3" fill="#192640"/>
      <text fill="#fff7bc" text-anchor="middle" y="2" font-size="10">${score.join(' : ')}</text>
      ${match.done ? `<g transform="translate(${score[0] === 5 ? -32 : 32} 4)">${Games.icon('trophy', 18)}</g>` : ''}`;
      }
      ball.style.display = game && !match.done ? '' : 'none';
      if (game && !match.done) {
        const f = 1 - Math.abs(((clock * 1.6) % 2) - 1);
        const hit = Math.floor(clock * 1.6);
        if (ball.dataset.hit !== String(hit)) {
          ball.dataset.hit = hit;
          Monitor.play('pong');
        }
        for (const player of pair)
          player.swing = Number(player.trip.activity === 'pingLeft' ? f < 0.24 : f > 0.76);
        ball.setAttribute(
          'transform',
          `translate(${room.x + 48 + 56 * f} ${room.y + 109 - 7 * Math.abs(Math.sin(2 * Math.PI * f))})`,
        );
      }
      for (const screen of screens) {
        const frames = screen.activity && ready(screen.activity) ? screen.active : screen.idle;
        const frame = frames[reduced ? 0 : Math.floor((clock * 1000) / screen.ms) % frames.length];
        if (screen.last === frame) continue;
        screen.last = frame;
        root.querySelector('.' + screen.id).setAttribute('href', frame);
      }
      for (const a of actors) {
        if (!a.trip) continue;
        const trip = a.trip;
        if (reduced || a.el.dataset.state !== 'idle' || phase >= trip.leave) trip.returning = true;
        if (!trip.started && !a.d && !trip.returning && phase >= trip.depart) {
          setPath(a, trip.path);
          trip.started = true;
          if (trip.activity === 'lunch') {
            trip.fridge = a.distance.at(-9);
            trip.microwave = a.distance.at(-6);
          }
        }
        trip.goal = !trip.returning && trip.started ? a.length : 0;
        if (trip.returning && !a.d) {
          setPath(a, a.homePath);
          a.trip = null;
        }
        const action =
          trip.activity === 'lunch'
            ? lunch(trip, a, setPath, clock) || ''
            : trip.goal && a.d === a.length
              ? trip.activity
              : '';
        const active = action.startsWith('ping')
          ? !game
            ? 'waiting'
            : match.done
              ? a.el.dataset.result.startsWith('Win')
                ? 'cheer'
                : 'sulk'
              : action
          : action;
        if (a.el.dataset.activity !== active) {
          a.el.dataset.activity = active;
          a.el.querySelector('.meal')?.remove();
          if (active === 'heating' || active === 'carrying') {
            const heat = active === 'heating';
            a.el.insertAdjacentHTML(
              'beforeend',
              `<g class="meal" pointer-events="none" transform="translate(${heat ? 0 : 7} ${heat ? -22 : -7})">
       <rect x="-5" y="-2" width="10" height="5" rx="1" fill="${heat ? '#ffb14b' : '#eef8ef'}" stroke="#392c3d"/>
       <path d="M-4 -1H3" stroke="#da733b"/>
       ${heat ? '<rect width="2" height="2" x="5" y="-4" fill="#b0ff8f"><animate attributeName="opacity" values="1;0;1" dur=".7s" repeatCount="indefinite"/></rect>' : ''}</g>`,
            );
          }
          if (active === 'eating' || active === 'dining') {
            const dx = trip.seat < 180 ? 152 - trip.seat : 212 - trip.seat;
            const x = trip.seat < 180 ? 88 - trip.seat : 198 - trip.seat;
            a.el.insertAdjacentHTML(
              'beforeend',
              `<g class="meal" pointer-events="none">
       <g transform="translate(${dx} -6)"><path fill="#fff0cf" stroke="#352e42" d="M-6 -3H6L3 2H-3Z"/><ellipse cy="-3" rx="5" ry="2" fill="#e78e43"/><path d="M-2 -3h2m1 -1h2" stroke="#699542"/></g>
       ${
         active === 'eating'
           ? `<g transform="translate(${x} 25)"><rect width="108" x="-54" height="14" rx="7" fill="#fff6d9" stroke="#503950"/>
        <text y="9.5" fill="#302737" text-anchor="middle" font-weight="650" font-size="6.7">${trip.thought}</text><path fill="#fff6d9" d="M${Math.max(-50, Math.min(48, -x))} -4h5v4h-5z m0 -5h3v3h-3z"/></g>`
           : ''
       }</g>`,
            );
          }
          if (active === 'coffee' || active === 'arcade') Monitor.play(active);
        }
      }
    };
  }
  function classicPath(a, r, i, j) {
    const side = j % 2,
      y = r.y + 155,
      exit = i % 2 ? 283 : 325;
    const path = [
      a.seat,
      [a.seat[0], y],
      [r.x + (side ? 222 : 38), y],
      [r.x + (side ? 161 : 95), y],
      ...(r.door
        ? [
            [r.door, y],
            [r.door, r.lane],
            [r.door + (side ? 58 : 34), r.lane],
          ]
        : [
            [exit, y],
            [exit, y + (side ? -49 : 22)],
          ]),
    ];
    return {
      path,
      side,
      target: i,
      external: r.people.length === 1 || j === 2,
      meetIndex: j === 2 ? -1 : 3,
    };
  }
  function paint(a, motion, state, dx, dy, ts, reduced) {
    const el = a.el;
    const offset = motion === 'seated' ? a.person.offset : 0;
    const tagY =
      el.dataset.activity === 'tv' ? sofa.inset + 1 : motion === 'seated' ? seatInset + 1 : 0;
    if (a.offset !== offset || a.tagY !== tagY) {
      el.querySelector('.nameTag').setAttribute(
        'transform',
        'translate(' + offset + ' ' + tagY + ')',
      );
      a.tagY = tagY;
      a.offset = offset;
    }
    let pose =
      motion === 'seated'
        ? state === 'working'
          ? 'type'
          : 'sit'
        : motion === 'chat'
          ? 'talk'
          : motion === 'rest'
            ? 'stand'
            : motion;
    let dir =
      motion === 'seated'
        ? 'up'
        : motion === 'chat'
          ? a.side
            ? 'left'
            : 'right'
          : motion === 'rest'
            ? 'down'
            : dx
              ? dx > 0
                ? 'right'
                : 'left'
              : dy > 0
                ? 'down'
                : 'up';
    let held = 'none';
    const action = el.dataset.activity;
    if (a.hand) {
      pose = 'rps';
      held = a.hand;
    }
    if (action === 'cheer' || action === 'sulk') {
      pose = action;
      dir = 'down';
    }
    if (el.dataset.duel === '3' && el.dataset.result) {
      pose = el.dataset.result.startsWith('Win') ? 'cheer' : 'sulk';
      held = 'none';
    }
    if (action === 'fridge' || action === 'heating') {
      pose = 'use';
      dir = 'up';
    }
    if (action === 'eating' || action === 'dining') {
      pose = action === 'eating' ? 'drink' : 'sit';
      dir = [135, 195].includes(a.trip.seat) ? 'right' : 'left';
    }
    if (action === 'coffee') {
      const brew = ts % 6000 < 1600;
      pose = brew ? 'use' : 'drink';
      dir = brew ? 'up' : 'down';
      held = brew ? 'none' : 'coffee';
    }
    if (action === 'arcade') {
      pose = 'use';
      dir = 'up';
    }
    if (action === 'tv') {
      pose = 'wait';
      dir = 'up';
      held = 'popcorn';
    }
    if (action === 'waiting') {
      pose = 'stand';
      dir = a.trip.activity === 'pingLeft' ? 'right' : 'left';
    }
    if (action?.startsWith('ping')) {
      pose = 'play';
      dir = action === 'pingLeft' ? 'right' : 'left';
      held = 'paddle';
    }
    if (a.person.owner && motion === 'seated') dir = 'down';
    const frame =
      pose === 'play'
        ? a.swing
        : reduced
          ? 0
          : Math.floor(ts / HabArt.poseFrameDuration(pose)) % HabArt.poseFrameCount(pose);
    const frameId = pose + dir + frame + held;
    if (a.frame === frameId) return;
    a.frame = frameId;
    let s = HabArt.characterSprite({ appearance: a.person.appearance, pose, dir, frame, held });
    if (a.person.owner) s = Executive.portrait(s, dir);
    const im = el.querySelector('.bodyArt');
    for (const [k, v] of Object.entries({
      href: url(s.canvas),
      x: -s.ax,
      y: -s.ay,
      width: s.canvas.width,
      height: s.canvas.height,
    }))
      im.setAttribute(k, v);
  }
  return {
    landscape,
    label: 'Classic',
    decor,
    cast,
    draw,
    portrait,
    loadingMessage,
    loaded: () => !!window.HabArt,
  };
})();
