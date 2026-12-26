import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTitle, parseDesc, pickQuestions, parseFeed, shorten } from './lib.mjs';

test('タイトルから回と名前を取る', () => {
  assert.deepEqual(parseTitle('海外経験ゼロから日本代表に！【騒がしい自習室#22 茂木夏希】'), { n: 22, name: '茂木夏希', lab: '海外経験ゼロから日本代表に！' });
  assert.equal(parseTitle('From Bangladesh【Noisy Study Room #16】').name, '第16回のゲスト');
  assert.equal(parseTitle('番外編　春日神社の年末'), null);
});
test('概要欄を紹介文・目次・Spotifyに分ける', () => {
  const d = parseDesc('今回のゲストは高柳さん。\nケニアで会いました。\n\nサイト: https://example.com\nSpotify: https://open.spotify.com/episode/abc123?si=x\n\n目次-------------------\n0:00 オープニング\n01:02 どう育った？\n1:02:03 長い話');
  assert.deepEqual(d.intro, ['今回のゲストは高柳さん。', 'ケニアで会いました。']);
  assert.deepEqual(d.chapters.map((c) => [c.t, c.s]), [['0:00', 0], ['1:02', 62], ['1:02:03', 3723]]);
  assert.equal(d.spotify, 'https://open.spotify.com/episode/abc123');
});
test('見出しは最大3つ。自己紹介は選ばない', () => {
  const q = pickQuestions(['自己紹介', 'A', 'なぜ？', 'B', '「C」', 'D', 'E？', '後輩へのメッセージ'].map((q, s) => ({ q, s })));
  assert.deepEqual(q.map((x) => x.q), ['なぜ？', '「C」', 'E？']);
  assert.deepEqual(pickQuestions([]), []);
});
test('RSSを読む。日付は日本時間', () => {
  const [v] = parseFeed('<feed><entry><yt:videoId>f3-Xov9eLzo</yt:videoId><title>A &amp; B</title><published>2026-12-20T16:00:00+00:00</published><media:group><media:description>x\n0:00 y</media:description></media:group></entry></feed>');
  assert.deepEqual(v, { id: 'f3-Xov9eLzo', title: 'A & B', date: '2026-12-21', desc: 'x\n0:00 y' });
});
test('短い紹介は文の切れ目で切る', () => assert.equal(shorten(['あ'.repeat(80) + '。', 'い'.repeat(80) + '。']), 'あ'.repeat(80) + '。'));
