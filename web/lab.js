// Daemon Lab art pack. All coordinates are native pixels on the Classic walk grid.
const Lab = (() => {
  const colors = [
    '#63e6de',
    '#ff89c5',
    '#ffb267',
    '#ff7872',
    '#ebc681',
    '#afdb74',
    '#80baff',
    '#79dfad',
  ];
  const ink = '#101723',
    steel = '#455267',
    amber = '#ffab65',
    white = '#ffedd0';
  function brush(ctx) {
    const b = (x, y, w, h, c) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    function disc(x, y, r, c) {
      for (let i = -r; i <= r; i++) {
        const w = Math.floor(Math.sqrt(r * r - i * i));
        b(x - w, y + i, w * 2 + 1, 1, c);
      }
    }
    function mountain(x, y, c) {
      disc(x + 14, y + 2, 3, amber);
      for (let j = 0; j < 10; j++) {
        b(x + 8 - j * 0.8, y + j, 2, 1, c);
        b(x + 8 + j * 0.8, y + j, 2, 1, c);
        if (j > 3) {
          b(x + 15 + (j - 4) * 0.8, y + j, 2, 1, c);
          b(x + 15 - (j - 4) * 0.8, y + j, 2, 1, c);
        }
      }
    }
    function fir(x, y, h, c) {
      b(x - 1, y - h, 2, h, c);
      for (let i = 1; i < h - 3; i++) {
        const w = Math.floor(i * 0.29 * (0.65 + (i % 5) * 0.1));
        b(x - w, y - h + i, w * 2 + 1, 1, c);
      }
    }
    return { b, disc, mountain, fir };
  }
  function landscape(ctx, height) {
    const { b, disc, mountain, fir } = brush(ctx);
    let seed = 1973;
    const rand = (n) => {
      seed = (seed * 16807) % 2147483647;
      return seed % n;
    };
    // Sky and layered ridgelines.
    const sky = [
      '#202944',
      '#303455',
      '#493d62',
      '#714568',
      '#a5546e',
      '#db6e6d',
      '#f7896b',
      '#ffaf70',
      '#ffd28e',
    ];
    sky.forEach((c, i) => b(0, 8 * i, 608, 9, c));
    for (let i = 0; i < 100; i++) b(rand(608), rand(36), 1, 1, '#ffefd897');
    disc(465, 43, 24, '#ffab6733');
    disc(465, 43, 18, '#ffbe70');
    disc(465, 43, 15, '#ffdf93');
    for (let i = 0; i < 36; i++) b(rand(608), 20 + rand(31), 8 + rand(44), 1, '#ffd9ab55');
    function ridge(points, c, snow) {
      for (let k = 1; k < points.length; k++) {
        const [x0, y0] = points[k - 1],
          [x1, y1] = points[k];
        for (let x = x0; x < x1; x++) {
          const y = Math.floor(y0 + ((x - x0) * (y1 - y0)) / (x1 - x0)) + rand(3);
          b(x, y, 1, 74 - y, c);
          if (snow && y < 36)
            b(x, y, 1, Math.floor((36 - y) * 0.4) + rand(3), y1 > y0 ? '#905e7c' : '#eda186');
        }
      }
    }
    ridge(
      [
        [0, 45],
        [61, 15],
        [89, 35],
        [112, 23],
        [159, 50],
        [201, 26],
        [238, 45],
        [270, 32],
        [336, 51],
        [380, 28],
        [407, 41],
        [425, 32],
        [462, 54],
        [532, 13],
        [560, 36],
        [581, 27],
        [608, 46],
      ],
      '#594467',
      true,
    );
    ridge(
      [
        [0, 25],
        [59, 47],
        [99, 36],
        [153, 59],
        [224, 42],
        [284, 58],
        [363, 45],
        [414, 60],
        [496, 33],
        [537, 51],
        [582, 32],
        [608, 39],
      ],
      '#333652',
    );
    for (let x = 0; x < 608; x += 3)
      fir(x, 74, 8 + Math.round(17 * Math.abs(Math.sin(x / 70))) + rand(10), '#182637');
    for (let x = 0; x < 608; x += 6) fir(x, 79, rand(18) + 12, ink);
    // Relay mast and beacon.
    for (let i = 0; i < 47; i++) {
      const w = i >> 3;
      b(553 - w, 13 + i, 1, 1, ink);
      b(553 + w, 13 + i, 1, 1, ink);
      if (!(i % 7)) b(553 - w, 13 + i, 2 * w + 1, 1, ink);
    }
    b(546, 27, 15, 2, ink);
    b(549, 21, 9, 1, ink);
    disc(553, 12, 3, '#ff6d6055');
    b(552, 11, 2, 2, '#ffe89a');
    b(0, 74, 608, height, ink);
    ctx.save();
    ctx.translate(0, 74);
    // Central spine. Each door opens onto the same walking lanes as Classic.
    b(264, 0, 80, height, '#202d3c');
    for (let y = 0; y < height; y += 16) {
      b(270, y, 68, 1, '#111d2a');
      b(271, y + 1, 66, 1, '#354253');
      b(303, y, 2, 16, '#101e2d');
      b(302, y, 1, 16, '#405064');
    }
    for (const x of [266, 339])
      for (let y = 0; y < height; y += 48) {
        b(x - 2, y + 3, 7, 33, '#ffb96714');
        b(x, y + 4, 2, 30, '#ef9956');
        b(x, y + 7, 1, 23, white);
      }
    for (let y = 8; y < height - 140; y += 192) {
      b(286, y + 12, 36, 28, ink);
      b(287, y + 13, 34, 26, steel);
      b(288, y + 14, 32, 24, '#202c38');
      if (y === 8) mountain(294, y + 20, white);
      else {
        // Pixel wayfinding numerals mark the five pairs of rooms.
        const glyphs = ['75557', '26227', '71747', '71717', '55711', '74717'];
        [0, 1 + (y - 8) / 192].forEach((digit, n) => {
          [...glyphs[digit]].forEach((bits, row) => {
            for (let k = 0; k < 3; k++)
              if (bits & (4 >> k)) b(297 + n * 8 + k * 2, y + 21 + row * 2, 2, 2, white);
          });
        });
      }
      for (const x of [275, 327]) for (const n of [0, 1, 2]) b(x, y + 150 + n * 4, 6, 2, '#fdb46e');
    }
    // A quiet courtyard beneath the east wing.
    const top = height - 200;
    b(344, top, 256, 192, '#18352f');
    for (let i = 0; i < 1300; i++)
      b(344 + rand(256), top + rand(190), rand(3) + 1, 1, ['#335247', '#132a2b', '#284941'][i % 3]);
    for (let i = 0; i < 42; i++)
      fir(352 + rand(239), top + 32 + rand(36), 22 + rand(21), i % 2 ? '#0e2427' : '#205048');
    for (let i = -49; i < 50; i++) {
      const w = Math.round(Math.sqrt(2500 - i * i) * 1.65) + Math.round(7 * Math.cos(i / 8));
      b(477 - w, top + 110 + i, 2 * w, 1, '#527264');
      b(479 - w, top + 110 + i, 2 * w - 4, 1, '#174353');
      for (let j = 0; j < 3; j++)
        b(480 - w + rand(w * 2 - 7), top + 110 + i, 3 + rand(4), 1, '#367480');
    }
    for (let i = 0; i < 14; i++) b(348 + i * 6, top + 97, 5, 26, '#99664a');
    for (const x of [355, 419])
      for (const y of [97, 123]) {
        b(x, y + top - 7, 4, 8, ink);
        b(x, y + top - 7, 4, 3, white);
      }
    for (let i = 0; i < 27; i++)
      fir(352 + rand(236), top + 170 + rand(21), 18 + rand(26), i % 2 ? '#0d2526' : '#22544a');
    ctx.restore();
  }
  function surface(ctx, i, bank, other) {
    const { b } = brush(ctx),
      c = colors[i % 8],
      wood = [3, 4, 6, 7].includes(i);
    b(0, 0, 256, 192, ink);
    b(3, 2, 250, 187, '#354151');
    b(6, 5, 244, 182, '#121b28');
    b(8, 8, 240, 33, '#233044');
    for (let x = 9; x < 248; x += 5) b(x, 9, 2, 29, '#364257');
    b(8, 8, 240, 2, c);
    b(8, 37, 240, 3, ink);
    b(8, 40, 240, 146, wood ? '#493542' : '#283445');
    for (let y = 40; y < 186; y += wood ? 6 : 16) {
      for (let x = 8; x < 248; x += wood ? 40 : 16) {
        const alt = (x * 7 + y * 17) % 13 < 7;
        b(
          x,
          y,
          wood ? 39 : 15,
          Math.min(186 - y, wood ? 5 : 15),
          wood ? (alt ? '#81594b' : '#745044') : alt ? '#455267' : '#414d60',
        );
        if (wood) b(x + 5, y + 2, 14, 1, '#936549');
      }
    }
    b(8, 40, 240, 146, c + '11');
    b(8, 40, 240, 5, '#11121d40');
    for (const x of [5, 249]) for (const y of [13, 72, 130]) b(x, y, 2, 19, c);
    const door = i % 2 ? 0 : 248;
    b(door, 141, 8, 30, '#283748');
    b(door + 3, 141, 2, 30, c);
    for (const y of [139, 171]) b(door, y, 8, 2, c);
    function mat(x, y, w, h) {
      b(x, y, w, h, ink);
      b(x + 1, y + 1, w - 2, h - 2, c + '90');
      b(x + 2, y + 2, w - 4, h - 4, '#222c3b');
      for (let j = 4; j < h - 4; j += 3) b(x + 4, y + j, w - 8, 1, c + '20');
      for (const u of [x, x + w - 8]) for (const v of [y, y + h - 2]) b(u, v, 8, 2, c);
    }
    if (i === 7) {
      mat(180, 45, 64, 68);
      mat(29, 94, 94, 47);
    } else {
      mat(bank - 56, 63, 112, 78);
      if (i === 5 || i === 6) mat(other - 38, 63, 77, 74);
    }
  }
  function plaque(ctx, x, y, name, i) {
    const { b } = brush(ctx),
      c = colors[i % 8],
      w = name ? 108 : 80;
    b(93, 11, w, 25, ink);
    b(95, 13, w - 4, 21, '#1b2635');
    b(94, 13, 2, 21, c);
    b(98, 32, w - 11, 1, c + '77');
    return `<text x="${x + 93 + w / 2}" y="${y + 26}" font-size="${name?.length > 18 ? 7.4 : 8.7}" font-weight="700" text-anchor="middle" fill="${c}">${h(name || 'Rec Room')}</text>`;
  }
  function bench(ctx, i, cx, wide) {
    const { b } = brush(ctx),
      c = colors[i % 8],
      w = wide ? 48 : 32,
      x = cx - w / 2;
    b(x, 87, w, 30, ink);
    b(x + 1, 88, w - 2, 23, '#b68564');
    b(x + 1, 109, w - 2, 3, '#714d45');
    b(x + 2, 113, w - 4, 1, c);
    b(cx - 1, 93, 3, 7, ink);
    b(cx - 6, 99, 12, 1, ink);
    const sw = w - 6;
    b(x + 3, 78, sw, 19, ink);
    b(x + 5, 80, sw - 4, 15, '#172e40');
    for (let j = 0; j < sw - 6; j++) {
      const h = 3 + Math.round(2 * Math.sin(j * 0.65 + i) + 2 * Math.cos(j * 0.34));
      b(x + 6 + j, 94 - h, 1, h, c + '88');
    }
    b(x + 6, 82, sw - 9, 1, c);
    b(x + 6, 85, 6, 1, white);
    b(cx - 10, 102, 18, 6, ink);
    for (let k = 0; k < 8; k++) b(cx - 9 + k * 2, 103, 1, 3, '#87959e');
    b(cx + 10, 102, 3, 5, '#e8e2d7');
  }
  function ambience(height, wide) {
    const y = height - 200;
    return `<g pointer-events="none">
   <circle class="beacon" cx="${wide ? 1241 : 553}" cy="-62" r="2" fill="#fff2a0"/>
   <g transform="translate(${wide ? 688 : 0} 0)">
   <g transform="translate(474 ${y + 100})">
    <g class="koi"><path fill="#ff995d" d="M-6 -1h3v-1h6v1h2v2h-2v1h-6v-1h-3z"/><path fill="#fff1dd" d="M-2 -2h2v4h-2zM2 -1h2v2h-2z"/></g>
   </g>
   <g transform="translate(492 ${y + 124}) rotate(180)">
    <g class="koi late"><path fill="#ffe5bf" d="M-5 -1h3v-1h5v1h2v2h-2v1h-5v-1h-3z"/><path fill="#f88660" d="M0 -2h2v4h-2z"/></g>
   </g>
   <path class="glint" stroke="#87cbcd" d="M470 ${y + 85}h9m3 2h5m14 6h7m-50 18h5m22 26h12"/>
  </g></g>`;
  }
  return { label: 'Daemon Lab', ambience, landscape, surface, plaque, bench, colors };
})();
