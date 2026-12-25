import { findByTitle } from './search.js';

const LABEL = { exact: 'عنوان دقیقاً یکی است', close: 'بسیار نزدیک', possible: 'شاید همین باشد؛ با دقت بررسی کنید', weak: 'شباهت کم' };
const TYPE = {
  'posted-content': 'پیش‌چاپ', 'proceedings-article': 'مقالهٔ همایش', 'book-chapter': 'فصل کتاب',
  book: 'کتاب', 'peer-review': 'گزارش داوری', report: 'گزارش', dissertation: 'پایان‌نامه',
  dataset: 'مجموعه‌داده', component: 'پیوست'
};
const ERROR = {
  short: 'دست‌کم چند واژه از عنوان را بنویسید.',
  rate: 'Crossref الان شلوغ است. کمی صبر کنید و دوباره امتحان کنید. این پیام به معنی «پیدا نشد» نیست.',
  network: 'جستجو انجام نشد (مشکل اینترنت یا Crossref). این پیام به معنی «پیدا نشد» نیست.'
};

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid.nodeType ? kid : document.createTextNode(kid));
  return e;
}

const out = h('div', { 'aria-live': 'polite' });
const input = h('textarea', { placeholder: 'عنوان مقاله را بنویسید یا بچسبانید', 'aria-label': 'عنوان مقاله', dir: 'auto' });
const go = h('button', { type: 'button', class: 'go' }, 'پیدا کردن DOI');
let token = 0; // ignore answers that arrive after a newer search was started

function card(r) {
  const copy = h('button', { type: 'button' }, 'کپی');
  let timer;
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(r.doi); copy.textContent = 'کپی شد'; }
    catch (e) { copy.textContent = 'خودتان انتخاب و کپی کنید'; }
    clearTimeout(timer);
    timer = setTimeout(() => (copy.textContent = 'کپی'), 1500);
  });
  const meta = [r.authors, r.journal, r.year].filter(Boolean).join(' · ');
  return h('div', { class: 'res' },
    h('span', { class: 'badge ' + r.match }, LABEL[r.match]),
    TYPE[r.type] ? h('span', { class: 'badge type' }, TYPE[r.type]) : null,
    h('div', { class: 't', dir: 'auto' }, r.title),
    meta ? h('div', { class: 'm', dir: 'auto' }, meta) : null,
    h('div', { class: 'doi' }, h('code', {}, r.doi), copy,
      h('a', { href: 'https://doi.org/' + encodeURI(r.doi).replace(/[#?]/g, encodeURIComponent), target: '_blank', rel: 'noopener noreferrer' }, 'باز کردن')));
}

async function run() {
  const mine = ++token;
  go.disabled = true;
  out.replaceChildren(h('div', { class: 'sub' }, 'در حال جستجو…'));
  const r = await findByTitle(input.value);
  if (mine !== token) return;
  go.disabled = false;
  out.replaceChildren();
  if (r.status === 'error') { out.append(h('div', { class: 'res' }, ERROR[r.error] || ERROR.network)); return; }
  if (!r.results.length) {
    out.append(h('div', { class: 'res' }, 'در Crossref چیزی پیدا نشد. بعضی منابع (کتاب، گزارش، مجله‌های قدیمی یا داخلی) DOI ندارند.'));
    return;
  }
  for (const x of r.results) out.append(card(x));
  out.append(h('p', { class: 'sub' }, 'پیش از استفاده از DOI، همیشه عنوان، نویسندگان و سال را با مقالهٔ خودتان مقایسه کنید.'));
}

go.addEventListener('click', run);
document.getElementById('app').append(
  h('div', { class: 'cafe-head' }, h('img', { src: 'cup.svg', alt: '' }), h('div', {}, h('h1', {}, 'یابندهٔ DOI'), h('div', { class: 'sub' }, 'عنوان مقاله را بنویسید تا DOI آن پیدا شود.'))), input, go, out,
  h('p', { class: 'sub' }, 'منبع داده: Crossref. فقط عنوانی که می‌نویسید فرستاده می‌شود و چیز دیگری ذخیره یا ارسال نمی‌شود.'));
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!go.disabled) run(); }
});
input.focus();
