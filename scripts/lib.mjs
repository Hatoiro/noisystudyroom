// YouTube のタイトルと概要欄を読み解く部品
export const TITLE = /【\s*(?:騒がしい自習室|Noisy Study Room)\s*[#＃]\s*(\d+)\s*([^】]*)】/i;

export function parseTitle(title) {
  const m = title.match(TITLE);
  if (!m) return null;
  return { n: Number(m[1]), name: m[2].trim() || `第${m[1]}回のゲスト`, lab: title.replace(TITLE, '').trim() };
}

const secs = (t) => t.split(':').reduce((a, x) => a * 60 + Number(x), 0);

// 概要欄 → 紹介文・目次・Spotify
export function parseDesc(desc = '') {
  const intro = [];
  const chapters = [];
  let body = true;
  for (const raw of desc.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    const c = line.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})[\s　]*(\S.*)$/);
    if (c) { body = false; chapters.push({ t: c[1].replace(/^0(\d:)/, '$1'), s: secs(c[1]), q: c[2].trim() }); continue; }
    if (/^(【?目次|Timestamps|Chapters|-{4,})/i.test(line)) body = false;
    if (body && line && !/https?:\/\//.test(line) && !/^[*＊]/.test(line)) intro.push(line);
  }
  const sp = desc.match(/https:\/\/open\.spotify\.com\/episode\/\w+/);
  return { intro, chapters, spotify: sp ? sp[0] : '' };
}

// 目次を前・中・後ろに分け、それぞれから一番気になる見出しを選ぶ
export function pickQuestions(chapters) {
  const ok = chapters.filter((c) => !/自己紹介|オープニング|最後に|後輩|メッセージ|アドバイス|Opening/i.test(c.q));
  if (ok.length <= 3) return ok;
  const score = (c) => (/[？?]/.test(c.q) ? 3 : 0) + (/「/.test(c.q) ? 2 : 0) + (/[！!]/.test(c.q) ? 1 : 0) - (c.q.length > 32 ? 2 : 0);
  return [0, 1, 2].map((i) => {
    const part = ok.slice(Math.floor((i * ok.length) / 3), Math.floor(((i + 1) * ok.length) / 3));
    return part.reduce((a, b) => (score(b) > score(a) ? b : a));
  });
}

// 一覧用に、文の切れ目で短くする
export function shorten(paras, max = 120) {
  const parts = paras.join('').match(/[^。！？!?]+[。！？!?]*/g) || [];
  let out = '';
  for (const p of parts) { if (out && (out + p).length > max) break; out += p; }
  return out.length > max + 60 ? out.slice(0, max) + '…' : out;
}

export function parseFeed(xml) {
  const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
    const get = (re) => dec((e.match(re) || [])[1] || '');
    return {
      id: get(/<yt:videoId>([^<]+)</), title: get(/<title>([^<]*)</),
      date: jst(get(/<published>([^<]+)</)), desc: get(/<media:description>([\s\S]*?)<\/media:description>/),
    };
  }).filter((v) => /^[\w-]{11}$/.test(v.id));
}
const jst = (iso) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
