const form = document.querySelector('form[role="search"]');
const input = form.querySelector('input');
const searchStatus = document.querySelector('main [role="status"]');
const results = document.getElementById('search-results');
const labels = JSON.parse(form.dataset.labels);
const portuguese = document.documentElement.lang === 'pt';

let generation = 0;
let timer;
let engine;

function clear() {
  window.clearTimeout(timer);
  generation++;
  results.replaceChildren();
  searchStatus.textContent = '';
}

function render(hit) {
  const url = new URL(hit.url, location.origin);
  if (url.origin !== location.origin || url.pathname.startsWith('/pt/') !== portuguese) return;
  const row = document.createElement('li');
  const link = document.createElement('a');
  link.href = url.pathname + url.hash;
  const title = document.createElement('h2');
  title.textContent = hit.meta.title || url.pathname;
  const excerpt = document.createElement('p');
  excerpt.className = 'copy';
  const parsed = new DOMParser().parseFromString(hit.excerpt, 'text/html');
  excerpt.append('… ');
  for (const node of parsed.body.childNodes) {
    if (node.nodeName === 'MARK') {
      const mark = document.createElement('mark');
      mark.textContent = node.textContent;
      excerpt.append(mark);
    } else {
      excerpt.append(node.textContent);
    }
  }
  excerpt.append(' …');
  link.append(title, excerpt);
  row.append(link);
  results.append(row);
}

async function search() {
  clear();
  const query = input.value.trim();
  if (!query) return;
  const current = generation;
  searchStatus.textContent = labels.loading;
  try {
    // Pagefind emits one index per HTML language and selects the current page's language.
    engine ??= import('/pagefind/pagefind.js');
    const response = await (await engine).search(query);
    if (current !== generation) return;
    const hits = await Promise.all(response.results.map((hit) => hit.data()));
    if (current !== generation) return;
    hits.forEach(render);
    const count = results.childElementCount;
    searchStatus.textContent = count
      ? count + ' ' + (count === 1 ? labels.single : labels.plural)
      : labels.none;
  } catch {
    if (current !== generation) return;
    engine = undefined;
    searchStatus.textContent = labels.error;
  }
}

input.addEventListener('input', () => {
  clear();
  timer = window.setTimeout(search, 200);
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  void search();
});
form.addEventListener('reset', () => {
  clear();
  input.focus();
});
form.hidden = false;
if (input.value) void search();
