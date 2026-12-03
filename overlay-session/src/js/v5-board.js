/* 근거 보드: AI에게서 받은 자료 가운데 판단에 쓸 것을 모아 두는 곳.
   자료마다 주목한 곳(Lot, 웨이퍼, 이벤트)을 직접 눌러 표시하고, 본 것을 한 줄로 적는다. 판정은 이 근거에 연결한다. */
(function () {
  'use strict';
  const V = window.V5, C = V.C, esc = V.esc, LN = V.LN, TN = V.TN;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const items = () => V.S.board;
  const has = spec => items().some(e => same(e.spec, spec));
  const get = id => items().find(e => e.id === id);
  const noOf = id => items().findIndex(e => e.id === id) + 1;
  let toastT = null;
  function toast(msg) {
    const t = document.getElementById('v5-toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('on'); t.hidden = true; }, 2200);
  }
  function pin(spec, askId) {
    if (has(spec)) return true;
    if (V.S.p6.final) { toast('판정을 최종 확정한 뒤에는 근거를 더 담을 수 없습니다.'); return false; }
    const id = 'E' + (items().reduce((m, e) => Math.max(m, +e.id.slice(1)), 0) + 1), title = V.viz.titleOf(spec);
    items().push({ id, spec, title, obs: '', marks: [], step: V.cur(), t: Date.now(), ask: askId || null });
    V.log('evidence_pin', { ev: id, title, spec }); V.save(); render();
    toast(`근거 ${noOf(id)}로 담았습니다.`);
    return true;
  }
  function unpin(id) {
    const i = items().findIndex(e => e.id === id); if (i < 0) return;
    const p6 = V.S.p6; Object.values(p6.cuts).concat(Object.values(p6.excl)).forEach(c => { c.ev = (c.ev || []).filter(x => x !== id); });
    items().splice(i, 1); V.log('evidence_unpin', { ev: id }); V.save(); render();
  }
  const markLabel = m => (m[0] === 'L' ? LN(m.slice(1)) : m[0] === 'W' ? `${LN(m.slice(1).split('-')[0])} 척 ${m.split('-')[1]}` : (() => { const e = C.events.find(q => q.id === m); return e ? `${TN(e.before)} ${e.text.split(/[,.(]/)[0]}` : m; })());
  const markKey = el => { const w = el.closest('[data-wf]'); if (w) return 'W' + w.dataset.wf; const ev = el.closest('[data-ev]'); if (ev && ev.tagName === 'TR') return ev.dataset.ev; const l = el.closest('[data-lot]'); return l ? 'L' + l.dataset.lot : null; };
  function paintMarks(art, e) {
    art.querySelectorAll('.v5-card-b [data-lot], .v5-card-b [data-wf], .v5-card-b tr[data-ev]').forEach(n => { const k = n.dataset.wf ? 'W' + n.dataset.wf : n.dataset.ev ? n.dataset.ev : 'L' + n.dataset.lot; n.classList.toggle('on', e.marks.indexOf(k) >= 0); });
    const box = art.querySelector('.v5-ev-marks');
    box.innerHTML = e.marks.length ? '<span class="v5-lab">표시한 곳</span>' + e.marks.map(m => `<span class="v5-mk">${esc(markLabel(m))}</span>`).join('') : '<span class="v5-hint">자료에서 주목한 Lot이나 웨이퍼, 이벤트를 눌러 표시해 보세요.</span>';
  }
  function draw(box) {
    const list = items(), locked = !!V.S.p6.final;
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = '<div class="v5-empty"><b>아직 담은 근거가 없습니다</b><p>오른쪽 AI에게 자료를 요청하고, 받은 자료에서 ‘근거로 담기’를 눌러 보세요.</p></div>'; return; }
    list.forEach((e, i) => {
      const art = document.createElement('article'); art.className = 'v5-ev'; art.dataset.id = e.id;
      const card = V.viz.card(e.spec, {}); card.classList.add('marking');
      art.innerHTML = `<header><span class="v5-ev-no">근거 ${i + 1}</span><b>${esc(e.title)}</b><button type="button" class="v5-ev-rm" aria-label="근거에서 빼기"${locked ? ' hidden' : ''}>빼기</button></header>`;
      card.querySelector('.v5-card-h').remove(); art.appendChild(card);
      const foot = document.createElement('div'); foot.className = 'v5-ev-f';
      foot.innerHTML = `<div class="v5-ev-marks"></div><label class="v5-ev-obs"><span class="v5-lab">이 자료에서 본 것</span><input type="text" maxlength="160" placeholder="한 줄로 적어 두세요. 예) ○○부터 ○○가 약 ○○ 바뀌어 이어진다" value="${esc(e.obs)}"${locked ? ' disabled' : ''}></label>`;
      art.appendChild(foot); box.appendChild(art); paintMarks(art, e);
      art.querySelectorAll('.v5-wf').forEach(b => { const z = document.createElement('i'); z.className = 'v5-wf-z'; z.title = '크게 보기'; z.textContent = '확대'; b.appendChild(z); });
      if (locked) card.classList.remove('marking');
    });
  }
  function render() { document.querySelectorAll('[data-board]').forEach(draw); V.emit('board'); }
  document.addEventListener('click', e => {
    const art = e.target.closest && e.target.closest('.v5-ev'); if (!art || !art.closest('[data-board]')) return;
    const it = get(art.dataset.id); if (!it) return;
    if (e.target.closest('.v5-ev-rm')) { unpin(it.id); return; }
    if (e.target.closest('.v5-wf-z')) { e.stopPropagation(); const w = e.target.closest('[data-wf]'); document.getElementById('v5-zoom').querySelector('.b').innerHTML = V.viz.waferSvg(C.lots[w.dataset.wf.split('-')[0] - 1], +w.dataset.wf.split('-')[1]) + `<p>${LN(w.dataset.wf.split('-')[0])}, 척 ${w.dataset.wf.split('-')[1]} 웨이퍼</p>`; document.getElementById('v5-zoom').showModal(); return; }
    if (V.S.p6.final || !e.target.closest('.v5-card-b')) return;
    const k = markKey(e.target); if (!k) return;
    const i = it.marks.indexOf(k); if (i >= 0) it.marks.splice(i, 1); else it.marks.push(k);
    V.log('evidence_mark', { ev: it.id, mark: k, on: i < 0 }); V.save(); paintMarks(art, it); V.emit('board');
  });
  document.addEventListener('change', e => {
    const inp = e.target.closest && e.target.closest('.v5-ev-obs input'); if (!inp) return;
    const it = get(inp.closest('.v5-ev').dataset.id); if (!it) return;
    if (it.obs === inp.value.trim()) return;
    it.obs = inp.value.trim(); V.log('evidence_note', { ev: it.id, text: it.obs }); V.save();
    document.querySelectorAll(`[data-board] .v5-ev[data-id="${it.id}"] .v5-ev-obs input`).forEach(x => { if (x !== inp) x.value = it.obs; }); V.emit('board');
  });
  // 근거가 담고 있는 정보의 종류 (자동 판정에서 '근거의 종류'만 볼 때 쓴다)
  function tags(e) {
    const s = e.spec, ms = s.metrics || [];
    return { raw: ms.some(m => /^raw/.test(m)) || s.kind === 'delta', meas: ms.some(m => /^(K\d|avr|sig)/.test(m)) || s.kind === 'spec' || (s.kind === 'map' && s.view === 'meas'),
      event: s.kind === 'events', img: s.kind === 'img', resid: (s.kind === 'map' && s.view === 'resid') || ms.some(m => /^rsd/.test(m)),
      perWafer: s.by === 'chuck' || s.kind === 'img' || (s.kind === 'map' && s.chuck > 0), corr: s.kind === 'corr' || ms.some(m => /^corr/.test(m)) };
  }
  V.board = { pin, unpin, has, items, get, noOf, render, tags, markLabel, toast };
})();
