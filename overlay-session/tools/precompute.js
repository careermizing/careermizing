#!/usr/bin/env node
/* 사건마다 한 번 미리 계산해 두는 값(실제 플랫폼에서는 서버가 계산해 보관).
   가능한 참조 설정 전체를 다시 돌려, 결과(spec in Lot 수) 분포와 가장 좋은 결과를 내는 설정 목록을 만든다.
   node tools/precompute.js  ->  src/case-OVL-7F3K2.pre.json */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'src/v4-original.html'), 'utf8');
const a = html.indexOf('/* Overlay 실습 계산 코어'), b = html.indexOf('</script>', a);
const m = { exports: {} }; new Function('module', 'exports', html.slice(a, b))(m, m.exports);
const O = m.exports, name = process.argv[2] || 'case-OVL-7F3K2';
const c = O.caseFromPack(JSON.parse(fs.readFileSync(path.join(ROOT, 'src', name + '.json'), 'utf8')));
const comb = (arr, k) => { const r = []; (function f(s, cur) { r.push(cur.slice()); if (cur.length === k) return; for (let i = s; i < arr.length; i++) { cur.push(arr[i]); f(i + 1, cur); cur.pop(); } })(0, []); return r; };
const lots = Array.from({ length: c.nLots }, (_, i) => i + 1);
const cuts = comb(lots.slice(1), 3), excl = comb(lots, 2);
const hist = {}, bestList = []; let best = 0;
for (const cu of cuts) for (const ex of excl) {
  const r = O.replay(c, { cuts: cu, excl: ex }), s = r.lots.map(l => (l.pass ? 'o' : 'x')).join('');
  hist[r.pass] = (hist[r.pass] || 0) + 1;
  if (r.pass > best) { best = r.pass; bestList.length = 0; }
  if (r.pass === best) bestList.push([cu, ex, s]);
}
const out = { code: c.code, fp: c.fp, space: '변곡점 0~3곳(Lot2~Lot10) × 참조 제외 0~2곳(Lot1~Lot10)', total: cuts.length * excl.length, hist, best, bestCount: bestList.length, bestRules: bestList,
  base: O.replay(c, { cuts: [], excl: [] }).lots.map(l => (l.pass ? 'o' : 'x')).join('') };
fs.writeFileSync(path.join(ROOT, 'src', name + '.pre.json'), JSON.stringify(out));
console.log(name, 'total', out.total, 'best', best, 'count', out.bestCount, 'base', out.base);
