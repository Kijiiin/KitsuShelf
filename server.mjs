const channels = {fantasy:'fantasy', narrativa:'fiction', fantascienza:'science_fiction', gialli:'mystery', classici:'classics', saggi:'nonfiction', romance:'romance'};
const languageCodes = {it:'ita', en:'eng', fr:'fre', es:'spa', de:'ger'};
const knownStatuses = new Set(['reading','planned','done','paused','dropped','rereading']);
const limit = 20;

const json = (body, status = 200, caching = 'no-store') => new Response(JSON.stringify(body), {
  status, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':caching,'X-Content-Type-Options':'nosniff'}
});
const bad = (error, status = 400) => json({error},status);
const text = (value, length) => typeof value === 'string' ? value.trim().slice(0,length) : '';
const int = (value, max = 100000) => Math.min(max,Math.max(0,Math.trunc(Number(value) || 0)));

function upstreamError() {
  return bad('La fonte bibliografica è temporaneamente indisponibile.',503);
}

async function fetchSource(url) {
  const response = await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8500)});
  if (!response.ok) throw Object.assign(new Error(`Catalog provider HTTP ${response.status}`),{status:response.status});
  return response.json();
}

function inferredGenre(subjects) {
  const words = (Array.isArray(subjects) ? subjects : []).slice(0,8).join(' ').toLowerCase();
  for (const [pattern,id] of [[/science fiction|space opera/,'fantascienza'],[/fantasy|magic|mythology/,'fantasy'],[/mystery|detective|crime|thriller/,'gialli'],[/romance|love stories/,'romance'],[/classics|classical literature/,'classici'],[/nonfiction|non-fiction|essay|self-help/,'saggi'],[/fiction|novel/,'narrativa']]) {
    if (pattern.test(words)) return id;
  }
  return '';
}

function openLibraryBook(raw, genre, isbn) {
  const id = String(raw.key).split('/').pop();
  if (!/^OL\d+W$/.test(id) || !raw.title) return null;
  return {
    id:`ol:${id}`,title:raw.title,author:raw.author_name?.join(', '),year:raw.first_publish_year,
    pages:raw.number_of_pages_median,editions:raw.edition_count,genre:genre || inferredGenre(raw.subject),isbn,
    cover:raw.cover_i ? `https://covers.openlibrary.org/b/id/${int(raw.cover_i, Number.MAX_SAFE_INTEGER)}-M.jpg?default=false` : '',
    source:`https://openlibrary.org/works/${id}`
  };
}

function gutenbergBook(raw, genre) {
  const id = int(raw.id, Number.MAX_SAFE_INTEGER);
  return {id:`pg:${id}`,title:raw.title,author:raw.authors?.map(author => author.name).filter(Boolean).join(', '),
    genre:genre || inferredGenre([...(raw.subjects || []),...(raw.bookshelves || [])]),
    description:raw.summaries?.[0] || '',
    source:`https://www.gutenberg.org/ebooks/${id}`};
}

async function books(params) {
  const query = text(params.get('q'),150);
  const workId = params.get('work');
  const genreParam = params.get('genre');
  const langParam = params.get('lang');
  const genre = Object.hasOwn(channels,genreParam) ? genreParam : '';
  const lang = Object.hasOwn(languageCodes,langParam) ? langParam : '';
  const page = Math.max(1,int(params.get('page'),200));
  try {
    if (params.get('source') === 'ebook') {
      const url = new URL('https://gutendex.com/books');
      url.searchParams.set('page',String(page));
      url.searchParams.set('copyright','false');
      if (query) url.searchParams.set('search',query);
      if (lang) url.searchParams.set('languages',lang);
      if (genre) url.searchParams.set('topic',channels[genre].replaceAll('_',' '));
      const result = await fetchSource(url);
      return json({books:result.results.map(raw => gutenbergBook(raw,genre)),count:result.count,more:Boolean(result.next) && page < 200},200,'public, max-age=900');
    }
    const url = new URL('https://openlibrary.org/search.json');
    const isbn = /^[\d Xx-]+$/.test(query) && [10,13].includes(query.replace(/[ -]/g,'').length) ? query.replace(/[ -]/g,'').toUpperCase() : '';
    const words = query.replace(/[+!(){}\[\]^"~*?:\\/|&]/g,' ').replace(/\s+/g,' ').trim();
    if (workId && !/^OL\d{1,12}W$/.test(workId)) return bad('Identificatore libro non valido.');
    const conditions = workId ? [`key:/works/${workId}`] : [isbn ? `isbn:${isbn}` : words, genre ? `subject:${channels[genre]}` : '', lang ? `language:${languageCodes[lang]}` : ''].filter(Boolean);
    if (!conditions.length) return json({books:[],count:0,more:false});
    url.searchParams.set('q',conditions.join(' '));
    url.searchParams.set('lang',lang || 'it');
    url.searchParams.set('page',String(page));
    url.searchParams.set('limit',workId ? '1' : String(limit));
    url.searchParams.set('fields','key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,edition_count');
    const result = await fetchSource(url);
    const count = result.numFound || result.num_found || 0;
    return json({books:result.docs.map(raw => openLibraryBook(raw,genre,isbn)).filter(Boolean),count,more:page < 200 && count > page * limit},200,'public, max-age=900');
  } catch (error) {
    console.warn(error.message);
    return upstreamError();
  }
}

async function work(params) {
  const id = params.get('id');
  const ebook = params.get('ebook');
  if (ebook ? !/^\d{1,9}$/.test(ebook) : !/^OL\d{1,12}W$/.test(id || '')) return bad('Identificatore libro non valido.');
  try {
    if (ebook) {
      const item = await fetchSource(`https://gutendex.com/books/${ebook}`);
      if (!item.title) return bad('Libro non trovato.',404);
      const subjects = Array.isArray(item.subjects) ? item.subjects.slice(0,8).map(subject => text(subject,90)).filter(Boolean) : [];
      return json({book:gutenbergBook(item),subjects},200,'public, max-age=3600');
    }
    const item = await fetchSource(`https://openlibrary.org/works/${id}.json`);
    const description = typeof item.description === 'string' ? item.description : item.description?.value;
    const subjects = Array.isArray(item.subjects) ? item.subjects.slice(0,8).map(subject => text(subject,90)).filter(Boolean) : [];
    return json({description:text(description,6000),subjects},200,'public, max-age=3600');
  } catch (error) { return error.status === 404 ? bad('Libro non trovato.',404) : upstreamError(); }
}

async function readJson(request, maxBytes) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw {status:415,message:'Formato della richiesta non valido.'};
  const reader = request.body?.getReader();
  if (!reader) throw {status:400,message:'La richiesta è vuota.'};
  const decoder = new TextDecoder();
  let encodedSize = 0;
  let body = '';
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    encodedSize += value.byteLength;
    if (encodedSize > maxBytes) {
      await reader.cancel();
      throw {status:413,message:'La richiesta supera la dimensione consentita.'};
    }
    body += decoder.decode(value,{stream:true});
  }
  try { return JSON.parse(body + decoder.decode()); }
  catch { throw {status:400,message:'JSON non valido.'}; }
}

const defaultLibrary = () => ({theme:'atelier',goal:0,alias:'',entries:[],events:[],collections:[]});
const emptyLibrary = () => ({version:0,data:defaultLibrary()});

async function library(request, store, owner, auth) {
  if (request.method === 'GET') {
    if (!owner || !store) return json({account:null,auth});
    const current = await store.readLibrary(owner) || emptyLibrary();
    return json({account:{slot:owner},auth,...current});
  }
  if (request.method !== 'PUT') return bad('Metodo non consentito.',405);
  if (!owner || !store) return bad('Accedi per sincronizzare la libreria.',401);
  const body = await readJson(request,1700000);
  const data = body?.data;
  const version = body?.version;
  if (!Number.isSafeInteger(version) || version < 0 || version >= 2147483647 || !Array.isArray(data?.entries) || data.entries.length > 3000 || !Array.isArray(data?.events) || data.events.length > 180) return bad('Dati della libreria non validi.');
  const result = await store.saveLibrary(owner,version,data);
  if (!result.saved) return json({error:'La libreria è stata aggiornata altrove.',...(result.current || emptyLibrary())},409);
  return json({version:result.version});
}

async function community(request, params, store, owner) {
  if (!owner || !store) return bad('Accedi per aprire la Community.',401);
  if (request.method === 'GET') {
    return json({posts:await store.readFeed(owner,params.get('following') === '1')});
  }
  if (request.method !== 'POST') return bad('Metodo non consentito.',405);
  const body = await readJson(request,4000);
  const id = text(body?.id,60);
  if (body?.action === 'publish') {
    const alias = text(body.alias,40);
    const title = text(body.title,260);
    if (!alias || !title || !knownStatuses.has(body.status)) return bad('Completa i dati della lettura.');
    const newId = crypto.randomUUID();
    const created = await store.createPost(owner,{id:newId,alias,title,status:body.status,progress:int(body.progress),score:Math.min(10,Math.max(0,Number(body.score)||0)),at:Date.now()});
    if (!created) return bad('Hai raggiunto il limite di aggiornamenti giornalieri.',429);
    return json({id:newId},201);
  }
  if (body?.action === 'delete' && /^[a-f0-9-]{36}$/.test(id)) {
    await store.deletePost(owner,id);
    return json({ok:true});
  }
  if (body?.action === 'like' && /^[a-f0-9-]{36}$/.test(id) && typeof body.active === 'boolean') {
    await store.setLike(owner,id,body.active);
    return json({ok:true});
  }
  if (body?.action === 'follow' && /^[a-f0-9]{40}$/.test(id) && typeof body.active === 'boolean') {
    await store.setFollow(owner,id,body.active);
    return json({ok:true});
  }
  return bad('Azione non riconosciuta.');
}

export async function handleApi(endpoint, request, {store,owner,auth = false} = {}) {
  try {
    const {searchParams} = new URL(request.url);
    switch (endpoint) {
      case 'library': return await library(request,store,owner,auth);
      case 'community': return await community(request,searchParams,store,owner);
      case 'books': return request.method === 'GET' ? await books(searchParams) : bad('Metodo non consentito.',405);
      case 'work': return request.method === 'GET' ? await work(searchParams) : bad('Metodo non consentito.',405);
      default: return bad('Risorsa non trovata.',404);
    }
  } catch (error) {
    if (error.status) return bad(error.message,error.status);
    console.error('Segnalibro API',endpoint,error.code || error.name);
    return bad('Il servizio è temporaneamente indisponibile.',503);
  }
}
