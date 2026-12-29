// Original 256 x 192 room. The reference photo stays off the server.
const Executive = (() => {
  const appearance = {
    look: 'm',
    skin: '#e8ad92',
    hair: '#827773',
    hairStyle: 'buzz',
    eyes: '#423a37',
    top: '#444853',
    topAccent: '#efeee6',
    topStyle: 'tshirt',
    bottom: '#334456',
    bottomStyle: 'pants',
    shoes: '#29282c',
    accessory: 'glasses',
    accessoryColor: '#514849',
    facialHair: 'beard',
    lanyard: null,
  };
  const frames = new WeakMap();
  function portrait(s, dir) {
    if (dir === 'up') return s;
    if (frames.has(s.canvas)) return frames.get(s.canvas);
    const c = document.createElement('canvas');
    c.width = s.canvas.width;
    c.height = s.canvas.height;
    const g = c.getContext('2d');
    g.drawImage(s.canvas, 0, 0);
    const beard =
      dir === 'down'
        ? ['aabbbaaa', 'abccccba', 'bccddccb', ' cddcdc ', '  cddc  ', '   dc   ']
        : ['aabb', 'abbc', 'bccd', ' cdd', '  dc'];
    const colors = { a: '#64524b', b: '#958680', c: '#c3bab0', d: '#eee9dc' };
    beard.forEach((line, y) =>
      [...line].forEach((v, x) => {
        if (!colors[v]) return;
        g.fillStyle = colors[v];
        g.fillRect(
          s.ax + (dir === 'down' ? x - 4 : dir === 'right' ? x + 1 : -x - 2),
          s.ay - 11 + y,
          1,
          1,
        );
      }),
    );
    const out = { ...s, canvas: c };
    frames.set(s.canvas, out);
    return out;
  }
  function draw(ctx, prop, screens, lab) {
    const x = 8,
      y = 8,
      ink = '#252932',
      oak = '#c58958',
      ivory = '#e6d9bd';
    const box = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    const disk = (x, y, r, c) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    };
    ctx.save();
    ctx.translate(x, y);
    box(0, 0, 256, 192, '#464c50');
    box(8, 1, 240, 6, '#97b299');
    box(8, 8, 240, 41, '#d6e7c6');
    box(8, 46, 240, 4, '#71947b');
    if (lab) {
      box(0, 0, 256, 192, '#101723');
      box(4, 2, 248, 186, '#334453');
      box(8, 8, 240, 40, '#c4dfbe');
      box(8, 8, 240, 2, '#9ad395');
    }
    // Seeded acoustic panels leave a one-pixel reveal.
    let seed = 319;
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 17; col++) {
        seed = (seed * 16807) % 2147483647;
        const cx = 16 + col * 14 + (row % 2) * 7,
          cy = 15 + row * 12;
        if (cx > 241 || seed % 11 === 0) continue;
        const fill = seed % 3 ? '#444b4c' : '#9cc579';
        for (let j = -6; j <= 6; j++) {
          const w = 6 - Math.max(0, Math.abs(j) - 3) * 2;
          box(cx - w, cy + j, w * 2 + 1, 1, fill);
        }
      }
    box(85, 14, 86, 24, ink);
    box(87, 16, 82, 20, '#f1eed9');
    box(88, 17, 80, 2, '#88b788');
    HabArt.drawFloor(ctx, 'wood', 8, 50, 240, 136, { seed: 37 });
    if (lab) box(8, 50, 240, 136, '#31192c70');
    HabArt.drawFloor(ctx, 'concrete', 248, 141, 8, 30, { seed: 1 });
    if (lab) {
      box(248, 141, 8, 30, '#283748');
      box(251, 141, 2, 30, '#9ad395');
    }
    HabArt.drawRug(ctx, 63, 66, 132, 83, '#527570', 37);
    prop('floor_lamp', 20, 107);
    prop('plant_tall', 230, 181, 'ficus');
    prop('plant_small', 54, 181, 'fern');
    prop('armchair', 24, 173, 'right');
    prop('armchair', 107, 173, 'left');
    prop('coffee_table', 79, 176);
    for (const [gx, color] of [
      [23, '#ba413d'],
      [43, '#67b9cc'],
      [63, '#ecad54'],
    ]) {
      box(gx - 2, 12, 4, 6, ink);
      box(gx - 1, 13, 2, 4, color);
      box(gx - 1, 17, 2, 19, oak);
      for (let fret = 19; fret < 29; fret += 3) box(gx - 1, fret, 2, 1, ink);
      for (const side of [-1, 1]) {
        const horn = side < 0 ? 26 : 29;
        box(gx + side * 4, horn, 2, 10, ink);
        box(gx + side * 4, horn + 1, 1, 8, color);
        disk(gx + side * 2, 38, 5, ink);
        disk(gx + side * 2, 38, 4, color);
      }
      box(gx - 4, 31, 9, 10, color);
      box(gx - 1, 27, 3, 10, '#593f37');
      box(gx, 18, 1, 20, ivory);
      box(gx - 2, 32, 5, 1, ink);
      box(gx - 2, 35, 5, 1, ink);
      box(gx - 3, 37, 7, 2, ink);
      box(gx + 3, 40, 2, 2, ivory);
    }
    // Dual displays, stands, near-field monitors, keyboard and mouse.
    box(69, 87, 120, 31, ink);
    box(70, 89, 118, 24, oak);
    box(71, 90, 116, 2, '#fed39b');
    for (const sx of [74, 173]) {
      box(sx, 76, 12, 22, ink);
      box(sx + 1, 77, 10, 19, '#41414a');
      disk(sx + 6, 82, 2, ink);
      disk(sx + 6, 91, 5, ink);
      disk(sx + 6, 91, 3, '#ecb95d');
      disk(sx + 6, 91, 1, ink);
    }
    for (const [sx, sy, w, h] of [
      [89, 58, 17, 37],
      [108, 68, 62, 24],
    ]) {
      box(sx + Math.floor(w / 2) - 2, sy + h, 4, 7, ink);
      box(sx + Math.floor(w / 2) - 6, 98, 12, 2, ink);
      box(sx, sy, w, h, ink);
      box(sx + 2, sy + 2, w - 4, h - 4, '#172644');
      for (let l = 0; l < h - 8; l += 3)
        box(
          sx + 4,
          sy + 4 + l,
          3 + ((l * 7) % (w - 11)),
          1,
          ['#70d8bc', '#d3abff', '#80a8da'][(l / 3) % 3],
        );
    }
    box(140, 71, 28, 17, '#284368');
    for (let n = 0; n < 13; n++) {
      const h = 2 + ((n * 7) % 13);
      box(141 + n * 2, 88 - h, 1, h, '#73e1bd');
    }
    box(118, 103, 26, 7, ink);
    for (let k = 0; k < 12; k++) box(119 + k * 2, 104, 1, 4, '#b5bbbe');
    box(149, 103, 4, 6, ivory);
    prop('office_chair_front', 131, 134, 'black');
    // Compact Mac SE, dual floppies and a tiny monochrome screensaver.
    box(25, 113, 36, 23, ink);
    box(26, 114, 34, 16, oak);
    box(31, 89, 23, 32, '#655a50');
    box(32, 90, 21, 30, ivory);
    box(34, 92, 17, 14, '#958c7d');
    for (const dy of [109, 113]) box(41, dy, 10, 1, ink);
    box(34, 115, 3, 2, '#bf734a');
    box(33, 123, 19, 5, ivory);
    box(54, 123, 3, 4, ivory);
    // Aquarium with a timber cabinet, gravel and aquatic plants.
    box(198, 58, 46, 46, ink);
    box(199, 87, 44, 16, '#644c44');
    box(201, 89, 19, 12, oak);
    box(222, 89, 19, 12, oak);
    box(200, 60, 42, 2, '#c7fdff');
    box(199, 85, 44, 1, '#85b7ba');
    ctx.restore();
    let layers = '';
    function film(id, left, top, w, h, n, ms, render) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      const pixel = (px, py, pw, ph, color) => {
        g.fillStyle = color;
        g.fillRect(px, py, pw, ph);
      };
      const idle = Array.from({ length: n }, (_, i) => {
        render(pixel, i);
        return c.toDataURL();
      });
      screens.push({ id, idle, ms });
      layers += `<image class="${id}" x="${x + left}" y="${y + top}" width="${w}" height="${h}" href="${idle[0]}"/>`;
    }
    film('toasters', 35, 93, 15, 12, 24, 140, (b, i) => {
      b(0, 0, 15, 12, '#1c2228');
      for (const shift of [0, 12]) {
        const f = (i + shift + 6) % 24,
          tx = 17 - f,
          ty = Math.floor(f * 0.7) - 3;
        b(tx, ty, 5, 4, ivory);
        b(tx + 1, ty + 1, 3, 1, ink);
        b(tx, ty + 3, 5, 1, '#aaa48f');
        for (const s of [-1, 1])
          for (let j = 1; j <= 3; j++)
            b(tx + 2 + s * (2 + j), ty + 1 + (i % 4 < 2 ? -j : j - 1), 1, 2, '#fff9e2');
      }
    });
    film('aquarium', 200, 62, 42, 22, 84, 120, (b, i) => {
      b(0, 0, 42, 22, '#135875');
      b(0, 0, 42, 5, '#217c91');
      b(0, 0, 42, 1, '#7fdbe9');
      for (let k = 0; k < 42; k++) {
        b(k, 20 + (k % 2), 1, 2, k % 3 ? '#dcbd80' : '#b18050');
        if (k % 13 < 4) b(k, 13 + (k % 5), 1, 7, k % 2 ? '#66bd7a' : '#45946b');
      }
      for (let k = 0; k < 3; k++) {
        const f = (i + 25 * k) % 84,
          s = f < 42 ? 1 : -1,
          fx = f < 42 ? f : 83 - f,
          fy = 4 + 5 * k + Math.round(Math.sin((i * Math.PI) / 14 + k));
        const scale = ['#ff8a4b', '#ffe267', '#8fe6ff'][k];
        b(fx - 2, fy - 1, 5, 3, scale);
        b(fx - 1, fy - 2, 2, 1, scale);
        b(fx - 3, fy, 7, 1, scale);
        b(fx - 4 * s, fy - 1, 1, 3, scale);
        b(fx + s, fy, 1, 1, ink);
        b(fx - s, fy - 1, 1, 3, '#fff3cc');
        b(6 + ((i + k) % 2), 17 - ((i + k * 5) % 14), 1, 1, '#d3fafa');
      }
    });
    const person = {
      id: 'ceo',
      name: 'Demo',
      owner: true,
      seat: [x + 131, y + 133],
      appearance,
      offset: 0,
    };
    const station = `<g data-owner="ceo" class="stationArt"><rect x="77" y="63" width="120" height="63" fill="transparent"/><text x="136" y="38" font-size="9" font-weight="700" text-anchor="middle" fill="#273938">CEO · Demo</text></g>`;
    const actor =
      '<g class="walker" role="button" tabindex="0" aria-label="Demo, CEO · Team activity" data-desk="ceo" data-state="idle" transform="translate(139 141)"><image class="bodyArt"/><g class="nameTag"><rect x="-17" y="1" width="34" height="10" rx="5" fill="#27283b"/><text y="8.5" text-anchor="middle" font-size="8" fill="#ffe2a1">Demo</text></g></g>';
    return { room: { x, y, people: [person] }, layers, station, actor };
  }
  function headshot() {
    const sprite = HabArt.characterSprite({ appearance, pose: 'stand', dir: 'down', frame: 0 });
    return portrait(sprite, 'down').canvas.toDataURL();
  }
  return { draw, portrait, headshot };
})();
