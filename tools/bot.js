'use strict';
/* 표준 봇: 초기 시뮬레이션 봇을 옮겨 온 것. 상점, 장착, 파츠 부착/교체, 용해, 강화, 증강 선택, 기지 강화를 0.5초마다 한 번 처리한다.
   결정적이다: Math.random을 쓰지 않고, 증강을 무작위로 고르는 30%는 시드에서 만든 이 봇 자신의 난수열(mulberry32)로 정한다.
   pin: 벤치가 공짜로 준 대상(비열거 속성 _pin). 봇이 교체하거나 녹이지 않는다. */
function mulberry32(a) {
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pinned = (x) => !!(x && x._pin);

function makeBot(Core, seed, o) {
  o = o || {};
  const SHOPF = 0.33;                // 상점에 쓰는 몫 (econ.js 의 1 - UPS)
  const G = o.G || 6, U = o.U || 40, BASEF = o.BASEF === undefined ? 0.4 : o.BASEF;
  const NOEVO = !!o.noevo;   // true면 진화하지 않는다 (진화 도입 전의 봇과 같은 행동)
  const rr = mulberry32((seed * 1597334677 + 0x9E3779B9) | 0);
  const s = () => Core.S;
  const order = [2, 1, 3, 0, 4];
  const acct = { goldSpent: 0, gens: 0, log: [], shopT: -1, shopLeft: 0 };   // gens: 상점에서 산 횟수, log: 산 것 기록(결정성 검사용)

  // 진화: 50강(CFG.evoLv)이 되고 재화가 CFG.evoCost 모이면 바로 진화한다. 스킬 포인트는 즉시 쓴다 (형태는 짝수 칸 첫째·홀수 칸 둘째, 노드는 목록 순서로: 늘 같은 결과)
  function evoStep() {
    if (NOEVO) return;
    const S = s();
    for (let k = 0; k < 5; k++) { if (S.slots[k] && Core.canEvolve(k).ok) { Core.evolve(k, k % 2); acct.evolved = (acct.evolved || 0) + 1; } }
    for (let k = 0; k < 5; k++) {
      const w = S.slots[k]; if (!w || !w.evo) continue;
      for (const n of Core.SKILLS[w.type].nodes) while (Core.skillUp(k, n.id).ok) acct.skills = (acct.skills || 0) + 1;
    }
  }
  const saving = () => !NOEVO && s().slots.some((w, k) => w && !w.evo && w.lv >= Core.CFG.evoLv);   // 진화할 수 있는 무기가 있으면 재화를 모은다
  function tick() {
    const S = s();
    if (S.pendingPact) Core.skipPact();   // 천칭의 거래 제안이 떠 있으면 건너뛴다 (멈추지 않게)
    const cr = S.crate;                   // 보급 상자: 기지 쪽(화면 55% 아래)으로 내려왔을 때, 아니면 날아가기 직전에 떨군다
    if (cr && cr.ph === 'fly' && cr.x > 0 && cr.x < Core.W && (cr.y > Core.H * 0.55 || cr.t > Core.CRATE.fly - 0.6)) Core.dropCrate();
    // T53b2: 상점에는 무기가 없으므로 빈 칸은 시작할 때 안 가진 종류로 채운다 (연결 모드의 시작과 같게)
    if (!acct.init) { acct.init = 1; for (const k of order) if (!S.slots[k]) { const ids = Core.WEAPON_IDS.filter((t) => !S.slots.some((w) => w && w.type === t)); S.slots[k] = Core.newWeapon(ids[Math.floor(rr() * ids.length)]); } }
    // 상점은 난이도 시간 PREP.span(웨이브 하나 몫)마다 새로. 그때 가진 재화의 SHOPF 까지만 싼 것부터 산다 (파츠·파츠 금고만. 아이템은 연결 모드의 정비 때만 쓸 수 있어 사지 않는다)
    const sn = Math.floor(S.t / Core.PREP.span);
    if (sn !== acct.shopT) { acct.shopT = sn; Core.shopRoll(true); acct.shopLeft = S.gold * SHOPF; }
    for (let g = 0; g < G; g++) {
      let b = -1; S.shop.it.forEach((o, i) => { if (o && o.n > 0 && (o.k === 'p' || o.id === 'pbox' || o.id === 'sbox') && Core.shopPrice(i) <= acct.shopLeft && !Core.shopBlock(i) && (b < 0 || Core.shopPrice(i) < Core.shopPrice(b))) b = i; });
      if (b < 0) break;
      const r = Core.shopBuy(b); if (!r.ok) break;
      acct.goldSpent += r.cost; acct.shopLeft -= r.cost; acct.gens++; acct.log.push(r.item.id + (r.item.g != null ? r.item.g : ''));
    }
    for (let i = 0; i < S.inv.length; i++) {
      let it = S.inv[i]; if (!it) continue;
      if (it.kind === 'i' && Core.BOXES[it.id]) { Core.useItem(i, 1); if (S.inv[i] === it || !S.inv[i] || S.inv[i].kind !== 'p') continue; it = S.inv[i]; }   // 파츠 금고: 하나씩 연다
      if (it.kind === 'i') { Core.discard(i); continue; }
      if (it.kind === 't') { Core.useTicket(i); continue; }   // 황금 티켓: 바로 쓴다 (황금 적을 쫓아 무기를 옮기지는 않는다)
      if (it.kind === 'w') { const e = order.find((k) => !S.slots[k]); if (e != null) Core.equipWeapon(i, e); else Core.discard(i); }
      else if (it.kind === 'p') {
        if (Core.PARTS[it.id].base) {
          if (Core.basePut(i).ok) continue;
          let lo = -1;
          S.base.parts.forEach((p, k) => { if (!pinned(p) && (lo < 0 || p.g < S.base.parts[lo].g)) lo = k; });
          if (lo >= 0 && S.base.parts[lo].g < it.g) Core.basePut(i, lo);
          Core.meltPart(i); continue;
        }
        const ws = S.slots.map((w, k) => ({ w, k })).filter((x) => x.w).sort((a, b) => b.w.lv - a.w.lv);
        let done = false;
        for (const x of ws) { if (x.w.parts.indexOf(null) >= 0) { Core.attachPart(i, x.k); done = true; break; } }
        if (!done) {
          let worst = null;
          for (const x of ws) x.w.parts.forEach((p, pi) => { if (p && !pinned(p) && p.g < it.g && (!worst || p.g < worst.g)) worst = { g: p.g, k: x.k, pi }; });
          if (worst) Core.replacePart(i, worst.k, worst.pi);
          Core.meltPart(i);
        }
      }
    }
    while (Core.craftPart().ok) { }
    evoStep();
    for (let n = 0; n < U; n++) {
      if (saving() && S.gold < Core.CFG.evoCost) break;   // 진화 비용을 모으는 동안은 다른 강화를 미룬다
      const ws = S.slots.map((w, k) => ({ w, k, e: w ? w.lv - (k === 2 ? 12 : 0) : 0 })).filter((x) => x.w && !Core.upgradeInfo(x.w).max);
      if (BASEF > 0 && S.base.lv < 100) ws.push({ base: true, e: S.base.lv / BASEF });
      if (!ws.length) break;
      ws.sort((a, b) => a.e - b.e);
      const tgt = ws[0].base ? S.base : S.slots[ws[0].k];
      const cost = Core.upgradeInfo(tgt).cost;
      const r = ws[0].base ? Core.upgradeBase() : Core.upgrade(ws[0].k);
      if (!r.ok) break;
      if (!r.saved) acct.goldSpent += cost;
      while (S.pendingAug && S.pendingAug.bld) {   // 기지 증축 (T84): 아무 카드나. 병기창은 가장 강한 무기
        const n = S.pendingAug.options.length, at = Core.armsAt().sort((a, b) => S.slots[b].lv - S.slots[a].lv)[0];
        if (!Core.chooseAug(Math.floor(rr() * n), at).ok) break;
      }
      if (S.pendingAug && !S.pendingAug.bld) {
        const pa = S.pendingAug, t = pa.base ? S.base : S.slots[pa.slot];
        let bi = 0; pa.options.forEach((op, i) => { if (op.g > pa.options[bi].g) bi = i; });
        if (rr() < 0.3) bi = Math.floor(rr() * 3);
        const r2 = Core.chooseAug(bi);
        if (r2.need) {
          let lo = -1; t.augs.forEach((a, i) => { if (!pinned(a) && (lo < 0 || a.g < t.augs[lo].g)) lo = i; });
          if (lo >= 0 && t.augs[lo].g <= pa.options[bi].g) Core.chooseAug(bi, lo); else Core.skipAug();
        }
      }
      evoStep();
    }
  }
  return { tick, acct };
}
module.exports = { makeBot, mulberry32 };
