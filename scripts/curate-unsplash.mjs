#!/usr/bin/env node
/**
 * Offers Unsplash alternatives for the catalogue photos (today Wikimedia Commons files, self-hosted in public/photos),
 * lets a person choose per photo, and switches only the chosen ones.
 *
 *   node scripts/curate-unsplash.mjs search            search every id in QUERIES (resumable; Demo keys: 50 an hour)
 *   node scripts/curate-unsplash.mjs search --only a,b redo these ids
 *   node scripts/curate-unsplash.mjs sheet             write .cache/unsplash/review.html (open it, choose, "Save choices")
 *   node scripts/curate-unsplash.mjs apply <choices.json>
 *
 * Unsplash's API guidelines, which decide how this works:
 *  - photos are hotlinked from images.unsplash.com (the `urls.raw` address), never copied into the app, so a chosen
 *    photo's entry in photos.json carries its address instead of a file, and its WebP files are deleted;
 *  - each is credited "Photo by <name> on Unsplash" with referral links (the app adds them; /credits lists them);
 *  - choosing a photo for the catalogue is "using" it, so `apply` calls its download_location once.
 * The key is read from UNSPLASH_ACCESS_KEY, or from .env.development.local (git-ignored). Never commit it.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { QUERIES } from './photo-queries.mjs'

const ROOT = process.cwd()
const CACHE = join(ROOT, '.cache/unsplash')
const CANDIDATES = join(CACHE, 'candidates.json')
const PHOTOS_JSON = join(ROOT, 'src/lib/photos/photos.json')
const PER_ID = 6
const API = process.env.UNSPLASH_API_URL ?? 'https://api.unsplash.com'
const APP = (process.env.UNSPLASH_APP_NAME || 'travel_planner_app').replace(/[^A-Za-z0-9_-]/g, '_')
/** Demo keys allow 50 requests an hour: one every 75 s stays under it with room for the download events. */
const GAP_MS = Number(process.env.UNSPLASH_GAP_MS) || 75_000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

function accessKey() {
  if (process.env.UNSPLASH_ACCESS_KEY?.trim()) return process.env.UNSPLASH_ACCESS_KEY.trim()
  const file = join(ROOT, '.env.development.local')
  if (existsSync(file)) {
    const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*UNSPLASH_ACCESS_KEY\s*=/.test(l))
    const value = line?.split('=').slice(1).join('=').trim().replace(/^['"]|['"]$/g, '')
    if (value) return value
  }
  console.error('No Unsplash key. Add a line UNSPLASH_ACCESS_KEY=<your Access Key> to .env.development.local (git-ignored), or set the variable.')
  process.exit(1)
}

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback)
/** Windows sometimes refuses a write for a moment (a file watcher or antivirus holds it): try again before giving up. */
const writeJson = (file, data) => {
  for (let attempt = 1; ; attempt++) {
    try { return writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`) } catch (e) {
      if (attempt >= 10 || !['UNKNOWN', 'EBUSY', 'EPERM', 'EINVAL'].includes(e.code)) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500 * attempt)
    }
  }
}
const withUtm = (link) => {
  const u = new URL(link)
  u.searchParams.set('utm_source', APP)
  u.searchParams.set('utm_medium', 'referral')
  return u.toString()
}

/** Only what the app needs from a search result, checked so nothing unexpected ends up in photos.json. */
function toCandidate(r) {
  const ok = r && typeof r.id === 'string' && /^https:\/\/images\.unsplash\.com\/\S+$/.test(r.urls?.raw ?? '')
    && /^https:\/\/unsplash\.com\/\S*$/.test(r.links?.html ?? '') && /^https:\/\/api\.unsplash\.com\/photos\/[\w-]+\/download/.test(r.links?.download_location ?? '')
    && typeof r.user?.name === 'string' && /^https:\/\/unsplash\.com\/\S*$/.test(r.user?.links?.html ?? '') && r.width >= r.height
  if (!ok) return null
  return {
    id: r.id, raw: r.urls.raw, width: r.width, height: r.height,
    alt: (r.alt_description || r.description || '').trim().slice(0, 200),
    author: r.user.name.trim().replace(/[<>]/g, '').slice(0, 120), authorUrl: r.user.links.html,
    page: r.links.html, downloadLocation: r.links.download_location,
  }
}

async function call(url, key) {
  for (;;) {
    let res
    try {
      res = await fetch(url, { headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' }, signal: AbortSignal.timeout(20_000) })
    } catch (e) {
      log('network error, retrying in 1 min:', e.message)
      await sleep(60_000)
      continue
    }
    if (res.status === 401) throw new Error('Unsplash refused the key (401). Check UNSPLASH_ACCESS_KEY.')
    if (res.status === 403 || res.status === 429) {
      log(`rate limited (${res.status}); waiting 10 min`)
      await sleep(600_000)
      continue
    }
    if (!res.ok) throw new Error(`Unsplash answered ${res.status}`)
    return { body: await res.json(), remaining: Number(res.headers.get('x-ratelimit-remaining')) }
  }
}

async function search(only) {
  const key = accessKey()
  mkdirSync(CACHE, { recursive: true })
  const found = readJson(CANDIDATES, {})
  const ids = (only ?? Object.keys(QUERIES)).filter((id) => QUERIES[id] && (only || !found[id]))
  log(`${ids.length} ids to search, ${Object.keys(found).length} already done; about ${Math.ceil((ids.length * GAP_MS) / 60_000)} min`)
  for (const [i, id] of ids.entries()) {
    const started = Date.now()
    const params = new URLSearchParams({ query: QUERIES[id], per_page: String(PER_ID * 2), orientation: 'landscape', content_filter: 'high' })
    const { body, remaining } = await call(`${API}/search/photos?${params}`, key)
    const candidates = (Array.isArray(body?.results) ? body.results : []).map(toCandidate).filter(Boolean).slice(0, PER_ID)
    found[id] = { query: QUERIES[id], at: new Date().toISOString(), candidates }
    writeJson(CANDIDATES, found) // saved after every id, so a stopped run resumes where it was
    log(`${i + 1}/${ids.length} ${id}: ${candidates.length} candidates (${remaining} requests left this hour)`)
    if (i < ids.length - 1) await sleep(Math.max(0, GAP_MS - (Date.now() - started)))
  }
  log('search done')
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const thumb = (raw) => { const u = new URL(raw); u.searchParams.set('w', '400'); u.searchParams.set('fm', 'webp'); u.searchParams.set('q', '60'); return u.toString() }

function sheet() {
  const found = readJson(CANDIDATES, {})
  const photos = readJson(PHOTOS_JSON, {})
  const ids = Object.keys(QUERIES).filter((id) => found[id])
  const rows = ids.map((id) => {
    const current = photos[id]
    const wiki = current && !current.provider ? `<img src="data:image/webp;base64,${readFileSync(join("public", "photos", `${id}-640.webp`)).toString("base64")}" alt="">` : current?.provider === 'unsplash' ? `<img src="${esc(thumb(current.url))}" alt="">` : '<div class="none">none</div>'
    const options = found[id].candidates.map((c, n) => `
      <label class="opt"><input type="radio" name="${esc(id)}" value="${n}"><img loading="lazy" src="${esc(thumb(c.raw))}" alt="${esc(c.alt)}"><span>${esc(c.author)}</span></label>`).join('')
    return `
  <section data-id="${esc(id)}"><h2>${esc(id)} <small>${esc(found[id].query)}</small></h2>
    <div class="row"><label class="opt keep"><input type="radio" name="${esc(id)}" value="keep" checked>${wiki}<span>Keep current</span></label>${options || '<p class="none">No Unsplash results</p>'}</div>
  </section>`
  }).join('')
  const html = `<!doctype html><meta charset="utf-8"><title>Unsplash review</title>
<style>
body{font:14px system-ui;margin:0 1rem 6rem}h1{font-size:18px}h2{font-size:14px;margin:1.2rem 0 .4rem}small{color:#666;font-weight:400}
.row{display:flex;gap:.5rem;overflow-x:auto}.opt{flex:0 0 200px;cursor:pointer;border:3px solid transparent;border-radius:8px;padding:2px}
.opt img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:6px;display:block}.opt input{position:absolute;opacity:0}
.opt:has(input:checked){border-color:#1a50f0}.keep{background:#f2f4fb}.opt span{display:block;font-size:12px;color:#444;padding:2px 4px}
.none{color:#888;padding:2rem 1rem}footer{position:fixed;bottom:0;left:0;right:0;background:#fff;border-top:1px solid #ddd;padding:.75rem 1rem;display:flex;gap:1rem;align-items:center}
button{font:inherit;padding:.5rem 1rem;border-radius:8px;border:1px solid #1a50f0;background:#1a50f0;color:#fff;cursor:pointer}
</style>
<h1>Unsplash review: ${ids.length} photos. “Keep current” is selected everywhere; pick an Unsplash photo only where it is clearly right for the place.</h1>
${rows}
<footer><button id="save">Save choices</button><span id="count"></span></footer>
<script>
const data = ${JSON.stringify(Object.fromEntries(ids.map((id) => [id, found[id].candidates.map((c) => c.id)])))};
const count = () => { document.getElementById('count').textContent = document.querySelectorAll('input[value]:checked:not([value=keep])').length + ' switched to Unsplash' }
document.addEventListener('change', count); count()
document.getElementById('save').onclick = () => {
  const out = {}
  for (const input of document.querySelectorAll('input:checked')) if (input.value !== 'keep') out[input.name] = data[input.name][Number(input.value)]
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })), download: 'unsplash-choices.json' })
  a.click()
}
</script>`
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(join(CACHE, 'review.html'), html)
  log(`wrote .cache/unsplash/review.html (${ids.length} ids)`)
}

const save = (photos) => writeJson(PHOTOS_JSON, Object.fromEntries(Object.entries(photos).sort(([a], [b]) => a.localeCompare(b))))

async function apply(file) {
  if (!file || !existsSync(file)) throw new Error('Pass the choices file saved from the review sheet.')
  const key = accessKey()
  const choices = JSON.parse(readFileSync(file, 'utf8'))
  const found = readJson(CANDIDATES, {})
  const photos = readJson(PHOTOS_JSON, {})
  let switched = 0
  for (const [id, photoId] of Object.entries(choices)) {
    const c = found[id]?.candidates.find((x) => x.id === photoId)
    if (!c) { log(`skip ${id}: ${photoId} is not one of its candidates`); continue }
    if (photos[id]?.unsplashId === photoId) continue
    await call(c.downloadLocation, key) // Unsplash's download event: the photo is now used by the app
    photos[id] = {
      provider: 'unsplash', unsplashId: c.id, url: c.raw, title: c.alt || found[id].query,
      author: c.author, authorUrl: withUtm(c.authorUrl), source: withUtm(c.page),
      licence: 'Unsplash License', licenceUrl: withUtm('https://unsplash.com/license'),
      width: Math.min(1280, c.width), height: Math.max(1, Math.round((Math.min(1280, c.width) * c.height) / c.width)),
    }
    for (const w of [640, 1280]) rmSync(join(ROOT, `public/photos/${id}-${w}.webp`), { force: true })
    switched++
    save(photos) // after each photo, so a stopped run keeps what it did
    log(`${id} → Unsplash ${c.id} by ${c.author}`)
    await sleep(1500)
  }
  save(photos)
  log(`${switched} photos switched. Bump SEED_VERSION in src/data/seed.ts so devices pick up the new images.`)
}

const [mode, ...rest] = process.argv.slice(2)
const onlyAt = rest.indexOf('--only')
const only = onlyAt >= 0 ? rest[onlyAt + 1]?.split(',').map((s) => s.trim()).filter(Boolean) : undefined
if (mode === 'search') await search(only)
else if (mode === 'sheet') sheet()
else if (mode === 'apply') await apply(rest[0])
else console.log('Usage: node scripts/curate-unsplash.mjs search [--only a,b] | sheet | apply <choices.json>')
