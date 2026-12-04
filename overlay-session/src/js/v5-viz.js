/* 자료 카드: AI가 뽑아 주는 그래프, 표, 지도, 이미지. 같은 명세(spec)로 채팅과 근거 보드 양쪽에 다시 그린다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, KEYS = V.KEYS, fx = V.fx, esc = V.esc, LN = V.LN, TN = V.TN;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const RED = '#d32f2f';
  let uid = 0;

  // ---- 볼 수 있는 값 목록 ----
  const M = {};
  // 제목용: 같은 종류의 K는 묶어 적는다 (보정 전 오차 rawK1~K6)
  const names = ms => { const fam = {}, order = []; ms.forEach(m => { const x = /^(raw|corr)?K(\d)$/.exec(m.id), f = x ? (x[1] || 'meas') : m.id; if (!fam[f]) { fam[f] = []; order.push(f); } fam[f].push(x ? +x[2] : m.label); });
    return order.map(f => { const a = fam[f]; if (typeof a[0] !== 'number') return a[0]; const pre = { raw: '보정 전 오차 rawK', corr: '보정값 K', meas: '측정 K' }[f], cont = a.length > 2 && a.every((v, i) => !i || v === a[i - 1] + 1); return pre + (cont ? a[0] + '~K' + a[a.length - 1] : a.join(', K')); }).join(', '); };
  const add = (id, o) => { M[id] = Object.assign({ id }, o); };
  [['avr', 'avr', 3, true], ['sig', '3sig', 8, false], ['rsd', 'rsd', null, false]].forEach(([p, lab, spec, zero]) => ['X', 'Y'].forEach(ax => add(p + ax, {
    label: `${lab} ${ax}`, unit: 'nm', d: 2, lot: l => l.st[p + ax], ch: (l, w) => l.stCh[w][p + ax],
    lines: spec == null ? [] : zero ? [{ v: spec, label: `spec ±${spec} nm` }, { v: -spec }] : [{ v: spec, label: `spec ${spec} nm` }], zero })));
  KEYS.forEach(k => {
    add(k, { label: `측정 ${k}`, unit: V.unit(k), d: V.dec(k), lot: l => l.st.K[k], ch: (l, w) => l.stCh[w].K[k], zero: true });
    add('raw' + k, { label: `보정 전 오차 raw${k}`, unit: V.unit(k), d: V.dec(k), lot: l => l.rawEst[k], ch: (l, w) => l.rawEstCh[w][k] });
    add('corr' + k, { label: `보정값 ${k}`, unit: V.unit(k), d: V.dec(k), lot: l => l.C[k], ch: null });
  });
  add('removed', { label: '뺀 튄 점 수', unit: '개', d: 0, lot: l => l.st.removed, ch: (l, w) => l.stCh[w].removed });
  const lots = spec => (spec.lots && spec.lots.length ? spec.lots : C.lots.map(l => l.n)).map(n => C.lots[n - 1]).filter(Boolean);

  // ---- 추세 그래프 (v4 그래프와 같은 모양) ----
  function chartSvg(o) {
    const W = o.w || 420, H = o.h || 190, L = 46, R = 12, T = 20, B = 26, n = o.labels.length;
    const vals = o.series.flatMap(s => s.values.filter(v => v != null && isFinite(v))).concat((o.lines || []).map(l => l.v)).concat(o.zero ? [0] : []);
    let vmin = Math.min(...vals), vmax = Math.max(...vals); if (vmax - vmin < 1e-9) { vmax += 1; vmin -= 1; }
    const pd = (vmax - vmin) * 0.1, lo = vmin - pd, hi = vmax + pd, span = vmax - vmin;
    const dec = span < 0.02 ? 4 : span < 0.2 ? 3 : span < 10 ? 1 : 0, fmt = v => (+v.toFixed(dec)).toFixed(dec).replace('-', '−');
    const X = i => L + (W - L - R) * (n === 1 ? 0.5 : i / (n - 1)), Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    const line = css('--line'), muted = css('--muted'), mono = css('--mono'), fg = css('--fg');
    let s = '';
    for (let k = 0; k <= 4; k++) {
      const v = vmin + span * k / 4, y = Y(v), end = k === 0 || k === 4;
      s += `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" stroke="${line}" stroke-width="1"/><text x="${L - 6}" y="${y + 4}" font-size="10.5" fill="${end ? fg : muted}" font-weight="${end ? 600 : 400}" text-anchor="end" font-family="${mono}">${fmt(v)}</text>`;
    }
    const colW = n > 1 ? (W - L - R) / (n - 1) : W - L - R;
    o.labels.forEach((lb, i) => {
      s += `<rect class="v5-lotcol" data-lot="${o.lotNos[i]}" x="${X(i) - colW / 2}" y="${T - 4}" width="${colW}" height="${H - T - B + 8}"><title>${esc(lb)}</title></rect>`;
      s += `<text x="${X(i)}" y="${H - 8}" font-size="10" fill="${muted}" text-anchor="middle" font-family="${mono}">${esc(lb.replace('Lot', 'L'))}</text>`;
    });
    (o.markers || []).forEach(m => { const x = X(m.pos); s += `<g class="v5-evmark"><line x1="${x}" y1="${T - 2}" x2="${x}" y2="${H - B}" stroke="${muted}" stroke-dasharray="3 4"/><text x="${x}" y="${T - 6}" font-size="9.5" fill="${muted}" text-anchor="middle">${esc(m.short)}</text><title>${esc(m.label)}</title></g>`; });
    (o.lines || []).forEach(l => { const y = Y(l.v); s += `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" stroke="${RED}" stroke-width="1.6"/>${l.label ? `<text x="${W - R - 4}" y="${y - 4}" font-size="10" fill="${RED}" text-anchor="end">${esc(l.label)}</text>` : ''}`; });
    if (o.zero) { const y = Y(0); s += `<line x1="${L}" y1="${y}" x2="${W - R}" y2="${y}" stroke="${muted}" stroke-width="1"/>`; }
    const ns = o.series.length, step = Math.min(6, colW / (ns + 2));
    o.series.forEach((se, si) => {
      const dx = (si - (ns - 1) / 2) * step;
      const pts = se.values.map((v, i) => (v == null ? null : [X(i) + dx, Y(v), v, o.labels[i]])).filter(Boolean);
      if (o.join !== false) s += `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${se.color}" stroke-width="1.2" stroke-opacity=".45"${se.shape === 'sq' ? ' stroke-dasharray="4 3"' : ''}/>`;
      pts.forEach(p => { const tip = `<title>${esc(se.name)} ${esc(p[3])}: ${fx(p[2], o.d)}</title>`;
        s += se.shape === 'sq' ? `<rect x="${p[0] - 3.5}" y="${p[1] - 3.5}" width="7" height="7" fill="${css('--surface')}" stroke="${se.color}" stroke-width="1.8">${tip}</rect>` : `<circle cx="${p[0]}" cy="${p[1]}" r="3.4" fill="${se.color}">${tip}</circle>`; });
    });
    return `<svg class="v5-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || '')}">${s}</svg>`;
  }
  const markers = ls => C.events.map(e => ({ e, i: ls.findIndex(l => l.n === e.before) })).filter(q => q.i > 0).map(q => ({ pos: q.i - 0.5, short: TN(q.e.before), label: `${TN(q.e.before)} (${LN(q.e.before - 1)}${V.jo(q.e.before - 1, '과', '와')} ${LN(q.e.before)} 사이) ${q.e.kind}: ${q.e.text}` }));
  const series = (m, ls, by) => (by === 'chuck' && m.ch
    ? [{ name: '척 1 (C1)', color: css('--arrow'), values: ls.map(l => m.ch(l, 1)) }, { name: '척 2 (C2)', color: css('--model'), shape: 'sq', values: ls.map(l => m.ch(l, 2)) }]
    : [{ name: 'Lot 값', color: css('--arrow'), values: ls.map(l => m.lot(l)) }]);
  const legend = (ser, hasSpec, hasEv) => '<div class="legend">' + ser.map(se => `<span><b style="color:${se.color}">${se.shape === 'sq' ? '□' : '●'}</b> ${esc(se.name)}</span>`).join('')
    + (hasSpec ? `<span><i style="background:${RED}"></i>관리 기준</span>` : '') + (hasEv ? '<span><i class="v5-dash"></i>이벤트 기록이 있는 구간</span>' : '') + '</div>';

  function trend(spec) {
    const ls = lots(spec), ms = spec.metrics.map(id => M[id]).filter(Boolean), by = spec.by === 'chuck' ? 'chuck' : 'lot';
    const mk = markers(ls);
    const body = ms.map(m => { const ser = series(m, ls, by);
      return `<div class="v5-ch"><h5>${esc(m.label)} <small>(${m.unit}${by === 'chuck' && m.ch ? ', 척별' : ''})</small></h5>${chartSvg({ title: m.label, labels: ls.map(l => l.id), lotNos: ls.map(l => l.n), series: ser, lines: by === 'chuck' || /^(avr|sig)/.test(m.id) ? m.lines : [], zero: m.zero, markers: mk, d: m.d })}${legend(ser, (m.lines || []).length > 0, mk.length > 0)}</div>`; }).join('');
    return { title: names(ms) + ' 추세' + (by === 'chuck' ? ' (척별)' : ''), html: `<div class="v5-chs n${Math.min(ms.length, 2)}">${body}</div>`, kind: '추세 그래프', mark: 'lot' };
  }
  function table(spec) {
    const ls = lots(spec), ms = spec.metrics.map(id => M[id]).filter(Boolean), by = spec.by === 'chuck' ? 'chuck' : 'lot';
    const cols = by === 'chuck' ? ms.flatMap(m => (m.ch ? [[m, 1], [m, 2]] : [[m, 0]])) : ms.map(m => [m, 0]);
    const head = '<tr><th>Lot</th>' + cols.map(([m, w]) => `<th class="n">${esc(m.label.replace('보정 전 오차 ', ''))}${w ? ` C${w}` : ''}<small>${m.unit}</small></th>`).join('') + '</tr>';
    const rows = ls.map(l => `<tr data-lot="${l.n}"><td>${l.id}</td>` + cols.map(([m, w]) => { const v = w ? m.ch(l, w) : m.lot(l); const out = m.lines && m.lines.length && (w || /^(avr|sig)/.test(m.id)) && Math.abs(v) > m.lines[0].v; return `<td class="n${out ? ' out' : ''}">${fx(v, m.d)}</td>`; }).join('') + '</tr>').join('');
    return { title: names(ms) + ' 표' + (by === 'chuck' ? ' (척별)' : ''), html: `<div class="v5-tw"><table class="v5-t"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`, kind: '표', mark: 'lot' };
  }
  // 직전 Lot 대비 보정 전 오차 변화량(가장자리 135 mm 환산 nm)
  function delta(spec) {
    const ls = lots(spec), prev = n => (n <= 1 ? C.prior[0] : C.lots[n - 2].rawEst);
    const d = ls.map(l => KEYS.map(k => V.edge(k, l.rawEst[k] - prev(l.n)[k])));
    const tot = d.map(r => Math.max(Math.abs(r[0]) + Math.abs(r[2]) + Math.abs(r[4]), Math.abs(r[1]) + Math.abs(r[3]) + Math.abs(r[5])));
    const ser = [{ name: '직전 Lot 대비 변화량', color: css('--arrow'), values: tot }];
    const head = '<tr><th>Lot</th>' + KEYS.map(k => `<th class="n">Δraw${k}</th>`).join('') + '</tr>';
    const rows = ls.map((l, i) => `<tr data-lot="${l.n}"><td>${l.id}</td>` + d[i].map(v => `<td class="n">${fx(v, 1)}</td>`).join('') + '</tr>').join('');
    return { title: '직전 Lot 대비 보정 전 오차 변화량', kind: '변화량',
      html: `<div class="v5-chs n1"><div class="v5-ch"><h5>변화량 <small>(가장자리 135 mm에서의 어긋남으로 환산, nm)</small></h5>${chartSvg({ labels: ls.map(l => l.id), lotNos: ls.map(l => l.n), series: ser, zero: true, markers: markers(ls), d: 1 })}</div></div><div class="v5-tw"><table class="v5-t"><thead>${head}</thead><tbody>${rows}</tbody></table></div><p class="v5-cap">성분마다 단위가 달라, 모두 가장자리에서의 nm로 바꿔 견줍니다. Lot1은 화면 밖 직전 Lot과 견준 값입니다.</p>`, mark: 'lot' };
  }
  function compare(spec) {
    const A = (spec.a || []).map(n => C.lots[n - 1]).filter(Boolean), B = (spec.b || []).map(n => C.lots[n - 1]).filter(Boolean), ms = spec.metrics.map(id => M[id]).filter(Boolean);
    const avg = (ls, m) => O.util.mean(ls.map(l => m.lot(l))), nm = ls => (ls.length > 1 && ls[ls.length - 1].n - ls[0].n === ls.length - 1 ? `${ls[0].id}~${ls[ls.length - 1].id}` : ls.map(l => l.id).join(', '));
    const rows = ms.map(m => { const a = avg(A, m), b = avg(B, m); return `<tr><td>${esc(m.label)} <small>(${m.unit})</small></td><td class="n">${fx(a, m.d)}</td><td class="n">${fx(b, m.d)}</td><td class="n"><b>${fx(b - a, m.d)}</b></td></tr>`; }).join('');
    return { title: `${nm(A)} 평균과 ${nm(B)} 평균 비교`, kind: '구간 비교', html: `<div class="v5-tw"><table class="v5-t"><thead><tr><th>값</th><th class="n">${nm(A)} 평균</th><th class="n">${nm(B)} 평균</th><th class="n">차이</th></tr></thead><tbody>${rows}</tbody></table></div>` };
  }
  function events() {
    const rows = C.events.map(e => `<tr data-ev="${e.id}"><td>${esc(e.t)}</td><td>${TN(e.before)}<small>${LN(e.before - 1)}${V.jo(e.before - 1, '과', '와')} ${LN(e.before)} 사이</small></td><td>${esc(e.kind)}</td><td class="tx">${esc(e.text)}</td></tr>`).join('');
    return { title: '이벤트 기록', kind: '이벤트 기록', html: `<div class="v5-tw"><table class="v5-t ev"><thead><tr><th>일시</th><th>구간</th><th>구분</th><th>내용</th></tr></thead><tbody>${rows}</tbody></table></div>`, mark: 'ev' };
  }
  function corr() {
    const rows = C.lots.map(l => `<tr data-lot="${l.n}"><td>${l.id}</td><td class="tx">${esc(O.refLabel(l.refs))}</td>${KEYS.map(k => `<td class="n">${fx(l.C[k], V.dec(k))}</td>`).join('')}</tr>`).join('');
    return { title: '보정 이력 (시스템이 각 Lot에 넣은 보정값)', kind: '보정 이력', html: `<div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th><th>참조한 Lot</th>${KEYS.map(k => `<th class="n">${k}<small>${V.unit(k)}</small></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`, mark: 'lot' };
  }
  // 관리 기준 판정: 웨이퍼(척)마다 X, Y 각각 3sig 8 nm, |avr| 3 nm
  function specCard() {
    const why = s => [Math.max(s.sigX, s.sigY) > O.SPEC.sig ? '3sig' : '', Math.max(Math.abs(s.avrX), Math.abs(s.avrY)) > O.SPEC.avr ? 'avr' : ''].filter(Boolean).join(', ');
    const rows = C.lots.map(l => `<tr data-lot="${l.n}"><td>${l.id}</td>${[1, 2].map(w => { const s = l.stCh[w], ok = O.passOf(s); return `<td class="${ok ? 'in' : 'out'}">${ok ? 'spec in' : 'spec out <small>' + why(s) + '</small>'}</td>`; }).join('')}<td class="${l.pass ? 'in' : 'out'}"><b>${l.pass ? 'spec in' : 'spec out'}</b></td></tr>`).join('');
    return { title: '관리 기준 판정 (Lot1~Lot10)', kind: '기준 판정', html: `<div class="v5-tw"><table class="v5-t spec"><thead><tr><th>Lot</th><th>척 1 웨이퍼</th><th>척 2 웨이퍼</th><th>Lot 판정</th></tr></thead><tbody>${rows}</tbody></table></div><p class="v5-cap">웨이퍼마다 X, Y 각각 3sig 8 nm, |avr| 3 nm가 기준입니다. 한 장이라도 넘으면 그 Lot은 spec out입니다.</p>`, mark: 'lot' };
  }
  // ---- 웨이퍼 이미지 (v4와 같은 그림) ----
  let DEC = null;
  function decoys() {
    if (DEC) return DEC; DEC = {};
    const K = V.key(), ok = C.lots.filter(l => K.excl.indexOf(l.n) < 0 && K.cuts.indexOf(l.n) < 0).map(l => l.n);
    let h = 0; for (const c of String(C.code)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    if (ok.length >= 2) { const a = ok[h % ok.length], rest = ok.filter(n => Math.abs(n - a) > 1), b = rest.length ? rest[(h >>> 3) % rest.length] : null;
      DEC[a + '-' + (1 + (h & 1))] = { x: -62 + (h % 30), y: 48 - (h % 25), rx: 30, ry: 21 };
      if (b != null) DEC[b + '-' + (2 - ((h >> 1) & 1))] = { x: 55 - (h % 20), y: -58 + (h % 22), rx: 26, ry: 34 }; }
    return DEC;
  }
  function waferSvg(l, ch, tag) {
    const img = l.img[ch], R = 150, id = 'v5w' + (++uid), hue = 198 + img.tone * 6, lt = 78 + img.tone * 3;
    let s = `<svg viewBox="-160 -160 320 320" role="img" aria-label="${l.id} 척 ${ch} 웨이퍼 이미지"><defs>
      <radialGradient id="${id}g" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="hsl(${hue},75%,${lt + 8}%)"/><stop offset="1" stop-color="hsl(${hue + 4},62%,${lt - 6}%)"/></radialGradient>
      <radialGradient id="${id}d" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="hsla(222,78%,22%,.95)"/><stop offset=".45" stop-color="hsla(220,70%,30%,.75)"/><stop offset=".8" stop-color="hsla(215,60%,45%,.25)"/><stop offset="1" stop-color="hsla(210,60%,55%,0)"/></radialGradient>
      <radialGradient id="${id}e" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="hsla(205,45%,48%,.42)"/><stop offset=".6" stop-color="hsla(205,45%,55%,.22)"/><stop offset="1" stop-color="hsla(205,50%,60%,0)"/></radialGradient>
      <clipPath id="${id}c"><circle r="${R}"/></clipPath></defs>
      <circle r="${R}" fill="url(#${id}g)" stroke="hsl(${hue},40%,45%)" stroke-width="1.5"/><g clip-path="url(#${id}c)">`;
    (img.spots || []).forEach(q => { s += `<ellipse cx="${q.x}" cy="${-q.y}" rx="${q.rx}" ry="${q.ry}" fill="url(#${id}d)"/>`; });
    { const q = decoys()[l.n + '-' + ch]; if (q && !(img.spots || []).length) s += `<ellipse cx="${q.x}" cy="${-q.y}" rx="${q.rx}" ry="${q.ry}" fill="url(#${id}e)"/>`; }
    for (let x = -13 - 26 * 6; x <= 150; x += 26) for (let y = -16.5 - 33 * 5; y <= 150; y += 33) {
      if (Math.hypot(Math.max(Math.abs(x), Math.abs(x + 26)), Math.max(Math.abs(y), Math.abs(y + 33))) > 205) continue;
      s += `<rect x="${x}" y="${-y - 33}" width="26" height="33" fill="none" stroke="hsla(${hue},45%,35%,.35)" stroke-width=".6"/>`;
    }
    return s + `</g><path d="M-8,${R - 1} a8,8 0 0,0 16,0" fill="hsl(0,0%,98%)" stroke="hsl(${hue},40%,45%)" stroke-width="1"/></svg>`;
  }
  function img(spec) {
    const ls = lots(spec), chs = spec.chuck ? [spec.chuck] : [1, 2];
    const body = chs.map(w => `<div class="v5-gal-h">척 ${w} (C${w}) 진행 웨이퍼</div><div class="v5-gal">${ls.map(l => `<button type="button" class="v5-wf" data-wf="${l.n}-${w}">${waferSvg(l, w)}<span>${l.id}</span></button>`).join('')}</div>`).join('');
    return { title: `웨이퍼 이미지 (${chs.map(w => '척 ' + w).join(', ')}${spec.lots && spec.lots.length ? ', ' + ls.map(l => l.id).join(' ') : ''})`, kind: '웨이퍼 이미지', html: body + '<p class="v5-cap">측정이 끝난 웨이퍼의 이미지입니다. 아래쪽 반원은 노치입니다. 이미지를 누르면 크게 볼 수 있습니다. 겉으로 보이는 자국이 모두 Overlay에 영향을 주는 것은 아니니, 같은 웨이퍼의 rsd와 잔차 지도를 함께 확인하세요.</p>', mark: 'wf', zoom: true };
  }
  // ---- 화살표 지도 ----
  function map(spec) {
    const lot = C.lots[(spec.lot || 1) - 1], w = spec.chuck || 0, view = spec.view === 'resid' ? 'resid' : 'meas';
    const pts = lot.pts.filter(p => !w || p.chuck === w);
    const Kw = { 1: O.clean6(lot.pts.filter(p => p.chuck === 1)), 2: O.clean6(lot.pts.filter(p => p.chuck === 2)) };
    const removed = new Set([].concat(...[1, 2].filter(c => !w || c === w).map(c => Kw[c].removed)));
    const vecs = pts.map(p => { if (view === 'meas') return { p, u: p.dx, v: p.dy }; const q = O.model(Kw[p.chuck].K, p); return { p, u: p.dx - q.dx, v: p.dy - q.dy }; });
    const Cx = 180, S = 160 / 150, mags = vecs.filter(q => !removed.has(q.p)).map(q => Math.hypot(q.u, q.v)).sort((a, b) => a - b);
    const ref = Math.max(2, mags[Math.floor(mags.length * 0.9)] || 1), k = 26 / ref, id = 'v5ah' + (++uid);
    const col = view === 'meas' ? css('--arrow') : RED, line = css('--line'), muted = css('--muted');
    let s = `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${col}"/></marker></defs>`;
    s += `<circle cx="${Cx}" cy="${Cx}" r="${150 * S}" fill="${css('--wafer')}" stroke="${line}"/><path d="M${Cx - 12},${Cx + 150 * S - 1} h24" stroke="${line}" stroke-width="3"/>`;
    s += `<line x1="${Cx - 150 * S}" y1="${Cx}" x2="${Cx + 150 * S}" y2="${Cx}" stroke="${line}" stroke-dasharray="3 4"/><line x1="${Cx}" y1="${Cx - 150 * S}" x2="${Cx}" y2="${Cx + 150 * S}" stroke="${line}" stroke-dasharray="3 4"/>`;
    O.FIELDS.forEach(([x, y]) => { s += `<rect x="${Cx + (x - 13) * S}" y="${Cx - (y + 16.5) * S}" width="${26 * S}" height="${33 * S}" fill="none" stroke="${line}"/>`; });
    vecs.forEach(q => {
      const x0 = Cx + q.p.x * S, y0 = Cx - q.p.y * S, L = Math.hypot(q.u, q.v) * k, cap = Math.min(1, 70 / Math.max(L, 1e-9));
      s += `<circle cx="${x0}" cy="${y0}" r="1.4" fill="${muted}"/>`;
      if (removed.has(q.p)) { s += `<path d="M${x0 - 4},${y0 - 4}L${x0 + 4},${y0 + 4}M${x0 - 4},${y0 + 4}L${x0 + 4},${y0 - 4}" stroke="${RED}" stroke-width="1.8"/>`; return; }
      if (L > 1.2) s += `<line x1="${x0}" y1="${y0}" x2="${x0 + q.u * k * cap}" y2="${y0 - q.v * k * cap}" stroke="${col}" stroke-width="1.3" marker-end="url(#${id})"><title>dx ${fx(q.u, 1)}, dy ${fx(q.v, 1)} nm</title></line>`;
    });
    s += `<line x1="14" y1="346" x2="${14 + ref * k}" y2="346" stroke="${col}" stroke-width="2"/><text x="${18 + ref * k}" y="350" font-size="11" fill="${muted}" font-family="${css('--mono')}">${ref.toFixed(1)} nm</text>`;
    const keep = vecs.filter(q => !removed.has(q.p)), longest = Math.max(...keep.map(q => Math.hypot(q.u, q.v)));
    const st = w ? lot.stCh[w] : lot.st;
    const stat = [['측정 point', `${pts.length}`], ['가장 긴 화살표', fx(longest, 1) + ' nm'], ['뺀 튄 점', removed.size + '개'], [w ? `척 ${w} rsd X / Y` : 'rsd X / Y', `${fx(st.rsdX, 1)} / ${fx(st.rsdY, 1)}`]];
    const name = `${lot.id} ${w ? '척 ' + w : '2장 전체'} ${view === 'meas' ? '측정값 지도' : '잔차 지도'}`;
    return { title: name, kind: view === 'meas' ? '측정값 지도' : '잔차 지도',
      html: `<div class="v5-map"><svg viewBox="0 0 360 360" role="img" aria-label="${name}">${s}</svg><div class="v5-stat">${stat.map(([a, b]) => `<div><small>${a}</small><b>${esc(b)}</b></div>`).join('')}</div></div><p class="v5-cap">${view === 'meas' ? '보정이 걸린 뒤의 측정값입니다.' : '웨이퍼마다 6para로 풀어 뺀 뒤 남은 잔차입니다.'} 네모는 측정 샷, <b style="color:${RED}">×</b>는 15 nm 기준으로 뺀 점입니다. 긴 화살표는 잘라 그렸습니다.</p>` };
  }

  const KIND = { trend, table, delta, compare, events, corr, spec: specCard, img, map };
  // 명세 -> 카드 DOM. opt.actions: [{label, cls, on(card, spec)}]
  function card(spec, opt) {
    opt = opt || {};
    const r = (KIND[spec.kind] || (() => ({ title: '자료', html: '', kind: '' })))(spec);
    const el = document.createElement('div'); el.className = 'v5-card k-' + spec.kind; el.dataset.spec = JSON.stringify(spec);
    el.innerHTML = `<div class="v5-card-h"><span class="v5-kind">${esc(r.kind)}</span><b>${esc(r.title)}</b></div><div class="v5-card-b">${r.html}</div><div class="v5-card-f"></div>`;
    const f = el.querySelector('.v5-card-f');
    (opt.actions || []).forEach(a => { const b = document.createElement('button'); b.type = 'button'; b.className = 'v5-act ' + (a.cls || ''); b.textContent = a.label; b.addEventListener('click', () => a.on(el, spec, b)); f.appendChild(b); });
    if (!f.children.length) f.remove();
    if (r.zoom) el.addEventListener('click', e => { const b = e.target.closest('.v5-wf'); if (!b || el.classList.contains('marking')) return; zoomWafer(b.dataset.wf); });
    el._meta = r;
    return el;
  }
  function zoomWafer(key) {
    const [n, w] = key.split('-').map(Number), l = C.lots[n - 1], dlg = document.getElementById('v5-zoom');
    dlg.querySelector('.b').innerHTML = waferSvg(l, w) + `<p>${l.id}, 척 ${w} (C${w}) 웨이퍼, 측정 후 이미지</p>`;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    V.log('view_zoom', { wafer: key });
  }
  const titleOf = spec => (KIND[spec.kind] ? KIND[spec.kind](spec).title : '자료');
  V.viz = { M, card, titleOf, chartSvg, waferSvg, css, RED, decoys };
})();
