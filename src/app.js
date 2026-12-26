{
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wall = document.querySelector('.wall');
if (wall) {
  const seats = [...wall.children];
  const sw = document.querySelector('.sw');
  let all = false, timer;
  sw.hidden = false;
  sw.addEventListener('click', () => {
    all = !all;
    wall.classList.remove('flick');
    seats.forEach((s) => { if (!s.classList.contains('new')) s.classList.toggle('on', all || s.dataset.lit === '1'); });
    sw.setAttribute('aria-pressed', all);
    sw.lastElementChild.textContent = all ? '明かりを消す' : '明かりをつける';
  });
  // 1.9秒ごとに、だれか1人の明かりが消えて、別の1人が灯る
  const step = () => {
    if (all || document.hidden || scrollY > innerHeight) return;
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const vis = seats.filter((s) => s.offsetParent && !s.classList.contains('new'));
    const on = vis.filter((s) => s.classList.contains('on')), off = vis.filter((s) => !s.classList.contains('on'));
    if (!off.length) return;
    wall.classList.add('flick');
    const next = pick(off); next.classList.add('on'); next.dataset.lit = '1';
    if (on.length > 5) { const o = pick(on); o.classList.remove('on'); o.dataset.lit = ''; }
  };
  const run = () => { clearInterval(timer); if (!calm.matches) timer = setInterval(step, 1900); };
  calm.addEventListener('change', run); run();
}

// 一覧：触れた人の写真を横に出す
const peek = document.querySelector('.peek');
if (peek) {
  const rows = [...document.querySelectorAll('.row')], img = peek.querySelector('img'), txt = peek.querySelector('p');
  const show = (r) => {
    rows.forEach((x) => x.classList.toggle('cur', x === r));
    img.src = r.dataset.img; img.alt = r.dataset.alt; txt.textContent = r.dataset.intro;
  };
  rows.forEach((r) => ['pointerenter', 'focus'].forEach((e) => r.addEventListener(e, () => show(r))));
}

// 見出しを押すと、その場面から小窓で再生（スクリプトが無ければ YouTube が開く）
const pl = document.querySelector('.pl');
const close = () => { pl.hidden = true; pl.querySelector('iframe')?.remove(); document.querySelectorAll('.now[data-v]').forEach((a) => a.classList.remove('now')); };
pl.querySelector('button').addEventListener('click', close);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pl.hidden) close(); });
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-v]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); close();
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.v}?autoplay=1&playsinline=1&rel=0&start=${a.dataset.s || 0}`;
  f.title = a.dataset.t; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.referrerPolicy = 'strict-origin-when-cross-origin';
  pl.prepend(f); pl.querySelector('span').textContent = a.dataset.t; pl.hidden = false;
  if (a.closest('.qs')) a.classList.add('now');
});
}
