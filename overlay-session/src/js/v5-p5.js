/* PART 5: 요청문의 계산 조건을 직접 적어 AI에 넣는다 -> AI가 결과 파일을 돌려준다 -> 그 파일을 가운데 시뮬레이션에 넣어 읽는다 -> 모범 요청문과 견준다.
   이 프로토타입의 AI 계산은 모의다. 요청문에서 조건을 규칙으로 읽고, 그 조건대로 브라우저 안에서 실제로 계산한다.
   적지 않은 조건은 실증(spike)에서 실제 AI가 골랐던 방식으로 채우고, 무엇을 정했는지 답변에 적는다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, KEYS = V.KEYS, esc = V.esc, fx = V.fx, LN = V.LN;
  const $ = id => document.getElementById(id);
  const STS = ['A', 'B', 'C'], STEP = { A: 's-5-3', B: 's-5-4', C: 's-5-5' }, NAME = { A: 'A 6para 피팅', B: 'B 이상점 정제', C: 'C rawK 복원' };
  const TEST = { K1: 5, K2: -3, K3: 0.2, K4: 0.2, K5: -0.1, K6: 0.1 };
  const blank = () => ({ v: 3, runs: [], slots: { A: {}, B: {}, C: {} }, loaded: {}, cmp: {}, interp: {}, report: {}, sel: { lot: 1, chuck: 1, k: 'K2', view: 'meas', axis: 'X' }, busy: null, adopted: null, skip: false, memo: '', tests: {}, tries: [] });
  function P() { const p = V.S.p5; if (p && p.v === 3) return p; const n = blank(); if (p) { n.skip = !!p.skip; if (p.adopted && p.adopted.ok) { n.adopted = p.adopted; n.legacy = true; } } V.S.p5 = n; return n; }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const sd = (a, nm1) => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - (nm1 ? 1 : 0))); };
  const unit = k => V.unit(k.replace('raw', '')), dec = k => (/K[3-6]$/.test(k) ? 4 : 2);
  const toast = m => V.board && V.board.toast && V.board.toast(m);
  const num = (v, k) => (v == null || !isFinite(+v) ? '–' : fx(+v, dec(k || 'K1')));

  // ---------- 계산 조건: 모범(OK), 적지 않았을 때 AI가 고르는 방식(DEF), 읽는 규칙 ----------
  const OK = { perWafer: true, k5: true, all: true, nm1: true, basis: 'res', cut: 15, iter: true, rsd: 'res3', lotAvg: true, useB: true, plus: true };
  const DEF = { perWafer: false, k5: false, all: false, nm1: false, basis: 'res', cut: '3s', iter: false, rsd: 'res1', lotAvg: false, useB: true, plus: false };
  const CONDS = {
    A: [
      { k: 'perWafer', name: '피팅 단위', hint: '두 척을 한 번에 풀지, 웨이퍼마다 풀지', ph: '예: ○○마다 따로', ok: /(웨이퍼|척|chuck|장).{0,8}(마다|별|따로|각각|단위)|따로\s*따로/i, alt: /(lot|두\s*(척|웨이퍼|장)|전체).{0,14}(합쳐|묶어|한꺼번|통합|단위)/i,
        say: v => (v ? '웨이퍼(척)마다 따로 피팅' : 'Lot 단위로 두 척을 합쳐 피팅'), tpl: v => `피팅은 ${v} 해 줘.`, help: '두 척은 웨이퍼를 잡는 상태가 달라 K가 다르게 나옵니다. 합쳐 풀면 어느 척의 값도 아닌 숫자가 됩니다. “웨이퍼(척)마다 따로”라고 적으면 됩니다.' },
      { k: 'k5', name: 'dx 모델식', hint: 'K5 항의 부호와 곱하는 좌표', ph: '예: + K?·?', ok: /\+\s*K5\s*[·*×x]?\s*y/i, alt: /[-−]\s*K5\s*[·*×x]?\s*y|교과서/i,
        say: v => (v ? 'dx = K1 + K3·x + K5·y' : 'dx = K1 + K3·x − K5·y (교과서의 회전 표기)'), tpl: v => `모델식은 dx = K1 + K3·x ${v}, dy = K2 + K4·y + K6·x 야.`, help: '이 실습은 dx = K1 + K3·x + K5·y 로 풉니다(STEP 2-3). 회전을 −R·y로 쓰는 교과서 표기로 풀면 K5의 부호가 반대로 나옵니다. 빈칸에는 “+ K5·y”를 적습니다.' },
      { k: 'all', name: '사용할 점', hint: '튄 점을 지금 뺄지, 그대로 둘지', ph: '예: ○○ 측정점', ok: /(모든|전체|전부).{0,8}점|(이상점|튄\s*점).{0,16}(빼지|제거하지|제외하지|포함|그대로|두고)|52\s*점/, alt: /(이상점|튄\s*점).{0,16}(빼고|뺀|제거하고|제거한|제외하고|제외한|걸러)/,
        say: v => (v ? '모든 측정점 사용' : '튄 점을 먼저 빼고 피팅'), tpl: v => `이 단계에서 쓸 점은 ${v}이야.`, help: 'A는 측정값을 있는 그대로 피팅하는 단계입니다. 튄 점은 B에서 규칙을 정해 거릅니다. 여기서 빼 버리면 B에서 전후를 견줄 수 없습니다. “모든 측정점”이라고 적으면 됩니다.' },
      { k: 'nm1', name: '3sig 정의', hint: '표준편차를 무엇으로 나누는 정의인지', ph: '예: ○○표준편차', ok: /n\s*[-−]\s*1|표본/, alt: /모집단|n\s*으?로\s*나/,
        say: v => (v ? '표본표준편차(n−1) × 3' : '모집단 표준편차(n) × 3'), tpl: v => `Lot별 avr는 평균, 3sig는 ${v} × 3으로 구해 줘.`, help: '3sig는 표본표준편차(n−1로 나눔)의 3배입니다(STEP 3-3). n으로 나누면 값이 조금 작게 나옵니다. “표본표준편차(n−1)”라고 적으면 됩니다.' }
    ],
    B: [
      { k: 'basis', name: '튄 점 판단', hint: '측정값으로 볼지, 피팅 잔차로 볼지', ph: '예: 6para ○○', ok: /잔차/, alt: /측정값/,
        say: v => (v === 'res' ? '6para 피팅 잔차로 판단' : '측정값 자체로 판단'), tpl: v => `튄 점은 ${v}의 X 또는 Y가`, help: '측정값이 커도 모델로 설명되면 정상입니다. 모델로 설명되지 않는 양, 곧 피팅 잔차가 큰 점만 잘못 읽힌 점으로 봅니다. “6para 잔차”라고 적으면 됩니다.' },
      { k: 'cut', name: '기준값', hint: '몇 nm를 넘으면 뺄지', ph: '숫자', ok: /(^|[^\d.])15(\.0+)?\s*(nm)?/, alt: /\d+(\.\d+)?/,
        say: v => (v === '3s' ? '표준편차의 3배를 넘는 점' : v + ' nm를 넘는 점'), tpl: v => ` ${v} nm를 넘는 점이야.`, help: '이 실습의 기준은 잔차 절댓값 15 nm입니다(STEP 3-4). 빈칸에는 “15”를 적습니다.' },
      { k: 'iter', name: '반복', hint: '한 번 빼고 끝낼지, 되풀이할지', ph: '예: ○○ 때까지 반복해 줘', ok: /(없을|없어질|안\s*나올|남지\s*않을)\s*때까지|반복/, alt: /한\s*번만|1\s*회|한\s*차례/,
        say: v => (v ? '넘는 점이 없을 때까지 반복' : '한 번만 빼고 다시 피팅'), tpl: v => `빼고 다시 피팅하는 과정은 ${v}.`, help: '점을 빼면 피팅이 바뀌고, 바뀐 피팅에서 새로 기준을 넘는 점이 생길 수 있습니다. “넘는 점이 없을 때까지 반복해 줘”라고 적으면 됩니다.' },
      { k: 'rsd', name: 'rsd 정의', hint: '무엇의 흩어짐인지, 몇 배인지', ph: '예: ○○의 표준편차 × ?', ok: /잔차[^.\n]{0,30}([×x*]\s*3|3\s*배)|3\s*(sig|σ|시그마)[^.\n]{0,12}잔차/i, alt: /측정값/,
        say: v => ({ res3: '잔차의 표본표준편차 × 3', res1: '잔차의 표준편차(1배)', meas3: '측정값의 표준편차 × 3' }[v]), tpl: v => `rsd는 ${v} 값으로 구해 줘.`, help: 'rsd는 피팅하고도 남은 잔차의 흩어짐입니다. 3sig와 같은 눈금으로 보려고 3배를 곱합니다. “잔차의 표본표준편차 × 3”이라고 적으면 됩니다.' },
      { k: 'lotAvg', name: 'Lot K', hint: '두 웨이퍼의 K를 어떻게 한 값으로 만들지', ph: '예: 두 웨이퍼 K의 ○○', ok: /평균/, alt: /합쳐.{0,12}피팅|통합/,
        say: v => (v ? '두 웨이퍼 K의 평균' : '두 웨이퍼의 남은 점을 합쳐 다시 피팅'), tpl: v => `Lot의 K1~K6은 ${v}으로 해 줘.`, help: '시스템이 보정값을 정할 때 쓰는 Lot K는 두 웨이퍼 K의 평균입니다(STEP 4-2). “두 웨이퍼 K의 평균”이라고 적으면 됩니다.' }
    ],
    C: [
      { k: 'useB', name: '쓸 K', hint: 'A의 원본 K인지, B의 정제 K인지', ph: '예: ○에서 구한 ○○ K', ok: /B|정제|튄\s*점.{0,8}(뺀|제거)/, alt: /A|원본/,
        say: v => (v ? 'B에서 정제한 K' : 'A의 원본 K'), tpl: v => `K는 ${v}를 쓰고,`, help: '튄 점이 들어간 K로 되돌리면 보정 전 오차도 틀어집니다. “B에서 정제한 K”라고 적으면 됩니다.' },
      { k: 'plus', name: '보정값 처리', hint: '보정값을 더할지 뺄지', ph: '예: ○○서', ok: /더하|더해|더한|\+|합/, alt: /빼|뺀|[-−]/,
        say: v => (v ? '측정 K에 보정값을 더함' : '측정 K에서 보정값을 뺌'), tpl: v => ` rawK는 K에 그 Lot에 적용된 보정값을 ${v} 구해 줘.`, help: '측정한 K는 보정이 들어간 뒤에 남은 양입니다. 보정 전 오차는 거기에 넣었던 보정값을 다시 더한 값입니다(STEP 4-4). “더해서”라고 적으면 됩니다.' }
    ]
  };
  const HEAD = { A: '측정값(measurements.json)으로 Overlay 오차를 6para(K1~K6)로 피팅해 줘.', B: 'A의 코드를 이어서, 튄 점을 빼고 다시 피팅해 줘.', C: '보정 이력(corrections.json)을 써서 Lot별 rawK를 구해 줘.' };
  const TAIL = { A: '가상 데이터(dx = 5 + 0.2x − 0.1y, dy = −3 + 0.2y + 0.1x)로 같은 코드를 테스트한 K도 함께 알려 줘. 결과는 시뮬레이션에 넣을 파일로 만들어 줘.', B: '제외한 점과 몇 번째에 뺐는지도 알려 줘. 결과는 시뮬레이션에 넣을 파일로 만들어 줘.', C: '결과는 시뮬레이션에 넣을 파일로 만들어 줘.' };
  const FILES = { A: ['measurements.json'], B: ['measurements.json'], C: ['measurements.json', 'corrections.json'] };
  const MODELV = { perWafer: '웨이퍼(척)마다 따로', k5: '+ K5·y', all: '모든 측정점', nm1: '표본표준편차(n−1)', basis: '6para 잔차', cut: '15', iter: '넘는 점이 없을 때까지 반복해 줘', rsd: '잔차의 표본표준편차 × 3', lotAvg: '두 웨이퍼 K의 평균', useB: 'B에서 정제한 K', plus: '더해서' };
  const compose = (st, vals) => [HEAD[st]].concat(CONDS[st].map(c => { const v = String(vals[c.k] || '').trim(); return v ? c.tpl(v) : ''; })).concat(TAIL[st]).filter(Boolean).join(' ').replace(/\s+/g, ' ').replace(/가 (\d)/, '가 $1');
  const modelPrompt = st => compose(st, MODELV);
  // 요청문에서 조건 읽기: 읽었으면 src 'me', 못 읽었으면 AI가 정한다(src 'ai')
  function parse(st, t) {
    const cond = {}, src = {};
    CONDS[st].forEach(c => {
      let v;
      if (c.k === 'cut') { const m = t.match(/(\d+(?:\.\d+)?)\s*nm/); v = m ? +m[1] : undefined; }
      else if (c.k === 'rsd') v = c.ok.test(t) ? 'res3' : /rsd[^.\n]{0,24}측정값/i.test(t) ? 'meas3' : undefined;
      else if (c.k === 'basis') v = /잔차[^.\n]{0,24}(넘|초과)|잔차의\s*X/.test(t) ? 'res' : /측정값[^.\n]{0,24}(넘|초과)|측정값의\s*X/.test(t) ? 'meas' : undefined;
      else if (c.k === 'useB') v = /K는[^.\n]{0,24}(B|정제)|(B|정제)[^.\n]{0,14}K/.test(t) ? true : /K는[^.\n]{0,24}(A의|원본)/.test(t) ? false : undefined;
      else if (c.k === 'plus') v = /보정값을?[^.\n]{0,10}(더하|더해|더한|\+)/.test(t) ? true : /보정값을?[^.\n]{0,10}(빼|뺀)/.test(t) ? false : undefined;
      else v = c.ok.test(t) ? true : c.alt.test(t) ? false : undefined;
      if (v === undefined) { cond[c.k] = DEF[c.k]; src[c.k] = 'ai'; } else { cond[c.k] = v; src[c.k] = 'me'; }
    });
    return { cond, src };
  }

  // ---------- 계산 (조건대로 실제로 계산) ----------
  const cache = {};
  function clean(g, cd) {
    let kept = g.slice(); const rm = [];
    for (let round = 1; round <= 40; round++) {
      const K = O.fit6(kept), r = O.resid(kept, K), res = cd.basis === 'res';
      const vx = res ? r.map(q => q.rx) : kept.map(p => p.dx), vy = res ? r.map(q => q.ry) : kept.map(p => p.dy);
      const s3 = cd.cut === '3s', cx = s3 ? 3 * sd(vx, cd.nm1) : cd.cut, cy = s3 ? 3 * sd(vy, cd.nm1) : cd.cut, mx = s3 ? mean(vx) : 0, my = s3 ? mean(vy) : 0;
      const bad = kept.filter((p, i) => Math.abs(vx[i] - mx) > cx || Math.abs(vy[i] - my) > cy);
      if (!bad.length || kept.length - bad.length < 8) break;
      bad.forEach(p => rm.push({ p, round })); kept = kept.filter(p => bad.indexOf(p) < 0);
      if (!cd.iter) break;
    }
    return { K: O.fit6(kept), kept, rm };
  }
  function compute(cdIn) {
    const cd = Object.assign({}, OK, cdIn), key = JSON.stringify(cd); if (cache[key]) return cache[key];
    const out = K => (cd.k5 ? K : Object.assign({}, K, { K5: -K.K5 })), s3 = a => 3 * sd(a, cd.nm1);
    const A = { wafers: [], lots: [] }, B = { wafers: [], lots: [], removed: [] }, Cc = { lots: [] };
    C.lots.forEach(l => {
      const groups = cd.perWafer ? [1, 2].map(w => l.pts.filter(p => p.chuck === w)) : [l.pts], gi = w => (cd.perWafer ? w - 1 : 0);
      const ga = groups.map(g => (cd.all ? { K: O.fit6(g), kept: g } : clean(g, { basis: 'res', cut: 15, iter: true, nm1: true })));
      [1, 2].forEach(w => A.wafers.push(Object.assign({ lot: l.n, chuck: w, n: ga[gi(w)].kept.filter(p => p.chuck === w).length }, out(ga[gi(w)].K))));
      const ua = [].concat(...ga.map(x => x.kept));
      A.lots.push({ lot: l.n, avrX: mean(ua.map(p => p.dx)), avrY: mean(ua.map(p => p.dy)), sig3X: s3(ua.map(p => p.dx)), sig3Y: s3(ua.map(p => p.dy)) });
      const gb = groups.map(g => clean(g, cd)), rs = (pts, K) => { const r = O.resid(pts, K); return cd.rsd === 'meas3' ? [s3(pts.map(p => p.dx)), s3(pts.map(p => p.dy))] : [(cd.rsd === 'res3' ? 3 : 1) * sd(r.map(q => q.rx), cd.nm1), (cd.rsd === 'res3' ? 3 : 1) * sd(r.map(q => q.ry), cd.nm1)]; };
      [1, 2].forEach(w => { const f = gb[gi(w)], kw = f.kept.filter(p => p.chuck === w), [rx, ry] = rs(kw, f.K), rm = f.rm.filter(x => x.p.chuck === w); B.wafers.push(Object.assign({ lot: l.n, chuck: w, n: kw.length, removed: rm.length, rounds: rm.length ? Math.max(...rm.map(x => x.round)) : 0, rsdX: rx, rsdY: ry, sig3X: s3(kw.map(p => p.dx)), sig3Y: s3(kw.map(p => p.dy)) }, out(f.K))); rm.forEach(x => B.removed.push({ lot: l.n, chuck: w, field: x.p.field, mark: x.p.mark, round: x.round })); });
      const ub = [].concat(...gb.map(x => x.kept)), res = [].concat(...gb.map(f => O.resid(f.kept, f.K)));
      const Kl = cd.lotAvg ? O.avgK(gb.map(f => f.K)) : O.fit6(ub), m = cd.rsd === 'res3' ? 3 : 1;
      B.lots.push(Object.assign({ lot: l.n, avrX: mean(ub.map(p => p.dx)), avrY: mean(ub.map(p => p.dy)), sig3X: s3(ub.map(p => p.dx)), sig3Y: s3(ub.map(p => p.dy)), rsdX: cd.rsd === 'meas3' ? s3(ub.map(p => p.dx)) : m * sd(res.map(q => q.rx), cd.nm1), rsdY: cd.rsd === 'meas3' ? s3(ub.map(p => p.dy)) : m * sd(res.map(q => q.ry), cd.nm1) }, out(Kl)));
      const base = out(cd.useB ? Kl : O.avgK(ga.map(f => f.K))), o = { lot: l.n };
      KEYS.forEach(k => { o[k] = base[k]; o['c' + k] = l.C[k]; o['raw' + k] = base[k] + (cd.plus ? 1 : -1) * l.C[k]; }); Cc.lots.push(o);
    });
    A.test = out(TEST);
    return (cache[key] = { A, B, C: Cc });
  }
  const row = (tbl, lot, ch) => tbl.find(r => r.lot === lot && (ch == null || r.chuck === ch));

  // ---------- 실행(결과 파일) ----------
  const runsOf = st => P().runs.filter(r => r.st === st), byId = id => P().runs.find(r => r.id === id);
  const loadedOf = st => byId(P().loaded[st]) || null;
  const fname = r => `${r.st}_result_${r.n}.json`;
  const diffKeys = r => Object.keys(OK).filter(k => k in r.cond && String(r.cond[k]) !== String(OK[k]));
  const ownDiff = r => CONDS[r.st].filter(c => String(r.cond[c.k]) !== String(OK[c.k]));
  const res = r => compute(r.cond)[r.st];

  // ---------- 그림 (Workspace 데모 방식: 샷 박스가 있는 큰 지도, 굵은 화살표) ----------
  const F = 3, CAP = 62;
  function wmap(items, opt) {
    opt = opt || {}; const fields = {};
    items.forEach(i => { const f = fields[i.field] = fields[i.field] || { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }; f.x0 = Math.min(f.x0, i.x); f.x1 = Math.max(f.x1, i.x); f.y0 = Math.min(f.y0, i.y); f.y1 = Math.max(f.y1, i.y); });
    const boxes = Object.keys(fields).map(k => { const f = fields[k]; return `<rect class="fd" x="${(f.x0 - 9).toFixed(1)}" y="${(-f.y1 - 9).toFixed(1)}" width="${(f.x1 - f.x0 + 18).toFixed(1)}" height="${(f.y1 - f.y0 + 18).toFixed(1)}" rx="2"/>`; }).join('');
    const arrow = i => {
      let L = Math.hypot(i.vx, i.vy) * F; if (L < 1.2) return `<circle class="dot" cx="${i.x}" cy="${-i.y}" r="2.3"/>`;
      const ux = i.vx * F / L, uy = i.vy * F / L, long = L > CAP; if (long) L = CAP;
      const x2 = i.x + ux * L, y2 = i.y + uy * L, h = Math.min(6.5, L * 0.6), bx = x2 - ux * h, by = y2 - uy * h;
      return `<circle class="dot" cx="${i.x}" cy="${-i.y}" r="2.3"/><line class="ar${long ? ' long' : ''}" x1="${i.x}" y1="${-i.y}" x2="${bx.toFixed(1)}" y2="${(-by).toFixed(1)}"/><path class="hd" d="M${x2.toFixed(1)} ${(-y2).toFixed(1)}L${(bx - uy * h * 0.55).toFixed(1)} ${(-(by + ux * h * 0.55)).toFixed(1)}L${(bx + uy * h * 0.55).toFixed(1)} ${(-(by - ux * h * 0.55)).toFixed(1)}Z"/>`;
    };
    const body = items.map(i => (i.rm ? `<path class="x" d="M${i.x - 5} ${-i.y - 5}L${i.x + 5} ${-i.y + 5}M${i.x - 5} ${-i.y + 5}L${i.x + 5} ${-i.y - 5}"/>` : arrow(i))).join('');
    return `<svg class="p5-wm" viewBox="-165 -165 330 ${opt.small ? 348 : 352}" role="img" aria-label="${esc(opt.label || '웨이퍼 벡터 지도')}"><circle class="wf" cx="0" cy="0" r="150"/><path class="ax" d="M-150 0H150M0 -150V150"/><path class="nt" d="M-7 150A7 7 0 0 0 7 150"/>${boxes}${body}<g class="lg"><line class="ar" x1="-150" y1="172" x2="${(-150 + 10 * F - 5).toFixed(1)}" y2="172"/><path class="hd" d="M${(-150 + 10 * F).toFixed(1)} 172l-6 -3.3v6.6Z"/><text x="${(-150 + 10 * F + 6).toFixed(1)}" y="176">10 nm</text></g></svg>`;
  }
  function chart(series, labels, opt) {
    opt = opt || {}; const all = [].concat(...series.map(s => s.v)).concat(opt.line != null ? [opt.line] : []), lo = Math.min(...all, 0), hi = Math.max(...all, 0), pad = (hi - lo || 1) * 0.1, y0 = lo - pad, y1 = hi + pad;
    const W = 720, H = 250, X = i => 58 + i * ((W - 80) / (labels.length - 1)), Y = v => H - 34 - (v - y0) / (y1 - y0) * (H - 54);
    const step = (() => { const r = (hi - lo) / 4, p = Math.pow(10, Math.floor(Math.log10(r || 1))), n = r / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; })();
    let ticks = ''; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks += `<line class="gr${Math.abs(v) < 1e-9 ? ' z' : ''}" x1="48" x2="${W - 14}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="tk" x="42" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${+v.toFixed(4)}</text>`;
    const hl = opt.sel != null ? `<rect class="hl" x="${(X(opt.sel) - 20).toFixed(1)}" y="12" width="40" height="${H - 42}"/>` : '';
    const xs = labels.map((l, i) => `<text class="tk${i === opt.sel ? ' on' : ''}" x="${X(i).toFixed(1)}" y="${H - 12}" text-anchor="middle" data-p5="lot" data-v="${i + 1}">${l}</text>`).join('');
    const ln = series.map(s => `<polyline class="s ${s.cls}" points="${s.v.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ')}"/>` + s.v.map((v, i) => `<circle class="p ${s.cls}${i === opt.sel ? ' on' : ''}" cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${i === opt.sel ? 5 : 3.4}"/>`).join('')).join('');
    const spec = opt.line != null ? `<line class="spec" x1="48" x2="${W - 14}" y1="${Y(opt.line).toFixed(1)}" y2="${Y(opt.line).toFixed(1)}"/><text class="spec" x="62" y="${(Y(opt.line) - 5).toFixed(1)}">${opt.lineLabel}</text>` : '';
    return `<div class="p5-lg">${series.map(s => `<span><i class="${s.cls}"></i>${s.name}</span>`).join('')}</div><svg class="p5-ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Lot별 추세')}">${hl}${ticks}${spec}${ln}${xs}</svg>`;
  }
  const sel = (name, k, list, cur, lab) => `<label><span>${name}</span><select data-p5="sel" data-k="${k}">${list.map(v => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${lab ? lab(v) : v}</option>`).join('')}</select></label>`;
  const seg = (name, k, list, cur) => `<div class="sg"><span>${name}</span><div role="group">${list.map(([v, l]) => `<button type="button" data-p5="seg" data-k="${k}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div></div>`;
  const stat = (a, b, u, on) => `<div class="${on ? 'on' : ''}"><small>${a}</small><b>${b}<i>${u || ''}</i></b></div>`;
  const ptsOf = (lot, ch) => C.lots[lot - 1].pts.filter(p => p.chuck === ch);
  const lotSel = () => sel('Lot', 'lot', C.lots.map(l => l.n), P().sel.lot, LN), chSel = () => sel('척', 'chuck', [1, 2], P().sel.chuck, v => '척 ' + v);

  function simA(run) {
    const R = res(run), s = P().sel, K = row(R.wafers, s.lot, s.chuck), L = row(R.lots, s.lot), pts = ptsOf(s.lot, s.chuck), view = s.view;
    const it = pts.map(p => { const m = O.model(K, p), v = view === 'meas' ? [p.dx, p.dy] : view === 'model' ? [m.dx, m.dy] : [p.dx - m.dx, p.dy - m.dy]; return { x: p.x, y: p.y, field: p.field, vx: v[0], vy: v[1] }; });
    const vn = { meas: '실측', model: '모델', res: '잔차' }[view], cap = { meas: '실측: 위치마다 측정된 어긋남', model: '모델: 결과 파일의 K1~K6으로 그린 어긋남', res: '잔차: 실측에서 모델을 뺀 나머지' }[view];
    return `<div class="p5-vh"><div><b>${LN(s.lot)} · 척 ${s.chuck} · ${vn} 지도</b><small>결과 파일의 K로 그림 · 측정점 ${pts.length}개 · 세 지도 같은 축척</small></div><div class="p5-stats">${stat('K1 / K2', `${fx(K.K1, 1)} / ${fx(K.K2, 1)}`, 'nm')}${stat(LN(s.lot) + ' 3sig X', fx(L.sig3X, 1), 'nm')}${stat(LN(s.lot) + ' 3sig Y', fx(L.sig3Y, 1), 'nm')}</div></div>
<div class="p5-canvas">${wmap(it, { label: vn + ' 지도' })}<div class="p5-note2"><span>${cap}</span><span>점선 화살표는 길어서 잘라 그림</span></div><div class="p5-ctl2">${lotSel()}${chSel()}${seg('지도', 'view', [['meas', '실측'], ['model', '모델'], ['res', '잔차']], view)}</div></div>
<div class="p5-tabs"><div class="p5-two"><div><h5>${LN(s.lot)} 척 ${s.chuck}의 K</h5><table class="p5-kv"><tbody>${KEYS.map(k => `<tr><td>${k}</td><td class="n">${num(K[k], k)}</td><td class="u">${unit(k)}</td></tr>`).join('')}<tr><td>사용한 점</td><td class="n">${K.n}</td><td class="u">개</td></tr></tbody></table></div>
<div><h5>가상 데이터 테스트</h5><table class="p5-kv"><thead><tr><th>계수</th><th class="n">넣은 값</th><th class="n">결과</th></tr></thead><tbody>${KEYS.map(k => `<tr class="${Math.abs(R.test[k] - TEST[k]) > 1e-9 ? 'bad' : ''}"><td>${k}</td><td class="n">${fx(TEST[k], 1)}</td><td class="n">${fx(R.test[k], 1)}</td></tr>`).join('')}</tbody></table><p class="p5-cap">답을 아는 데이터를 같은 코드로 푼 결과입니다. 넣은 값이 그대로 나와야 합니다.</p></div></div>
<details class="p5-fold"><summary>Lot별 avr와 3sig 표</summary><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th><th class="n">avr X</th><th class="n">avr Y</th><th class="n">3sig X</th><th class="n">3sig Y</th></tr></thead><tbody>${R.lots.map(r => `<tr><td>${LN(r.lot)}</td>${['avrX', 'avrY', 'sig3X', 'sig3Y'].map(c => `<td class="n">${num(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></div>`;
  }
  function simB(run) {
    const R = res(run), s = P().sel, ax = s.axis, A = byId(run.base.A), RA = res(A), KA = row(RA.wafers, s.lot, s.chuck), W = row(R.wafers, s.lot, s.chuck), pts = ptsOf(s.lot, s.chuck);
    const rm = R.removed.filter(r => r.lot === s.lot && r.chuck === s.chuck), isRm = p => rm.some(r => r.field === p.field && r.mark === p.mark), la = row(RA.lots, s.lot), lb = row(R.lots, s.lot);
    const before = pts.map(p => { const m = O.model(KA, p); return { x: p.x, y: p.y, field: p.field, vx: p.dx - m.dx, vy: p.dy - m.dy }; });
    const after = pts.map(p => { const m = O.model(W, p); return isRm(p) ? { x: p.x, y: p.y, field: p.field, rm: 1 } : { x: p.x, y: p.y, field: p.field, vx: p.dx - m.dx, vy: p.dy - m.dy }; });
    return `<div class="p5-vh"><div><b>${LN(s.lot)} · 척 ${s.chuck} · 튄 점 제거 전후</b><small>잔차 지도 · 반복 ${W.rounds}회 · 같은 축척</small></div><div class="p5-stats">${stat(`3sig ${ax} 제거 전→후`, `${fx(la['sig3' + ax], 1)}→${fx(lb['sig3' + ax], 1)}`, 'nm')}${stat('rsd ' + ax, fx(W['rsd' + ax], 1), 'nm', 1)}${stat('제외점', W.removed, '개')}</div></div>
<div class="p5-canvas"><div class="p5-pair"><figure><figcaption>제거 전 · ${pts.length}점</figcaption>${wmap(before, { small: 1, label: '제거 전 잔차 지도' })}</figure><figure><figcaption>제거 후 · ${W.n}점</figcaption>${wmap(after, { small: 1, label: '제거 후 잔차 지도' })}</figure></div>
<div class="p5-note2"><span><b class="x">✕</b> 제외점: 피팅에서 뺀 점. 불량이나 계측 오류로 확정된 것은 아닙니다</span></div>
<h5>Lot별 3sig ${ax}와 rsd ${ax} (제거 후)</h5>${chart([{ name: '3sig (측정값 산포)', cls: 'a', v: R.lots.map(r => r['sig3' + ax]) }, { name: 'rsd (잔차 산포)', cls: 'b', v: R.lots.map(r => r['rsd' + ax]) }], C.lots.map(l => LN(l.n)), { sel: s.lot - 1, line: 8, lineLabel: '3sig 관리 기준 8 nm (가상)', label: '3sig와 rsd 추세' })}
<div class="p5-ctl2">${lotSel()}${chSel()}${seg('축', 'axis', [['X', 'X'], ['Y', 'Y']], ax)}</div></div>
<div class="p5-tabs"><details class="p5-fold"><summary>제외한 점 ${R.removed.length}개</summary><div class="v5-tw p5-scroll"><table class="v5-t"><thead><tr><th>Lot</th><th class="n">척</th><th class="n">field</th><th class="n">mark</th><th class="n">몇 번째</th></tr></thead><tbody>${R.removed.map(r => `<tr><td>${LN(r.lot)}</td><td class="n">${r.chuck}</td><td class="n">${r.field}</td><td class="n">${r.mark}</td><td class="n">${r.round}</td></tr>`).join('')}</tbody></table></div></details>
<details class="p5-fold"><summary>Lot별 표 (제거 후)</summary><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th><th class="n">3sig X</th><th class="n">3sig Y</th><th class="n">rsd X</th><th class="n">rsd Y</th>${KEYS.map(k => `<th class="n">${k}</th>`).join('')}</tr></thead><tbody>${R.lots.map(r => `<tr><td>${LN(r.lot)}</td>${['sig3X', 'sig3Y', 'rsdX', 'rsdY'].map(c => `<td class="n">${num(r[c])}</td>`).join('')}${KEYS.map(k => `<td class="n">${num(r[k], k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></div>`;
  }
  function simC(run) {
    const R = res(run), s = P().sel, k = s.k, r = row(R.lots, s.lot), nm = { K1: '병진 X', K2: '병진 Y', K3: '배율 X', K4: '배율 Y', K5: '회전·직교도', K6: '회전·직교도' }[k];
    return `<div class="p5-vh"><div><b>${k} ${nm} · Lot1~${C.nLots} 추세</b><small>결과 파일 · Lot 대표값 · 단위 ${unit(k)}</small></div><div class="p5-stats">${stat(LN(s.lot) + ' 측정 K', num(r[k], k), unit(k))}${stat('적용 보정', num(r['c' + k], k), unit(k))}${stat('rawK', num(r['raw' + k], k), unit(k), 1)}</div></div>
<div class="p5-canvas">${chart([{ name: '측정 K', cls: 'b', v: R.lots.map(x => x[k]) }, { name: '적용 보정', cls: 'c', v: R.lots.map(x => x['c' + k]) }, { name: 'rawK (보정 전 오차 추정)', cls: 'a', v: R.lots.map(x => x['raw' + k]) }], C.lots.map(l => LN(l.n)), { sel: s.lot - 1, label: k + ' 추세' })}
<div class="p5-ctl2">${sel('계수', 'k', KEYS, k, v => `${v} · ${unit(v)}`)}${lotSel()}</div></div>
<div class="p5-tabs"><details class="p5-fold"><summary>Lot별 최종 표</summary><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th>${KEYS.map(x => `<th class="n">${x}</th>`).join('')}${KEYS.map(x => `<th class="n">raw${x}</th>`).join('')}</tr></thead><tbody>${R.lots.map(x => `<tr><td>${LN(x.lot)}</td>${KEYS.map(q => `<td class="n">${num(x[q], q)}</td>`).join('')}${KEYS.map(q => `<td class="n">${num(x['raw' + q], q)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details></div>`;
  }

  // ---------- 모범 요청문과 견주기 ----------
  function effect(run) {
    const mine = res(run), base = Object.assign({}, run.cond); CONDS[run.st].forEach(c => { base[c.k] = OK[c.k]; });
    const ref = compute(base)[run.st]; let n = 0, tot = 0, ex = null;
    ['wafers', 'lots'].forEach(t => (mine[t] || []).forEach((r, i) => Object.keys(r).forEach(c => { if (c === 'lot' || c === 'chuck' || /^cK/.test(c)) return; const a = r[c], b = ref[t][i][c]; if (typeof a !== 'number') return; tot++; if (Math.abs(a - b) > (/K[3-6]$/.test(c) ? 1e-4 : 0.01)) { n++; const rel = Math.abs(a - b) / (Math.abs(b) + 0.5); if (!ex || rel > ex.rel) ex = { rel, lab: `${LN(r.lot)}${r.chuck ? ' 척 ' + r.chuck : ''}의 ${({ removed: '제외한 점 수', rounds: '반복 횟수', n: '사용한 점 수' })[c] || c.replace('sig3', '3sig ').replace('rsd', 'rsd ').replace('avr', 'avr ')}`, a, b, c }; } })));
    return { n, tot, ex };
  }
  function cmpHtml(run) {
    const st = run.st, e = effect(run), up = diffKeys(run).filter(k => !CONDS[st].some(c => c.k === k));
    const rows = CONDS[st].map(c => { const same = String(run.cond[c.k]) === String(OK[c.k]); return `<tr class="${same ? '' : 'bad'}"><td>${c.name}</td><td>${esc(c.say(run.cond[c.k]))}<small>${run.src[c.k] === 'me' ? '내가 적음' : 'AI가 정함'}</small></td><td>${esc(c.say(OK[c.k]))}</td><td>${same ? '같음' : '다름'}</td></tr>`; }).join('');
    return `<div class="p5-cmp"><div class="v5-tw"><table class="v5-t p5-wrap"><thead><tr><th>조건</th><th>이번 결과에 쓰인 것</th><th>모범 요청문</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
${e.n ? `<p class="p5-eff bad"><b>조건이 달라서 결과 표의 ${e.tot}칸 가운데 ${e.n}칸이 달라졌습니다.</b> 가장 크게 달라진 곳은 ${e.ex.lab}입니다. 이번 결과 ${/^(removed|rounds|n)$/.test(e.ex.c) ? e.ex.a : num(e.ex.a, e.ex.c)}, 모범 요청문으로 계산하면 ${/^(removed|rounds|n)$/.test(e.ex.c) ? e.ex.b : num(e.ex.b, e.ex.c)}.<br>다른 조건을 요청문에서 고쳐 다시 보내고, 새 결과 파일을 시뮬레이션에 넣어 보세요.</p>` : `<p class="p5-eff ok"><b>조건이 모두 같아, 모범 요청문으로 계산한 결과와 같습니다.</b></p>`}
${up.length ? `<p class="p5-cap">앞 단계에서 이어받은 조건 가운데 모범 요청문과 다른 것이 ${up.length}가지 있습니다. 그 조건은 앞 STEP에서 고칩니다.</p>` : ''}
<details class="p5-fold"><summary>모범 요청문 전문</summary><p class="p5-model">${esc(modelPrompt(st))}</p></details></div>`;
  }

  // ---------- 단계 화면 ----------
  const INTERP = { A: '모델 지도는 실측과 얼마나 닮았나요? 잔차에는 무엇이 남았나요?', B: '튄 점을 빼니 무엇이 달라졌나요? 3sig와 rsd가 다르게 움직이는 Lot이 있나요?', C: 'rawK가 한 번에 다른 값으로 옮겨 가는 Lot이 있나요? 어떤 K에서 그런가요?' };
  function drawStage(st) {
    const box = $('p5-' + st); if (!box) return;
    const p = P(), run = loadedOf(st), runs = runsOf(st), need = st === 'B' ? 'A' : st === 'C' ? 'B' : null, lock = need && !loadedOf(need), vals = p.slots[st], seen = !!p.cmp[st];
    const steps = [['요청문 써서 AI에 넣기', runs.length > 0], ['결과 파일을 시뮬레이션에 넣기', !!run], ['읽고 해석 남기기', !!(p.interp[st] || '').trim()], ['모범 요청문과 견주기', seen]];
    const cur = steps.findIndex(x => !x[1]);
    const todo = `<ol class="p5-todo">${steps.map((x, i) => `<li class="${x[1] ? 'done' : i === cur ? 'now' : ''}"><i>${x[1] ? '✓' : i + 1}</i>${x[0]}</li>`).join('')}</ol>`;
    if (lock) { box.innerHTML = todo + `<div class="p5-empty"><b>STEP 5-${need === 'A' ? 3 : 4}의 결과 파일이 먼저 필요합니다</b><p>${st}는 ${need}의 결과를 이어받아 계산합니다. ${need} 결과 파일을 시뮬레이션에 넣은 뒤에 오세요.</p><button type="button" data-go="${STEP[need]}">STEP 5-${need === 'A' ? 3 : 4}로 가기</button></div>`; return; }
    const line = c => { const parts = c.tpl('\u0000').split('\u0000'); return `<div class="ln"><em>${c.name}</em><span>${esc(parts[0])}<input type="text" data-slot="${c.k}" value="${esc(vals[c.k] || '')}" placeholder="${esc(c.ph)}" aria-label="${c.name}" autocomplete="off">${esc(parts[1] || '')}<small>${c.hint}</small></span></div>`; };
    const filled = CONDS[st].filter(c => String(vals[c.k] || '').trim()).length;
    const req = `<section class="p5-card"><header><i>1</i><div><b>AI에게 보낼 요청문</b><small>빈칸 ${filled}/${CONDS[st].length} 채움 · 비워 두면 AI가 스스로 정합니다</small></div></header>
<div class="p5-reqb"><div class="ln fx"><em>목적</em><span>${esc(HEAD[st])}</span></div>${CONDS[st].map(line).join('')}<div class="ln fx"><em>출력</em><span>${esc(TAIL[st])}</span></div></div>
<footer><span class="p5-files">${FILES[st].map(f => `<b>${f}</b>`).join('')}<small>함께 보낼 데이터 파일</small></span><button type="button" class="primary" data-p5="put">요청문과 파일을 AI 입력창에 넣기</button></footer>
<p class="p5-cap">무엇을 적을지 막히면 오른쪽 AI에게 물어보세요. 예: “피팅 단위는 뭐라고 적어야 해?” 입력창에 넣은 뒤에도 고칠 수 있고, 전송은 직접 합니다.</p></section>`;
    const files = runs.length ? `<div class="p5-fl"><span>받은 결과 파일</span>${runs.map(r => `<button type="button" class="p5-file${run && r.id === run.id ? ' on' : ''}" draggable="true" data-file="${r.id}" data-p5="load">${fname(r)}</button>`).join('')}</div>` : '';
    const sim = `<section class="p5-card p5-sim${run ? '' : ' empty'}" data-drop="${st}"><header><i>2</i><div><b>시뮬레이션</b><small>${run ? `${fname(run)} · AI가 만든 결과 파일` : 'AI가 돌려준 결과 파일을 넣으면 지도와 표로 그려집니다'}</small></div>${files}</header>
${p.busy === st ? '<div class="p5-drop run"><b>AI가 계산하고 있습니다</b><p>끝나면 오른쪽 답변에 결과 파일이 붙습니다.</p></div>' : run ? (st === 'A' ? simA(run) : st === 'B' ? simB(run) : simC(run)) : `<div class="p5-drop"><b>결과 파일을 여기에 끌어다 놓으세요</b><p>${runs.length ? '오른쪽 답변이나 위의 파일을 끌어다 놓거나, 파일을 누르면 들어갑니다.' : '아직 받은 결과 파일이 없습니다. 위 요청문을 AI에 보내면 답변에 결과 파일이 붙습니다.'}</p></div>`}</section>`;
    const after = run ? `<section class="p5-card"><header><i>3</i><div><b>내 해석</b><small>${INTERP[st]}</small></div></header><div class="p5-int"><textarea data-interp rows="3" maxlength="500" placeholder="지도와 표에서 직접 본 것을 적습니다. STEP 5-6의 보고 메모에 그대로 모입니다.">${esc(p.interp[st] || '')}</textarea><button type="button" data-p5="interp">해석 남기기</button></div></section>
<section class="p5-card"><header><i>4</i><div><b>모범 요청문과 견주기</b><small>내 요청과 어느 조건이 달랐고, 그래서 결과가 어떻게 달라졌는지 봅니다</small></div>${seen ? '' : '<button type="button" data-p5="cmp">견줘 보기</button>'}</header>${seen ? cmpHtml(run) : '<p class="p5-cap">결과를 먼저 직접 읽어 본 뒤에 여는 것을 권합니다.</p>'}</section>
<div class="p5-next"><button type="button" class="primary" data-go="${st === 'A' ? 's-5-4' : st === 'B' ? 's-5-5' : 's-5-6'}">${st === 'C' ? 'STEP 5-6 사수에게 보고' : `STEP 5-${st === 'A' ? 4 : 5}로`}</button><span>지금 시뮬레이션에 들어 있는 ${fname(run)}이 다음 단계로 이어집니다.</span></div>` : '';
    box.innerHTML = todo + req + sim + after;
  }

  // ---------- 5-1, 5-2, 5-6 ----------
  const BRIEF = [
    [/dx_?nm|dy_?nm/i, '**dx_nm, dy_nm**은 그 마크 위치에서 잰 어긋남입니다. 그 Lot에 걸린 보정이 이미 반영된 값이고, 단위는 nm입니다.'],
    [/chuck|척/i, '**척(chuck)**은 노광기 안에서 웨이퍼를 올려놓는 판입니다. 이 장비에는 척이 두 개 있어 Lot마다 척 1과 척 2에서 한 장씩 쟀습니다.'],
    [/field|mark|샷|마크/i, '웨이퍼 한 장에서 샷 13개를 재고, 샷마다 네 모서리의 마크 4개를 잽니다. 그래서 웨이퍼 한 장에 52점입니다.'],
    [/참조한\s*lot|이전\s*lot/i, '‘참조한 Lot’은 시스템이 그 Lot의 보정값을 정할 때 평균한 앞 Lot들입니다.']
  ];
  function drawBrief() {
    if (!$('v5-b-sit')) return;
    const out = C.lots.filter(l => !l.pass).map(l => l.n), N = C.nLots, n = C.lots.reduce((s, l) => s + l.pts.length, 0);
    $('v5-b-sit').style.gridTemplateColumns = `repeat(${C.nLots}, minmax(0, 1fr))`; $('v5-b-sit').innerHTML = C.lots.map(l => `<div class="v5-lotc ${l.pass ? 'in' : 'out'}"><b>${l.id}</b><span>${l.pass ? 'spec in' : 'spec out'}</span></div>`).join('');
    $('v5-b-story').innerHTML = `최근 ${N} Lot 가운데 <strong>${out.length}개 Lot이 관리 기준을 벗어났습니다.</strong> 원인을 찾으려면 먼저 측정값을 읽을 수 있는 숫자로 바꿔야 합니다.`;
    $('v5-b-n').textContent = `Lot ${N}개 × 웨이퍼 2장(척 1·2) × 52개 위치 = ${n.toLocaleString()}점. 위치(x, y mm)와 어긋남(dx, dy nm)입니다.`;
    $('v5-b-meas').innerHTML = `<div class="v5-tw"><table class="v5-t"><thead><tr><th>lot</th><th class="n">chuck</th><th class="n">x_mm</th><th class="n">y_mm</th><th class="n">dx_nm</th><th class="n">dy_nm</th></tr></thead><tbody>${C.lots[0].pts.slice(0, 4).map(p => `<tr><td>${LN(p.lot)}</td><td class="n">${p.chuck}</td><td class="n">${fx(p.x, 1)}</td><td class="n">${fx(p.y, 1)}</td><td class="n">${fx(p.dx, 2)}</td><td class="n">${fx(p.dy, 2)}</td></tr>`).join('')}</tbody></table></div>`;
    $('v5-b-corr').innerHTML = `<div class="v5-tw"><table class="v5-t"><thead><tr><th>lot</th><th class="n">K1 nm</th><th class="n">K2 nm</th><th class="n">K3 ppm</th></tr></thead><tbody>${C.lots.slice(0, 4).map(l => `<tr><td>${LN(l.n)}</td><td class="n">${fx(l.C.K1, 2)}</td><td class="n">${fx(l.C.K2, 2)}</td><td class="n">${fx(l.C.K3, 4)}</td></tr>`).join('')}</tbody></table></div>`;
    const e = $('p5-env'); if (e) e.innerHTML = '<div class="p5-mock"><b>이 프로토타입의 AI 계산은 모의입니다</b><p>실제 서비스에서는 AI가 요청을 받아 코드를 쓰고 실행합니다. 여기서는 요청문에서 계산 조건을 규칙으로 읽고, 그 조건대로 실제로 계산해 결과 파일을 만듭니다. 적지 않은 조건은 실증에서 실제 AI가 골랐던 방식으로 채웁니다.</p></div>';
  }
  const REP = [['sum', '한 줄 요약', '사수가 첫 줄만 읽어도 알 수 있게', 2], ['fact', '1. 확인한 사실', '수치와 지도에서 직접 본 것', 3], ['guess', '2. 의심되는 지점', '아직 확정할 수 없는 추측', 2], ['next', '3. 다음에 확인할 자료', '이벤트 기록, 웨이퍼 이미지 등 PART 6에서 볼 것', 2]];
  function drawSum() {
    const e = $('p5-sum'); if (!e) return; const p = P(), rp = p.report, sent = !!rp.t, ready = STS.every(s => loadedOf(s));
    const mine = STS.map(st => { const r = loadedOf(st), d = r ? ownDiff(r).length : 0; return `<div class="p5-sc"><small>${NAME[st]}</small>${r ? `<b>${fname(r)}</b>${d ? `<span class="warn">모범 요청문과 다른 조건 ${d}가지</span>` : ''}<p>${esc(p.interp[st] || '') || '<em>남긴 해석이 없습니다.</em>'}</p>` : '<p><em>아직 결과 파일을 넣지 않았습니다.</em></p>'}<button type="button" data-go="${STEP[st]}">${st} 화면으로</button></div>`; }).join('');
    const prev = `[Overlay 분석 보고 · ${C.code}]\n요약: ${rp.sum || '—'}\n1. 확인한 사실\n${rp.fact || '—'}\n2. 의심되는 지점\n${rp.guess || '—'}\n3. 다음에 확인할 자료\n${rp.next || '—'}`;
    e.innerHTML = `<h4 class="p5-h">내가 남긴 해석</h4><div class="p5-sums">${mine}</div>
<div class="mentor"><small>사수가 기다리는 것</small><span>무엇이 언제 바뀌었는지, 그리고 아직 모르는 게 뭔지만 짧게 정리해 줘요. 원인은 그다음에 같이 봅시다.</span></div>
<div class="p5-rep"><div class="p5-repf">${REP.map(([k, a, b, rows]) => `<label><b>${a}</b><small>${b}</small><textarea data-rep="${k}" rows="${rows}" maxlength="600">${esc(rp[k] || '')}</textarea></label>`).join('')}</div><div class="p5-repv"><small>사수에게 보일 모습</small><pre id="p5-prev">${esc(prev)}</pre></div></div>
<div class="p5-next"><button type="button" class="primary" data-p5="report"${ready ? '' : ' disabled'}>${sent ? '보고 메모 다시 저장' : '보고 메모 저장'}</button><span id="p5-rep-st">${ready ? (sent ? '저장했습니다. PART 6이 열려 있습니다.' : '저장하면 PART 6이 열립니다. 확인한 사실과 추측을 나눠 쓰세요.') : 'A, B, C 결과 파일을 모두 시뮬레이션에 넣은 뒤에 저장할 수 있습니다.' + (p.legacy ? ' 이전 버전에서 확정한 기록이 있어 PART 6은 열려 있습니다.' : '')}</span>${sent ? '<button type="button" data-go="s-6-1">PART 6으로 가기</button>' : ''}</div>
<p class="p5-cap">원인 판단과 참조 설정은 여기서 하지 않습니다. PART 6에서 이벤트 기록, 웨이퍼 이미지와 함께 판단합니다.${sent && p.adopted && p.adopted.diff ? ' PART 6의 자료는 모범 요청문의 조건으로 계산한 값으로 그립니다.' : ''}</p>`;
  }
  function draw() { P(); STS.forEach(drawStage); drawSum(); }

  // ---------- 조작 ----------
  function load(id, st) {
    const r = byId(id), p = P(); if (!r) return;
    if (st && r.st !== st) { toast(`이 파일은 ${r.st} 결과입니다. STEP 5-${{ A: 3, B: 4, C: 5 }[r.st]}의 시뮬레이션에 넣으세요.`); return; }
    const up = r.st === 'B' ? 'A' : r.st === 'C' ? 'B' : null;
    if (up && r.base[up] !== p.loaded[up]) { toast(`이 파일은 지금과 다른 ${up} 결과로 만든 것입니다. ${r.st}를 다시 요청하세요.`); return; }
    p.loaded[r.st] = id; r.loaded = Date.now(); delete p.cmp[r.st];
    if (r.st === 'A') { delete p.loaded.B; delete p.loaded.C; } if (r.st === 'B') delete p.loaded.C;
    V.log('p5_load', { run: id, file: fname(r), stage: r.st }); V.save(); draw();
  }
  function onClick(e) {
    const go = e.target.closest('[data-go]'); if (go) { V3.go(go.dataset.go); return; }
    const b = e.target.closest('[data-p5]'); if (!b || b.tagName === 'SELECT') return;
    const box = b.closest('.p5-stage'), st = box && box.dataset.st, p = P(), a = b.dataset.p5;
    if (a === 'put') {
      const inp = $('v3-ag-input'); if (inp && inp.value.trim() && !/^(측정값|A의 코드|보정 이력)/.test(inp.value.trim())) { toast('입력창에 쓰던 글이 있어 넣지 않았습니다. 지우거나 보낸 뒤 다시 누르세요.'); return; }
      const t = compose(st, p.slots[st]); if (window.V3AG) { V3AG.draft(t); FILES[st].forEach(f => V3AG.addRef(f)); }
      V.log('p5_put', { stage: st, filled: CONDS[st].filter(c => String(p.slots[st][c.k] || '').trim()).map(c => c.k), text: t }); toast('입력창에 넣었습니다. 읽어 보고 직접 보내세요.'); return;
    }
    if (a === 'load') { load(b.dataset.file, st); return; }
    if (a === 'seg') { p.sel[b.dataset.k] = b.dataset.v; V.log('p5_view', { stage: st, [b.dataset.k]: b.dataset.v }); }
    else if (a === 'lot') { p.sel.lot = +b.dataset.v; }
    else if (a === 'cmp') { p.cmp[st] = Date.now(); const r = loadedOf(st); r.cmp = p.cmp[st]; V.log('p5_compare', { run: r.id, differ: ownDiff(r).map(c => c.k) }); }
    else if (a === 'interp') { const t = box.querySelector('[data-interp]').value.trim(); p.interp[st] = t; V.log('p5_interp', { stage: st, run: p.loaded[st], text: t }); toast(t ? '해석을 남겼습니다.' : '해석을 비웠습니다.'); }
    else if (a === 'report') {
      const rp = p.report; e.currentTarget.querySelectorAll('[data-rep]').forEach(x => { rp[x.dataset.rep] = x.value.trim(); });
      const miss = REP.filter(([k]) => !rp[k]), ti = !miss.length && V.textIssue(rp.fact, 10);
      if (miss.length || ti) { $('p5-rep-st').textContent = miss.length ? `${miss.map(x => x[1].replace(/^\d\. /, '')).join(', ')} 칸이 비어 있습니다.` : '확인한 사실: ' + ti; $('p5-rep-st').className = 'bad'; return; }
      rp.t = Date.now(); p.legacy = false; const d = STS.reduce((n, s) => n + diffKeys(loadedOf(s)).length, 0);
      p.adopted = { ok: true, ver: STS.map(s => fname(loadedOf(s))).join(' · '), t: rp.t, diff: diffKeys(loadedOf('C')).length }; p.memo = rp.sum;
      V.log('p5_report', { files: STS.map(s => p.loaded[s]), differ: d, sum: rp.sum, fact: rp.fact, guess: rp.guess, next: rp.next });
      if (window.V3) V3.refresh(); V.emit('gate'); toast('보고 메모를 저장했습니다. PART 6이 열렸습니다.');
    } else return;
    V.save(); draw();
  }
  function onChange(e) {
    const t = e.target, p = P();
    if (t.matches('select[data-p5=sel]')) { const k = t.dataset.k; p.sel[k] = k === 'k' ? t.value : +t.value; V.log('p5_view', { [k]: t.value }); V.save(); draw(); }
  }
  function onInput(e) {
    const t = e.target, p = P(), box = t.closest('.p5-stage');
    if (t.matches('[data-slot]')) { p.slots[box.dataset.st][t.dataset.slot] = t.value; V.save(); const st = box.dataset.st, s = box.querySelector('.p5-card header small'); if (s) s.textContent = `빈칸 ${CONDS[st].filter(c => String(p.slots[st][c.k] || '').trim()).length}/${CONDS[st].length} 채움 · 비워 두면 AI가 스스로 정합니다`; }
    else if (t.matches('[data-rep]')) { p.report[t.dataset.rep] = t.value; V.save(); const rp = p.report, pv = $('p5-prev'); if (pv) pv.textContent = `[Overlay 분석 보고 · ${C.code}]\n요약: ${rp.sum || '—'}\n1. 확인한 사실\n${rp.fact || '—'}\n2. 의심되는 지점\n${rp.guess || '—'}\n3. 다음에 확인할 자료\n${rp.next || '—'}`; }
  }

  // ---------- 오른쪽 AI (모의) ----------
  const wait = ms => new Promise(r => setTimeout(r, window.V5FAST ? 0 : ms));
  function fileCard(run) {
    const d = document.createElement('div'); d.className = 'p5-chatfile'; d.draggable = true; d.dataset.file = run.id;
    d.innerHTML = `<i></i><div><b>${fname(run)}</b><small>${NAME[run.st]} 결과 · 가운데 시뮬레이션에 끌어다 놓으세요</small></div><button type="button">시뮬레이션에 넣기</button>`;
    d.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', 'p5file:' + run.id); ev.dataTransfer.effectAllowed = 'copy'; });
    d.querySelector('button').addEventListener('click', () => { V3.go(STEP[run.st]); load(run.id); });
    return d;
  }
  V.aiExtras = V.aiExtras || {}; V.aiExtras.p5file = s => { const r = byId(s.id); return r ? fileCard(r) : null; };
  function exec(st, t) {
    const p = P(), pr = parse(st, t), up = st === 'B' ? loadedOf('A') : st === 'C' ? loadedOf('B') : null;
    const cond = Object.assign({}, up ? up.cond : {}, pr.cond); p.busy = st; draw();
    return wait(1800).then(() => {
      const n = runsOf(st).length + 1, run = { id: st + n, st, n, t: Date.now(), text: t, cond, src: pr.src, base: st === 'B' ? { A: up.id } : st === 'C' ? { B: up.id, A: up.base.A } : {}, loaded: null };
      run.mis = ownDiff(run).length; p.runs.push(run); p.busy = null;
      V.log('p5_run', { run: run.id, file: fname(run), stage: st, read: CONDS[st].filter(c => pr.src[c.k] === 'me').map(c => c.k), decided: CONDS[st].filter(c => pr.src[c.k] === 'ai').map(c => c.k), differ: ownDiff(run).map(c => c.k), prompt: t.slice(0, 1500) });
      V.save(); draw();
      const me = CONDS[st].filter(c => pr.src[c.k] === 'me'), ai = CONDS[st].filter(c => pr.src[c.k] === 'ai');
      let say = `${NAME[st]} 계산을 실행했습니다.`;
      if (me.length) say += `\n요청문에서 읽은 조건 ${me.length}가지\n${me.map(c => `- ${c.name}: ${c.say(cond[c.k])}`).join('\n')}`;
      if (ai.length) say += `\n요청문에 없어 제가 정한 조건 ${ai.length}가지\n${ai.map(c => `- ${c.name}: ${c.say(cond[c.k])}`).join('\n')}\n정한 것이 의도와 다르면 요청문에 적어 다시 보내 주세요.`;
      say += `\n결과 파일 **${fname(run)}**을 만들었습니다. 가운데 시뮬레이션에 끌어다 놓으세요.`;
      return { say, node: fileCard(run), store: { type: 'p5file', id: run.id }, kind: 'exec' };
    });
  }
  function handler(t, refs) {
    const p = P(), st = { 's-5-3': 'A', 's-5-4': 'B', 's-5-5': 'C' }[V.cur()], hasFile = (refs || []).some(r => /\.json$/.test(r));
    const isReq = /(해\s*줘|해줘|구해|피팅해|계산해|만들어|돌려)/.test(t) && !(/\?\s*$/.test(t) && t.length < 50);
    if (p.busy) return { say: '앞의 계산을 실행하는 중입니다. 끝난 뒤에 다시 보내 주세요.', kind: 'busy' };
    if (st && !isReq) {   // 요청문에 무엇을 적을지 묻는 질문
      const all = CONDS[st].concat(...STS.filter(s => s !== st).map(s => CONDS[s]));
      const Q = { perWafer: /피팅\s*단위|척.{0,6}(따로|합쳐)|웨이퍼마다|단위/, k5: /모델식|K5|부호/, all: /사용할\s*점|쓸\s*점|튄\s*점.{0,10}(빼|넣|포함)|모든\s*점/, nm1: /3\s*sig|표준편차|n\s*[-−]\s*1/i, basis: /잔차.{0,8}측정값|측정값.{0,8}잔차|튄\s*점.{0,8}(판단|기준이|어떻게)|무엇으로\s*판단/, cut: /기준값|몇\s*nm|15/, iter: /반복|몇\s*번|한\s*번/, rsd: /rsd/i, lotAvg: /lot\s*(의\s*)?K|평균/i, useB: /쓸\s*K|어떤\s*K|어느\s*K|정제.{0,6}K|원본.{0,6}K/, plus: /더하|더해|빼|보정값.{0,8}(처리|어떻게)/ };
      const hit = all.find(c => Q[c.k].test(t));
      if (hit && /(뭐|무엇|뭘|어떻게|왜|적어|써|쓰|맞|인가|일까|\?)/.test(t)) return { say: `**${hit.name}** 칸입니다.\n${hit.help}`, kind: 'method' };
      if (/(뭐라고|무엇을|뭘|어떻게).{0,10}(적|써|쓰|채)|빈칸|요청문.{0,10}(어떻게|도와|모르)/.test(t)) return { say: `이 요청문에서 정할 조건은 ${CONDS[st].length}가지입니다.\n${CONDS[st].map(c => `- **${c.name}**: ${c.hint}`).join('\n')}\n하나씩 물어보면 무엇을 따져야 하는지 설명해 드립니다. 예: “${CONDS[st][0].name}는 뭐라고 적어야 해?” 조건마다의 이유는 STEP 4-6에도 정리되어 있습니다.`, kind: 'method' };
      const r = loadedOf(st) || runsOf(st).slice(-1)[0];
      if (r && /(어떻게\s*(계산|처리|구|했)|정한\s*것|가정|방식)/.test(t)) return { say: `${fname(r)}은 이 조건으로 계산했습니다.\n${CONDS[st].map(c => `- ${c.name}: ${c.say(r.cond[c.k])} (${r.src[c.k] === 'me' ? '요청문에서 읽음' : '제가 정함'})`).join('\n')}`, kind: 'method' };
      return null;
    }
    if (!st || !isReq) return null;
    if (!hasFile) return { say: '데이터 파일이 붙어 있지 않습니다. 가운데 화면의 ‘요청문과 파일을 AI 입력창에 넣기’를 누르면 요청문과 데이터 파일이 함께 들어옵니다.', kind: 'nofile' };
    if (st === 'B' && !loadedOf('A')) return { say: 'B는 A의 결과를 이어받아 계산합니다. STEP 5-3에서 A 결과 파일을 시뮬레이션에 넣은 뒤에 요청해 주세요.', kind: 'order' };
    if (st === 'C' && !loadedOf('B')) return { say: 'C는 B에서 구한 K를 씁니다. STEP 5-4에서 B 결과 파일을 시뮬레이션에 넣은 뒤에 요청해 주세요.', kind: 'order' };
    return exec(st, t);
  }

  function init() {
    if (!$('p5-A')) return;
    P(); P().busy = null; drawBrief(); draw();
    document.querySelectorAll('.p5-stage, #p5-sum').forEach(el => {
      el.addEventListener('click', onClick); el.addEventListener('change', onChange); el.addEventListener('input', onInput);
      el.addEventListener('dragstart', e => { const f = e.target.closest && e.target.closest('[data-file]'); if (f) { e.dataTransfer.setData('text/plain', 'p5file:' + f.dataset.file); e.dataTransfer.effectAllowed = 'copy'; } });
      el.addEventListener('dragover', e => { const z = e.target.closest('[data-drop]'); if (z) { e.preventDefault(); z.classList.add('over'); } });
      el.addEventListener('dragleave', e => { const z = e.target.closest('[data-drop]'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
      el.addEventListener('drop', e => { const z = e.target.closest('[data-drop]'); if (!z) return; e.preventDefault(); z.classList.remove('over'); const m = /^p5file:(\w+)$/.exec(e.dataTransfer.getData('text/plain') || ''); if (m) load(m[1], z.dataset.drop); else toast('AI가 만든 결과 파일만 넣을 수 있습니다.'); });
    });
    const app = document.querySelector('.v3-app'), h = document.querySelector('#v3-agent .v3-ag-h');
    if (app && h && !$('p5-agw')) {
      const b = document.createElement('button'); b.type = 'button'; b.id = 'p5-agw';
      const set = w => { app.classList.toggle('ag-wide', w); b.textContent = w ? '좁게' : '넓게'; b.setAttribute('aria-pressed', w); try { localStorage.setItem('ovl5-agw', w ? '1' : ''); } catch (e) { } };
      b.addEventListener('click', () => set(!app.classList.contains('ag-wide')));
      h.insertBefore(b, h.lastElementChild); let w = false; try { w = !!localStorage.getItem('ovl5-agw'); } catch (e) { } set(w);
    }
    V.ai.handlers['calc:pre'] = handler;
    V.ai.handlers.brief = t => { if (/(보정\s*이력)/.test(t) && V.ai.VERB.test(t)) return { say: '보정 이력입니다. 시스템이 Lot마다 넣은 보정값과 그때 참조한 Lot입니다.', cards: [{ kind: 'corr' }], noPin: true, kind: 'data' }; const f = BRIEF.find(([re]) => re.test(t)); return f ? { say: f[1], kind: 'concept' } : null; };
  }
  V.p5 = { init, draw, handler, NAME, STS, load, runsOf, loadedOf, adoptedOf: loadedOf, diffKeys, ownDiff, fname, compute, parse, compose, modelPrompt, CONDS };
})();
