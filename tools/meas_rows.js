// 측정 기록 표 tools/meas.js 에 넣을 행을 item_eq.js 의 json 에서 뽑아 출력한다 (T17m). 사용: node tools/meas_rows.js item_eq_<태그>.json ...  (출력을 meas.js 의 MEAS 에 붙인다)
const fs = require('fs'), path = require('path');
const C = ['few', 'swarm', 'mix', 'boss', 'early'];
const FILES = process.argv.slice(2);
const SKIP = (f, r) => r.team === 'X2:acid' && /t4|t8d/.test(f);   // T10e 전 산성 (부식 겹 전)
const W0 = { spread: 0 }, W_THEN = { m_cluster: { t17k_aug: 80 } };
const rows = new Map();
for (const f of FILES) {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')), date = (j.meta.created || '').slice(0, 10);
  const d50 = {}; for (const r of j.rows) if (r.kind === 'fake' && r.id === '_eq_d50') d50[r.team] = r;
  for (const r of j.rows) {
    if (r.kind !== 'part' && r.kind !== 'aug') continue;
    if (SKIP(f, r)) continue;
    const [team, t] = r.team.split(':'); if (team === 'P5') continue;
    const v = r.v ? r.v[r.g] : null;
    let w = r.w ? r.w[r.g] : W0[r.id] != null ? W0[r.id] : null;
    const tag = f.replace(/^item_eq_|\.json$/g, '');
    if (W_THEN[r.id] && W_THEN[r.id][tag] != null) w = W_THEN[r.id][tag];
    const sc = C.map((c) => { const m = r.sc[c]; if (!m || m.eq == null || !isFinite(m.eq)) return null; const x = Math.round(m.eq * 1000) / 10; const ck = d50[r.team] && d50[r.team].sc[c]; if (ck && !(ck.eq != null && Math.abs(ck.eq - 0.5) <= 0.05)) return `?${x}`; return m.sat ? `>${x}` : x; });
    const key = [r.id, t, r.g, v, w, f].join('|');
    rows.set(key, { id: r.id, k: r.kind === 'part' ? 'p' : 'a', g: r.g, t, team, v, w, sc, src: f, date });
  }
}
const q = (x) => (x == null ? 'null' : typeof x === 'string' ? `'${x}'` : x);
for (const r of [...rows.values()].sort((a, b) => (a.id + a.t + a.g).localeCompare(b.id + b.t + b.g)))
  console.log(`  { id: '${r.id}', k: '${r.k}', g: ${r.g}, t: '${r.t}', team: '${r.team}', v: ${q(r.v)}, ${r.w != null ? `w: ${r.w}, ` : ''}sc: [${r.sc.map(q).join(', ')}], src: '${r.src}', date: '${r.date}' },`);
