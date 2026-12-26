// data/ と photos/ から dist/ にサイトを書き出す
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseTitle, parseDesc, pickQuestions, shorten } from './lib.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), out = root + 'dist/';
const SITE = 'https://hatoiro.github.io/noisystudyroom/';
const ABOUT = 'ある大学生の石黒が、身の回りの面白い友人を連れてきてインタビューする、質素なpodcastです。';
const h = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const read = async (f) => JSON.parse(await readFile(root + f, 'utf8'));

const edits = await read('data/edits.json');
const eps = (await read('data/episodes.json')).map((e) => {
  const ed = edits['回'][e.n] || {}, t = parseTitle(e.title), d = parseDesc(e.desc);
  const toQ = (s) => { const [, tm, q] = s.match(/^([\d:]+)\s*(.+)$/); return { t: tm, s: tm.split(':').reduce((a, x) => a * 60 + +x, 0), q }; };
  return { ...e, ...d, hidden: ed.hidden, name: ed.name || t.name, lab: ed.lab || t.lab, short: ed.intro || shorten(d.intro),
    qs: ed.questions ? ed.questions.map(toQ) : pickQuestions(d.chapters), day: e.date.split('-').map(Number).join('.') };
}).filter((e) => !e.hidden && existsSync(`${root}photos/${e.n}.jpg`)).sort((a, b) => b.n - a.n);
if (!eps.length) throw new Error('載せる回がありません');

await rm(out, { recursive: true, force: true });
await mkdir(out + 'p', { recursive: true });
for (const e of eps) {
  const src = sharp(`${root}photos/${e.n}.jpg`);
  await src.clone().webp({ quality: 84 }).toFile(`${out}p/${e.n}.webp`);
  await src.clone().resize(320).webp({ quality: 78 }).toFile(`${out}p/${e.n}-s.webp`);
}

// 書体はサイト内に置く（使う文字の分だけ、ブラウザが読み込む）
await mkdir(out + 'f');
let css = '';
for (const [pkg, w] of [['shippori-mincho', 700], ['zen-kaku-gothic-new', 400], ['zen-kaku-gothic-new', 700]]) {
  const dir = `${root}node_modules/@fontsource/${pkg}/`;
  css += (await readFile(`${dir}${w}.css`, 'utf8')).replace(/\/\*.*?\*\//gs, '').replace(/,\s*url\([^)]+\)\s*format\(['"]woff['"]\)/g, '').replace(/\.\/files\//g, 'f/').replace(/\s*\n\s*/g, '');
  for (const f of await readdir(dir + 'files')) if (css.includes(`f/${f})`)) await cp(dir + 'files/' + f, out + 'f/' + f);
}
css += await readFile(root + 'src/style.css', 'utf8');
const js = await readFile(root + 'src/app.js', 'utf8');
const v = createHash('sha256').update(css + js).digest('hex').slice(0, 8);
await writeFile(out + 'style.css', css); await writeFile(out + 'app.js', js);
for (const f of ['og.jpg', 'icon.svg', 'icon-180.png']) if (existsSync(root + 'src/' + f)) await cp(root + 'src/' + f, out + f);

// data/closed がある間は、公開用には「準備中」だけを書き出す（中身を見るときは OPEN=1 npm run build）
if (existsSync(root + 'data/closed') && !process.env.OPEN) {
  await rm(out, { recursive: true, force: true }); await mkdir(out);
  const wait = '<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>準備中</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#0b1411;color:#e4f3e3;font:22px/2 serif"><p>ただいま準備中です。</p></body></html>';
  await writeFile(out + 'index.html', wait); await writeFile(out + '404.html', wait);
  console.log('準備中ページだけを書き出しました'); process.exit(0);
}

const yt = (e, s = 0) => `https://www.youtube.com/watch?v=${e.id}${s ? `&t=${s}s` : ''}`;
const play = (e, s = 0) => `href="${h(yt(e, s))}" data-v="${e.id}" data-s="${s}" data-t="${h(`#${e.n} ${e.name}`)}"`;
const img = (e, up, o = {}) => `<img src="${up}p/${e.n}${o.s ? '-s' : ''}.webp" alt="${o.deco ? '' : h(e.name + 'さんの収録中の写真')}" width="506" height="710"${o.eager ? '' : ' loading="lazy"'} decoding="async"${o.vt ? ` style="view-transition-name:who"` : ''}>`;
const qlist = (e, qs) => qs.length ? `<ol class="qs">${qs.map((q) => `<li><a ${play(e, q.s)}><time>${q.t}</time><span>${h(q.q)}</span></a></li>`).join('')}</ol>` : '';

const page = ({ up, title, desc, og, path, body }) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${h(title)}</title>
<meta name="description" content="${h(desc)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${h(title)}"><meta property="og:description" content="${h(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${h(og)}"><meta property="og:site_name" content="騒がしい自習室"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0b1411">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${up}icon-180.png">
<link rel="stylesheet" href="${up}style.css?${v}">
<script src="${up}app.js?${v}" defer></script>
</head>
<body>
<a class="skip" href="#main">本文へ</a>
${body}
<footer><div class="in"><p class="min">次の月曜、<br>また一つ灯ります。</p>
<nav aria-label="配信先"><a href="https://www.youtube.com/@noisystudyroom">YouTube</a><a href="https://open.spotify.com/show/033XrQOUG2qLNHDLtBC7ce">Spotify</a><a href="https://podcasts.apple.com/us/podcast/id6795637556">Apple Podcasts</a><a href="https://noisy-study-room.vercel.app">出演者の方はこちら</a></nav></div></footer>
<aside class="pl" aria-label="再生中" hidden><div><span></span><button type="button">閉じる</button></div></aside>
</body>
</html>
`;

const now = eps[0];
const LIT = [4, 8, 10, 13, 14, 20]; // はじめに灯っている席
const firsts = eps.slice(1, 4); // スクリプトが動かないときの3人。ふだんは app.js が訪れるたびに選び直す
const row = (e, i) => `<li><a class="row${i === 1 ? ' cur' : ''}" href="${e.n}/" data-img="p/${e.n}.webp" data-alt="${h(e.name)}さんの収録中の写真" data-intro="${h(e.short)}"><small>${e.n}</small><b>${h(e.name)}</b><span>${h(e.lab)}</span></a></li>`;

await writeFile(out + 'index.html', page({ up: '', path: '', title: '騒がしい自習室', desc: ABOUT + '毎週月曜更新。', og: SITE + 'og.jpg', body: `
<header class="hero">
<nav class="wall" aria-label="出演者">${eps.slice(0, 21).map((e, i) => `<a class="seat${i === 0 ? ' new on' : LIT.includes(i) ? ' on' : ''}"${LIT.includes(i) ? ' data-lit="1"' : ''} style="--i:${i}" href="${e.n}/" aria-label="${h(e.name)}">${img(e, '', { deco: 1, eager: 1 })}<span>${i ? '' : '今週　'}${h(e.name)}</span></a>`).join('')}</nav>
<div class="title"><div><p>ようこそ。静かなのは、入口だけです。</p><h1 class="big">騒がしい自習室</h1></div>
<button class="sw" type="button" aria-pressed="false" hidden><i aria-hidden="true"></i><span>明かりをつける</span></button></div>
</header>
<main id="main">
<section class="say"><div class="in"><h2><s>私語厳禁</s><span class="now">人生の話、大歓迎。</span></h2><p>${ABOUT}<b>毎週月曜更新。</b></p></div></section>
<section class="week"><div class="in"><figure><a href="${now.n}/">${img(now, '')}</a></figure><div><h2>今週の席</h2><p class="meta">第${now.n}回　${now.day}</p><h3><a href="${now.n}/">${h(now.name)}</a></h3><p class="lab">${h(now.lab)}</p><p>${h(now.short)}</p>${qlist(now, now.qs)}<div class="act"><a class="bt on" ${play(now)}>この回を聴く</a><a class="bt" href="${now.n}/">${h(now.name)}さんのページ</a></div></div></div></section>
<section class="all" id="list"><div class="in"><h2>席についた人たち</h2><div><ol>${eps.map(row).join('')}</ol><div class="peek" aria-hidden="true">${img(eps[1] || now, '')}<p>${h((eps[1] || now).short)}</p></div></div></div></section>
<section class="first"><div class="in"><h2>はじめての方は、この${firsts.length}人から</h2><div class="trio" aria-live="polite">${firsts.map((e) => `<a href="${e.n}/"><div>${img(e, '')}</div><p class="lab">${h(e.lab)}</p><p class="meta">第${e.n}回　${h(e.name)}</p></a>`).join('')}</div><button class="bt again" type="button" hidden>別の3人に会う</button></div></section>
</main>` }));

for (const [i, e] of eps.entries()) {
  const nx = eps[i - 1], pv = eps[i + 1];
  const near = (x, t, c = '') => x ? `<a${c} href="../${x.n}/">${c ? '' : img(x, '../', { s: 1, deco: 1 })}<span><small>${t}</small><b>${h(x.name)}</b></span>${c ? img(x, '../', { s: 1, deco: 1 }) : ''}</a>` : '';
  await mkdir(`${out}${e.n}`);
  await writeFile(`${out}${e.n}/index.html`, page({ up: '../', path: `${e.n}/`, title: `${e.name}｜騒がしい自習室 #${e.n}`, desc: e.short, og: `https://i.ytimg.com/vi/${e.id}/maxresdefault.jpg`, body: `
<header class="top"><a href="../">騒がしい自習室</a><a href="../#list">出演者一覧</a></header>
<main id="main" class="who"><div class="in"><figure>${img(e, '../', { eager: 1 })}</figure><div><p class="meta">第${e.n}回　${e.day}</p><h1>${h(e.name)}</h1><p class="lab">${h(e.lab)}</p><div class="txt">${(e.intro.length ? e.intro : [e.short]).map((p) => `<p>${h(p)}</p>`).join('')}</div>
<div class="act" style="margin-top:30px"><a class="bt on" ${play(e)}>この回を聴く</a><a class="bt" href="${h(yt(e))}">YouTube</a>${e.spotify ? `<a class="bt" href="${h(e.spotify)}">Spotify</a>` : ''}</div>
${e.chapters.length ? `<h2>気になるところから聴く</h2>${qlist(e, e.chapters)}` : ''}</div></div></main>
<nav class="near" aria-label="前後の回"><div class="in">${near(pv, '前の席')}${near(nx, '次の席', ' class="r"')}</div></nav>` }));
}
await writeFile(out + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...eps.map((e) => e.n + '/')].map((p) => `<url><loc>${SITE}${p}</loc></url>`).join('')}</urlset>\n`);
await writeFile(out + '404.html', `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>空席です</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#0b1411;color:#e4f3e3;font:18px/2 serif"><p style="font-size:40px;margin:0">この席は、空いています。</p><p><a style="color:inherit" href="/noisystudyroom/">自習室の入口へ</a></p></body></html>`);
console.log(`${eps.length}回分を書き出しました（最新 #${now.n} ${now.name}）`);
