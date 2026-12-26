// 出演者の確認用。dist/ を合言葉で暗号化して preview/ に書き出す（使い方: PASS=合言葉 node scripts/preview.mjs）
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { webcrypto as c } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)), src = root + 'dist/', out = root + 'preview/';
const pass = process.env.PASS;
if (!pass || pass.length < 12) throw new Error('PASS に12文字以上の合言葉を入れてください');
const ITER = 600000, salt = c.getRandomValues(new Uint8Array(16)), b64 = (b) => Buffer.from(b).toString('base64');
const base = await c.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);

await rm(out, { recursive: true, force: true }); await mkdir(out);
for (const f of ['style.css', 'app.js', 'icon.svg', 'icon-180.png', 'f']) await cp(src + f, out + f, { recursive: true });

const bar = '<p style="margin:0;padding:10px 20px;background:#ffd84d;color:#0b1411;font-weight:700;font-size:15px;line-height:1.6;text-align:center">出演者のみなさんに確認してもらうためのページです。まだ公開していません。コミュニティサイトとは別のサイトです。</p>';
const shell = (up) => `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="strict-origin-when-cross-origin"><title>出演者確認用</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;background:#0b1411;color:#e4f3e3;font:17px/1.9 'Hiragino Sans','Yu Gothic',sans-serif;padding:24px;box-sizing:border-box}form{max-width:22em}h1{font-size:24px;line-height:1.5;margin:0 0 8px}label{display:block;margin:20px 0 6px;font-weight:700}input,button{font:inherit;width:100%;box-sizing:border-box;min-height:52px;padding:8px 14px;border-radius:3px;border:1px solid #e4f3e3}input{background:#fff;color:#000}button{margin-top:12px;background:#e4f3e3;color:#0b1411;font-weight:700;cursor:pointer}p{margin:0}#m{min-height:2em;margin-top:8px;color:#ffd84d}</style></head>
<body><form hidden><h1>出演者確認用のページです</h1><p>お送りした合言葉を入れてください。</p><label for="k">合言葉</label><input id="k" autocomplete="off" autocapitalize="off" spellcheck="false"><button>開く</button><p id="m" role="status"></p></form><noscript>このページを見るには JavaScript が必要です。</noscript>
<script src="${up}open.js"></script></body></html>
`;
await writeFile(out + 'open.js', `(async()=>{
const S='nsr-preview',f=document.querySelector('form'),m=document.getElementById('m'),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const store={get(){try{return localStorage.getItem(S)}catch{}},set(v){try{v?localStorage.setItem(S,v):localStorage.removeItem(S)}catch{}}};
const data=fetch('page.bin').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()});data.catch(()=>{});
const open=async p=>{
 const buf=new Uint8Array(await data);
 const b=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveKey']);
 const k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un('${b64(salt)}'),iterations:${ITER}},b,{name:'AES-GCM',length:256},false,['decrypt']);
 const d=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},k,buf.slice(12))));
 store.set(p);let h=d.html;
 for(const[n,v]of Object.entries(d.img))h=h.split(n).join(URL.createObjectURL(new Blob([un(v)],{type:'image/webp'})));
 document.open();document.write(h);document.close();
};
const h=decodeURIComponent(location.hash.slice(1)),given=h.startsWith('k=')?h.slice(2):'';
if(given)history.replaceState(null,'',location.pathname);
const p=given||store.get();
if(p){try{return await open(p)}catch{store.set('')}}
f.hidden=false;if(given)m.textContent='リンクの合言葉が違うようです。';
f.addEventListener('submit',async e=>{e.preventDefault();m.textContent='開いています…';try{await open(document.getElementById('k').value.trim())}catch{m.textContent='合言葉が違うようです。'}});
})();
`);
await writeFile(out + 'robots.txt', 'User-agent: *\nDisallow: /\n'); await writeFile(out + '.nojekyll', '');

const dirs = ['', ...(await readdir(src, { withFileTypes: true })).filter((d) => d.isDirectory() && /^\d+$/.test(d.name)).map((d) => d.name + '/')];
for (const d of dirs) {
  const up = d ? '../' : '';
  let html = (await readFile(src + d + 'index.html', 'utf8')).replace("img-src 'self' data:", "img-src 'self' data: blob:")
    .replace(/<meta property="og:[^>]*>|<meta name="twitter:[^>]*>|<link rel="canonical"[^>]*>/g, '').replace('<head>', '<head><meta name="robots" content="noindex">')
    .replace(/(<a class="skip"[^>]*>.*?<\/a>)/, '$1' + bar);
  const img = {};
  for (const n of new Set(html.match(/(?:\.\.\/)?p\/\d+(?:-s)?\.webp/g))) img[n] = b64(await readFile(src + n.replace('../', '')));
  const iv = c.getRandomValues(new Uint8Array(12));
  const enc = await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify({ html, img })));
  await mkdir(out + d, { recursive: true });
  await writeFile(out + d + 'index.html', shell(up)); await writeFile(out + d + 'page.bin', Buffer.concat([iv, Buffer.from(enc)]));
}
console.log(dirs.length + 'ページを暗号化しました');
