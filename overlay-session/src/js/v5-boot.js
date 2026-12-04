/* 시작: 각 PART를 켜고, 저장된 대화와 근거를 다시 그리고, 스텝 이동을 기록한다. */
(function () {
  'use strict';
  const V = window.V5; if (!V) return;
  const safe = (n, f) => { try { f(); } catch (e) { console.error('v5 init ' + n, e); } };
  safe('p5', () => V.p5.init()); safe('p6', () => V.p6.init()); safe('p7', () => V.p7.init()); safe('p8', () => V.p8.init()); safe('rec', () => V.rec.init());
  safe('board', () => V.board.render());
  safe('recbtn', () => { const side = document.getElementById('v3-side'), b = document.getElementById('v5-rec-btn'); if (!b) return; if (!side) { b.classList.add('float'); return; } const f = document.createElement('div'); f.className = 'v5-sidefoot'; f.appendChild(b); side.appendChild(f); side.classList.add('v5-hasfoot'); });
  const down = () => { if (window.V3AG) V3AG.chat.scrollTop = V3AG.chat.scrollHeight; };
  safe('chat', () => { V.ai.restore(); if (window.V3AG) { V3AG.resetSug(); down(); } });
  // 채팅 입력창 위: 지금 스텝에서 쓸 수 있는 요청 예시 (대화가 쌓인 뒤에도 보이게)
  safe('examples', () => {
    const form = document.querySelector('#v3-ag-chat form, .v3-chat form, #v3-agent form'); if (!form || !window.V5AI) return;
    const row = document.createElement('div'); row.className = 'v5-exrow'; form.parentNode.insertBefore(row, form);
    const paint = () => { const sec = document.getElementById(V.cur()), ex = sec && V5AI.examples(sec), has = !!document.querySelector('#v3-ag-chat .v3-msg');
      const chat = document.getElementById('v3-ag-chat'), stick = chat && chat.scrollHeight - chat.scrollTop - chat.clientHeight < 120;
      const html = ex ? '<span>요청 예시</span>' + ex.map(t => `<button type="button">${V.esc(t)}</button>`).join('') : '', hid = !ex || !has;
      if (row.hidden === hid && row.dataset.h === html) return;
      row.hidden = hid; row.dataset.h = html; row.innerHTML = html; if (stick) chat.scrollTop = chat.scrollHeight; };
    row.addEventListener('click', e => { const b = e.target.closest('button'); if (b && window.V3AG) V3AG.draft(b.textContent); });
    V.exrow = paint; paint(); down(); setTimeout(down, 250);
    new MutationObserver(paint).observe(document.getElementById('v3-ag-chat') || form.parentNode, { childList: true, subtree: true });
  });
  if (window.V3 && V3.onShow) {
    let last = null;
    V3.onShow('*', s => {
      if (last && last.id !== s.id) V.log('step_view', { from: last.id, sec: Math.round((Date.now() - last.t) / 1000) });
      last = { id: s.id, t: Date.now() };
      if (V.exrow) V.exrow();
      if (/^s-6-/.test(s.id)) safe('p6 draw', () => { V.p6.drawAll(); V.board.render(); });
      if (/^s-5-/.test(s.id)) safe('p5 draw', () => V.p5.draw());
    });
  }
  V.on(t => { if ((t === 'gate' || t === 'p6') && window.V3) V3.refresh(); });
  if (window.V3 && V3.refresh) V3.refresh();
})();
