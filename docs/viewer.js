const find = selector => document.querySelector(selector);
const menu = find('select');
const label = i => String(i + 1).padStart(2, '0');

pages.forEach(({title, id}, i) => {
  menu.add(new Option(label(i) + ' · ' + title, id));
  const a = document.createElement('a');
  a.href = '#' + id;
  a.setAttribute('aria-label', title);
  // The screenshots use a fixed 1400 × 880 CSS pixel viewport.
  a.style.top = (100 + 47.71875 * i) / 880 * 100 + '%';
  find('nav').append(a);
});
menu.onchange = () => location.hash = menu.value;

function show() {
  const i = Math.max(0, pages.findIndex(page => page.id === location.hash.slice(1)));
  const page = pages[i];
  const previous = pages[i - 1], next = pages[i + 1];
  document.title = page.title + ' · DaemonLab Home';
  menu.value = page.id;
  const src = 'docs/images/' + page.id + '.png';
  find('img').src = src;
  find('img').alt = page.alt;
  find('#full').href = src;
  find('#step').textContent = 'Screen ' + label(i) + ' / ' + pages.length;
  find('h1').textContent = page.title;
  find('h2').textContent = page.question;
  find('#detail').textContent = page.detail;
  find('#design').textContent = page.design;
  find('#related').href = '#' + page.related;
  find('#related').textContent = page.link + ' →';
  find('#sources').replaceChildren(Object.assign(document.createElement('span'), {textContent: 'Source code'}), ...page.sources.map(([label, path]) => {
    const anchor = document.createElement('a');
    anchor.href = 'https://github.com/jasondaemon/DaemonLabHome/blob/main/' + path;
    anchor.textContent = label + ' ↗';
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    return anchor;
  }));
  find('#back').textContent = previous ? '← Back' : '← Last';
  find('#back').href = '#' + (previous || pages.at(-1)).id;
  find('#next').textContent = next ? 'Next →' : 'Start again ↺';
  find('#next').href = '#' + (next || pages[0]).id;
  document.querySelectorAll('nav a').forEach((a, j) =>
    a.setAttribute('aria-current', i === j ? 'page' : 'false'));
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', show);
window.addEventListener('keydown', e => {
  if (e.target === menu || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.key === 'ArrowRight') find('#next').click();
  if (e.key === 'ArrowLeft') find('#back').click();
});
show();
