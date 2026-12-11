'use strict';

const icons = {
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  books:'<path d="M4 20V5h4v15zm4 0V7h4v13zm5-13 4-2 4 14-4 1Z"/>',
  book:'<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14"/>',
  chart:'<path d="M4 4v16h16M8 16v-4m4 4V8m4 8v-6m4 6V5"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-14a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v1"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.5-3.3c-.9-1 .1-2.7 1.5-2.7h2c2 0 3-1.6 3-3.5C21 6.8 17.1 3 12 3Z"/><path d="M7 12h.01M9 8h.01M13 7h.01M17 10h.01"/>',
  search:'<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  heart:'<path d="M20.3 5.7a4.6 4.6 0 0 0-6.5 0L12 7.5l-1.8-1.8a4.6 4.6 0 1 0-6.5 6.5l8.3 8.2 8.3-8.2a4.6 4.6 0 0 0 0-6.5Z"/>',
  check:'<path d="m5 12 4 4 10-10"/>',
  edit:'<path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4"/>',
  activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  cloud:'<path d="M6 17a4 4 0 0 1-.4-8A6 6 0 0 1 17 10h.5a3.5 3.5 0 1 1 0 7H6Z"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.book}</svg>`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim().toLowerCase();
const integer = (value, max = 100000) => Math.min(max, Math.max(0, Math.trunc(Number(value) || 0)));
const dayStamp = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const shortDate = new Intl.DateTimeFormat('it', {day:'numeric', month:'short', year:'numeric'});
const displayDate = value => Number.isFinite(new Date(value).valueOf()) ? shortDate.format(new Date(value)) : '';
function apiUrl(path) {
  const [endpoint, parameters] = path.split('?');
  const url = new URL('./api/segnalibro',location.href);
  const query = new URLSearchParams(parameters);
  query.set('endpoint',endpoint);
  url.search = query.toString();
  return url.href;
}

const signIn = '<button type="button" class="button primary" data-action="login">Accedi con Google</button>';
const number = new Intl.NumberFormat('it', {maximumFractionDigits:1});
const genreName = id => GENRES.find(genre => genre[0] === id)?.[1] || '';
const isReading = entry => ['reading','rereading'].includes(entry.status);
const fresh = () => ({theme:'atelier', goal:0, alias:'', entries:[], events:[], collections:[]});
const catalog = new Map([...SHELF,...EBOOKS].map(book => [book.id, book]));
const details = new Map();
const bookHref = id => `#libro/${encodeURIComponent(id)}`;
const names = {home:'Esplora', catalogo:'Catalogo', libreria:'La mia libreria', diario:'Diario e statistiche', community:'Community', aspetto:'Impostazioni'};
const content = document.querySelector('#content');
const dialog = document.querySelector('#modal');
const coverSource = url => /^https:\/\/covers\.openlibrary\.org\/[\w./?=&%-]+$|^\.\/assets\/\d{13}\.jpg$/.test(url) ? url : '';
const bookSource = url => /^https:\/\/openlibrary\.org\/[\w./-]+$|^https:\/\/www\.gutenberg\.org\/ebooks\/\d+$/.test(url) ? url : '';
const color = value => /^#[0-9a-f]{6}$/i.test(value) ? value : '#426657';
let slot = 'segnalibro.dispositivo';
let envelope = loadLocal(slot);
let state = envelope.data;
let account = null;
let authAvailable = false;
let firebaseSession;
let authSetup;
let cloudStatus = 'opening';
let conflict = null;
let workingSync = false;
let modified = 0;
let route = 'home';
let bookRouteId = '';
let bookReturnRoute = 'catalogo';
let discoverGenre = '';
let collectionFilter = '';
let libraryFilter = '';
let libraryQuery = '';
let librarySort = 'recent';
let search = {query:'', genre:'', language:'', page:1, mode:'catalogo', books:[], count:0, more:false, explicit:false, waiting:false, error:'', key:0};
let community = {feed:[], state:'idle', following:false};
let toastTimer;
let dialogTrigger;

function sanitizeBook(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.title !== 'string' || !raw.title.trim()) return null;
  return {
    id: raw.id.slice(0, 100), title: raw.title.trim().slice(0, 260), author: String(raw.author || 'Autore non indicato').slice(0, 180),
    pages: integer(raw.pages), year: integer(raw.year, 9999), genre: genreName(raw.genre) ? raw.genre : '',
    cover: coverSource(raw.cover || ''), source: bookSource(raw.source || ''), color: color(raw.color),
    description: String(raw.description || '').slice(0, 6000), isbn: String(raw.isbn || '').slice(0, 18), editions:integer(raw.editions)
  };
}

function sanitizeState(input) {
  if (!input || !Array.isArray(input.entries) || !Array.isArray(input.events)) throw new Error('Formato del backup non valido.');
  const collections = Array.isArray(input.collections) ? [...new Set(input.collections.filter(item => typeof item === 'string').map(item => item.trim().slice(0, 50)).filter(Boolean))].slice(0, 80) : [];
  const entries = [];
  const seen = new Set();
  for (const raw of input.entries.slice(0, 3000)) {
    const book = sanitizeBook(raw?.book);
    if (!book || !book.id || seen.has(book.id) || !Object.hasOwn(STATUSES, raw.status)) continue;
    seen.add(book.id);
    entries.push({
      book, status:raw.status, progress:integer(raw.progress, book.pages || 100000), score:Math.min(10, Math.max(0, Number(raw.score) || 0)),
      notes:String(raw.notes || '').slice(0, 2500), favorite:raw.favorite === true,
      started:/^\d{4}-\d{2}-\d{2}$/.test(raw.started) ? raw.started : '', finished:/^\d{4}-\d{2}-\d{2}$/.test(raw.finished) ? raw.finished : '',
      collections:Array.isArray(raw.collections) ? collections.filter(name => raw.collections.includes(name)) : [],
      updated:integer(raw.updated, Number.MAX_SAFE_INTEGER)
    });
  }
  const events = input.events.slice(0, 180).filter(event => event && typeof event.text === 'string' && typeof event.title === 'string' && typeof event.at === 'number').map(event => ({
    text:event.text.slice(0, 100), title:event.title.slice(0, 260), at:integer(event.at, Number.MAX_SAFE_INTEGER)
  }));
  return {theme:Object.hasOwn(THEMES,input.theme) ? input.theme : 'atelier', goal:integer(input.goal,500), alias:String(input.alias || '').trim().slice(0, 40), collections, entries, events};
}

function loadLocal(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved?.data) return {data:sanitizeState(saved.data), version:integer(saved.version, Number.MAX_SAFE_INTEGER), pending:saved.pending === true};
  } catch (error) { console.info(error.message); }
  return {data:fresh(), version:0, pending:false};
}

function saveLocal() {
  try { localStorage.setItem(slot, JSON.stringify(envelope)); }
  catch { announce('Il browser non ha salvato una copia locale. Puoi esportare un backup.'); }
}

function updateState() {
  modified += 1;
  envelope.pending = true;
  saveLocal();
  render();
  if (account) sync();
}

async function request(path, method = 'GET', body) {
  const headers = {};
  const options = {method, headers, signal:AbortSignal.timeout(12000)};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  if (/^(library|community)(\?|$)/.test(path)) {
    const token = await firebaseSession?.token();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(apiUrl(path), options);
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Servizio non disponibile.');
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Servizio non disponibile.'), {status:response.status, result});
  return result;
}

function configureAuth() {
  authSetup ??= request('config').then(async ({firebase}) => {
    if (!firebase) return;
    const {createSession} = await import('./firebase-sdk/session.js');
    firebaseSession = createSession(firebase);
    await firebaseSession.ready;
    authAvailable = true;
  }).catch(error => { authSetup = undefined; throw error; });
  return authSetup;
}

async function connect() {
  if (!/^https?:$/.test(location.protocol)) { cloudStatus = 'local'; return; }
  try {
    await configureAuth();
    const remote = await request('library');
    if (!remote.account) { cloudStatus = 'local'; render(); return; }
    account = remote.account;
    slot = `segnalibro.${account.slot}`;
    const accountCopy = loadLocal(slot);
    const deviceCopy = envelope;
    envelope = accountCopy;
    if (remote.version && !accountCopy.pending) envelope = {version:remote.version, data:sanitizeState(remote.data), pending:false};
    if (!remote.version && !accountCopy.pending && deviceCopy.pending) envelope = {...deviceCopy, version:0};
    state = envelope.data;
    if (envelope.pending && envelope.version !== remote.version) conflict = remote;
    cloudStatus = conflict ? 'conflict' : envelope.pending ? 'pending' : 'synced';
    saveLocal();
    render();
    if (envelope.pending && !conflict) sync();
    if (route === 'community') refreshCommunity();
  } catch { cloudStatus = 'local'; render(); }
}

async function sync() {
  if (!account || workingSync || conflict || !envelope.pending) return;
  workingSync = true;
  cloudStatus = 'pending';
  try {
    const snapshot = modified;
    const result = await request('library', 'PUT', {version:envelope.version, data:state});
    envelope.version = result.version;
    envelope.pending = modified !== snapshot;
    cloudStatus = envelope.pending ? 'pending' : 'synced';
    saveLocal();
    workingSync = false;
    if (envelope.pending) sync();
  } catch (error) {
    workingSync = false;
    if (error.status === 409) {
      conflict = error.result;
      cloudStatus = 'conflict';
    } else cloudStatus = 'error';
  }
  if (route === 'aspetto' && !dialog.open) render();
}

function routeFromHash() {
  if (bookIdFromHash()) return 'libro';
  const value = location.hash.slice(1).split('?')[0];
  return Object.hasOwn(names, value) ? value : 'home';
}

function bookIdFromHash() {
  if (!location.hash.startsWith('#libro/')) return '';
  try {
    const id = decodeURIComponent(location.hash.slice('#libro/'.length));
    return id.length <= 100 ? id : '';
  } catch { return ''; }
}

function go(next, moveFocus = true) {
  if (!Object.hasOwn(names, next)) return;
  if (routeFromHash() !== next) history.pushState(null, '', `#${next}`);
  changeRoute(next, moveFocus);
}

function openBook(id) {
  if (['home','catalogo','libreria'].includes(route)) bookReturnRoute = route;
  if (bookIdFromHash() !== id) history.pushState(null,'',bookHref(id));
  changeRoute('libro',true);
}

function changeRoute(next, moveFocus) {
  const nextBook = next === 'libro' ? bookIdFromHash() : '';
  const changed = route !== next || bookRouteId !== nextBook;
  route = next;
  bookRouteId = nextBook;
  render();
  if (changed) {
    window.scrollTo(0, 0);
    if (moveFocus) content.focus({preventScroll:true});
  }
  if (route === 'community' && changed) refreshCommunity();
  if (route === 'libro') loadBookDetails(bookRouteId);
}

function navItem(id, symbol, mobile) {
  return `<a class="nav-link" href="#${id}" data-go="${id}" title="${names[id]}" aria-label="${names[id]}" ${route === id ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${escape(mobile || names[id])}</span></a>`;
}

function renderFrame() {
  const previous = document.querySelector('#global-query')?.value;
  const label = state.alias || 'Il mio profilo';
  document.querySelector('#sidebar').innerHTML = `
    <a class="brand" href="#home" data-go="home" aria-label="Segnalibro"><img alt="" src="./assets/mark.svg"><span>Segnalibro</span></a>
    <nav class="nav-list" aria-label="Menu principale">${navItem('home','compass')}${navItem('libreria','books','Libreria')}${navItem('diario','chart','Diario')}${navItem('community','people')}</nav>
    <div class="side-bottom"><button class="nav-link" data-action="appearance" title="Aspetto" aria-label="Aspetto">${icon('palette')}<span>Aspetto</span></button>
    <a class="nav-link profile-link" href="#aspetto" data-go="aspetto" title="${escape(label)}" aria-label="Impostazioni del profilo"><span class="avatar">${state.alias ? escape([...state.alias][0]) : icon('book')}</span><span>${escape(label)}<small>${account ? 'Account Google' : 'Libreria personale'}</small></span></a></div>`;
  if (document.querySelector('#topbar').childElementCount) return;
  document.querySelector('#topbar').innerHTML = `
    <a class="mobile-brand" href="#home" data-go="home" aria-label="Segnalibro"><img alt="" src="./assets/mark.svg"></a>
    <form class="global-search" id="global-form" role="search"><button aria-label="Cerca" type="submit">${icon('search')}</button><input id="global-query" name="q" type="search" maxlength="150" autocomplete="off" placeholder="Cerca titolo, autore o ISBN" aria-label="Cerca titolo, autore o ISBN" value="${escape(previous || '')}"><kbd aria-hidden="true">/</kbd></form>
    <button class="icon-button mobile-appearance" data-action="appearance" aria-label="Aspetto">${icon('palette')}</button>
    <button class="button primary" data-action="add" aria-label="Aggiungi libro">${icon('plus')}<span class="add-label">Aggiungi libro</span></button>`;
}

function render() {
  document.documentElement.dataset.theme = state.theme;
  renderFrame();
  const title = route === 'libro' ? bookFor(bookRouteId)?.title || 'Scheda libro' : names[route];
  document.title = route === 'home' ? 'Segnalibro — Il tuo diario di lettura' : `${title} · Segnalibro`;
  const pages = {home:homePage, catalogo:catalogPage, libreria:libraryPage, diario:diaryPage, community:communityPage, aspetto:settingsPage, libro:bookPage};
  content.innerHTML = pages[route]();
}

function cover(book, eager = false) {
  const src = coverSource(book.cover || '');
  return `<span class="cover" style="--cover-color:${color(book.color)}" aria-hidden="true"><span class="cover-text">${icon('book')}${escape(book.title)}</span>${src ? `<img alt="" src="${escape(src)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : ''}</span>`;
}

function bookCard(book, eager = false) {
  const entry = entryFor(book.id);
  const link = `href="${escape(bookHref(book.id))}" data-book="${escape(book.id)}"`;
  return `<article class="book"><div class="book-cover-area"><a class="book-open" ${link} aria-label="Scheda di ${escape(book.title)}">${cover(book, eager)}</a>
    <button class="icon-button quick-add" data-book="${escape(book.id)}" data-edit="true" aria-label="${entry ? 'Modifica' : 'Aggiungi'} ${escape(book.title)}" title="${entry ? 'Modifica' : 'Aggiungi alla libreria'}">${icon(entry ? 'check' : 'plus')}</button></div>
    <a class="book-open" ${link}><h3>${escape(book.title)}</h3><p>${escape(book.author)}</p></a>${entry ? `<span class="status-text">${escape(STATUSES[entry.status])}</span>` : ''}</article>`;
}

function entryFor(id) { return state.entries.find(entry => entry.book.id === id); }
function bookFor(id) { return entryFor(id)?.book || catalog.get(id); }
function button(text, action, kind = '', symbol = '') { return `<button type="button" class="button ${kind}" data-action="${action}">${symbol ? icon(symbol) : ''}${text}</button>`; }
function empty(title, detail, action = '', symbol = 'book') {
  return `<div class="empty"><div class="mini-decor">${icon(symbol)}</div><h3>${title}</h3><p>${detail}</p>${action}</div>`;
}
function heading(title, detail, controls = '') {
  return `<div class="page-head"><div><h1>${title}</h1>${detail ? `<p>${detail}</p>` : ''}</div>${controls}</div>`;
}

function bookPage() {
  const book = bookFor(bookRouteId);
  const entry = entryFor(bookRouteId);
  const metadata = details.get(bookRouteId);
  const returnLabel = {home:'Torna a Esplora',catalogo:'Torna al catalogo',libreria:'Torna alla libreria'}[bookReturnRoute];
  const back = `<a class="text-link details-back" href="#${bookReturnRoute}" data-go="${bookReturnRoute}">${returnLabel}</a>`;
  if (!book) {
    const title = metadata?.status === 'loading' ? 'Caricamento della scheda…' : 'Libro non trovato';
    const message = metadata?.status === 'error' ? metadata.message : '';
    const retry = metadata?.retry ? button('Riprova','retry-book','quiet') : '';
    return `${back}${heading(title)}${metadata?.status === 'loading' ? '<p class="subtle" role="status">Recupero i dati del libro.</p>' : empty('Scheda non disponibile',escape(message || 'Prova a cercare il libro nel catalogo.'),retry)}`;
  }
  const readingAction = entry ? 'Modifica lettura' : 'Aggiungi alla libreria';
  const description = book.description || metadata?.description || '';
  const progress = entry && (entry.progress || isReading(entry)) ? `<div class="details-progress"><span>${readSummary(entry)}</span>${entry.book.pages ? `<progress aria-label="Avanzamento" value="${entry.progress}" max="${entry.book.pages}"></progress>` : ''}</div>` : '';
  const source = book.id.startsWith('pg:') ? 'Project Gutenberg' : book.source ? 'Open Library' : '';
  const ebook = source === 'Project Gutenberg' ? bookSource(book.source || '') : '';
  const editions = book.editions || catalog.get(book.id)?.editions;
  const rows = [
    ['Prima pubblicazione',book.year],['Pagine',book.pages],['Genere',genreName(book.genre)],['ISBN',book.isbn],
    ['Edizioni nel catalogo',editions && number.format(editions)],['Fonte',source]
  ].filter(([,value]) => value);
  const subjects = metadata?.subjects?.length ? `<div class="detail-subjects"><h3>Argomenti</h3><ul>${metadata.subjects.map(subject => `<li class="tag">${escape(subject)}</li>`).join('')}</ul></div>` : '';
  const synopsis = description ? `<p class="details-description">${escape(description.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g,'$1'))}</p>`
    : metadata?.status === 'loading' ? '<p role="status">Caricamento della trama…</p>'
    : metadata?.status === 'error' ? `<p>${escape(metadata.message)}</p>${metadata.retry ? button('Riprova','retry-book','quiet') : ''}` : '<p>La trama non è disponibile per questo libro.</p>';
  return `${back}<article class="details-page" aria-labelledby="details-title"><header class="details-hero">
    <div class="details-cover">${cover(book,true)}</div><div class="details-intro"><h1 id="details-title">${escape(book.title)}</h1>
    <p class="details-author">${escape(book.author)}</p>
    <div class="details-tags">${genreName(book.genre) ? `<span class="tag">${genreName(book.genre)}</span>` : ''}${entry ? `<span class="tag">${STATUSES[entry.status]}</span>` : ''}${entry?.score ? `<span class="tag">Voto ${number.format(entry.score)}/10</span>` : ''}${entry?.favorite ? `<span class="tag">${icon('heart')} Preferito</span>` : ''}</div>
    <div class="button-row"><button class="button primary" data-book="${escape(book.id)}" data-edit="true">${icon(entry ? 'edit' : 'plus')} ${readingAction}</button>${ebook ? `<a class="button" href="${escape(ebook)}" target="_blank" rel="noopener">Leggi l’ebook su Project Gutenberg</a>` : ''}</div>${progress}</div></header>
    <div class="details-sections"><section class="panel details-section" aria-labelledby="synopsis-title"><h2 id="synopsis-title">Trama</h2>${synopsis}${subjects}</section>
    <section class="panel details-section" aria-labelledby="bibliography-title"><h2 id="bibliography-title">Dati del libro</h2>
    ${rows.length ? `<dl class="details-data">${rows.map(([label,value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : '<p>Nessun altro dato disponibile.</p>'}</section></div></article>`;
}

async function loadBookDetails(id) {
  if (!id || details.has(id)) return;
  const workId = /^ol:(OL\d{1,12}W)$/.exec(id)?.[1];
  const ebookId = /^pg:(\d{1,9})$/.exec(id)?.[1];
  const book = bookFor(id);
  if (!workId && (!ebookId || book)) return;
  const showLatest = () => { if (route === 'libro' && bookRouteId === id) render(); };
  details.set(id,{status:'loading'});
  showLatest();
  try {
    if (workId && !book) {
      const {books:[item]} = await request(`books?work=${workId}`);
      const found = sanitizeBook(item);
      if (!found || found.id !== id) {
        details.set(id,{status:'error',message:'Il libro non è presente nel catalogo.'});
        showLatest();
        return;
      }
      catalog.set(id,found);
      showLatest();
    }
    const result = await request(workId ? `work?id=${workId}` : `work?ebook=${ebookId}`);
    if (ebookId) {
      const found = sanitizeBook(result.book);
      if (found?.id === id) catalog.set(id,found);
    }
    details.set(id,{status:'ready',description:result.description || '',subjects:Array.isArray(result.subjects) ? result.subjects : []});
  } catch (error) {
    details.set(id,{status:'error',message:error.status === 404 ? 'La scheda non è più disponibile nel catalogo.' : 'I dettagli del catalogo sono temporaneamente indisponibili.',retry:error.status !== 404});
  }
  showLatest();
}

function readSummary(entry) {
  return `${entry.progress} ${entry.book.pages ? `/ ${entry.book.pages} ` : ''}pagine`;
}

function readingPanel() {
  const entries = state.entries.filter(isReading).sort((a,b) => b.updated - a.updated).slice(0,3);
  return `<section class="panel"><div class="panel-head"><h2>In lettura</h2>${icon('book')}</div>${entries.length ? entries.map(entry => `
    <div class="mini-entry">${cover(entry.book)}<div class="grow"><a class="book-open" href="${escape(bookHref(entry.book.id))}" data-book="${escape(entry.book.id)}"><strong>${escape(entry.book.title)}</strong></a><p>${readSummary(entry)}</p>
    ${entry.book.pages ? `<progress aria-label="Avanzamento" value="${entry.progress}" max="${entry.book.pages}"></progress>` : ''}</div><button class="icon-button" data-book="${escape(entry.book.id)}" data-edit="true" title="Aggiorna avanzamento" aria-label="Aggiorna ${escape(entry.book.title)}">${icon('edit')}</button></div>`).join('') : '<p>Quando inizi un libro, puoi aggiornare il tuo avanzamento da qui.</p>'}
    <button class="text-link" ${entries.length ? 'data-go="libreria"' : 'data-action="add"'}>${entries.length ? 'Apri la libreria' : 'Aggiungi una lettura'}</button></section>`;
}

function goalPanel() {
  const year = new Date().getFullYear();
  const count = state.entries.filter(entry => entry.finished.startsWith(`${year}-`)).length;
  const percentage = state.goal ? Math.min(100, 100 * count / state.goal) : 0;
  return `<section class="panel"><div class="panel-head"><h2>Obiettivo ${year}</h2>${icon('target')}</div><div class="goal-row">
    <div class="goal-ring" style="--progress:${percentage}%" aria-hidden="true"><span>${state.goal ? `${Math.round(percentage)}%` : icon('target')}</span></div>
    <div><p>${state.goal ? `${count} di ${state.goal} libri terminati` : 'Quanti libri vuoi leggere quest’anno?'}</p><button class="text-link" data-action="goal">${state.goal ? 'Modifica obiettivo' : 'Imposta un obiettivo'}</button></div></div></section>`;
}

function homePage() {
  const favoriteGenre = [...state.entries].sort((a,b) => b.score - a.score).find(entry => entry.book.genre && (entry.favorite || entry.score >= 8))?.book.genre;
  const suggested = favoriteGenre ? [...SHELF].sort((a,b) => (b.genre === favoriteGenre) - (a.genre === favoriteGenre)) : SHELF;
  const featured = (discoverGenre ? SHELF.filter(book => book.genre === discoverGenre) : suggested).slice(0,4);
  const classics = SHELF.filter(book => book.genre === 'classici');
  return `<section class="hero"><div><h1>La tua prossima<br><em>grande lettura.</em></h1><p>Tieni il segno delle letture di oggi e trova il prossimo libro da aprire.</p><button class="button" data-action="browse">${icon('compass')} Esplora il catalogo</button></div></section>
  <div class="discovery"><div><section class="shelf-section" aria-labelledby="featured"><div class="section-head"><h2 id="featured">Scelti per te</h2><button class="text-link" data-action="browse">Tutto il catalogo</button></div>
  <div class="chips" aria-label="Generi">${[['','Tutti'],...GENRES].map(([id,label]) => `<button class="chip" data-genre="${id}" aria-pressed="${discoverGenre === id}">${label}</button>`).join('')}</div>
  <div class="books">${featured.map(book => bookCard(book,true)).join('')}</div></section>
  <section class="shelf-section" aria-labelledby="classici"><div class="section-head"><h2 id="classici">Classici da riscoprire</h2><button class="text-link" data-action="classics">Vedi i classici</button></div><div class="books">${classics.map(book => bookCard(book)).join('')}</div></section></div>
  <aside class="side-panels" aria-label="Riepilogo letture">${readingPanel()}${goalPanel()}</aside></div>`;
}

const options = (values, selected) => values.map(([value, name]) => `<option value="${escape(value)}" ${value === selected ? 'selected' : ''}>${escape(name)}</option>`).join('');

function catalogPage() {
  const active = search.explicit && (search.query || search.genre || search.language || search.mode === 'ebook');
  const shelf = search.genre ? SHELF.filter(book => book.genre === search.genre) : SHELF;
  const books = active ? search.books : shelf;
  const page = search.page;
  const pagination = active && !search.waiting && !search.error && (page > 1 || search.more) ? `<div class="button-row pagination" aria-label="Paginazione"><button class="button" data-action="previous" ${page <= 1 ? 'disabled' : ''}>Precedente</button><button class="button" data-action="next" ${!search.more ? 'disabled' : ''}>Successiva</button><span class="subtle">Pagina ${page}</span></div>` : '';
  const external = search.mode === 'ebook' ? `https://www.gutenberg.org/ebooks/search/?query=${encodeURIComponent(search.query)}` : `https://openlibrary.org/search?q=${encodeURIComponent(search.query)}`;
  return `${heading('Catalogo','Cerca un titolo, prova un genere o scopri gli ebook di Project Gutenberg.')}
  <form class="toolbar" id="catalog-form" role="search">
    <label class="field grow">Titolo, autore o ISBN<input type="search" name="q" value="${escape(search.query)}" maxlength="150"></label>
    <label class="field">Origine<select name="mode">${options([['catalogo','Open Library'],['ebook','Ebook Gutenberg']],search.mode)}</select></label>
    <label class="field">Genere<select name="genre">${options([['','Tutti'],...GENRES],search.genre)}</select></label>
    <label class="field">Lingua<select name="language">${options([['','Tutte'],['it','Italiano'],['en','Inglese'],['fr','Francese'],['es','Spagnolo'],['de','Tedesco']],search.language)}</select></label>
    <button class="button primary">${icon('search')} Cerca</button>
  </form>
  <div aria-live="polite">${search.waiting ? '<p class="inline-alert">Ricerca in corso…</p>' : ''}${search.error ? `<p class="inline-alert">${escape(search.error)}${search.mode === 'ebook' && books.length ? ' Qui sotto trovi una selezione di ebook di Project Gutenberg.' : ''} <a class="text-link" href="${escape(external)}" target="_blank" rel="noopener">Apri il catalogo della fonte</a></p>` : ''}
  ${!search.waiting && books.length ? `<p class="result-meta">${active && !search.error ? `${number.format(search.count)} risultati · ${search.mode === 'ebook' ? 'Project Gutenberg via Gutendex' : 'Open Library'}` : `${books.length} titoli nella selezione`}</p>` : ''}</div>
  ${books.length ? `<div class="books full">${books.map(book => bookCard(book)).join('')}</div>` : search.waiting ? '' : empty('Nessun libro da mostrare', 'Prova un’altra ricerca o inserisci un libro a mano.', button('Inserisci a mano','manual','quiet','plus'),'search')}
  ${pagination}`;
}

function matches(book, query) {
  const words = normalize(query).split(' ').filter(Boolean);
  const text = normalize(`${book.title} ${book.author} ${book.isbn || ''}`);
  return words.every(word => text.includes(word)) || Boolean(book.isbn && query.replace(/\D/g,'') === book.isbn);
}

function similarCatalogBook(book) {
  if (!book) return null;
  return SHELF.find(item => (book.isbn && book.isbn === item.isbn) || (normalize(item.title) === normalize(book.title) && normalize(item.author) === normalize(book.author)));
}

async function findBooks(page = 1) {
  search.page = page;
  search.books = [];
  search.count = 0;
  search.more = false;
  search.error = '';
  const key = ++search.key;
  if ((!search.explicit || (!search.query && !search.language && !search.genre)) && search.mode === 'catalogo') { search.waiting = false; render(); return; }
  search.waiting = true;
  render();
  const params = new URLSearchParams({q:search.query, genre:search.genre, lang:search.language, page:String(page), source:search.mode});
  try {
    const result = await request(`books?${params}`);
    if (key !== search.key) return;
    search.books = [...new Map(result.books.map(sanitizeBook).filter(Boolean).map(book => {
      const selected = similarCatalogBook(book) || book;
      catalog.set(selected.id, selected);
      return [selected.id, selected];
    })).values()];
    search.count = result.count;
    search.more = result.more;
  } catch (error) {
    if (key !== search.key) return;
    search.error = `${error.message === 'Servizio non disponibile.' ? 'La ricerca online è temporaneamente indisponibile.' : error.message}`;
    const fallback = search.mode === 'ebook' ? EBOOKS : search.language ? [] : SHELF;
    search.books = fallback.filter(book => (!search.genre || book.genre === search.genre) && (!search.language || book.language === search.language) && matches(book, search.query));
  }
  search.waiting = false;
  if (route === 'catalogo') render();
}

function libraryRows() {
  const filtered = state.entries.filter(entry => (!libraryFilter || (libraryFilter === 'favorite' ? entry.favorite : entry.status === libraryFilter)) && (!collectionFilter || entry.collections.includes(collectionFilter)) && matches(entry.book, libraryQuery));
  filtered.sort((a,b) => ({title:() => a.book.title.localeCompare(b.book.title,'it'), score:() => b.score - a.score, progress:() => b.progress - a.progress, recent:() => b.updated - a.updated})[librarySort]());
  if (!filtered.length) return empty(state.entries.length ? 'Nessun libro corrispondente' : 'La tua libreria è vuota', state.entries.length ? 'Prova a cambiare i filtri.' : 'Aggiungi il libro che stai leggendo o il primo della tua lista dei desideri.', !state.entries.length ? button('Aggiungi un libro','add','primary','plus') : '');
  return `<div class="library-grid">${filtered.map(entry => `<article class="list-item">${cover(entry.book)}<div class="grow"><a class="book-open" href="${escape(bookHref(entry.book.id))}" data-book="${escape(entry.book.id)}"><strong class="trim">${escape(entry.book.title)}</strong></a><p class="trim">${escape(entry.book.author)} · ${STATUSES[entry.status]}${entry.score ? ` · ${number.format(entry.score)}/10` : ''}</p>${entry.progress || isReading(entry) ? `<p>${readSummary(entry)}</p>` : ''}${entry.book.pages && entry.progress ? `<progress aria-label="Avanzamento" value="${entry.progress}" max="${entry.book.pages}"></progress>` : ''}</div><button class="icon-button" data-book="${escape(entry.book.id)}" data-edit="true" aria-label="Modifica ${escape(entry.book.title)}">${icon('edit')}</button></article>`).join('')}</div>`;
}

function libraryPage() {
  const statuses = [['','Tutti'], ...Object.entries(STATUSES), ['favorite','Preferiti']];
  return `${heading('La mia libreria','Tieni il segno e organizza le tue letture in collezioni.',button('Aggiungi libro','add','primary','plus'))}
    <div class="chips" aria-label="Filtra per stato">${statuses.map(([id,label]) => {
      const count = state.entries.filter(entry => !id || (id === 'favorite' ? entry.favorite : entry.status === id)).length;
      return `<button class="chip" data-status="${id}" aria-pressed="${libraryFilter === id}">${label} · ${count}</button>`;
    }).join('')}</div>
    <div class="toolbar"><label class="field grow">Cerca nella libreria<input id="library-query" type="search" value="${escape(libraryQuery)}" maxlength="150"></label>
    <label class="field">Ordina per<select id="library-sort">${options([['recent','Ultima modifica'],['title','Titolo'],['score','Voto'],['progress','Pagine lette']],librarySort)}</select></label>
    <label class="field">Collezione<select id="collection-filter">${options([['','Tutte'],...state.collections.map(name => [name,name])],collectionFilter)}</select></label>
    ${button('Collezioni','collection','', 'plus')}</div><div id="library-rows">${libraryRows()}</div>`;
}

function bars(data) {
  const max = Math.max(1, ...data.map(([,value]) => value));
  return `<div class="bars">${data.map(([label,value]) => `<div class="bar-row"><span>${escape(label)}</span><progress aria-label="${escape(label)}" max="${max}" value="${value}"></progress><span>${value}</span></div>`).join('')}</div>`;
}

function diaryPage() {
  const table = state.entries;
  const scored = table.filter(entry => entry.score > 0);
  const sum = table.reduce((total, entry) => total + entry.progress, 0);
  const cards = [[table.filter(entry => entry.status === 'done').length,'Libri letti'],[sum,'Pagine registrate'],[table.filter(isReading).length,'In corso'],[scored.length ? number.format(scored.reduce((total,entry) => total + entry.score,0) / scored.length) : '—','Voto medio / 10']];
  const statusBars = Object.entries(STATUSES).map(([id,name]) => [name,table.filter(entry => entry.status === id).length]);
  const genreBars = GENRES.map(([id,name]) => [name,table.filter(entry => entry.book.genre === id).length]).filter(([,count]) => count > 0).sort((a,b) => b[1] - a[1]);
  return `${heading('Diario e statistiche','Rivedi i tuoi progressi, le ultime attività e i generi che leggi.')}
    <div class="stat-grid">${cards.map(([value,label]) => `<div class="panel stat"><strong>${typeof value === 'number' ? number.format(value) : value}</strong><p>${label}</p></div>`).join('')}</div>
    <div class="data-grid"><section class="panel"><div class="panel-head"><h2>Stato delle letture</h2></div>${bars(statusBars)}</section>
    <section class="panel"><div class="panel-head"><h2>Generi in libreria</h2></div>${genreBars.length ? bars(genreBars) : '<p>I generi compariranno dopo aver aggiunto dei libri alla libreria.</p>'}</section></div>
    <div class="data-grid"><section class="panel"><div class="panel-head"><h2>Attività recente</h2>${icon('activity')}</div>${state.events.length ? `<ul class="activity">${state.events.slice(0,30).map(event => `<li><div class="grow"><strong>${escape(event.title)}</strong><p>${escape(event.text)}</p></div><time datetime="${new Date(event.at).toISOString()}">${displayDate(event.at)}</time></li>`).join('')}</ul>` : '<p>I tuoi aggiornamenti appariranno qui.</p>'}</section>${goalPanel()}</div>`;
}

function communityPage() {
  const actions = account ? `<div class="chips community-tools"><button class="chip" data-action="all-feed" aria-pressed="${!community.following}">Tutti</button><button class="chip" data-action="following" aria-pressed="${community.following}">Seguiti</button></div>` : '';
  const rows = `<ul class="activity panel">${community.feed.map(post => `<li><span class="avatar">${escape([...post.alias][0])}</span><div class="grow"><strong>${escape(post.alias)}</strong><p>${escape(STATUSES[post.status] || '')} · ${escape(post.title)}</p><p>${post.progress ? `${integer(post.progress)} pagine` : ''}${post.score ? ` ${post.progress ? '· ' : ''}${number.format(post.score)}/10` : ''}</p></div><time datetime="${escape(post.at)}">${displayDate(post.at)}</time>
    <button class="button ${post.liked ? 'quiet' : ''}" data-social="like" data-id="${escape(post.id)}" aria-label="${post.liked ? 'Togli' : 'Aggiungi'} mi piace" aria-pressed="${post.liked}">${icon('heart')} ${integer(post.likes)}</button>
    ${post.mine ? `<button class="icon-button" data-social="delete" data-id="${escape(post.id)}" aria-label="Rimuovi aggiornamento">${icon('close')}</button>` : `<button class="button" data-social="follow" data-id="${escape(post.profile)}" aria-pressed="${post.followed}">${post.followed ? 'Seguito' : 'Segui'}</button>`}</li>`).join('')}</ul>`;
  return `${heading('Community','Condividi gli aggiornamenti di lettura e segui i lettori che ti interessano.',account ? button('Condividi una lettura','publish','primary','plus') : '')}${actions}
    ${!account ? (authAvailable ? empty('Accedi alla Community','Accedi per condividere aggiornamenti di lettura e seguire altri lettori.',signIn,'people') : empty('Community da attivare','La Community sarà disponibile dopo la configurazione dell’accesso online.','','people')) : community.state === 'loading' ? '<p class="inline-alert">Caricamento…</p>' : community.state === 'error' ? empty('Community non disponibile','Riprova tra poco.',button('Riprova','refresh-feed','quiet'),'people') : community.feed.length ? rows : empty(community.following ? 'Nessuna attività dai lettori seguiti' : 'Nessun aggiornamento',community.following ? 'Trova lettori nel feed di tutti gli aggiornamenti.' : 'Pubblica un libro dalla tua libreria per iniziare.',community.following ? button('Vedi tutti','all-feed','quiet') : button('Condividi una lettura','publish','quiet'),'people')}`;
}

async function refreshCommunity() {
  if (!account) return;
  const following = community.following;
  community.state = 'loading';
  if (route === 'community') render();
  try {
    const result = await request(`community?following=${following ? '1' : '0'}`);
    if (following !== community.following) return;
    community.feed = result.posts;
    community.state = 'ready';
  } catch {
    if (following === community.following) community.state = 'error';
  }
  if (route === 'community') render();
}

function themeOptions() {
  return `<div class="themes">${Object.entries(THEMES).map(([id,[label,detail,swatches]]) => `<button class="panel theme" data-theme-option="${id}" aria-pressed="${state.theme === id}"><span class="theme-preview" aria-hidden="true">${swatches.map(swatch => `<i style="background:${swatch}"></i>`).join('')}</span><strong>${label}</strong><span class="subtle">${detail}</span></button>`).join('')}</div>`;
}

function settingsPage() {
  const messages = {opening:'Verifica account in corso…', local:'I dati sono salvati in questo browser.', synced:'Libreria sincronizzata con il tuo account.', pending:'Sincronizzazione in corso…', conflict:'Ci sono modifiche sia qui sia su un altro dispositivo.', error:'La copia locale contiene modifiche da sincronizzare.'};
  return `${heading('Impostazioni','Scegli lo stile di Segnalibro e gestisci il tuo profilo.')}${themeOptions()}
  <div class="settings-grid"><section class="panel"><div class="panel-head"><h2>Profilo</h2>${icon('people')}</div><p>${escape(state.alias || 'Scegli il nome da mostrare quando condividi un aggiornamento.')}</p><div class="button-row">${button('Modifica nome','alias')}${account ? button('Esci','logout') : authAvailable ? signIn : ''}</div></section>
  <section class="panel"><div class="panel-head"><h2>Dati e backup</h2>${icon('cloud')}</div><p>${messages[cloudStatus]}</p><div class="button-row">${cloudStatus === 'conflict' ? button('Risolvi','conflict','quiet') : cloudStatus === 'error' ? button('Riprova','sync','quiet') : ''}${button('Esporta backup','export')}${button('Importa backup','import')}</div></section></div>`;
}

function showDialog(html) {
  if (!dialog.open) dialogTrigger = document.activeElement;
  dialog.innerHTML = `<div class="modal-shell"><button class="icon-button modal-close" type="button" data-action="close" aria-label="Chiudi">${icon('close')}</button>${html}</div>`;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('input:not([type="checkbox"]), select, button')?.focus();
}

function simpleDialog(title, html) {
  showDialog(`<h2 id="modal-title" class="modal-title">${title}</h2>${html}`);
}

function bookDialog(book) {
  if (!book) return;
  const entry = entryFor(book.id);
  const action = entry ? 'Modifica lettura' : 'Aggiungi alla libreria';
  showDialog(`<div class="editor-book"><h2 id="modal-title" class="modal-title">${action}</h2><p class="subtle">${escape(book.title)} · ${escape(book.author)}</p></div>
    <form class="editor" id="book-editor" data-id="${escape(book.id)}">
    <div class="form-grid"><label class="field">Stato<select name="status">${options(Object.entries(STATUSES),entry?.status || 'planned')}</select></label>
    <label class="field">Voto / 10<input name="score" type="number" min="1" max="10" step="0.5" placeholder="Facoltativo" value="${entry?.score || ''}"></label>
    <label class="field">Pagine lette<input name="progress" type="number" min="0" max="100000" step="1" value="${entry?.progress || 0}"></label>
    <label class="field">Pagine dell’edizione<input name="pages" type="number" min="1" max="100000" step="1" value="${book.pages || ''}" placeholder="Se le conosci"></label>
    <label class="field">Data di inizio<input name="started" type="date" value="${escape(entry?.started || '')}"></label>
    <label class="field">Data di fine<input name="finished" type="date" value="${escape(entry?.finished || '')}"></label></div>
    <label class="field">Note private<textarea name="notes" maxlength="2500" placeholder="Aggiungi un appunto…">${escape(entry?.notes || '')}</textarea></label>
    <label class="check"><input type="checkbox" name="favorite" ${entry?.favorite ? 'checked' : ''}> Aggiungi ai preferiti</label>
    ${state.collections.length ? `<div class="field"><span>Collezioni</span>${state.collections.map(name => `<label class="check"><input type="checkbox" name="collection" value="${escape(name)}" ${entry?.collections.includes(name) ? 'checked' : ''}> ${escape(name)}</label>`).join('')}</div>` : ''}
    <div class="button-row"><button class="button primary">${icon('check')} Salva lettura</button>${entry && account ? button('Condividi','share-current') : ''}${entry ? button('Rimuovi','remove-book','danger') : ''}</div></form>`);
}

function record(title, text, at = Date.now()) {
  state.events.unshift({title,text,at});
  state.events = state.events.slice(0,180);
}

function finishEdit(form, data) {
  const book = bookFor(form.dataset.id);
  if (!book) return;
  const previous = entryFor(book.id);
  const pages = integer(data.get('pages'));
  const typedProgress = integer(data.get('progress'));
  const status = data.get('status');
  const started = data.get('started') || (isReading({status}) ? dayStamp() : '');
  const finished = data.get('finished') || (status === 'done' ? dayStamp() : '');
  const progress = pages && status === 'done' ? pages : typedProgress;
  if (pages && progress > pages) { form.elements.progress.setCustomValidity('Le pagine lette superano le pagine dell’edizione.'); form.elements.progress.reportValidity(); return; }
  if (started && finished && started > finished) { form.elements.finished.setCustomValidity('La data di fine deve seguire quella di inizio.'); form.elements.finished.reportValidity(); return; }
  if (!previous && state.entries.length >= 3000) { showFormMessage(form,'Hai raggiunto il limite di 3.000 libri.'); return; }
  const description = book.description || details.get(book.id)?.description || '';
  const entry = {book:{...book,pages,description},status,started,finished,progress,score:Number(data.get('score')) || 0,notes:data.get('notes'),favorite:data.has('favorite'),collections:data.getAll('collection'),updated:Date.now()};
  if (previous) state.entries[state.entries.indexOf(previous)] = entry;
  else state.entries.unshift(entry);
  if (!previous || previous.status !== status || previous.progress !== progress) record(book.title, `${STATUSES[status]}${progress ? ` · ${progress} pagine` : ''}`);
  dialog.close();
  updateState();
  announce(previous ? 'Lettura aggiornata.' : 'Libro aggiunto alla libreria.');
}

function showFormMessage(form, message) {
  let feedback = form.querySelector('[role="alert"]');
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.className = 'modal-note';
    feedback.setAttribute('role','alert');
    form.append(feedback);
  }
  feedback.textContent = message;
}

function announce(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'),3800);
}

function browse(genre = '') {
  Object.assign(search,{query:'',genre,language:'',mode:'catalogo',explicit:false});
  document.querySelector('#global-query').value = '';
  go('catalogo');
  findBooks();
}

function addDialog() {
  simpleDialog('Aggiungi un libro', `<form class="editor" id="add-search"><label class="field">Titolo, autore o ISBN<input name="q" type="search" maxlength="150" required autofocus></label><div class="button-row"><button class="button primary">${icon('search')} Cerca nel catalogo</button>${button('Inserisci a mano','manual')}</div></form>`);
}

function manualDialog() {
  simpleDialog('Inserisci un libro a mano', `<form class="editor" id="manual-form"><label class="field">Titolo<input name="title" maxlength="260" required autofocus></label><label class="field">Autore<input name="author" maxlength="180" required></label><div class="form-grid"><label class="field">Anno<input name="year" type="number" min="1" max="9999"></label><label class="field">Pagine<input name="pages" type="number" min="1" max="100000"></label></div><label class="field">Genere<select name="genre">${options([['','Non indicato'],...GENRES],'')}</select></label><button class="button primary">Continua</button></form>`);
}

function manageCollections() {
  simpleDialog('Collezioni', `<form class="editor" id="collection-form"><label class="field">Nuova collezione<input name="name" maxlength="50" required></label><button class="button primary">Crea collezione</button></form>
    ${state.collections.length ? `<ul class="activity">${state.collections.map(name => `<li><span class="grow">${escape(name)}</span><button class="button danger" type="button" data-collection-delete="${escape(name)}">Rimuovi</button></li>`).join('')}</ul>` : '<p class="modal-note">Una collezione può contenere libri con stati diversi.</p>'}`);
}

function shareDialog(bookId) {
  if (!account) return;
  if (!state.entries.length) { addDialog(); return; }
  simpleDialog('Condividi una lettura', `<form class="editor" id="share-form"><label class="field">Nome visibile<input name="alias" maxlength="40" value="${escape(state.alias)}" required></label>
    <label class="field">Libro<select name="book" required>${options(state.entries.map(entry => [entry.book.id,entry.book.title]),bookId)}</select></label>
    <p class="subtle">Chi ha accesso al sito vedrà nome, titolo, stato, pagine e voto. Le note restano nella tua libreria.</p><button class="button primary">Pubblica aggiornamento</button></form>`);
}

function dismissAndUpdate(message) {
  dialog.close();
  updateState();
  announce(message);
}

function exportData() {
  const link = document.createElement('a');
  const blobUrl = URL.createObjectURL(new Blob([JSON.stringify({version:1,data:state},null,2)], {type:'application/json'}));
  link.href = blobUrl;
  link.download = `segnalibro-${dayStamp()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(blobUrl),1000);
}

const actions = {
  close:() => dialog.close(), add:addDialog, manual:manualDialog, browse:() => browse(), classics:() => browse('classici'),
  'retry-book':() => { details.delete(bookRouteId); loadBookDetails(bookRouteId); },
  previous:() => findBooks(Math.max(1,search.page - 1)), next:() => findBooks(search.page + 1), collection:manageCollections,
  appearance:() => simpleDialog('Aspetto', `${themeOptions()}<button class="text-link" data-go="aspetto">Apri le impostazioni del profilo</button>`),
  goal:() => simpleDialog('Obiettivo annuale', `<form class="editor" id="goal-form"><label class="field">Libri da terminare in ${new Date().getFullYear()}<input name="goal" type="number" min="1" max="500" required value="${state.goal || ''}" placeholder="Per esempio, 12"></label><div class="button-row"><button class="button primary">Salva obiettivo</button>${state.goal ? button('Rimuovi obiettivo','no-goal','danger') : ''}</div></form>`),
  'no-goal':() => { state.goal = 0; dismissAndUpdate('Obiettivo rimosso.'); },
  alias:() => simpleDialog('Nome del profilo', `<form class="editor" id="alias-form"><label class="field">Nome visibile<input name="alias" maxlength="40" value="${escape(state.alias)}"></label><button class="button primary">Salva nome</button></form>`),
  publish:() => shareDialog(), 'share-current':() => shareDialog(dialog.querySelector('#book-editor')?.dataset.id),
  'refresh-feed':refreshCommunity, 'all-feed':() => { community.following = false; refreshCommunity(); }, following:() => { community.following = true; refreshCommunity(); },
  'remove-book':() => {
    const id = dialog.querySelector('#book-editor')?.dataset.id;
    simpleDialog('Rimuovi dalla libreria', `<form class="editor" id="remove-form" data-id="${escape(id)}"><p>Vuoi rimuovere «${escape(bookFor(id)?.title)}» dalla libreria?</p><button class="button danger">Rimuovi libro</button></form>`);
  },
  export:exportData,
  login:async () => {
    try { await firebaseSession.signIn(); location.reload(); }
    catch (error) {
      if (error.code === 'auth/popup-closed-by-user') return;
      const messages = {'auth/popup-blocked':'Consenti la finestra di accesso del browser e riprova.','auth/unauthorized-domain':'Questo dominio va aggiunto tra i domini autorizzati di Firebase Authentication.'};
      announce(messages[error.code] || 'Accesso con Google non riuscito. Riprova.');
    }
  },
  logout:async () => {
    try { await firebaseSession.signOut(); location.reload(); }
    catch { announce('Uscita non riuscita. Riprova.'); }
  },
  import:() => simpleDialog('Importa un backup', `<form class="editor" id="import-form"><p>Scegli un backup JSON di Segnalibro. L’importazione sostituisce la tua libreria e le impostazioni attuali.</p><label class="field">File di backup<input name="backup" type="file" accept=".json,application/json" required></label><div class="button-row"><button class="button primary">Sostituisci con il backup</button>${button('Esporta prima un backup','export')}</div></form>`),
  sync,
  conflict:() => simpleDialog('Scegli una copia', `<p>Questa libreria è stata modificata anche su un altro dispositivo. Puoi esportare una copia locale prima di scegliere.</p><div class="button-row pagination">${button('Usa questa copia','use-local','primary')}${button('Usa la copia online','use-remote')}${button('Esporta backup','export')}</div>`),
  'use-local':() => {
    if (!conflict) return;
    envelope.version = conflict.version;
    conflict = null;
    dismissAndUpdate('Sincronizzazione della copia locale.');
  },
  'use-remote':() => {
    if (!conflict) return;
    envelope = {version:conflict.version,data:sanitizeState(conflict.data),pending:false};
    state = envelope.data;
    conflict = null;
    cloudStatus = 'synced';
    saveLocal();
    dialog.close();
    render();
    announce('Copia online caricata.');
  }
};

async function social(button) {
  const {social:action,id} = button.dataset;
  if (action === 'delete' && !confirm('Rimuovere questo aggiornamento dalla Community?')) return;
  button.disabled = true;
  try {
    await request('community','POST',{action,id,active:button.getAttribute('aria-pressed') !== 'true'});
    await refreshCommunity();
  } catch (error) { announce(error.message); button.disabled = false; }
}

document.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const control = event.target.closest('[data-go], [data-book], [data-action], [data-theme-option], [data-genre], [data-status], [data-social], [data-collection-delete]');
  if (!control) return;
  const data = control.dataset;
  if (data.go) { event.preventDefault(); if (dialog.open) dialog.close(); go(data.go); }
  else if (data.book) {
    event.preventDefault();
    if (data.edit === 'true') bookDialog(bookFor(data.book));
    else openBook(data.book);
  }
  else if (data.action) actions[data.action]?.();
  else if (data.themeOption) {
    state.theme = data.themeOption;
    updateState();
    if (dialog.open) {
      for (const item of dialog.querySelectorAll('[data-theme-option]')) item.setAttribute('aria-pressed',String(item.dataset.themeOption === state.theme));
    } else content.querySelector(`[data-theme-option="${state.theme}"]`)?.focus();
  } else if (data.genre !== undefined) {
    discoverGenre = data.genre;
    render();
    content.querySelector(`[data-genre="${discoverGenre}"]`)?.focus();
  } else if (data.status !== undefined) {
    libraryFilter = data.status;
    render();
    content.querySelector(`[data-status="${libraryFilter}"]`)?.focus();
  } else if (data.social) social(control);
  else if (data.collectionDelete && confirm(`Rimuovere la collezione «${data.collectionDelete}»? I libri restano in libreria.`)) {
    state.collections = state.collections.filter(name => name !== data.collectionDelete);
    for (const entry of state.entries) entry.collections = entry.collections.filter(name => name !== data.collectionDelete);
    if (collectionFilter === data.collectionDelete) collectionFilter = '';
    updateState();
    manageCollections();
  }
});

function startSearch(query, filters = {}) {
  Object.assign(search,{query:query.trim(),genre:'',language:'',mode:'catalogo',explicit:true,...filters});
  document.querySelector('#global-query').value = search.query;
  if (dialog.open) dialog.close();
  go('catalogo');
  findBooks();
}

document.addEventListener('submit',async event => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  switch (form.id) {
    case 'global-form': case 'add-search': startSearch(data.get('q')); break;
    case 'catalog-form': startSearch(data.get('q'),{genre:data.get('genre'),language:data.get('language'),mode:data.get('mode')}); break;
    case 'book-editor': finishEdit(form,data); break;
    case 'goal-form': state.goal = integer(data.get('goal'),500); dismissAndUpdate('Obiettivo aggiornato.'); break;
    case 'alias-form': state.alias = data.get('alias').trim(); dismissAndUpdate('Nome aggiornato.'); break;
    case 'manual-form': {
      const id = `manuale:${crypto.randomUUID?.() || Date.now().toString(36)}`;
      const book = sanitizeBook({id,title:data.get('title'),author:data.get('author').trim(),year:data.get('year'),pages:data.get('pages'),genre:data.get('genre')});
      if (!book) { showFormMessage(form,'Inserisci un titolo.'); break; }
      catalog.set(id,book);
      bookDialog(book);
      break;
    }
    case 'remove-form':
      state.entries = state.entries.filter(entry => entry.book.id !== form.dataset.id);
      dismissAndUpdate('Libro rimosso dalla libreria.');
      break;
    case 'collection-form': {
      const name = data.get('name').trim();
      if (!name || state.collections.some(item => item.toLowerCase() === name.toLowerCase())) { showFormMessage(form,'Inserisci un nome diverso.'); break; }
      if (state.collections.length >= 80) { showFormMessage(form,'Hai raggiunto il limite di 80 collezioni.'); break; }
      state.collections.push(name);
      updateState();
      manageCollections();
      break;
    }
    case 'import-form':
      try {
        const file = data.get('backup');
        if (file.size > 18 * 1024 * 1024) throw new Error('Il file è troppo grande.');
        const backup = JSON.parse(await file.text());
        if (backup.version !== 1) throw new Error('Versione del backup non supportata.');
        state = sanitizeState(backup.data);
        envelope.data = state;
        collectionFilter = '';
        dismissAndUpdate('Backup importato.');
      } catch (error) { showFormMessage(form,error instanceof SyntaxError ? 'Il file non è un JSON valido.' : error.message); }
      break;
    case 'share-form': {
      const entry = entryFor(data.get('book'));
      const alias = data.get('alias').trim();
      if (!entry || !alias) { showFormMessage(form,'Scegli un libro e inserisci un nome.'); break; }
      const submit = form.querySelector('button');
      submit.disabled = true;
      try {
        await request('community','POST',{action:'publish',alias,title:entry.book.title,status:entry.status,progress:entry.progress,score:entry.score});
        state.alias = alias;
        dismissAndUpdate('Aggiornamento pubblicato.');
        go('community');
        community.following = false;
        refreshCommunity();
      } catch (error) { showFormMessage(form,error.message); submit.disabled = false; }
      break;
    }
  }
});

document.addEventListener('input',event => {
  const field = event.target;
  field.setCustomValidity?.('');
  if (field.form?.id === 'book-editor') {
    field.form.elements.progress.setCustomValidity('');
    field.form.elements.finished.setCustomValidity('');
  }
  if (field.id === 'library-query') {
    libraryQuery = field.value;
    document.querySelector('#library-rows').innerHTML = libraryRows();
  }
});
document.addEventListener('change',event => {
  if (event.target.id === 'library-sort') librarySort = event.target.value;
  else if (event.target.id === 'collection-filter') collectionFilter = event.target.value;
  else return;
  document.querySelector('#library-rows').innerHTML = libraryRows();
});
document.addEventListener('error',event => { if (event.target instanceof HTMLImageElement && event.target.parentElement?.classList.contains('cover')) event.target.remove(); },true);
document.addEventListener('keydown',event => {
  if (event.key === '/' && !dialog.open && !event.target.matches('input,textarea,select,[contenteditable]') && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    document.querySelector('#global-query').focus();
  }
});
dialog.addEventListener('close',() => { if (dialogTrigger?.isConnected) dialogTrigger.focus(); });
window.addEventListener('hashchange',() => { if (location.hash !== '#content') changeRoute(routeFromHash(),true); });
window.addEventListener('online',() => { if (account) sync(); else connect(); });
changeRoute(routeFromHash(),false);
connect();
