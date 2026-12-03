/* 오른쪽 AI 패널의 두뇌. 세 가지 일을 한다.
   1) 학습 도우미: 개념을 묻는 말에 답한다.   2) 분석 AI: 말로 요청한 자료를 계산 도구로 뽑아 준다.   3) 지킬 선: 판단은 대신하지 않는다.
   이 프로토타입은 준비된 응답 엔진이 문장을 해석한다. 실제 플랫폼에서는 LLM이 같은 도구(spec)를 호출하도록 plan()만 바꾸면 된다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, KEYS = V.KEYS, fx = V.fx, LN = V.LN, TN = V.TN;
  const partOf = id => { const s = document.getElementById(id); return s && s.dataset.part !== undefined ? +s.dataset.part : -1; };
  const modeOf = id => { const p = partOf(id); return p < 5 ? 'tutor' : p === 5 ? (id === 's-5-1' ? 'brief' : 'calc') : p === 6 ? 'data' : p === 7 ? 'exp' : 'pt'; };
  const has = (t, re) => re.test(t);
  const uniq = a => [...new Set(a)];

  // ---------- 문장 해석 공통 ----------
  const VIEW = /(추이|추세|트렌드|그래프|차트|표로|표\s|표$|테이블|지도|화살표|맵|이미지|사진|비교|변화량|이력|기록|목록)/;
  const VERB = /(보여|뽑아|그려|띄워|가져와|가져다|출력|줘봐|주세요|줘$|줘\.|볼래|보자|보고\s*싶|확인하고\s*싶|찾아봐)/;
  const ASKY = /(뭐야|뭐지|뭔가요|뭔지|무엇|무슨\s*뜻|뜻이|의미|개념|정의|왜\s|왜$|이유|차이|다른\s*점|어떻게\s*(구분|다르|달라)|설명해|알려\s*줘|알려줘|인가요|일까|되나요|\?$)/;
  function lotsIn(t) {
    const out = [];
    t.replace(/lot\s*(\d{1,2})\s*(?:[~\-–]|부터|에서)\s*(?:lot\s*)?(\d{1,2})/gi, (m, a, b) => { for (let n = +a; n <= +b; n++) out.push(n); return ''; })
      .replace(/lot\s*(\d{1,2})((?:\s*[,와과랑및]\s*(?:lot\s*)?\d{1,2})*)/gi, (m, a, rest) => { out.push(+a); (rest.match(/\d{1,2}/g) || []).forEach(x => out.push(+x)); return ''; });
    return uniq(out).filter(n => n >= 1 && n <= C.nLots).sort((a, b) => a - b);
  }
  function lotGroups(t) {   // 비교용: "Lot1~2와 Lot3~5"
    const g = []; const re = /lot\s*(\d{1,2})(?:\s*(?:[~\-–]|부터|에서)\s*(?:lot\s*)?(\d{1,2}))?/gi; let m;
    while ((m = re.exec(t))) { const a = +m[1], b = m[2] ? +m[2] : a, r = []; for (let n = a; n <= b; n++) if (n >= 1 && n <= C.nLots) r.push(n); if (r.length) g.push(r); }
    return g;
  }
  const chuckIn = t => (/(척|chuck|c)\s*1(?!\d)/i.test(t) && !/(척|chuck|c)\s*2(?!\d)/i.test(t) ? 1 : /(척|chuck|c)\s*2(?!\d)/i.test(t) && !/(척|chuck|c)\s*1(?!\d)/i.test(t) ? 2 : 0);
  function ksIn(t) {
    if (/k\s*1\s*[~\-–]\s*k?\s*6|모든\s*k|k\s*(전부|전체|모두|값|para|파라)|6\s*para|성분\s*(전부|전체|모두|별)/i.test(t)) return KEYS.slice();
    let ks = (t.match(/k\s*([1-6])(?!\d)/gi) || []).map(x => 'K' + x.replace(/\D/g, ''));
    const rg = /k\s*([1-6])\s*[~\-–]\s*k?\s*([1-6])/i.exec(t); if (rg) for (let i = +rg[1]; i <= +rg[2]; i++) ks.push('K' + i);
    if (/병진/.test(t)) ks.push('K1', 'K2'); if (/배율/.test(t)) ks.push('K3', 'K4'); if (/회전|직교/.test(t)) ks.push('K5', 'K6');
    return uniq(ks).sort();
  }
  const axes = t => { const x = /(^|[^a-z])x(\s|축|방향|,|$|\/)/i.test(t), y = /(^|[^a-z])y(\s|축|방향|,|$|\/)/i.test(t); return x && !y ? ['X'] : y && !x ? ['Y'] : ['X', 'Y']; };

  // ---------- 자료 요청 해석 (PART 6) ----------
  function parseData(t) {
    const cards = [], ch = chuckIn(t), ks = ksIn(t); let L = lotsIn(t);
    { const nx = /lot\s*(\d{1,2})\s*(?:의\s*)?(?:다음|뒤)\s*lot/i.exec(t); if (nx && +nx[1] + 1 <= C.nLots) L = [+nx[1] + 1]; }
    const byChuck = /(척별|척\s*마다|웨이퍼\s*(별|마다)|장\s*마다|c1\s*.{0,3}c2|두\s*척)/i.test(t) || ch > 0, byLot = /lot\s*(별|마다|단위)/i.test(t);
    const wantTable = /(표로|표\s|표$|테이블|숫자로|값으로|수치)/.test(t), wantRaw = /(보정\s*전|raw)/i.test(t), wantCorr = /보정\s*값/.test(t) && !wantRaw;
    if (/이벤트|작업\s*(기록|이력|내역)|정비\s*(기록|이력)|무슨\s*일|설비\s*(기록|이력)/.test(t)) cards.push({ kind: 'events' });
    if (/(이미지|사진|img|얼룩|무늬|외관)/i.test(t)) cards.push({ kind: 'img', chuck: ch, lots: L });
    if (/(지도|화살표|맵|map)/i.test(t)) {
      const view = /잔차|resid|6para로\s*뺀/i.test(t) ? 'resid' : 'meas';
      if (!L.length) return { ask: '어느 Lot의 지도를 볼지 알려 주세요. 예: “Lot2 척 1 잔차 지도”' };
      L.slice(0, 2).forEach(n => (ch ? [ch] : /2\s*장|전체|두\s*장/.test(t) ? [0] : [1, 2]).forEach(w => cards.push({ kind: 'map', lot: n, chuck: w, view })));
      return { cards: cards.slice(0, 4) };
    }
    if (/(변화량|직전\s*(lot)?\s*(대비|보다)|얼마나\s*(바뀌|변했|달라)|델타|Δ)/i.test(t)) cards.push({ kind: 'delta', lots: [] });
    if (/(두\s*척|척\s*1.{0,6}척\s*2|c1.{0,4}c2|척\s*간|척\s*사이|두\s*장|웨이퍼\s*두\s*장).{0,14}(차이|비교|다른|따로)/i.test(t) && lotGroups(t).length < 2) {
      if (L.length) return { cards: [{ kind: 'table', metrics: ['avrX', 'avrY', 'sigX', 'sigY', 'rsdX', 'rsdY'], by: 'chuck', lots: L }] };
      if (ks.length) return { cards: [{ kind: 'trend', metrics: ks.map(k => 'raw' + k).slice(0, 6), by: 'chuck', lots: [] }] };
      return { ask: '어떤 값의 척별 차이를 볼지 알려 주세요. 예: “보정 전 오차 K2 척별 추세”, “척별 rsd 추세”, “Lot5 척 1과 척 2 비교”' };
    }
    if (/(비교|전후|이전과\s*이후|vs)/i.test(t)) {
      let g = lotGroups(t);
      if (g.length === 1 && g[0].length === 1 && /전후|이전과\s*이후|앞뒤/.test(t)) { const n = g[0][0]; g = [[n - 3, n - 2, n - 1].filter(x => x >= 1), [n, n + 1, n + 2].filter(x => x <= C.nLots)]; }
      if (g.length >= 2 && g[0].length && g[1].length) {
        const wantMeas = /측정\s*k/i.test(t) && !wantRaw;
        let ms = ks.length ? ks.map(k => (wantRaw ? 'raw' : wantCorr ? 'corr' : '') + k) : wantMeas ? KEYS.slice() : [];
        if (/avr|평균값/i.test(t)) axes(t).forEach(a => ms.push('avr' + a)); if (/3\s*sig|시그마|퍼짐/i.test(t)) axes(t).forEach(a => ms.push('sig' + a)); if (/rsd/i.test(t)) axes(t).forEach(a => ms.push('rsd' + a));
        if (!ms.length) ms = KEYS.map(k => (wantRaw || !wantCorr ? 'raw' : 'corr') + k);
        cards.push({ kind: 'compare', a: g[0], b: g[1], metrics: ms });
        return { cards };
      }
      if (!cards.length && !ks.length) return { ask: '비교할 두 구간을 알려 주세요. 예: “Lot1~2와 Lot3~5의 보정 전 오차 K 평균 비교”' };
    }
    if (/보정\s*이력|참조한\s*lot|참조\s*lot|어떤\s*lot을\s*참조/i.test(t)) cards.push({ kind: 'corr' });
    // 값 추세나 표
    let ms = [];
    if (ks.length) ms = ms.concat(ks.map(k => (wantRaw ? 'raw' : wantCorr ? 'corr' : '') + k));
    else if (wantRaw) ms = ms.concat(KEYS.map(k => 'raw' + k));
    else if (wantCorr && !cards.some(c => c.kind === 'corr')) ms = ms.concat(KEYS.map(k => 'corr' + k));
    else if (/측정\s*k/i.test(t)) ms = ms.concat(KEYS.slice());
    if (/avr|평균값|밀림|평균이|평균\s*(추세|추이|그래프|트렌드)|전체\s*평균/i.test(t) && !/평균\s*비교/.test(t)) axes(t).forEach(a => ms.push('avr' + a));
    if (/3\s*sig|3시그|시그마|sigma|퍼짐/i.test(t)) axes(t).forEach(a => ms.push('sig' + a));
    if (/rsd|잔차\s*(퍼짐|크기|값|추이|추세)/i.test(t)) axes(t).forEach(a => ms.push('rsd' + a));
    if (/튄\s*점|뺀\s*점|outlier/i.test(t)) ms.push('removed');
    ms = uniq(ms);
    if (ms.length) {
      const stat = ms.every(m => /^(avr|sig|rsd|removed)/.test(m));
      const by = byLot ? 'lot' : byChuck || stat ? 'chuck' : 'lot';
      if (wantTable || L.length === 1) cards.push({ kind: 'table', metrics: ms, by, lots: L });
      else cards.push({ kind: 'trend', metrics: ms.slice(0, 6), by, lots: L.length > 1 ? L : [] });
    }
    if (!cards.length && /(spec|스펙|관리\s*기준|판정|합격|불합격|in\/out|넘은|벗어난)/i.test(t)) cards.push({ kind: 'spec' });
    if (!cards.length && /(측정값|측정\s*결과|전체\s*(현황|요약)|요약)/.test(t)) cards.push({ kind: 'table', metrics: ['avrX', 'avrY', 'sigX', 'sigY'], by: 'chuck', lots: L });
    if (!cards.length && L.length && !CONCEPTQ.test(t)) cards.push({ kind: 'table', metrics: ['avrX', 'avrY', 'sigX', 'sigY', 'rsdX', 'rsdY'], by: 'chuck', lots: L });
    return cards.length ? { cards: cards.slice(0, 4) } : null;
  }
  // 답(판단)을 대신 묻는 말
  const JUDGE = [/(어디|어느|언제|몇\s*번|무슨|어떤).{0,10}(변곡|이상\s*자재|불량\s*자재|원인|범인)/i,
    /(원인|때문|변곡점?|이상\s*자재)\s*(이지|이죠|지\?|죠\?|맞지|맞죠|인가요|일까|인\s*거지|아니야\?|아닌가)/, /(어떤|어디|어느|뭘|무엇을).{0,10}(초기화|제외해|빼야|끊어야)/, /(초기화|제외|빼|끊).{0,6}(해야\s*(해|돼|하나|할까)|하면\s*돼)/,
    /(변곡|변화|바뀐|이상|불량|문제|원인|범인).{0,14}(어디|어느|언제|몇\s*번|무슨\s*lot|어떤\s*lot|누구|뭐가|무엇이|찾아\s*줘|알려\s*줘|골라|짚어)/i,
    /(어디|어느|어떤|무슨|몇\s*번)\s*(lot|이벤트|웨이퍼|구간|자재|작업).{0,16}(변곡|끊|초기화|빼|제외|원인|이상|불량|문제|영향)/i,
    /(정답|답)\s*(이|을|좀)?\s*(뭐|알려|말해|보여|가르쳐)/, /(판정|참조\s*설정|결론).{0,8}(해\s*줘|내려\s*줘|대신|추천|정해\s*줘|어떻게\s*해야)/,
    /(끊어야|빼야|제외해야|초기화해야).{0,10}(어디|어느|뭐|무엇|하나|할까|돼|되나|맞아)/, /(맞아|맞나요|맞습니까|맞지|틀렸|정답이야)\s*\??$/];
  const isJudge = t => JUDGE.some(re => re.test(t)) && !/(뭐야|뭔가요|무슨\s*뜻|뜻이|개념|정의)/.test(t.replace(/(원인|문제)이?\s*뭐야/, ''));

  // ---------- 준비된 개념 답변 (v4 본문에서 가져온 내용) ----------
  const FAQ = [
    [/(보정\s*전|raw).{0,20}(왜|이유|봐야|써야)|측정값.{0,12}(속|안\s*되|부족|만\s*보면)|왜.{0,12}(보정\s*전|raw)/i, '측정값은 보정이 걸린 뒤의 값입니다. 장비나 자재가 그대로여도 보정값이 틀어지면 측정값이 흔들립니다. 그래서 변화가 시작된 지점은 측정값이 아니라 **보정 전 오차(rawK = 측정 K + 그 Lot에 걸린 보정값)** 에서 찾습니다. 어느 Lot부터 어떤 K가 한 번에 다른 값으로 옮겨 가 그 뒤로 이어지는지를 보면 됩니다. (STEP 4-4)'],
    [/(변곡|이상\s*자재|불량\s*자재).{0,24}(구분|차이|다른|어떻게\s*알|가려)/, '**변곡점**은 두 척 웨이퍼가 같이 바뀌고, 바뀐 상태가 뒤 Lot까지 이어집니다. **이상 자재**는 한 Lot의 한 척 웨이퍼만 튀었다가 다음 Lot에서 돌아옵니다. 그래서 척을 나눠 보는 것, 그리고 한 Lot만 보지 않고 앞뒤 Lot을 이어서 보는 것이 구분의 핵심입니다. (STEP 4-5)'],
    [/(참조).{0,10}(초기화|끊).{0,20}(제외|빼)|초기화.{0,12}(제외|빼).{0,12}(차이|다른)/, '**참조 초기화**는 그 Lot부터를 새 기준으로 삼고 그 이전 Lot은 더 이상 참조하지 않는 것입니다. 장비 상태가 바뀐 변곡점에 씁니다. **참조 제외**는 그 Lot 하나만 건너뛰고 앞선 Lot으로 참조 개수를 채우는 것입니다. 그 자재만 이상한 경우에 씁니다. (STEP 4-5)'],
    [/(검사\s*)?합격.{0,16}(의미|뜻|무슨|이면|인데|니까)/, '이벤트 기록 끝의 ‘검사 합격’은 그 작업 자체의 기준을 통과했다는 뜻입니다. Overlay가 그대로라는 뜻은 아닙니다. 합격 기록만 보고 원인 후보에서 빼지 말고, 그 구간 다음 Lot부터 보정 전 오차가 바뀌었는지를 데이터로 확인해야 합니다.'],
    [/(관리\s*기준|spec|스펙).{0,12}(뭐|얼마|몇|기준|알려)/i, '이 실습의 관리 기준은 웨이퍼마다 X, Y 각각 **3sig 8 nm 이하, |avr| 3 nm 이하**입니다. Lot 안의 두 장 가운데 한 장이라도 넘으면 그 Lot은 spec out입니다. 실습용으로 정한 가상 기준입니다.'],
    [/(t\d|구간).{0,10}(뭐|무슨|의미|뜻|어디)/i, '구간 T1~T9는 Lot과 Lot 사이입니다. T1은 Lot1과 Lot2 사이, T9는 Lot9와 Lot10 사이입니다. 어떤 구간에 작업이 있었다면, 영향이 있을 경우 그 바로 다음 Lot부터 나타납니다.'],
    [/3\s*sig.{0,12}rsd|rsd.{0,12}3\s*sig/i, '**3sig**는 측정값 전체의 퍼짐이고, **rsd**는 6para로 설명하고 남은 잔차의 퍼짐입니다. 3sig가 큰데 rsd가 작으면 보정으로 줄일 수 있는 성분이 크다는 뜻이고, 둘 다 크면 6para로 설명되지 않는 것이 그 웨이퍼에 있다는 뜻입니다. (STEP 3-4)'],
    [/(막을\s*수\s*없|못\s*막|어떤\s*설정으로도|왜.{0,16}(여전히|아직|계속).{0,8}spec\s*out)/i, '피드백 보정은 그 Lot을 측정한 뒤에야 이상을 알 수 있습니다. 그래서 장비 변화가 처음 나타난 Lot과 이상 웨이퍼가 들어 있는 Lot은 어떤 참조 설정으로도 spec out입니다. 참조 설정이 바꿀 수 있는 것은 그 뒤 Lot들입니다. (STEP 4-5)'],
    [/과적합|overfit/i, '과적합은 학습 데이터만 외운 상태입니다. 기출문제의 답만 외우면 기출에서는 만점이어도 새 문제에서는 틀리는 것과 같습니다. 설정값이 많고 데이터가 적을수록 잘 생깁니다. 그래서 학습에 쓰지 않은 검증 데이터로 한 번 더 확인합니다. (STEP 7-3)'],
    [/베이지안/, '설정값 조합을 하나씩 모두 시험하는 대신, 앞서 시험한 결과를 보고 좋아 보이는 곳과 아직 시험하지 않은 곳을 골라 다음 값을 정하는 방법입니다. 적은 시험 횟수로 좋은 값을 찾을 수 있어 공정 조건을 찾는 일에도 씁니다. 탐색 방법보다 점수를 정확히 계산하는 것이 더 중요합니다. (STEP 7-4)'],
    [/(점수|남은\s*오차).{0,12}(어떻게|정의|뭐|계산|기준)/, '점수는 다음 Lot에 보정값을 걸고 나서도 남는 선형 오차를 웨이퍼 가장자리(135 mm)의 어긋남(nm)으로 바꿔, 각 구간 Lot4부터 모든 웨이퍼에 대해 평균한 값입니다. 낮을수록 좋습니다. (STEP 7-3)'],
    [/k5.{0,12}(부호|반대|왜)|부호.{0,8}k5/i, '교과서식 표기는 dx의 회전 항을 −R·y로 쓰고, 이 실습의 K 표기는 +K5·y로 씁니다. 그래서 K5 = −R입니다. 회전이 0.1 μrad이면 K5는 −0.1, K6은 +0.1입니다. 식을 그대로 적어 주지 않으면 계산하는 쪽이 두 표기를 섞기 쉽습니다. (STEP 2-8)'],
    [/n\s*[-−]\s*1.{0,10}(왜|이유|뭐)|왜.{0,10}n\s*[-−]\s*1/i, '전체가 아니라 일부 측정값으로 퍼짐을 추정할 때 생기는 치우침을 줄이려고 n−1로 나눕니다. 측정점이 52개면 두 방식의 차이는 약 1%입니다. 작아 보여도 기준값 근처에서는 판정이 갈릴 수 있어 정의를 맞춰야 합니다. (STEP 3-2)'],
    [/(튄\s*점|이상치).{0,16}(왜|이유).{0,10}반복|반복.{0,12}(왜|이유)/, '튄 점 하나를 빼면 피팅 결과가 바뀌고, 그러면 가려져 있던 다른 점이 새로 기준을 넘을 수 있습니다. 그래서 더 빠지는 점이 없을 때까지 반복합니다. 기준(15 nm)을 정해 줘야 누가 계산해도 같은 결과가 나옵니다. (STEP 3-4)'],
    [/(웨이퍼|척).{0,8}(따로|마다|별).{0,14}(왜|이유)|왜.{0,14}(따로|합쳐|합치)/, '두 장을 합쳐서 풀면 척 사이의 차이가 잔차로 남습니다. 그러면 멀쩡한 점까지 튄 점으로 빠지거나, 한 장만 이상한 웨이퍼가 가려집니다. 그래서 피팅과 튄 점 거르기는 웨이퍼마다 따로 합니다.'],
    [/가장자리/, '가장자리 기준은 단위가 다른 K를 nm로 바꿔 견주는 방법입니다. 웨이퍼 중심에서 135 mm 떨어진 점에서 그 성분이 만드는 어긋남으로 환산합니다. 예를 들어 배율 0.1 ppm은 0.1 × 135 = 13.5 nm입니다. K1, K2는 이미 nm라 그대로 씁니다.'],
    [/k\s*para|케이\s*파라/i, 'K para는 오차 성분을 번호로 적는 표기입니다. K1, K2는 X, Y 병진(nm), K3, K4는 X, Y 배율(ppm), K5는 dx 가운데 y에 비례하는 성분, K6은 dy 가운데 x에 비례하는 성분(μrad)입니다. dx = K1 + K3·x + K5·y, dy = K2 + K4·y + K6·x로 씁니다. (STEP 2-8)'],
    [/이상한\s*(웨이퍼|자재)|불량\s*(웨이퍼|자재).{0,6}(뭐|무슨|뜻)/, '**이상 자재**는 그 웨이퍼만 튄 자재입니다. 한 Lot의 한 척 웨이퍼만 다르고 다음 Lot에서는 돌아옵니다. 앞 공정 불량이 대표 원인입니다. 이번 사건에서 어느 웨이퍼가 그런지는 이미지와 rsd, 잔차 지도로 직접 찾습니다. (STEP 4-5)'],
    [/lot\s*4\s*부터.{0,12}(점수|세|계산|평가)|(점수|평가).{0,12}lot\s*4\s*부터/i, '앞쪽 Lot은 화면에 없는 이전 Lot에 크게 기대어 보정값이 정해집니다. 이전 Lot은 대표값만 있어 설정값의 효과가 온전히 드러나지 않으므로, 점수는 각 구간의 Lot4부터 셉니다. 이 실습에서 정한 약속입니다. (STEP 7-3)'],
    [/(hopc|cpe|고차)/i, 'HOPC는 한 웨이퍼 안에서 위치에 대한 항(K7~K20)을 더해 6para로 설명되지 않는 모양을 줄이는 방법이고, CPE는 샷마다 따로 보정하는 방법입니다. 둘 다 rsd를 줄이는 쪽이라, 다음 Lot의 K1~K6을 어떻게 정할지를 다루는 이번 과제와는 방향이 다릅니다. (STEP 7-1)']
  ];
  let stepOfTerm = null;
  function glossary(t) {
    const G = window.V3_GLOSS || []; let best = null;
    G.forEach(e => (e.k || [e.t]).concat([e.t]).forEach(k => { if (t.toLowerCase().indexOf(String(k).toLowerCase()) >= 0 && (!best || String(k).length > best[0].length)) best = [String(k), e]; }));
    if (!best) return null;
    if (!stepOfTerm) { stepOfTerm = {}; document.querySelectorAll('section.st[data-part]').forEach(s => { const tx = s.textContent; G.forEach(e => { if (!stepOfTerm[e.t] && tx.indexOf(e.t) >= 0) stepOfTerm[e.t] = s.id.slice(2); }); }); }
    const st = stepOfTerm[best[1].t];
    return `**${best[1].t}**: ${best[1].d}` + (st ? ` (처음 나오는 곳: STEP ${st})` : '');
  }
  const KDEF = { K1: 'X 방향 병진(Tx), nm', K2: 'Y 방향 병진(Ty), nm', K3: 'X 방향 배율(Mx), ppm', K4: 'Y 방향 배율(My), ppm', K5: 'dx 가운데 y에 비례하는 성분(−Rx), μrad', K6: 'dy 가운데 x에 비례하는 성분(Ry), μrad' };
  function glossAll(t) {   // 글에 들어 있는 용어를 긴 것부터 모두 찾는다
    const G = window.V3_GLOSS || [], low = t.toLowerCase(), hit = [];
    G.forEach(e => { const ks = (e.k || []).concat([e.t]).map(String).filter(k => low.indexOf(k.toLowerCase()) >= 0); if (ks.length) hit.push([Math.max(...ks.map(k => k.length)), e]); });
    return hit.sort((a, b) => b[0] - a[0]).map(h => h[1]).filter((e, i, a) => !a.slice(0, i).some(o => o.t.indexOf(e.t) >= 0));
  }
  const concept = (t, mode) => {
    const km = /(?:^|[^a-z])k\s*([1-6])(?!\d)\s*(?:이|가|은|는|란)?\s*(뭐|무엇|무슨|뜻|의미)/i.exec(t);
    if (km) return `**K${km[1]}**: ${KDEF['K' + km[1]]}입니다. K para 표기에서는 dx = K1 + K3·x + K5·y, dy = K2 + K4·y + K6·x로 씁니다. (STEP 2-8)`;
    const f = FAQ.find(([re]) => re.test(t)); if (f) return f[1];
    if (/(차이|달라|다른\s*점|구분|vs)/i.test(t)) {
      let es = glossAll(t);
      if (es.length === 1) { const sec = document.getElementById(V.cur() || ''), tt = sec && sec.dataset.title ? glossAll(sec.dataset.title).filter(e => e.t !== es[0].t) : []; if (tt.length) es = [tt[0], es[0]]; }
      if (es.length >= 2) return es.slice(0, 2).map(e => `**${e.t}**: ${e.d}`).join('\n') + '\n두 설명에서 달라지는 부분을 견줘 보세요.';
    }
    return glossary(t);
  };

  // ---------- 화면별 안내와 입력 예시 ----------
  const INTRO = {
    brief: ['사건을 읽다가 막히는 용어나 개념을 물어보세요', '자료의 뜻, 열 이름, 단위처럼 사건을 이해하는 데 필요한 것을 답합니다'],
    calc: ['계산은 AI에게 맡기고, 결과는 직접 검증합니다', '무엇을 어떤 정의로 계산할지 말로 지시하세요. 지시에 없는 조건은 AI가 흔한 방식으로 채웁니다'],
    data: ['필요한 자료를 말로 요청하세요', 'PART 5에서 검증한 계산 도구로 그래프, 표, 지도, 이미지를 뽑아 드립니다. 무엇을 볼지는 직접 정합니다'],
    exp: ['실험하고 싶은 설정을 말로 요청하세요', '설정값을 주면 학습 점수를 계산합니다. 하나씩 바꿔 보거나 범위를 주고 한꺼번에 견줄 수 있습니다'],
    pt: ['답안을 쓰다가 필요한 자료를 다시 요청하세요', '앞에서 본 자료를 다시 뽑거나, 답안에 숫자와 근거가 들어 있는지 점검을 요청할 수 있습니다']
  };
  const EX = {
    brief: ['보정 전 오차가 뭐였죠?', '관리 기준이 얼마인가요?', '측정값 CSV의 dx_nm은 무슨 값인가요?'],
    calc: ['Lot별로 avr, 3sig, K1~K6을 계산해 줘', '표준편차는 어떻게 계산했어?', '어떤 가정으로 계산했는지 전부 알려줘'],
    data: ['척별 3sig 추세 보여줘', '이벤트 기록 보여줘', 'Lot2 척 1 잔차 지도 보여줘'],
    exp: ['지금 시스템 설정으로 학습 점수 계산해 줘', 'N을 1부터 5까지 바꿔서 비교해 줘', 'a=0.4, r=6으로 계산해 줘'],
    pt: ['내 답안에 숫자가 빠진 항목이 있는지 봐 줘', '보정 전 오차 K2 추세 다시 보여줘', '예상 질문 하나만 해 줘']
  };
  const intro = sec => { const m = sec ? modeOf(sec.id) : 'tutor'; return INTRO[m] || null; };
  const examples = sec => { const m = sec ? modeOf(sec.id) : 'tutor'; return EX[m] || null; };

  // ---------- 응답 만들기 ----------
  const handlers = {};       // 화면(모드)별 처리기: (text, refs) -> { say, cards, after } | null  (v5-p5, v5-p7, v5-p8이 등록)
  const HINTS = [
    '먼저 **언제부터** 기준을 넘었는지를 척별 3sig와 avr 추세에서 봅니다. 그다음 그 변화가 자재 쪽인지 보정 쪽인지 가리려면 측정값이 아닌 다른 값을 봐야 합니다. STEP 4-4를 떠올려 보세요.',
    '변화가 시작된 지점은 **보정 전 오차 추세**에서 찾습니다. 어떤 K가 한 번에 다른 값으로 옮겨 가는지, 그리고 그 직전 구간에 어떤 작업이 있었는지 이벤트 기록과 맞춰 보세요.',
    '보정 전 오차를 **척별로** 보면 두 장이 같이 움직였는지, 한 장만 튀었는지가 보입니다. 한 장만 튄 Lot이 있으면 그 웨이퍼의 이미지와 잔차 지도, rsd를 확인해 보세요. 어느 Lot인지는 직접 찾아야 합니다.'
  ];
  // 스텝 자체에 대한 일반 질문(추천 질문 버튼 포함): 지금 스텝 본문에서 답을 꺼낸다
  const PIT = {
    's-5-1': '자료를 받자마자 그래프부터 그리는 것입니다. 어떤 자료가 무엇을 말해 주는지(측정값은 결과, 보정 이력은 시스템이 한 일, 이벤트는 장비에 생긴 일, 이미지는 자재 상태)를 먼저 나눠 두지 않으면 뒤에서 무엇을 요청해야 할지 막힙니다.',
    's-5-2': '“계산해 줘”라고만 하고 정의를 말하지 않는 것입니다. 표준편차를 무엇으로 나누는지, 튄 점을 어떻게 거르는지, 웨이퍼를 따로 푸는지 같은 조건은 말하지 않으면 AI가 흔한 방식으로 채웁니다.',
    's-5-3': '예제의 답을 적기 전에 AI 결과부터 보는 것, 그리고 한 번 같게 나온 뒤 지시를 바꾸고도 다시 확인하지 않는 것입니다. 지시가 바뀌면 앞에서 맞았던 예제도 다시 돌려 봐야 합니다.',
    's-5-4': '실제 데이터에서 숫자가 그럴듯하다는 이유로 채택하는 것입니다. 이번 데이터에서 차이가 드러나지 않았을 뿐인 계산 방식은 다른 데이터에서 틀립니다.',
    's-6-1': '자료를 보기 전에 가설을 적지 않는 것입니다. 처음 생각을 남겨 두어야 조사 뒤에 무엇이 바뀌었는지 스스로 견줄 수 있습니다.',
    's-6-2': '측정값(avr, 3sig)만 보고 변화 시점을 정하는 것입니다. 측정값은 보정이 걸린 뒤의 값이라, 장비가 바뀐 시점과 보정이 틀어진 시점이 섞여 보입니다.',
    's-6-3': '한 번 값이 튄 Lot을 모두 변곡점으로 보는 것입니다. 두 척이 같이 바뀌고 뒤 Lot까지 이어지는지, 한 장만 다르고 다음 Lot에서 돌아오는지를 나눠 봐야 합니다.',
    's-6-4': '이벤트 기록에 있는 작업을 모두 변곡점으로 넣거나, 근거 자료 없이 판정부터 적는 것입니다. 판정 하나마다 그 판정을 받치는 자료가 하나 이상 있어야 합니다.',
    's-6-5': '결과가 마음에 들 때까지 설정을 바꿔 돌리는 것입니다. 돌리기 전에 무엇이 남을지 예측하고, 예측과 다르면 왜 다른지부터 설명해야 합니다.',
    's-6-6': 'spec in Lot 수만 보고 끝내는 것입니다. 같은 결과가 나와도 근거가 다르면 다른 사건에서는 틀립니다. 판정 항목별로 근거가 맞았는지를 봐야 합니다.',
    's-6-7': '결론 없이 경과만 나열하거나, 요청할 일을 누구에게 무엇을 부탁하는지 없이 적는 것입니다.',
    's-7-4': '설정 여러 개를 한꺼번에 바꿔 무엇 때문에 점수가 변했는지 모르게 되는 것, 그리고 학습 점수가 가장 낮은 것을 바로 답으로 삼는 것입니다.',
    's-7-5': '검증 점수를 보면서 설정을 다시 고르는 것입니다. 그 순간 검증 데이터도 학습 데이터가 됩니다. 그래서 검증 횟수를 제한합니다.',
    's-8-2': '숫자 없이 “개선되었습니다”라고 쓰는 것, 그리고 한계를 적지 않는 것입니다. 무엇이 몇에서 몇으로 바뀌었는지, 무엇은 끝내 막지 못했는지를 함께 적어야 합니다.',
    's-8-3': '예상 질문에 결론을 뒤에 두고 답하는 것입니다. 한 문장 결론, 근거 숫자, 한계 순으로 답합니다.'
  };
  const DO = {
    's-5-1': '사건 상황과 받은 자료 네 가지를 읽습니다. 모르는 열 이름이나 용어는 여기서 물어보세요.',
    's-5-2': '오른쪽 패널에 계산을 말로 지시합니다. 예: “Lot별로 avr, 3sig, rsd, K1~K6, 보정 전 오차를 계산해 줘”. 계산 조건을 함께 말해도 됩니다.',
    's-5-3': '예제 카드마다 **내가 아는 답**을 먼저 적고 ‘AI에게 계산시키기’를 누릅니다. 다르면 AI에게 계산 방식을 묻거나 고칠 방법을 지시한 뒤 다시 확인합니다.',
    's-5-4': '예제 확인이 끝났으면 ‘이 계산 결과를 채택’을 누르고, AI가 무엇을 틀렸고 어떻게 찾았는지 내 말로 정리합니다.',
    's-6-1': '이벤트 기록을 읽고, 자료를 더 보기 전에 가장 의심되는 것과 이유, 확신 정도를 남깁니다.',
    's-6-2': '오른쪽 패널에 자료를 요청하고, 쓸 자료는 ‘근거로 담기’를 누릅니다. 가운데 근거 보드에서 주목한 Lot이나 이벤트를 눌러 표시하고, 본 것을 한 줄로 적습니다.',
    's-6-3': '웨이퍼 이미지, 척별 rsd, 잔차 지도를 요청해 한 장만 다른 웨이퍼가 있는지 봅니다. 근거로 담고 표시와 관찰을 남깁니다.',
    's-6-4': '타임라인에서 변곡점이라고 본 구간(T)과 이상하다고 본 웨이퍼를 누릅니다. 생긴 판정 카드마다 근거를 연결하고 이유를 적은 뒤, 확신 정도를 고르고 확정합니다.',
    's-6-5': '내 설정으로도 spec out으로 남을 Lot을 먼저 고르고 이유를 적은 뒤 다시 돌려봅니다. 결과를 보고 고칠지 최종 확정할지 정합니다.',
    's-6-6': '항목별 자동 판정과 근거 점검을 읽고, 처음 가설에서 무엇이 바뀌었는지 적습니다.',
    's-6-7': '판단 근거와 후속 조치를 숫자와 함께 써서 보고를 보내고, 사수의 되물음에 답합니다.',
    's-7-4': '확인하려는 것을 한 줄 적고, 오른쪽 패널에 설정값을 말해 실험을 요청합니다. 지금 시스템 재현부터 시작해 손잡이를 하나씩 바꿔 봅니다.',
    's-7-5': '실험한 설정 가운데 하나를 고르고, 검증 점수를 먼저 예측한 뒤 검증합니다. 결과를 세 가지 질문에 맞춰 해석합니다.',
    's-8-2': '왼쪽의 내 결과를 보며 다섯 항목을 씁니다. 다 쓰면 “답안 점검해 줘”라고 요청해 숫자와 근거가 들어 있는지 확인합니다.',
    's-8-3': '빠진 것이 없는지 확인하고 최종 제출한 뒤, 예상 질의에 답의 뼈대를 적습니다.'
  };
  const clip = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/[^.。다요]*$/, '') || s.slice(0, n) + '…' : s; };
  function secInfo() {
    const sec = document.getElementById(V.cur() || ''); if (!sec || !sec.dataset.title) return null;
    const body = sec.querySelector('.v3-body') || sec;
    const field = [...body.querySelectorAll('.v3-field:not(.iv) > p, .v3-field:not(.iv) .v3-sec-b > p')].map(p => p.textContent.trim()).filter(x => x.length > 20);
    const pts = [...body.querySelectorAll('.v3-sec p, .v3-sec li')].filter(p => !p.closest('.v3-field, .quiz, .v5-test, .locked') && p.querySelector('strong, b') && p.textContent.trim().length > 30).map(p => p.textContent.trim());
    const keys = [...body.querySelectorAll('.v3-key')].filter(k => !k.closest('.v3-field')).map(k => k.textContent.trim());
    const quiz = (window.V3_QUIZ || {})[sec.id];
    return { id: sec.id, no: sec.id.slice(2), title: sec.dataset.title, goal: sec.dataset.goal || '', field, pts, keys, quiz, practice: +sec.dataset.part >= 5 };
  }
  function stepAnswer(t, mode, loose) {
    const q = t.replace(/\s+/g, ' ');
    const kind = /현업.{0,24}(어떻게\s*쓰|쓰이|활용|신경|중요하게)|실무에서.{0,12}(어떻게|쓰)/.test(q) ? (/신경|중요하게/.test(q) ? 'care' : 'field')
      : /면접.{0,14}(어떻게|설명|말하|답)/.test(q) ? 'iv'
      : /(핵심|요점|가장\s*중요한\s*점|쉬운\s*예시|쉽게\s*설명|요약해|정리해\s*줘)/.test(q) && /(이\s*(단계|스텝|내용|화면)|‘|핵심을|가장\s*중요한\s*점)/.test(q) ? 'core'
      : /목표.{0,14}(달성|확인|했는지)|다\s*했는지|끝났는지\s*어떻게/.test(q) ? 'goal'
      : /자주\s*하는\s*실수|흔한\s*실수|주의할\s*점|조심할/.test(q) ? 'pit'
      : /(이\s*(단계|스텝)|여기서|지금|다음에|이제|다음엔).{0,10}(뭘|뭐|무엇을|뭐를|어떻게)\s*(해야|하면|하나요|해요|해|하지)|무엇을\s*하는\s*(단계|스텝)|뭐부터|뭘\s*해야|무엇을\s*해야|무엇부터/.test(q) ? 'todo'
      : loose && /(예시|예를\s*들|쉽게|다시\s*설명|잘\s*모르겠|이해가\s*안|어려워|어렵|헷갈|요약|정리해)/.test(q) ? 'core'
      : loose && /왜\s*(중요|필요|배워|알아야|쓰)|어디에\s*쓰/.test(q) ? 'field' : null;
    if (!kind) return null;
    const s = secInfo();
    if (!s) return kind === 'todo' || kind === 'core' ? { say: '이 실습은 Overlay 보정을 기초 개념부터 익힌 뒤, 가상의 spec out 사건을 직접 조사해 참조 설정을 다시 잡는 과정입니다. 왼쪽 목차에서 스텝을 골라 시작하세요.', kind: 'step' } : null;
    const head = `STEP ${s.no} ‘${s.title}’ 본문을 바탕으로 답합니다.\n`;
    const pts = s.keys.concat(s.pts).slice(0, 3).map(x => '- ' + clip(x, 170)).join('\n');
    let say;
    if (kind === 'field' || kind === 'care') {
      say = s.field.length ? head + s.field.slice(0, 2).map(x => clip(x, 260)).join('\n')
        : head + (s.goal ? `이 스텝에는 현업 적용 포인트가 따로 없습니다. 이 스텝의 목표는 “${s.goal}”이고, 현업에서도 같은 순서로 일합니다.` : '이 스텝에는 현업 적용 포인트가 따로 없습니다.') + (pts ? '\n' + pts : '');
    } else if (kind === 'iv') {
      say = head + '면접에서는 세 덩어리로 말하면 전달이 잘 됩니다.\n- **한 문장 정의**: ' + (s.goal ? clip(s.goal, 120) : s.title) + '\n- **왜 중요한지**: ' + (s.field[0] ? clip(s.field[0], 170) : (s.pts[0] ? clip(s.pts[0], 170) : '이 값이나 판단이 틀리면 다음 Lot의 보정이 어긋난다는 점을 숫자와 함께 말합니다.'))
        + '\n- **내가 직접 해 본 것**: ' + (s.practice ? '이 스텝에서 내가 내린 판단과 그 근거, 결과 숫자를 그대로 씁니다. 왼쪽 아래 ‘기록 데이터’에 내가 한 일이 순서대로 남아 있습니다.' : 'PART 5 이후의 실습에서 이 개념을 실제 데이터에 써 본 경험을 붙입니다.')
        + '\n면접 질문 예시와 답안 틀은 STEP 1-4, 3-4, 4-5, 8-1, 8-4에 있습니다.';
    } else if (kind === 'todo' && s.practice) {
      const sec = document.getElementById(s.id), left = [...sec.querySelectorAll('.v5-todo li:not(.ok)')].map(li => li.childNodes.length ? li.textContent.replace(/\s*\((아직|완료|권장)\)/g, '').trim() : '').filter(Boolean);
      say = head + (s.goal ? `**이 스텝에서 할 일**: ${s.goal}\n` : '') + (DO[s.id] ? DO[s.id] + '\n' : '') + (left.length ? '아직 하지 않은 것입니다.\n' + left.map(x => '- ' + x).join('\n') : '');
    } else if (kind === 'core' || kind === 'todo') {
      say = head + (s.goal ? `**목표**: ${s.goal}\n` : '') + (pts || (s.field[0] ? '- ' + clip(s.field[0], 200) : '')) + '\n더 알고 싶은 용어나 개념이 있으면 그 이름으로 물어보세요.';
    } else if (kind === 'goal') {
      say = head + (s.goal ? `**목표**: ${s.goal}\n` : '') + (s.quiz ? '본문 아래 **확인 문제**를 풀어 보세요. 보기를 고른 이유를 스스로 한 문장으로 말할 수 있으면 목표에 닿은 것입니다.' : s.practice ? '이 스텝은 가운데 화면에 내가 남긴 것으로 확인합니다. 빈칸 없이 적었는지, 그리고 적은 내용을 자료로 받칠 수 있는지 보세요. 남긴 것은 왼쪽 아래 ‘기록 데이터’에서 볼 수 있습니다.' : '본문 내용을 보지 않고 한두 문장으로 설명할 수 있으면 목표에 닿은 것입니다.');
    } else {
      say = head + (PIT[s.id] ? PIT[s.id] : s.quiz ? `이 스텝에서 헷갈리기 쉬운 지점은 확인 문제가 묻는 곳입니다.\n- ${s.quiz.q}\n보기를 고른 뒤 나오는 풀이까지 읽어 보세요.` : (pts || '이 스텝에 대해 준비된 내용이 없습니다. 용어나 개념 이름으로 물어봐 주세요.'));
    }
    return { say, kind: 'step' };
  }

  // 사건에 대한 질문 가운데, 답 대신 '가리는 방법'으로 돌려줄 것들
  const EVW = /(레티클|렌즈|dose|도즈|노광\s*에너지|robot|로봇|arm|트랙|정비|교정\s*작업|교체|이벤트|작업)/i;
  function caseQ(t) {
    const tm = /(?:^|[^a-z])t\s*([1-9])(?!\d)/i.exec(t);
    if (tm && /(뭐|무슨|작업|했|있었|이벤트|기록)/.test(t) && !/(뜻|의미|구간이\s*뭐)/.test(t)) {
      const e = C.events.find(q => q.before === +tm[1] + 1);
      return { say: e ? `${TN(e.before)}(${LN(e.before - 1)}${V.jo(e.before - 1, '과', '와')} ${LN(e.before)} 사이)에 기록된 작업은 ${e.kind} 쪽 작업입니다. 이벤트 기록에서 내용을 확인하세요. 그 작업이 Overlay를 바꿨는지는 ${LN(e.before)}부터의 보정 전 오차로 직접 가려야 합니다.` : `T${tm[1]}에는 기록된 작업이 없습니다. 전체 이벤트 기록입니다.`, cards: [{ kind: 'events' }], kind: 'data' };
    }
    const lm = /lot\s*(\d{1,2})/i.exec(t);
    if (lm && /(왜|이유|원인|때문)/.test(t) && +lm[1] >= 1 && +lm[1] <= C.nLots) { const n = +lm[1];
      return { say: `${LN(n)}의 결과가 왜 그렇게 나왔는지는 직접 가려야 할 판단입니다. 가릴 때는 세 가지를 나눠 봅니다.\n- **자재나 장비 쪽**: ${LN(n)}의 보정 전 오차가 앞 Lot과 달라졌는가\n- **보정 쪽**: ${LN(n)}에 걸린 보정값이 어떤 Lot을 참조해 만들어졌고, 그 참조 Lot들은 믿을 만했는가\n- **그 웨이퍼만의 문제**: 두 척 가운데 한 장만 다른가\n요청 예: “보정 이력 보여줘”, “보정 전 오차 K1~K6 척별 추세”, “${LN(n)} 척별 rsd”`, kind: 'method' }; }
    if (EVW.test(t) && /(영향|바뀌|바꿔|바꿨|원인|관련|때문|상관|탓)/.test(t) && !/(뭐야|무슨\s*뜻|뜻이)/.test(t))
      return { say: '작업의 종류만 보고 원인인지 아닌지를 말씀드리지 않습니다. 같은 작업도 Overlay를 바꿀 때가 있고 아닐 때가 있어서, 현업에서도 데이터로 가립니다.\n가리는 법은 하나입니다. 그 작업이 있던 구간 **바로 다음 Lot부터** 보정 전 오차가 한 번에 바뀌어 뒤 Lot까지 이어지면 원인 후보이고, 그대로면 원인이 아닙니다.\n요청 예: “Lot5 전후 보정 전 오차 비교”, “직전 Lot 대비 변화량”', kind: 'method' };
    if (/(얼룩|무늬|이상한|다르게\s*보이는|다른).{0,10}(웨이퍼|이미지).{0,8}(있어|있나|있는지|찾아|어디|어느)/.test(t))
      return { say: '어느 웨이퍼가 다르게 보이는지는 직접 보고 가려야 합니다. 이미지를 모두 뽑아 드립니다. 다르게 보이는 웨이퍼가 있으면 근거로 담아 표시하고, 같은 웨이퍼의 rsd와 잔차 지도도 함께 확인해 보세요.', cards: [{ kind: 'img', chuck: 0, lots: [] }], kind: 'data' };
    return null;
  }
  const CONCEPTQ = /(뭐야|뭐지|뭐였|뭔가요|뭔지|뭐예요|무엇인|무슨\s*뜻|뜻이|의미|개념|정의|왜\s|왜$|이유|다른\s*점|뭐가\s*달라|어떻게\s*(구분|다르|달라)|설명해)/;
  function plan(text, refs, mode) {
    const t = text.trim();
    if (t.length < 14 && /^(ㅎㅇ|안녕|하이|hi\b|hello|반가)/i.test(t)) return { say: '안녕하세요. ' + (INTRO[mode] ? INTRO[mode][1] + '.' : '이 스텝을 읽다가 막히는 용어나 개념이 있으면 물어보세요.'), kind: 'smalltalk' };
    if (t.length < 16 && /^(고마워|고맙|감사|땡큐|thanks|ㄱㅅ|오케이|ok\b|넵|알겠|ㅇㅋ)/i.test(t)) return { say: '네. 이어서 진행하세요. 막히면 언제든 물어보세요.', kind: 'smalltalk' };
    if (mode === 'data' || mode === 'pt') {
      if (/(힌트|막혔|막막|모르겠|뭘\s*봐야|무엇을\s*봐야|어떻게\s*시작|어디서부터|도와)/.test(t) && !VIEW.test(t)) {
        const lv = Math.min(V.S.p6.hints, HINTS.length - 1); V.S.p6.hints++; V.save();
        return { say: HINTS[lv] + (lv === HINTS.length - 1 ? '\n힌트는 여기까지입니다. 이 다음은 자료를 직접 보고 정해야 합니다.' : ''), kind: 'hint', level: lv + 1 };
      }
    }
    { const sa = stepAnswer(t, mode); if (sa) return sa; }
    if (mode === 'data' || mode === 'pt') {
      const cq = caseQ(t); if (cq) return cq;
      if (isJudge(t)) return { say: '어디가 변곡점이고 어느 자재가 이상한지는 제가 말씀드리지 않습니다. 그 판단이 이 실습에서 직접 해 볼 일입니다.\n대신 판단에 쓸 자료는 얼마든지 뽑아 드립니다. 보고 싶은 값과 Lot, 척을 말해 주세요. 무엇을 봐야 할지 막막하면 “힌트”라고 해 보세요.', kind: 'refuse' };
    }
    if (handlers[mode]) { const r = handlers[mode](t, refs); if (r) return r; }
    if (mode === 'data' || mode === 'pt') {
      const asksConcept = CONCEPTQ.test(t) && !VIEW.test(t) && !VERB.test(t);
      if (asksConcept) { const c = concept(t, mode); if (c) return { say: c, kind: 'concept' }; }
      const d = parseData(t); if (d && d.ask) return { say: d.ask, kind: 'clarify' }; if (d) return { say: sayFor(d.cards), cards: d.cards, kind: 'data' };
      const c = concept(t, mode); if (c) return { say: c, kind: 'concept' };
      if (asksConcept) return { say: '준비된 답변에서 맞는 내용을 찾지 못했습니다. 용어 이름을 넣어 다시 물어봐 주세요. 예: “보정 전 오차가 뭐야?”, “변곡점과 이상 자재는 어떻게 구분해?”\n(이 프로토타입의 패널은 준비된 응답 엔진으로 움직입니다. 실제 플랫폼에서는 LLM이 본문 내용을 바탕으로 자유롭게 답합니다.)', kind: 'fallback' };
      return { say: '요청을 자료로 옮기지 못했습니다. 보고 싶은 **값**(avr, 3sig, rsd, 측정 K, 보정 전 오차, 보정값), **범위**(Lot, 척), **모양**(추세, 표, 지도, 이미지, 구간 비교)을 넣어 다시 말해 주세요.\n예: “보정 전 오차 K1~K6 추세”, “Lot2 척 1 잔차 지도”, “Lot1~2와 Lot3~5의 측정 K 평균 비교”', kind: 'fallback' };
    }
    const c = concept(t, mode);
    if (c) return { say: c, kind: 'concept' };
    if (mode === 'tutor' || mode === 'brief') {
      if (refs && refs.length) { const g = glossary(refs.join(' ')); if (g) return { say: '고르신 부분과 관련된 풀이입니다.\n' + g, kind: 'concept' }; }
      const sa = stepAnswer(t, mode, true); if (sa) return sa;
      return { say: '준비된 답변에서 맞는 내용을 찾지 못했습니다. 용어나 개념 이름을 넣어 다시 물어봐 주세요. 예: “보정 전 오차가 뭐야?”, “3sig와 rsd는 뭐가 달라?”\n(이 프로토타입의 패널은 준비된 응답 엔진으로 움직입니다. 실제 플랫폼에서는 LLM이 본문 내용을 바탕으로 자유롭게 답합니다.)', kind: 'fallback' };
    }
    return { say: mode === 'calc' ? '요청을 이해하지 못했습니다. 이 스텝에서는 **계산을 지시**하거나(예: “표준편차는 n−1로 나눠 줘”), **계산 방식을 물어볼** 수 있습니다(예: “튄 점은 어떻게 처리했어?”). 용어가 궁금하면 이름으로 물어보세요.' : mode === 'exp' ? '요청을 이해하지 못했습니다. 이 스텝에서는 **설정값을 말해 실험을 요청**하거나(예: “N=2, a=0.4로 계산해 줘”, “r을 0, 4, 6, 8로 비교”), 방금 실험의 **Lot별 남은 오차**를 볼 수 있습니다.' : '요청을 이해하지 못했습니다. 입력 예시처럼 무엇을 계산하거나 보여 줄지 구체적으로 말해 주세요.', kind: 'fallback' };
  }
  function sayFor(cards) {
    const n = cards.length, k = uniq(cards.map(c => ({ trend: '추세 그래프', table: '표', map: '지도', img: '웨이퍼 이미지', events: '이벤트 기록', corr: '보정 이력', spec: '기준 판정', delta: '변화량', compare: '구간 비교' }[c.kind])));
    return `요청하신 자료입니다. ${k.join(', ')} ${n}건을 뽑았습니다. 쓸 만한 자료는 **근거로 담기**를 눌러 근거 보드에 모아 두세요.`;
  }

  // ---------- 채팅에 붙이기, 기록, 다시 그리기 ----------
  let AGref = null;
  const pinAction = spec => ({ label: '근거로 담기', cls: 'pin', on(el, sp, btn) { if (V.board.pin(sp, el._askId)) { btn.textContent = '근거 보드에 담음'; btn.disabled = true; } } });
  function attach(d, r, askId) {
    (r.cards || []).forEach(spec => {
      const acts = r.noPin ? [] : [pinAction(spec)];
      const el = V.viz.card(spec, { actions: acts }); el._askId = askId; d.appendChild(el);
      if (!r.noPin && V.board.has(spec)) { const b = el.querySelector('.v5-act.pin'); if (b) { b.textContent = '근거 보드에 담음'; b.disabled = true; } }
    });
    if (r.node) d.appendChild(typeof r.node === 'function' ? r.node() : r.node);
    if (r.after) r.after(d);
  }
  function send(text, refs, AG) {
    AGref = AG;
    const step = V.cur(), mode = modeOf(step);
    const ask = V.log('ai_ask', { text, refs: refs && refs.length ? refs : undefined, mode });
    let r; try { r = plan(text, refs, mode); } catch (e) { console.error(e); r = { say: '요청을 처리하다 문제가 생겼습니다. 표현을 바꿔 다시 요청해 주세요.', kind: 'error' }; }
    const run = out => {
      V.S.chat.push({ role: 'me', text, refs, step }); V.S.chat.push({ role: 'ai', text: out.say, cards: out.cards, noPin: out.noPin, step, ask: ask.id, extra: out.store });
      if (V.S.chat.length > 120) V.S.chat.splice(0, V.S.chat.length - 120);
      V.log('ai_reply', { ask: ask.id, kind: out.kind, level: out.level, cards: (out.cards || []).map(c => c.kind + (c.metrics ? ':' + c.metrics.join('/') : '') + (c.lot ? ':Lot' + c.lot + (c.chuck ? 'C' + c.chuck : '') : '') + (c.view ? ':' + c.view : '')) });
      return out;
    };
    if (r && typeof r.then === 'function') {
      let got = null; AG.answer(r.then(o => { got = run(o); return o.say; }), d => got && attach(d, got, ask.id));
    } else { run(r); AG.answer(r.say, d => attach(d, r, ask.id)); }
  }
  // 저장된 대화를 다시 그린다(새로고침 뒤에도 조사 기록이 남게)
  function restore() {
    const AG = window.V3AG; if (!AG) return; AGref = AG;
    V.S.chat.forEach(m => {
      if (m.role === 'me') { AG.bubble('me', m.text, m.refs || []); return; }
      const d = document.createElement('div'); d.className = 'v3-msg sys'; d.innerHTML = '<div class="body">' + AG.md(m.text || '') + '</div>';
      AG.push(d); attach(d, { cards: m.cards, noPin: m.noPin, node: m.extra && V.aiExtra ? V.aiExtra(m.extra) : null }, m.ask);
    });
  }
  // AI가 먼저 말을 거는 경우(피드백, 사수의 되묻기 등)
  function say(text, opt) {
    const AG = window.V3AG; if (!AG) return; opt = opt || {};
    AG.open();
    V.S.chat.push({ role: 'ai', text, cards: opt.cards, noPin: opt.noPin, step: V.cur(), extra: opt.store });
    V.log('ai_say', { kind: opt.kind || 'note' });
    AG.answer(text, d => attach(d, opt, null));
  }
  V.ai = { handlers, parseData, concept, isJudge, lotsIn, chuckIn, ksIn, modeOf, say, restore, plan, VIEW, VERB, ASKY };
  window.V5AI = { send, intro, examples };
})();
