'use strict';
let library, editing, selected, shown;
const editor = $('#editor');
const common = [
  'bookmark',
  'web',
  'home',
  'server',
  'server-network',
  'nas',
  'router-wireless',
  'access-point',
  'monitor',
  'database',
  'shield',
  'lock',
  'key',
  'dns',
  'cloud',
  'chart-line',
  'chart-bar',
  'speedometer',
  'lan',
  'harddisk',
  'folder',
  'folder-network',
  'code-tags',
  'git',
  'github',
  'docker',
  'kubernetes',
  'console',
  'application',
  'robot',
  'brain',
  'movie',
  'plex',
  'television',
  'music',
  'headphones',
  'play-circle',
  'youtube',
  'download',
  'camera',
  'cctv',
  'printer',
  'gamepad',
  'book',
  'tree',
  'earth',
  'map',
  'calendar',
  'clock',
  'bell',
];
const choice = (name) =>
  editing?.png && name === editing.icon ? editing : { path: library?.[name], name };
function drawIcons() {
  const q = $('#iconSearch')
    .value.trim()
    .toLowerCase()
    .replace(/^mdi[-:]/, '')
    .replaceAll(' ', '-');
  const all = Object.keys(library || {});
  let names = q
    ? all
        .filter((n) => n.includes(q))
        .sort((a, b) => Number(b.startsWith(q)) - Number(a.startsWith(q)))
    : [...new Set([selected, ...common, ...all])].filter((n) => Object.hasOwn(library || {}, n));
  if (editing?.png && !q) names.unshift(editing.icon);
  $('#choices').innerHTML = names
    .slice(0, shown)
    .map(
      (n) =>
        `<button type="button" data-icon="${h(n)}" title="${h(n)}" aria-label="${h(n)}" aria-pressed="${n === selected}">${bookmarkIcon(choice(n))}</button>`,
    )
    .join('');
  $('#iconCount').textContent = library
    ? `${Math.min(names.length, shown)} of ${names.length.toLocaleString()} icons`
    : 'Loading icons…';
  $('#moreIcons').hidden = names.length <= shown;
  $('#chosen').innerHTML = bookmarkIcon(choice(selected)) + ' ' + h(selected);
}
async function openEditor(item = null) {
  editing = item;
  selected = item?.icon || 'bookmark';
  shown = 60;
  $('#editorTitle').textContent = item ? 'Edit bookmark' : 'Add bookmark';
  $('#bmName').value = item?.name || '';
  $('#bmUrl').value = item?.url || '';
  $('#categories').innerHTML = [
    ...new Set([...links().map((l) => l.category), 'Hosted Apps', 'Other']),
  ]
    .sort()
    .map((c) => `<option value="${h(c)}"></option>`)
    .join('');
  $('#bmCategory').value = item?.category || filters.category || '';
  $('#iconSearch').value = '';
  $('#editError').textContent = '';
  $('#removeBookmark').hidden = !item;
  $('#saveBookmark').disabled = true;
  editor.showModal();
  $('#bmName').focus();
  drawIcons();
  $('#choices').scrollTop = 0;
  try {
    if (!library) {
      const r = await fetch('/icons.json');
      if (!r.ok) throw Error();
      library = await r.json();
    }
    drawIcons();
    $('#saveBookmark').disabled = false;
  } catch {
    $('#editError').textContent = 'Icon library unavailable. Reopen this form to retry.';
  }
}
$('#iconSearch').oninput = () => {
  shown = 60;
  drawIcons();
  $('#choices').scrollTop = 0;
};
$('#iconSearch').onkeydown = (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('#choices button')?.click();
  }
};
$('#moreIcons').onclick = () => {
  shown += 120;
  drawIcons();
};
$('#choices').onclick = (e) => {
  const n = e.target.closest('button')?.dataset.icon;
  if (n) {
    selected = n;
    $('#chosen').innerHTML = bookmarkIcon(choice(n)) + ' ' + h(n);
    $('#choices')
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.icon === n)));
  }
};
$('#cancelEdit').onclick = () => editor.close();
async function storeBookmark(remove = false) {
  const item = {
    name: $('#bmName').value.trim(),
    url: $('#bmUrl').value.trim(),
    category: $('#bmCategory').value.trim(),
    icon: selected,
    id: editing?.id,
    rev: editing?.rev,
    delete: remove,
  };
  $('#saveBookmark').disabled = true;
  $('#removeBookmark').disabled = true;
  $('#editError').textContent = '';
  try {
    const response = await fetch('/api/bookmarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Home-Edit': '1' },
      body: JSON.stringify(item),
    });
    if (response.status === 403) throw Error('Editing requires the home portal on the LAN or VPN.');
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Save failed');
    cache.directory = result;
    if (editing && favorites.includes(editing.name)) {
      favorites = remove
        ? favorites.filter((n) => n !== editing.name)
        : favorites.map((n) => (n === editing.name ? item.name : n));
      localStorage.setItem('homeFavorites', JSON.stringify(favorites));
    }
    editor.close();
    filters = {};
    render();
    $('#notice').textContent = remove
      ? 'Bookmark removed.'
      : `Saved ${item.name} in ${item.category}.`;
  } catch (e) {
    $('#editError').textContent = e.message;
  } finally {
    $('#saveBookmark').disabled = false;
    $('#removeBookmark').disabled = false;
  }
}
$('#bookmarkForm').onsubmit = (e) => {
  e.preventDefault();
  storeBookmark();
};
$('#removeBookmark').onclick = () => {
  if (editing && confirm('Remove “' + editing.name + '” for everyone?')) storeBookmark(true);
};
