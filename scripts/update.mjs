// YouTube の RSS から新しい回を取り込む。
// 触るのは data/episodes.json と photos/ だけ。手で直した data/edits.json は上書きしない。
import { readFile, writeFile, access, rm } from 'node:fs/promises';
import sharp from 'sharp';
import { parseFeed, parseTitle } from './lib.mjs';

const CHANNEL = 'UC_ihAbpMfL2QHORvJuUvITg'; // @noisystudyroom
const root = new URL('../', import.meta.url);
const FILE = new URL('data/episodes.json', root);

async function get(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return r;
      if (r.status === 404 && /ytimg/.test(url)) return null;
      throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (i + 1 >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 4000 * (i + 1)));
    }
  }
}

// サムネイルの左にある茶色い帯を避けて、右側の写真だけを切り出す
export async function cropPhoto(buf) {
  const { data, info } = await sharp(buf).resize(1280, 720, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const i = (y * info.width + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 45;
  let edge = 0;
  for (let y = 704; y <= 712; y++) {
    const band = px(40, y);
    let x = 560;
    if (!near(px(x, y), band)) continue;
    while (x < 900 && near(px(x, y), band)) x++;
    edge = Math.max(edge, x);
  }
  const left = edge > 620 && edge < 880 ? edge + 6 : 762;
  return sharp(buf).resize(1280, 720, { fit: 'cover' }).extract({ left, top: 4, width: 1268 - left, height: 710 }).jpeg({ quality: 88 }).toBuffer();
}

async function photo(ep) {
  const out = new URL(`photos/${ep.n}.jpg`, root);
  if (await access(out).then(() => true, () => false)) return;
  for (const size of ['maxresdefault', 'sddefault', 'hqdefault']) {
    const r = await get(`https://i.ytimg.com/vi/${ep.id}/${size}.jpg`);
    if (!r) continue;
    await writeFile(out, await cropPhoto(Buffer.from(await r.arrayBuffer())));
    console.log(`写真: #${ep.n} (${size})`);
    return;
  }
  throw new Error(`#${ep.n} のサムネイルが見つかりません`);
}

async function main() {
  const eps = JSON.parse(await readFile(FILE, 'utf8'));
  // hidden の回は写真も消し、取り直さない
  const edits = JSON.parse(await readFile(new URL('data/edits.json', root), 'utf8'))['回'];
  const hidden = (n) => edits[n]?.hidden === true;
  for (const e of eps) {
    if (hidden(e.n)) await rm(new URL(`photos/${e.n}.jpg`, root), { force: true });
    else await photo(e).catch((x) => console.warn('::warning::' + x.message));
  }
  let feed;
  try {
    feed = parseFeed(await (await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`)).text());
  } catch (e) {
    // YouTube はたまに失敗する。次の定時実行で取り直すので、しばらく止まったときだけ失敗扱い（GitHub からメールが届く）
    console.warn('::warning::YouTube を読めませんでした: ' + e.message);
    const days = (Date.now() - new Date(eps[0].date)) / 864e5;
    if (days > 9) process.exitCode = 1;
    return;
  }
  for (const v of feed) {
    const t = parseTitle(v.title);
    if (!t) { console.log('番号のない動画なので見送り: ' + v.title); continue; }
    const next = { n: t.n, id: v.id, title: v.title, date: v.date, desc: v.desc };
    try { if (!hidden(t.n)) await photo(next); } catch (e) { console.warn('::warning::' + e.message); continue; }
    const i = eps.findIndex((e) => e.n === t.n);
    if (i < 0) { eps.push(next); console.log('新しい回: ' + v.title); }
    else eps[i] = { ...next, desc: v.desc || eps[i].desc };
  }
  eps.sort((a, b) => b.n - a.n);
  await writeFile(FILE, JSON.stringify(eps, null, 1) + '\n');
}
if (process.argv[1] === new URL(import.meta.url).pathname) await main();
