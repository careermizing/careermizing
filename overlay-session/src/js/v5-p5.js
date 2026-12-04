/* PART 5 (SPEC v0.3): 수강생이 요청문 A -> B -> C를 오른쪽 AI에게 직접 보내고, AI가 돌려준 산출물을 가운데에서 보고 확인한다.
   이 프로토타입은 실제 AI에 연결되어 있지 않다. 오른쪽 AI의 계산 결과는 실제 AI가 같은 데이터로 계산해 남긴 실행 기록(window.V5REC)을 재생한다.
   기준 계산(ref)은 그와 별개로 브라우저 안의 엔진(OVLCORE)이 하고, AI 산출물을 기준값으로 바꿔 넣지 않는다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, KEYS = V.KEYS, esc = V.esc, fx = V.fx, LN = V.LN, REC = window.V5REC || {};
  const $ = id => document.getElementById(id);
  const STS = ['A', 'B', 'C'], STEP = { A: 's-5-3', B: 's-5-4', C: 's-5-5' }, NAME = { A: 'A 원본 6para 피팅', B: 'B 이상점 정제·재피팅', C: 'C rawK 복원' };
  const TEST = { K1: 5, K2: -3, K3: 0.2, K4: 0.2, K5: -0.1, K6: 0.1 };
  const blank = () => ({ v: 2, runs: [], sel: { lot: 1, chuck: 1, k: 'K3' }, view: {}, open: {}, notes: [], mock: 'ok', busy: null, adopted: null, skip: false, memo: '', tests: {}, tries: [] });
  function P() { const p = V.S.p5; if (p && p.v === 2) return p; const n = blank(); if (p) { n.skip = !!p.skip; if (p.adopted && p.adopted.ok) { n.adopted = p.adopted; n.legacy = true; } } V.S.p5 = n; return n; }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const sd3 = a => { const m = mean(a); return 3 * Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
  const unit = k => V.unit(k.replace('raw', '')), dec = k => (/K[3-6]$/.test(k) ? 4 : 2);
  const hm = t => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const toast = m => V.board && V.board.toast && V.board.toast(m);

  // ---------- 요청문과 조건별 이유 ----------
  const PROMPT = st => (REC.f1 ? REC.f1.prompt[st] : '');
  const SHORT = st => (REC.s1 ? REC.s1.prompt[st].replace(/measurements\.csv의 |corrections\.csv의 /g, '') : '');
  const WHY = {
    A: [['계산 범위', 'Lot·척(웨이퍼)마다 따로 피팅합니다. 두 척은 웨이퍼를 잡는 상태가 달라 K가 다르게 나오므로, 합쳐 풀면 어느 척의 값도 아닌 숫자가 됩니다.'],
      ['계산식', 'dx = K1 + K3·x + K5·y, dy = K2 + K4·y + K6·x 입니다. K1·K2는 전체가 밀린 양, K3·K4는 배율, K5·K6은 회전과 직교도입니다. PART 4에서 배운 식 그대로입니다.'],
      ['단위와 부호', '좌표가 mm, 오차가 nm이므로 1 ppm × 1 mm = 1 nm로 계산합니다. K5는 dx 식에서 y에 그대로 곱합니다. 교과서의 회전 표기(−R·y)로 풀면 K5의 부호가 반대로 나옵니다.'],
      ['이상점', '이 단계에서는 빼지 않습니다. A는 측정값을 있는 그대로 피팅한 결과여야 B에서 거른 효과를 견줄 수 있습니다.'],
      ['통계', 'Lot의 avr와 3sig는 두 웨이퍼의 측정점을 합쳐 구합니다. 3sig는 표본표준편차(n−1로 나눔)의 3배입니다. n으로 나누면 값이 조금 작게 나옵니다.'],
      ['검증', '답을 아는 가상 데이터를 만들어 같은 코드로 풀게 합니다. 넣은 K가 그대로 나오면 식과 부호가 맞게 구현된 것입니다.']],
    B: [['제외 기준', '측정값이 아니라 피팅 잔차로 판단합니다. 측정값이 커도 모델로 설명되면 정상이고, 모델로 설명되지 않는 양이 15 nm를 넘는 점만 잘못 읽힌 점으로 봅니다.'],
      ['반복', '점을 빼면 피팅이 바뀌고, 바뀐 피팅에서 새로 15 nm를 넘는 점이 생길 수 있습니다. 그래서 더 넘는 점이 없을 때까지 되풀이합니다.'],
      ['계산 범위', 'A와 같이 웨이퍼마다 따로 처리합니다. 두 웨이퍼를 합쳐 피팅하지 않습니다.'],
      ['3sig와 rsd', '3sig는 남은 측정값의 흩어짐이고, rsd는 피팅하고도 남은 잔차의 흩어짐입니다. 보정으로 줄일 수 있는 양은 3sig에만 들어 있고 rsd에는 없습니다.'],
      ['Lot rsd', '두 웨이퍼를 각각 피팅해 얻은 잔차를 하나로 합친 뒤 표본표준편차의 3배를 구합니다. 두 웨이퍼 rsd의 평균이 아닙니다.'],
      ['Lot K', '두 웨이퍼의 정제 K를 평균합니다. 시스템이 보정값을 정할 때 쓰는 값이 이 평균입니다.']],
    C: [['입력', 'A의 원본 K가 아니라 B에서 정제한 K를 씁니다. 잘못 읽힌 점이 들어간 K로 되돌리면 보정 전 오차도 틀어집니다.'],
      ['부호', '측정한 K는 보정이 들어간 뒤에 남은 양입니다. 보정 전 오차는 거기에 넣었던 보정값을 다시 더한 값입니다. rawK = 측정 K + 적용된 보정값.'],
      ['이력 맞추기', '같은 Lot에 실제로 들어간 보정값을 더합니다. 한 Lot 밀린 보정값을 더하면 숫자는 그럴듯하지만 틀립니다.'],
      ['해석 범위', 'rawK는 보정이 없었다면 나왔을 오차의 추정값입니다. 무엇이 원인인지를 알려 주는 값은 아니고, 그 판단은 PART 6에서 합니다.']]
  };
  const SUM = { A: ['웨이퍼마다 따로', 'dx = K1 + K3·x + K5·y', '이상점 제거 안 함', '표본표준편차 × 3', '가상 데이터 테스트'], B: ['잔차 15 nm 초과', '없어질 때까지 반복', '웨이퍼마다 따로', 'rsd는 잔차로', 'Lot K는 평균'], C: ['B의 정제 K 사용', '같은 Lot의 보정값', '더하기'] };

  // ---------- 기준 계산 (플랫폼 엔진, AI와 별개) ----------
  let REF = null;
  function ref() {
    if (REF) return REF;
    const A = { w: {}, l: {} }, B = { w: {}, l: {}, rm: {} }, Cc = { l: {} };
    C.lots.forEach(l => {
      const kept = [], res = [], Ks = [];
      [1, 2].forEach(w => {
        const pts = l.pts.filter(p => p.chuck === w); A.w[l.n + '-' + w] = O.fit6(pts);
        const c = O.clean6(pts), r = O.resid(c.kept, c.K);
        B.w[l.n + '-' + w] = Object.assign({ rsdX: sd3(r.map(q => q.rx)), rsdY: sd3(r.map(q => q.ry)) }, c.K);
        c.removed.forEach(p => { B.rm[[l.n, w, p.field, p.mark].join('-')] = 1; }); kept.push(...c.kept); res.push(...r); Ks.push(c.K);
      });
      A.l[l.n] = { avrX: mean(l.pts.map(p => p.dx)), avrY: mean(l.pts.map(p => p.dy)), sig3X: sd3(l.pts.map(p => p.dx)), sig3Y: sd3(l.pts.map(p => p.dy)) };
      const K = O.avgK(Ks);
      B.l[l.n] = Object.assign({ avrX: mean(kept.map(p => p.dx)), avrY: mean(kept.map(p => p.dy)), sig3X: sd3(kept.map(p => p.dx)), sig3Y: sd3(kept.map(p => p.dy)), rsdX: sd3(res.map(q => q.rx)), rsdY: sd3(res.map(q => q.ry)) }, K);
      const o = {}; KEYS.forEach(k => { o[k] = K[k]; o['raw' + k] = K[k] + l.C[k]; }); Cc.l[l.n] = o;
    });
    return (REF = { A, B, C: Cc });
  }
  const tol = c => (/^(avr|sig3|rsd)|K[12]$/.test(c) ? 0.01 : 1e-4);
  const RAWK = KEYS.map(k => 'raw' + k), STAT = ['avrX', 'avrY', 'sig3X', 'sig3Y'], RSD = ['rsdX', 'rsdY'];

  // ---------- 실행 기록(버전) ----------
  const runsOf = st => P().runs.filter(r => r.st === st);
  const byId = id => P().runs.find(r => r.id === id);
  const adoptedOf = st => runsOf(st).find(r => r.adopted);
  const viewOf = st => byId(P().view[st]) || runsOf(st).slice(-1)[0] || null;
  const art = run => { const a = REC[run.rec].art[run.st]; return run.st === 'A' && run.test ? Object.assign({}, a, { test: REC.f1.art.A.test }) : a; };
  const row = (tbl, lot, ch) => (tbl || []).find(r => +r.lot === lot && (ch == null || +r.chuck === ch));
  const stale = run => { if (run.st === 'A') return false; const up = run.st === 'B' ? 'A' : 'B', a = adoptedOf(up); return !a || run.base[up] !== a.id || stale(a); };
  function compare(run) {
    const a = art(run), R = ref()[run.st], d = [];
    const chk = (tbl, lab, got, want, cols) => cols.forEach(c => { const g = got ? +got[c] : NaN; if (!(Math.abs(g - want[c]) <= tol(c))) d.push({ tbl, lab, col: c, got: isFinite(g) ? g : null, want: want[c] }); });
    if (run.st === 'A' && a.test) KEYS.forEach(k => { if (!(Math.abs(+a.test[k] - TEST[k]) <= 1e-6)) d.push({ tbl: 'test', lab: '가상 데이터', col: k, got: +a.test[k], want: TEST[k] }); });
    if (R.w) Object.keys(R.w).forEach(key => { const [l, w] = key.split('-').map(Number); chk('wafers', `${LN(l)} 척 ${w}`, row(a.wafers, l, w), R.w[key], run.st === 'B' ? KEYS.concat(RSD) : KEYS); });
    Object.keys(R.l).forEach(l => chk('lots', LN(+l), row(a.lots, +l), R.l[l], run.st === 'A' ? STAT : run.st === 'B' ? STAT.concat(RSD, KEYS) : KEYS.concat(RAWK)));
    if (run.st === 'B') {
      const g = {}; (a.removed || []).forEach(r => { g[[r.lot, r.chuck, r.field, r.mark].join('-')] = 1; });
      Object.keys(R.rm).forEach(k => { if (!g[k]) d.push({ tbl: 'removed', lab: k.replace(/^(\d+)-(\d+)-(\d+)-(\d+)$/, 'Lot$1 척 $2 field $3 mark $4'), col: '빼야 하는데 남김' }); });
      Object.keys(g).forEach(k => { if (!R.rm[k]) d.push({ tbl: 'removed', lab: k.replace(/^(\d+)-(\d+)-(\d+)-(\d+)$/, 'Lot$1 척 $2 field $3 mark $4'), col: '남겨야 하는데 뺌' }); });
    }
    return d;
  }
  function newRun(st, o) {
    const p = P(), n = runsOf(st).length + 1, a = adoptedOf('A'), b = adoptedOf('B');
    const run = Object.assign({ id: st + n, st, n, t: Date.now(), base: st === 'B' ? { A: a.id } : st === 'C' ? { B: b.id, A: b.base.A } : {}, act: null, adopted: null, reveal: false }, o);
    if (run.st === 'A') run.test = run.rec === 'f1';
    p.runs.push(run); run.mis = compare(run).length; p.view[st] = run.id; p.busy = null; p.open['req' + st] = false;
    V.log('p5_run', { run: run.id, stage: st, path: run.path, rec: run.rec, base: run.base, mismatch: run.mis, prompt: String(run.prompt || '').slice(0, 1500) });
    V.save(); return run;
  }

  // ---------- 그림 ----------
  const F = 3;  // 화면 단위/nm (모든 지도에서 같게)
  function vmap(items, title, sub) {
    const arrow = (x, y, vx, vy, cls) => { const x2 = x + vx * F, y2 = y + vy * F, L = Math.hypot(vx, vy) * F; if (L < 0.6) return ''; const ux = (x2 - x) / L, uy = (y2 - y) / L, h = Math.min(5, L * 0.45); return `<path class="${cls}" d="M${x.toFixed(1)} ${(-y).toFixed(1)}L${x2.toFixed(1)} ${(-y2).toFixed(1)}M${(x2 - ux * h - uy * h * 0.5).toFixed(1)} ${(-(y2 - uy * h + ux * h * 0.5)).toFixed(1)}L${x2.toFixed(1)} ${(-y2).toFixed(1)}L${(x2 - ux * h + uy * h * 0.5).toFixed(1)} ${(-(y2 - uy * h - ux * h * 0.5)).toFixed(1)}"/>`; };
    const body = items.map(i => i.rm
      ? `<g class="rm" data-p5="rm" data-key="${i.key}" tabindex="0" role="button" aria-label="제외된 점 field ${i.field} mark ${i.mark}"><circle cx="${i.x}" cy="${-i.y}" r="9" fill="transparent"/><path d="M${i.x - 4} ${-i.y - 4}L${i.x + 4} ${-i.y + 4}M${i.x - 4} ${-i.y + 4}L${i.x + 4} ${-i.y - 4}"/></g>`
      : `<circle class="pt${i.hot ? ' hot' : ''}" cx="${i.x}" cy="${-i.y}" r="${i.hot ? 2.6 : 1.5}"/>` + arrow(i.x, i.y, i.vx, i.vy, i.hot ? 'ar hot' : 'ar')).join('');
    return `<figure class="p5-map"><figcaption><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</figcaption><svg viewBox="-170 -170 340 352" role="img" aria-label="${esc(title)} 벡터 지도"><circle class="wf" cx="0" cy="0" r="150"/>${body}<g class="lg"><path class="ar" d="M-160 172h${(10 * F).toFixed(1)}"/><text x="${(-160 + 10 * F + 5).toFixed(1)}" y="175.5">10 nm</text></g></svg></figure>`;
  }
  function trend(series, k) {
    const all = [].concat(...series.map(s => s.v)), lo = Math.min(...all, 0), hi = Math.max(...all, 0), pad = (hi - lo || 1) * 0.12, y0 = lo - pad, y1 = hi + pad;
    const X = i => 46 + i * (500 / 9), Y = v => 150 - (v - y0) / (y1 - y0) * 130;
    const ticks = [lo, (lo + hi) / 2, hi].map(v => `<line class="gr" x1="40" x2="556" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="36" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${fx(v, dec(k) === 4 ? 3 : 1)}</text>`).join('');
    const xs = C.lots.map((l, i) => `<text class="ax" x="${X(i).toFixed(1)}" y="166" text-anchor="middle">${l.n}</text>`).join('');
    const ln = series.map(s => `<polyline class="${s.cls}" points="${s.v.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}"/>` + s.v.map((v, i) => `<circle class="${s.cls}" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.6"/>`).join('')).join('');
    return `<figure class="p5-trend"><svg viewBox="0 0 566 176" role="img" aria-label="${k} Lot별 추세"><line class="zero" x1="40" x2="556" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/>${ticks}${xs}${ln}</svg><div class="legend">${series.map(s => `<span><i class="${s.cls}"></i>${s.name}</span>`).join('')}<span class="u">세로축 ${unit(k)}, 가로축 Lot</span></div></figure>`;
  }
  const chips = (name, list, cur, lab) => `<div class="p5-ctl"><span>${name}</span>${list.map(v => `<button type="button" class="v5-chip${v === cur ? ' on' : ''}" data-p5="sel" data-k="${name}" data-v="${v}" aria-pressed="${v === cur}">${lab ? lab(v) : v}</button>`).join('')}</div>`;
  const ctl = st => chips('Lot', C.lots.map(l => l.n), P().sel.lot) + (st === 'C' ? chips('K', KEYS, P().sel.k) : chips('척', [1, 2], P().sel.chuck));
  const ptsOf = (lot, ch) => C.lots[lot - 1].pts.filter(p => p.chuck === ch);
  const num = (v, k) => (v == null || !isFinite(+v) ? '<span class="na">없음</span>' : fx(+v, dec(k)));

  function viewA(run) {
    const a = art(run), s = P().sel, K = row(a.wafers, s.lot, s.chuck), pts = ptsOf(s.lot, s.chuck);
    const it = f => pts.map(p => { const m = O.model(K, p), v = f(p, m); return { x: p.x, y: p.y, vx: v[0], vy: v[1] }; });
    return `${ctl('A')}<div class="p5-maps three">${vmap(it(p => [p.dx, p.dy]), '실측', '받은 측정값')}${vmap(it((p, m) => [m.dx, m.dy]), '피팅 모델', 'AI가 구한 K로 그림')}${vmap(it((p, m) => [p.dx - m.dx, p.dy - m.dy]), '잔차', '실측 − 모델')}</div>
<p class="p5-cap">${LN(s.lot)} 척 ${s.chuck} 웨이퍼, 측정점 ${pts.length}개. A는 이상점을 빼지 않고 측정값 그대로 피팅하는 단계입니다. 세 그림의 화살표 축척은 같습니다.</p>
<div class="p5-stack"><div><h5>이 웨이퍼의 K (AI 산출)</h5><div class="v5-tw"><table class="v5-t"><thead><tr>${KEYS.map(k => `<th class="n">${k}<small>${unit(k)}</small></th>`).join('')}</tr></thead><tbody><tr>${KEYS.map(k => `<td class="n">${num(K[k], k)}</td>`).join('')}</tr></tbody></table></div></div>
<div><h5>Lot별 원본 통계 (두 웨이퍼 합침)</h5><div class="v5-tw"><table class="v5-t p5-pick"><thead><tr><th>Lot</th><th class="n">avr X</th><th class="n">avr Y</th><th class="n">3sig X</th><th class="n">3sig Y</th></tr></thead><tbody>${a.lots.map(r => `<tr data-p5="sel" data-k="Lot" data-v="${r.lot}" class="${+r.lot === s.lot ? 'on' : ''}"><td>${LN(r.lot)}</td>${STAT.map(c => `<td class="n">${num(r[c], 'K1')}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="p5-cap">단위 nm. 줄을 누르면 그 Lot의 지도로 바뀝니다.</p></div></div>`;
  }
  function viewB(run) {
    const a = art(run), s = P().sel, A = byId(run.base.A), KA = row(art(A).wafers, s.lot, s.chuck), KB = row(a.wafers, s.lot, s.chuck), pts = ptsOf(s.lot, s.chuck);
    const rm = (a.removed || []).filter(r => +r.lot === s.lot && +r.chuck === s.chuck), isRm = p => rm.find(r => +r.field === p.field && +r.mark === p.mark);
    const key = p => [s.lot, s.chuck, p.field, p.mark].join('-');
    const left = pts.map(p => { const m = O.model(KA, p); return { x: p.x, y: p.y, vx: p.dx - m.dx, vy: p.dy - m.dy, hot: !!isRm(p) }; });
    const right = pts.map(p => { const m = O.model(KB, p); return isRm(p) ? { x: p.x, y: p.y, rm: 1, key: key(p), field: p.field, mark: p.mark } : { x: p.x, y: p.y, vx: p.dx - m.dx, vy: p.dy - m.dy }; });
    const la = row(art(A).lots, s.lot), lb = row(a.lots, s.lot), all = a.removed || [];
    const pick = P().pickRm && all.find(r => [r.lot, r.chuck, r.field, r.mark].join('-') === P().pickRm);
    const resAt = r => { if (r.resX != null) return [+r.resX, +r.resY, '산출물에 적힌 값']; const p = ptsOf(+r.lot, +r.chuck).find(q => q.field === +r.field && q.mark === +r.mark), m = O.model(row(art(A).wafers, +r.lot, +r.chuck), p); return [p.dx - m.dx, p.dy - m.dy, '산출물에 잔차가 없어 A 피팅으로 화면에서 구한 값']; };
    let det = '';
    if (pick) { const [rx, ry, src] = resAt(pick); det = `<div class="p5-det"><b>${LN(pick.lot)} 척 ${pick.chuck} · field ${pick.field} mark ${pick.mark}</b><span>제거 차수 ${pick.round}차</span><span>당시 잔차 X ${fx(rx, 2)} nm, Y ${fx(ry, 2)} nm</span><span>기준: 절댓값 15 nm 초과</span><small>${src}</small></div>`; }
    return `${ctl('B')}<div class="p5-maps two">${vmap(left, `A 원본 피팅의 잔차 (${A.id})`, '제외될 점은 진하게')}${vmap(right, `B 정제 피팅의 잔차 (${run.id})`, '제외한 점은 ×')}</div>
<p class="p5-cap">${LN(s.lot)} 척 ${s.chuck} 웨이퍼. 이 웨이퍼에서 제외한 점 ${rm.length}개, 반복 ${num(KB.rounds, 'K1').replace(/\.00$/, '')}차. 두 그림의 축척은 같습니다. ×는 규칙에 따라 계산에서 뺀 점이라는 뜻이고, 그 점이 왜 튀었는지를 말해 주지는 않습니다.</p>
<div class="p5-cards"><div><small>${LN(s.lot)} 3sig X <em>측정값 기준 · Lot</em></small><b>${num(la.sig3X, 'K1')} → ${num(lb.sig3X, 'K1')}</b></div><div><small>${LN(s.lot)} 3sig Y <em>측정값 기준 · Lot</em></small><b>${num(la.sig3Y, 'K1')} → ${num(lb.sig3Y, 'K1')}</b></div><div><small>rsd X <em>잔차 기준</em></small><b>${num(KB.rsdX, 'K1')}<i>웨이퍼</i> ${num(lb.rsdX, 'K1')}<i>Lot</i></b></div><div><small>rsd Y <em>잔차 기준</em></small><b>${num(KB.rsdY, 'K1')}<i>웨이퍼</i> ${num(lb.rsdY, 'K1')}<i>Lot</i></b></div></div>
<div class="p5-two b"><div><h5>제외한 점 (전체 ${all.length}개)</h5><div class="v5-tw p5-scroll"><table class="v5-t p5-pick"><thead><tr><th>Lot</th><th class="n">척</th><th class="n">field</th><th class="n">mark</th><th class="n">차수</th></tr></thead><tbody>${all.map(r => { const k = [r.lot, r.chuck, r.field, r.mark].join('-'); return `<tr data-p5="rm" data-key="${k}" class="${k === P().pickRm ? 'on' : ''}"><td>${LN(r.lot)}</td><td class="n">${r.chuck}</td><td class="n">${r.field}</td><td class="n">${r.mark}</td><td class="n">${r.round}</td></tr>`; }).join('')}</tbody></table></div>${det || '<p class="p5-cap">줄이나 지도의 ×를 누르면 그 점의 잔차와 제거 차수가 나옵니다.</p>'}</div>
<div><h5>Lot별 전후 (단위 nm)</h5><div class="v5-tw p5-scroll"><table class="v5-t p5-pick"><thead><tr><th>Lot</th><th class="n">3sig X<small>A → B</small></th><th class="n">3sig Y<small>A → B</small></th><th class="n">rsd X<small>B</small></th><th class="n">rsd Y<small>B</small></th></tr></thead><tbody>${a.lots.map(r => { const q = row(art(A).lots, +r.lot); return `<tr data-p5="sel" data-k="Lot" data-v="${r.lot}" class="${+r.lot === s.lot ? 'on' : ''}"><td>${LN(r.lot)}</td><td class="n">${num(q.sig3X, 'K1')} → ${num(r.sig3X, 'K1')}</td><td class="n">${num(q.sig3Y, 'K1')} → ${num(r.sig3Y, 'K1')}</td><td class="n">${num(r.rsdX, 'K1')}</td><td class="n">${num(r.rsdY, 'K1')}</td></tr>`; }).join('')}</tbody></table></div></div></div>`;
  }
  function viewC(run) {
    const a = art(run), s = P().sel, k = s.k, cr = n => C.lots[n - 1].C[k];
    const eq = n => { const r = row(a.lots, n); return { K: +r[k], c: cr(n), raw: +r['raw' + k] }; }, e = eq(s.lot), sum = e.K + e.c, same = Math.abs(sum - e.raw) <= tol(k);
    const cols = STAT.concat(RSD, KEYS, RAWK), B = byId(run.base.B), bl = n => row(art(B).lots, n);
    return `${ctl('C')}<div class="p5-eq"><div><small>측정 K (${run.base.B} 정제값)</small><b>${num(e.K, k)}</b></div><i>+</i><div><small>${LN(s.lot)}에 적용된 보정값 (보정 이력)</small><b>${num(e.c, k)}</b></div><i>=</i><div><small>더한 값</small><b>${num(sum, k)}</b></div><div class="${P().eqSeen ? (same ? 'ok' : 'bad') : ''}"><small>AI가 돌려준 raw${k}</small><b>${num(e.raw, k)}</b></div><span class="u">${LN(s.lot)} · ${k} · ${unit(k)}</span></div>
${trend([{ name: '측정 ' + k + ' (보정이 들어간 뒤 남은 양)', cls: 'm', v: C.lots.map(l => eq(l.n).K) }, { name: 'raw' + k + ' (보정 전 오차 추정)', cls: 'r', v: C.lots.map(l => eq(l.n).raw) }], k)}
<p class="p5-cap">rawK는 보정이 없었다면 나왔을 오차의 추정값입니다. 추세에서 값이 옮겨 가는 곳이 보여도, 그것이 무엇 때문인지는 PART 6에서 판단합니다.</p>
<h5>식 확인 (${k})</h5><div class="v5-tw"><table class="v5-t p5-pick"><thead><tr><th>Lot</th><th class="n">측정 ${k}</th><th class="n">적용된 보정값</th><th class="n">AI raw${k}</th></tr></thead><tbody>${C.lots.map(l => { const q = eq(l.n); return `<tr data-p5="eq" data-v="${l.n}" class="${l.n === s.lot ? 'on' : ''}"><td>${LN(l.n)}</td><td class="n">${num(q.K, k)}</td><td class="n">${num(q.c, k)}</td><td class="n">${num(q.raw, k)}</td></tr>`; }).join('')}</tbody></table></div><p class="p5-cap">줄을 누르면 위 식에 그 Lot의 숫자가 들어가고, 더한 값과 AI의 값이 같은지 표시됩니다.</p>
<details class="p5-fold"${P().open.ctab ? ' open' : ''} data-p5="fold" data-k="ctab"><summary>Lot별 최종 표 (19개 열)</summary><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th>${cols.map(c => `<th class="n">${c.replace('sig3', '3sig ').replace('avr', 'avr ').replace('rsd', 'rsd ')}</th>`).join('')}</tr></thead><tbody>${C.lots.map(l => { const r = row(a.lots, l.n), b = bl(l.n); return `<tr><td>${LN(l.n)}</td>${cols.map(c => `<td class="n">${num(r[c] != null ? r[c] : b[c], /K/.test(c) ? c : 'K1')}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div><p class="p5-cap">avr, 3sig, rsd는 ${run.base.B}의 값입니다. K3~K6과 rawK3~rawK6은 소수 넷째 자리, 나머지는 둘째 자리까지 보여 줍니다. 계산값은 반올림하지 않고 보관합니다.</p></details>`;
  }

  // ---------- 검증 ----------
  const TBL = { test: '가상 데이터 테스트', wafers: '웨이퍼별', lots: 'Lot별', removed: '제외한 점' };
  function mismatchHtml(run, d) {
    const g = {}; d.forEach(x => { const k = x.tbl + '|' + x.col; (g[k] = g[k] || []).push(x); });
    const rows = Object.keys(g).map(k => { const a = g[k], x = a[0]; return `<tr><td>${TBL[x.tbl]}</td><td>${esc(x.col.replace('sig3', '3sig '))}</td><td class="n">${a.length}곳</td><td>${a.slice(0, 4).map(q => esc(q.lab)).join(', ')}${a.length > 4 ? ` 외 ${a.length - 4}곳` : ''}</td>${run.reveal ? `<td class="n">${x.got == null ? '–' : fx(x.got, 4)} / ${x.want == null ? '–' : fx(x.want, 4)}<small>${esc(x.lab)}: AI / 기준</small></td>` : ''}</tr>`; }).join('');
    return `<div class="v5-tw"><table class="v5-t"><thead><tr><th>표</th><th>항목</th><th class="n">다른 곳</th><th>어디</th>${run.reveal ? '<th class="n">값 예시</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  const ACT = {
    A: ['K5 부호 확인', '가상 데이터 테스트 표에서 K5 줄을 눌러, 넣은 값 −0.1이 부호까지 그대로 나왔는지 확인합니다.'],
    B: ['제외한 점 확인', '제외한 점 가운데 하나를 눌러, 그 점의 잔차가 15 nm를 넘었는지와 몇 차에서 빠졌는지 확인합니다.'],
    C: ['더하기 확인', '식 확인 표에서 Lot 하나를 눌러, 측정 K에 적용된 보정값을 더한 값이 AI의 rawK와 같은지 확인합니다.']
  };
  function verifyHtml(run) {
    const d = compare(run), a = art(run), st = run.st, isStale = stale(run), rec = REC[run.rec];
    let test = '';
    if (st === 'A') test = a.test
      ? `<h5>가상 데이터 테스트 (AI가 실행)</h5><div class="v5-tw"><table class="v5-t p5-pick"><thead><tr><th>계수</th><th class="n">넣은 값</th><th class="n">AI가 구한 값</th></tr></thead><tbody>${KEYS.map(k => `<tr data-p5="tk" data-v="${k}" class="${run.act && k === 'K5' ? 'on' : ''}"><td>${k} <small>${unit(k)}</small></td><td class="n">${fx(TEST[k], 1)}</td><td class="n">${fx(+a.test[k], 4)}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="p5-warn"><b>가상 데이터 테스트가 없습니다.</b> 이번 요청에는 테스트가 들어 있지 않아 AI가 실행하지 않았습니다. K5 부호를 확인하려면 오른쪽 AI에게 가상 데이터 테스트를 요청하세요. 예: “dx = 5 + 0.2x − 0.1y, dy = −3 + 0.2y + 0.1x 가상 데이터로 같은 코드를 테스트해 줘”</div>`;
    const dec = rec.decided[st].filter(x => !/test/i.test(x));
    const decided = run.path === 'short' && dec.length ? `<h5>AI가 스스로 정한 것 (요청에 없던 조건)</h5><ul class="p5-dec">${dec.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="p5-cap">이 목록이 이 실습의 정의와 같은지 요청문의 조건별 이유와 맞춰 보세요. 다르게 정한 것이 있으면 아래 비교에서 값이 다르게 나옵니다.</p>` : '';
    const auto = d.length
      ? `<div class="p5-res bad"><b>기준 계산과 ${d.length}곳이 다릅니다.</b><span>계산 조건이 이 실습의 정의와 다르게 잡혔을 수 있습니다. 어느 값이 다른지 보고, 무엇을 바꿔야 할지 AI에게 알려 다시 실행하세요. 다시 실행한 결과는 ${st}${runsOf(st).length + 1}로 따로 남습니다.</span></div>${mismatchHtml(run, d)}${run.reveal ? '' : '<button type="button" class="ghost sm" data-p5="reveal">기준값 예시 보기</button>'}`
      : `<div class="p5-res ok"><b>기준 계산과 일치합니다.</b><span>${st === 'A' ? '웨이퍼 20장의 K와 Lot 10개의 avr, 3sig' : st === 'B' ? '웨이퍼별 K와 rsd, 제외한 점, Lot별 통계와 K' : 'Lot 10개의 K와 rawK'}를 견줬습니다. 허용 오차는 nm 값 0.01, ppm·μrad 값 0.0001입니다.</span></div>`;
    const actDone = run.act ? `<span class="done">확인함 · ${hm(run.act)}</span>` : '<span class="todo">아직 하지 않음</span>';
    const canAdopt = !d.length && !isStale;
    const adopt = run.adopted
      ? `<div class="p5-res ok"><b>${run.id} 결과를 채택했습니다.</b><span>${hm(run.adopted)} · ${run.act ? '핵심 확인을 마치고 채택' : '핵심 확인 없이 채택'}${st === 'C' ? ' · STEP 5-6에서 PART 6에 넘길 결과로 확정합니다.' : ` · 다음 계산 ${st === 'A' ? 'B' : 'C'}가 이 결과를 이어받습니다.`}</span></div>`
      : `<div class="p5-adopt"><button type="button" class="primary" data-p5="adopt"${canAdopt ? '' : ' disabled'}>${run.id} 결과 채택</button><span>${d.length ? '기준 계산과 다른 곳이 있어 채택할 수 없습니다.' : isStale ? '앞 단계의 채택 결과가 바뀌어, 이 결과는 이전 버전을 바탕으로 합니다. 다시 요청하세요.' : run.act ? '핵심 확인까지 마쳤습니다.' : '핵심 확인을 하지 않고도 채택할 수 있지만, 기록에는 확인 없이 채택한 것으로 남습니다.'}</span></div>`;
    return `<div class="p5-ver"><h4>검증</h4>${decided}${test}
<h5>기준 계산과 비교 (플랫폼)</h5>${auto}<p class="p5-cap">기준 계산은 AI와 따로 준비한 엔진의 결과입니다. 현직자 검수 전이므로 ‘정답’이 아니라 ‘기준 계산’이라고 부릅니다. AI의 결과를 이 값으로 바꿔 넣지 않습니다.</p>
<h5>핵심 확인 (내가 직접) · ${ACT[st][0]}</h5><div class="p5-act"><p>${ACT[st][1]}</p>${actDone}</div>
${adopt}
<details class="p5-fold"${P().open['info' + st] ? ' open' : ''} data-p5="fold" data-k="info${st}"><summary>실행 정보와 코드</summary><dl class="p5-info"><dt>실행</dt><dd>${run.id} · ${hm(run.t)} 요청${run.base.A ? ` · ${Object.keys(run.base).sort().map(k => run.base[k]).join(', ')} 기반` : ''}</dd><dt>요청 방법</dt><dd>${run.path === 'full' ? '기본 (준비된 요청문)' : run.path === 'fix' ? '수정 요청 뒤 다시 실행' : '선택 · 직접 요청'}</dd><dt>재생한 기록</dt><dd>${rec.label} (${rec.date}, 실제 소요 ${rec.sec[st]}초)</dd><dt>데이터</dt><dd>${C.code} · 지문 ${esc(String(C.fp).slice(0, 12))}</dd></dl><pre class="p5-code">${esc(rec.code[st])}</pre></details></div>`;
  }

  // ---------- 단계 화면 ----------
  function stateOf(st) {
    const p = P(), run = viewOf(st), need = st === 'B' ? 'A' : st === 'C' ? 'B' : null;
    if (p.busy === st) return ['run', '실행 중'];
    if (!run) return need && !adoptedOf(need) ? ['wait', `${need} 채택 뒤에 요청할 수 있음`] : ['ready', '준비됨'];
    if (stale(run)) return ['stale', '이전 버전 기반 · 다시 요청 필요'];
    if (run.adopted) return ['ok', '결과 채택'];
    if (run.mis) return ['bad', '비교 불일치'];
    return ['wait', '검증 대기'];
  }
  function drawStage(st) {
    const box = $('p5-' + st); if (!box) return;
    const p = P(), run = viewOf(st), runs = runsOf(st), [cls, lab] = stateOf(st), open = !!p.open['req' + st], need = st === 'B' ? 'A' : st === 'C' ? 'B' : null;
    const req = `<div class="p5-req${open ? ' open' : ''}"><div class="p5-req-h"><div><b>요청문 ${st}</b><span>${NAME[st].slice(2)}</span></div><div class="p5-req-b"><button type="button" class="ghost sm" data-p5="tog" data-k="req${st}" aria-expanded="${open}">${open ? '요청문 접기' : '요청문 보기'}</button><button type="button" class="ghost sm" data-p5="copy">요청문 복사</button><button type="button" class="primary sm" data-p5="put">입력창에 넣기</button></div></div>
<div class="p5-sum">${SUM[st].map(x => `<span>${x}</span>`).join('')}</div>
${open ? `<pre class="p5-prompt">${esc(PROMPT(st))}</pre><h5>조건마다 왜 넣었나</h5><div class="p5-why">${WHY[st].map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`).join('')}</div>
<div class="p5-alt"><b>선택 경로 · 직접 요청해 보기</b><p>요청문을 내 말로 줄이거나 바꿔서 보내도 됩니다. 예: “${esc(SHORT(st))}”<br>말하지 않은 조건은 AI가 스스로 정하고 무엇을 정했는지 알려 줍니다. 그 목록과 비교 결과를 맞춰 보는 것이 확인이 됩니다.</p></div>` : ''}
<p class="p5-cap">복사하거나 입력창에 넣는 것만으로는 실행되지 않습니다. 오른쪽 AI 입력창에서 읽고, 필요하면 고친 뒤 직접 보내세요.</p></div>`;
    let body;
    if (p.busy === st) body = '<div class="p5-empty run"><b>AI가 계산하고 있습니다</b><p>코드를 쓰고 연결된 데이터로 실행하는 중입니다. 끝나면 결과가 이 자리에 들어옵니다.</p></div>';
    else if (!run) body = `<div class="p5-empty"><b>아직 AI가 돌려준 결과가 없습니다</b><p>${need && !adoptedOf(need) ? `${NAME[need]} 결과를 먼저 채택해야 합니다. ${st}는 그 결과를 이어받아 계산합니다.` : '위 요청문을 오른쪽 AI에게 보내면, AI가 계산해 돌려준 값이 이 자리에 그림과 표로 들어옵니다. 결과가 오기 전에는 기준 계산으로 화면을 채우지 않습니다.'}</p><ul><li>측정값 ${C.lots.reduce((s, l) => s + l.pts.length, 0).toLocaleString()}행 연결됨</li>${st === 'C' ? '<li>보정 이력 ' + C.nLots + '행 연결됨</li>' : ''}${need ? `<li>${need} 채택 결과: ${adoptedOf(need) ? adoptedOf(need).id : '없음'}</li>` : ''}</ul></div>`;
    else body = `<div class="p5-src"><div class="p5-vers">${runs.map(r => `<button type="button" class="v5-chip${r.id === run.id ? ' on' : ''}" data-p5="ver" data-v="${r.id}">${r.id}${r.adopted ? ' · 채택' : r.mis ? ' · 불일치' : ''}</button>`).join('')}</div><span>출처: AI 실행 ${run.id} (${hm(run.t)}) · 모의 재생${stale(run) ? ' · <b class="st-stale">이전 버전 기반</b>' : ''}</span></div>
<div class="p5-work">${st === 'A' ? viewA(run) : st === 'B' ? viewB(run) : viewC(run)}</div>${verifyHtml(run)}${notesHtml(st, run)}`;
    box.innerHTML = `<div class="p5-top"><span class="p5-st ${cls}">${lab}</span><span>${run ? (run.adopted ? (st === 'C' ? '다음: STEP 5-6에서 결과를 확정합니다.' : `다음: STEP 5-${st === 'A' ? 4 : 5}에서 ${st === 'A' ? 'B' : 'C'}를 요청합니다.`) : run.mis ? '지금 할 일: 다른 곳을 보고 AI에게 수정을 요청합니다.' : '지금 할 일: 결과를 살펴보고 아래 검증에서 확인한 뒤 채택합니다.') : '지금 할 일: 요청문을 읽고 오른쪽 AI에게 보냅니다.'}</span></div>${req}${body}`;
  }
  function notesHtml(st, run) {
    const list = P().notes.filter(n => n.st === st);
    return `<details class="p5-fold p5-notes"${P().open['note' + st] ? ' open' : ''} data-p5="fold" data-k="note${st}"><summary>관찰 메모 (선택) ${list.length ? '· ' + list.length + '개' : ''}</summary>${list.map(n => `<div class="p5-note"><small>${n.run} · ${LN(n.lot)}${n.st === 'C' ? ' · ' + n.k : ' · 척 ' + n.chuck} · ${hm(n.t)}</small><p>${esc(n.text)}</p></div>`).join('')}<div class="p5-noteform"><input type="text" id="p5-note-${st}" placeholder="눈에 띈 것이 있으면 한 줄로 남기세요. 남기지 않아도 됩니다." maxlength="200"><button type="button" class="ghost sm" data-p5="note">남기기</button></div><p class="p5-cap">지금 보고 있는 실행(${run.id})과 선택(${LN(P().sel.lot)})이 함께 저장됩니다.</p></details>`;
  }

  // ---------- 5-1, 5-2, 5-6 ----------
  const BRIEF = [
    [/dx_?nm|dy_?nm/i, '**dx_nm, dy_nm**은 그 마크 위치에서 잰 어긋남입니다. 그 Lot에 걸린 보정이 이미 반영된 값이고, 단위는 nm입니다.'],
    [/chuck|척/i, '**척(chuck)**은 노광기 안에서 웨이퍼를 올려놓는 판입니다. 이 장비에는 척이 두 개 있어 Lot마다 척 1과 척 2에서 한 장씩 쟀습니다. 척마다 웨이퍼를 잡는 상태가 달라 따로 봅니다.'],
    [/field|mark|샷|마크/i, '웨이퍼 한 장에서 샷 13개를 재고, 샷마다 네 모서리의 마크 4개를 잽니다. 그래서 웨이퍼 한 장에 52점입니다.'],
    [/참조한\s*lot|이전\s*lot/i, '‘참조한 Lot’은 시스템이 그 Lot의 보정값을 정할 때 평균한 앞 Lot들입니다.'],
    [/누가.{0,10}보정|보정값.{0,10}(누가|어떻게\s*정)/, '보정값은 사람이 넣지 않습니다. 시스템이 직전에 측정한 Lot 3개의 보정 전 오차를 평균해 다음 Lot에 자동으로 넣습니다.']
  ];
  function drawBrief() {
    if (!$('v5-b-sit')) return;
    const out = C.lots.filter(l => !l.pass).map(l => l.n), N = C.nLots, n = C.lots.reduce((s, l) => s + l.pts.length, 0);
    $('v5-b-sit').innerHTML = C.lots.map(l => `<div class="v5-lotc ${l.pass ? 'in' : 'out'}"><b>${l.id}</b><span>${l.pass ? 'spec in' : 'spec out'}</span></div>`).join('') + Array.from({ length: C.nFut }, (_, i) => `<div class="v5-lotc fut"><b>${LN(N + i + 1)}</b><span>진행 예정</span></div>`).join('');
    $('v5-b-story').innerHTML = `최근 ${N} Lot 가운데 <strong>${out.length}개 Lot이 관리 기준을 벗어났습니다(spec out).</strong> ${LN(N + 1)} 진행 전에 원인을 찾아 참조 설정을 다시 잡아야 합니다.`;
    $('v5-b-n').textContent = `Lot ${N}개, 웨이퍼 ${N * 2}장, 측정점 ${n.toLocaleString()}개`; $('v5-b-ne').textContent = C.events.length + '건';
    const rows = C.lots[0].pts.slice(0, 5).map(p => `<tr><td>${LN(p.lot)}</td><td class="n">${p.chuck}</td><td class="n">${p.field}</td><td class="n">${p.mark}</td><td class="n">${fx(p.x, 1)}</td><td class="n">${fx(p.y, 1)}</td><td class="n">${fx(p.dx, 2)}</td><td class="n">${fx(p.dy, 2)}</td></tr>`).join('');
    $('v5-b-meas').innerHTML = `<div class="v5-tw"><table class="v5-t"><thead><tr><th>lot</th><th class="n">chuck</th><th class="n">field</th><th class="n">mark</th><th class="n">x_mm</th><th class="n">y_mm</th><th class="n">dx_nm</th><th class="n">dy_nm</th></tr></thead><tbody>${rows}<tr><td colspan="8" class="more">… 모두 ${n.toLocaleString()}줄</td></tr></tbody></table></div>`;
    const b = $('v5-b-corr'); b.innerHTML = ''; const card = V.viz.card({ kind: 'corr' }, {}); card.querySelector('.v5-card-h').remove(); b.appendChild(card);
    $('p5-ready').innerHTML = `<b>데이터 준비 상태</b><span>측정값 ${n.toLocaleString()}행 · 필수 열 8개 확인</span><span>보정 이력 ${N}행</span><span>사건 ${C.code} · 지문 ${esc(String(C.fp).slice(0, 12))}</span><span>AI 세션에 자동 연결 (다시 올릴 필요 없음)</span>`;
  }
  function drawEnv() {
    const e = $('p5-env'); if (!e) return; const p = P();
    e.innerHTML = `<div class="p5-mock"><b>이 프로토타입의 AI 계산은 모의입니다</b><p>실제 서비스에서는 오른쪽 AI가 요청을 받아 그 자리에서 코드를 쓰고 실행합니다. 이 프로토타입은 AI에 연결되어 있지 않아, <strong>${REC.f1 ? REC.f1.date : ''}에 실제 AI가 같은 데이터와 같은 요청문으로 계산해 남긴 실행 기록</strong>을 재생합니다. 산출물과 코드는 그때 AI가 만든 그대로이고, 기준 계산으로 만든 값이 아닙니다.<br>실제 실행은 단계마다 11~52초가 걸렸습니다. 여기서는 기다리는 시간을 줄였습니다.</p></div>
<div class="v3-tblwrap"><table class="v3-tbl"><tbody><tr><td>사건 데이터</td><td>연결됨 · 측정값과 보정 이력</td></tr><tr><td>AI 계산 실행</td><td>모의 재생 (실제 실행 기록)</td></tr><tr><td>기준 계산</td><td>준비됨 · AI와 별개의 엔진</td></tr></tbody></table></div>
<details class="p5-fold"><summary>검토용 설정 (프로토타입 전용)</summary><p class="p5-cap">직접 요청(줄인 요청문)을 보냈을 때 어떤 실행 기록을 재생할지 고릅니다. 실증에서 줄인 요청문은 기준 계산과 맞은 회차도, 다르게 나온 회차도 있었습니다.</p><div class="p5-ctl"><button type="button" class="v5-chip${p.mock === 'ok' ? ' on' : ''}" data-p5="mock" data-v="ok">기준과 맞은 회차</button><button type="button" class="v5-chip${p.mock === 'bad' ? ' on' : ''}" data-p5="mock" data-v="bad">다르게 나온 회차 (A, B)</button></div></details>`;
  }
  function chainOk() { const a = adoptedOf('A'), b = adoptedOf('B'), c = adoptedOf('C'); return !!(a && b && c && b.base.A === a.id && c.base.B === b.id); }
  function drawSum() {
    const e = $('p5-sum'); if (!e) return; const p = P(), ok = chainOk();
    const card = st => {
      const r = adoptedOf(st), all = runsOf(st);
      return `<div class="p5-sc ${r ? (stale(r) ? 'stale' : 'ok') : ''}"><small>STEP 5-${{ A: 3, B: 4, C: 5 }[st]}</small><b>${NAME[st]}</b>${r ? `<dl><dt>채택한 실행</dt><dd>${r.id}${r.base.A || r.base.B ? ` (${Object.keys(r.base).sort().map(k => r.base[k]).join(', ')} 기반)` : ''}</dd><dt>기준 계산과 비교</dt><dd>${r.mis ? r.mis + '곳 다름' : '일치'}</dd><dt>핵심 확인</dt><dd>${r.act ? '함' : '하지 않음'}</dd><dt>요청 방법</dt><dd>${r.path === 'full' ? '기본' : r.path === 'fix' ? '수정 요청 뒤 재실행' : '직접 요청'}</dd><dt>실행 횟수</dt><dd>${all.length}번${all.some(x => x.mis) ? ' (불일치 ' + all.filter(x => x.mis).length + '번 포함)' : ''}</dd></dl>${stale(r) ? '<p class="bad">앞 단계 채택 결과가 바뀌었습니다. 다시 요청해야 합니다.</p>' : ''}` : `<p>아직 채택한 결과가 없습니다.</p>`}<button type="button" class="ghost sm" data-go="${STEP[st]}">STEP 5-${{ A: 3, B: 4, C: 5 }[st]}로 가기</button></div>`;
    };
    const done = p.adopted && p.adopted.ok && !p.legacy;
    e.innerHTML = `<div class="v3-sec"><h3>01. 세 결과가 이어져 있는지</h3><div class="v3-sec-b"><div class="p5-sums">${STS.map(card).join('<i></i>')}</div>
<p>${ok ? 'B는 채택한 A를, C는 채택한 B를 이어받아 계산했습니다. 세 결과가 같은 데이터에서 순서대로 이어져 있습니다.' : 'A, B, C를 모두 채택하고 서로 이어져 있어야 PART 6에 넘길 수 있습니다.'}</p></div></div>
<div class="v3-sec"><h3>02. PART 6에 넘어가는 것</h3><div class="v3-sec-b"><div class="v3-tblwrap"><table class="v3-tbl"><thead><tr><th>넘기는 것</th><th>PART 6에서 쓰는 곳</th></tr></thead><tbody>
<tr><td>A 원본 K, 원본 통계</td><td>정제 전후를 견줄 때의 기준</td></tr><tr><td>B 정제 K, 제외한 점, 3sig, rsd (척별 포함)</td><td>웨이퍼마다의 잔차와 흩어짐을 볼 때</td></tr><tr><td>C 측정 K, 적용된 보정값, rawK, Lot 추세</td><td>변화가 언제 시작됐는지 찾을 때</td></tr><tr><td>실행 기록, 확인 여부, 채택한 버전</td><td>어떤 계산 결과를 썼는지 추적할 때</td></tr></tbody></table></div>
<p>무엇이 원인이고 어느 Lot을 참조에서 뺄지는 여기서 정하지 않습니다. PART 6에서 자료를 조사해 판단합니다.</p>
<div class="p5-noteform col"><label for="p5-memo">확인하거나 고친 계산 조건이 있으면 짧게 남겨도 됩니다 (선택)</label><textarea id="p5-memo" rows="2" maxlength="400" placeholder="남기지 않아도 넘어갈 수 있습니다.">${esc(p.memo || '')}</textarea></div>
${done ? `<div class="p5-res ok"><b>확정했습니다 (${esc(p.adopted.ver)}).</b><span>PART 6이 열렸습니다. 이 프로토타입의 PART 6 그래프는 플랫폼 계산값으로 그립니다. 채택한 AI 결과와 허용 오차 안에서 같은 값입니다.</span></div><button type="button" class="primary" data-go="s-6-1">PART 6으로 가기</button>` : `<div class="p5-adopt"><button type="button" class="primary" data-p5="handoff"${ok ? '' : ' disabled'}>검증한 분석 결과를 PART 6에서 사용</button><span>${ok ? (STS.some(s => !adoptedOf(s).act) ? '핵심 확인을 하지 않은 단계가 있습니다. 그대로 확정할 수 있지만 기록에 남습니다.' : '세 단계 모두 비교와 핵심 확인을 마쳤습니다.') : '아직 넘길 수 없습니다.'}</span></div>`}
</div></div>`;
  }
  function draw() { P(); STS.forEach(drawStage); drawEnv(); drawSum(); }

  // ---------- 화면 조작 ----------
  function onClick(e) {
    const go = e.target.closest('[data-go]'); if (go) { V3.go(go.dataset.go); return; }
    const b = e.target.closest('[data-p5]'); if (!b || b.tagName === 'DETAILS') return;
    const box = b.closest('.p5-stage'), st = box && box.dataset.st, p = P(), run = st && viewOf(st), a = b.dataset.p5, v = b.dataset.v;
    if (a === 'tog') { p.open[b.dataset.k] = !p.open[b.dataset.k]; V.log('p5_prompt_view', { stage: st, open: p.open[b.dataset.k] }); }
    else if (a === 'copy') { const t = PROMPT(st); (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('요청문을 복사했습니다. 오른쪽 입력창에 붙여넣고 보내세요.'), () => toast('복사하지 못했습니다. ‘입력창에 넣기’를 쓰거나 요청문을 펼쳐 직접 선택해 복사하세요.')); V.log('p5_prompt_copy', { stage: st }); return; }
    else if (a === 'put') { const inp = $('v3-ag-input'); if (inp && inp.value.trim()) { toast('입력창에 쓰던 글이 있어 넣지 않았습니다. 지우거나 보낸 뒤 다시 누르세요.'); return; } window.V3AG && V3AG.draft(PROMPT(st)); V.log('p5_prompt_put', { stage: st }); toast('입력창에 넣었습니다. 읽어 보고 직접 보내세요.'); return; }
    else if (a === 'sel') { const k = b.dataset.k; if (k === 'Lot') p.sel.lot = +v; else if (k === '척') p.sel.chuck = +v; else p.sel.k = v; p.eqSeen = false; V.log('p5_view', { stage: st, lot: p.sel.lot, chuck: p.sel.chuck, k: p.sel.k }); }
    else if (a === 'ver') { p.view[st] = v; V.log('p5_version_view', { run: v }); }
    else if (a === 'reveal') { run.reveal = true; V.log('p5_reveal', { run: run.id }); }
    else if (a === 'tk') { if (v !== 'K5') { toast('K5 줄을 눌러 부호를 확인하세요.'); return; } if (!run.act) { run.act = Date.now(); V.log('p5_check', { run: run.id, what: 'K5 부호', got: art(run).test.K5 }); } toast(`넣은 값 −0.1, AI가 구한 값 ${fx(+art(run).test.K5, 4)}. ${Math.abs(+art(run).test.K5 + 0.1) < 1e-6 ? '부호와 크기가 같습니다.' : '값이 다릅니다.'}`); }
    else if (a === 'rm') { p.pickRm = b.dataset.key; const [l, w] = b.dataset.key.split('-').map(Number); p.sel.lot = l; p.sel.chuck = w; if (!run.act) run.act = Date.now(); V.log('p5_check', { run: run.id, what: '제외한 점', point: b.dataset.key }); }
    else if (a === 'eq') { p.sel.lot = +v; p.eqSeen = true; if (!run.act) run.act = Date.now(); V.log('p5_check', { run: run.id, what: '더하기', lot: +v, k: p.sel.k }); }
    else if (a === 'adopt') {
      if (compare(run).length || stale(run)) return;
      runsOf(st).forEach(r => { r.adopted = null; }); run.adopted = Date.now();
      V.log('p5_adopt', { run: run.id, checked: !!run.act, base: run.base });
      if (p.adopted && !p.legacy && !chainOk()) { p.adopted = null; toast('앞 단계 채택이 바뀌어 PART 6 인계를 풀었습니다. 뒤 단계를 다시 요청하세요.'); if (window.V3) V3.refresh(); V.emit('gate'); }
    }
    else if (a === 'note') { const inp = $('p5-note-' + st), t = inp.value.trim(); if (!t) return; p.notes.push({ st, run: run.id, lot: p.sel.lot, chuck: p.sel.chuck, k: p.sel.k, t: Date.now(), text: t }); p.open['note' + st] = true; V.log('p5_note', { run: run.id, lot: p.sel.lot, text: t }); }
    else if (a === 'mock') { p.mock = v; V.log('p5_mock', { short: v }); }
    else if (a === 'handoff') {
      if (!chainOk()) return; const m = $('p5-memo'); p.memo = m ? m.value.trim() : '';
      p.legacy = false; p.adopted = { ok: true, ver: STS.map(s => adoptedOf(s).id).join(' · '), t: Date.now(), diff: 0, checked: STS.filter(s => adoptedOf(s).act).length };
      V.log('p5_handoff', { runs: STS.map(s => adoptedOf(s).id), checked: p.adopted.checked, memo: p.memo || undefined });
      if (window.V3) V3.refresh(); V.emit('gate'); toast('PART 6이 열렸습니다.');
    } else return;
    V.save(); draw();
  }

  // ---------- 오른쪽 AI (모의: 실제 실행 기록 재생) ----------
  const REQ = /(구해|계산|피팅|수행|실행|돌려|해\s*줘|해줘|뽑아|만들어|다시)/, ASKQ = /(\?|뭐야|뭔가요|무엇|왜|무슨|차이|뜻이|의미|어떻게\s*(했|계산했|처리했|구했))/;
  function stageOf(t) {
    if (/raw\s*K/i.test(t)) return 'C';
    if (/dx\s*=\s*K1/i.test(t)) return 'A';
    if (/15\s*nm|(이상점|튄\s*점|flyer|아웃라이어|정제).{0,40}(제외|빼고|빼\s*줘|제거해|걸러|수행)|재피팅|다시\s*피팅/i.test(t)) return 'B';
    if (/(6\s*para|피팅|K1\s*~\s*K6|avr|3\s*sig)/i.test(t)) return 'A';
    return null;
  }
  const FULL = {
    A: [/K5\s*[*·×]\s*y/i, /n\s*[-−]\s*1|표본/, /척|웨이퍼/, /제거하지/, /가상|테스트/],
    B: [/15\s*nm/, /잔차/, /반복|없어질/, /합쳐\s*피팅하지|따로/, /평균/, /n\s*[-−]\s*1|표본/],
    C: [/더해|\+/, /정제/, /같은\s*Lot/i, /부호/]
  };
  const isFull = (st, t) => FULL[st].filter(re => re.test(t)).length >= FULL[st].length - 1;
  const FIX = { A: /(이상점|튄|flyer|제외|제거|빼).{0,30}(말|마|않|없이|넣|포함)|원본\s*그대로|모든\s*점|전체\s*점/i, B: /(평균|합쳐|합치|척별|웨이퍼별|따로|각각)/ };
  const plain = x => String(x).replace(/\*/g, '·').replace(/_/g, ' ');
  const wait = ms => new Promise(r => setTimeout(r, window.V5FAST ? 0 : ms));
  function chip(run) {
    const d = document.createElement('div'), rec = REC[run.rec]; d.className = 'p5-chatrun';
    d.innerHTML = `<b>산출물 ${run.id}</b><span>${NAME[run.st]} · 가운데 화면에 연결됨</span><small>모의 재생: ${rec.label} · 실제 소요 ${rec.sec[run.st]}초</small><button type="button" class="ghost sm">STEP 5-${{ A: 3, B: 4, C: 5 }[run.st]}에서 보기</button><details><summary>실행한 코드</summary><pre class="p5-code">${esc(rec.code[run.st])}</pre></details>`;
    d.querySelector('button').addEventListener('click', () => { P().view[run.st] = run.id; V.save(); V3.go(STEP[run.st]); draw(); });
    return d;
  }
  V.aiExtras = V.aiExtras || {}; V.aiExtras.p5run = s => { const r = byId(s.id); return r ? chip(r) : null; };
  function summary(run) {
    const a = art(run);
    if (run.st === 'A') return `웨이퍼 ${a.wafers.length}장을 따로 피팅했고 Lot ${a.lots.length}개의 avr와 3sig를 구했습니다.` + (a.test ? `\n- 가상 데이터 테스트: ${KEYS.map(k => `${k}=${fx(+a.test[k], 1)}`).join(', ')}` : '\n- 가상 데이터 테스트는 요청에 없어 실행하지 않았습니다.');
    if (run.st === 'B') return `15 nm를 넘는 점 ${a.removed.length}개를 제외하고 다시 피팅했습니다. 반복은 가장 많은 웨이퍼가 ${Math.max(...a.removed.map(r => +r.round))}차였습니다.\n- 남은 점으로 avr, 3sig를 다시 구하고 잔차로 rsd를 구했습니다.`;
    return `${run.base.B}의 정제 K에 Lot마다 적용된 보정값을 더해 rawK1~rawK6을 구했습니다. Lot ${a.lots.length}개입니다.`;
  }
  function exec(st, t, o) {
    const p = P(); p.busy = st; V.save(); draw();
    return wait(2200).then(() => {
      const run = newRun(st, Object.assign({ prompt: t }, o)), rec = REC[run.rec], dec = rec.decided[st].filter(x => !/test/i.test(x));
      draw();
      let say = `${NAME[st]} 계산을 실행했습니다. 결과는 **${run.id}**로 가운데 화면에 연결했습니다.\n- ${summary(run)}`;
      if (run.path === 'short' && dec.length) say += `\n요청에 없던 조건은 제가 정했습니다.\n${dec.slice(0, 5).map(x => '- ' + plain(x)).join('\n')}${dec.length > 5 ? `\n- 그 밖에 ${dec.length - 5}가지는 가운데 화면의 검증에 적어 두었습니다.` : ''}\n정한 것이 의도와 다르면 알려 주세요. 그 조건으로 다시 계산하겠습니다.`;
      if (run.path === 'fix') say += '\n말씀하신 조건으로 바꿔 다시 실행했습니다. 앞의 결과는 지우지 않고 남겨 두었습니다.';
      say += '\n계산이 맞는지는 가운데 화면의 검증에서 확인하세요.';
      return { say, node: chip(run), store: { type: 'p5run', id: run.id }, kind: 'exec' };
    });
  }
  function handler(t) {
    const p = P(), stepSt = { 's-5-3': 'A', 's-5-4': 'B', 's-5-5': 'C' }[V.cur()], isReq = REQ.test(t) && !(ASKQ.test(t) && t.length < 60);
    if (p.busy) return { say: '앞의 계산을 실행하는 중입니다. 끝난 뒤에 다시 보내 주세요.', kind: 'busy' };
    // 가상 데이터 테스트만 따로 요청
    const lastA = runsOf('A').slice(-1)[0];
    if (lastA && !lastA.test && /(가상|합성|테스트)/.test(t) && isReq && !/15\s*nm/.test(t)) {
      p.busy = 'A'; draw();
      return wait(1500).then(() => { lastA.test = true; lastA.mis = compare(lastA).length; p.busy = null; V.log('p5_test', { run: lastA.id }); V.save(); draw(); const a = art(lastA); return { say: `같은 코드로 가상 데이터를 풀었습니다. ${KEYS.map(k => `${k}=${fx(+a.test[k], 1)}`).join(', ')}이 나왔습니다. ${lastA.id}의 검증에 테스트 표를 붙였습니다.\n(모의 재생: 완성 요청문 실행 기록의 테스트 결과입니다.)`, kind: 'exec' }; });
    }
    // 방식 질문
    if (!isReq || (ASKQ.test(t) && !stageOf(t))) {
      const r = (stepSt && viewOf(stepSt)) || p.runs.slice(-1)[0];
      if (r && /(어떻게\s*(계산|처리|구|했)|방식|뭘로\s*나눴|기준이\s*뭐|정한\s*것|가정)/.test(t)) { const dec = REC[r.rec].decided[r.st].filter(x => !/test/i.test(x)); return { say: `${r.id} 실행은 이렇게 계산했습니다.\n` + (r.path === 'short' ? dec.map(x => '- ' + plain(x)).join('\n') : '- 보내 주신 요청문의 조건을 그대로 따랐습니다.\n' + dec.map(x => '- 요청에 없어 제가 정한 것: ' + plain(x)).join('\n')) + '\n실행한 코드는 가운데 화면의 ‘실행 정보와 코드’에서 볼 수 있습니다.', kind: 'method' }; }
      return null;
    }
    // 불일치 뒤의 수정 요청
    const cur = stepSt && runsOf(stepSt).slice(-1)[0];
    if (cur && cur.mis && FIX[cur.st] && FIX[cur.st].test(t)) return exec(cur.st, t, { path: 'fix', rec: 'f1' });
    if (cur && cur.mis && !stageOf(t)) {
      return { say: `${cur.id}에서 무엇을 바꿔 다시 계산할지 알려 주세요. 가운데 화면의 비교에서 어느 표의 어느 값이 다른지 보고, 그 값이 어떤 계산 조건에서 나오는지 요청문의 ‘조건마다 왜 넣었나’와 맞춰 보면 바꿀 조건이 보입니다.\n저는 제가 정한 조건을 숨기지 않습니다. “어떻게 계산했어?”라고 물으면 정한 것을 다시 알려 드립니다.`, kind: 'clarify' };
    }
    const st = stageOf(t); if (!st) return null;
    if (st === 'B' && !adoptedOf('A')) return { say: 'B는 A의 원본 피팅을 이어받아 계산합니다. STEP 5-3에서 A 결과를 확인하고 채택한 뒤에 요청해 주세요.', kind: 'order' };
    if (st === 'C' && !adoptedOf('B')) return { say: 'C는 B에서 정제한 K를 씁니다. STEP 5-4에서 B 결과를 확인하고 채택한 뒤에 요청해 주세요.', kind: 'order' };
    const prev = runsOf(st).slice(-1)[0];
    if (prev && prev.mis && FIX[st] && FIX[st].test(t)) return exec(st, t, { path: 'fix', rec: 'f1' });
    if (isFull(st, t)) return exec(st, t, { path: 'full', rec: 'f1' });
    const bad = p.mock === 'bad' && (st === 'A' || st === 'B') && !runsOf(st).some(r => r.rec === 's4');
    return exec(st, t, { path: 'short', rec: bad ? 's4' : 's1' });
  }

  function init() {
    if (!$('p5-A')) return;
    P(); if (P().busy) P().busy = null;
    drawBrief(); draw();
    document.querySelectorAll('.p5-stage, #p5-sum, #p5-env').forEach(el => {
      el.addEventListener('click', onClick);
      el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('g[data-p5]')) { e.preventDefault(); onClick(e); } });
      el.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details[data-p5=fold]')) { P().open[d.dataset.k] = d.open; V.save(); } }, true);
    });
    // AI 패널 폭 조절 (요청문처럼 긴 글을 읽고 고칠 때 넓게)
    const app = document.querySelector('.v3-app'), h = document.querySelector('#v3-agent .v3-ag-h');
    if (app && h && !$('p5-agw')) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'p5-agw';
      const set = w => { app.classList.toggle('ag-wide', w); b.textContent = w ? '좁게' : '넓게'; b.setAttribute('aria-pressed', w); try { localStorage.setItem('ovl5-agw', w ? '1' : ''); } catch (e) { } };
      b.addEventListener('click', () => set(!app.classList.contains('ag-wide')));
      h.insertBefore(b, h.lastElementChild); let w = false; try { w = !!localStorage.getItem('ovl5-agw'); } catch (e) { } set(w);
    }
    V.ai.handlers['calc:pre'] = handler;
    V.ai.handlers.brief = t => { if (/(이벤트|작업\s*기록|설비\s*기록)/.test(t) && V.ai.VERB.test(t)) return { say: '이벤트 기록입니다. 이 작업들 가운데 무엇이 Overlay를 바꿨는지는 PART 6에서 데이터로 가립니다.', cards: [{ kind: 'events' }], noPin: true, kind: 'data' }; if (/(보정\s*이력)/.test(t) && V.ai.VERB.test(t)) return { say: '보정 이력입니다. 시스템이 Lot마다 넣은 보정값과 그때 참조한 Lot입니다.', cards: [{ kind: 'corr' }], noPin: true, kind: 'data' }; const f = BRIEF.find(([re]) => re.test(t)); return f ? { say: f[1], kind: 'concept' } : null; };
  }
  V.p5 = { init, draw, handler, NAME, compare, ref, runsOf, adoptedOf, stale, chainOk, STS };
})();
