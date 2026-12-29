// The original landscape uses a bottom-aligned SVG slice. Project the sky into its visible area.
const Weather = (() => {
  const lat = 38.8895,
    lon = -77.0353,
    deg = 180 / Math.PI;
  const time = (d) =>
    new Date(d).toLocaleTimeString('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: '2-digit',
    });
  const names = [
    'New moon',
    'Waxing crescent',
    'First quarter',
    'Waxing gibbous',
    'Full moon',
    'Waning gibbous',
    'Last quarter',
    'Waning crescent',
  ];
  const phaseName = (m) => names[Math.round(m.phase * 8) % 8];
  function moon(m, r) {
    const side = m.phase < 0.5 ? 1 : 0,
      inner = m.fraction > 0.5 ? side : 1 - side;
    const edge = Math.abs(1 - 2 * m.fraction) * r;
    return `<circle r="${r}" fill="#263454" stroke="#bcdafa" stroke-opacity=".48"/>
   <path fill="#fff3cc" d="M0 ${-r} A${r} ${r} 0 0 ${side} 0 ${r} A${edge} ${r} 0 0 ${inner} 0 ${-r}Z"/>`;
  }
  function blend(a, b, p) {
    const f = Math.min(1, Math.max(0, p));
    return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',') + ')';
  }
  function conditions(text) {
    const snow = /snow|flurr|ice pellet|sleet/i.test(text),
      rain = /rain|drizzle|shower|thunder/i.test(text);
    const fog = /fog|mist|haze|smoke/i.test(text);
    const cloud =
      snow || rain || /overcast|mostly cloudy/i.test(text)
        ? 1
        : fog
          ? 0.72
          : /cloud|few|scatter/i.test(text)
            ? 0.42
            : 0;
    return { snow, rain, fog, cloud };
  }
  // The dashboard replaces the scene during polling. Resume each loop at its
  // current phase, including long stretches without any passing aircraft.
  function motion(name, seconds, offset = 0) {
    const elapsed = (document.timeline.currentTime || 0) / 1000;
    return `style="--motion:${name};--period:${seconds}s;--delay:-${(elapsed + offset) % seconds}s" class="wxMotion"`;
  }
  function traffic(day, top) {
    const birds =
      day > 0.45
        ? Array.from(
            { length: 3 },
            (_, i) =>
              `<g transform="translate(${-12 * i} ${[0, 6, -3][i]}) scale(${1 - i * 0.13})">
    <path ${motion('wxWings', 0.85 + i * 0.12, i * 0.3)} d="M-5 -2Q-2 -3 0 0Q2 -3 5 -2" fill="none" stroke="#1a2641" stroke-width="1.3" stroke-linecap="round"/></g>`,
          ).join('')
        : '';
    return `<g class="wxTraffic" transform="translate(0 ${top + Math.max(12, (102 - top) * 0.42)})">
   ${birds ? `<g ${motion('wxFlock', 83)} opacity=".74">${birds}</g>` : ''}
   <g ${motion('wxPlane', 137, 78)}>
    <path fill="${day > 0.5 ? '#435570' : '#afbfd9'}" opacity=".82" d="M-8 0Q-7 -1 -4 -1H0L5 -5H7L4 -1H8L10 -3H11L10 1H4L7 4H5L0 1H-6Z"/>
    <circle ${motion('wxLight', 2.4)} cx="9" r="1.2" fill="#ff8068"/>
   </g></g>`;
  }
  function fogBanks(top) {
    return (
      `<defs><radialGradient id="wxMist"><stop stop-color="#e3edf6" stop-opacity=".45"/><stop offset="1" stop-color="#d9e4ed" stop-opacity="0"/></radialGradient></defs>` +
      [0, 1, 2]
        .map(
          (
            i,
          ) => `<g fill="url(#wxMist)" transform="translate(0 ${Math.max(top + 18, 87) + i * 14})">
    <g ${motion('wxFog', 39 + i * 9, i * 17)}>
     <ellipse cx="${60 + i * 65}" rx="203" ry="13"/><ellipse cx="${345 + i * 53}" cy="-4" rx="162" ry="17"/>
    </g></g>`,
        )
        .join('')
    );
  }
  // Use the actual text baseline and digit positions, then convert CSS pixels
  // to the sliced SVG's coordinates. Only the four large digits catch drops.
  function impacts(svg) {
    const clock = document.querySelector('#clock'),
      digits = clock.firstChild;
    if (!digits || digits.nodeType !== 3 || digits.length < 5) return '';
    const marker = document.createElement('i');
    marker.style.display = 'inline-block';
    clock.append(marker);
    const baseline = marker.getBoundingClientRect().top;
    marker.remove();
    const font = getComputedStyle(clock),
      ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return '';
    ctx.font = font.fontWeight + ' ' + font.fontSize + ' ' + font.fontFamily;
    const matrix = svg.getScreenCTM();
    if (!matrix) return '';
    const inverse = matrix.inverse(),
      range = document.createRange();
    return [0, 1, 3, 4]
      .map((index, i) => {
        range.setStart(digits, index);
        range.setEnd(digits, index + 1);
        const box = range.getBoundingClientRect(),
          digit = digits.data[index];
        const x = box.left + box.width * (digit === '4' ? 0.64 : 0.53);
        const y = baseline - ctx.measureText(digit).actualBoundingBoxAscent;
        const point = new DOMPoint(x, y).matrixTransform(inverse);
        const loop = (name) => motion(name, 1.8 + i * 0.23, i * 1.31);
        return `<g transform="translate(${point.x} ${point.y})" fill="#d4f1ff">
    <path ${loop('wxDrop')} d="M2 -9L0 0" stroke="#c5eaff" stroke-width="1.5"/>
    <g ${loop('wxSplash')}><circle cx="-5" cy="-3" r="1.35"/><circle cx="1" cy="-6" r="1"/><circle cx="6" cy="-2" r="1.2"/></g>
   </g>`;
      })
      .join('');
  }
  function precipitation(svg, snow, description) {
    const count = /heavy|thunder/i.test(description)
      ? 36
      : /light|drizzle/i.test(description)
        ? 13
        : 23;
    // Repeat the same tile one travel distance above the frame for seamless loops.
    const dx = snow ? 18 : -52;
    const layers = [0, 1, 2]
      .map((i) => {
        const tile = Array.from({ length: count }, (_, j) => {
          const x = ((j * 137 + i * 71) % 560) - 20,
            y = (j * j * 13 + j * 59 + i * 83) % 220;
          return snow
            ? `<circle cx="${x}" cy="${y}" r="${0.9 + i * 0.47}" fill="white"/>`
            : `<path d="M${x} ${y}l${-1.5 - i * 0.55} ${6 + i * 2.3}" stroke="#c6e6ff" stroke-width="${0.85 + i * 0.22}"/>`;
        }).join('');
        return `<g opacity="${0.31 + i * 0.15}" ${motion(snow ? 'wxSnow' : 'wxRainfall', snow ? 9 - i * 2 : 0.85 - i * 0.17, i * 0.71)}>
    <g id="wxTile${i}">${tile}</g><use href="#wxTile${i}" x="${-dx}" y="-220"/>
   </g>`;
      })
      .join('');
    return layers + (snow ? '' : impacts(svg));
  }
  function paint(d, obs) {
    const svg = document.querySelector('.station .scene'),
      w = svg.clientWidth,
      hgt = svg.clientHeight;
    if (!w || !hgt) return;
    const scale = Math.max(w / 480, hgt / 220),
      width = w / scale,
      top = 220 - hgt / scale;
    const sun = SunCalc.getPosition(d, lat, lon),
      luna = SunCalc.getMoonPosition(d, lat, lon),
      m = SunCalc.getMoonIllumination(d);
    const alt = sun.altitude * deg,
      day = Math.max(0, Math.min(1, (alt + 9) / 14));
    const { snow, rain, fog, cloud } = conditions(obs?.description || '');
    const night = [
      [7, 13, 38],
      [18, 31, 67],
      [45, 52, 93],
      [91, 79, 129],
    ];
    const dusk = [
      [22, 24, 50],
      [89, 64, 115],
      [236, 116, 106],
      [255, 190, 112],
    ];
    const noon = [
      [14, 79, 145],
      [49, 139, 195],
      [125, 191, 219],
      [240, 211, 171],
    ];
    const grey = [
      [55, 71, 96],
      [104, 125, 150],
      [170, 182, 201],
      [203, 190, 194],
    ];
    document.querySelectorAll('#sky stop').forEach((stop, i) => {
      const hue = dusk[i].map((v, k) => v + (noon[i][k] - v) * Math.min(1, Math.max(0, alt / 18)));
      stop.setAttribute(
        'stop-color',
        blend(
          night[i],
          hue.map((v, k) => v + (grey[i][k] - v) * cloud),
          day,
        ),
      );
    });
    const stars = svg.querySelector('#wxStars');
    stars.setAttribute('opacity', (1 - day) * (1 - cloud));
    stars.setAttribute(
      'transform',
      `translate(0 ${top}) scale(1 ${Math.max(0.25, (104 - top) / 104)})`,
    );
    stars.innerHTML =
      day < 1 && cloud < 1
        ? Array.from(
            { length: 57 },
            (_, i) =>
              `<circle cx="${(i * 137 + i * i * 11) % 480}" cy="${(i * 53 + 17) % 97}" r="${i % 4 === 0 ? 1.15 : 0.65}" fill="#fff9e2" opacity=".7" ${i % 3 === 1 ? '' : motion('wxTwinkle', 4 + (i % 7), i * 2.37)}/>`,
          ).join('')
        : '';
    const place = (pos, isMoon) => {
      if (pos.altitude * deg < (isMoon ? 0 : -0.83)) return '';
      // SunCalc azimuth is measured westward from south. Keep the clock face clear.
      const x = 240 + width * (0.213 + 0.148 * Math.max(-1, Math.min(1, pos.azimuth / 2.12)));
      const r = isMoon ? 15 : 21;
      const y = 137 - (137 - top - r - 6) * Math.min(1, Math.max(0, (pos.altitude * deg) / 76));
      return `<g transform="translate(${x} ${y})" opacity="${(isMoon ? 1 - day * 0.48 : 1) * (1 - cloud * 0.66)}">
    ${isMoon ? moon(m, r) : `<circle r="78" fill="url(#sun)"/><circle r="21" fill="#ffedab"/><path stroke="#ffb379" stroke-width="1.6" d="M-20 6h40M-18 11h36M-14 16h28"/>`}</g>`;
    };
    const clouds = Array.from({ length: Math.ceil(cloud * 10) }, (_, i) => {
      const x = ((i * 103 + 146) % 640) - 150,
        y = top + 9 + ((i * 37 + 11) % Math.max(16, 114 - top));
      return `<g transform="translate(0 ${y})" fill="${blend([59, 68, 105], [217, 225, 236], day)}" opacity="${0.23 + cloud * 0.26}">
    <g ${motion('wxCloud', 192 - (i % 3) * 43, i * 39)}>
     <path id="wxCloud${i}" transform="translate(${x}) scale(${0.6 + (i % 3) * 0.36})" d="M0 14Q8 4 22 7Q31 -6 44 2Q62 -13 77 6Q94 5 102 14Z"/>
     <use href="#wxCloud${i}" x="-640"/>
    </g></g>`;
    }).join('');
    const veil =
      cloud === 1
        ? '<path fill="#8290a7" opacity=".28" d="M0 52Q48 34 99 63T191 61T298 55T395 66T480 54V0H0Z"/>'
        : '';
    const passing = cloud < 1 && !fog ? traffic(day, top) : '';
    svg.querySelector('#wxSky').innerHTML =
      place(luna, true) + place(sun, false) + veil + passing + clouds + (fog ? fogBanks(top) : '');
    svg.querySelector('#wxRain').innerHTML =
      rain || snow ? precipitation(svg, snow, obs.description) : '';
    svg.style.setProperty('--night', 1 - day);
    const badge = document.querySelector('#wxBadge');
    badge.innerHTML = `<svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden="true">${moon(m, 8)}</svg>${obs ? obs.temp + '°F' : 'Forecast'} <span>↗</span>`;
    badge.parentNode.title =
      'Washington, DC · ' + (obs?.description || 'Forecast') + ' · ' + phaseName(m);
    badge.parentNode.setAttribute(
      'aria-label',
      badge.parentNode.title + (obs ? ', ' + obs.temp + '°F' : '') + '. Open forecast and radar',
    );
  }
  let report,
    until = 0,
    flight,
    last;
  const valid = () => (report && Date.now() / 1000 - report.at < 7200 ? report : null);
  function tick(d) {
    const sky = document.querySelector('#wxSky');
    if (!sky) return;
    const key = [
      Math.floor(+d / 60000),
      sky.ownerSVGElement.clientWidth,
      sky.ownerSVGElement.clientHeight,
      valid()?.at,
    ].join('/');
    if (sky !== last || sky.dataset.key !== key) {
      paint(d, valid());
      sky.dataset.key = key;
      last = sky;
    }
    if (!flight && Date.now() >= until) {
      until = Date.now() + 60000;
      flight = fetch('/api/weather')
        .then((r) => r.json())
        .then((o) => {
          if (o.data) {
            report = o.data;
            until = Math.max(Date.now() + 30000, o.until * 1000);
            tick(new Date());
          }
        })
        .catch(() => {})
        .finally(() => {
          flight = null;
        });
    }
  }
  const dialog = document.querySelector('#forecast');
  let generation = 0;
  function renderObs() {
    const el = dialog.querySelector('#wxObs'),
      obs = valid();
    if (el)
      el.textContent = obs
        ? obs.temp +
          '°F · ' +
          obs.description +
          ' · Reagan National Airport, ' +
          time(obs.at * 1000) +
          ' ET'
        : 'Current conditions unavailable';
  }
  async function periods(key, seq) {
    const el = dialog.querySelector('#wx' + key);
    try {
      const result = await (await fetch('/api/' + key)).json();
      if (seq !== generation) return;
      const rows = result.data.filter((r) => Date.parse(r.end) > Date.now());
      if (!rows.length || Date.now() / 1000 - result.at > 10800) throw Error();
      const rain = (r) => (r.rain == null ? '' : h(r.rain) + '% precip.');
      if (key === 'hourly') {
        el.innerHTML = rows
          .slice(0, 12)
          .map(
            (r) =>
              `<div><small>${time(r.start)}</small><strong>${h(r.temp)}°</strong><span>${h(r.brief)}</span><small>${rain(r)}</small></div>`,
          )
          .join('');
      } else {
        el.innerHTML = rows
          .map(
            (r, i) =>
              `<details ${!i ? 'open' : ''}><summary><b>${h(r.label)}</b><span>${h(r.brief)}</span><strong>${h(r.temp)}°</strong></summary><p>${h(r.detail)}</p><small>${h(r.wind)} · ${rain(r)}</small></details>`,
          )
          .join('');
      }
      if (result.error) el.insertAdjacentHTML('afterbegin', '<small>Cached forecast</small>');
    } catch {
      el.textContent = 'Forecast unavailable. See the National Weather Service link below.';
    }
  }
  function open() {
    const now = new Date(),
      sun = SunCalc.getTimes(now, lat, lon),
      m = SunCalc.getMoonIllumination(now);
    const seq = ++generation;
    let loop = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    dialog.innerHTML = `<div class="bar"><h2 id="wxTitle">Washington, DC</h2><button id="wxClose">Close</button></div>
   <p id="wxObs"></p><div class="wxAstro"><span>↑ Sunrise ${time(sun.sunrise)}</span><span>↓ Sunset ${time(sun.sunset)}</span><span><svg width="19" height="19" viewBox="-10 -10 20 20">${moon(m, 8)}</svg> ${phaseName(m)} · ${Math.round(100 * m.fraction)}% lit</span></div>
   <h3>Next 12 hours · ET</h3><div id="wxhourly" tabindex="0">Loading…</div>
   <div class="wxGrid"><div><h3>Forecast · °F</h3><div id="wxforecast">Loading…</div></div>
   <div><div class="bar"><h3>Regional radar</h3><button id="wxLoop"></button></div>
   <img id="wxRadar" alt="National Weather Service radar for the Washington area">
   <a href="https://radar.weather.gov/station/KLWX/standard" target="_blank" rel="noopener">Interactive radar ↗</a></div></div>
   <a href="https://forecast.weather.gov/MapClick.php?lat=38.8895&amp;lon=-77.0353" target="_blank" rel="noopener">National Weather Service · Washington forecast ↗</a>`;
    const img = dialog.querySelector('img'),
      button = dialog.querySelector('#wxLoop');
    function showRadar() {
      button.textContent = loop ? 'Still image' : 'Play loop';
      img.src = loop ? '/radar-loop.gif' : '/radar.gif';
    }
    img.onerror = () => {
      if (loop) {
        loop = false;
        showRadar();
      } else {
        img.alt = 'Radar unavailable';
        button.hidden = true;
      }
    };
    button.onclick = () => {
      loop = !loop;
      showRadar();
    };
    dialog.querySelector('#wxClose').onclick = () => dialog.close();
    renderObs();
    flight?.then(renderObs);
    dialog.showModal();
    dialog.scrollTop = 0;
    periods('hourly', seq);
    periods('forecast', seq);
    showRadar();
  }
  dialog.onclose = () => {
    generation++;
    dialog.replaceChildren();
  };
  document.addEventListener('click', (e) => {
    if (e.target.closest('#wxOpen')) open();
  });
  return { tick };
})();
