/* 도형 디펜스: 화면과 조작 */
(function () {
'use strict';
const C = window.Core;
const $ = (s) => document.querySelector(s);
const cv = $('#field'), wrap = $('#fieldWrap');
let ctx = cv.getContext('2d');             // 웨이브를 건너뛰는 글자만 잠깐 다른 캔버스로 바꿔 그린다 (chDimSync)
const elW = $('#weapons'), elB = $('#bottom'), elO = $('#overlay');
const fxLayer = document.createElement('div'); fxLayer.id = 'fxLayer'; $('#app').appendChild(fxLayer);
const fxTop = document.createElement('div'); fxTop.id = 'fxTop'; $('#app').appendChild(fxTop);   // 창(대장간 용해로) 위에도 보이는 연출
const toastEl = document.createElement('div'); toastEl.id = 'toast'; wrap.appendChild(toastEl);   // 알림은 전장 아래쪽에 잠깐 뜬다
const prepEl = document.createElement('div'); prepEl.id = 'prepBar'; prepEl.hidden = true;   // 정비 시간 (시간 제한 없음): 지난 웨이브 기록(있으면 카드 위쪽, ui waveRecHtml)과 다음 웨이브 버튼
prepEl.innerHTML = '<div class="prr"></div><span class="prt">정비 시간</span><button type="button" class="btn primary" data-act="prepGo">다음 웨이브</button>'; wrap.appendChild(prepEl);
const fInfoEl = document.createElement('div'); fInfoEl.id = 'fInfo'; fInfoEl.hidden = true; wrap.appendChild(fInfoEl);   // 정비 때 전장의 카드: 고른 물건 설명 (T44, ui updateInfo. 지난 웨이브 기록은 정비 카드 #prepBar 에)
const bandEl = $('#band');                 // 정비 때 무기 칸 위의 기지 띠 (T44, ui renderBand·bandSync)
const readyEl = document.createElement('div'); readyEl.id = 'readyCard'; readyEl.hidden = true; wrap.appendChild(readyEl);   // 웨이브 앞 준비 시간의 설명 (T17e, ui readySync)
const rewLayer = document.createElement('div'); rewLayer.id = 'rewLayer'; $('#app').appendChild(rewLayer);   // 보스 보상 연출 (거래 창 위에도 보인다, 입력을 막지 않는다)
const aimCv = document.createElement('canvas'); aimCv.id = 'aimLayer'; aimCv.hidden = true; $('#app').appendChild(aimCv);   // 전장 밖(무기 칸, 인벤토리 위)까지 이어지는 예고선 (입력을 막지 않는다)
const aimCtx = aimCv.getContext('2d');
const bannerEl = document.createElement('div'); bannerEl.id = 'pactBanner'; wrap.appendChild(bannerEl);   // 거래 완료 배너 (입력을 막지 않는다)
const markEl = document.createElement('button'); markEl.id = 'pactMark'; markEl.type = 'button'; markEl.dataset.act = 'pactMark'; markEl.hidden = true; markEl.setAttribute('aria-label', '맺은 거래 보기');
markEl.innerHTML = '<svg viewBox="-1 0 26 20" width="18" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v15M7 17h10M3 5h18M3 5l-2.5 7M3 5l2.5 7M0.5 12q2.5 3 5 0M21 5l-2.5 7M21 5l2.5 7M18.5 12q2.5 3 5 0"/></svg><b></b>';
wrap.appendChild(markEl);
let markN = 0, markLow = null;
const GR = C.GRADES;
const GHEX = ['#aab6cc', '#5cb8ff', '#c48bff', '#ffa63d'];   // 등급 색 (테마를 바꾸면 값만 바뀐다)
const ECOL = { basic: '#ff6b6b', runner: '#ffa06b', swarm: '#ff7fb0', heavy: '#f0508c', giant: '#ff3d3d', split: '#ff3d3d',
  summon: '#ff5fd0', jammer: '#ff2e63', shield: '#ff6b8a', jumble: '#ff4fa3', corrode: '#d04cff', scale: '#8f9bb5',
  charge: '#ff4d2e', stone: '#e0785c', gold: '#ffd84a', ghost: '#3fc6d6' };
const BEST_KEY = 'shape-defense-best';
const THEME_KEY = 'shape-defense-theme';
const TEST_KEY = 'shape-defense-test';     // 테스트 모드의 마지막 체크 설정
const TUNE_KEY = 'shape-defense-tune';     // 테스트 모드의 수치 조절: 기본값과 다른 값만 { 코드 이름: 값 } (T17d)
const PICK_KEY = 'shape-defense-pick';     // 새 게임에서 마지막으로 고른 시작 무기 5종 (고른 순서)
const OPTS_KEY = 'shape-defense-opts';     // 설정 창의 켬/끔 (JSON, 없는 값은 켬)
const OPTS = [{ k: 'spdTip', name: '배속 추천' }, { k: 'partTip', name: '파츠·증강 추천' }, { k: 'askUp', name: '강화 알림' }, { k: 'askPart', name: '파츠 장착 알림' }, { k: 'askGen', name: '생성 알림' }, { k: 'blkTip', name: '블록 대처 시범' }];   // 알림 셋: 다음 웨이브 확인 창의 조건 (사용자 2026-12-16)   // 설정 창의 줄 (T13d 배속 추천, T13g 파츠 추천, 증강 추천도 이 줄 2026-12-13)

/* ---------- 테마 ---------- */
// v: :root의 CSS 변수, cv: 전장(canvas)에서 쓰는 색, wc: 무기 색 (없으면 원래 색)
const BLUE_V = {
  bg: '#1b3a72', panel: '#23498a', 'panel-2': '#2c569f', line: 'rgba(190, 215, 255, .28)', ink: '#e9f0ff', dim: '#b4c6e6',
  accent: '#ffd166', 'accent-ink': '#ffd166', 'on-accent': '#1c1503', danger: '#ff5d5d', ok: '#7af0c1',
  g0: '#aab6cc', g1: '#5cb8ff', g2: '#c48bff', g3: '#ffa63d', backdrop: '#132c5a',
  shade: 'rgba(0, 0, 0, .18)', overlay: 'rgba(10, 24, 54, .78)', toast: 'rgba(22, 48, 98, .92)', shadow: '#000',
  hatch: 'rgba(255, 255, 255, .07)', sheen: 'rgba(255, 244, 214, .55)', melt: '#ffb37a', 'melt-fill': '#ff9f5a', ember: '#ff3d2e',
  'shard-ink': '#ffd35a',                   // 강화 조각 숫자 글자 (T14b)
  gold: '#ffd84a', 'on-gold': '#1c1503',   // 황금체와 티켓 (전설 등급의 주황과 헷갈리지 않는 노란 금색), 그 위 글자
  crate: '#d9ad74',                          // 보급 상자 (나무색. 도움말 글자)
  ghost: '#7fe3ec',                          // 망령체 (도움말 글자. 등급 파랑·--ok 초록과 다른 청록)
  'evo-glow': '30%', 'evo-sh': '70%',        // 진화·스킬 버튼의 문장 뒤 빛 진하기, 문장 그림자 (밝은 테마는 13%·0%, T15f)
};
const BLUE_CV = {
  grid: 'rgba(150,190,255,.10)', lane: 'rgba(150,190,255,.32)', base: 'rgba(122,240,193,.8)', turret: '#7af0c1',
  dmgStroke: '6,13,30', dmgBig: '255,209,102', dmg2: '255,160,90', dmg3: '255,224,130', dmgN: '233,240,255',
  bossTxt: '#ffd0d0', bossLine: 'rgba(255,255,255,.7)', hit: 'rgba(255,255,255,.8)', fence: 'rgba(255,230,120,.85)',
  gold: '#ffd84a', goldA: '#fff3b0', goldB: '#ffc928',   // 황금: 선과 글자, 몸의 밝은 쪽, 어두운 쪽
  crate: '#c39561', crateD: '#6e4a26', crateL: '#ecd2a6', wing: '#f7f3ea',   // 보급 상자: 나무, 짙은 나뭇결과 테두리, 밝은 면, 날개
  stone: '#b8ab95',   // 굳은 칸(석화체): 테두리, 돌 그림, 빗금 (일반 등급의 푸른 회색과 다른 따뜻한 회갈색)
  ghost: '#8feaf2', ghostN: '170,240,246', ghostB: '#c4f7fb',   // 망령 (T13a): 판의 안개와 테두리, 회복 숫자, 이어진 무기의 탄·빔 (창백한 청록)
};
// 밝은 테마는 무기 색을 더 어둡게 (바탕과 겹쳐 보이지 않도록)
const LIGHT_WC = { blaster: '#0a9fc4', shotgun: '#d99400', laser: '#d8409f', pulse: '#12a579', mortar: '#e56a1f', tesla: '#7257e0', rail: '#4a5568', acid: '#5f9e12' };
const DARK_CV = (rgb, g, l) => Object.assign({}, BLUE_CV, { grid: `rgba(${rgb},${g})`, lane: `rgba(${rgb},${l})` });
const THEMES = [
  { id: 'paper', name: '밝은 종이', scheme: 'light',
    v: Object.assign({}, BLUE_V, { bg: '#eef1f5', panel: '#ffffff', 'panel-2': '#e3e8ef', line: 'rgba(30,50,90,.22)', ink: '#1c2740', dim: '#5b6a85',
      accent: '#e09a00', 'accent-ink': '#8a5600', 'on-accent': '#1c1503', ok: '#0f9d76', danger: '#e03a3a',
      g0: '#6b7688', g1: '#1f7fe0', g2: '#8a4be0', g3: '#e07a00', backdrop: '#d9dee6',
      shade: 'rgba(30, 50, 90, .07)', overlay: 'rgba(28, 39, 64, .55)', toast: 'rgba(255, 255, 255, .97)', shadow: '#fff',
      hatch: 'rgba(30, 50, 90, .07)', sheen: 'rgba(255, 255, 255, .95)', melt: '#b4540a', 'melt-fill': '#e5731a', ember: '#d4260f', 'shard-ink': '#8f6200', gold: '#9a7300', 'on-gold': '#ffffff', crate: '#8a5a2b', ghost: '#0f8c9c', 'evo-glow': '13%', 'evo-sh': '0%' }),
    cv: { grid: 'rgba(30,50,90,.09)', lane: 'rgba(30,50,90,.26)', base: 'rgba(15,157,118,.9)', turret: '#0f9d76',
      dmgStroke: '255,255,255', dmgBig: '184,100,0', dmg2: '196,70,10', dmg3: '154,106,0', dmgN: '28,39,64',
      bossTxt: '#a01c1c', bossLine: 'rgba(28,39,64,.7)', hit: 'rgba(255,190,60,.75)', fence: 'rgba(190,120,0,.95)',
      gold: '#9a7300', goldA: '#ffe680', goldB: '#e8b400',
      crate: '#c08a52', crateD: '#5e3a18', crateL: '#e8c793', wing: '#ffffff', stone: '#83745f',
      ghost: '#128fa0', ghostN: '12,128,143', ghostB: '#5fb0bd' },
    wc: LIGHT_WC },
  { id: 'sand', name: '모래', scheme: 'light',
    v: Object.assign({}, BLUE_V, { bg: '#f3ecdd', panel: '#fffaf0', 'panel-2': '#e9dfc9', line: 'rgba(80,55,20,.24)', ink: '#3a2f1f', dim: '#76664d',
      accent: '#0e7a73', 'accent-ink': '#0a5f59', 'on-accent': '#fffaf0', ok: '#2a8a4a', danger: '#c93a2e',
      g0: '#77705f', g1: '#1f7fe0', g2: '#8a4be0', g3: '#d9740a', backdrop: '#e4d9c1',
      shade: 'rgba(80, 55, 20, .07)', overlay: 'rgba(58, 47, 31, .55)', toast: 'rgba(255, 250, 240, .97)', shadow: '#fffaf0',
      hatch: 'rgba(80, 55, 20, .07)', sheen: 'rgba(255, 255, 255, .95)', melt: '#a14a0c', 'melt-fill': '#d9731c', ember: '#d4260f', 'shard-ink': '#8f6200', gold: '#9a7300', 'on-gold': '#ffffff', crate: '#8a5a2b', ghost: '#0f8c9c', 'evo-glow': '13%', 'evo-sh': '0%' }),
    cv: { grid: 'rgba(80,55,20,.09)', lane: 'rgba(80,55,20,.26)', base: 'rgba(42,138,74,.9)', turret: '#2a8a4a',
      dmgStroke: '255,250,240', dmgBig: '184,100,0', dmg2: '196,70,10', dmg3: '154,106,0', dmgN: '58,47,31',
      bossTxt: '#a01c1c', bossLine: 'rgba(58,47,31,.7)', hit: 'rgba(255,190,60,.75)', fence: 'rgba(190,120,0,.95)',
      gold: '#9a7300', goldA: '#ffe680', goldB: '#e8b400',
      crate: '#c08a52', crateD: '#5e3a18', crateL: '#e8c793', wing: '#ffffff', stone: '#83745f',
      ghost: '#128fa0', ghostN: '12,128,143', ghostB: '#5fb0bd' },
    wc: LIGHT_WC },
  { id: 'sky', name: '하늘', scheme: 'light',
    v: Object.assign({}, BLUE_V, { bg: '#e3effb', panel: '#ffffff', 'panel-2': '#d3e4f6', line: 'rgba(22,48,79,.22)', ink: '#16304f', dim: '#52708f',
      accent: '#c2255c', 'accent-ink': '#a01b49', 'on-accent': '#ffffff', ok: '#0f9d76', danger: '#e03a3a',
      g0: '#66768c', g1: '#1f7fe0', g2: '#8a4be0', g3: '#e07a00', backdrop: '#cfe1f3',
      shade: 'rgba(22, 48, 79, .07)', overlay: 'rgba(22, 48, 79, .55)', toast: 'rgba(255, 255, 255, .97)', shadow: '#fff',
      hatch: 'rgba(22, 48, 79, .07)', sheen: 'rgba(255, 255, 255, .95)', melt: '#b4540a', 'melt-fill': '#e5731a', ember: '#d4260f', 'shard-ink': '#8f6200', gold: '#9a7300', 'on-gold': '#ffffff', crate: '#8a5a2b', ghost: '#0f8c9c', 'evo-glow': '13%', 'evo-sh': '0%' }),
    cv: { grid: 'rgba(22,48,79,.09)', lane: 'rgba(22,48,79,.26)', base: 'rgba(15,157,118,.9)', turret: '#0f9d76',
      dmgStroke: '255,255,255', dmgBig: '184,100,0', dmg2: '196,70,10', dmg3: '154,106,0', dmgN: '22,48,79',
      bossTxt: '#a01c1c', bossLine: 'rgba(22,48,79,.7)', hit: 'rgba(255,190,60,.75)', fence: 'rgba(190,120,0,.95)',
      gold: '#9a7300', goldA: '#ffe680', goldB: '#e8b400',
      crate: '#c08a52', crateD: '#5e3a18', crateL: '#e8c793', wing: '#ffffff', stone: '#83745f',
      ghost: '#128fa0', ghostN: '12,128,143', ghostB: '#5fb0bd' },
    wc: LIGHT_WC },
  { id: 'navy', name: '짙은 남색',
    v: Object.assign({}, BLUE_V, { bg: '#0e1c3a', panel: '#13264d', 'panel-2': '#1a3263', line: 'rgba(150,190,255,.18)', dim: '#93a8cf',
      backdrop: '#081226', overlay: 'rgba(4, 10, 26, .8)', toast: 'rgba(14, 28, 58, .94)' }),
    cv: BLUE_CV },
  { id: 'charcoal', name: '차콜',
    v: Object.assign({}, BLUE_V, { bg: '#222428', panel: '#2c2f35', 'panel-2': '#373b43', line: 'rgba(255,255,255,.16)', dim: '#a9afba',
      backdrop: '#17181b', overlay: 'rgba(8, 9, 11, .8)', toast: 'rgba(26, 28, 32, .94)' }),
    cv: DARK_CV('255,255,255', '.06', '.20') },
];
const DEF_THEME = THEMES.find(t => t.id === 'paper');   // 기본 테마
let theme = DEF_THEME;
let TC = Object.assign({ bg: DEF_THEME.v.bg }, DEF_THEME.cv);   // 지금 테마의 전장 색
const WC0 = {}; for (const t in C.WEAPONS) WC0[t] = C.WEAPONS[t].color;   // 무기 원래 색

let mode = 'start';            // start | play | pause | over
let sel = null;                // 고른 것: {from:'inv', i} 또는 {from:'slot', k}
let wmodal = -1, wpick = -1;   // 무기 창이 열린 칸, 그 안에서 파츠를 고르는 중인 칸
let bmodal = false;            // 기지 창
let evoK = -1;                 // 진화 창이 열린 칸
let swK = -1, swT = null;      // 무기 교체 창이 열린 칸, 고른 종류 (T13f)
let skK = -1, skSel = null, skGot = null, skAsk = null;   // 스킬 창: 칸, 고른 노드 id, 방금 찍은 노드 id, 택일 확인 중인 노드 id
let skBr = -1, skAnim = 0, skOv = -1;                  // 스킬 창의 가지 (-1 첫 화면, T37), 다음 그리기에 화면이 바뀌는 연출
const skMem = new WeakMap();                // 무기별로 마지막에 찍은 노드 id. 무기 객체에 묶여 칸을 옮겨도 따라가고, Core.S 에는 남지 않는다
let skFx = null;                // 강화로 스킬 포인트를 받은 연출 {w, S, t0, D}. 끝나면 스킬 창이 뜬다. 그동안 누름을 받지 않는다 (T14a)
let skIntro = false, skOpenAt = 0;   // 다음 그리기에 스킬 창이 떠오르며 나타남, 그렇게 뜬 때 (0.4초 동안, 그리고 그 전에 시작한 누름은 찍기·노드를 받지 않는다)
let downAt = 0;                 // 마지막 누름이 시작한 때
const ptrs = new Set();         // 지금 화면에 닿아 있는 손가락 (닿아 있는 동안에는 창을 바꾸지 않는다)
let meltMode = false, meltAllArm = false;   // 대장간의 용해로 탭이 열림, 모두 분해 확인
let fTab = 'w', fK = -1;       // 대장간을 다시 열 때의 탭(무기 w, 기지 b, 용해로 m)과 무기 칸
const meltSet = new Set();   // 용해로 모드에서 고른 인벤토리 칸 (여러 개)
let augSel = -1, augRep = -1, augSkip = false, augIntro = false;   // 증강 비교 창: 고른 선택지, 교체할 칸, 건너뛰기 확인, 처음 뜨는 연출
let lastUp = null;             // 무기 창 안의 강화 결과 표시
let augOpen = false;           // 대장간 카드의 증강 목록이 펼쳐짐 (T16d)
let prepAsk = false, askMute = false;   // 다음 웨이브 확인 창 (아직 할 수 있는 것이 있을 때, askList), 창 안의 '알림창 띄우지 않기' 표시
let confirmDrop = false, dropArmI = -1, dropArmAt = 0, armWhat = 'melt';   // armWhat: 무장한 버튼 (melt)
let downOnBtn = true;                       // 마지막 누름이 버튼 위에서 시작했는가 (아니면 그 뒤에 생긴 버튼이 받는 click은 무시한다)
const incoming = new WeakSet();             // 보스 보상이 날아오는 중인 물건: 도착할 때까지 칸 안을 숨긴다   // 분해: 첫 번째 누름으로 무장하고 두 번째에 실행한다. 3초가 지나면 풀린다
let eqFx = null;               // 장착 직후 보여 줄 효과 {k: 칸 번호 또는 'base', g: 등급}
let msg = '', msgWarn = false, msgUntil = 0, newCell = -1;
let wpickNew = -1, wpickAt = 0;  // 파츠 고르기 창에서 비교 중인 인벤토리 칸
let augOpenAt = 0, shownAug = null, lastRec = null, newRec = false;
let speed = 1, spdLock = false;   // 배속. 잠금 2배(spdLock)가 아니면 웨이브를 막을 때 1배로 돌아간다 (사용자 2026-12-05)
const SPD_LK = '<svg viewBox="0 0 10 12" width="9" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.700 5.500V3.800a2.300 2.300 0 0 1 4.600 0v1.700"/><rect x="1.200" y="5.500" width="7.600" height="5.400" rx="1.200" fill="currentColor" stroke="none"/></svg>';
function speedSet(v, lock) {
  speed = v; spdLock = !!lock;
  spdBtn.innerHTML = (spdLock ? SPD_LK : '') + v + '배';
  spdBtn.classList.toggle('on', v === 2); spdBtn.classList.toggle('lk', spdLock);
  spdBtn.setAttribute('aria-label', '게임 속도 ' + v + '배' + (spdLock ? ' 잠금' : ''));
}
let abKey = '';                  // 지금 떠 있는 보스 능력 예고 칩의 식별 값 (바뀔 때만 다시 만든다)
const RM = matchMedia('(prefers-reduced-motion: reduce)');   // 움직임 줄이기
let drag = null, suppressClick = 0, needRender = false;   // 끌어서 옮기기
let pauseView = '';              // 일시정지 화면의 하위 화면: '' | confirm
let testTune = false, tuneArm = false, tuneOut = '';   // 테스트 창의 수치 조절 페이지, 기본값 되돌리기를 한 번 눌렀는가, 복사하지 못한 내보내기 글 (T17d)
let testView = false, testMsg = '', testBossPick = false;   // 테스트 창 (열려 있는 동안 mode 는 pause), 방금 한 일, 보스 고르기 목록이 열렸는가
let helpFrom = '';               // 도움말을 연 화면: '' | start | pause (뒤로를 누르면 그 화면으로 돌아간다)
let helpPg = -1, helpW = 'blaster', helpB = 'giant';   // 도움말 페이지(-1 목차, 0~4 묶음 HELP_PG), 무기·적 페이지에서 고른 무기와 보스 (T16a, 다시 열면 목차부터)
let optsFrom = '';               // 설정 창을 연 화면 (도움말과 같다)
let pactView = false, pactResume = false, bannerUntil = 0;   // 맺은 거래 보기 창, 닫을 때 게임을 이어갈지, 완료 배너가 사라질 시각
const PACT_LINES = ['원하는 것을 주지. 대신 그만한 것을 내놓아라.', '저울은 한쪽으로만 기울지 않는다. 골라라.', '공짜는 없다. 무엇을 걸겠나?', '힘을 원하나? 값은 네가 치른다.'];   // 천칭이 건네는 말
let pactLine = PACT_LINES[0];
let pactSel = -1, pactSkip = false, pactOpenAt = 0, shownPact = null, pactIntro = false;   // 천칭의 거래 창: 고른 카드, 건너뛰기 확인, 열린 시각
let lastRes = null;              // 게임 오버 때 남기는 무기별 결과
let partSwap = null, pswapAt = 0;   // 가득 찬 무기에 파츠를 넣을 때: {i: 인벤토리 칸, k: 무기 칸, sel: 고른 교체 대상}
let best = loadBest();
let opts = loadOpts();
let sc = 1, dpr = 1;

/* ---------- 소리 (파일 없이 합성) ---------- */
const MUTE_KEY = 'shape-defense-mute';
const Snd = (function () {
  let ac = null, master = null, noise = null, muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  const lastAt = {};
  function ensure() {            // 브라우저 정책상 누르는 동작 안에서만 소리를 켤 수 있다
    try {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
        const len = Math.floor(ac.sampleRate * 0.5); noise = ac.createBuffer(1, len, ac.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
    } catch (e) { ac = null; }
  }
  function tone(type, f0, f1, dur, vol, delay) {
    const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
  }
  function hiss(dur, vol, freq, q, type, delay) {
    const t = ac.currentTime + (delay || 0), src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; f.type = type || 'lowpass'; f.frequency.value = freq; f.Q.value = q || 0.7;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + dur + 0.03);
  }
  const seq = (type, notes, dur, vol, gap) => notes.forEach((f, i) => tone(type, f, f, dur, vol, gap * i));
  function pad(type, f, dur, vol, delay, att) {   // 천천히 차올라 길게 사라지는 음 (부드러운 끝맺음)
    const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain(), a = att || 0.05;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
  }
  // 서서히 커지다 끝에서 끊기는 소리. 저역 필터가 함께 열린다. type 이 'noise' 면 걸러 낸 잡음
  function swell(type, f0, f1, dur, vol, lp0, lp1) {
    const t = ac.currentTime, f = ac.createBiquadFilter(), g = ac.createGain();
    let o;
    if (type === 'noise') { o = ac.createBufferSource(); o.buffer = noise; o.loop = true; }
    else { o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); }
    f.type = 'lowpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(lp0, t); f.frequency.exponentialRampToValueAtTime(lp1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.92); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.1);
  }
  // 진화: 낮은 울림이 T초 동안 차오르다 "쿵" (톱니파 배음이 있어 휴대폰 스피커에서도 들린다), 묵직한 여운
  const evoSnd = (T) => () => {
    swell('sawtooth', 52, 66, T, 0.08, 160, 560); swell('sine', 104, 132, T, 0.05, 2000, 2000); swell('noise', 0, 0, T, 0.09, 170, 650);
    tone('sine', 150, 40, 0.55, 0.34, T); tone('triangle', 96, 45, 0.35, 0.16, T);
    hiss(0.3, 0.22, 600, 0.7, 'lowpass', T); hiss(0.07, 0.05, 2400, 1, 'bandpass', T);
    tone('sine', 73.4, 73.4, 1.1, 0.09, T + 0.04); tone('sine', 110, 110, 0.9, 0.05, T + 0.04);
  };
  // [최소 간격(ms), 재생 함수]
  const DEF = {
    blaster: [70, () => tone('square', 880, 420, 0.06, 0.045)],
    spray: [45, () => { tone('square', 150, 62, 0.045, 0.05); hiss(0.035, 0.07, 1300, 0.9, 'lowpass'); }],                                   // 난사: 짧고 낮은 "두두두"
    rack: [200, () => { hiss(0.03, 0.13, 3200, 2.5, 'bandpass'); tone('square', 1900, 1100, 0.025, 0.03); hiss(0.045, 0.15, 2100, 2, 'bandpass', 0.085); tone('square', 1250, 680, 0.035, 0.04, 0.085); tone('triangle', 240, 140, 0.07, 0.07, 0.085); }],   // 재장전 끝: 철컥
    fizz: [150, () => { hiss(0.14, 0.07, 1500, 1.2, 'bandpass'); tone('triangle', 420, 260, 0.06, 0.03); }],   // 과열 헛방 (T47g): 칙 하고 김 빠지는 소리
    shotgun: [110, () => { hiss(0.09, 0.13, 1800); tone('sine', 160, 70, 0.08, 0.1); }],
    laser: [120, () => tone('sawtooth', 1400, 300, 0.16, 0.045)],
    pulse: [140, () => tone('sine', 260, 70, 0.2, 0.13)],
    mortar: [120, () => tone('sine', 140, 55, 0.14, 0.15)],
    tesla: [100, () => { hiss(0.07, 0.09, 3500, 3, 'bandpass'); tone('square', 1700, 900, 0.05, 0.025); }],
    rail: [150, () => tone('triangle', 2100, 1700, 0.025, 0.012)],                                            // 조준: 작게 딸깍
    railfire: [110, () => { hiss(0.03, 0.2, 5200, 0.7, 'highpass'); hiss(0.07, 0.24, 2300, 0.9, 'bandpass'); tone('sine', 165, 44, 0.22, 0.22); tone('triangle', 110, 46, 0.14, 0.09); hiss(0.18, 0.06, 1500, 0.7, 'lowpass', 0.1); hiss(0.24, 0.03, 900, 0.7, 'lowpass', 0.23); }],   // 저격: 짧고 날카로운 "탕" (잡음 터짐 + 낮은 쿵 + 짧은 메아리)
    railtw: [70, () => { hiss(0.025, 0.13, 6200, 0.7, 'highpass'); hiss(0.05, 0.15, 3000, 0.9, 'bandpass'); tone('sine', 220, 62, 0.15, 0.15); hiss(0.14, 0.04, 1700, 0.7, 'lowpass', 0.08); }],   // 이중 저격: 조금 가볍고 높은 "탕" (주 저격 바로 뒤)
    malock: [40, () => { tone('sine', 1900, 1900, 0.045, 0.045); tone('sine', 2850, 2850, 0.035, 0.03, 0.03); }],   // 다중 조준: 꺾쇠가 붙음 "삐빅"
    mavolley: [150, () => { for (let i = 0; i < 4; i++) hiss(0.035, 0.1, 4600 + 500 * i, 0.8, 'highpass', 0.02 * i); tone('sawtooth', 2200, 380, 0.14, 0.025); }],   // 다중 조준: 한꺼번에 쏨 (탕 위에 겹친 "츠츠츠")
    cycle: [160, () => { hiss(0.025, 0.1, 3000, 2.5, 'bandpass', 0.06); tone('square', 1700, 1050, 0.02, 0.025, 0.06); hiss(0.035, 0.12, 1900, 2, 'bandpass', 0.15); tone('square', 1150, 620, 0.03, 0.035, 0.15); }],   // 연속 사냥: 노리쇠 "철컥" (탕 바로 뒤에)
    acid: [170, () => { tone('sine', 380, 520, 0.08, 0.035); hiss(0.06, 0.04, 1500, 1.2, 'bandpass'); }],       // 던지는 소리
    splat: [90, () => { hiss(0.13, 0.06, 900, 1, 'lowpass'); tone('sine', 260, 120, 0.1, 0.035); }],          // 웅덩이에 철퍽
    boom: [90, () => { hiss(0.28, 0.2, 500, 0.6); tone('sine', 90, 40, 0.25, 0.17); }],
    nuke: [160, () => { tone('sine', 120, 26, 0.95, 0.26); hiss(0.8, 0.24, 360, 0.5); tone('triangle', 64, 30, 0.7, 0.1, 0.04); hiss(0.12, 0.08, 2600, 1, 'highpass'); }],   // 핵탄두: 낮고 긴 굉음
    rain: [600, () => { hiss(1.4, 0.06, 5200, 0.6, 'highpass'); hiss(1.2, 0.05, 900, 0.8, 'bandpass', 0.1); }],                              // 산성비: 쏴아 하는 빗소리
    crack: [140, () => { hiss(0.02, 0.15, 4200, 1.2, 'highpass', 0.03); hiss(0.05, 0.12, 2600, 3, 'bandpass', 0.04); tone('triangle', 1500, 700, 0.05, 0.03, 0.04); }],   // 균열: 금 간 몸이 쩍 갈라지는 소리 (탕 바로 뒤)
    mkslide: [200, () => tone('sine', 880, 1480, 0.12, 0.025)],                                                    // 표식 이전: 레이저가 다음 표적으로 옮겨 가는 작은 소리
    thunder: [110, () => { hiss(0.06, 0.2, 3800, 0.8, 'highpass'); tone('square', 2200, 260, 0.07, 0.035); hiss(0.55, 0.13, 280, 0.6, 'lowpass', 0.025); tone('sine', 78, 38, 0.45, 0.11, 0.02); }],   // 낙뢰: 날카롭게 찢는 소리와 낮은 우르릉
    ball: [300, () => { tone('sawtooth', 120, 180, 0.35, 0.03); hiss(0.3, 0.05, 2600, 4, 'bandpass'); }],                                   // 구전: 낮게 웅웅거리는 소리
    zap: [150, () => { hiss(0.18, 0.18, 3000, 1.5, 'bandpass'); tone('square', 1400, 120, 0.2, 0.05); tone('sine', 110, 45, 0.3, 0.12); }],      // 쌍구전 폭발: 지지직 터지는 소리
    air: [400, () => { swell('noise', 0, 0, 0.95, 0.05, 160, 700); swell('sawtooth', 52, 64, 0.95, 0.018, 120, 380); tone('sine', 1500, 520, 0.5, 0.03, 0.85); tone('sine', 1180, 430, 0.5, 0.018, 0.9); }],   // 공습: 다가오는 폭격기 소리, 떨어지는 휘파람
    kill: [70, () => tone('triangle', 520, 880, 0.05, 0.05)],
    homer: [200, () => { hiss(0.03, 0.2, 4200, 1.4, 'highpass'); tone('triangle', 1900, 1300, 0.04, 0.07); tone('sine', 520, 1700, 0.7, 0.035, 0.05); }],   // 홈런 (T33f): 딱! 하고 멀리 날아가는 휘파람
    bosskill: [300, () => { hiss(0.5, 0.28, 400, 0.6); seq('triangle', [392, 523, 659, 784], 0.16, 0.12, 0.08); }],
    bossdie: [300, () => {                                                                                                // 보스 처치: 묵직한 폭발, 깨지는 소리, 뒤따르는 하강음
      tone('sine', 150, 38, 0.7, 0.3); tone('sawtooth', 220, 50, 0.4, 0.1); hiss(0.6, 0.3, 700, 0.6);
      hiss(0.22, 0.16, 5200, 1, 'highpass', 0.03); tone('square', 1500, 300, 0.18, 0.05, 0.02);
      seq('triangle', [784, 659, 523, 392], 0.2, 0.09, 0.09); tone('sine', 98, 49, 0.9, 0.14, 0.12);
    }],
    leak: [150, () => { tone('square', 120, 60, 0.25, 0.13); hiss(0.2, 0.12, 300); }],
    warn: [500, () => { for (let i = 0; i < 3; i++) { tone('square', 440, 440, 0.14, 0.07, i * 0.32); tone('square', 330, 330, 0.14, 0.07, i * 0.32 + 0.16); } }],
    alert: [300, () => { for (let i = 0; i < 2; i++) { tone('square', 880, 880, 0.07, 0.08, i * 0.12); tone('square', 660, 660, 0.07, 0.08, i * 0.12 + 0.06); } }],   // 능력 예고: 짧고 높은 경보
    hitlock: [200, () => { tone('square', 140, 90, 0.12, 0.13); hiss(0.1, 0.16, 2500, 2, 'bandpass'); tone('triangle', 1200, 700, 0.1, 0.06, 0.05); }],   // 잠기는 철컹 소리
    hitjumble: [250, () => { for (let i = 0; i < 6; i++) hiss(0.035, 0.09, 1400 + 380 * ((i * 5) % 6), 2.2, 'bandpass', i * 0.045); tone('triangle', 520, 300, 0.2, 0.04, 0.02); }],   // 교란: 패를 섞는 사르륵
    hitstone: [200, () => { tone('sine', 110, 52, 0.28, 0.16); hiss(0.3, 0.12, 700, 0.9, 'bandpass', 0.01); hiss(0.12, 0.06, 3200, 1.5, 'highpass', 0.05); }],   // 석화: 묵직하게 굳고 돌가루
    smash: [100, () => { tone('triangle', 260, 80, 0.12, 0.14); hiss(0.22, 0.14, 1800, 1.1, 'bandpass', 0.005); hiss(0.1, 0.06, 4200, 1.5, 'highpass', 0.03); }],   // 망치로 돌을 깸: 딱 하고 부서지는 소리
    rally: [300, () => { for (const d of [0, 0.32]) { tone('sine', 150, 48, 0.34, 0.42, d); tone('triangle', 92, 50, 0.2, 0.16, d); hiss(0.09, 0.16, 520, 0.8, 'lowpass', d); } }],   // 결전의 북: 둥 둥 (T33n)
    unhook: [150, () => { hiss(0.03, 0.12, 2900, 2, 'bandpass'); tone('triangle', 784, 1175, 0.09, 0.05, 0.015); }],   // 걸린 블록을 줄에서 뗌: 탁 (T45)
    stonetap: [120, () => { tone('triangle', 180, 120, 0.07, 0.07); hiss(0.04, 0.05, 1600, 2, 'bandpass'); }],                                       // 굳은 칸은 안 움직임: 딱
    hitghost: [250, () => { tone('sine', 620, 880, 0.5, 0.06); tone('sine', 932, 660, 0.55, 0.04, 0.08); hiss(0.6, 0.05, 1200, 0.6, 'bandpass', 0.02); }],              // 망령: 서늘하게 오르내리는 두 음과 바람 소리
    cryst: [250, () => { tone('sine', 1760, 2093, 0.12, 0.022); tone('triangle', 2637, 2637, 0.16, 0.014, 0.05); }],                                 // 결정이 돋음: 맑은 딩 (T32a 임시)
    hitcorr: [200, () => { hiss(0.35, 0.16, 900, 1.2, 'bandpass'); tone('sawtooth', 160, 60, 0.35, 0.09); }],                                         // 녹아내리는 지글 소리
    clear: [800, () => { pad('triangle', 392, 0.45, 0.05, 0, 0.02); [523, 659, 784].forEach((f, i) => pad('sine', f, 1.2 - i * 0.12, 0.05 - i * 0.008, 0.13 + i * 0.045, 0.06)); pad('sine', 262, 1.3, 0.05, 0.13, 0.08); hiss(0.6, 0.012, 1100, 0.6, 'lowpass', 0.1); }],   // 웨이브를 막음: 내려앉는 음 뒤에 부드럽게 퍼지는 화음
    wave: [500, () => { seq('triangle', [523, 784], 0.16, 0.07, 0.09); hiss(0.25, 0.025, 1800, 0.7, 'lowpass'); }],                                  // 웨이브 시작: 가볍게 올라가는 두 음 (보스 경보보다 작게)
    tick: [300, () => { tone('square', 1760, 1760, 0.016, 0.022); tone('triangle', 880, 880, 0.035, 0.035); }],                                     // 다음 웨이브 초읽기: 작은 똑딱
    goldboss: [500, () => { seq('triangle', [784, 988, 1175, 1568], 0.18, 0.07, 0.08); seq('sine', [1568, 2093, 2637], 0.35, 0.028, 0.12); tone('triangle', 392, 392, 0.5, 0.05); }],   // 황금체 예고: 경보 대신 반짝이며 올라가는 음
    coinburst: [120, () => { for (let i = 0; i < 4; i++) tone('square', 1760 + i * 330, 1760 + i * 330, 0.03, 0.014, i * 0.022); }],                // 동전이 한꺼번에 터짐
    goldblk: [300, () => { tone('sine', 1568, 1568, 0.16, 0.03); tone('triangle', 2349, 2349, 0.22, 0.018, 0.06); }],                                 // 판에 황금 블록이 생김: 맑은 딩
    coin: [70, () => { tone('square', 1975, 1975, 0.03, 0.018); tone('triangle', 2637, 2637, 0.06, 0.02, 0.025); }],                                 // 동전이 재화 숫자에 닿음: 짤랑
    ticket: [300, () => { seq('triangle', [659, 880, 1319], 0.14, 0.07, 0.06); }],                                                                   // 황금 티켓을 씀
    crate: [500, () => { for (let i = 0; i < 4; i++) hiss(0.05, 0.05, 1100 + 200 * i, 1.4, 'bandpass', i * 0.085); tone('sine', 620, 820, 0.14, 0.025, 0.05); }],   // 보급 상자가 날아옴: 날갯짓 푸드덕
    cratedrop: [200, () => { tone('sine', 1100, 420, 0.3, 0.03); hiss(0.25, 0.03, 1800, 0.8, 'bandpass'); }],                                        // 떨구기: 짧게 떨어지는 휘익
    crateland: [200, () => { tone('sine', 150, 55, 0.2, 0.2); hiss(0.14, 0.13, 650, 0.8, 'lowpass'); tone('triangle', 330, 190, 0.07, 0.06, 0.01); }],   // 땅에 닿음: 나무 상자 쿵
    crateopen: [250, () => { hiss(0.05, 0.17, 2800, 2, 'bandpass'); tone('square', 950, 280, 0.06, 0.04); hiss(0.22, 0.13, 620, 0.7, 'lowpass', 0.02); [784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.12, 0.07, 0.08 + i * 0.06)); }],   // 깨짐: 나무가 쩍 갈라지고 반짝
    dash: [300, () => { hiss(0.34, 0.2, 700, 0.8); tone('sawtooth', 240, 70, 0.3, 0.07); tone('sine', 90, 45, 0.3, 0.12, 0.05); }],                   // 돌격체 돌진: 휙 하고 밀고 내려오는 소리
    gen: [40, () => seq('triangle', [988, 1319], 0.1, 0.1, 0.07)],
    ok: [30, () => seq('triangle', [523, 659, 784], 0.1, 0.12, 0.06)],
    fail: [30, () => tone('sawtooth', 220, 110, 0.22, 0.07)],
    hrun: [200, () => tone('triangle', 784, 1175, 0.09, 0.05)],       // 꾹 누르기: 빛이 가득 차 반복이 시작됨 (T14c)
    hgen: [70, () => tone('triangle', 1175, 1319, 0.05, 0.045)],      // 반복 중의 생성·강화 성공·실패: 짧고 작게 (겹치지 않게)
    hok: [70, () => seq('triangle', [659, 880], 0.06, 0.07, 0.035)],
    hfail: [90, () => tone('triangle', 247, 196, 0.05, 0.03)],
    aug: [200, () => seq('sine', [523, 659, 784, 1047], 0.5, 0.08, 0.05)],
    hero: [200, () => seq('triangle', [880, 1175, 1568], 0.16, 0.08, 0.05)],   // 영웅 파츠가 나옴: 전설 차임보다 한 단계 낮게
    legend: [300, () => { seq('triangle', [1047, 1319, 1568, 2093], 0.2, 0.09, 0.055); seq('sine', [2093, 2637], 0.3, 0.05, 0.14); }],
    pact: [600, () => { tone('sine', 98, 92, 1.1, 0.16); tone('sine', 196, 190, 0.9, 0.07, 0.03); tone('triangle', 294, 290, 0.7, 0.035, 0.05); hiss(0.45, 0.07, 260, 0.8, 'lowpass', 0.02); }],   // 거래 완료: 낮고 묵직한 울림
    pick: [40, () => seq('triangle', [784, 1175], 0.14, 0.1, 0.08)],
    equip: [40, () => tone('triangle', 330, 520, 0.07, 0.1)],
    tap: [30, () => tone('triangle', 660, 660, 0.03, 0.05)],
    drop: [40, () => tone('triangle', 300, 150, 0.1, 0.08)],
    melt: [40, () => { hiss(0.25, 0.11, 900, 1); tone('sawtooth', 300, 90, 0.25, 0.05); }],
    over: [500, () => seq('triangle', [392, 330, 262, 196], 0.3, 0.14, 0.22)],
    evolve: [400, evoSnd(0.95)],                                                                            // 진화 (쿵: 1.5초 중 63%)
    evolveq: [400, evoSnd(0.38)],                                                                           // 진화, 움직임 줄이기 (0.6초)
    rewpop: [150, () => seq('triangle', [659, 988], 0.12, 0.08, 0.06)],   // 보스 보상이 떠오름
    rewland: [60, () => tone('triangle', 520, 780, 0.09, 0.09)],          // 인벤토리에 닿음
    dare: [600, () => { tone('sine', 62, 44, 1.5, 0.24); tone('sawtooth', 93, 70, 1.1, 0.035, 0.1); hiss(1.5, 0.09, 520, 0.7, 'lowpass', 0.1); tone('sine', 110, 46, 0.5, 0.26, 0.62); hiss(0.18, 0.16, 300, 0.8, 'lowpass', 0.62); }],   // 도전 창: 낮은 으르렁과 불길, 제목에 쿵
    dareok: [300, () => { hiss(1.1, 0.2, 900, 0.6, 'lowpass'); tone('sine', 130, 40, 0.9, 0.26); tone('sawtooth', 110, 220, 0.5, 0.05); }],   // 도전을 받음: 불길이 솟음
    vtick: [30, () => { hiss(0.018, 0.13, 3400, 2.4, 'bandpass'); tone('square', 1500, 900, 0.016, 0.026); }],            // 금고 다이얼: 딸깍
    vlock: [200, () => { hiss(0.03, 0.2, 2600, 2, 'bandpass'); tone('square', 820, 420, 0.04, 0.05); hiss(0.06, 0.24, 1300, 1.4, 'bandpass', 0.09); tone('triangle', 210, 90, 0.14, 0.2, 0.09); }],   // 잠금이 풀림: 철컥
    vopen: [300, () => { hiss(0.34, 0.12, 900, 0.7, 'lowpass'); tone('sine', 120, 58, 0.3, 0.16); }],                       // 문이 열림: 묵직하게
    chflip: [40, () => { hiss(0.08, 0.07, 2600, 0.8, 'bandpass'); tone('triangle', 520, 700, 0.06, 0.05, 0.06); }],         // 보상 카드를 뒤집음
    cx1: [60, () => { tone('triangle', 392, 523, 0.2, 0.07); hiss(0.1, 0.05, 1800, 1.2, 'bandpass'); }],                    // 카드 틈의 빛이 파랑으로
    cx2: [60, () => { tone('triangle', 523, 698, 0.24, 0.08); tone('sine', 1047, 1397, 0.2, 0.03); hiss(0.12, 0.06, 2200, 1.2, 'bandpass'); }],   // 보라로
    cx3: [60, () => { tone('triangle', 698, 988, 0.3, 0.09); tone('sine', 1397, 1976, 0.24, 0.035); swell('sawtooth', 65, 98, 2.1, 0.07, 160, 900); swell('noise', 0, 0, 2.1, 0.07, 200, 1500); }],   // 주황으로, 차오르다 터진다
    leap: [500, () => { tone('sine', 330, 784, 0.75, 0.05); tone('triangle', 1047, 1047, 0.3, 0.07, 0.82); tone('sine', 1568, 1568, 0.4, 0.035, 0.86); }],   // 웨이브를 건너뜀
    skill: [60, () => seq('triangle', [659, 988], 0.12, 0.09, 0.06)],
    swap: [300, () => { hiss(0.22, 0.05, 1500, 1.1, 'bandpass'); seq('triangle', [392, 587, 880], 0.12, 0.08, 0.07); }],   // 무기 교체
  };
  function play(name) {
    if (!ac || muted || ac.state !== 'running') return;
    const d = DEF[name]; if (!d) return;
    const now = performance.now();
    if (lastAt[name] && now - lastAt[name] < d[0]) return;
    lastAt[name] = now;
    try { d[1](); } catch (e) { /* 소리 실패는 무시 */ }
  }
  return {
    ensure, play,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* 무시 */ }
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
  };
})();

/* ---------- 도우미 ---------- */
function loadBest() {   // wave 가 없는 예전 기록은 다른 방식의 기록이라 버린다(없는 것으로 친다)
  try { const o = JSON.parse(localStorage.getItem(BEST_KEY) || 'null'); if (o && typeof o.t === 'number' && typeof o.wave === 'number') return o; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return null;
}
// 더 좋은 기록: 웨이브가 크면, 같으면 플레이 시간이 짧으면
const beats = (a, b) => !b || a.wave > b.wave || (a.wave === b.wave && a.t < b.t);
function saveBest(o) { best = o; try { localStorage.setItem(BEST_KEY, JSON.stringify(o)); } catch (e) { /* 무시 */ } }
function applyTheme(th, save) {
  theme = th;
  const rs = document.documentElement.style;
  for (const k in th.v) rs.setProperty('--' + k, th.v[k]);
  rs.colorScheme = th.scheme || 'dark';
  for (let g = 0; g < 4; g++) GHEX[g] = th.v['g' + g];
  TC = Object.assign({ bg: th.v.bg }, th.cv);
  const tm = document.querySelector('meta[name="theme-color"]'); if (tm) tm.setAttribute('content', th.v.bg);   // 주소창, 상태 표시줄 색
  for (const t in WC0) C.WEAPONS[t].color = (th.wc && th.wc[t]) || WC0[t];   // 무기 색이 바뀌면 캐시된 능력치를 버린다
  C.GHOST.col = TC.ghostB;                    // 망령 블록과 이어진 무기의 탄·빔 색
  const S = C.S;
  if (S) { for (const w of S.slots) if (w) C.dirty(w); for (const it of S.inv) if (it && it.kind === 'w') C.dirty(it); }
  if (save) { try { localStorage.setItem(THEME_KEY, th.id); } catch (e) { /* 무시 */ } }
}
function loadOpts() {
  const o = {};
  try { const v = JSON.parse(localStorage.getItem(OPTS_KEY) || '{}'); if (v && typeof v === 'object') Object.assign(o, v); } catch (e) { /* 저장소를 못 쓰는 환경, 깨진 값 */ }
  for (const r of OPTS) if (typeof o[r.k] !== 'boolean') o[r.k] = true;
  return o;
}
function saveOpts() { try { localStorage.setItem(OPTS_KEY, JSON.stringify(opts)); } catch (e) { /* 무시 */ } }
function loadTheme() {
  try { const id = localStorage.getItem(THEME_KEY); const t = THEMES.find(x => x.id === id); if (t) return t; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return DEF_THEME;   // 저장된 것이 없거나 지금은 없는 테마면 기본으로
}
function fmtTime(t) { const s = Math.floor(t); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function fmt(n) {
  if (n >= 1e8) return (n / 1e8).toFixed(1) + '억';
  if (n >= 1e4) return (n / 1e4).toFixed(1) + '만';
  if (n >= 100) return String(Math.round(n));
  return n.toFixed(1);
}
function fmtDmg(n) {
  if (n >= 1e8) return (n / 1e8).toFixed(1) + '억';
  if (n >= 1e5) return Math.round(n / 1e4) + '만';
  return String(Math.max(1, Math.round(n)));   // 소수점 없이
}
function fmtInt(n) { if (n === Infinity) return '∞'; n = Math.floor(n); return n >= 1e5 ? fmt(n) : String(n); }   // ∞: 테스트 모드의 무한
const rgbaCache = {};
function rgba(hex, a) {
  a = Math.round(a * 32) / 32;   // 알파를 잘게 나눠 캐시가 끝없이 늘어나지 않게 한다
  const k = hex + a;
  if (rgbaCache[k]) return rgbaCache[k];
  const n = parseInt(hex.slice(1), 16);
  return (rgbaCache[k] = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`);
}
function say(text, warn, ms) {
  msg = text; msgWarn = !!warn; msgUntil = performance.now() + (ms || 2400);
  toastEl.innerHTML = text; toastEl.classList.toggle('warn', !!warn); toastEl.classList.add('show');
}
function banner(name) {
  bannerEl.innerHTML = `<i class="pb-flash"></i><i class="pb-ring"></i><div class="pb-band"><b class="pb-t">거래 완료</b><i class="pb-line"></i><span class="pb-n">${name}</span></div>`;
  bannerEl.classList.remove('show'); void bannerEl.offsetWidth; bannerEl.classList.add('show');
  bannerUntil = performance.now() + 1800;
}
function updateMark() {
  const S = C.S, n = S && S.pacts ? S.pacts.length : 0;
  if (n !== markN) { markN = n; markEl.hidden = !n; markEl.querySelector('b').textContent = n; }
  const low = !!S && S.enemies.some(e => e.boss && !e.dead && !e.cr);   // 보스 체력 막대 아래로 내려 앉는다
  if (low !== markLow) { markLow = low; markEl.classList.toggle('low', low); }
  pathSync();
}

// 무기 도형 (a: 채움·선 속성, c: 덧그린 선 색). 무기 그림과 진화 버튼의 문장이 함께 쓴다
function wShape(type, a, c) {
  switch (type) {
    case 'blaster': return `<polygon points="12,3 21,21 3,21" ${a}/>`;
    case 'shotgun': return `<polygon points="3,5 21,5 15,21 9,21" ${a}/><path d="M8.5 5l1.8 16M15.5 5l-1.8 16" stroke="${c}" stroke-width="1.2"/>`;
    case 'laser': return `<rect x="9" y="2" width="6" height="20" rx="1" ${a}/><path d="M12 5.5v13" stroke="${c}" stroke-width="1.6"/>`;
    case 'pulse': return `<circle cx="12" cy="12" r="9.5" ${a}/><circle cx="12" cy="12" r="4" fill="${c}"/>`;
    case 'mortar': return `<polygon points="6.5,19.5 13.5,4 18,6 11,21" ${a}/><path d="M3 21.5h18M14.5 12l5 9.5" stroke="${c}" stroke-width="1.9" stroke-linecap="round"/><circle cx="17.5" cy="2.8" r="1.6" fill="${c}"/>`;
    case 'tesla': return `<polygon points="14,2 5,13.5 11,13.5 9,22 19,9.5 13,9.5" ${a}/>`;
    case 'rail': return `<polygon points="12,2 15.5,10 15.5,22 8.5,22 8.5,10" ${a}/><path d="M12 8v11M3.5 17l5-3.5M20.5 17l-5-3.5" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'acid': return `<path d="M12 2.5C16.5 8 19 11.5 19 15a7 7 0 0 1-14 0c0-3.5 2.5-7 7-12.5z" ${a}/><circle cx="9.5" cy="15.5" r="1.9" fill="${c}"/>`;
  }
  return '';
}
// 무기 도형의 바깥 윤곽만 (덧그린 선 없이)
function wOutline(type, a) {
  switch (type) {
    case 'blaster': return `<polygon points="12,3 21,21 3,21" ${a}/>`;
    case 'shotgun': return `<polygon points="3,5 21,5 15,21 9,21" ${a}/>`;
    case 'laser': return `<rect x="9" y="2" width="6" height="20" rx="1" ${a}/>`;
    case 'pulse': return `<circle cx="12" cy="12" r="9.5" ${a}/>`;
    case 'mortar': return `<polygon points="6.5,19.5 13.5,4 18,6 11,21" ${a}/>`;
    case 'tesla': return `<polygon points="14,2 5,13.5 11,13.5 9,22 19,9.5 13,9.5" ${a}/>`;
    case 'rail': return `<polygon points="12,2 15.5,10 15.5,22 8.5,22 8.5,10" ${a}/>`;
    case 'acid': return `<path d="M12 2.5C16.5 8 19 11.5 19 15a7 7 0 0 1-14 0c0-3.5 2.5-7 7-12.5z" ${a}/>`;
  }
  return '';
}
function icon(type, size, evo) {
  const c = C.WEAPONS[type].color;
  const shape = (a) => wShape(type, a, c);
  const a = `fill="${c}" fill-opacity=".22" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"`;
  let p = shape(a);
  // 진화한 무기: 바깥에 한 겹 더 굵은 윤곽과 빛무리
  if (evo) p = `<g opacity=".6">${shape(`fill="none" stroke="${c}" stroke-width="5.2" stroke-linejoin="round"`)}</g>` + p;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"${evo ? ` class="evoic" style="--wc:${c};overflow:visible"` : ''}>${p}</svg>`;
}
const lvTxt = (o) => (o.evo ? '★+' : '+') + o.lv;   // 진화한 무기는 ★+단계

/* ---------- 파츠 그림 ---------- */
const FILL = 'fill="currentColor" stroke="none"';
const PICON = {
  dmg: '<path d="M12 2c3 3 4 6.5 4 10v8H8v-8c0-3.5 1-7 4-10z"/><path d="M8 16h8"/>',
  rate: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>',
  crit: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  critd: '<path d="M12 2l5 13-5 7-5-7z"/><path d="M12 2v20"/>',
  range: '<path d="M2 12h20M2 12l4-4M2 12l4 4M22 12l-4-4M22 12l-4 4"/><path d="M12 5v14" stroke-dasharray="2 3"/>',
  boss: '<circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6M10 7v6M7 10h6"/>',
  mob: `<path d="M4 9a10 10 0 0 1 16 0"/><path d="M20 9l-.4-4M20 9l-4 .4"/><path d="M3.5 20l2.5-5 2.5 5zM9.5 20l2.5-5 2.5 5zM15.5 20l2.5-5 2.5 5z" ${FILL}/>`,
  gold: `<path d="M12 2l10 10-10 10L2 12z"/><path d="M12 8l4 4-4 4-4-4z" ${FILL}/>`,
  exec: '<path d="M5 5h14l-7 15z"/><path d="M3 5h18"/>',
  first: '<path d="M2 12h12M10 7l5 5-5 5"/><path d="M20 4v16"/>',
  dbl: '<path d="M7 3c2 2 2.5 4 2.5 7v10h-5V10c0-3 .5-5 2.5-7zM17 3c2 2 2.5 4 2.5 7v10h-5V10c0-3 .5-5 2.5-7z"/>',
  core: `<path d="M12 2l8.5 5v10L12 22l-8.5-5V7z"/><circle cx="12" cy="12" r="3.2" ${FILL}/>`,
  heavy: '<path d="M7 9h10l3 12H4z"/><path d="M9 9a3 3 0 0 1 6 0"/>',
  light: '<path d="M20 4C10 4 5 10 4 20c8-1 14-6 16-16z"/><path d="M4 20L15 9"/>',
  sniper: '<circle cx="12" cy="9" r="5"/><path d="M12 1v22M4 9h16"/>',
  glass: '<path d="M12 2l8 10-8 10-8-10z"/><path d="M12 2l-2 7 4 4-3 9"/>',
  big: `<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="4" ${FILL}/>`,
  ember: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3-6z"/>',
  gamble: `<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.5" cy="8.5" r="1.5" ${FILL}/><circle cx="15.5" cy="15.5" r="1.5" ${FILL}/><circle cx="12" cy="12" r="1.5" ${FILL}/><circle cx="15.5" cy="8.5" r="1.5" ${FILL}/><circle cx="8.5" cy="15.5" r="1.5" ${FILL}/>`,
  ramp: '<path d="M3 17a9 9 0 0 1 18 0"/><path d="M12 17l5-7"/><path d="M3 21h18"/>',
  spread: `<path d="M12 22v-8M12 14L5.5 6.5M12 14V5M12 14l6.5-7.5"/><circle cx="5" cy="5.5" r="2" ${FILL}/><circle cx="12" cy="3.5" r="2" ${FILL}/><circle cx="19" cy="5.5" r="2" ${FILL}/>`,
  // 기지 파츠
  shield: '<path d="M12 3l7 3v5c0 4.500-3 7.500-7 9.500-4-2-7-5-7-9.500V6z"/>',
  armor: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>',
  drone: '<circle cx="12" cy="14" r="4.5"/><path d="M2 6h8M14 6h8M6 6l3.5 5M18 6l-3.5 5"/>',
  heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  wire: '<path d="M2 12h20M6 7l4 10M10 7L6 17M14 7l4 10M18 7l-4 10"/>',
  luck: '<circle cx="8" cy="8" r="3.5"/><circle cx="16" cy="8" r="3.5"/><circle cx="8" cy="16" r="3.5"/><circle cx="16" cy="16" r="3.5"/>',
  save: '<path d="M19.5 9A8 8 0 1 0 20 14"/><path d="M20 3v6h-6"/>',
  magnet: '<path d="M6 3v9a6 6 0 0 0 12 0V3h-4v9a2 2 0 0 1-4 0V3z"/><path d="M6 7h4M14 7h4"/>',
  depot: '<rect x="3" y="5" width="18" height="15" rx="1"/><path d="M3 10h18M9 5v15M15 5v15"/>',
  command: `<path d="M12 22V9M7 22h10"/><circle cx="12" cy="6" r="2.2" ${FILL}/><path d="M6 2a8 8 0 0 0 0 8M18 2a8 8 0 0 1 0 8"/>`,
  radar: `<path d="M4 20A16 16 0 0 1 20 4"/><path d="M4 20a9 9 0 0 1 9-9"/><path d="M4 20l9-9"/><circle cx="4" cy="20" r="1.8" ${FILL}/>`,
  barrier: '<path d="M3 21V9l9-6 9 6v12z"/><path d="M3 15h18M9 15v6M15 15v6M12 9v6"/>',
  // 판 기지 파츠 (T17l): 연장관(이어 붙인 관), 만능 주형(보석), 정화 필터(깔때기)
  ext: '<path d="M2 9h7v6H2"/><path d="M9 7h3v10H9"/><path d="M12 9h10v6H12"/>',
  mold: '<path d="M4 9l4-5h8l4 5-8 11z"/><path d="M4 9h16M9.5 4L12 20l2.5-16"/>',
  filter: '<path d="M3 4h18l-7 8.500v6.500l-4 2v-8.500z"/>',
};
// T33m: 기지 증강에서 옮긴 파츠와 새 기지 파츠는 T33m-그림 전까지 증강으로 옮긴 예전 기지 파츠 그림을 빌려 쓴다 (아래 T33c-그림 뒤에서 채움)
// T33c-그림: 새로 생기거나 옮긴 파츠 14종 (사용자가 고른 글 컨셉 그대로)
const PSPK = (x, y, s) => `M${x} ${y - s}l${s * .3} ${s * .7} ${s * .7} ${s * .3}-${s * .7} ${s * .3}-${s * .3} ${s * .7}-${s * .3}-${s * .7}-${s * .7}-${s * .3} ${s * .7}-${s * .3}z`;   // 네 갈래 반짝임
Object.assign(PICON, {
  multi: `<rect x="3.300" y="7.500" width="4.400" height="8" rx="1"/><rect x="9.800" y="5.500" width="4.400" height="10" rx="1"/><rect x="16.300" y="7.500" width="4.400" height="8" rx="1"/><rect x="2" y="15.500" width="20" height="6" rx="1.200" fill="currentColor" fill-opacity=".22"/><path d="M4.300 5.800V3.500l1.200-1.700L6.700 3.500v2.300zM10.800 3.800V1.500L12-.2 13.200 1.500v2.300zM17.300 5.800V3.500l1.200-1.700L19.700 3.500v2.300z" ${FILL}/>`,   // 총열 셋, 끝에 탄
  pierce: `<path d="M8 2.500v7M8 14.500v7M14 2.500v7M14 14.500v7"/><path d="M2 12h13" stroke-width="1.500"/><path d="M15.500 9.600h3.300L22 12l-3.200 2.400h-3.300z" ${FILL}/>`,   // 판 두 장의 틈을 뚫고 나가는 탄
  boom: `<path d="M12 1.300 13.150 4.730 16.380 3.120 14.770 6.350 18.200 7.500 14.770 8.650 16.380 11.880 13.150 10.270 12 13.700 10.850 10.270 7.620 11.880 9.230 8.650 5.800 7.500 9.230 6.350 7.620 3.120 10.850 4.730z"/><path d="M9.600 22v-5l2.400-2.600 2.400 2.600v5z" ${FILL}/>`,   // 탄 끝에서 터지는 별
  lanes: `<rect x="9.600" y="7" width="4.800" height="15" rx="1"/><path d="M12 7V2.500"/><path d="M9.600 13H4.500V3.500M14.400 13h5.100V3.500M2 6l2.500-2.500L7 6M17 6l2.500-2.500L22 6"/>`,   // 가운데 포신에서 양옆으로 꺾여 나가는 화살
  area: `<circle cx="12" cy="12" r="2" ${FILL}/><circle cx="12" cy="12" r="5.800"/><path d="M17 7l2.700-2.700M7 7 4.300 4.300M17 17l2.700 2.700M7 17l-2.700 2.700M19.700 4.300h-3.300M19.700 4.300v3.300M4.300 4.300h3.300M4.300 4.300v3.300M19.700 19.700h-3.300M19.700 19.700v-3.300M4.300 19.700h3.300M4.300 19.700v-3.300"/>`,   // 넓어지는 범위
  knock: `<rect x="8.500" y="2.300" width="7" height="7" rx="1" transform="rotate(-12 12 5.800)"/><path d="M7 14.200q5-3 10 0" stroke-width="1.500" stroke-opacity=".55"/><path d="M4.500 18q7.500-4.800 15 0"/><path d="M2.500 22q9.500-6.300 19 0"/>`,   // 충격 곡선에 밀려나는 적
  frost: `<path d="M12 1.500v9M8.100 3.700l7.800 4.600M8.100 8.300l7.800-4.600" stroke-width="1.600"/><path d="M9.600 22v-6.500l2.400-2.800 2.400 2.800V22z" ${FILL}/>`,   // 탄 끝의 작은 얼음 결정
  stun: `<rect x="6.800" y="11.500" width="10.400" height="10" rx="1.500"/><ellipse cx="12" cy="6" rx="9" ry="2.700" stroke-width="1.400"/><path d="${PSPK(5, 6.900, 3.300)}${PSPK(17.800, 4.200, 2.900)}" ${FILL}/>`,   // 적 머리 위를 도는 별
  kboom: `<path d="M16 2.4L17.03 5.51L19.96 4.04L18.49 6.97L21.6 8L18.49 9.03L19.96 11.96L17.03 10.49L16.93 10.81M13.19 7.07L13.51 6.97L12.04 4.04L14.97 5.51L16 2.4"/><path fill="currentColor" fill-opacity=".22" d="M11.76 8.35 11.47 12.53 15.65 12.24 12.5 15 15.65 17.76 11.47 17.47 11.76 21.65 9 18.5 6.24 21.65 6.53 17.47 2.35 17.76 5.5 15 2.35 12.24 6.53 12.53 6.24 8.35 9 11.5z"/>`,   // 큰 폭발 뒤에 작은 폭발이 겹쳐 이어 터짐
  hunt: `<path d="M7.200 2.300C10 8 10.200 14 5 21.700 7.600 14.300 7.900 8.300 7.200 2.300zM13.200 2.300C16 8 16.200 14 11 21.700 13.600 14.300 13.900 8.300 13.200 2.300zM19.200 3.300C21.600 8.300 21.700 13.500 17.200 20.300 19.500 13.800 19.800 8.500 19.200 3.300z" stroke-width="1.300"/>`,   // 발톱 자국 세 줄
  link: `<rect x="4.500" y="15.800" width="6" height="6" rx="1.200"/><rect x="12.500" y="15.800" width="6" height="6" rx="1.200"/><rect x="12.500" y="7.800" width="6" height="6" rx="1.200"/><path d="M10.500 18.800h2M15.500 13.800v2" stroke-width="2.600"/><path d="M15.500 7.800V1.800M12.700 4.600l2.800-2.800 2.800 2.800"/>`,   // 이어진 블록 셋과 위로 화살
  heat: `<path d="M8.800 14.800V5a2.200 2.200 0 0 1 4.400 0v9.800a4 4 0 1 1-4.400 0z"/><circle cx="11" cy="18" r="2" ${FILL}/><path d="M11 16V8.500" stroke-width="1.800"/><path d="M16.500 5h3M16.500 8.700h2M16.500 12.400h3" stroke-width="1.500"/>`,   // 온도계
  crowd: `<path fill="currentColor" fill-opacity=".07" stroke="none" d="M12 22.400 0 7.030A19.500 19.500 0 0 1 24 7.030z"/><path stroke-width="1.500" stroke-opacity=".75" d="M0 7.030 12 22.400 24 7.030"/><path stroke-width="1.500" stroke-opacity=".75" stroke-dasharray="2 2.300" d="M0 7.030A19.500 19.500 0 0 1 24 7.030"/><circle cx="12" cy="21.900" r="1.500" ${FILL}/><path fill="currentColor" fill-opacity=".22" stroke-width="1.700" d="M8.090 13.830 3.950 8.640 9.760 7.400zM13.470 5.010 18.090 6.170 16.930 10.790 12.310 9.630zM15.770 15.590 14.050 17.800 11.280 17.410 10.230 14.810 11.950 12.600 14.720 12.990z"/>`,   // 무기에서 퍼지는 부채꼴 범위(윗변 점선) 안의 적 셋: 삼각·사각·육각 (사각과 마름모는 같이 안 씀)
  lone: `<circle cx="12" cy="12" r="7.500"/><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4"/><path d="M9.300 14.300 12 9.300l2.700 5z" ${FILL}/>`,   // 조준 원 안의 적 하나
});
// 특별 파츠 (T18): 등급이 하나(전설)뿐이라 보통 파츠보다 한 겹 더 그린다 (옅은 면 + 선)
const SPF = 'fill="currentColor" fill-opacity=".22"';
Object.assign(PICON, {
  soul: `<path ${SPF} d="M5.200 7.600a5.600 5.600 0 0 1 11.200 0c0 3.200-1.200 4.600-2.600 5.500-1.700 1.100-1.700 2.200-.4 3 1.400.8 3 .3 3.400-1.100 1 2.500-.8 4.600-3.600 4.500-3.300-.1-5-2.300-4.500-4.700C6.700 13.200 5.200 11.200 5.200 7.600z"/><path d="M8.900 7v1.500M12.800 7v1.500" stroke-width="2.200"/><path d="M3.600 15.200c0 4.400 3.200 6.800 8.400 6.800s8.400-2.400 8.400-6.800"/>`,   // 넋이 잔으로 빨려 든다
  slab: `<path ${SPF} d="M5.500 3.200 17 2l2.800 2.600-.6 15-2.700 2.200H6.200L4 19.400z"/><path d="M8.600 14 12 6.800l3.400 7.200z"/><path d="M8.600 18h.01M12 18h.01M15.400 18h.01" stroke-width="2.600"/>`,   // 무늬를 새긴 돌판, 점 셋 (이음 3개)
  reso: `<path d="M8.700 2.500v7.200a3.300 3.300 0 0 0 6.600 0V2.500M12 13v9" stroke-width="2.200"/><path d="M5.300 4.500c-1.200 2.200-1.200 4.600 0 6.800M18.700 4.500c1.200 2.200 1.200 4.600 0 6.800"/><path d="M2.200 3c-1.500 3.300-1.500 6.500 0 9.800M21.800 3c1.500 3.300 1.500 6.500 0 9.800" stroke-opacity=".6" stroke-width="1.500"/>`,   // 소리굽쇠
  coil: `<rect ${SPF} x="8.800" y="1.800" width="6.400" height="20.400" rx="1.600" stroke-width="1.300"/><path d="M5.500 8.200 18.500 5M5.500 12 18.500 8.800M5.500 15.800l13-3.200M5.500 19.600l13-3.200" stroke-width="2.300"/><path d="M18.500 5c1.800-.4 2.700-1.300 2.700-3M5.500 19.600c-1.800.4-2.700 1-2.700 2.600"/>`,   // 심에 감긴 전선
  quick: `<circle ${SPF} cx="4.600" cy="19" r="2.300"/><path d="M6.900 19h3l3.600-3.600V10L19 4.500"/><path d="M13.700 4H19.500V9.800"/><path d="M4.600 12.500V9l3.200-3.200M18.800 14v2.600l-2.600 2.700" stroke-width="1.500" stroke-opacity=".7"/><path d="M8.300 5.300h.01M15.800 19.700h.01" stroke-width="3"/>`,   // 꺾인 회로와 화살
  clutch: `<path ${SPF} d="M13 1.800c4.800 3.200 8.300 8.700 8.500 16.200-2.800 2.500-6 3.700-9.500 3.700S5.300 20.500 2.500 18C2.700 10.500 6.700 5 13 1.800z"/><path fill="currentColor" fill-rule="evenodd" stroke="none" d="M12.300 6.600c4 1.900 6.200 5.700 6 10.600-3.500 2.100-9.100 2.100-12.600 0-.2-4.900 2.500-8.700 6.600-10.600zM7.300 12.400c.3 2.300 1.700 3.500 4 3.300-.6-1.800-2-2.900-4-3.300zM16.700 12.400c-2 .4-3.400 1.500-4 3.300 2.300.2 3.700-1 4-3.300z"/>`,   // 저승사자의 두건
  roam: `<circle cx="12" cy="12" r="6.300" stroke-width="2.600" stroke-dasharray="2.600 2.350" stroke-linecap="butt"/><circle ${SPF} cx="12" cy="12" r="4.600"/><path d="M12 12h.01" stroke-width="2.800"/><path d="M3.600 8.200.9 12l2.700 3.800M20.400 8.200l2.700 3.800-2.700 3.800"/>`,   // 좌우로 움직이는 톱니
  mimic: `<path d="M8 14.500H5v-9.500h9.500v3M5 8H2.300M5 11.800H2.300M8 5V2.300M11.800 5V2.300" stroke-opacity=".6" stroke-width="1.500"/><rect ${SPF} x="8.800" y="8.800" width="10.200" height="10.200" rx="1"/><path d="M19 12h2.700M19 15.800h2.700M12 19v2.700M15.800 19v2.700"/><path d="M13.900 11.900l2 2-2 2-2-2z" fill="currentColor" stroke="none"/>`,   // 칩이 뒤의 칩을 베낀다
  wall: `<path ${SPF} d="M2.500 21.500V4.500h4.800v3.800h2.400V4.500h4.600v3.800h2.400V4.500h4.800v17z"/><path d="M9 21.500v-4a3 3 0 0 1 6 0v4"/>`,   // 성벽
  heart: `<path ${SPF} d="M12 21.500C5 16.600 1.800 12.600 1.800 8.300A5.300 5.300 0 0 1 12 5.800a5.300 5.300 0 0 1 10.200 2.500c0 4.300-3.200 8.300-10.200 13.200z"/><path d="M5.500 12h3.200l2-3.300 2.800 5.600 1.600-2.300h3.400" stroke-width="2.200"/>`,   // 뛰는 심장
  medal: `<path d="M5 1.500 9.800 9M19 1.500 14.200 9M9.500 1.500h5"/><circle ${SPF} cx="12" cy="15.200" r="6.800"/><path d="M9 15.200l2.300 2.300 3.900-4.300"/>`,   // 훈장
  // T32b: 결정 배양기 = 납작한 배양 접시 위로 솟은 수정 기둥 셋(가운데에 반사선), 분열 탄창 = 탄창 위로 탄 하나가 1 -> 2 -> 4 로 갈라짐, 사령 나팔 = 굽은 뿔나팔과 그 입구에서 떠오르는 작은 도형 둘
  cryst: `<path ${SPF} d="M10 16V7.200L12 3.500l2 3.700V16zM4.700 16l-.6-4.800 1.600-2.700 2.100 1.700.4 5.800zM19.300 16l.6-4.800-1.600-2.700-2.100 1.700-.4 5.800z"/><path d="M11.200 7.600v4.600" stroke-width="1.200" stroke-opacity=".6"/><path ${SPF} d="M2.500 16h19l-2.200 5H4.700z"/>`,
  smag: `<rect ${SPF} x="8.800" y="16" width="6.400" height="6" rx="1"/><path d="M10.800 19h2.400" stroke-width="1.300"/><path d="M12 16v-3.500M12 12.500 7.500 9M12 12.500 16.500 9M7.500 9 4.300 5.200M7.500 9l1.700-4.600M16.500 9l-1.700-4.600M16.500 9l3.200-3.800"/><circle cx="4" cy="4.600" r="1.300" fill="currentColor"/><circle cx="9.400" cy="3.700" r="1.300" fill="currentColor"/><circle cx="14.600" cy="3.700" r="1.300" fill="currentColor"/><circle cx="20" cy="4.600" r="1.300" fill="currentColor"/>`,
  bugle: `<path ${SPF} d="M10.600 12C10 10 11.400 8.200 13 7.600 12.600 5 14 3 16.200 2.800 17.400 2.700 18.400 2 18.800 1.200 19.800 3 20.800 5.200 20.200 7.400 19.600 9.600 17.200 10.400 15.600 10.200 14.200 10.100 13 10.800 10.600 12z"/><path d="M15.700 5.700v.6M18 5.500v.6" stroke-width="2.200"/><path ${SPF} d="M12.400 15.400 16.400 16.200 16.200 21.800 14.400 20.400 12.600 22.400z"/><path ${SPF} stroke="none" d="M5.640 8.760C7.400 11.800 8.600 13.200 10.220 13.520L9.780 15.680C8 15.900 5.600 16.600 3.160 18.040z"/><path d="M5.640 8.760C7.400 11.800 8.600 13.200 10.220 13.520M3.160 18.040C5.600 16.600 8 15.900 9.780 15.680"/><ellipse fill="currentColor" fill-opacity=".05" stroke-width="1.700" cx="4.400" cy="13.400" rx="2.600" ry="4.800" transform="rotate(15 4.400 13.400)"/><path d="M10 14.600 19 16.400" stroke-width="2.200"/><path d="M19 16.400 20.600 16.700" stroke-width="1.400"/><path d="M21.200 15.200 20.800 18.200" stroke-width="1.800"/>`,   // 전령 나팔의 벨에서 넋이 피어오르고, 관에 깃발
  sigil: `<circle ${SPF} cx="12" cy="5.600" r="4"/><path d="M10.300 9.400c0 2.600-1 4-3.600 4.600M13.700 9.400c0 2.600 1 4 3.600 4.600"/><path ${SPF} d="M3.500 14h17v4h-17z"/><path d="M5.500 22h13"/>`,   // 도장 (도전 웨이브를 받을 때 찍는 것)
});
// T33m-그림: 기지 증강에서 옮긴 파츠 6종과 새 기지 파츠 3종 (방패 테 안에 작게 들어가므로 굵고 단순하게)
const PBOMB = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path ${SPF} d="M0 6.500C-2.600 6.500-3.600 3-3.600 0S-2.200-4.500 0-4.500 3.600-3 3.600 0 2.600 6.500 0 6.500z"/><path d="M-1.600-4.200-3.300-7.600H3.300L1.600-4.200M0-4.500v-3.100"/></g>`;   // 꼬리 날개 달린 폭탄 (코가 아래)
Object.assign(PICON, {
  bturret: `<path ${SPF} d="M3 22v-4.500h18V22z"/><path d="M6.500 17.500a5.500 5.500 0 0 1 11 0z" ${SPF}/><path d="M12 12V3.800" stroke-width="3"/><path d="M10 3.300h4" stroke-width="2.200"/><path d="M8 20h.01M12 20h.01M16 20h.01" stroke-width="2.400"/>`,   // 성벽 위의 둥근 포탑과 포신
  bshock: `<path ${SPF} d="M2 22v-4h20v4z"/><path d="M4 14.500q8-6.500 16 0"/><path d="M7.200 10.300q4.800-3.800 9.600 0" stroke-opacity=".55"/><path d="M12 1.300l2.700 4.500H9.300z" ${FILL}/>`,   // 벽에서 위로 퍼지는 충격 물결과 튕겨 나가는 적
  bfence: `<path d="M4 3.500v18M20 3.500v18" stroke-width="2.400"/><path d="M4 8h16M4 16h16" stroke-opacity=".6"/><path d="M13.500 4.500 9 12h5.500L10 19.500" stroke-width="2.200"/>`,   // 말뚝 둘 사이 전깃줄과 번개
  bfreeze: `<path d="M6.300 6.500a9 9 0 0 0 0 11M17.700 6.500a9 9 0 0 1 0 11"/><path d="M3.600 4a13 13 0 0 0 0 16M20.400 4a13 13 0 0 1 0 16" stroke-opacity=".45"/><path d="M12 6.500v11M7.240 9.250l9.520 5.500M7.240 14.750l9.520-5.500" stroke-width="2"/>`,   // 눈 결정과 양옆으로 퍼지는 물결 두 겹
  bbomb: `${PBOMB(8, 13.600, 22)}${PBOMB(17.500, 7.400, 22)}<path d="M2 22.500h20"/>`,   // 비스듬히 떨어지는 폭탄 둘
  bvein: `<path ${SPF} d="M2.500 2h5v5h-5zM9.500 2h5v5h-5zM16.500 2h5v5h-5z"/><path d="M5 7c0 4 7 3.500 7 8.500M19 7c0 4-7 3.500-7 8.500M12 7v8.500"/><path d="M12 16.300c1.700 2.100 2.600 3.300 2.600 4.400a2.600 2.600 0 0 1-5.200 0c0-1.100.9-2.300 2.600-4.400z" ${FILL}/>`,   // 블록 셋 아래로 모여 흐르는 물줄기와 물방울
  alarm: `<path d="M6.500 17v-4.500a5.500 5.500 0 0 1 11 0V17z" ${SPF}/><path d="M4 17h16v4.500H4z"/><path d="M9.600 12.500a2.400 2.400 0 0 1 2.400-2.400" stroke-opacity=".6"/><path d="M12 1.500V4M2.300 9.500l2.300.8M4 4.300l1.700 1.600M21.700 9.500l-2.300.8M20 4.300l-1.700 1.600"/>`,   // 경광등과 빛살
  loot: `<path d="M3 2l8 9.300" stroke-width="2.400"/><ellipse ${SPF} cx="13" cy="12.300" rx="5.800" ry="2"/><path d="M2 16.300h20" stroke-opacity=".45" stroke-dasharray="3 2.600"/><path d="M12 17.400l2.700 2.700-2.700 2.700-2.700-2.700z" ${FILL}/><path d="M17.600 18.300a5 5 0 0 1 0 3.600M6.400 18.300a5 5 0 0 0 0 3.600" stroke-opacity=".6"/>`,   // 탐지 막대와 땅속 보석, 신호
  jam: `<circle ${SPF} cx="14.500" cy="12" r="7.300"/><path d="M14.500 12V7.400M14.500 12l2.600 1.300q1.300.7.6 2.100"/><path d="M1 12l1.700-2.600 1.800 5.200 1.800-5.200 1.700 2.600" stroke-width="1.700"/>`,   // 지그재그 전파가 꽂혀 바늘이 비틀린 시계
  rally: `<path fill="currentColor" fill-opacity=".22" d="M4.500 11.500v7.200c0 1.600 3.400 2.900 7.500 2.900s7.500-1.300 7.500-2.900v-7.200"/><ellipse fill="currentColor" fill-opacity=".1" cx="12" cy="11.500" rx="7.500" ry="2.700"/><path d="M4.500 11.500v7.200c0 1.600 3.400 2.900 7.500 2.900s7.500-1.300 7.500-2.900v-7.200"/><path d="M7 14.300l2.500 6.800 2.500-6.800 2.500 6.800 2.500-6.800" stroke-opacity=".55" stroke-width="1.400"/><path d="M4.200 8.300 17.300 2.600M19.800 8.300 6.700 2.600" stroke-width="2"/><circle cx="17.600" cy="2.500" r="1.500" fill="currentColor"/><circle cx="6.400" cy="2.500" r="1.500" fill="currentColor"/><path d="M1.200 9.500q-.9 3 .6 5.800M22.800 9.500q.9 3-.6 5.800" stroke-opacity=".6" stroke-width="1.500"/>`,   // 결전의 북 (T33n): 옆에서 본 북통과 엇갈린 북채, 양옆 울림
});
const SVG_ATTR = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
// 무기 파츠는 그림 그대로, 기지 파츠는 방패 모양 테두리 안에 그려 구분한다
function partIcon(id, size) {
  const body = PICON[id] || '';
  if (C.PARTS[id] && C.PARTS[id].base) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" ${SVG_ATTR}><path d="M12 1.2l9.6 3.4v6.6c0 5.700-4 9.700-9.600 11.600C6.400 20.900 2.400 16.900 2.400 11.200V4.600z" stroke-width="1.5" fill="currentColor" fill-opacity=".13"/><g transform="translate(12 11.200) scale(.54) translate(-12 -12)" stroke-width="2.800">${body}</g></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" ${SVG_ATTR}>${body}</svg>`;
}
// 특별 파츠 출처 표시 (T18): 파츠 칸 모서리에 접힌 꼬리표. 보스 전리품은 모두 왕관, 도전 훈장은 모두 악마 문장(DMN 을 작은 크기에 맞게 면으로)
const SPM = {
  boss: '<svg viewBox="-13 -13 26 26" aria-hidden="true"><path fill="currentColor" d="M-11 5.500-11.500-6-5.300-1.200 0-10 5.300-1.200 11.500-6 11 5.500ZM-11 7.500H11V10.500H-11Z"/></svg>',
  chal: '<svg viewBox="-42 -46 84 84" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M12-22Q20-29 20-45 37-29 28-6ZM-12-22Q-20-29-20-45-37-29-28-6ZM0-27 32 5 0 38-32 5ZM4 12 19 2 16 13 7 17ZM-4 12-19 2-16 13-7 17Z"/></svg>',
};
function spMark(id) {
  const D = C.PARTS[id];
  return D && D.sp ? `<i class="spm">${SPM[D.sp]}</i>` : '';
}
/* ---------- 웨이브·도전 그림 (T20): 또렷한 선 + 옅은 면 ---------- */
// 웨이브 종류: 그 웨이브에 나오는 적의 모양과 색 그대로 (48x48)
const mobD = (t, x, y, r) => t === 'basic' ? `M${x - r * 0.85} ${y - r * 0.85}h${r * 1.7}v${r * 1.7}h${-r * 1.7}z` : t === 'runner' ? `M${x} ${y + r}L${x - r * 0.9} ${y - r * 0.8}H${x + r * 0.9}z`
  : t === 'swarm' ? `M${x} ${y - r}L${x + r} ${y} ${x} ${y + r} ${x - r} ${y}z` : `M${x + r} ${y}l${-r / 2} ${r * 0.866}h${-r}l${-r / 2} ${-r * 0.866} ${r / 2} ${-r * 0.866}h${r}z`;
const mob = (t, x, y, r) => `<path d="${mobD(t, x, y, r)}" fill="${ECOL[t]}" fill-opacity=".24" stroke="${ECOL[t]}"/>`;
const WV_LN = '<path d="M15.250 2V46M32.750 2V46" stroke="var(--dim)" stroke-opacity=".55" stroke-width="1.300" stroke-dasharray="3.500 4"/>';   // 레인 선
const WVIC = {
  mix: mob('heavy', 13.5, 13.5, 10) + mob('runner', 36, 14, 9) + mob('basic', 13.5, 36, 9.5) + mob('swarm', 36, 36, 9.5),
  heavy: mob('heavy', 24, 13.5, 11.2) + mob('heavy', 12, 34.5, 11.2) + mob('heavy', 36, 34.5, 11.2),
  fast: mob('runner', 15, 23, 8.6) + mob('runner', 34, 35, 8.6) + `<path d="M15 10V4M9 11V8M21 11V8M34 22V10M28 23V17M40 23V17" stroke="${ECOL.runner}" stroke-opacity=".55"/>`,
  swarm: [[13, 11], [26, 7], [38, 13], [7.5, 24], [20, 22], [32, 25], [14, 36], [26, 39], [40.5, 36]].map(q => mob('swarm', q[0], q[1], 5.2)).join(''),
  focus: WV_LN + [7.5, 24, 40.5].map(y => mob('basic', 24, y, 6.4)).join(''),
  line: WV_LN + [6.5, 24, 41.5].map(x => mob('basic', x, 24, 6.4)).join(''),
  elite: mob('basic', 24, 24, 13) + `<path d="${mobD('basic', 24, 24, 18.5)}" stroke="${ECOL.basic}" stroke-opacity=".6" stroke-width="1.500"/>`,
};
const waveIc = (id, n) => `<svg viewBox="0 0 48 48" width="${n}" height="${n}" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${WVIC[id] || WVIC.mix}</svg>`;
// 도전 조건: 붉은색 하나 (색은 쓰는 곳의 글자색)
const CHIC = {
  raid: `<path ${SPF} d="M4 3h16l-8 8.500z"/><path ${SPF} d="M4 12.500h16L12 21z"/>`,
  tide: `<path ${SPF} d="M2 20.500C3 10.500 8.500 4 15 4c4 0 6.500 2.600 6.500 5.400 0 2.500-1.900 4-3.900 4-1.700 0-3-1.100-3-2.600-2.600 1.400-3 6.700 1.400 9.700z"/><path d="M6.800 17c.5-2.200 1.400-3.900 2.700-5.300M16 20.500h6"/>`,
  van: `<path d="M5 22V2.500"/><path ${SPF} d="M5 3.500h16l-4 5.500 4 5.500H5z"/><path d="M10.800 6l2.700 3-2.700 3-2.700-3z" ${FILL}/>`,
  regen: `<path ${SPF} d="M12 20.800C5.500 16.300 2.300 12.600 2.300 8.600A5.100 5.100 0 0 1 12 6.300a5.100 5.100 0 0 1 9.700 2.300c0 4-3.200 7.700-9.700 12.200z"/><path d="M12 9.200v6.400M8.800 12.400h6.400"/>`,
  resist: `<path ${SPF} d="M12 2l8.500 3v6.200c0 5-3.500 8.700-8.500 10.800-5-2.100-8.500-5.800-8.500-10.800V5z"/><path d="M12 7v9.600M7.800 9.400l8.400 4.800M7.800 14.200l8.400-4.800"/>`,
  guard: `<path ${SPF} d="M18.800 11.800l-4 4H9.200l-4-4V6.200l4-4h5.600l4 4z"/><path d="M12 5.800 15.200 9 12 12.200 8.800 9z" ${FILL}/><path ${SPF} d="${mobD('heavy', 4.8, 19.4, 3.4)}${mobD('heavy', 19.2, 19.4, 3.4)}"/>`,
  rubble: `<path ${SPF} d="M2 20.500 3.500 14.500 8 12.500 11.500 15.500 12.500 20.500z"/><path ${SPF} d="M12.500 20.500 11.500 15.500 15 10.500 20 11.500 22.300 20.500z"/><path ${SPF} d="M8 12.500 7.500 7 11.500 3.500 15.500 5.500 15 10.500 11.500 15.500z"/>`,
  hide: '<path d="M7.500 8.200A4.600 4.600 0 0 1 12 3.500c2.700 0 4.700 1.900 4.700 4.400 0 3.600-4.700 3.900-4.700 7.800" stroke-width="2.200"/><path d="M12 20.300h.01" stroke-width="3"/>',
};
const chIc = (id, n, c) => `<svg${c ? ` class="${c}"` : ''} viewBox="0 0 24 24" width="${n}" height="${n}" ${SVG_ATTR.replace('1.8', n > 34 ? '1.400' : '1.800')}>${CHIC[id]}</svg>`;
// 악마 문장 (보스 표시 마름모에 뿔): 도전 창과 도전 보상 카드 뒷면 (가운데가 0,0)
const DMN = '<path class="fa" d="M9-20Q19-27 20-44 33-28 24-3M-9-20Q-19-27-20-44-33-28-24-3"/><path class="ln" pathLength="1" d="M9-20Q19-27 20-44 33-28 24-3"/><path class="ln" pathLength="1" d="M-9-20Q-19-27-20-44-33-28-24-3"/><path class="fa" d="M0-30 30 4 0 38-30 4z"/><path class="ln" pathLength="1" d="M0-30 30 4 0 38-30 4z"/><path class="ey" d="M4 10L17 2L14 11L7 13zM-4 10L-17 2L-14 11L-7 13z"/>';
const SHARD = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#ffc83d" fill-opacity=".85" stroke="#b07a00" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 2v20M3 7l18 10M21 7L3 17" stroke="#b07a00" stroke-opacity=".45" stroke-width="1"/></svg>`;
const FLAME = `<svg viewBox="0 0 24 24" width="16" height="16" ${SVG_ATTR}><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3-6z"/></svg>`;
// 아이템 그림 (T25b): 굵은 잉크 바깥선, 명암 두 단계의 옅은 면, 안의 기호만 색(--c), 작은 빛. 24 단위
const WANTD = 'M3.70 4.10L4.18 7.50L4.67 5.12L5.15 7.50L5.63 4.10M6.63 7.50L7.60 4.10L8.57 7.50M7.12 6.41L8.08 6.41M9.57 7.50L9.57 4.10L11.50 7.50L11.50 4.10M12.50 4.10L14.43 4.10M13.47 4.10L13.47 7.50M17.37 4.10L15.43 4.10L15.43 7.50L17.37 7.50M15.43 5.80L16.98 5.80M18.37 4.10L19.33 4.10L20.30 5.29L20.30 6.31L19.33 7.50L18.37 7.50L18.37 4.10';   // WANTED 글자 (폰트 없이 선으로. 수배서 그림과 수배서 창)
const ITIC = (() => {
  const P = (d, x) => `<path d="${d}" ${x}/>`, K = 'currentColor', V = 'var(--c)';
  const sh = (d, o) => P(d, `fill="${K}" fill-opacity="${o}" stroke="none"`), cf = (d, o = 1) => P(d, `fill="${V}" fill-opacity="${o}" stroke="none"`);          // 잉크 면, 색 면
  const ln = (d, w = 1.7, o = 1) => P(d, `stroke="${K}" stroke-width="${w}" stroke-opacity="${o}"`), cl = (d, w, o = 1) => P(d, `stroke="${V}" stroke-width="${w}" stroke-opacity="${o}"`);   // 잉크 선, 색 선
  const yl = (d, o) => P(d, `fill="#ffc83d" fill-opacity="${o}" stroke="none"`);   // 밝은 금색 면 (강화 조각과 같은 노랑, 테마마다 다른 --gold 는 선에)
  const hi = (d, w = 1.1) => P(d, `stroke="#fff" stroke-width="${w}" stroke-opacity=".9"`);   // 작은 빛
  const TK = 'M2 4.300h20v5.900a1.800 1.800 0 0 0 0 3.600v5.900H2v-5.900a1.800 1.800 0 0 0 0-3.600z', TKL = 'M2 4.300h10v15.400H2v-5.900a1.800 1.800 0 0 0 0-3.600z', PERF = 'M4.700 6.400v1.400M4.700 16.200v1.400M19.300 6.400v1.400M19.300 16.200v1.400';
  const BOX = 'M4.500 2h15a2.300 2.300 0 0 1 2.300 2.300v13a2.300 2.300 0 0 1-2.300 2.300h-15a2.300 2.300 0 0 1-2.300-2.300v-13A2.300 2.300 0 0 1 4.500 2z';
  const BAG = 'M8.800 7.500C5 10 3.300 13.300 3.300 16.200c0 3.400 2.100 5.600 5.300 5.600h6.800c3.200 0 5.300-2.200 5.300-5.600 0-2.900-1.700-6.200-5.500-8.700z', NECK = 'M7.300 2.300l2.400 1.200L12 2.300l2.300 1.200 2.400-1.200-1.500 5.200H8.800z';
  const BILL = 'M1.500 1.500h21v20.200l-3-1.700-3 1.700-3-1.700-1.500.85-1.500-.85-3 1.700-3-1.700-3 1.700z', HEX = 'M12 1.800l7.200 5.700v9L12 22.200l-7.200-5.700v-9z';
  const WING = 'M16.300 9.500C17.500 6 20 4.300 23 4.300c0 2.600-.5 4.500-1.700 6-.2 1.900-1.200 3.200-2.700 3.900-.7.6-1.400.8-2.300.8z';
  const ring = (r, w) => `<circle cx="12" cy="10.800" r="${r}" stroke="${K}" stroke-width="${w}"/>`;
  const crown = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${cf('M-11 5.500-11.500-6-5.300-1.200 0-10 5.300-1.200 11.500-6 11 5.500ZM-11 7.500H11V10.500H-11Z')}${sh('M0-10 5.300-1.200 11.500-6 11 5.500H0z', .22)}</g>`;
  const wing = sh(WING, .08) + ln('M17.600 11.300c1.500-.5 2.700-1.700 3.400-3.500M17.300 13.300c1.100-.2 2-.7 2.700-1.600', .9, .55) + ln(WING);
  const ARCH = 'M2.300 19.700V10.500C2.300 5.200 6.400 1.700 12 1.700s9.700 3.500 9.700 8.800v9.200z';
  return {
    gold: yl(TK, .42) + yl(TKL, .3) + ln(PERF, .9, .5) + yl('M9 7.600h6l3 3.100-6 6.700-6-6.700z', .8) + cf('M12 7.600h3l3 3.100-6 6.700z', .28) + cl('M9 7.600h6l3 3.100-6 6.700-6-6.700zM6 10.700h12', 1.3) + cl('M9 7.600l1.500 3.100L12 7.600l1.500 3.100L15 7.600M10.500 10.700 12 17.400l1.500-6.700', .7, .8) + ln(TK),
    deal: sh(TK, .07) + sh(TKL, .13) + ln(PERF, .9, .5) + cl('M12 7.300v9.500M9.800 16.900h4.400M7.600 8.900h8.800', 1.4) + cl('M7.600 8.900 5.900 12M7.600 8.900 9.300 12M16.400 8.900 14.700 12M16.400 8.900 18.100 12', .8) + cf('M5.300 12h4.600a2.300 2.300 0 0 1-4.600 0zM14.100 12h4.600a2.300 2.300 0 0 1-4.600 0z') + `<circle cx="12" cy="7" r="1.300" fill="${V}" stroke="none"/>` + ln(TK),
    wanted: yl(BILL, .3) + ln(WANTD, .95) + cf('M7.03 10.2h3.15l2.23 2.23v3.15l-2.23 2.23h-3.15l-2.23-2.23v-3.15z', .32) + cf('M8.6 10.2h1.57l2.23 2.23v3.15l-2.23 2.23H8.6z', .22) + cl('M7.03 10.2h3.15l2.23 2.23v3.15l-2.23 2.23h-3.15l-2.23-2.23v-3.15z', 1.3) + cf('M6.24 12.94l1.9 1.14-0.3 1.14-1.29-0.38zM10.96 12.94l-1.9 1.14 0.3 1.14 1.29-0.38z') + yl('M17.4 10.3l2.3 2.3-2.3 2.3-2.3-2.3z') + ln('M17.4 10.3l2.3 2.3-2.3 2.3-2.3-2.3z', .7) + ln('M15.3 17h4.2', 1.2) + ln(BILL),   // WANTED(폰트 없이 선으로), 보스 얼굴, 현상금
    vault: cf(ARCH, .26) + cf('M2.300 16.800h19.400v2.900H2.300z', .5) + `<circle cx="12" cy="11" r="6.200" fill="var(--panel)" stroke="none"/>` + cf('M12 4.800a6.200 6.200 0 0 1 0 12.400 8.200 8.200 0 0 0 0-12.400z', .2) + crown(12, 11.100, .37) + `<circle cx="12" cy="11" r="6.200" stroke="${V}" stroke-width="1.900"/>` + hi('M7.500 7.600a6 6 0 0 1 2.200-1.900', .9) + ln('M4.700 19.700v2.100M19.300 19.700v2.100') + ln(ARCH) + ln('M4.700 17.900h.01M19.300 17.900h.01', 1.400),
    flare: wing + `<g transform="matrix(-1 0 0 1 24 0)">${wing}</g>` + cf('M7.700 8.300h8.600v9.700H7.700z', .28) + cf('M12 8.300h4.300v9.700H12z', .22) + cl('M7.700 13.100h8.600', 1.300) + cf('M10.800 8.300h2.400v3.200l-1.200-.8-1.200.8z') + cl('M7.700 8.300h8.600v9.700H7.700z', 1.700),
    reaug: cf('M12 12V6.300l4.900 2.850v5.700z', .75) + cf('M12 12l4.900 2.850L12 17.700l-4.900-2.850z', .42) + cf('M12 12 7.100 14.850v-5.700L12 6.300z', .18) + cl('M12 6.300l4.900 2.850v5.700L12 17.700l-4.900-2.850v-5.700z', 1.500) + cl('M12 12V6.300M12 12l4.900 2.850M12 12l-4.900 2.850', .9) + ln('M3.300 15.500A9.500 9.500 0 0 1 17.500 4.300M20.700 8.500A9.500 9.500 0 0 1 6.500 19.700M14.300 4.700l3.400-.3-.5-3.300M9.700 19.300l-3.400.3.500 3.300'),
    pouch: sh(BAG, .09) + sh(NECK, .09) + sh('M17.300 9.300c2.200 2.100 3.400 4.700 3.400 6.900 0 3.400-2.100 5.600-5.300 5.600H8.600c-1.200 0-2.300-.3-3.100-.9 7.600.5 12.500-3.700 11.800-11.600z', .15) + ln('M10.300 4.500 10.600 6.500M13.700 4.500 13.400 6.500', .8, .6) + yl('M9 11.800h6l2 2.600-5 5.200-5-5.200z', .75) + cf('M12 11.800h3l2 2.600-5 5.200z', .28) + cl('M9 11.800h6l2 2.600-5 5.200-5-5.200zM7 14.400h10', 1.2) + hi('M5.800 14.300c.4-1.400 1-2.500 1.900-3.600') + ln(BAG) + ln(NECK) + cl('M8.700 7.600h6.600', 2) + cl('M15.300 7.700l2.300 1.900', 1.2),
    safe: cf(BOX, .26) + cl('M2.600 6.200h18.800M2.600 15.400h18.800M2.600 10.800h3M18.400 10.800h3', 1, .75) + `<circle cx="12" cy="10.800" r="5.500" fill="var(--panel)" stroke="none"/>` + sh('M12 5.300a5.500 5.500 0 1 0 .01 0z', .08) + `<g transform="translate(12 10.800) scale(.84) translate(-12 -10.800)">${cf('M8.600 7.900h6.800v6H8.600z', .35) + cf('M12 7.900h3.400v6H12z', .25) + cl('M8.600 7.900h6.800v6H8.600zM8.600 10.100h6.800', 1.100) + cl('M12 7.900v2.200', 1.600)}</g>` + ring(5.500, 1.400) + ln('M4.500 4.200h.01M19.500 4.200h.01M4.500 17.500h.01M19.500 17.500h.01', 1.400) + ln(BOX) + ln('M6.500 19.600v2.200M17.500 19.600v2.200'),   // 나무판으로 만든 싼 금고
    stone: cf(HEX, .16) + cf('M12 1.800l7.200 5.700v9L12 22.200z', .2) + hi('M6.900 8.500 9.800 6.200', 1) + cl('M8.300 12.200 12 8.600l3.700 3.600M8.300 16.500 12 12.900l3.700 3.600', 2.200) + ln(HEX),
  };
})();
const ITCOL = { gold: 'var(--gold)', deal: 'var(--gold)', wanted: 'var(--danger)', vault: 'var(--g3)', flare: 'var(--crate)', reaug: 'var(--ok)', pouch: 'var(--gold)', safe: 'var(--crate)', stone: 'var(--ok)' };
const itemPic = (it, n) => { const id = it.kind === 't' ? 'gold' : it.id; return `<svg class="iti" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke-linejoin="round" stroke-linecap="round" style="--c:${ITCOL[id]}" aria-hidden="true">${ITIC[id]}</svg>`; };
// 수가 있는 아이템: 그림 크기는 그대로, 수는 오른쪽 아래에 바탕색 외곽선을 둘러 살짝 겹친다
const itemPicN = (it, n, pre = '') => { const k = itemNum(it), t = pre + k; return k ? `<span class="itn">${itemPic(it, n)}<b data-t="${t}">${t}</b></span>` : itemPic(it, n); };
const itemName = (it) => it.kind === 't' ? '황금 티켓' : C.ITEMS[it.id].name;
const itemNum = (it) => it.kind === 'i' && (it.id === 'pouch' || it.id === 'stone') ? it.n : 0;   // 칸에 적는 수
const BASEICON = (size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" ${SVG_ATTR}><path d="M3 21V10l4-3v4l5-4 5 4V7l4 3v11z"/><path d="M10 21v-5h4v5"/></svg>`;
const isBasePart = (it) => !!it && it.kind === 'p' && !!C.PARTS[it.id].base;
// 파츠 추천 (T13g): 파츠와 잘 맞는 무기(core PART_FIT)에 따봉 표식과 조금 더한 빛(2026-12-11). 설정 '파츠 추천'으로 끈다
const partFit = (it, w) => !!opts.partTip && !!it && it.kind === 'p' && !!w && !!w.type && C.partFitW(it.id, w);
const FIT_SVG = (n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path fill="currentColor" fill-opacity=".28" d="M3 10.6h3.6v10H3z"/><path fill="currentColor" fill-opacity=".28" d="M6.6 11.2 9.9 4.6c.5-1 1.4-1.4 2.3-1.1 1.2.4 1.7 1.6 1.4 2.8l-.8 3.3h5.5c1.3 0 2.3 1.2 2 2.5l-1.5 7c-.2 1-1.1 1.7-2.1 1.7H6.6z"/></svg>`;   // 따봉 (손목 띠 + 엄지 든 주먹)
// 파츠 설명. 특별 파츠(T18)는 앞에 출처(보스 전리품·도전 훈장). 칸 모서리의 그림은 spMark
function pDesc(p, prev = null, mode = 'block') { const tg = C.partTag(p.id); return (tg ? `<span class="ptg">${tg}</span> ` : '') + fxHtml(C.partDesc(p), mode, prev ? C.partDesc(prev) : null); }   // T46: 핵심 수치 강조 (fxHtml)
function partLine(p, mode = 'line') { return `<b class="g${p.g}">[${GR[p.g]}] ${C.PARTS[p.id].name}</b> ${pDesc(p, null, mode)}`; }   // 알림·전장 설명 카드는 한 줄 글 (높이)
/* ---------- 설명 강조 (T46, 사용자 2026-12-16): 글은 그대로 두고 '무엇을 얼마나'만 눈에 띄게 ----------
   설명 글(core 의 d 그대로)에서 문구 사전 FXW 의 '수치 이름 + 부호 있는 값'을 찾아 수치 아이콘을 붙이고 값만 굵게 한다. 사전은 여기 한곳.
   글 순서·크기·색은 그대로 (사용자: 조건을 따로 떼거나 값을 키우고 숫자를 다 굵게 하니 과함). 나쁜 쪽 값(깎는 수치)만 붉게.
   mode item: 아이템의 핵심 낱말도 굵게 (FXK). prev: 견줄 앞 글 (스킬 다음 랭크·승급 후), 같은 차례의 숫자가 다르면 굵게 + .chg */
const FXI = {
  rate: '<path d="M4.5 6l6 6-6 6M12.5 6l6 6-6 6"/>',
  critd: '<path d="M12 2.8l2 5.4 5.6-1.6-3.4 4.6 3.4 4.6-5.6-1.6-2 5.4-2-5.4-5.6 1.6 3.4-4.6L4.4 6.6l5.6 1.6z" fill="currentColor" fill-opacity=".16"/>',
  range: '<path d="M3.5 19a8.5 8.5 0 0 1 17 0"/><path d="M7.5 19a4.5 4.5 0 0 1 9 0" stroke-opacity=".7"/><circle cx="12" cy="19" r="1.5" fill="currentColor" stroke="none"/>',
  area: '<circle cx="12" cy="12" r="3.3" fill="currentColor" fill-opacity=".3"/><circle cx="12" cy="12" r="8.6" stroke-dasharray="2.6 2.4"/>',
  gold: '<path d="M12 3l8 9-8 9-8-9z" fill="currentColor" fill-opacity=".14"/><path d="M4 12h16" stroke-opacity=".4"/>',
  shard: '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z" fill="currentColor" fill-opacity=".14"/><path d="M12 2.8v18.4M4 7.4l16 9.2" stroke-opacity=".4"/>',
  burn: '<path d="M12 2.5c1 4 6 6 6 11.8a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 3-5.8z" fill="currentColor" fill-opacity=".16"/>',
  freeze: '<path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5"/><path d="M9.6 3.9L12 6l2.4-2.1M9.6 20.1L12 18l2.4 2.1" stroke-opacity=".7"/>',
};
const fxIc = (k) => k ? `<svg class="fxi" viewBox="0 0 24 24" ${SVG_ATTR}>${FXI[k] || FW_STI[k] || ''}</svg>` : '';
// [문구, 아이콘, 쪽] 쪽 1: 오르면 좋음, -1: 내리면 좋음 (받는 피해·비용·적의 수치), 0: 색 없음
const FXW = [
  ['기지가 받는 피해', 'red', -1], ['기지에 닿으면 피해', 'red', -1], ['기지 최대 체력', 'hp', 1], ['최대 체력', 'hp', 1],
  ['공격력·공격 속도', 'dmg', 1], ['공격 속도 감소', 'rate', -1], ['공격 속도', 'rate', 1], ['공속', 'rate', 1], ['공격력', 'dmg', 1],
  ['치명타 확률', 'crit', 1], ['치명타 피해', 'critd', 1],
  ['사거리와 피해 범위', 'range', 1], ['폭발 범위', 'area', 1], ['파동 범위', 'area', 1], ['피해 범위', 'area', 1], ['줄이 닿는 폭', 'area', 1], ['사거리', 'range', 1],
  ['화상 피해·시간', 'burn', 1], ['얼림 시간', 'freeze', 1],
  ['재화 획득', 'gold', 1], ['재화', 'gold', 1], ['생성 비용', 'gold', -1], ['용해로 게이지', 'shard', 1],
  ['성공률', 'luck', 1], ['확률', 'luck', 1], ['블록 지속', 'cd', -1], ['설치 간격', 'cd', -1], ['능력을 쓰는 간격', 'cd', 1], ['줄 유지', 'cd', 1],
  ['때리는 적', 'cap', 1], ['처음 노리는 적', 'cap', 1], ['연쇄', 'cap', 1],
  ['적 체력', 'hp', -1], ['적 이동 속도', 'rate', -1],
  ['줄 피해', 'dmg', 1], ['피해', 'dmg', 1],
];
// 상태이상 낱말: 글자 색만 (전장에서 걸린 적의 색과 같은 계열. 등급 색과 겹치지 않게 부식은 산성 초록)
const FXS = [['화상', 'burn'], ['얼어붙', 'ice'], ['얼림', 'ice'], ['얼려', 'ice'], ['냉기', 'ice'], ['둔화', 'ice'], ['느려', 'ice'], ['기절', 'stun'], ['부식', 'acid']];
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fxAlt = (a) => a.map((x) => reEsc(x)).sort((p, q) => q.length - p.length).join('|');
const FX_VAL = '[+\\-−]\\s?\\d+(?:\\.\\d+)?(?:%p|%|초|마리|명|개|발)?|[x×]\\s?\\d+(?:\\.\\d+)?';
const FX_NUM = '[+\\-−x×]?\\d+(?:\\.\\d+)?(?:%p|%)?';
const FXW_BY = new Map(FXW.map((r) => [r[0], r])), FXS_BY = new Map(FXS);
const FX_RE = new RegExp(`(${fxAlt(FXW.map((r) => r[0]))})(\\s?)(${FX_VAL})|(${fxAlt(FXS.map((r) => r[0]))})|(${FX_NUM})`, 'g');
const FX_HAS = new RegExp(`(?:${fxAlt(FXW.map((r) => r[0]))})\\s?(?:${FX_VAL})`);
const escH = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function fxChg(t, o) { const k = o.n++; o.t.push(t); return !!(o.pt && o.pt[k] != null && o.pt[k] !== t); }
function fxRun(s, o) {
  let out = '', i = 0, m; FX_RE.lastIndex = 0;
  while ((m = FX_RE.exec(s))) {
    out += escH(s.slice(i, m.index)); i = FX_RE.lastIndex;
    if (m[1]) {   // 수치 이름 + 값: '공격력 (아이콘)+30%' 처럼 아이콘을 값 바로 앞에
      const r = FXW_BY.get(m[1]), t = m[3].replace(/\s/g, ''), up = t[0] === '+' || ((t[0] === 'x' || t[0] === '×') && parseFloat(t.slice(1)) >= 1);
      const bad = o.tone && r[2] && (up ? r[2] < 0 : r[2] > 0);
      out += `<span class="fx${bad ? ' bad' : o.tone && r[2] ? ' good' : ''}">${escH(m[1])} <span class="fxv${fxChg(t, o) ? ' chg' : ''}">${fxIc(r[1])}${escH(m[3])}</span></span>`;
    } else if (m[4]) out += `<span class="fxs ${FXS_BY.get(m[4])}">${escH(m[4])}</span>`;
    else if (m[5]) out += fxChg(m[5], o) ? `<span class="fxn chg">${escH(m[5])}</span>` : escH(m[5]);   // 다른 숫자는 그대로 (바뀐 것만)
  }
  return out + escH(s.slice(i));
}
// 효과마다 한 줄 (괄호 밖의 '. ', ' · ', 그리고 뒤에 수치 문구가 오는 ', ' 에서 나눔)
function fxSplit(s) {
  const out = []; let d = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1);
    if (!d && s[i + 1] === ' ' && (ch === '.' || ch === '·' && s[i - 1] === ' ' || ch === ',' && FX_HAS.test(s.slice(i + 2).split(/, |\. | · /)[0]))) {
      out.push(cur.replace(/\s+$/, '')); cur = ''; i++; continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
// mode block: 효과마다 줄을 나눔 (카드·창), line: 한 줄 글 그대로 (알림 등 좁은 곳). prev: 견줄 앞 글, tone: 좋은·나쁜 값 색
function fxHtml(s, mode = 'block', prev = null, tone = true) {
  if (!s) return '';
  const mk = () => ({ n: 0, t: [], pt: null, tone });
  const L = mode === 'block' ? fxSplit(s) : [s], P = prev && mode === 'block' ? fxSplit(prev) : prev ? [prev] : null;
  let pt = null;
  if (P) { const q = mk(); P.forEach((x) => fxRun(x, q)); pt = q.t; }
  const o = mk(); o.pt = pt;
  return mode === 'block' ? L.map((x) => `<span class="fxl">${fxRun(x, o)}</span>`).join('') : fxRun(s, o);
}
function picHtml(p) { return `<span class="pic g${p.g}${C.PARTS[p.id].base ? ' bp' : ''}">${partIcon(p.id, 26)}${spMark(p.id)}</span>`; }
function partRow(p, attr, selected, fit) {   // fit: 이 무기와 잘 맞는 파츠 (파츠 추천)
  return `<button type="button" class="prow g${p.g}${selected ? ' sel' : ''}${fit ? ' fit' : ''}" ${attr}${fit ? ' aria-label="' + C.PARTS[p.id].name + ' 잘 맞음"' : ''}>${picHtml(p)}<span class="chip g${p.g}">${GR[p.g]}</span><span class="nm">${C.PARTS[p.id].name}</span><span class="ds">${pDesc(p)}</span>${fit ? `<span class="fitic">${FIT_SVG(15)}</span>` : ''}</button>`;
}

/* ---------- 무기 칸 ---------- */
function renderWeapons() {
  const S = C.S; if (!S) return;
  if (drag) { needRender = true; return; }
  const picked = sel && sel.from === 'inv' ? S.inv[sel.i] : null;
  const target = !!picked && !isBasePart(picked) && picked.kind !== 't' && (picked.kind !== 'i' || picked.id === 'reaug' || picked.id === 'stone');
  let h = '';
  const now = performance.now();
  for (let k = 0; k < C.LANES; k++) {
    const w = S.slots[k];
    const mine = sel && sel.from === 'slot' && sel.k === k;
    const lk = S.locks && S.locks[k], cr = S.corr && S.corr.k === k, closed = C.isClosed(k);
    const ev = w && w.evo && !closed ? evoSlotHtml(w, now) : null;   // 진화하는 중
    const rz = !!w && !!w.rz && !closed, sz = !!w && !!w.sz && !closed, gz = !!w && !!w.gz && !closed;   // 부식 블록과 이어짐: 공격력이 준다 / 봉쇄 블록과 이어짐: 쏘지 않는다 / 망령 블록과 이어짐: 적을 회복시킨다
    const fit = !closed && target && !!w && picked.kind !== 'i' && partFit(picked, w);   // 고른 파츠와 잘 맞는 무기 (파츠 추천)
    const pw = !closed && !!w && C.hasPact('path') && C.pathW() === w;   // 외길 거래의 대상 무기
    const wl = lk && lk.w > 0, cls = 'slot' + (w ? '' : ' empty') + (w && w.evo ? ' evo' : '') + (rz ? ' rusted' : '') + (sz ? ' sealed' : '') + (gz ? ' ghosted' : '') + (ev ? ' evoing' : '') + (closed ? ' closed' : '') + (mine ? ' sel' : '') + (!closed && target && (picked.kind === 'i' ? (picked.id === 'stone' ? promAts(k).some(promCan) : !C.itemBlock(sel.i, k)) : picked.kind === 'w' || (w && !(picked.kind === 'p' && !isBasePart(picked) && !C.partOn(picked.id, w.type)))) ? ' tg' : '') + (fit ? ' fit' : '') +
      (lk ? (lk.l > 0 ? ' locked' : ' warn-lock') : '') + (cr ? ' warn-corr' : '');
    // 남는 빛의 숨 위상: 진화가 끝난 때부터 (다시 그려도 이어진다)
    const st = w && w.evo ? `--wc:${C.WEAPONS[w.type].color};--eb:-${(((now - (evoBorn.get(w) || 0)) / 1000) % 8.8).toFixed(2)}s${ev ? ev.style : ''}` : '';
    h += `<button type="button" class="${cls}" data-slot="${k}"${st ? ` style="${st}"` : ''} aria-label="무기 칸 ${k + 1}${closed ? ' 폐쇄됨' : ''}${fit ? ' 잘 맞음' : ''}">`;
    if (closed) h += `<svg class="xmark" viewBox="0 0 24 24" width="30" height="30" ${SVG_ATTR}><path d="M5 5l14 14M19 5L5 19" stroke-width="2.6"/></svg><small class="cl">폐쇄</small>`;
    else if (w) {
      h += (ev ? ev.html : icon(w.type, 26, w.evo) + `<b class="lv${rz ? ' rz' : ''}">${rz ? `-${Math.round(C.RUST.cut * 100)}%` : lvTxt(w)}</b>`) + '<span class="pips">' +
        w.parts.map(p => `<i class="pp"${p ? ` style="background:${GHEX[p.g]};border-color:${GHEX[p.g]}"` : ''}></i>`).join('') +
        '</span><span class="pips">' +
        w.augs.map(a => `<i class="pa"${a ? ` style="background:${GHEX[a.g]};border-color:${GHEX[a.g]}"` : ''}></i>`).join('') + '</span>' +
        (w.evo && C.skillPoints(w).left > 0 ? '<i class="skdot" aria-label="남은 스킬 포인트"></i>' : '') + (ev ? ev.ring : '');
    } else h += '<span class="plus">+</span>';
    if (w) h += chainHtml(w, (lk && lk.l > 0) || sz, now);
    if (gz) h += `<span class="ghic">${GHOST_SVG(15)}</span>`;
    else if (w && !closed && shBoss(w)) h += `<span class="ghic shic" aria-label="방패에 막힘">${SHD_SVG(15)}</span>`;
    if (fit) h += `<span class="fitic">${FIT_SVG(14)}</span>`;
    if (pw) h += pathTagHtml(w, now);
    if (wl) h += `<span class="abic lk">${LOCK_SVG(18)}</span><i class="cd" style="${cdStyle(lk.w)}"></i>`;
    if (cr) h += `<span class="abic cr"><b>-5</b></span><i class="cd" style="${cdStyle(S.corr.t)}"></i>`;
    h += '</button>';
  }
  elW.innerHTML = h;
  renderBand();
}
/* ---------- 기지 띠 (T44) ----------
   정비 때 전장과 무기 칸 사이. 기지 문장과 강화 단계, 기지 파츠 4칸. 누르면 대장간 기지 탭. 웨이브를 막으면 판이 가라앉는 동안 띠가 자라며
   무기 칸이 띠 높이만큼 내려오고, 다음 웨이브가 되면 거꾸로 (CSS #app.bandon). 띠 높이 = 예전 설명 줄 자리 */
let bandOnNow = false, bandH = '';
// 기지 그림(무기 칸처럼 아래에 강화 단계) | 증강 문장 | 한 줄에 걸린 파츠 방패 4개와 알약 이름표
const BAND_SH = 'M12 1.2l9.6 3.4v6.6c0 5.700-4 9.700-9.600 11.600C6.400 20.900 2.400 16.900 2.400 11.200V4.600z';
const BAND_EMPTY = `<svg viewBox="0 0 24 24" width="36" height="36" aria-hidden="true"><path d="${BAND_SH}" stroke="currentColor" stroke-opacity=".5" stroke-width="1.2" stroke-dasharray="2 1.6" stroke-linejoin="round"/></svg>`;
function bandHtml() {
  const b = C.S.base, st = stoneSel();
  return `<span class="bb-hd"><span class="bb-ico">${BASEICON(26)}</span><b>+${b.lv}</b></span><span class="bb-ag">${augEmblem(b.augs, 34)}</span><span class="bb-r">`
    + b.parts.map((p, j) => p
      ? `<span class="bb-k g${p.g}${bandInc && bandInc.j === j ? ' inc' : ''}${st && promCan({ k: 'base', p: j }) ? ' prc' : ''}" data-bp="${j}"><i class="bb-ki">${partIcon(p.id, 30)}${spMark(p.id)}</i><small>${C.PARTS[p.id].name}</small></span>`
      : `<span class="bb-k em" data-bp="${j}"><i class="bb-ki">${BAND_EMPTY}</i><small>빈 파츠</small></span>`).join('') + '</span>';
}
function renderBand() {
  const S = C.S; if (!S || !S.pipe || !bandOnNow) return;   // 웨이브 중에는 띠가 접혀 있어 그대로 둔다 (펼 때 bandSync 가 다시 그린다)
  const h = bandHtml(); if (h !== bandH) { bandH = h; bandEl.innerHTML = h; }
}
function bandSync() {
  const S = C.S, on = !!S && !!S.pipe && (mode === 'play' || mode === 'pause') && !!S.prep && S.prep.phase === 'rest' && !S.over && !(pOut && !pOut.sw && m3t);
  const it = !on ? null : sel && sel.from === 'inv' ? S.inv[sel.i] : drag && drag.active && drag.src.from === 'inv' ? S.inv[drag.src.i] : null, tg = !!it && isBasePart(it);
  const tp = !!it && it.kind === 'i' && it.id === 'stone' && promAts('base').some(promCan);   // 승급석: 승급할 수 있는 기지 파츠가 있으면 띠도 빛남
  if (tg !== bandEl.classList.contains('tg')) { bandEl.classList.toggle('tg', tg); elW.classList.toggle('dimb', tg); }
  if (tp !== bandEl.classList.contains('tgp')) bandEl.classList.toggle('tgp', tp);   // 기지 파츠를 고르거나 끄는 중: 띠가 빛나고 무기 칸은 옅게
  if (on === bandOnNow) return;
  bandOnNow = on; $('#app').classList.toggle('bandon', on); bandEl.tabIndex = on ? 0 : -1;
  if (!on) bandInc = null;
  renderBand();
}
// 보스 능력 예고: 칸 표시에 쓰는 도우미
const AB_COL = { lock: '#ff3d5a', corr: '#c04bff', ghost: '#1fa9bb' };
const LOCK_SVG = (n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>`;
// 봉쇄된 무기 칸: 봉쇄 블록과 같은 쇠사슬 두 줄이 양옆에서 들어와 감고, 풀리면 빠진다 (무기 그림과 강화 단계는 사이로 보인다)
const steel = () => theme.scheme === 'light' ? '#3d465c' : '#cdd5e8';   // 쇠 색
const chainT = new WeakMap();                    // 무기 -> { on: 감기기 시작한 때, off: 풀린 때 }. 칸을 다시 그려도 연출이 이어진다
const CHAIN_SVG = (() => {                       // m3Chain 과 같은 모양 (고리 8개)
  let r = '', d = ''; for (let i = 0; i < 8; i++) { r += `<rect x="${i * 15 + 2}" y="2.2" width="11" height="7.6" rx="3.8"/>`; if (i) d += `M${i * 15 - 4.9} 6h9.8`; }
  const hal = 'style="stroke:var(--panel)"', cc = 'stroke="currentColor"';
  return `<svg viewBox="0 0 120 12" width="144" height="14.4" fill="none" stroke-linecap="round" aria-hidden="true"><g ${hal} stroke-width="4.5">${r}</g><g style="fill:var(--panel)">${r}</g><g fill="currentColor" fill-opacity=".16" ${cc} stroke-width="2.3">${r}</g><path d="${d}" ${hal} stroke-width="4.9"/><path d="${d}" ${cc} stroke-width="2.8"/></svg>`;
})();
function chainHtml(w, on, now) {
  let t = chainT.get(w);
  if (on) { if (!t || t.off) chainT.set(w, t = { on: now, off: 0 }); }
  else { if (!t) return ''; if (!t.off) t.off = now; if (now - t.off > 450) { chainT.delete(w); return ''; } }
  return `<span class="chains${on ? '' : ' off'}" style="color:${steel()};--ct:${Math.round((on ? t.on : t.off) - now)}ms"><i>${CHAIN_SVG}</i><i>${CHAIN_SVG}</i></span>`;
}
const MIX_SVG = (n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h4c3 0 5 10 9 10h4M3 17h4c1.400 0 2.500-1.300 3.400-3M13.600 10c.9-1.700 2-3 3.400-3h3M18 4l3 3-3 3M18 14l3 3-3 3"/></svg>`;   // 교란: 섞기
// 외길 (T35): 천칭 꼬리표. 책갈피(맺은 거래 보기)와 같은 천칭인데 가운데 기둥이 위 화살표 (이 무기만 오른다)
const PATH_SVG = (n) => `<svg viewBox="-1 0 26 21" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5h18M3 7.5l-2.5 6M3 7.5l2.5 6M.5 13.5q2.5 3 5 0M21 7.5l-2.5 6M21 7.5l2.5 6M18.5 13.5q2.5 3 5 0M7.5 19.5h9M12 19.5V2M8.6 5.4 12 2l3.4 3.4"/></svg>`;
const PATH_TAG = `<span class="pathic" aria-label="외길 대상">${PATH_SVG(14)}</span>`;
let pathPrev, pathFx = null;   // 지난 대상 무기 (undefined = 아직 모름: 새 게임·불러오기 뒤 첫 값은 날리지 않는다), 날아가는 꼬리표 { w, at: 박히는 때 }
const PATH_FLY = 820;          // 책갈피에서 칸까지 날아가는 시간 (ms)
function pathTagHtml(w, now) {
  if (pathFx && pathFx.w === w) { const d = pathFx.at - now; if (d > -900) return `<span class="pathic in" style="--pt:${Math.round(d)}ms" aria-label="외길 대상">${PATH_SVG(14)}</span>`; }
  else if (pathPrev !== undefined && pathPrev !== w) return '';   // 곧 날아올 꼬리표: 박히기 전에는 안 보인다
  return PATH_TAG;
}
// 대상이 정해지거나 바뀌면 (거래를 맺음, 다른 무기가 더 높아짐) 책갈피에서 금빛 꼬리표가 그 칸으로 날아가 박힌다. 창이 떠 있으면 닫힌 뒤에
function pathSync() {
  const S = C.S; if (!S) { pathPrev = undefined; return; }
  if (!C.hasPact('path')) { if (pathPrev !== null) { pathPrev = null; pathFx = null; } return; }
  const w0 = C.pathW(), w = w0 && S.slots.includes(w0) ? w0 : null;   // 불러온 직후에는 아직 지난 게임의 값일 수 있다
  if (!w) { if (!S.slots.some(Boolean)) pathPrev = null; return; }
  if (pathPrev === undefined) { pathPrev = w; return; }
  if (w === pathPrev) return;
  if (!elO.hidden || markEl.hidden || mode !== 'play' || performance.now() < bannerUntil - 500) return;   // 거래 완료 배너가 거의 끝날 때 떠난다
  pathPrev = w; pathFly(w);
}
function pathFly(w) {
  const S = C.S, k = S.slots.indexOf(w), cell = elW.querySelector(`[data-slot="${k}"]`), now = performance.now();
  S.slotDirty = true;
  if (!cell || RM.matches) { pathFx = null; return; }
  pathFx = { w, at: now + PATH_FLY };
  const A = $('#app').getBoundingClientRect(), m = markEl.getBoundingClientRect(), c = cell.getBoundingClientRect();
  const x0 = m.left + m.width / 2 - A.left, y0 = m.top + m.height * 0.38 - A.top, x1 = c.right - 6.5 - A.left, y1 = c.bottom - 5.5 - A.top, dy = y1 - y0;
  // 책갈피에서 살짝 떠올랐다가 휘며 내려와 칸 귀에 꽂힌다 (3차 곡선, 처음과 끝은 세로로)
  const P = [[x0, y0], [x0 + 26, y0 - 0.12 * dy], [x1 + (x0 - x1) * 0.18 - 18, y1 - 0.55 * dy], [x1, y1]];
  const at = (u) => { const v = 1 - u; return [0, 1].map(i => v * v * v * P[0][i] + 3 * v * v * u * P[1][i] + 3 * v * u * u * P[2][i] + u * u * u * P[3][i]); };
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const mk = (cls, html) => { const e = document.createElement('span'); e.className = cls; e.innerHTML = html; fxLayer.appendChild(e); return e; };
  const path = (sz, sc) => { const f = []; for (let i = 0; i <= 28; i++) { const t = i / 28, [x, y] = at(ease(t)), s = sc(t); f.push({ transform: `translate(${(x - sz / 2).toFixed(1)}px,${(y - sz / 2).toFixed(1)}px) scale(${s.toFixed(3)}) rotate(${(Math.sin(t * Math.PI) * -24).toFixed(1)}deg)`, offset: t }); } return f; };
  for (let i = 6; i >= 1; i--) {   // 흔적: 뒤따르며 작아지고 옅어지는 금빛 티끌 (조금씩 다른 크기와 늦음)
    const sz = 7 - i * 0.7 + (i % 2) * 0.8, e = mk('pathfly-sp', '');
    e.style.width = e.style.height = sz + 'px';
    const a = e.animate(path(sz, (t) => 0.4 + 0.8 * Math.sin(Math.PI * Math.min(1, t * 1.15))), { duration: PATH_FLY, delay: i * 34, easing: 'linear', fill: 'both' });
    e.animate([{ opacity: 0 }, { opacity: 0.85 - i * 0.1, offset: 0.12 }, { opacity: 0.6 - i * 0.07, offset: 0.8 }, { opacity: 0 }], { duration: PATH_FLY, delay: i * 34, fill: 'both' });
    a.onfinish = () => e.remove();
  }
  const f = mk('pathic pathfly', PATH_SVG(14));
  const a = f.animate(path(21, (t) => t < 0.15 ? 0.35 + 0.85 * t / 0.15 : 1.2 - 0.2 * (t - 0.15) / 0.85), { duration: PATH_FLY, easing: 'linear', fill: 'both' });
  a.onfinish = () => f.remove();
  markEl.classList.remove('emit'); void markEl.offsetWidth; markEl.classList.add('emit');   // 책갈피가 한 번 빛난다
}
const SHD_SVG = (n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true"><path fill="currentColor" d="M12 2.5 20 5.500v6c0 5-3.300 8.200-8 10-4.700-1.800-8-5-8-10v-6z"/></svg>`;   // 방패체가 막는 무기
const shBoss = (w) => C.S.enemies.find(e => e.sh && e.sh.up && !e.dead && e.shW === w);   // 이 무기를 막고 있는 방패체
const GHOST_SVG = (n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true"><path fill-rule="evenodd" fill="currentColor" d="M4.500 21V10.500a7.500 7.500 0 0 1 15 0V21l-2.500-2-2.500 2-2.500-2-2.500 2-2.500-2zM9.200 8.600a1.300 1.700 0 1 0 0 3.400 1.300 1.700 0 1 0 0-3.400zM14.800 8.600a1.300 1.700 0 1 0 0 3.400 1.300 1.700 0 1 0 0-3.400z"/></svg>`;   // 망령: 둥근 머리, 물결 옷자락, 두 눈
const ROCK_SVG = (n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true"><path d="M5 18.500 3.500 12 7 6.500l6-2 5.500 3 2 6.500-3 4.500z" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 7.500 11 12l-3 3M11 12l4.500 1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;   // 석화: 돌
// 줄어드는 막대: 애니메이션 길이와 시작 위치를 남은 시간에 맞춘다. 화면을 다시 그려도 끊기지 않고 이어진다
function cdStyle(rem, T0) {
  const T = T0 || C.AB_WARN, r = Math.max(0, Math.min(T, rem)), sp = speed || 1;
  return `--d:${(T / sp).toFixed(2)}s;--l:-${((T - r) / sp).toFixed(2)}s`;
}
// 지금 예고 중인 보스 능력 목록
function abList() {
  const S = C.S, out = [];
  if (!S) return out;
  for (const j of Object.keys(S.locks || {})) { const lk = S.locks[j]; if (lk.w > 0) out.push({ kind: 'lock', i: +j, rem: lk.w, nm: C.ENEMIES.jammer.name, txt: `${+j + 1}번 칸 잠금 예고` }); }
  const b = S.m3;   // 판에 거는 능력 (교란체, 석화체)
  if (b && b.jw) out.push({ kind: 'jumble', i: b.jw.rows.join('') + '/' + (b.jw.cols || []).join(''), rem: b.jw.t, nm: b.jw.rp ? C.PACTS.rapid.name : C.ENEMIES.jumble.name, txt: '블록 한 줄이 바뀝니다' });   // 급류(거래)의 예고도 같은 모양
  if (b && b.sw) out.push({ kind: 'stone', i: b.sw.map(w => w.i).join('.'), rem: Math.min(...b.sw.map(w => w.t)), nm: C.ENEMIES.stone.name, txt: `블록 ${b.sw.length}개가 굳습니다` });
  if (S.corr) out.push({ kind: 'corr', i: S.corr.k, rem: S.corr.t, nm: C.ENEMIES.corrode.name, txt: `${S.corr.k + 1}번 칸 강화 -5 예고` });
  const ri = b ? C.rustAt(b) : -1;   // 부식 블록 (예고가 아니라 지금 걸려 있는 것. 막대는 남은 시간)
  if (ri >= 0) { const L = b.g.filter(o => o && o.ru > 0); out.push({ kind: 'rust', i: L.map(o => o.id).join('.'), rem: Math.max(...L.map(o => o.ru)), T: C.RUST.dur, nm: C.ENEMIES.corrode.name, txt: `부식 블록과 이은 무기 공격력 -${Math.round(C.RUST.cut * 100)}%` }); }
  for (const e of S.enemies) if (e.sh && e.sh.up && e.shW && !e.dead) out.push({ kind: 'shd', i: S.slots.indexOf(e.shW), rem: e.sh.t, T: C.SHLD.up, nm: C.ENEMIES.shield.name, txt: `${C.WEAPONS[e.shW.type].name} 공격을 막음` });
  const si = b ? C.sealAt(b) : -1;   // 봉쇄 블록
  if (si >= 0) out.push({ kind: 'seal', i: b.g[si].id, rem: b.g[si].sl, T: C.SEAL.dur, nm: C.ENEMIES.jammer.name, txt: '봉쇄 블록과 이은 무기는 못 쏨' });
  const rwi = b ? C.rustWarnAt(b) : -1;   // 부식 예고
  if (rwi >= 0) out.push({ kind: 'rustw', i: b.g[rwi].id, rem: b.g[rwi].ruw, T: C.RUST.warn, nm: C.ENEMIES.corrode.name, txt: '블록 하나가 부식 블록이 됩니다' });
  const wi = b ? C.ghostWarnAt(b) : -1;   // 망령 예고 (T17c)
  if (wi >= 0) out.push({ kind: 'ghw', i: b.g[wi].id, rem: b.g[wi].ghw, T: C.GHOST.warn, nm: C.ENEMIES.ghost.name, txt: '블록 하나가 망령 블록이 됩니다' });
  const gi = b ? C.ghostAt(b) : -1;   // 망령 블록
  if (gi >= 0) out.push({ kind: 'ghb', i: b.g[gi].id, rem: b.g[gi].gh, T: C.GHOST.dur, nm: C.ENEMIES.ghost.name, txt: '망령 블록과 이은 무기는 적을 회복' });
  return out;
}
const chipsEl = document.createElement('div'); chipsEl.id = 'abChips'; wrap.insertBefore(chipsEl, toastEl);   // 보스 체력 막대 바로 아래
function updateChips() {
  const L = abList(), key = L.map(a => a.kind + a.i).join('|');
  if (key === abKey) return;
  abKey = key;
  chipsEl.innerHTML = L.map(a => `<div class="abchip ${a.kind}" role="status"><span class="aic">${a.kind === 'lock' || a.kind === 'seal' ? LOCK_SVG(14) : a.kind === 'jumble' ? MIX_SVG(14) : a.kind === 'stone' ? ROCK_SVG(14) : a.kind === 'ghb' || a.kind === 'ghw' ? GHOST_SVG(14) : a.kind === 'rust' || a.kind === 'rustw' ? `<b>½</b>` : a.kind === 'shd' ? SHD_SVG(14) : '<b>-5</b>'}</span><span class="atx"><b>${a.nm}</b>: ${a.txt}</span><i class="cd" style="${cdStyle(a.rem, a.T)}"></i></div>`).join('');
}
// 발동하는 순간: 칸 위에 번쩍임
function abHitFx(kind, i) {
  const el = elW.querySelector(`[data-slot="${i}"]`);
  if (!el) return;
  const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect(), d = document.createElement('div');
  d.className = 'abhit'; d.style.setProperty('--c', AB_COL[kind]);
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px'; d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  d.innerHTML = `<i></i><span>${kind === 'lock' ? LOCK_SVG(22) : '<b>-5</b>'}</span>`;
  while (fxLayer.children.length > 8) fxLayer.firstChild.remove();
  fxLayer.appendChild(d);
  setTimeout(() => d.remove(), 800);
}
// 강화 결과 연출: 글자 없이 효과 위주. 성공하면 빛과 고리, 불꽃, 그리고 위로 올라가는 강화 단계. 실패하면 붉게 흔들리며 X 표시
function burstAt(el, ok, lv, drop, evo) {
  if (!el) return;
  const app = $('#app'), r = el.getBoundingClientRect(), a = app.getBoundingClientRect();
  const d = document.createElement('div');
  const cx = r.left - a.left + r.width / 2;
  d.className = 'upfx ' + (ok ? 'ok' : 'no') + (cx < 60 ? ' edge-l' : cx > a.width - 60 ? ' edge-r' : '');
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px';
  d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  let inner = '<i class="glow"></i>';
  if (ok) {
    inner += `<i class="ring"></i><b>${evo ? '★+' : '+'}${lv}</b>`;
    for (let i = 0; i < 10; i++) {
      const an = i / 10 * Math.PI * 2, dist = 34 + Math.random() * 22;
      inner += `<s style="--dx:${(Math.cos(an) * dist).toFixed(0)}px;--dy:${(Math.sin(an) * dist).toFixed(0)}px"></s>`;
    }
  } else inner += '<u></u>' + (drop ? '<b>-1</b>' : '');
  d.innerHTML = inner;
  while (fxLayer.children.length > 5) fxLayer.firstChild.remove();
  fxLayer.appendChild(d);
  setTimeout(() => d.remove(), 1000);
}

// 밀수 꽝: 생성 버튼이 붉게 흔들리고 '꽝' 글자가 올라간다
function missFx(el) {
  if (!el) return;
  const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect(), d = document.createElement('div');
  d.className = 'upfx no';
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px'; d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  d.innerHTML = '<i class="glow"></i><b>꽝</b>';
  while (fxLayer.children.length > 5) fxLayer.firstChild.remove();
  fxLayer.appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
// 용해로 연출: 칸에서 주황빛이 번지고 불씨가 위로 오른다. 게이지 막대도 잠깐 번쩍인다
function meltFx(el, r0) {
  if (RM.matches) return;
  const app = $('#app'), a = app.getBoundingClientRect(), r = r0 || (el && el.getBoundingClientRect());
  if (!r) return;
  const d = document.createElement('div');
  d.className = 'meltfx';
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px';
  d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  let inner = '<i class="glow"></i>';
  for (let i = 0; i < 6; i++) inner += `<s style="--dx:${((Math.random() - 0.5) * 30).toFixed(0)}px;--dy:${(-22 - Math.random() * 22).toFixed(0)}px;--dl:${(Math.random() * 0.15).toFixed(2)}s"></s>`;
  d.innerHTML = inner;
  while (fxLayer.children.length > 8) fxLayer.firstChild.remove();
  fxLayer.appendChild(d);
  setTimeout(() => d.remove(), 700);
}
// 장착 효과: 칸에 '딱' 맞물리는 짧은 연출. 등급 색의 얇은 사각 테두리가 칸으로 줄어들며 붙고, 네 모서리 표식과 흰 섬광선이 한 번 지나간다 (번짐 없음)
function snapFx(el, g, host) {
  if (RM.matches || !el) return;
  const h = host || $('#app'), a = h.getBoundingClientRect(), r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'eqfx'; d.style.setProperty('--c', GHEX[g]);
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px';
  d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  d.innerHTML = '<i class="fr"><u class="tl"></u><u class="tr"></u><u class="bl"></u><u class="br"></u></i><i class="fl"></i>';
  if (!host) while (fxLayer.children.length > 8) fxLayer.firstChild.remove();
  (host || fxLayer).appendChild(d);
  setTimeout(() => d.remove(), 576);
}
// 무기 칸 또는 대장간 버튼(기지 파츠) 위에 나온다
function equipFx(k, g, j) {   // j: 기지 파츠 칸 (기지 띠가 보이면 그 칸 위에, T44)
  snapFx(k === 'base' ? (bandOnNow && bandEl.querySelector(`[data-bp="${j >= 0 ? j : -1}"] .bb-ki`)) || $('#forgeBtn') : elW.querySelector(`[data-slot="${k}"]`), g);
}
// 전설 파츠가 새로 생기면 그 칸에서 금빛이 터진다 (생성, 제조, 보스 보상)
const legSeen = new WeakSet();
function legendMark() { for (const it of C.S.inv) if (it && it.kind === 'p' && it.g === 3) legSeen.add(it); }
function legendScan() { let n = 0; C.S.inv.forEach((it, i) => { if (it && it.kind === 'p' && it.g === 3 && !legSeen.has(it)) { legSeen.add(it); legendFx(i); n++; } }); return n; }
function legendFx(i) {
  Snd.play('legend');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = invRoot().querySelector(`[data-inv="${i}"]`); if (!el) return;
  const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'lgfx';
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px';
  d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  let inner = '<i class="glow"></i><i class="ring"></i><i class="ring r2"></i>';
  for (let k = 0; k < 12; k++) {
    const an = k / 12 * Math.PI * 2 + Math.random() * 0.4, dist = 30 + Math.random() * 26;
    inner += `<s style="--dx:${(Math.cos(an) * dist).toFixed(0)}px;--dy:${(Math.sin(an) * dist).toFixed(0)}px"></s>`;
  }
  d.innerHTML = inner;
  while (fxTop.children.length > 24) fxTop.firstChild.remove();
  fxTop.appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
/* 영웅 이상이 생성·제조로 나온 순간 (T36 A안): 버튼에서 등급 색 빛이 휘어 날아와 칸에 박히고 칸이 번쩍인다.
   0.3초에 닿고 0.8초 안에 끝나며 따로 그리기만 해 생성을 막지 않는다. 전설은 닿을 때 원래의 금빛 폭발(legendFx)이 이어진다. 창 위에도 보이게 #fxTop 에 그린다 */
const GFX = { fly: 300, fade: 120 };
function gfxBox(i) {
  const el = invRoot().querySelector(`[data-inv="${i}"]`); if (!el) return null;
  const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect();
  return { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height, a };
}
function gfxEl(cls, b, html) {
  const d = document.createElement('div'); d.className = cls;
  if (b) { d.style.left = b.x.toFixed(1) + 'px'; d.style.top = b.y.toFixed(1) + 'px'; d.style.width = b.w.toFixed(1) + 'px'; d.style.height = b.h.toFixed(1) + 'px'; }
  if (html) d.innerHTML = html;
  while (fxTop.children.length > 24) fxTop.firstChild.remove();
  fxTop.appendChild(d); setTimeout(() => d.remove(), 1100);
  return d;
}
function gradeFx(i, g, src) {
  if (!(g >= 2)) return;
  const b = gfxBox(i);
  const land = () => { if (g === 3) legendFx(i); else { Snd.play('hero'); if (b) gfxEl('gcf g2', b); } };
  if (b && src && !RM.matches) setTimeout(land, gradeFly(b, g, src)); else land();
}
function gradeFly(b, g, src) {
  const sr = src.getBoundingClientRect(), a = b.a;
  const ex = b.x + b.w / 2, ey = b.y + b.h / 2;
  const sx = Math.max(sr.left - a.left + 14, Math.min(sr.right - a.left - 14, ex - 30)), sy = sr.top - a.top + 4;   // 버튼 위 가장자리에서 (엄지가 가리는 오른쪽 아래를 피함)
  const dx = ex - sx, dy = ey - sy, L = Math.hypot(dx, dy) || 1, bend = (0.22 + Math.random() * 0.12) * L * (Math.random() < 0.5 ? -1 : 1);
  const cx = (sx + ex) / 2 - dy / L * bend, cy = (sy + ey) / 2 + dx / L * bend;
  const N = g === 3 ? 18 : 13, at = (t) => { const u = 1 - t; return [u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey]; };
  const P = []; for (let k = 0; k <= N; k++) P.push(at(Math.pow(k / N, 1.5)));   // 처음엔 천천히, 칸에 가까울수록 빠르게
  const d = gfxEl('gfa g' + g, null, '<i class="hd"></i>' + '<s></s>'.repeat(N - 1));
  const kf = P.map(([x, y], k) => ({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(0.7 + 0.5 * k / N).toFixed(2)})`, opacity: 1, offset: k / N * GFX.fly / (GFX.fly + GFX.fade) }));
  kf.push({ transform: `translate(${P[N][0].toFixed(1)}px,${P[N][1].toFixed(1)}px) scale(1.7)`, opacity: 0, offset: 1 });   // 박히면 바로 퍼지며 사라진다 (칸 번쩍임이 이어받음)
  d.firstChild.animate(kf, { duration: GFX.fly + GFX.fade, fill: 'forwards' });
  d.querySelectorAll('s').forEach((e, j) => {
    const [x, y] = P[j + 1], jx = (Math.random() - 0.5) * 10, jy = (Math.random() - 0.5) * 10 - 4, sc = (0.45 + 0.55 * (j + 1) / N) * (0.8 + Math.random() * 0.4);
    e.animate([{ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${sc.toFixed(2)})`, opacity: 0.85 }, { transform: `translate(${(x + jx).toFixed(1)}px,${(y + jy).toFixed(1)}px) scale(0.15)`, opacity: 0 }],
      { duration: 340 + Math.random() * 160, delay: (j + 1) / N * GFX.fly, fill: 'forwards', easing: 'ease-out' });
  });
  return GFX.fly;
}
// 무기 창, 기지 창 안에서는 파츠를 받은 칸이 번쩍인다
function flashNode(k, g) { snapFx(elO.querySelector(`[data-wpart="${k}"]`), g, elO); }
// 강화 조각을 얻으면 대장간 버튼이 잠깐 반짝인다
function pulseUp() {
  const b = $('#forgeBtn'); if (!b) return;
  b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
  setTimeout(() => b.classList.remove('pulse'), 700);
}
/* 생성으로 강화 조각을 얻으면 생성 버튼 왼쪽 위에서 조각 서너 개가 튀어 오르며 흐려지고 +N 이 떠올랐다 사라진다 (T14b, 약 0.8초).
   오른손 엄지가 버튼 오른쪽과 아래를 가리므로 왼쪽 위로 띄운다. 대장간 버튼 반짝임(pulseUp)은 그대로 둔다.
   0.6초 안에 또 받으면 새 숫자 없이 떠 있는 숫자에 더해 한 번 부풀고, 조각 묶음은 3개까지만 남는다(연타해도 쌓이지 않음).
   움직임 줄이기면 숫자만 흐려지며 나타났다 사라진다. 생성 버튼은 다시 만들지 않고 #fxLayer 에 따로 그린다 */
const SHFX = { merge: 600, life: 800, keep: 3 };
let shNum = null;   // 떠 있는 숫자 {el, n, at, y, an}
function shardFx(n) {
  const b = $('#genBtn'); if (!b || !(n > 0)) return;
  const a = $('#app').getBoundingClientRect(), r = b.getBoundingClientRect(), rm = RM.matches, now = performance.now();
  const ox = r.left - a.left + Math.max(26, Math.min(56, r.width * 0.24)), oy = r.top - a.top;   // 버튼 위쪽 가장자리의 왼쪽
  if (!rm) {
    const old = fxLayer.querySelectorAll('.shfx');
    for (let i = 0; i <= old.length - SHFX.keep; i++) old[i].remove();
    while (fxLayer.children.length > 8) fxLayer.firstChild.remove();
    const d = document.createElement('div');
    d.className = 'shfx'; d.style.left = ox.toFixed(1) + 'px'; d.style.top = oy.toFixed(1) + 'px';
    const k = Math.random() < 0.5 ? 3 : 4;
    let inner = '<i class="sg"></i>';
    for (let i = 0; i < k; i++) {
      const an = (-168 + (i + 0.2 + Math.random() * 0.6) / k * 70) * Math.PI / 180;   // 왼쪽 위 부채꼴(거의 바로 위 ~ 왼쪽 옆으로 조금 위). 숫자는 오른쪽 위로 뜬다
      const dist = 28 + Math.random() * 22, dx = Math.cos(an) * dist, dy = Math.sin(an) * dist;
      inner += `<i class="sp" style="--x0:${((Math.random() - 0.5) * 16).toFixed(0)}px;--dx:${dx.toFixed(0)}px;--dy:${dy.toFixed(0)}px;--r:${((Math.random() - 0.5) * 220).toFixed(0)}deg;--s:${(0.62 + Math.random() * 0.5).toFixed(2)};--dl:${(Math.random() * 0.12).toFixed(2)}s;--d:${(0.58 + Math.random() * 0.14).toFixed(2)}s"><u>${SHARD}</u></i>`;
    }
    d.innerHTML = inner;
    d.addEventListener('animationend', e => { if (e.target === d) d.remove(); });
    fxLayer.appendChild(d);
  }
  const nx = ox + 18, ny = oy - 6;
  const live = shNum && shNum.el.isConnected && now - shNum.at < SHFX.merge;
  if (live) {                                // 떠 있는 숫자에 더한다: 그 자리에서 다시 또렷해지며 한 번 부푼다
    shNum.n += n; shNum.at = now;
    shNum.el.querySelector('b').textContent = '+' + fmtInt(shNum.n);
    const m = new DOMMatrixReadOnly(getComputedStyle(shNum.el).transform);
    const op = +getComputedStyle(shNum.el).opacity;
    shNum.an.cancel();
    shNum.y = Math.max(-30, m.m42);
    shNum.an = shNumAnim(shNum.el, shNum.y, op, rm);
    if (!rm) shNum.el.querySelector('b').animate([{ transform: 'scale(1.32)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
  } else {
    if (shNum) { shNum.an.cancel(); shNum.el.remove(); }
    const el = document.createElement('div');
    el.className = 'shnum'; el.style.left = nx.toFixed(1) + 'px'; el.style.top = ny.toFixed(1) + 'px';
    el.innerHTML = `<b>+${fmtInt(n)}</b>`;
    fxLayer.appendChild(el);
    shNum = { el, n, at: now, y: 0, an: shNumAnim(el, 0, 0, rm) };
  }
  const cur = shNum;
  cur.an.onfinish = () => { cur.el.remove(); if (shNum === cur) shNum = null; };
}
// 숫자의 움직임: 지금 높이(y)·진하기(op)에서 이어서 위로 떠오르며 흐려진다. 움직임 줄이기면 제자리에서 진하기만
function shNumAnim(el, y, op, rm) {
  const T = (dy, s) => `translate(-50%, ${(rm ? -6 : y + dy).toFixed(1)}px) scale(${rm ? 1 : s})`;
  return el.animate([
    { transform: T(op > 0 ? 0 : 4, op > 0 ? 1 : 0.82), opacity: op, easing: 'cubic-bezier(.2,.8,.3,1)' },   // 빨리 또렷해지며 떠오르고
    { transform: T(-6, 1), opacity: 1, offset: 0.2 },                                                          // 천천히 오르며 머물다
    { transform: T(-11, 1), opacity: 1, offset: 0.6, easing: 'ease-in' },                                      // 흐려진다
    { transform: T(-19, 0.96), opacity: 0 },
  ], { duration: SHFX.life, fill: 'forwards' });
}
function gaugeFlash() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const g = invRoot().querySelector('.gbar'); if (!g) return;
  g.classList.remove('flash'); void g.offsetWidth; g.classList.add('flash');
}

// 진화가 풀릴 때: 붉은 금이 가며 조각이 아래로 흩어진다
function devoFx(el) {
  if (!el) return;
  const a = $('#app').getBoundingClientRect(), r = el.getBoundingClientRect(), d = document.createElement('div');
  d.className = 'devofx';
  d.style.left = (r.left - a.left) + 'px'; d.style.top = (r.top - a.top) + 'px'; d.style.width = r.width + 'px'; d.style.height = r.height + 'px';
  let inner = '<i class="glow"></i><u></u>';
  for (let i = 0; i < 8; i++) inner += `<s style="--dx:${((i - 3.5) * 9).toFixed(0)}px;--dy:${(18 + Math.random() * 18).toFixed(0)}px"></s>`;
  d.innerHTML = inner;
  while (fxLayer.children.length > 8) fxLayer.firstChild.remove();
  fxLayer.appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
/* ---------- 진화하는 순간: 무기 칸에서 약 1.5초 (게임은 멈추지 않는다) ----------
   칸이 어두워지며 아이콘이 빨려 들고(낮은 울림) → 테두리를 따라 무기 색 빛이 한 바퀴 차오르고 → 쿵: 칸이 눌렸다 튀고,
   전장이 아주 약하게 흔들리고, 그 레인에 빛기둥이 솟고, ★ 가 찍힌다. 그 뒤로 칸 둘레에 은은한 빛이 남는다(.slot.evo::after).
   칸 안의 움직임은 CSS 이고 지난 시간(--ea)에서 이어지므로 칸을 다시 그려도 끊기지 않는다. 무기 객체를 따라가서 연출 중에 칸을 옮겨도 된다 */
const EVO_HIT = 0.63;                        // 쿵 하는 순간 (전체 길이에 대한 비율, style.css 의 63% 와 같다)
const evoRun = [];                           // 진행 중인 연출 {w, t0, D, P, path}. 빛기둥이 사라질 때까지 남는다
const evoBorn = new WeakMap();               // 무기별 연출이 끝난 시각: 남는 빛이 그때부터 숨 쉰다 (다시 그려도 위상이 이어진다)
function evoStart(w, k) {
  const el = elW.querySelector(`[data-slot="${k}"]`), D = RM.matches ? 0.6 : 1.5, P = RM.matches ? 0.45 : 0.75, t0 = performance.now();   // P: 빛기둥 길이
  // 테두리 빛이 지나갈 길: 칸 위쪽 가운데에서 시작해 시계 방향으로 한 바퀴 (전장 쪽에서 끝나 빛기둥으로 이어진다)
  const bw = el ? el.offsetWidth : 70, bh = el ? el.offsetHeight : 76, i = 0.75, R = 5.25, x1 = bw - i, y1 = bh - i, f = (v) => +v.toFixed(2);
  const path = `M${f(bw / 2)} ${i}H${f(x1 - R)}A${R} ${R} 0 0 1 ${f(x1)} ${i + R}V${f(y1 - R)}A${R} ${R} 0 0 1 ${f(x1 - R)} ${f(y1)}H${i + R}A${R} ${R} 0 0 1 ${i} ${f(y1 - R)}V${i + R}A${R} ${R} 0 0 1 ${i + R} ${i}Z`;
  for (let j = evoRun.length - 1; j >= 0; j--) if (evoRun[j].w === w) evoRun.splice(j, 1);
  evoRun.push({ w, t0, D, P, path });
  evoBorn.set(w, t0 + D * 1000);
  Snd.play(RM.matches ? 'evolveq' : 'evolve');
  renderWeapons();
  setTimeout(() => {                         // 빛기둥까지 끝나면 연출용 요소를 걷어 낸다 (칸 요소는 그때까지 마지막 모습으로 멈춰 있다. 끄는 중이면 renderWeapons 가 끝날 때까지 미룬다)
    const j = evoRun.findIndex(e => e.w === w && e.t0 === t0); if (j < 0) return;
    evoRun.splice(j, 1); renderWeapons();
  }, Math.max(D, D * EVO_HIT + P) * 1000 + 60);
}
// 무기 칸 안의 연출 요소 (진행 중이면). 어둠, 가운데에 모이는 빛, 빨려 드는 옛 아이콘과 튀어나오는 새 아이콘, 찍히는 ★, 테두리를 도는 빛
function evoSlotHtml(w, now) {
  const e = evoRun.find(o => o.w === w), u = e ? (now - e.t0) / 1000 : 0;
  if (!e || u >= e.D) return null;
  return { style: `;--ed:${e.D}s;--ea:-${u.toFixed(3)}s`,
    html: `<i class="evdk"></i><i class="evcg"></i><span class="evic"><span class="evo-a">${icon(w.type, 26)}</span>${icon(w.type, 26, true)}</span>` +
      `<b class="lv"><i class="evst">★</i>+${w.lv}</b>`,
    ring: `<svg class="evol" aria-hidden="true"><path class="l1" d="${e.path}" pathLength="100" fill="none"/><path class="l2" d="${e.path}" pathLength="100" fill="none"/><path class="l3" d="${e.path}" pathLength="100" fill="none"/></svg>` };
}
// 진화의 빛기둥: 쿵 하는 순간 그 레인의 밑에서 위까지 빠르게 솟고, 밑동부터 떨어져 위로 흩어지며 사라진다 (실제 시간 기준)
function drawEvoPillars(H) {
  const S = C.S, now = performance.now(), rm = RM.matches;
  for (const e of evoRun) {
    const k = S.slots.indexOf(e.w); if (k < 0) continue;
    const p = ((now - e.t0) / 1000 - e.D * EVO_HIT) / e.P;
    if (p < 0 || p >= 1) continue;
    const col = C.WEAPONS[e.w.type].color, hot = VX.hot(col), x = (k + 0.5) * C.LW, sd = e.t0 % 97;
    const len = H * 1.25, top = H - len * (rm ? 1 : VX.ease(p / 0.24, 3));                              // 0.18초 만에 위까지
    const bot = H + len * 0.25 - (rm ? 0 : H * 0.75 * Math.pow(Math.max(0, (p - 0.3) / 0.7), 1.6));   // 끝에는 밑동이 떨어져 위로
    const a = rm ? Math.sin(p * Math.PI) : p < 0.1 ? 0.6 + 4 * p : VX.fade((p - 0.1) / 0.9);
    const wb = Math.sin(now / 53 + sd) * 1.6, nar = 1 - 0.45 * p;
    VX.add();
    VX.pillar(x + wb, top, bot, C.LW * 0.56 * nar, col, (VX.light ? 0.5 : 0.42) * a);   // 넓은 겉빛 (살짝 흔들린다)
    VX.pillar(x - wb * 0.7, top + 14, bot, C.LW * 0.2 * nar, col, 0.85 * a);
    VX.pillar(x, top + 30, bot - 8, 4 * nar, '#ffffff', 0.9 * a);                         // 속빛 (밝은 테마에서도 흰색: 둘레의 색 속에서 빛나 보인다)
    VX.glow(x, H - 4, C.LW * (0.85 - 0.3 * p), col, 0.85 * a * (1 - p), 22);            // 기지 쪽 밑동
    if (!rm) {                               // 기둥을 타고 오르는 빛 알갱이: 옅은 꼬리를 끌며 저마다 다른 빠르기로 (상태 없이 시간으로 계산)
      const mc = VX.light ? '#ffffff' : hot;
      ctx.strokeStyle = VX.light ? col : hot; ctx.fillStyle = mc; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let j = 0; j < 9; j++) {
          const h1 = hash(sd + j * 7.3), h2 = hash(sd * 3.1 + j * 1.7), q = p * (0.65 + 0.7 * h1) + 0.15 * h2;
          const y = H * (0.92 - q), sw = Math.sin(now / 170 + j * 2.1), xx = x + (h2 - 0.5) * C.LW * 0.6 + sw * 3, r = (1 + 1 * h1) * (1 - 0.5 * p);
          if (y < -10) continue;
          if (pass) { ctx.moveTo(xx + r, y); ctx.arc(xx, y, r, 0, TAU); } else { ctx.moveTo(xx, y); ctx.lineTo(xx - sw * 1.5, y + 8 + 18 * h1 * (1 - p)); }
        }
        ctx.globalAlpha = a * (pass ? 0.95 : 0.3); if (pass) ctx.fill(); else ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    }
    VX.norm();
  }
}
// 진화의 쿵: 전장이 아주 약하게 흔들린다 (0.24초)
function evoShake() {
  if (RM.matches) return;
  const now = performance.now();
  for (const e of evoRun) {
    const T = (now - e.t0) / 1000 - e.D * EVO_HIT;
    if (T >= 0 && T < 0.24) { const q = 1 - T / 0.24; ctx.translate(Math.sin(T * 120) * 2.4 * q, Math.cos(T * 97) * 1.6 * q); }
  }
}
// 보스 보상 연출: 죽은 자리에서 등급 색 아이콘이 떠올라 약 0.9초 머문 뒤 들어간 인벤토리 칸으로 날아간다. 칸이 없어 대기 중이면 위로 사라진다
function bossRewards(list) {
  const S = C.S, a = $('#app').getBoundingClientRect(), wr = wrap.getBoundingClientRect(), RMo = RM.matches;
  for (const r of list) {
    const it = r.item, inInv = S.inv.indexOf(it) >= 0;
    if (inInv) { incoming.add(it); if (it.kind === 'p' && it.g === 3) legSeen.add(it); }   // 전설 금빛은 도착할 때 낸다
    const col = it.kind === 'w' ? C.WEAPONS[it.type].color : it.kind === 't' ? theme.v.gold : it.kind === 's' ? '#ffc83d' : GHEX[it.g];   // s: 보급 독점의 조각 보상
    const off = (r.k - (r.n - 1) / 2) * 56;
    const x = Math.max(34, Math.min(a.width - 34, wr.left - a.left + r.x * sc + off)), y = Math.max(46, Math.min(wr.top - a.top + wr.height - 40, wr.top - a.top + r.y * sc));
    const d = document.createElement('div');
    d.className = 'rw'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.setProperty('--c', col);
    d.innerHTML = `<span class="rw-ic">${it.kind === 'w' ? icon(it.type, 34) : it.kind === 't' ? itemPic(it, 34) : it.kind === 's' ? SHARD.replace(/width="15" height="15"/, 'width="34" height="34"') : partIcon(it.id, 34) + spMark(it.id)}</span><span class="rw-l">${r.gold ? '황금 보상' : r.crate ? '보급 상자' : it.kind === 's' ? '조각 +' + fmtInt(it.n) : '보스 보상'}</span>`;
    if (r.gold) d.classList.add('gold');
    d._item = it; d.dataset.until = performance.now() + 2600;
    while (rewLayer.children.length > 6) { const f = rewLayer.firstChild; incoming.delete(f._item); f.remove(); }
    rewLayer.appendChild(d);
    Snd.play('rewpop');
    const finish = () => { incoming.delete(it); const i = C.S.inv.indexOf(it); const cell = i >= 0 && elB.querySelector(`[data-inv="${i}"]`); if (cell) cell.classList.remove('incoming'); return cell; };
    setTimeout(() => {                         // 머문 뒤: 날아가기
      if (!d.isConnected) return;
      const i = C.S === S ? S.inv.indexOf(it) : -1, cell = i >= 0 && elB.querySelector(`[data-inv="${i}"]`);
      d.classList.add('go');
      if (cell && !RMo) {
        const cr = cell.getBoundingClientRect();
        d.style.left = (cr.left - a.left + cr.width / 2) + 'px'; d.style.top = (cr.top - a.top + cr.height / 2) + 'px'; d.classList.add('fly');
        setTimeout(() => { const c2 = finish(); d.remove(); if (c2) { Snd.play('rewland'); c2.classList.remove('new'); void c2.offsetWidth; c2.classList.add('new'); if (it.kind === 'p' && it.g === 3) legendFx(+c2.dataset.inv); } }, 520);
      } else {
        d.classList.add('rise');               // 대기 중(칸이 가득 참): 위로 사라진다
        setTimeout(() => { finish(); d.remove(); }, 480);
      }
    }, 1150);
    setTimeout(() => { finish(); d.remove(); }, 2700);   // 어떤 경우에도 멈춰 남지 않게
  }
}
// 화면에 알릴 진화 사건 (진화가 풀림). quiet: 알림 글은 따로 알리므로 효과만
function drainEvq(quiet) {
  const S = C.S; if (!S || !S.evq || !S.evq.length) return;
  for (const e of S.evq.splice(0)) {
    if (e.k !== 'devo') continue;
    if (skK === e.slot) { skK = -1; skSel = null; }
    if (evoK === e.slot) evoK = -1;
    renderWeapons(); renderOverlay();
    Snd.play('hitcorr');
    devoFx(elW.querySelector(`[data-slot="${e.slot}"]`));
    if (!quiet) say(`<b>진화가 풀렸습니다</b> ${C.WEAPONS[e.type].name} +100`, true, 3200);
  }
}

/* ---------- 하단 인벤토리 ---------- */
function itemInfo(it) {
  if (it.kind === 'w') { const d = C.WEAPONS[it.type]; return `<b style="color:${d.color}">${d.name} ${lvTxt(it)}</b> ${d.desc}`; }
  if (it.kind === 'p') return (isBasePart(it) ? '<b class="btag">기지 파츠</b> ' : '') + partLine(it);   // 전장 카드는 줄글 그대로 (높이가 늘면 정비 카드의 버튼과 겹침)
  if (it.kind === 't') return `<b class="itag">황금 티켓</b> ${'쓰면 다음 보스가 황금체가 됩니다.'}`;
  if (it.kind === 'i') return `<b class="itag">${itemName(it)}</b> ${fxHtml(C.ITEMS[it.id].d(it), 'line')}`;
  return '';
}
// 제조 확률을 정수 %로 (합이 정확히 100이 되도록 가장 큰 나머지부터 올린다)
function oddsPct() {
  const raw = C.craftOdds(), fl = raw.map(Math.floor); let rest = 100 - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { fl[i]++; rest--; } });
  return fl;
}
// 설명 줄: 고른 물건이나 무기의 설명 (아무것도 고르지 않았으면 비어 있다)
// 전장 설명 카드 (T46, 사용자 2026-12-16): [고른 물건 그림 | 이름] 아래에 효과마다 한 줄. 카드가 길어 정비 카드 버튼에 가려져도 줄은 나눈다 (사용자)
function fInfoItem(it) {
  let pic, nm, ds;
  if (it.kind === 'p') { pic = picHtml(it); nm = (isBasePart(it) ? '<b class="btag">기지 파츠</b> ' : '') + `<b class="g${it.g}">[${GR[it.g]}] ${C.PARTS[it.id].name}</b>`; ds = pDesc(it); }
  else if (it.kind === 'i' || it.kind === 't') { pic = `<span class="pic ip">${itemPicN(it, 26)}</span>`; nm = `<b class="itag">${itemName(it)}</b>`; ds = it.kind === 't' ? '쓰면 다음 보스가 황금체가 됩니다.' : fxHtml(C.ITEMS[it.id].d(it)); }
  else return itemInfo(it);
  return `<div class="fi-h">${pic}<span class="fi-n">${nm}</span></div><div class="fi-d">${ds}</div>`;
}
function infoHtml() {
  const S = C.S;
  if (sel && sel.from === 'inv' && S.inv[sel.i]) return S.pipe ? fInfoItem(S.inv[sel.i]) : itemInfo(S.inv[sel.i]);
  if (sel && sel.from === 'slot' && S.slots[sel.k]) {
    const w = S.slots[sel.k], d = C.WEAPONS[w.type];
    return `<b style="color:${d.color}">${d.name} ${lvTxt(w)}</b> 한 번 더 누르면 대장간이 열립니다. 자리를 옮기려면 끌어다 놓으세요.`;
  }
  return S.pipe ? '' : waveRecHtml();
}
/* 정비 카드 위쪽의 지난 웨이브 기록: '웨이브 N 막음' 글자(막을 때 전장에 뜨는 글자의 말투)와 걸린 시간·처치·받은 재화·받은 피해 (core waveRec, 사용자 2026-12-16 안 A + B 글자) */
const WR_SVG = (d) => `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const WR_CLOCK = WR_SVG('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>');
const WR_KILL = WR_SVG('<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>');
const WR_BASE = WR_SVG('<path d="M3 21V10l4-3v4l5-4 5 4V7l4 3v11z"/><path d="M10 21v-5h4v5"/>');
function waveRecHtml() {
  const S = C.S, r = S && S.wr;
  if (!r || !r.done || !S.prep || S.prep.phase !== 'rest') return '';
  const t = Math.max(0, Math.round(r.t)), d = Math.ceil(r.d - 1e-9);
  const cell = (v, ic, l, c) => `<div class="wr-c"><b${c ? ` class="${c}"` : ''}>${v}</b><small>${ic}${l}</small></div>`;
  return `<div class="wr-h">웨이브 ${r.n} <em>막음</em></div><div class="wrec" aria-label="웨이브 ${r.n} 기록">`
    + cell(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, WR_CLOCK, '시간')
    + cell(fmtInt(r.k), WR_KILL, '처치')
    + cell('+' + fmtInt(r.g), '<i>◆</i>', '재화')
    + cell(d > 0 ? '−' + fmtInt(d) : '0', WR_BASE, '받은 피해', d > 0 ? 'dg' : 'z') + '</div>'
    + (C.intrNext() ? `<button type="button" class="wr-bk" data-act="bankOpen" aria-label="통장 열기">${bankPic(18, 'bk-row')}<span id="intrNext">${intrTxt(true)}</span><i aria-hidden="true">›</i></button>` : '');   // 이자 거래 (T47g, T48 통장): 통장 재화와 다음 이자, 누르면 통장 창
}
// real: 연출 중에도 실제 값 (정비 카드를 다시 그릴지 비교하는 글. 보이는 숫자는 bkPaint 가 바꾼다)
function intrTxt(real) { const q = C.intrNext(); return q ? `통장 <b>◆ ${fmtInt(!real && BK.bank != null ? BK.bank : q.bank)}</b> · 다음 이자 <b>◆ ${fmtInt(q.v)}</b> / ${fmtInt(q.cap)}` : ''; }
/* ---------- 통장 그림과 동전 (T48-그림) ---------- */
// 통장 책자: 아이템 그림(ITIC)과 같은 말투. 잉크 바깥선, 옅은 면, 띠와 ◆ 만 금색. 표지(.bk-cv)는 등 쪽을 축으로 열린다(빼기), 안쪽 장은 표지 뒤에
const BANK_IC = (() => {
  const K = 'currentColor', P = (d, x) => `<path d="${d}" ${x}/>`;
  const sh = (d, o) => P(d, `fill="${K}" fill-opacity="${o}" stroke="none"`), ln = (d, w = 1.7, o = 1) => P(d, `stroke="${K}" stroke-width="${w}" stroke-opacity="${o}"`);
  const gf = (d, o) => P(d, `fill="#ffc83d" fill-opacity="${o}" stroke="none"`), gl = (d, w, o = 1) => P(d, `stroke="var(--gold)" stroke-width="${w}" stroke-opacity="${o}"`);
  const CV = 'M5.400 3.200h12.400a1.800 1.800 0 0 1 1.800 1.800v14a1.800 1.800 0 0 1-1.800 1.800H5.400a1.400 1.400 0 0 1-1.400-1.400V4.600a1.400 1.400 0 0 1 1.400-1.400z';
  const PG = 'M5 4.200h14.400v15.600H5z', GEM = 'M13.300 10.300l2.900 3-2.900 3-2.900-3z';
  const page = `<path d="${PG}" fill="var(--panel)" stroke="none"/>` + ln('M8 8h9M8 10.600h9M8 13.200h6.500M8 15.800h7.500', .9, .45) + ln(PG, 1.3);   // 안쪽 장: 줄 친 기록
  const cover = `<path d="${CV}" fill="var(--panel)" stroke="none"/>` + sh(CV, .07) + sh('M13.300 3.200h4.500a1.800 1.800 0 0 1 1.800 1.800v14a1.800 1.800 0 0 1-1.800 1.800h-4.500z', .07)
    + sh('M4 4.600a1.400 1.400 0 0 1 1.400-1.400H7.200v17.600H5.400A1.400 1.400 0 0 1 4 19.400z', .2) + ln('M7.200 3.200v17.600', 1, .55)   // 등
    + gf('M7.200 6h12.400v2.300H7.200z', .5) + gl('M7.200 6h12.400M7.200 8.300h12.400', .8, .7)   // 금색 띠
    + gf(GEM, .85) + P('M13.300 10.300l2.900 3-2.900 3z', `fill="var(--gold)" fill-opacity=".3" stroke="none"`) + gl(GEM, 1.2)
    + ln('M10.300 18.300h6', .9, .45) + P('M9 4.700 11 4.700', 'stroke="#fff" stroke-width="1" stroke-opacity=".8"') + ln(CV);
  return `${page}<g class="bk-cv">${cover}</g>`;
})();
const bankPic = (n, c) => `<svg class="bk-ic${c ? ' ' + c : ''}" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${BANK_IC}</svg>`;
// 가진 재화: 쌓인 동전 (날아가는 동전과 같은 금색 둥근 동전)
const PURSE_IC = (() => {
  const c = (y, o) => `<ellipse cx="12" cy="${y}" rx="7.400" ry="2.500" fill="#ffc83d" fill-opacity="${o}" stroke="currentColor" stroke-width="1.300"/>`, sd = (y) => `<path d="M4.600 ${y}v2a7.400 2.500 0 0 0 14.800 0v-2" fill="#ffc83d" fill-opacity=".3" stroke="currentColor" stroke-width="1.300"/>`;
  return sd(17.600) + c(17.600, .5) + sd(13) + c(13, .5) + sd(8.400) + c(8.400, .75) + `<path d="M12 7.500l1.900 .9-1.900 .9-1.900-.9z" fill="var(--gold)" stroke="none"/><path d="M7.600 7.700q1.200-.9 2.900-1.100" stroke="#fff" stroke-width="1" stroke-opacity=".85" stroke-linecap="round"/>`;
})();
const pursePic = (n) => `<svg class="bk-pu" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke-linejoin="round" aria-hidden="true">${PURSE_IC}</svg>`;
// 날아가는 동전 (황금체 동전과 같은 그림): 통장 창보다 위의 겹 캔버스에 화면 좌표로. 재화는 이미 옮겨져 있고, 보이는 숫자(BK.bank·BK.gold)만 동전이 떠날 때 빠지고 닿을 때 더해진다
const BK = { run: [], bank: null, gold: null, open: 0, raf: 0, cv: null, g: null };
const BK_FLY = 520, BK_GAP = 70;
function bkCanvas() {
  if (!BK.cv) { BK.cv = document.createElement('canvas'); BK.cv.id = 'bkLayer'; $('#app').appendChild(BK.cv); BK.g = BK.cv.getContext('2d'); }
  const ar = $('#app').getBoundingClientRect(), w = Math.round(ar.width * dpr), h = Math.round(ar.height * dpr);
  if (BK.cv.width !== w || BK.cv.height !== h) { BK.cv.width = w; BK.cv.height = h; }
  BK.cv.hidden = false; return ar;
}
function bkStop() {                          // 남은 동전은 버리고 숫자를 실제 값으로
  BK.run.length = 0; BK.bank = BK.gold = null; BK.open = 0; if (BK.cv) BK.cv.hidden = true;
  if (BK.raf) { cancelAnimationFrame(BK.raf); BK.raf = 0; }
  bkPaint();
}
// 동전 n 개를 from → to (화면 좌표의 함수: 그때그때 자리를 다시 잼) 로. v: 옮긴 재화, src·dst: 'bank' | 'gold' | null (보이는 숫자)
function bkFly(from, to, n, v, src, dst, opt = {}) {
  const now = performance.now(), sd = now % 1000;
  for (let k = 0; k < n; k++) {
    const sh = Math.floor(v * (k + 1) / n) - Math.floor(v * k / n);   // 동전마다의 몫 (합 = v)
    BK.run.push({ from, to, t0: now + (opt.at || 0) + k * BK_GAP + hash(sd + k * 3.1) * 30, fl: BK_FLY * (0.85 + 0.3 * hash(sd + k * 5.7)), sd: sd + k * 1.618, sh, src, dst, k, n, up: !!opt.up, go: false });
  }
  if (!BK.raf) BK.raf = requestAnimationFrame(bkStep);
}
function bkBump(el) { if (!el) return; el.classList.remove('bump'); void el.getBoundingClientRect(); el.classList.add('bump'); }
function bkPaint() {                         // 보이는 숫자와 표지 (다시 그려진 요소에도)
  const ie = document.getElementById('intrNext'); if (ie) { const t = intrTxt(); if (ie.innerHTML !== t) ie.innerHTML = t; }
  const S = C.S; if (!S) return;
  const q = C.intrNext(), gb = document.getElementById('bkG'), bb = document.getElementById('bkB');
  if (gb) { const t = '◆ ' + fmtInt(BK.gold != null ? BK.gold : Math.max(0, Math.floor(S.gold))); if (gb.textContent !== t) gb.textContent = t; }
  if (bb && q) { const t = '◆ ' + fmtInt(BK.bank != null ? BK.bank : q.bank); if (bb.textContent !== t) bb.textContent = t; }
  const ic = elO.querySelector('.bk-big'); if (ic) ic.classList.toggle('open', BK.open > 0);
}
const BK_P = [0, 0, 0, 0];
function bkPos(c, T, out) {                  // 시각 T(ms): 살짝 튀어 오른 뒤 옆으로 휘며 가속해 날아가 작아지며 들어간다. 다 왔으면 false
  const a = c.from(), b = c.to(); if (!a || !b) return false;
  const u = T / c.fl; if (u >= 1) return false;
  const h1 = hash(c.sd * 13.1), h2 = hash(c.sd * 7.7 + 1), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const mx = (a[0] + b[0]) / 2 + (h1 - 0.5) * 70, my = Math.min(a[1], b[1]) - (c.up ? 26 : 18) - 22 * h2, k = 1 - e;
  out[0] = k * k * a[0] + 2 * k * e * mx + e * e * b[0]; out[1] = k * k * a[1] + 2 * k * e * my + e * e * b[1];
  out[2] = Math.min(1, 0.6 + u * 3) * (u > 0.82 ? 1 - (u - 0.82) / 0.18 * 0.55 : 1); out[3] = u > 0.9 ? 1 - (u - 0.9) / 0.1 * 0.7 : 1; return true;
}
function bkStep() {
  BK.raf = 0; if (!BK.run.length) { if (BK.cv) BK.cv.hidden = true; BK.open = 0; bkPaint(); return; }
  const ar = bkCanvas(), g = BK.g, now = performance.now(), light = theme.scheme === 'light', R0 = 6.5;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, BK.cv.width, BK.cv.height); g.setTransform(dpr, 0, 0, dpr, -ar.left * dpr, -ar.top * dpr);
  for (let i = BK.run.length - 1; i >= 0; i--) {
    const c = BK.run[i], T = now - c.t0;
    if (T < 0) continue;
    if (!c.go) { c.go = true; if (c.src) BK[c.src] -= c.sh; }   // 떠날 때 보이는 숫자에서 빠진다
    if (!bkPos(c, T, BK_P)) {                // 닿음: 숫자에 더하고 그 그림이 튄다
      BK.run.splice(i, 1);
      if (c.dst) BK[c.dst] += c.sh;
      bkBump(c.to.el && c.to.el()); Snd.play('coin');
      continue;
    }
    for (let j = 3; j >= 0; j--) {           // 황금체 동전과 같은 그림: 지나온 자리에 옅은 잔상 셋, 돌며 날아간다
      if (!bkPos(c, T - j * 26, BK_P)) continue;
      const [x, y, s, al] = BK_P, rr = R0 * s * (j ? 1 - j * 0.18 : 1), a = al * (j ? (T - j * 26 > 0 ? 0.32 - j * 0.08 : 0) : 1);
      if (!(a > 0.02)) continue;
      const sw = Math.max(0.22, Math.abs(Math.cos((T - j * 26) / 85 + c.sd * 6)));
      g.globalAlpha = a; g.beginPath(); g.ellipse(x, y, rr * sw, rr, 0, 0, Math.PI * 2); g.fillStyle = TC.goldB; g.fill();
      if (!j) {
        g.lineWidth = 1.4; g.strokeStyle = TC.gold; g.stroke();
        g.beginPath(); g.ellipse(x - rr * sw * 0.25, y - rr * 0.3, rr * sw * 0.35, rr * 0.28, 0, 0, Math.PI * 2); g.fillStyle = light ? TC.goldA : '#fff7d6'; g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  if (!BK.run.length) { BK.bank = BK.gold = null; BK.open = 0; }
  bkPaint();
  if (BK.run.length) BK.raf = requestAnimationFrame(bkStep); else BK.cv.hidden = true;
}
// 자리: 요소 가운데 (dy: 높이에 대한 비율로 아래로). 요소가 없거나 안 보이면 null
const bkAt = (sel, dy = 0) => { const f = () => { const el = typeof sel === 'string' ? document.querySelector(sel) : sel(); if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height * (0.5 + dy)] : null; }; f.el = () => typeof sel === 'string' ? document.querySelector(sel) : sel(); return f; };
// 웨이브를 막아 이자가 붙음: 정비 카드가 내려온 뒤 '이자 ◆ +N' 글자 자리에서 동전이 통장 그림으로. 개수는 최대 이자에 대한 비율로 3~8
function bkInterest() {
  const S = C.S, q = C.intrNext(), iv = pOut && pOut.iv; if (!iv || !q || pOut.ivGo) return;
  pOut.ivGo = true;
  const ic = prepEl.querySelector('.bk-row'), fr = cv.getBoundingClientRect(), x0 = pOut.ivX, y0 = pOut.ivY;
  if (!ic || !ic.getBoundingClientRect().width || x0 == null || RM.matches) { bkStop(); bkBump(ic); return; }
  const n = Math.max(3, Math.min(8, Math.round(3 + 5 * iv / Math.max(1, q.cap))));
  bkStop(); BK.bank = q.bank - iv;
  for (let k = 0; k < n; k++) {
    const dx = (k / Math.max(1, n - 1) - 0.5) * 70 + (hash(k * 2.3 + iv) - 0.5) * 10;   // 글자 폭에 걸쳐 나온다
    const from = () => [fr.left + (x0 * sc) + dx, fr.top + y0 * sc - 6];
    bkFly(from, bkAt(() => prepEl.querySelector('.bk-row')), 1, Math.floor(iv * (k + 1) / n) - Math.floor(iv * k / n), null, 'bank', { at: k * (BK_GAP - 20) });
  }
}
// 통장 창의 넣기(v > 0)·빼기: 동전이 쌓인 동전 ↔ 통장 책자. 뺄 때는 책자가 열려 있다
function bkMoveFx(g0, b0, v) {
  if (!v || RM.matches) { bkStop(); bkBump(elO.querySelector(v > 0 ? '.bk-big' : '.bk-pu')); return; }
  bkStop(); BK.gold = g0; BK.bank = b0;
  const n = Math.max(3, Math.min(8, Math.round(3 + 5 * Math.abs(v) / Math.max(1, g0 + b0)))), P = bkAt(() => elO.querySelector('.bk-pu'), -0.1), B = bkAt(() => elO.querySelector('.bk-big'), -0.05);
  if (v > 0) bkFly(P, B, n, v, 'gold', 'bank');
  else { BK.open = 1; bkFly(B, P, n, -v, 'bank', 'gold', { at: 140, up: true }); }
  bkPaint();
}
/* 통장 창 (T48, 이자 거래): 정비 때 재화를 넣고 뺀다. 상한까지 = 다음 이자가 최대가 되는 만큼만 넣기 */
let bankUI = false;
function bankHtml() {
  const S = C.S, q = C.intrNext(), g = Math.max(0, Math.floor(S.gold)), b = q.bank, up = Math.max(0, Math.min(g, q.full - b));
  const bt = (d, v, t) => `<button type="button" class="btn" data-bk="${d * v}"${v > 0 ? '' : ' disabled'}>${t}</button>`;
  const gs = BK.gold != null ? BK.gold : g, bs = BK.bank != null ? BK.bank : b;
  return `<div class="modal bank"><h2>통장</h2>
    <div class="bk-s"><div>${pursePic(34)}<small>가진 재화</small><b id="bkG">◆ ${fmtInt(gs)}</b></div><div>${bankPic(34, 'bk-big' + (BK.open ? ' open' : ''))}<small>통장</small><b id="bkB">◆ ${fmtInt(bs)}</b></div></div>
    <p class="bk-i">다음 웨이브 이자 <b>◆ ${fmtInt(q.v)}</b> · 최대 ◆ ${fmtInt(q.cap)}</p>
    <div class="bk-g"><small>넣기</small>${bt(1, Math.floor(g / 2), '절반')}${bt(1, up, '최대 이자만큼')}${bt(1, g, '전부')}</div>
    <div class="bk-g"><small>빼기</small>${bt(-1, Math.floor(b / 2), '절반')}${bt(-1, b, '전부')}</div>
    <button type="button" class="btn" data-act="bankNo">닫기</button></div>`;
}
function updateInfo() {
  const S = C.S;
  if (S && S.pipe) {                        // 연결 모드 (T44): 설명 줄 자리는 기지 띠가 쓰고, 설명과 기록은 정비 때 비어 있는 전장의 카드로
    const h = mode === 'play' && fInfoOk() ? infoHtml() : '';
    if (h !== fInfoH) { fInfoH = h; fInfoEl.innerHTML = h; prepEl.classList.toggle('isel', !!h); }   // 물건을 고른 동안은 정비 카드의 기록을 접는다 (설명 카드와 겹치지 않게, 버튼 자리는 그대로)
    if (fInfoEl.hidden !== !h) fInfoEl.hidden = !h;
    return;
  }
  const el = elB.querySelector('.info'); if (!el) return;
  el.innerHTML = infoHtml();
}
let fInfoH = '';
const fInfoOk = () => { const S = C.S; return !!S.prep && S.prep.phase === 'rest' && !S.over && !(pOut && !pOut.sw) && !chHold(); };
// 용해로 탭이 열려 있으면 인벤토리 칸은 대장간 창 안에 있다
const invRoot = () => meltMode && !elO.hidden ? elO : elB;
function cellHtml(it, i, mv) {   // mv: 용해로 탭의 칸 (녹일 것 고르기)
  let inner = '', cls = 'cell';
  if (!it) cls += ' empty';
  else if (it.kind === 'w') { inner = icon(it.type, 20, it.evo) + `<b>${lvTxt(it)}</b>`; cls += ' kw' + (it.evo ? ' evo' : ''); }
  else if (it.kind === 'p') { inner = partIcon(it.id, 26) + spMark(it.id); cls += ' kp g' + it.g + (isBasePart(it) ? ' kb' : ''); }
  else { inner = itemPicN(it, 26); cls += ' ki'; }
  const meltable = mv && C.meltable(it);
  if (mv) cls += meltable ? ' meltable' : ' dim';
  if (meltable && meltSet.has(i)) { cls += ' msel'; inner += `<span class="mchk"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg></span>`; }
  else if (meltable) inner += '<span class="mcue"><i></i><i></i></span>';
  if (!mv && sel && sel.from === 'inv' && sel.i === i) cls += ' sel';
  else if (!mv && stoneSel() && promCan(i)) cls += ' tg';   // 승급석을 고름: 승급할 수 있는 파츠
  if (i === newCell) cls += ' new';
  if (it && incoming.has(it)) cls += ' incoming';
  return `<button type="button" class="${cls}" data-inv="${i}" aria-label="인벤토리 ${i + 1}번 칸${meltable && meltSet.has(i) ? ' 선택됨' : ''}">${inner}</button>`;
}
// 다음 웨이브 확인 창 (사용자 2026-12-16): 아직 할 수 있는 것. 조건마다 설정에서 끌 수 있다 (opts.askUp·askPart·askGen)
// up: 강화 단계가 가장 높은 무기를 지금 조각으로 강화할 수 있음 (100강은 진화 차례라 뺌. 낮은 무기는 일부러 안 할 수 있어 보지 않는다)
// part: 빈 파츠 칸에 달 수 있는 파츠가 인벤토리에 있음 (무기·기지). gen: 생성할 재화가 있음
function askList() {
  const S = C.S, out = []; if (!S) return out;
  if (opts.askUp) {
    let k = -1; S.slots.forEach((w, i) => { if (w && (k < 0 || C.effLv(w) > C.effLv(S.slots[k]))) k = i; });
    const w = k >= 0 && S.slots[k], u = w && C.upgradeInfo(w);
    if (u && !u.max && u.have >= u.cost) out.push({ id: 'up', k, w, u });
  }
  if (opts.askPart) {
    const fits = (it) => {
      if (C.PARTS[it.id].base) { const b = S.base; return !!b && b.parts.some((p, j) => !p && !C.partDup(b, it.id, j)); }
      return S.slots.some(w => w && C.partOn(it.id, w.type) && w.parts.some((p, j) => !p && !C.partDup(w, it.id, j)));
    };
    let i0 = -1, n = 0;
    S.inv.forEach((it, i) => { if (it && it.kind === 'p' && fits(it)) { n++; if (i0 < 0 || it.g > S.inv[i0].g) i0 = i; } });
    if (n) out.push({ id: 'part', i: i0, n });
  }
  if (opts.askGen && !C.genBan() && C.goldCount() >= C.genPay() && C.freeSlot() >= 0) out.push({ id: 'gen', n: C.goldCount(), c: C.genPay() });
  return out;
}
function askEnd() {   // 창을 닫는다. '띄우지 않기'를 표시했으면 지금 뜬 조건을 끈다
  if (askMute) { for (const r of askList()) opts[{ up: 'askUp', part: 'askPart', gen: 'askGen' }[r.id]] = false; saveOpts(); }
  prepAsk = false; askMute = false;
}
const GOLD_IC = `<svg viewBox="0 0 24 24" width="26" height="26" ${SVG_ATTR}><path d="M12 2.5l8.500 9.500-8.500 9.500L3.500 12z" fill="currentColor" fill-opacity=".14"/><path d="M12 2.500v19M3.500 12h17" stroke-opacity=".35" stroke-width="1.2"/></svg>`;
function askHtml(L) {
  const S = C.S, rows = L.map(r => {
    let ic, t, d;
    if (r.id === 'up') { ic = `<span class="cell kw${r.w.evo ? ' evo' : ''}">${icon(r.w.type, 20, r.w.evo)}<b>${lvTxt(r.w)}</b></span>`; t = '강화'; d = `${SHARD}${fmtInt(r.u.have)} <small>필요 ${fmtInt(r.u.cost)}</small>`; }
    else if (r.id === 'part') { const it = S.inv[r.i]; ic = `<span class="cell kp g${it.g}${isBasePart(it) ? ' kb' : ''}">${partIcon(it.id, 26)}${spMark(it.id)}</span>`; t = '파츠 장착'; d = `빈 칸에 달 수 있는 파츠 ${r.n}개`; }
    else { ic = `<span class="cell kg">${GOLD_IC}</span>`; t = '생성'; d = `◆ ${fmtInt(r.n)} <small>비용 ${fmtInt(r.c)}</small>`; }
    return `<button type="button" class="pa-row" data-ar="${r.id}">${ic}<span class="pa-tx"><b>${t}</b><span>${d}</span></span><i class="pa-go"></i></button>`;
  }).join('');
  return `<div class="modal pask"><p class="ask-msg">아직 할 수 있는 것이 있습니다</p><div class="pa-rows">${rows}</div>
    <button type="button" class="pa-mute${askMute ? ' on' : ''}" data-act="prepAskMute" role="checkbox" aria-checked="${askMute}"><i class="pa-chk"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></i><span>위 조건일 때 알림창 띄우지 않기</span></button>
    <div class="acts pa-acts"><button type="button" class="btn primary" data-act="prepAskNo">뒤로가기</button><button type="button" class="btn" data-act="prepAskGo">다음 웨이브로</button></div></div>`;
}
// 지금 가진 조각으로 강화할 수 있는 무기나 기지가 있는가
function canUp() {
  const S = C.S; if (!S) return false;
  for (const t of S.slots.concat([S.base])) { if (!t) continue; const u = C.upgradeInfo(t); if (!u.max && u.have >= u.cost) return true; }
  return false;
}
// 아이템·티켓 버리기 버튼: 첫 누름은 무장(한 번 더 누르면 버림), 3초가 지나면 풀림
function dropBtn(i) {
  const arm = confirmDrop && dropArmI === i && armWhat === 'drop';
  return `<button type="button" class="btn ember${arm ? ' armed' : ''}" data-act="dropItem">${arm ? '한 번 더 누르면 버림' : '버리기'}</button>`;
}
function invHtml() {
  const S = C.S;
  let acts, cols = '';
  if (!sel) {                               // 생성과 대장간 (T13e: 강화·용해로·기지는 대장간 안으로)
    cols = ' gf' + (prepWave() ? ' plock' : '');
    const canGen = C.goldCount() >= C.genPay() && C.freeSlot() >= 0;
    acts = `<button type="button" class="btn primary gen${canGen ? ' hint' : ' off'}" id="genBtn" data-act="gen" data-hold="gen"><span class="gc"><b id="genHave">◆ ${fmtInt(C.goldCount())}</b><small id="genCost">비용 ${C.genPay()}</small></span><span>생성</span></button>
      <button type="button" class="btn forge${canUp() ? ' hint' : ''}" id="forgeBtn" data-act="forge"><span class="gc fsh"><b>${SHARD}<i id="forgeHave" data-n="${fmtInt(C.shardCount()).length}">${fmtInt(C.shardCount())}</i></b><small>강화 조각</small></span><span>대장간</span></button>`;   // T17g: 강화 조각 수
  } else if (sel.from === 'inv') {
    const it = S.inv[sel.i];
    const marm = confirmDrop && dropArmI === sel.i && armWhat === 'melt';
    const melt = it && (it.kind === 'p' || it.kind === 'w') ? `<button type="button" class="btn ember${marm ? ' armed' : ''}" data-act="meltOne">${marm ? '한 번 더 누르면 분해' : `분해 <small>+${C.meltValue(it)}</small>`}</button>` : '';
    const pr = C.promoteInfo(sel.i), up = pr && pr.have ? `<button type="button" class="btn${pr.have < pr.need ? ' off' : ''}" data-act="promote">승급 <small>승급석 ${pr.need}</small></button>` : '';
    if (it && isBasePart(it)) { cols = up ? ' three2' : ' two2'; acts = '<button type="button" class="btn primary" data-act="bequip">기지에 장착</button>' + up + melt; }
    else if (it && it.kind === 't') { cols = ' two2'; acts = '<button type="button" class="btn primary gold" data-act="useTicket">사용</button>' + dropBtn(sel.i); }
    else if (it && it.kind === 'i') {          // 아이템 (T25): 승급석은 파츠 쪽에서, 증강 재선택권은 무기 칸을 눌러 쓴다. 버리기는 두 번 눌러야 실행 (사용자 2026-12-08)
      const t = it.id === 'stone' ? '승급할 파츠를 고르세요' : it.id === 'reaug' ? '무기 칸을 고르세요' : it.id === 'pouch' && C.pouchMax(sel.i) < 1 ? '놓을 자리가 없습니다' : '';
      cols = ' two2';
      acts = (t ? `<button type="button" class="btn off" disabled>${t}</button>` : `<button type="button" class="btn primary" data-act="useItem">${it.id === 'safe' || it.id === 'vault' ? '열기' : '사용'}</button>`);
      if (it.id === 'stone' && promAts('base').some(promCan)) { cols = ' three2'; acts += '<button type="button" class="btn" data-act="promBase">기지 파츠</button>'; }
      acts += dropBtn(sel.i);
    }
    else { cols = up ? ' two2' : ''; acts = up + melt; }
  } else {
    acts = '<button type="button" class="btn" data-act="wopen">대장간 열기</button>';
  }
  return `${S.pipe ? '' : '<div class="info"></div>'}
    <div class="inv">${S.inv.map((it, i) => cellHtml(it, i)).join('')}</div>
    <div class="acts${cols}">${acts}</div>`;
}
function upText(t) {
  const u = C.upgradeInfo(t);
  return u.max ? '최대 강화' : `필요 ${u.cost} · 보유 ${fmtInt(u.have)} · 성공 ${Math.round(u.rate * 100)}%`;
}
function renderBottom() {
  const S = C.S; if (!S) return;
  if (drag) { needRender = true; return; }
  if (m3Shown()) { m3Mount(); updateInfo(); return; }      // 웨이브 중: 인벤토리 대신 연결 판 (한 번 만든 캔버스는 다시 만들지 않는다)
  if (sel && sel.from === 'slot' && !S.slots[sel.k]) sel = null;
  if (sel && sel.from === 'inv' && !S.inv[sel.i]) sel = null;
  if (!sel) confirmDrop = false;
  for (const i of [...meltSet]) { const it = S.inv[i]; if (!meltMode || !it || (it.kind !== 'p' && it.kind !== 'w')) meltSet.delete(i); }
  elB.classList.remove('m3on');
  const html = invHtml();
  if (!holdKeep(elB, html)) elB.innerHTML = html;
  updateInfo();
  if (pOut && pOut.sw && performance.now() - pOut.sw <= outT().rise + 300) invRise();   // 웨이브를 막고 정비로: 떠오르는 중
}
/* 누르고 있는 버튼(꾹 누르기, T14c)이 root 안에 있으면 다시 만들지 않고 새 내용에 맞춰 제자리에서 고친다(같은 자리의 같은 태그는 남기고 속성·글자만 바꾼다).
   그 버튼이 없어지는 갱신(다른 창 등)은 손을 뗀 뒤로 미룬다. 반환이 참이면 처리했으니 부른 쪽은 innerHTML 을 쓰지 않는다 */
function holdKeep(root, html) {
  const h = hold; if (!h || !h.btn.isConnected || !root.contains(h.btn)) return false;
  if (!html.includes(`data-hold="${h.act}"`)) { h.dirty = true; return true; }
  const t = document.createElement('template'); t.innerHTML = html;
  morphKids(root, [...root.childNodes], [...t.content.childNodes], null);
  if (!h.btn.isConnected) { h.dirty = true; h.stop = true; }   // 생기지 않을 일: 버튼을 잃으면 멈추고 뗀 뒤에 다시 그린다
  return true;
}
function morphKids(p, a, b, ref) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) morphTo(a[i], b[i]);
  for (let i = n; i < a.length; i++) a[i].remove();
  for (let i = n; i < b.length; i++) p.insertBefore(b[i], ref);
}
function morphTo(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  const keep = !!hold && a === hold.btn;   // 누르고 있는 버튼: disabled 는 손을 뗀 뒤에 (누르는 중에 꺼진 버튼이 신호를 놓치지 않게)
  for (const n of a.getAttributeNames()) if (!b.hasAttribute(n) && !(keep && n === 'disabled')) a.removeAttribute(n);
  for (const n of b.getAttributeNames()) { if (keep && n === 'disabled') continue; const v = b.getAttribute(n); if (a.getAttribute(n) !== v) a.setAttribute(n, v); }
  const fx = hkv && hkv.el.parentNode === a ? hkv.el : null;   // 버튼 안의 빛은 남긴다
  morphKids(a, [...a.childNodes].filter(x => x !== fx), [...b.childNodes], fx);
}
function meltNow() { const m = C.meltCount(); return m === Infinity ? '∞' : m; }
function renderAll() { abKey = ''; syncTest(); renderWeapons(); renderBottom(); renderOverlay(); updateChips(); updateMark(); }
// 자주 바뀌는 숫자만 가볍게 갱신 (버튼을 새로 만들지 않아 누르는 도중에 끊기지 않는다)
function lightUpdate() {
  const S = C.S; if (!S) return;
  if (S.pipe) updateInfo();                 // 전장 카드 (T44): 도전 막이 걷히는 때 등
  updateChips(); updateMark();
  const pl = S.pipe && S.m3 ? C.pipeLinks() : null;
  for (let k = 0; k < C.LANES; k++) {       // 예열: 무기 칸이 붉게 빛난다
    const w = S.slots[k], cell = elW.children[k]; if (!cell) continue;
    const off = !!w && prepWave() && ((!!S.pipe && !!S.m3 && !pl[k][3] && pl[k][0] < C.pipeP().need) || !!S.warmOn);   // 연결이 모자란 무기, 예열 중: 꺼짐
    if (cell.classList.contains('dormant') !== off) cell.classList.toggle('dormant', off);
    const h = w && w.evo ? C.heatLevel(w) : 0;
    if (h > 0) { cell.classList.add('heat'); cell.style.setProperty('--heat', h.toFixed(2)); }
    else if (cell.classList.contains('heat')) { cell.classList.remove('heat'); cell.style.removeProperty('--heat'); }
  }
  if (bannerEl.classList.contains('show') && performance.now() > bannerUntil) bannerEl.classList.remove('show');
  for (const d of rewLayer.children) if (performance.now() > +d.dataset.until) { incoming.delete(d._item); d.remove(); }
  if (confirmDrop && performance.now() - dropArmAt > 3000) {      // 3초가 지나면 분해 무장 해제 (버튼을 새로 만들지 않고 그 자리에서 되돌린다)
    confirmDrop = false;
    const m = elB.querySelector('[data-act="meltOne"].armed'); const it = sel && sel.from === 'inv' ? C.S.inv[sel.i] : null;
    if (m && it) { m.classList.remove('armed'); m.innerHTML = `분해 <small>+${C.meltValue(it)}</small>`; }
    const d = elB.querySelector('[data-act="dropItem"].armed'); if (d) { d.classList.remove('armed'); d.textContent = '버리기'; }
  }
  if (toastEl.classList.contains('show') && performance.now() > msgUntil) {
    toastEl.classList.remove('show');
    if (msg) { msg = ''; updateWInfo(); }
  }
  const g = $('#genBtn');
  if (g) {
    const can = C.goldCount() >= C.genPay() && C.freeSlot() >= 0;
    g.classList.toggle('off', !can); g.classList.toggle('hint', can);
    const h = $('#genHave'), ht = '◆ ' + fmtInt(C.goldCount()); if (h.textContent !== ht) h.textContent = ht;
    const c = $('#genCost'), t = '비용 ' + C.genPay(); if (c.textContent !== t) c.textContent = t;
  }
  const ie = $('#intrNext'); if (ie) { const t = intrTxt(); if (ie.innerHTML !== t) ie.innerHTML = t; }
  const fb = $('#forgeBtn'); if (fb) fb.classList.toggle('hint', canUp());
  const fh = $('#forgeHave'); if (fh) { const t = fmtInt(C.shardCount()); if (fh.textContent !== t) { fh.textContent = t; fh.dataset.n = t.length; } }
}

/* ---------- 무기 창과 기지 창 ---------- */
// 대장간의 알림 (T16b): 평소에는 자리를 차지하지 않고, 알림이 있을 때만 카드 아래쪽에 겹쳐 뜬다 (강화 버튼이 밀리지 않게)
function wInfoHtml() {
  return msg ? `<span class="${msgWarn ? 'warn' : ''}">${msg}</span>` : '';
}
function updateWInfo() {
  const el = $('#wmInfo');
  if (el && C.S && (wmodal >= 0 || bmodal)) el.innerHTML = wInfoHtml();
}
function partNodes(parts, pre) {
  return parts.map((p, k) => p
    ? `<button type="button" class="pt ${pre}${k} g${p.g}" data-wpart="${k}">${partIcon(p.id, 22)}<small>${C.PARTS[p.id].name}</small></button>`
    : `<button type="button" class="pt ${pre}${k} empty" data-wpart="${k}">파츠</button>`).join('');
}
function coreCls() { return lastUp && performance.now() - lastUp.at < 900 ? (lastUp.ok ? ' up-ok' : ' up-no') : ''; }
/* ---------- 대장간 (T13e) ----------
   무기 강화·진화·스킬·파츠, 기지 강화·파츠, 용해로를 한 창에 모은다. 탭은 무기 / 기지 / 용해로.
   무기 탭은 wmodal(고른 무기 칸), 기지 탭은 bmodal, 용해로 탭은 meltMode 로 나타낸다 (예전 무기 창·기지 창의 상태를 그대로 쓴다) */
const ICON_W = (s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" ${SVG_ATTR}><path d="M4 20.5h16"/><path d="M6.5 20.5V17a5.5 5.5 0 0 1 11 0v3.5"/><path d="M12 11.5V3"/><path d="M9.5 3h5"/></svg>`;   // 무기 탭: 포탑
const ANVIL = (s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" ${SVG_ATTR}><path d="M3 8.5h12.5c2.4 0 4.4-1.3 5.5-3.5H3z"/><path d="M7 8.5V12h7.5V8.5"/><path d="M8.6 12 7 16.5h9.5L14.9 12"/><path d="M5 20.5h13.5v-4H5z"/></svg>`;   // 대장간: 모루
const fOpen = () => wmodal >= 0 || bmodal || meltMode;
function fgHead() {
  const t = meltMode ? 'm' : bmodal ? 'b' : 'w', has = C.S.slots.some(Boolean);
  const tab = (id, ic, nm) => `<button type="button" class="${t === id ? 'on' : ''}" data-ft="${id}"${id === 'w' && !has ? ' disabled' : ''}>${ic}<span>${nm}</span></button>`;
  return `<div class="wm-head fg-head"><span class="nm">${ANVIL(22)}대장간</span><button type="button" class="x" data-act="wclose">닫기</button></div>
    <div class="fg-tabs">${tab('w', ICON_W(17), '무기')}${tab('b', BASEICON(17), '기지')}${tab('m', FLAME, '용해로')}</div>`;
}
function fgChips(k0) {   // 무기 고르기 줄 (무기 칸 5개와 같은 순서)
  return `<div class="fg-chips">${C.S.slots.map((w, k) => w
    ? `<button type="button" class="fg-chip${k === k0 ? ' on' + coreCls() : ''}${w.evo ? ' evo' : ''}" data-fw="${k}" aria-label="${C.WEAPONS[w.type].name}">${icon(w.type, 22, w.evo)}<b style="color:${C.WEAPONS[w.type].color}">${lvTxt(w)}</b></button>`
    : '<span class="fg-chip empty"></span>').join('')}</div>`;
}
// 빈 파츠 칸 (T16b): 인벤토리에 이 칸에 달 수 있는 파츠가 있으면 강조색 점선이 숨 쉬고 가운데 + (글 없음).
// 고르는 목록(wpickHtml)과 같은 기준에, 범위 무기 전용 파츠는 범위 공격이 있는 무기만. 잘 맞는지(파츠 추천)와는 따로
const FPT_ADD = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 6.5v11M6.5 12h11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
function partAddable(w) {   // w = 무기 (없으면 기지)
  const area = w ? C.stats(w).capOn : false;
  return C.S.inv.some(it => it && it.kind === 'p' && isBasePart(it) === !w && (!w || ((!C.PARTS[it.id].area || area) && C.partOn(it.id, w.type))));
}
function fgParts(parts, w) {
  const can = parts.includes(null) && partAddable(w);
  return `<div class="fg-parts n${parts.length}">${parts.map((p, k) => p
    ? `<button type="button" class="fpt g${p.g}" data-wpart="${k}">${partIcon(p.id, 22)}<small>${C.PARTS[p.id].name}</small></button>`
    : can ? `<button type="button" class="fpt empty can" data-wpart="${k}" aria-label="파츠 장착">${FPT_ADD}</button>`
    : `<button type="button" class="fpt empty" data-wpart="${k}">파츠</button>`).join('')}</div>`;
}
// 강화 버튼: 창 너비만큼, 보유 조각 · 필요 · 성공 확률을 함께 적는다
function fgUp(t, act) {
  const u = C.upgradeInfo(t);
  if (u.max) return `<button type="button" class="btn fg-up max" data-hold="${act}" disabled><span class="fl">강화</span><span class="fmx">최대 강화</span></button>`;
  const ok = u.have >= u.cost;
  return `<button type="button" class="btn primary fg-up${ok ? '' : ' off'}" data-act="${act}" data-hold="${act}"><span class="fl">강화</span>
    <span class="fv"><small>보유 조각</small><b>${SHARD}${fmtInt(u.have)}</b></span><span class="fv${ok ? '' : ' lack'}"><small>필요</small><b>${fmtInt(u.cost)}</b></span><span class="fv"><small>성공 확률</small><b>${Math.round(u.rate * 100)}%</b></span></button>`;
}
/* 진화 / 스킬 버튼 (T15f, 사용자가 고른 안 C): [문장 | 이름과 짧은 설명 | 오른쪽 값 칸(강화 버튼의 성공 확률 칸과 오른쪽 끝을 맞춤)].
   문장은 ★ 대신 진화 무기 그림(무기 도형 + 한 겹), 스킬은 세 갈래 나무 그림, 잠김은 회색 무기 틀에 무기 색이 강화 단계만큼 차오름(T17f).
   진화할 수 있을 때와 스킬 포인트가 남았을 때만 아래에서 무기 빛이 차오르고 문장 빛이 숨 쉬며 불티가 올라간다 */
const EVO_SVG = (inner, s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true" class="ex-svg">${inner}</svg>`;
const evoEmbEvo = (type, c, s) => EVO_SVG(`<g opacity=".5">${wOutline(type, `fill="none" stroke="${c}" stroke-width="5" stroke-linejoin="round"`)}</g>`
  + wShape(type, `fill="${c}" fill-opacity=".22" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"`, c), s);
let evoLockN = 0;
function evoEmbLock(type, c, s, lv) {   // 거푸집에 쇳물이 차오름 (T17f): 회색 무기 틀에 무기 색이 아래에서 강화 단계만큼 찬다 (60강 = 60%). 윗면은 살짝 출렁이고 밝은 띠
  const p = Math.min(100, lv) / 100, y = 22.6 - 21.2 * p, w = 0.6, id = 'exlk' + (++evoLockN);
  const top = `M-2 ${y} C3 ${y - w} 7 ${y + w} 12 ${y} S21 ${y - w} 26 ${y}`;
  return EVO_SVG(`<defs><clipPath id="${id}">${wOutline(type, '')}</clipPath></defs>${wOutline(type, 'style="fill:var(--panel-2)"')}`
    + `<g clip-path="url(#${id})"><path d="${top} V26 H-2Z" fill="${c}" fill-opacity=".82"/><path d="${top} V${y + 2.2} H-2Z" fill="#fff" fill-opacity=".22"/>`
    + `<path d="${top}" fill="none" stroke="${c}" stroke-width="1.1"/></g>`
    + wShape(type, 'fill="none" style="stroke:var(--dim)" stroke-opacity=".75" stroke-width="1.5" stroke-linejoin="round"', 'var(--dim)'), s);
}
function evoEmbSkill(c, s) {   // 뿌리 하나에서 세 줄로 갈라져 궁극(마름모)에 닿는 나무
  const xs = [4.5, 12, 19.5];
  let p = xs.map(x => `<path d="M12 20.5L${x} 13V4.5" fill="none" stroke="${c}" stroke-width="1.15" stroke-linejoin="round" opacity=".6"/>`).join('');
  p += `<circle cx="12" cy="20.5" r="2.3" fill="${c}" stroke="${c}" stroke-width="1"/>`;
  for (const x of xs) p += `<circle cx="${x}" cy="13" r="1.9" fill="${c}" fill-opacity=".55" stroke="${c}" stroke-width="1.1"/>`
    + `<polygon points="${x},1.2 ${x + 2.7},4.4 ${x},7.6 ${x - 2.7},4.4" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="1.15" stroke-linejoin="round"/>`;
  return EVO_SVG(p, s);
}
const EVO_MOTES = `<span class="ex-mo" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(i => `<i class="m${i}"></i>`).join('')}</span>`;
function fgEvo(w) {
  const c = C.WEAPONS[w.type].color, st = `style="--wc:${c}"`;
  const body = (em, nm, ds, vl, vb, lack) => `${EVO_MOTES}<span class="ex-em">${em}</span><span class="ex-tx"><span class="fl">${nm}</span><small>${ds}</small></span><span class="ex-c${lack ? ' lack' : ''}"><small>${vl}</small><b>${vb}</b></span>`;
  if (w.evo) {
    const n = C.skillPoints(w).left;
    return `<button type="button" class="btn evob skill${n > 0 ? ' has' : ''}" data-act="skOpen" ${st}>${body(evoEmbSkill(c, 30), '스킬', '진화한 무기의 스킬을 찍습니다', '남은 포인트', n)}</button>`;
  }
  if (w.lv >= C.CFG.maxLv) return `<button type="button" class="btn evob ready" data-act="evoOpen" ${st}>${body(evoEmbEvo(w.type, c, 30), '진화', '0강부터 다시, 능력은 그대로<br>스킬이 열립니다', '필요 조각', SHARD + fmtInt(C.CFG.evoCost), C.canEvolve(wmodal).reason === 'shards')}</button>`;
  return `<button type="button" class="btn evob locked" disabled ${st}>${body(evoEmbLock(w.type, c, 30, w.lv), '진화', '100강이 되면 진화해서<br>스킬을 찍을 수 있습니다', '강화', `${w.lv}<i>/${C.CFG.maxLv}</i>`)}</button>`;
}
// 교체 버튼 (T13f): 진화 전에만. 30강 전에는 잠긴 버튼
function fgSwap(w, k) {
  if (w.evo) return '';
  if (w.lv < C.SWAP.lv) return `<button type="button" class="btn fg-wide lock" disabled><span class="fl">교체</span><span class="fd">${C.SWAP.lv}강부터 다른 무기로<br>바꿀 수 있습니다</span></button>`;
  const c = C.canSwap(k);
  return `<button type="button" class="btn fg-wide swb${c.reason === 'gold' ? ' off' : ''}" data-act="swOpen"><span class="fl">교체</span><span class="fd">다른 무기로 바꿉니다, 강화 −${C.SWAP.loss}<br>비용 <b>◆ ${fmtInt(c.cost)}</b></span></button>`;
}
/* 무기 탭·기지 탭 카드 (T16d, 사용자가 고른 안 D: 도면 + 눈금 고리).
   [이름 · 증강 버튼] [도면: 눈금 고리에 감싼 무기(기지) → 고리 바깥 장착 테의 볼트에서 오른쪽 파츠 이름표로 지시선] [표제란: 수치 / 기록]
   눈금 20칸은 5강마다 하나씩 무기 색. 증강 버튼(육각 보석을 세 쪽으로 나눈 문장, 쪽 = 증강 칸)을 누르면 카드 위에 증강 목록이 펼쳐진다 (augOpen) */
const FW_STI = {
  dmg: '<path d="M12 2.5c3 3 4 6.5 4 10v8H8v-8c0-3.5 1-7 4-10z"/><path d="M8 16.5h8"/>',
  cd: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.6M9.8 2.8h4.4M12 3v3"/><path d="M18.2 6.6l1.4-1.4"/>',
  crit: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><path d="M12 2.5v4.5M12 17v4.5M2.5 12H7M17 12h4.5"/>',
  cap: '<path d="M12 21.5v-7M12 14.5L5.8 7.5M12 14.5V5.5M12 14.5l6.2-7"/><circle cx="5.3" cy="6" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="3.9" r="1.9" fill="currentColor" stroke="none"/><circle cx="18.7" cy="6" r="1.9" fill="currentColor" stroke="none"/>',
  hp: '<path d="M12 20.5s-8-4.8-8-10.6A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 8 2.3c0 5.8-8 10.6-8 10.6z"/>',
  red: '<path d="M12 3l7 3v5c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5V6z"/><path d="M9 11.5h6"/>',
  regen: '<path d="M12 6v12M6 12h12"/><path d="M19.4 8A8 8 0 1 0 20 12" opacity=".6"/>',
  luck: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>',
};
const fwSv = (k, n) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" ${SVG_ATTR}>${FW_STI[k]}</svg>`;
// 증강 문장: 육각 보석을 마름모 세 쪽으로 (정육면체를 비스듬히 본 모양). 찬 칸은 등급 색, 빈 칸은 점선
function augEmblem(augs, n) {
  const P = ['M12 12L12 2.5L20.2 7.25L20.2 16.75Z', 'M12 12L20.2 16.75L12 21.5L3.8 16.75Z', 'M12 12L3.8 16.75L3.8 7.25L12 2.5Z'];
  const f = P.map((d, k) => augs[k]
    ? `<path d="${d}" fill="${GHEX[augs[k].g]}" fill-opacity=".85" stroke="${GHEX[augs[k].g]}" stroke-width="1" stroke-linejoin="round"/>`
    : `<path d="${d}" fill="none" stroke="currentColor" stroke-opacity=".45" stroke-width="1" stroke-dasharray="1.6 1.4" stroke-linejoin="round"/>`).join('');
  return `<svg viewBox="0 0 24 24" width="${n}" height="${n}" aria-hidden="true">${f}<path d="M12 2.5L20.2 7.25V16.75L12 21.5L3.8 16.75V7.25Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
}
function fwAugBtn(augs) {
  return `<button type="button" class="fw-augb${augOpen ? ' on' : ''}" data-act="augView" aria-label="증강 보기">${augEmblem(augs, 22)}<span>증강</span><b>${augs.filter(Boolean).length}<i>/${augs.length}</i></b></button>`;
}
function fwAugPop(augs) {
  if (!augOpen) return '';
  return `<button type="button" class="fw-pop" data-act="augView" aria-label="증강 닫기">${augs.map(a => a
    ? `<span class="fw-pr g${a.g}"><span class="chip g${a.g}">${GR[a.g]}</span><b>${C.AUGS[a.id].name}</b><span class="ds">${fxHtml(C.augDesc(a))}</span></span>`
    : '<span class="fw-pr empty">빈 증강 칸</span>').join('')}</button>`;
}
// 파츠 이름표 하나 (T16b 규칙 그대로: 비었고 달 수 있는 파츠가 인벤토리에 있으면 .can)
function fwTag(parts, k, can) {
  const p = parts[k];
  if (p) return `<button type="button" class="fpt fw-s g${p.g}" data-wpart="${k}">${partIcon(p.id, 18)}${spMark(p.id)}<small>${C.PARTS[p.id].name}</small><em>${GR[p.g]}</em></button>`;
  if (can) return `<button type="button" class="fpt fw-s empty can" data-wpart="${k}" aria-label="파츠 장착">${FPT_ADD}</button>`;
  return `<button type="button" class="fpt fw-s empty" data-wpart="${k}"><small>파츠</small></button>`;
}
// 도면 장면. emb: 고리 안 그림, lv·evo: 눈금, parts: 이름표 (3칸 또는 4칸)
function fwHero(emb, lv, evo, parts, can) {
  const n = parts.length, Hh = n > 3 ? 112 : 100, cx = 62, cy = Hh / 2, th = n > 3 ? 26 : 30, gap = (Hh - 4 - th * n) / (n - 1);
  const ty = (k) => 2 + k * (th + gap);
  const lit = evo ? 20 : Math.min(20, Math.floor(lv / 5));
  let g = '';
  for (let i = 0; i < 20; i++) {
    const a = -Math.PI / 2 + (i + .5) / 20 * Math.PI * 2, r0 = 33, r1 = i % 5 === 4 ? 40 : 38;
    g += `<path class="fw-tk${i < lit ? ' on' : ''}" d="M${(cx + Math.cos(a) * r0).toFixed(1)} ${(cy + Math.sin(a) * r0).toFixed(1)}L${(cx + Math.cos(a) * r1).toFixed(1)} ${(cy + Math.sin(a) * r1).toFixed(1)}"/>`;
  }
  const angs = n > 3 ? [-51, -17, 17, 51] : [-40, 0, 40];
  let ld = '';
  angs.forEach((dg, k) => {   // 장착 테(r 46)의 볼트에서 꺾여 이름표 왼쪽 끝으로
    const a = dg * Math.PI / 180, x = (cx + Math.cos(a) * 46).toFixed(1), y = (cy + Math.sin(a) * 46).toFixed(1), on = parts[k] ? ' on' : '';
    ld += `<path class="fw-ld${on}" d="M${x} ${y}L118 ${(ty(k) + th / 2).toFixed(1)}H134"/><circle class="fw-bolt${on}" cx="${x}" cy="${y}" r="2.3"/>`;
  });
  const pc = (x, y, w, h) => `left:${(x / 3).toFixed(2)}%;top:${(y / Hh * 100).toFixed(2)}%;width:${(w / 3).toFixed(2)}%;height:${(h / Hh * 100).toFixed(2)}%`;
  const tags = parts.map((_, k) => `<div class="fw-t" style="${pc(136, ty(k), 162, th)}"><span class="fw-n">${k + 1}</span>${fwTag(parts, k, can)}</div>`).join('');
  return `<div class="fw-hero" style="aspect-ratio:300/${Hh}">
    <svg class="fw-bg" viewBox="0 0 300 ${Hh}" aria-hidden="true">
      <path class="fw-fr" d="M3 12V3H12M3 ${Hh - 12}V${Hh - 3}H12M110 3H119M110 ${Hh - 3}H119"/>
      <path class="fw-cl" d="M${cx} 3V${Hh - 3}M8 ${cy}H116"/>
      <circle class="fw-mt${evo ? ' evo' : ''}" cx="${cx}" cy="${cy}" r="46"/>
      ${ld}<circle class="fw-ring" cx="${cx}" cy="${cy}" r="30"/>${g}
    </svg>
    <span class="fw-w" style="${pc(42, cy - 20, 40, 40)}">${emb}</span>${tags}</div>`;
}
function fwBig(type, c, evo) {   // 고리 안의 무기 그림 (가는 선). 진화한 무기는 한 겹 더
  const o = evo ? `<g opacity=".42">${wOutline(type, `fill="none" stroke="${c}" stroke-width="3.4" stroke-linejoin="round"`)}</g>` : '';
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${o}${wShape(type, `fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="1.15" stroke-linejoin="round"`, c)}</svg>`;
}
const fwCell = (k, lab, val) => `<div class="fw-tc"><span class="fw-ti">${fwSv(k, 17)}</span><span class="fw-tt"><small>${lab}</small><b>${val}</b></span></div>`;
const fwRec = (lab, val) => `<div class="fw-r"><small>${lab}</small><b>${val}</b></div>`;
function fwTable(cells, recs) {
  return `<div class="fw-tb"><div class="fw-ts n${cells.length}">${cells.join('')}</div><div class="fw-rs">${recs.join('')}</div></div>`;
}
function wmHtml(w) {
  const S = C.S, st = C.stats(w), d = C.WEAPONS[w.type], c = d.color;
  const dealt = w.dealt || 0, share = S.dealt > 0 ? Math.round(dealt / S.dealt * 100) : 0;
  const cells = [fwCell('dmg', '공격력', fmt(st.dmg)), fwCell('cd', '간격', st.cd.toFixed(2) + '<i>초</i>'), fwCell('crit', '치명', Math.round(st.crit * 100) + '<i>%</i>')];
  if (st.capOn) cells.push(fwCell('cap', '최대', st.cap < C.CAP_NONE ? st.cap + '<i>마리</i>' : '∞'));
  return `<div class="modal wm fg">${fgHead()}${fgChips(wmodal)}
    <div class="fg-card fw" style="--wc:${c}">
      <div class="fg-name fw-name"><span class="nm" style="color:${c}">${d.name}<i>${lvTxt(w)}</i></span>
        ${S.pipe ? '' : '<button type="button" class="btn sm" data-act="wunequip">장착 해제</button>'}${fwAugBtn(w.augs)}</div>
      ${fwHero(fwBig(w.type, c, w.evo), w.lv, w.evo, w.parts, w.parts.includes(null) && partAddable(w))}
      ${fwTable(cells, [fwRec('처치', fmtInt(w.kills || 0)), fwRec('준 피해', fmt(dealt)), fwRec('전체 피해 중', share + '<i>%</i>')])}
      ${fwAugPop(w.augs)}
      <div class="wm-info" id="wmInfo">${wInfoHtml()}</div>
    </div>
    ${fgUp(w, 'wup')}${fgSwap(w, wmodal)}${fgEvo(w)}</div>`;
}
function bmHtml() {
  const S = C.S, b = S.base, bs = C.bstats();
  const red = 1 - (1 - bs.shield) * (1 - bs.dmgRed);   // 방패와 기지 증강의 피해 감소를 합친 값
  const cells = [fwCell('hp', '최대 체력', fmtInt(bs.maxHp)), fwCell('red', '받는 피해', red > 0 ? '−' + Math.round(red * 100) + '<i>%</i>' : '0<i>%</i>')];   // 회복·강화 성공은 있을 때만
  if (bs.regenPct) cells.push(fwCell('regen', '초당 회복', +(bs.regenPct * 100).toFixed(2) + '<i>%</i>'));
  if (bs.luck) cells.push(fwCell('luck', '강화 성공', '+' + +(bs.luck * 100).toFixed(1) + '<i>%p</i>'));
  return `<div class="modal wm fg bm">${fgHead()}
    <div class="fg-card fw${coreCls()}" style="--wc:var(--ok)">
      <div class="fg-name fw-name"><span class="nm bcol">기지<i>+${b.lv}</i></span>${fwAugBtn(b.augs)}</div>
      ${fwHero(`<span class="fw-base">${BASEICON('100%')}</span>`, b.lv, false, b.parts, b.parts.includes(null) && partAddable(null))}
      ${fwTable(cells, [fwRec('체력', `${Math.ceil(S.hp)}<i>/${S.maxHp}</i>`), fwRec('처치', fmtInt(b.kills || 0)), fwRec('준 피해', fmt(b.dealt || 0))])}
      <p class="fg-note">기지 파츠의 효과는 모든 무기와 기지에 적용됩니다.</p>
      ${pactListHtml()}
      ${fwAugPop(b.augs)}
      <div class="wm-info" id="wmInfo">${wInfoHtml()}</div>
    </div>
    ${fgUp(b, 'bup')}</div>`;
}
// 용해로 탭: 게이지는 여기서만 보인다. 녹일 것은 창 안의 인벤토리에서 고른다
function fmHtml() {
  const S = C.S, cc = C.craftCost(), m = C.meltCount(), pct = Math.min(100, m / cc * 100), od = oddsPct();
  const n = meltSet.size, v = n ? [...meltSet].reduce((a, i) => a + C.meltValue(S.inv[i]), 0) : C.meltAllValue().pts;
  const label = n ? `선택 분해 ${n}개` : meltAllArm ? '정말 모두 분해' : '모두 분해';
  return `<div class="modal wm fg fgm">${fgHead()}
    <div class="fg-card">
      <div class="fg-gauge"><span>게이지</span><b>${fmtInt(m)} / ${fmtInt(cc)}</b></div>
      <span class="gbar"><i style="width:${pct}%"></i></span>
      <span class="odds">제조하면 <span class="g1">희귀 ${od[1]}%</span> · <span class="g2">영웅 ${od[2]}%</span> · <span class="g3">전설 ${od[3]}%</span></span>
    </div>
    <div class="wm-sec">${S.pipe ? '녹일 파츠를 누르세요' : '녹일 파츠·무기를 누르세요'}</div>
    <div class="inv melting">${S.inv.map((it, i) => cellHtml(it, i, true)).join('')}</div>
    <button type="button" class="btn primary fg-wide${m >= cc ? '' : ' off'}" data-act="craft"><span class="fl">제조</span><span class="fd">게이지 <b>${fmtInt(cc)}</b> 소모</span></button>
    <button type="button" class="btn ember fg-wide${meltAllArm && !n ? ' danger' : ''}" data-act="meltBulk"><span class="fl">${label}</span><span class="fd">게이지 <b>+${fmtInt(v)}</b>${n ? '' : S.pipe ? '<br>영웅 이상 파츠 제외' : '<br>영웅 이상 파츠, 강화한 무기 제외'}</span></button></div>`;
}
/* ---------- 진화 창과 스킬 창 ---------- */
function evoHtml() {
  const w = C.S.slots[evoK], d = C.WEAPONS[w.type], c = C.canEvolve(evoK), ok = c.ok;
  return `<div class="modal evom"><h2>진화</h2>
    <div class="evo-w" style="--wc:${d.color}"><span class="evo-ic">${icon(w.type, 40)}</span><span class="evo-arr">${ARROW}</span><span class="evo-ic on">${icon(w.type, 40, true)}</span>
      <div class="evo-nm"><b style="color:${d.color}">${d.name}</b><span>+100 → ★+0</span></div></div>
    <div class="evo-cost${c.reason === 'shards' ? ' short' : ''}">${SHARD}<b>조각 ${fmtInt(c.cost)}</b><span>보유 <b>${fmtInt(c.have)}</b></span></div>
    <ul class="evo-list"><li>0강으로 돌아가지만 능력은 유지</li><li>강화 비용 300 + 일반의 5배, 5강마다 스킬 포인트</li><li>0강 아래로 떨어지면 진화가 풀림</li></ul>
    ${c.reason === 'shards' ? `<p class="warn">조각이 ${fmtInt(c.cost - c.have)}개 모자랍니다.</p>` : ''}
    <div class="d-acts two"><button type="button" class="btn primary${ok ? '' : ' off'}" data-act="evoOk"${ok ? '' : ' disabled'}>진화한다</button><button type="button" class="btn" data-act="evoClose">닫기</button></div></div>`;
}
// 무기 교체 창 (T13f): 바꿀 종류를 누르고 '교체한다'. 지금 종류는 같은 자리에 흐리게 (고를 수 없음)
// 집중 (T47g): 거래 뒤 사라질 무기를 고르는 창. 고르고 한 번 더 눌러야 (버리기처럼 두 번)
let fcSel = -1;
function fcHtml() {
  const S = C.S, w = fcSel >= 0 ? S.slots[fcSel] : null;
  return `<div class="modal evom swm"><h2>집중</h2><p class="dim">사라질 무기를 고르세요</p>
    <div class="sw-grid fc-grid">${S.slots.map((x, k) => x ? `<button type="button" class="sw-t${k === fcSel ? ' on' : ''}" data-fcw="${k}" style="--wc:${C.WEAPONS[x.type].color}">${icon(x.type, 28)}<small>${C.WEAPONS[x.type].name} ${lvTxt(x)}</small></button>` : '').join('')}</div>
    <ul class="evo-list"><li>파츠는 인벤토리로, 강화에 든 조각 ${w ? `<b>${fmtInt(C.upSpent(w))}</b>` : ''}은 돌려받습니다</li><li>오른쪽 무기가 한 칸씩 당겨집니다</li></ul>
    <div class="d-acts"><button type="button" class="btn primary${w ? '' : ' off'}" data-act="fcOk"${w ? '' : ' disabled'}>${w ? C.WEAPONS[w.type].name + ' 보내기' : '무기를 고르세요'}</button></div></div>`;
}
function swHtml() {
  const w = C.S.slots[swK], d = C.WEAPONS[w.type], c = C.canSwap(swK, swT), nd = swT ? C.WEAPONS[swT] : null;
  const lv = w.lv - C.SWAP.loss, ok = !!nd && c.ok, short = c.reason === 'gold';
  return `<div class="modal evom swm"><h2>무기 교체</h2>
    <div class="evo-w"><span class="evo-ic" style="--wc:${d.color}">${icon(w.type, 40)}</span><span class="evo-arr">${ARROW}</span><span class="evo-ic${nd ? ' on' : ' q'}"${nd ? ` style="--wc:${nd.color}"` : ''}>${nd ? icon(swT, 40) : '?'}</span>
      <div class="evo-nm"><b style="color:${nd ? nd.color : 'var(--dim)'}">${nd ? nd.name : '무기를 고르세요'}</b><span>+${w.lv} → +${lv}</span>${nd ? `<span>${ROLE_LINE[swT]}</span>` : ''}</div></div>
    <div class="sw-grid">${C.WEAPON_IDS.map(t => `<button type="button" class="sw-t${t === swT ? ' on' : ''}" data-swt="${t}" style="--wc:${C.WEAPONS[t].color}"${t === w.type ? ' disabled' : ''}>${icon(t, 28)}<small>${t === w.type ? '지금 무기' : C.WEAPONS[t].name}</small></button>`).join('')}</div>
    <div class="evo-cost${short ? ' short' : ''}"><i class="gem">◆</i><b>비용 ${fmtInt(c.cost)}</b><span>보유 <b>${fmtInt(c.have)}</b></span></div>
    <ul class="evo-list"><li>강화 −${C.SWAP.loss}, 파츠는 그대로</li><li>기존 증강은 사라지고, 새 증강을 선택하게 됩니다</li></ul>
    ${short ? `<p class="warn">◆ ${fmtInt(c.cost - c.have)} 모자랍니다.</p>` : ''}
    <div class="d-acts two"><button type="button" class="btn primary${ok ? '' : ' off'}" data-act="swOk"${ok ? '' : ' disabled'}>교체한다</button><button type="button" class="btn" data-act="swClose">닫기</button></div></div>`;
}
/* ---------- 스킬 그림 ---------- */
// 파츠 그림과 같은 화풍(24x24, 선 굵기 1.8). 같은 줄의 세 노드는 같은 소재가 발전한다. 색은 CSS 가 정한다(currentColor)
const SOFT = 'fill="currentColor" fill-opacity=".22"';
const SKICON = {
  // 블래스터 (T33e, 그림 T33e-그림): 포신 / 포탑 / 파편
  gatling: `<path d="M7 3v12M12 3v12M17 3v12M5 8.5h14"/><path d="M5 15h14v5.5H5z" ${SOFT}/>`,
  spray: `<path d="M5 17h14v4.5H5z" ${SOFT}/><path d="M7 14v3M12 14v3M17 14v3"/><path d="M6.9 11.4l-.5-2.6M12 11.4V8.7M17.1 11.4l.5-2.6M5.9 6.1l-.5-2.7M12 6V3.2M18.1 6.1l.5-2.7"/>`,
  turret: `<circle cx="12" cy="14" r="5.5" ${SOFT}/><path d="M12 8.5V2.5M5.5 22h13"/><circle cx="12" cy="14" r="1.6" ${FILL}/>`,
  twinturr: `<circle cx="6.5" cy="14.5" r="4" ${SOFT}/><circle cx="17.5" cy="14.5" r="4" ${SOFT}/><path d="M6.5 10.5V4.5M17.5 10.5V4.5M2 22h20"/>`,
  heatw: `<path d="M10 22v-4h4V22z" ${SOFT}/><path d="M7.7 16.2Q7.9 15.5 8.1 15.2Q8.3 15 8.6 14.9Q9 14.8 9.3 14.9Q9.7 14.9 10 15Q10.3 15.1 10.6 15.1Q10.9 15.1 11.2 15Q11.4 14.9 11.7 14.7Q12 14.5 12.3 14.3Q12.6 14.1 13 14.1Q13.3 14.1 13.6 14.2Q13.9 14.4 14.1 14.7Q14.3 14.9 14.5 15.2Q14.7 15.5 14.9 15.7Q15.1 15.9 15.4 16Q15.7 16.1 16 16.1M5.3 13Q5.6 11.9 6 11.6Q6.4 11.3 7 11.4Q7.5 11.4 8 11.5Q8.6 11.6 9 11.6Q9.5 11.5 9.8 11.2Q10.2 10.9 10.6 10.5Q11.1 10.2 11.5 10Q12 9.8 12.5 10Q12.9 10.2 13.4 10.5Q13.8 10.9 14.2 11.2Q14.5 11.5 15 11.6Q15.4 11.6 16 11.5Q16.5 11.4 17 11.4Q17.6 11.3 18 11.6Q18.4 11.9 18.6 12.4M2.9 9.3Q3.5 8 4.1 7.8Q4.7 7.5 5.4 7.6Q6.2 7.7 6.8 7.7Q7.4 7.8 7.9 7.4Q8.4 7 8.9 6.4Q9.5 5.8 10.1 5.7Q10.7 5.5 11.4 5.9Q12 6.2 12.6 6.6Q13.2 7 13.8 7Q14.3 7 15 6.7Q15.7 6.4 16.4 6.3Q17.1 6.2 17.6 6.7Q18.1 7.2 18.4 7.8Q18.8 8.5 19.3 8.9Q19.7 9.2 20.4 9.3"/>`,
  endless: `<path d="M7 8h10a4 4 0 0 1 0 8H7a4 4 0 0 1 0-8z" ${SOFT}/><path d="M8.5 8V4.5M12 8V4.5M15.5 8V4.5M8.5 16v3.5M12 16v3.5"/><path d="M15.6 16.6l2.6 2.8M18.6 16.1l-.4 3.3-3.3-.2"/>`,
  drone: `<circle cx="12" cy="15" r="4.3" ${SOFT}/><path d="M12 10.7V6.5M8.6 12.4L5.4 9.2M15.4 12.4l3.2-3.2"/><ellipse cx="5" cy="8.2" rx="3.6" ry="1.5" ${SOFT}/><ellipse cx="19" cy="8.2" rx="3.6" ry="1.5" ${SOFT}/><path d="M9 21.5h6"/>`,
  volley: `<circle cx="12" cy="7" r="4.2" ${SOFT}/><path d="M12 1.8v2M12 10.2v2M6.8 7h2M15.2 7h2"/><path d="M3.5 22l5.2-11M12 22v-9.8M20.5 22l-5.2-11"/>`,
  stick: `<circle cx="12" cy="9.5" r="7" ${SOFT}/><path d="M12 21.8l-1.5-5.3L12 13l1.5 3.5z" ${FILL}/><path d="M12 21.8l-1.5-5.3L12 13l1.5 3.5z" ${FILL} transform="rotate(-42 12 9.5)"/><path d="M12 21.8l-1.5-5.3L12 13l1.5 3.5z" ${FILL} transform="rotate(38 12 9.5)"/>`,
  pfspread: `<circle cx="7.5" cy="15.5" r="4.6" ${SOFT}/><circle cx="18.5" cy="5.5" r="2.9" ${SOFT}/><circle cx="19" cy="16.5" r="2.9" ${SOFT}/><path d="M10.5 12c1.6-3.4 3.4-5.2 5.4-5.6M12.2 15.2c1.2-.8 2.4-1 3.8-.4"/><path d="M2 21.5l1.4-1.4M7.5 22.5v-1.6M12.6 21l-1.2-1.1"/>`,
  uboom: `<circle cx="8.5" cy="14.5" r="4.3" ${SOFT}/><circle cx="16.5" cy="8" r="3.4" ${SOFT}/><path d="M8.5 7.6v1.8M8.5 19.6v1.8M1.6 14.5h1.8M2.9 9.6l1.3 1.3M2.9 19.4l1.3-1.3M13.4 18.4l1.3 1.3"/><path d="M16.5 2.2v1.6M21.8 8h-1.6M20.4 4.1l-1.1 1.1M20.4 11.9l-1.1-1.1"/>`,
  pfmove: `<circle cx="5.5" cy="17.5" r="3.5" stroke-dasharray="2.2 2"/><circle cx="18.5" cy="7.5" r="3.6" ${SOFT}/><path d="M8.2 15.2c1.6-4.6 4.4-7.4 7.2-8.1"/><path d="M12.6 5.6l2.9 1.4-1.7 2.6"/>`,
  // 산탄포: 큰 탄 / 불꽃 / 지뢰
  slugb: `<path d="M7 21.5V10a5 5 0 0 1 10 0v11.5z" ${SOFT}/><path d="M7 16.5h10"/>`,
  twoshot: `<path d="M12.5 12.5V6.5a3.5 3.5 0 0 1 7 0v6z" ${SOFT}/><path d="M4.5 21.5v-6a3.5 3.5 0 0 1 7 0v6z" ${SOFT}/><path d="M12.5 9.5h7M4.5 18.5h7M14.5 15.5v2.5M17.5 15.5v4.5"/>`,   // 2연발: 앞뒤로 이어 나가는 탄 둘
  homer: `<path d="M2.5 22C4 15.5 7.5 11.5 11.6 9.8" stroke-dasharray="1.8 2.6"/><rect x="11.8" y="5.4" width="7.2" height="7.2" rx="1.3" transform="rotate(28 15.4 9)" ${SOFT}/><path d="M9.2 3.6a7.5 7.5 0 0 1 3.4-1.4M19.6 14a7.5 7.5 0 0 1-2.4 2.2"/><path d="M20.5 1.2l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" ${FILL}/>`,   // 홈런: 포물선을 그리며 날아가는 적과 별
  flameb: `<path d="M12 22L4 10.5c0-2.5 2-3.5 2-6 1.5 1 2.5 2.5 3 4 .5-2 1.5-4 3-6.5 1.5 2.5 2.5 4.5 3 6.5 .5-1.5 1.5-3 3-4 0 2.5 2 3.5 2 6z" ${SOFT}/>`,
  sea: `<path d="M3 18.5c0-3.5 2.5-4 3-8 2 1.5 3 3.5 3 5.5 .5-3 1.5-5.5 3-8.5 1.5 3 2.5 5.5 3 8.5 0-2 1-4 3-5.5 .5 4 3 4.5 3 8z" ${SOFT}/><path d="M2 22h20"/>`,
  dragon: `<path d="M4.5 22.5c0-4.5 1-7.5 3-9.5L7 9.5 2.5 6l5.5 1.5 4-1.5 9-3.5-4.5 5.5-1.5 1 5 .5-5 3.5c-2 1.5-3.5 3.5-4 8" ${SOFT}/><circle cx="10.6" cy="8.9" r="1.1" ${FILL}/><path d="M18 10.6c1.8.4 3.2 1.4 4 2.6"/>`,
  mineb: `<path d="M5 19.5a7 7 0 0 1 14 0z" ${SOFT}/><path d="M2 19.5h20M12 12.5V8.5M9 8.5h6"/><circle cx="12" cy="16.2" r="1.5" ${FILL}/>`,
  quickm: `<path d="M2.5 21a4 4 0 0 1 8 0zM13.5 21a4 4 0 0 1 8 0zM8 10.5a4 4 0 0 1 8 0z" ${SOFT}/><path d="M6.5 17v-2.5M17.5 17v-2.5M12 6.5V4"/>`,
  chainm: `<path d="M6 21.5a6 6 0 0 1 12 0z" ${SOFT}/><path d="M2 21.5h20M9 13C8.5 9.5 7 8 5 7.5M15 13c.5-3.5 2-5 4-5.5"/><circle cx="3.5" cy="6.5" r="2" ${FILL}/><circle cx="20.5" cy="6.5" r="2" ${FILL}/>`,
  clay: `<path d="M4 18.5a11.5 11.5 0 0 1 16 0l-2.2 2.2a8.4 8.4 0 0 0-11.6 0z" ${SOFT}/><path d="M9 21l-1.5 2M15 21l1.5 2M8.4 13.2L4.6 5.6M15.6 13.2l3.8-7.6"/><circle cx="12" cy="4.4" r="1.3" ${FILL}/><circle cx="8.6" cy="8" r="1.3" ${FILL}/><circle cx="15.4" cy="8" r="1.3" ${FILL}/><circle cx="12" cy="10.6" r="1.3" ${FILL}/>`,   // 크레모아: 굽은 판과 부채꼴로 나가는 쇠구슬
  // 레이저: 빔 / 프리즘 / 달궈진 선
  holdb: `<rect x="9" y="2" width="6" height="15" rx="1" ${SOFT}/><path d="M7 22h10l-2-5H9z"/>`,
  always: `<path d="M12 1.5v21"/><path d="M12 12c-1.8-2.7-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.7-1.3 5.5-4zm0 0c1.8 2.7 3.6 4 5.5 4a4 4 0 0 0 0-8c-1.9 0-3.7 1.3-5.5 4z"/>`,
  prismb: `<path d="M12 9l6 9H6z" ${SOFT}/><path d="M12 22.5V18M9 13.5L3 4M15 13.5L21 4"/>`,
  rainbow: `<path d="M12 16l3.5 6h-7z" ${FILL}/><path d="M12 16V2M12 16L5.5 3.5M12 16l6.5-12.5M12 16L1.5 9M12 16l10.5-7"/>`,
  meltb: `<rect x="2.5" y="15.5" width="19" height="4.5" rx="2.2" ${SOFT}/><path d="M6 11.5v-2M12 11.5v-4M18 11.5v-2"/>`,
  lens: `<ellipse cx="12" cy="14.5" rx="7.5" ry="2.6" ${SOFT}/><path d="M4.5 14.5L12 3l7.5 11.5M12 17.5v5"/><circle cx="12" cy="3.2" r="1.9" ${FILL}/>`,
  overload: `<path d="M10.6 22.5v-5.3C8.3 15.8 7 13.5 7 10.6V1.5h10v9.1c0 2.9-1.3 5.2-3.6 6.6v5.3z" ${SOFT}/><path d="M12 22.5V1.5M3.2 4.2l2 1.1M2.8 9.6h2.3M20.8 4.2l-2 1.1M21.2 9.6h-2.3"/>`,   // 과부하: 아래는 가늘고 위로 부푼 빔, 옆으로 튀는 빛
  mirror: `<rect x="7.6" y="4.6" width="9.8" height="3.2" rx="1" transform="rotate(45 12.5 6.2)" ${SOFT}/><path d="M1.5 6.2h8.3M12.5 9.6V22M10 19.5l2.5 2.5 2.5-2.5"/><path d="M5.5 2.6l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" ${FILL}/>`,   // 궤도 거울: 옆에서 온 빛을 아래로 꺾는 비스듬한 거울판
  ember: `<rect x="2.5" y="18.5" width="19" height="3.5" rx="1.7" ${SOFT}/><circle cx="10" cy="11.5" r="4.6" ${SOFT}/><path d="M17.4 10.8c-2 0-3.2-1.4-3.2-3.1 0-1.6 1.1-2.4 1.7-3.7.6 1 1 1.4 1.5 1.4.4-1.3.4-2.5.1-3.8 2.1 1.4 3.1 3.7 3.1 6.1 0 1.7-1.2 3.1-3.2 3.1z" ${SOFT}/><path d="M6.5 16.5h7"/>`,   // 잔열: 달군 바닥을 지난 적에게 붙은 불
  frostb: `<rect x="10.2" y="11.5" width="3.6" height="11" rx="1" ${SOFT}/><path d="M12 1.5v9.6M7.8 3.9l8.4 4.8M7.8 8.7l8.4-4.8"/>`,   // 냉기 빔: 빔 끝의 눈 결정
  frostsp: `<path d="M12 6.5v11M7.2 9.2l9.6 5.6M7.2 14.8l9.6-5.6"/><path d="M4 1.8l1.4 2.2L4 6.2 2.6 4zM20 1.8l1.4 2.2-1.4 2.2-1.4-2.2zM4 17.8l1.4 2.2L4 22.2 2.6 20zM20 17.8l1.4 2.2-1.4 2.2-1.4-2.2z" ${FILL}/>`,   // 서리 번짐: 가운데 결정과 둘레로 번진 얼음 알
  shatter: `<rect x="7" y="7" width="10" height="10" rx="1.2" ${SOFT}/><path d="M7 11.2l3.4.9 1.6 2.6 2.5-.6L17 15.6M12 14.7l-.5 2.3"/><path d="M2.5 2.8l3.6 1.3-2.1 2.1zM21.5 3l-1.3 3.6-2.1-2.1zM2.8 21.2l1.3-3.6 2.1 2.1zM21.2 21.2l-3.6-1.2 1.9-2.2z" ${FILL}/>`,   // 얼음 파편: 금 간 얼음과 튀어 나가는 조각
  vanish: `<path d="M11 5.5H4.5v13H11"/><path d="M13.5 7.5h2.5V10h-2.5zM13 14h3v3h-3zM18.5 4h2v2h-2zM18.5 11h2v2h-2zM18.5 18h2v2h-2z" ${FILL}/>`,
  // 펄스: 별 / 구체 / 역장 / 물결
  novab: `<path d="M12 1.5l2.6 7.9 7.9 2.6-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6z" ${SOFT}/><path d="M5 5l2 2M19 5l-2 2M5 19l2-2M19 19l-2-2"/>`,
  afterg: `<circle cx="12" cy="12" r="9.8" stroke-dasharray="4.2 3"/><path d="M12 6.5l1.6 3.9 3.9 1.6-3.9 1.6-1.6 3.9-1.6-3.9-3.9-1.6 3.9-1.6z" ${SOFT}/>`,
  twinstar: `<path d="M8.5 7.5l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2-5.2-1.8 5.2-1.8zM18 2l1.2 3.3 3.3 1.2-3.3 1.2L18 11l-1.2-3.3-3.3-1.2 3.3-1.2z" ${SOFT}/>`,
  orbb: `<circle cx="12" cy="12" r="2.2" ${FILL}/><circle cx="12" cy="12" r="8.5" stroke-dasharray="2.5 3"/><circle cx="18" cy="6" r="3" ${FILL}/>`,
  echo: `<path d="M10 22.5a2 2 0 0 1 4 0z" ${SOFT}/><path d="M1.5 21.5a8.5 8.5 0 0 1 17 0"/><path d="M5.5 21.5a8.5 8.5 0 0 1 17 0" stroke-dasharray="2.4 2.4"/>`,   // 이중 파동: 물결 하나에 겹쳐 한 번 더 나가는 물결
  reson: `<circle cx="12" cy="12" r="3" ${FILL}/><path d="M17.5 9.6a6 6 0 1 1-1.6-2.4"/><path d="M21.3 15.5a10 10 0 0 1-6.6 6.1M9.3 2.4a10 10 0 0 1 9.4 3M2.5 14.8a10 10 0 0 1 .6-7.4"/>`,   // 공명: 구체에서 끊긴 호로 퍼지는 작은 물결
  meteor: `<path d="M2 12A10 10 0 0 1 12 2" stroke-dasharray="2.2 2.6"/><path d="M4.8 4.8L12.6 17.6A3.6 3.6 0 0 1 17.6 12.6z" ${SOFT}/><circle cx="15" cy="15" r="3.4" ${SOFT}/><circle cx="15" cy="15" r="1.5" ${FILL}/><path d="M20.4 20.4l2 2M21 15h1.8M15 21v1.8"/>`,   // 유성: 궤도를 벗어나 날아가 부딪히는 구체
  fieldb: `<path d="M2 21.5a10 15 0 0 1 20 0z" ${SOFT}/><path d="M3.5 15h5M6.5 12.5L9 15l-2.5 2.5M20.5 15h-5M17.5 12.5L15 15l2.5 2.5"/><circle cx="12" cy="15" r="1.8" ${FILL}/>`,
  well: `<path d="M2 21.5a10 15 0 0 1 20 0z" ${SOFT}/><path d="M5.5 21.5a6.5 9 0 0 1 13 0M9 21.5a3 4 0 0 1 6 0"/><circle cx="12" cy="21" r="1.3" ${FILL}/>`,   // 중력 우물: 무기에 가까울수록 짙어지는 역장
  collapse: `<circle cx="12" cy="12" r="4.4" ${SOFT}/><circle cx="12" cy="12" r="2.2" ${FILL}/><path d="M12 1.8Q19.3 5.9 17.4 10M20.8 17.1Q13.7 21.4 11 17.7M3.2 17.1Q3.1 8.8 7.6 8.3"/>`,   // 붕괴: 소용돌이치며 한 점으로 빨려 드는 빛
  antigrav: `<path d="M4 21a8 8 0 0 1 16 0z" ${SOFT}/><path d="M8.4 13.8l-1.3-1.7M12 12.4v-2.2M15.6 13.8l1.3-1.7" stroke-dasharray="1.4 1.3"/><circle cx="5.6" cy="8.8" r="2.4" ${FILL}/><circle cx="12" cy="5.4" r="2.4" ${FILL}/><circle cx="18.4" cy="8.8" r="2.4" ${FILL}/>`,   // 반중력: 범위 반원이 공을 사방으로 튕겨 냄
  buffer: `<path d="M2 21.5a10 10 0 0 1 20 0"/><path d="M5 21.5a7 7 0 0 1 14 0z" ${SOFT}/><path d="M12 2v4.5M10 4.6l2 2 2-2"/><path d="M9.6 11.6q2.4 2 4.8 0"/>`,   // 완충막: 내려오는 적을 막이 받아 출렁임
  guard: `<path d="M2 21.5a10 10 0 0 1 20 0z" ${SOFT}/><path d="M5.2 21.5a6.8 6.8 0 0 1 13.6 0"/><path d="M12 11.5l-1.2 2.6 1.8 1.4-.9 2.4"/>`,   // 방호막: 두 겹 막과 금
  timewarp: `<circle cx="12" cy="12" r="6.2" ${SOFT}/><path d="M12 8.5V12l2.4 1.6"/><path d="M2.2 13.5a10 10 0 0 1 3-8.4M21.8 10.5a10 10 0 0 1-3 8.4"/><path d="M3.6 3.8l1.6 1.3-1.9.9M20.4 20.2l-1.6-1.3 1.9-.9"/>`,   // 시간 왜곡: 시계와 돌아가는 화살
  ripple: `<path d="M10 22.5a2 2 0 0 1 4 0z" ${SOFT}/><path d="M2 21.5a10 10 0 0 1 20 0"/><path d="M5.5 21.5a6.5 6.5 0 0 1 13 0" stroke-dasharray="2.4 2.4"/><path d="M12 8.5V2M9.6 4.4L12 2l2.4 2.4"/>`,   // 물결: 전장 위로 멀리 퍼지는 물마루
  rwmulti: `<path d="M10.2 22.5a1.8 1.8 0 0 1 3.6 0z" ${SOFT}/><path d="M1.5 21.5a10.5 10.5 0 0 1 21 0M5 21.5a7 7 0 0 1 14 0M8.5 21.5a3.5 3.5 0 0 1 7 0"/>`,   // 겹물결: 잇따라 퍼지는 여러 겹
  rwback: `<path d="M10 22.5a2 2 0 0 1 4 0z" ${SOFT}/><path d="M3 2h18M2 21.5a10 10 0 0 1 20 0M12 4.5v5.5M9.6 7.6L12 10l2.4-2.4"/>`,   // 되울림: 전장 끝에 닿은 물마루가 다시 내려옴
  // 박격포: 탄두와 버섯구름 / 줄지어 떨어지는 폭탄 / 미사일 / 땅울림 (T33i)
  nukeb: `<path d="M12 1.8c3 2.3 4.4 5.6 4.4 9.6v5.3H7.6v-5.3c0-4 1.4-7.3 4.4-9.6z" ${SOFT}/><path d="M7.6 16.7L5 21.5h14l-2.6-4.8M12 7.5v4.5"/>`,
  shockw: `<path d="M5.5 10.5a6.5 5.2 0 0 1 13 0c0 1.7-1.3 2.7-3.1 2.7H8.6c-1.8 0-3.1-1-3.1-2.7z" ${SOFT}/><path d="M10.3 13.2v5M13.7 13.2v5M1.5 21.5c2.7-2 6-3.1 10.5-3.1s7.8 1.1 10.5 3.1"/>`,
  reactor: `<path d="M10.6 9.6L8.5 5.9A7 7 0 0 1 15.5 5.9L13.4 9.6A2.8 2.8 0 0 0 10.6 9.6zM14.8 12.0L19.0 12.0A7 7 0 0 1 15.5 18.0L13.4 14.4A2.8 2.8 0 0 0 14.8 12.0zM10.6 14.4L8.5 18.0A7 7 0 0 1 5.0 12.0L9.2 12.0A2.8 2.8 0 0 0 10.6 14.4z" ${SOFT}/><circle cx="12" cy="12" r="1.3" ${FILL}/><path d="M21.6 12a9.6 9.6 0 1 1-2.8-6.8M19.6 2.4l-.8 2.8 2.8.8"/>`,   // 원자로 (2026-12-10 임시)
  carpet: `<circle cx="12" cy="3.6" r="2" ${SOFT}/><circle cx="12" cy="10" r="2.3" ${SOFT}/><path d="M12 13.8l1.5 3.3 3.3 1-3.3 1L12 22.5l-1.5-3.4-3.3-1 3.3-1z" ${FILL}/>`,
  bombbay: `<path d="M3 2.5h18v4.5H3z" ${SOFT}/><path d="M6.5 7l-2 3.2M17.5 7l2 3.2"/><circle cx="9" cy="13.2" r="2" ${FILL}/><circle cx="15" cy="12.4" r="2" ${FILL}/><circle cx="11.8" cy="19.6" r="2.2" ${FILL}/>`,
  airstrike: `<path d="M12 1.8l1.4 4.6 7.6 2.7v2l-7.4-1.1-.6 3.2 2.4 1.5v1.4L12 15.3l-3.4.8v-1.4l2.4-1.5-.6-3.2L3 11.1v-2l7.6-2.7z" ${SOFT}/><circle cx="3.2" cy="20.6" r="1.6" ${FILL}/><circle cx="8" cy="21" r="1.6" ${FILL}/><circle cx="12.8" cy="20.4" r="1.6" ${FILL}/><circle cx="17.4" cy="21" r="1.6" ${FILL}/><circle cx="21.2" cy="20.5" r="1.4" ${FILL}/>`,
  missile: `<path d="M12 1.5l3 5.2v8.3H9V6.7z" ${SOFT}/><path d="M9 11.2L6 15v2.3l3-1.4M15 11.2l3 3.8v2.3l-3-1.4M12 15v2.2c0 2-1.4 3.3-3.6 4.8"/>`,
  mirv: `<path d="M9.8 22.5v-6.2L12 12l2.2 4.3v6.2z" ${SOFT}/><path d="M12 12L5.8 5.6M12 12l6.2-6.4M12 12V4.6"/><circle cx="5" cy="4.6" r="1.7" ${FILL}/><circle cx="19" cy="4.6" r="1.7" ${FILL}/><circle cx="12" cy="2.9" r="1.7" ${FILL}/>`,
  twinm: `<path d="M4 20.5v-9.8l2.6-5.5 2.6 5.5v9.8zM14.8 20.5v-9.8l2.6-5.5 2.6 5.5v9.8z" ${SOFT}/><path d="M4 16.5l-2 3.2M9.2 16.5l1.6 3M14.8 16.5l-1.6 3M20 16.5l2 3.2"/>`,
  fallout: `<path d="M6 13a3.2 3.2 0 0 1-.4-6.4 4.3 4.3 0 0 1 7.9-2.3 3.8 3.8 0 0 1 5.9 3.4A3 3 0 0 1 18.6 13z" ${SOFT}/><path d="M7.5 16v1.8M12 16.5v1.8M16.5 16v1.8M9.8 20.5v1.6M14.2 20.5v1.6"/>`,   // 낙진: 위로 흘러가는 구름과 떨어지는 재
  crackb: `<path d="M8.5 21.5a3.5 2.6 0 0 1 7 0z" ${SOFT}/><path d="M12 19l-2.2-3.6 3-3-2.4-3.6 2.6-3L11.6 2" stroke-width="4.2" stroke-opacity=".22"/><path d="M12 19l-2.2-3.6 3-3-2.4-3.6 2.6-3L11.6 2M1.5 21.5h21"/>`,   // 균열탄: 터진 자리에서 위로 갈라져 나가는 땅
  aftersh: `<path d="M12 21.5l-1.8-3.4 2.4-3-2-3.6 2.2-3L12 4.5"/><path d="M3 21.5l2.8-8 1.4 3.6 1.4 4.4zM15.6 21.5l3.4-10.5 1.2 5 1.3 5.5z" ${SOFT}/><path d="M1.5 21.5h21"/>`,   // 여진: 균열을 따라 바위 송곳이 솟는다
  bigquake: `<path d="M1.5 14.5h21v7h-21z" ${SOFT}/><path d="M6 14.5l1.2 2.6-1.6 2.4M12.6 14.5l-1.3 2.4 1.7 2.6M18.2 14.5l1.4 3"/><path d="M1.5 8.5c1.6-3 3.2-3 4.8 0s3.2 3 4.8 0 3.2-3 4.8 0 3.2 3 4.8 0" /><path d="M3.5 3l-1 1.6M20.5 3l1 1.6"/>`,   // 대지진: 전장 전체를 훑는 땅울림
  delayf: `<path d="M5.5 17.5a6.5 6.5 0 0 1 13 0z" ${SOFT}/><path d="M10.4 11.2V9h3.2v2.2M7 15.2q5-2.6 10 0M2 17.5h20M5.5 21h13"/><path d="M12 6.3V3.8M9.6 7 8.3 5.6M14.4 7l1.3-1.4"/>`,   // 지연 신관: 반쯤 박힌 포탄의 깜빡이는 신관
  // 전격기: 내려꽂히는 번개 / 적 사이의 줄 / 번개 구체
  thunderb: `<path d="M13.5 1.5L8 11h4.2l-2.7 8.5 7.5-10.7h-4.4l2.4-7.3z" ${SOFT}/><path d="M3 22h18M6 19.5l-1.8-1.6M18 19.5l1.8-1.6"/>`,
  efield: `<ellipse cx="12" cy="18.5" rx="9.5" ry="3.6" ${SOFT}/><path d="M7.5 17l1.7-3.5 1.6 2 1.7-4M13.5 17l1.6-3 1.4 1.6 1.6-3.2"/><path d="M12 1.5L9 7h3l-1.5 4"/>`,
  cloud: `<path d="M5.5 12.5a3.7 3.7 0 0 1 .6-7.3 5 5 0 0 1 9.4-.6 4 4 0 0 1 3 7.9z" ${SOFT}/><path d="M11 12.5l-2.4 4.5h3.2l-1.8 5M16.5 12.5l-1.2 2.6"/>`,
  arcb: `<circle cx="4.5" cy="17.5" r="2.6" ${FILL}/><circle cx="19.5" cy="6.5" r="2.6" ${FILL}/><path d="M7 15.6l3.6-.6-1.4-3.6 4.6-.4-1-3.4 4.4-.8"/>`,
  longarc: `<path d="M3.5 18.5l5-2-1.5-4 5.5-1-1.5-4 7.5-3" stroke-width="5.5" stroke-opacity=".22"/><path d="M3.5 18.5l5-2-1.5-4 5.5-1-1.5-4 7.5-3"/><circle cx="3.5" cy="18.5" r="2" ${FILL}/><circle cx="18.5" cy="4.5" r="2" ${FILL}/>`,
  hvarc: `<path d="M3 19l5.5-2.2-1.6-4.2 6-1.1-1.6-4.3L19 4.5" stroke-width="3.2"/><path d="M15.5 14.5l2.5 1M17 11.5l3.5-.5M12.5 17.5l.5 3M8 20.5l-1.5 2"/>`,
  ballb: `<circle cx="13.5" cy="10.5" r="7.5" ${SOFT}/><path d="M13.5 10.5l-3.5-3M13.5 10.5l4-2M13.5 10.5l1 4.5M2 18.5l4-2.5M4.5 22l3.5-3"/><circle cx="13.5" cy="10.5" r="2" ${FILL}/>`,
  bigball: `<circle cx="12" cy="12" r="10" ${SOFT}/><path d="M12 12l-4.5-4M12 12l5.5-2.5M12 12l1.5 6M12 12l-5.5 3"/><circle cx="12" cy="12" r="2.4" ${FILL}/>`,
  twinball: `<circle cx="5.5" cy="7" r="4" ${SOFT}/><circle cx="18.5" cy="7" r="4" ${SOFT}/><path d="M12 22.5l-4.5-11M12 22.5l4.5-11M18.5 1v2M22.5 7h-1.8M15.5 3.8L14.3 2.6M21.3 3.8l1.2-1.2"/>`,
  // 전격기 T33j (그림 T33j-그림): 갈래 번개 / 떠돌이 번개
  chainb: `<circle cx="5.8" cy="10.8" r="2.3" ${SOFT}/><circle cx="13.2" cy="15.8" r="2" ${SOFT}/><circle cx="20" cy="4.4" r="1.8" ${SOFT}/><path d="M3 21.8l2.8-3.4-1.8-1.5 1.8-3.4" stroke-width="3.2"/><path d="M8 12l1.5 2.3 1-1.4 1.1 1.4" stroke-width="2.1"/><path d="M14.4 14l1.5-3.6 1.4.6 1.5-4.6" stroke-width="1.4"/>`,   // 연쇄 증폭: 적을 건너갈수록 가늘어지는 번개 (뿌리가 굵다)
  multid: `<path d="M8 22.5a4 3.4 0 0 1 8 0z" ${SOFT}/><path d="M12 19.1l1.2-3.4-2.1-2.4 1.3-3.3M10.4 19.3l-2.6-2.2.5-2.8-2.4-2.4M13.6 19.3l2.6-2.2-.5-2.8 2.4-2.4"/><circle cx="12" cy="6" r="2.3" ${SOFT}/><circle cx="4.6" cy="8.9" r="2.3" ${SOFT}/><circle cx="19.4" cy="8.9" r="2.3" ${SOFT}/>`,   // 다중 방전: 한 곳에서 세 적에게 갈라지는 번개
  stepup: `<path d="M12 1.8l8.2 8.4h-4.5v11.9H8.3V10.2H3.8z" ${SOFT}/><path d="M13.2 11.2l-2.6 4h3l-2.6 4.4"/>`,   // 승압: 번개를 품은 위 화살
  spark: `<circle cx="7.5" cy="16.5" r="5.5" ${SOFT}/><circle cx="7.5" cy="16.5" r="1.8" ${FILL}/><path d="M11.4 12.7l3-.5-.8-2.4 3.9-1.3"/><circle cx="19.6" cy="6.6" r="2.4" ${SOFT}/>`,   // 스파크: 구체에서 가까운 적에게 튀는 작은 번개
  devour: `<circle cx="12" cy="12" r="5.6" ${SOFT}/><circle cx="12" cy="12" r="1.8" ${FILL}/><path d="M2.6 6.6Q8.2 1.5 14 4.7M21.4 6.6q1.6 7.3-4 10.8M12 22.8q-7.2-2.2-7.3-8.8"/><circle cx="14" cy="4.7" r="1.3" ${FILL}/><circle cx="17.4" cy="17.4" r="1.3" ${FILL}/><circle cx="4.7" cy="14" r="1.3" ${FILL}/>`,   // 탐식 구체: 빛 부스러기가 휘어 들며 구체로 빨려 든다
  // 저격포: 넘어가는 탄 / 표식 / 점사 탄
  overkill: `<circle cx="6" cy="17" r="3.4" ${SOFT}/><path d="M2.5 13.5l7 7M9.5 13.5l-7 7"/><path d="M9.5 14L19 5.5M15 5h4.5v4.5"/>`,
  relay: `<path d="M3 20l5-5M9 14l5-5M15 8l5-5" stroke-width="1.8"/><path d="M8 15.5V20H3.5M14 9.5V14H9.5M20 3.5V8h-4.5"/>`,
  streak: `<circle cx="12" cy="8" r="5.2" ${SOFT}/><path d="M12 1v3.6M12 11.4V15M5 8h3.6M15.4 8H19"/><path d="M2.5 18.5l3 3M5.5 18.5l-3 3M10.5 18.5l3 3M13.5 18.5l-3 3M18.5 18.5l3 3M21.5 18.5l-3 3"/>`,
  laserm: `<circle cx="14" cy="9" r="6" stroke-dasharray="6.5 3"/><circle cx="14" cy="9" r="1.8" ${FILL}/><path d="M3 22l9.2-11.2"/>`,
  markv: `<circle cx="12" cy="12" r="5.5" ${SOFT}/><circle cx="12" cy="12" r="1.7" ${FILL}/><path d="M2.5 2.5l4.6 4.6M21.5 2.5l-4.6 4.6M2.5 21.5l4.6-4.6M21.5 21.5l-4.6-4.6"/><path d="M7.7 3.9v3.8H3.9M16.3 3.9v3.8h3.8M7.7 20.1v-3.8H3.9M16.3 20.1v-3.8h3.8"/>`,   // 표식: 사방에서 표적을 가리키는 화살 (T33k-그림)
  crack: `<circle cx="10.5" cy="13.5" r="8" ${SOFT}/><path d="M10.5 13.5L8 9.6l.8-3.4M10.5 13.5l4.2 1.2 1.2 3.6M10.5 13.5l-.8 4.4-3 1.8M8 9.6L4.6 9"/><path d="M18.6 3.2l3 1.1-1.9 2.2zM15.4 1.6l1.9.5-1.1 1.4z" ${FILL}/>`,
  burst: `<path d="M12 22.5v-6" stroke-width="2.6"/><path d="M10.2 14v-3.4l1.8-2.4 1.8 2.4V14z" ${SOFT}/><path d="M10.2 7v-3.4L12 1.2l1.8 2.4V7z" ${SOFT}/>`,
  twinsn: `<circle cx="7" cy="6.2" r="3.9" ${SOFT}/><circle cx="18" cy="8.2" r="2.8" ${SOFT}/><path d="M12 21.5L7.9 10" stroke-width="2.4"/><path d="M12 21.5l5.2-10.4"/><path d="M8.5 22.5h7" stroke-width="2.2"/>`,   // 이중 저격: 두 적에게 함께 (둘째는 가늘게) (T33k-그림)
  multiaim: `<path d="M1.6 5.7V4.1H3.2M8.4 5.7V4.1H6.8M8.4 9.3V10.9H6.8M1.6 9.3V10.9H3.2M8.6 2.8V1.2H10.2M15.4 2.8V1.2H13.8M15.4 6.4V8H13.8M8.6 6.4V8H10.2M15.6 5.7V4.1H17.2M22.4 5.7V4.1H20.8M22.4 9.3V10.9H20.8M15.6 9.3V10.9H17.2"/><circle cx="5" cy="7.5" r="1.3" ${FILL}/><circle cx="12" cy="4.6" r="1.3" ${FILL}/><circle cx="19" cy="7.5" r="1.3" ${FILL}/><path d="M12 22.5L5.8 11.6M12 22.5V8.8M12 22.5l6.2-10.9" stroke-dasharray="2 1.8"/>`,   // 다중 조준: 꺾쇠가 붙은 여러 적 (T33k-그림)
  beacon: `<ellipse cx="12" cy="17" rx="10.5" ry="5" ${SOFT}/><path d="M12 17l9.8-1.8A10.5 5 0 0 0 15.5 12.3z" fill="currentColor" fill-opacity=".38" stroke="none"/><path d="M12 17l9.8-1.8"/><path d="M12 17V9.5" stroke-width="2"/><path d="M9.6 17l2.4-3.2 2.4 3.2"/><ellipse cx="12.6" cy="6" rx="2.6" ry="4" ${SOFT}/><path d="M12.6 6h4.4"/><circle cx="17.6" cy="6" r="1.3" ${FILL}/>`,   // 표지기: 말뚝 위 접시와 원을 도는 쓸기 (T33k-그림)
  bwatch: `<ellipse cx="6.5" cy="19.8" rx="5" ry="2.4" ${SOFT}/><path d="M6.5 19.8V12.5" stroke-width="2"/><path d="M4.5 19.8l2-2.8 2 2.8"/><ellipse cx="7" cy="9.6" rx="2.3" ry="3.7" transform="rotate(-30 7 9.6)" ${SOFT}/><path d="M8.6 8.6L18 4.6" stroke-dasharray="2.2 1.8"/><circle cx="19.6" cy="4" r="2.7" ${SOFT}/><path d="M20.4 9.2l.9 1.6M17 9.6l-.5 1.8M23 6.8l.6.6"/>`,   // 감시 사격: 접시에서 나가는 가는 저격선 (T33k-그림)
  bboom: `<path d="M7.9 19.2L6.6 21.4M4.8 16.2L2.6 17.5M3.7 12L1.1 12M4.8 7.8L2.6 6.5M7.8 4.8L6.5 2.6" stroke-opacity=".4"/><path d="M12 3.7L12 1.1M16.1 4.8L17.4 2.6M19.2 7.8L21.4 6.5M20.3 12L22.9 12M19.2 16.1L21.4 17.4M16.1 19.2L17.4 21.4M12 20.3L12 22.9" stroke-width="2.4"/><path d="M12 6.6L12.9 9.9L15.8 8.2L14.1 11.1L17.4 12L14.1 12.9L15.8 15.8L12.9 14.1L12 17.4L11.1 14.1L8.2 15.8L9.9 12.9L6.6 12L9.9 11.1L8.2 8.2L11.1 9.9z" ${SOFT}/>`,   // 임계 폭발: 차오른 눈금과 터짐 (T33k-그림)
  // 산성 분사기 (T33l): 녹아내림 / 궂은 날씨 / 침식 / 살아 있는 산
  strongac: `<path d="M12 2.2c3.6 4.6 6.6 8.3 6.6 12.2a6.6 6.6 0 0 1-13.2 0c0-3.9 3-7.6 6.6-12.2z" ${SOFT}/><path d="M8.8 14.2l3.2-2.6 3.2 2.6M8.8 17.8l3.2-2.6 3.2 2.6" stroke-width="2"/>`,   // 강한 산: 겹마다 세지는 방울 (T33l-그림)
  dsvb: `<path d="M12 2.5c3 4 5 6.6 5 9.3a5 5 0 0 1-10 0c0-2.7 2-5.3 5-9.3z" ${SOFT}/><path d="M3 20.5c2.5-1.6 5.5-1.6 9 0s6.5 1.6 9 0"/>`,
  wangsu: `<path d="M12 8.2c2.9 3.6 5.2 6.2 5.2 9.1a5.2 5.2 0 0 1-10.4 0c0-2.9 2.3-5.5 5.2-9.1z" ${SOFT}/><path d="M8.3 6.4L7.5 2.3l2.4 1.8L12 1.1l2.1 3 2.4-1.8-.8 4.1z" ${SOFT}/><circle cx="3.9" cy="12.6" r="1.5" ${FILL}/><circle cx="20.1" cy="12.6" r="1.5" ${FILL}/><circle cx="3.2" cy="18.6" r="1.05" ${FILL}/><circle cx="20.8" cy="18.6" r="1.05" ${FILL}/>`,   // 왕수: 왕관 쓴 산 방울과 흩어지는 방울 (T33l-그림)
  rainb: `<path d="M6 10.5a3.5 3.5 0 0 1 .5-7 4.8 4.8 0 0 1 9-.5 3.8 3.8 0 0 1 2.5 7.5z" ${SOFT}/><path d="M7.5 14l-1 2.5M12 14l-1 2.5M16.5 14l-1 2.5M9.5 19l-1 2.5M14 19l-1 2.5"/>`,
  downpour: `<path d="M4.5 2.5v9M8.5 2.5v11M15.5 2.5v11M19.5 2.5v9"/><ellipse cx="6.5" cy="19" rx="4.5" ry="2" ${SOFT}/><ellipse cx="17.5" cy="19" rx="4.5" ry="2" ${SOFT}/>`,
  stickac: `<path d="M12 2.2l4.5 2.6v5l-4.5 2.6-4.5-2.6v-5z" ${SOFT}/><ellipse cx="12" cy="19.8" rx="9.5" ry="2.6" ${SOFT}/><path d="M8.3 10.6c-.3 3.2-2.1 5.2-2.1 8.4M12 12.4c-.7 2.3.7 4.3 0 6.8M15.7 10.6c.3 3.2 2.1 5.2 2.1 8.4" stroke-width="1.5"/><circle cx="11.7" cy="15.4" r="1.2" ${FILL}/>`,   // 끈적한 산: 바닥에 늘어붙은 적 (T33l-그림)
  expose: `<path d="M12 2.5l7.5 3v6.2c0 4.6-3.2 8-7.5 9.8-4.3-1.8-7.5-5.2-7.5-9.8V5.5z" ${SOFT}/><path d="M13.4 9.3c1.7-.4 3 .9 2.7 2.6-.2 1.1.6 1.9-.3 2.8-1 1-2.4.2-3.4.4-1.5.2-2.6-1.1-2.2-2.6.3-1.2-.3-2.3 1-3 .7-.4 1.4-.1 2.2-.2z" ${FILL}/><path d="M12.8 4.6v2.2M12.8 17.3v2.2M6.4 12h2.2M17.4 12h2.2"/>`,   // 약점 노출: 산에 뚫린 갑옷 구멍을 겨눔 (T33l-그림)
  vital: `<path d="M12 20.8s-8.2-4.9-8.2-10.6A4.4 4.4 0 0 1 12 7.8a4.4 4.4 0 0 1 8.2 2.4c0 5.7-8.2 10.6-8.2 10.6z" ${SOFT}/><path d="M12 9.6l1.1 2.7 2.7 1.1-2.7 1.1-1.1 2.7-1.1-2.7-2.7-1.1 2.7-1.1z" ${FILL}/><path d="M4.5 2.8v3M3 4.3h3M19.5 2.8v3M18 4.3h3" stroke-width="1.5"/>`,   // 급소: 심장의 치명타 반짝임 (T33l-그림)
  blob: `<path d="M3.5 19.8c0-6.2 3.8-11.3 8.5-11.3s8.5 5.1 8.5 11.3c-1.4.7-2.8.7-4.2 0-1.4.7-2.9.7-4.3 0-1.4.7-2.9.7-4.3 0-1.4.7-2.8.7-4.2 0z" ${SOFT}/><circle cx="9.4" cy="14.8" r="1.3" ${FILL}/><circle cx="14.6" cy="14.8" r="1.3" ${FILL}/><path d="M6.9 12.9c.5-1.3 1.5-2.3 2.8-2.8"/>`,   // 점액 덩이: 눈과 윤기, 출렁이는 밑자락 (T33l-그림)
  breed: `<path d="M2.5 21c0-4.6 2.8-8.3 6.3-8.3s6.3 3.7 6.3 8.3z" ${SOFT}/><path d="M13.5 11.2c0-3.3 2-5.9 4.5-5.9s4.5 2.6 4.5 5.9z" ${SOFT}/><circle cx="7" cy="17.4" r="1.05" ${FILL}/><circle cx="10.6" cy="17.4" r="1.05" ${FILL}/><circle cx="16.7" cy="8.9" r=".85" ${FILL}/><circle cx="19.3" cy="8.9" r=".85" ${FILL}/><circle cx="14.4" cy="13.4" r="1" ${FILL}/><path d="M5.5 3.5v4.4M3.3 5.7h4.4"/>`,   // 번식: 큰 덩이에서 떨어져 나온 작은 덩이 (T33l-그림)
  kingb: `<path d="M3 21.5c0-6.4 4-11.5 9-11.5s9 5.1 9 11.5c-1.5.7-3 .7-4.5 0-1.5.7-3 .7-4.5 0-1.5.7-3 .7-4.5 0-1.5.7-3 .7-4.5 0z" ${SOFT}/><path d="M7.7 8.3L6.6 3.3l3 2.4L12 1.9l2.4 3.8 3-2.4-1.1 5z" ${SOFT}/><circle cx="9.3" cy="15.8" r="1.45" ${FILL}/><circle cx="14.7" cy="15.8" r="1.45" ${FILL}/><path d="M6 13.5c.6-1.4 1.6-2.4 3-3"/>`,   // 대왕 점액: 왕관을 쓴 큰 덩이 (T33l-그림)
};
const skIcon = (n) => `<svg viewBox="0 0 24 24" ${SVG_ATTR}>${SKICON[n.id] || ''}</svg>`;
const SK_LOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>`;
/* 스킬 창 (T15g 안 A 도면, T33a 에서 가지 1~5 x 깊이 1~5 의 갈라지는 나무로 일반화. 사용자가 고른 안 A).
   머리 [진화 무기 문장 | 스킬 / 무기 ★+단계 | 세로줄 뒤 남은 포인트], 아래의 한 뿌리에서 가지가 올라가고 노드에서 다시 갈라질 수 있음(가지 이름은 위, T15h 안 C 문장),
   설명 칸 [노드 그림 | 이름, 가지 이름표(T15h, 깃발 모양) | 랭크 마디] 아래 '지금 / 다음'(다음은 달라지는 숫자만 굵게).
   노드는 원(랭크형)과 마름모(한 번에 2~3점인 큰 노드). 바깥 고리는 랭크 마디: 찍은 마디는 무기 색 실선, 남은 마디는 점, 다 찍으면 한 겹 더.
   잇는 선은 점선이고 아래 노드의 랭크만큼 아래에서 실선이 자란다. 고른 노드는 도면의 맞춤 꺾쇠.
   택일 갈림: 갈라지는 자리에 작은 마름모와 '택1'. 고르면 마름모가 차고 안 고른 쪽 가지 전체가 옅어짐(자물쇠). 찍기 전에 확인 창(skAsk).
   배치: 잎(갈래 끝) 수만큼 열을 나누고 부모는 자식들 가운데. 깊이만큼 행. 열이 좁으면 노드를 줄이고 노드 이름은 뺀다(설명 칸에 보임) */
function skNodeSvg(i, t, sz, rb, rr, nw) {   // t 2 = 마름모(큰 노드). rb 바탕 도형 반지름, rr 랭크 고리 반지름, nw 방금 찍은 마디를 그리며 채움
  const c = sz / 2;
  let s = `<svg class="skns" viewBox="0 0 ${sz} ${sz}" width="${sz}" height="${sz}" aria-hidden="true">`;
  if (t === 2) {
    const d = (h) => `M${c} ${c - h}L${c + h} ${c}L${c} ${c + h}L${c - h} ${c}Z`, hr = rr * 1.2;
    s += `<path class="skhalo" d="${d(hr)}"/><path class="skr0" d="${d(hr)}"/>`;
    if (i.rank >= 1) s += `<path class="skr1${nw ? ' nw' : ''}" pathLength="1" d="${d(hr)}"/>`;
    s += `<path class="skb" d="${d(rb * 1.16)}"/>`;
  } else {
    s += `<circle class="skhalo" cx="${c}" cy="${c}" r="${rr}"/>`;
    const seg = 360 / i.max, gap = i.max > 1 ? 11 : 0, P = (a) => `${(c + rr * Math.cos(a * Math.PI / 180)).toFixed(2)} ${(c + rr * Math.sin(a * Math.PI / 180)).toFixed(2)}`;
    if (i.max === 1) s += `<circle class="${i.rank ? 'skr1' + (nw ? ' nw' : '') : 'skr0'}"${i.rank ? ' pathLength="1"' : ''} cx="${c}" cy="${c}" r="${rr}"/>`;
    else for (let j = 0; j < i.max; j++) {
      const on = j < i.rank, a0 = -90 + seg * j + gap / 2, a1 = -90 + seg * (j + 1) - gap / 2;
      s += `<path class="${on ? 'skr1' + (nw && j === i.rank - 1 ? ' nw' : '') : 'skr0'}"${on ? ' pathLength="1"' : ''} d="M${P(a0)}A${rr} ${rr} 0 0 1 ${P(a1)}"/>`;
    }
    s += `<circle class="skb" cx="${c}" cy="${c}" r="${rb}"/>`;
  }
  return s + '</svg>';
}
const skBig = (n) => (n.cost > 1 ? 2 : 0);
const skSt = (i) => (i.locked ? ' lock' : '') + (i.rank >= i.max ? ' full' : i.rank > 0 ? ' has' : '') + (i.can ? ' can' : '');
const skExt = (t, sz) => sz * (t === 2 ? 0.546 : 0.455) + 1.5;   // 노드가 그려지는 바깥 끝(고리). 이름표와 잇는 선은 그 밖에서
// 가지의 포인트: 쓴 점수와 다 찍을 때의 점수(택일 묶음은 고른 쪽, 아직 안 골랐으면 가장 많이 드는 쪽)
function skBrPts(w, b) {
  const T = C.SKILLS[w.type], rk = (id) => C.skillRank(w, id);
  const tot = (id) => {
    const n = T.by[id], g = {}; let s = n.max * n.cost;
    for (const k of n.kids) { const a = T.by[k].alt; if (a) (g[a] = g[a] || []).push(k); else s += tot(k); }
    for (const a in g) { const on = g[a].filter((k) => rk(k) > 0); s += Math.max(...(on.length ? on : g[a]).map(tot)); }
    return s;
  };
  const ids = new Set(); const walk = (id) => { ids.add(id); T.by[id].kids.forEach(walk); }; walk(T.br[b].root);
  let sp = 0; for (const id of ids) sp += rk(id) * T.by[id].cost;
  return { sp, T: tot(T.br[b].root), root: T.by[T.br[b].root] };
}
// 가지 문장 (T15h 안 C): 뿌리 그림을 담은 육각. 테두리는 그 가지에 쓴 포인트만큼 위에서부터 그려지고(남은 테두리는 점),
// 다 찍으면 무기 색으로 차고 한 겹 더. 방금 찍은 가지는 테두리가 이어 그려진다(p0 → p1)
const skHex = (r) => { let p = ''; for (let j = 0; j < 6; j++) { const a = (-90 + 60 * j) * Math.PI / 180; p += (j ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ' ' + (12 + r * Math.sin(a)).toFixed(2); } return p + 'Z'; };
function skLineEm(bp, p0) {
  const sp = bp.sp, T = bp.T, full = sp >= T;
  let s = `<svg class="skhx" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">${full ? `<path class="hl" d="${skHex(14.2)}"/>` : ''}<path class="hb" d="${skHex(11)}"/>${full ? `<path class="hf" d="${skHex(11)}"/>` : ''}<path class="h0" d="${skHex(11)}"/>`;
  if (sp > 0) s += `<path class="h1" pathLength="${T}" stroke-dasharray="${sp} ${T}"${p0 != null ? ` style="--p0:${p0};--p1:${sp};--pt:${T}"` : ''} d="${skHex(11)}"/>`;
  return s + `</svg><span class="skic">${skIcon(bp.root)}</span>`;
}
// 스킬 포인트 표식: 육각 토큰(가지 문장의 육각과 같은 말투, 재화 ◆ 와 다른 모양). n 이 있으면 안에 숫자. 머리의 남은 포인트·2점 이상 노드·설명 칸이 같은 토큰을 쓴다
const skPt = (n, cls) => `<svg class="skpt${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${skHex(11)}"/>${n ? `<text x="12" y="12.5">${n}</text>` : ''}</svg>`;
const skLineSt = (bp) => (bp.sp > 0 ? ' on' : '') + (bp.sp >= bp.T ? ' full' : '');
const eulReul = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '을' : '를'); };
const unNeun = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '은' : '는'); };
/* T37 가지 중심 스킬 창 (사용자 2026-12-13): 첫 화면은 가지만(문장 + 이름 + 노드 점), 개수에 따른 도형으로 놓음(3 삼각형, 4 마름모, 5 오각형).
   가지를 누르면 가지 화면: 위에 가지 탭 줄(맨 왼쪽은 첫 화면으로, 도형 모양 점), 가운데 그 가지의 나무를 크게(열은 많아야 2개라 이름이 늘 보임), 아래 설명 칸.
   창 높이는 그 무기의 가장 깊은 가지에 맞춰 고정(첫 화면·가지를 바꿔도 출렁이지 않음). 창을 열면 늘 첫 화면 */
const SK_TAB = 40, SK_GAP = 10, skDetH = () => (innerHeight < 700 ? 128 : 148);   // 가지 화면의 탭 줄 높이(CSS 와 같게), 사이 간격, 설명 칸 높이(작은 화면은 줄임)
const skCanBr = (w, bi) => C.SKILLS[w.type].br[bi].ids.some((id) => C.skillInfo(w, id).can);
// 가지 화면에 들어갈 때 고를 노드: 이 무기에서 마지막에 찍은 노드가 이 가지에 있으면 그것, 아니면 찍을 수 있는 첫 노드, 없으면 뿌리
function skPick(w, bi) {
  const T = C.SKILLS[w.type], ids = T.br[bi].ids, m = skMem.get(w);
  if (m && T.by[m] && T.by[m].br === bi) return m;
  return ids.find((id) => C.skillInfo(w, id).can) || ids.find((id) => { const i = C.skillInfo(w, id); return !i.locked && i.rank < i.max; }) || ids[0];
}
// 도형 꼭짓점 (단위): 0번이 위 가운데, 시계 방향. 3 = 삼각형, 4 = 마름모, 5 = 오각형
const skPoly = (n) => Array.from({ length: n }, (_, j) => { const a = (-90 + 360 * j / n) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; });
// 첫 화면으로 가는 탭의 그림: 가지 수만큼의 점을 그 도형으로 잇는다
function skShapeIc(n) {
  const P = n > 1 ? skPoly(n).map(([x, y]) => [12 + 8.5 * x, 12.6 + 8.5 * y]) : [[12, 12]];
  const d = P.map((p, j) => (j ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('') + 'Z';
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="sp" d="${d}"/>${P.map((p) => `<path class="sk" d="M12 12.6L${p[0].toFixed(1)} ${p[1].toFixed(1)}"/>`).join('')}${P.map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6"/>`).join('')}</svg>`;
}
const skHexC = (c, r) => { let p = ''; for (let j = 0; j < 6; j++) { const a = (-90 + 60 * j) * Math.PI / 180; p += (j ? 'L' : 'M') + (c + r * Math.cos(a)).toFixed(2) + ' ' + (c + r * Math.sin(a)).toFixed(2); } return p + 'Z'; };
// 첫 화면의 큰 가지 문장: 작은 문장(skLineEm)과 같은 말투. 찍을 수 있는 노드가 있으면 바깥 점선 테가 숨 쉼(노드의 찍을 수 있음과 같은 말투)
function skBigEm(bp, can) {
  const sp = bp.sp, T = bp.T, full = sp >= T, h = skHexC(30, 24);
  let s = `<svg class="skhx" viewBox="0 0 60 60" aria-hidden="true">${can ? `<path class="hc" d="${skHexC(30, 29)}"/>` : ''}${full ? `<path class="hl" d="${skHexC(30, 28)}"/>` : ''}<path class="hb" d="${h}"/>${full ? `<path class="hf" d="${h}"/>` : ''}<path class="h0" d="${h}"/>`;
  if (sp > 0) s += `<path class="h1" pathLength="${T}" stroke-dasharray="${sp} ${T}" d="${h}"/>`;
  return s + `</svg><span class="skic">${skIcon(bp.root)}</span>`;
}
// 배치 (가지 화면): 그 가지의 나무. 높이는 무기 전체의 가장 깊은 가지로 고정하고, 얕은 가지는 줄 간격을 조금 넓혀 가운데에 둔다
function skLayout(w, bi) {
  const T = C.SKILLS[w.type], cmp = innerHeight < 700, B = T.br[bi];
  const ow = (elO && elO.clientWidth) || (elO && elO.parentElement && elO.parentElement.clientWidth) || innerWidth;
  const W = Math.max(240, Math.min(380, ow - 32) - 27 + 8);   // 창(최대 380, 바깥 여백 16) - 테두리·안쪽 여백 + 나무의 -4px 여백
  const lf = {}, leaves = (id) => (lf[id] = T.by[id].kids.length ? T.by[id].kids.reduce((a, k) => a + leaves(k), 0) : 1);
  const cols = leaves(B.root), cw = Math.min(W / cols, 150), x0 = (W - cw * cols) / 2;
  const pos = {};
  const place = (id, c0) => { let c = c0; for (const k of T.by[id].kids) { place(k, c); c += lf[k]; } pos[id] = { x: x0 + (c0 + lf[id] / 2) * cw }; };
  place(B.root, 0);
  const D = Math.max(...T.nodes.map((n) => n.dp)), Db = Math.max(...B.ids.map((id) => T.by[id].dp));
  let sz = cmp ? 46 : 52, names = true;
  const top = 10 + Math.round(sz * 0.55), bot = Math.round(sz * 0.55) + (cmp ? 36 : 40);
  let sp = sz + (cmp ? 34 : 40);
  if (D > 1) {   // 창이 화면에 들게: 나무 밖의 창 높이(머리·탭·설명 칸·버튼·여백) 약 336 + 바깥 여백 32
    const spMax = Math.floor((innerHeight - 220 - skDetH() - top - bot) / (D - 1));   // 나무 밖: 머리·탭·버튼·간격·여백 약 188 + 바깥 여백 32 + 설명 칸
    if (sp > spMax) { sp = Math.max(40, spMax); if (sp < 38 + 26) names = false; sz = Math.max(32, Math.min(sz, sp - (names ? 26 : 12))); }   // 노드를 38 까지 줄여 이름을 지키고, 그래도 안 되면 이름을 뺀다
  }
  const H = Math.round(top + (D - 1) * sp + bot), yM = H - 10, room = H - top - bot;
  const spb = Db > 1 ? Math.min(room / (Db - 1), sp * 1.25) : 0, y1 = top + (room - (Db - 1) * spb) / 2;
  for (const id of B.ids) pos[id].y = y1 + (Db - T.by[id].dp) * spb;
  return { T, B, W, cw, pos, sz, names, H, yM, cx: W / 2 };
}
function skTree(w, bi) {
  const L = skLayout(w, bi), T = L.T, B = L.B, P = L.pos, inf = {}, gone = {};
  for (const id of B.ids) { const n = T.by[id]; inf[id] = C.skillInfo(w, id); gone[id] = inf[id].reason === 'alt' || (n.par != null && gone[n.par]); }
  const nodes = B.ids.map((id) => T.by[id]);
  const szOf = (n) => L.sz + (skBig(n) ? 2 : 0), ext = (n) => skExt(skBig(n), szOf(n));
  let br = '', ln = '', nd = '', mk = '';
  const f1 = (v) => v.toFixed(1);
  // 부모(아래)에서 자식(위)으로. f = 부모의 랭크 비율만큼 아래에서 실선
  const link = (d, f, cls) => {
    let s = `<path class="skl0${cls}" d="${d}"/>`;
    if (f >= 1) s += `<path class="sklg${cls}" d="${d}"/>`;
    if (f > 0) s += `<path class="skl1${cls}" pathLength="1" stroke-dasharray="${f1(f)} 2" d="${d}"/>`;
    return s;
  };
  const skJy = (y0, y1) => Math.max(y0 - 8, (y0 + y1) / 2);   // 갈라지는 높이: 부모 바로 위 (자식 이름표 아래로 지나가게)
  const altMark = (x, y, on) => `<path class="skalt${on ? ' on' : ''}" d="M${f1(x)} ${f1(y - 5)}l5 5l-5 5l-5 -5Z"/>`;
  for (const n of nodes) {
    const p = P[n.id], i = inf[n.id];
    if (n.par == null) {   // 가지 뿌리: 아래의 뿌리 점으로
      // 가지 뿌리: 아래의 탭 줄로 내려가 지금 가지 탭에 꽂힌다 (탭 줄이 나무의 뿌리 자리)
      const y0 = p.y + ext(n) + (L.names ? 20 : 2), yE = L.H + SK_GAP, tx = skTabX(T.br.length, bi, L.W - 8) + 4, yJ = L.H - 8, dx = tx - p.x, r = Math.min(8, Math.abs(dx) / 2);
      br += `<path class="skbrl${i.rank > 0 ? ' on' : ''}${gone[n.id] ? ' gone' : ''}" d="${Math.abs(dx) < 1 ? `M${f1(p.x)} ${f1(y0)}V${yE}` : `M${f1(p.x)} ${f1(y0)}V${f1(yJ - r)}Q${f1(p.x)} ${f1(yJ)} ${f1(p.x + Math.sign(dx) * r)} ${f1(yJ)}H${f1(tx - Math.sign(dx) * r)}Q${f1(tx)} ${f1(yJ)} ${f1(tx)} ${f1(yJ + r)}V${yE}`}"/>`;
      L.rx = tx; L.ry = yE;
    } else {
      const q = P[n.par], pn = T.by[n.par], y0 = q.y - ext(pn) - 1, y1 = p.y + ext(n) + 1, fr = inf[n.par].rank / inf[n.par].max, cls = gone[n.id] ? ' gone' : '';
      let d;
      if (Math.abs(p.x - q.x) < 1) d = `M${f1(q.x)} ${f1(y0)}V${f1(y1)}`;
      else { const yJ = skJy(y0, y1), r = Math.min(7, Math.abs(p.x - q.x) / 2, (yJ - y1) / 2), s = Math.sign(p.x - q.x);
        d = `M${f1(q.x)} ${f1(y0)}V${f1(yJ + r)}Q${f1(q.x)} ${f1(yJ)} ${f1(q.x + s * r)} ${f1(yJ)}H${f1(p.x - s * r)}Q${f1(p.x)} ${f1(yJ)} ${f1(p.x)} ${f1(yJ - r)}V${f1(y1)}`; }
      ln += link(d, cls ? 0 : fr, cls);   // 안 고른 쪽으로 가는 선은 채우지 않음
    }
  }
  // 택일 표시: 같은 부모에서 갈라지는 같은 묶음
  const grp = {};
  for (const n of nodes) if (n.alt && n.par != null) { const k = n.par + '|' + n.alt; (grp[k] = grp[k] || []).push(n); }
  for (const k in grp) {
    const g = grp[k]; if (g.length < 2) continue;
    const on = g.some((n) => inf[n.id].rank > 0), n0 = g[0], q = P[n0.par], pn = T.by[n0.par];
    const x = q.x, y = skJy(q.y - ext(pn) - 1, P[n0.id].y + ext(n0) + 1);
    mk += altMark(x, y, on);
    const gap = Math.min(...g.map((m) => Math.abs(P[m.id].x - x) - ext(m)));   // '택1' 은 갈라진 두 노드 사이, 노드 높이에 (자리가 없으면 마름모만)
    if (!on && gap > 10) nd += `<span class="skaltl" style="left:${f1(x)}px;top:${f1(P[n0.id].y - 7)}px">택1</span>`;
  }
  for (const n of nodes) {
    const i = inf[n.id], sz = szOf(n), t = skBig(n), p = P[n.id], nw = skGot === n.id;
    const cls = `sknd t${t}${skSt(i)}${gone[n.id] ? ' gone' : ''}${skSel === n.id ? ' sel' : ''}${nw ? ' got' : ''}`;
    nd += `<button type="button" class="${cls}" data-sk="${n.id}" aria-label="${i.name} ${i.rank}/${i.max}${i.cost > 1 ? ` ${i.cost}점` : ''}${i.locked ? ' 잠김' : ''}" style="left:${f1(p.x - sz / 2)}px;top:${f1(p.y - sz / 2)}px;width:${sz}px;height:${sz}px;--ic:${Math.round(sz * 0.48)}px">`
      + `${skNodeSvg(i, t, sz, sz * 0.375, sz * 0.455, nw)}<span class="skic">${skIcon(i.node)}</span>${i.locked ? `<span class="sklock">${SK_LOCK}</span>` : ''}${i.cost > 1 ? skPt(i.cost, 'skcost') : ''}</button>`
      + (L.names ? `<span class="sknl" style="left:${f1(p.x)}px;top:${f1(p.y + skExt(t, sz) + (t === 2 ? 5 : 3))}px;max-width:${Math.floor(Math.min(L.cw, L.W) - 4)}px">${i.name}</span>` : '');
  }
  return `<div class="sktree" style="height:${L.H}px;width:${L.W}px"><svg class="skln" viewBox="0 0 ${f1(L.W)} ${L.H}" aria-hidden="true">${br}${ln}${mk}<circle class="skroot" cx="${f1(L.rx)}" cy="${L.ry}" r="3.5"/></svg>${nd}</div>`;
}
// 탭 줄에서 가지 탭의 가운데 x (탭 줄 기준). CSS 와 같게: 첫 화면 탭 46, 지금 가지 2.8 몫, 다른 가지 1 몫, 사이 4
function skTabX(n, bi, Wc) {
  const u = (Wc - 46 - 4 * n) / (n - 1 + 2.8);
  return 46 + 4 + bi * (u + 4) + u * 1.4;
}
// 가지 탭 줄(나무 아래, 엄지가 닿기 쉬운 자리): 맨 왼쪽은 첫 화면(도형 모양 점), 그 뒤로 가지 문장. 지금 가지는 넓어져 이름과 윗줄(나무 뿌리가 꽂힘)(방금 찍으면 문장 테두리가 이어 그려짐), 찍을 수 있는 노드가 있는 가지는 오른쪽 위 작은 점
function skTabs(w, bi) {
  const T = C.SKILLS[w.type];
  return `<div class="sktabs"><button type="button" class="sktb home" data-skb="-1" aria-label="모든 가지">${skShapeIc(T.br.length)}</button>`
    + T.br.map((b, j) => {
      const bp = skBrPts(w, j), cur = j === bi, nw = cur && skGot && T.by[skGot].br === j, p0 = nw ? Math.max(0, bp.sp - T.by[skGot].cost) : null;
      return `<button type="button" class="sktb${skLineSt(bp)}${cur ? ' cur' : ''}${nw ? ' nw' : ''}${skCanBr(w, j) ? ' can' : ''}" data-skb="${j}" aria-label="${b.name}"><span class="skle">${skLineEm(bp, p0)}</span>${cur ? `<b>${b.name}</b>` : ''}</button>`;
    }).join('') + '</div>';
}
// 첫 화면: 가지 칸을 도형 꼭짓점에, 가운데 뿌리 점에서 가지마다 살(쓴 포인트 비율만큼 무기 색으로 참), 꼭짓점끼리 옅은 도형
function skOver(w, H) {
  const T = C.SKILLS[w.type], n = T.br.length, cmp = innerHeight < 700, L = skLayout(w, 0), W = L.W;
  const E = cmp ? 52 : 58, cW = Math.min(112, Math.floor(W / (n > 3 ? 3 : 2.4))), cH = E + 40;   // 칸: 문장 + 이름 + 점 줄
  const RING = true, Rr = cmp ? 22 : 25;   // 가운데 포인트 고리 (T37. 각성 스킬 버튼이 될 자리, T38)
  const U = n > 1 ? skPoly(n) : [[0, 0]];
  const xs = U.map((u) => u[0]), ys = U.map((u) => u[1]), bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
  let rx = n > 1 ? (W - cW) / Math.max(0.01, bx1 - bx0) : 0, ry = n > 1 ? (H - cH - 16) / Math.max(0.01, by1 - by0) : 0;
  rx = ry = Math.min(rx, ry, 150);   // 정다각형 (가로·세로 반지름 같게)
  const ox = W / 2 - (bx0 + bx1) / 2 * rx, oy = H / 2 - (by0 + by1) / 2 * ry - (cH - E) / 2;   // 원점(도형의 가운데) 자리. 문장은 칸 위쪽이라 이름·점 몫만큼 올린다
  const pts = U.map((u) => [ox + u[0] * rx, oy + u[1] * ry]);
  const f1 = (v) => v.toFixed(1);
  let sv = `<path class="skovp" d="${pts.map((p, j) => (j ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('')}Z"/>`, cells = '';
  T.br.forEach((b, j) => {
    const bp = skBrPts(w, j), p = pts[j], dx = p[0] - ox, dy = p[1] - oy, dl = Math.hypot(dx, dy), can = skCanBr(w, j);
    const gone = C.skillInfo(w, b.root).reason === 'alt';
    // 살은 칸(문장 + 이름 + 점 줄)의 상자에 닿기 전에 멈춘다 (위쪽 칸으로 가는 살이 이름을 지나지 않게)
    const hw = Math.max(E / 2 + 3, Math.min(cW, b.name.length * 14 + 8) / 2), bx = [p[0] - hw, p[0] + hw], byy = [p[1] - E / 2 - 3, p[1] - E / 2 + cH + 2];
    const ent = (o, v, r) => (Math.abs(v) < 1e-6 ? -Infinity : Math.min((r[0] - o) / v, (r[1] - o) / v));
    const te = Math.max(ent(ox, dx, bx), ent(oy, dy, byy)) - 4 / Math.max(1, dl);
    const ts = RING ? (Rr + 7) / Math.max(1, dl) : 0;
    if (dl > 1 && (te - ts) * dl > 14) {
      const k = te, d = `M${f1(ox + dx * ts)} ${f1(oy + dy * ts)}L${f1(ox + dx * k)} ${f1(oy + dy * k)}`, f = bp.T ? bp.sp / bp.T : 0;
      sv += `<path class="skl0${gone ? ' gone' : ''}" d="${d}"/>${f >= 1 ? `<path class="sklg" d="${d}"/>` : ''}${f > 0 ? `<path class="skl1" pathLength="1" stroke-dasharray="${f.toFixed(2)} 2" d="${d}"/>` : ''}`;
    }
    // 점 줄: 깊이마다 하나 (택일은 고른 쪽, 아직 안 골랐으면 앞의 것)
    const byD = []; for (const id of b.ids) (byD[T.by[id].dp] = byD[T.by[id].dp] || []).push(id);
    const dots = byD.filter(Boolean).map((g) => { const id = g.find((x) => C.skillRank(w, x) > 0) || g[0], i = C.skillInfo(w, id); return `<i class="${skBig(T.by[id]) ? 'b' : ''}${i.rank >= i.max ? ' full' : i.rank > 0 ? ' on' : ''}"></i>`; }).join('');
    cells += `<button type="button" class="skbc${skLineSt(bp)}${can ? ' can' : ''}${gone ? ' gone' : ''}${j === skOv ? ' sel' : ''}" data-skc="${j}" aria-label="${b.name} ${bp.sp}/${bp.T}" style="left:${f1(p[0] - cW / 2)}px;top:${f1(p[1] - E / 2)}px;width:${cW}px;--E:${E}px;--i:${j}">`
      + `<span class="skbe">${skBigEm(bp, can)}</span><b>${b.name}</b><span class="skdots">${dots}</span></button>`;
  });
  return `<div class="skov" style="height:${H}px;width:${W}px"><svg class="skln" viewBox="0 0 ${f1(W)} ${H}" aria-hidden="true">${sv}${RING ? skRing(w, ox, oy, Rr) : `<circle class="skroot" cx="${f1(ox)}" cy="${f1(oy)}" r="5"/>`}</svg>${cells}</div>`;
}
// 가운데 포인트 고리 (T37 안 2): 다 받을 수 있는 포인트(100강 / 5)만큼 마디. 쓴 포인트는 무기 색, 남은 포인트는 강조색, 아직 못 받은 몫은 점. 가운데에 쓴 포인트
function skRing(w, cx, cy, R) {
  const P = C.skillPoints(w), N = Math.floor(C.CFG.maxLv / 5), seg = 360 / N, gap = 5, f1 = (v) => v.toFixed(2);
  const pt = (a) => `${f1(cx + R * Math.cos(a * Math.PI / 180))} ${f1(cy + R * Math.sin(a * Math.PI / 180))}`;
  let s = `<circle class="skrgb" cx="${f1(cx)}" cy="${f1(cy)}" r="${R - 5}"/>`;
  for (let j = 0; j < N; j++) {
    const a0 = -90 + seg * j + gap / 2, a1 = -90 + seg * (j + 1) - gap / 2;
    s += `<path class="skrg${j < P.spent ? ' sp' : j < P.total ? ' lf' : ''}" d="M${pt(a0)}A${R} ${R} 0 0 1 ${pt(a1)}"/>`;
  }
  return s + `<text class="skrgt" x="${f1(cx)}" y="${f1(cy + 1)}">${P.spent}</text>`;
}
// 가지 소개 (T37, 사용자 2026-12-13): 첫 화면에서 가지 칸을 누르면 아래 칸에 그 가지의 컨셉. 키는 '무기:가지 이름'
const SK_BRD = {
  'blaster:탄막': '탄띠를 채웠다가 한꺼번에 쏟아붓는 연사. 쉬는 동안 달아오른 포신이 열을 뿜게 하거나, 탄띠를 길게 늘려 오래 쏟아붓습니다.',
  'blaster:지원 사격': '작은 포탑이 옆에 떠서 옆 레인을 함께 쏩니다. 포탑을 드론으로 바꾸거나, 지원 포탑을 불러 큰 한 방을 날립니다.',
  'blaster:기폭': '탄이 맞을 때마다 빛 파편이 박히고, 가득 차면 터집니다. 파편이 이웃 적에게 옮겨 붙어 연달아 터집니다.',
  'shotgun:강타': '몇 발마다 무거운 슬러그탄이 레인을 꿰뚫고 적을 밀어냅니다. 운이 좋으면 적을 전장 밖으로 날려 버립니다.',
  'shotgun:용의 숨결': '산탄이 불꽃이 되어 맞은 적을 태우고, 지나간 자리에 불길을 남깁니다. 때때로 용 머리 불길이 레인 끝까지 뻗습니다.',
  'shotgun:함정': '사거리 안에 지뢰를 깔아 다가오는 적을 맞이합니다. 터진 지뢰는 작은 지뢰를 흩뿌리고, 끝에는 크레모아가 됩니다.',
  'laser:끈질긴 빛': '빔이 오래 남아 한 적을 끈질기게 지집니다. 오래 지질수록 세지고, 끝에는 빔이 꺼지지 않습니다.',
  'laser:프리즘': '빔이 갈라져 옆 레인을 때리고, 하늘의 거울이 먼 레인에 빔을 내리꽂습니다. 끝에는 무지개가 모든 레인을 덮습니다.',
  'laser:달군 바닥': '빔이 지나간 바닥이 달궈져 위를 지나는 적을 태웁니다. 약해진 적은 빔에 닿는 순간 증발합니다.',
  'laser:냉동 광선': '빔에 맞을 때마다 냉기가 쌓여 적이 얼어붙습니다. 냉기는 둘레로 번지고, 언 적은 깨지며 파편을 튀깁니다.',
  'pulse:대폭발': '몇 번에 한 번씩 거대한 파동이 터집니다. 곧바로 한 번 더 터지게 하거나, 지나간 자리에 빛의 고리를 남깁니다.',
  'pulse:공전': '무기 둘레를 도는 구체가 닿는 적을 때립니다. 파동마다 구체도 작게 울리고, 때로는 날아가 강한 적에게 부딪힙니다.',
  'pulse:특이점': '무기 둘레의 역장이 적을 앞으로 끌어 모읍니다. 모인 적을 한 점으로 짓눌러 터뜨리거나, 직접 튕겨 날려 보냅니다.',
  'pulse:파문': '파동이 멈추지 않고 전장 위로 멀리 퍼져 나갑니다. 전장 끝에 닿은 물결은 튕겨 내려오며 한 번 더 때립니다.',
  'pulse:보루': '파동 범위에 막을 쳐 기지를 지킵니다. 막이 피해를 막아 주고, 시간 물결로 다른 무기를 빠르게 합니다.',
  'mortar:초토화': '무기 칸을 두 번 눌러 핵탄두를 쏩니다. 충격파로 적을 밀어내고, 더 자주 쏘거나 낙진 구름을 남깁니다.',
  'mortar:항공 지원': '포탄이 레인을 따라 여러 발로 나뉘어 떨어집니다. 때때로 폭격기가 날아와 레인마다 폭탄을 떨굽니다.',
  'mortar:미사일': '포탄이 빗나가지 않는 미사일로 바뀝니다. 작은 탄두로 갈라지고, 두 발씩 쏘아 여러 적을 노립니다.',
  'mortar:땅울림': '포탄이 터진 자리에서 땅이 갈라져 넓게 때립니다. 전장 전체를 흔들어 적을 멈춰 세우거나, 박혔다가 늦게 크게 터뜨립니다.',
  'tesla:폭풍': '공격하다 보면 하늘에서 낙뢰가 떨어지고 그 자리에 전기장이 남습니다. 끝에는 먹구름이 쉬지 않고 낙뢰를 내립니다.',
  'tesla:갈래 번개': '번개가 더 많은 적에게 옮겨 가고, 옮겨 갈 때 덜 약해집니다. 처음부터 여러 적을 노리기도 합니다.',
  'tesla:전깃줄': '번개가 옮겨 간 적 사이에 전기 줄이 남아 닿는 적을 지집니다. 줄은 길고 굵어지고, 사라질 때 방전합니다.',
  'tesla:떠돌이 번개': '천천히 떠가는 번개 구체를 띄워 둘레를 지집니다. 구체가 둘로 갈라져 터지거나, 적을 삼키며 커집니다.',
  'rail:연쇄 처치': '적을 잡고 남은 피해가 다음 적에게 넘어갑니다. 잡을수록 다음 저격이 빨라져 잇달아 사냥합니다.',
  'rail:표적': '레이저로 한 적을 고정해 쓰러질 때까지 노립니다. 맞을수록 그 적은 모든 무기에게 약해지고 금이 갑니다.',
  'rail:겹쳐 쏘기': '한 번 저격할 때 더 많은 발을 쏩니다. 같은 적에게 한 발 더, 다른 적에게도, 끝에는 여럿을 한꺼번에 쏩니다.',
  'rail:탐지': '표적 앞 바닥에 표지기를 박습니다. 원 안의 적은 모든 무기에게 치명타를 잘 맞고, 표지기는 사라질 때 터집니다.',
  'acid:녹아내림': '부식 한 겹마다 받는 피해가 더 커집니다. 약해진 적은 웅덩이에서 녹아 버리고, 무기 칸을 두 번 눌러 왕수를 뿌립니다.',
  'acid:궂은 날씨': '적이 몰린 레인에 산성비를 내립니다. 비를 맞은 적은 부식이 빨리 쌓이고, 끝에는 비가 두 레인에 내립니다.',
  'acid:침식': '웅덩이 위의 적을 느리게 합니다. 부식된 적은 모든 무기에게 치명타를 더 잘, 더 아프게 맞습니다.',
  'acid:살아 있는 산': '웅덩이에서 점액 덩이가 기어 나와 적에게 달라붙습니다. 덩이는 번식하고, 모이면 대왕 점액이 됩니다.',
};
// 첫 화면에서 고른 가지: 열 때 마지막에 찍은 노드의 가지, 없으면 찍을 수 있는 첫 가지, 없으면 첫 가지
function skOvPick(w) {
  const T = C.SKILLS[w.type], m = skMem.get(w);
  if (m && T.by[m]) return T.by[m].br;
  const j = T.br.findIndex((b, k) => skCanBr(w, k));
  return j < 0 ? 0 : j;
}
// 첫 화면 아래 칸: 고른 가지의 문장·이름·포인트와 소개. 가지 화면의 설명 칸과 같은 자리·크기
function skIntroBox(w, j) {
  const T = C.SKILLS[w.type], b = T.br[j], bp = skBrPts(w, j);
  return `<div class="skdet skbi" style="height:${skDetH()}px"><div class="skdh"><span class="skbih${skLineSt(bp)}"><span class="skle">${skLineEm(bp, null)}</span></span>`
    + `<span class="skdn"><b>${b.name}</b><small><span class="skcostl">${skPt(0)}${bp.sp} / ${bp.T}</span></small></span></div>`
    + `<p class="skbit">${SK_BRD[w.type + ':' + b.name] || ''}</p></div>`;
}
// 택일 확인 (T33a, 사용자 결정): 택일 묶음의 노드에 처음 찍을 때 다른 쪽을 못 찍게 된다고 한 번 더 묻는다
function skAltIds(w, id) {
  const T = C.SKILLS[w.type], n = T.by[id];
  if (!n.alt || C.skillRank(w, id) > 0) return [];
  return T.nodes.filter((m) => m !== n && m.alt === n.alt).map((m) => m.id);
}
const skAltOthers = (w, id) => skAltIds(w, id).map((k) => C.skillInfo(w, k).name);
// 확인 창: 고른 노드(무기 색, 찍힐 모습)와 못 찍게 되는 노드(잠김 + 엑스)를 그림으로 나란히, 사이에 택일 마름모
function skAskHtml(w) {
  const T = C.SKILLS[w.type], i = C.skillInfo(w, skAsk), ids = skAltIds(w, skAsk), on = ids.map((k) => C.skillInfo(w, k).name), o = on.map((x) => `<b>${x}</b>`).join(', ');
  const card = (id, go) => {
    const x = C.skillInfo(w, id), t = skBig(T.by[id]);
    return `<div class="skac ${go ? 'go' : 'no'}"><span class="skdpic skapic t${t}${go ? ' has can' : ' lock'}">${skNodeSvg(x, t, 52, 19.5, 23.5, false)}<span class="skic">${skIcon(x.node)}</span>`
      + `${go ? '' : `<svg class="skax" viewBox="0 0 52 52" aria-hidden="true"><path pathLength="1" d="M14 14L38 38M38 14L14 38"/></svg>`}</span><b>${x.name}</b></div>`;
  };
  const vs = `<span class="skavs"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6 6l-6 6l-6 -6Z"/></svg><small>택1</small></span>`;
  return `<div class="skask"><div class="skaskb" role="dialog"><div class="skacs">${card(skAsk, true)}${vs}${ids.map((k) => card(k, false)).join('')}</div>
    <p class="ask-msg"><b>${i.name}</b>${eulReul(i.name).slice(-1)} 찍으면 ${o}${unNeun(on[on.length - 1]).slice(-1)} 이번 판에서 찍을 수 없습니다.</p>
    <div class="d-acts two"><button type="button" class="btn primary" data-act="skAltGo">찍기</button><button type="button" class="btn" data-act="skAltNo">취소</button></div></div></div>`;
}
function skDoUp() {   // 고른 노드에 한 랭크 찍기
  const S = C.S, w = S.slots[skK], r = C.skillUp(skK, skSel);
  if (!r.ok) return;
  skGot = skSel; Snd.play('skill');
  const T = C.SKILLS[w.type], ni = C.skillInfo(w, skSel);
  if (ni.rank >= ni.max) { const nx = T.by[skSel].kids.find((k) => !C.skillInfo(w, k).locked); if (nx) skSel = nx; }   // 다 찍으면 새로 열린 윗 노드로 이동
  skMem.set(w, skSel);   // 다음에 이 무기의 창을 열면 여기부터
  renderWeapons(); renderOverlay();
}
function skillHtml(intro) {   // intro: 포인트를 받아 떠오르며 나타나는 첫 그리기 (T14a)
  const w = C.S.slots[skK], d = C.WEAPONS[w.type], P = C.skillPoints(w), T = C.SKILLS[w.type];
  if (skBr >= T.br.length) skBr = -1;
  const head = `<div class="skhead"><span class="skem">${evoEmbEvo(w.type, d.color, 30)}</span><div class="skti"><h2>스킬</h2><span class="skwn">${d.name}<i>${lvTxt(w)}</i></span></div>
      <div class="skpts${P.left > 0 ? ' has' : ''}"><small>남은 포인트</small><b>${skPt(0, 'sktok')}${P.left}</b></div></div>`;
  const BH = SK_TAB + SK_GAP + skLayout(w, 0).H + SK_GAP + skDetH(), an = skAnim ? ' an' : '';   // 가운데 몫의 높이: 첫 화면·가지 화면이 같음
  skAnim = 0;
  if (skBr < 0) {   // 첫 화면: 가지만
    skAsk = null;
    if (!(skOv >= 0 && skOv < T.br.length)) skOv = skOvPick(w);
    return `<div class="modal skm${intro ? ' skrise' : ''}" style="--wc:${d.color}">${head}
    <div class="skbody ov${an}" style="height:${BH}px">${skOver(w, BH - SK_GAP - skDetH())}${skIntroBox(w, skOv)}</div>
    <div class="d-acts two"><button type="button" class="btn primary" data-act="skGo">스킬 보기</button><button type="button" class="btn" data-act="skClose">닫기</button></div></div>`;
  }
  if (!skSel || !T.by[skSel] || T.by[skSel].br !== skBr) skSel = skPick(w, skBr);
  if (skAsk && (!T.by[skAsk] || !C.skillInfo(w, skAsk).can || !skAltOthers(w, skAsk).length)) skAsk = null;
  const id = skSel, n = T.by[id], t = skBig(n), i = C.skillInfo(w, id), cur = C.skillText(w, id, i.rank), nxt = i.rank < i.max ? C.skillText(w, id, i.rank + 1) : '';
  const prev = n.par != null ? C.skillInfo(w, n.par) : null;
  let rows;
  if (i.reason === 'alt') rows = `<dt class="req">잠김</dt><dd class="req">${eulReul(C.skillInfo(w, i.alt).name)} 골라 찍을 수 없습니다</dd>` + (nxt ? `<dt>1랭크</dt><dd class="dim">${fxHtml(nxt)}</dd>` : '');
  else if (i.locked) rows = `<dt class="req">잠김</dt><dd class="req">${eulReul(prev.name)} ${prev.max}/${prev.max}까지 찍으면 열립니다 <span>(지금 ${prev.rank}/${prev.max})</span></dd>` + (nxt ? `<dt>1랭크</dt><dd class="dim">${fxHtml(nxt)}</dd>` : '');
  else if (i.rank >= i.max) rows = `<dt>지금</dt><dd>${fxHtml(cur)}</dd><dt></dt><dd class="dim mx">최대 랭크</dd>`;
  else rows = `<dt>지금</dt><dd class="${i.rank ? '' : 'dim'}">${i.rank ? fxHtml(cur) : '아직 찍지 않음'}</dd><dt class="nx">다음</dt><dd class="nx">${fxHtml(nxt, 'line', cur || null)}</dd>`;
  const pips = i.max === 1 ? `<span class="skpips one"><i class="${i.rank ? 'on' : ''}"></i></span>` : `<span class="skpips">${Array.from({ length: i.max }, (_, j) => `<i class="${j < i.rank ? 'on' : ''}"></i>`).join('')}</span>`;
  const noPt = !i.can && !i.locked && i.rank < i.max;   // 포인트가 없을 때는 버튼 글로 알린다 (설명 칸 높이를 고정해 두었으므로 줄을 늘리지 않는다)
  return `<div class="modal skm${intro ? ' skrise' : ''}" style="--wc:${d.color}">${head}
    <div class="skbody${an}" style="height:${BH}px">${skTree(w, skBr)}${skTabs(w, skBr)}
    <div class="skdet" style="height:${skDetH()}px"><div class="skdh"><span class="skdpic t${t}${skSt(i)}">${skNodeSvg(i, t, 40, 15.5, 18.5, false)}<span class="skic">${skIcon(i.node)}</span></span>
      <span class="skdn"><b>${i.name}</b><small><span class="skltag${skLineSt(skBrPts(w, n.br))}">${T.br[n.br].name}</span>${i.cost > 1 ? `<span class="skcostl">${skPt(i.cost)}한 번에 ${i.cost}점</span>` : ''}</small></span>
      <span class="skdr">${pips}<small><b>${i.rank}</b>/${i.max}</small></span></div>
      <dl class="skrows">${rows}</dl></div></div>
    <div class="d-acts two"><button type="button" class="btn primary${i.can ? '' : ' off'}" data-act="skUp"${i.can ? '' : ' disabled'}>${noPt ? (P.left > 0 ? `포인트 ${i.cost}점 필요` : '포인트 없음') : (i.cost > 1 ? `찍기 · ${i.cost}점` : '찍기')}</button><button type="button" class="btn" data-act="skClose">닫기</button></div>${skAsk ? skAskHtml(w) : ''}</div>`;
}
// 비교 창: 왼쪽은 지금 장착한 것(바뀌는 것), 오른쪽은 새로 넣을 것. 글이 길면 줄바꿈한다
const partItem = (p, prev) => ({ g: p.g, pic: picHtml(p), nm: C.PARTS[p.id].name, ds: pDesc(p, prev) });   // prev: 견줄 앞 파츠 (승급, 바뀐 값 표시)
const augItem = (a) => ({ g: a.g, nm: C.AUGS[a.id].name, ds: fxHtml(C.augDesc(a)) });
function cmpSide(lab, x) {
  const body = x.txt ? `<span class="ct">${x.txt}</span>`
    : `<span class="ch">${x.pic || ''}<span class="chip g${x.g}">${GR[x.g]}</span></span><b class="nm">${x.nm}</b><span class="ds">${x.ds}</span>`;
  return `<div class="cbox${x.txt ? ' none' : ' g' + x.g}"><small class="cl">${lab}</small>${body}</div>`;
}
const ARROW = '<span class="arr" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg></span>';
function cmpHtml(l, r) { return `<div class="cmp">${cmpSide(l.lab, l.x)}${ARROW}${cmpSide(r.lab, r.x)}</div>`; }
// 무기의 k번 파츠 칸을 np로 바꿨을 때의 능력치 변화. 제자리에서 잠깐 바꿔 재고 되돌린다 (옆 칸에 따라 달라지는 코어 증폭기·모방 칩도 들게)
function statsWith(w, f) {
  const a = C.stats(w), keep = [w.parts, w.augs];
  w.parts = w.parts.slice(); w.augs = w.augs.slice(); f(w); C.dirty(w);
  const b = C.stats(w);
  w.parts = keep[0]; w.augs = keep[1]; C.dirty(w);
  return [a, b];
}
function baseWith(f) {   // 기지 능력치를 잠깐 바꿔 잰다 (bstats 의 저장값만 비우고 되돌림, 체력은 건드리지 않음)
  const b = C.S.base, a = C.bstats(), keep = [b.parts, b.augs];
  b.parts = b.parts.slice(); b.augs = b.augs.slice(); f(b); b._s = null;
  const n = C.bstats();
  b.parts = keep[0]; b.augs = keep[1]; b._s = null; C.bstats();
  return [a, n];
}
const sdP = (d) => (v) => (v > 0 ? '+' : '') + +(v * 100).toFixed(d) + '%';
// [이름, 값, 꼴, 낮을수록 좋음, 늘 보임(파츠 비교)]
const SD_W = [
  ['공격력', (s) => s.dmg, fmt, 0, 1],
  ['공격 간격', (s) => s.cd, (v) => v.toFixed(2) + '초', 1, 1],
  ['치명타 확률', (s) => s.crit, (v) => Math.round(v * 100) + '%'],
  ['치명타 피해', (s) => s.critDmg, sdP(0)],
  ['사거리', (s) => Math.max(0.4, 1 + s.rangePct) * s.rangeM, (v) => Math.round(v * 100) + '%'],
  ['최대 타격', (s) => (s.capOn && s.cap < C.CAP_NONE ? s.cap : 0), (v) => v + '마리'],
];
const SD_B = [
  ['최대 체력', (s) => s.maxHp, fmtInt],
  ['받는 피해', (s) => -(1 - (1 - s.shield) * (1 - s.dmgRed)), (v) => (v < 0 ? '−' : '') + Math.round(-v * 100) + '%', 1],
  ['초당 회복', (s) => s.regenPct, sdP(2)],
  ['재화 획득', (s) => s.goldAll, sdP(1)],
  ['강화 성공', (s) => s.luck, (v) => sdP(1)(v) + 'p'],
  ['조각 아끼기', (s) => s.save, sdP(1)],
  ['처치 조각', (s) => s.magnet, sdP(2)],
  ['모든 무기 공격력', (s) => s.dmgAll, sdP(1)],
  ['모든 무기 사거리', (s) => s.rangeAll, sdP(1)],
  ['모든 무기 공격 속도', (s) => s.rateAll, sdP(2)],
  ['생성 비용', (s) => -s.genCut, (v) => (v < 0 ? '−' : '') + +(-v * 100).toFixed(1) + '%', 1],
  ['용해로 게이지', (s) => s.meltUp, sdP(0)],
];
// all: 늘 보이는 줄은 안 바뀌어도 보임 (파츠 비교). 아니면 바뀐 줄만
function sdLines(L, a, b, all) {
  return L.map(([lab, g, f, lowGood, keep]) => {
    const x = g(a), y = g(b);
    if (f(x) === f(y) && !(all && keep)) return '';
    const better = lowGood ? y < x - 1e-9 : y > x + 1e-9, worse = lowGood ? y > x + 1e-9 : y < x - 1e-9;
    return `<span class="sd ${better ? 'up' : worse ? 'dn' : ''}">${lab} ${f(x)} → <b>${f(y)}</b></span>`;
  }).join('');
}
function statDeltaHtml(w, k, np) {
  const [a, b] = statsWith(w, (c) => { c.parts[k] = np; });
  return `<div class="sdelta">${sdLines(SD_W, a, b, true)}</div>`;
}
// 증강 적용 창의 '지금 → 바뀐 값' (T46, 사용자 2026-12-16: 고르는 카드에는 넣지 않음): 들어갈 칸을 알 때만 (같은 증강 자리, 빈 칸, 고른 교체 칸). 조건부 증강처럼 바뀌는 능력치가 없으면 빈 글
function augSlotOf(t, o, rep) {
  let k = t.augs.findIndex((a) => a && a.id === o.id);
  if (k < 0) k = t.augs.indexOf(null);
  if (k < 0 && rep != null && rep >= 0 && t.augs[rep]) k = rep;
  return k;
}
function augPvHtml(pa, t, o, rep) {
  const k = augSlotOf(t, o, rep); if (k < 0) return '';
  const put = (c) => { c.augs[k] = { id: o.id, g: o.g }; };
  const [a, b] = pa.base ? baseWith(put) : statsWith(t, put);
  const h = sdLines(pa.base ? SD_B : SD_W, a, b, false);
  return h ? `<span class="augpv">${h}</span>` : '';
}
// 파츠 고르기 창: 무기 창이나 기지 창에서 파츠 칸을 눌렀을 때
function wpickHtml(k) {
  const S = C.S, holder = bmodal ? S.base : S.slots[wmodal], cur = holder.parts[k];
  const name = bmodal ? `<b class="bcol">기지 +${holder.lv}</b>` : `<b style="color:${C.WEAPONS[holder.type].color}">${C.WEAPONS[holder.type].name} ${lvTxt(holder)}</b>`;
  if (cur && wpickNew >= 0 && S.inv[wpickNew]) {   // 이미 파츠가 있는 칸: 새것과 지금 것을 견주어 본다
    return `<div class="modal wm">
      <div class="wm-head"><div><span class="nm">파츠 교체</span><span class="st">${name}의 ${k + 1}번 파츠 칸</span></div></div>
      ${cmpHtml({ lab: '지금 장착한 파츠', x: partItem(cur) }, { lab: '새로 넣을 파츠', x: partItem(S.inv[wpickNew]) })}
      ${bmodal ? '' : statDeltaHtml(holder, k, S.inv[wpickNew])}
      <p class="cur">빠진 파츠는 인벤토리로 돌아갑니다.</p>
      <div class="d-acts two"><button type="button" class="btn primary" data-act="wputOk">교체</button><button type="button" class="btn" data-act="wputBack">뒤로</button></div></div>`;
  }
  const pr = cur && C.promoteInfo({ k: bmodal ? 'base' : wmodal, p: k });
  const rows = S.inv.map((it, i) => it && it.kind === 'p' && isBasePart(it) === bmodal && (bmodal || C.partOn(it.id, holder.type)) ? partRow(it, `data-wput="${i}"`, false, !bmodal && partFit(it, holder)) : '').join('');
  return `<div class="modal wm wpk">
    <div class="wm-head">
      <div><span class="nm">파츠 고르기</span><span class="st">${name}의 ${k + 1}번 파츠 칸</span></div>
      <button type="button" class="x" data-act="wpickBack">뒤로</button>
    </div>
    ${cur ? `<div class="wm-sec">지금 장착한 파츠</div>
      <div class="curpart g${cur.g}">${picHtml(cur)}<span class="tx">${partLine(cur, 'block')}</span><span class="cpb">${pr && pr.have ? '<button type="button" class="btn sm" data-act="promPart">승급</button>' : ''}<button type="button" class="btn sm" data-act="wdetach">해제</button></span></div>` : ''}
    ${msg ? `<p class="warn">${msg}</p>` : ''}
    <div class="wm-sec">인벤토리의 ${bmodal ? '기지 ' : ''}파츠 (누르면 ${cur ? '비교 후 교체' : '장착'})</div>
    <div class="plist">${rows || `<p>인벤토리에 ${bmodal ? '기지 ' : '무기 '}파츠가 없습니다.</p>`}</div></div>`;
}
// 파츠 교체 창: 인벤토리의 파츠를 가득 찬 무기나 기지에 넣을 때. 위에서 견주고 아래에서 바뀔 파츠를 고른다
function swapHtml() {
  const S = C.S, it = S.inv[partSwap.i], isBase = partSwap.k === 'base';
  const holder = isBase ? S.base : S.slots[partSwap.k];
  const name = isBase ? `<b class="bcol">기지 +${holder.lv}</b>` : `<b style="color:${C.WEAPONS[holder.type].color}">${C.WEAPONS[holder.type].name} ${lvTxt(holder)}</b>`;
  const cur = partSwap.sel >= 0 ? holder.parts[partSwap.sel] : null;
  return `<div class="modal wm">
    <div class="wm-head"><div><span class="nm">파츠 교체</span><span class="st">${name}의 파츠 칸이 가득 찼습니다</span></div></div>
    ${cmpHtml({ lab: '교체될 파츠', x: cur ? partItem(cur) : { txt: '아래에서 고르세요' } }, { lab: '새로 넣을 파츠', x: partItem(it) })}
    ${cur && !isBase ? statDeltaHtml(holder, partSwap.sel, it) : ''}
    <div class="wm-sec">교체될 파츠를 고르세요 (빠진 파츠는 인벤토리로)</div>
    <div class="plist">${holder.parts.map((p, k) => p ? partRow(p, `data-prep="${k}"`, k === partSwap.sel) : '').join('')}</div>
    <div class="d-acts two"><button type="button" class="btn primary${cur ? '' : ' off'}" data-act="pswapOk"${cur ? '' : ' disabled'}>교체</button><button type="button" class="btn" data-act="pswapCancel">취소</button></div></div>`;
}

/* ---------- 겹침 창 ---------- */
function recHtml(r) {   // 웨이브가 주(크게), 플레이 시간·처치·보스 처치는 작게
  return `<div class="rec"><div class="rmain"><small>웨이브</small><b>${r.wave}</b></div><div class="rsub"><div><small>플레이 시간</small><b>${fmtTime(r.t)}</b></div><div><small>처치</small><b>${r.kills}</b></div></div></div>`;
}
/* ---------- 천칭의 거래 ---------- */
function pactLines(id) { const d = C.PACTS[id]; return `<span class="up">▲ ${fxHtml(d.up, 'line', null, false)}</span><span class="dn">▼ ${fxHtml(d.dn, 'line', null, false)}</span>`; }   // 득·실 줄이 색을 정하므로 칩 색은 쓰지 않음 (T46)
// 천칭 그림: 저울대와 접시. 저울대는 기둥 꼭대기(가운데)를 축으로 돌고, 접시는 저울대 끝에서 항상 곧게 늘어진다.
// 왼쪽 카드를 고르면 -EMB_TILT도, 오른쪽 카드를 고르면 +EMB_TILT도. 아무것도 고르지 않으면 수평
const EMB_TILT = 8;
let embA = 0;   // 직전에 그린 기울기: 다시 그릴 때 이 값에서 새 값으로 부드럽게 넘어간다
function scaleEmblem(n, sel) {
  const gold = '#c9a55c', cx = 181, xs = n === 1 ? [181] : [88, 274];
  const a = n === 2 && sel >= 0 ? (sel === 0 ? -EMB_TILT : EMB_TILT) : 0, from = embA; embA = a;
  const rot = (deg) => `transform:rotate(${deg}deg)`;
  const pan = (x) => `<g class="pan" transform="translate(${x} 20)"><g data-to="${rot(-a)}" style="${rot(-from)}"><path d="M0 0L-28 52M0 0L28 52" /><path d="M-36 52Q0 62 36 52" stroke-width="1.6"/></g></g>`;
  const beam = n === 2 ? `<path d="M${xs[0]} 20H${xs[1]}"/><circle cx="${xs[0]}" cy="20" r="2.6" fill="${gold}"/><circle cx="${xs[1]}" cy="20" r="2.6" fill="${gold}"/>` : '';
  return `<svg class="pv-emb" viewBox="0 0 362 92" width="100%" height="86" fill="none" stroke="${gold}" stroke-width="1.2" stroke-linecap="round" aria-hidden="true">
    <path d="M${cx} 20V8M${cx - 8} 8h16" /><circle cx="${cx}" cy="5" r="3.2" fill="${gold}" stroke="none"/>
    <g class="beam" data-to="${rot(a)}" style="transform-origin:${cx}px 20px;${rot(from)}">${beam}${xs.map(pan).join('')}${n === 1 ? `<path d="M${cx - 16} 20h32"/>` : ''}</g></svg>`;
}
function pvRows(id, now) {
  const d = C.PACTS[id], n = now ? pactNow(id) : '';
  const up = fxHtml(d.up, 'line', null, false) + (id === 'loan' && !now ? ` (◆ ${fmtInt(C.loanGold())})` : '');   // 대출: 받을 양을 카드에
  return `<span class="pc-row gain"><small>얻는 것</small><span>${up}</span></span><span class="pc-row cost"><small>치르는 것</small><span>${fxHtml(d.dn, 'line', null, false)}</span></span>${n ? `<span class="pc-row now"><small>지금</small><span>${n}</span></span>` : ''}`;
}
// 맺은 거래 보기에서 상태를 알아야 하는 거래만 한 줄 (장기전 쌓인 값, 불굴 쌓인 성공률, 외길 대상)
function pactNow(id) {
  const S = C.S;
  if (id === 'long') { const m = C.longMul(); return `모든 무기 피해 ${m >= 1 ? '+' : '-'}${Math.round(Math.abs(m - 1) * 100)}% (막은 웨이브 ${S.longK || 0})`; }
  if (id === 'grit') return `다음 강화 성공률 +${Math.round((S.grit || 0) * C.PACT.gritSucc * 100)}%p`;
  if (id === 'loan' && S.loanG) return `받은 재화 ◆ ${fmtInt(S.loanG)}`;
  if (id === 'interest' && S.intr) return `지난 이자 ◆ ${fmtInt(S.intr.v)} (웨이브 ${S.intr.n})`;
  if (id === 'path') { const w = C.pathW(); return w ? `<span class="pathic sm">${PATH_SVG(12)}</span>${C.WEAPONS[w.type].name} (${S.slots.indexOf(w) + 1}번 칸)` : ''; }
  return '';
}
function pactCard(id, i, selected, dim) {
  const d = C.PACTS[id];
  return `<button type="button" class="pc${selected ? ' sel' : ''}${dim ? ' dim' : ''}" data-pact="${i}" style="--i:${i}" aria-pressed="${selected}"><span class="pc-nm">${d.name}</span>${d.instant ? '<span class="pc-tag">즉시 적용</span>' : ''}<i class="pc-hr"></i>${pvRows(id)}</button>`;
}
function pactHtml() {
  const pp = C.S.pendingPact, intro = pactIntro ? ' intro' : '';
  if (pactSkip) {
    return `<div class="pv${intro} ask"><div class="pv-box"><h2 class="pv-title">거절</h2><p class="pv-sub">이번 거래를 맺지 않고 지나갑니다.</p>
      <div class="pv-acts"><button type="button" class="pv-ok" data-act="pactSkipOk">거절한다</button><button type="button" class="pv-no" data-act="pactBack">돌아간다</button></div></div></div>`;
  }
  const ok = pactSel >= 0;
  return `<div class="pv${intro}"><div class="pv-top">${scaleEmblem(pp.length, pactSel)}</div>
    <h2 class="pv-title">천칭의 거래</h2><p class="pv-sub pv-quote">‘${pactLine}’</p>
    <div class="pv-cards n${pp.length}">${pp.map((id, i) => pactCard(id, i, i === pactSel, ok && i !== pactSel)).join('')}</div>
    <p class="pv-note">한번 맺은 거래는 게임이 끝날 때까지 이어진다</p>
    <div class="pv-acts"><button type="button" class="pv-ok${ok ? '' : ' off'}" data-act="pactOk"${ok ? '' : ' disabled'}>거래를 맺는다</button><button type="button" class="pv-no" data-act="pactSkip">거절한다</button></div></div>`;
}
// 맺은 거래 보기 (책갈피)
function pactViewHtml() {
  const L = C.S.pacts || [];
  const sp = pathSpot();   // 외길 대상 칸을 가리지 않게 창은 무기 칸 위의 자리에
  return `<div class="pv"${sp ? ` style="padding-bottom:${sp.pb}px"` : ''}>${sp ? sp.h : ''}<div class="pv-box wide"><h2 class="pv-title">맺은 거래</h2><p class="pv-sub">게임이 끝날 때까지 이어집니다. (${L.length})</p>
    <div class="pv-list">${L.map(id => `<div class="pl"><span class="pc-nm">${C.PACTS[id].name}</span><i class="pc-hr"></i>${pvRows(id, true)}</div>`).join('')}</div>
    <div class="pv-acts"><button type="button" class="pv-ok" data-act="pactMarkClose">닫기</button></div></div></div>`;
}
// 맺은 거래 보기가 열린 동안 외길 대상 칸만 어두운 막 위로 드러나 금빛으로 숨 쉰다 (칸을 본뜬 그림, 누를 수 없음)
function pathSpot() {   // { pb: 창 아래 여백, h: 칸 그림 } 또는 null
  const S = C.S, w = C.hasPact('path') ? C.pathW() : null, k = w ? S.slots.indexOf(w) : -1, cell = k >= 0 ? elW.querySelector(`[data-slot="${k}"]`) : null;
  if (!cell) return null;
  const A = $('#app').getBoundingClientRect(), r = cell.getBoundingClientRect();
  const inner = cell.innerHTML.replace(/<span class="pathic[^"]*"[^>]*>/, '<span class="pathic">');
  return { pb: Math.max(0, Math.round(A.bottom - r.top + 10)), h: `<div class="${cell.className.replace(/\b(sel|tg|fit|dormant)\b/g, '')} pv-spot" style="${cell.getAttribute('style') || ''};left:${(r.left - A.left).toFixed(1)}px;top:${(r.top - A.top).toFixed(1)}px;width:${r.width.toFixed(1)}px;height:${r.height.toFixed(1)}px" aria-hidden="true">${inner}</div>` };
}
function pactToast(r) {
  const d = C.PACTS[r.id];
  let t = `<b>${d.name}</b> 거래 성사`;
  if (r.id === 'relic') {
    const got = r.items.filter((o) => o.got === 'inv'), mt = r.items.filter((o) => o.got === 'melt');
    t = `<b>유물 거래</b>` + (got.length ? ` 전설 파츠 ${got.map((o) => `<b class="g3">${C.PARTS[o.item.id].name}</b>`).join(', ')} 획득.` : '')
      + (mt.length ? ` 인벤토리가 가득 차 ${mt.length}개는 게이지 +${mt.reduce((a, o) => a + o.pts, 0)}로 바꿨습니다.` : '') + ` 다음 ${C.PACT.relicBan}웨이브 동안 생성할 수 없습니다.`;
  } else if (r.id === 'loan') t += ` · 재화 ◆ +${fmtInt(r.gold)}`;
  else if (r.id === 'focus' && r.moved) {
    t += r.moved === 'gone' ? ` · 5번 칸 무기는 사라지고 파츠는 인벤토리로${r.pts ? ` (자리가 없는 파츠는 게이지 +${r.pts})` : ''}`
      : r.moved === 'melt' ? ` · 인벤토리가 가득 차 5번 칸 무기를 분해했습니다 (게이지 +${r.pts})` : ' · 5번 칸 무기를 인벤토리로 옮겼습니다';
  }
  return t;
}
// 받은 거래 목록 (기지 창)
function pactListHtml() {
  const S = C.S; if (!S.pacts || !S.pacts.length) return '';
  return `<div class="wm-sec">거래</div><div class="plist">${S.pacts.map(id => `<div class="pdone"><b>${C.PACTS[id].name}</b>${pactLines(id)}</div>`).join('')}</div>`;
}
function augCard(a, key, i, tag, selected, fit) {   // fit: 이 무기와 잘 맞는 증강 (증강 추천, core AUG_FIT)
  const d = C.AUGS[a.id];
  return `<button type="button" class="aug g${a.g}${selected ? ' sel' : ''}${fit ? ' fit' : ''}" data-${key}="${i}" style="--i:${i}"${fit ? ` aria-label="${d.name} 잘 맞음"` : ''}><span class="chip g${a.g}">${GR[a.g]}</span><span class="nm">${d.name}</span><span class="ds">${fxHtml(C.augDesc(a))}</span>${tag ? `<span class="tag">${tag}</span>` : ''}${fit ? `<span class="fitic">${FIT_SVG(15)}</span>` : ''}</button>`;
}
function augHtml() {
  const S = C.S, pa = S.pendingAug, t = pa.base ? S.base : S.slots[pa.slot];
  const who = pa.base ? `<b class="bcol">기지 +${pa.lv}</b>` : `<b style="color:${C.WEAPONS[t.type].color}">${C.WEAPONS[t.type].name} +${pa.lv}</b>`;
  const full = t.augs.every(Boolean), q = pa.q;   // q: 무기 교체 뒤 다시 고르는 차례 [몇 번째, 모두] (T13f)
  if (augSkip) {
    return `<div class="modal"><h2>건너뛰기</h2><p>${q ? '이번 증강만 받지 않고 건너뜁니다' : '증강을 받지 않고 건너뜁니다'}</p>
      <div class="d-acts two"><button type="button" class="btn danger" data-act="skipOk">건너뛰기</button><button type="button" class="btn" data-act="augBack">뒤로</button></div></div>`;
  }
  if (augSel >= 0 && pa.options[augSel]) {
    const o = pa.options[augSel], same = t.augs.find(a => a && a.id === o.id), needRep = !same && full;
    const left = same ? { lab: '교체될 증강', x: augItem(same) }
      : !full ? { lab: '장착 위치', x: { txt: '빈 칸' } }
      : { lab: '교체될 증강', x: augRep >= 0 && t.augs[augRep] ? augItem(t.augs[augRep]) : { txt: '아래에서 고르세요' } };
    const ok = !needRep || (augRep >= 0 && !!t.augs[augRep]);
    return `<div class="modal"><h2>${needRep ? '증강 교체' : '증강 적용'}</h2>
      <p>${who} ${q ? `단계의 증강 (${q[0]}/${q[1]})` : pa.re ? '단계의 증강' : '달성'}</p>
      ${cmpHtml(left, { lab: '새 증강', x: augItem(o) })}
      ${(() => { const h = augPvHtml(pa, t, o, augRep); return h ? `<div class="sdelta">${h}</div>` : ''; })()}
      ${needRep ? `<div class="wm-sec">교체할 증강을 고르세요</div>${t.augs.map((a, k) => augCard(a, 'rep', k, '', k === augRep)).join('')}` : ''}
      <div class="d-acts two"><button type="button" class="btn primary${ok ? '' : ' off'}" data-act="augOk"${ok ? '' : ' disabled'}>${needRep ? '교체' : '적용'}</button><button type="button" class="btn" data-act="augBack">뒤로</button></div></div>`;
  }
  const cur = t.augs.filter(Boolean).map(a => `<b class="g${a.g}">[${GR[a.g]}] ${C.AUGS[a.id].name}</b>`).join(', ');
  return `<div class="modal${augIntro ? ' intro' : ''}"><h2>${pa.base ? '기지 증강 선택' : q ? `증강 다시 고르기 <span class="aq">${q[0]}/${q[1]}</span>` : '증강 선택'}</h2>
    <p>${q || pa.re ? `${who} 단계의 증강입니다. 하나를 고르세요.` : `${who} 달성. 하나를 고르세요. 고르는 동안 게임은 멈춥니다.`}</p>
    ${pa.options.map((o, i) => {
      const same = t.augs.find(a => a && a.id === o.id);
      const tag = same ? `장착 중인 같은 증강([${GR[same.g]}])을 대체합니다` : full ? '칸이 가득 차서 기존 증강 하나와 교체합니다' : '';
      return augCard(o, 'aug', i, tag, false, !pa.base && !!opts.partTip && C.augFits(o.id, t.type));
    }).join('')}
    <p class="cur">장착 중: ${cur || '없음'}</p>
    ${C.hasPact('sage') ? '<p class="cur">현자의 눈: 건너뛸 수 없습니다.</p>' : '<button type="button" class="btn" data-act="skipAug">건너뛰기</button>'}</div>`;
}
// 게임 오버: 무기별 결과표
function resultsHtml() {
  if (!lastRes) return '';
  const row = (ic, nm, k, d, pct) => `<div class="rrow"><span class="ri">${ic}</span><b class="rn">${nm}</b><span>${k}</span><span>${d}</span><span>${pct}</span></div>`;
  const rows = lastRes.ws.map(w => row(icon(w.type, 18), `<span style="color:${C.WEAPONS[w.type].color}">${C.WEAPONS[w.type].name}</span> ${lvTxt(w)}`,
    fmtInt(w.kills), fmt(w.dealt), (lastRes.total > 0 ? Math.round(w.dealt / lastRes.total * 100) : 0) + '%')).join('');
  const b = lastRes.base;
  return `<div class="wm-sec">무기별 결과</div><div class="res">
    <div class="rrow rh"><span class="ri"></span><span class="rn">무기</span><span>처치</span><span>누적 피해</span><span>전체 중</span></div>
    ${rows || '<p>장착한 무기가 없었습니다.</p>'}
    <div class="rrow rb"><span class="ri">${BASEICON(16)}</span><b class="rn bcol">기지</b><span>${fmtInt(b.kills)}</span><span>${fmt(b.dealt)}</span><span></span></div></div>`;
}
/* ---------- 테스트 모드 ---------- */
// 테스트 게임인지는 상태(C.S.cheat)로만 판단한다. 일반 게임에는 cheat 가 없다.
const isTest = () => !!(C.S && C.S.cheat);
const TEST_LABEL = { gold: '재화 무한', shards: '조각 무한', succ: '강화 100% 성공', god: '기지 무적', melt: '용해로 무한' };
const TCHECK = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>';
function loadTest() {
  try { const o = JSON.parse(localStorage.getItem(TEST_KEY) || 'null'); if (o && typeof o === 'object') return o; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return {};
}
function saveTest() { if (isTest()) { try { localStorage.setItem(TEST_KEY, JSON.stringify(C.S.cheat)); } catch (e) { /* 무시 */ } } }
function syncTest() {              // 상단의 테스트 버튼은 테스트 게임에서만 보인다
  const t = isTest(), b = $('#testBtn');
  if (b && b.hidden === t) { b.hidden = !t; $('#app').classList.toggle('test', t); }
}
// 증강 뽑기의 대상: 고른 무기 칸, 없으면 첫 장착 무기 (-1 = 없음)
function testSlot() { const S = C.S; return sel && sel.from === 'slot' && S.slots[sel.k] ? sel.k : S.slots.findIndex(Boolean); }
function testHtml() {
  const S = C.S, ch = S.cheat, full = C.freeSlot() < 0, k = testSlot(), any = k >= 0, evo = S.slots.some(w => w && w.evo);
  const off = (x) => x ? ' off' : '';
  const chk = C.test.KEYS.map(key => `<button type="button" class="tchk${ch[key] ? ' on' : ''}" data-tc="${key}" aria-pressed="${!!ch[key]}"><i class="tbox">${ch[key] ? TCHECK : ''}</i><span>${TEST_LABEL[key]}</span></button>`).join('');
  const ws = C.WEAPON_IDS.map(id => `<button type="button" class="twb${off(S.pipe ? !any : full)}" data-tw="${id}">${icon(id, 22)}<small>${C.WEAPONS[id].name}</small></button>`).join('');
  const wn = any ? `<small style="color:${C.WEAPONS[S.slots[k].type].color}">${C.WEAPONS[S.slots[k].type].name}</small>` : '';
  return `<div class="modal testm">
    <div class="wm-head"><h2>테스트</h2><span class="tmsg">${testMsg}</span><button type="button" class="x" data-act="testExit">끝내기</button></div>
    <div class="tgrid">${chk}</div>
    <div class="wm-sec">${S.pipe ? '무기 바꾸기 (고른 칸, 0강)' : '무기 받기'}</div>
    <div class="twp">${ws}</div>
    <div class="wm-sec">장착한 무기 · 기지</div>
    <div class="tgrid">
      <button type="button" class="btn${off(!any)}" data-act="testMax">모두 100강</button>
      <button type="button" class="btn${off(!any)}" data-act="testEvo">모두 진화</button>
      <button type="button" class="btn${off(!evo)}" data-act="testSkReset">스킬 초기화</button>
      <button type="button" class="btn${off(!any)}" data-act="testAug">증강 뽑기 ${wn}</button>
      <button type="button" class="btn" data-act="testBMax">기지 100강</button>
      <button type="button" class="btn" data-act="testBAug">기지 증강 뽑기</button>
    </div>
    <div class="wm-sec">전장 <b class="tnow">${fmtTime(S.t)}${C.CFG.waves ? ' · 웨이브 ' + S.wn : ''}</b></div>
    <div class="tgrid">
      <button type="button" class="btn" data-act="testT1">${S.prep ? '웨이브 +' + Math.round(60 / C.PREP.span) : '시간 +1분'}</button>
      <button type="button" class="btn" data-act="testT5">${S.prep ? '웨이브 +' + Math.round(300 / C.PREP.span) : '시간 +5분'}</button>
      <button type="button" class="btn${off(!!S.pendingBoss)}${testBossPick ? ' on' : ''}" data-act="testBoss" aria-expanded="${testBossPick}">보스 부르기</button>
      <button type="button" class="btn" data-act="testClear">적 지우기</button>
      <button type="button" class="btn${off(!S.prep || S.prep.phase === 'rest')}" data-act="testEnd">웨이브 끝내기</button>
      <button type="button" class="btn${off(!C.CFG.waves)}" data-act="testWave">다음 웨이브</button>
      <button type="button" class="btn${off(!!S.pendingBoss)}" data-act="testGold">황금체 부르기</button>
      <button type="button" class="btn${off(full)}" data-act="testTicket">티켓 받기</button>
      <button type="button" class="btn${off(full)}" data-act="testSp">특별 파츠</button>
      <button type="button" class="btn${off(full)}" data-act="testItems">아이템</button>
      <button type="button" class="btn${off(!!S.crate)}" data-act="testCrate">보급 상자</button>
      ${S.prep ? `<button type="button" class="btn${off(S.prep.phase !== 'rest')}" data-act="testChal">도전 제안</button>` : ''}
    </div>
    ${testBossPick && !S.pendingBoss ? `<div class="twp tbp">${C.BOSS_IDS.concat(['scale']).map(t => `<button type="button" class="twb" data-tb="${t}">${bossSvg(t)}<small>${C.ENEMIES[t].name}</small></button>`).join('')}</div>` : ''}
    <div class="d-acts two"><button type="button" class="btn tune-open" data-act="tuneOpen">수치 조절${tuneN() ? ` <small>${tuneN()}</small>` : ''}</button><button type="button" class="btn primary" data-act="testClose">닫기</button></div></div>`;
}
function testClose() { testView = false; testMsg = ''; testBossPick = false; testTune = false; tuneArm = false; tuneOut = ''; if (mode === 'pause') { mode = 'play'; last = 0; } }
// 테스트 창의 바로 실행 버튼 (Core.test 가 실제 일을 한다)
function testRun(name, arg) {
  const S = C.S, T = C.test;
  if (!testView || !isTest() || mode !== 'pause') return;
  let m = '', ok = true;
  switch (name) {
    case 'give': {
      const i = T.give(arg, testSlot()); if (i < 0) return;
      if (S.pipe) { m = `${i + 1}번 칸 ${C.WEAPONS[arg].name}`; break; }   // 연결 모드: 고른 칸의 무기를 바꾼다
      m = C.WEAPONS[arg].name + ' 받음';
      newCell = i; setTimeout(() => { if (newCell === i) newCell = -1; }, 500);
      break;
    }
    case 'testMax': ok = T.maxAll() > 0; m = '모두 100강'; break;
    case 'testEvo': ok = T.evolveAll() > 0; m = '모두 진화'; break;
    case 'testBMax': ok = T.baseMax(); m = '기지 100강'; break;
    case 'testSkReset': ok = T.resetSkills() > 0; m = '스킬 초기화'; break;
    case 'testT1': case 'testT5': ok = T.addTime(name === 'testT1' ? 60 : 300); m = S.prep ? '웨이브 ' + S.wn : '시간 ' + fmtTime(S.t); break;   // 연결 모드는 웨이브 번호를 올린다
    case 'testBoss': if (S.pendingBoss) return; testBossPick = !testBossPick; Snd.play('tap'); renderOverlay(); return;   // 보스 고르기 목록을 열고 닫는다
    case 'boss': ok = T.boss(arg); m = (C.ENEMIES[arg] ? C.ENEMIES[arg].name : '보스') + ' 예고'; testBossPick = false; break;
    case 'testClear': T.clear(); m = '적 지움'; break;
    case 'testEnd': ok = T.endWave(); m = '웨이브 끝냄'; break;
    case 'testWave': ok = T.nextWave(); m = '다음 웨이브'; break;
    case 'testGold': ok = T.gold(); m = '황금체 예고'; break;
    case 'testCrate': ok = T.crate(); m = '보급 상자'; break;
    case 'testChal': if (!T.chal()) return; testClose(); renderAll(); return;   // 바로 묻는다
    case 'testItems': ok = T.items() > 0; m = '아이템 받음'; break;
    case 'testSp': ok = T.spParts() > 0; m = '특별 파츠 받음'; break;
    case 'testTicket': { const i = T.ticket(); if (i < 0) return; m = '티켓 받음'; newCell = i; setTimeout(() => { if (newCell === i) newCell = -1; }, 500); break; }
    case 'testBAug': {                       // 기지 증강: 무기 증강과 같은 흐름
      if (!T.baseAug()) return;
      testClose(); augSel = -1; augRep = -1; augSkip = false; renderAll(); return;
    }
    case 'testAug': {                        // 선택지 창은 기존 증강 흐름 그대로: 테스트 창을 닫고 띄운다
      const k = testSlot();
      if (k < 0 || !T.aug(k)) return;
      testClose(); augSel = -1; augRep = -1; augSkip = false; renderAll(); return;
    }
    default: return;
  }
  if (!ok) return;
  testMsg = m; Snd.play('pick');
  S.invDirty = false; S.slotDirty = false;   // 바로 아래에서 모두 다시 그린다
  renderAll();
}
/* ---------- 테스트 수치 조절 (T17d) ---------- */
// 표는 core 의 C.test.TUNE. 바꾼 값은 TUNE_KEY 에 남아 다음 테스트 게임에도 넣는다(일반 게임은 늘 기본값). 내보내기는 바꾼 값만 글로 복사한다
function loadTune() {
  try { const o = JSON.parse(localStorage.getItem(TUNE_KEY) || 'null'); if (o && typeof o === 'object') return o; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return {};
}
const tuneChanged = () => C.test.TUNE.filter(t => t.get() !== t.def);
const tuneN = () => tuneChanged().length;
function saveTune() { const m = {}; for (const t of tuneChanged()) m[t.id] = t.get(); try { localStorage.setItem(TUNE_KEY, JSON.stringify(m)); } catch (e) { /* 무시 */ } }
function tuneFmt(t, v) {
  if (t.u === '%') return Math.round(v * 100) + '%';
  return String(+v.toFixed(4)) + t.u;
}
function tuneRow(t) {
  const v = t.get(), ch = v !== t.def;
  return `<div class="trow${ch ? ' ch' : ''}" data-tid="${t.id}"><span class="tn">${t.name}${ch ? `<small>기본 ${tuneFmt(t, t.def)}</small>` : ''}</span>`
    + `<button type="button" class="tpm${v <= t.min ? ' off' : ''}" data-tv="${t.id}|-1" aria-label="${t.name} 줄이기">−</button><b class="tval">${tuneFmt(t, v)}</b>`
    + `<button type="button" class="tpm${v >= t.max ? ' off' : ''}" data-tv="${t.id}|1" aria-label="${t.name} 늘리기">+</button></div>`;
}
function tuneBtns() {
  const n = tuneN();
  return `<button type="button" class="btn${n ? '' : ' off'}${tuneArm ? ' danger' : ''}" data-act="tuneReset">${tuneArm ? '한 번 더: 되돌리기' : '모두 기본값으로'}</button>
      <button type="button" class="btn${n ? '' : ' off'}" data-act="tuneExport">내보내기${n ? ' ' + n : ''}</button>`;
}
function tuneHtml() {
  let body = '', g = '';
  for (const t of C.test.TUNE) { if (t.g !== g) { g = t.g; body += `<div class="wm-sec">${g}</div>`; } body += tuneRow(t); }
  return `<div class="modal testm tunem">
    <div class="hhd"><button type="button" class="hbk" data-act="tuneBack"><svg viewBox="0 0 24 24" width="15" height="15" ${SVG_ATTR}><path d="M15 5l-7 7 7 7"/></svg>테스트</button><h2>수치 조절</h2><span class="tmsg">${testMsg}</span></div>
    <div class="hscroll tlist">${body}</div>
    ${tuneOut ? `<textarea class="tout" readonly rows="4">${tuneOut}</textarea>` : ''}
    <div class="tgrid tbtns">${tuneBtns()}</div></div>`;
}
// 한 줄과 아래 버튼만 다시 그린다 (목록 스크롤이 튀지 않게)
function tuneStep(id, dir) {
  const t = C.test.TUNE.find(x => x.id === id); if (!t || !testView || !testTune || !isTest()) return;
  const v = C.test.tune(id, t.get() + dir * t.step); if (v == null) return;
  saveTune(); tuneArm = false; testMsg = ''; Snd.play('tap');
  const row = elO.querySelector(`.trow[data-tid="${id}"]`), sc = elO.querySelector('.tlist'), top = sc ? sc.scrollTop : 0;
  if (!row) { renderOverlay(); return; }
  row.outerHTML = tuneRow(t);
  const bt = elO.querySelector('.tbtns'); if (bt) bt.innerHTML = tuneBtns();
  const m = elO.querySelector('.tunem .tmsg'); if (m) m.textContent = '';
  if (sc) sc.scrollTop = top;
}
function tuneExport() {
  const ch = tuneChanged(); if (!ch.length) return;
  const txt = ['도형 디펜스 테스트 수치 (바꾼 것만)'].concat(ch.map(t => `${t.g} · ${t.name}: ${tuneFmt(t, t.def)} → ${tuneFmt(t, t.get())} (${t.id} = ${+t.get().toFixed(4)})`)).join('\n');
  const done = (ok) => { tuneOut = ok ? '' : txt; testMsg = ok ? '복사했습니다' : '아래 글을 복사하세요'; if (testView && testTune) renderOverlay(); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(() => done(true), () => done(false)); return; } } catch (e) { /* 아래로 */ }
  done(false);
}
// 소리, 도움말, 설정, 테마를 고르는 아이콘 한 줄 (시작 화면과 일시정지 화면)
const SPK = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none"/>';
const SND_ON = `<svg viewBox="0 0 24 24" width="22" height="22" ${SVG_ATTR}>${SPK}<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>`;
const SND_OFF = `<svg viewBox="0 0 24 24" width="22" height="22" ${SVG_ATTR}>${SPK}<path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg>`;
const GEAR = (() => {   // 톱니바퀴: 이 8개
  const p = [], f = (r, a) => (12 + Math.cos(a) * r).toFixed(2) + ' ' + (12 + Math.sin(a) * r).toFixed(2);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, w = 0.2, v = 0.34; p.push(f(6.6, a - v), f(9.4, a - w), f(9.4, a + w), f(6.6, a + v)); }
  return `<svg viewBox="0 0 24 24" width="22" height="22" ${SVG_ATTR}><path d="M${p.join('L')}Z"/><circle cx="12" cy="12" r="2.6"/></svg>`;
})();
function optsHtml() {   // 설정 창: 켬/끔 줄 목록
  const rows = OPTS.map(r => { const on = !!opts[r.k]; return `<button type="button" class="orow${on ? ' on' : ''}" data-opt="${r.k}" role="switch" aria-checked="${on}"><span>${r.name}</span><small>${on ? '켬' : '끔'}</small><i class="osw"></i></button>`; }).join('');
  return `<div class="modal optm"><h2>설정</h2><div class="olist">${rows}</div>
    <button type="button" class="btn primary" data-act="optsBack">뒤로</button></div>`;
}
function iconRow() {
  const tiles = THEMES.map(t => `<button type="button" class="tile${t === theme ? ' on' : ''}" data-theme="${t.id}" aria-label="테마 ${t.name}" aria-pressed="${t === theme}"><span class="mini" style="background:${t.v.bg}"><i class="mi-a" style="background:${t.v.accent}"></i><i class="mi-p" style="background:${t.v.panel};border-color:${t.v.line}"></i></span><small>${t.name}</small></button>`).join('');
  return `<div class="irow"><button type="button" class="ib${Snd.muted ? ' off' : ''}" data-act="mute" aria-label="${Snd.muted ? '소리 켜기' : '소리 끄기'}">${Snd.muted ? SND_OFF : SND_ON}</button>
    <button type="button" class="ib" data-act="help" aria-label="도움말"><b>?</b></button>
    <button type="button" class="ib" data-act="opts" aria-label="설정">${GEAR}</button></div>
    <div class="pal" role="group" aria-label="테마">${tiles}</div>`;
}
/* ---------- 도움말 (그림 위주) ---------- */
// 무기마다 6~10자 역할 한 줄
const ROLE_LINE = { blaster: '정면 단일 연사', shotgun: '근거리 3레인 산탄', laser: '일직선 관통', pulse: '주변 범위 타격', mortar: '폭발탄 범위 공격', tesla: '적 사이 연쇄 번개', rail: '최강 적 저격', acid: '웅덩이 지속 약화' };
const HARR = `<svg class="harr" viewBox="0 0 24 24" width="18" height="18" ${SVG_ATTR}><path d="M4 12h15M14 7l5 5-5 5"/></svg>`;
const HSWAP = `<svg class="harr" viewBox="0 0 24 24" width="20" height="20" ${SVG_ATTR}><path d="M3 9h17M16 5l4 4-4 4M21 16H4M8 12l-4 4 4 4"/></svg>`;
const hbox = (inner, cls) => `<span class="hbox${cls ? ' ' + cls : ''}">${inner}</span>`;
const hnode = (vis, cap) => `<span class="hn"><span class="hv">${vis}</span><span class="hcap">${cap}</span></span>`;
function ngonPts(r, n, rot) { const a = []; for (let i = 0; i < n; i++) a.push((Math.cos(rot + i * 2 * Math.PI / n) * r).toFixed(1) + ',' + (Math.sin(rot + i * 2 * Math.PI / n) * r).toFixed(1)); return a.join(' '); }
// 상태 이상 표식: 게임 안에서 적 위에 그려지는 모양 그대로
function statusSvg(kind, L) {
  const col = ECOL.basic, x = 24, y = 38, r = 11;
  const snow = (cy) => `<g stroke="${L ? '#1c9cc9' : '#9fe8ff'}" stroke-width="2" stroke-linecap="round">${[0, 1, 2].map(i => { const a = i * Math.PI / 3; return `<line x1="${(x - Math.cos(a) * 7).toFixed(1)}" y1="${(cy - Math.sin(a) * 7).toFixed(1)}" x2="${(x + Math.cos(a) * 7).toFixed(1)}" y2="${(cy + Math.sin(a) * 7).toFixed(1)}"/>`; }).join('')}</g>`;
  let body = '', ek = col, fill = col, fo = 0.2;
  if (kind === 'slow') { ek = L ? '#2aa6d6' : '#8fe3ff'; }
  if (kind === 'stun') ek = L ? '#d9a400' : '#fff3a0';
  if (kind === 'ice') { fill = '#aaebff'; fo = 0.5; ek = L ? '#5fb8d8' : '#d6f6ff'; }
  const sq = `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" fill="${fill}" fill-opacity="${fo}" stroke="${ek}" stroke-width="2.5"/>`;
  if (kind === 'ice') { const q = r * 1.25; body += `<rect x="${x - q}" y="${y - q}" width="${q * 2}" height="${q * 2}" fill="rgba(170,235,255,.38)" stroke="${L ? '#5fb8d8' : '#e6fbff'}" stroke-width="2"/><path d="M${x - q} ${y - q * 0.3}L${x - q * 0.3} ${y - q}M${x + q * 0.2} ${y + q}L${x + q} ${y + q * 0.2}" stroke="${L ? '#5fb8d8' : '#e6fbff'}" stroke-width="2" fill="none"/>`; }
  body += sq;
  if (kind === 'slow') body += `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" fill="rgba(110,200,255,.42)"/>`;
  if (kind === 'burn') body += `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" fill="none" stroke="rgba(255,150,50,.95)" stroke-width="2.5" stroke-dasharray="5 4"/>`;
  if (kind === 'cor') { const ac = L ? LIGHT_WC.acid : C.WEAPONS.acid.color; body += `<path d="M${x - r} ${y + 1}q${r * 0.5} -2.5 ${r} 0t${r} 0V${y + r}H${x - r}z" fill="${ac}" fill-opacity=".55"/><path d="M${x - 4.5} ${y + r}h3l-.6 5a1.4 1.4 0 0 1 -1.8 0zM${x + 4} ${y + r}h2.6l-.5 3.4a1.2 1.2 0 0 1 -1.6 0z" fill="${ac}"/><circle cx="${x + 5.3}" cy="${y + r + 7}" r="1.1" fill="${ac}"/>`; }
  const my = 11;
  if (kind === 'burn') body += `<path d="M${x} ${my - 9}Q${x + 8} ${my - 1} ${x + 5} ${my + 5}Q${x} ${my + 9} ${x - 5} ${my + 5}Q${x - 8} ${my - 1} ${x} ${my - 9}" fill="#ff8a2a"/><circle cx="${x}" cy="${my + 2}" r="3" fill="#ffe08a"/>`;
  else if (kind === 'slow' || kind === 'ice') body += snow(my);
  else if (kind === 'stun') body += [0, 1, 2].map(i => { const a = 0.6 + i * 2.094; return `<circle cx="${(x + Math.cos(a) * 7).toFixed(1)}" cy="${(my + Math.sin(a) * 3.5).toFixed(1)}" r="2.6" fill="${L ? '#d9a400' : '#ffe66b'}"/>`; }).join('');
  else if (kind === 'vuln') body += `<g stroke="#c070ff" stroke-width="2" fill="none"><circle cx="${x}" cy="${my}" r="5.5"/><path d="M${x - 9} ${my}h6M${x + 3} ${my}h6M${x} ${my - 9}v6M${x} ${my + 3}v6"/></g><circle cx="${x}" cy="${my}" r="1.6" fill="#c070ff"/>`;
  return `<svg viewBox="0 0 48 56" width="44" height="52" aria-hidden="true">${body}</svg>`;
}
// 보스 모양: 게임 안의 그림 그대로
function bossSvg(t) {
  const col = ECOL[t], r = 22, a = `fill="${col}" fill-opacity=".28" stroke="${col}" stroke-width="3" stroke-linejoin="round"`, b = `fill="none" stroke="${col}" stroke-width="2"`;
  let g = '';
  switch (t) {
    case 'giant': {   // 투구 (게임 안 helmPath·drawHelmMark 와 같은 모양)
      const q = r * 1.02, f = (v) => (v * q).toFixed(1), cy = -0.1, sy = -0.06, sh = 0.14, vs = `M${f(-0.62)} ${f(sy)}H${f(0.62)}V${f(sy + sh)}H${f(0.08)}V${f(0.62)}H${f(-0.08)}V${f(sy + sh)}H${f(-0.62)}Z`;
      g = `<path d="M${f(0.82)} ${f(cy)}V${f(0.6)}L${f(0.48)} ${f(0.92)}H${f(-0.48)}L${f(-0.82)} ${f(0.6)}V${f(cy)}A${f(0.82)} ${f(0.82)} 0 0 1 ${f(0.82)} ${f(cy)}Z" ${a}/><path d="M0 ${f(-0.9)}V${f(-0.12)}" ${b} stroke-linecap="round"/>` +
        `<path d="${vs}" fill="${theme.v.panel}"/><path d="${vs}" fill="${col}" fill-opacity=".5" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`; break; }
    case 'split': g = splitPieces({ type: 'split', x: 0, y: 0, r: r * 0.95 }, 0.13).map(T => `<polygon points="${T.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" ${a}/>`).join(''); break;
    case 'summon': {   // 오각형 몸과 둘레를 도는 졸개 셋 (게임 안 drawSummonOrbit 와 같은 모양)
      const q = r * 0.86, R = q * 1.28, s = q * 0.24, f = (v) => v.toFixed(1);
      g = `<polygon points="${ngonPts(q, 5, -Math.PI / 2)}" ${a}/><circle r="${f(q * 0.55)}" fill="none" stroke="${col}" stroke-opacity=".28" stroke-width="2"/>` + [0, 1, 2].map(i => { const an = -0.5 + i * 2 * Math.PI / 3, cx = Math.cos(an) * R, cy = Math.sin(an) * R, a0 = an - 0.6;
        return `<path d="M${f(Math.cos(a0) * R)} ${f(Math.sin(a0) * R)}A${f(R)} ${f(R)} 0 0 1 ${f(Math.cos(an - 0.14) * R)} ${f(Math.sin(an - 0.14) * R)}" fill="none" stroke="${col}" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/><path d="M${f(cx)} ${f(cy - s)}L${f(cx + s)} ${f(cy)}L${f(cx)} ${f(cy + s)}L${f(cx - s)} ${f(cy)}Z" fill="${col}" fill-opacity=".75" stroke="${col}" stroke-width="1.6"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(s * 0.3)}" fill="#fff"/>`; }).join(''); break; }
    case 'jammer': {   // 문과 사슬 두 줄 (게임 안 drawDoorMark 와 같은 모양, 아이콘은 사슬을 조금 굵게)
      const q = r * 0.95, sc = q / 24, st = q * 2 / sc / 4, P = theme.v.panel, f = (v) => v.toFixed(1);
      const ch = (d) => `<g transform="translate(0 ${f(d * q * DOOR.ch)}) rotate(${(DOOR.rot * 180 / Math.PI).toFixed(1)}) scale(${sc.toFixed(3)})" stroke-linecap="round">` + [0, 1, 2, 3].map(i => `<rect x="${f(-q / sc + (i + 0.5) * st - 5.5)}" y="-3.8" width="11" height="7.6" rx="3.8" fill="${P}" stroke="${P}" stroke-width="4.5"/><rect x="${f(-q / sc + (i + 0.5) * st - 5.5)}" y="-3.8" width="11" height="7.6" rx="3.8" fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="2.3"/>`).join('') + [1, 2, 3].map(i => { const b = (st - 11 + 5.8) / 2, x0 = -q / sc + i * st; return `<path d="M${f(x0 - b)} 0H${f(x0 + b)}" stroke="${P}" stroke-width="4.9"/><path d="M${f(x0 - b)} 0H${f(x0 + b)}" stroke="${col}" stroke-width="2.8"/>`; }).join('') + '</g>';
      g = `<rect x="${f(-q * DOOR.hw)}" y="${f(-q * DOOR.hh)}" width="${f(q * DOOR.hw * 2)}" height="${f(q * DOOR.hh * 2)}" rx="${f(q * 0.1)}" ${a}/><path d="M0 ${f(-q * DOOR.hh)}V${f(q * DOOR.hh)}" ${b}/>` + ch(-1) + ch(1); break; }
    case 'shield': {   // 십자와 징이 있는 문장 방패 (게임 안 heaterPath·drawShieldMark 와 같은 모양)
      const q = r * 0.95, g2 = svgRec(), f = (v) => (v * q).toFixed(1); heaterPath(g2, q);
      g = `<path d="${g2.d}" ${a}/><path d="M0 ${f(-0.86)}V${q.toFixed(1)}M${f(-0.86)} ${f(SH_CY)}H${f(0.86)}" fill="none" stroke="${col}" stroke-opacity=".7" stroke-width="2"/><circle cy="${f(SH_CY)}" r="${f(SH_BR * 1.1)}" fill="${theme.v.panel}" stroke="${col}" stroke-width="2.5"/><circle cy="${f(SH_CY)}" r="${f(SH_BR * 1.1)}" fill="${col}" fill-opacity=".45"/>`; break; }
    case 'jumble': { const f = (p) => p[0].toFixed(1) + ',' + p[1].toFixed(1), a0 = -0.35 - Math.PI / 2 + FOLD;
      g = `<polygon points="${shPts(JUMBLE_SH, r, -0.35).map(f).join(' ')}" ${a}/><path d="${[0, 1, 2, 3].map(k => { const q = a0 + k * Math.PI / 2; return `M${f([Math.cos(q) * r * 0.17, Math.sin(q) * r * 0.17])}L${f([Math.cos(q) * r * 0.82, Math.sin(q) * r * 0.82])}`; }).join('')}" ${b} stroke-linecap="round"/><circle r="${(r * 0.15).toFixed(1)}" fill="${theme.v.panel}" stroke="${col}" stroke-width="2"/><circle r="${(r * 0.05).toFixed(1)}" fill="${col}"/>`; break; }
    case 'corrode': {   // 얼룩 덩이, 옅은 자국 둘, 늘어진 방울과 떨어지는 방울 (게임 안 drawCorrMark 와 같은 모양)
      const sm = (P) => { const n = P.length, m = (i) => [(P[i % n][0] + P[(i + 1) % n][0]) / 2, (P[i % n][1] + P[(i + 1) % n][1]) / 2], h = (p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1); let d = 'M' + h(m(n - 1)); for (let j = 0; j < n; j++) d += 'Q' + h(P[j]) + ' ' + h(m(j)); return d + 'Z'; };
      const q = r * 0.95, y0 = q * 0.8, f = (v) => v.toFixed(1), dr = (px, L, z) => `<path d="M${f(px - z * 0.8)} ${f(y0 - 2)}Q${f(px - z)} ${f(y0 + L * 0.6)} ${f(px)} ${f(y0 + L + z)}Q${f(px + z)} ${f(y0 + L * 0.6)} ${f(px + z * 0.8)} ${f(y0 - 2)}Z" fill="${col}" fill-opacity=".6"/>`;
      g = `<path d="${sm(corrPts(0, 0, q, 0))}" ${a}/>` + CORR_SPOT.map(([sx, sy, sr], k) => `<path d="${sm(corrPts(sx * q, sy * q, sr * q, k * 2))}" fill="${theme.v.panel}" fill-opacity=".45"/>`).join('') +
        dr(-0.42 * q, q * 0.2, q * 0.08) + dr(0.4 * q, q * 0.08, q * 0.06) + `<circle cx="${f(0.06 * q)}" cy="${f(y0 + q * 0.38)}" r="${f(q * 0.09)}" fill="${col}" fill-opacity=".75"/>`; break; }
    case 'charge': {   // 황소 머리 (게임 안 bullPath·drawBullMark 와 같은 모양)
      const q = r * 1.05, g2 = svgRec(), P = (x, y) => bullP(q, x, y).map(v => v.toFixed(1)).join(' '); bullPath(g2, q);
      g = `<path d="${g2.d}" ${a}/>` + [-1, 1].map(k => `<path d="M${BULL_EYE.map(p => P(k * p[0], p[1])).join('L')}Z" fill="${col}"/><path d="M${P(k * BULL_NOSE[0][0], BULL_NOSE[0][1])}L${P(k * BULL_NOSE[1][0], BULL_NOSE[1][1])}" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>`).join(''); break; }
    case 'stone': g = `<polygon points="${MOAI.map(p => (p[0] * r).toFixed(1) + ',' + (p[1] * r).toFixed(1)).join(' ')}" ${a}/><path transform="scale(${r})" d="${MOAI_D}" fill="none" stroke="${col}" stroke-width="${(2 / r).toFixed(3)}" stroke-linejoin="round"/>`; break;
    case 'ghost': { const hw = r * 0.82, tp = -r * 0.12, bt = r * 0.78, f = (v) => v.toFixed(1); let d = `M${f(-hw)} ${f(bt)}V${f(tp)}A${f(hw)} ${f(hw)} 0 0 1 ${f(hw)} ${f(tp)}V${f(bt)}`;
      for (let i = 0; i < 3; i++) { const x0 = hw - 2 * hw * i / 3, x1 = x0 - 2 * hw / 3; d += `Q${f((x0 + x1) / 2)} ${f(bt - r * 0.48)} ${f(x1)} ${f(bt)}`; }
      g = `<path d="${d}Z" ${a}/>` + [-1, 1].map(k => `<ellipse cx="${f(k * r * 0.3)}" cy="${f(-r * 0.12)}" rx="${f(r * 0.12)}" ry="${f(r * 0.19)}" ${b}/>`).join(''); break; }
    case 'gold': { const c = theme.v.gold; g = `<polygon points="${-r * 0.5},${-r * 0.62} ${r * 0.5},${-r * 0.62} ${r},${-r * 0.12} 0,${r} ${-r},${-r * 0.12}" fill="${c}" fill-opacity=".45" stroke="${c}" stroke-width="3" stroke-linejoin="round"/><path d="M${-r} ${-r * 0.12}H${r}M${-r * 0.5} ${-r * 0.62}L${-r * 0.24} ${-r * 0.12}L0 ${-r * 0.62}L${r * 0.24} ${-r * 0.12}L${r * 0.5} ${-r * 0.62}M${-r * 0.24} ${-r * 0.12}L0 ${r}L${r * 0.24} ${-r * 0.12}" fill="none" stroke="${c}" stroke-width="1.6" stroke-opacity=".7"/>`; break; }
    case 'scale': {   // 일식 (게임 안 drawScale 과 같은 말투): 빛살, 해, 왼쪽 위로 조금 비낀 달, 오른쪽 아래의 반짝임
      const P = eclPal(), q = r * 0.86, f = (v) => v.toFixed(1), o = q * 0.2 * ECL_D, gx = q * 1.02 * ECL_D, gs = q * 0.36;
      const rays = Array.from({ length: 12 }, (_, i) => { const b = i * Math.PI / 6 + 0.2, L = q * (i % 2 ? 1.32 : 1.52); return `M${f(Math.cos(b) * q * 1.08)} ${f(Math.sin(b) * q * 1.08)}L${f(Math.cos(b) * L)} ${f(Math.sin(b) * L)}`; }).join('');
      g = `<defs><clipPath id="scl-sun"><circle r="${f(q + 1)}"/></clipPath></defs><path d="${rays}" stroke="${P.ltG}" stroke-width="2.2" stroke-linecap="round"/>` +
        `<circle r="${f(q)}" fill="${P.lt}" stroke="${P.ltS}" stroke-width="2"/><circle cx="${f(-o)}" cy="${f(-o)}" r="${f(q)}" fill="${P.mB}" stroke="${P.mS}" stroke-width="2" clip-path="url(#scl-sun)"/>` +
        `<path d="M${f(gx)} ${f(gx - gs)}L${f(gx + gs * 0.22)} ${f(gx - gs * 0.22)}L${f(gx + gs)} ${f(gx)}L${f(gx + gs * 0.22)} ${f(gx + gs * 0.22)}L${f(gx)} ${f(gx + gs)}L${f(gx - gs * 0.22)} ${f(gx + gs * 0.22)}L${f(gx - gs)} ${f(gx)}L${f(gx - gs * 0.22)} ${f(gx - gs * 0.22)}Z" fill="${theme.scheme === 'light' ? P.ltS : P.core}"/>`; break; }
  }
  return `<svg viewBox="-36 -36 72 72" width="40" height="40" aria-hidden="true">${g}</svg>`;
}
const BOSS_HELP = {
  giant: ['세 레인을 차지할 만큼 크고 체력이 아주 많습니다.', '옆 레인 무기도 맞힐 수 있으니 여러 무기로 함께 때리세요.'],
  split: ['쓰러뜨리면 양옆 레인 둘로 갈라지고, 그 둘이 또 둘씩 갈라집니다.', '여러 레인으로 퍼지니 바깥쪽 무기도 이어 두세요.'],
  summon: ['화살촉, 뱀, 회전 세 가지 대형으로 졸개를 불러냅니다. 부른 졸개는 속이 꽉 차 있습니다.', '졸개가 쌓이기 전에 범위 공격 무기로 쓸어내세요.'],
  jammer: [`블록 하나를 봉쇄합니다. 봉쇄 블록과 이어진 무기는 이어져 있는 동안 쏘지 못합니다. 봉쇄는 ${C.SEAL.dur}초 뒤 풀리고, 잠시 뒤 다른 블록에 다시 걸립니다.`, '봉쇄 블록을 밀어서 무기 줄에서 떼어 내세요. 봉쇄는 블록과 함께 옮겨집니다.'],
  shield: [`${C.SHLD.open}초 동안 무방비로 있다가, 그동안 가장 많이 때린 무기를 ${C.SHLD.up}초 동안 방패로 완전히 막습니다. 이것을 되풀이합니다.`, '막힌 무기 대신 다른 무기에 블록을 이으세요.'],
  jumble: [`블록판의 가로나 세로 한 줄을 골라 깜빡여 알린 뒤(${C.AB_WARN}초) 그 줄의 블록을 모두 새 블록으로 바꿉니다.`, '예고된 줄에 기대지 않게 다른 줄로 이어 두고, 바뀐 뒤 다시 이으세요.'],
  corrode: [`블록 하나를 골라 알린 뒤(${C.RUST.warn}초) 부식시킵니다. 부식 블록과 이어진 무기는 공격력이 ${Math.round(C.RUST.cut * 100)}% 줄고, 부식은 ${C.RUST.spread}초마다 닿아 있는 같은 종류 블록으로 번집니다.`, '부식 블록을 같은 종류에서 떼어 내면 잠시 뒤 사라집니다.'],
  charge: [`다른 보스보다 빠르고, ${C.CHASE.every}초마다 자기를 가장 적게 때린 무기의 레인으로 옮겨 갑니다.`, '빛나는 레인으로 곧 옮겨 갑니다. 그 무기에 블록을 이어 두세요.'],
  stone: [`블록 하나를 골라 알린 뒤(${C.AB_WARN}초) 그 칸의 블록을 돌로 굳힙니다. 돌은 옮길 수 없고 이어지지 않습니다. 돌이 생길 때 망치 블록이 하나 함께 생기고, 망치 블록을 돌 쪽으로 밀면 돌이 깨져 둘 다 원래 블록으로 돌아옵니다. 망치 블록은 원래 블록처럼 이어집니다.`, '예고된 칸의 블록은 빼 두세요. 망치는 아무 돌이나 깰 수 있습니다.'],
  ghost: [`블록 하나를 골라 알린 뒤(${C.GHOST.warn}초) 망령 블록으로 만듭니다. 망령 블록과 이어진 무기는 이어져 있는 동안 적을 공격하는 대신 회복시킵니다(보스 자신도). 망령은 ${C.GHOST.dur}초 뒤 사라지고, 잠시 뒤 다른 블록에 다시 생깁니다.`, '망령 블록(예고 포함)을 밀어서 무기 줄에서 떼어 내세요. 망령은 블록과 함께 옮겨집니다.'],
  gold: ['맞힐 때마다 깎은 만큼 재화가 나옵니다. 쓰러뜨리면 전설 파츠. 있는 동안 블록판에 황금 블록이 생깁니다. 황금 블록은 어느 무기에나 이어집니다.', `황금 블록을 무기에 이을수록 황금체에게 주는 피해가 커집니다(하나마다 +${Math.round(C.GOLD.blkDmg * 100)}%).`],
  scale: [`${C.SCALE_T}초마다 해와 일식이 바뀝니다. 일식일 때는 피해를 입지 않고 느리게 움직이고, 해일 때는 피해가 크게 들어가지만 아주 빠르게 움직입니다. 7번째 보스마다 나타나고, 쓰러뜨리면 거래를 제안합니다.`, '해일 때 화력을 몰아 주세요. 달이 오른쪽 아래에서 다가와 해를 덮으면 일식이 시작되고, 빛 테가 다 차면 끝납니다.'],
};
function bossCard(t) {
  const d = C.ENEMIES[t], h = BOSS_HELP[t] || [d.hint, (d.tip || [])[1] || ''];
  return `<div class="hbc">${bossSvg(t)}<span class="hbn" style="color:${t === 'scale' ? 'var(--ink)' : t === 'gold' ? 'var(--gold)' : t === 'ghost' ? 'var(--ghost)' : ECOL[t] || 'var(--ink)'}">${d.name}</span>
    <span class="hbr"><i>특징</i><span>${h[0]}</span></span><span class="hbr"><i>공략</i><span>${h[1]}</span></span></div>`;
}
// 도움말 (T16a): 목차(묶음 버튼 5개) → 누르면 그 묶음 페이지. 시작 화면이나 일시정지 화면에서 연다
const HELP_PG = [
  { name: '기본', sub: '블록판 · 조작 · 웨이브 · 보급 상자' },
  { name: '무기', sub: '8종 · 공격 사거리 · 잘 맞는 파츠' },
  { name: '성장', sub: '생성 · 등급 · 파츠 · 강화 · 진화 · 용해로' },
  { name: '적', sub: '상태 이상 · 보스 11종' },
  { name: '천칭', sub: '거래' },
];
// 연결 판 그림: 무기 5칸 아래 4줄. 이어진 블록은 무기 색으로 채우고 물길로 잇는다 (이은 수는 게임과 같은 규칙으로 센다)
const HB_SLOT = ['blaster', 'laser', 'pulse', 'mortar', 'tesla'];
const HB_GRID = [['blaster', 'laser', 'pulse', 'tesla', 'tesla'], ['blaster', 'laser', 'mortar', 'mortar', 'tesla'], ['blaster', 'pulse', 'laser', 'pulse', 'mortar'], ['tesla', 'pulse', 'blaster', 'laser', 'blaster']];
function helpBoardSvg(cs) {
  const R = HB_GRID.length, N = 5, gp = 3, X = (c) => c * (cs + gp), Y0 = cs + 9, Y = (r) => Y0 + r * (cs + gp), mid = cs / 2;
  const on = HB_GRID.map(r => r.map(() => -1)), links = [];
  HB_SLOT.forEach((t, s) => {   // 무기 바로 아래 칸부터 같은 종류를 상하좌우로 잇는다
    if (HB_GRID[0][s] !== t) return;
    const q = [[0, s]]; on[0][s] = s; links.push([-1, s, 0, s]);
    while (q.length) { const [r, c] = q.shift(); for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = r + dr, b = c + dc; if (a < 0 || b < 0 || a >= R || b >= N || on[a][b] >= 0 || HB_GRID[a][b] !== t) continue; on[a][b] = s; links.push([r, c, a, b]); q.push([a, b]); } }
  });
  const cnt = HB_SLOT.map((_, s) => on.flat().filter(v => v === s).length);
  const ic = (t, x, y, sz, op) => icon(t, sz).replace('<svg ', `<svg x="${(x + (cs - sz) / 2).toFixed(1)}" y="${(y + (cs - sz) / 2).toFixed(1)}"${op ? ` opacity="${op}"` : ''} `);
  let s = '';
  HB_SLOT.forEach((t, k) => { const c = C.WEAPONS[t].color, lit = cnt[k] > 0;
    s += `<rect class="hbs" x="${X(k) + .75}" y=".75" width="${cs - 1.5}" height="${cs - 1.5}" rx="4"${lit ? ` style="stroke:${c}"` : ''}/>` + ic(t, X(k), 0, cs * 0.62, lit ? 0 : 0.35); });
  links.forEach(([r, c, a, b]) => { const col = C.WEAPONS[HB_GRID[a][b]].color, y1 = r < 0 ? cs - 2 : Y(r) + mid;
    s += `<path d="M${X(c) + mid} ${y1}L${X(b) + mid} ${Y(a) + mid}" stroke="${col}" stroke-width="5" stroke-opacity=".35" stroke-linecap="round"/>`; });
  HB_GRID.forEach((row, r) => row.forEach((t, c) => { const col = C.WEAPONS[t].color, lit = on[r][c] >= 0;
    s += `<rect class="hbc0" x="${X(c) + .5}" y="${Y(r) + .5}" width="${cs - 1}" height="${cs - 1}" rx="4"${lit ? ` style="fill:color-mix(in srgb, ${col} 18%, var(--panel));stroke:${col}"` : ''}/>` + ic(t, X(c), Y(r), cs * 0.56, lit ? 0 : 0.5); }));
  links.forEach(([r, c, a, b]) => { if (r < 0) return; const col = C.WEAPONS[HB_GRID[a][b]].color;
    s += `<path d="M${X(c) + mid} ${Y(r) + mid}L${X(b) + mid} ${Y(a) + mid}" stroke="${col}" stroke-width="1.6" stroke-dasharray="2.5 2.5" stroke-linecap="round" opacity=".9"/>`; });
  // 미는 손짓: 박격포 블록을 위로 밀면 박격포 바로 아래에 닿는다
  const fx = X(3) + mid, fy = Y(1) + mid;
  s += `<path class="hsw" d="M${fx + 6} ${fy + 4}Q${fx + 12} ${fy - cs * 0.5} ${fx + 5} ${fy - cs - gp + 4}"/><path class="hsw" d="M${fx + 1} ${fy - cs - gp + 7}L${fx + 5} ${fy - cs - gp + 3}L${fx + 9.5} ${fy - cs - gp + 6.5}"/><circle class="hswd" cx="${fx + 6}" cy="${fy + 4}" r="3.2"/>`;
  const w = X(N - 1) + cs, h = Y(R - 1) + cs;
  return `<svg class="hboard" viewBox="-1 -1 ${w + 2} ${h + 2}" width="${w + 2}" height="${h + 2}" aria-hidden="true">${s}</svg>`;
}
// 무기의 공격 사거리 그림: 전장 5레인과 무기 칸, 이 무기(가운데 칸)가 닿는 곳과 공격 모양
function wRangeSvg(t) {
  const d = C.WEAPONS[t], c = d.color, FH = 104, B = FH - 1;
  const en = (x, y, sz, k) => { sz = sz || 7; k = ECOL[k || 'basic']; return `<rect x="${x - sz / 2}" y="${y - sz / 2}" width="${sz}" height="${sz}" fill="${k}" fill-opacity=".24" stroke="${k}" stroke-width="1.4"/>`; };
  const ln = (p, w, o, da) => `<path d="${p}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round"${da ? ` stroke-dasharray="${da}"` : ''}/>`;
  const L = d.lanes >= 5 ? [0, 5] : d.lanes === 1 ? [1, 4] : [2, 3], top = FH * (1 - (d.range || 0));
  let s = `<rect class="hfd" x="0" y="0" width="100" height="${FH}"/>` + [20, 40, 60, 80].map(x => `<path class="hlnd" d="M${x} 0V${FH}"/>`).join('');
  const area = `fill="${c}" fill-opacity=".13" stroke="${c}" stroke-opacity=".6" stroke-width="1" stroke-dasharray="3 2"`;
  const z = d.zone, zr = t === 'pulse' ? d.radius / 5 : z && z.r ? z.r * 20 : 0;   // 사거리 모양 (T42): 레인 20칸 = 100, 원은 무기 자리 중심
  s += zr ? `<path d="M${50 - zr} ${FH}A${zr} ${zr} 0 0 1 ${50 + zr} ${FH}Z" ${area}/>`
    : z ? `<rect x="${50 - z.hw * 20 + 1}" y="${(z.h ? FH - z.h * 20 : 0) + 1}" width="${z.hw * 40 - 2}" height="${(z.h ? z.h * 20 : FH) - 1}" ${area}/>`
    : `<rect x="${L[0] * 20 + 1}" y="${top + 1}" width="${(L[1] - L[0]) * 20 - 2}" height="${FH - top - 1}" ${area}/>`;
  let fx = '';
  switch (t) {
    case 'blaster': fx = [96, 86, 76, 67].map((y, i) => `<circle cx="50" cy="${y}" r="${1.4 + i * 0.2}" fill="${c}" opacity="${0.35 + i * 0.2}"/>`).join('') + en(50, 58) + en(50, 34); break;
    case 'shotgun': fx = [[31, 74], [50, 66], [70, 80]].map(([x, y]) => ln(`M50 ${B}L${x + (50 - x) * 0.12} ${y + (B - y) * 0.12}`, 1.6, 0.8, '2.5 3')).join('') + en(31, 74) + en(50, 66) + en(70, 80); break;
    case 'laser': fx = ln(`M50 ${B}V${top + 2}`, 5, 0.3) + ln(`M50 ${B}V${top + 2}`, 1.5, 0.95) + en(50, 82) + en(50, 58) + en(50, 34); break;
    case 'pulse': fx = ln(`M36 ${FH}A14 14 0 0 1 64 ${FH}`, 1.5, 0.55) + ln(`M28.5 ${FH}A21.5 21.5 0 0 1 71.5 ${FH}`, 1.2, 0.3) + en(40, 90) + en(61, 86) + en(50, 44); break;
    case 'mortar': fx = ln(`M50 ${B}Q57 52 69 81`, 1.4, 0.75, '2.5 3') + `<circle cx="70" cy="84" r="${d.blast / 5}" fill="${c}" fill-opacity=".2" stroke="${c}" stroke-opacity=".75" stroke-width="1.2"/>` + en(70, 84) + en(77, 91) + en(30, 52) + en(50, 28); break;
    case 'tesla': fx = ln(`M50 ${B}L47 95L53 90L50 82`, 1.5, 0.9) + ln('M50 82L44 78L40 70L32 66', 1.4, 0.8) + ln('M50 82L58 74L61 66L68 60', 1.4, 0.8) + en(50, 82) + en(32, 66) + en(68, 60); break;
    case 'rail': fx = ln(`M50 ${B}L58 30`, 1.2, 0.95) + `<circle cx="58" cy="30" r="9.5" fill="none" stroke="${c}" stroke-width="1.1" stroke-opacity=".8"/>` + ln('M58 18v5M58 37v5M46 30h5M65 30h5', 1.1, 0.8) + en(30, 82) + en(72, 70) + en(28, 44) + en(58, 30, 12, 'heavy'); break;
    case 'acid': fx = [[27, 62, 11, 5], [67, 36, 10, 4.5], [55, 84, 12, 5]].map(([x, y, rx, ry]) => ln(`M50 ${B}Q${(50 + x) / 2 - 8} ${(B + y) / 2 - 14} ${x} ${y - 2}`, 1, 0.45, '1.5 3') + `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}" fill-opacity=".3" stroke="${c}" stroke-opacity=".6" stroke-width="1"/>`).join('') + en(27, 61) + en(55, 83) + en(76, 66); break;
  }
  s += fx + `<path class="hbl0" d="M0 ${FH}H100"/>` + [0, 1, 2, 3, 4].map(i => `<rect class="hbs" x="${i * 20 + 2}" y="${FH + 4}" width="16" height="16" rx="3"${i === 2 ? ` style="stroke:${c}"` : ''}/>`).join('') + icon(t, 12).replace('<svg ', `<svg x="44" y="${FH + 6}" `);
  return `<svg class="hrng" viewBox="-1 -1 102 ${FH + 22}" width="102" height="${FH + 22}" aria-hidden="true">${s}</svg>`;
}
function helpWCard(t) {
  const d = C.WEAPONS[t], fit = Object.keys(C.PART_FIT).filter(id => C.partFits(id, t));
  const chip = (ic, n) => `<span class="hpc">${ic}<span>${n}</span></span>`;
  return `<div class="hwc" style="--wc:${d.color}">
    <div class="hwt">${icon(t, 30)}<span><b>${d.name}</b><small>${ROLE_LINE[t]}</small></span></div>
    <div class="hwb">${wRangeSvg(t)}<div class="hwd"><p>${d.desc}</p>${d.cap ? `<span class="hwk">한 번에 최대 <b>${d.cap}마리</b></span>` : ''}</div></div>
    <div class="hwr"><i>잘 맞는 파츠</i><span>${fit.length ? fit.map(id => chip(partIcon(id, 15), C.PARTS[id].name)).join('') : '<small>어디에나 비슷함</small>'}</span></div>
    <div class="hwr"><i>진화 스킬</i><span>${C.SKILLS[t].br.map(l => chip(skIcon(l.nodes[0]), l.name)).join('')}</span></div></div>`;
}
const helpBPick = (t) => `<button type="button" class="hbpb${t === helpB ? ' on' : ''}" data-hb="${t}">${bossSvg(t)}<small>${C.ENEMIES[t].name}</small></button>`;
// 목차 그림 (묶음마다 하나)
function helpEm(k) {
  const fw = (t, x, y, s, r) => `<i style="left:${x}px;top:${y}px;transform:rotate(${r}deg)">${icon(t, s)}</i>`;
  switch (k) {
    case 0: { const cs = 13, g = 2, cA = C.WEAPONS.blaster.color, cB = C.WEAPONS.pulse.color, X = (c) => 6 + c * (cs + g), Y = (r) => 21 + r * (cs + g);
      const cell = (c, r, col) => `<rect x="${X(c)}" y="${Y(r)}" width="${cs}" height="${cs}" rx="2.5" ${col ? `fill="${col}" fill-opacity=".22" stroke="${col}"` : 'class="hbc0"'} stroke-width="1.3"/>`;
      return `<svg viewBox="0 0 56 56" width="52" height="52" aria-hidden="true">${[0, 1, 2].map(c => `<rect class="hbs" x="${X(c)}" y="4" width="${cs}" height="${cs - 1}" rx="2.5"${c !== 1 ? ` style="stroke:${c ? cB : cA}"` : ''}/>`).join('')}
        ${cell(0, 0, cA)}${cell(1, 0)}${cell(2, 0, cB)}${cell(0, 1, cA)}${cell(1, 1, cA)}${cell(2, 1)}
        <path d="M${X(0) + cs / 2} 16V${Y(1) + cs / 2}H${X(1) + cs / 2}" fill="none" stroke="${cA}" stroke-width="1.6" stroke-dasharray="2.5 2" stroke-linecap="round"/><path d="M${X(2) + cs / 2} 16V${Y(0) + cs / 2}" stroke="${cB}" stroke-width="1.6" stroke-dasharray="2.5 2"/></svg>`; }
    case 1: return `<span class="hfan">${fw('mortar', 0, 20, 22, -14)}${fw('rail', 30, 20, 22, 14)}${fw('blaster', 13, 5, 26, 0)}</span>`;
    case 2: return `<span class="hfan">${ANVIL(36).replace('<svg ', '<svg style="position:absolute;left:8px;top:12px" ')}<em class="bdg">+5</em></span>`;
    case 3: return `<span class="hfan"><i style="left:1px;top:3px">${bossSvg('giant')}</i>${[[38, 34], [32, 42], [42, 44]].map(([x, y]) => `<b class="hen" style="left:${x}px;top:${y}px"></b>`).join('')}</span>`;
    default: return bossSvg('scale');
  }
}
function helpHtml() {
  const L = theme.scheme === 'light';
  if (helpPg < 0) {
    const btns = HELP_PG.map((p, k) => `<button type="button" class="hmb" data-hp="${k}"><span class="hem">${helpEm(k)}</span><span><b>${p.name}</b><small>${p.sub}</small></span><svg class="chev" viewBox="0 0 24 24" width="16" height="16" ${SVG_ATTR}><path d="M9 5l7 7-7 7"/></svg></button>`).join('');
    return `<div class="modal help"><h2>도움말</h2><div class="hmenu">${btns}</div>
      <button type="button" class="btn primary" data-act="helpBack">뒤로</button></div>`;
  }
  const ids = Object.keys(C.PARTS), bp = ids.find(id => C.PARTS[id].base), wp = ids.find(id => !C.PARTS[id].base);
  const sec = (t, body) => `<section class="hs"><h3>${t}</h3>${body}</section>`;
  const slot = (t) => hbox(icon(t, 22), 'slot');
  const augs = `<span class="hmini">${[1, 2, 3].map(g => `<i class="g${g}"></i>`).join('')}</span>`;
  let body = '';
  if (helpPg === 0) {
    const tap = `<span class="hbox slot tap">${icon('laser', 22)}<em class="x2">×2</em></span>`;
    const win = `<span class="hbox win">${ANVIL(22)}</span>`;
    const PP = C.pipeP(), rows = [1, 2, 3, 4, 5].map(n => { const v = C.pipeRate(n); return `<span class="hlk"><b>${n}</b><i><s style="width:${Math.min(100, v / 1.5 * 100).toFixed(0)}%"></s></i><small>${v <= 0 ? '안 쏨' : Math.abs(v - 1) < 1e-9 ? '보통' : (v > 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%'}</small></span>`; }).join('');
    const link = `<div class="hlink">${helpBoardSvg(25)}<div class="hlks"><span class="hlkh">이은 수 · 공격 속도</span>${rows}</div></div>
      <p class="hnote">웨이브 중에는 무기 아래 블록판에서 블록을 이웃 칸 쪽으로 밀어 자리를 바꿉니다. 무기 바로 아래 칸부터 그 무기 블록을 이으면 무기가 공격합니다.${PP.need > 1 ? ` ${PP.need}개 이상 이어야 공격합니다.` : ''}</p>`;
    const ctl = `<div class="hgrid3">
      ${hnode(hbox(partIcon(wp, 22), 'g1') + HARR + slot('blaster'), '장착')}
      ${hnode(slot('blaster') + HSWAP + slot('mortar'), '자리 바꾸기')}
      ${hnode(tap + HARR + win, '대장간')}</div><p class="hnote">대장간(아래 대장간 버튼, 또는 무기를 두 번 누르기)에서 무기와 기지를 강화하고 파츠를 바꾸며, 진화와 스킬, 무기 교체, 용해로도 씁니다. 분해는 한 번 더 눌러야 실행됩니다.</p>`;
    const wbar = `<svg viewBox="0 0 66 22" width="66" height="22" aria-hidden="true"><rect class="hwv0" x="1" y="7" width="64" height="8" rx="2"/><rect class="hwv1" x="1" y="7" width="40" height="8" rx="2"/><path class="hwvb" d="M33 5.5l4 5.5-4 5.5-4-5.5z"/></svg>`;
    const wave = `<div class="hflow">${hnode(wbar, `웨이브 · 보스`)}${HARR}${hnode(`<span class="hbox win">${ANVIL(22)}</span>`, '정비')}${HARR}${hnode('<span class="hnext">다음 웨이브</span>', '직접 시작')}</div>
      <p class="hnote">웨이브마다 구성이 다르고(${Object.keys(C.WAVES).filter(v => C.WAVES[v].name).map(v => C.WAVES[v].name).join(', ')}), 웨이브마다 보스가 나옵니다(${C.PREP.bossAt}초쯤). 적을 모두 막으면 정비 시간이 됩니다. 생성, 강화, 파츠 장착은 정비 시간에만 할 수 있고, 웨이브 중에는 무기 옮기기만 됩니다.</p>`;
    const crate = `<svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true" class="hcr"><path class="w" d="M11 13C6 7 2 8 1 10c3 0 5 2 7 5M29 13c5-6 9-5 10-3-3 0-5 2-7 5"/><rect class="b" x="10" y="9" width="20" height="18" rx="2"/><path class="p" d="M10 15h20M10 21h20M14 9l12 18"/></svg>`;
    const sup = `<div class="hrow">${crate}<p class="hnote">가끔 날아옵니다. 누르면 그 자리에 떨어지고, 부수면 재화·조각·파츠 중 하나가 나옵니다. 기지 가까이 떨굴수록 무기가 먼저 쏩니다.</p></div>`;
    const chl = `<div class="hleap">${leapSvg(7)}</div><p class="hnote">기지 피해 없이 웨이브를 ${C.CHAL.streak}개 이상 이어서 막으면 다음 웨이브를 시작할 때 가끔 제안이 옵니다. 적이 더 강하고 조건 두 개가 붙는데, 하나는 받은 뒤에 보입니다. 막으면 웨이브를 건너뛰고 카드 ${C.CHAL.pick}장을 뒤집습니다.</p>`;
    body = sec('블록판', link) + sec('조작', ctl) + sec('웨이브와 정비', wave) + sec('도전 웨이브', chl) + sec('보급 상자', sup);
  } else if (helpPg === 1) {
    if (!C.WEAPONS[helpW]) helpW = C.WEAPON_IDS[0];
    const pick = `<div class="hwp">${C.WEAPON_IDS.map(t => `<button type="button" class="hwpb${t === helpW ? ' on' : ''}" data-hw="${t}" style="--wc:${C.WEAPONS[t].color}" aria-label="${C.WEAPONS[t].name}">${icon(t, 24)}</button>`).join('')}</div>`;
    body = pick + helpWCard(helpW) + `<p class="hnote">무기 5개로 시작합니다. 무기는 대장간의 교체(${C.SWAP.lv}강부터)로만 바꿉니다.</p>
      <p class="hnote">범위 공격은 한 번에 때리는 적 수에 한도가 있고, 기지에 가까운 적부터 맞습니다.</p>
      <p class="hnote">둔화·화상·취약은 무기마다 따로 걸려 겹칩니다. 둔화는 곱으로 겹쳐 적이 멈추지는 않습니다.</p>`;
  } else if (helpPg === 2) {
    const SH = (n) => SHARD.replace('width="15" height="15"', `width="${n}" height="${n}"`);
    const gen = `<div class="hflow">${hnode('<b class="hgem">◆</b>', '재화')}${HARR}${hnode('<span class="hnext">생성</span>', '정비 때')}${HARR}${hnode(`<span class="pic g1 hpk">${partIcon(wp, 20)}</span>${SH(22)}`, '파츠 · 조각')}</div>
      <p class="hnote">적을 쓰러뜨려 받은 재화로 생성합니다. 생성과 강화 버튼은 꾹 누르고 있으면 저절로 계속 눌립니다.</p>`;
    const grades = `<div class="hchips">${GR.map((n, g) => `<span class="hchip g${g}">${n}</span>`).join('')}</div>`;
    const parts = `<div class="hgrid2"><div class="hpt"><span class="pic g1">${partIcon(wp, 28)}</span><span><b>무기 파츠</b><small>무기 하나에 장착</small></span></div>
      <div class="hpt"><span class="pic g1 bp">${partIcon(bp, 28)}</span><span><b>기지 파츠</b><small>기지에 장착, 전체 적용</small></span></div></div>
      <p class="hnote">파츠를 고르면 잘 맞는 무기에, 증강을 고를 때는 그 무기와 잘 맞는 증강에 <span class="hfit">${FIT_SVG(12)}</span> 표시가 뜹니다. 설정에서 끌 수 있습니다.</p>`;
    const up = `<div class="hflow">${hnode(SH(28), '강화 조각')}${HARR}${hnode(hbox(icon('blaster', 22) + '<em class="bdg">+5</em>', 'slot'), '강화')}${HARR}${hnode(augs, '5단계마다 증강')}</div>`;
    const evoNode = (w, cap) => hnode(hbox(icon('blaster', 22, w) + `<em class="bdg">${cap}</em>`, 'slot'), w ? '진화' : '100강');
    const evoH = `<div class="hflow">${evoNode(false, '+100')}${HARR}${evoNode(true, '★+0')}${HARR}${hnode(augs, '5강마다 스킬')}</div>
      <p class="hnote">100강 무기를 조각 5000으로 진화시킵니다. 0강으로 돌아가지만 능력은 그대로이고, 강화 비용은 300 + 일반 비용의 5배입니다. 5강마다 스킬 포인트 1개(모두 20개)를 받아 스킬 줄을 키웁니다. 거래로 0강 아래까지 떨어지면 진화가 풀려 100강 무기가 되고, 스킬은 사라집니다.</p>`;
    const melt = `<div class="hflow">${hnode(hbox(partIcon(wp, 20), 'g2'), '파츠')}${HARR}${hnode(`<span class="hgauge"><i></i><b>100</b></span>`, '게이지 100')}${HARR}${hnode(`<span class="pic g3">${partIcon('core', 26)}</span>`, '새 파츠')}</div>
      <p class="hnote">쓰지 않는 파츠를 녹이면 게이지가 차오릅니다. 게이지가 가득 차면(100) 희귀 등급 이상의 새 파츠를 만듭니다. 제작할 때마다 게이지는 더 들지만 좋은 등급이 나올 확률이 높아집니다. 대장간의 용해로 탭에서 녹일 물건을 눌러서 고릅니다.</p>`;
    body = sec('생성', gen) + sec('등급', grades) + sec('파츠', parts) + sec('강화와 증강', up) + sec('진화와 스킬', evoH) + sec('용해로', melt);
  } else if (helpPg === 3) {
    if (!C.BOSS_IDS.includes(helpB)) helpB = C.BOSS_IDS[0];
    const stat = `<div class="hstat">${[['burn', '화상'], ['slow', '둔화'], ['ice', '빙결'], ['stun', '기절'], ['vuln', '취약'], ['cor', '부식']].map(([k, n]) => `<span class="hn"><span class="hv">${statusSvg(k, L)}</span><span class="hcap">${n}</span></span>`).join('')}</div>
      <dl class="hdl"><dt>화상</dt><dd>몇 초 동안 계속 피해를 줍니다.</dd><dt>둔화</dt><dd>이동이 느려집니다.</dd><dt>빙결</dt><dd>잠깐 얼어서 멈춥니다.</dd><dt>기절</dt><dd>잠깐 멈춥니다. 빙결·기절·밀쳐내기는 같은 적에게 잇달아 걸수록 덜 듣고, 잠시 지나면 다시 잘 듣습니다.</dd><dt>취약</dt><dd>받는 피해가 늘어납니다.</dd><dt>부식</dt><dd>산성 웅덩이 안에서 겹이 쌓이고, 겹마다 받는 피해가 ${Math.round(C.CORR_K * 100)}% 늘어납니다(${C.CORR_MAX}겹까지).</dd><dt>보스</dt><dd>둔화·빙결·기절·밀쳐내기는 절반만 받고, 최대 체력에 비례한 피해와 즉사는 1/10만 받습니다.</dd></dl>`;
    const bosses = `<div class="hbp">${C.BOSS_IDS.map(helpBPick).join('')}</div><div class="hbsel">${bossCard(helpB)}</div>
      <p class="hnote"><b class="itag">황금 티켓</b> 보스 보상으로 드물게 나옵니다. 쓰면 다음 보스가 황금체가 됩니다.</p>`;
    body = sec('상태 이상', stat) + sec('보스', bosses);
  } else {
    const card = `<span class="hpk2">${[0, 1].map(() => `<span class="hpcd"><i class="u"></i><i class="d"></i></span>`).join('')}</span>`;
    const deal = `<div class="hflow">${hnode(card, '둘 중 하나')}${HARR}${hnode(`<span class="hbox win">${ANVIL(22)}</span>`, '기지 탭에서 보기')}</div>`;
    body = bossCard('scale') + sec('거래', deal + `<p class="hnote">거래는 무언가를 주는 대신 무언가를 가져갑니다. 한 번 맺으면 게임이 끝날 때까지 이어지며, 맺지 않고 건너뛸 수도 있습니다. 받은 거래는 대장간의 기지 탭에서 볼 수 있습니다.</p>`);
  }
  return `<div class="modal help"><div class="hhd"><button type="button" class="hbk" data-hp="-1"><svg viewBox="0 0 24 24" width="15" height="15" ${SVG_ATTR}><path d="M15 5l-7 7 7 7"/></svg>목차</button><h2>${HELP_PG[helpPg].name}</h2></div>
    <div class="hscroll">${body}</div>
    <button type="button" class="btn primary" data-act="helpBack">닫기</button></div>`;
}
/* ---------- 시작 무기 고르기 (새 게임마다) ---------- */
// 8종 중 5개를 누른 순서대로 무기 칸 1~5번에. 지난번에 고른 것을 미리 골라 둔다. 아래 카드는 마지막에 누른 무기의 공격 사거리와 설명
const PICK_LINE = { blaster: '앞의 적을 빠르게 연사', shotgun: '가까운 적에게 3레인 산탄', laser: '한 줄의 적을 꿰뚫음', pulse: '둘레의 적을 한꺼번에', mortar: '넓은 둘레에 폭발탄', tesla: '번개가 옆 적에게 이어짐', rail: '가장 튼튼한 적을 크게 한 방', acid: '피해는 약해도 적을 약하게' };
let pick = null;                            // { test: 테스트 게임, ws: 고른 무기(순서), f: 설명을 보는 무기 }
function loadPick() {
  try { const a = JSON.parse(localStorage.getItem(PICK_KEY) || 'null'); if (Array.isArray(a)) return a.filter((t, i) => C.WEAPONS[t] && a.indexOf(t) === i).slice(0, C.LANES); } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  return [];
}
function pickOpen(test) { const ws = loadPick(); pick = { test: !!test, ws, f: ws[0] || C.WEAPON_IDS[0] }; renderOverlay(); }
function pickBody() {
  const P = pick, full = P.ws.length >= C.LANES, d = C.WEAPONS[P.f];
  const card = (t) => { const n = P.ws.indexOf(t);
    return `<button type="button" class="wpb${n >= 0 ? ' on' : full ? ' x' : ''}" data-pw="${t}" style="--wc:${C.WEAPONS[t].color}">${icon(t, 28)}<span><b>${C.WEAPONS[t].name}</b><small>${PICK_LINE[t]}</small></span>${n >= 0 ? `<em>${n + 1}</em>` : ''}</button>`; };
  return `<div class="wpk-h"><h2>무기 고르기</h2><span class="wpk-n${full ? ' ok' : ''}">${P.ws.length} / ${C.LANES}</span></div>
    <div class="wpk-g">${C.WEAPON_IDS.map(card).join('')}</div>
    <div class="hwc" style="--wc:${d.color}"><div class="hwb">${wRangeSvg(P.f)}<div class="hwd"><div class="hwt"><span><b>${d.name}</b><small>${ROLE_LINE[P.f]}</small></span></div><p>${d.desc}</p></div></div></div>
    <div class="d-acts two"><button type="button" class="btn" data-act="pickRnd">무작위</button><button type="button" class="btn primary${full ? '' : ' off'}" data-act="pickGo">시작</button></div>
    <button type="button" class="tlink" data-act="pickBack">뒤로</button>`;
}
function pickTap(t) {                       // 누르면 고르고, 고른 것을 다시 누르면 뺀다 (뒤 번호가 당겨짐). 다 골랐으면 안 고른 것은 설명만
  const P = pick, n = P.ws.indexOf(t);
  P.f = t;
  if (n >= 0) P.ws.splice(n, 1); else if (P.ws.length < C.LANES) P.ws.push(t);
  const m = elO.querySelector('.wpk'); if (m) m.innerHTML = pickBody(); else renderOverlay();   // 창째 다시 만들지 않는다
}
function pickRnd() {                        // 무작위: 덜 골랐으면 나머지를 채우고, 다 골랐으면 새로 다섯
  const P = pick; if (P.ws.length >= C.LANES) P.ws = [];
  const rest = C.WEAPON_IDS.filter(t => P.ws.indexOf(t) < 0);
  while (P.ws.length < C.LANES) P.ws.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
  P.f = P.ws[P.ws.length - 1];
  const m = elO.querySelector('.wpk'); if (m) m.innerHTML = pickBody(); else renderOverlay();
}
function pickGo() {
  const P = pick; if (!P || P.ws.length < C.LANES) { say('무기를 5개 골라 주세요.', true); return false; }
  try { localStorage.setItem(PICK_KEY, JSON.stringify(P.ws)); } catch (e) { /* 무시 */ }
  startGame(P.test, P.ws.slice()); return true;
}
function renderOverlay() {
  const S = C.S;
  if (hold && elO.contains(hold.btn) && !holdOverlayOk()) { hold.dirty = true; return; }   // 대장간 강화를 꾹 누르는 중: 다른 창은 손을 뗀 뒤에 (T14c)
  let h = '';
  if (pick) {
    h = `<div class="modal wpk">${pickBody()}</div>`;
  } else if (mode === 'pause' && testView && isTest()) {
    h = testTune ? tuneHtml() : testHtml();
  } else if (mode === 'pause' && pactView && S && S.pacts && S.pacts.length) {
    h = pactViewHtml();
  } else if ((mode === 'start' || mode === 'pause') && optsFrom) {
    h = optsHtml();
  } else if ((mode === 'start' || mode === 'pause') && helpFrom) {
    h = helpHtml();
  } else if (mode === 'start') {
    h = `<div class="modal start"><h1>도형 <span>디펜스</span></h1>
      ${best ? '<p class="bestl">최고 기록</p>' + recHtml(best) : '<p class="bestl">기록 없음</p>'}
      ${iconRow()}
      <button type="button" class="btn primary" data-act="start">시작</button>
      <button type="button" class="tlink" data-act="testStart">테스트 모드</button>
</div>`;
  } else if (mode === 'pause' && pauseView === 'confirm') {
    h = `<div class="modal"><h2>처음부터 다시</h2><p>지금까지의 진행이 모두 사라지고 새 게임이 시작됩니다. 다시 시작할까요?</p>
      <button type="button" class="btn danger" data-act="restartOk">다시 시작</button>
      <button type="button" class="btn" data-act="pauseBack">뒤로</button></div>`;
  } else if (mode === 'pause') {
    h = `<div class="modal pausem"><h2>일시정지</h2>${S ? recHtml({ wave: Math.max(1, S.wn || 0), t: C.playT(), kills: S.kills, boss: S.bossKills || 0 }) : ''}
      ${iconRow()}
      <button type="button" class="btn primary" data-act="resume">계속하기</button>
      <button type="button" class="btn" data-act="quit">그만하기</button>
      <button type="button" class="btn" data-act="restart">처음부터 다시</button></div>`;
  } else if (mode === 'over' && shareShow) {
    h = `<div class="modal sharev"><h2>기록 이미지</h2><img class="shimg" src="${shareUrl}" alt="기록 이미지"><p>길게 눌러 저장하세요</p>
      <button type="button" class="btn primary" data-act="shareClose">닫기</button></div>`;
  } else if (mode === 'over') {
    h = `<div class="modal"><h2>기지가 무너졌습니다</h2>
      ${isTest() ? '<p class="testnote">테스트 게임 · 기록 저장 안 함</p>' : newRec ? '<p class="newrec">최고 기록을 새로 썼습니다.</p>' : '<p>이번 기록</p>'}${recHtml(lastRec)}
      ${best && !newRec && !isTest() ? '<p>최고 기록</p>' + recHtml(best) : ''}
      ${resultsHtml()}
      ${lastRes && lastRes.pacts.length ? `<div class="wm-sec">받은 거래</div><p class="pnames">${lastRes.pacts.join(', ')}</p>` : ''}
      <div class="d-acts one"><button type="button" class="btn primary" data-act="restart">다시 하기</button></div>
      ${isTest() ? '<div class="d-acts one"><button type="button" class="btn" data-act="home">처음으로</button></div>'
        : '<div class="d-acts two"><button type="button" class="btn" data-act="home">처음으로</button><button type="button" class="btn" data-act="share">기록 공유</button></div>'}</div>`;
  } else if (S && S.pendingAug) {
    if (!S.pendingAug.base && !S.slots[S.pendingAug.slot]) C.skipAug(true);
    else {
      if (shownAug !== S.pendingAug) {
        shownAug = S.pendingAug; augOpenAt = performance.now(); augSel = -1; augRep = -1; augSkip = false;
        Snd.play('aug'); if (S.pendingAug.options.some(o => o.g === 3)) Snd.play('legend');
        augIntro = true; setTimeout(() => { augIntro = false; }, 1000);   // 카드가 차례로 나타나는 연출
      }
      h = augHtml();
    }
  } else if (S && S.pendingPact) {
    if (shownPact !== S.pendingPact) {
      shownPact = S.pendingPact; pactOpenAt = performance.now(); pactSel = -1; pactSkip = false; embA = 0; pactLine = PACT_LINES[Math.floor(Math.random() * PACT_LINES.length)];
      Snd.play('aug'); pactIntro = true; setTimeout(() => { pactIntro = false; }, 1000);
    }
    h = pactHtml();
  } else if (S && S.fcP) {
    if (fcSel >= 0 && !S.slots[fcSel]) fcSel = -1;
    h = fcHtml();
  }
  if (!h && mode === 'play' && S && partSwap) {
    const it = S.inv[partSwap.i], holder = partSwap.k === 'base' ? S.base : S.slots[partSwap.k];
    if (!it || it.kind !== 'p' || !holder) partSwap = null; else h = swapHtml();
  }
  let fade = null;                                       // 포인트로 스킬 창이 뜰 때: 대장간 창은 그 자리에서 옅어지고 스킬 창이 떠오른다 (T14a)
  if (!h && mode === 'play' && S && skK >= 0) {         // 스킬 창
    const w = S.slots[skK];
    if (!w || !w.evo) { skK = -1; skSel = null; }
    else {
      h = skillHtml(skIntro);
      if (skIntro) { skIntro = false; skOpenAt = performance.now(); fade = elO.hidden ? null : elO.querySelector(':scope > .modal.fg'); }
    }
  }
  if (!h && mode === 'play' && S && evoK >= 0) {        // 진화 창
    const w = S.slots[evoK];
    if (!w || w.evo || w.lv < C.CFG.maxLv) evoK = -1; else h = evoHtml();
  }
  if (!h && mode === 'play' && S && swK >= 0) {         // 무기 교체 창
    const w = S.slots[swK];
    if (!w || w.evo || w.lv < C.SWAP.lv) { swK = -1; swT = null; } else h = swHtml();
  }
  if (!h && mode === 'play' && S && bankUI) {          // 통장 (T48)
    if (!C.bankOk()) bankUI = false; else h = bankHtml();
  }
  if (!h && mode === 'play' && S && pouchI >= 0) {     // 황금 블록 주머니: 몇 개 쓸지
    const mx = C.pouchMax(pouchI); if (!mx || prepWave()) pouchI = -1; else { pouchN = Math.max(1, Math.min(pouchN, mx)); h = pouchHtml(mx); }
  }
  if (!h && mode === 'play' && S && wantI >= 0) {       // 보스 수배서 (T25)
    const it = S.inv[wantI]; if (!it || it.id !== 'wanted' || prepWave()) wantI = -1; else h = wantHtml();
  }
  if (!h && mode === 'play' && S && prm) {              // 승급 창
    if (prm.go && elO.querySelector('.prm.go')) return;   // 연출 중에는 다시 만들지 않는다
    if (prepWave() || prm.go || (prm.at == null ? !promAts(prm.k).length : !C.promoteInfo(prm.at))) prm = null; else h = promHtml();
  }
  if (!h && mode === 'play' && S && prepAsk) {         // 다음 웨이브 확인: 아직 할 수 있는 것이 있을 때
    const L = S.prep && S.prep.phase === 'rest' ? askList() : [];
    if (!L.length) prepAsk = false; else h = askHtml(L);
  }
  if (!h && mode === 'play' && S && meltMode) h = fmHtml();   // 대장간의 용해로 탭
  if (!h && mode === 'play' && S && (wmodal >= 0 || bmodal)) {
    if (!bmodal && !S.slots[wmodal]) { wmodal = -1; wpick = -1; }
    else {
      if (wpickNew >= 0 && (wpick < 0 || !S.inv[wpickNew] || S.inv[wpickNew].kind !== 'p')) wpickNew = -1;
      h = wpick >= 0 ? wpickHtml(wpick) : bmodal ? bmHtml() : wmHtml(S.slots[wmodal]);
    }
  }
  if (!h && mode === 'play' && chRwReady()) {            // 도전 보상 카드: 한 번 만든 뒤에는 카드가 스스로 뒤집힌다 (다시 만들면 연출이 처음부터 돈다)
    if (chR === C.S.chRw && elO.querySelector('.chrw')) return;
    h = chRwHtml(); chR = C.S.chRw; chRAt = performance.now();
  } else chR = null;
  elO.classList.toggle('pactv', !!h && h.startsWith('<div class="pv'));
  elO.classList.toggle('chrwv', !!h && h.startsWith('<div class="modal chrw'));   // 보상 카드: 어둠은 건너뛰는 연출부터 깔린 막(#chDim)이 맡는다
  if (skGot) { const g = skGot; skGot = null; setTimeout(() => { const t = elO.querySelector(`[data-sk="${g}"]`); if (t) t.classList.remove('got'); }, 600); }
  if (fade && h) {
    const r = fade.getBoundingClientRect(), o = elO.getBoundingClientRect(), st = fade.scrollTop;   // 옮기지 않고 그 자리에 둔다 (안의 연출이 처음부터 다시 돌지 않게)
    Object.assign(fade.style, { left: (r.left - o.left) + 'px', top: (r.top - o.top) + 'px', width: r.width + 'px', height: r.height + 'px' });
    for (const c of [...elO.children]) if (c !== fade) c.remove();
    fade.classList.add('fgout'); fade.scrollTop = st; elO.insertAdjacentHTML('beforeend', h);
    setTimeout(() => fade.remove(), 300);
  } else if (h) {
    if (!holdKeep(elO, h)) elO.innerHTML = h;
    elO.hidden = false;
    const mv = elO.querySelectorAll('.pv-emb [data-to]');   // 천칭 그림: 이전 기울기에서 새 기울기로
    if (mv.length) { void elO.offsetWidth; for (const e of mv) e.style.transform = e.dataset.to.slice(10); }
  }
  else { elO.hidden = true; elO.innerHTML = ''; }
}

/* ---------- 조작 ---------- */
function resetUi() {
  vltEnd(false); cxEnd();
  hold = null; holdEat = 0; demoN = 0; demoWn = -1; hkTaps = []; clearTimeout(hkTimer);
  if (hkDemo) { hkDemo.el.remove(); hkDemo = null; }
  pick = null; wantI = -1; pouchI = -1; bankUI = false; prm = null; prepAsk = false; askMute = false; sel = null; partSwap = null; wmodal = -1; bmodal = false; evoK = -1; swK = -1; swT = null; skK = -1; skSel = null; skGot = null; skAsk = null; skFx = null; skIntro = false; wpick = -1; lastUp = null; confirmDrop = false; msg = '';
  augSel = -1; augRep = -1; augSkip = false; pactSel = -1; pactSkip = false; shownPact = null; pactView = false; pathPrev = undefined; pathFx = null; bannerEl.classList.remove('show'); evoRun.length = 0; rewLayer.innerHTML = ''; wpickNew = -1; newCell = -1; meltMode = false; meltAllArm = false; meltSet.clear(); eqFx = null;
  toastEl.classList.remove('show'); pauseView = ''; helpFrom = ''; optsFrom = ''; abKey = ''; testView = false; testMsg = '';
  pOut = null; elB.classList.remove('rise'); bkStop();
}
// test 가 참이면 테스트 게임 (마지막 체크 설정으로 시작). ws: 고른 시작 무기 5종 (없으면 무작위)
function startGame(test, ws) {
  shareReset();
  if (test === true) { C.test.newGame(loadTest(), undefined, 'pipe', ws); C.test.tuneLoad(loadTune()); } else C.newGame(undefined, 'pipe', ws);
  if (!spdLock) speedSet(1);
  resetUi(); m3Reset(); mode = 'play'; acc = 0; renderAll();
}
const reTest = () => { const S = C.S; if (!S) return false; return isTest(); };
// 정비 시간
// 웨이브를 막고 정비로 넘어가는 연출 (화면만, 실제 시간. 정비 시간은 그동안에도 흐른다): 전장에 "웨이브 N 막음"이 떠올랐다 사라지고,
// 판의 물길이 꺼지며 블록이 조금씩 다른 때에 가라앉는다(sw ms 까지). 그 자리에 인벤토리가 아래에서 떠오르고(rise), bar ms 뒤 정비 막대가 내려온다.
// 손가락이 판에 닿아 있으면 뗀 뒤에 바꾼다. 움직임 줄이기는 짧게 흐려지기만
const OUT = { sw: 640, bar: 260, rise: 560, msg: 1700 }, OUT_RM = { sw: 260, bar: 0, rise: 240, msg: 1400 };
const outT = () => RM.matches ? OUT_RM : OUT;
let pOut = null;                            // { t0: 시작, n: 막은 웨이브, sw: 인벤토리로 바꾼 시각 (아직이면 0) }
const LEAP = { at: 520, d: 900, msg: 1500 };   // 도전 웨이브를 막음: 건너뛰는 선이 그려지는 때와 길이, 글자가 더 머무는 시간 (ms)
const outMsg = () => outT().msg + (pOut && pOut.ch ? LEAP.msg : 0);
const outBoard = () => !!pOut && !pOut.sw;  // 판이 가라앉는 중
const outA = () => outBoard() ? Math.max(0, 1 - (performance.now() - pOut.t0) / (RM.matches ? 200 : 260)) : 1;   // 물길과 연결 표시가 꺼진다
const prepWave = () => { const S = C.S; return !!S && !!S.prep && S.prep.phase === 'wave'; };   // 웨이브 중: 옮기기만 된다
const m3Shown = () => { const S = C.S; return !!S && !!S.m3 && (!(S.prep && S.prep.phase !== 'wave') || outBoard()); };
const PREP_LOCK = new Set(['gen', 'bankOpen', 'forge', 'bandOpen', 'meltBulk', 'craft', 'meltOne', 'bequip', 'bopen', 'evoOpen', 'evoOk', 'skOpen', 'skUp', 'bup', 'wopen', 'wup', 'wputOk', 'wdetach', 'pswapOk', 'swOpen', 'swOk', 'useItem', 'dropItem', 'useTicket', 'promote', 'promBase', 'promPart', 'promOk', 'pouchOk']);
const PREP_MSG = '웨이브 중에는 무기를 옮기는 것만 할 수 있습니다. 적을 모두 막으면 정비 시간이 됩니다.';
let prepPh = '', prepOutAt = 0, prepRec = '';
function prepSync() {                     // 정비 막대와 단계가 바뀔 때의 정리 (가볍게 자주 부른다)
  const S = C.S, P = S && S.prep, now = performance.now(), T = outT();
  if (pOut) {
    if (!pOut.sw) {                         // 판이 다 가라앉음: 인벤토리로 (invRise). 손가락이 판에 닿아 있으면 뗀 뒤에 (신호가 끊겼으면 5초 뒤)
      if (m3t && now - pOut.t0 > 5000) m3t = null;
      if (now - pOut.t0 >= T.sw && !m3t && !drag && P && P.phase === 'rest') { pOut.sw = now; renderAll(); }
    }
    else if (now - pOut.sw > T.rise + 300) { elB.classList.remove('rise'); if (now - pOut.t0 > outMsg()) { if (pOut.iv && !pOut.ivGo) bkStop(); pOut = null; } }
  }
  const on = !!P && mode === 'play' && P.phase === 'rest' && !S.over && !chWait() && !(pOut && (!pOut.sw || now - pOut.sw < T.bar));
  const vis = !prepEl.hidden && !prepOutAt;   // 보이는 중 (사라지는 중은 아님)
  if (on && !vis) { prepOutAt = 0; prepEl.classList.remove('out'); prepEl.hidden = false; }   // 나타날 때는 위에서 살짝 내려온다 (CSS)
  else if (!on && vis) { if (P && P.phase === 'wave' && mode === 'play') { prepOutAt = now; prepEl.classList.add('out'); } else prepEl.hidden = true; }   // 다음 웨이브: 위로 흐려지며 사라진다
  if (prepOutAt && now - prepOutAt > 240) { prepOutAt = 0; prepEl.classList.remove('out'); prepEl.hidden = true; }
  if (on && !prepOutAt) { const h = S.pipe ? waveRecHtml() : ''; if (h !== prepRec) { prepRec = h; prepEl.querySelector('.prr').innerHTML = h; prepEl.classList.toggle('wr', !!h); if (BK.bank != null) bkPaint(); } }   // 사라지는 동안은 그대로
  if (on && pOut && pOut.iv && !pOut.ivGo && pOut.sw && now - pOut.sw > T.bar + 220) { if (now - pOut.t0 < outMsg() - 150) bkInterest(); else { pOut.ivGo = true; bkStop(); } }   // 이자: 카드가 내려온 뒤 동전이 통장으로 (T48-그림)
  const ph = P ? P.phase : '';
  if (ph === prepPh) return;
  const was = prepPh; prepPh = ph;
  if (ph === 'rest' && was === 'wave' && speed === 2 && !spdLock) speedSet(1);   // 잠그지 않은 2배는 그 웨이브까지만
  if (ph === 'wave') {                    // 웨이브 시작: 열려 있던 창과 모드를 닫는다
    pOut = null; elB.classList.remove('rise'); bkStop();
    const was = fOpen();
    meltMode = false; meltAllArm = false; meltSet.clear(); partSwap = null; evoK = -1; swK = -1; swT = null; skK = -1; skSel = null;
    if (was) closeW(); else renderAll();
  } else if (ph === 'rest') {
    if (was === 'wave' && mode === 'play' && !S.over) {   // 웨이브를 막음: 판은 가라앉은 뒤에 바꾼다. iv: 이자 거래로 받은 재화, ch: 도전 웨이브를 막아 건너뛰는 웨이브 수 (S.wn 은 이미 넘어가 있다)
      const r = S.wr && S.wr.done ? S.wr : null, n = Math.max(1, (r ? r.n : S.wn) || 0);
      pOut = { t0: now, n, sw: 0, iv: S.intr && S.intr.n === n ? S.intr.v : 0, ch: r && r.ch ? S.wn + 1 - n : 0 };
      if (pOut.ch) setTimeout(() => { if (pOut && pOut.ch) Snd.play('leap'); }, LEAP.at);
      if (pOut.iv) { const q = C.intrNext(); bkStop(); if (q) BK.bank = q.bank - pOut.iv; }   // 통장 숫자는 동전이 닿을 때까지 이자 전 값 (T48-그림)
    }
    else renderAll();
  }
}
// 인벤토리가 아래에서 살짝 떠오르며 나타난다 (칸마다 조금씩 다른 때에, 위 줄부터). 떠오르는 도중에 다시 그려도 이어지게 지난 시간만큼 당긴다
function invRise() {
  const e = performance.now() - pOut.sw, rm = RM.matches;
  elB.classList.add('rise');
  let ci = 0, ai = 0;
  for (const el of elB.querySelectorAll('.info, .cell, .acts > *')) {
    let d = 0;
    if (rm) d = 0;
    else if (el.classList.contains('cell')) { d = Math.floor(ci / 5) * 50 + hash(ci * 7.3 + 1.1) * 70; ci++; }
    else if (!el.classList.contains('info')) { d = 190 + ai * 40; ai++; }
    el.style.animationDelay = Math.round(d - e) + 'ms';
  }
}
function pause() { if (mode === 'play') { mode = 'pause'; pauseView = ''; helpFrom = ''; optsFrom = ''; confirmDrop = false; renderOverlay(); } }
// 상태를 비우기 전에 무기별 결과와 받은 거래를 챙긴다. slots: 5칸 그대로 (무기, 빈 칸 null, 폐쇄 'closed')
function captureRes(S) {
  const one = (w) => ({ type: w.type, lv: w.lv, evo: !!w.evo, kills: w.kills || 0, dealt: w.dealt || 0 });
  return {
    total: S.dealt || 0, base: { kills: S.base.kills || 0, dealt: S.base.dealt || 0 },
    ws: S.slots.filter(Boolean).map(one).sort((a, b) => b.dealt - a.dealt),
    slots: S.slots.map((w, k) => C.isClosed(k) ? 'closed' : w ? one(w) : null),
    pacts: (S.pacts || []).map(id => C.PACTS[id].name),
  };
}
function gameOver() {
  const S = C.S;
  lastRec = { wave: Math.max(1, S.wn || 0), t: C.playT(), kills: S.kills, lv: S.maxLv, boss: S.bossKills || 0 };   // 플레이 시간 = 웨이브 중에 흐른 시간(정비 시간 제외)
  lastRes = captureRes(S);
  const test = isTest();              // 테스트 게임: 최고 기록을 저장하지 않고 공유 이미지도 만들지 않는다
  newRec = !test && beats(lastRec, best);
  if (newRec) saveBest(lastRec);
  shareReset(); shareDate = new Date();
  mode = 'over'; resetUi(); renderAll(); Snd.play('over');
  if (!test) prepareShare();     // 버튼을 누르기 전에 이미지를 미리 만들어 둔다 (누르는 순간 바로 공유 창을 띄우기 위해)
}
// 처음으로: 앱을 켰을 때 처음 보이는 화면
function goHome() { shareReset(); C.newGame(undefined, 'pipe'); resetUi(); mode = 'start'; renderAll(); Snd.play('tap'); }

/* ---------- 기록 공유 ---------- */
const SHARE_NAME = '도형디펜스-기록.png';
let shareBlob = null, shareFile = null, shareP = null, shareUrl = '', shareShow = false, shareDate = new Date(), shareGen = 0;
function shareReset() {
  shareGen++; shareBlob = null; shareFile = null; shareP = null; shareShow = false;
  if (shareUrl) { try { URL.revokeObjectURL(shareUrl); } catch (e) { /* 무시 */ } shareUrl = ''; }
}
function shareData() {
  const S = C.S, over = mode === 'over' && lastRes && lastRec;
  const rec = over ? lastRec : { wave: Math.max(1, S.wn || 0), t: C.playT(), kills: S.kills, boss: S.bossKills || 0 }, res = over ? lastRes : captureRes(S);
  return { wave: rec.wave, t: rec.t, kills: rec.kills, boss: rec.boss || 0, newRec: over ? newRec : false, slots: res.slots, pacts: res.pacts, date: over ? shareDate : new Date() };
}
const SHARE_FONT = '"Do Hyeon", "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", sans-serif';
function loadSvgImg(svg) {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null);
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  });
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// 1080x1350 PNG. 지금 테마의 색을 쓴다
async function buildShare() {
  const d = shareData(), V = theme.v, W = 1080, H = 1350;
  try { await Promise.race([document.fonts && document.fonts.ready, new Promise(r => setTimeout(r, 400))]); } catch (e) { /* 무시 */ }
  const imgs = await Promise.all(d.slots.map(w => w && w !== 'closed' ? loadSvgImg(icon(w.type, 48)) : null));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = V.bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = V.line; g.lineWidth = 1; g.beginPath();                 // 설계도 모눈
  for (let x = 54; x < W; x += 54) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = 54; y < H; y += 54) { g.moveTo(0, y); g.lineTo(W, y); }
  g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1;
  g.lineWidth = 4; g.strokeStyle = V.line; rrect(g, 36, 36, W - 72, H - 72, 28); g.stroke();
  g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  // 제목
  g.font = '92px ' + SHARE_FONT;
  const a = '도형 ', b = '디펜스', wa = g.measureText(a).width, wb = g.measureText(b).width, x0 = W / 2 - (wa + wb) / 2;
  g.textAlign = 'left'; g.fillStyle = V.ink; g.fillText(a, x0, 150); g.fillStyle = V['accent-ink']; g.fillText(b, x0 + wa, 150);
  g.textAlign = 'center';
  // 웨이브 (가장 크게)
  g.fillStyle = V.dim; g.font = '40px ' + SHARE_FONT; g.fillText('웨이브', W / 2, 262);
  g.fillStyle = V.ink; g.font = '250px ' + SHARE_FONT; g.fillText(String(d.wave), W / 2, 486);
  if (d.newRec) {
    g.font = '40px ' + SHARE_FONT;
    const label = '최고 기록', tw = g.measureText(label).width + 70;
    g.fillStyle = V.accent; rrect(g, W / 2 - tw / 2, 520, tw, 66, 33); g.fill();
    g.fillStyle = V['on-accent']; g.fillText(label, W / 2, 566);
  }
  // 플레이 시간, 처치 (작게)
  [['플레이 시간', fmtTime(d.t)], ['처치', d.kills]].forEach(([lab, v], i) => {
    const x = 70 + i * 480, w = 460;
    g.fillStyle = V.panel; rrect(g, x, 616, w, 128, 18); g.fill(); g.strokeStyle = V.line; g.lineWidth = 3; g.stroke();
    g.textAlign = 'left'; g.fillStyle = V.dim; g.font = '30px ' + SHARE_FONT; g.fillText(lab, x + 24, 658);
    g.textAlign = 'right'; g.fillStyle = V.ink; g.font = '58px ' + SHARE_FONT; g.fillText(String(v), x + w - 24, 722);
  });
  // 무기 5칸
  g.textAlign = 'left'; g.fillStyle = V.dim; g.font = '32px ' + SHARE_FONT; g.fillText('무기', 74, 800);
  d.slots.forEach((w, k) => {
    const y = 816 + k * 74, h = 64;
    g.fillStyle = w && w !== 'closed' ? V.panel : 'rgba(128,128,128,.08)'; rrect(g, 70, y, 940, h, 14); g.fill();
    g.strokeStyle = V.line; g.lineWidth = 2.5; if (!w || w === 'closed') g.setLineDash([10, 8]); g.stroke(); g.setLineDash([]);
    g.textBaseline = 'middle';
    g.fillStyle = V.dim; g.font = '28px ' + SHARE_FONT; g.textAlign = 'left'; g.fillText(String(k + 1), 92, y + h / 2 + 1);
    if (w === 'closed') { g.fillText('폐쇄된 칸', 190, y + h / 2 + 1); g.strokeStyle = V.dim; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(138, y + 20); g.lineTo(158, y + 44); g.moveTo(158, y + 20); g.lineTo(138, y + 44); g.stroke(); }
    else if (!w) g.fillText('빈 칸', 190, y + h / 2 + 1);
    else {
      const im = imgs[k];
      if (im) g.drawImage(im, 130, y + 8, 48, 48); else { g.fillStyle = C.WEAPONS[w.type].color; g.beginPath(); g.arc(154, y + h / 2, 18, 0, 7); g.fill(); }
      g.font = '36px ' + SHARE_FONT; g.fillStyle = C.WEAPONS[w.type].color; g.fillText(C.WEAPONS[w.type].name, 196, y + h / 2 + 1);
      g.fillStyle = V['accent-ink']; g.font = '38px ' + SHARE_FONT; g.fillText(lvTxt(w), 470, y + h / 2 + 1);
      g.textAlign = 'right'; g.font = '34px ' + SHARE_FONT;
      const dv = fmt(w.dealt), dw = g.measureText(dv).width;
      g.fillStyle = V.ink; g.fillText(dv, 984, y + h / 2 + 1);
      g.fillStyle = V.dim; g.font = '24px ' + SHARE_FONT; g.fillText('피해', 984 - dw - 12, y + h / 2 + 1);
    }
    g.textBaseline = 'alphabetic';
  });
  // 거래
  g.textAlign = 'left'; g.fillStyle = V.dim; g.font = '32px ' + SHARE_FONT; g.fillText('거래', 74, 1228);
  g.fillStyle = V.ink; g.font = '30px ' + SHARE_FONT;
  const txt = d.pacts.length ? d.pacts.join(' · ') : '없음', lines = []; let cur = '';
  for (const wd of txt.split(' ')) { if (cur && g.measureText(cur + ' ' + wd).width > 820) { lines.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd; }
  lines.push(cur);
  lines.slice(0, 2).forEach((ln, i) => g.fillText(ln, 170, 1228 + i * 40));
  // 날짜
  const dt = d.date;
  g.textAlign = 'center'; g.fillStyle = V.dim; g.font = '30px ' + SHARE_FONT;
  g.fillText(dt.getFullYear() + '.' + String(dt.getMonth() + 1).padStart(2, '0') + '.' + String(dt.getDate()).padStart(2, '0'), W / 2, 1310);
  return new Promise((res, rej) => c.toBlob(bl => bl ? res(bl) : rej(new Error('toBlob')), 'image/png'));
}
function prepareShare() {
  const gen = shareGen;
  shareP = buildShare().then(bl => {
    if (gen !== shareGen) return null;
    shareBlob = bl;
    try { shareFile = new File([bl], SHARE_NAME, { type: 'image/png' }); } catch (e) { shareFile = null; }
    return bl;
  }).catch(() => null);
}
function shareDownload() {
  if (!shareBlob) return say('이미지를 만들지 못했습니다.', true);
  let framed = true;                 // 다른 페이지 안에 끼워진 화면(아티팩트 등)에서는 내려받기가 막히므로 이미지를 바로 보여 준다
  try { framed = window.self !== window.top; } catch (e) { framed = true; }
  if (framed) return shareView();
  try {
    const a = document.createElement('a');
    if (!('download' in a)) throw new Error('no download');
    if (!shareUrl) shareUrl = URL.createObjectURL(shareBlob);
    a.href = shareUrl; a.download = SHARE_NAME; a.style.display = 'none';
    document.body.appendChild(a); a.click(); a.remove();
    say('이미지를 저장했습니다.');
  } catch (e) { shareView(); }
}
function shareView() {            // 마지막 방법: 이미지를 화면에 띄우고 길게 눌러 저장하게 한다
  if (!shareBlob) return say('이미지를 만들지 못했습니다.', true);
  if (!shareUrl) shareUrl = URL.createObjectURL(shareBlob);
  shareShow = true; renderOverlay();
}
// 누르는 순간 바로 navigator.share를 부른다 (미리 만들어 둔 파일 사용: 비동기 대기가 끼면 일부 브라우저가 공유를 막는다)
function doShare() {
  const f = shareFile;
  if (!f) { say(shareP ? '이미지를 만드는 중입니다. 잠시 뒤 다시 눌러 주세요.' : '이미지를 만들지 못했습니다.', true); return; }
  let can = false;
  try { can = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { can = false; }
  if (!can) return shareDownload();
  let p;
  try { p = navigator.share({ files: [f], title: '도형 디펜스', text: `웨이브 ${lastRec ? lastRec.wave : Math.max(1, C.S.wn || 0)} · 플레이 시간 ${fmtTime(lastRec ? lastRec.t : C.playT())} · 처치 ${lastRec ? lastRec.kills : C.S.kills}` }); } catch (e) { return shareDownload(); }
  Promise.resolve(p).catch((e) => { if (e && e.name === 'AbortError') return; shareDownload(); });
}
const BASE_ONLY = '기지 파츠는 기지에만 달 수 있습니다.', WPN_ONLY = '무기 파츠는 무기 칸에만 달 수 있습니다.';
const ONE_MSG = '이 파츠는 무기마다 하나만 달 수 있습니다.', ONE_BASE = '이 파츠는 기지에 하나만 달 수 있습니다.';
const wsNames = (id) => C.PARTS[id].ws.map((t) => C.WEAPONS[t].name).join('·');
const typeMsg = (id) => `${wsNames(id)}에만 달 수 있습니다.`;   // 듣는 무기가 정해진 파츠 (T33c, core partOn)   // 도박사의 주사위 (T17q, core partDup)
const oneDup = (i, k, pk) => { const it = C.S.inv[i], w = C.S.slots[k]; return !!(it && w && it.kind === 'p' && C.partDup(w, it.id, pk)); };
function askPartSwap(i, k) { partSwap = { i, k, sel: -1 }; pswapAt = performance.now(); sel = null; msg = ''; renderAll(); }
// 대장간 열기: 무기 탭(k 번 무기), 기지 탭, 용해로 탭. 다음에 대장간 버튼을 누르면 마지막 탭으로 열린다
function openW(k) { augOpen = false; wmodal = k; bmodal = false; wpick = -1; wpickNew = -1; lastUp = null; msg = ''; sel = null; confirmDrop = false; meltMode = false; meltAllArm = false; meltSet.clear(); fTab = 'w'; fK = k; renderAll(); }
function openB() { augOpen = false; bmodal = true; wmodal = -1; wpick = -1; wpickNew = -1; lastUp = null; msg = ''; sel = null; confirmDrop = false; meltMode = false; meltAllArm = false; meltSet.clear(); fTab = 'b'; renderAll(); }
function openM() { augOpen = false; meltMode = true; wmodal = -1; bmodal = false; wpick = -1; wpickNew = -1; lastUp = null; msg = ''; sel = null; confirmDrop = false; meltAllArm = false; meltSet.clear(); fTab = 'm'; renderAll(); }
function openForge(t) {
  const S = C.S, k = fK >= 0 && S.slots[fK] ? fK : S.slots.findIndex(Boolean);
  if (t === 'm') openM(); else if (t === 'b' || k < 0) openB(); else openW(k);
}
function closeW() { augOpen = false; wmodal = -1; bmodal = false; wpick = -1; wpickNew = -1; msg = ''; meltMode = false; meltAllArm = false; meltSet.clear(); last = 0; renderAll(); }
function upgradeFail(r, t) {   // t: 무기 또는 기지. 필요한 개수는 규칙 쪽 계산을 그대로 쓴다 (진화한 무기는 비용이 다르다)
  if (r.reason === 'shards') say(`강화 조각이 부족합니다. ${fmtInt(C.upgradeInfo(t).cost)}개가 필요합니다.`, true);
  else if (r.reason === 'max') say('이미 최대 강화입니다.', true);
  updateWInfo();
}
// 생성 한 번. h: 꾹 누르기 반복 중이면 그 상태 (알림은 holdSay 가 한 줄로 합치고, 소리는 짧게, 꽝 연출은 생략한다)
function doGen(h) {
  const S = C.S, pre = S.inv.slice();
  legendMark();
  const r = C.generate();
  if (!r.ok) {
    if (h || r.reason === 'busy') return r;
    if (r.reason === 'ban') say(`유물 거래: ${r.n}웨이브 뒤부터 생성할 수 있습니다.`, true);
    else if (r.reason === 'gold') say(`재화가 부족합니다. ◆ ${C.genPay()}이 필요합니다.`, true);
    else if (r.reason === 'full') say('인벤토리가 가득 찼습니다. 장착하거나 버려서 칸을 비우세요.', true);
    return r;
  }
  const it = r.item;
  if (r.miss) { Snd.play(h ? 'hfail' : 'fail'); renderBottom(); if (!h) { missFx($('#genBtn')); say('<b>꽝!</b> 아무것도 나오지 않았습니다.', true); } return r; }
  Snd.play(h ? 'hgen' : 'gen');
  const nc = S.inv.findIndex((x, i) => x !== pre[i]);
  if (!h || nc >= 0) { newCell = nc; setTimeout(() => { if (newCell === nc) newCell = -1; }, 500); }   // 반복 중 조각이면 앞서 생긴 칸의 반짝임을 끊지 않는다
  if (it.kind === 'p' && it.g === 3) legSeen.add(it);   // 전설 폭발은 gradeFx 가 연출 끝에 낸다
  renderBottom(); r.leg = legendScan();
  if (it.kind === 'p' && it.g >= 2 && nc >= 0) { gradeFx(nc, it.g, $('#genBtn')); if (it.g === 3) r.leg++; }
  if (it.kind === 's') { pulseUp(); shardFx(it.n); }
  if (h) return r;
  if (it.kind === 'w') say(`획득: <b style="color:${C.WEAPONS[it.type].color}">${C.WEAPONS[it.type].name}</b> (무기)`);
  else if (it.kind === 'p') say('획득: ' + (isBasePart(it) ? '<b class="btag">기지 파츠</b> ' : '') + partLine(it));
  else say(`획득: <b>강화 조각 ${it.n}개</b>`);
  return r;
}
function doUpgrade(k, h) {   // h: 꾹 누르기 반복 중 (실패는 칩을 흔들지 않고, 도박사 알림은 합친 줄에 맡긴다)
  const S = C.S, w = S.slots[k]; if (!w) return null;
  const r = C.upgrade(k);
  if (!r.ok) { if (!h) upgradeFail(r, w); return r; }
  Snd.play(h ? (r.success ? 'hok' : 'hfail') : (r.success ? 'ok' : 'fail'));
  msg = '';
  renderWeapons(); renderBottom();
  if (wmodal >= 0) { if (!h || r.success) lastUp = { ok: r.success, at: performance.now() }; }
  else {
    burstAt(elW.querySelector(`[data-slot="${k}"]`), r.success, r.lv, r.drop, r.evo);
  }
  if (S.pendingAug) { augSel = -1; augRep = -1; augSkip = false; }
  renderOverlay();
  if (r.point) skPointFx(k);   // 진화한 무기가 포인트를 받으면 짧은 연출 뒤에 스킬 창이 열린다
  if (r.drop && !r.devo && !h) { say(`강화 실패. 도박사의 대가로 단계가 1 내려갔습니다. (${r.evo ? '★' : ''}+${r.lv})`, true); updateWInfo(); }
  drainEvq();
  return r;
}
/* ---------- 스킬 포인트를 받은 순간 (T14a): 짧은 연출 뒤에 스킬 창 ----------
   대장간 무기 칩에서 작은 별빛 몇 개가 번지며 떠올라, 옅은 꼬리를 끌며 스킬 버튼으로 흘러 들어간다. 버튼은 별이 닿을 때 한 번 밝아진다.
   그동안은 누름을 받지 않고(연타가 다음 강화로 새지 않게), 창이 뜬 뒤 0.4초와 그 전에 시작한 누름은 찍기·노드를 받지 않는다.
   움직임 줄이기면 별 없이 버튼만 밝아지고 창은 흐려지기만 한다. 별은 따로 둔 캔버스에 그린다 (대장간 창 위, 실제 시간 기준) */
const SKFX = { D: 0.7, Dq: 0.45, n: 6, lock: 400 };   // 길이(초), 움직임 줄이기 길이, 별 수, 창이 뜬 뒤 막는 시간(ms)
let skCv = null;
function skPointFx(k) {
  const S = C.S, w = S.slots[k]; if (!w) return;
  const rm = RM.matches, D = rm ? SKFX.Dq : SKFX.D, fx = skFx = { w, S, t0: performance.now(), D };
  Snd.play('skill');
  const btn = elO.querySelector('[data-act="skOpen"]'), at = rm ? 0 : D * 0.7;   // 버튼이 밝아지는 때 = 첫 별이 닿을 때
  if (btn) { btn.style.setProperty('--skd', at.toFixed(2) + 's'); btn.classList.add('skglow'); }
  const src = elO.querySelector(`[data-fw="${k}"]`) || elW.querySelector(`[data-slot="${k}"]`);
  if (!rm && src && btn) skStars(fx, src, btn);
  setTimeout(() => skFxEnd(fx), D * 1000);
}
function skFxEnd(fx) {
  if (skFx !== fx) return;
  if (ptrs.size && performance.now() - fx.t0 < 3000) { setTimeout(() => skFxEnd(fx), 50); return; }   // 손가락이 닿아 있으면 뗄 때까지 창을 바꾸지 않는다 (신호가 끊겨도 3초 뒤에는 연다)
  skFx = null;
  const S = C.S, k = S === fx.S ? S.slots.indexOf(fx.w) : -1;
  if (k < 0 || !fx.w.evo || S.over || mode === 'over') return;
  skK = k; skSel = null; skBr = -1; skOv = -1; skIntro = true;
  Snd.play('aug'); renderOverlay();
}
const skLock = (ev) => performance.now() - skOpenAt < SKFX.lock || (ev.detail > 0 && downAt < skOpenAt);
function skStars(fx, src, dst) {
  if (!skCv) { skCv = document.createElement('canvas'); skCv.id = 'skFxCv'; $('#app').appendChild(skCv); }
  const a = $('#app').getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), W = a.width, H = a.height;
  skCv.width = Math.round(W * dpr); skCv.height = Math.round(H * dpr); skCv.hidden = false;
  const g = skCv.getContext('2d'), rs = src.getBoundingClientRect(), rd = (dst.querySelector('.fl') || dst).getBoundingClientRect();
  const box = elO.firstElementChild ? elO.firstElementChild.getBoundingClientRect() : a;   // 버튼이 창 아래로 스크롤돼 안 보이면 창의 보이는 아래 끝으로
  const tx = rd.left - a.left + 8, ty = Math.min(rd.top + rd.height / 2, box.bottom - 14) - a.top;
  const sx = rs.left - a.left + rs.width / 2, sy = rs.top - a.top + rs.height * 0.42;
  const L = theme.scheme === 'light', col = theme.v.accent, core = L ? col : '#ffffff', sd = (fx.t0 % 997) / 997;
  const mid = (box.left + box.right) / 2 - a.left, side = Math.abs(mid - sx) < 40 ? 0 : Math.sign(mid - sx);   // 곡선은 창 안쪽으로 휜다 (가운데 칩이면 양쪽으로 나뉜다)
  const P = [];
  for (let i = 0; i < SKFX.n; i++) {          // 위쪽 부채꼴로 흩어졌다가 저마다 조금 다른 곡선으로 버튼에 모인다
    const h1 = hash(sd * 13 + i * 3.7), h2 = hash(sd * 7 + i * 1.3), h3 = hash(sd * 3 + i * 5.1);
    const an = -Math.PI / 2 + (i / (SKFX.n - 1) - 0.5) * 2.3 + (h1 - 0.5) * 0.45, sp = rs.width * (0.4 + 0.45 * h2);
    P.push({ x0: sx + (h3 - 0.5) * rs.width * 0.45, y0: sy + (h1 - 0.5) * rs.height * 0.3, dx: Math.cos(an) * sp, dy: Math.sin(an) * sp * 0.8 - 5,
      s: 3.4 + 2.4 * h2, dl: 0.09 * h3, bend: (side || (i % 2 ? 1 : -1)) * (22 + 70 * hash(sd * 5 + i * 2.9)), rot: h2 * 6.28, spin: (h1 - 0.5) * 7, tw: h3 * 6.28 });
  }
  const RISE = 0.24, FLY = 0.27;              // 떠오름, 날아감 (초)
  const pos = (p, t) => {                     // t 초 뒤의 자리와 진행 (b: 날아감 0..1), 아직이면 null
    const u = t - p.dl; if (u < 0) return null;
    const r = Math.min(1, u / RISE), e = 1 - (1 - r) * (1 - r), x1 = p.x0 + p.dx * e, y1 = p.y0 + p.dy * e + Math.sin(u * 9 + p.tw) * 1.2;
    if (u <= RISE) return { x: x1, y: y1, b: 0, r };
    const b = Math.min(1, (u - RISE) / FLY), f = b * b * (2.2 - 1.2 * b);   // 처음엔 천천히, 갈수록 빨리 빨려 든다
    const ex = p.x0 + p.dx, ey = p.y0 + p.dy, cx = ex + (tx - ex) * 0.35 + p.bend, cy = ey + (ty - ey) * 0.35, q = 1 - f;   // 버튼은 칩 아래에 있으니 옆으로 부풀린다 (+ 오른쪽)
    return { x: q * q * ex + 2 * q * f * cx + f * f * tx, y: q * q * ey + 2 * q * f * cy + f * f * ty, b, r: 1 };
  };
  const star = (x, y, s, rot, c, al) => {     // 네 갈래 별 (가로세로 조금 다르게, 천천히 돈다)
    g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = rgba(c, al); g.beginPath();
    g.moveTo(0, -s * 1.15); g.quadraticCurveTo(0, 0, s, 0); g.quadraticCurveTo(0, 0, 0, s * 1.15); g.quadraticCurveTo(0, 0, -s, 0); g.quadraticCurveTo(0, 0, 0, -s * 1.15); g.fill(); g.restore();
  };
  const halo = (x, y, r, al) => {
    if (r <= 0 || al <= 0) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, al)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  };
  const T = fx.D + 0.12;
  const draw = () => {
    const t = (performance.now() - fx.t0) / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (t >= T || skFx !== fx && t > fx.D) { skCv.hidden = true; return; }
    const c0 = Math.min(1, t / 0.32);         // 칩에서 서서히 번지는 빛
    halo(sx, sy, rs.width * (0.35 + 0.5 * c0), (L ? 0.3 : 0.38) * Math.sin(Math.PI * c0));
    let land = -1;                            // 가장 먼저 닿은 별의 때: 버튼 쪽에 옅은 빛이 번진다
    for (const p of P) { const u = t - p.dl - RISE - FLY; if (u >= 0) land = Math.max(land, u); }
    if (land >= 0) { const v = Math.min(1, land / 0.22); halo(tx, ty, 14 + 16 * v, (L ? 0.32 : 0.42) * (1 - v)); }
    g.lineCap = 'round';
    for (const p of P) {
      const h = pos(p, t); if (!h || h.b >= 1) continue;
      const fade = Math.min(1, (t - p.dl) / 0.08) * (1 - Math.pow(h.b, 5)), sz = p.s * (0.35 + 0.65 * h.r) * (1 - 0.55 * h.b * h.b) * (0.88 + 0.12 * Math.sin(t * 34 + p.tw));
      let px = h.x, py = h.y, len = 0;        // 꼬리: 지나온 자리를 시간으로 되짚어 가늘고 옅게 (넓고 옅은 빛 위에 가는 선). 빨라져도 60px 까지만
      for (let j = 1; j <= 10 && len < 60; j++) {
        const o = pos(p, t - j * 0.013); if (!o) break;
        len += Math.hypot(o.x - px, o.y - py);
        const k = 1 - j / 11;
        g.strokeStyle = rgba(col, (L ? 0.16 : 0.14) * fade * k); g.lineWidth = sz * 2.2 * k;
        g.beginPath(); g.moveTo(px, py); g.lineTo(o.x, o.y); g.stroke();
        g.strokeStyle = rgba(L ? col : core, (L ? 0.6 : 0.5) * fade * k * k); g.lineWidth = Math.max(0.7, sz * 0.6 * k);
        g.stroke(); px = o.x; py = o.y;
      }
      halo(h.x, h.y, sz * 3.6, (L ? 0.32 : 0.38) * fade);
      star(h.x, h.y, sz, p.rot + p.spin * t, core, 0.95 * fade);
      if (L) star(h.x, h.y, sz * 0.45, p.rot + p.spin * t, '#ffffff', 0.8 * fade);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
function doBaseUpgrade(h) {
  const S = C.S, b = S.base;
  const r = C.upgradeBase();
  if (!r.ok) { if (!h) upgradeFail(r, b); return r; }
  Snd.play(h ? (r.success ? 'hok' : 'hfail') : (r.success ? 'ok' : 'fail'));
  msg = '';
  renderBottom();
  if (bmodal) { if (!h || r.success) lastUp = { ok: r.success, at: performance.now() }; }
  else {
    burstAt($('#forgeBtn'), r.success, r.lv, r.drop);
  }
  if (S.pendingAug) { augSel = -1; augRep = -1; augSkip = false; }
  renderOverlay();
  if (r.drop && !h) { say(`강화 실패. 도박사의 대가로 기지 단계가 1 내려갔습니다. (+${r.lv})`, true); updateWInfo(); }
  return r;
}
/* ---------- 꾹 누르기 연속 (T14c) ----------
   생성·대장간 무기 강화·기지 강화 버튼(data-hold)을 0.35초 누르고 있으면 반복한다: 처음 초당 4번, 1.5초 뒤 초당 10번.
   손을 떼거나 더 할 수 없으면(재화·조각 부족, 인벤토리 가득, 최대 강화, 증강·스킬 창) 멈추고, 다시 하려면 손을 뗐다 눌러야 한다.
   반복이 있었던 누름은 손을 뗄 때 오는 click 을 버린다. 결과는 알림 한 줄로 합친다(holdSay). 짧게 누르면 지금처럼 click 으로 한 번.
   누르는 동안 그 버튼은 다시 만들지 않는다: 그 버튼이 든 화면은 holdKeep 이 제자리에서 고치고, 버튼이 없어지는 갱신(증강 창 등)은 손을 뗀 뒤에 그린다.
   알게 하는 표현(글 없이, 테마 강조색): ① 누르면 버튼 안 아래에서 옅은 빛이 차오르고 짧게 떼면 스르르 빠진다. 가득 차면 작은 반짝임과 함께 반복하며
   빛이 흐르고(빨라지면 빨리) 귀퉁이에 횟수. ② 같은 버튼을 3초 안에 6번 이상 짧게 누르고 잠깐 멈추면 손가락 시범(1.5초 두 번, 실행은 안 함).
   꾹 누르기로 반복을 한 번 하면 저장(HOLD_KEY)하고 ②는 다시 안 뜬다. 아직이면 정비마다 한 번, 한 판에 세 번까지.
   움직임 줄이기: ① 빛이 차는 것만(흐름·반짝임 없음), ② 손가락이 흐려지며 나타났다 사라지기만 */
const HOLD = { wait: 350, i1: 250, i2: 100, fast: 1500, slip: 18, legend: 600, tapN: 6, tapT: 3000, demoGap: 550, demoMax: 3, demoT: 1.5 };
const HOLD_KEY = 'shape-defense-hold';
let holdKnown = false;
try { holdKnown = localStorage.getItem(HOLD_KEY) === '1'; } catch (e) { /* 저장소를 못 쓰는 환경 */ }
let hold = null;      // 누르고 있는 버튼 {act, btn, id, x0, y0, t0, run(반복을 시작한 때), next, stop, n(한 횟수), s(합친 결과), lv0, why, dirty}
let holdEat = 0;      // 이 시각까지 오는 click 하나를 버린다 (반복이 있었던 누름을 뗄 때)
let hkv = null;       // 버튼 안의 빛 {act, el, p, a, w, ph, sp, bump, cnt, cntAt, last}. 손을 뗀 뒤에도 빠질 때까지 남는다
let hkDemo = null;    // 손가락 시범 {act, t0, el, fg, halo, kill, k, ph, p}
let hkTaps = [], hkTapAct = '', hkTimer = 0, demoN = 0, demoWn = -1, hkRaf = 0, hkLayer = null;
const holdTarget = (act) => { const S = C.S; return !S ? null : act === 'wup' ? (wmodal >= 0 ? S.slots[wmodal] : null) : act === 'bup' ? S.base : null; };
const holdOverlayOk = () => { const S = C.S; return mode === 'play' && !!S && !S.pendingAug && !S.pendingPact && !partSwap && skK < 0 && evoK < 0 && swK < 0 && !meltMode && wpick < 0 && (hold.act === 'wup' ? wmodal >= 0 && !bmodal : hold.act === 'bup' && bmodal); };
// 지금 그 버튼을 한 번 더 할 수 있는가: undefined 면 됨, 아니면 멈추는 까닭 ('' 은 알림에 붙이지 않음)
function holdWhy(act) {
  const S = C.S;
  if (!S || mode !== 'play' || S.over || S.pendingAug || S.pendingPact || skFx || prepWave()) return '';
  if (act === 'gen') {
    if (sel || fOpen() || partSwap || skK >= 0 || evoK >= 0 || swK >= 0) return '';
    if (C.goldCount() < C.genPay()) return '재화 부족';
    if (C.freeSlot() < 0) return '인벤토리 가득';
    return undefined;
  }
  const t = holdTarget(act);
  if (!t || (act === 'wup' && bmodal) || (act === 'bup' && !bmodal) || wpick >= 0 || partSwap || skK >= 0 || evoK >= 0 || swK >= 0 || meltMode) return '';
  const u = C.upgradeInfo(t);
  if (u.max) return '최대 강화';
  if (u.have < u.cost) return '조각 부족';
  return undefined;
}
function holdStart(b, ev) {
  const now = performance.now(), act = b.dataset.hold, t = holdTarget(act);
  hold = { act, btn: b, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, t0: now, run: 0, next: 0, stop: false, n: 0, s: { sh: 0, p: 0, lg: 0, x: 0 }, lv0: t ? t.lv : 0, why: '', dirty: false };
  hkAttach(act, b); hkv.cnt = 0; hkv.cntAt = 0;
  hkLoop();
}
function holdRun(now) {
  const h = hold;
  if (h.stop) return;
  if (!h.run) {
    if (now - h.t0 < HOLD.wait) return;
    if (holdWhy(h.act) !== undefined) { h.stop = true; return; }   // 그새 할 수 없게 됨: 반복하지 않고, 뗄 때의 click 이 지금처럼 알린다
    h.run = h.next = now;
    if (!holdKnown) { holdKnown = true; try { localStorage.setItem(HOLD_KEY, '1'); } catch (e) { /* 무시 */ } }
    Snd.play('hrun'); hkSpark();
  }
  for (let k = 0; k < 3 && !h.stop && now >= h.next; k++) holdStep(now);
  if (now - h.next > 250) h.next = now;   // 오래 멈춘 프레임 뒤에 몰아서 하지 않는다
}
function holdStep(now) {
  const h = hold, why = holdWhy(h.act);
  if (why !== undefined) { holdStop(why); return; }
  h.n++;
  let wait = now - h.run < HOLD.fast ? HOLD.i1 : HOLD.i2;
  if (h.act === 'gen') {
    const r = doGen(h);
    if (r.ok) {
      if (r.miss) h.s.x++;
      else if (r.item.kind === 's') h.s.sh += r.item.n;
      else { h.s.p++; if (r.leg) { h.s.lg += r.leg; wait += HOLD.legend; } }   // 전설 파츠: 잠깐 멈춰 칸의 금빛을 보여 준다
    }
  } else {
    const r = h.act === 'wup' ? doUpgrade(wmodal, h) : doBaseUpgrade(h);
    if (r && r.devo) h.why = '';
  }
  h.next += wait;
  if (hkv && hkv.act === h.act) { hkv.bump = 1; hkv.cnt = h.n; }
  if (C.S && C.S.pendingAug) {   // 증강 차례(T17a): 반복을 끝내고 증강 창을 바로 띄운다. 손을 뗄 때의 click 은 버려 증강이 눌리지 않게 한다
    holdSay(h); h.stop = true; hold = null; holdEat = performance.now() + 1e9;
    hkLoop(); renderAll();
    return;
  }
  const w2 = holdWhy(h.act);
  if (w2 !== undefined) holdStop(w2); else holdSay(h);
}
function holdStop(why) { const h = hold; if (!h || h.stop) return; h.stop = true; h.why = why || ''; if (h.n) holdSay(h); }
function holdSay(h) {
  let t;
  if (h.act === 'gen') {
    const p = [];
    if (h.s.sh) p.push(`조각 +${fmtInt(h.s.sh)}`);
    if (h.s.p) p.push(`파츠 ${h.s.p}` + (h.s.lg ? ` (<span class="g3">전설 ${h.s.lg}</span>)` : ''));
    if (h.s.x) p.push(`꽝 ${h.s.x}`);
    t = `<b>생성 ${h.n}번</b>` + (p.length ? ': ' + p.join(', ') : '');
  } else {
    const tg = holdTarget(h.act), d = tg ? tg.lv - h.lv0 : 0;
    t = `<b>강화 ${h.n}번</b>: ${d < 0 ? '−' + (-d) : '+' + d}`;
  }
  if (h.why) t += ' · ' + h.why;
  say(t, false, 2600);
  if (h.act !== 'gen') updateWInfo();
}
function holdEnd(cancel) {
  const h = hold; if (!h) return;
  hold = null;
  const now = performance.now();
  if (h.run) {
    holdEat = now + 800;
    if (!h.dirty) setTimeout(() => { if (!hold && C.S && mode === 'play') { if (h.act === 'gen') renderBottom(); else renderOverlay(); } }, 380);   // 누르는 동안 남겨 둔 정리(최대 강화의 disabled 등)를 빛이 빠진 뒤에
  } else if (!h.stop && !cancel) hkTap(h.act, now);
  if (h.dirty) setTimeout(renderAll, 0);    // 미뤄 둔 화면(증강 창 등): 뗄 때의 click 이 지나간 뒤에
  hkLoop();
}
window.addEventListener('pointerdown', (ev) => {
  holdEat = 0; clearTimeout(hkTimer);
  if (hkDemo && !hkDemo.kill) hkDemo.kill = performance.now();   // 시범은 아무 데나 누르면 흐려지며 사라진다
  if (hold) { if (ev.pointerId !== hold.id) holdStop(''); return; }   // 다른 손가락이 닿으면 반복을 멈춘다
  const b = ev.target.closest && ev.target.closest('[data-hold]');
  if (!b || b.disabled || (ev.pointerType === 'mouse' && ev.button !== 0) || holdWhy(b.dataset.hold) !== undefined) return;
  holdStart(b, ev);
}, true);
window.addEventListener('pointermove', (ev) => {
  const h = hold; if (!h || ev.pointerId !== h.id || h.stop) return;
  if (Math.hypot(ev.clientX - h.x0, ev.clientY - h.y0) > HOLD.slip) { if (h.run) holdStop(''); else h.stop = true; }   // 손가락이 미끄러지면 멈춤
}, true);
window.addEventListener('pointerup', (ev) => { if (hold && ev.pointerId === hold.id) holdEnd(false); }, true);
window.addEventListener('pointercancel', (ev) => { if (hold && ev.pointerId === hold.id) holdEnd(true); }, true);
$('#app').addEventListener('contextmenu', (ev) => { if (ev.target.closest && ev.target.closest('[data-hold]')) ev.preventDefault(); });   // 길게 누르기 메뉴를 막는다
// 짧게 누른 것을 센다: 같은 버튼을 3초 안에 6번 넘게 두드리고 잠깐 멈추면 손가락 시범
function hkTap(act, now) {
  if (holdKnown || demoN >= HOLD.demoMax) return;
  if (hkTapAct !== act) { hkTapAct = act; hkTaps = []; }
  hkTaps.push(now);
  while (hkTaps.length && now - hkTaps[0] > HOLD.tapT) hkTaps.shift();
  clearTimeout(hkTimer);
  if (hkTaps.length >= HOLD.tapN) hkTimer = setTimeout(() => demoStart(act), HOLD.demoGap);
}
// 보이는 그 버튼 (다른 창에 가려져 있으면 없음)
function hkBtn(act) {
  const b = document.querySelector(`[data-hold="${act}"]`); if (!b) return null;
  const r = b.getBoundingClientRect(); if (!r.width || !r.height) return null;
  const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return e && b.contains(e) ? b : null;
}
function hkLoop() { if (!hkRaf) hkRaf = requestAnimationFrame(hkFrame); }
function hkFrame() {
  hkRaf = 0;
  const now = performance.now();
  if (hold) holdRun(now);
  if (hkDemo) demoFrame(now);
  if (hkv) hkDraw(now);
  if (hold || hkv || hkDemo) hkLoop();
}
// 버튼 안의 빛: 차오르는 빛(.hkfl), 흐르는 빛 둘(.hkw), 귀퉁이 횟수(.hkn). 버튼 글자 뒤에 깔린다 (style.css [data-hold])
function hkAttach(act, b) {
  if (hkv && hkv.act !== act) { hkv.el.remove(); hkv = null; }
  if (!hkv) {
    const el = document.createElement('i'); el.className = 'hkfx';
    el.innerHTML = '<i class="hkc"><i class="hkfl"></i><i class="hkw"></i><i class="hkw w2"></i></i><i class="hkn"></i>';
    hkv = { act, el, p: 0, a: 0, w: 0, ph: 0, sp: 0, bump: 0, cnt: 0, cntAt: 0, last: performance.now(), shown: '' };
  }
  if (hkv.el.parentNode !== b) b.appendChild(hkv.el);
}
function hkSpark() {   // 빛이 가득 찬 순간: 위쪽 가장자리에서 작은 네 갈래 반짝임 (움직임 줄이기면 없음)
  if (RM.matches || !hkv || !hkv.el.parentNode) return;
  const w = hkv.el.parentNode.clientWidth, s = document.createElement('i');
  s.className = 'hksp'; s.style.left = (w * (0.28 + Math.random() * 0.1)).toFixed(1) + 'px'; s.style.top = '3px';
  s.innerHTML = `<svg viewBox="-10 -10 20 20" width="18" height="18"><path d="M0-9Q0 0 7 0Q0 0 0 9Q0 0-7 0Q0 0 0-9z" fill="currentColor"/></svg>`;
  hkv.el.appendChild(s);
  s.animate([{ transform: 'scale(.2) rotate(-20deg)', opacity: 0 }, { transform: 'scale(1) rotate(8deg)', opacity: 1, offset: 0.35 }, { transform: 'scale(.55) rotate(30deg)', opacity: 0 }],
    { duration: 440, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => s.remove();
}
function hkDraw(now) {
  const v = hkv, dt = Math.min(0.05, (now - v.last) / 1000), rm = RM.matches; v.last = now;
  if (!v.el.isConnected) {                   // 버튼을 다시 만들었다 (짧게 누른 뒤의 click 등): 새 버튼으로 옮겨 이어서 빠진다
    const nb = document.querySelector(`[data-hold="${v.act}"]`);
    if (nb) nb.appendChild(v.el); else { hkv = null; return; }
  }
  const h = hold && hold.act === v.act ? hold : null, d = !h && hkDemo && hkDemo.act === v.act && !hkDemo.kill ? hkDemo : null;
  const ease = (x, to, tau) => x + (to - x) * (1 - Math.exp(-dt / tau));
  let tw = 0, ta = null;
  if (h && !h.stop && !h.run) { v.p = Math.min(1, (now - h.t0) / HOLD.wait); v.a = 1; }
  else if (h && !h.stop) { v.p = 1; ta = 0.65; tw = 1; v.sp = now - h.run < HOLD.fast ? 1.1 : 1.9; }
  else if (d && d.ph === 1) { v.p = d.p; v.a = 1; }
  else if (d && d.ph === 2) { v.p = 1; ta = 0.65; tw = 1; v.sp = 1.3; }
  else v.p = ease(v.p, 0, 0.09);           // 뗐거나 멈춤: 스르르 빠진다
  if (rm) tw = 0;
  v.w = ease(v.w, tw, 0.12); if (ta !== null) v.a = ease(v.a, ta, 0.15);
  v.ph += dt * v.sp; v.bump = Math.max(0, v.bump - dt / 0.18);
  const b = v.el.parentNode, W = b.clientWidth, H = b.clientHeight, st = v.el.style;
  const pv = 1 - Math.pow(1 - v.p, 1.6);   // 처음에 조금 빨리 보이게 (가득 차는 때는 그대로)
  st.setProperty('--hky', (H - (H + 9) * pv).toFixed(1) + 'px');   // 위 끝(옅게 번지는 9px)이 아래에서 버튼 위까지 오른다
  st.setProperty('--hka', Math.min(1, v.a * (0.86 + 0.14 * v.bump)).toFixed(3));
  st.setProperty('--hkw', v.w.toFixed(3));
  const x = (f) => ((-0.5 + 1.55 * (f - Math.floor(f))) * W).toFixed(1) + 'px';
  st.setProperty('--hkx', x(v.ph)); st.setProperty('--hkx2', x(v.ph + 0.5));
  const on = !!h && !!h.run || (!h && v.cnt > 0 && now - v.cntAt < 450);   // 횟수: 반복 중, 그리고 뗀 뒤 잠깐
  if (h && h.run) v.cntAt = now;
  const n = v.el.querySelector('.hkn'), txt = '×' + v.cnt;
  if (on && n.textContent !== txt) {
    n.textContent = txt;
    if (!rm && v.cnt > 1) n.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }
  if (n.classList.contains('on') !== on) n.classList.toggle('on', on);
  if (!h && !d && v.p < 0.004 && v.w < 0.004 && !on && now - v.cntAt > 700) { v.el.remove(); hkv = null; }
}
/* 손가락 시범: 버튼 위로 손가락 그림이 서서히 내려와 꾹 누른 채 머물고, 버튼 안의 빛이 차오른 뒤 작은 + 들이 차례로 튀어 오른다 (1.5초, 두 번).
   손가락 끝은 버튼 가운데에서 조금 오른쪽 아래, 몸통은 오른쪽 위로 비스듬히(가운데 글자를 가리지 않게). 대장간 창 위에도 보이게 따로 둔 층(#hkLayer)에 그린다 */
const FINGER = `<svg viewBox="0 0 30 66" width="36" height="79" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6 0V48a9 9 0 0 0 18 0V0" fill="var(--panel)" stroke="var(--ink)" stroke-width="1.7"/>
  <path d="M10.6 48.5c0 3 1.9 4.9 4.4 4.9s4.4-1.9 4.4-4.9v-3.2c0-.9-.7-1.5-1.5-1.5h-5.8c-.8 0-1.5.6-1.5 1.5z" stroke="var(--ink)" stroke-width="1.2" opacity=".75"/>
  <path d="M9.5 26.5q5.5 2.2 11 0M10 33q5 1.8 10 0" stroke="var(--ink)" stroke-width="1.1" opacity=".5"/></svg>`;
function demoStart(act) {
  const S = C.S;
  if (holdKnown || hold || hkDemo || demoN >= HOLD.demoMax || !S || mode !== 'play' || demoWn === S.wn) return;
  const b = hkBtn(act); if (!b) return;
  demoN++; demoWn = S.wn; hkTaps = [];
  if (!hkLayer) { hkLayer = document.createElement('div'); hkLayer.id = 'hkLayer'; $('#app').appendChild(hkLayer); }
  const el = document.createElement('div'); el.className = 'hkdemo';
  el.innerHTML = `<i class="hkhalo"></i><i class="hkfg">${FINGER}</i>`;
  hkLayer.appendChild(el);
  hkDemo = { act, t0: performance.now(), el, fg: el.querySelector('.hkfg'), halo: el.querySelector('.hkhalo'), kill: 0, k: 0, c: -1, sp: false, ph: 0, p: 0 };
  if (!RM.matches) hkAttach(act, b);
  hkLoop();
}
const DEMO_PL = [0.7, 0.88, 1.02, 1.12, 1.2];   // + 가 튀어 오르는 때 (한 번 안에서, 초)
function demoFrame(now) {
  const d = hkDemo, b = hkBtn(d.act), rm = RM.matches, T = HOLD.demoT;
  if (!b && !d.kill) d.kill = now;
  const u = (now - d.t0) / 1000;
  if (u >= 2 * T || (d.kill && now - d.kill > 180)) { d.el.remove(); hkDemo = null; return; }
  const app = $('#app').getBoundingClientRect();
  if (b) { const r = b.getBoundingClientRect(); Object.assign(d.el.style, { left: (r.left - app.left) + 'px', top: (r.top - app.top) + 'px', width: r.width + 'px', height: r.height + 'px' }); }
  const W = d.el.offsetWidth, H = d.el.offsetHeight, c = Math.floor(u / T), v = u - c * T;
  if (c !== d.c) { d.c = c; d.k = 0; d.sp = false; }
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  let al, dy, sc = 1, pr = 0;                // 손가락: 진하기, 위아래, 크기, 눌림(0..1)
  if (rm) { al = sm(v / 0.3) * (1 - sm((v - 1.2) / 0.25)); dy = 2; }
  else if (v < 0.3) { const e = 1 - Math.pow(1 - v / 0.3, 3); al = e; dy = -18 * (1 - e); }
  else if (v < 1.2) { pr = sm((v - 0.3) / 0.08); al = 1; dy = 2 * pr; sc = 1 - 0.04 * pr; }
  else { const e = sm((v - 1.2) / 0.25); pr = 1 - e; al = 1 - e; dy = 2 - 14 * e; sc = 0.96 + 0.04 * e; }
  if (d.kill) al *= Math.max(0, 1 - (now - d.kill) / 180);
  const tx = W * 0.6, ty = H * 0.58;          // 손가락 끝
  d.fg.style.transform = `translate(${(tx - 18).toFixed(1)}px, ${(ty - 76 + dy).toFixed(1)}px) rotate(24deg) scale(${sc.toFixed(3)})`;   // 끝(18, 76)을 축으로
  d.fg.style.opacity = al.toFixed(3);
  d.halo.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${(0.6 + 0.4 * pr).toFixed(3)})`;
  d.halo.style.opacity = (rm ? 0 : pr * al * 0.9).toFixed(3);
  if (rm) return;
  d.ph = d.kill ? 0 : v < 0.34 ? 0 : v < 0.69 ? 1 : v < 1.25 ? 2 : 0;   // 버튼 안의 빛: 차오름(1) → 흐름(2) → 빠짐(0)
  d.p = Math.min(1, Math.max(0, (v - 0.34) / 0.35));
  if (d.ph === 2 && !d.sp) { d.sp = true; hkSpark(); }
  while (!d.kill && d.k < DEMO_PL.length && v >= DEMO_PL[d.k]) {
    const s = document.createElement('i'); s.className = 'hkpl'; s.textContent = '+';
    s.style.left = (W * (0.2 + 0.07 * d.k) + (hash(d.t0 * 0.01 + d.k * 3.1 + c) - 0.5) * 12).toFixed(1) + 'px'; s.style.top = '2px';
    d.el.appendChild(s);
    s.animate([{ transform: 'translate(-50%, -40%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%, -105%) scale(1.1)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%, -150%) scale(.92)', opacity: 0 }],
      { duration: 560, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => s.remove();
    d.k++;
  }
}
const LOCKED = '잠긴 칸입니다. 잠금이 풀릴 때까지 옮길 수 없습니다.';
const CLOSED = '집중 거래로 폐쇄된 칸입니다. 무기를 넣을 수 없습니다.';
const NO_WEAPON = '무기가 없는 칸입니다. 무기가 있는 칸을 누르세요.';
function equipBasePart(i) { return baseFly(i, elB.querySelector(`[data-inv="${i}"]`)); }
/* 기지 띠를 누름 (j: 누른 파츠 칸, 없으면 -1). 고른 물건을 놓는 곳으로 친다: 기지 파츠는 장착(차 있는 칸이면 교체 창),
   승급석은 승급, 무기 파츠는 거절. 아무것도 안 골랐거나 다른 물건이면 대장간 기지 탭 */
function bandPut(i, j, from) {
  const S = C.S;
  if (j >= 0 && S.base.parts[j]) { askPartSwap(i, 'base'); partSwap.sel = j; renderOverlay(); return false; }   // 차 있는 칸: 그 파츠와 견주는 교체 창
  return baseFly(i, from, j >= 0 ? j : undefined);
}
function bandTap(j) {
  if (!bandOnNow) return;
  const S = C.S, it = sel && sel.from === 'inv' ? S.inv[sel.i] : null;
  if (isBasePart(it)) { bandPut(sel.i, j, elB.querySelector(`[data-inv="${sel.i}"]`)); return; }
  if (it && it.kind === 'p') { say(WPN_ONLY, true); return; }
  if (stoneSel()) {
    const at = { k: 'base', p: j };
    if (j >= 0 && C.promoteInfo(at)) { promOpen(at); return; }
    if (promPick('base')) return;
    say('승급할 수 있는 기지 파츠가 없습니다.', true); return;
  }
  sel = null; Snd.play('tap'); openB();
}
/* 기지 파츠 장착 (T44): from(누른 무기 칸, 인벤토리 칸)에서 기지 띠의 칸으로 파츠가 날아가 딱 맞물린다. from 이 없으면 그 칸에서 바로.
   빈 칸이 없으면 지금처럼 바꿀 파츠 고르기 */
let bandInc = null;                          // 날아오는 중인 기지 파츠 칸 { j, t } (다시 그려도 그 칸은 빈 채로)
function baseFly(i, from, at) {             // at: 넣을 기지 파츠 칸 (없으면 빈 칸)
  const S = C.S, it = S.inv[i]; if (!it) return false;
  const g = it.g, before = S.base.parts.slice(), r0 = from && from.getBoundingClientRect(), r = C.basePut(i, at);
  if (!r.ok) { if (r.reason === 'full') askPartSwap(i, 'base'); else if (r.reason === 'one') say(ONE_BASE, true); return false; }
  const j = S.base.parts.findIndex((p, q) => p && p !== before[q]);
  sel = null; confirmDrop = false; Snd.play('equip');
  const fly = !!r0 && r0.width > 0 && j >= 0 && !RM.matches && bandOnNow;
  if (fly) bandInc = { j, t: performance.now() };
  if (!drag) { renderWeapons(); renderBottom(); }
  if (!fly) { equipFx('base', g, j); return true; }
  const dst = bandEl.querySelector(`[data-bp="${j}"] .bb-ki`), r1 = dst && dst.getBoundingClientRect(), a = $('#app').getBoundingClientRect();
  if (!r1) { bandInc = null; renderBand(); equipFx('base', g, j); return true; }
  const d = document.createElement('div'), sz = r1.width;
  d.className = 'bfly'; d.style.color = GHEX[g];
  d.innerHTML = partIcon(it.id, Math.round(sz));
  Object.assign(d.style, { left: (r1.left - a.left) + 'px', top: (r1.top - a.top) + 'px', width: sz + 'px', height: r1.height + 'px' });
  fxLayer.appendChild(d);
  const dx = r0.left + r0.width / 2 - (r1.left + r1.width / 2), dy = r0.top + r0.height / 2 - (r1.top + r1.height / 2), s0 = Math.min(1.25, Math.max(0.7, r0.height / r1.height));
  const an = d.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${s0})`, opacity: 0.85 },
    { transform: `translate(${dx * 0.42}px, ${dy * 0.42 - 26}px) scale(1.12)`, opacity: 1, offset: 0.5 },
    { transform: 'translate(0, 0) scale(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.4, 0, .25, 1)' });
  const done = () => { d.remove(); if (bandInc && bandInc.j === j) { bandInc = null; renderBand(); } equipFx('base', g, j); };
  an.onfinish = done; an.oncancel = done;
  return true;
}
/* ---------- 승급 창 (승급석, 사용자 2026-12-05) ----------
   승급석을 고르고 파츠나 무기 칸을 누르거나, 파츠의 '승급' 버튼으로 연다. 지금과 승급 뒤를 견주고, 승급하면 두 카드가 하나로 합쳐진다.
   승급석이 남아 또 올릴 수 있으면 다음 등급 비교가 이어진다 */
let prm = null;                             // { k: 파츠를 고르는 무기 칸이나 'base' (바로 열었으면 null), at: 승급할 파츠 자리 (고르는 중이면 null), go: 연출 중, n: 이은 뒤 첫 그리기, t0 }
const PRM = { hit: 520, end: 1380 };        // 카드가 합쳐지는 때, 끝 (ms)
const stoneSel = () => { const it = sel && sel.from === 'inv' ? C.S.inv[sel.i] : null; return !!it && it.kind === 'i' && it.id === 'stone'; };
const promCan = (at) => { const f = C.promoteInfo(at); return !!f && f.have >= f.need; };
const promHolder = (k) => k === 'base' ? C.S.base : C.S.slots[k];
const promAts = (k) => { const h = promHolder(k); return h ? h.parts.map((_, p) => ({ k, p })).filter(a => C.promoteInfo(a)) : []; };   // 그 무기·기지에 달린, 승급할 수 있는 파츠 자리
const promPart = (at) => typeof at === 'number' ? C.S.inv[at] : promHolder(at.k).parts[at.p];
function promOpen(at, k = null) { prm = { k, at, go: 0, n: 0, t0: performance.now() }; msg = ''; Snd.play('tap'); renderOverlay(); }
function promPick(k) {                      // 무기 칸이나 기지: 하나뿐이면 바로 비교 창
  const a = promAts(k); if (!a.length) return false;
  if (a.length === 1) promOpen(a[0]); else promOpen(null, k);
  return true;
}
function promHtml() {
  const at = prm.at, k = at == null ? prm.k : typeof at === 'number' ? null : at.k, h = k == null ? null : promHolder(k);
  const nm = !h ? '인벤토리' : k === 'base' ? `<b class="bcol">기지 +${h.lv}</b>` : `<b style="color:${C.WEAPONS[h.type].color}">${C.WEAPONS[h.type].name} ${lvTxt(h)}</b>`;
  const head = `<div class="wm-head"><div><span class="nm">승급</span><span class="st">${nm}${at == null ? '의 파츠를 고르세요' : ''}</span></div></div>`;
  if (at == null) return `<div class="modal wm prm">${head}<div class="plist">${promAts(k).map(a => partRow(h.parts[a.p], `data-prm="${a.p}"`)).join('')}</div>
    <button type="button" class="btn" data-act="promNo">닫기</button></div>`;
  const p = promPart(at), np = Object.assign({}, p, { g: p.g + 1 }), f = C.promoteInfo(at), ok = f.have >= f.need, a = partItem(p), b = partItem(np, p), nx = prm.n; prm.n = 0;
  return `<div class="modal wm prm${nx ? ' nx' : ''}">${head}
    ${cmpHtml({ lab: '지금', x: a }, { lab: '승급 후', x: b })}
    ${h && k !== 'base' ? statDeltaHtml(h, at.p, np) : ''}
    <div class="evo-cost${ok ? '' : ' short'}">${itemPic({ kind: 'i', id: 'stone' }, 22)}<b>승급석 ${f.need}</b><span>보유 <b>${f.have}</b></span></div>
    <div class="d-acts two"><button type="button" class="btn primary${ok ? '' : ' off'}" data-act="promOk"${ok ? '' : ' disabled'}>승급</button><button type="button" class="btn" data-act="promNo">${prm.k == null ? '닫기' : '뒤로'}</button></div></div>`;
}
function promClose() { prm = null; renderOverlay(); }
function promGo() {
  if (!prm || prm.at == null || prm.go || performance.now() - prm.t0 < 350) return;   // 이어진 창에서 연타가 다음 승급으로 새지 않게
  const m = elO.querySelector('.prm'), { need, have } = C.promoteInfo(prm.at) || {}, r = C.promote(prm.at); if (!r.ok) return;
  legendMark();
  const p = prm; p.go = performance.now(); p.g = r.g;
  if (RM.matches || !m) { Snd.play(r.g === 3 ? 'legend' : 'skill'); return promEnd(); }
  Snd.play('equip'); m.classList.remove('nx'); m.classList.add('go'); promFx(m, need, r.g);
  const hv = m.querySelector('.evo-cost span b'); if (hv) hv.textContent = have - need;
  setTimeout(() => { if (prm === p && p.go) Snd.play(r.g === 3 ? 'legend' : 'skill'); }, PRM.hit);
  const go = p.go; setTimeout(() => { if (prm === p && p.go === go) promEnd(); }, PRM.end);
}
// 승급석이 카드 쪽으로 날아가고, 합쳐진 자리에서 새 등급 색의 빛과 가는 불티가 퍼진다
function promFx(m, need, g) {
  const o = elO.getBoundingClientRect(), c = m.querySelector('.cmp').getBoundingClientRect(), s = m.querySelector('.evo-cost svg').getBoundingClientRect();
  const cx = c.left + c.width / 2 - o.left, cy = c.top + c.height / 2 - o.top, sx = s.left + s.width / 2 - o.left - cx, sy = s.top + s.height / 2 - o.top - cy, R = (a, b) => a + Math.random() * (b - a);
  let h = '<i class="gl"></i>';
  for (let i = 0; i < need; i++) h += `<b style="--x:${sx.toFixed(0)}px;--y:${sy.toFixed(0)}px;--mx:${(sx * .5 + R(-46, 46)).toFixed(0)}px;--my:${(sy * .62 + R(-12, 12)).toFixed(0)}px;animation-delay:${i * 34}ms">${itemPic({ kind: 'i', id: 'stone' }, 22)}</b>`;
  for (let i = 0; i < 18; i++) { const a = (i + R(-.4, .4)) * 20; h += `<s style="--a:${a.toFixed(0)}deg;--r0:${R(34, 60).toFixed(0)}px;--r1:${R(92, 168).toFixed(0)}px;width:${R(5, 15).toFixed(0)}px;animation-delay:${(PRM.hit + R(0, 90)).toFixed(0)}ms"></s>`; }
  const d = document.createElement('div'); d.className = 'prmfx'; d.style.cssText = `left:${cx}px;top:${cy}px;--c:var(--g${g});--hit:${PRM.hit}ms`; d.innerHTML = h; elO.appendChild(d);
}
function promEnd() {
  const p = prm; if (!p || !p.go) return;
  p.go = 0;
  if (promCan(p.at)) { p.n = 1; p.t0 = performance.now(); renderWeapons(); renderBottom(); renderOverlay(); return; }   // 이어서 승급
  const at = p.at, inv = typeof at === 'number'; prm = null;
  if (inv) { newCell = at; setTimeout(() => { if (newCell === at) newCell = -1; }, 500); }
  else if (fOpen()) { wpick = -1; wpickNew = -1; }
  renderAll();
  if (!inv) { if (fOpen()) flashNode(at.p, p.g); else equipFx(at.k, p.g); }
}
function tapInv(i) {                      // 누르면 고르기만 한다. 다른 것을 누르면 이전 선택은 풀린다
  const S = C.S, it = S.inv[i];
  confirmDrop = false; msg = ''; meltAllArm = false;
  if (meltMode) {                          // 대장간의 용해로 탭: 누르면 녹일 물건으로 고르거나 푼다 (몇 개든). 녹이기는 아래 버튼으로
    if (!C.meltable(it)) return say(S.pipe ? '용해로에는 파츠만 넣을 수 있습니다.' : '용해로에는 파츠와 무기만 넣을 수 있습니다.', true);
    if (meltSet.has(i)) meltSet.delete(i); else meltSet.add(i);
    Snd.play('tap'); renderOverlay(); return;
  }
  if (stoneSel() && !prepWave() && C.promoteInfo(i)) return promOpen(i);   // 승급석을 고른 채로 파츠를 누름
  sel = !it || (sel && sel.from === 'inv' && sel.i === i) ? null : { from: 'inv', i };
  if (sel) Snd.play('tap');
  renderWeapons(); renderBottom();
}
// 황금 티켓 사용 (고른 뒤 사용 버튼): 다음 보스가 황금체 (천칭 차례면 그다음)
function useTicketAt(i) {
  const S = C.S, r = C.useTicket(i);
  if (!r.ok) { const m = ITEM_NO[r.reason]; if (m) say(m, true); return; }
  sel = null; Snd.play('ticket');
  say('다음 보스는 <b>황금체</b>입니다.');
  renderWeapons(); renderBottom();
}
// 아이템 사용 (T25). arg: 고른 무기 칸이나 보스
let pouchI = -1, pouchN = 1;               // 황금 블록 주머니: 몇 개 쓸지 묻는 창이 열린 인벤토리 칸과 고른 개수
let wantT = C.WANTED[0];                    // 수배서 창에서 보고 있는 보스
let wantI = -1;                             // 보스 수배서: 보스를 고르는 창이 열린 인벤토리 칸
const ITEM_NO = { dup: '이미 예약되어 있습니다.', set: '다음 보스가 이미 정해져 있습니다.', scale: '다음 보스는 천칭입니다. 천칭일 땐 사용할 수 없습니다.', lv: () => `${C.CFG.augEvery}강부터 쓸 수 있습니다.`, none: '지금은 쓸 수 없습니다.', busy: '' };
function useItemAt(i, arg) {
  const S = C.S, it = S.inv[i], cell = elB.querySelector(`[data-inv="${i}"]`), from = cell && cell.getBoundingClientRect(), r = C.useItem(i, arg);
  if (!r.ok) {
    if (r.reason === 'full') { say('놓을 자리가 없습니다.', true); return false; }
    if (r.reason === 'target') { if (it.id === 'wanted') { wantI = i; wantT = C.WANTED[0]; Snd.play('tap'); renderOverlay(); } return false; }
    const m = ITEM_NO[r.reason]; if (m) say(typeof m === 'function' ? m() : m, true); return false;
  }
  wantI = -1; pouchI = -1; sel = null; msg = '';
  if (r.item && !RM.matches) vltOpen(i, it, r, from);
  else if (r.item) {                        // 금고: 나온 것을 고른 채로 보여 준다
    sel = { from: 'inv', i: r.at }; newCell = r.at; setTimeout(() => { if (newCell === r.at) newCell = -1; }, 500);
    Snd.play(r.item.kind === 'p' || r.q === 3 ? 'legend' : 'ticket');
    say(`<b>${r.item.kind === 'p' ? C.PARTS[r.item.id].name : itemName(r.item)}</b>${r.item.id === 'stone' ? ' ' + r.item.n + '개' : ''} 획득`);
  } else Snd.play('ticket');
  renderWeapons(); renderBottom(); renderOverlay();
  if (r.id === 'deal') say('다음 보스는 <b>천칭</b>입니다.');
  else if (r.id === 'flare') say(`다음 웨이브에 보급 상자가 ${C.ITEM.flare}번 날아옵니다.`);
  else if (r.id === 'pouch') say(`다음 웨이브에 황금 블록 ${S.pch}개가 놓입니다.`);
  else if (r.id === 'wanted') say(`다음 보스는 <b>${C.ENEMIES[arg].name}</b>입니다.`);
  return true;
}
/* ---------- 금고 열기 (T25c): 칸에서 금고가 떠오르고, 다이얼이 딸깍딸깍 돌며 나올 수 있는 것들이 창을 지나가다 멈추면 문이 열려 튀어나온다 ----------
   무엇이 나올지는 core 가 이미 정했고(저장도 됨) 화면만이다. 누르면 건너뛴다. 다른 화면으로 넘어가면 그 자리에서 끝난다. 움직임 줄이기면 연출 없이 결과만 */
const VLT = { spd: .5625, u: 1.1, n: 28, seg: 66, rise: 420, lock: [260, 420, 640], open: 460, pop: 620, hold: 1500, fly: 460 };   // spd: 연출 전체 빠르기, u: 그림 1단위의 px, n: 지나가는 수, lock: 멈춘 뒤 문이 열릴 때까지 (등급이 높을수록 오래 버틴다)
const VLTI = [150, 118, 94, 76, 64, 61, 61, 61, 61, 61, 61, 61, 61, 61, 61, 61, 61, 61, 61, 66, 80, 102, 132, 172, 224, 290, 372, 470];   // 한 칸 돌 때마다 걸리는 시간 (ms). 가장 빠른 때가 61 (옛 54의 0.88배), 그 구간을 길게(n 과 개수가 같아야 함)
const vltEl = document.createElement('div'); vltEl.id = 'vlt'; vltEl.hidden = true; elO.parentNode.appendChild(vltEl);
let vlt = null;
const VCROWN = 'M-11 5.500-11.500-6-5.300-1.200 0-10 5.300-1.200 11.500-6 11 5.500ZM-11 7.500H11V10.500H-11Z';
const vltBody = (id) => {                    // 240 단위. 문의 가운데가 (120,114)
  const K = 'currentColor', V = 'var(--c)', f = (d, c, o) => `<path d="${d}" fill="${c}" fill-opacity="${o}"/>`, l = (d, c, w, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}"/>`;
  const FEET = 'M50 208v18h30v-18M160 208v18h30v-18', dot = (d) => l(d, K, 6);
  const hinge = ['M34 78h16v20H34z', 'M34 130h16v20H34z'].map(d => f(d, 'var(--panel)', 1) + f(d, K, .18) + l(d, K, 3.2)).join('');
  if (id === 'vault') {
    const A = 'M24 212V112C24 58 66 22 120 22s96 36 96 90v100z', cr = `<g transform="translate(120 8) scale(1.900)">`;
    return cr + `<path d="${VCROWN}" fill="var(--panel)" stroke="var(--panel)" stroke-width="5"/></g>` + l(FEET + A, 'var(--panel)', 13) + f(FEET, 'var(--panel)', 1) + l(FEET, K, 5)
      + cr + `<path d="${VCROWN}" fill="${V}" stroke="${K}" stroke-width="2.100"/><path d="M0-10 5.300-1.200 11.500-6 11 5.500H0z" fill="${K}" fill-opacity=".2"/></g>`
      + f(A, 'var(--panel)', 1) + f(A, V, .26) + f('M120 22c54 0 96 36 96 90v100h-40c14-28 18-60 14-96C186 72 158 38 120 22z', V, .2)
      + l('M36 188V112C36 66 72 34 120 34s84 32 84 78v76', V, 2.6, .85) + f('M24 190h192v22H24z', V, .5) + l('M24 190h192', K, 3.2) + dot('M42 201h.01M94 201h.01M146 201h.01M198 201h.01') + l('M44 92c5-18 16-32 31-41', '#fff', 4, .85) + hinge + l(A, K, 5);
  }
  const B = 'M44 20h152a20 20 0 0 1 20 20v152a20 20 0 0 1-20 20H44a20 20 0 0 1-20-20V40a20 20 0 0 1 20-20z';
  const br = (x, y, sx, sy) => `<g transform="translate(${x} ${y}) scale(${sx} ${sy})">${f('M0 20A20 20 0 0 1 20 0H46V13H24A11 11 0 0 0 13 24V46H0z', 'var(--panel)', 1) + f('M0 20A20 20 0 0 1 20 0H46V13H24A11 11 0 0 0 13 24V46H0z', K, .16) + l('M20 0H46V13H24A11 11 0 0 0 13 24V46H0', K, 3)}</g>`;
  return l(FEET + B, 'var(--panel)', 13) + f(FEET, 'var(--panel)', 1) + l(FEET, K, 5) + f(B, 'var(--panel)', 1) + f(B, V, .26) + f('M24 68h192v48H24zM24 164h192v28a20 20 0 0 1-20 20H44a20 20 0 0 1-20-20z', V, .13) + f('M176 20h20a20 20 0 0 1 20 20v152a20 20 0 0 1-20 20H70c60-8 100-40 110-96 5-34 4-66-4-96z', V, .16)
    + l('M24 68h192M24 116h192M24 164h192', V, 3, .75) + l('M66 34h34M140 42h30M30 56h14M196 58h14M30 148h12M196 150h12M62 194h30M150 198h26M30 104h8M204 96h8', V, 2.2, .5) + l('M80 27h40', '#fff', 3.5, .8)
    + br(24, 20, 1, 1) + br(216, 20, -1, 1) + br(24, 212, 1, -1) + br(216, 212, -1, -1) + hinge + l(B, K, 5);
};
const VDOOR = (() => {                       // 문: 눈금이 새겨진 다이얼 고리와 둥근 창. 가운데가 (0,0)
  const K = 'currentColor', V = 'var(--c)', R = (a, b) => `M${a} 0A${a} ${a} 0 1 1-${a} 0A${a} ${a} 0 1 1 ${a} 0zM${b} 0A${b} ${b} 0 1 0-${b} 0A${b} ${b} 0 1 0 ${b} 0z`;
  let t = ''; for (let i = 0; i < 40; i++) { const a = i * 9 * Math.PI / 180, r0 = 55.5, r1 = i % 5 ? 60 : 64; t += `M${(Math.sin(a) * r0).toFixed(2)} ${(-Math.cos(a) * r0).toFixed(2)}L${(Math.sin(a) * r1).toFixed(2)} ${(-Math.cos(a) * r1).toFixed(2)}`; }
  return `<svg viewBox="-80 -80 160 160" aria-hidden="true"><g class="vb">${[-26, 26].map(a => `<g transform="rotate(${a})"><path d="M66-7H88V7H66z" fill="var(--panel)" stroke="${K}" stroke-width="3.200"/></g>`).join('')}</g>
    <path d="${R(74, 50)}" fill="var(--panel)"/><path d="${R(74, 50)}" fill="${V}" fill-opacity=".34"/><path d="M52.300-52.300A74 74 0 0 1-52.300 52.300L-35.400 35.400A50 50 0 0 0 35.400-35.400z" fill="${V}" fill-opacity=".26"/>
    <g class="vd"><path d="${t}" stroke="${K}" stroke-width="2.200" stroke-opacity=".8" fill="none"/></g>
    <circle class="vg" r="49" fill="var(--panel)"/><circle r="74" fill="none" stroke="${K}" stroke-width="4.600"/><circle r="50" fill="none" stroke="${K}" stroke-width="3.600"/>
    <path d="M-8-73H8L0-57z" fill="${V}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/><path d="M-40-16A43 43 0 0 1-18-39" fill="none" stroke="#fff" stroke-width="4" stroke-opacity=".85"/></svg>`;
})();
function vltSeq(it, r) {                     // 지나가는 것들: 실제 확률대로, 나올 수 있는 것은 한 번씩은 지나간다. 맨 끝 앞이 받은 것
  const key = (o) => o.id + '/' + (o.n || 0) + o.g, all = [];
  if (it.id === 'vault') for (const id of r.can.length > 2 ? r.can : C.WANTED.map(C.bossPart)) all.push([{ kind: 'p', id, g: 3 }, 3, 1]);
  else for (const q in C.SAFE_POOL) for (const id of C.SAFE_POOL[q]) all.push([C.mkItem(id, +q), +q, C.ITEM.safeW[q - 1] / C.SAFE_POOL[q].length]);
  const W = all.reduce((a, e) => a + e[2], 0), roll = () => { let x = Math.random() * W; for (const e of all) if ((x -= e[2]) < 0) return e; return all[0]; };
  const mid = all.slice(0, VLT.n - 1); while (mid.length < VLT.n - 1) mid.push(roll());
  for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mid[i], mid[j]] = [mid[j], mid[i]]; }
  const out = mid.concat([[r.item, r.q || 3]], [roll(), roll()]);
  for (let i = 1; i < out.length; i++) for (let k = 0; i !== VLT.n - 1 && k < 9 && key(out[i][0]) === key(out[i - 1][0]); k++) out[i] = roll();   // 같은 것이 잇달아 지나가지 않게
  for (let k = 0; k < 9 && key(out[VLT.n - 2][0]) === key(r.item); k++) out[VLT.n - 2] = roll();
  return out;
}
const vltPic = (o, n) => o.kind === 'p' ? partIcon(o.id, n) : itemPicN(o, n);
function vltOpen(i, it, r, from) {
  const S = C.S, q = r.q || 3, a = vltEl.parentNode.getBoundingClientRect(), dst = S.inv[r.at], part = r.item.kind === 'p';
  incoming.add(dst);                         // 들어갈 칸은 도착할 때까지 비어 보인다
  const seq = vltSeq(it, r), emb = it.id === 'vault' ? `<svg viewBox="-13 -13 26 26" width="50" height="50" fill="var(--c)"><path d="${VCROWN}"/></svg>` : `<svg viewBox="7 6 10 10" width="50" height="50" fill="none" stroke="var(--c)" stroke-linejoin="round"><path d="M8.600 7.900h6.800v6H8.600zM8.600 10.100h6.800" fill="var(--c)" fill-opacity=".3" stroke-width=".9"/><path d="M12 7.900v2.200" stroke-width="1.300"/></svg>`;
  vltEl.className = 'q' + q; vltEl.style.setProperty('--u', VLT.u + 'px'); vltEl.style.setProperty('--c', ITCOL[it.id]);
  vltEl.innerHTML = `<i class="v-bg"></i><div class="v-s"><svg class="v-b" viewBox="0 0 240 240" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${vltBody(it.id)}</svg>
    <div class="v-w"><div class="v-r"><span class="vs e">${emb}</span>${seq.map(([o, g], k) => `<span class="vs g${g}${k === VLT.n - 1 ? ' hit' : ''}">${vltPic(o, 54)}</span>`).join('')}</div></div><i class="v-h"></i><div class="v-d">${VDOOR}</div></div>
    <canvas></canvas><div class="v-p g${q}${part ? ' vpt' : ''}"><i></i>${vltPic(r.item, 60)}</div><b class="v-n">${part ? C.PARTS[r.item.id].name : itemName(r.item)}</b><b class="v-t"></b>`;
  const $q = (s) => vltEl.querySelector(s), cv = $q('canvas'), d = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(a.width * d); cv.height = Math.round(a.height * d);
  const T = [VLT.rise + 60]; for (const x of VLTI) T.push(T[T.length - 1] + x);
  const stop = T[VLT.n - 1] + 190;
  vlt = { S, i: r.at, dst, q, T, stop, t: 0, at: performance.now(), W: a.width, H: a.height, d, cx: cv.getContext('2d'), sp: [], tk: 0, ev: 0, end: 0, fr: from ? { x: from.left - a.left + from.width / 2, y: from.top - a.top + from.height / 2 } : { x: a.width / 2, y: a.height * .8 },
    bg: $q('.v-bg'), s: $q('.v-s'), w: $q('.v-w'), r: $q('.v-r'), door: $q('.v-d'), dial: $q('.vd'), bolt: $q('.vb'), p: $q('.v-p'), pb: $q('.v-p > i'), n: $q('.v-n'), tx: $q('.v-t'), seq, ti: -1, hit: $q('.vs.hit'), col: GHEX[q], lk: VLT.lock[q - 1] };
  vltEl.hidden = false; Snd.play('equip'); vltDraw();
}
// 시간에 따른 자리: 멈춤(stop) → 잠금 풀림 → 문 열림(op) → 튀어나옴 → 머묾 → 칸으로(end)
const vOut = (x) => 1 - Math.pow(1 - x, 3), vBack = (x, s = 1.6) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2), v01 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
function vltSync() {
  const V = vlt; if (!V) return;
  const now = performance.now(), dt = Math.min(50, now - V.at) * VLT.spd; V.at = now; V.t += dt;
  if (mode !== 'play' || C.S !== V.S || V.S.over) { vltEnd(false); return; }
  const op = V.stop + V.lk;
  if (!V.end && V.t > op + 120 + VLT.pop + VLT.hold) V.end = V.t;
  if (V.end && V.t - V.end > VLT.fly) { vltEnd(true); return; }
  vltDraw(dt / 1000);
}
function vltDraw(dt = 0) {
  const V = vlt, t = V.t, u = VLT.u, op = V.stop + V.lk, cxp = V.W / 2, st = (e, s) => { e.style.transform = s; };
  // 다이얼과 내용물: 한 칸씩 걸리며 돈다
  let k = 0; while (k < VLT.n && t >= V.T[k + 1]) k++;
  let pos = 0; if (t >= V.T[0]) { if (k >= VLT.n) pos = VLT.n; else { const iv = V.T[k + 1] - V.T[k], x = v01((t - V.T[k]) / Math.min(iv, 190)); pos = k + (iv < 85 ? x : vBack(x, iv < 130 ? .6 : 1.5)); } }
  const tick = t < V.T[0] ? 0 : Math.min(VLT.n, k + 1); if (tick > V.tk) { V.tk = tick; Snd.play('vtick'); }
  const fin = t >= V.stop; if (fin) pos = VLT.n;
  st(V.r, `translateX(${(-pos * VLT.seg * u).toFixed(2)}px)`); V.dial.setAttribute('transform', `rotate(${(-pos * 9).toFixed(2)})`);
  // 금고: 칸에서 떠오르고, 잠금이 풀릴 때 덜컥, 빛이 차며 떨린다
  const r = v01(t / VLT.rise), e = vOut(r), lk = v01((t - V.stop) / V.lk), o = v01((t - op) / VLT.open), dn = vOut(v01((t - op) / 520)), out = V.end ? v01((t - V.end) / VLT.fly) : 0;
  const y0 = V.H * .5, sy = y0 + dn * 72, sh = fin && lk < 1 ? (V.q === 1 ? .7 : V.q === 2 ? 1.2 : 2) * lk * lk : 0, j = t > V.stop && t < V.stop + 130 ? 4 * (1 - (t - V.stop) / 130) : 0;
  const sx = V.fr.x + (cxp - V.fr.x) * e + Math.sin(t * .11) * sh, yy = V.fr.y + (sy - V.fr.y) * e - Math.sin(r * Math.PI) * 26 + Math.cos(t * .093) * sh * .6 + j;
  st(V.s, `translate(${sx.toFixed(1)}px,${yy.toFixed(1)}px) scale(${((.1 + .9 * vBack(r, 1.1)) * (1 - .1 * dn) * (1 - .12 * out)).toFixed(4)})`);
  V.s.style.opacity = (Math.min(1, r * 5) * (1 - v01(out * 2.4))).toFixed(3); V.bg.style.opacity = (e * (1 - out)).toFixed(3);
  // 창 안을 지나는 것의 이름: 금고 아래에 한 줄, 가운데 올 때 또렷하고 넘어갈 때 옆으로 밀리며 옅어진다. 문이 열리면 사라진다
  const ti = Math.round(pos), fr = pos - ti, sc = (.1 + .9 * vBack(r, 1.1)) * (1 - .1 * dn);
  if (ti !== V.ti) { V.ti = ti; const z = V.seq[ti - 1]; V.tx.textContent = z ? (z[0].kind === 'p' ? C.PARTS[z[0].id].name : itemName(z[0])) : ''; if (z) V.tx.style.setProperty('--tc', GHEX[z[1]]); }
  V.tx.style.opacity = (Math.min(1, r * 3) * (1 - Math.min(1, Math.abs(fr) * 1.6)) * (1 - v01((t - op) / 200))).toFixed(3);
  st(V.tx, `translate(calc(-50% + ${(sx - fr * 34).toFixed(1)}px),${(yy + 126 * u * sc + 12).toFixed(1)}px)`);
  if (fin && V.ev < 1) { V.ev = 1; Snd.play('vlock'); vltEl.classList.add('stop'); }
  V.bolt.setAttribute('transform', `scale(${(1 - .24 * vOut(v01((t - V.stop) / 110))).toFixed(3)})`);
  if (t >= op && V.ev < 2) { V.ev = 2; Snd.play('vopen'); Snd.play(V.q === 3 ? 'legend' : V.q === 2 ? 'aug' : 'ticket'); vltEl.classList.add('open'); }
  if (t >= op + 110 && V.ev < 3) { V.ev = 3; fxBurst(V.sp, cxp, sy, [12, 24, 46][V.q - 1]); }
  st(V.door, `perspective(${Math.round(620 * u)}px) rotateY(${(-118 * vBack(o, .9)).toFixed(1)}deg)`);
  // 받은 것: 문 안에서 튀어나와 위로. 그 뒤 인벤토리 칸으로 날아간다
  const b = v01((t - op - 120) / VLT.pop), py = Math.max(72, y0 + 62 - 226 * u * .9);
  V.p.style.visibility = b > 0 ? 'visible' : 'hidden'; V.hit.firstElementChild.style.visibility = b > 0 ? 'hidden' : '';
  let X = cxp, Y = sy + (py - sy) * vBack(b, 1.3), z = .86 + .5 * Math.sin(b * Math.PI) + .34 * b, A = 1;
  if (out > 0) {
    const c = elB.querySelector(`[data-inv="${V.i}"]`), a = vltEl.getBoundingClientRect(), q = c && c.getBoundingClientRect(), f = out * out * (3 - 2 * out);
    if (q) { X += (q.left - a.left + q.width / 2 - X) * f; Y += (q.top - a.top + q.height / 2 - Y) * f * f; } z *= 1 - .6 * f; A = 1 - .4 * out * out;
  }
  V.px = X; V.py = Y;
  st(V.p, `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) scale(${z.toFixed(3)})`); V.p.style.opacity = A; V.pb.style.opacity = v01(b * 7 - .2).toFixed(3);
  const nn = vOut(v01((t - op - 420) / 300)) * (1 - v01(out * 3)); V.n.style.opacity = nn.toFixed(3); st(V.n, `translate(-50%,${(py + 58 + (1 - nn) * 10).toFixed(1)}px)`);
  if (fin) vltLight(dt, lk, v01((t - op) / 420), b, out, cxp, sy, py);
}
function fxBurst(sp, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() + Math.random() - 1) * 1.7, v = 170 + Math.random() * 330;
    sp.push({ x: x + (Math.random() - .5) * 60, y: y + (Math.random() - .5) * 50, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, l: 0, m: .7 + Math.random() * .9, z: 2 + Math.random() * 3.6, r: Math.random() * 6, w: (Math.random() - .5) * 12, c: Math.random() < .3 });
  }
}
function fxGlow(c, col, x, y, r, a) {
  if (a <= .004) return;
  const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(.4, rgba(col, a * .42)); q.addColorStop(.7, rgba(col, a * .12)); q.addColorStop(1, rgba(col, 0)); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2);
}
function fxRays(c, col, X, Y, q, f, t) {       // 받은 것 뒤의 빛줄기. 긴 줄기와 짧은 줄기 두 겹, 끝은 빛이 옅어지며 사라진다
  const n = [10, 14, 18][q - 1], pw = [.5, .75, 1][q - 1];
  for (let z = 0; z < 2; z++) {
    const L = (z ? 120 : 190) * (.72 + .28 * pw) * (.55 + .45 * f), gr = c.createRadialGradient(X, Y, 20, X, Y, L); gr.addColorStop(0, rgba(col, .55 * pw * f)); gr.addColorStop(.45, rgba(col, .24 * pw * f)); gr.addColorStop(1, rgba(col, 0)); c.fillStyle = gr; c.beginPath();
    for (let i = z; i < n; i += 2) { const a = (i + hash(i * 3.7) * .7) / n * Math.PI * 2 + t * (z ? -.13 : .17), w = (.035 + .07 * hash(i * 5.3)) * (1 + .25 * Math.sin(t * 2.2 + i * 2)); c.moveTo(X, Y); c.lineTo(X + Math.cos(a - w) * L * 1.05, Y + Math.sin(a - w) * L * 1.05); c.lineTo(X + Math.cos(a + w) * L * 1.05, Y + Math.sin(a + w) * L * 1.05); c.closePath(); }
    c.fill();
  }
}
function fxSparks(c, col, sp, dt, al) {
  for (const p of sp) {
    p.l += dt; if (p.l >= p.m) continue;
    p.vx *= 1 - 1.3 * dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt;
    const a = (1 - p.l / p.m) * al, s = p.z * (1 - .4 * p.l / p.m), k = .035;
    c.strokeStyle = rgba(col, .35 * a); c.lineWidth = s * .7; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * k, p.y - p.vy * k); c.stroke();
    c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.c ? `rgba(255,255,255,${a.toFixed(2)})` : rgba(col, a); c.fillRect(-s, -s, s * 2, s * 2); c.restore();
  }
}
// 빛: 창에서 새어 나오다가 문이 열리면 터지고, 받은 것 뒤에서 굵기가 다른 빛줄기가 천천히 돈다 (어두운 바탕 위라 밝은 테마에서도 같다)
function vltLight(dt, lk, o, b, out, x, y, py) {
  const V = vlt, c = V.cx, t = V.t / 1000, al = 1 - out, g = (px, yy, r, a) => fxGlow(c, V.col, px, yy, r, a);
  c.setTransform(V.d, 0, 0, V.d, 0, 0); c.clearRect(0, 0, V.W, V.H); c.globalCompositeOperation = 'lighter';
  const pw = [.5, .75, 1][V.q - 1];
  if (lk > 0 && o < 1) {                       // 잠금이 풀리는 동안: 창 둘레로 빛이 새어 나온다 (가운데 물건은 가리지 않게)
    const R = 70 + 60 * lk, A = .75 * pw * lk * lk * (1 - o), q = c.createRadialGradient(x, y, 26, x, y, R); q.addColorStop(0, rgba(V.col, 0)); q.addColorStop(.3, rgba(V.col, A)); q.addColorStop(1, rgba(V.col, 0)); c.fillStyle = q; c.fillRect(x - R, y - R, R * 2, R * 2);
  }
  g(x, y, 90 + 130 * o, al * pw * (.85 * Math.pow(1 - o, 1.4) + .2) * (o > 0 ? 1 : 0));
  const f = vOut(v01(b * 1.6 - .25)) * al;
  if (f > 0) { fxRays(c, V.col, V.px, V.py, V.q, f, t); g(V.px, V.py, 96, .4 * pw * f); }
  c.globalCompositeOperation = 'source-over';
  fxSparks(c, V.col, V.sp, dt, al);
}
function vltTap() {                          // 누르면 건너뛴다: 도는 중이면 멈춘 때로, 나온 뒤면 칸으로
  const V = vlt; if (!V || V.t < 250) return;
  if (V.t < V.stop) { V.t = V.stop; V.tk = VLT.n; } else if (!V.end && V.t > V.stop + V.lk + 120 + VLT.pop) V.end = V.t;
}
function vltEnd(land) {
  const V = vlt; if (!V) return; vlt = null; vltEl.hidden = true; vltEl.innerHTML = ''; incoming.delete(V.dst);
  if (C.S !== V.S) return;
  const i = V.S.inv.indexOf(V.dst);
  if (land && i >= 0 && !prepWave()) { sel = { from: 'inv', i }; newCell = i; setTimeout(() => { if (newCell === i) newCell = -1; }, 500); Snd.play('rewland'); }
  renderWeapons(); renderBottom();
}
function pouchHtml(mx) {
  return `<div class="modal"><h2>황금 블록 주머니</h2><p>몇 개를 쓸까요?</p>
    <div class="qty"><button type="button" class="btn" data-act="pouchM"${pouchN <= 1 ? ' disabled' : ''}>−</button><b>${pouchN}</b><button type="button" class="btn" data-act="pouchP"${pouchN >= mx ? ' disabled' : ''}>＋</button></div>
    <small class="qty-s">최대 ${mx}개</small>
    <button type="button" class="btn primary" data-act="pouchOk">사용</button>
    <button type="button" class="btn" data-act="pouchNo">취소</button></div>`;
}
// 보스 수배서 (T27): 벽보 한 장에 고른 보스와 현상금(보스 파츠), 아래 얼굴 줄에서 보스를 바꿔 본다
const WDESC = {
  ghost: '블록을 망령으로 만듭니다. 이어진 무기는 적을 회복시킵니다.', stone: '블록을 돌로 굳힙니다. 돌은 옮길 수도 이을 수도 없습니다. 함께 생기는 망치 블록을 돌 쪽으로 밀면 돌이 깨집니다.',
  corrode: '블록을 부식시킵니다. 이어진 무기는 약해지고 부식이 번집니다.', jammer: '블록을 봉쇄합니다. 이어진 무기는 쏘지 못합니다.',
  jumble: '블록판의 한 줄을 모두 새 블록으로 바꿉니다.', charge: '가장 적게 때린 무기 쪽으로 옮겨 다닙니다.',
  shield: '가장 많이 때린 무기를 방패로 막습니다.', giant: '세 레인을 차지할 만큼 크고 단단합니다.',
  split: '쓰러지면 양옆으로 갈라지고, 갈라진 것도 또 갈라집니다.', summon: '졸개 무리를 여러 모양으로 불러냅니다.',
};
const WTEAR = (() => { let d = 'M0 0'; for (let i = 0; i < 14; i++) d += `L${i * 10 + 5} 7L${i * 10 + 10} 0`; return `<svg class="wtr" viewBox="0 -1 140 10" preserveAspectRatio="none" aria-hidden="true"><path class="f" d="${d}V-1H0z"/><path class="l" d="${d}" vector-effect="non-scaling-stroke"/></svg>`; })();   // 찢어진 아래쪽
function wantHtml() {
  const t = wantT, p = { kind: 'p', id: C.bossPart(t), g: 3 }, nm = (x) => C.ENEMIES[x].name;
  return `<div class="want${theme.scheme === 'light' ? '' : ' dk'}"><div class="wpo" style="--c:${ECOL[t]}"><div class="in">
      <svg class="wsg" viewBox="3.1 3.5 17.8 4.6" role="img" aria-label="보스 수배서"><path d="${WANTD}"/></svg>
      <div class="mug">${bossSvg(t)}</div><b class="nm">${nm(t)}</b><p>${WDESC[t]}</p>
      <div class="wpay"><span class="lb">현상금</span>${picHtml(p)}<span class="tx"><b>${C.PARTS[p.id].name}</b><small>${fxHtml(C.partDesc(p), 'line')}</small></span></div></div>${WTEAR}</div>
    <div class="wft"><div class="wfs">${C.WANTED.map(x => `<button type="button" class="wantb${x === t ? ' on' : ''}" data-wsel="${x}" aria-label="${nm(x)}">${bossSvg(x)}</button>`).join('')}</div>
      <div class="d-acts two"><button type="button" class="btn primary" data-want="${t}">수배</button><button type="button" class="btn" data-act="wantNo">닫기</button></div></div></div>`;
}
function tapSlot(k) {
  const S = C.S, w = S.slots[k];
  confirmDrop = false; msg = '';
  const it = sel && sel.from === 'inv' ? S.inv[sel.i] : null;
  if (it && isBasePart(it)) return say(prepWave() ? PREP_MSG : BASE_ONLY, true);   // 기지 파츠는 무기 칸에 달지 않는다 (고른 채로 둠)
  if (C.isClosed(k)) { sel = null; renderWeapons(); renderBottom(); return say(CLOSED, true); }
  if (it) {                                // 인벤토리에서 고른 물건을 이 칸에 바로 적용
    if (it.kind === 'w') { if (C.isLocked(k)) return say(LOCKED, true); C.equipWeapon(sel.i, k); sel = null; Snd.play('equip'); }
    else if (it.kind === 'i' && it.id === 'reaug') { if (prepWave()) return say(PREP_MSG, true); useItemAt(sel.i, k); return; }
    else if (stoneSel() && !prepWave() && promPick(k)) return;
    else if (it.kind === 'i' || it.kind === 't') { sel = null; return tapSlot(k); }   // 무기에 쓰는 것이 아니면 무기를 고른 것으로
    else if (!w) return say(NO_WEAPON, true);
    else if (it.kind === 'p') {
      if (prepWave()) return say(PREP_MSG, true);
      const g = it.g;
      const ar = C.attachPart(sel.i, k);
      if (!ar.ok) return ar.reason === 'one' ? say(ONE_MSG, true) : ar.reason === 'type' ? say(typeMsg(it.id), true) : askPartSwap(sel.i, k);
      sel = null; Snd.play('equip');
      renderWeapons(); renderBottom(); equipFx(k, g); return;
    }
    renderWeapons(); renderBottom(); return;
  }
  if (apK >= 0) { apClose(); sel = null; renderWeapons(); renderBottom(); return; }   // 고르기 칸이 떠 있으면 무기 칸을 누르면 닫힌다
  if (sel && sel.from === 'slot' && sel.k === k && C.actReady(k)) {   // 액티브 (사신의 서약·왕수·핵탄두·반중력): 웨이브 중 두 번 누르면 켠다. 둘 이상이면 칸 위에서 고른다 (2026-12-11)
    const ids = C.actList(k); if (ids.length > 1) { apOpen(k, ids); Snd.play('tap'); return; }
    apGo(k, ids[0]); return;
  }
  if (sel && sel.from === 'slot' && sel.k === k) { if (prepWave()) return; return openW(k); }
  if (!w) {
    sel = null; renderWeapons(); renderBottom();
    return say('빈 칸입니다. 인벤토리에서 무기를 고른 다음 이 칸을 누르세요.');
  }
  sel = { from: 'slot', k };               // 무기 칸끼리는 눌러서 옮기지 않는다 (끌기만)
  Snd.play('tap');
  renderWeapons(); renderBottom();
}

/* ---------- 끌어서 옮기기 ---------- */
function dragSource(el) {
  const b = el.closest && el.closest('[data-inv],[data-slot]'); if (!b) return null;
  const S = C.S;
  if (b.dataset.inv != null) { const i = +b.dataset.inv; return S.inv[i] ? { from: 'inv', i, el: b } : null; }
  const k = +b.dataset.slot; return S.slots[k] ? { from: 'slot', k, el: b } : null;
}
const DROP_NEAR = 0.35;                    // 칸 밖에 놓아도 받아 주는 거리: 칸 크기(가로, 세로의 기하 평균)의 35%
function dropTarget(x, y, src) {
  const el = document.elementFromPoint(x, y);
  let b = el && el.closest && el.closest('[data-inv],[data-slot],.bbtn,.bband');
  if (!b) {                                // 칸 밖: 가장 가까운 칸 하나만 보고, 그 칸의 테두리에서 가까우면 그 칸으로 친다
    const it = src && src.from === 'inv' ? C.S.inv[src.i] : null;
    let bd = Infinity, br = null;
    for (const c of document.querySelectorAll('#weapons [data-slot], #bottom [data-inv]' + (it && isBasePart(it) ? ', #bottom .bbtn' + (bandOnNow ? ', #band' : '') : ''))) {
      const r = c.getBoundingClientRect(); if (!r.width) continue;
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (d < bd) { bd = d; b = c; br = r; }
    }
    if (!b || bd > DROP_NEAR * Math.sqrt(br.width * br.height)) return null;
  }
  if (b.classList.contains('bband') && !bandOnNow) return null;
  if (b.classList.contains('bbtn') || b.classList.contains('bband')) { const q = el && el.closest && el.closest('[data-bp]'); return { from: 'base', el: b, j: q && b.contains(q) ? +q.dataset.bp : -1 }; }
  if (src && src.from === 'slot' && C.S.pipe && b.dataset.inv != null) return null;   // 연결 모드: 무기는 인벤토리에 넣을 수 없다
  return b.dataset.inv != null ? { from: 'inv', i: +b.dataset.inv, el: b } : { from: 'slot', k: +b.dataset.slot, el: b };
}
function sameSpot(a, b) { return a && b && a.from === b.from && (a.from === 'inv' ? a.i === b.i : a.k === b.k); }
function applyDrop(src, t) {               // 반환값: 실제로 옮겼는지
  const S = C.S;
  if (src.from === 'inv') {
    const it = S.inv[src.i]; if (!it) return false;
    if (t.from === 'base') {                // 기지 버튼 위에 놓기
      if (prepWave()) { say(PREP_MSG, true); return false; }
      if (isBasePart(it)) { bandPut(src.i, bandOnNow && t.el === bandEl ? t.j : -1, null); return false; }   // 기지 띠에 놓음: 놓은 파츠 칸(차 있으면 교체 창)이나 빈 칸으로 (T44)
      say(it.kind === 'p' ? WPN_ONLY : '기지에는 기지 파츠만 달 수 있습니다.', true); return false;
    }
    if (t.from === 'inv') return C.moveInv(src.i, t.i);
    const w = S.slots[t.k];
    if (it.kind === 'w') { if (C.isClosed(t.k)) { say(CLOSED, true); return false; } if (C.isLocked(t.k)) { say(LOCKED, true); return false; } return C.equipWeapon(src.i, t.k); }
    if (isBasePart(it)) { say(prepWave() ? PREP_MSG : BASE_ONLY, true); return false; }   // 기지 파츠는 무기 칸에 달지 않는다
    if (C.isClosed(t.k)) { say(CLOSED, true); return false; }
    if (!w) { say(NO_WEAPON, true); return false; }
    if (prepWave()) { say(PREP_MSG, true); return false; }
    if (it.kind !== 'p') { if (it.kind === 'i' && it.id === 'reaug') useItemAt(src.i, t.k); return false; }   // 아이템 (T25)
    const ar = C.attachPart(src.i, t.k);
    if (ar.ok) { eqFx = { k: t.k, g: it.g }; return true; }
    if (ar.reason === 'one') say(ONE_MSG, true); else if (ar.reason === 'type') say(typeMsg(it.id), true); else askPartSwap(src.i, t.k);
    return false;
  }
  if (!S.slots[src.k] || t.from === 'base') return false;
  if (C.isLocked(src.k) || (t.from === 'slot' && C.isLocked(t.k))) { say(LOCKED, true); return false; }   // 잠긴 칸에서는 꺼내지도, 넣지도 못한다
  if (t.from === 'slot') { if (C.isClosed(t.k)) { say(CLOSED, true); return false; } return C.swapSlots(src.k, t.k); }
  const it = S.inv[t.i];
  if (S.pipe) return false;                // 연결 모드: 무기는 인벤토리에 들어가지 않는다
  if (!it) return C.unequipWeapon(src.k, t.i);
  if (it.kind === 'w') return C.equipWeapon(t.i, src.k);
  if (C.unequipWeapon(src.k)) return true;
  say('인벤토리에 빈 칸이 없습니다.', true); return false;
}
function endDrag(apply, x, y) {
  const d = drag; drag = null;
  if (!d) return;
  if (d.ghost) d.ghost.remove();
  if (d.over) d.over.classList.remove('over');
  if (d.src.el) d.src.el.classList.remove('dragsrc');
  $('#app').classList.remove('dragging');
  if (d.active) {
    suppressClick = performance.now() + 400;
    const t = apply ? dropTarget(x, y, d.src) : null;
    if (t && !sameSpot(d.src, t) && applyDrop(d.src, t)) Snd.play('equip');
    needRender = false; renderWeapons(); renderBottom();
    if (eqFx) { const f = eqFx; eqFx = null; equipFx(f.k, f.g); }
  } else if (needRender) {                 // 누르는 사이에 밀린 화면 갱신
    setTimeout(() => { if (!drag && needRender) { needRender = false; renderWeapons(); renderBottom(); } }, 60);
  }
}
$('#app').addEventListener('pointerdown', (ev) => {
  downOnBtn = !!(ev.target.closest && ev.target.closest('button'));
  if (drag) endDrag(false);                // 이전 끌기가 비정상적으로 끝났다면 정리
  if (vlt) { vltTap(); return; }           // 금고를 여는 중: 누르면 건너뛴다
  if (mode !== 'play' || !C.S || C.S.pendingAug || C.S.pendingPact || fOpen() || partSwap || skK >= 0 || evoK >= 0 || swK >= 0) return;
  if (C.S.crate && !downOnBtn && crateTap(ev)) return;   // 날고 있는 보급 상자: 그 자리에 떨군다
  if (sel && !ev.target.closest('button')) {   // 다른 곳(전장, 빈 공간)을 누르면 선택 취소
    sel = null; confirmDrop = false; msg = '';
    renderWeapons(); renderBottom(); return;
  }
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  const src = dragSource(ev.target); if (!src) return;
  drag = { src, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, active: false, ghost: null, over: null, at: performance.now() };
});
window.addEventListener('pointermove', (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  drag.at = performance.now();
  if (!drag.active) {
    if (Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) < 10) return;
    // 끄는 동안에는 화면 요소를 새로 만들지 않는다. 손가락이 닿은 요소가 사라지면
    // 일부 기기에서 이후 터치 신호가 끊겨 끌기가 멈추기 때문이다.
    sel = null; confirmDrop = false; msg = '';
    document.querySelectorAll('#weapons .sel, #weapons .tg, #bottom .sel').forEach(e => e.classList.remove('sel', 'tg'));
    const el = drag.src.el, r = el.getBoundingClientRect();
    const g = document.createElement('div');
    g.className = 'ghost' + (el.classList.contains('kp') ? ' ' + [...el.classList].filter(c => /^g\d$/.test(c)).join(' ') : '');
    g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    g.innerHTML = el.innerHTML; el.classList.add('dragsrc');
    $('#app').appendChild(g); $('#app').classList.add('dragging');
    drag.ghost = g; drag.active = true;
  }
  drag.ghost.style.left = ev.clientX + 'px'; drag.ghost.style.top = ev.clientY + 'px';
  const t = dropTarget(ev.clientX, ev.clientY, drag.src);
  const over = t && !sameSpot(drag.src, t) ? t.el : null;
  if (over !== drag.over) {
    if (drag.over) drag.over.classList.remove('over');
    if (over) over.classList.add('over');
    drag.over = over;
  }
  if (ev.cancelable) ev.preventDefault();
}, { passive: false });
window.addEventListener('pointerdown', (ev) => { ptrs.add(ev.pointerId); downAt = performance.now(); }, true);
window.addEventListener('pointerup', (ev) => { ptrs.delete(ev.pointerId); if (drag && ev.pointerId === drag.id) endDrag(true, ev.clientX, ev.clientY); });
window.addEventListener('pointercancel', (ev) => { ptrs.delete(ev.pointerId); if (drag && ev.pointerId === drag.id) endDrag(false); });
document.addEventListener('touchmove', (ev) => { if (drag && drag.active && ev.cancelable) ev.preventDefault(); }, { passive: false });

function doWput(i) {                        // 인벤토리의 i번 파츠를 지금 고른 파츠 칸에 넣는다 (차 있으면 맞바꾼다)
  const S = C.S, pg = S.inv[i].g, pk = wpick;
  const dup = !bmodal && oneDup(i, wmodal, pk);
  const ok = bmodal ? C.basePut(i, pk).ok : C.putPart(i, wmodal, pk);
  if (ok) Snd.play('equip'); else if (dup) say(ONE_MSG, true); else if (!bmodal && !C.partOn(S.inv[i].id, S.slots[wmodal].type)) say(typeMsg(S.inv[i].id), true);
  wpick = -1; wpickNew = -1; renderAll(); if (ok) flashNode(pk, pg);
}
function act(name) {
  const S = C.S;
  switch (name) {
    case 'restart':
      if (mode === 'pause') { pauseView = 'confirm'; renderOverlay(); return; }   // 일시정지 중에는 한 번 더 묻는다
      pickOpen(reTest()); Snd.play('tap'); return;   // 테스트 게임에서 다시 하면 테스트 게임. 새 게임은 무기 고르기부터
    case 'quit': if (mode === 'pause' && S && !S.over && !testView) { S.over = true; gameOver(); } return;   // 그만하기: 기지가 무너졌을 때와 같이 결과 화면으로
    case 'restartOk': pickOpen(reTest()); Snd.play('tap'); return;
    case 'start': pickOpen(false); Snd.play('tap'); return;
    case 'testStart': if (mode === 'start') { pickOpen(true); Snd.play('tap'); } return;
    case 'pickRnd': if (pick) { pickRnd(); Snd.play('tap'); } return;
    case 'pickGo': if (pick && pickGo()) Snd.play('pick'); return;
    case 'pickBack': if (pick) { pick = null; Snd.play('tap'); renderOverlay(); } return;
    case 'bankOpen': if (mode === 'play' && C.bankOk()) { bankUI = true; sel = null; Snd.play('tap'); renderOverlay(); } return;
    case 'bankNo': bankUI = false; Snd.play('tap'); renderOverlay(); return;
    case 'prepGo':
      if (mode !== 'play') return;
      if (S && S.prep && S.prep.phase === 'rest' && !S.pendingAug && !S.augQ && !(S.chRw && !S.chRw.done) && askList().length) { prepAsk = true; askMute = false; Snd.play('tap'); renderOverlay(); return; }   // 아직 할 수 있는 것이 있으면 한 번 묻는다
      if (C.prepGo()) { Snd.play('pick'); prepSync(); } return;
    case 'prepAskGo': askEnd(); renderOverlay(); if (mode === 'play' && C.prepGo()) { Snd.play('pick'); prepSync(); } return;
    case 'prepAskNo': askEnd(); Snd.play('tap'); renderOverlay(); return;
    case 'prepAskMute': askMute = !askMute; Snd.play('tap'); renderOverlay(); return;
    case 'chYes': dareAns(true); return;
    case 'chNo': dareAns(false); return;
    case 'chTag': if (mode === 'play' && S && S.ch) say(S.ch.c.map(id => `<b>${C.CHAL_C[id].name}</b> ${C.CHAL_C[id].desc}`).join('<br>')); return;
    case 'chRwOk': chRwClose(); return;
    case 'readyGo': if (mode === 'play' && C.readyGo()) Snd.play('pick'); return;
    case 'testOpen':
      if (mode !== 'play' || !isTest() || S.over || S.pendingAug || S.pendingPact) return;
      testView = true; testMsg = ''; mode = 'pause'; pauseView = ''; helpFrom = ''; optsFrom = ''; Snd.play('tap'); renderOverlay(); return;
    case 'testClose': if (testView) { testClose(); Snd.play('tap'); renderAll(); } return;
    case 'testExit': if (testView) goHome(); return;
    case 'tuneOpen': if (testView && isTest()) { testTune = true; tuneArm = false; tuneOut = ''; testMsg = ''; Snd.play('tap'); renderOverlay(); } return;
    case 'tuneBack': if (testTune) { testTune = false; tuneArm = false; tuneOut = ''; testMsg = ''; Snd.play('tap'); renderOverlay(); } return;
    case 'tuneReset':                       // 두 번 눌러야 되돌린다
      if (!testTune || !isTest() || !tuneN()) return;
      if (!tuneArm) { tuneArm = true; Snd.play('tap'); renderOverlay(); return; }
      C.test.tuneReset(); saveTune(); tuneArm = false; tuneOut = ''; testMsg = '모두 기본값'; Snd.play('pick'); renderOverlay(); return;
    case 'tuneExport': if (testTune && isTest()) { Snd.play('tap'); tuneExport(); } return;
    case 'testMax': case 'testEvo': case 'testBMax': case 'testBAug': case 'testSkReset': case 'testAug': case 'testT1': case 'testT5': case 'testBoss': case 'testClear': case 'testEnd': case 'testWave': case 'testGold': case 'testTicket': case 'testSp': case 'testItems': case 'testCrate': case 'testChal': testRun(name); return;
    case 'help': helpFrom = mode; helpPg = -1; renderOverlay(); return;
    case 'helpBack': helpFrom = ''; renderOverlay(); return;
    case 'opts': optsFrom = mode; Snd.play('tap'); renderOverlay(); return;
    case 'optsBack': optsFrom = ''; renderOverlay(); return;
    case 'pauseBack': pauseView = ''; renderOverlay(); return;
    case 'mute': Snd.toggle(); renderOverlay(); return;
    case 'resume': pauseView = ''; helpFrom = ''; optsFrom = ''; mode = 'play'; last = 0; renderAll(); return;   // 칸 표시(예고 막대)를 지금 시간에 맞춰 다시 만든다
    case 'skipAug':                          // 건너뛰기: 작은 확인 창을 띄운다
      if (!S || !S.pendingAug || C.hasPact('sage') || performance.now() - augOpenAt < 400) return;
      augSkip = true; augSel = -1; augRep = -1; augOpenAt = performance.now(); renderOverlay(); return;
    case 'skipOk':
      if (!S || !S.pendingAug || performance.now() - augOpenAt < 400) return;
      C.skipAug(); augSel = -1; augRep = -1; augSkip = false; renderAll(); return;
    case 'augBack':
      if (!S || !S.pendingAug) return;
      if (augSkip) augSkip = false; else { augSel = -1; augRep = -1; }
      augOpenAt = performance.now(); renderOverlay(); return;
    case 'augOk': {
      if (!S || !S.pendingAug || performance.now() - augOpenAt < 400 || augSel < 0) return;
      const r = C.chooseAug(augSel, augRep);
      if (r.need) return;
      augSel = -1; augRep = -1; augSkip = false; Snd.play('pick'); renderAll(); return;
    }
    case 'pswapCancel': partSwap = null; renderAll(); return;
    case 'pactSkip':                         // 천칭의 거래 건너뛰기: 증강처럼 한 번 더 확인한다
      if (!S || !S.pendingPact || performance.now() - pactOpenAt < 400) return;
      pactSkip = true; pactSel = -1; pactOpenAt = performance.now(); renderOverlay(); return;
    case 'pactMark':
      if (mode !== 'play' || !S || !S.pacts || !S.pacts.length || S.pendingAug || S.pendingPact) return;
      pactResume = true; pactView = true; mode = 'pause'; Snd.play('tap'); renderOverlay(); return;
    case 'pactMarkClose':
      if (!pactView) return;
      pactView = false; Snd.play('tap');
      if (pactResume) { mode = 'play'; last = 0; } pactResume = false;
      renderAll(); return;
    case 'pactBack':
      if (!S || !S.pendingPact) return;
      pactSkip = false; pactOpenAt = performance.now(); renderOverlay(); return;
    case 'pactSkipOk':
      if (!S || !S.pendingPact || performance.now() - pactOpenAt < 400) return;
      C.skipPact(); pactSel = -1; pactSkip = false; Snd.play('tap'); renderAll(); say('거래를 받지 않았습니다.'); return;
    case 'pactOk': {
      if (!S || !S.pendingPact || pactSel < 0 || performance.now() - pactOpenAt < 400) return;
      legendMark();
      const r = C.choosePact(pactSel);
      if (!r.ok) return;
      pactSel = -1; pactSkip = false; pactIntro = false; Snd.play('pact');
      renderAll(); legendScan();
      banner(C.PACTS[r.id].name);
      if (r.id === 'relic' || (r.id === 'focus' && r.moved)) say(pactToast(r));
      if (r.pick) fcSel = -1;   // 집중: 사라질 무기를 고르는 창이 이어서 뜬다
      drainEvq(r.devo);   // 부수 결과(인벤토리 변화)는 알림으로 따로 알린다
      return;
    }
    case 'fcOk': {                           // 집중: 고른 무기를 보낸다
      if (!S || !S.fcP || fcSel < 0) return;
      const r = C.focusPick(fcSel); if (!r.ok) return;
      fcSel = -1; Snd.play('tap'); renderAll();
      say(`<b>집중</b> ${C.WEAPONS[r.type].name} 사라짐 · 강화 조각 +${fmtInt(r.sh)}${r.np ? ` · 파츠 ${r.np}개 인벤토리로` : ''}${r.pts ? ` · 자리가 없는 파츠는 게이지 +${r.pts}` : ''}`);
      return;
    }
    case 'home': goHome(); return;
    case 'share': if (!isTest()) doShare(); return;
    case 'shareClose': shareShow = false; renderOverlay(); return;
  }
  if (mode !== 'play' || S.pendingAug || S.pendingPact) return;
  if (name !== 'meltBulk') meltAllArm = false;
  if (name !== 'meltOne' && name !== 'dropItem') confirmDrop = false;
  switch (name) {
    case 'gen': doGen(null); return;
    case 'forge': Snd.play('tap'); openForge(fTab); return;   // 대장간: 마지막으로 본 탭으로 연다
    case 'meltBulk': {                       // 고른 것이 있으면 그것만, 없으면 '모두 분해' (영웅 이상 파츠, 강화한 무기 제외)
      const picked = [...meltSet].filter(i => { const x = S.inv[i]; return x && (x.kind === 'p' || x.kind === 'w'); });
      const ok = x => C.meltable(x) && !C.meltSafe(x);
      const idx = picked.length ? picked : S.inv.map((x, i) => ok(x) ? i : -1).filter(i => i >= 0);
      if (!idx.length) return say('분해할 수 있는 물건이 없습니다. (영웅 이상 파츠, 강화한 무기는 제외)', true);
      if (!picked.length && !meltAllArm) { meltAllArm = true; renderOverlay(); return say(`${idx.length}개를 분해하려면 한 번 더 누르세요. 제외: 영웅 이상 파츠, 강화한 무기, 영웅 이상 파츠가 달린 무기`, true); }
      const rects = [];
      idx.forEach(i => { if (rects.length < 8) rects.push(invRoot().querySelector(`[data-inv="${i}"]`)?.getBoundingClientRect()); });
      const r = picked.length ? C.meltList(picked) : C.meltAll();
      meltAllArm = false; meltSet.clear(); Snd.play('melt');
      renderBottom(); renderOverlay(); rects.forEach(rc => rc && meltFx(null, rc)); gaugeFlash();
      return say(`<b>${r.n}개를 분해했습니다.</b> 게이지 +${r.pts} (현재 ${meltNow()})`);
    }
    case 'craft': {
      legendMark();
      const r = C.craftPart();
      if (!r.ok) {
        if (r.reason === 'gauge') say(`게이지가 부족합니다. ${C.craftCost()}이 필요하고 지금은 ${S.melt || 0}입니다.`, true);
        else say('인벤토리가 가득 찼습니다. 칸을 비운 뒤 제조하세요.', true);
        return;
      }
      Snd.play('gen');
      newCell = r.i; const nc = newCell; setTimeout(() => { if (newCell === nc) newCell = -1; }, 500);
      if (r.item.g === 3) legSeen.add(r.item);
      if (r.item2 && r.item2.g === 3) legSeen.add(r.item2);
      renderBottom(); renderOverlay(); legendScan(); gradeFx(r.i, r.item.g, elO.querySelector('[data-act="craft"]'));
      if (r.item2) gradeFx(r.i2, r.item2.g, elO.querySelector('[data-act="craft"]'));   // 재련 숙련 (T33m): 하나 더
      const pl = (it) => (isBasePart(it) ? '<b class="btag">기지 파츠</b> ' : '') + partLine(it);
      say('제조: ' + pl(r.item) + (r.item2 ? '<br>하나 더: ' + pl(r.item2) : ''));
      return;
    }
    case 'meltOne': {                        // 분해: 고른 물건 하나를 녹인다 (등급과 강화 단계와 상관없이, 직접 골랐으므로). 두 번 눌러야 실행
      if (!sel || sel.from !== 'inv') return;
      const it = S.inv[sel.i]; if (!it || (it.kind !== 'p' && it.kind !== 'w')) return;
      if (!(confirmDrop && dropArmI === sel.i && armWhat === 'melt')) { confirmDrop = true; armWhat = 'melt'; dropArmI = sel.i; dropArmAt = performance.now(); Snd.play('tap'); renderBottom(); return; }
      const rc = elB.querySelector(`[data-inv="${sel.i}"]`)?.getBoundingClientRect();
      const pts = C.meltPart(sel.i); sel = null; confirmDrop = false; msg = ''; Snd.play('melt');
      renderWeapons(); renderBottom(); if (rc) meltFx(null, rc); gaugeFlash();
      return say(`<b>분해했습니다.</b> 게이지 +${pts} (현재 ${meltNow()})`);
    }
    case 'dropItem': {                       // 아이템·티켓 버리기: 두 번 눌러야 실행 (쌓인 것은 통째로)
      if (!sel || sel.from !== 'inv') return;
      const it = S.inv[sel.i]; if (!it || (it.kind !== 'i' && it.kind !== 't')) return;
      if (!(confirmDrop && dropArmI === sel.i && armWhat === 'drop')) { confirmDrop = true; armWhat = 'drop'; dropArmI = sel.i; dropArmAt = performance.now(); Snd.play('tap'); renderBottom(); return; }
      const nm = itemName(it), n = it.n > 1 ? ` ${it.n}개` : '';
      C.discard(sel.i); sel = null; confirmDrop = false; msg = ''; Snd.play('tap');
      renderWeapons(); renderBottom();
      return say(`<b>${nm}</b>${n} 버렸습니다.`);
    }
    case 'useItem': {
      if (!sel || sel.from !== 'inv') return;
      const it = C.S.inv[sel.i];
      if (it && it.id === 'pouch') { if (C.pouchMax(sel.i) < 1) return say('놓을 자리가 없습니다.', true); pouchI = sel.i; pouchN = C.pouchMax(sel.i); Snd.play('tap'); renderOverlay(); return; }
      useItemAt(sel.i); return;
    }
    case 'pouchM': case 'pouchP': { if (pouchI < 0) return; pouchN += name === 'pouchP' ? 1 : -1; Snd.play('tap'); renderOverlay(); return; }
    case 'pouchNo': pouchI = -1; Snd.play('tap'); renderOverlay(); return;
    case 'pouchOk': if (pouchI >= 0) useItemAt(pouchI, pouchN); return;
    case 'wantNo': wantI = -1; Snd.play('tap'); renderOverlay(); return;
    case 'promote': if (sel && sel.from === 'inv' && C.promoteInfo(sel.i)) promOpen(sel.i); return;   // 승급 창
    case 'promBase': promPick('base'); return;
    case 'promPart': { const at = { k: bmodal ? 'base' : wmodal, p: wpick }; if (wpick >= 0 && C.promoteInfo(at)) promOpen(at); return; }   // 대장간의 장착 파츠
    case 'promOk': promGo(); return;
    case 'promNo': if (!prm || prm.go) return; Snd.play('tap'); if (prm.k != null && prm.at != null) { prm.at = null; renderOverlay(); } else promClose(); return;
    case 'useTicket': if (sel && sel.from === 'inv') useTicketAt(sel.i); return;
    case 'bequip': if (sel && sel.from === 'inv') equipBasePart(sel.i); return;
    case 'bopen': openB(); return;
    case 'bandOpen': bandTap(-1); return;   // 기지 띠 (T44): 고른 물건이 있으면 그것을 놓고, 없으면 대장간 기지 탭
    case 'evoOpen': if (wmodal >= 0) { evoK = wmodal; Snd.play('tap'); renderOverlay(); } return;
    case 'evoClose': evoK = -1; Snd.play('tap'); renderOverlay(); return;
    case 'swOpen': if (wmodal >= 0 && S.slots[wmodal]) { swK = wmodal; swT = null; Snd.play('tap'); renderOverlay(); } return;   // 무기 교체 창 (T13f)
    case 'swClose': swK = -1; swT = null; Snd.play('tap'); renderOverlay(); return;
    case 'swOk': {
      if (swK < 0 || !swT) return;
      const k = swK, r = C.swapWeapon(k, swT);
      if (!r.ok) { if (r.reason === 'gold') say(`◆ ${fmtInt(r.cost - r.have)} 모자랍니다.`, true); return; }
      swK = -1; swT = null; fK = k; lastUp = { at: performance.now(), ok: true };   // 대장간의 그 무기 칩이 반짝인다
      Snd.play('swap'); renderAll();            // 증강 다시 고르기 창이 이어서 뜬다
      return;
    }
    case 'evoOk': {
      if (evoK < 0) return;
      const k = evoK, w = S.slots[k], r = C.evolve(k);
      if (!r.ok) { if (r.reason === 'shards') say(`조각이 부족합니다. ${C.CFG.evoCost}개가 필요합니다.`, true); return; }
      evoK = -1;
      closeW();                                 // 무기 창에서 눌렀다면 닫고, 그 무기 칸에서 진화 연출을 한다
      evoStart(w, k);
      return;
    }
    case 'skOpen': {
      const k = wmodal >= 0 ? wmodal : sel && sel.from === 'slot' ? sel.k : -1;
      if (k < 0 || !S.slots[k] || !S.slots[k].evo) return;
      skK = k; skSel = null; skBr = -1; skOv = -1; Snd.play('tap'); renderOverlay(); return;
    }
    case 'skGo': if (skK < 0 || skBr >= 0 || skOv < 0) return; skBr = skOv; skSel = null; skAnim = 1; Snd.play('tap'); renderOverlay(); return;
    case 'skClose': skK = -1; skSel = null; skAsk = null; Snd.play('tap'); renderAll(); return;
    case 'skUp': {
      if (skK < 0 || !skSel) return;
      if (skAltOthers(S.slots[skK], skSel).length && C.skillInfo(S.slots[skK], skSel).can) { skAsk = skSel; Snd.play('tap'); renderOverlay(); return; }   // 택일: 한 번 더 묻는다
      skDoUp(); return;
    }
    case 'skAltGo': if (skK < 0 || !skAsk) return; skSel = skAsk; skAsk = null; skDoUp(); return;
    case 'skAltNo': skAsk = null; Snd.play('tap'); renderOverlay(); return;
    case 'bup': doBaseUpgrade(); return;
    case 'wopen': if (sel && sel.from === 'slot') openW(sel.k); return;
    case 'wclose': closeW(); return;
    case 'augView': augOpen = !augOpen; Snd.play('tap'); renderOverlay(); return;
    case 'wup': if (wmodal >= 0) doUpgrade(wmodal); return;
    case 'wunequip': {
      if (wmodal < 0) return;
      if (C.isLocked(wmodal)) { say(LOCKED, true); updateWInfo(); return; }
      if (!C.unequipWeapon(wmodal)) { say('인벤토리에 빈 칸이 없습니다.', true); updateWInfo(); return; }
      closeW(); return;
    }
    case 'pswapOk': {
      if (!partSwap || partSwap.sel < 0 || performance.now() - pswapAt < 400) return;
      const pk = partSwap.k, pg = S.inv[partSwap.i].g, pj = partSwap.sel;
      const dup = pk !== 'base' && oneDup(partSwap.i, pk, partSwap.sel);
      const ok = pk === 'base' ? C.basePut(partSwap.i, partSwap.sel).ok : C.replacePart(partSwap.i, pk, partSwap.sel);
      if (ok) Snd.play('equip'); else if (dup) say(ONE_MSG, true);
      partSwap = null; renderAll(); if (ok) equipFx(pk, pg, pj); return;
    }
    case 'wputBack': wpickNew = -1; renderOverlay(); return;
    case 'wputOk': {
      if (wpickNew < 0 || wpick < 0 || performance.now() - wpickAt < 400) return;
      doWput(wpickNew); return;
    }
    case 'wpickBack': if (wpickNew >= 0) wpickNew = -1; else { wpick = -1; msg = ''; } renderOverlay(); return;
    case 'wdetach': {
      if (wpick < 0 || (wmodal < 0 && !bmodal)) return;
      const ok = bmodal ? C.baseDetach(wpick) : C.detachPart(wmodal, wpick);
      if (!ok) { say('인벤토리에 빈 칸이 없어 해제할 수 없습니다.', true); renderOverlay(); return; }
      wpick = -1; wpickNew = -1; Snd.play('equip'); renderAll(); return;
    }
  }
}
$('#app').addEventListener('click', (ev) => {
  const S = C.S;
  if (holdEat) { const eat = performance.now() < holdEat; holdEat = 0; if (eat) return; }   // 꾹 눌러 반복한 뒤 손을 뗄 때의 click: 한 번 더 실행하지 않는다 (T14c)
  if (vlt) return;                                   // 금고를 여는 중 (T25c)
  if (prm && prm.go) { if (performance.now() - prm.go > PRM.hit + 150) promEnd(); return; }   // 승급 연출 중: 합쳐진 뒤에 누르면 건너뛴다
  if (cxs.length && cxSkip()) return;                // 보상 카드가 뒤집히는 중 (T25d)
  if (skFx) return;                                  // 스킬 포인트 연출 중: 연타가 다음 강화나 창 바깥 누름으로 새지 않게 (T14a)
  // 무기 창이나 기지 창의 바깥 부분을 누르면 닫힌다
  if (ev.target === elO && mode === 'play' && S && evoK >= 0) { evoK = -1; renderOverlay(); return; }   // 진화 창은 바깥을 눌러도 닫힌다
  if (ev.target === elO && mode === 'play' && S && pouchI >= 0) { pouchI = -1; renderOverlay(); return; }
  if (ev.target === elO && mode === 'play' && S && bankUI) { bankUI = false; renderOverlay(); return; }
  if (ev.target === elO && mode === 'play' && S && prm) { promClose(); return; }
  if (ev.target === elO && mode === 'play' && S && wantI >= 0) { wantI = -1; renderOverlay(); return; }
  if (ev.target === elO && mode === 'play' && S && swK >= 0) { swK = -1; swT = null; renderOverlay(); return; }   // 교체 창도
  if (ev.target === elO && mode === 'play' && S && skK < 0 && !S.pendingAug && !partSwap && fOpen()) { closeW(); return; }
  if (pactIntro && S && S.pendingPact && elO.contains(ev.target)) { pactIntro = false; renderOverlay(); return; }   // 등장 연출은 누르면 건너뛴다
  const b = ev.target.closest('button'); if (!b) return;
  if (!downOnBtn && ev.detail > 0) return;           // 버튼이 아닌 곳을 눌렀는데 그 때문에 화면이 바뀌어 같은 자리에 버튼이 새로 생겼다면, 그 버튼은 반응하지 않는다
  Snd.ensure();
  if (performance.now() < suppressClick) return;   // 끌기가 끝난 직후의 누름은 무시
  if (b.id === 'pauseBtn') { pause(); return; }
  if (b.id === 'speedBtn') { if (speed === 1) speedSet(2); else if (!spdLock) speedSet(2, true); else speedSet(1); abKey = ''; renderWeapons(); renderBottom(); return; }   // 예고 막대는 속도에 맞춰 다시 만든다
  const ds = b.dataset;
  if (ds.sk != null) { if (skK < 0 || skAsk || skLock(ev)) return; skSel = ds.sk; Snd.play('tap'); renderOverlay(); return; }
  if (ds.skc != null) { if (skK < 0 || skAsk || skLock(ev)) return; const j = +ds.skc; if (j === skOv) { skBr = j; skSel = null; skAnim = 1; } else skOv = j; Snd.play('tap'); renderOverlay(); return; }   // 첫 화면의 가지 칸: 누르면 아래에 소개, 한 번 더 누르면 그 가지로 (T37)
  if (ds.skb != null) { if (skK < 0 || skAsk || skLock(ev)) return; const j = +ds.skb; if (j === skBr) return; if (j < 0) skOv = skBr; skBr = j; skSel = null; skAnim = 1; Snd.play('tap'); renderOverlay(); return; }   // 스킬 창 가지 (T37)
  if (ds.ar) {   // 다음 웨이브 확인 창의 줄: 그 일을 하는 곳으로
    const L = prepAsk ? askList() : [], r = L.find(o => o.id === ds.ar); if (!r) return;
    askEnd(); Snd.play('tap');
    if (r.id === 'up') openW(r.k);
    else if (r.id === 'part') { sel = { from: 'inv', i: r.i }; renderAll(); }
    else renderOverlay();
    return;
  }
  if (ds.opt) { if (!optsFrom || !OPTS.some(r => r.k === ds.opt)) return; opts[ds.opt] = !opts[ds.opt]; saveOpts(); Snd.play('tap'); renderOverlay(); if (ds.opt === 'partTip') renderWeapons(); return; }   // 설정 창의 켬/끔
  if (ds.hp != null) { if (!helpFrom) return; const k = +ds.hp; if (k < -1 || k >= HELP_PG.length) return; helpPg = k; Snd.play('tap'); renderOverlay(); return; }   // 도움말 목차와 묶음 페이지 (T16a)
  if (ds.pw) { if (pick && C.WEAPONS[ds.pw]) { pickTap(ds.pw); Snd.play('tap'); } return; }   // 시작 무기 고르기
  if (ds.hw || ds.hb) {                              // 도움말의 무기·보스 고르기: 스크롤이 튀지 않게 카드만 바꾼다
    if (!helpFrom) return;
    if (ds.hw && C.WEAPONS[ds.hw]) { helpW = ds.hw; const c = elO.querySelector('.hwc'); if (c) c.outerHTML = helpWCard(helpW); elO.querySelectorAll('[data-hw]').forEach(e => e.classList.toggle('on', e.dataset.hw === helpW)); }
    if (ds.hb && C.BOSS_IDS.includes(ds.hb)) { helpB = ds.hb; const c = elO.querySelector('.hbsel'); if (c) c.innerHTML = bossCard(helpB); elO.querySelectorAll('[data-hb]').forEach(e => e.classList.toggle('on', e.dataset.hb === helpB)); }
    Snd.play('tap'); return;
  }
  if (ds.theme) { const t = THEMES.find(x => x.id === ds.theme); if (t) { applyTheme(t, true); Snd.play('tap'); renderAll(); } return; }
  if (ds.tc) {                                       // 테스트 창의 체크 항목
    if (!testView || !isTest() || !C.test.set(ds.tc, !S.cheat[ds.tc])) return;
    saveTest(); Snd.play('tap'); renderAll(); return;
  }
  if (ds.bk) {   // 통장 넣기(+)·빼기(−) (T48). 동전이 쌓인 동전과 통장 사이를 오간다 (T48-그림)
    if (!bankUI) return;
    const q0 = C.intrNext(), g0 = Math.max(0, Math.floor(S.gold)), b0 = q0 ? q0.bank : 0, r = C.bankMove(+ds.bk || 0);
    if (!r.ok) return;
    const q1 = C.intrNext(), v = (q1 ? q1.bank : b0) - b0;
    BK.gold = g0; BK.bank = b0; renderOverlay(); renderBottom(); bkMoveFx(g0, b0, v); if (RM.matches) Snd.play('coin'); return;
  }   // 통장 넣기(+)·빼기(−) (T48)
  if (ds.tw) { testRun('give', ds.tw); return; }     // 테스트 창의 무기 받기
  if (ds.tb) { testRun('boss', ds.tb); return; }     // 테스트 창의 보스 고르기
  if (ds.tv) { const [id, d] = ds.tv.split('|'); tuneStep(id, +d); return; }   // 테스트 수치 조절의 − / +
  if (ds.act) {
    if ((ds.act === 'skUp' || ds.act === 'skClose' || ds.act === 'skGo') && skLock(ev)) return;   // 포인트로 스킬 창이 막 떴을 때 (T14a)
    if (prepWave() && PREP_LOCK.has(ds.act)) { say(PREP_MSG, true); return; }
    if (chHold() && PREP_LOCK.has(ds.act)) return;   // 도전을 막은 연출과 보상 카드 동안: 생성·대장간 등은 카드를 받은 뒤에
    if (ds.act === 'bandOpen') { const q = ev.target.closest('[data-bp]'); bandTap(q ? +q.dataset.bp : -1); return; }
    act(ds.act); return;
  }
  if (ds.aug != null || ds.rep != null) {
    if (!S || !S.pendingAug || performance.now() - augOpenAt < 400) return; // 연타 중 잘못 누르는 것 방지
    if (ds.aug != null) { augSel = +ds.aug; augRep = -1; augOpenAt = performance.now(); } else augRep = +ds.rep;
    Snd.play('tap'); renderOverlay(); return;
  }
  if (ds.chc != null) { chCard(+ds.chc); return; }   // 도전 보상 카드
  if (ds.pact != null) {
    if (!S || !S.pendingPact || pactSkip || performance.now() - pactOpenAt < 400) return;
    pactSel = +ds.pact; Snd.play('tap'); renderOverlay(); return;
  }
  if (mode !== 'play' || !S || S.pendingAug || S.pendingPact) return;
  if (ds.prep != null) {
    if (!partSwap || performance.now() - pswapAt < 400) return;
    partSwap.sel = +ds.prep; Snd.play('tap'); renderOverlay(); return;
  }
  if (partSwap) return;
  if (ds.prm != null) { if (prm && prm.at == null) { prm.at = { k: prm.k, p: +ds.prm }; prm.t0 = performance.now(); Snd.play('tap'); renderOverlay(); } return; }   // 승급할 파츠 고르기
  if (ds.wsel) { wantT = ds.wsel; Snd.play('tap'); renderOverlay(); return; }
  if (ds.want) { if (wantI >= 0) useItemAt(wantI, ds.want); return; }   // 보스 수배서
  if (ds.fcw != null) { if (!S.fcP) return; fcSel = +ds.fcw; Snd.play('tap'); renderOverlay(); return; }   // 집중: 사라질 무기 고르기
  if (ds.swt) { if (swK < 0 || !S.slots[swK] || ds.swt === S.slots[swK].type) return; swT = ds.swt; Snd.play('tap'); renderOverlay(); return; }   // 교체 창의 무기 고르기
  if (swK >= 0) return;
  const open = fOpen() || skK >= 0 || evoK >= 0;
  if (ds.ft && fOpen() && skK < 0 && evoK < 0) {      // 대장간 탭
    const t = ds.ft, cur = meltMode ? 'm' : bmodal ? 'b' : 'w';
    if (t !== cur) { Snd.play('tap'); openForge(t); }
    return;
  }
  if (ds.fw != null && wmodal >= 0 && skK < 0 && evoK < 0) {   // 대장간 무기 탭의 무기 고르기
    const k = +ds.fw; if (k !== wmodal && S.slots[k]) { Snd.play('tap'); openW(k); }
    return;
  }
  if (ds.inv != null && meltMode && skK < 0 && evoK < 0) return tapInv(+ds.inv);   // 용해로 탭의 칸
  if (ds.wpart != null && open) { wpick = +ds.wpart; wpickNew = -1; msg = ''; renderOverlay(); return; }
  if (ds.wput != null && open && wpick >= 0) {
    const holder = bmodal ? S.base : S.slots[wmodal];
    if (holder && holder.parts[wpick]) { wpickNew = +ds.wput; wpickAt = performance.now(); Snd.play('tap'); renderOverlay(); return; }   // 차 있는 칸: 비교 창
    doWput(+ds.wput); return;
  }
  if (open) return;
  if (ds.inv != null) return tapInv(+ds.inv);
  if (ds.ap) { if (apK >= 0) apGo(apK, ds.ap); return; }   // 액티브 고르기 칸
  if (ds.slot != null) return tapSlot(+ds.slot);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { ptrs.clear(); holdEnd(true); pause(); } });

/* ---------- 전장 그리기 ---------- */
function resize() {
  const r = wrap.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) return;
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  sc = r.width / C.W;
  C.setH(r.height / sc);
}
function ngon(x, y, r, n, rot) {
  for (let i = 0; i < n; i++) {
    const a = rot + i * 2 * Math.PI / n;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}
function enemyPath(e) {
  const x = e.x, y = e.y, r = e.r;
  ctx.beginPath();
  if (e.type === 'split' || e.by === 'split') {                              // 분열체와 갈라져 나온 것: 삼각형 조각
    for (const T of splitPieces(e)) { ctx.moveTo(T[0][0], T[0][1]); ctx.lineTo(T[1][0], T[1][1]); ctx.lineTo(T[2][0], T[2][1]); ctx.closePath(); }
    return;
  }
  switch (e.type) {
    case 'basic': ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); break;
    case 'runner': ctx.moveTo(x, y + r); ctx.lineTo(x - r * 0.9, y - r * 0.8); ctx.lineTo(x + r * 0.9, y - r * 0.8); ctx.closePath(); break;
    case 'swarm': ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); break;
    case 'heavy': ngon(x, y, r, 6, 0); break;
    case 'giant': helmPath(x, y + helmStep(e).dy, r); break;                     // 투구 (무늬는 drawHelmMark)
    case 'summon': ngon(x, y, r, 5, -Math.PI / 2); break;                       // 오각형
    case 'jammer':                                                             // 네모 두 짝 문 (무늬는 drawDoorMark)
      if (ctx.roundRect) ctx.roundRect(x - r * DOOR.hw, y - r * DOOR.hh, r * DOOR.hw * 2, r * DOOR.hh * 2, r * 0.1); else ctx.rect(x - r * DOOR.hw, y - r * DOOR.hh, r * DOOR.hw * 2, r * DOOR.hh * 2);
      break;
    case 'shield': shieldPath(e); break;                                       // 문장 방패 (무늬는 drawShieldMark, 기울기는 shPose)
    case 'jumble': {                                                           // 바람개비 (날개 넷, 돌아간 각 e._ang)
      const P = shPts(JUMBLE_SH, r, e._ang || 0);
      for (let i = 0; i < P.length; i++) { if (i) ctx.lineTo(x + P[i][0], y + P[i][1]); else ctx.moveTo(x + P[i][0], y + P[i][1]); }
      ctx.closePath();
      break;
    }
    case 'stone':                                                              // 석상 (모아이)
      for (let i = 0; i < MOAI.length; i++) { const p = MOAI[i]; if (i) ctx.lineTo(x + p[0] * r, y + p[1] * r); else ctx.moveTo(x + p[0] * r, y + p[1] * r); }
      ctx.closePath();
      break;
    case 'scale': ctx.arc(x, y, r * 0.9, 0, TAU); break;                       // 일식 (그림은 drawScale)
    case 'charge': ctx.save(); bullXf(e); bullPath(ctx, r); ctx.restore(); break;   // 황소 머리 (무늬는 drawBullMark, 자세는 chPose)
    case 'corrode': blobPath(ctx, corrPts(x, y, r, RM.matches ? 0 : performance.now() / 1000)); break;   // 일렁이는 얼룩 (무늬는 drawCorrMark)
    case 'ghost': ghostPath(x, y, r, e._gp || 0); break;                       // 망령: 둥근 머리, 물결치는 옷자락
    case 'crate': rrectPath(x, y, r * 0.86, r * 0.15); break;                   // 보급 상자: 모서리가 조금 둥근 네모
    case 'gold':                                                               // 보석 (위가 평평한 면, 아래가 뾰족)
      ctx.moveTo(x - r * 0.5, y - r * 0.62); ctx.lineTo(x + r * 0.5, y - r * 0.62); ctx.lineTo(x + r, y - r * 0.12); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y - r * 0.12); ctx.closePath();
      break;
    default: ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}
// 상태 이상을 눈에 띄게: 빙결은 얼음 덩어리, 둔화는 푸른 물듦, 화상은 주황 테두리, 그리고 머리 위 표식
function drawStatus(e, iced) {
  const now = performance.now(), burn = e.burnT > 0, slow = e.slowT > 0 && !iced, stun = e.stunT > 0 && !iced;
  if (iced) {
    const q = e.r * 1.25;
    ctx.fillStyle = 'rgba(170,235,255,.38)'; ctx.strokeStyle = '#e6fbff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(e.x - q, e.y - q, q * 2, q * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(e.x - q, e.y - q * 0.3); ctx.lineTo(e.x - q * 0.3, e.y - q); ctx.moveTo(e.x + q * 0.2, e.y + q); ctx.lineTo(e.x + q, e.y + q * 0.2); ctx.stroke();
  }
  if (slow) { enemyPath(e); ctx.fillStyle = 'rgba(110,200,255,.42)'; ctx.fill(); }
  if (burn) {
    enemyPath(e); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,150,50,.95)';
    ctx.setLineDash([5, 4]); ctx.lineDashOffset = -now / 40; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  const icons = [];
  if (burn) icons.push('b'); if (slow || iced) icons.push('s'); if (stun) icons.push('z'); if (e.vulnT > 0) icons.push('v');
  if (!icons.length) return;
  let x = e.x - (icons.length - 1) * 9; const y = e.y - e.r - (e.hp < e.maxHp ? 24 : 15);
  for (const k of icons) {
    if (k === 'b') {                        // 불꽃
      const f = 1 + 0.18 * Math.sin(now / 70 + e.x);
      ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.moveTo(x, y - 9 * f);
      ctx.quadraticCurveTo(x + 8, y - 1, x + 5, y + 5); ctx.quadraticCurveTo(x, y + 9, x - 5, y + 5); ctx.quadraticCurveTo(x - 8, y - 1, x, y - 9 * f); ctx.fill();
      ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(x, y + 2, 3, 0, 7); ctx.fill();
    } else if (k === 's') {                 // 눈꽃
      ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(x - Math.cos(a) * 7, y - Math.sin(a) * 7); ctx.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); }
      ctx.stroke();
    } else if (k === 'v') {                 // 취약: 보라색 조준선
      ctx.strokeStyle = '#c070ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.moveTo(x - 9, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y);
      ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 9); ctx.stroke();
      ctx.fillStyle = '#c070ff'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill();
    } else {                                // 기절: 빙빙 도는 별
      ctx.fillStyle = '#ffe66b';
      for (let i = 0; i < 3; i++) { const a = now / 150 + i * 2.094; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 7, y + Math.sin(a) * 3.5, 2.6, 0, 7); ctx.fill(); }
    }
    x += 18;
  }
}
// 천칭 (T31): 일식. 단단할 땐 해를 다 가린 짙은 달 (둘레에 코로나 빛살, 빛 테가 시계처럼 차고, 끝 무렵 해가 다시 나올 오른쪽 아래에 다이아몬드 반지가 커지며 달이 떨림).
// 해로 돌아갈 땐 달이 왼쪽 위로 빠져나간다. 연약할 땐 빛살 달린 해이고, 한동안 온전한 해였다가 끝 무렵 오른쪽 아래에서 달이 조금(22%) 다가와 잠깐 멈춘 뒤 단숨에 덮친다 (다 가리는 순간 단단함 시작)
const SC_HV = '#7f8ca8', SC_LT = '#f3e7bd';   // 체력 막대·거래 문장의 두 색 (등급 네 색과 겹치지 않는다)
const ECL_D = Math.SQRT1_2;                   // 달이 오는 방향 (오른쪽 아래)
const ECL = { creep: 0.22, cT: 2.1, pause: 0.8, lunge: 0.9, out: 0.6, ring: 1.6, shake: 0.5 };   // 해일 때 달이 다가오는 몫 / 다가오는·멈추는·덮치는·빠져나가는·반지가 커지는·떨리는 시간(초)
function eclPal() {
  return theme.scheme === 'light' ? { mA: '#4c556c', mB: '#232838', mS: '#1d2230', rim: 'rgba(255,255,255,.22)', lt: '#fbefc8', ltS: '#b08a2e', ltG: '#f0c75a', core: '#fffaf0' }
                  : { mA: '#262d40', mB: '#0b0e16', mS: '#6f7c9c', rim: 'rgba(200,215,255,.28)', lt: '#fff1c9', ltS: '#f5dc98', ltG: '#ffd27a', core: '#ffffff' };
}
const sc01 = (u) => u < 0 ? 0 : u > 1 ? 1 : u, eclOut = (u, n) => 1 - Math.pow(1 - sc01(u), n || 3), eclSm = (u) => { u = sc01(u); return u * u * (3 - 2 * u); };
function eclMoon(mx, my, r, P) {              // 달 (해 안쪽에 clip 된 상태에서 부른다)
  const g = ctx.createLinearGradient(mx - r * 0.7, my - r * 0.7, mx + r * 0.7, my + r * 0.7); g.addColorStop(0, P.mA); g.addColorStop(1, P.mB);
  ctx.beginPath(); ctx.arc(mx, my, r * 1.01, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.arc(mx, my, r * 0.95, Math.PI * 0.95, Math.PI * 1.55); ctx.lineWidth = 2; ctx.strokeStyle = P.rim; ctx.lineCap = 'round'; ctx.stroke();   // 왼쪽 위 가장자리의 옅은 빛
}
function drawScale(e) {
  const P = eclPal(), x = e.x, y = e.y, r = e.r * 0.9, D = C.SCALE_T, hv = !e.sc || e.sc.heavy, rem = e.sc ? Math.max(0, e.sc.t) : D, s = D - rem, u = sc01(s / D);
  const rm = RM.matches, t = rm ? 0 : performance.now() / 1000, sd = hash(e.born || 1), L = VX.light;
  let m = 0, mo = null;                       // 달 자리 (반지름 단위, 오른쪽 아래가 +), 빠져나가는 이전 달
  if (!hv) {
    const q = Math.min(1, D * 0.55 / (ECL.cT + ECL.pause + ECL.lunge)), tl = ECL.lunge * q, tp = ECL.pause * q, tc = ECL.cT * q;   // 간격이 짧으면 줄여서 온전한 해가 절반쯤은 보이게
    const f = rem <= tl ? ECL.creep + (1 - ECL.creep) * eclSm(1 - rem / tl) : rem <= tl + tp ? ECL.creep : ECL.creep * eclOut(1 - (rem - tl - tp) / tc, 2);   // 온전한 해 -> 다가옴 -> 멈춤 -> 덮침
    m = 2.12 * (1 - f);
    if (s < ECL.out) mo = -2.12 * eclOut(s / ECL.out, 3);
  }
  const cov = (q) => Math.pow(sc01(1 - Math.abs(q) / 2), 1.4);
  const Lv = hv ? 0 : 1 - Math.max(cov(m), mo == null ? 0 : cov(mo));   // 해가 드러난 몫
  const jt = hv && rem < ECL.shake && !rm ? (1 - rem / ECL.shake) * 1.8 : 0, jx = jt ? Math.sin(t * 53) * jt : 0, jy = jt ? Math.cos(t * 41) * jt : 0;
  VX.glow(x, y, r * (2 + 0.7 * Lv), P.ltG, (L ? 0.26 : 0.32) + (L ? 0.16 : 0.2) * Lv + (hv ? 0.1 * u : 0));   // 햇빛 / 코로나
  ctx.lineCap = 'round'; ctx.beginPath();     // 빛살: 해일 땐 길고 굵게, 가려질수록 짧고 옅게 (다 가리면 가는 코로나 빛살)
  for (let i = 0; i < 16; i++) {
    const b = i * TAU / 16 + t * 0.06 + sd * 6, h = hash(i * 7.1 + sd * 13), w = 0.85 + 0.15 * Math.sin(t * 1.7 + i * 2.3), len = r * (1.1 + (0.18 + 0.4 * h) * (0.45 + 0.55 * Lv) * w);
    ctx.moveTo(x + Math.cos(b) * r * 1.06, y + Math.sin(b) * r * 1.06); ctx.lineTo(x + Math.cos(b) * len, y + Math.sin(b) * len);
  }
  ctx.lineWidth = 1.6 + 1.4 * Lv; ctx.strokeStyle = rgba(P.ltG, 0.38 + 0.42 * Lv); ctx.stroke();
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r); g.addColorStop(0, P.core); g.addColorStop(0.6, P.lt); g.addColorStop(1, P.ltG);   // 해
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = e.flash > 0 && !hv ? TC.hit : g; ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = P.ltS; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, TAU); ctx.clip();   // 달 (해 안쪽만)
  if (m < 2.1) eclMoon(x + m * r * ECL_D + jx, y + m * r * ECL_D + jy, r, P);
  if (mo != null) eclMoon(x + mo * r * ECL_D, y + mo * r * ECL_D, r, P);
  ctx.restore();
  if (hv) {
    ctx.beginPath(); ctx.arc(x + jx, y + jy, r * 1.04, 0, TAU); ctx.lineWidth = 2.2; ctx.strokeStyle = rgba(P.ltG, L ? 0.75 : 0.6); ctx.stroke();   // 코로나 테
    ctx.beginPath(); ctx.arc(x + jx, y + jy, r * 1.01, 0, TAU); ctx.lineWidth = 2.6; ctx.strokeStyle = P.mS; ctx.stroke();
    const a0 = -Math.PI / 2, a1 = a0 + TAU * u, rr = r * 1.1;   // 빛 테: 위에서부터 시계 방향으로 찬다
    ctx.beginPath(); ctx.arc(x, y, rr, a0, a1); ctx.lineWidth = 7; ctx.strokeStyle = rgba(P.ltG, 0.25); ctx.stroke(); ctx.lineWidth = 2.6; ctx.strokeStyle = L ? P.ltS : rgba(P.core, 0.95); ctx.stroke();
    const dg = sc01(1 - rem / ECL.ring);       // 다이아몬드 반지: 해가 다시 나올 오른쪽 아래
    if (dg > 0) { const gx = x + r * 1.02 * ECL_D, gy = y + r * 1.02 * ECL_D; VX.glow(gx, gy, 8 + 30 * dg * dg, P.ltG, 0.75); twinkle(gx, gy, 4 + 13 * dg * dg, L ? P.ltS : P.core, 1); }
  }
  ctx.lineCap = 'butt';
}
// 돌격체가 돌진을 예고하는 동안에는 몸이 떨린다 (예고가 끝나 갈수록 세게)
function drawEnemy(e) {
  if (e.type === 'charge' && e.ch && e.ch.ph === 1) {
    const k = 1 - Math.max(0, e.ch.t) / C.CHG_WARN;
    ctx.save(); ctx.translate(Math.sin(performance.now() / 23) * (0.8 + 2.6 * k), 0); drawEnemy0(e); ctx.restore(); return;
  }
  if (e.type === 'stone' && C.S.m3 && C.S.m3.sw && !RM.matches) {   // 석화체가 판의 칸을 굳히려 할 때: 몸이 잘게 떤다
    ctx.save(); ctx.translate(Math.sin(performance.now() / 19) * 1.3, 0); drawEnemy0(e); ctx.restore(); return;
  }
  if (e.rg > 0) regenGlow(e, true);
  if (e.agRot && !RM.matches) {                  // 반중력에 날아가는 적은 구르고, 서면 가까운 바른 자세로 돌아온다
    const m = C.S.t - (e.agS || -9), a = m < 0.02 ? e.agRot : m < 0.3 ? e.agRot + (Math.round(e.agRot / TAU) * TAU - e.agRot) * VX.ease(m / 0.3, 2) : 0;
    if (m >= 0.3) e.agRot = 0;
    if (a) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(a); ctx.translate(-e.x, -e.y); drawEnemy0(e); ctx.restore(); if (e.hl > 0) healGlow(e); if (e.rg > 0) regenGlow(e); return; }
  }
  drawEnemy0(e);
  if (e.hl > 0) healGlow(e);
  if (e.rg > 0) regenGlow(e);
}
// 망령체 (T13a): 둥근 머리에서 곧게 내려와 아래 끝이 세 갈래 물결 옷자락. ph: 옷자락이 일렁이는 위상 (갈래마다 조금씩 다르게)
function ghostPath(x, y, r, ph) {
  const hw = r * 0.82, top = y - r * 0.12, bot = y + r * 0.78;
  ctx.moveTo(x - hw, bot + r * 0.06 * Math.sin(ph + 2.4)); ctx.lineTo(x - hw, top); ctx.arc(x, top, hw, Math.PI, 0); ctx.lineTo(x + hw, bot + r * 0.06 * Math.sin(ph));
  for (let i = 0; i < 3; i++) {
    const x0 = x + hw - 2 * hw * i / 3, x1 = x0 - 2 * hw / 3, dip = r * (0.3 + 0.07 * Math.sin(ph * 0.8 + i * 2.1));
    ctx.quadraticCurveTo((x0 + x1) / 2 + r * 0.05 * Math.sin(ph + i), bot - dip * 1.6, x1, bot + r * 0.06 * Math.sin(ph + (i + 1) * 0.8));
  }
  ctx.closePath();
}
// 망령체의 눈 (안쪽 2px 선): 천천히 떠다니고 가끔 감는다
function drawGhostMark(e, col) {
  const now = performance.now(), sd = (e.lane || 0) * 1.7, bl = RM.matches ? 1 : (((now / 1000 + sd) % 4.3) < 0.14 ? 0.15 : 1);
  const dx = RM.matches ? 0 : Math.sin(now / 900 + sd) * e.r * 0.05;
  ctx.lineWidth = 2; ctx.strokeStyle = col;
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(e.x + k * e.r * 0.3 + dx, e.y - e.r * 0.12, e.r * 0.12, e.r * 0.19 * bl, 0, 0, Math.PI * 2); ctx.stroke(); }
}
// 망령 회복 (T13a): 망령 블록과 이어진 무기에 맞은 적. 몸 둘레에 옅은 청록 빛이 번졌다 사라진다
function healGlow(e) { const q = Math.min(1, e.hl / 0.3); VX.glow(e.x, e.y, e.r * 2, TC.ghost, (VX.light ? 0.34 : 0.46) * q); }
// 재생 (도전 웨이브): 몸 둘레에 옅은 풀빛이 숨 쉬고, 작은 십자가 저마다 다른 때에 떠오르며 옅어진다
let rgF = 0, rgN = 0;   // 빛 번짐은 한 프레임에 8명까지 (드는 시간이 그리는 장 수에 비례한다. 나머지는 십자만)
function regenGlow(e, under) {   // under: 몸 아래에 깔리는 빛 (적의 윤곽색과 섞여 탁해지지 않게)
  const q = Math.min(1, e.rg / 0.3), now = performance.now(), L = VX.light, col = L ? '#2c9a3f' : '#86f59a', sd = (e.born * 7.3 + e.lane * 3.1) % 10, rm = RM.matches;
  if (under) { if (rgF !== last) { rgF = last; rgN = 0; } if (rgN++ < 8) VX.glow(e.x, e.y, e.r * 2.1, col, (L ? 0.62 : 0.6) * q * (rm ? 1 : 0.8 + 0.2 * Math.sin(now / 330 + sd))); return; }
  if (rm) return;
  ctx.lineCap = 'round'; ctx.lineWidth = 2.4; ctx.strokeStyle = col;
  for (let k = 0; k < 2; k++) {
    const u0 = now / (1150 + 260 * k) + hash(sd + k * 4.7), n = Math.floor(u0), u = u0 - n, h = hash(n * 1.9 + sd + k);
    const x = e.x + (h - 0.5) * e.r * 1.7 + Math.sin(u * 4 + h * 9) * 1.5, y = e.y + e.r * 0.35 - u * e.r * 1.5, z = (3.4 + 2 * hash(h * 31)) * (1 - 0.35 * u);
    ctx.globalAlpha = q * Math.sin(Math.PI * u) * 0.9; ctx.beginPath(); ctx.moveTo(x - z, y); ctx.lineTo(x + z, y); ctx.moveTo(x, y - z); ctx.lineTo(x, y + z); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
// 정예: 같은 모양의 바깥 윤곽을 한 겹 더
function drawElite(e, col) { const r0 = e.r; e.r = r0 * 1.3; enemyPath(e); e.r = r0; ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(col, 0.6); ctx.stroke(); }
// 돌격체 (T31): 황소 머리. 위로 솟았다가 옆으로 넓게 퍼지는 뿔, 옆으로 난 귀, 좁은 주둥이로 좁아지는 얼굴, 날카로운 눈 (사용자가 고름).
// 가끔 콧김을 내뿜고, 레인을 옮기기 전(1.6초)에는 고개를 숙이며 떨고 콧김이 잦아지며 눈에 빛이 번진다. 옮기는 동안은 그쪽으로 기운다
// 모양은 반지름 1 기준 오른쪽 반 (왼쪽은 뒤집음). 얼굴은 가로 1.25배, 뿔과 귀는 그만큼 바깥으로. 전체를 BS 배로 줄이고 BY 만큼 내려 뿔 끝이 체력 막대에 닿지 않게
const bmap = (L, f) => L.map(c => [c[0], ...c.slice(1).map((v, i) => i % 2 ? v : f(v))]);
const BULL = {
  head: bmap([['M', -0.34, -0.5], ['Q', 0, -0.57, 0.34, -0.5], ['L', 0.42, -0.3], ['L', 0.4, -0.12], ['Q', 0.36, 0.2, 0.2, 0.58], ['L', 0.19, 0.76], ['Q', 0.16, 0.9, 0, 0.9]], (x) => x * 1.25),
  horn: bmap([['M', 0.34, -0.5], ['C', 0.72, -0.5, 1.0, -0.58, 0.9, -1.0], ['C', 1.16, -0.68, 1.0, -0.3, 0.42, -0.3]], (x) => x + 0.09),
  ear: bmap([['M', 0.41, -0.21], ['Q', 0.76, -0.3, 0.97, -0.12], ['Q', 0.72, 0.03, 0.39, -0.06]], (x) => x + 0.1),
  bs: 0.9, by: 0.07,
};
function bullRun(g, r, L, k, rev) {   // k: 1 오른쪽, -1 왼쪽. rev: 끝에서 처음으로 (머리 왼쪽 반을 이어 그릴 때)
  const X = (v) => k * v * r * BULL.bs, Y = (v) => (v * BULL.bs + BULL.by) * r;
  if (!rev) { for (const c of L) { if (c[0] === 'M') g.moveTo(X(c[1]), Y(c[2])); else if (c[0] === 'L') g.lineTo(X(c[1]), Y(c[2])); else if (c[0] === 'Q') g.quadraticCurveTo(X(c[1]), Y(c[2]), X(c[3]), Y(c[4])); else g.bezierCurveTo(X(c[1]), Y(c[2]), X(c[3]), Y(c[4]), X(c[5]), Y(c[6])); } return; }
  for (let i = L.length - 1; i >= 1; i--) {
    const c = L[i], p = L[i - 1], pe = p[0] === 'Q' ? [p[3], p[4]] : p[0] === 'C' ? [p[5], p[6]] : [p[1], p[2]];
    if (c[0] === 'L') g.lineTo(X(pe[0]), Y(pe[1])); else if (c[0] === 'Q') g.quadraticCurveTo(X(c[1]), Y(c[2]), X(pe[0]), Y(pe[1])); else g.bezierCurveTo(X(c[3]), Y(c[4]), X(c[1]), Y(c[2]), X(pe[0]), Y(pe[1]));
  }
}
function bullPath(g, r) {   // g: 캔버스 또는 svgRec (가운데가 0,0)
  bullRun(g, r, BULL.head, 1); bullRun(g, r, BULL.head, -1, true); g.closePath();
  for (const k of [1, -1]) { bullRun(g, r, BULL.horn, k); g.closePath(); bullRun(g, r, BULL.ear, k); g.closePath(); }
}
const BULL_EYE = [[0.442, -0.159], [0.11, 0.06], [0.348, 0.05]], BULL_NOSE = [[0.06, 0.72], [0.11, 0.79]];   // 눈 (바깥 위, 안쪽 아래, 바깥 아래), 콧구멍 틈
const bullP = (r, x, y) => [x * r * BULL.bs, (y * BULL.bs + BULL.by) * r];
// 돌격체 상태: 곧 옮겨 갈 때(예고 1.6초) pre 0 -> 1, 옮겨 가는 중 mv, 갈 방향 dir
function chgState(e) {
  const c = e.ch, w = c && c.pw && c.ph === 0 && c.t < 1.6, to = w ? C.chaseTo(e) : e.lane;
  const pre = w && to !== e.lane ? 1 - Math.max(0, c.t) / 1.6 : 0;
  return { pre, mv: !!(c && c.ph === 2), dir: pre > 0 ? Math.sign(to - e.lane) : c && c.ph === 2 ? Math.sign((c.to + 0.5) * C.LW - e.x) : 0 };
}
function chPose(e) {   // 몸을 그리기 전에 한 번: 떨림 e._cx, 숙임 e._cy, 기울기 e._ar
  const s = chgState(e), t = RM.matches ? 0 : performance.now() / 1000, dt = VX.dt || 0.016; e._cs = s;
  e._cx = s.pre > 0 && !RM.matches ? Math.sin(t * 46) * 1.4 * s.pre : 0; e._cy = s.pre * e.r * 0.06 * (0.6 + 0.4 * Math.abs(Math.sin(t * 6)));
  const tg = s.mv ? -s.dir * 0.18 : 0; e._ar = e._ar == null || RM.matches ? tg : e._ar + (tg - e._ar) * Math.min(1, dt * 8);
}
function bullXf(e) { ctx.translate(e.x + (e._cx || 0), e.y + (e._cy || 0)); ctx.rotate(e._ar || 0); }
function drawBullMark(e, col) {
  const r = e.r, s = e._cs || chgState(e), t = RM.matches ? 0 : performance.now() / 1000, P = (x, y) => bullP(r, x, y);
  ctx.save(); bullXf(e); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (s.pre > 0.05) for (const k of [-1, 1]) VX.glow(...P(k * 0.24, -0.03), r * 0.34, col, 0.45 * s.pre);
  ctx.fillStyle = col;
  for (const k of [-1, 1]) { ctx.beginPath(); BULL_EYE.forEach((p, i) => i ? ctx.lineTo(...P(k * p[0], p[1])) : ctx.moveTo(...P(k * p[0], p[1]))); ctx.closePath(); ctx.fill(); }   // 날카로운 눈: 바깥 위에서 안쪽 아래로 기운 쐐기
  ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.beginPath(); for (const k of [-1, 1]) { ctx.moveTo(...P(k * BULL_NOSE[0][0], BULL_NOSE[0][1])); ctx.lineTo(...P(k * BULL_NOSE[1][0], BULL_NOSE[1][1])); } ctx.stroke();
  if (!RM.matches) {   // 콧김: 콧구멍에서 옆 아래로 가는 결 둘이 퍼지며 옅어진다
    const per = 2.8 - 2.0 * s.pre, u = ((t + hash(e.born || 1) * 3) % per) / Math.min(0.7, per);
    if (u < 1) { ctx.lineWidth = 2; for (const k of [-1, 1]) for (let j = 0; j < 2; j++) {
      const [ox, oy] = P(k * (0.14 + 0.24 * u + j * 0.05), 0.84 + 0.1 * u + j * 0.09);
      ctx.strokeStyle = rgba(col, 0.6 * (1 - u) * (j ? 0.6 : 1)); ctx.beginPath(); ctx.moveTo(ox, oy); ctx.quadraticCurveTo(ox + k * r * 0.08, oy - r * 0.03, ox + k * r * 0.16, oy + r * 0.01); ctx.stroke(); } }
  }
  ctx.restore();
}
// SVG 경로를 캔버스 경로처럼 만든다 (같은 그림 함수로 도움말 아이콘을 그리려고)
function svgRec() { let d = ''; const f = (v) => v.toFixed(1);
  return { moveTo(x, y) { d += `M${f(x)} ${f(y)}`; }, lineTo(x, y) { d += `L${f(x)} ${f(y)}`; }, quadraticCurveTo(a, b, x, y) { d += `Q${f(a)} ${f(b)} ${f(x)} ${f(y)}`; },
    bezierCurveTo(a, b, c, h, x, y) { d += `C${f(a)} ${f(b)} ${f(c)} ${f(h)} ${f(x)} ${f(y)}`; }, closePath() { d += 'Z'; }, get d() { return d; } }; }
// 교란체·석화체 모양 (T12 O2). 다른 보스와 같은 그림체: 반투명 채움, 굵은 색 윤곽(drawEnemy0). 안쪽 2px 선. 석화체는 석상 얼굴 (사용자 2026-12-03, 예전의 깎인 바위 대신).
// 석화체: 석상 (모아이). 반지름 1 기준 윤곽과 얼굴 선 (눈썹에서 코로 이어지는 선, 입)
const MOAI_R = [[0.56, -1.02], [0.66, -0.3], [0.56, -0.16], [0.72, 0.66], [0.42, 1.02]], MOAI = MOAI_R.concat(MOAI_R.slice().reverse().map(p => [-p[0], p[1]]));
const MOAI_F = [[[-0.44, -0.3], [-0.13, -0.3], [-0.22, 0.3], [0.22, 0.3], [0.13, -0.3], [0.44, -0.3]], [[-0.26, 0.62], [0.26, 0.62]]];
const MOAI_D = MOAI_F.map(L => 'M' + L.map(p => p.join(' ')).join('L')).join('');
// 교란체: 바람개비. 날개 하나 (반지름 1 기준 [각도, 거리]): 끝, 뒤로 휘는 배, 다음 날개 뿌리 쪽. 접힌 선은 핀에서 끝과 배 사이(FOLD 각)로
const BLADE = [[0, 1.1], [0.98, 0.68], [Math.PI / 2 - 0.1, 0.22]], FOLD = 0.4;   // 날개가 가늘어 다른 보스와 덩치가 비슷하게 반지름보다 조금 크게
const JUMBLE_SH = []; for (let k = 0; k < 4; k++) for (const [a, q] of BLADE) JUMBLE_SH.push([a + k * Math.PI / 2 - Math.PI / 2, q]);
function shPts(sh, r, rot) { const o = rot || 0; return sh.map(([a, q]) => [Math.cos(a + o) * q * r, Math.sin(a + o) * q * r]); }
// 교란체가 도는 각 e._ang: 천천히, 판의 줄을 예고하는 동안 빨리 (빠르기는 서서히 바뀐다). 움직임 줄이기면 돌지 않는다
function jumbleSpin(e) {
  const on = !!(C.S.m3 && C.S.m3.jw && !C.S.m3.jw.rp), dt = VX.dt || 0.016, w0 = e._w == null ? 0.8 : e._w;
  e._w = w0 + ((on ? 4 : 0.8) - w0) * Math.min(1, dt * 3);
  if (e._ang == null) e._ang = hash(e.born) * 6.28;
  if (!RM.matches) e._ang -= e._w * dt;
}
function drawJumbleMark(e, col) {                // 접힌 선 넷과 가운데 핀
  const x = e.x, y = e.y, r = e.r, a0 = (e._ang || 0) - Math.PI / 2 + FOLD;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2; ctx.moveTo(x + Math.cos(a) * r * 0.17, y + Math.sin(a) * r * 0.17); ctx.lineTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82); }
  ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(x, y, r * 0.15, 0, Math.PI * 2); ctx.fillStyle = theme.v.bg; ctx.fill(); ctx.fillStyle = rgba(col, 0.28); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.05, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
}
// 석화체의 얼굴 (안쪽 2px 선). 판의 칸을 굳히려 할 때(예고) 눈썹 밑의 눈이 켜져 깜빡인다 (몸이 떠는 것은 drawEnemy)
function drawStoneMark(e, col) {
  const x = e.x, y = e.y, r = e.r, b = C.S.m3;
  ctx.beginPath();
  for (const L of MOAI_F) L.forEach((p, i) => i ? ctx.lineTo(x + p[0] * r, y + p[1] * r) : ctx.moveTo(x + p[0] * r, y + p[1] * r));
  ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.stroke();
  if (!b || !b.sw) return;
  ctx.fillStyle = rgba(col, RM.matches ? 0.9 : 0.65 + 0.35 * Math.sin(performance.now() / 130));
  for (const k of [-1, 1]) ctx.fillRect(x + (k * 0.335 - 0.085) * r, y - 0.2 * r, 0.17 * r, 0.13 * r);
}
// 돌격체: 예고하는 레인을 아래로 흐르는 갈매기표와 옅은 띠로 물들이고, 돌진할 때는 지나온 자리에 옅어지는 잔상을 남긴다 (화면용 기록은 적 객체에)
function drawCharge(e, H, now) {
  const c = e.ch, col = ECOL.charge;
  const pw = c && c.pw && c.ph === 0 && c.t < 1.6 ? C.chaseTo(e) : -1;   // 연결 모드: 곧 옮겨 갈 레인 (그동안 때린 무기에 따라 바뀐다)
  if (c && c.ph === 1 || pw >= 0 && pw !== e.lane) {
    const k = 1 - Math.max(0, c.t) / (c.pw ? 1.6 : C.CHG_WARN), L = C.LW, x0 = (c.pw ? pw : c.to) * L, y0 = Math.max(0, e.y - e.r * 0.4);
    const g = ctx.createLinearGradient(0, y0, 0, H);
    const a = (0.07 + 0.16 * k) * (0.75 + 0.25 * Math.sin(now / 70));
    g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.18, rgba(col, a)); g.addColorStop(1, rgba(col, a * 0.55));
    ctx.fillStyle = g; ctx.fillRect(x0 + 3, y0, L - 6, H - y0);
    ctx.lineWidth = 3; ctx.lineJoin = 'round'; const cx = x0 + L / 2, span = H - y0;
    for (let i = 0; i < 5; i++) {
      const u = ((now / 900) + i / 5) % 1, yy = y0 + 30 + u * (span - 40), al = (0.2 + 0.55 * k) * Math.min(1, u * 5, (1 - u) * 4);
      ctx.strokeStyle = rgba(col, al); ctx.beginPath(); ctx.moveTo(cx - 13, yy - 7); ctx.lineTo(cx, yy + 5); ctx.lineTo(cx + 13, yy - 7); ctx.stroke();
    }
    ctx.setLineDash([6, 6]); ctx.lineDashOffset = -now / 30; ctx.lineWidth = 2; ctx.strokeStyle = rgba(col, 0.35 + 0.4 * k);
    ctx.beginPath(); ctx.moveTo(e.x, e.y + e.r * 0.6); ctx.quadraticCurveTo((e.x + cx) / 2, e.y + e.r * 1.6, cx, e.y + e.r * 2.2); ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
  const tr = e._tr || (e._tr = []);
  if (c && c.ph === 2) tr.push({ x: e.x, y: e.y, t: now });
  while (tr.length && now - tr[0].t > 380) tr.shift();
  if (tr.length > 1) {
    for (let i = 0; i < tr.length - 1; i++) {
      const q = tr[i], u = 1 - (now - q.t) / 380, r = e.r * (0.82 + 0.18 * u);
      enemyPath({ type: 'charge', x: q.x, y: q.y, r, _ar: e._ar });
      ctx.fillStyle = rgba(col, 0.16 * u * u); ctx.fill();
    }
  }
}
// 황금체 (T11②): 금빛 보석. 은은한 빛 번짐, 비스듬히 지나가는 반짝임, 둘레에서 깜빡이는 작은 별, 떨어지는 금가루
function gemFacets(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x - r, y - r * 0.12); ctx.lineTo(x + r, y - r * 0.12);
  ctx.moveTo(x - r * 0.5, y - r * 0.62); ctx.lineTo(x - r * 0.24, y - r * 0.12); ctx.lineTo(x, y - r * 0.62); ctx.lineTo(x + r * 0.24, y - r * 0.12); ctx.lineTo(x + r * 0.5, y - r * 0.62);
  ctx.moveTo(x - r * 0.24, y - r * 0.12); ctx.lineTo(x, y + r); ctx.lineTo(x + r * 0.24, y - r * 0.12);
}
function twinkle(x, y, s, col, a) {           // 네 갈래 작은 별
  if (!(s > 0.3) || !(a > 0.02)) return;
  ctx.fillStyle = rgba(col, a); ctx.beginPath();
  ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.22, y - s * 0.22); ctx.lineTo(x + s, y); ctx.lineTo(x + s * 0.22, y + s * 0.22);
  ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.22, y + s * 0.22); ctx.lineTo(x - s, y); ctx.lineTo(x - s * 0.22, y - s * 0.22); ctx.closePath(); ctx.fill();
}
function drawGold(e) {
  const x = e.x, y = e.y, now = performance.now(), sd = e.born * 7.31, light = theme.scheme === 'light';
  const r = e.r * (e.flash > 0 ? 1.06 : 1), pulse = 0.5 + 0.5 * Math.sin(now / 420 + sd);
  VX.glow(x, y + r * 0.05, r * 2.3, TC.goldB, (light ? 0.22 : 0.3) + 0.1 * pulse);
  if (!RM.matches) {                         // 금가루: 몸에서 떨어져 흩날린다 (흔적)
    for (let n = VX.rate(16); n > 0; n--) { const a = Math.random() * 6.283, q = Math.random() * r * 0.8; VX.spark(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7, (Math.random() - 0.5) * 30, -15 - Math.random() * 25, 0.5 + Math.random() * 0.5, 1.4 + Math.random() * 1.6, TC.goldB, 60, 1.5, 2); }
  }
  const o = { type: 'gold', x, y, r };
  enemyPath(o);
  const g = ctx.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, TC.goldA); g.addColorStop(0.55, TC.goldB); g.addColorStop(1, light ? '#c99700' : '#e0a812');
  ctx.fillStyle = e.flash > 0 ? TC.goldA : g; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = light ? 'rgba(120,80,0,.16)' : 'rgba(110,60,0,.22)';   // 왼쪽 아래 면은 조금 어둡게, 오른쪽 위 면은 밝게
  ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.12); ctx.lineTo(x - r * 0.24, y - r * 0.12); ctx.lineTo(x, y + r); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(x + r * 0.24, y - r * 0.12); ctx.lineTo(x + r * 0.5, y - r * 0.62); ctx.lineTo(x + r, y - r * 0.12); ctx.closePath(); ctx.fill();
  const sw = ((now / 1900 + hash(sd)) % 1) * 1.6 - 0.3;   // 반짝임: 1.9초마다 비스듬히 한 번 지나간다
  if (sw > -0.2 && sw < 1.2) {
    const bx = x - r * 1.2 + sw * r * 2.4, al = Math.sin(Math.max(0, Math.min(1, (sw + 0.2) / 1.4)) * Math.PI);
    ctx.fillStyle = `rgba(255,255,255,${0.55 * al})`; ctx.beginPath();
    ctx.moveTo(bx - r * 0.1, y - r); ctx.lineTo(bx + r * 0.16, y - r); ctx.lineTo(bx - r * 0.34, y + r); ctx.lineTo(bx - r * 0.6, y + r); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  if (drawCorr(e)) { }
  gemFacets(x, y, r); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(TC.gold, light ? 0.55 : 0.6); ctx.stroke();
  enemyPath(o); ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = e.slowT > 0 ? '#8fe3ff' : TC.gold; ctx.stroke(); ctx.lineJoin = 'miter';
  for (let i = 0; i < 3; i++) {              // 둘레의 작은 별: 자리와 크기가 매번 조금씩 다르다
    const ph = now / 1250 + i / 3 + hash(sd + i), cyc = Math.floor(ph), u = ph - cyc, hs = hash(cyc * 3.7 + i * 11 + sd);
    const a = hs * 6.283, d = r * (0.95 + 0.45 * hash(cyc * 1.3 + i)), sz = (3 + 4 * hash(cyc + i * 5)) * Math.sin(u * Math.PI);
    twinkle(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, sz, light ? TC.gold : '#fff6cc', 0.9 * Math.sin(u * Math.PI));
  }
  drawStatus(e, false);
  if (e.hp < e.maxHp) {                      // 체력 막대
    const w = r * 1.9, h = 6, bx = x - w / 2, by = y - r - 14;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(bx, by, w, h);
    ctx.fillStyle = TC.goldB; ctx.fillRect(bx, by, w * Math.max(0, e.hp / e.maxHp), h);
  }
}
// 황금체 예고: 붉은 경보 대신 금빛 띠. 테두리는 깜빡이지 않고 은은하게 숨 쉬고, 글자 위로 빛이 지나가며, 띠 둘레에서 작은 별이 차례로 반짝인다
function drawGoldWarnBand(f, p, H) {
  const al = Math.min(1, (1 - p) * 6, p * 5), now = performance.now(), W = C.W, y0 = H * 0.3, bh = 132;
  const br = 0.5 + 0.5 * Math.sin(now / 380);
  ctx.lineWidth = 14; ctx.strokeStyle = rgba(TC.goldB, (0.25 + 0.2 * br) * al); ctx.strokeRect(7, 7, W - 14, H - 14);
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(TC.gold, 0.6 * al); ctx.strokeRect(16, 16, W - 32, H - 32);
  const bg = ctx.createLinearGradient(0, y0, 0, y0 + bh);
  bg.addColorStop(0, `rgba(58,40,0,${0.88 * al})`); bg.addColorStop(0.5, `rgba(92,64,4,${0.88 * al})`); bg.addColorStop(1, `rgba(58,40,0,${0.88 * al})`);
  ctx.fillStyle = bg; ctx.fillRect(0, y0, W, bh);
  ctx.fillStyle = rgba(TC.goldB, 0.9 * al); ctx.fillRect(0, y0, W, 3); ctx.fillRect(0, y0 + bh - 3, W, 3);
  const sx = ((now / 1400) % 1) * (W + 300) - 150;   // 글자 위로 지나가는 빛
  const tg = ctx.createLinearGradient(sx - 90, 0, sx + 90, 0);
  tg.addColorStop(0, rgba('#ffd84a', al)); tg.addColorStop(0.5, rgba('#fffbe6', al)); tg.addColorStop(1, rgba('#ffd84a', al));
  ctx.textAlign = 'center'; ctx.font = '42px "Do Hyeon", sans-serif'; ctx.fillStyle = tg;
  ctx.fillText('황금 보스', W / 2, y0 + 46);
  ctx.fillStyle = `rgba(255,236,170,${al})`; ctx.font = '24px "Do Hyeon", sans-serif'; ctx.fillText(f.text, W / 2, y0 + 74);
  ctx.fillStyle = `rgba(255,244,214,${al})`; ctx.font = '17px "Do Hyeon", sans-serif';
  const lines = []; let cur = '';
  for (const wd of (f.hint || '').split(' ')) { if (cur && ctx.measureText(cur + ' ' + wd).width > W - 50) { lines.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd; }
  lines.push(cur); lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y0 + 98 + i * 20));
  for (let i = 0; i < 7; i++) {             // 띠 둘레의 별: 자리와 크기가 매번 조금씩 다르다
    const ph = now / 900 + i / 7, cyc = Math.floor(ph), u = ph - cyc, h1 = hash(cyc * 3.1 + i), h2 = hash(cyc * 1.7 + i * 5);
    twinkle(14 + (W - 28) * h1, y0 - 10 + (bh + 20) * h2, (4 + 5 * hash(cyc + i * 2)) * Math.sin(u * Math.PI), '#fff3c4', 0.9 * al * Math.sin(u * Math.PI));
  }
}
// 황금체가 있는 동안 전장 분위기: 위아래 가장자리가 옅은 금빛으로 물들고, 금가루가 천천히 떠오르며 반짝인다 (나타날 때 서서히, 사라진 뒤에도 서서히)
let goldAmb = 0, goldAmbAt = 0;
function drawGoldAmb(S, H, now) {
  let on = !!(S.pendingBoss && S.pendingBoss.type === 'gold');
  if (!on) for (let i = 0, n = S.enemies.length; i < n; i++) if (S.enemies[i].gd && !S.enemies[i].dead) { on = true; break; }
  const dt = Math.min(0.1, Math.max(0, (now - goldAmbAt) / 1000)); goldAmbAt = now;
  goldAmb = on ? Math.min(1, goldAmb + dt / 0.9) : Math.max(0, goldAmb - dt / 1.4);
  if (goldAmb <= 0.004) return;
  const a = goldAmb * goldAmb * (3 - 2 * goldAmb), W = C.W, light = theme.scheme === 'light', br = 0.85 + 0.15 * Math.sin(now / 900);
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.42);
  top.addColorStop(0, rgba(TC.goldB, (light ? 0.2 : 0.17) * a * br)); top.addColorStop(1, rgba(TC.goldB, 0));
  ctx.fillStyle = top; ctx.fillRect(0, 0, W, H * 0.42);
  const bot = ctx.createLinearGradient(0, H, 0, H * 0.8);
  bot.addColorStop(0, rgba(TC.goldB, (light ? 0.14 : 0.11) * a)); bot.addColorStop(1, rgba(TC.goldB, 0));
  ctx.fillStyle = bot; ctx.fillRect(0, H * 0.8, W, H * 0.2);
  const col = light ? TC.gold : TC.goldA, t = now / 1000;
  for (let i = 0; i < 20; i++) {            // 금가루: 레인마다 고르게 퍼지지 않게 자리, 빠르기, 흔들림을 해시로
    const h1 = hash(i * 7.31), h2 = hash(i * 3.17 + 1), h3 = hash(i * 1.91 + 2), sp = 14 + 22 * h2, span = H + 40;
    const y = H + 20 - ((t * sp + h3 * span) % span), x = (h1 * W + Math.sin(t * (0.4 + h2) + i) * 18 + W) % W;
    const tw = 0.5 + 0.5 * Math.sin(t * (1.5 + 2 * h3) + i * 2.3), al = a * (0.25 + 0.55 * tw) * Math.min(1, (H + 20 - y) / 60);
    if (i % 4 === 0) twinkle(x, y, (2.5 + 2.5 * h1) * (0.6 + 0.4 * tw), col, al);
    else { ctx.fillStyle = rgba(col, al); ctx.fillRect(x - 1, y - 1, 1.6 + h2, 1.6 + h2); }
  }
}
/* ---------- 보급 상자 (T11③) ---------- */
// 날 때는 몸을 그림자(떨어질 자리)보다 CR_ALT 만큼 위에 그린다. 누르는 판정은 몸과 그림자 둘레 모두
const CR_ALT = 22;
function rrectPath(x, y, h, rr) {            // 가운데 (x, y), 반변 h, 모서리 반지름 rr 인 네모를 지금 경로에 더한다
  ctx.moveTo(x - h + rr, y - h); ctx.arcTo(x + h, y - h, x + h, y + h, rr); ctx.arcTo(x + h, y + h, x - h, y + h, rr);
  ctx.arcTo(x - h, y + h, x - h, y - h, rr); ctx.arcTo(x - h, y - h, x + h, y - h, rr); ctx.closePath();
}
// 나무 상자: 판자 이음매와 옅은 나뭇결 (자리는 상자마다 조금씩 다르다), 대각 버팀목과 못, 금(cr 개), 맞은 순간의 밝아짐(fl 0~1), 눌림(sq)
function crateBox(x, y, s, rot, sd, cr, fl, sq) {
  const r = C.CRATE.r * s, h = r * 0.86, light = theme.scheme === 'light';
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (sq) ctx.scale(1 + sq, 1 - sq);
  ctx.beginPath(); rrectPath(0, 0, h, r * 0.15);
  const g = ctx.createLinearGradient(-h, -h, h, h);
  g.addColorStop(0, TC.crateL); g.addColorStop(0.45, TC.crate); g.addColorStop(1, VX.mix(TC.crate, -0.2));
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.lineWidth = 0.8; ctx.strokeStyle = rgba(TC.crateD, 0.22); ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const yy = -h + (i + 0.5) * h / 2 + (hash(sd * 1.7 + i) - 0.5) * 6, x0 = -h + hash(sd + i * 7) * h * 0.9;
    ctx.moveTo(x0, yy); ctx.quadraticCurveTo(x0 + h * 0.5, yy + (hash(sd + i) - 0.5) * 5, x0 + h * (0.6 + 0.5 * hash(sd + i * 2.3)), yy + 1);
  }
  ctx.stroke();
  ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(TC.crateD, light ? 0.5 : 0.62); ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const yy = (i ? 1 : -1) * h / 3 + (hash(sd + i) - 0.5) * h * 0.12, tl = (hash(sd + i * 3.1) - 0.5) * h * 0.08;
    ctx.moveTo(-h, yy - tl); ctx.lineTo(h, yy + tl);
  }
  ctx.stroke();
  const f = h * 0.74, bw = h * 0.24;            // 대각 버팀목
  ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(-f, f); ctx.lineTo(f, -f);
  ctx.lineWidth = bw + 2.4; ctx.strokeStyle = rgba(TC.crateD, light ? 0.55 : 0.7); ctx.stroke();
  ctx.lineWidth = bw; ctx.strokeStyle = VX.mix(TC.crate, 0.16); ctx.stroke();
  if (cr > 0) {                                 // 깎일수록 금이 늘어난다
    ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(TC.crateD, 0.85); ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i < cr; i++) {
      const a = hash(sd * 3 + i * 5.1) * 6.283, ex = Math.cos(a) * h, ey = Math.sin(a) * h, n = 3;
      ctx.moveTo(ex, ey);
      for (let j = 1; j <= n; j++) { const u = j / n * (0.55 + 0.25 * hash(sd + i * 2 + j)); ctx.lineTo(ex * (1 - u) + (hash(sd * 7 + i * 3 + j) - 0.5) * h * 0.35, ey * (1 - u) + (hash(sd * 5 + i + j * 4) - 0.5) * h * 0.35); }
    }
    ctx.stroke(); ctx.lineJoin = 'miter';
  }
  if (fl > 0) { ctx.fillStyle = `rgba(255,255,255,${(light ? 0.35 : 0.45) * fl})`; ctx.fillRect(-h, -h, h * 2, h * 2); }
  ctx.restore();
  ctx.fillStyle = rgba(TC.crateD, 0.8);         // 못: 버팀목 두 끝과 모서리
  ctx.beginPath();
  for (const [px, py] of [[-f * 0.82, f * 0.82], [f * 0.82, -f * 0.82], [-h * 0.72, -h * 0.72], [h * 0.72, h * 0.72]]) { ctx.moveTo(px + 1.5 * s, py); ctx.arc(px, py, 1.5 * s, 0, TAU); }
  ctx.fill();
  ctx.beginPath(); rrectPath(0, 0, h, r * 0.15); ctx.lineWidth = 2; ctx.strokeStyle = TC.crateD; ctx.stroke();
  ctx.restore();
}
// 날개 한 쌍 (상자 안쪽 좌표에서). ph: 날갯짓 위상 (펼침과 들림이 함께 바뀐다), k: 펼친 정도 (떨어질 때 접힌다)
function crateWings(h, s, ph, k, light) {
  const span = (25 + 7 * Math.cos(ph)) * s * k, lift = 7 * Math.sin(ph) * s * k;
  if (span < 2) return;
  const edge = rgba(light ? TC.crateD : '#8f9bb5', light ? 0.45 : 0.55), vein = rgba(light ? TC.crateD : '#8f9bb5', 0.3);
  const FE = [[0.86, 5, 0.9], [0.6, 8, 0.6], [0.32, 8, 0.3]];   // 뒤쪽 깃털 끝: [펼친 길이 비율, 아래로, 들림 비율]
  for (let side = -1; side <= 1; side += 2) {
    ctx.save(); ctx.scale(side, 1);
    const bx = h * 0.8, by = -h * 0.18, L = span, ty = by - 9 * s - lift * 1.3;
    ctx.beginPath(); ctx.moveTo(bx, by - 5 * s);
    ctx.quadraticCurveTo(bx + L * 0.5, by - 13 * s - lift, bx + L, ty);
    let px = bx + L, py = ty;
    for (const [u, dy, lk] of FE) { const qx = bx + L * u, qy = by + dy * s - lift * lk; ctx.quadraticCurveTo((px + qx) / 2 + 3 * s, (py + qy) / 2 + 6 * s, qx, qy); px = qx; py = qy; }
    ctx.quadraticCurveTo(bx + 2, by + 9 * s, bx, by + 5 * s); ctx.closePath();
    ctx.fillStyle = rgba(TC.wing, 0.96); ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = edge; ctx.stroke();
    ctx.beginPath(); ctx.lineWidth = 0.9; ctx.strokeStyle = vein;
    for (const [u, dy, lk] of FE) { ctx.moveTo(bx + 2, by); ctx.lineTo(bx + L * u * 0.9, by + dy * s * 0.55 - lift * lk); }
    ctx.stroke();
    ctx.restore();
  }
}
// 땅의 그림자 (부드러운 타원): 높을수록 크고 옅다
function crateShadow(x, y, alt, a) {
  const k = alt / CR_ALT, light = theme.scheme === 'light';
  VX.glow(x + 3 + 4 * k, y + 9, 30 + 9 * k, '#000000', (light ? 0.22 : 0.34) * (1 - 0.3 * k) * a, 12 + 4 * k);
}
function crateAlt(c, now, sd) {               // 지금 높이, 펼친 날개, 크기
  if (c.ph === 'fall') { const q = 1 - Math.max(0, c.ft) / C.CRATE.fall; return [CR_ALT * (1 - q * q), Math.max(0, 1 - q * 1.7), 1 + 0.12 * (1 - q * q)]; }
  return [CR_ALT + 2.5 * Math.sin(now / 260 + sd), 1, 1.12];
}
// 날거나 떨어지는 보급 상자 (그림자는 적보다 아래에서 따로 그린다)
const crSd = (id) => hash(id * 3.7) * 100;   // 상자마다 다른 나뭇결 (날 때부터 사라질 때까지 같다)
function drawCrateAir(c, now) {
  const u0 = VX.ui(c), sd = crSd(c.id), light = theme.scheme === 'light', [alt, k, s] = crateAlt(c, now, sd);
  const x = c.x, y = c.y - alt, fly = c.ph === 'fly';
  const rot = (fly ? Math.max(-0.14, Math.min(0.14, c.vx / 1000)) : 0) + 0.04 * Math.sin(now / 380 + sd);   // 가는 쪽으로 살짝 기운다
  const tr = u0.tr || (u0.tr = []);           // 지나온 자리: 옅은 바람 자국
  if (fly) tr.push(x, y, now);
  while (tr.length && now - tr[2] > 260) tr.splice(0, 3);
  VX.add();
  for (let i = 0; i < tr.length - 3; i += 9) { const a = 1 - (now - tr[i + 2]) / 260; VX.glow(tr[i], tr[i + 1], 10 + 18 * a, TC.crateL, (light ? 0.14 : 0.12) * a); }
  if (fly) VX.glow(x, y, 54, TC.crateL, (light ? 0.2 : 0.18) + 0.08 * Math.sin(now / 240 + sd));   // 누를 수 있다는 은은한 빛
  VX.norm();
  if (fly && !RM.matches) for (let n = VX.rate(3); n > 0; n--) {   // 깃털: 가끔 날개 끝에서 떨어져 천천히 흩날린다
    const sd2 = Math.random() < 0.5 ? -1 : 1;
    VX.spark(x + sd2 * (30 + 8 * Math.random()), y - 6, sd2 * 12 + (Math.random() - 0.5) * 24, 8 + Math.random() * 16, 0.7 + Math.random() * 0.5, 1.5 + Math.random(), TC.wing, 14, 1.4);
  }
  if (!fly) {                                  // 떨어지는 동안: 위로 짧은 바람 줄
    const q = 1 - Math.max(0, c.ft) / C.CRATE.fall;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {              // 길이, 굵기, 자리, 시작이 줄마다 다르고 위쪽 끝이 옅어진다
      const h1 = hash(sd + i * 2.7), h2 = hash(sd * 1.3 + i), ox = (i - 1) * 11 + (h1 - 0.5) * 9, y1 = y - 24 - 6 * h2, L = (6 + 16 * h1) * (0.5 + q), a = 0.4 * Math.sin(Math.min(1, q * (1.1 + h2)) * Math.PI);
      if (!(a > 0.02)) continue;
      const g = ctx.createLinearGradient(0, y1 - L, 0, y1); g.addColorStop(0, rgba(light ? TC.crateD : TC.wing, 0)); g.addColorStop(1, rgba(light ? TC.crateD : TC.wing, a));
      ctx.strokeStyle = g; ctx.lineWidth = 1 + 1.2 * h2; ctx.beginPath(); ctx.moveTo(x + ox, y1 - L); ctx.lineTo(x + ox, y1); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  const ph = now / 1000 * TAU * (fly && C.CRATE.fly - c.t < 1 ? 6.5 : 4.6) + sd;   // 날아가기 1초 전부터 날갯짓이 빨라진다
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); crateWings(C.CRATE.r * 0.86 * s, s, ph, k, light); ctx.restore();
  crateBox(x, y, s, rot, sd, 0, 0, 0);
}
// 떨어진 보급 상자: 닿는 순간 눌렸다 펴지고, 깎일수록 금이 가고, 남은 3초는 점점 빨리 깜빡인다. 체력 막대 아래에 남은 시간
function drawCrate(e) {
  const S = C.S, age = S.t - e.born, T = Math.max(0, e.cr.t), sd = crSd(e.cr.id), light = theme.scheme === 'light';
  let al = 1;
  if (T < 3) { const f = 1.4 + (3 - T) * 1.1; al = 0.6 + 0.4 * (0.5 + 0.5 * Math.cos((3 - T) * f * TAU)); }
  crateShadow(e.x, e.y, 0, al);
  const u = age / 0.22, sq = u < 1 ? 0.16 * (1 - u) * Math.cos(u * Math.PI * 1.5) : 0;
  const cr = Math.min(3, Math.floor((1 - e.hp / e.maxHp) * 4));
  ctx.globalAlpha = al;
  crateBox(e.x, e.y, e.flash > 0 ? 1.05 : 1, 0, sd, cr, e.flash > 0 ? e.flash / 0.12 : 0, sq);
  if (drawCorr(e)) { ctx.beginPath(); rrectPath(e.x, e.y, e.r * 0.86, e.r * 0.15); ctx.lineWidth = 2; ctx.strokeStyle = TC.crateD; ctx.stroke(); }
  ctx.globalAlpha = 1;
  drawStatus(e, false);
  const w = e.r * 1.9, bx = e.x - w / 2, by = e.y - e.r - 14;
  if (e.hp < e.maxHp) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(bx, by, w, 5); ctx.fillStyle = TC.crate; ctx.fillRect(bx, by, w * Math.max(0, e.hp / e.maxHp), 5); }
  ctx.fillStyle = rgba(light ? TC.crateD : TC.crateL, 0.7); ctx.fillRect(bx, by + 7, w * T / C.CRATE.stay, 2);
}
// 누른 자리가 날고 있는 상자(몸이나 그림자) 가까이면 떨군다
function crateTap(ev) {
  const c = C.S.crate; if (!c || c.ph !== 'fly') return false;
  const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / sc, y = (ev.clientY - r.top) / sc, R = 54;
  if (Math.hypot(x - c.x, y - (c.y - CR_ALT)) > R && Math.hypot(x - c.x, y - c.y) > R * 0.8) return false;
  return C.dropCrate().ok;
}
// 방패체: 무방비 동안에는 지금 가장 많이 때린 무기 쪽으로 옅은 점선 호가 따라다니고, 방패를 들면 그 무기 칸을 향한 굵은 호 (남은 시간만큼 짧아진다). 막는 순간 밝아진다
function drawShieldArc(e, col) {
  const q = e.sh, w = q && (q.up ? e.shW : C.shTop(e)), k = w ? C.S.slots.indexOf(w) : -1, R = e.r * 1.35;
  const to = k < 0 ? Math.PI / 2 : Math.atan2(C.H - e.y, (k + 0.5) * C.LW - e.x);
  e._sa = e._sa == null ? to : e._sa + (to - e._sa) * Math.min(1, (VX.dt || 0.016) * 9);
  const up = q && q.up && k >= 0, a = Math.PI * (up ? 0.12 + 0.24 * Math.max(0, q.t) / C.SHLD.up : 0.3);
  if (!up && k < 0) return;
  ctx.beginPath(); ctx.arc(e.x, e.y, R, e._sa - a, e._sa + a);
  if (!up) { ctx.lineWidth = 3; ctx.strokeStyle = rgba(col, 0.45); ctx.setLineDash([5, 6]); ctx.stroke(); ctx.setLineDash([]); return; }
  const h = C.S.t - (e.shH == null ? -9 : e.shH) < 0.1;
  ctx.lineCap = 'round'; ctx.lineWidth = h ? 13 : 10; ctx.strokeStyle = col; ctx.stroke();
  if (h) { ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  ctx.lineCap = 'butt';
}
// 방패체 (T31): 십자와 가운데 둥근 징이 있는 문장 방패 (사용자가 고름). 무방비 동안은 조금 내려 두고 천천히 흔들리며 징의 속이 비고,
// 방패를 들면 그 무기 쪽으로 방패 끝을 돌려 세우고 면이 짙어지며 징이 차오른다. 막는 순간 징과 테두리 안쪽이 희게 번쩍인다 (막는 무기를 가리키는 호는 drawShieldArc)
const SH_CY = -0.3, SH_BR = 0.17;   // 십자 가로줄 높이, 징 반지름 (반지름 1 기준)
function heaterPath(g, r) {   // 위 모서리가 둥글고 아래가 뾰족한 방패 (가운데가 0,0)
  g.moveTo(-0.86 * r, -0.6 * r); g.quadraticCurveTo(-0.86 * r, -0.86 * r, -0.6 * r, -0.86 * r); g.lineTo(0.6 * r, -0.86 * r); g.quadraticCurveTo(0.86 * r, -0.86 * r, 0.86 * r, -0.6 * r);
  g.lineTo(0.86 * r, 0.02 * r); g.quadraticCurveTo(0.82 * r, 0.6 * r, 0, r); g.quadraticCurveTo(-0.82 * r, 0.6 * r, -0.86 * r, 0.02 * r); g.closePath();
}
function shPose(e) {   // 몸을 그리기 전에 한 번: 방패를 든 정도 e._su, 기울기 e._sr, 내림 e._sdy
  const q = e.sh, w = q && (q.up ? e.shW : C.shTop(e)), k = w ? C.S.slots.indexOf(w) : -1, dt = VX.dt || 0.016, up = !!(q && q.up && k >= 0), rm = RM.matches;
  const a = e._sa != null ? e._sa : k < 0 ? Math.PI / 2 : Math.atan2(C.H - e.y, (k + 0.5) * C.LW - e.x), d = ((a - Math.PI / 2 + Math.PI * 3) % TAU) - Math.PI;
  e._su = e._su == null || rm ? +up : e._su + (+up - e._su) * Math.min(1, dt * 7);
  const t = rm ? 0 : performance.now() / 1000;
  e._sr = (1 - e._su) * 0.06 * Math.sin(t * 1.3 + (e.lane || 0)) + e._su * Math.max(-0.32, Math.min(0.32, d * 0.45)); e._sdy = (1 - e._su) * e.r * 0.05;
}
function shieldPath(e) { ctx.save(); ctx.translate(e.x, e.y + (e._sdy || 0)); ctx.rotate(e._sr || 0); heaterPath(ctx, e.r); ctx.restore(); }
function drawShieldMark(e, col) {
  const r = e.r, su = e._su || 0, hit = su > 0.5 && C.S.t - (e.shH == null ? -9 : e.shH) < 0.12;
  ctx.save(); ctx.translate(e.x, e.y + (e._sdy || 0)); ctx.rotate(e._sr || 0);
  ctx.save(); ctx.beginPath(); heaterPath(ctx, r); ctx.clip();
  if (su > 0.01) { ctx.fillStyle = rgba(col, 0.28 * su); ctx.fillRect(-r * 1.2, -r * 1.3, r * 2.4, r * 2.6); }   // 막는 동안 면이 짙어진다
  ctx.beginPath(); ctx.moveTo(0, -r * 1.2); ctx.lineTo(0, r * 1.2); ctx.moveTo(-r, SH_CY * r); ctx.lineTo(r, SH_CY * r);
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(col, 0.55 + 0.45 * su); ctx.stroke();
  ctx.restore();
  if (hit) { ctx.beginPath(); heaterPath(ctx, r); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, SH_CY * r, SH_BR * r * (1 + 0.12 * su), 0, TAU); ctx.fillStyle = theme.v.bg; ctx.fill();   // 가운데 징: 무방비 땐 속이 비고, 막으면 차오른다
  ctx.fillStyle = hit ? '#fff' : rgba(col, 0.3 + 0.6 * su); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke();
  ctx.restore();
  drawShieldArc(e, col);
}
// 분열체 (T31): 삼각형 조각. 보스는 삼각형을 네 등분한 조각, 한 번 갈라진 것(e.sp 1)은 좌우 두 쪽, 마지막(e.sp 2)은 한 덩이 (조각 수 = 앞으로 나올 수).
// 조각 사이 틈이 천천히 벌어졌다 좁혀진다. g: 틈 (주면 고정, 도움말 그림용)
function splitPieces(e, g) {
  const lv = e.type === 'split' ? 0 : e.sp || 2, r = e.r * (lv ? 1 : 1.22), x = e.x, y = e.y + e.r * 0.1;
  const A = [x, y - r * 1.02], B = [x - r * 0.98, y + r * 0.68], D = [x + r * 0.98, y + r * 0.68], m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if (lv === 2) return [[A, B, D]];
  if (g == null) g = RM.matches ? 0.13 : 0.13 + 0.04 * Math.sin(performance.now() / 1000 * 1.8 + (e.lane || 0));
  if (lv === 1) { const M = m(B, D), d = e.r * g; return [[A, B, M].map(p => [p[0] - d, p[1]]), [A, M, D].map(p => [p[0] + d, p[1]])]; }
  const ab = m(A, B), bd = m(B, D), da = m(D, A), k = 1 - g * 1.6;
  return [[A, ab, da], [ab, B, bd], [da, bd, D], [bd, da, ab]].map(T => { const cx = (T[0][0] + T[1][0] + T[2][0]) / 3, cy = (T[0][1] + T[1][1] + T[2][1]) / 3; return T.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]); });
}
// 봉쇄체 (T31): 네모 두 짝 문을 봉쇄 블록과 같은 사슬 두 줄이 비스듬히 감는다 (모두 보스 색 하나). 사슬은 천천히 흔들리고 봉쇄를 거는 순간 조인다
const DOOR = { hw: 0.74, hh: 0.92, ch: 0.42, rot: -0.14 };
function sealSnap() { const b = C.S.m3, i = b ? C.sealAt(b) : -1; return i >= 0 ? Math.max(0, 1 - (C.SEAL.dur - b.g[i].sl) / 0.6) : 0; }   // 방금 봉쇄했으면 1 -> 0
function drawDoorMark(e, col) {
  const x = e.x, y = e.y, r = e.r, sn = sealSnap(), t = RM.matches ? 0 : performance.now() / 1000, sc = r / 30;
  ctx.beginPath(); ctx.moveTo(x, y - r * DOOR.hh); ctx.lineTo(x, y + r * DOOR.hh); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
  for (const d of [-1, 1]) {
    ctx.save(); ctx.translate(x, y + d * r * DOOR.ch * (1 - 0.06 * sn)); ctx.rotate(DOOR.rot + 0.03 * Math.sin(t * 1.2 + d)); ctx.scale(sc, sc);
    m3Chain(ctx, r * 2 / sc, 4, col, theme.v.bg); ctx.restore();
  }
  ctx.lineCap = 'butt';
}
// 거대체 (T31): 투구. 둥근 머리, 곧은 옆, 아래로 좁아지는 턱. 안쪽에 T 자 눈 틈과 이마 등줄기 (drawHelmMark).
// 천천히 들렸다가 쿵 내려앉으며 걷고, 내려앉을 때 발밑 양옆에 먼지가 번졌다 사라진다
function helmStep(e) { if (RM.matches) return { dy: 0, u: 0 }; const u = (performance.now() / 1500 + hash(e.born || 1)) % 1; return { dy: u < 0.82 ? -e.r * 0.035 * Math.sin(Math.PI * u / 0.82) : 0, u }; }
function helmPath(x, y, r) {
  const cy = y - r * 0.1;
  ctx.moveTo(x + r * 0.82, cy); ctx.lineTo(x + r * 0.82, y + r * 0.6); ctx.lineTo(x + r * 0.48, y + r * 0.92); ctx.lineTo(x - r * 0.48, y + r * 0.92); ctx.lineTo(x - r * 0.82, y + r * 0.6); ctx.lineTo(x - r * 0.82, cy);
  ctx.arc(x, cy, r * 0.82, Math.PI, 0); ctx.closePath();
}
function drawHelmMark(e, col) {
  const st = helmStep(e), x = e.x, y = e.y + st.dy, r = e.r, sy = y - r * 0.06, sh = r * 0.14;
  ctx.lineWidth = Math.max(2, r * 0.024); ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - r * 0.9); ctx.lineTo(x, y - r * 0.12); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - r * 0.62, sy); ctx.lineTo(x + r * 0.62, sy); ctx.lineTo(x + r * 0.62, sy + sh); ctx.lineTo(x + r * 0.08, sy + sh); ctx.lineTo(x + r * 0.08, y + r * 0.62); ctx.lineTo(x - r * 0.08, y + r * 0.62); ctx.lineTo(x - r * 0.08, sy + sh); ctx.lineTo(x - r * 0.62, sy + sh); ctx.closePath();
  ctx.fillStyle = theme.v.bg; ctx.fill(); ctx.fillStyle = rgba(col, 0.5); ctx.fill(); ctx.stroke();
  if (st.u > 0.8) {   // 쿵: 발밑 양옆으로 먼지 줄 셋이 번지며 옅어진다
    const q = (st.u - 0.8) / 0.2, by = e.y + r * 0.92; ctx.lineWidth = 2.5;
    for (const d of [-1, 1]) for (let k = 0; k < 3; k++) {
      const px = x + d * r * (0.75 + 0.35 * q + k * 0.12), py = by - r * (0.04 + 0.05 * k) * q;
      ctx.strokeStyle = rgba(col, 0.55 * (1 - q)); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + d * r * 0.1 * (0.6 + q), py - r * 0.02); ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// 소환체 (T31): 오각형 몸 둘레를 졸개 모양(속이 찬 마름모) 셋이 옅은 궤적을 남기며 돈다. 부르기 직전에는 빨라지고,
// 부르는 순간 바깥으로 흩어지며 옅어졌다가 안쪽에서 다시 나와 제자리로 간다
const smEase = (u) => u * u * (3 - 2 * u);
function summonMinion(x, y, s, col, a) {
  ctx.globalAlpha = a;
  ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath();
  ctx.fillStyle = rgba(col, 0.75); ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = col; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.globalAlpha = 1;
}
function drawSummonOrbit(e, col) {
  const x = e.x, y = e.y, r = e.r, rm = RM.matches, pipe = C.S.pipe && e.abT != null && e.abT <= C.SUMN.every;
  const pre = pipe ? Math.max(0, 1 - e.abT / 1.2) : 0, s = pipe ? C.SUMN.every - e.abT : 99;   // s: 부른 뒤 흐른 시간
  if (e._oa == null) e._oa = hash(e.born || 1) * 6;
  if (!rm) e._oa += (0.7 + 2.5 * pre) * (VX.dt || 0.016);
  let k = 1, al = 1;
  if (!rm && s < 0.5) { k = 1 + 0.9 * smEase(s / 0.5); al = 1 - s / 0.5; } else if (!rm && s < 1.1) { const q = (s - 0.5) / 0.6; k = 0.6 + 0.4 * smEase(q); al = q; }
  const R = r * 1.28 * k;
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(col, 0.28); ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.stroke();
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = e._oa + i * TAU / 3;
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(col, 0.22 * al); ctx.beginPath(); ctx.arc(x, y, R, a - 0.55 - 0.4 * pre, a - 0.12); ctx.stroke();
    summonMinion(x + Math.cos(a) * R, y + Math.sin(a) * R, r * 0.22, col, al);
  }
  ctx.lineCap = 'butt';
}
// 부식체 (T31): 가장자리가 천천히 일렁이는 얼룩 덩이. 안에 옅은 자국 둘(테두리 없이), 아래로 방울이 늘어졌다 떨어진다.
// 블록을 부식시키려 할 때(예고)는 자국이 커지고 방울이 빨라진다
function corrPts(x, y, r, t) { const P = []; for (let i = 0; i < 10; i++) { const a = i * TAU / 10, q = r * (0.86 + 0.12 * hash(i * 3.1 + 0.7) + 0.035 * Math.sin(t * 1.3 + i * 2.2)); P.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.94]); } return P; }
function blobPath(g, P) { const n = P.length; g.moveTo((P[n - 1][0] + P[0][0]) / 2, (P[n - 1][1] + P[0][1]) / 2); for (let j = 0; j < n; j++) { const q = P[(j + 1) % n]; g.quadraticCurveTo(P[j][0], P[j][1], (P[j][0] + q[0]) / 2, (P[j][1] + q[1]) / 2); } g.closePath(); }
const CORR_SPOT = [[-0.26, -0.18, 0.3], [0.28, 0.26, 0.21]], CORR_DRIP = [-0.42, 0.06, 0.4];   // 자국 [x, y, 반지름], 방울 자리
function corrWarn() { const b = C.S.m3, i = b ? C.rustWarnAt(b) : -1; return i >= 0 ? 1 - Math.max(0, b.g[i].ruw) / C.RUST.warn : 0; }
function drawCorrMark(e, col) {
  const x = e.x, y = e.y, r = e.r, rm = RM.matches, t = rm ? 0 : performance.now() / 1000, w = corrWarn();
  e._dp = (e._dp == null ? hash(e.born || 1) * 3 : e._dp) + (rm ? 0 : (1 + 1.5 * w) * (VX.dt || 0.016));
  ctx.fillStyle = rgba(theme.v.bg, 0.45);
  CORR_SPOT.forEach(([sx, sy, sr], k) => { ctx.beginPath(); blobPath(ctx, corrPts(x + sx * r, y + sy * r, sr * r * (1 + 0.25 * w + (rm ? 0 : 0.05 * Math.sin(t * 0.8 + k * 2))), t + k * 2)); ctx.fill(); });
  const y0 = y + r * 0.8;
  CORR_DRIP.forEach((dx, k) => {
    const u = rm ? 0.4 : (e._dp / (2.2 + 0.7 * k) + hash(k * 3.3)) % 1, px = x + dx * r;
    if (u < 0.65) {   // 늘어진다
      const L = r * 0.22 * smEase(u / 0.65), z = r * 0.07 * (0.6 + 0.4 * u / 0.65);
      ctx.beginPath(); ctx.moveTo(px - z * 0.8, y0 - 2); ctx.quadraticCurveTo(px - z, y0 + L * 0.6, px, y0 + L + z); ctx.quadraticCurveTo(px + z, y0 + L * 0.6, px + z * 0.8, y0 - 2); ctx.closePath();
      ctx.fillStyle = rgba(col, 0.6); ctx.fill();
    } else {          // 떨어지며 옅어진다
      const q = (u - 0.65) / 0.35; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.arc(px, y0 + r * 0.29 + q * q * r * 0.7, r * 0.085, 0, TAU); ctx.fillStyle = rgba(col, 0.75); ctx.fill(); ctx.globalAlpha = 1;
    }
  });
}
function drawEnemy0(e) {
  if (e.gd) { drawGold(e); return; }
  if (e.cr) { drawCrate(e); return; }
  if (e.type === 'scale') {
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 30 + Math.sin(performance.now() / 160) * 4, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(ECOL.scale, 0.5); ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
    drawScale(e); drawStatus(e, false);
    if (e.hp < e.maxHp) {
      const w = e.r * 1.8, h = 6, x = e.x - w / 2, y = e.y - e.r - 20;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = e.sc && !e.sc.heavy ? '#d9c47a' : SC_HV; ctx.fillRect(x, y, w * Math.max(0, e.hp / e.maxHp), h);
    }
    return;
  }
  const col = ECOL[e.by || e.type], iced = e.stunT > 0 && e.ice;   // by: 보스가 부르거나 갈라져 나온 적은 그 보스의 색
  if (e.boss) {                             // 보스는 맥동하는 테두리로 눈에 띄게
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 9 + Math.sin(performance.now() / 160) * 4, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(col, 0.5); ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
  }
  if (e.type === 'jumble') jumbleSpin(e);   // 바람개비가 돈다 (몸 경로가 이 각을 쓴다)
  if (e.type === 'ghost') e._gp = RM.matches ? 0 : performance.now() / 420 + (e.lane || 0);   // 옷자락이 일렁인다
  const r0 = e.r, big = r0 > 100; if (e.flash > 0) e.r = r0 * (big ? 1.02 : 1.2);   // 맞는 순간 살짝 부풀어 타격감을 준다 (거대체는 조금만, 옅게)
  if (e.type === 'shield') shPose(e); else if (e.type === 'charge') chPose(e);   // 방패의 기울기, 황소의 자세 (몸 경로와 무늬가 같이 쓴다)
  enemyPath(e); e.r = r0;
  ctx.fillStyle = e.flash > 0 ? big ? rgba(col, 0.4) : TC.hit : iced ? 'rgba(160,230,255,.5)' : rgba(col, e.boss ? 0.28 : e.by === 'summon' ? 0.75 : 0.2);
  ctx.fill();
  if (drawCorr(e)) { if (e.flash > 0) e.r = r0 * (big ? 1.02 : 1.2); enemyPath(e); e.r = r0; }   // 부식 겹: 몸이 산 색으로 차오른다 (경로를 다시 잡고 테두리)
  ctx.lineWidth = e.boss ? 4 : 2.5; ctx.strokeStyle = iced ? '#d6f6ff' : e.stunT > 0 ? '#fff3a0' : e.slowT > 0 ? '#8fe3ff' : col; ctx.stroke();
  if (e.type === 'giant') drawHelmMark(e, col);
  if (e.type === 'summon') drawSummonOrbit(e, col);
  if (e.type === 'jammer') drawDoorMark(e, col);
  if (e.by === 'summon') { ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.3, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); }   // 소환체의 졸개: 속이 차 있고 가운데가 밝다
  if (e.type === 'shield') drawShieldMark(e, col);
  if (e.type === 'corrode') drawCorrMark(e, col);
  if (e.type === 'charge') drawBullMark(e, col);
  if (e.type === 'jumble') drawJumbleMark(e, col);
  if (e.type === 'ghost') drawGhostMark(e, col);
  if (e.type === 'stone') drawStoneMark(e, col);
  if (e.elite) drawElite(e, col);
  drawStatus(e, iced);
  if (e.pf > 0 && e.pfS) drawShards(e);   // 점착탄 파편 (T33e)
  if (e.hp < e.maxHp) {
    const w = Math.min(130, e.r * 1.8), h = e.boss ? 6 : 4, x = e.x - w / 2, y = e.boss ? Math.max(6, e.y - e.r - 14) : e.y - e.r - 9;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y, w * Math.max(0, e.hp / e.maxHp), h);
  }
}
function hash(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }   // 흔들림이 일정한 가짜 난수
// 부식 겹 (T10e): 산이 몸 아래에서부터 차오르듯 물든다 (높이 = 겹 / 최대 겹, 바뀌면 천천히 따라가고, 수면은 적마다 다르게 일렁인다).
// 겹수만큼 몸 밑에서 방울이 늘어지다 떨어지며 작아진다 (자리, 빠르기, 길이는 적마다 다르게). 다 차면 수면에서 작은 거품이 오른다.
// 그렸으면 true (지금 경로가 바뀌었으니 부르는 쪽이 테두리 경로를 다시 잡는다)
const CORR_WY = new Float32Array(7);   // 수면 높이 (점 7개)
function corrBot(e, dx) {   // 몸 아래쪽 가장자리의 높이 (방울이 매달리는 곳)
  const r = e.r, a = Math.abs(dx);
  switch (e.type) {
    case 'basic': return e.y + r * 0.85;
    case 'runner': return e.y + r - 2 * a;
    case 'swarm': return e.y + r - a;
    default: return e.y + r * 0.9 * Math.sqrt(Math.max(0, 1 - (a / r) * (a / r)));
  }
}
// 점착탄 파편 (T33e 임시): 몸 가장자리에 박힌 작은 마름모, 개수만큼. 다 차 갈수록 밝게
// 점착탄 파편 (T33e-그림): 맞은 쪽(대개 아래)에서 적 몸 테두리에 가시 조각이 비스듬히 꽂힌다. 새 조각은 바깥에서 박혀 들어오고,
// 3개부터 깜박이며 다 찰수록 빨라진다. 자리·기울기는 화면 기록(VX.ui)에 둔다
function drawShards(e) {
  const n = Math.min(e.pf, C.PF_N), u = VX.ui(e), col = e.pfS.color || '#6ee7ff', L = VX.light, t = VX.t;
  let A = u.pfa; if (!A) A = u.pfa = [];
  if (A.length > n) A.length = 0;               // 터지고 다시 박히기 시작
  while (A.length < n) A.push([Math.PI / 2 + (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 0.8, RM.matches ? -9 : t]);   // [자리 각도(아래 중심), 기울기, 박힌 때]
  const fr = n >= 3 ? 1.6 * (n - 2) : 0, bl = fr ? 0.5 + 0.5 * Math.cos(t * TAU * fr + u.sd * 6) : 0;
  const fill = VX.lerp(L ? VX.mix(col, -0.2) : col, L ? VX.mix(col, -0.55) : '#ffffff', 0.75 * bl), edge = L ? VX.mix(col, -0.6) : VX.mix(col, 0.75), er = e.r * 0.92;
  ctx.lineWidth = 1; ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    const s0 = A[i], pop = Math.min(1, (t - s0[2]) / 0.12), off = (1 - pop) * (1 - pop) * 8, ca = Math.cos(s0[0]), sa = Math.sin(s0[0]);
    const cx = e.x + ca * (er + off), cy = e.y + sa * (er + off), dx = Math.cos(s0[0] + s0[1]), dy = Math.sin(s0[0] + s0[1]), w = 2;
    ctx.beginPath(); ctx.moveTo(cx - dx * 4.2, cy - dy * 4.2);
    ctx.lineTo(cx + dx * 1.2 - dy * w, cy + dy * 1.2 + dx * w); ctx.lineTo(cx + dx * 6, cy + dy * 6); ctx.lineTo(cx + dx * 1.2 + dy * w, cy + dy * 1.2 - dx * w); ctx.closePath();
    ctx.fillStyle = fill; ctx.globalAlpha = 0.55 + 0.45 * pop; ctx.fill(); ctx.strokeStyle = edge; ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function drawCorr(e) {
  if (!(e.cor > 0) && !(e.cvis > 0)) return false;   // 부식이 없는 적 (대부분): 바로 끝
  const tgt = (e.cor || 0) / C.CORR_MAX;
  e.cvis = e.cvis == null ? tgt : e.cvis + (tgt - e.cvis) * Math.min(1, (VX.dt || 0.016) * 4);   // 화면용: 보이는 높이가 천천히 따라간다
  if (e.cvis < 0.02 && !(e.cor > 0)) { e.cvis = 0; return false; }
  const L = VX.light, col = L ? LIGHT_WC.acid : C.WEAPONS.acid.color, t = VX.t, sd = VX.ui(e).sd * 40, r = e.r, lv = e.cvis;
  const sy = e.y + r - 1.86 * r * lv, x0 = e.x - r - 3, x1 = e.x + r + 3, amp = r * (0.05 + 0.05 * lv), WY = CORR_WY;   // 가득 차도 위쪽에 물결이 조금 보이게 (0.93)
  for (let i = 0; i <= 6; i++) WY[i] = sy + Math.sin(t * (2.2 + hash(sd + i) * 1.6) + sd + i * 1.7) * amp * (0.5 + hash(sd + i * 2.3));
  ctx.save(); enemyPath(e); ctx.clip();
  ctx.beginPath(); ctx.moveTo(x0, e.y + r + 3);
  for (let i = 0; i <= 6; i++) ctx.lineTo(x0 + (x1 - x0) * i / 6, WY[i]);
  ctx.lineTo(x1, e.y + r + 3); ctx.closePath();
  ctx.fillStyle = rgba(col, (L ? 0.3 : 0.26) + 0.3 * lv); ctx.fill();
  ctx.beginPath(); for (let i = 0; i <= 6; i++) { const xx = x0 + (x1 - x0) * i / 6; if (i) ctx.lineTo(xx, WY[i]); else ctx.moveTo(xx, WY[i]); }   // 수면: 밝은 가는 선
  ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(L ? VX.mix(col, 0.35) : VX.mix(col, 0.45), 0.8); ctx.stroke();
  ctx.restore();
  // 늘어지다 떨어지는 방울 (겹수만큼)
  const n = Math.max(1, Math.round(lv * C.CORR_MAX)), sp = e.type === 'runner' || e.type === 'swarm' ? 0.35 : 1.25, w0 = Math.min(2.4, 1 + 0.06 * r), rd = Math.min(r, 22);   // 큰 적(보스)도 방울 크기는 비슷하게
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const h1 = hash(sd + i * 3.7), h2 = hash(sd + i * 5.3), dx = (h1 - 0.5) * r * sp, xx = e.x + dx, y0 = corrBot(e, dx) - 1.5;
    const ph = (t * (0.45 + 0.4 * h2) + hash(sd + i * 1.9)) % 1, L0 = rd * (0.18 + 0.22 * lv) * (0.7 + 0.6 * h2), w = w0 * (0.8 + 0.4 * h1);
    if (ph < 0.7) {                          // 늘어지는 방울
      const len = L0 * (0.25 + 0.75 * ph / 0.7);
      ctx.moveTo(xx - w, y0); ctx.lineTo(xx + w, y0); ctx.lineTo(xx + w * 0.5, y0 + len); ctx.arc(xx, y0 + len, w * 0.75, 0, Math.PI); ctx.closePath();
    } else {                                  // 떨어지며 작아지는 방울
      const q = (ph - 0.7) / 0.3, fy = y0 + L0 + q * rd * 0.7, fr = w * 0.75 * (1 - 0.7 * q);
      ctx.moveTo(xx + fr, fy); ctx.arc(xx, fy, fr, 0, TAU);
    }
  }
  ctx.fillStyle = rgba(L ? VX.mix(col, -0.15) : col, 0.85); ctx.fill();
  if (e.cor >= C.CORR_MAX && lv > 0.9) {    // 다 차면 수면의 작은 거품
    ctx.beginPath();
    for (let i = 0; i < 2; i++) { const ph = (t * (0.9 + 0.5 * hash(sd + i * 7.1)) + hash(sd + i * 4.4)) % 1, bx = e.x + (hash(sd + i * 6.2) - 0.5) * r * 0.9, by = e.y + r * (0.6 - 1.3 * ph), br = 0.8 + 1.6 * ph; ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, TAU); }
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.35) : VX.hot(col), 0.7); ctx.stroke();
  }
  return true;
}
// 보스 소환진: 예고 동안 등장 자리에서 이중 고리가 천천히 돌며 안쪽으로 좁혀든다
// 소환진 밖의 전장은 살짝 어두워지고(적과 탄은 이 뒤에 그려져 그대로 보인다), 고리는 천천히 맥동한다
function drawSummon(pb, H) {
  const u = 1 - Math.max(0, pb.t) / C.WARN_T, col = pb.type === 'gold' ? TC.gold : ECOL[pb.type] || '#ff3d3d', r = pb.type === 'giant' && C.S.pipe ? C.GIANT.r : C.ENEMIES[pb.type].r, x = pb.x, y = pb.y * H;
  const al = Math.min(1, u * 5) * (u > 0.85 ? 0.75 + 0.25 * Math.sin(u * 90) : 1);
  const ro = r * 1.15 + 18 * (1 - u) + 4, ri = ro * 0.74, rot = RM.matches ? 0 : u * 2.2;
  const pu = RM.matches ? 0.5 : 0.5 - 0.5 * Math.cos(u * C.WARN_T * Math.PI * 2 / 1.2);   // 1.2초에 한 번 (게임 시간 기준: 멈추면 같이 멈춘다)
  const light = theme.scheme === 'light', dk = Math.min(1, u * 4) * Math.min(1, (1 - u) * 8) * (light ? 0.3 : 0.5);
  const sh = ctx.createRadialGradient(x, y, ro, x, y, ro + 70), dc = light ? '24,34,58' : '0,0,0';
  sh.addColorStop(0, `rgba(${dc},0)`); sh.addColorStop(1, `rgba(${dc},${dk})`);
  ctx.fillStyle = sh; ctx.fillRect(0, 0, C.W, H);
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, ro, 0, Math.PI * 2); ctx.fillStyle = rgba(col, 0.1 + 0.1 * u); ctx.fill();
  ctx.lineWidth = 7 + 5 * pu; ctx.strokeStyle = rgba(col, (0.16 + 0.2 * pu) * al); ctx.stroke();   // 맥동하는 빛무리
  const ring = (R, n, tk, dir, w) => {
    ctx.save(); ctx.rotate(rot * dir);
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.lineWidth = w + 0.8 * pu; ctx.strokeStyle = rgba(col, al); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n, c = Math.cos(a), sn = Math.sin(a), l = i % 3 ? tk : tk * 1.7; ctx.moveTo(c * R, sn * R); ctx.lineTo(c * (R - l), sn * (R - l)); }
    ctx.lineWidth = 2.6; ctx.strokeStyle = rgba(col, 0.95 * al); ctx.stroke(); ctx.restore();
  };
  ring(ro, 24, 6, 1, 3.6); ring(ri, 16, 5, -1, 2.4);
  ctx.save(); ctx.rotate(-rot * 1.4);   // 안쪽 삼각형 두 개: 별 모양
  ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + k * Math.PI / 3, rr = ri * 0.86; k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.lineWidth = 1.9; ctx.strokeStyle = rgba(col, (0.6 + 0.2 * pu) * al); ctx.stroke(); ctx.restore();
  ctx.restore();
  if (pb.type === 'gold') {                  // 황금체: 소환진 둘레에서 금빛 알갱이가 안쪽으로 모여든다
    VX.glow(x, y, ro * 1.6, TC.goldB, 0.25 * u * al);
    for (let i = 0; i < 10; i++) {
      const h1 = hash(i * 5.3), v = (u * 1.6 + hash(i * 2.9)) % 1, a = h1 * 6.283 + u * 1.5, d = ro * (1.9 - 1.2 * v);
      twinkle(x + Math.cos(a) * d, y + Math.sin(a) * d, (2 + 3 * hash(i)) * Math.sin(v * Math.PI), light ? TC.gold : TC.goldA, al * Math.sin(v * Math.PI));
    }
  }
}
// 큰 한 방에 쓰러진 적 (T10c, core.js 의 flingFx): 맞은 쪽에서 바깥으로 (탄이면 탄이 가는 쪽으로) 날려 가며 돌고, 작아지며 흐려진다.
// 지나온 길에 옅게 끌린 자국이 남고, 끝 무렵 몸이 조각 셋으로 부서져 흩어진다. 거리, 방향, 도는 빠르기는 적마다 조금씩 다르다 (자리의 해시).
// 용 머리는 그을려 검게 타며 불티가 튀고, 쌍구전은 테두리가 지직거린다. 산성비는 날리지 않고 녹아 가라앉는다 (drawRainMelt)
function drawFling(f, p) {
  const q = 1 - p, sd = f.x * 0.37 + f.y * 0.71, h1 = hash(sd), h2 = hash(sd + 3.1), h3 = hash(sd + 5.7), col = ECOL[f.ty] || ECOL.basic;
  if (f.b === 'rain') { drawRainMelt(f, q, col, h1, h2); return; }
  const ja = (h1 - 0.5) * 0.7, cj = Math.cos(ja), sj = Math.sin(ja), ax = f.ax * cj - f.ay * sj, ay = f.ax * sj + f.ay * cj, ang = Math.atan2(ay, ax);
  const far = (f.b === 'nuke' || f.b === 'air' ? 1.35 : 1) * (34 + f.r * 1.2) * (0.7 + 0.6 * h2), at = (u) => far * VX.ease(u, 3);
  const d = at(q), x = f.x + ax * d, y = f.y + ay * d, k = 1 - 0.4 * VX.ease(q, 2), al = Math.min(1, p * 1.8);
  const burn = f.b === 'dragon', bc = burn ? VX.lerp(col, VX.mix(col, VX.light ? -0.7 : -0.6), Math.min(1, q * 2.2)) : col;
  if (burn && VX.ui(f).n) for (let i = 0; i < 3; i++) {   // 처음 한 번: 불티
    const a = ang + (Math.random() - 0.5) * 1.6, s = 60 + 90 * Math.random();
    VX.spark(f.x, f.y, Math.cos(a) * s, Math.sin(a) * s - 30, 0.5 + 0.4 * Math.random(), 1.2 + Math.random(), i ? '#ffb347' : '#ff7a2e', -40, 3, 2);
  }
  const d0 = at(Math.max(0, q - 0.25));     // 끌린 자국: 지나온 길의 뒤쪽 (한 획)
  if (d - d0 > 2) {
    ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(f.x + ax * d0, f.y + ay * d0); ctx.lineTo(x - ax * f.r * 0.3 * k, y - ay * f.r * 0.3 * k);
    ctx.lineWidth = f.r * 0.9 * k; ctx.strokeStyle = rgba(burn ? '#ff7a2e' : bc, 0.16 * al); ctx.stroke(); ctx.lineCap = 'butt';
  }
  const spin = (h3 < 0.5 ? -1 : 1) * (1.4 + 2.4 * h3) * VX.ease(q, 2), brk = Math.max(0, (q - 0.45) / 0.55);
  if (brk < 1) {                             // 몸: 돌며 작아지고, 맞은 순간 잠깐 번쩍
    ctx.save(); ctx.translate(x, y); ctx.rotate(spin); ctx.scale(k, k);
    enemyPath({ type: f.ty, x: 0, y: 0, r: f.r }); ctx.globalAlpha = al * (1 - brk);
    ctx.fillStyle = q < 0.12 ? TC.hit : rgba(bc, 0.25); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = f.b === 'ball' && hash(sd + Math.floor(VX.t * 30)) > 0.55 ? (VX.light ? C.WEAPONS.tesla.color : '#ffffff') : bc; ctx.stroke();
    ctx.globalAlpha = 1; ctx.restore();
  }
  if (brk > 0) {                             // 조각 셋이 흩어진다
    ctx.fillStyle = rgba(bc, 0.85 * al); ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = ang + (i - 1) * 1.3 + (hash(sd + i * 7.7) - 0.5) * 0.8, s = f.r * (0.5 + 0.9 * brk) * (0.6 + 0.6 * hash(sd + i * 2.3)), z = f.r * 0.32 * (1 - 0.6 * brk);
      const cx = x + Math.cos(a) * s, cy = y + Math.sin(a) * s, r0 = spin * 1.7 + i * 2;
      ctx.moveTo(cx + Math.cos(r0) * z, cy + Math.sin(r0) * z); ctx.lineTo(cx + Math.cos(r0 + 2.3) * z * 0.8, cy + Math.sin(r0 + 2.3) * z * 0.8); ctx.lineTo(cx + Math.cos(r0 + 4.1) * z * 0.6, cy + Math.sin(r0 + 4.1) * z * 0.6); ctx.closePath();
    }
    ctx.fill();
  }
}
// 만화풍 터짐 모양 (T33f-그림 2차): 들쭉날쭉한 별 테두리. 꼭짓점마다 길이가 조금씩 다르다
function burstPath(x, y, R, n, sd, rot) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const an = rot + i * Math.PI / n + (hash(sd * 17 + i * 1.3) - 0.5) * 0.25, r = i % 2 ? R * (0.52 + 0.1 * hash(sd * 5 + i)) : R * (0.85 + 0.3 * hash(sd * 11 + i * 0.7));
    if (i) ctx.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); else ctx.moveTo(x + Math.cos(an) * r, y + Math.sin(an) * r);
  }
  ctx.closePath();
}
// 야구 방망이: 손잡이 끝(0, 0)에서 +x 쪽으로 길이 44. 손잡이는 가늘고 끝으로 갈수록 굵어진다
function batPath() {
  ctx.beginPath(); ctx.moveTo(2, -1.4); ctx.lineTo(16, -1.7); ctx.quadraticCurveTo(26, -2.3, 34, -4.4); ctx.lineTo(40, -4.4); ctx.arc(40, 0, 4.4, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(34, 4.4); ctx.quadraticCurveTo(26, 2.3, 16, 1.7); ctx.lineTo(2, 1.4); ctx.closePath();
  ctx.moveTo(3.6, 0); ctx.arc(1, 0, 2.6, 0, TAU);
}
// 홈런 (T33f-그림 2차, 사용자: 전투 중에 잘 안 보임 → 조금 만화스럽게): 맞은 자리에서 방망이가 휘둘러지며(지나간 자리에 휘두른 자국)
// 들쭉날쭉한 터짐 모양과 빛살이 튀고, 적은 잠깐 찌그러졌다가(멈칫) 빙글 돌며 위쪽 멀리 날아가 작아진다(테두리 빛, 꼬리).
// 사라질 무렵 별이 반짝. 글자 HOME RUN! 은 크게 튀어나왔다가 떠오르며 옅어짐 (게임 안 떠오르는 글은 영어)
function drawHomer(f, p) {
  const q = 1 - p, col = ECOL[f.ty] || ECOL.basic, sc = C.WEAPONS.shotgun.color, hot = VX.hot(sc), L = VX.light, u0 = VX.ui(f), sd = f.sd;
  const ty = Math.max(26, Math.min(f.y - 120, 40 + 60 * sd)), dx = 100 + 110 * sd + Math.max(0, 140 - (f.y - ty));   // 위쪽에서 맞아 솟을 자리가 적으면 옆으로 더 멀리
  const sg = f.x + f.s * dx > C.W - 24 || f.x + f.s * dx < 24 ? -f.s : f.s, tx = Math.max(24, Math.min(C.W - 24, f.x + sg * dx));
  const pos = (u) => { const v = u < 0 ? 0 : u > 1 ? 1 : u, e = VX.ease(v, 2.2); return [f.x + (tx - f.x) * VX.ease(v, 1.4), f.y + (ty - f.y) * VX.ease(v, 3.2), 1 - 0.9 * e]; };
  const HS = 0.05, FL = 0.72, u = (q - HS) / FL, cx = f.x, cy = f.y + f.r * 0.5, z = Math.max(1, f.r / 13) * 1.15;   // HS: 맞고 멈칫하는 동안
  const ink = L ? VX.mix(sc, -0.45) : VX.mix(sc, 0.5);
  if (u0.n) for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + (Math.random() - 0.5) * 2.8, s = 70 + 100 * Math.random(); VX.spark(cx, cy, Math.cos(a) * s, Math.sin(a) * s * 0.6, 0.3 + 0.2 * Math.random(), 1.3 + Math.random(), hot, 0, 4, 0); }
  if (q < 0.26) {                            // 터짐 모양: 튀듯 커졌다가 옅어짐 (적 뒤)
    const v = q / 0.26, s = v < 0.25 ? 0.55 + 0.65 * VX.ease(v / 0.25, 3) : 1.2 - 0.2 * (v - 0.25) / 0.75, a = 1 - v * v;
    burstPath(cx, cy - f.r * 0.3, f.r * 2.1 * s, 9, sd, sd * 3 + v * 0.3);
    ctx.fillStyle = L ? `rgba(255,255,255,${(0.92 * a).toFixed(3)})` : rgba(sc, 0.3 * a); ctx.fill();
    ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(ink, 0.9 * a); ctx.stroke(); ctx.lineJoin = 'miter';
    VX.add(); VX.glow(cx, cy, f.r * (1.6 + 1.6 * VX.ease(v, 2)), sc, (L ? 0.4 : 0.6) * a); VX.norm();
  }
  if (q < 0.34) {                            // 방망이: 맞힌 자리에서 위로 휘둘러 지나가고, 지나간 자리에 옅은 휘두른 자국
    const v = Math.min(1, q / 0.16), a = 1 - Math.max(0, (q - 0.16) / 0.18), a0 = Math.atan2(-12, 36), th = a0 + 0.45 - 1.85 * VX.ease(v, 1.8);   // 맞힌 자리 조금 앞에서 시작해 위로
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sg * z, z); ctx.translate(-36, 12);
    VX.add(); ctx.beginPath(); ctx.arc(0, 0, 46, th, th + 1.15); ctx.arc(0, 0, 20, th + 1.15, th, true); ctx.closePath();
    const sw = ctx.createRadialGradient(0, 0, 18, 0, 0, 47); sw.addColorStop(0, rgba(hot, 0)); sw.addColorStop(0.7, rgba(hot, (L ? 0.35 : 0.3) * a)); sw.addColorStop(1, rgba(hot, (L ? 0.6 : 0.5) * a));
    ctx.fillStyle = sw; ctx.fill(); VX.norm();
    ctx.globalAlpha = a; ctx.rotate(th); batPath(); ctx.fillStyle = L ? VX.mix(sc, 0.6) : rgba(sc, 0.35); ctx.fill('evenodd'); ctx.lineWidth = 1.7 / z; ctx.strokeStyle = ink; ctx.stroke();
    ctx.globalAlpha = 1; ctx.restore();
  }
  if (q < 0.24) {                            // 빛살: 튀어 나갔다 오므라든다
    const v = q / 0.24, a = 1 - v;
    VX.add(); ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const h = hash(sd * 31 + i * 1.91), an = (i / 10) * TAU + (h - 0.5) * 0.5 + sd * 6;
      const r1 = f.r * (1.1 + (2 + 1.8 * h) * VX.ease(v, 3)), r0 = Math.min(r1, f.r * (0.9 + (1.9 + 1.7 * h) * VX.ease(v, 1.3))), w = (1.5 + 1.6 * h) * (0.3 + 0.7 * a);
      const c = Math.cos(an), s = Math.sin(an);
      ctx.moveTo(cx + c * r0 - s * w, cy + s * r0 + c * w); ctx.lineTo(cx + c * r1, cy + s * r1); ctx.lineTo(cx + c * r0 + s * w, cy + s * r0 - c * w); ctx.closePath();
    }
    ctx.fillStyle = rgba(L ? ink : hot, (L ? 0.85 : 0.95) * Math.min(1, a * 1.6)); ctx.fill(); VX.norm();
  }
  if (u < 0) {                               // 멈칫: 맞은 자리에서 찌그러진 채 하얗게
    ctx.save(); ctx.translate(f.x, f.y + f.r * 0.3); ctx.scale(1.28, 0.74); ctx.translate(0, -f.r * 0.3);
    enemyPath({ type: f.ty, x: 0, y: 0, r: f.r }); ctx.fillStyle = TC.hit; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.stroke(); ctx.restore();
  } else if (u < 1) {                        // 날아가는 적: 지나온 길을 따라 가늘어지는 꼬리 (넓고 옅은 것 + 짧고 밝은 속)
    const K = 9, pts = [];
    for (let i = 0; i <= K; i++) pts.push(pos(u - i * 0.034));
    const rib = (n, wk, fill) => {
      const l = [], r = [];
      for (let i = 0; i <= n; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], ddx = a[0] - b[0], ddy = a[1] - b[1], dl = Math.hypot(ddx, ddy) || 1, w = f.r * wk * pts[i][2] * (1 - i / n);
        l.push(pts[i][0] - ddy / dl * w, pts[i][1] + ddx / dl * w); r.push(pts[i][0] + ddy / dl * w, pts[i][1] - ddx / dl * w);
      }
      ctx.beginPath(); ctx.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]);
      for (let i = r.length - 2; i >= 0; i -= 2) ctx.lineTo(r[i], r[i + 1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    };
    if (Math.hypot(pts[0][0] - pts[K][0], pts[0][1] - pts[K][1]) > 2) {
      const fa = 1 - Math.max(0, (u - 0.75) / 0.25);
      rib(K, 0.9, rgba(col, (L ? 0.2 : 0.22) * fa)); VX.add(); rib(5, 0.28, rgba(hot, (L ? 0.3 : 0.45) * fa)); VX.norm();
    }
    const [x, y, k] = pts[0], ee = Math.min(1, u / 0.12), st = 1 + 0.25 * (1 - ee);   // 막 날아갈 때 늘어났다 돌아옴
    if (u < 0.65 && VX.rate(30)) VX.spark(x + (Math.random() - 0.5) * f.r * k, y + (Math.random() - 0.5) * f.r * k, (Math.random() - 0.5) * 30, 20 + 30 * Math.random(), 0.35, 1.2, hot, 0, 2, 0);
    ctx.save(); ctx.translate(x, y); ctx.rotate(sg * 12 * VX.ease(Math.min(1, u), 1.6)); ctx.scale(k / st, k * st);
    enemyPath({ type: f.ty, x: 0, y: 0, r: f.r });
    ctx.lineWidth = 6 / Math.max(0.3, k); ctx.strokeStyle = rgba(hot, L ? 0.45 : 0.4); ctx.stroke();   // 눈에 띄게 테두리 빛
    ctx.fillStyle = u < 0.06 ? TC.hit : rgba(col, 0.3); ctx.fill(); ctx.lineWidth = 2.5 / Math.max(0.3, k); ctx.strokeStyle = col; ctx.stroke(); ctx.restore();
  }
  if (q > 0.68) {                            // 사라진 자리의 반짝임: 큰 별 하나와 조금 늦은 작은 별
    const star = (x, y, zz, rot, a) => {
      if (a <= 0.01) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
      for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2; ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(an + 0.785) * zz * 0.16, Math.sin(an + 0.785) * zz * 0.16, Math.cos(an) * zz, Math.sin(an) * zz); ctx.quadraticCurveTo(Math.cos(an - 0.785) * zz * 0.16, Math.sin(an - 0.785) * zz * 0.16, 0, 0); }
      ctx.fillStyle = rgba(L ? VX.mix(sc, -0.35) : '#ffffff', 0.95 * a); ctx.fill(); ctx.restore();
    };
    const v = (q - 0.68) / 0.32, a = Math.sin(Math.min(1, v * 1.15) * Math.PI), v2 = Math.max(0, (q - 0.8) / 0.2), a2 = Math.sin(v2 * Math.PI);
    VX.add(); VX.glow(tx, ty, 8 + 16 * a, sc, (L ? 0.4 : 0.55) * a); VX.norm();
    star(tx, ty, 4 + 13 * a, v * 1.4, a);
    star(tx + sg * 11, ty + 8, 2 + 6 * a2, -v2, a2);
  }
  if (q < 0.72) {                            // 글자: 크게 튀어나왔다가 자리 잡고, 떠오르며 옅어짐 (위쪽에서 맞아도 잘리지 않게)
    const v = q / 0.72, al = Math.min(1, v * 14) * (1 - Math.max(0, (v - 0.62) / 0.38)), zz = 1 + 0.7 * (1 - VX.ease(Math.min(1, v / 0.16), 3)) + 0.06 * Math.sin(Math.min(1, v / 0.3) * Math.PI);
    const x = Math.max(62, Math.min(C.W - 62, f.x)), y = Math.max(48, f.y - f.r * 2.3 - 18) - 22 * VX.ease(v, 2);
    ctx.save(); ctx.translate(x, y); ctx.rotate(-sg * 0.09); ctx.scale(zz, zz);
    ctx.font = '25px "Do Hyeon", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(${TC.dmgStroke},${0.92 * al})`; ctx.strokeText('HOME RUN!', 0, 0);
    ctx.fillStyle = rgba(L ? VX.mix(sc, -0.4) : VX.mix(sc, 0.25), al); ctx.fillText('HOME RUN!', 0, 0);
    ctx.lineJoin = 'miter'; ctx.restore();
  }
}
// 크레모아의 부채꼴 한 장 (T33f-그림): 판에서 멀어질수록 옅어지고, 양쪽 가장자리에 판 쪽이 진한 가는 선. 꼭짓점이 아래 가운데 (색마다 한 번 그려 둠)
const CLAYF = {};
function clayFan(col) {
  if (CLAYF[col]) return CLAYF[col];
  const A = C.SG.clA, R = 128, w = Math.ceil(R * Math.sin(A)) * 2 + 4, h = R + 2, s = document.createElement('canvas'); s.width = w; s.height = h;
  const g = s.getContext('2d'), x = w / 2, y = R, c = parseInt(col.slice(1), 16), rgb = (c >> 16) + ',' + ((c >> 8) & 255) + ',' + (c & 255);
  let gr = g.createRadialGradient(x, y, 0, x, y, R);
  gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.3, `rgba(${rgb},.6)`); gr.addColorStop(0.7, `rgba(${rgb},.18)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, -Math.PI / 2 - A, -Math.PI / 2 + A); g.closePath(); g.fillStyle = gr; g.fill();
  for (const sg of [-1, 1]) {
    const ex = x + Math.sin(A) * R * sg, ey = y - Math.cos(A) * R; gr = g.createLinearGradient(x, y, ex, ey);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.6, `rgba(${rgb},.35)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.lineWidth = 1.4; g.strokeStyle = gr; g.stroke();
  }
  return (CLAYF[col] = s);
}
function clayFanAt(x, y, r, col, a) {          // 꼭짓점 (x, y), 길이 r
  if (!(a > 0.012) || r < 2) return;
  const s = clayFan(col), k = r / 128;
  ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(s, x - s.width / 2 * k, y - 128 * k, s.width * k, s.height * k); ctx.globalAlpha = 1;
}
// 크레모아 터짐 (T33f-그림): 판 앞에서 부채꼴 불꽃이 번쩍, 쇠구슬이 저마다 조금씩 다른 방향·거리로 흩어져 날고(짧은 꼬리),
// 쓸고 간 부채꼴이 잠깐 빛나다 옅어진다. 판 자리에서는 회색 연기가 피어오른다
function drawClay(f, p) {
  const q = 1 - p, u = VX.ui(f), col = f.c, hot = VX.hot(col), L = VX.light, A = f.a, R = f.L, sd = f.sd, dust = L ? '#8d8676' : '#b9bfcc';
  if (u.n) {
    for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + (Math.random() - 0.5) * 2.2, s = 40 + 60 * Math.random(); VX.spark(f.x, f.y + 2, Math.cos(a) * s, Math.sin(a) * s * 0.4, 0.3 + 0.2 * Math.random(), 1.4, dust, 20, 5, 0); }   // 뒤로 튀는 흙
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (Math.random() * 2 - 1) * A, s = 260 + 200 * Math.random(); VX.spark(f.x, f.y - 4, Math.cos(a) * s, Math.sin(a) * s, 0.12 + 0.1 * Math.random(), 1.3, hot, 0, 6, 1); }   // 앞으로 튀는 불티
  }
  const sh = Math.min(1, q / 0.6), e = VX.ease(sh, 2.4), ink = L ? VX.mix(col, -0.45) : VX.mix(col, 0.5);
  if (q < 0.4) {                             // 판: 내려앉기 전에 터져도 보이게, 터지며 뒤로 밀려났다가 옅어짐 (감지등 켜짐)
    ctx.globalAlpha = 1 - q / 0.4; clayBody(f.x, f.y + 7 * VX.ease(q / 0.2, 2), 1.15, 1, L, col); ctx.globalAlpha = 1;
  }
  VX.add();
  if (q < 0.34) { const v = q / 0.34; VX.heat(f.x, f.y - 6, 14 + 16 * VX.ease(v), col, (1 - v) * (1 - v)); clayFanAt(f.x, f.y - 2, 34 + 70 * VX.ease(v, 2), hot, Math.pow(1 - v, 1.4)); }   // 판 앞의 부채꼴 불꽃
  clayFanAt(f.x, f.y, R * e, col, (L ? 0.48 : 0.55) * VX.fade(q));   // 쓸고 간 자리
  if (sh < 1) {                              // 압력 앞: 부채꼴 끝을 따라 퍼지며 옅어지는 가는 호
    ctx.beginPath(); ctx.arc(f.x, f.y, Math.max(1, R * e), -Math.PI / 2 - A * 0.96, -Math.PI / 2 + A * 0.96);
    ctx.lineWidth = 0.8 + 2.4 * (1 - sh); ctx.strokeStyle = rgba(hot, (L ? 0.4 : 0.32) * (1 - sh)); ctx.stroke();
  }
  ctx.lineCap = 'round'; ctx.beginPath(); const dots = [];   // 쇠구슬: 저마다 다른 각도·거리·빠르기, 짧은 꼬리
  for (let i = 0; i < 18; i++) {
    const h1 = hash(sd * 13 + i * 1.37), h2 = hash(sd * 7 + i * 2.1), h3 = hash(sd * 3 + i * 0.77), an = -Math.PI / 2 + (h1 * 2 - 1) * A * 0.97;
    const ei = VX.ease(Math.min(1, q / (0.5 + 0.2 * h3)), 1.7), d = R * (0.6 + 0.55 * h2) * ei, tl = (4 + 10 * (1 - ei)) * Math.min(1, d / 10);   // 멈추지 않고 날아가며 사라진다
    const c = Math.cos(an), s = Math.sin(an);
    ctx.moveTo(f.x + c * Math.max(0, d - tl), f.y + s * Math.max(0, d - tl)); ctx.lineTo(f.x + c * d, f.y + s * d); dots.push(f.x + c * d, f.y + s * d);
  }
  const pa = 1 - Math.max(0, Math.min(1, (q - 0.3) / 0.32));
  ctx.lineWidth = 2.3; ctx.strokeStyle = rgba(hot, (L ? 0.7 : 0.6) * pa); ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); for (let i = 0; i < dots.length; i += 2) { ctx.moveTo(dots[i] + 2, dots[i + 1]); ctx.arc(dots[i], dots[i + 1], 2, 0, TAU); }
  ctx.fillStyle = rgba(L ? VX.mix(col, -0.45) : VX.mix(col, 0.75), 0.95 * pa); ctx.fill();
  VX.norm();
  if (q < 0.22) {                            // 판 앞의 들쭉날쭉한 불꽃 모양 (만화풍, 홈런과 같은 말투)
    const v = q / 0.22, s = v < 0.3 ? 0.5 + 0.7 * VX.ease(v / 0.3, 3) : 1.2 - 0.25 * (v - 0.3) / 0.7, a = 1 - v * v;
    burstPath(f.x, f.y - 17, 15 * s, 7, sd, -Math.PI / 2);
    ctx.fillStyle = L ? `rgba(255,255,255,${(0.9 * a).toFixed(3)})` : rgba(hot, 0.4 * a); ctx.fill();
    ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(ink, 0.9 * a); ctx.stroke(); ctx.lineJoin = 'miter';
  }
  for (let i = 0; i < 3; i++) {              // 연기: 판 자리에서 천천히 피어오르며 퍼지고 옅어짐
    const h = hash(sd * 5 + i * 3.3), v = Math.max(0, q - 0.04 * i), ev = VX.ease(v, 2);
    VX.glow(f.x + (h - 0.5) * 16 + (i - 1) * 7 * ev, f.y - 4 - 26 * ev * (0.6 + 0.6 * h), 7 + 15 * ev, dust, (L ? 0.38 : 0.26) * Math.sin(Math.min(1, v * 1.25) * Math.PI) * (1 - 0.3 * i / 2));
  }
}
// 산성비에 쓰러진 적: 몸이 산 색으로 물들며 납작하게 퍼져 가라앉고, 방울 둘이 흘러내린다
function drawRainMelt(f, q, col, h1, h2) {
  const e = VX.ease(q, 2), ac = C.WEAPONS.acid.color, mc = VX.lerp(col, VX.light ? VX.mix(ac, -0.3) : ac, Math.min(1, q * 2)), al = Math.min(1, (1 - q) * 1.5);
  ctx.save(); ctx.translate(f.x, f.y + f.r * 0.45 * e); ctx.scale(1 + 0.4 * e, 1 - 0.72 * e);
  enemyPath({ type: f.ty, x: 0, y: 0, r: f.r }); ctx.globalAlpha = al;
  ctx.fillStyle = rgba(mc, 0.3 + 0.2 * e); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = mc; ctx.stroke();
  ctx.globalAlpha = 1; ctx.restore();
  ctx.fillStyle = rgba(mc, 0.8 * al); ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const dx = (i ? 0.45 - 0.2 * h2 : -0.35 + 0.2 * h1) * f.r, dy = f.r * (0.3 + 1.1 * VX.ease(Math.max(0, q - 0.1 - 0.15 * i), 2)) * (0.8 + 0.4 * (i ? h1 : h2)), rr = 2.6 * (1 - 0.5 * q);
    ctx.moveTo(f.x + dx + rr, f.y + dy); ctx.arc(f.x + dx, f.y + dy, rr, 0, TAU);
  }
  ctx.fill();
}
// 보스 처치 연출: 보스 모양이 하얗게 번쩍, 고리 둘, 조각들 (흔들림은 draw 에서)
function drawBossKill(f) {
  const T = f.d - Math.max(0, f.t), q = T / f.d, col = f.type === 'gold' ? TC.goldB : ECOL[f.type] || '#ff3d3d', x = f.x, y = f.y, r = f.r;
  if (T < 0.28) {
    const a = 1 - T / 0.28;
    ctx.save(); ctx.translate(x, y); ctx.scale(1 + 0.25 * (1 - a), 1 + 0.25 * (1 - a)); ctx.translate(-x, -y);
    enemyPath({ type: f.type, x, y, r }); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = rgba(col, a); ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r * (1.2 + 1.4 * (1 - a)), 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.35 * a})`; ctx.fill();
  }
  for (let k = 0; k < 2; k++) {              // 퍼지는 고리 둘
    const u = Math.max(0, (T - k * 0.12) / (f.d - 0.15)); if (u <= 0 || u >= 1) continue;
    const e = 1 - Math.pow(1 - u, 2.2);
    ctx.beginPath(); ctx.arc(x, y, r * (0.7 + (k ? 5.2 : 3.6) * e), 0, Math.PI * 2);
    ctx.lineWidth = (k ? 5 : 9) * (1 - u) + 1; ctx.strokeStyle = k ? `rgba(255,255,255,${0.85 * (1 - u)})` : rgba(col, 0.95 * (1 - u)); ctx.stroke();
  }
  for (let i = 0; i < 28; i++) {             // 보스 색 조각
    const a = hash(i * 3.3 + 1) * Math.PI * 2, v = 70 + hash(i * 7.1 + 2) * 230, sz = 4 + hash(i * 1.7 + 3) * 7;
    const d = v * (1 - Math.exp(-3 * T)) / 3, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + 150 * T * T, al = Math.max(0, 1 - q * q * 1.1);
    const rot = hash(i + 5) * 6.3 + T * (hash(i + 9) - 0.5) * 16;
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.beginPath(); ctx.moveTo(-sz, sz * 0.6); ctx.lineTo(sz, 0); ctx.lineTo(-sz * 0.3, -sz * 0.8); ctx.closePath();
    ctx.fillStyle = rgba(col, al); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = `rgba(255,255,255,${0.7 * al})`; ctx.stroke(); ctx.restore();
  }
}
/* ---------- 효과 도구 (VX) ----------
   화면 전용이다. 게임 규칙과 무관해서 난수는 Math.random 을 쓰고 Core 상태는 건드리지 않는다.
   시간은 게임 시간(S.t)을 따라가므로 일시정지나 창이 열려 게임이 멈추면 입자와 잔상도 함께 멈춘다.
   - VX.glow(x, y, r, 색, 알파[, 세로 반지름])   빛 번짐 한 장. shadowBlur 대신 미리 그려 둔 스프라이트를 찍는다. VX.heat 는 가운데가 하얗게 달아오른 것
   - VX.wave(x, y, r, 색, 알파, 얇기 0~1[, 위쪽 반만])   안쪽은 비고 바깥 가장자리만 밝은 부드러운 충격파
   - VX.spark(x, y, vx, vy, 수명, 크기, 색[, 중력, 감속, 종류])   입자 하나 (종류 0 점, 1 빛줄기, 2 깜빡이는 불티). VX.rate(초당 개수) 는 이번 프레임에 낼 개수
   - VX.trail(x0, y0, x1, y1, 굵기, 색, 수명[, 알갱이])   탄과 빔이 지나간 자리의 잔상. 서서히 가늘어지며 사라진다
   - VX.add() / VX.norm()   어두운 테마에서만 더하기 합성을 켠다 / 원래대로. 밝은 테마에서는 하얗게 날아가므로 보통 합성 그대로 둔다
   - VX.hot(색)   가는 선과 불티에 쓰는 달아오른 색 (어두운 테마는 흰 쪽, 밝은 테마는 짙은 쪽). VX.mix(색, k) 는 흰색(+) 검은색(-) 쪽으로 섞기
   - VX.ease(u[, n])   빠르게 시작해 느려지는 곡선. VX.fade(u)   사라질 때 굵기와 투명도에 함께 곱하는 값
   - VX.column(x, 위 y, 아래 y, 반폭, 색, 알파)   세로로 선 빛기둥. 양옆이 부드럽게 옅어지고 위쪽 끝도 옅어진다 (빔, 달궈진 금)
   - VX.lerp(색1, 색2, u)   두 색 사이
   - VX.ui(물체)   fx, 탄, 웅덩이마다 한 번 만들어지는 화면용 기록 { sd: 난수, n: 처음 보는가 }. 처음 볼 때 입자를 뿌리는 데 쓴다
   - 색은 '#rrggbb' 만 받는다. 그리는 순서: draw() 가 VX.begin(S) → (웅덩이, 적, 탄) → VX.draw() (잔상과 입자) → S.fx */
const VX = (() => {
  const MAXP = 300, MAXT = 64;
  const P = [], FREE = [], T = [], SPR = {}, MIX = {}, UI = new WeakMap();
  // 미리 그린 스프라이트는 ImageBitmap 으로 바꿔 둔다: canvas 를 그대로 drawImage 하면 부를 때마다 원본을 복사해 느리다 (바뀌기 전까지는 canvas 를 쓴다)
  const bake = (key, s) => { SPR[key] = s; if (window.createImageBitmap) createImageBitmap(s).then((b) => { SPR[key] = b; }, () => {}); return s; };
  let lastT = -1, dt = 0, tw = 0;
  const v = { light: false, t: 0 };
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255); };
  v.mix = (hex, k) => {
    const key = hex + k; const o = MIX[key]; if (o) return o;
    const n = parseInt(hex.slice(1), 16), to = k > 0 ? 255 : 0, a = Math.abs(k), ch = (x) => Math.round(x + (to - x) * a).toString(16).padStart(2, '0');
    return (MIX[key] = '#' + ch(n >> 16) + ch((n >> 8) & 255) + ch(n & 255));
  };
  v.hot = (hex) => v.light ? v.mix(hex, -0.25) : v.mix(hex, 0.7);
  v.ease = (u, n) => 1 - Math.pow(1 - (u < 0 ? 0 : u > 1 ? 1 : u), n || 3);
  v.fade = (u) => { const k = 1 - (u < 0 ? 0 : u > 1 ? 1 : u); return k * Math.sqrt(k); };
  function sprite(key, n, stops) {
    const s = document.createElement('canvas'); s.width = s.height = n;
    const g = s.getContext('2d'), r = n / 2, gr = g.createRadialGradient(r, r, 0, r, r, r);
    for (const st of stops) gr.addColorStop(st[0], `rgba(${st[1]},${st[2]})`);
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return bake(key, s);
  }
  const WHITE = '255,255,255', WIN = [0.52, 0.72, 0.87];
  function glowSpr(col) { const c = rgbOf(col); return sprite('g' + col, 64, [[0, c, 1], [0.2, c, 0.66], [0.45, c, 0.27], [0.72, c, 0.07], [1, c, 0]]); }
  function heatSpr(col) { const c = rgbOf(col); return sprite('h' + col, 64, [[0, WHITE, 1], [0.2, WHITE, 0.95], [0.44, c, 0.85], [0.72, c, 0.28], [1, c, 0]]); }
  function waveSpr(col, k) { const c = rgbOf(col), a = WIN[k]; return sprite('w' + k + col, 256, [[0, c, 0], [a, c, 0], [a + (0.95 - a) * 0.62, c, 0.26], [0.95, c, 1], [0.975, c, 0.9], [1, c, 0]]); }
  const COL1 = [[0, 0], [0.16, 0.06], [0.34, 0.36], [0.5, 0.9], [0.66, 0.36], [0.84, 0.06], [1, 0]];
  // 지속 빔: 넓은 겉빛 x0.55 위에 폭 0.38배의 속빛 x0.95 를 겹친 단면 (기둥 두 장을 한 장으로 그려 래스터 비용을 줄인다)
  const COL2 = (() => { const f = (u) => { let i = 1; while (i < COL1.length - 1 && COL1[i][0] < u) i++; const a = COL1[i - 1], b = COL1[i]; return a[1] + (b[1] - a[1]) * (u - a[0]) / ((b[0] - a[0]) || 1); };
    const out = []; for (let i = 0; i <= 16; i++) { const u = i / 16, o = 0.55 * f(u), w = (u - 0.5) / 0.382 + 0.5, n = w > 0 && w < 1 ? 0.95 * f(w) : 0; out.push([u, Math.min(1, o + n * (1 - o))]); } return out; })();
  function colSpr(col, two) {
    const s = document.createElement('canvas'); s.width = two ? 64 : 32; s.height = 64;
    const g = s.getContext('2d'), c = rgbOf(col); let gr = g.createLinearGradient(0, 0, s.width, 0);
    for (const st of two ? COL2 : COL1) gr.addColorStop(st[0], `rgba(${c},${st[1]})`);
    g.fillStyle = gr; g.fillRect(0, 0, 32, 64);
    gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.1, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = gr; g.fillRect(0, 0, s.width, 64);
    return bake((two ? 'C' : 'c') + col, s);
  }
  v.column = (x, y0, y1, hw, col, a) => {
    if (!(a > 0.012)) return;
    ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(SPR['c' + col] || colSpr(col), x - hw, y0, hw * 2, y1 - y0); ctx.globalAlpha = 1;
  };
  const PIL1 = [[0, 0], [0.12, 0.05], [0.28, 0.28], [0.42, 0.7], [0.5, 0.9], [0.58, 0.7], [0.72, 0.28], [0.88, 0.05], [1, 0]];
  function pilSpr(col) {                       // 진화 빛기둥: 단면이 기둥보다 넓게 번지고 위아래 끝이 흐려진다
    const s = document.createElement('canvas'); s.width = 32; s.height = 128;
    const g = s.getContext('2d'), c = rgbOf(col); let gr = g.createLinearGradient(0, 0, 32, 0);
    for (const st of PIL1) gr.addColorStop(st[0], `rgba(${c},${st[1]})`);
    g.fillStyle = gr; g.fillRect(0, 0, 32, 128);
    gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(0,0,0,1)'); gr.addColorStop(0.8, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = gr; g.fillRect(0, 0, 32, 128);
    return bake('p' + col, s);
  }
  v.pillar = (x, y0, y1, hw, col, a) => {
    if (!(a > 0.012) || y1 <= y0) return;
    ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(SPR['p' + col] || pilSpr(col), x - hw, y0, hw * 2, y1 - y0); ctx.globalAlpha = 1;
  };
  v.column2 = (x, y0, y1, hw, col, a) => {          // 겉빛과 속빛을 겹친 기둥 한 장 (hw = 겉빛 반폭)
    if (!(a > 0.012)) return;
    ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(SPR['C' + col] || colSpr(col, 1), x - hw, y0, hw * 2, y1 - y0); ctx.globalAlpha = 1;
  };
  v.lerp = (c1, c2, u) => {
    const k = Math.round((u < 0 ? 0 : u > 1 ? 1 : u) * 16), key = c1 + c2 + k; const o = MIX[key]; if (o) return o;
    const a = parseInt(c1.slice(1), 16), b = parseInt(c2.slice(1), 16), ch = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * k / 16).toString(16).padStart(2, '0');
    return (MIX[key] = '#' + ch(16) + ch(8) + ch(0));
  };
  v.add = () => { if (!v.light) ctx.globalCompositeOperation = 'lighter'; };
  v.norm = () => { ctx.globalCompositeOperation = 'source-over'; };
  v.glow = (x, y, r, col, a, ry) => {
    if (!(a > 0.012)) return;
    const h = ry || r; ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(SPR['g' + col] || glowSpr(col), x - r, y - h, r * 2, h * 2); ctx.globalAlpha = 1;
  };
  v.heat = (x, y, r, col, a, ry) => {
    if (!(a > 0.012)) return;
    const h = ry || r; ctx.globalAlpha = a > 1 ? 1 : a; ctx.drawImage(SPR['h' + col] || heatSpr(col), x - r, y - h, r * 2, h * 2); ctx.globalAlpha = 1;
  };
  function wave1(k, x, y, r, col, a, half) {
    if (!(a > 0.012)) return;
    const s = SPR['w' + k + col] || waveSpr(col, k); ctx.globalAlpha = a > 1 ? 1 : a;
    if (half) ctx.drawImage(s, 0, 0, 256, 128, x - r, y - r, r * 2, r); else ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
  }
  v.wave = (x, y, r, col, a, thin, half) => {      // 얇기가 변해도 튀지 않게 두 장을 섞는다
    if (!(a > 0.012) || r < 1) return;
    const k = (thin < 0 ? 0 : thin > 1 ? 1 : thin) * 2, i = k >= 2 ? 1 : Math.floor(k), fr = k - i;
    wave1(i, x, y, r, col, a * (1 - fr), half); wave1(i + 1, x, y, r, col, a * fr, half); ctx.globalAlpha = 1;
  };
  v.spark = (x, y, vx, vy, life, size, col, g, dr, k) => {
    if (P.length >= MAXP || RM.matches) return;
    const o = FREE.pop() || {};
    o.x = x; o.y = y; o.vx = vx; o.vy = vy; o.t = o.d = life; o.r = size; o.c = col; o.g = g || 0; o.dr = dr || 0; o.k = k || 0; o.ph = Math.random() * 6.283;
    P.push(o);
  };
  v.rate = (perSec) => { const n = perSec * dt, f = Math.floor(n); return f + (Math.random() < n - f ? 1 : 0); };
  v.trail = (x0, y0, x1, y1, w, col, life, beads) => {
    let o;
    if (T.length < MAXT) T.push(o = {}); else o = T[tw++ % MAXT];   // 가득 차면 돌아가며 덮어쓴다
    o.x0 = x0; o.y0 = y0; o.x1 = x1; o.y1 = y1; o.w = w; o.c = col; o.t = o.d = life; o.sd = Math.random();
    o.b = beads ? Math.max(2, Math.min(9, Math.round(Math.hypot(x1 - x0, y1 - y0) / (w > 3 ? 50 : 80)))) : 0;
  };
  v.ui = (o) => { let u = UI.get(o); if (u) u.n = 0; else UI.set(o, u = { sd: Math.random(), n: 1 }); return u; };
  // 프레임마다 한 번: 게임 시간이 흐른 만큼만 움직인다 (새 게임이면 비운다)
  v.begin = (S) => {
    v.light = theme.scheme === 'light';
    const t = S ? S.t : 0; dt = t - lastT; lastT = t; v.t = RM.matches ? 0 : t;
    if (dt < 0) { P.length = 0; T.length = 0; dt = 0; v.reset = 1; } else if (dt > 0.1) dt = 0.1;
    v.dt = dt;
    if (!dt) return;
    for (let i = P.length - 1; i >= 0; i--) {
      const o = P[i]; o.t -= dt;
      if (o.t <= 0) { FREE.push(o); P[i] = P[P.length - 1]; P.pop(); continue; }
      if (o.dr) { const k = Math.max(0, 1 - o.dr * dt); o.vx *= k; o.vy *= k; }
      o.vy += o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt;
    }
    for (let i = T.length - 1; i >= 0; i--) { const o = T[i]; if (o.t > 0) o.t -= dt; }
  };
  v.draw = () => {
    if (!P.length && !T.length) return;
    ctx.lineCap = 'round'; v.add();
    for (let i = 0, n = T.length; i < n; i++) {
      const o = T[i]; if (o.t <= 0) continue;
      const p = o.t / o.d, a = Math.min(1, p * 1.7), lw = o.w * p + 0.35, hc = v.hot(o.c);
      ctx.beginPath(); ctx.moveTo(o.x0, o.y0); ctx.lineTo(o.x1, o.y1);
      ctx.lineWidth = lw * 2.6; ctx.strokeStyle = rgba(o.c, (v.light ? 0.3 : 0.4) * a); ctx.stroke();
      ctx.lineWidth = lw; ctx.strokeStyle = rgba(v.light ? hc : o.c, 0.9 * a); ctx.stroke();
      if (!v.light && p > 0.35) { ctx.lineWidth = lw * 0.4; ctx.strokeStyle = `rgba(255,255,255,${(a * 0.9).toFixed(2)})`; ctx.stroke(); }
      if (!o.b) continue;
      const dx = o.x1 - o.x0, dy = o.y1 - o.y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, q = 1 - p;
      ctx.fillStyle = hc; ctx.beginPath();
      for (let j = 0; j < o.b; j++) {              // 빔 길을 따라 잠깐 떠 있는 빛 알갱이
        const s = (j + hash(o.sd * 71 + j * 5.3)) / o.b, side = hash(o.sd * 37 + j * 9.1) - 0.5, off = side * (7 + 20 * q), tk = 0.55 + 0.45 * Math.sin(v.t * 13 + j * 2.4 + o.sd * 40);
        const bx = o.x0 + dx * s + nx * off, by = o.y0 + dy * s + ny * off - q * 9 * (0.4 + hash(o.sd * 13 + j));
        v.glow(bx, by, 4 + 3 * tk, o.c, 0.75 * a * tk);
        ctx.moveTo(bx + 1.6, by); ctx.arc(bx, by, (0.7 + 0.9 * tk) * (0.5 + 0.5 * p), 0, 6.283);
      }
      ctx.globalAlpha = a; ctx.fill(); ctx.globalAlpha = 1;
    }
    let fc = '';
    for (let i = 0, n = P.length; i < n; i++) {
      const o = P[i], p = o.t / o.d; let a = p > 0.5 ? 1 : p * 2;
      if (o.k === 2) a *= 0.6 + 0.4 * Math.sin(o.ph + o.t * 22);
      ctx.globalAlpha = a;
      if (o.k === 1) { ctx.strokeStyle = o.c; ctx.lineWidth = o.r * (0.4 + 0.6 * p); ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x - o.vx * 0.035, o.y - o.vy * 0.035); ctx.stroke(); continue; }
      if (fc !== o.c) ctx.fillStyle = fc = o.c;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (0.4 + 0.6 * p), 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1; v.norm(); ctx.lineCap = 'butt';
  };
  return v;
})();
const TAU = Math.PI * 2;
// 불 색 (테마별): o 바깥 주황, y 안쪽 노랑, e 불티, s 그을음
const FIRE_D = { o: '#ff7326', y: '#ffe08a', e: '#ffc163', s: 'rgba(0,0,0,' }, FIRE_L = { o: '#f0601a', y: '#ffc12e', e: '#e2500c', s: 'rgba(72,36,14,' };
const fireCol = () => VX.light ? FIRE_L : FIRE_D;
// 불꽃 혀 하나를 지금 경로에 더한다. 밑(bx, by)은 둥글고 끝(tx, ty)은 가늘게 휜다. w 밑 반폭, bend 끝이 옆으로 휘는 정도
function flameTo(bx, by, tx, ty, w, bend) {
  const dx = tx - bx, dy = ty - by, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const mx = bx + dx * 0.42 + nx * bend * 0.35, my = by + dy * 0.42 + ny * bend * 0.35, ex = tx + nx * bend, ey = ty + ny * bend, k = w * 1.3;
  ctx.moveTo(bx - nx * w, by - ny * w);
  ctx.quadraticCurveTo(mx - nx * k, my - ny * k, ex, ey);
  ctx.quadraticCurveTo(mx + nx * k, my + ny * k, bx + nx * w, by + ny * w);
  ctx.quadraticCurveTo(bx - ux * w * 1.5, by - uy * w * 1.5, bx - nx * w, by - ny * w);
}
// 울퉁불퉁한 덩어리를 지금 경로에 더한다 (n 개의 굴곡, amp 굴곡의 깊이)
function blobTo(x, y, r, sd, n, amp) {
  let px = 0, py = 0, fx = 0, fy = 0;
  for (let i = 0; i <= n + 1; i++) {
    const j = i % n, a = j / n * TAU + sd * 9, rr = r * (1 - amp + 2 * amp * hash(sd * 53 + j * 7.3)), qx = x + Math.cos(a) * rr, qy = y + Math.sin(a) * rr;
    if (i === 1) { fx = (px + qx) / 2; fy = (py + qy) / 2; ctx.moveTo(fx, fy); }
    else if (i > 1) ctx.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
    px = qx; py = qy;
  }
  ctx.closePath();
}
// 펄스의 기본 파동: 핵이 번쩍 → 가장자리만 밝은 물결이 빠르게 퍼지다 느려지며 얇아진다 → 옅은 두 번째 물결
function drawPulse(f, p) {
  if (f.ec) { drawEcho(f, p); return; }
  const q = 1 - p, u = VX.ui(f), R = f.r, col = f.c === '#ffffff' && VX.light ? C.WEAPONS.pulse.color : f.c, hot = VX.hot(col);
  if (u.n) {
    const v0 = R * 0.9 * 3 / f.d;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.04 + 0.92 * (i + Math.random()) / 7), k = 0.85 + 0.25 * Math.random();
      VX.spark(f.x + Math.cos(a) * R * 0.1, f.y + Math.sin(a) * R * 0.1, Math.cos(a) * v0, Math.sin(a) * v0, f.d * (0.9 + 0.7 * Math.random()), 1 + Math.random(), hot, 0, 3 / (f.d * k), 2);
    }
  }
  const e = VX.ease(q), rr = R * (0.1 + 0.9 * e), fd = VX.fade(q);
  VX.add();
  VX.glow(f.x, f.y, 30 + 36 * e, col, 0.85 * p * p);
  VX.heat(f.x, f.y, 15 + 9 * q, col, p * p * p);
  VX.wave(f.x, f.y, rr, col, 0.8 * fd, q, true);
  ctx.beginPath(); ctx.arc(f.x, f.y, rr * 0.972, Math.PI, TAU); ctx.lineWidth = 1.8 * fd + 0.4; ctx.strokeStyle = rgba(VX.light ? col : hot, 0.9 * fd); ctx.stroke();
  const u2 = (q - 0.24) / 0.76;
  if (u2 > 0) {
    const f2 = VX.fade(u2);
    ctx.beginPath(); ctx.arc(f.x, f.y, R * (0.08 + 0.74 * VX.ease(u2, 2)), Math.PI, TAU); ctx.lineWidth = 1.5 * f2 + 0.4; ctx.strokeStyle = rgba(col, 0.55 * f2); ctx.stroke();
  }
  VX.norm();
}
// 이중 파동의 두 번째 물결: 조금 늦게 출발해 앞 물결을 따라간다. 핵 번쩍임 없이, 가늘게 겹친 두 줄 물마루
function drawEcho(f, p) {
  const T = (1 - p) * f.d, D0 = 0.1, u = (T - D0) / (f.d - D0); if (u <= 0) return;
  const R = f.r, col = f.c === '#ffffff' && VX.light ? C.WEAPONS.pulse.color : f.c, hot = VX.hot(col), L = VX.light, rr = R * (0.1 + 0.88 * VX.ease(u)), fd = VX.fade(u), al = Math.min(1, u * 8);
  VX.add(); VX.wave(f.x, f.y, rr, col, 0.55 * fd * al, 0.4 + 0.6 * u, true); VX.norm();
  ctx.beginPath(); ctx.arc(f.x, f.y, rr * 0.972, Math.PI, TAU); ctx.lineWidth = 1.3 * fd + 0.3; ctx.strokeStyle = rgba(L ? col : hot, 0.8 * fd * al); ctx.stroke();
  ctx.beginPath(); ctx.arc(f.x, f.y, Math.max(1, rr * 0.972 - 5 - 5 * u), Math.PI, TAU); ctx.lineWidth = fd + 0.3; ctx.strokeStyle = rgba(col, 0.5 * fd * al); ctx.stroke();
}
// 초신성 (f.nova: 1 첫 폭발, 2 쌍성의 두 번째): 핵 섬광, 빠르게 퍼지다 느려지는 충격파, 파면을 따라가는 불티, 늦게 따라오는 옅은 물결
function drawNova(f, p) {
  const u = VX.ui(f), T = f.d * (1 - p), R = f.r, first = f.nova === 1, col = f.c, hot = VX.hot(col), D = 0.62;
  if (u.n) {
    const v0 = R * 0.92 * 4 / D, n = first ? 22 : 13;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.03 + 0.94 * (i + Math.random()) / n), k = 0.8 + 0.28 * Math.random();
      VX.spark(f.x + Math.cos(a) * R * 0.08, f.y + Math.sin(a) * R * 0.08, Math.cos(a) * v0, Math.sin(a) * v0, 0.5 + 0.55 * Math.random(), 1.2 + 1.4 * Math.random(), i % 3 ? hot : col, -14, 4 / (D * k), 2);
    }
    for (let i = first ? 9 : 5; i > 0; i--) {
      const a = Math.PI * (1.06 + 0.88 * Math.random()), s = 240 + 260 * Math.random();
      VX.spark(f.x, f.y - 2, Math.cos(a) * s, Math.sin(a) * s, 0.16 + 0.14 * Math.random(), 1.8, hot, 0, 5, 1);
    }
  }
  VX.add();
  const tc = T / 0.28;
  if (tc < 1) {                              // 핵: 무기 자리에서 번쩍
    const k = 1 - tc;
    VX.glow(f.x, f.y, (first ? 64 : 46) + 90 * VX.ease(tc), col, 0.9 * k);
    VX.heat(f.x, f.y, (first ? 36 : 26) + 30 * tc, col, k * k);
  }
  if (first && T < 0.22) VX.glow(f.x, f.y, R * (0.55 + 0.5 * T / 0.22), col, 0.3 * (1 - T / 0.22));   // 범위 안이 잠깐 밝아진다
  const um = T / D;
  if (um < 1) {                              // 충격파: 가장자리만 밝고, 퍼질수록 얇아지며 사라진다
    const rr = R * (0.08 + 0.92 * VX.ease(um, 4)), fd = VX.fade(um);
    VX.wave(f.x, f.y, rr, col, (first ? 0.95 : 0.78) * fd, um, true);
    ctx.beginPath(); ctx.arc(f.x, f.y, rr * 0.972, Math.PI, TAU); ctx.lineWidth = (first ? 2.2 : 1.8) * fd + 0.4; ctx.strokeStyle = rgba(VX.light ? col : hot, 0.9 * fd); ctx.stroke();
  }
  const u2 = (T - 0.12) / (f.d - 0.12);
  if (u2 > 0 && u2 < 1) {                    // 살짝 늦게 따라오는 옅은 물결
    const f2 = VX.fade(u2), r2 = R * (0.06 + 0.8 * VX.ease(u2, 2.4));
    VX.wave(f.x, f.y, r2, col, 0.42 * f2, 1, true);
    ctx.beginPath(); ctx.arc(f.x, f.y, r2 * 0.972, Math.PI, TAU); ctx.lineWidth = 1.3 * f2 + 0.3; ctx.strokeStyle = rgba(col, 0.5 * f2); ctx.stroke();
  }
  VX.norm();
}
// 화염 산탄의 총구 불꽃: 부채꼴로 뻗는 불꽃 혀 여러 가닥 (길이와 굵기가 저마다 다르다). 뻗었다가 움츠러들며 사라진다
function drawFcone(f, p) {
  const q = 1 - p, u = VX.ui(f), F = fireCol(), sp = f.sp, n = 4 + Math.round(sp * 2.5), e = VX.ease(q, 4), sd = u.sd * 97, grow = (0.25 + 0.75 * e) * (0.45 + 0.55 * p);
  if (u.n) {
    for (let i = 0; i < 9; i++) {
      const a = (Math.random() * 2 - 1) * sp, s = 150 + 200 * Math.random();
      VX.spark(f.x, f.y - 4, Math.sin(a) * s, -Math.cos(a) * s, 0.28 + 0.3 * Math.random(), 1 + 1.1 * Math.random(), i % 2 ? F.e : F.y, -50, 4, 2);
    }
  }
  VX.add(); VX.glow(f.x, f.y - 10, 42 + 30 * e, F.o, 0.65 * p); VX.norm();
  for (let pass = 0; pass < 2; pass++) {
    const ks = pass ? 0.58 : 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (-1 + (i + 0.5 + (hash(sd + i) - 0.5) * 0.6) * 2 / n) * sp * 0.92, len = (58 + 44 * hash(sd + i * 3.7)) * grow * ks, w = (9 + 5 * hash(sd + i * 5.1)) * (0.7 + 0.3 * p) * (pass ? 0.5 : 1);
      flameTo(f.x + Math.sin(a) * 2, f.y - Math.cos(a) * 2, f.x + Math.sin(a) * len, f.y - Math.cos(a) * len, w, (hash(sd + i * 9.3) - 0.5) * 22 * (0.3 + 0.7 * q));
    }
    ctx.fillStyle = rgba(pass ? F.y : F.o, (pass ? 0.95 : 0.85) * Math.min(1, p * 2.2)); ctx.fill();
  }
}
// 용 머리 (용의 숨결 궁극): 입을 벌린 불의 용 머리가 앞장서 레인 끝까지 날아가고, 헤엄치듯 일렁이는 몸통 불길이 뒤따른다.
// 탄마다 화면 기록(VX.ui)을 DRG 에 모아 두고, 탄이 화면 위로 빠져나간 뒤에도 몸통이 마저 빠져나가며 서서히 사그라들게 그린다
const DRG = [], DRG_LEN = 420, DRG_FADE = 1.1, DRG_SC = 1.3;   // T9a: 몸통을 길게, 머리가 빠져나간 뒤에도 몸통이 마저 지나가며 사그라든다
function dragonSeen(b) {
  const u = VX.ui(b);
  if (u.n) { u.x = b.x; u.t0 = C.S.t; u.m = u.sd < 0.5 ? 1 : -1; DRG.push(u); }
  u.hy = b.y; u.vy = b.vy; u.seen = C.S.t;
}
function drawDragons(H) {
  const now = C.S.t;
  for (let i = DRG.length - 1; i >= 0; i--) {
    const u = DRG[i], gone = now - u.seen;
    if (gone > DRG_FADE || now < u.t0) { DRG[i] = DRG[DRG.length - 1]; DRG.pop(); continue; }
    const al = gone > 1e-9 ? 1 - Math.pow(gone / DRG_FADE, 2.5) : 1;   // 한동안 진하게 남았다가 사그라든다
    drawDragon(u, H, al, u.hy + u.vy * gone);
  }
}
const DPX = new Float32Array(24), DPY = new Float32Array(24), DNX = new Float32Array(24), DW = new Float32Array(24);
function drawDragon(u, H, al, hy) {
  const F = fireCol(), L = VX.light, t = VX.t, sd = u.sd * 131, m = u.m, dor = -m, x0 = u.x, ph = sd * 3;
  const sway = (s) => 16 * Math.min(1, s / 70) * (1 - 0.3 * s / DRG_LEN) * Math.sin(s * 0.024 - t * 6.5 + ph);   // 몸통을 따라 뒤로 흐르는 물결
  const width = (s) => { const v = s / DRG_LEN; return 1.5 + 13 * Math.pow(1 - v, 0.7) * (1 + 0.3 * Math.sin(Math.PI * Math.min(1, v / 0.22))); };
  const s0 = 14, sEnd = Math.min(DRG_LEN, H - 10 - hy), N = 20;
  // 몸통
  if (sEnd > s0 + 6) {
    for (let i = 0; i < N; i++) { const s = s0 + (sEnd - s0) * i / (N - 1); DPX[i] = x0 + sway(s); DPY[i] = hy + s; DW[i] = width(s); }
    for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), tx = DPX[b] - DPX[a], ty = DPY[b] - DPY[a], l = Math.hypot(tx, ty) || 1; DNX[i] = ty / l; }   // 법선의 x 성분 (몸통이 거의 세로라 y 성분은 작다)
    VX.add();
    for (const v of [0.12, 0.45, 0.8]) { const j = Math.round(v * (N - 1)); VX.glow(DPX[j], DPY[j], 26 + 14 * (1 - v), F.o, (L ? 0.3 : 0.42) * al, 34 + 30 * (1 - v)); }
    VX.norm();
    const g = ctx.createLinearGradient(0, hy, 0, hy + DRG_LEN);
    g.addColorStop(0, rgba(F.o, 0.92 * al)); g.addColorStop(0.55, rgba(F.o, 0.72 * al)); g.addColorStop(1, rgba(F.o, 0));
    let n = 0;
    for (let i = 0; i < N; i++) { const w = DW[i] * (1 + 0.14 * Math.sin(t * 21 + i * 1.9 + sd)); BP[n++] = DPX[i] - DNX[i] * w; BP[n++] = DPY[i]; }
    for (let i = N - 1; i >= 0; i--) { const w = DW[i] * (1 + 0.14 * Math.sin(t * 19 + i * 2.3 + sd * 1.7)); BP[n++] = DPX[i] + DNX[i] * w; BP[n++] = DPY[i]; }
    ctx.fillStyle = g; ctx.beginPath(); smoothPath(n / 2); ctx.fill();
    // 등지느러미처럼 뒤로 날리는 불꽃 혀 (자리와 길이가 저마다 다르다)
    ctx.beginPath();
    for (let j = 0; j < 12; j++) {
      const v = (j + 0.25 + 0.5 * hash(sd + j * 5.7)) / 12, s = 22 + (DRG_LEN - 40) * v; if (s > sEnd - 4) break;
      const w = width(s), bx = x0 + sway(s) + dor * w * 0.6, by = hy + s, len = (10 + 10 * hash(sd + j * 3.1)) * (1 - 0.55 * v) * (0.82 + 0.18 * Math.sin(t * 17 + j * 2.1));
      flameTo(bx, by, bx + dor * len * 0.62, by + len * 0.8, 4.6 * (1 - 0.5 * v), Math.sin(t * 13 + j * 1.3) * 4);
    }
    ctx.fillStyle = rgba(F.o, 0.85 * al); ctx.fill();
    // 배 쪽의 달아오른 속불 (머리 쪽에서 꼬리 쪽으로 옅어진다)
    const k1 = Math.round((N - 1) * 0.75), g2 = ctx.createLinearGradient(0, hy, 0, hy + DRG_LEN * 0.75);
    g2.addColorStop(0, rgba(F.y, 0.95 * al)); g2.addColorStop(1, rgba(F.y, 0));
    n = 0;
    for (let i = 0; i <= k1; i++) { const w = DW[i] * 0.4, c = DPX[i] - dor * DNX[i] * DW[i] * 0.22; BP[n++] = c - DNX[i] * w; BP[n++] = DPY[i]; }
    for (let i = k1; i >= 0; i--) { const w = DW[i] * 0.4, c = DPX[i] - dor * DNX[i] * DW[i] * 0.22; BP[n++] = c + DNX[i] * w; BP[n++] = DPY[i]; }
    ctx.fillStyle = g2; ctx.beginPath(); smoothPath(n / 2); ctx.fill();
    // 꼬리 끝: 다 빠져나오면 연기처럼 말리며 흩어지는 불꽃 두 가닥
    if (sEnd >= DRG_LEN - 1) {
      const tx = DPX[N - 1], ty = DPY[N - 1];
      ctx.beginPath();
      for (let j = 0; j < 2; j++) flameTo(tx, ty - 4, tx + (j ? -1 : 1) * (6 + 5 * Math.sin(t * 9 + j)), ty + 22 + 6 * Math.sin(t * 11 + j * 2), 2.6, (j ? 1 : -1) * 6 * Math.sin(t * 7 + j));
      ctx.fillStyle = rgba(F.o, 0.4 * al); ctx.fill();
    }
    // 몸통에서 떨어져 나가 그 자리에 남는 불티 (지나간 흔적)
    if (al > 0.3) for (let c = VX.rate(46); c > 0; c--) {
      const i = Math.floor(Math.random() * N), side = Math.random() < 0.5 ? -1 : 1, w = DW[i];
      VX.spark(DPX[i] + side * w * (0.4 + 0.5 * Math.random()), DPY[i], side * (25 + 55 * Math.random()), 10 + 30 * Math.random(), 0.35 + 0.5 * Math.random(), 0.9 + 1.2 * Math.random(), Math.random() < 0.5 ? F.e : F.y, -40, 2.2, 2);
    }
  }
  // 머리
  const hx = x0 + 2.5 * Math.sin(-t * 6.5 + ph + 0.5), rot = -Math.atan2(sway(34) - (hx - x0), 34) * 0.8, gp = 0.62 + 0.16 * Math.sin(t * 11 + ph);
  const cr = Math.cos(rot), sr = Math.sin(rot), W2 = (lx, ly) => [hx + (m * lx * cr - ly * sr) * DRG_SC, hy + (m * lx * sr + ly * cr) * DRG_SC];
  const mo = W2(4, -14), ey = W2(-10.5, -7.5);
  VX.add();
  VX.glow(hx, hy - 8, 46, F.o, (L ? 0.42 : 0.6) * al);
  VX.heat(mo[0], mo[1], 15, F.o, 0.8 * al);            // 벌린 입 안의 불빛
  VX.heat(ey[0], ey[1], 6, F.y, 0.95 * al);
  VX.norm();
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(rot); ctx.scale(m * DRG_SC, DRG_SC); ctx.globalAlpha = al;
  drawDragonHead(F, L, t, sd, gp);
  ctx.restore(); ctx.globalAlpha = 1;
}
// 머리 한 개 (앞쪽이 -y, 등 쪽이 -x). 윗턱과 아래턱은 경첩(4, 8)을 축으로 V 자로 벌어진다
function drawDragonHead(F, L, t, sd, gp) {
  const edge = L ? '#6a1c06' : '#ffe6b0', deep = L ? '#b8320c' : '#c8401a', tooth = L ? '#fff4d6' : '#fffbea', dark = L ? '#4a0e00' : '#6a1600';
  // 내뿜는 불길 (벌린 턱 사이로 앞쪽에)
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let j = 0; j < 3; j++) { const fl = Math.sin(t * 23 + j * 2.1 + sd), len = (36 + 14 * hash(sd + j * 4.3) + 6 * fl) * (pass ? 0.6 : 1); flameTo(3, -12, 3 + (j - 1) * 9 + fl * 3, -12 - len, (pass ? 4 : 8) * (j === 1 ? 1 : 0.7), fl * 5); }
    ctx.fillStyle = rgba(pass ? F.y : F.o, pass ? 0.92 : 0.78); ctx.fill();
  }
  // 갈기: 뒤통수와 목덜미에서 뒤로 날리는 불꽃 혀
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let j = 0; j < 6; j++) {
      const v = j / 5, bx = -18 + 26 * v, by = 2 + 14 * v, h = hash(sd + j * 6.1), fl = Math.sin(t * 15 + j * 1.7 + sd);
      const len = (pass ? 0.55 : 1) * (22 + 12 * h) * (1 - 0.3 * v);
      flameTo(bx, by, bx - 8 - 8 * h + fl * 3 + 10 * v, by + len, (pass ? 2.6 : 5.4) * (1 - 0.3 * v), fl * 5);
    }
    ctx.fillStyle = rgba(pass ? F.y : F.o, pass ? 0.85 : 0.86); ctx.fill();
  }
  // 뿔 두 개: 눈썹 뒤에서 뒤로 길게 휜다 (먼 쪽 뿔은 옅게)
  ctx.lineWidth = 0.9; ctx.strokeStyle = rgba(edge, 0.7);
  ctx.beginPath(); flameTo(-9, 0, -30, 26, 3, -5); ctx.fillStyle = rgba(L ? '#7a3414' : '#f2c88a', 0.85); ctx.fill(); ctx.stroke();
  ctx.beginPath(); flameTo(-14, -7, -42, 10, 3.8, -8); ctx.fillStyle = L ? '#5e220c' : '#fff0c8'; ctx.fill(); ctx.stroke();
  // 입 안
  const ua = -gp * 0.5, la = gp * 0.5, ut = rotAbout(1, -30, 4, 8, ua), lt = rotAbout(4, -22, 4, 8, la);
  ctx.beginPath(); ctx.moveTo(4, 9); ctx.lineTo(ut[0], ut[1]); ctx.quadraticCurveTo(4, -22, lt[0], lt[1]); ctx.closePath();
  ctx.fillStyle = rgba(F.y, 0.9); ctx.fill();
  const jg = ctx.createLinearGradient(0, -34, 0, 16); jg.addColorStop(0, F.y); jg.addColorStop(0.45, F.o); jg.addColorStop(1, deep);
  // 아래턱 (윗턱보다 가늘다)
  ctx.save(); ctx.translate(4, 8); ctx.rotate(la); ctx.translate(-4, -8);
  ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(4, -22); ctx.quadraticCurveTo(7, -24.5, 9, -20); ctx.quadraticCurveTo(10.5, -9, 12.5, 2); ctx.quadraticCurveTo(14, 12, 8, 16); ctx.quadraticCurveTo(4, 15, 4, 8); ctx.closePath();
  ctx.fillStyle = jg; ctx.fill(); ctx.lineWidth = 1.1; ctx.strokeStyle = rgba(edge, 0.85); ctx.stroke();
  teeth(4, 8, 4, -22, -1, [0.32, 0.52, 0.72, 0.9], tooth);
  ctx.beginPath(); ctx.moveTo(8, -18); ctx.quadraticCurveTo(18 + 3 * Math.sin(t * 8 + sd), -6, 15, 6); ctx.quadraticCurveTo(12 + 4 * Math.sin(t * 7 + 2), 18, 24, 28);   // 턱수염
  ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(L ? deep : F.y, 0.85); ctx.stroke();
  ctx.restore();
  // 윗턱과 머리 (주둥이는 가늘고 뒤통수는 불룩하다)
  ctx.save(); ctx.translate(4, 8); ctx.rotate(ua); ctx.translate(-4, -8);
  ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(1, -30); ctx.quadraticCurveTo(-1, -34.5, -5, -33); ctx.quadraticCurveTo(-8.5, -31, -7.5, -26); ctx.quadraticCurveTo(-7, -21, -9, -16);
  ctx.quadraticCurveTo(-12, -12, -15, -9); ctx.quadraticCurveTo(-21, -5, -19.5, 3); ctx.quadraticCurveTo(-19, 12, -13, 15); ctx.quadraticCurveTo(-3, 18, 4, 8); ctx.closePath();
  ctx.fillStyle = jg; ctx.fill(); ctx.lineWidth = 1.1; ctx.strokeStyle = rgba(edge, 0.85); ctx.stroke();
  teeth(4, 8, 1, -30, 1, [0.3, 0.48, 0.64, 0.8, 0.93], tooth);
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-5, -29, 1.3, 0.8, -0.4, 0, TAU); ctx.fill();   // 콧구멍
  ctx.beginPath(); ctx.moveTo(-17, -5); ctx.quadraticCurveTo(-12, -13, -5, -11); ctx.lineWidth = 1.8; ctx.strokeStyle = rgba(L ? dark : edge, 0.9); ctx.stroke();   // 눈썹 뼈
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-10.5, -7.5, 4.6, 2.6, -0.45, 0, TAU); ctx.fill();   // 눈두덩
  ctx.fillStyle = '#fffbe6'; ctx.beginPath(); ctx.ellipse(-10.5, -7.5, 3.6, 1.8, -0.45, 0, TAU); ctx.fill();   // 눈
  ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(-10.2, -7.6, 0.6, 1.6, -0.45, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -26); ctx.quadraticCurveTo(-21 + 4 * Math.sin(t * 9 + sd), -18, -19, -1); ctx.quadraticCurveTo(-15 + 5 * Math.sin(t * 7 + 1), 14, -31, 28);   // 수염
  ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(L ? deep : F.y, 0.9); ctx.stroke();
  ctx.restore();
}
function rotAbout(x, y, cx, cy, a) { const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy; return [cx + dx * c - dy * s, cy + dx * s + dy * c]; }
// 턱 안쪽 가장자리 (x0,y0)->(x1,y1) 를 따라 입 쪽(side: +1 은 +x 쪽)으로 난 이빨. 맨 앞은 송곳니
function teeth(x0, y0, x1, y1, side, at, col) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, nx = -uy * side, ny = ux * side;
  ctx.beginPath();
  for (let i = 0; i < at.length; i++) {
    const s = at[i] * l, px = x0 + ux * s, py = y0 + uy * s, len = i === at.length - 1 ? 5.2 : 3.2, hw = i === at.length - 1 ? 1.7 : 1.3;
    ctx.moveTo(px - ux * hw, py - uy * hw); ctx.lineTo(px + nx * len + ux * 0.6, py + ny * len + uy * 0.6); ctx.lineTo(px + ux * hw, py + uy * hw);
  }
  ctx.fillStyle = col; ctx.fill();
}
// 용 머리가 튀어나오는 순간: 총구에서 위로 길게 터지는 불꽃 혀와 부드러운 충격파
function drawRoar(f, p) {
  const F = fireCol(), q = 1 - p;
  drawFcone(f, p);
  VX.add(); VX.wave(f.x, f.y, 18 + 46 * VX.ease(q), F.o, 0.55 * VX.fade(q), q, true); VX.norm();
}
// 슬러그탄을 쏘는 순간: 바닥으로 퍼지는 납작한 충격 고리와 짧은 섬광
function drawSlugFire(f, p) {
  const q = 1 - p, u = VX.ui(f), e = VX.ease(q), hot = VX.hot(f.c);
  if (u.n) for (let i = 0; i < 6; i++) { const sgn = i % 2 ? 1 : -1, s = 90 + 110 * Math.random(); VX.spark(f.x, f.y, sgn * s, -20 - 50 * Math.random(), 0.18 + 0.16 * Math.random(), 1.6, hot, 60, 6, 1); }
  VX.add(); VX.heat(f.x, f.y - 2, 16 + 14 * e, f.c, p * p); VX.norm();
  for (let k = 0; k < 2; k++) {
    const uu = k ? (q - 0.25) / 0.75 : q; if (uu <= 0) continue;
    const fd = VX.fade(uu), rx = (k ? 6 : 9) + (k ? 22 : 34) * VX.ease(uu);
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 2, rx, rx * 0.4, 0, 0, TAU); ctx.lineWidth = (k ? 1.6 : 3) * fd + 0.4; ctx.strokeStyle = rgba(k ? f.c : hot, (k ? 0.6 : 0.9) * fd); ctx.stroke();
  }
}
// 산탄포 슬러그탄: 묵직한 금속 탄두와 짧은 잔상
function slugPath(hw, y) {
  ctx.moveTo(-hw, y + 9); ctx.lineTo(-hw, y - 4); ctx.quadraticCurveTo(-hw, y - 11, 0, y - 14.5); ctx.quadraticCurveTo(hw, y - 11, hw, y - 4); ctx.lineTo(hw, y + 9); ctx.closePath();
}
function drawSlug(b, k) {
  const sp = Math.hypot(b.vx, b.vy) || 1, L = VX.light, hw = 6.2 * k, body = L ? '#3d4454' : '#d5dbe6', edge = L ? '#1b2030' : '#ffffff', shade = L ? '#8b94a8' : '#8a93a6';
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vx / sp, -b.vy / sp)); ctx.scale(k, k);
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgba(b.c, 0.55); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-5.2, 10); ctx.lineTo(-4.2, 40); ctx.moveTo(5.2, 10); ctx.lineTo(4.2, 40); ctx.stroke();   // 속도선
  ctx.strokeStyle = rgba(b.c, 0.3); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, 30); ctx.stroke();
  ctx.fillStyle = rgba(body, 0.16); ctx.beginPath(); slugPath(6.2, 22); ctx.fill();   // 짧은 잔상 두 겹
  ctx.fillStyle = rgba(body, 0.34); ctx.beginPath(); slugPath(6.2, 11); ctx.fill();
  ctx.fillStyle = body; ctx.beginPath(); slugPath(6.2, 0); ctx.fill();               // 탄두
  ctx.lineWidth = 1.3; ctx.strokeStyle = edge; ctx.stroke();
  ctx.fillStyle = b.c; ctx.fillRect(-6.2, 2.5, 12.4, 3.2);                            // 무기 색 띠
  ctx.strokeStyle = shade; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-2.6, -8); ctx.lineTo(-2.6, 1); ctx.moveTo(-2.6, 7); ctx.lineTo(-2.6, 8); ctx.stroke();   // 금속 광택
  ctx.strokeStyle = rgba(b.c, 0.75); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -6, 15, -Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7); ctx.stroke();   // 앞머리의 압력 호
  ctx.restore();
}
// 화염 산탄: 머리가 둥글고 뒤로 가늘게 일렁이는 불덩이
function drawFlameShot(b) {
  const F = fireCol(), q = Math.min(1, (b.d0 - b.left) / 150), r = 4.5 + 6.5 * q, sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, ph = b.vx * 0.05 + b.vy * 0.031;
  const bend = Math.sin(VX.t * 26 + ph) * r * 0.55, tl = r * (2.6 + 0.5 * Math.sin(VX.t * 17 + ph * 1.7));
  if (VX.rate(7)) VX.spark(b.x - ux * r, b.y - uy * r, -ux * 30 + (Math.random() - 0.5) * 50, -uy * 30 + (Math.random() - 0.5) * 50, 0.25 + 0.2 * Math.random(), 1 + 0.9 * Math.random(), F.e, -40, 2, 2);
  VX.add(); VX.glow(b.x, b.y, r * 2.6, F.o, VX.light ? 0.42 : 0.5); VX.norm();
  ctx.fillStyle = F.o; ctx.globalAlpha = 0.88; ctx.beginPath(); flameTo(b.x + ux * r * 0.55, b.y + uy * r * 0.55, b.x - ux * tl, b.y - uy * tl, r * 0.72, bend); ctx.fill();
  ctx.fillStyle = F.y; ctx.globalAlpha = 0.95; ctx.beginPath(); flameTo(b.x + ux * r * 0.3, b.y + uy * r * 0.3, b.x - ux * tl * 0.5, b.y - uy * tl * 0.5, r * 0.38, bend * 0.4); ctx.fill();
  ctx.globalAlpha = 1;
}
// 닫힌 경로 도우미: BP 에 든 n개의 점을 둥글게 잇는다
const BP = new Float32Array(128);   // 용 몸통(20점 x 양쪽)까지
function smoothPath(n) {
  const lx = BP[n * 2 - 2], ly = BP[n * 2 - 1];
  ctx.moveTo((lx + BP[0]) / 2, (ly + BP[1]) / 2);
  for (let i = 0; i < n; i++) { const qx = BP[i * 2], qy = BP[i * 2 + 1], j = (i + 1) % n; ctx.quadraticCurveTo(qx, qy, (qx + BP[j * 2]) / 2, (qy + BP[j * 2 + 1]) / 2); }
  ctx.closePath();
}
// 선분 (x0,y0)+(dx,dy)·[a0..a1] 을 따라가는 울퉁불퉁한 띠 (반폭 hw, 굴곡 amp)
function bandTo(x0, y0, dx, dy, nx, ny, hw, sd, amp, a0, a1) {
  const K = 5; let n = 0;
  for (let i = 0; i <= K; i++) { const s = a0 + (a1 - a0) * i / K, w = hw * (1 - amp + 2 * amp * hash(sd + i * 3.7)) * (i === 0 || i === K ? 0.5 : 1); BP[n++] = x0 + dx * s + nx * w; BP[n++] = y0 + dy * s + ny * w; }
  for (let i = K; i >= 0; i--) { const s = a0 + (a1 - a0) * i / K, w = hw * (1 - amp + 2 * amp * hash(sd + 50 + i * 3.7)) * (i === 0 || i === K ? 0.5 : 1); BP[n++] = x0 + dx * s - nx * w; BP[n++] = y0 + dy * s - ny * w; }
  smoothPath(n / 2);
}
// 불바다 (T9a 다시 그림, "여드름 같다"는 평): 바닥에 깔린 이어진 불길 띠(바깥 주황, 가운데 달아오른 심) 위로
// 불꽃 혀가 저마다 다른 때 다른 자리에서 태어나 솟았다 사그라든다(같은 자리에서 혹처럼 솟지 않게). 혀는 붉은 겉불, 주황, 노란 속불 세 겹.
// 위로 흩어지는 불티. 꺼질 때는 혀가 낮아지고 그을음이 남는다
const FL_R = { d: '#e0461c', l: '#d2440f' };
function drawFireStrip(p) {
  const u = VX.ui(p), F = fireCol(), L = VX.light, sd = u.sd * 113, t = VX.t, age = (p.d || 2) - p.t, al = Math.min(1, p.t / 0.5);
  const dx = p.x1 - p.x0, dy = p.y1 - p.y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, hw = p.hw || 18;
  const head = Math.min(1, age / 0.18);     // 탄이 지나간 순서대로 붙는다
  const lit = (s) => { const k = (age - s * 0.18) / 0.22; return k <= 0 ? 0 : k >= 1 ? 1 : 1 - (1 - k) * (1 - k); };
  if (p.t > 0.35 && age > 0.1) for (let n = VX.rate(4); n > 0; n--) {
    const s = Math.random(), off = (Math.random() * 2 - 1) * hw * 0.6;
    VX.spark(p.x0 + dx * s + nx * off, p.y0 + dy * s + ny * off - 14, (Math.random() - 0.5) * 30, -40 - 45 * Math.random(), 0.5 + 0.5 * Math.random(), 0.8 + 0.9 * Math.random(), Math.random() < 0.5 ? F.e : F.y, -26, 0.6, 2);
  }
  ctx.beginPath(); bandTo(p.x0, p.y0, dx, dy, nx, ny, hw * 1.1, sd, 0.18, -0.07, 0.07 + head);   // 바닥의 불규칙한 그을음
  ctx.fillStyle = F.s + ((L ? 0.08 : 0.22) * (0.4 + 0.6 * Math.min(1, age / 0.5))).toFixed(3) + ')'; ctx.fill();
  VX.add();
  for (let i = 0; i < 2; i++) {              // 은은한 불빛 (두 장: 띠가 레인마다 셋까지 겹쳐 그려지므로 넓이를 아낀다)
    const s = 0.28 + 0.44 * i + (hash(sd + i * 11.3) - 0.5) * 0.12, fl = 0.8 + 0.2 * Math.sin(t * (7 + 3 * hash(sd + i)) + i * 2.2 + sd);
    VX.glow(p.x0 + dx * s, p.y0 + dy * s - 8, hw * 1.7 + len * 0.06, F.o, 0.45 * al * lit(s) * fl);
  }
  VX.norm();
  const wob = 0.9 + 0.1 * Math.sin(t * 7 + sd);
  ctx.beginPath(); bandTo(p.x0, p.y0, dx, dy, nx, ny, hw * 0.7 * wob, sd + 7, 0.14, -0.03, 0.03 + head);   // 불바닥
  ctx.fillStyle = rgba(F.o, (L ? 0.5 : 0.45) * al); ctx.fill();
  ctx.beginPath(); bandTo(p.x0, p.y0, dx, dy, nx, ny, hw * 0.3 * (1.1 - 0.1 * wob), sd + 13, 0.3, 0.01, head - 0.01);   // 가운데 달아오른 심 (이어진 한 줄)
  ctx.fillStyle = rgba(F.y, (L ? 0.7 : 0.62) * al); ctx.fill();
  const K = 7, gr = 0.35 + 0.65 * al, R = L ? FL_R.l : FL_R.d, wind = Math.sin(t * 1.3 + sd) * 4;   // 혀는 적고 크게, 바람에 함께 쏠린다
  for (let pass = 0; pass < 3; pass++) {     // 겉불(붉게, 크게) → 주황 → 노란 속불. 겹마다 한 번에 칠한다
    const ks = pass === 0 ? 1.18 : pass === 1 ? 0.92 : 0.5, kw = pass === 0 ? 1.25 : pass === 1 ? 1 : 0.5;
    ctx.beginPath();
    for (let i = 0; i < K; i++) {
      const h1 = hash(sd + i * 2.3), per = 0.48 + 0.4 * h1, tt = t / per + hash(sd + i * 4.9) * 7, cyc = Math.floor(tt), a = tt - cyc;
      if (pass === 2 && a > 0.62) continue;  // 사그라드는 혀는 속불이 먼저 꺼진다
      const r1 = hash(sd + i * 7.3 + cyc * 1.91), r2 = hash(sd + i * 3.1 + cyc * 2.77), r3 = hash(sd + i * 5.3 + cyc * 3.13);
      const s = (i + 0.5 + (r1 - 0.5) * 1.6) / K, k = lit(Math.min(1, Math.max(0, s))); if (k <= 0) continue;
      const env = Math.sin(Math.PI * Math.min(1, a * 1.12)); if (env < 0.06) continue;   // 솟았다 사그라든다
      const off = (r2 - 0.5) * 2 * hw * 0.42, bx = p.x0 + dx * s + nx * off, by = p.y0 + dy * s + ny * off + 4 - a * (6 + 8 * r3);
      const hgt = (26 + 26 * r3) * Math.pow(env, 0.6) * k * gr * (0.9 + 0.1 * Math.sin(t * 19 + i * 2.7)) * ks;
      const wid = (7 + 4 * r2) * (1 - 0.35 * a) * (0.6 + 0.4 * k) * kw, lean = wind + (r1 - 0.5) * 6 + Math.sin(t * (3 + 2 * h1) + i * 1.7) * 3;
      flameTo(bx, by, bx + lean * (pass === 2 ? 0.45 : 1), by - hgt, wid, lean * (pass === 2 ? 0.4 : 0.85));
    }
    ctx.fillStyle = pass === 0 ? rgba(R, (L ? 0.62 : 0.55) * al) : pass === 1 ? rgba(F.o, 0.88 * al) : rgba(F.y, 0.95 * al); ctx.fill();
  }
}
// 잔광: 숨 쉬듯 밝기가 변하는 부드러운 빛 띠와, 띠를 따라 천천히 도는 빛 알갱이
function drawHalo(p) {
  const u = VX.ui(p), t = VX.t; if (u.n) u.born = t;
  const al = Math.min(1, p.t / 0.5) * VX.ease((t - u.born - 0.1) / 0.4, 2);   // 충격파가 지나간 뒤에 떠오른다 (큰 고리가 갑자기 생기지 않게)
  if (al <= 0) return;
  const sd = (p.sd || 0) * 61, c = p.c, br = 0.7 + 0.3 * Math.sin(t * 4.4 + sd), hot = VX.hot(c);
  VX.add();
  VX.wave(p.x, p.y, p.r * 0.985, c, 0.13 * al, 0, true);
  VX.wave(p.x, p.y, p.r * 1.015, c, (VX.light ? 0.62 : 0.55) * al * br, 1, true);
  ctx.fillStyle = hot; ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const h1 = hash(sd + i * 3.3), h2 = hash(sd + i * 7.9), a = Math.PI + ((h1 * Math.PI + (i % 2 ? 1 : -1) * t * (0.1 + 0.2 * h2)) % Math.PI + Math.PI) % Math.PI;
    const edge = Math.min(1, Math.min(a - Math.PI, TAU - a) * 6), tk = (0.5 + 0.5 * Math.sin(t * (4 + 4 * h2) + i * 2.1)) * edge, rr = p.r * (0.955 + 0.06 * h2);
    const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr;
    VX.glow(x, y, 6 + 5 * tk, c, 0.9 * al * tk);
    ctx.moveTo(x + 2.2, y); ctx.arc(x, y, 0.9 + 1.3 * tk, 0, TAU);
  }
  ctx.globalAlpha = al; ctx.fill(); ctx.globalAlpha = 1;
  VX.norm();
}
const RBHEX = {};
function rainbowHex(rb) {                    // 무지개: 줄마다 다른 색 (밝은 테마에서는 짙게)
  const key = rb + (VX.light ? 'l' : 'd'); let v = RBHEX[key]; if (v) return v;
  const h = (rb * 47) % 360, s = 0.95, l = VX.light ? 0.46 : 0.62, a = s * Math.min(l, 1 - l);
  const ch = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return (RBHEX[key] = '#' + ch(0) + ch(8) + ch(4));
}
// 밝은 테마에서는 하얀 계열 효과가 종이에 묻히므로 짙게 바꾼다
function seenCol(c) {
  if (!VX.light) return c;
  const n = parseInt(c.slice(1), 16), lum = ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255;
  return lum > 0.86 ? VX.mix(c, -0.38) : c;
}
// 달아오른 점: 어두운 테마는 가운데가 하얀 빛, 밝은 테마는 하얀색이 종이에 묻히므로 가운데가 짙은 빛
function hotSpot(x, y, r, col, a) {
  if (!VX.light) { VX.heat(x, y, r, col, a); return; }
  VX.glow(x, y, r, col, a); VX.glow(x, y, r * 0.55, VX.mix(col, -0.3), a);
}
// 블래스터 나무 연출 (T33e-그림) ----------------------------------------------------
// 파편 터짐: 박힌 가시가 바깥으로 튀는 짧은 빛줄기와 작은 섬광. 유폭·옮겨 박힌 뒤의 터짐은 f.dl 만큼 늦게 (차례로 터지는 모습)
function drawPfb(f, p) {
  const T = (1 - p) * f.d, dl = f.dl || 0; if (T < dl) return;
  const u = VX.ui(f), pp = 1 - (T - dl) / (f.d - dl);
  if (u.n) {
    const hot = VX.hot(seenCol(f.c)), m = (f.n || 3) + 3;
    for (let i = 0; i < m; i++) { const a = (i + Math.random() * 0.8) / m * TAU, sp = 170 + 130 * Math.random(); VX.spark(f.x + Math.cos(a) * 5, f.y + Math.sin(a) * 5, Math.cos(a) * sp, Math.sin(a) * sp, 0.12 + 0.09 * Math.random(), 1.5, hot, 0, 6, 1); }
  }
  drawBoom(f, pp);
}
// 날아가는 파편 (확산·이동): 휘어진 길(2차 곡선)을 따라 가시 조각이 날아가고 옅은 궤적이 뒤따른다. 닿은 뒤 궤적이 끝 쪽으로 줄며 사라진다
function pfFly(x0, y0, x1, y1, bend, T, FT, D, c, L) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, cx = (x0 + x1) / 2 - dy / len * bend, cy = (y0 + y1) / 2 + dx / len * bend - len * 0.12;
  const at = (w, o) => { const k = 1 - w; o[0] = k * k * x0 + 2 * k * w * cx + w * w * x1; o[1] = k * k * y0 + 2 * k * w * cy + w * w * y1; return o; };
  const v = T <= FT ? VX.ease(T / FT, 2) : 1, a0 = T <= FT ? Math.max(0, v - 0.45) : 0.55 + 0.45 * Math.min(1, (T - FT) / Math.max(0.05, D - FT - 0.02));
  const ta = (T <= FT ? 1 : Math.max(0, 1 - (T - FT) / (D - FT))) * (L ? 0.6 : 0.5);
  if (v - a0 > 0.01 && ta > 0.02) {
    const P = FLYP; ctx.beginPath();
    for (let i = 0; i <= 6; i++) { at(a0 + (v - a0) * i / 6, P); if (i) ctx.lineTo(P[0], P[1]); else ctx.moveTo(P[0], P[1]); }
    ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(L ? VX.mix(c, -0.3) : c, ta); ctx.stroke();
  }
  if (T <= FT) {
    const P = at(v, FLYP), Q = at(Math.max(0, v - 0.05), FLYQ), ang = Math.atan2(P[1] - Q[1], P[0] - Q[0]), ux = Math.cos(ang), uy = Math.sin(ang);
    ctx.beginPath(); ctx.moveTo(P[0] + ux * 4.5, P[1] + uy * 4.5); ctx.lineTo(P[0] - uy * 1.9, P[1] + ux * 1.9); ctx.lineTo(P[0] - ux * 4.5, P[1] - uy * 4.5); ctx.lineTo(P[0] + uy * 1.9, P[1] - ux * 1.9); ctx.closePath();
    ctx.fillStyle = L ? VX.mix(c, -0.2) : c; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = L ? VX.mix(c, -0.6) : '#ffffff'; ctx.stroke();
  }
}
const FLYP = [0, 0], FLYQ = [0, 0];
function drawPfsp(f, p) {   // 파편 확산: 조각 하나
  const u = VX.ui(f), D = Math.hypot(f.x1 - f.x, f.y1 - f.y);
  pfFly(f.x, f.y, f.x1, f.y1, (u.sd < 0.5 ? -1 : 1) * D * (0.25 + 0.2 * u.sd), (1 - p) * f.d, f.d * 0.55, f.d, f.c, VX.light);
}
function drawPfmv(f, p) {   // 파편 이동: 박혀 있던 조각 n 개가 조금씩 다른 길로
  const u = VX.ui(f), D = Math.hypot(f.x1 - f.x, f.y1 - f.y), n = f.n || 1, L = VX.light, T = (1 - p) * f.d;
  for (let i = 0; i < n; i++) {
    const ti = T - i * 0.025; if (ti <= 0) continue;
    const b = (hash(u.sd * 31 + i) - 0.5) * 1.1 + (u.sd < 0.5 ? -0.25 : 0.25);
    pfFly(f.x, f.y, f.x1, f.y1, b * D * 0.5, ti, f.d * 0.55, f.d - i * 0.025, f.c, L);
  }
}
// 열파 (T33e-그림2, 2026-12-12 사용자: 한꺼번에 켜지고 꺼지면 어색함): 재장전하는 동안 포신 끝에서 아지랑이 물결을 하나씩 뿜는다(u.hp).
// 물결은 저마다 밀려 나가며 옅어지고, 옅은 열기는 가장 안쪽 물결과 가장 바깥 물결 사이만 채운다. 그래서 켜질 때는 부채꼴이 차오르고,
// 다시 쏠 때는 먼저 나간 물결부터 차례로 사라진다. 바깥으로 흩날리는 불티. 맞은 적의 불티는 drawHwave (core fx)
const HW_LT = 2.7, HW_N = 6;   // 물결 하나의 수명(초), 동시에 보이는 물결 수
function drawHeatCone(w, x, H, st, on) {
  const u = VX.ui(w), dt = VX.dt || 0, P = u.hp || (u.hp = []);
  u.hc = (u.hc || 0) + ((on ? 1 : 0) - (u.hc || 0)) * Math.min(1, dt * (on ? 8 : 3.5));
  for (let i = P.length - 1; i >= 0; i--) if ((P[i].a += dt) >= HW_LT) P.splice(i, 1);
  if (on) { u.he = (u.he || 0) - dt; if (u.he <= 1e-9) { P.push({ a: 0, sd: Math.random() * 40 }); u.he += HW_LT / HW_N; } } else u.he = 0;
  const A = u.hc; if (!P.length && A < 0.02) return;
  const F = fireCol(), L = VX.light, t = VX.t, R = st.range * H * C.BL.hwR, sp = C.BL.hwA * 1.04, y0 = H - 14, M = 16, lc = L ? VX.mix(F.o, -0.12) : F.y;
  const rad = (v) => 8 + (R - 8) * VX.ease(v, 1.25);
  if (P.length) {                               // 옅은 열기: 가장 안쪽 물결(뿜는 중이면 포신)부터 가장 바깥 물결까지만
    const rOut = rad(P[0].a / HW_LT) + R * 0.06, rIn = on ? 0 : rad(P[P.length - 1].a / HW_LT), fi = R * 0.22, Rm = R * 1.12, a0 = L ? 0.1 : 0.08;
    const g = ctx.createRadialGradient(x, y0, 0, x, y0, Rm), sm = (e0, e1, r) => { const q = Math.max(0, Math.min(1, (r - e0) / (e1 - e0))); return q * q * (3 - 2 * q); };
    for (let j = 0; j <= 16; j++) {
      const r = Rm * j / 16, q = r / R, base = q < 0.5 ? a0 * (1 - 1.3 * q) : Math.max(0, a0 * 0.35 * (2 - 2 * q));
      g.addColorStop(j / 16, rgba(F.o, base * (on ? Math.min(1, r / 4) : sm(rIn - fi, rIn, r)) * (1 - sm(rOut - R * 0.1, rOut, r))));
    }
    for (let pass = 0; pass < 3; pass++) {      // 넓이가 다른 부채꼴 셋을 겹침 (옆 가장자리가 옅어 보이게). 바깥 끝은 일렁임
      const s = sp * (1 - pass * 0.28);
      ctx.beginPath(); ctx.moveTo(x, y0);
      for (let j = 0; j <= M; j++) { const a = (-1 + 2 * j / M) * s, r = R * (0.9 + 0.1 * Math.sin(a * 7 + t * 1.6 + pass)); ctx.lineTo(x + Math.sin(a) * r, y0 - Math.cos(a) * r); }
      ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    }
  }
  if (A > 0.02) { VX.add(); VX.glow(x, y0 + 2, 16 + 4 * Math.sin(t * 4.5 + x), F.o, (L ? 0.5 : 0.42) * A); VX.norm(); }   // 포신 끝의 열기
  ctx.lineCap = 'round';
  for (const p of P) {                          // 아지랑이 물결: 저마다 천천히 밀려 나가며 옅어진다 (흔들림은 물결마다 다름)
    const v = p.a / HW_LT, sd = p.sd, rr = rad(v), amp = 1 + 4.5 * v, al = Math.pow(1 - v, 1.3) * Math.min(1, v * 6) * (L ? 0.75 : 0.65), s1 = sp * (0.82 + 0.18 * hash(sd));
    if (al < 0.02) continue;
    for (let pass = 0; pass < 3; pass++) {     // 넓고 옅은 열기 띠, 가는 선, 가운데만 한 번 더
      const s0 = pass === 2 ? 0.22 : 0;
      ctx.beginPath();
      for (let j = 0; j <= 14; j++) {
        const q = s0 + (1 - 2 * s0) * j / 14, a = (-1 + 2 * q) * s1, r = rr + Math.sin(a * 9 + sd + t * 3.2) * amp + Math.sin(a * 23 + sd * 2) * amp * 0.2;
        const px = x + Math.sin(a) * r, py = y0 - Math.cos(a) * r;
        if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      if (pass) { ctx.lineWidth = 2 - 0.9 * v; ctx.strokeStyle = rgba(lc, al * 0.55); } else { ctx.lineWidth = 6 + 5 * v; ctx.strokeStyle = rgba(F.o, al * (L ? 0.15 : 0.12)); }
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
  if (on && VX.rate(6 * A)) {                   // 불티: 뿜는 동안만, 부채꼴 안으로 느리게 흩날리며 살짝 떠오른다
    const a = (Math.random() * 2 - 1) * sp * 0.9, s = 35 + 45 * Math.random();
    VX.spark(x + Math.sin(a) * 8, y0 - Math.cos(a) * 8, Math.sin(a) * s, -Math.cos(a) * s, 0.8 + 0.6 * Math.random(), 0.9 + 0.8 * Math.random(), Math.random() < 0.5 ? F.e : F.y, -40, 1.6, 2);
  }
}
// 열파가 닿은 적: 몸에서 작은 불티가 오른다 (core fx hwave, 두 틱에 하나. 물결 그림은 drawHeatCone)
function drawHwave(f) {
  const u = VX.ui(f); if (!u.n || !f.pt) return;
  const F = fireCol();
  for (const q of f.pt) for (let j = 0; j < 2; j++) VX.spark(q[0] + (Math.random() - 0.5) * q[2], q[1] + (Math.random() - 0.2) * q[2] * 0.7, (Math.random() - 0.5) * 60, -40 - 60 * Math.random(), 0.3 + 0.3 * Math.random(), 1 + 0.8 * Math.random(), j ? F.e : F.y, -30, 1.5, 2);
}
// 일제 포화: 쏘기 VOL_AIM 초 전부터 본체와 포탑에서 표적까지 옅은 조준선이 뻗어 모이고, 표적에는 조준 표시가 돌며 오므라든다
const VOL_AIM = 0.45;
function drawVolAim(w, k, st, ps) {
  const t = C.volTarget(st); if (!t) return;
  const u = Math.min(1, 1 - (C.BL.volCh - w.vs.t) / VOL_AIM), e = VX.ease(u, 2), L = VX.light, col = L ? VX.mix(st.color, -0.3) : st.color, hot = VX.hot(st.color), H = C.H;
  const src = [[(k + 0.5) * C.LW, H - 14]];
  for (let q = 0; q < (st.turTwin ? 2 : 1); q++) { const tp = C.turretPos(k, q); src.push([tp[0], tp[1] - 8]); }
  for (const P of ps || []) src.push([P[0], P[1] - 8]);
  ctx.lineCap = 'round';
  for (const s0 of src) {
    const ex = s0[0] + (t.x - s0[0]) * e, ey = s0[1] + (t.y - s0[1]) * e;
    ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(ex, ey); ctx.lineWidth = 0.8 + 0.7 * u; ctx.strokeStyle = rgba(col, 0.12 + 0.4 * u); ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + 0.6 * u, 0, TAU); ctx.fillStyle = rgba(hot, 0.4 + 0.5 * u); ctx.fill();
  }
  const rr = t.r * (2.5 - 1.2 * e) + 6, rot = (1 - e) * 1.3 + w.vt;
  ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(col, 0.25 + 0.65 * u);
  for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2; ctx.beginPath(); ctx.arc(t.x, t.y, rr, a - 0.42, a + 0.42); ctx.stroke(); }
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) { const a = rot + Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); ctx.moveTo(t.x + c * (rr + 5), t.y + s * (rr + 5)); ctx.lineTo(t.x + c * (rr - 3), t.y + s * (rr - 3)); }
  ctx.stroke();
  if (u > 0.75) { VX.add(); VX.glow(t.x, t.y, t.r * 0.9 + 6, st.color, (u - 0.75) * 2.4 * (L ? 0.7 : 0.6)); VX.norm(); }
  ctx.lineCap = 'butt';
}
// 일제 포화의 탄: 굵은 빛 창과 긴 빛 꼬리, 꼬리에서 불티가 떨어진다
function drawVolShot(b) {
  const L = VX.light, c = b.c, sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, tl = Math.min(1, (b.d0 - b.left) / 90);
  if (VX.rate(28)) VX.spark(b.x - ux * 10, b.y - uy * 10, -ux * 50 + (Math.random() - 0.5) * 70, -uy * 50 + (Math.random() - 0.5) * 70, 0.22 + 0.2 * Math.random(), 1 + Math.random(), VX.hot(c), 0, 3, 2);
  VX.add();
  ctx.beginPath(); lanceTo(b.x, b.y, ux, uy, 6, 5.5, 120 * tl + 8); ctx.fillStyle = rgba(c, L ? 0.42 : 0.32); ctx.fill();
  VX.glow(b.x, b.y, 17, c, L ? 0.7 : 0.75);
  VX.norm();
  ctx.beginPath(); lanceTo(b.x, b.y, ux, uy, 9, 2.7, 50 * tl + 4); ctx.fillStyle = L ? VX.mix(c, -0.35) : '#ffffff'; ctx.fill();
}
// 일반 폭발: 가운데가 번쩍하고, 가장자리만 밝은 충격파가 빠르게 퍼지다 느려지며 옅어진다. 지뢰(f.mine)는 파편과 불티가 더 튄다
function drawBoom(f, p) {
  const q = 1 - p, u = VX.ui(f), R = f.r, col = seenCol(f.c), e = VX.ease(q, 3), hot = VX.hot(col);
  if (u.n) {
    if (f.mine) {
      const F = fireCol(), n = f.mine === 1 ? 9 : 5;
      for (let i = 0; i < n; i++) {             // 파편: 빠르게 뻗는 빛줄기
        const a = (i + Math.random()) / n * TAU, s = R * (3.2 + 2.6 * Math.random());
        VX.spark(f.x + Math.cos(a) * 4, f.y + Math.sin(a) * 4, Math.cos(a) * s, Math.sin(a) * s, 0.16 + 0.14 * Math.random(), 1.7, hot, 0, 5, 1);
      }
      for (let i = 0; i < n; i++) {             // 불티: 튀어 올랐다가 떨어진다
        const a = Math.random() * TAU, s = R * (0.8 + 1.8 * Math.random());
        VX.spark(f.x, f.y, Math.cos(a) * s, Math.sin(a) * s - 60, 0.4 + 0.45 * Math.random(), 1.1 + 1.2 * Math.random(), i % 2 ? F.e : F.y, 220, 2.6, 2);
      }
    } else if (R >= 34) {
      const v0 = R * 0.9 * 3 / Math.max(0.15, f.d);
      for (let i = 0; i < 4; i++) {
        const a = (i + Math.random()) / 4 * TAU, k = 0.8 + 0.3 * Math.random();
        VX.spark(f.x + Math.cos(a) * R * 0.15, f.y + Math.sin(a) * R * 0.15, Math.cos(a) * v0, Math.sin(a) * v0, f.d * (0.9 + 0.8 * Math.random()), 1 + Math.random(), hot, 0, 3 / (f.d * k), 2);
      }
    }
  }
  VX.add();
  VX.glow(f.x, f.y, R * (0.5 + 0.45 * e), col, (VX.light ? 0.75 : 0.6) * p);
  if (!f.lt) hotSpot(f.x, f.y, R * (0.26 + 0.2 * e), col, p * p);   // lt: 작은 폭발 (박격포 융단 폭격, 분리 탄두)
  const fd = VX.fade(q), rr = R * (0.3 + 0.7 * e);
  VX.wave(f.x, f.y, rr / 0.95, col, 0.8 * fd, f.lt ? (q < 0.5 ? 0.5 : 1) : 0.35 + 0.65 * q);   // 작은 폭발은 얇기를 두 단계로 (빛 번짐 한 장)
  VX.norm();
  if (f.mine) {                               // 늦게 따라오는 옅은 물결
    const u2 = (q - 0.3) / 0.7;
    if (u2 > 0) { VX.add(); VX.wave(f.x, f.y, R * (0.2 + 0.62 * VX.ease(u2, 2)), col, 0.45 * VX.fade(u2), 1); VX.norm(); }
  }
}
/* ---------- 박격포: 포탄, 미사일, 떨어지는 폭탄, 연기, 핵탄두, 공습 예고선 ---------- */
// 연기 알갱이: 미사일 꼬리와 버섯구름. 화면 전용 (게임 시간 기준). 그릴 때는 투명도 네 단계로 묶어 경로 네 번만 채운다
const PUFF = [], PUFF_MAX = 130, PUFF_FREE = [];
let puffT = -1;
function puff(x, y, r, vx, vy, life, grow) {
  if (PUFF.length >= PUFF_MAX || RM.matches) return;
  const o = PUFF_FREE.pop() || {};
  o.x = x; o.y = y; o.r = r; o.vx = vx; o.vy = vy; o.t = o.d = life; o.g = grow;
  PUFF.push(o);
}
function stepPuffs() {
  const t = C.S.t;
  if (t < puffT) PUFF.length = 0;            // 새 게임
  const dt = puffT < 0 ? 0 : Math.min(0.1, Math.max(0, t - puffT)); puffT = t;
  if (!dt) return;
  for (let i = PUFF.length - 1; i >= 0; i--) {
    const o = PUFF[i]; o.t -= dt;
    if (o.t <= 0) { PUFF_FREE.push(o); PUFF[i] = PUFF[PUFF.length - 1]; PUFF.pop(); continue; }
    const k = Math.max(0, 1 - 2.2 * dt); o.vx *= k; o.vy *= k; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.g * dt;
  }
}
function drawPuffs() {
  if (!PUFF.length) return;
  const sm = VX.light ? '96,88,80' : '150,156,170', base = VX.light ? 0.05 : 0.045;
  for (let b = 0; b < 4; b++) {                // 오래될수록 옅다 (투명도 네 단계). 겉테(1.45배, 옅게)를 먼저 깔고 속을 겹쳐 가장자리가 흐리다
    for (const halo of [1, 0]) {
      ctx.beginPath(); let any = false;
      for (const o of PUFF) {
        const p = o.t / o.d, bb = p > 0.75 ? 3 : p > 0.5 ? 2 : p > 0.25 ? 1 : 0; if (bb !== b) continue;
        const r = halo ? o.r * 1.45 : o.r; ctx.moveTo(o.x + r, o.y); ctx.arc(o.x, o.y, r, 0, TAU); any = true;
      }
      if (any) { ctx.fillStyle = `rgba(${sm},${(base * (b + 1) * (halo ? 0.45 : 1)).toFixed(3)})`; ctx.fill(); }
    }
  }
}
const SHP = [0, 0], SHQ = [0, 0];
function drawShells() {
  const S = C.S, L = VX.light;
  stepPuffs(); drawPuffs();
  for (const s of S.shells) {
    if (s.wt > 0 || s.dead || s.ws) continue;   // 아직 떨어지기 전인 폭탄, 왕수 (연출은 fx 'ws')
    if (s.dg > 0) { drawEmbed(s); continue; }   // 지연 신관: 박힌 포탄 (T33i)
    if (s.ms) { drawMissile(s); continue; }
    if (s.drop) { drawDrop(s); continue; }
    const x = s.x0 + (s.tx - s.x0) * s.p, gy = s.y0 + (s.ty - s.y0) * s.p, hgt = Math.sin(s.p * Math.PI);
    const y = gy - hgt * (s.acid ? 60 : 70), big = s.nuke ? 1 : 0;
    ctx.beginPath(); ctx.ellipse(x, gy, (big ? 15 : 9) - 3 * hgt, ((big ? 15 : 9) - 3 * hgt) * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(30,30,40,${0.16 + 0.12 * (1 - hgt)})`; ctx.fill();   // 땅 위를 따라가는 그림자
    if (s.acid) {                           // 산성 덩어리와 떨어질 자리
      const pr = 75 * (1 + s.st.aRange + s.st.areaPct);
      ctx.beginPath(); ctx.arc(s.tx, s.ty, pr * (0.5 + 0.5 * s.p), 0, Math.PI * 2); ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(s.st.color, 0.55); ctx.stroke(); ctx.setLineDash([]);
      const sk = s.st.evo ? 1.2 : 1;
      ctx.beginPath(); ctx.arc(x, y, 7 * sk, 0, Math.PI * 2); ctx.fillStyle = s.st.color; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(s.st.color, s.st.evo ? 0.8 : 0.5); ctx.beginPath(); ctx.arc(x, y, 10.5 * sk, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x - 2.2, y - 2.4, 2, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    const col = seenCol(s.st.color);
    if (big) { drawNukeShell(s, x, y, col); continue; }
    const sz = (s.cb ? 6 : 7) * (s.st.evo ? 1.2 : 1);
    ctx.beginPath(); ctx.arc(s.tx, s.ty, s.cb ? 8 : 10, 0, Math.PI * 2); ctx.strokeStyle = rgba(col, s.cb ? 0.35 : 0.5); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
    if (s.st.evo) { ctx.lineWidth = 2; ctx.strokeStyle = L ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.8)'; ctx.stroke(); }
  }
}
// 박격포 땅울림·낙진·지연 신관 (T33i-그림). 흙은 테마 바탕에 맞춘 짙은 색, 빛은 무기 색
const dirtC = (a) => VX.light ? `rgba(40,38,46,${a.toFixed(3)})` : `rgba(0,0,0,${a.toFixed(3)})`;   // 흙은 테마 바탕에 맞춘 짙은 색
const pebC = () => VX.light ? '#6d6862' : '#8f8a84';
// 땅의 금 (균열탄·대지진 공용): 가지마다 꼭짓점 [x, y, k, 반폭, 법선 x, 법선 y, 잔금]. k 는 드러나는 차례 (가지 안에서 늘어남)
//   pts: [x, y, k, x, y, k, ...]. 반폭은 가지 끝으로 갈수록 가늘고 군데군데 좁아진다. 잔금(가끔): [방향, 길이]
function fisGeo(pts, w0, sd) {
  const n = pts.length / 3, v = [];
  for (let i = 0; i < n; i++) {
    const s = n > 1 ? i / (n - 1) : 1;
    v.push([pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], i === n - 1 ? 0 : w0 * Math.pow(1 - s, 0.7) * (0.45 + 0.85 * hash(sd + i * 5.1)) + 0.45, 0, 0,
      i && i < n - 1 && hash(sd + i * 8.3) > 0.7 ? [hash(sd + i * 2.9) > 0.5 ? 1 : -1, 3 + 4 * hash(sd + i * 6.7)] : null]);
  }
  for (let i = 0; i < n; i++) {
    const a = v[Math.max(0, i - 1)], b = v[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    v[i][4] = -dy / l; v[i][5] = dx / l;
  }
  for (let i = 1; i < n - 1; i++) { const j = (i % 2 ? 1 : -1) * (1.2 + 2.2 * hash(sd + i * 3.9)); v[i][0] += v[i][4] * j; v[i][1] += v[i][5] * j; }   // 들쭉날쭉 (화면만)
  return v;
}
// R 까지 드러난 부분: [마지막 꼭짓점 번호, 끝 x, 끝 y] (하나도 안 드러나면 null)
function fisCut(v, R) {
  if (v[0][2] >= R) return null;
  let m = 0; while (m < v.length - 1 && v[m + 1][2] <= R) m++;
  if (m === v.length - 1) return [m, v[m][0], v[m][1], 1];
  const a = v[m], b = v[m + 1], f = (R - a[2]) / ((b[2] - a[2]) || 1);
  return [m, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0];
}
// 드러난 금들을 한꺼번에: 짙은 틈, 한쪽의 밝은 턱, 잔금, 달아오른 속줄 (열기 heat). L: [[v, cut], ...]. open: 벌어짐, al: 투명도
function fisDraw(L, open, al, col, heat, halo) {
  const Lt = VX.light;
  ctx.beginPath();
  for (const [v, c] of L) {
    const m = c[0];
    ctx.moveTo(v[0][0] - v[0][4] * v[0][3] * open, v[0][1] - v[0][5] * v[0][3] * open);
    for (let i = 1; i <= m; i++) ctx.lineTo(v[i][0] - v[i][4] * v[i][3] * open, v[i][1] - v[i][5] * v[i][3] * open);
    ctx.lineTo(c[1], c[2]);
    for (let i = m; i >= 0; i--) ctx.lineTo(v[i][0] + v[i][4] * v[i][3] * open, v[i][1] + v[i][5] * v[i][3] * open);
    ctx.closePath();
  }
  ctx.fillStyle = dirtC(0.7 * al); ctx.fill();
  ctx.lineJoin = 'round'; ctx.beginPath();     // 한쪽 가장자리의 밝은 턱 (흙이 들린 면)
  for (const [v, c] of L) {
    ctx.moveTo(v[0][0] + v[0][4] * (v[0][3] * open + 0.9), v[0][1] + v[0][5] * (v[0][3] * open + 0.9));
    for (let i = 1; i <= c[0]; i++) ctx.lineTo(v[i][0] + v[i][4] * (v[i][3] * open + 0.9), v[i][1] + v[i][5] * (v[i][3] * open + 0.9));
    ctx.lineTo(c[1], c[2]);
  }
  ctx.lineWidth = 0.9; ctx.strokeStyle = Lt ? `rgba(255,255,255,${(0.9 * al).toFixed(3)})` : rgba(col, 0.3 * al); ctx.stroke();
  ctx.beginPath();                              // 잔금
  for (const [v, c] of L) for (let i = 1; i <= c[0]; i++) {
    const t = v[i][6]; if (!t) continue;
    const a = v[i], l = t[1] * open, ox = a[4] * t[0], oy = a[5] * t[0];
    ctx.moveTo(a[0] + ox * a[3] * open, a[1] + oy * a[3] * open); ctx.lineTo(a[0] + ox * l * 1.6 + a[5] * l * 0.5, a[1] + oy * l * 1.6 - a[4] * l * 0.5);
  }
  ctx.lineWidth = 0.8; ctx.strokeStyle = dirtC(0.45 * al); ctx.stroke();
  ctx.beginPath();                              // 속줄
  for (const [v, c] of L) { ctx.moveTo(v[0][0], v[0][1]); for (let i = 1; i <= c[0]; i++) ctx.lineTo(v[i][0], v[i][1]); ctx.lineTo(c[1], c[2]); }
  if (halo > 0.01) { VX.add(); ctx.lineWidth = 11; ctx.strokeStyle = rgba(col, Math.min(1, halo) * al); ctx.stroke(); VX.norm(); }   // 둘레의 옅은 열기
  ctx.lineWidth = 1.5 * Math.max(0.4, open); ctx.strokeStyle = rgba(Lt ? VX.mix(col, -0.08) : col, Math.min(1, heat) * al); ctx.stroke();
}
// 균열탄의 금 (core crackShape 의 가지들). 한 번 만들어 둔다
function crackGeo(p) {
  const u = VX.ui(p); if (u.g) return u.g;
  const sd = (p.sd || 0) * 97, w0 = p.big ? 3.8 : 2.9, B = [];
  p.br.forEach((o, j) => {
    const pts = []; for (let k = 1; k < o.length; k += 3) pts.push(o[k], o[k + 1], o[k + 2]);
    B.push(fisGeo(pts, w0 * o[0], sd + j * 13));
  });
  return (u.g = { B, sd });
}
// 흙 알갱이: 자리(x, y)에서 튀어 올랐다 떨어진다. e 0~1 (지난 시간 / 머무는 시간)
function clodAt(x, y, dx, hgt, e, r) {
  if (e <= 0 || e >= 1) return;
  const cx = x + dx * e, cy = y - hgt * 4 * e * (1 - e) + dx * 0.15 * e, rr = r * (1 - 0.4 * e);
  ctx.moveTo(cx + rr, cy); ctx.arc(cx, cy, rr, 0, TAU);
}
function drawCrack(p) {
  const col = seenCol(p.c), G = crackGeo(p), MT = C.MT, sd = G.sd;
  const grow = p.d < p.D, wait = !grow && !p.er && p.aw > 0, as = p.er > 0 && p.erT, q = p.er > 0 ? 1 - p.er / (p.erT || 0.5) : 0;
  let al = 1, open = 1;
  if (as) { al = 1 - VX.ease(Math.max(0, (q - 0.55) / 0.45), 2); open = (1 + 0.7 * Math.sin(Math.min(1, q / 0.5) * Math.PI)) * (q > 0.55 ? 1 - VX.ease((q - 0.55) / 0.45, 2) : 1); }
  else if (p.er > 0) { al = 1 - q; open = 1 - 0.8 * VX.ease(q, 2); }
  const wk = wait ? 1 - p.aw / MT.asT : 0, R = grow ? p.d : p.D + 1, L = [];
  for (const v of G.B) { const c = fisCut(v, R); if (c) L.push([v, c]); }
  if (!L.length) return;
  const heat = grow ? 0.95 : wait ? 0.5 + 0.5 * wk : as ? 1.1 * (1 - q) : 0.55 * (1 - q);
  fisDraw(L, open, al, col, heat, (VX.light ? 0.05 : 0.05) + 0.08 * wk + (as ? 0.22 * VX.fade(q) : 0));
  VX.add();
  for (const [v, c] of L) {
    if (grow && !c[3]) { VX.heat(c[1], c[2], p.big ? 10 : 7.5, col, 0.9); }   // 뻗는 끝마다 뜨거운 점
    else if (wait) {                            // 여진을 기다림: 빛 덩이가 금을 타고 오가며 점점 밝아진다
      const s = ((VX.t * 2.4 + hash(sd + v.length) * 0.7) % 1 + 1) % 1, i = Math.min(v.length - 2, Math.floor(s * (v.length - 1))), f = s * (v.length - 1) - i;
      if (i >= 0 && v.length > 1) VX.glow(v[i][0] + (v[i + 1][0] - v[i][0]) * f, v[i][1] + (v[i + 1][1] - v[i][1]) * f, 8 + 6 * wk, col, (0.25 + 0.5 * wk) * Math.sin(s * Math.PI));
    }
  }
  if (as && q < 0.25) VX.heat(p.x, p.y0, (p.big ? 20 : 15) * (1 + q * 2), col, 0.8 * (1 - q / 0.25));   // 여진: 터진 자리가 다시 달아오른다
  VX.norm();
  ctx.beginPath();
  if (grow) for (const [v, c] of L) for (let i = 1; i <= c[0]; i++) {   // 뻗는 끝에서 튀는 흙 (꼭짓점을 지난 뒤 흐른 시간 = 거리 / 빠르기)
    const e = (p.d - v[i][2]) / MT.ckV / 0.32; if (e >= 1) continue;
    for (let j = 0; j < 2; j++) { const s = j ? 1 : -1; clodAt(v[i][0], v[i][1], s * (5 + 8 * hash(sd + i * 3 + j + v.length)), 6 + 8 * hash(sd + i * 7 + j), e, 1 + 0.8 * hash(sd + i + j * 4)); }
  }
  if (wait && wk > 0.15) for (const [v] of L) for (let i = 1; i < v.length - 1; i += 2) {   // 기다리는 동안 틈가의 흙이 들썩인다
    const s = hash(sd + i * 4.4 + v.length) > 0.5 ? 1 : -1, hop = Math.abs(Math.sin(VX.t * 26 + i * 1.7)) * 2.4 * wk;
    const x = v[i][0] + v[i][4] * s * (v[i][3] + 2.5), y = v[i][1] + v[i][5] * s * (v[i][3] + 2.5) - hop, r = 1 + 0.6 * hash(sd + i);
    ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
  }
  ctx.fillStyle = pebC(); ctx.globalAlpha = al; ctx.fill(); ctx.globalAlpha = 1;
  if (as) drawAftershock(p, G, q, col);
}
// 여진 (T33i-그림 3차): 터진 자리부터 금을 따라 차례로 빛 줄기가 위로 뿜어 올랐다가 끊겨 흩어지고, 모난 돌 조각이 돌며 튀어 오른다
function drawAftershock(p, G, q, col) {
  const sd = G.sd, u = VX.ui(p), big = p.big ? 1.3 : 1, D = p.D || 1, L = VX.light;
  if (!u.ad) {                                  // 솟는 자리마다 흙먼지 한 번
    u.ad = 1;
    for (const v of G.B) for (let i = 0; i < v.length; i += 3) puff(v[i][0], v[i][1] - 3, 3 + 2 * hash(sd + i), (hash(sd + i * 2) - 0.5) * 30, -14, 0.6, 12);
  }
  const jc = L ? VX.mix(col, -0.08) : col, core = L ? VX.mix(col, 0.55) : '#ffffff';
  VX.add();
  G.B.forEach((v, j) => {
    for (let i = 0; i < v.length - 1; i++) {
      if (hash(sd + i * 2.3 + j * 7) < 0.45 && (i || j)) continue;   // 몇 자리는 건너뛰어 고르지 않게
      const k = (q - 0.22 * v[i][2] / D) / 0.62; if (k <= 0 || k >= 1) continue;
      const f = hash(sd + i * 9.1 + j * 3), H = (24 + 22 * f) * big * (1 - 0.3 * v[i][2] / D);
      const x = (v[i][0] + v[i + 1][0]) / 2 + (hash(sd + i * 5.7 + j) - 0.5) * 3, y = (v[i][1] + v[i + 1][1]) / 2;
      const top = y - H * VX.ease(Math.min(1, k / 0.3), 2) - H * 0.5 * Math.max(0, k - 0.3), bot = y + 2 - H * 0.9 * VX.ease(Math.max(0, (k - 0.25) / 0.75), 2);   // 솟았다가 밑동부터 끊겨 위로 흩어진다
      const a = (k < 0.12 ? k / 0.12 : 1) * (1 - VX.ease(Math.max(0, (k - 0.35) / 0.65), 2)), hw = (3.4 + 2.4 * hash(sd + i * 3.3 + j)) * big * (1 - 0.35 * k);
      VX.pillar(x, top, bot, hw * 2.2, jc, (L ? 0.75 : 0.65) * a);
      VX.pillar(x, top + (bot - top) * 0.15, bot, hw * 0.7, core, 0.9 * a * (1 - k));
      if (k < 0.3) VX.heat(x, y, 7 * big, col, 0.8 * (1 - k / 0.3), 3.5 * big);   // 뿜는 자리
      if (k < 0.35) for (let n = VX.rate(9); n > 0; n--) VX.spark(x + (Math.random() - 0.5) * hw, y - 2, (Math.random() - 0.5) * 20, -(70 + 70 * Math.random()) * big, 0.25 + 0.2 * Math.random(), 1 + 0.6 * Math.random(), L ? VX.mix(col, -0.2) : VX.hot(col), 120, 3, 1);   // 함께 튀는 불티
    }
  });
  VX.norm();
  ctx.lineJoin = 'round';                       // 모난 돌 조각: 돌면서 튀어 올랐다 떨어진다 (밝은 윗면 + 짙은 테)
  const pc = L ? '#a39d95' : '#8f8a84', edge = L ? '#5d5750' : '#4f4a46';
  G.B.forEach((v, j) => {
    for (let i = 0; i < v.length; i += 2) {
      const e = (q - 0.22 * v[i][2] / D) / 0.55; if (e <= 0 || e >= 1) continue;
      for (let m = 0; m < 2; m++) {
        const h1 = hash(sd + i * 2.1 + j * 7 + m * 3.7), dx = (m ? 1 : -1) * (5 + 12 * h1) * big, hgt = (14 + 16 * hash(sd + i * 5 + j + m)) * big, r = (1.6 + 1.5 * hash(sd + i * 3 + j + m * 5)) * big;
        const x = v[i][0] + dx * e, y = v[i][1] - hgt * 4 * e * (1 - e) + 2 * e, rot = (m ? 1 : -1) * e * (6 + 6 * h1) + h1 * 6, al = e > 0.8 ? (1 - e) / 0.2 : 1;
        ctx.beginPath();
        for (let n = 0; n < 4; n++) { const an = rot + n * TAU / 4 + (hash(sd + i + n * 1.9 + m) - 0.5) * 0.9, rr = r * (0.7 + 0.5 * hash(sd + i * 1.3 + n + m * 2)); if (n) ctx.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); else ctx.moveTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); }
        ctx.closePath(); ctx.globalAlpha = al; ctx.fillStyle = pc; ctx.fill(); ctx.lineWidth = 0.8; ctx.strokeStyle = edge; ctx.stroke();
      }
    }
  });
  ctx.globalAlpha = 1;
}
// 낙진 (T33i-그림 3차): 핵이 터진 자리에서 피어올라 위로 흘러가는 뭉게구름. 뒤 덩어리와 앞 덩어리가 따로 일렁여 부피가 보이고,
// 속에서 무기 색의 탁한 빛이 천천히 맥박친다. 지나온 자리에 작은 구름 자락이 뒤처져 흩어지고, 아래로 재와 불티가 떨어진다
function drawFallout(p) {
  const L = VX.light, t = VX.t, sd = (p.sd || 0) * 53, col = seenCol(p.c), age = p.T - p.t, v = Math.floor((p.sd || 0) * 30) % 3;
  const gin = VX.ease(Math.min(1, age / 1.1), 3), gout = Math.min(1, p.t / 1.3), a = Math.min(1, age / 0.35) * gout;
  const R = p.r * (0.5 + 0.5 * gin) * (0.9 + 0.1 * gout), cx = p.x + Math.sin(t * 0.5 + sd) * 4, cy = p.y;
  const dw = R * 2.3, dh = dw * FALL_H / FALL_W;
  for (let j = 1; j <= 2; j++) {                // 지나온 자리의 자락 (위로 흘러가므로 아래쪽)
    const k = 0.78 - 0.14 * j, w = dw * k, h = dh * k * 0.5, ox = (hash(sd + j) - 0.5) * R * 0.6 + Math.sin(t * 0.6 + j * 2) * 8;
    ctx.globalAlpha = (L ? 0.24 : 0.22) * (1 - 0.35 * j) * a * Math.min(1, age / (0.7 + j * 0.5));
    ctx.drawImage(falloutSpr((v + j) % 3, L), cx + ox - w / 2, cy + R * (0.35 + 0.38 * j) - h / 2, w, h);
  }
  ctx.globalAlpha = 1;
  VX.add(); VX.glow(cx, cy + R * 0.15, R * 1.2, col, (L ? 0.16 : 0.16) * a, R * 0.85); VX.norm();   // 구름 밑에 번진 탁한 빛
  const bx = Math.sin(t * 0.37 + sd) * R * 0.12, by = Math.cos(t * 0.29 + sd) * R * 0.05 - R * 0.1, bs = 1 + 0.04 * Math.sin(t * 0.8 + sd);
  ctx.globalAlpha = (L ? 0.62 : 0.66) * a;      // 뒤 덩어리: 다른 모양, 크고 천천히 일렁인다
  ctx.drawImage(falloutSpr((v + 1) % 3, L), cx + bx - dw * bs / 2, cy + by - dh * bs / 2, dw * bs, dh * bs);
  const fs = 0.84 * (1 + 0.03 * Math.sin(t * 1.1 + sd * 2)), fw = dw * fs, fh = dh * fs, fx0 = cx - fw / 2 - bx * 0.4, fy0 = cy - fh / 2 + R * 0.08;
  ctx.globalAlpha = (L ? 0.88 : 0.9) * a; ctx.drawImage(falloutSpr(v, L), fx0, fy0, fw, fh);   // 앞 덩어리: 숨 쉬듯 부푼다
  VX.add(); ctx.globalAlpha = (L ? 0.17 : 0.22) * (0.7 + 0.3 * Math.sin(t * 2.1 + sd)) * a; ctx.drawImage(falloutSpr(v, L, col), fx0, fy0, fw, fh); VX.norm();   // 속에서 비치는 빛
  ctx.globalAlpha = 1;
  const ac = L ? VX.mix(col, -0.55) : VX.mix(col, 0.25);   // 떨어지는 재 (짧은 낟알) 와 불티 (무기 색, 몇 개만)
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) continue;
    const u = (t * 0.42 + hash(sd + i * 5.3)) % 1, x = cx + (hash(sd + i * 7.1) - 0.5) * R * 1.3 + Math.sin(t * 2.2 + i * 1.9) * 3 * u;
    const y = cy + R * 0.3 + u * R * 1.05, r = (1 + 0.6 * hash(sd + i * 3.1)) * (1 - u * 0.55);
    ctx.moveTo(x + r * 0.7, y); ctx.ellipse(x, y, r * 0.7, r * 1.25, 0, 0, TAU);
  }
  ctx.fillStyle = rgba(ac, 0.6 * a); ctx.fill();
  VX.add();
  for (let i = 0; i < 16; i += 4) {
    const u = (t * 0.42 + hash(sd + i * 5.3)) % 1, x = cx + (hash(sd + i * 7.1) - 0.5) * R * 1.3 + Math.sin(t * 2.2 + i * 1.9) * 3 * u, y = cy + R * 0.3 + u * R * 1.05;
    VX.glow(x, y, 4.5, col, 0.8 * a * (1 - u));
  }
  VX.norm();
}
// 지연 신관: 꼬리 날개만 땅 위로 나온 채 비스듬히 박힌 포탄. 둘레 땅이 갈라지며 달아오르고 불빛이 점점 빨리 깜빡이다 마지막에 하얗게 달아오른다
function drawEmbed(s) {
  const col = seenCol(s.st.color), L = VX.light, q = Math.max(0, Math.min(1, 1 - s.dg / C.MT.dlT)), R = s.R || s.st.blast, u = VX.ui(s), sd = u.sd * 61;
  const big = s.nuke ? 1.4 : 1, x = s.tx + (q > 0.8 ? Math.sin(VX.t * 95) * 0.9 * (q - 0.8) * 5 : 0), y = s.ty;
  if (u.n) puff(s.tx, s.ty - 2, 5 * big, 0, -10, 0.6, 14);   // 박힐 때 흙먼지
  VX.add();
  VX.glow(s.tx, y, R * (0.3 + 0.62 * q), col, (L ? 0.26 : 0.2) * q * q, R * (0.2 + 0.36 * q));   // 터질 자리가 달아오른다
  VX.norm();
  ctx.beginPath();                              // 둘레로 뻗는 짧은 금 (점점 길게)
  for (let i = 0; i < 5; i++) {
    const a = (i + hash(sd + i) * 0.7) / 5 * TAU, l = (5 + 9 * q) * (0.7 + 0.5 * hash(sd + i * 3)) * big, c = Math.cos(a), sn = Math.sin(a) * 0.5, w = 1.3 * big;
    const mx = s.tx + c * l * 0.55 + (hash(sd + i * 7) - 0.5) * 3, my = y + sn * l * 0.55;
    ctx.moveTo(s.tx + c * 6 * big - sn * w, y + sn * 6 * big + c * w * 0.5); ctx.lineTo(mx, my); ctx.lineTo(s.tx + c * l, y + sn * l); ctx.lineTo(mx, my + w * 0.6); ctx.lineTo(s.tx + c * 6 * big + sn * w, y + sn * 6 * big - c * w * 0.5);
  }
  ctx.fillStyle = dirtC(0.6); ctx.fill();
  ctx.beginPath(); ctx.ellipse(s.tx, y + 1, 7.5 * big, 3.2 * big, 0, 0, TAU); ctx.fillStyle = dirtC(L ? 0.4 : 0.55); ctx.fill();   // 파인 자리
  // 포탄: 게임의 둥근 포탄이 비스듬히 반쯤 묻힘. 가운데 띠, 위에 신관 머리
  const tl = (hash(sd) - 0.5) * 0.7, r = 6.2 * big, ux = Math.sin(tl), uy = -Math.cos(tl), nx = -uy, ny = ux;
  const body = VX.lerp(col, '#ffffff', q > 0.6 ? (q - 0.6) / 0.4 * 0.85 : 0), edge = L ? VX.mix(col, -0.5) : VX.mix(col, 0.55), cy = y - r * 0.25;
  const fx0 = x + ux * r * 0.9, fy0 = cy + uy * r * 0.9;   // 신관 머리 (작은 마개)
  ctx.beginPath(); ctx.moveTo(fx0 - nx * 2.2 * big, fy0 - ny * 2.2 * big); ctx.lineTo(fx0 - nx * 1.8 * big + ux * 3 * big, fy0 - ny * 1.8 * big + uy * 3 * big);
  ctx.lineTo(fx0 + nx * 1.8 * big + ux * 3 * big, fy0 + ny * 1.8 * big + uy * 3 * big); ctx.lineTo(fx0 + nx * 2.2 * big, fy0 + ny * 2.2 * big); ctx.closePath();
  ctx.fillStyle = L ? VX.mix(col, 0.5) : VX.mix(col, -0.4); ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 1.1; ctx.strokeStyle = edge; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, cy, r, Math.PI + tl * 0.3 - 0.35, TAU + tl * 0.3 + 0.35); ctx.ellipse(x, y, r * 0.98, r * 0.4, 0, 0.1, Math.PI - 0.1); ctx.closePath();
  ctx.fillStyle = body; ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = edge; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, cy, r * 0.62, Math.PI + 0.5 + tl, Math.PI + 1.3 + tl); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke();   // 반짝이는 면
  ctx.beginPath(); ctx.moveTo(x - nx * r * 0.95 + ux * r * 0.15, cy - ny * r * 0.95 + uy * r * 0.15); ctx.quadraticCurveTo(x + ux * r * 0.45, cy + uy * r * 0.45, x + nx * r * 0.95 + ux * r * 0.15, cy + ny * r * 0.95 + uy * r * 0.15);
  ctx.lineWidth = 1; ctx.strokeStyle = edge; ctx.stroke();   // 가운데 띠
  ctx.beginPath(); ctx.ellipse(s.tx, y + 1.3, 8.5 * big, 2.8 * big, 0, 0.2, Math.PI - 0.2);   // 앞쪽 흙 턱
  ctx.lineWidth = 1.4; ctx.strokeStyle = L ? 'rgba(255,255,255,.85)' : rgba(col, 0.35); ctx.stroke();
  const on = Math.sin(VX.t * (10 + 34 * q * q)) > 0 || q > 0.85, lx = fx0 + ux * 3.2 * big, ly = fy0 + uy * 3.2 * big;
  if (on) {                                     // 깜빡이는 불빛
    VX.add(); VX.glow(lx, ly, 6 + 6 * q, col, 0.55 + 0.4 * q); VX.norm();
    ctx.beginPath(); ctx.arc(lx, ly, 1.4 * big, 0, TAU); ctx.fillStyle = L ? '#ffffff' : '#fff6e0'; ctx.fill();
  }
  ctx.beginPath();                              // 박힐 때 튄 흙
  for (let i = 0; i < 6; i++) { const a = hash(sd + i * 4.1) * TAU; clodAt(s.tx, y, Math.cos(a) * (8 + 8 * hash(sd + i)) * big, (6 + 8 * hash(sd + i * 2.2)) * big, q / 0.45, 1 + 0.6 * hash(sd + i * 6)); }
  ctx.fillStyle = pebC(); ctx.fill();
}
// 대지진: 땅울림이 기지 쪽에서 전장 위로 훑고 올라가며 뒤따라 전장의 땅이 크게 갈라진다 (기지 쪽에서 위로 뻗는 큰 금 서넛과 곁가지).
//   지나간 적의 발밑마다 별 모양 금과 흙먼지. 금은 잠시 달아올라 있다가 식으며 닫힌다 (시간은 게임 초)
const EQ_FT = 0.4;                               // 땅울림이 전장을 다 훑는 시간
function eqGeo(f) {
  const u = VX.ui(f); if (u.g) return u.g;
  const H = C.H, W = C.W, sd = (f.sd || 0) * 71, n = 3 + (hash(sd + 0.5) > 0.45 ? 1 : 0), B = [], SG = 16;
  for (let i = 0; i < n; i++) {
    let x = W * (i + 0.5) / n + (hash(sd + i * 3.1) - 0.5) * W / n * 0.7, y = H + 4, a = -Math.PI / 2 + (hash(sd + i * 1.7) - 0.5) * 0.6, k = 0;
    const len = H * (0.45 + 0.5 * hash(sd + i * 4.9)), pts = [x, y, 0], side = [];
    for (let j = 1, m = Math.round(len / SG); j <= m; j++) {
      const lo = W * i / n + 8, hi = W * (i + 1) / n - 8;   // 자기 띠 (이웃 금과 엇갈리지 않게): 가장자리에 가까우면 안쪽으로 꺾는다
      a += (hash(sd + i * 11 + j * 1.3) - 0.5) * 0.75 + (x < lo + 20 ? 0.25 : x > hi - 20 ? -0.25 : 0); a = Math.max(-Math.PI / 2 - 0.75, Math.min(-Math.PI / 2 + 0.75, a));
      x = Math.max(lo, Math.min(hi, x + Math.cos(a) * SG)); y += Math.sin(a) * SG; if (y < 2) break;
      k = Math.max(k + SG * 0.3, H + 4 - y); pts.push(x, y, k);
      if (j > 2 && hash(sd + i * 7 + j * 2.9) > 0.72) side.push([x, y, k, a + (hash(sd + i + j) > 0.5 ? 1 : -1) * (0.7 + 0.6 * hash(sd + i * 5 + j)), 30 + 60 * hash(sd + i * 9 + j)]);
    }
    B.push(fisGeo(pts, 5.2, sd + i * 17));
    side.forEach((o, s) => {                     // 곁가지
      let [x2, y2, k2, a2] = o; const p2 = [x2, y2, k2];
      for (let j = 1, m = Math.round(o[4] / 13); j <= m; j++) {
        a2 += (hash(sd + i * 13 + s * 5 + j) - 0.5) * 0.8; x2 += Math.cos(a2) * 13; y2 += Math.sin(a2) * 13; if (x2 < 2 || x2 > W - 2 || y2 < 2 || y2 > H) break;
        if (x2 < W * i / n + 4 || x2 > W * (i + 1) / n - 4) break;
        k2 = Math.max(k2 + 6, H + 4 - y2); p2.push(x2, y2, k2);
      }
      if (p2.length > 6) B.push(fisGeo(p2, 2.6, sd + i * 23 + s * 7));
    });
  }
  return (u.g = { B, sd, pv: B.map(() => 0) });
}
function drawEqk(f) {
  const T = f.d - f.t, L = VX.light, sd = (f.sd || 0) * 71, col = seenCol(f.c), H = C.H, W = C.W, u = VX.ui(f);
  const fy = H + 20 - (H + 60) * VX.ease(T / EQ_FT, 1.6), Rv = H + 4 - fy, end = f.d - T;
  const al = end < 0.6 ? VX.ease(end / 0.6, 2) : 1, open = (end < 0.6 ? 0.25 + 0.75 * VX.ease(end / 0.6, 2) : 1) * (1 + 0.35 * Math.max(0, 1 - Math.abs(T - EQ_FT) / 0.3));
  if (T < EQ_FT + 0.1) {                        // 훑고 올라가는 땅울림 (물결진 띠)
    const k = Math.max(0, 1 - T / (EQ_FT + 0.1));
    ctx.beginPath();
    for (let x = 0; x <= W; x += 15) { const y = fy + Math.sin(x * 0.05 + sd + T * 30) * 4 + (hash(sd + x) - 0.5) * 3; if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    VX.add();
    ctx.lineJoin = 'round'; ctx.lineWidth = 18; ctx.strokeStyle = rgba(col, (L ? 0.14 : 0.12) * k); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : col, 0.5 * k); ctx.stroke();
    VX.norm();
  }
  // 전장을 가르는 큰 금
  const G = eqGeo(f), LS = [];
  G.B.forEach((v, j) => {
    const c = fisCut(v, Rv); if (!c) return; LS.push([v, c]);
    for (let i = G.pv[j]; i <= c[0]; i++) if (i % 3 === 1) puff(v[i][0], v[i][1] - 2, 3.5 + 2 * hash(sd + i + j), (hash(sd + i * 2 + j) - 0.5) * 24, -10, 0.7, 12);   // 갈라지는 자리의 흙먼지
    G.pv[j] = Math.max(G.pv[j], c[0] + 1);
  });
  if (LS.length) {
    const heat = T < EQ_FT ? 1 : Math.max(0.35, 1 - (T - EQ_FT) / 0.7);
    fisDraw(LS, open, al, col, heat, (L ? 0.07 : 0.07) * heat);
    VX.add(); for (const [, c] of LS) if (!c[3]) VX.heat(c[1], c[2], 8, col, 0.85); VX.norm();   // 뻗는 끝
  }
  ctx.beginPath();                              // 발밑의 금: 땅울림이 지나간 뒤 자란다 (갈래마다 꺾이고 가늘어짐)
  const seam = [], pass = u.ps || (u.ps = []);
  f.pts.forEach((pt, j) => {
    const tp = EQ_FT * Math.max(0, Math.min(1, (H + 20 - pt[1]) / (H + 60))), e = (T - tp) / 0.15; if (e <= 0) return;
    if (!pass[j]) { pass[j] = 1; puff(pt[0], pt[1] - 2, 4.5, (hash(sd + j) - 0.5) * 26, -12, 0.75, 12); }
    const g = VX.ease(Math.min(1, e), 2) * (0.4 + 0.6 * open), x = pt[0], y = pt[1], nb = 4 + (hash(sd + j * 1.7) > 0.5 ? 1 : 0);
    ctx.moveTo(x + 4 * g, y); ctx.ellipse(x, y, 4 * g, 1.8 * g, 0, 0, TAU);   // 가운데 움푹 파인 자리
    for (let i = 0; i < nb; i++) {
      const a = (i + 0.6 * hash(sd + j * 7 + i * 2.1)) / nb * TAU, l = (8 + 11 * hash(sd + j * 3 + i)) * g, c = Math.cos(a), s = Math.sin(a) * 0.5, w = 2.2 * g;
      const mx = x + c * l * 0.5 + (hash(sd + j + i * 5) - 0.5) * 4, my = y + s * l * 0.5 + (hash(sd + j * 2 + i) - 0.5) * 3, ex = x + c * l, ey = y + s * l;
      ctx.moveTo(x - s * w * 2, y + c * w); ctx.lineTo(mx - s * w, my + c * w * 0.5); ctx.lineTo(ex, ey); ctx.lineTo(mx + s * w, my - c * w * 0.5); ctx.lineTo(x + s * w * 2, y - c * w);
      seam.push(x, y, mx, my, ex, ey);
    }
  });
  ctx.fillStyle = dirtC(0.6 * al); ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.08) : col, 0.7 * al * Math.max(0.3, 1 - T / 1.2)); ctx.beginPath();
  for (let i = 0; i < seam.length; i += 6) { ctx.moveTo(seam[i], seam[i + 1]); ctx.lineTo(seam[i + 2], seam[i + 3]); ctx.lineTo(seam[i + 4], seam[i + 5]); }
  ctx.stroke();
  ctx.beginPath();                              // 튀어 오르는 흙
  f.pts.forEach((pt, j) => {
    const tp = EQ_FT * Math.max(0, Math.min(1, (H + 20 - pt[1]) / (H + 60))), e = (T - tp) / 0.3;
    for (let i = 0; i < 3; i++) clodAt(pt[0], pt[1], (hash(sd + j * 9 + i) - 0.5) * 26, 8 + 10 * hash(sd + j * 4 + i * 3), e, 1 + 0.7 * hash(sd + j + i * 8));
  });
  ctx.fillStyle = pebC(); ctx.fill();
}
// 핵탄두 포탄: 크고 하얗게 달아오른 탄. 지나간 자리에 옅은 열기와 연기, 떨어질 자리는 땅이 서서히 밝아진다 (선 없이)
function drawNukeShell(s, x, y, col) {
  const u = VX.ui(s), L = VX.light, R = s.R || s.st.blast, k = s.p;
  VX.add();
  VX.glow(s.tx, s.ty, R * (0.35 + 0.55 * k), col, (L ? 0.22 : 0.16) * k * k, R * (0.2 + 0.32 * k));   // 떨어질 자리 (납작하게)
  VX.glow(x, y, 26, col, L ? 0.55 : 0.7);
  VX.norm();
  if (u.lx != null && Math.random() < 0.8) puff(u.lx + (Math.random() - 0.5) * 4, u.ly, 2.2 + Math.random() * 1.6, (Math.random() - 0.5) * 14, -8, 0.4 + Math.random() * 0.25, 10);
  u.lx = x; u.ly = y;
  const r = 12.5 * (s.st.evo ? 1.1 : 1);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = L ? VX.mix(col, 0.82) : '#ffffff'; ctx.fill();
  ctx.lineWidth = 2.2; ctx.strokeStyle = L ? VX.mix(col, -0.2) : rgba(col, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.34, r * 0.3, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
}
// 미사일: 곡선을 따라 표적을 쫓는다. 몸통은 나아가는 쪽을 보고, 꽁무니에 불꽃이 깜빡이며 연기 꼬리를 남긴다
function drawMissile(s) {
  const u = VX.ui(s), L = VX.light, col = seenCol(s.st.color), F = fireCol(), mini = s.mini, nk = s.nuke;
  C.shellPos(s, s.p, SHP); C.shellPos(s, Math.max(0, s.p - 0.03), SHQ);
  let dx = SHP[0] - SHQ[0], dy = SHP[1] - SHQ[1]; const ln = Math.hypot(dx, dy) || 1; dx /= ln; dy /= ln;
  if (s.p < 0.02) { dx = s.side * 0.25; dy = -1; }
  const len = mini ? 9 : nk ? 21 : 15, wd = mini ? 2.6 : nk ? 6.5 : 4.4, x = SHP[0], y = SHP[1], nx = -dy, ny = dx;
  const bx = x - dx * len * 0.55, by = y - dy * len * 0.55;   // 꽁무니
  // 연기 꼬리: 지나온 거리만큼 알갱이를 떨군다 (흐트러진 크기와 퍼짐)
  if (u.lx != null) {
    const gap = mini ? 8 : 5, dist = Math.hypot(bx - u.lx, by - u.ly), n = Math.min(4, Math.floor((u.acc = (u.acc || 0) + dist) / gap));
    for (let i = 0; i < n; i++) {
      const v = (i + 1) / n, px = u.lx + (bx - u.lx) * v, py = u.ly + (by - u.ly) * v, sp = 10 + Math.random() * 14;
      puff(px + (Math.random() - 0.5) * 3, py + (Math.random() - 0.5) * 3, (mini ? 1.1 : nk ? 2.6 : 1.7) + Math.random() * 1.1, nx * sp * (Math.random() - 0.5) * 2, ny * sp * (Math.random() - 0.5) * 2 - 6, (mini ? 0.32 : 0.5) + Math.random() * 0.25, mini ? 7 : 10);
    }
    u.acc -= n * gap;
  }
  u.lx = bx; u.ly = by;
  // 꽁무니 불꽃
  const fl = (0.75 + 0.25 * Math.sin(VX.t * 60 + u.sd * 30)) * (mini ? 5 : nk ? 11 : 8);
  VX.add();
  if (!mini) VX.glow(bx, by, nk ? 22 : 14, F.o, L ? 0.45 : 0.6);
  ctx.beginPath(); ctx.moveTo(bx + nx * wd * 0.6, by + ny * wd * 0.6); ctx.lineTo(bx - dx * fl, by - dy * fl); ctx.lineTo(bx - nx * wd * 0.6, by - ny * wd * 0.6); ctx.closePath();
  ctx.fillStyle = rgba(F.y, 0.9); ctx.fill();
  VX.norm();
  // 몸통과 날개
  const tx = x + dx * len * 0.45, ty = y + dy * len * 0.45, body = nk ? (L ? VX.mix(col, 0.8) : '#ffffff') : L ? VX.mix(col, -0.15) : col;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(x + nx * wd * 0.5 + dx * len * 0.1, y + ny * wd * 0.5 + dy * len * 0.1);
  ctx.lineTo(bx + nx * wd * 0.5, by + ny * wd * 0.5);
  ctx.lineTo(bx + nx * wd * 1.15 - dx * 2, by + ny * wd * 1.15 - dy * 2);
  ctx.lineTo(bx - nx * wd * 1.15 - dx * 2, by - ny * wd * 1.15 - dy * 2);
  ctx.lineTo(bx - nx * wd * 0.5, by - ny * wd * 0.5);
  ctx.lineTo(x - nx * wd * 0.5 + dx * len * 0.1, y - ny * wd * 0.5 + dy * len * 0.1);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.lineWidth = mini ? 1 : 1.4; ctx.strokeStyle = L ? VX.mix(col, -0.45) : rgba('#ffffff', nk ? 0.95 : 0.7); ctx.stroke();
  if (!mini) { ctx.beginPath(); ctx.arc(tx - dx * 2, ty - dy * 2, nk ? 2.6 : 1.8, 0, TAU); ctx.fillStyle = L ? VX.mix(col, -0.4) : '#ffffff'; ctx.fill(); }   // 탄두 끝
  if (nk) { VX.add(); VX.glow(x, y, 24, col, L ? 0.4 : 0.55); VX.norm(); }
}
// 떨어지는 폭탄 (융단 폭격의 뒤따르는 폭탄, 공습): 위에서 빨라지며 떨어진다. 떨어질 자리의 그림자가 짙어진다. 공습 폭탄은 폭격기 높이에서 옆으로 누운 채 떨어지며 머리를 숙인다
function drawDrop(s) {
  const L = VX.light, col = seenCol(s.st.color), k = s.p * s.p, x = s.tx, y = s.y0 + (s.ty - s.y0) * k, F = fireCol();
  const r0 = s.air ? 12 : 8;
  ctx.beginPath(); ctx.ellipse(x, s.ty, r0 * (0.4 + 0.6 * s.p), r0 * 0.45 * (0.4 + 0.6 * s.p), 0, 0, TAU); ctx.fillStyle = `rgba(30,30,40,${0.08 + 0.22 * s.p})`; ctx.fill();
  const sl = (s.air ? 12 : 22) + 30 * s.p;    // 낙하 줄기 (속도가 붙을수록 길다)
  const g = ctx.createLinearGradient(0, y - sl, 0, y);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(L ? VX.mix(col, -0.2) : col, L ? 0.55 : 0.45));
  ctx.fillStyle = g; ctx.fillRect(x - 1.6, y - sl, 3.2, sl);
  if (s.air) {
    const ang = Math.PI / 2 * Math.min(1, s.p * 1.5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 4.4, 0, 0, TAU); ctx.fillStyle = L ? VX.mix(col, -0.3) : col; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(-11, -5.5); ctx.lineTo(-11, 5.5); ctx.lineTo(-6, 2); ctx.fillStyle = L ? VX.mix(col, -0.5) : VX.hot(col); ctx.fill();
    if (!L) { ctx.beginPath(); ctx.arc(3, -1.3, 1.5, 0, TAU); ctx.fillStyle = rgba(F.y, 0.9); ctx.fill(); }
    ctx.restore();
    return;
  }
  const w = 3.8, h = 6.2;
  ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU); ctx.fillStyle = L ? VX.mix(col, -0.25) : col; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - w * 1.1, y - h - 3); ctx.lineTo(x, y - h * 0.4); ctx.lineTo(x + w * 1.1, y - h - 3); ctx.lineWidth = 1.6; ctx.strokeStyle = L ? VX.mix(col, -0.45) : VX.hot(col); ctx.stroke();
  if (!L) { ctx.beginPath(); ctx.arc(x - 1.2, y + 1.5, 1.5, 0, TAU); ctx.fillStyle = rgba(F.y, 0.9); ctx.fill(); }
}
// 핵탄두 폭발 (T33i-그림 3차: 3.2초로 길게): 하얀 섬광 → 불덩이가 부풀며 떠올라 식고, 부드러운 폭풍이 퍼진다. 충격파(s2)는 한 박자 늦게 두 배 거리까지 얇게 번진다.
// 땅은 그을리고 잉걸불이 식으며, 먼지 자락이 땅을 쓸며 양옆으로 퍼진다. 버섯구름은 기둥 속 불빛·두 겹 갓(속이 불빛에 달았다 식음)으로, 다 솟은 뒤에도 떠오르며 흩어진다.
// 처음 볼 때 불티를 뿌린다. 버섯구름은 연기 기둥과 갓(가장자리가 흐린 번짐)이 피어올라 부풀며 옅어진다. 자리와 크기는 폭발마다 조금씩 다르다
function drawNuke(f) {
  const u = VX.ui(f), T = f.d - f.t, R = f.r, col = seenCol(f.c), L = VX.light, F = fireCol(), hot = VX.hot(col);
  if (u.n) {
    for (let i = 0; i < 18; i++) {          // 불티: 사방으로 튀었다가 떨어진다
      const a = Math.random() * TAU, sp = R * (1.4 + 2.2 * Math.random());
      VX.spark(f.x + Math.cos(a) * R * 0.15, f.y + Math.sin(a) * R * 0.15, Math.cos(a) * sp, Math.sin(a) * sp * 0.8 - 40, 0.5 + 0.6 * Math.random(), 1.3 + 1.5 * Math.random(), i % 3 ? F.e : L ? F.o : hot, 160, 2.2, 2);
    }
    for (let i = 0; i < 7; i++) {            // 빠른 빛줄기
      const a = (i + Math.random()) / 7 * TAU, sp = R * (5 + 3 * Math.random());
      VX.spark(f.x, f.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.14 + 0.1 * Math.random(), 1.9, L ? F.o : hot, 0, 6, 1);
    }
    if (f.s2) for (let i = 0; i < 12; i++) {  // 충격파가 일으키는 먼지 고리
      const a = (i + Math.random() * 0.8) / 12 * TAU, sp = f.s2 * (1.8 + 0.6 * Math.random());
      puff(f.x + Math.cos(a) * R, f.y + Math.sin(a) * R * 0.8, 2.5 + 2 * Math.random(), Math.cos(a) * sp, Math.sin(a) * sp * 0.8, 0.5 + 0.3 * Math.random(), 14);
    }
  }
  const T1 = f.d, end = (x0) => 1 - VX.ease(Math.max(0, (T - x0) / (T1 - x0)), 2);   // end(x0): x0 초부터 끝까지 옅어진다
  const sd = u.sd * 17, v = Math.floor(u.sd * 3), smk = (w) => cloudSpr(w % 3, L, 1);
  // 그을린 땅: 가장자리가 흐린 짙은 자국 (조금 비뚤게 두 장) 과 속의 잉걸불. 오래 남아 식는다
  if (T > 0.04) {
    const ga = Math.min(1, T / 0.15) * end(T1 - 1), dk = L ? '#3a3029' : '#000000', ox = (hash(sd + 3.1) - 0.5) * R * 0.2;
    VX.glow(f.x, f.y, R * 0.8, dk, (L ? 0.3 : 0.5) * ga, R * 0.4);
    VX.glow(f.x + ox, f.y + R * 0.03, R * 0.46, dk, (L ? 0.26 : 0.4) * ga, R * 0.22);
    VX.add(); VX.glow(f.x, f.y, R * 0.46, F.o, (L ? 0.45 : 0.55) * ga * Math.max(0, 1 - T / 2.4) * (0.85 + 0.15 * Math.sin(T * 9 + sd)), R * 0.2); VX.norm();
  }
  // 빛 번짐 장 수를 아낀다: 섬광, 불덩이(밝은 테마는 두 장), 폭풍, 충격파는 앞 1초 안에만
  VX.add();
  if (T < 0.3) { const k = 1 - T / 0.3; VX.heat(f.x, f.y, R * (0.5 + 0.4 * (1 - k)), L ? F.y : '#ffffff', Math.min(1, 1.4 * k)); }   // 섬광
  if (T < 1.2) {                              // 불덩이: 하얗게 달아오른 속이 부풀며 떠오르고 짙은 주황으로 식는다
    const k = 1 - T / 1.2, rr = R * (0.55 + 0.6 * VX.ease(T / 0.55)), fy = f.y - R * 0.3 * VX.ease(T / 1.2, 2);
    if (L) { VX.glow(f.x, fy, rr, F.o, 0.95 * k * Math.sqrt(k)); VX.glow(f.x, fy, rr * 0.5, VX.mix(F.o, -0.2), 0.9 * k * k); }
    else VX.heat(f.x, fy, rr, F.o, 0.95 * k * Math.sqrt(k));
  }
  if (T < 0.55) { const u2 = T / 0.55; VX.wave(f.x, f.y, R * (0.25 + 0.9 * VX.ease(u2, 3)), L ? VX.mix(col, -0.15) : col, VX.fade(u2), u2 < 0.35 ? 0.5 : 1); }   // 폭풍 (얇기 두 단계: 큰 번짐은 한 장만)
  if (f.s2 && T > 0.06 && T < 0.75) { const u2 = (T - 0.06) / 0.69; VX.wave(f.x, f.y, f.s2 * (0.45 + 0.6 * VX.ease(u2, 2.4)), L ? VX.mix(col, -0.3) : hot, 0.85 * VX.fade(u2), 1); }   // 충격파 (얇은 한 장)
  VX.norm();
  if (T > 0.15) {                             // 땅을 쓸며 양옆으로 퍼지는 먼지 자락 (두 덩이가 밀려 나가며 옅어진다)
    const e = VX.ease((T - 0.15) / 1.8, 2), ba = Math.min(1, (T - 0.15) / 0.3) * end(1.2), bw = R * (0.9 + 0.5 * e), bh = bw * 0.3;
    for (const sg of [-1, 1]) {
      const x = f.x + sg * R * (0.3 + 0.75 * e) * (0.9 + 0.2 * hash(sd + sg));
      ctx.globalAlpha = (L ? 0.5 : 0.45) * ba; ctx.drawImage(smk(v + (sg > 0 ? 2 : 1)), x - bw / 2, f.y + R * 0.2 - bh * CLOUD_B / CLOUD_H, bw, bh);
    }
    ctx.globalAlpha = 1;
  }
  if (T > 0.12) {                             // 버섯구름: 기둥이 솟고 갓이 부풀며 옆으로 번진다. 다 솟은 뒤에도 천천히 떠오르며 퍼지다 흩어진다
    const j1 = (hash(sd) - 0.5) * R * 0.24, sk = 0.85 + 0.3 * hash(sd + 7.7), lt = Math.max(0, T - 1.4);
    const k = VX.ease((T - 0.12) / 1.3, 2), a = Math.min(1, (T - 0.12) / 0.25) * end(1.9), sm = L ? '#6e5c4f' : '#a8a2a4';
    const top = f.y - R * (0.45 + 1.0 * k) * sk - R * 0.1 * lt, cx = f.x + j1 * k + lt * R * 0.03, sp = 1 + 0.14 * lt;
    const cw = R * (0.42 + 0.42 * k) * sk * sp, ch = R * (0.21 + 0.17 * k) * sp;
    const sb = f.y + R * 0.2 - R * 0.7 * VX.ease(Math.max(0, (T - 1.5) / 1.5), 2), sw = R * (0.2 + 0.12 * k) * (1 - 0.35 * VX.ease(lt / 1.6));   // 기둥은 밑동부터 걷힌다
    VX.pillar(f.x + j1 * 0.5 * k, top - R * 0.05, sb, sw, sm, (L ? 0.75 : 0.62) * a);
    if (T < 1.8) { VX.add(); VX.pillar(f.x + j1 * 0.45 * k, top + ch * 0.4, f.y + R * 0.1, sw * 0.42, F.o, (L ? 0.5 : 0.6) * a * (1 - T / 1.8)); VX.norm(); }   // 기둥 속의 불빛 (식는다)
    const capW = cw * 2.3, capH = capW * CLOUD_H / CLOUD_W, cy0 = top + ch * 0.45 - capH * CLOUD_B / CLOUD_H;   // 갓: 연기 색 구름 그림 (밑면이 기둥 끝에 걸린다)
    ctx.globalAlpha = (L ? 0.6 : 0.55) * a;  // 뒤 갓: 다른 모양을 조금 크고 높게 (부피)
    ctx.drawImage(smk(v + 1), cx - capW * 0.56 + Math.sin(T * 0.9 + sd) * R * 0.04, cy0 - ch * 0.5, capW * 1.12, capH * 1.12);
    ctx.globalAlpha = (L ? 0.9 : 0.84) * a; ctx.drawImage(smk(v), cx - capW / 2, cy0, capW, capH);
    const la = a * Math.max(0, 1 - Math.max(0, T - 0.25) / 1.9);   // 갓 속의 불빛: 밑에서부터 달아 있다가 천천히 식는다
    if (la > 0.02) { VX.add(); ctx.globalAlpha = (L ? 0.55 : 0.75) * la; ctx.drawImage(cloudLit(v % 3, L, F.o, 1), cx - capW / 2, cy0, capW, capH); VX.norm(); }
    ctx.globalAlpha = 1;
    if (T < 1.9 && !RM.matches) for (let n = VX.rate(16 * (1 - T / 1.9)); n > 0; n--) {   // 기둥을 타고 오르는 불티
      const yy = sb - (sb - top) * Math.random() * 0.7;
      VX.spark(f.x + j1 * 0.5 * k + (Math.random() - 0.5) * sw * 0.9, yy, (Math.random() - 0.5) * 14, -(30 + 40 * Math.random()), 0.5 + 0.4 * Math.random(), 1 + Math.random(), Math.random() < 0.5 ? F.e : L ? F.o : F.y, -10, 0, 0);
    }
  }
}
// 공습 폭격기 (위에서 내려다본 모양, 오른쪽으로 난다): 몸통, 뒤로 젖힌 날개, 꼬리날개. sy: 세로 눌림 (원근)
const BOMBER = [[38, 0], [31, -3.6], [10, -4.8], [-9, -34], [-19, -34], [-9, -4.8], [-29, -3.6], [-34, -13], [-41, -13], [-39, -2.6], [-42, 0]];
function bomberPath(x, y, sy) {
  ctx.beginPath();
  for (let i = 0; i < BOMBER.length; i++) { const q = BOMBER[i]; if (i) ctx.lineTo(x + q[0], y + q[1] * sy); else ctx.moveTo(x + q[0], y + q[1] * sy); }
  for (let i = BOMBER.length - 2; i > 0; i--) { const q = BOMBER[i]; ctx.lineTo(x + q[0], y - q[1] * sy); }
  ctx.closePath();
}
// 공습 (T10a): 폭격기가 지날 길(땅 위, 표적들 위를 완만하게 휘어 감)이 왼쪽부터 번지며 깜빡이고, 표적마다 표시가 차례로 맺힌다 (0.8초).
// 폭격기가 왼쪽에서 날아와 길을 따라 기울며 지나가고, 표적 위를 지날 때 폭탄을 떨어뜨린다 (땅에는 그림자). 폭탄이 닿은 표적의 표시는 벌어지며 사라진다
function drawAirWarn(f) {
  if (!f.g || !f.pt) return;
  const u = VX.ui(f), T = f.d - f.t, Wd = C.W, LW = C.LW, g = f.g, pt = f.pt, col = seenCol(f.c), L = VX.light, w = f.w, sd = u.sd * 53, G = C.AIR_GAP;
  let end = 0; for (const q of pt) end = Math.max(end, q[2]);
  const sweep = Math.min(1, T / 0.3), out = T > end ? Math.max(0, 1 - (T - end) / 0.3) : 1, blink = 0.72 + 0.28 * Math.sin(T * 26);
  const a = Math.min(1, T / 0.12) * out * blink, lc = L ? VX.mix(col, -0.3) : VX.hot(col), gy = (x) => C.airTrack(g, x);
  VX.add();
  VX.glow(Wd * sweep / 2, gy(Wd * sweep / 2), Wd * sweep * 0.55 + 10, col, 0.36 * a, 10);
  VX.norm();
  ctx.lineCap = 'round'; ctx.lineWidth = 1.8; ctx.strokeStyle = rgba(lc, 0.8 * a);
  ctx.beginPath();
  for (let i = 0, n = 30; i <= n; i++) {     // 폭격기가 지날 길: 살짝 일렁이는 선
    const x = Wd * sweep * i / n, yy = gy(x) + Math.sin(i * 1.3 + T * 9 + sd) * 1.2;
    if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
  }
  ctx.stroke();
  ctx.lineWidth = 1.7; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : col, 0.9);
  for (let j = 0; j < pt.length; j++) {      // 표적 표시: 왼쪽부터 차례로 맺히고, 폭탄이 닿으면 벌어지며 사라진다. 크기가 조금씩 다르다
    const q = pt[j], tj = T - 0.08 - j * 0.09, hit = q[2]; if (tj <= 0 || T > hit + 0.08) continue;
    const k = Math.min(1, tj / 0.18), x = q[0], y = q[1], s0 = 7 + 3 * hash(sd + j * 1.9);
    const sz = s0 * (1.6 - 0.6 * VX.ease(k)) * (T > hit ? 1 + (T - hit) * 6 : 1), al = k * (T > hit ? 1 - (T - hit) / 0.08 : 0.75 + 0.25 * blink);
    if (al < 0.03) continue;
    ctx.globalAlpha = al; ctx.beginPath();
    ctx.moveTo(x - sz, y - sz * 0.9); ctx.lineTo(x, y - sz * 0.25); ctx.lineTo(x + sz, y - sz * 0.9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  const xb = 0.5 * LW + (T - w) * LW / G;     // 폭격기: x 가 표적 x 를 지나는 때가 그 폭탄을 떨어뜨리는 때 (core 의 airStrike 와 같은 식)
  if (xb < -60 || xb > Wd + 60) return;
  const y0 = gy(xb), ang = Math.atan2(gy(xb + 4) - gy(xb - 4), 8), yb = y0 - C.AIR_ALT, wob = Math.sin(T * 7 + sd) * 1.2;
  ctx.save(); ctx.translate(xb, y0 + 3); ctx.rotate(ang);
  bomberPath(0, 0, 0.42);                    // 땅의 그림자
  ctx.fillStyle = L ? 'rgba(30,34,46,.2)' : 'rgba(0,0,0,.34)'; ctx.fill();
  ctx.restore();
  const tl = Math.min(240, xb + 60);          // 날개 끝의 비행운: 지나온 길을 따라 뒤로 길게 옅어진다
  if (tl > 4) {
    const gr = ctx.createLinearGradient(xb - 14, 0, xb - 14 - tl, 0), tc = L ? '120,128,145' : '210,218,235';
    gr.addColorStop(0, `rgba(${tc},${L ? 0.55 : 0.45})`); gr.addColorStop(1, `rgba(${tc},0)`);
    ctx.strokeStyle = gr; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
    for (const sg of [-1, 1]) {
      for (let i = 0, n = 8; i <= n; i++) {
        const x = xb - 14 - tl * i / n, ey = gy(x) - C.AIR_ALT + wob + sg * (30 * 0.55 + 2 * i / n);
        if (i) ctx.lineTo(x, ey); else ctx.moveTo(x, ey);
      }
    }
    ctx.stroke(); ctx.lineCap = 'butt';
  }
  ctx.save(); ctx.translate(xb, yb + wob); ctx.rotate(ang);
  bomberPath(0, 0, 0.55);
  ctx.fillStyle = L ? '#596173' : '#a3abbf'; ctx.fill();
  ctx.lineWidth = 1.3; ctx.strokeStyle = L ? '#373d4b' : 'rgba(230,236,248,.85)'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(-34, 0); ctx.lineWidth = 2.2; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : col, 0.9); ctx.stroke();   // 등줄기 (무기 색)
  ctx.restore();
  VX.add();
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (const sg of [-1, 1]) { const lx = -6, ly = sg * 17 * 0.55; VX.glow(xb + lx * ca - ly * sa, yb + wob + lx * sa + ly * ca, 7, fireCol().o, L ? 0.55 : 0.7); }   // 엔진 불빛
  VX.norm();
}
// 공습 폭발: 일반 포탄보다 크고, 속이 하얗게 달아오른 뒤 불기둥이 위로 솟았다가 사그라든다. 불티와 연기가 오른다
function drawAirBoom(f) {
  const u = VX.ui(f), T = f.d - f.t, R = f.r * 1.2, L = VX.light, F = fireCol(), col = seenCol(f.c), sd = u.sd * 29;
  if (u.n) {
    for (let i = 0; i < 9; i++) {             // 튀어 오르는 불티
      const a = Math.PI * (1.1 + 0.8 * Math.random()), sp = R * (1.5 + 2 * Math.random());
      VX.spark(f.x + (Math.random() - 0.5) * R * 0.4, f.y, Math.cos(a) * sp, Math.sin(a) * sp - 60, 0.5 + 0.5 * Math.random(), 1.2 + 1.4 * Math.random(), i % 2 ? F.e : F.y, 320, 1.5, 2);
    }
    for (let i = 0; i < 5; i++) { const a = (i + Math.random()) / 5 * TAU, sp = R * (5 + 2 * Math.random()); VX.spark(f.x, f.y, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, 0.12 + 0.08 * Math.random(), 1.8, L ? F.o : '#ffffff', 0, 6, 1); }
    for (let i = 0; i < 2; i++) puff(f.x + (Math.random() - 0.5) * R * 0.4, f.y - R * (0.7 + 0.7 * i), 4 + 2 * Math.random(), (Math.random() - 0.5) * 16, -60 - 30 * Math.random(), 0.9 + 0.4 * Math.random(), 22);
  }
  VX.add();
  if (T < 0.32) { const k = 1 - T / 0.32; if (L) { VX.glow(f.x, f.y, R * (0.5 + 0.3 * (1 - k)), F.o, k); VX.glow(f.x, f.y, R * 0.3, F.y, k); } else VX.heat(f.x, f.y, R * (0.45 + 0.3 * (1 - k)), F.y, Math.min(1, 1.3 * k)); }   // 하얗게 달아오른 속
  if (T < 0.55) { const k = 1 - T / 0.55; VX.glow(f.x, f.y, R * (0.6 + 0.45 * VX.ease(T / 0.3)), F.o, (L ? 0.85 : 0.7) * k * k); }   // 불덩이
  if (T < 0.38) { const u2 = T / 0.38; VX.wave(f.x, f.y, R * (0.3 + 0.8 * VX.ease(u2, 3)), L ? VX.mix(col, -0.15) : col, 0.9 * VX.fade(u2), u2 < 0.4 ? 0.5 : 1); }   // 폭풍
  if (T > 0.02) {                             // 불기둥: 빠르게 솟았다가 가늘어지며 사그라든다 (높이와 기울기는 폭발마다 다르다)
    const v = (T - 0.02) / (f.d - 0.02), h = R * (1.3 + 0.8 * hash(sd)) * VX.ease(Math.min(1, v / 0.35), 3), hw = R * (0.3 - 0.12 * v), sx = (hash(sd + 3) - 0.5) * R * 0.3 * v;
    const pa = (1 - v) * Math.min(1, v * 12 + 0.3);
    VX.pillar(f.x + sx, f.y - h, f.y + R * 0.4, hw * 1.5, F.o, (L ? 0.9 : 0.85) * pa);
    VX.pillar(f.x + sx * 0.6, f.y - h * 0.7, f.y + R * 0.25, hw * 0.6, L ? VX.mix(F.o, -0.15) : F.y, (L ? 0.7 : 0.8) * pa * (1 - v));
  }
  VX.norm();
}
// 공습 자국 (2026-12-10 다시 그림): 사방으로 튄 그을음(들쭉날쭉한 별 모양, 몇 갈래는 길게), 폭발 줄무늬, 앞뒤 턱이 있는 패인 구덩이,
//   둘레에 흩어진 돌 조각, 처음에는 구덩이 속이 달아올라 있고 불씨가 깜빡인다. 자국마다 모양이 다르다
function drawScorch(f, p) {
  const u = VX.ui(f), L = VX.light, R = f.r / 0.75, sd = u.sd * 31, a = Math.min(1, p / 0.35) * Math.min(1, (1 - p) * 14), age = f.d * (1 - p), F = fireCol(), col = seenCol(f.c), x = f.x, y = f.y;
  const g = VX.ease(Math.min(1, age / 0.18), 2), N = 18, rot = hash(sd) * TAU;
  ctx.beginPath();                              // 그을음: 별 모양 (y 는 눌림)
  for (let i = 0; i <= N; i++) {
    const j = i % N, an = rot + j / N * TAU, lng = hash(sd + j * 3.3) > 0.78, rr = R * g * (lng ? 0.78 + 0.3 * hash(sd + j * 7.1) : 0.42 + 0.2 * hash(sd + j * 5.9)) * (j % 2 ? 0.82 : 1);
    const px = x + Math.cos(an) * rr, py = y + Math.sin(an) * rr * 0.46;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = L ? `rgba(46,40,40,${(0.15 * a).toFixed(3)})` : `rgba(0,0,0,${(0.26 * a).toFixed(3)})`; ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y, R * 0.5 * g, R * 0.24 * g, 0, 0, TAU);   // 짙게 탄 안쪽
  ctx.fillStyle = L ? `rgba(46,40,40,${(0.16 * a).toFixed(3)})` : `rgba(0,0,0,${(0.24 * a).toFixed(3)})`; ctx.fill();
  ctx.beginPath();                              // 폭발 줄무늬: 구덩이 가에서 바깥으로 가늘게
  for (let i = 0; i < 7; i++) {
    const an = rot + (i + hash(sd + i * 2.1) * 0.7) / 7 * TAU, l0 = R * 0.3, l1 = R * g * (0.48 + 0.3 * hash(sd + i * 4.7)), c = Math.cos(an), sn = Math.sin(an) * 0.46, w = 2.2;
    ctx.moveTo(x + c * l0 - sn * w, y + sn * l0 + c * w * 0.46); ctx.lineTo(x + c * l1, y + sn * l1); ctx.lineTo(x + c * l0 + sn * w, y + sn * l0 - c * w * 0.46);
  }
  ctx.fillStyle = L ? `rgba(46,40,40,${(0.3 * a).toFixed(3)})` : `rgba(0,0,0,${(0.4 * a).toFixed(3)})`; ctx.fill();
  const rx = R * 0.3, ry = R * 0.14;             // 구덩이: 속은 짙고, 먼 쪽 벽은 그늘, 가까운 쪽 턱은 밝은 선
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fillStyle = dirtC((L ? 0.42 : 0.6) * a); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y + ry * 0.35, rx * 0.8, ry * 0.6, 0, Math.PI, TAU); ctx.fillStyle = dirtC((L ? 0.3 : 0.4) * a); ctx.fill();
  if (age < 1.6) {                              // 구덩이 속 불빛
    const k = 1 - age / 1.6; VX.add(); VX.glow(x, y + ry * 0.2, rx * 1.1, L ? F.o : col, (L ? 0.55 : 0.6) * k * k * a, ry * 1.3); VX.norm();
  }
  ctx.beginPath(); ctx.ellipse(x, y, rx * 1.08, ry * 1.18, 0, 0.12, Math.PI - 0.12);
  ctx.lineWidth = 1.6; ctx.strokeStyle = L ? `rgba(255,255,255,${(0.9 * a).toFixed(3)})` : rgba(col, 0.35 * a); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, Math.PI + 0.25, TAU - 0.25); ctx.lineWidth = 1.2; ctx.strokeStyle = dirtC(0.55 * a); ctx.stroke();
  ctx.beginPath();                              // 돌 조각: 모난 작은 덩이 (구덩이 둘레)
  for (let i = 0; i < 8; i++) {
    const an = (i + hash(sd + i * 6.1)) / 8 * TAU, d = R * (0.36 + 0.3 * hash(sd + i * 1.9)) * g, cx = x + Math.cos(an) * d, cy = y + Math.sin(an) * d * 0.46, r = 1.4 + 1.6 * hash(sd + i * 3.7), t = hash(sd + i) * TAU;
    for (let k = 0; k < 4; k++) { const b = t + k / 4 * TAU + (hash(sd + i * 5 + k) - 0.5) * 0.8, rr = r * (0.7 + 0.5 * hash(sd + i * 9 + k)); if (k) ctx.lineTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.7); else ctx.moveTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.7); }
    ctx.closePath();
  }
  ctx.fillStyle = pebC(); ctx.globalAlpha = a; ctx.fill(); ctx.globalAlpha = 1;
  if (age < 1.3) {                              // 불씨
    const k = 1 - age / 1.3; ctx.fillStyle = L ? F.o : F.e; ctx.beginPath();
    for (let i = 0; i < 7; i++) { const an = hash(sd + i * 5.3) * TAU, d = R * (0.15 + 0.45 * hash(sd + i * 2.9)), ex = x + Math.cos(an) * d, ey = y + Math.sin(an) * d * 0.46, tw = 0.5 + 0.5 * Math.sin(VX.t * 11 + i * 2.3); ctx.moveTo(ex + 1.6, ey); ctx.arc(ex, ey, 0.6 + 1.1 * tw * k, 0, TAU); }
    ctx.globalAlpha = 0.9 * k; ctx.fill(); ctx.globalAlpha = 1;
  }
}
// 고리: 가장자리만 밝은 물결이 퍼지며 얇아지고 옅어진다 (반만 그리는 것은 기지 쪽에서 올라오는 것)
function drawRing(f, p) {
  const q = 1 - p, col = seenCol(f.c), rr = f.r * (0.35 + 0.65 * q), fd = Math.sqrt(p) * Math.min(1, q * 8 + 0.35), half = !f.full;
  VX.add();
  VX.wave(f.x, f.y, rr / 0.95, col, (f.fat ? 0.95 : 0.9) * fd, f.fat ? q * 0.7 : 0.3 + 0.6 * q, half);
  VX.norm();
  ctx.beginPath(); ctx.arc(f.x, f.y, rr, half ? Math.PI : 0, TAU); ctx.lineWidth = (f.fat ? 2.2 : 1.3) * p + 0.3; ctx.strokeStyle = rgba(col, (f.fat ? 0.8 : 0.55) * fd); ctx.stroke();
}
// 달아오른 탄의 색 (예열 n = 0~10): 어두운 테마는 흰 쪽으로, 밝은 테마는 붉은 주황 쪽으로
function heatHex(col, n) {
  const u = Math.min(1, n / 10);
  return VX.light ? VX.lerp(VX.mix(col, -0.3), '#d93a08', u) : VX.lerp(col, '#fff4dc', u * 0.9);
}
// 블래스터 총구 섬광: 길이와 방향이 쏠 때마다 다른 불꽃 혀 몇 가닥. 개틀링(f.g)은 가늘고 짧게. 난사(f.sp)는 조금 더 크게 터지고 탄피가 튄다 (돌아가는 포신 자리는 core 가 정한다)
function drawMuz(f, p) {
  const u = VX.ui(f), q = 1 - p, sd = u.sd * 71, hl = f.hl || 0, h = hl / 10, F = fireCol(), L = VX.light;
  const base = C.WEAPONS.blaster.color, cb = L ? VX.mix(base, -0.3) : base, col = hl ? VX.lerp(cb, F.o, 0.35 + 0.65 * h) : cb, core = L ? VX.mix(base, 0.55) : '#ffffff';
  const big = f.vl ? 1.7 : f.sp ? 1.22 : 1;
  if (u.n) {
    const sx = Math.sin(f.a), sy = -Math.cos(f.a);
    if (f.sp) casingAdd(f.x, f.y + 3, f.a);
    for (let i = f.g ? 1 : 2; i > 0; i--) {     // 옆으로 튀는 짧은 빛줄기
      const sgn = Math.random() < 0.5 ? -1 : 1, s = 120 + 160 * Math.random(), fw = 0.2 + 0.5 * Math.random();
      VX.spark(f.x, f.y, (-sy * sgn + sx * fw) * s, (sx * sgn + sy * fw) * s, 0.08 + 0.08 * Math.random(), 1.3, hl ? F.e : VX.hot(base), 0, 6, 1);
    }
    if (h > 0.25 && Math.random() < h) VX.spark(f.x + (Math.random() - 0.5) * 8, f.y - 2, (Math.random() - 0.5) * 70, -50 - 70 * Math.random(), 0.35 + 0.4 * Math.random(), 0.9 + 0.9 * Math.random(), Math.random() < 0.5 ? F.e : F.y, -30, 1.6, 2);   // 달아오르면 불티
  }
  const grow = (0.55 + 0.45 * VX.ease(q, 2)) * (0.4 + 0.6 * p), al = Math.min(1, p * 2.4);
  VX.add(); hotSpot(f.x, f.y, ((f.g ? 8 : 11) + 4 * q + 3 * h) * big, hl ? F.o : base, 0.9 * p); VX.norm();
  for (let pass = 0; pass < 2; pass++) {
    const ks = pass ? 0.55 : 1;
    ctx.beginPath();
    const main = (f.g ? 13 + 10 * hash(sd) : 18 + 8 * hash(sd)) * grow * ks * big, mw = (f.g ? 2.6 : 3.8) * (pass ? 0.5 : 1) * big;
    let a = f.a + (hash(sd + 1) - 0.5) * (f.g ? 0.3 : 0.12);
    flameTo(f.x, f.y, f.x + Math.sin(a) * main, f.y - Math.cos(a) * main, mw, (hash(sd + 2) - 0.5) * 3);
    for (let i = 0; i < 2; i++) {               // 양옆의 짧은 가닥
      const side = i ? 1 : -1, len = (f.g ? 6 + 7 * hash(sd + 5 + i) : 8 + 7 * hash(sd + 5 + i)) * grow * ks;
      if (f.g && hash(sd + 9 + i) < 0.35) continue;
      a = f.a + side * (0.75 + 0.6 * hash(sd + 3 + i));
      flameTo(f.x, f.y, f.x + Math.sin(a) * len, f.y - Math.cos(a) * len, mw * 0.7, side * 2);
    }
    ctx.fillStyle = rgba(pass ? core : col, (pass ? 0.95 : 0.9) * al); ctx.fill();
  }
}
// 앞이 뾰족하고 뒤로 길게 가늘어지는 꼴을 지금 경로에 더한다 (front 앞으로 나온 길이, hw 반폭, tail 꼬리 길이)
function lanceTo(x, y, ux, uy, front, hw, tail) {
  const nx = -uy, ny = ux, bx = x - ux * hw * 1.4, by = y - uy * hw * 1.4;
  ctx.moveTo(x + ux * front, y + uy * front);
  ctx.quadraticCurveTo(x + ux * front * 0.3 + nx * hw, y + uy * front * 0.3 + ny * hw, bx + nx * hw, by + ny * hw);
  ctx.lineTo(x - ux * tail, y - uy * tail);
  ctx.lineTo(bx - nx * hw, by - ny * hw);
  ctx.quadraticCurveTo(x + ux * front * 0.3 - nx * hw, y + uy * front * 0.3 - ny * hw, x + ux * front, y + uy * front);
}
// 개틀링 탄: 가늘고 빠른 빛줄기와 짧은 잔상. 길이가 탄마다 조금씩 다르고, 달아오르면 불빛이 번지고 불티가 떨어진다
function drawGatShot(b) {
  const u = VX.ui(b), hl = b.hl || 0, h = hl / 10, L = VX.light, base = b.st.color, F = fireCol(), k = 0.8 + 0.5 * u.sd;
  const c = hl ? heatHex(base, hl) : (L ? VX.mix(base, -0.3) : base), sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, tl = Math.min(1, (b.d0 - b.left) / 60);
  if (h > 0.3 && VX.rate(2.5 * h)) VX.spark(b.x, b.y, (Math.random() - 0.5) * 50, 40 * Math.random(), 0.25 + 0.25 * Math.random(), 0.9 + 0.7 * Math.random(), F.e, 0, 2, 2);
  VX.add();
  ctx.beginPath(); lanceTo(b.x, b.y, ux, uy, 3, 2 + 0.9 * h, 62 * k * tl + 4);   // 뒤로 가늘어지는 잔상
  ctx.fillStyle = rgba(hl ? F.o : base, (L ? 0.45 : 0.36) + 0.16 * h); ctx.fill();
  VX.glow(b.x, b.y, 6 + 4 * h, hl ? F.o : base, 0.6 + 0.25 * h);
  VX.norm();
  ctx.beginPath(); lanceTo(b.x, b.y, ux, uy, 4, 1.15, 26 * k * tl + 3); ctx.fillStyle = c; ctx.fill();
}
// 보조 포탑의 작은 탄
// 사령 나팔의 아군 (T32b): 쓰러진 적과 같은 모양을 위아래로 뒤집어(위로 간다) 무기 색 선 + 옅은 면으로. 지나간 자리에 옅은 잔상 하나, 체력이 줄면 옅어진다.
// 나올 때는 윤곽선이 따라 그려지며 면이 차오른다. 강한 아군(4%)은 테두리가 두 겹, 은은한 빛, 꼬리에 빛 알갱이
function allyPath(a, x, y, s) { ctx.save(); ctx.translate(x, y); ctx.scale(s, -s); enemyPath({ type: a.ty, x: 0, y: 0, r: a.r }); ctx.restore(); }
// 사령 나팔의 아군: 쓰러진 적 모양(위아래 뒤집힘)에 머리 위 넋 고리(천사 링)와 가늘고 짧은 넋 꼬리 (2026-12-10).
// 꼬리는 몸 밖에서만 보여 몸 아래 가장자리에서 빠져나오고, 몸 윤곽은 아래로 갈수록 옅어져 꼬리로 녹아든다
function allyTail(a, x, y, r, t, sd, Lt, k) {     // 꼬리 한 겹의 양쪽 가장자리 점 (k: 너비 배수)
  const N = 9, Lp = [], Rp = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, sw = Math.sin(t * 3 + sd * 7 - s * 3.2) * r * 0.16 * Math.pow(s, 1.4);   // 끝만 살짝 흔들림
    const w = r * 0.36 * k * Math.pow(1 - s, 1.3), yy = y + r * 0.5 + Lt * s;   // 몸 아래쪽 안에서 시작 (빗변 밖으로 안 삐져나오게)
    Lp.push([x + sw - w, yy]); Rp.push([x + sw + w, yy]);
  }
  return [Lp, Rp];
}
function smoothTo(P, rev) {                       // 점들을 지나는 부드러운 곡선 (이어 그림)
  const Q = rev ? P.slice().reverse() : P;
  for (let i = 1; i < Q.length - 1; i++) ctx.quadraticCurveTo(Q[i][0], Q[i][1], (Q[i][0] + Q[i + 1][0]) / 2, (Q[i][1] + Q[i + 1][1]) / 2);
  ctx.lineTo(Q[Q.length - 1][0], Q[Q.length - 1][1]);
}
function drawAlly(b) {
  if (b.wt > 0) return;                           // 넋이 아직 내려오는 중
  const a = b.al, f = Math.max(0.35, Math.min(1, a.hp / a.h0)), c = b.c, L = VX.light, ln = L ? VX.mix(c, -0.25) : c;
  const age = (b.d0 - b.left) / (b.sp || 170), ap = RM.matches ? 1 : Math.min(1, age / 0.4), ae = 1 - (1 - ap) * (1 - ap);
  const sd = VX.ui(b).sd, t = RM.matches ? 0 : VX.t, r = a.r, x = b.x, y = b.y;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  {                                               // 넋 꼬리: 몸 밖에만 (몸 모양을 뺀 영역으로 자름)
    const Lt = r * (1.7 + 0.12 * Math.sin(t * 2.7 + sd * 9)) * (0.25 + 0.75 * ae), [Lp, Rp] = allyTail(a, x, y, r, t, sd, Lt, 1);
    ctx.save();
    ctx.save(); ctx.translate(x, y); ctx.scale(0.97, -0.97); enemyPath({ type: a.ty, x: 0, y: 0, r: a.r }); ctx.restore();   // enemyPath 가 beginPath 하므로 몸 먼저
    ctx.rect(x - r * 3, y - r * 2, r * 6, Lt + r * 4); ctx.clip('evenodd');
    const g = ctx.createLinearGradient(0, y + r * 0.3, 0, y + Lt);
    g.addColorStop(0, rgba(c, (L ? 0.3 : 0.28) * f * ae)); g.addColorStop(0.55, rgba(c, (L ? 0.12 : 0.1) * f * ae)); g.addColorStop(1, rgba(c, 0));
    ctx.beginPath(); ctx.moveTo(Lp[0][0], Lp[0][1]); smoothTo(Lp); smoothTo(Rp, true); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    const g2 = ctx.createLinearGradient(0, y + r * 0.4, 0, y + Lt * 0.95);
    g2.addColorStop(0, rgba(ln, 0.6 * f * ae)); g2.addColorStop(1, rgba(ln, 0));
    ctx.beginPath(); ctx.moveTo(Lp[0][0], Lp[0][1]); smoothTo(Lp); ctx.moveTo(Rp[0][0], Rp[0][1]); smoothTo(Rp);
    ctx.lineWidth = 1.1; ctx.strokeStyle = g2; ctx.stroke();
    ctx.restore();
    if (VX.rate(3 * ae) > 0) { const e = Lp[Lp.length - 1]; VX.spark(e[0], e[1] - r * 0.3, (Math.random() - 0.5) * 10, 8 + 10 * Math.random(), 0.5 + 0.3 * Math.random(), 0.8 + 0.6 * Math.random(), L ? VX.hot(c) : VX.mix(c, 0.5), 0, 2, 2); }   // 꼬리 끝에서 이따금 넋 알갱이
  }
  if (a.big) {                                    // 강한 아군: 은은한 빛과 꼬리의 빛 알갱이
    VX.add(); VX.glow(x, y, r * 1.9, c, (L ? 0.3 : 0.4) * f * ae); VX.norm();
    for (let n = VX.rate(8); n > 0; n--) VX.spark(x + (Math.random() - 0.5) * r * 1.1, y + r * (0.5 + 0.4 * Math.random()), (Math.random() - 0.5) * 12, 30 + 30 * Math.random(), 0.45 + 0.3 * Math.random(), 1 + 0.8 * Math.random(), L ? VX.hot(c) : VX.mix(c, 0.5), 0, 2, 2);
  }
  const gb = ctx.createLinearGradient(0, y - r, 0, y + r);   // 몸 윤곽: 위는 또렷하고 아래로 갈수록 옅어져 꼬리로 녹아듦
  gb.addColorStop(0, rgba(ln, 0.95 * f)); gb.addColorStop(0.45, rgba(ln, 0.85 * f)); gb.addColorStop(1, rgba(ln, 0.22 * f));
  allyPath(a, x, y, 1);
  const gf = ctx.createLinearGradient(0, y - r, 0, y + r);
  gf.addColorStop(0, rgba(c, (L ? 0.24 : 0.22) * f * ae)); gf.addColorStop(1, rgba(c, (L ? 0.3 : 0.28) * f * ae)); ctx.fillStyle = gf; ctx.fill();
  if (ap < 1) { const P = r * 7.5; ctx.setLineDash([P * ae, P]); }   // 윤곽선이 따라 그려진다
  ctx.lineWidth = a.big ? 2.6 : 2; ctx.strokeStyle = gb; ctx.stroke();
  if (ap < 1) ctx.setLineDash([]);
  if (a.big) { allyPath(a, x, y, 0.7); ctx.lineWidth = 1.4; ctx.strokeStyle = gb; ctx.globalAlpha = 0.75 * ae; ctx.stroke(); ctx.globalAlpha = 1; }   // 두 겹 테두리
  {                                               // 넋 고리 (천사 링): 머리 위에 납작한 타원, 살짝 떠올랐다 가라앉음. 소환될 때 위에서 내려앉으며 나타남
    const top = a.ty === 'basic' ? 0.85 : a.ty === 'heavy' ? 0.87 : 1, rx = Math.max(5, r * 0.62), ry = rx * 0.28;
    const hy = y - r * top - 4 - ry - rx * 0.15 + Math.sin(t * 2.6 + sd * 6.3) * 1.2 - (1 - ae) * 6, tilt = Math.sin(t * 1.7 + sd * 4) * 0.06;
    VX.add(); VX.glow(x, hy, rx * 1.5, c, (L ? 0.28 : 0.4) * f * ae, rx * 0.55); VX.norm();
    ctx.beginPath(); ctx.ellipse(x, hy, rx, ry, tilt, 0, Math.PI * 2);
    ctx.lineWidth = 3.2; ctx.strokeStyle = rgba(c, (L ? 0.3 : 0.3) * f * ae); ctx.stroke();
    ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(L ? ln : VX.mix(c, 0.55), 0.95 * f * ae); ctx.stroke();
  }
}
// 사령 나팔의 아군이 체력을 다 씀 (T32g, 사용자가 고른 안 A "승천"): 날던 빠르기가 잦아들며 조금 더 오르고(넋 꼬리는 바로 사라짐, 성능),
// 몸은 물결진 가로 띠 셋으로 나뉘어 아래 띠부터 차례로 위로 흩어지며 옅어진다. 넋 고리만 남아 한 번 밝아졌다가 천천히 떠오르며 옅어진다
function drawAllyExit(f, p) {
  const q = 1 - p, T = q * f.d, c = f.c, L = VX.light, ln = L ? VX.mix(c, -0.25) : c, r = f.r, a = { ty: f.ty, r }, u = VX.ui(f);
  const sd = f.b ? VX.ui(f.b).sd : u.sd, t = RM.matches ? 0 : VX.t, F = f.f || 1, z = f.big ? 1.25 : 1, hot = L ? VX.hot(c) : VX.mix(c, 0.5);
  const x = f.x, y = f.y - (f.sp || 102) * T * (1 - T / (2 * f.d));
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (u.n) for (let k = f.big ? 7 : 4; k > 0; k--) {   // 처음 한 번: 몸 둘레에서 넋 알갱이가 흩어져 오른다
    const an = Math.random() * Math.PI * 2;
    VX.spark(x + Math.cos(an) * r * 0.8, y + Math.sin(an) * r * 0.7, Math.cos(an) * 18, -60 - 40 * Math.random(), 0.45 + 0.3 * Math.random(), 0.9 + 0.7 * Math.random(), hot, 0, 2, 2);
  }
  {                                               // 몸: 물결진 가로 띠 셋, 아래 띠부터 위로 흩어짐
    const N = 3, Y0 = y - r * 1.2, Y1 = y + r * 1.2, E = [], A = r * 0.16;
    for (let i = 0; i <= N; i++) E.push(i === 0 ? Y0 - r : i === N ? Y1 + r : Y0 + (Y1 - Y0) * (i + (hash(sd * 13 + i) - 0.5) * 0.35) / N);
    const edge = (i, xx) => E[i] + (i && i < N ? A * Math.sin((xx - x) / r * 2.3 + sd * 9 + i * 1.9) : 0);
    const fc = rgba(c, (L ? 0.27 : 0.25) * F);
    for (let i = 0; i < N; i++) {
      const j = N - 1 - i, s = Math.max(0, Math.min(1, (q - j * 0.1 - 0.02) / 0.5)), al = Math.pow(1 - s, 1.6);   // j: 아래에서 몇 번째 (아래 띠가 먼저)
      if (al < 0.02) continue;
      const es = 1 - (1 - s) * (1 - s), rise = r * (0.5 + 0.5 * (N - 1 - j)) * z * es + 4 * es, dx = (hash(sd * 7 + i) - 0.5) * r * 0.6 * es;
      ctx.save(); ctx.translate(dx, -rise);
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) { const xx = x - r * 2 + r * 0.5 * k; ctx[k ? 'lineTo' : 'moveTo'](xx, edge(i, xx)); }
      for (let k = 8; k >= 0; k--) { const xx = x - r * 2 + r * 0.5 * k; ctx.lineTo(xx, edge(i + 1, xx)); }
      ctx.clip();
      ctx.globalAlpha = al;
      allyPath(a, x, y, 1 + 0.12 * es); ctx.fillStyle = fc; ctx.fill();   // 윤곽은 위 띠일수록 또렷 (drawAlly 의 세로 그러데이션 대신 띠마다 한 색)
      ctx.lineWidth = (f.big ? 2.6 : 2) * (1 - 0.4 * s); ctx.strokeStyle = rgba(ln, (0.95 - 0.55 * i / (N - 1)) * F); ctx.stroke();
      if (f.big) { allyPath(a, x, y, 0.7); ctx.lineWidth = 1.4; ctx.globalAlpha = 0.75 * al; ctx.stroke(); }
      ctx.restore();
      if (s > 0 && s < 0.7 && VX.rate(f.big ? 9 : 5) > 0) {   // 흩어지는 띠에서 이따금 알갱이
        const yy = Math.max(y - r, Math.min(y + r, (E[i] + E[i + 1]) / 2)) - rise;
        VX.spark(x + dx + (Math.random() - 0.5) * r * 1.4, yy,(Math.random() - 0.5) * 12, -50 - 40 * Math.random(), 0.4 + 0.25 * Math.random(), 0.8 + 0.6 * Math.random(), hot, 0, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }
  {                                               // 넋 고리: 한 번 밝아지고 천천히 떠오르며 조금 넓어지다 옅어진다
    const top = a.ty === 'basic' ? 0.85 : a.ty === 'heavy' ? 0.87 : 1, gr = 1 + 0.14 * VX.ease(q, 2), rx = Math.max(5, r * 0.62) * gr, ry = rx * 0.28;
    const hy = y - r * top - 4 - ry - rx * 0.15 + Math.sin(t * 2.6 + sd * 6.3) * 1.2 - 12 * z * VX.ease(q, 2), tilt = Math.sin(t * 1.7 + sd * 4) * 0.06;
    const pk = Math.max(0, 1 - Math.abs(T - 0.07) / 0.12), o = Math.max(0, Math.min(1, (q - 0.3) / 0.7)), ra = (F + (1 - F) * Math.min(1, T / 0.08)) * (1 - o * o * (3 - 2 * o));
    VX.add(); VX.glow(x, hy, rx * (1.5 + 0.5 * pk), c, (L ? 0.28 : 0.4) * ra * (1 + 0.7 * pk), rx * 0.55); VX.norm();
    ctx.beginPath(); ctx.ellipse(x, hy, rx, ry, tilt, 0, Math.PI * 2);
    ctx.lineWidth = 3.2; ctx.strokeStyle = rgba(c, 0.3 * ra); ctx.stroke();
    ctx.lineWidth = 1.4 + 0.4 * pk; ctx.strokeStyle = rgba(L ? ln : VX.mix(c, 0.55), 0.95 * ra); ctx.stroke();
  }
}
// 분열 탄창의 탄 (T32b): 작은 쐐기(뒤가 파인 화살촉)와 짧은 꼬리. 2차 탄은 조금 작다
function drawSmagShot(b) {
  const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, c = b.c, L = VX.light, z = b.smg === 1 ? 1 : 0.8, tl = Math.min(1, (b.d0 - b.left) / 30), px = -uy, py = ux;
  ctx.beginPath(); lanceTo(b.x - ux * 2 * z, b.y - uy * 2 * z, ux, uy, 2, 2.2 * z, 24 * z * tl + 2); ctx.fillStyle = rgba(c, L ? 0.32 : 0.3); ctx.fill();
  const l = 6.5 * z, w = 3.4 * z;
  ctx.beginPath(); ctx.moveTo(b.x + ux * l, b.y + uy * l); ctx.lineTo(b.x - ux * l * 0.55 + px * w, b.y - uy * l * 0.55 + py * w);
  ctx.lineTo(b.x - ux * l * 0.15, b.y - uy * l * 0.15); ctx.lineTo(b.x - ux * l * 0.55 - px * w, b.y - uy * l * 0.55 - py * w); ctx.closePath();
  ctx.fillStyle = L ? rgba(c, 0.55) : VX.mix(c, 0.45); ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 1.3; ctx.strokeStyle = L ? VX.mix(c, -0.3) : c; ctx.stroke();
}
function drawTurShot(b) {
  const L = VX.light, c = b.c, sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp, tl = Math.min(1, (b.d0 - b.left) / 40);
  VX.add();
  ctx.beginPath(); lanceTo(b.x, b.y, ux, uy, 3, 2.2, 38 * tl + 3); ctx.fillStyle = rgba(c, L ? 0.45 : 0.36); ctx.fill();
  VX.glow(b.x, b.y, 5.5, c, 0.6);
  VX.norm();
  ctx.beginPath(); lanceTo(b.x, b.y, ux, uy, 3.5, 1.2, 17 * tl + 2); ctx.fillStyle = L ? VX.mix(c, -0.35) : '#ffffff'; ctx.fill();
}
// 지금 경로에 번개 줄 하나를 더한다. 굴곡이 시간에 따라 이어지며 달라진다 (ph: 1 이 늘 때마다 새 모양으로 넘어가는 시계)
function boltTo(ax, ay, bx, by, sd, amp, ph) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, n = Math.max(3, Math.round(len / 13)), i0 = Math.floor(ph), fr = ph - i0;
  ctx.moveTo(ax, ay);
  for (let j = 1; j < n; j++) {
    const s = j / n, env = 0.3 + 0.7 * Math.sin(s * Math.PI), h0 = hash(sd + i0 * 7.3 + j * 3.1), h1 = hash(sd + (i0 + 1) * 7.3 + j * 3.1);
    const off = ((h0 + (h1 - h0) * fr) - 0.5) * 2 * amp * env + (hash(sd + j + ph * 31) - 0.5) * amp * 0.25;
    ctx.lineTo(ax + dx * s + nx * off, ay + dy * s + ny * off);
  }
  ctx.lineTo(bx, by);
}
// 유지되는 빔 (지속 빔, 상시 빔): 부드러운 빛기둥, 위로 흐르며 일렁이는 심지, 적에 닿는 자리의 불꽃. 초점이 쌓인 적일수록 닿는 자리가 밝고 커진다
function drawHoldBeam(k, st, owner, a, sd, od) {   // od: 과부하 세기 0~1 (T33g-그림, odLvl)
  od = od || 0; const wd = 1 + 1.3 * od;
  const S = C.S, H = C.H, x = (k + 0.5) * C.LW, stop = C.beamStop(k, st, od > 0 ? st.capBig : 0), y0 = stop != null ? Math.max(H - st.range * H, stop) : H - st.range * H, len = H - y0, col = st.color, t = VX.t, L = VX.light, hot = VX.hot(col);
  const br = 1 + 0.1 * Math.sin(t * 37 + sd) + 0.06 * Math.sin(t * 61 + sd * 3), hw = 7.5 * br * (0.35 + 0.65 * a) * wd;
  VX.add();
  VX.column2(x, y0, H, hw * 3.4, col, (L ? 1 : 0.82) * a);
  const ph = (t * 1.6 + sd * 0.37) % 1;         // 빔을 타고 올라가는 빛 덩이
  VX.glow(x, H - len * ph, hw * 2.2, col, 0.5 * a * Math.sin(Math.PI * ph), 34);
  VX.norm();
  const n = Math.max(6, Math.round(len / 24));
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();                              // 심지
  for (let i = 0; i <= n; i++) {
    const y = H - len * i / n, off = (Math.sin(y * 0.045 + t * 34 + sd) + 0.6 * Math.sin(y * 0.11 - t * 51 + sd * 2)) * 0.8;
    if (i) ctx.lineTo(x + off, y); else ctx.moveTo(x + off, y);
  }
  ctx.lineWidth = (6.4 * a * br + 0.8) * wd; ctx.strokeStyle = rgba(col, 0.9 * a); ctx.stroke();
  ctx.lineWidth = (2.5 * a * br + 0.5) * wd; ctx.strokeStyle = `rgba(255,255,255,${(0.95 * a).toFixed(2)})`; ctx.stroke();
  ctx.beginPath();                              // 겉을 감도는 가는 가닥
  for (let i = 0; i <= n; i++) {
    const y = H - len * i / n, off = Math.sin(y * 0.031 - t * 11 + sd * 5) * hw * 0.8 + Math.sin(y * 0.083 + t * 23) * 1.2;
    if (i) ctx.lineTo(x + off, y); else ctx.moveTo(x + off, y);
  }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.12) : VX.mix(col, 0.5), 0.6 * a); ctx.stroke();
  if (od > 0) {                                // 과부하: 심지를 감아 오르는 두 가닥(굵기가 조금씩 달라짐), 빠르게 치솟는 빛 덩이, 옆으로 튀는 불티
    const m2 = Math.max(10, Math.round(len / 9));
    for (let s2 = 0; s2 < 2; s2++) {
      ctx.beginPath();
      for (let i = 0; i <= m2; i++) {
        const y = H - len * i / m2, am = hw * (0.3 + 0.6 * (0.5 + 0.5 * Math.sin(y * (s2 ? 0.011 : 0.016) + t * (s2 ? 3.1 : -4.3) + s2 * 2.4 + sd))), off = Math.sin(y * (s2 ? 0.043 : 0.061) - t * (s2 ? 19 : 27) + s2 * 2 + sd) * am;
        if (i) ctx.lineTo(x + off, y); else ctx.moveTo(x + off, y);
      }
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : '#ffffff', (L ? 0.7 : 0.6) * od * a); ctx.stroke();
    }
    VX.add();
    for (let j = 0; j < 3; j++) { const pj = (t * 2.6 + j / 3 + hash(sd + j) * 0.2) % 1; VX.glow(x, H - len * pj, hw * 1.7, col, 0.55 * od * a * Math.sin(Math.PI * pj), hw * 3); }
    VX.norm();
    for (let m = VX.rate(26 * od * a); m > 0; m--) {
      const y = H - len * Math.random(), sg = Math.random() < 0.5 ? -1 : 1;
      VX.spark(x + sg * hw * 0.5, y, sg * (50 + 90 * Math.random()), -30 - 40 * Math.random(), 0.18 + 0.2 * Math.random(), 0.8 + 0.8 * Math.random(), Math.random() < 0.5 ? hot : col, 60, 2.6, 1);
    }
  }
  VX.add(); hotSpot(x, H - 11, (12 + 2.5 * Math.sin(t * 29 + sd)) * (1 + 0.5 * od), col, a);
  if (stop != null) { const fl = 0.85 + 0.15 * Math.sin(t * 41 + sd); VX.glow(x, y0 - 2, hw * 2.6 * fl, col, 0.5 * a, hw * 1.8); hotSpot(x, y0, (5 + 2 * fl) * (0.6 + 0.4 * a), col, 0.85 * a); }   // 멈춘 끝: 빛이 적에게 빨려 든다
  VX.norm();
  const reach = (st.lanes + 0.5) * C.LW; let cnt = 0;
  for (const e of S.enemies) {                  // 닿는 자리
    if (e.dead || (stop != null ? e.y < y0 : e.y + e.r < y0) || e.y - e.r > H || Math.abs(e.x - x) > reach + e.r * 0.4) continue;   // 멈춘 빔은 멈춘 자리 아래의 적만
    if (++cnt > (od > 0 ? st.capBig : 6)) break;
    const fc = st.focus && e.fcB === owner ? Math.min(1, (e.fcN || 0) / 20) : 0, d = e.x - x;
    const cx = x + (d < -5 ? -5 : d > 5 ? 5 : d), cy = e.y + Math.min(e.r * 0.55, 16), fl = 0.8 + 0.2 * Math.sin(t * 53 + e.x);
    for (let m = VX.rate((7 + 12 * fc) * a); m > 0; m--) {
      const an = Math.PI * (0.05 + 0.9 * Math.random()), s = 70 + 130 * Math.random() + 80 * fc;
      VX.spark(cx, cy, Math.cos(an) * s, Math.sin(an) * s * 0.8 - 20, 0.16 + 0.22 * Math.random(), 1 + 0.9 * Math.random() + 0.5 * fc, Math.random() < 0.5 ? hot : col, 160, 2.5, Math.random() < 0.4 ? 1 : 2);
    }
    VX.add();
    if (fc > 0) VX.glow(cx, cy, 16 + 22 * fc, col, (0.3 + 0.45 * fc) * a * fl);
    hotSpot(cx, cy, (8 + 9 * fc) * fl, col, (0.8 + 0.2 * fc) * a);
    VX.norm();
    if (fc > 0.15) {                            // 초점이 쌓이면 눈부신 빛살이 길어진다
      const rl = (5 + 17 * fc) * fl, ro = t * 1.4 + e.x;
      ctx.beginPath();
      for (let j = 0; j < 4; j++) { const an = ro + j * Math.PI / 2, r1 = j % 2 ? rl * 0.55 : rl; ctx.moveTo(cx + Math.cos(an) * 2.5, cy + Math.sin(an) * 2.5); ctx.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1); }
      ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.15) : '#ffffff', (0.45 + 0.5 * fc) * a); ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// 용융선: 바닥에 달궈진 금. 막 지나갔을 때는 심지가 노랗게 밝고, 식을수록 주황 → 검붉은 색으로 어두워진다. 위로 아지랑이와 불티
const MP = new Float32Array(140);
function drawMelt(p, H) {
  const t = VX.t, F = fireCol(), L = VX.light, sd = p.sd * 97, len = H - p.y, D = (p.st && p.st.meltT) || 2;
  const al = Math.min(1, p.t / 0.5), heat = Math.max(0, Math.min(1, (p.t - 0.2) / (D - 0.2))), fl = 0.88 + 0.12 * Math.sin(t * 7 + sd);
  const n = Math.min(68, Math.max(8, Math.round(len / 18)));
  for (let i = 0; i <= n; i++) {
    const s = i / n, tp = Math.min(1, (1 - s) * 6, s * 10 + 0.3);
    MP[i * 2] = p.x + ((hash(sd + i * 1.7) - 0.5) * 10 * (hash(sd + i * 3.9) < 0.42 ? 1 : 0.2) + Math.sin(i * 0.8 + sd) * 1.8) * tp; MP[i * 2 + 1] = H - len * s;
  }
  const line = () => { ctx.beginPath(); ctx.moveTo(MP[0], MP[1]); for (let i = 1; i <= n; i++) ctx.lineTo(MP[i * 2], MP[i * 2 + 1]); };
  for (let m = VX.rate(1.5 + 4 * heat); m > 0; m--) {
    const i = Math.floor(Math.random() * n);
    VX.spark(MP[i * 2] + (Math.random() - 0.5) * 6, MP[i * 2 + 1], (Math.random() - 0.5) * 20, -20 - 34 * Math.random(), 0.5 + 0.5 * Math.random(), 0.8 + 0.9 * Math.random(), Math.random() < 0.5 ? F.e : F.y, -18, 0.6, 2);
  }
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  line(); ctx.lineWidth = 12; ctx.strokeStyle = F.s + ((L ? 0.1 : 0.26) * al).toFixed(3) + ')'; ctx.stroke();   // 그을음
  VX.add(); VX.column(p.x, p.y, H, 15 + 4 * fl, F.o, (L ? 0.5 : 0.42) * al * (0.3 + 0.7 * heat) * fl); VX.norm();
  line();
  for (let i = 2; i < n - 1; i += 3) {          // 옆으로 뻗은 잔금
    if (hash(sd + i * 4.9) < 0.4) continue;
    const side = hash(sd + i * 2.3) < 0.5 ? -1 : 1, l1 = 5 + 8 * hash(sd + i * 6.1);
    ctx.moveTo(MP[i * 2], MP[i * 2 + 1]); ctx.lineTo(MP[i * 2] + side * l1, MP[i * 2 + 1] - l1 * (0.3 + 0.8 * hash(sd + i)));
  }
  ctx.lineWidth = 3.6; ctx.strokeStyle = rgba(L ? '#8f1d0c' : '#b02a12', 0.9 * al); ctx.stroke();
  line();
  ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(F.o, al * Math.min(1, heat * 1.5) * fl); ctx.stroke();
  const hk = Math.max(0, Math.min(1, (heat - 0.3) / 0.5));
  if (hk > 0) { ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(L ? F.y : '#fff1c9', al * hk); ctx.stroke(); }
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 5; i++) {                 // 아지랑이: 금 위로 피어오르는 가는 물결
    const tt = t * 0.55 + hash(sd + i * 3.1), cyc = Math.floor(tt), ph = tt - cyc;
    const xx = p.x + (hash(sd + i * 5.3 + cyc * 1.9) - 0.5) * 16, yy = p.y + len * (0.06 + 0.88 * hash(sd + i * 7.7 + cyc * 2.7)) - ph * 22, w = 2.2 + 1.6 * ph, a = Math.sin(Math.PI * ph) * (L ? 0.55 : 0.45) * al * (0.35 + 0.65 * heat);
    if (a < 0.02) continue;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + w, yy - 4, xx, yy - 8); ctx.quadraticCurveTo(xx - w, yy - 12, xx, yy - 16);
    ctx.strokeStyle = rgba(F.o, a); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
// 증발: 짧은 섬광과 옅은 물결, 위로 흩어지며 깜빡이는 빛 알갱이
function drawVap(f, p) {
  const u = VX.ui(f), q = 1 - p, col = C.WEAPONS.laser.color, L = VX.light, hot = VX.hot(col), e = VX.ease(q);
  if (u.n) for (let i = 0; i < 12; i++) {
    const a = Math.random() * TAU, s = 25 + 95 * Math.random(), d = f.r * 0.6 * Math.random();
    VX.spark(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, Math.cos(a) * s, Math.sin(a) * s - 30, 0.45 + 0.55 * Math.random(), 1 + 1.4 * Math.random(), i % 3 ? (L ? hot : '#ffffff') : col, -70, 2.2, 2);
  }
  VX.add();
  VX.glow(f.x, f.y, f.r * (1.3 + 1.3 * e), col, 0.6 * p);
  hotSpot(f.x, f.y, f.r * (0.8 + 0.9 * e), col, p * p);
  VX.wave(f.x, f.y, f.r * (0.7 + 1.6 * e), col, 0.55 * VX.fade(q), q);
  VX.norm();
}
// 레이저 나무 연출 (T33g-그림) ----------------------------------------------------
const ICE_C = '#9fe4ff', ICE_L = '#2b8fc4';
const iceCol = () => VX.light ? ICE_L : ICE_C, iceEdge = () => VX.light ? '#15628c' : '#ffffff';
// 과부하 세기 0~1: 켜지면 0.12초에 부풀고 끝 0.3초에 가라앉는다 (피해는 core odOn 그대로)
function odLvl(w, st) {
  if (!st.od || !st.always || w.oc == null) return 0;
  const ph = w.oc - (C.LS.odCd - C.LS.odT);
  return ph < 0 ? 0 : Math.max(0, Math.min(1, ph / 0.12, (C.LS.odT - ph) / 0.3));
}
// 과부하 직전 0.9초: 무기 끝으로 빛 알갱이가 모여든다 (0~1)
function odCharge(w, st) {
  if (!st.od || !st.always || w.oc == null) return 0;
  const ph = w.oc - (C.LS.odCd - C.LS.odT);
  return ph < 0 && ph > -0.9 ? 1 + ph / 0.9 : 0;
}
function drawOdCharge(x, ch, col, sd) {
  const H = C.H, y = H - 12, L = VX.light;
  VX.add(); VX.glow(x, y, 10 + 18 * ch, col, (L ? 0.35 : 0.5) * ch); VX.norm();
  ctx.lineCap = 'round'; ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : VX.hot(col), 0.85); ctx.beginPath();
  for (let j = 0; j < 8; j++) {                 // 저마다 늦게 출발해 휘어 들어오는 알갱이와 짧은 꼬리
    const h1 = hash(sd + j * 3.3), u = (ch - 0.45 * h1) / 0.55; if (u <= 0 || u >= 1) continue;
    const a0 = -Math.PI * (0.08 + 0.84 * hash(sd + j * 1.7)), d0 = 34 + 26 * hash(sd + j * 5.9), e = VX.ease(u, 2), a = a0 + 0.6 * e * (h1 < 0.5 ? -1 : 1), d = d0 * (1 - e);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.8, tl = 3 + 7 * e, ux = Math.cos(a), uy = Math.sin(a) * 0.8;
    ctx.moveTo(px, py); ctx.lineTo(px + ux * tl, py + uy * tl);
  }
  ctx.stroke(); ctx.lineCap = 'butt';
}
// 과부하가 켜지는 순간: 받침에서 짧은 빛살이 흩어지고, 빛 머리가 빔을 타고 끝까지 치솟는다
function drawOdUp(f, p) {
  const H = C.H, q = 1 - p, T = q * f.d, L = VX.light, col = f.c, top = f.y0 == null ? 0 : f.y0, sd = f.x * 0.53;
  const u = Math.min(1, T / 0.22), fy = H - (H - top) * VX.ease(u, 2);
  if (VX.ui(f).n) for (let i = 0; i < 10; i++) { const a = -Math.PI * (0.1 + 0.8 * Math.random()), v = 90 + 120 * Math.random(); VX.spark(f.x, H - 12, Math.cos(a) * v, Math.sin(a) * v, 0.25 + 0.25 * Math.random(), 1 + Math.random(), Math.random() < 0.5 ? VX.hot(col) : col, 120, 2.4, 1); }
  VX.add();
  VX.column2(f.x, fy, H, 20 * p + 8, col, (L ? 0.5 : 0.42) * p);
  if (u < 1) { VX.glow(f.x, fy, 28, col, 0.75 * (1 - u * 0.5)); hotSpot(f.x, fy, 9, col, 0.9 * (1 - u * 0.4)); }
  VX.glow(f.x, H - 12, 30 + 24 * q, col, 0.65 * p);
  VX.norm();
  ctx.lineCap = 'round'; ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * (0.05 + 0.9 * (i + 0.7 * hash(sd + i * 3.7)) / 9), r0 = 12 + 22 * VX.ease(q), r1 = r0 + (8 + 16 * hash(sd + i * 1.3)) * p;
    ctx.moveTo(f.x + Math.cos(a) * r0, H - 12 + Math.sin(a) * r0); ctx.lineTo(f.x + Math.cos(a) * r1, H - 12 + Math.sin(a) * r1);
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : '#ffffff', 0.8 * p); ctx.stroke(); ctx.lineCap = 'butt';
}
// 궤도 거울: 쏜 레인 꼭대기에서 건너온 빛을 비스듬한 거울판이 받아 아래로 꺾는다. 판은 뒤집히듯 펼쳐지고 조금 흘러가며, 받는 순간 면을 스치는 빛과 반짝임
function drawMirror(f, p) {
  const q = 1 - p, T = q * f.d, L = VX.light, col = f.rb ? rainbowHex(1 + Math.floor(VX.t * 6) % 8) : f.c, ed = L ? VX.mix(col, -0.3) : '#ffffff';
  const dir = f.xs == null || Math.abs(f.xs - f.x) < 1 ? 1 : Math.sign(f.xs - f.x), mx = f.x - dir * 5 * q, my = (f.y0 || 20) + 1.5 * q;
  const op = VX.ease(Math.min(1, T / 0.06), 2), al = Math.min(1, p * 2.4);
  if (f.xs != null) {                           // 건너오는 빛줄기: 처음에 밝고 곧 가늘어지며 사라진다
    const a2 = Math.max(0, 1 - T / 0.16); if (a2 > 0) {
      const sx = f.xs, sy = 4;
      VX.add(); VX.glow(sx, sy, 14, col, 0.6 * a2); VX.norm();
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my);
      ctx.lineWidth = 5 * a2 + 1; ctx.strokeStyle = rgba(col, 0.35 * a2); ctx.stroke();
      ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(ed, 0.9 * a2); ctx.stroke(); ctx.lineCap = 'butt';
    }
  }
  VX.add(); VX.glow(mx, my, 24 + 6 * q, col, (L ? 0.4 : 0.55) * al); VX.norm();
  const w = 16, h = 4.2;
  ctx.save(); ctx.translate(mx, my); ctx.rotate(-dir * 0.62); ctx.scale(1, Math.max(0.08, op));
  ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w + 4, -h); ctx.lineTo(w - 4, -h); ctx.lineTo(w, 0); ctx.lineTo(w - 4, h); ctx.lineTo(-w + 4, h); ctx.closePath();
  ctx.fillStyle = rgba(col, (L ? 0.28 : 0.32) * al); ctx.fill();
  ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(ed, 0.9 * al); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-w + 4, -h); ctx.lineTo(w - 4, -h); ctx.lineWidth = 2.2; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.45) : col, 0.8 * al); ctx.stroke();   // 빛을 받는 면
  const sw = Math.min(1, T / 0.14); if (sw < 1) {          // 면을 스치는 빛
    const sx = -w + 2 * w * sw; ctx.beginPath(); ctx.moveTo(sx - 1.5, h); ctx.lineTo(sx + 2.5, -h);
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(L ? VX.hot(col) : '#ffffff', 0.9 * (1 - sw)); ctx.stroke();
  }
  ctx.restore(); ctx.lineJoin = 'miter';
  const tw = Math.max(0, 1 - Math.abs(T - 0.05) / 0.09);   // 받는 순간 반짝임
  if (tw > 0) m3Star(ctx, mx + dir * 7, my - 3, 9 * tw, L ? VX.mix(col, -0.2) : '#ffffff', tw);
}
// 냉기 겹: 빔이 닿는 아래쪽에 찬 기운이 서리고 서리 바늘이 돋는다. 겹이 늘수록 넓고 바늘이 많고, 풀릴 무렵 옅어진다
function drawChill(e) {
  const age = C.S.t - e.frT, al = Math.min(1, (C.LS.chW - age) / 0.8, age / 0.08); if (!(al > 0)) return;
  const n = Math.min(e.chs, C.LS.chN - 1), L = VX.light, col = iceCol(), sd = VX.ui(e).sd * 50, r = e.r;
  VX.add(); VX.glow(e.x, e.y + r * 0.85, r * (0.9 + 0.35 * n), L ? '#8fd3f2' : col, (L ? 0.55 : 0.4) * al, r * (0.45 + 0.15 * n)); VX.norm();   // 옅은 찬 기운
  ctx.lineCap = 'round'; ctx.beginPath();
  const m = 1 + 2 * n, spread = 0.35 + 0.35 * n;
  for (let j = 0; j < m; j++) {                 // 서리 바늘: 길이와 각도가 조금씩 다르고 끝 가까이 잔가지
    const a = Math.PI / 2 + (m > 1 ? (j / (m - 1) - 0.5) * 2 * spread : 0) + (hash(sd + j * 2.1) - 0.5) * 0.25, l = r * (0.22 + 0.2 * hash(sd + j * 4.7)) * (0.7 + 0.3 * n);
    const c = Math.cos(a), s = Math.sin(a), x0 = e.x + c * r * 0.92, y0 = e.y + s * r * 0.92, bx = x0 + c * l * 0.55, by = y0 + s * l * 0.55;
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + c * l, y0 + s * l);
    for (const g of [-0.8, 0.8]) { ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + g) * l * 0.35, by + Math.sin(a + g) * l * 0.35); }
  }
  ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(L ? ICE_L : '#e6f9ff', 0.9 * al); ctx.stroke(); ctx.lineCap = 'butt';
}
// 얼어붙는 순간: 테두리에서 서리 바늘(끝 가까이 잔가지)이 자라 나오고, 찬 김이 번졌다 사라진다. 바늘 끝 몇 곳이 반짝
function drawFrz(f, p) {
  const u = VX.ui(f), q = 1 - p, T = q * f.d, L = VX.light, col = iceCol(), sd = f.x * 0.131 + f.y * 0.071, g = VX.ease(Math.min(1, T / 0.2)), al = Math.min(1, p * 2.5);
  if (u.n) for (let i = 0; i < 9; i++) { const a = Math.random() * TAU, v = 20 + 45 * Math.random(); VX.spark(f.x + Math.cos(a) * f.r, f.y + Math.sin(a) * f.r, Math.cos(a) * v, Math.sin(a) * v - 10, 0.35 + 0.35 * Math.random(), 0.9 + 0.8 * Math.random(), L ? ICE_L : '#e6f9ff', 30, 2.5, 2); }
  VX.add(); VX.glow(f.x, f.y, f.r * (1.5 + 0.9 * VX.ease(q)), col, (L ? 0.3 : 0.42) * VX.fade(q)); VX.norm();
  ctx.lineCap = 'round'; ctx.beginPath();
  const N = 10, tips = [];
  for (let i = 0; i < N; i++) {
    const a = (i + 0.7 * hash(sd + i * 2.3)) / N * TAU, l = f.r * (0.4 + 0.5 * hash(sd + i * 5.1)) * g, r0 = f.r * 0.85;
    const c = Math.cos(a), s = Math.sin(a), x0 = f.x + c * r0, y0 = f.y + s * r0, bx = x0 + c * l * 0.5, by = y0 + s * l * 0.5;
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + c * l, y0 + s * l);
    for (const k of [-0.75, 0.75]) { ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + k) * l * 0.33, by + Math.sin(a + k) * l * 0.33); }
    if (hash(sd + i * 7.3) < 0.3) tips.push(x0 + c * l, y0 + s * l);
  }
  ctx.lineWidth = 2.6; ctx.strokeStyle = rgba(col, 0.35 * al); ctx.stroke();
  ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(iceEdge(), 0.9 * al); ctx.stroke(); ctx.lineCap = 'butt';
  const tw = Math.max(0, 1 - Math.abs(T - 0.22) / 0.12);
  for (let i = 0; i < tips.length; i += 2) m3Star(ctx, tips[i], tips[i + 1], 6 * tw, L ? ICE_L : '#ffffff', tw);
}
// 얼음 파편: 언 적의 얼음에 금이 번쩍 가고(얼음은 그대로), 저마다 다른 얼음 조각이 돌며 튀어 나가 느려지고 옅어진다. 가는 꼬리, 찬 김
function drawShat(f, p) {
  const u = VX.ui(f), T = f.d - Math.max(0, f.t), q = T / f.d, L = VX.light, col = iceCol(), ed = iceEdge(), sd = f.sd * 60, al = Math.max(0, 1 - q * q);
  if (u.n) for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, v = 40 + 80 * Math.random(); VX.spark(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v, 0.25 + 0.3 * Math.random(), 0.8 + 0.8 * Math.random(), L ? ICE_L : '#e6f9ff', 20, 3, 2); }
  if (T < 0.2) {                                // 얼음에 번지는 금
    const k = 1 - T / 0.2, gr = Math.min(1, T / 0.05);
    VX.add(); hotSpot(f.x, f.y, f.r * (0.5 + 0.4 * gr), col, 0.6 * k); VX.norm();
    ctx.beginPath();
    for (let j = 0; j < 4; j++) {
      const a = (j + 0.8 * hash(sd + j * 3.1)) / 4 * TAU; let x = f.x, y = f.y; ctx.moveTo(x, y);
      for (let s = 1; s <= 3; s++) { const b = a + (hash(sd + j * 7 + s) - 0.5) * 0.9, l = f.r * 0.42 * gr; x += Math.cos(b) * l; y += Math.sin(b) * l; ctx.lineTo(x, y); }
    }
    ctx.lineWidth = 1.3; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(ed, 0.95 * k); ctx.stroke(); ctx.lineJoin = 'miter';
  }
  VX.add(); VX.glow(f.x, f.y, f.r * 0.8 + f.R * 0.7 * VX.ease(q), col, (L ? 0.2 : 0.28) * VX.fade(q)); VX.norm();
  const pos = (i, t) => { const a = hash(sd + i * 2.7) * TAU, d = f.r * 0.5 + f.R * (0.55 + 0.45 * hash(sd + i * 5.3)) * (1 - Math.exp(-7 * t)); return [f.x + Math.cos(a) * d, f.y + Math.sin(a) * d]; };
  ctx.lineCap = 'round'; ctx.beginPath();
  for (let i = 0; i < 9; i++) { const a = pos(i, Math.max(0, T - 0.07)), b = pos(i, T); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(col, 0.4 * al); ctx.stroke(); ctx.lineCap = 'butt';
  for (let i = 0; i < 9; i++) {
    const [px, py] = pos(i, T), sz = 2.2 + 3 * hash(sd + i * 1.9), h1 = hash(sd + i * 8.3), h2 = hash(sd + i * 9.7), rot = h1 * TAU + T * (5 + 9 * h2) * (h2 < 0.5 ? -1 : 1);
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.beginPath();
    ctx.moveTo(sz * (1.1 + 0.5 * h2), 0); ctx.lineTo(-sz * 0.6, sz * (0.35 + 0.35 * h1)); ctx.lineTo(-sz * (0.3 + 0.4 * h1), -sz * 0.55); ctx.closePath();
    ctx.fillStyle = rgba(col, (L ? 0.4 : 0.45) * al); ctx.fill(); ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(ed, 0.9 * al); ctx.stroke(); ctx.restore();
    if (i < 2) { const tw = Math.max(0, 1 - Math.abs(T - 0.16 - i * 0.07) / 0.08); if (tw > 0) m3Star(ctx, px, py, 6 * tw, L ? ICE_L : '#ffffff', tw * al); }
  }
  ctx.lineJoin = 'miter';
}
// 위성 구체: 속이 빛나는 구체, 뒤로 갈수록 가늘고 옅은 궤적, 떨어져 나가는 빛 알갱이
function drawOrb(k, st, i, o, sz) {
  const S = C.S, col = st.color, L = VX.light, t = VX.t, r0 = 7 * sz, fl = 0.9 + 0.1 * Math.sin(t * 9 + i * 2.1 + k), N = 6;
  if (VX.rate(5)) VX.spark(o[0] + (Math.random() - 0.5) * r0, o[1] + (Math.random() - 0.5) * r0, (Math.random() - 0.5) * 24, (Math.random() - 0.5) * 24, 0.3 + 0.3 * Math.random(), 0.8 + 0.9 * Math.random(), L ? VX.hot(col) : VX.mix(col, 0.5), 0, 1, 2);
  MP[0] = o[0]; MP[1] = o[1];
  for (let j = 1; j <= N; j++) { const q = C.orbPos(k, st, i, S.t - j * 0.035, OPOS[4]); MP[j * 2] = q[0]; MP[j * 2 + 1] = q[1]; }
  VX.add();
  for (let M = N; M >= 3; M -= 3) {             // 궤적: 뒤로 갈수록 가늘고 옅어지는 줄기 (긴 것 위에 짧은 것을 겹친다)
    ctx.beginPath();
    for (let pass = 0; pass < 2; pass++) for (let n = 0; n <= M; n++) {
      const j = pass ? M - n : n, a = j ? j - 1 : 0, b = j ? j : 1, dx = MP[b * 2] - MP[a * 2], dy = MP[b * 2 + 1] - MP[a * 2 + 1], len = Math.hypot(dx, dy) || 1, w = r0 * 0.75 * (1 - j / M) * (pass ? -1 : 1);
      const x = MP[j * 2] - dy / len * w, y = MP[j * 2 + 1] + dx / len * w;
      if (pass || n) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fillStyle = rgba(col, L ? 0.26 : 0.2); ctx.fill();
  }
  VX.glow(o[0], o[1], r0 * 3.1 * fl, col, L ? 0.75 : 0.6);
  if (!L) VX.heat(o[0], o[1], r0 * 1.6, col, 1);
  VX.norm();
  if (L) {                                      // 밝은 테마: 유리구슬처럼
    ctx.beginPath(); ctx.arc(o[0], o[1], r0 * 0.86, 0, TAU); ctx.fillStyle = VX.mix(col, 0.2); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = VX.mix(col, -0.42); ctx.stroke();
    ctx.beginPath(); ctx.arc(o[0] - r0 * 0.2, o[1] - r0 * 0.22, r0 * 0.34, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill();
  }
}
// 펄스 (T33h-그림)
// 유성: 궤도를 벗어난 구체가 곧게 날아간다. 머리 쪽이 굵고 뒤로 가늘어지는 꼬리, 떨어져 나가는 빛 알갱이, 떠난 자리가 잠깐 빛남.
// 돌아올 때는 작고 옅은 빛으로 궤도에 스며든다 (돌아온 뒤에는 drawOrb)
function drawMeteor(w, k, st, mp) {
  const col = st.color, L = VX.light, m = w.mt, t = C.S.t, r0 = 7 * (st.orbSize || 1), hot = VX.hot(col);
  if (!mp[3]) {
    const dx = m.tx - m.x0, dy = m.ty - m.y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    const tl = Math.min(Math.hypot(mp[0] - m.x0, mp[1] - m.y0), 100), T = t - m.t0, hx = mp[0], hy = mp[1];
    for (let n = VX.rate(36); n > 0; n--) { const s = (Math.random() - 0.5) * r0 * 1.4; VX.spark(hx - ux * r0 + nx * s, hy - uy * r0 + ny * s, -ux * (30 + 50 * Math.random()) + nx * s * 6, -uy * (30 + 50 * Math.random()) + ny * s * 6, 0.25 + 0.3 * Math.random(), 0.8 + 0.8 * Math.random(), L ? hot : VX.mix(col, 0.5), 0, 2, 0); }
    VX.add();
    if (T < 0.16) VX.glow(m.x0, m.y0, 16 + 26 * T / 0.16, col, 0.6 * (1 - T / 0.16));   // 떠난 자리
    for (let pass = 0; pass < 2; pass++) {      // 꼬리: 겉 (넓고 옅게), 속 (가늘고 밝게). 끝이 조금 흔들린다
      const hw = r0 * (pass ? 0.42 : 1), ln = tl * (pass ? 0.62 : 1), wob = Math.sin(t * 23 + k) * r0 * 0.25 * (pass ? 0.5 : 1);
      const bx = hx - ux * ln + nx * wob, by = hy - uy * ln + ny * wob, cx = hx - ux * ln * 0.45, cy = hy - uy * ln * 0.45;
      ctx.beginPath(); ctx.moveTo(hx + nx * hw, hy + ny * hw);
      ctx.quadraticCurveTo(cx + nx * hw * 0.55, cy + ny * hw * 0.55, bx, by);
      ctx.quadraticCurveTo(cx - nx * hw * 0.55, cy - ny * hw * 0.55, hx - nx * hw, hy - ny * hw);
      ctx.arc(hx, hy, hw, Math.atan2(-ny, -nx), Math.atan2(ny, nx));
      ctx.fillStyle = rgba(pass ? hot : col, pass ? (L ? 0.5 : 0.6) : (L ? 0.3 : 0.26)); ctx.fill();
    }
    VX.glow(hx, hy, r0 * 3.2, col, L ? 0.75 : 0.65);
    if (!L) VX.heat(hx, hy, r0 * 1.5, col, 1);
    VX.norm();
    if (L) { ctx.beginPath(); ctx.arc(hx, hy, r0 * 0.86, 0, TAU); ctx.fillStyle = VX.mix(col, 0.2); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = VX.mix(col, -0.42); ctx.stroke(); }
    return;
  }
  const u = Math.min(1, (t - m.ta) / C.PL.mtB), al = 0.3 + 0.7 * u, sz = r0 * (0.55 + 0.45 * u), q1 = C.meteorPos(w, k, st, t - 0.06) || mp;
  const dx = mp[0] - q1[0], dy = mp[1] - q1[1], ln = Math.hypot(dx, dy);
  if (ln > 2) {                                 // 돌아오는 꼬리: 짧고 옅게, 뒤로 가늘어진다
    const nx = -dy / ln * sz * 0.6, ny = dx / ln * sz * 0.6;
    ctx.beginPath(); ctx.moveTo(mp[0] + nx, mp[1] + ny); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(mp[0] - nx, mp[1] - ny); ctx.closePath();
    ctx.fillStyle = rgba(col, (L ? 0.3 : 0.24) * al); ctx.fill();
  }
  VX.add(); VX.glow(mp[0], mp[1], sz * 3, col, (L ? 0.65 : 0.55) * al); VX.norm();
  if (L) { ctx.beginPath(); ctx.arc(mp[0], mp[1], sz * 0.86, 0, TAU); ctx.fillStyle = rgba(VX.mix(col, 0.2), al); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(VX.mix(col, -0.42), al); ctx.stroke(); }
}
// 유성이 부딪힘: 번쩍임, 온 원으로 퍼지다 얇아지는 물결, 날아온 쪽 앞으로 쏠려 뻗는 빛 조각과 불티
function drawMtBoom(f, p) {
  const u = VX.ui(f), T = f.d * (1 - p), q = 1 - p, R = f.r, col = f.c, L = VX.light, hot = VX.hot(col), a0 = f.a == null ? -Math.PI / 2 : f.a, sd = u.sd * 53;
  if (u.n) for (let i = 0; i < 14; i++) {
    const a = a0 + (i < 9 ? (Math.random() - 0.5) * 1.8 : Math.random() * TAU), s = R * (2.2 + 3 * Math.random());
    VX.spark(f.x, f.y, Math.cos(a) * s, Math.sin(a) * s, 0.22 + 0.3 * Math.random(), 1 + Math.random(), i % 3 ? hot : col, 0, 4, i < 6 ? 1 : 2);
  }
  VX.add();
  const tf = T / 0.12;
  if (tf < 1) VX.heat(f.x, f.y, R * (0.22 + 0.3 * tf), col, (1 - tf) * (L ? 0.7 : 1));
  VX.glow(f.x, f.y, R * (0.5 + 0.5 * VX.ease(q)), col, (L ? 0.5 : 0.45) * VX.fade(q));
  const uw = T / 0.26;
  if (uw < 1) VX.wave(f.x, f.y, R * (0.15 + 0.85 * VX.ease(uw, 3)), col, 0.7 * VX.fade(uw) * VX.fade(uw), 0.4 + 0.6 * uw);   // 빠르게 퍼지며 곧 사라지는 물결
  VX.norm();
  const g = VX.ease(Math.min(1, T / 0.32), 2);
  ctx.lineCap = 'round'; ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const h1 = hash(sd + i * 2.3), h2 = hash(sd + i * 5.7), fw = i < 7, a = a0 + (fw ? (h1 - 0.5) * 1.9 : Math.PI + (h1 - 0.5) * 2.6), l = R * (fw ? 0.55 + 0.65 * h2 : 0.3 + 0.3 * h2);
    const r1 = R * 0.12 + l * g, r0 = Math.max(R * 0.1, r1 - l * (0.5 - 0.3 * g)), c = Math.cos(a), s = Math.sin(a);
    ctx.moveTo(f.x + c * r0, f.y + s * r0); ctx.lineTo(f.x + c * r1, f.y + s * r1);
  }
  ctx.lineWidth = 2.2 * p + 0.4; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : hot, 0.85 * Math.min(1, p * 1.6)); ctx.stroke(); ctx.lineCap = 'butt';
}
// 붕괴: 역장이 오그라드는 동안 빛줄기가 소용돌이치며 한 점으로 빨려 들고 (들어갈수록 빠르고 짧게), 그 점이 어둡게 짙어지며 둘레가 밝게 떤다
function drawGather(x, y, st, w) {
  const g = Math.max(0, Math.min(1, 1 - (w.clc || 0) / C.PL.clG)), col = st.color, L = VX.light, hot = VX.hot(col), t = VX.t, R0 = C.PL.clR * 1.15, sd = x * 0.37 + 3;
  VX.add();
  VX.glow(x, y, 30 + 90 * (1 - g), col, 0.2 + 0.5 * g);
  VX.wave(x, y, C.PL.clR * (1.9 - 1.6 * VX.ease(g)), col, 0.55 * Math.sin(Math.PI * Math.min(1, g * 1.15)), 0.5);
  VX.wave(x, y, C.PL.clR * (1.35 - 1.2 * VX.ease(g, 2)), col, 0.35 * Math.sin(Math.PI * Math.min(1, g * 1.05)), 0.8);   // 안쪽에서 한 겹 더 오그라듦 (사용자 2026-12-10: 더 큰 붕괴)
  VX.norm();
  ctx.lineCap = 'round';
  const c2 = L ? VX.mix(col, -0.25) : hot;
  for (let i = 0; i < 18; i++) {
    const h1 = hash(sd + i * 3.3), ph = (t * (1.1 + 0.7 * h1) + hash(sd + i * 1.9)) % 1, e = ph * ph, rr = 4 + R0 * (1 - e) * (0.65 + 0.35 * hash(sd + i * 7.1));
    const a = hash(sd + i * 5.3) * TAU + e * 2.2, a2 = a - 0.32 * (1 - 0.5 * e), r2 = rr * (1.18 + 0.08 * h1), al = Math.sin(Math.PI * Math.pow(ph, 1.6)) * Math.min(1, g * 2.5) * (L ? 0.8 : 0.7);
    if (al < 0.03) continue;
    const mx = x + Math.cos((a + a2) / 2) * rr * 1.12, my = y + Math.sin((a + a2) / 2) * rr * 1.12;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a2) * r2, y + Math.sin(a2) * r2); ctx.quadraticCurveTo(mx, my, x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    ctx.lineWidth = 5 * (1 - 0.5 * e); ctx.strokeStyle = rgba(col, al * 0.3); ctx.stroke();
    ctx.lineWidth = 1.8 * (1 - 0.4 * e); ctx.strokeStyle = rgba(c2, al); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  const cr = 3 + 11 * g, fl = 0.75 + 0.25 * Math.sin(t * 41 + sd);
  ctx.beginPath(); ctx.arc(x, y, cr, 0, TAU); ctx.fillStyle = rgba(L ? VX.mix(col, -0.6) : '#061014', 0.8 * g); ctx.fill();
  ctx.lineWidth = 1.2 + 1.2 * g; ctx.strokeStyle = rgba(c2, 0.95 * g * fl); ctx.stroke();
}
// 붕괴가 터짐: 한 점이 번쩍 터지고, 온 원 충격파와 늦게 따라오는 옅은 물결, 사방으로 흩어지는 빛줄기
function drawClBoom(f, p) {
  const u = VX.ui(f), T = f.d * (1 - p), R = f.r, col = f.c, L = VX.light, hot = VX.hot(col), sd = u.sd * 67;
  if (u.n) for (let i = 0; i < 28; i++) {
    const a = (i + Math.random()) / 28 * TAU, s = R * (2.2 + 2.6 * Math.random());
    VX.spark(f.x + Math.cos(a) * 4, f.y + Math.sin(a) * 4, Math.cos(a) * s, Math.sin(a) * s, 0.25 + 0.35 * Math.random(), 1 + 1.2 * Math.random(), i % 3 ? hot : col, 0, 4, i % 2 ? 1 : 2);
  }
  VX.add();
  const tc = T / 0.14;
  if (tc < 1) VX.heat(f.x, f.y, 20 + 80 * VX.ease(tc), col, 1 - tc);
  const u3 = (T - 0.05) / 0.75;
  if (u3 > 0 && u3 < 1) VX.wave(f.x, f.y, R * (0.2 + 1.35 * VX.ease(u3, 2)), col, 0.4 * VX.fade(u3), 0.7);   // 멀리까지 퍼지는 큰 물결 (사용자 2026-12-10: 더 큰 붕괴)
  VX.glow(f.x, f.y, R * (0.45 + 0.75 * VX.ease(T / f.d)), col, (L ? 0.5 : 0.45) * VX.fade(T / f.d));
  const um = T / 0.45;
  if (um < 1) VX.wave(f.x, f.y, R * (0.06 + 1.04 * VX.ease(um, 4)), col, 0.9 * VX.fade(um), um);
  const u2 = (T - 0.1) / 0.5;
  if (u2 > 0 && u2 < 1) VX.wave(f.x, f.y, R * (0.05 + 0.72 * VX.ease(u2, 2.4)), col, 0.28 * VX.fade(u2), 1);
  VX.norm();
  const g = VX.ease(Math.min(1, T / 0.36), 3);
  ctx.lineCap = 'round'; ctx.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = (i + 0.8 * hash(sd + i * 2.9)) / 18 * TAU, l = R * (0.22 + 0.35 * hash(sd + i * 6.1)), r1 = R * 0.08 + R * (0.55 + 0.55 * hash(sd + i * 4.3)) * g, r0 = Math.max(R * 0.06, r1 - l * (1 - 0.65 * g));
    ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0); ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1);
  }
  ctx.lineWidth = 2.6 * p + 0.5; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : hot, 0.85 * Math.min(1, p * 1.8)); ctx.stroke(); ctx.lineCap = 'butt';
}
// 반중력 (액티브, 사용자 2026-12-12): 펄스 범위가 단단한 공처럼 '탁' 튀어 나감. 범위의 막이 잠깐 밝고 두꺼워졌다가 바깥으로 밀려 나가며 얇아지고,
//   늦고 옅은 물결이 뒤따르며, 막 둘레에서 바깥으로 빛 알갱이가 튄다 (길이·빠르기가 저마다 다르다)
function drawAgBrk(f, p) {
  const u = VX.ui(f), q = 1 - p, T = q * f.d, col = f.c, L = VX.light, hot = VX.hot(col), R = f.r;
  if (u.n) for (let i = 0; i < 18; i++) { const a = Math.PI * (1.06 + 0.88 * Math.random()), rr = R * (0.9 + 0.15 * Math.random()), v = 160 + 280 * Math.random(); VX.spark(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr, Math.cos(a) * v, Math.sin(a) * v, 0.25 + 0.3 * Math.random(), 0.8 + 1.1 * Math.random(), i % 3 ? hot : col, 0, 3, i % 4 ? 1 : 2); }
  VX.add();
  if (T < 0.14) VX.glow(f.x, f.y, R * 1.05, col, (L ? 0.3 : 0.4) * (1 - T / 0.14));
  for (let k = 0; k < 2; k++) { const v = (T - k * 0.09) / 0.42; if (v > 0 && v < 1) VX.wave(f.x, f.y, R * (1 + (k ? 0.22 : 0.42) * VX.ease(v, 3)), col, (k ? 0.32 : 0.75) * VX.fade(v), 0.15 + 0.7 * v, true); }
  VX.norm();
  const v = T / 0.32; if (v >= 1) return;
  const rr = R * (1 + 0.36 * VX.ease(v, 3)), sd = u.sd * 29, n = 18;   // 밀려 나가는 막 선: 조각마다 밝기가 조금씩 다르다
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI + Math.PI * i / n, a1 = a0 + Math.PI / n, b = 0.6 + 0.4 * hash(sd + i);
    ctx.beginPath(); ctx.arc(f.x, f.y, rr + (hash(sd + i * 3) - 0.5) * 3 * v, a0, a1);
    ctx.lineWidth = 3.4 * (1 - v) + 0.5; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : hot, 0.9 * b * (1 - v)); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
// 반중력 당구: 부딪힌 자리에서 밀려 가는 쪽으로 빛 알갱이가 튀고, 납작한 빛이 번졌다 사라지며, 부딪힌 면에 짧은 물마루. 세게 부딪힐수록 크고 많다 (f.p)
function drawAgBump(f, p) {
  const u = VX.ui(f), q = 1 - p, a0 = Math.atan2(f.uy || 0, f.ux || 1), col = f.c, L = VX.light, hot = VX.hot(col), sd = u.sd * 37, s = 0.45 + 0.55 * (f.p == null ? 1 : f.p);
  if (u.n) for (let i = 0, m = Math.round(3 + 5 * s); i < m; i++) { const a = a0 + (Math.random() - 0.5) * 1.6, v = (120 + 160 * Math.random()) * s; VX.spark(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v, 0.2 + 0.2 * Math.random(), 0.8 + 0.8 * Math.random(), i % 3 ? hot : col, 0, 4, 2); }
  VX.add();
  if (q < 0.5) VX.glow(f.x + Math.cos(a0) * 4, f.y + Math.sin(a0) * 4, (12 + 14 * q) * s, col, 0.6 * (1 - q / 0.5), 10 * s);
  VX.norm();
  const fd = VX.fade(q), rr = (8 + 16 * VX.ease(q, 2)) * s, sp = 0.55 + 0.3 * hash(sd), tw = (hash(sd + 3) - 0.5) * 0.4;
  ctx.beginPath(); ctx.arc(f.x - Math.cos(a0) * 6, f.y - Math.sin(a0) * 6, rr, a0 - sp + tw, a0 + sp + tw);
  ctx.lineWidth = 2.2 * fd * s + 0.3; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : hot, 0.85 * fd); ctx.stroke(); ctx.lineCap = 'butt';
}
// 반중력에 날아가는 적: 온 쪽으로 꼬리 세 가닥 (빠를수록 길고, 서면 짧아지며 사라짐)
function drawAgMark(w, st) {
  const S = C.S, col = st.color, L = VX.light, t = S.t, c2 = L ? VX.mix(col, -0.3) : VX.hot(col);
  ctx.lineCap = 'round'; ctx.beginPath();
  for (const e of S.enemies) {
    if (e.dead || e.agW !== w || !(t - e.agS < 0.25)) continue;
    const kk = (1 - (t - e.agS) / 0.25) * Math.min(1, (e.agV || 0) / 400), a = e.agA || 0, cx = Math.cos(a), cy = Math.sin(a), nx = -cy, ny = cx;
    if (kk < 0.05) continue;
    for (const o of [-0.45, 0.1, 0.55]) { const bx = e.x + nx * o * e.r - cx * e.r * 0.9, by = e.y + ny * o * e.r - cy * e.r * 0.9, l = (18 + 16 * Math.abs(o)) * kk; ctx.moveTo(bx, by); ctx.lineTo(bx - cx * l, by - cy * l); }
  }
  ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(c2, 0.7); ctx.stroke(); ctx.lineCap = 'butt';
}
// 보루 (사용자 2026-12-11): 완충막 · 방호막. 펄스 범위의 반원 막. 가장자리 띠는 옅고, 막 선은 밝은 곳과 옅은 곳이 고르지 않게 천천히 흐른다.
//   방호막이면 막이 두 겹으로 짙어지고, 남은 양이 줄수록 금이 늘며 (자리는 무기마다 고정), 깨진 뒤에는 양쪽 밑에서 막이 다시 차올라 꼭대기에서 만난다
function drawBuffer(x, R, st, w, k) {
  const col = st.color, t = VX.t, L = VX.light, hot = VX.hot(col), H = C.H, gd = !!st.gd, f = w.gdF == null ? 1 : w.gdF, br = gd && w.gdB, sd = k * 13.7 + 3;
  const shell = gd ? (br ? 0 : 0.55 + 0.45 * f) : 0;
  VX.add(); VX.wave(x, H, R, col, (L ? 0.22 : 0.18) + 0.22 * shell, 0.12, true); VX.norm();
  const a0 = br ? Math.PI : Math.PI, a1 = TAU, segs = 28;
  const line = (rr, w0, al, from, to) => {       // 고르지 않은 밝기의 막 선 (조각마다 밝기가 천천히 흐른다)
    for (let i = 0; i < segs; i++) {
      const s0 = a0 + (a1 - a0) * i / segs, s1 = s0 + (a1 - a0) / segs; if (s1 < from || s0 > to) continue;
      const b = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 0.7 + sd));
      ctx.beginPath(); ctx.arc(x, H, rr, Math.max(s0, from), Math.min(s1, to)); ctx.lineWidth = w0; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.25) : hot, al * b); ctx.stroke();
    }
  };
  if (!br) {
    const hk = gd && GDH[k] != null && t >= GDH[k] ? Math.max(0, 1 - (t - GDH[k]) / 0.4) : 0;   // 막 대신 받은 직후: 막과 금이 잠깐 밝아짐
    line(R, 1.3 + 1.2 * shell + 0.5 * hk, 0.55 + 0.3 * shell + 0.3 * hk, Math.PI, TAU);
    if (gd) line(R - 5, 1, 0.35 * shell, Math.PI, TAU);
    if (gd && f < 0.88) gdCracks(x, H, R, (0.88 - f) / 0.88, sd, col, L, hk);
  } else {                                         // 깨진 막이 다시 차오름: 양쪽 밑에서 위로
    const h = Math.PI / 2 * f;
    line(R, 1.2, 0.5, Math.PI, Math.PI + h); line(R, 1.2, 0.5, TAU - h, TAU);
    for (const a of [Math.PI + h, TAU - h]) { VX.add(); VX.glow(x + Math.cos(a) * R, H + Math.sin(a) * R, 9, col, 0.6); VX.norm(); }
    ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.arc(x, H, R, Math.PI + h, TAU - h); ctx.lineWidth = 1; ctx.strokeStyle = rgba(col, 0.25); ctx.stroke(); ctx.setLineDash([]);
  }
}
// 방호막의 금 (dm 0~1: 닳은 정도). 막 선에서 안쪽으로 가늘게 꺾이며 뻗는다. 자리는 무기마다 고정이고 막 위에 고르게 흩어져,
//   닳을수록 같은 자리의 금이 길어지고 새 금이 는다. 많이 닳으면 짧은 곁금 (hk: 막이 대신 받은 직후 잠깐 밝아짐)
const GDH = [];   // 무기 칸마다 방호막이 마지막으로 대신 받은 때 (VX.t)
function gdCracks(x, H, R, dm, sd, col, L, hk) {
  const n = Math.min(7, Math.ceil(dm * 7.5));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = Math.PI + Math.PI * (0.1 + 0.8 * ((hash(sd) + i * 0.618 + 0.06 * hash(sd + i * 4.7)) % 1)), l = (10 + 14 * hash(sd + i * 2.3)) * (0.6 + 0.8 * dm);
    let b = a, px = x + Math.cos(a) * R, py = H + Math.sin(a) * R; ctx.moveTo(px, py);
    for (let j = 1; j <= 3; j++) {
      b += (hash(sd + i * 9.1 + j) - 0.5) * 0.12; const rr = R - l * j / 3; px = x + Math.cos(b) * rr; py = H + Math.sin(b) * rr; ctx.lineTo(px, py);
      if (j === 1 && dm > 0.45) { const s = hash(sd + i * 3.9) < 0.5 ? -1 : 1, bl = l * 0.4 * Math.min(1, (dm - 0.45) / 0.3); ctx.lineTo(x + Math.cos(b + s * 0.07) * (rr - bl), H + Math.sin(b + s * 0.07) * (rr - bl)); ctx.moveTo(px, py); }
    }
  }
  ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.45) : '#ffffff', 0.8 + 0.2 * hk); ctx.stroke();
}
// 막을 뚫고 들어온 적: 들어온 자리에서 막을 따라 양쪽으로 잔물결이 퍼져 나가며 잦아든다 (보스면 조금 크게). 들어온 자리에 작은 물결
function drawBfRip(f, p) {
  const q = 1 - p, T = q * f.d, col = f.c, L = VX.light, H = C.H, R = f.r, fa = f.a < 0 ? f.a + TAU : f.a;   // atan2 는 -π~0, 막은 π~2π
  const A = (f.big ? 4.5 : 3) * Math.pow(1 - q, 0.8), wd = f.big ? 0.16 : 0.12, tw = T * 1.7, ink = L ? VX.mix(col, -0.3) : VX.hot(col);
  ctx.beginPath();
  for (const s of tw < 0.02 ? [1] : [-1, 1]) {
    const c = fa + s * tw, e = Math.min(1, (c - Math.PI) / 0.2, (TAU - c) / 0.2); if (e <= 0) continue;   // 막 끝에 닿으면 옅어짐
    const s0 = Math.max(Math.PI, c - 2.6 * wd), s1 = Math.min(TAU, c + 2.6 * wd);
    for (let i = 0; i <= 16; i++) {
      const th = s0 + (s1 - s0) * i / 16, z = (th - c) / wd, rr = R + A * e * Math.exp(-z * z * 0.6) * Math.cos(z * 2.4 - s * T * 9);
      const px = f.cx + Math.cos(th) * rr, py = H + Math.sin(th) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
  }
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(ink, 0.85 * (1 - q)); ctx.stroke();
  if (q < 0.5) { const v = q / 0.5; VX.add(); VX.wave(f.x, f.y, 6 + 18 * VX.ease(v, 2), col, 0.6 * (1 - v), 0.4 + 0.5 * v); VX.norm(); }
}
// 방호막이 대신 받음: 닿은 자리에 납작한 빛, 막 전체가 잠깐 밝아지고 금도 조금 밝아짐 (drawBuffer 가 GDH 로)
function drawGdHit(f, p) {
  const q = 1 - p, col = f.c, H = C.H, k = Math.floor(f.cx / C.LW), t0 = VX.t - q * f.d;
  if (GDH[k] == null || GDH[k] < t0 - 0.02 || GDH[k] > VX.t) GDH[k] = t0;
  VX.add();
  VX.glow(f.x, H - 6, 18 + 12 * q, col, 0.75 * (1 - q), 8);
  VX.wave(f.cx, H, f.r, col, 0.6 * (1 - q), 0.15, true);
  VX.norm();
}
// 방호막이 깨짐: 막 선이 잠깐 하얗게 번쩍이고, 막 조각 (작은 세모)이 바깥으로 튀며 돌다 떨어지고, 퍼지는 물결
function drawGdBrk(f, p) {
  const u = VX.ui(f), q = 1 - p, T = q * f.d, col = f.c, L = VX.light, H = C.H, sd = u.sd * 53;
  if (u.n) for (let i = 0; i < 20; i++) { const a = Math.PI + Math.PI * Math.random(), v = 100 + 170 * Math.random(); VX.spark(f.x + Math.cos(a) * f.r, H + Math.sin(a) * f.r, Math.cos(a) * v, Math.sin(a) * v, 0.3 + 0.3 * Math.random(), 0.8 + 0.8 * Math.random(), VX.hot(col), 120, 2, 1); }
  if (T < 0.15) { const k = 1 - T / 0.15; ctx.beginPath(); ctx.arc(f.x, H, f.r, Math.PI, TAU); ctx.lineWidth = 2; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : '#ffffff', 0.9 * k); ctx.stroke(); }
  VX.add(); const v = T / 0.55; if (v < 1) VX.wave(f.x, H, f.r * (1 + 0.45 * VX.ease(v, 2)), col, 0.85 * VX.fade(v), 0.3 + 0.6 * v, true); VX.norm();
  for (let i = 0; i < 28; i++) {
    const a = Math.PI + Math.PI * (i + 0.6 * hash(sd + i)) / 28, sp = 70 + 130 * hash(sd + i * 3.1), d = sp * T, g = 160 * T * T, rot = hash(sd + i * 5.3) * 6 + T * (hash(sd + i * 7.7) - 0.5) * 14, sz = 3 + 3.5 * hash(sd + i * 2.1), al = Math.max(0, 1 - q * 1.15);
    const px = f.x + Math.cos(a) * (f.r + d), py = H + Math.sin(a) * (f.r + d) + g;
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.beginPath(); ctx.moveTo(-sz, sz * 0.5); ctx.lineTo(sz, 0); ctx.lineTo(-sz * 0.2, -sz * 0.7); ctx.closePath();
    ctx.fillStyle = rgba(col, 0.4 * al); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.35) : VX.hot(col), 0.9 * al); ctx.stroke(); ctx.restore();
  }
}
// 방호막이 다 참: 막이 밑에서 꼭대기로 한 번 빛난다
function drawGdUp(f, p) { const q = 1 - p; VX.add(); VX.wave(f.x, C.H, f.r, f.c, 0.6 * Math.sin(Math.PI * q), 0.12, true); VX.norm(); }
// 시간 왜곡: 무기 자리에서 퍼지는 시간 물결. 물마루에는 시계 눈금처럼 짧은 금이 줄지어 서고 (길고 짧은 것이 번갈아, 물결과 함께 천천히 돈다),
//   그 뒤로 옅은 띠가 따른다. 다 퍼지면 옅어지며 사라진다
function drawTwv(f, p) {
  const T = (1 - p) * f.d, D = C.PL.twD, u = Math.min(1, T / D), r = f.r * VX.ease(u, 2), al = u < 1 ? 1 : Math.max(0, 1 - (T - D) / (f.d - D)), col = f.c, L = VX.light, H = C.H, ink = L ? VX.mix(col, -0.35) : VX.lerp(col, '#ffffff', 0.45);
  if (r < 4 || al <= 0) return;
  VX.add(); VX.wave(f.x, H, r, col, 0.4 * al, 0.25, true); VX.norm();
  ctx.beginPath(); ctx.arc(f.x, H, r, Math.PI, TAU); ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(ink, 0.8 * al); ctx.stroke();
  const n = 30, rot = u * 0.35 + (f.sd || 0);
  ctx.beginPath();
  for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * ((i + rot) % n) / n, l = i % 5 === 0 ? 9 : 4; ctx.moveTo(f.x + Math.cos(a) * r, H + Math.sin(a) * r); ctx.lineTo(f.x + Math.cos(a) * (r - l), H + Math.sin(a) * (r - l)); }
  ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(ink, 0.75 * al); ctx.stroke();
}
// 시간 왜곡이 걸린 보스: 머리 위 작은 시계 (바늘이 아주 느리게 돈다, 끝날 무렵 옅어짐)
function drawTwBoss(st) {
  const S = C.S, t = S.t, col = st.color, L = VX.light, ink = L ? VX.mix(col, -0.35) : VX.lerp(col, '#ffffff', 0.4);
  for (const e of S.enemies) {
    if (e.dead || !e.boss || !(e.twU > t)) continue;
    const a = Math.min(1, (e.twU - t) / 0.6), cx = e.x, cy = e.y - e.r - 14;
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, TAU); ctx.fillStyle = rgba(col, 0.18 * a); ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(ink, 0.85 * a); ctx.stroke();
    const h = t * 0.6, m = t * 2.2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(h) * 3.5, cy - Math.cos(h) * 3.5); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.sin(m) * 5.5, cy - Math.cos(m) * 5.5);
    ctx.lineCap = 'round'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.lineCap = 'butt';
  }
}
// 물결: 위로 퍼져 나가는 고리. 물마루 하나 뒤에 옅은 물마루가 따르고, 물마루 선은 밝은 곳과 옅은 곳이 고르지 않으며 반짝임이 미끄러진다. 멀어질수록 옅어진다.
// 되울림 (사용자 2026-12-10): 전장 위 끝에서 튕겨 나온 파동. 거울에 비친 자리 (x, -H) 에서 아래로 퍼지는 고리 (아래로 볼록), 조금 더 하얗고, 튕기는 자리에 잠깐 빛
function drawRip(p) {
  if (p.dl > 0) return;
  const back = p.back, cy = back ? -p.y : p.y, d = back ? 2 * p.R - p.r - p.r0 : p.r - p.r0, u = Math.max(0, Math.min(1, d / Math.max(1, p.R - p.r0)));
  const al = (back ? 0.66 : 0.75) * (1 - 0.55 * u) * (back ? 1 : Math.min(1, d / 28));
  if (!(al > 0.02)) return;
  const L = VX.light, base = p.c, hot = VX.hot(base), col = back ? VX.lerp(base, hot, 0.35) : base, sd = (p.sd || 0) * 71, t = VX.t, rr = p.r * 0.985;
  const sv = back ? Math.asin(Math.min(1, p.y / Math.max(1, rr))) : 0, a0 = back ? sv : Math.PI, a1 = back ? Math.PI - sv : TAU;   // 나가는 고리는 위쪽 반, 튕긴 고리는 아래쪽에서 전장 안에 든 몫만
  if (back && p.r - p.R < 70) { const k = 1 - (p.r - p.R) / 70; VX.add(); VX.glow(p.x, 0, 40 + 60 * (1 - k), col, 0.55 * k, 12); VX.norm(); }   // 벽에 부딪힌 자리
  // 옅은 띠: 큰 고리를 빛 번짐 그림으로 그리면 화면만 한 상자를 통째로 칠해 무겁다 (펄스 팀 한 프레임의 절반). 띠 자리만 칠하는 호 몇 줄로 (안쪽일수록 넓고 옅게)
  const bw = Math.min(34, 10 + (back ? 2 * p.R - p.r : p.r) * 0.05);
  VX.add();
  for (const k of [1, 0.62, 0.36, 0.16]) { ctx.beginPath(); ctx.arc(p.x, cy, Math.max(1, rr - bw * k * 0.5), a0, a1); ctx.lineWidth = bw * k; ctx.strokeStyle = rgba(col, al * (L ? 0.09 : 0.1)); ctx.stroke(); }   // 바깥 끝을 같이 쓰는 띠를 겹쳐 물마루 쪽이 짙다
  ctx.beginPath(); ctx.arc(p.x, cy, Math.max(1, rr - 17), a0, a1); ctx.lineWidth = 6; ctx.strokeStyle = rgba(col, al * 0.1); ctx.stroke();   // 뒤따르는 옅은 물마루
  VX.norm();
  const gr = ctx.createLinearGradient(p.x - rr, 0, p.x + rr, 0), lc = L ? VX.mix(base, -0.3) : hot;
  for (let i = 0; i <= 4; i++) gr.addColorStop(i / 4, rgba(lc, al * (0.25 + 0.6 * hash(sd + i * 3.7 + (back ? 9 : 0)))));
  ctx.beginPath(); ctx.arc(p.x, cy, rr, a0, a1); ctx.lineWidth = 1.4; ctx.strokeStyle = gr; ctx.stroke();
  ctx.lineCap = 'round'; ctx.beginPath();
  for (let i = 0; i < 4; i++) {                 // 물마루를 따라 미끄러지는 반짝임
    const h1 = hash(sd + i * 5.1), h2 = hash(sd + i * 8.3), v = ((h1 + t * 0.05 * (h2 - 0.5)) % 1 + 1) % 1, a = a0 + (a1 - a0) * (0.08 + 0.84 * v), tw = 0.5 + 0.5 * Math.sin(t * (5 + 4 * h2) + i * 2.3), sp = 0.03 + 0.04 * tw;
    ctx.moveTo(p.x + Math.cos(a - sp) * rr, cy + Math.sin(a - sp) * rr); ctx.arc(p.x, cy, rr, a - sp, a + sp);
  }
  ctx.lineWidth = 2.4; ctx.strokeStyle = rgba(L ? VX.mix(base, -0.35) : '#ffffff', 0.8 * al); ctx.stroke(); ctx.lineCap = 'butt';
}
// 공명: 파동이 나갈 때 구체가 잠깐 부풀고, 작은 물결이 온 원으로 퍼진다. 물마루는 끊긴 호 세 조각 (자리와 길이가 저마다 다르고 조금 돈다)
function drawPulseSm(f, p) {
  const u = VX.ui(f), q = 1 - p, T = q * f.d, col = f.c, L = VX.light, hot = VX.hot(col), sd = u.sd * 41, rr = f.r * (0.18 + 0.82 * VX.ease(q, 3)), fd = VX.fade(q), al = Math.min(1, T / 0.03);
  if (u.n) for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, v = f.r * (2 + Math.random()); VX.spark(f.x + Math.cos(a) * 6, f.y + Math.sin(a) * 6, Math.cos(a) * v, Math.sin(a) * v, 0.2 + 0.15 * Math.random(), 0.9 + 0.6 * Math.random(), hot, 0, 4, 2); }
  VX.add();
  if (T < 0.12) VX.glow(f.x, f.y, 12 + 10 * T / 0.12, col, 0.75 * (1 - T / 0.12));
  VX.wave(f.x, f.y, rr, col, 0.6 * fd * al, 0.3 + 0.7 * q);
  VX.norm();
  ctx.beginPath();
  const sp = (hash(sd + 9) - 0.5) * 1.4 * q;
  for (let i = 0; i < 3; i++) { const a0 = (i + 0.6 * hash(sd + i * 3.1)) / 3 * TAU + sp, a1 = a0 + TAU / 3 * (0.45 + 0.4 * hash(sd + i * 7.7)); ctx.moveTo(f.x + Math.cos(a0) * rr, f.y + Math.sin(a0) * rr); ctx.arc(f.x, f.y, rr, a0, a1); }
  ctx.lineWidth = 1.6 * fd + 0.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.25) : hot, 0.85 * fd * al); ctx.stroke();
}
// 역장: 가운데에서 가장자리로 갈수록 옅어지는 막. 막 안에는 가장자리에서 가운데로 빨려 드는 빛줄기가 흐르고(자리와 길이가 저마다 다르다),
// 끌려가는 적 뒤에는 끌려온 쪽으로 옅은 꼬리가 남는다. 반격하는 순간 잠깐 밝아진다
function drawField(x, H, R, st, w, k) {
  const col = st.color, t = VX.t, L = VX.light, ctr = w.ct > 0 ? Math.pow(Math.min(1, w.ct / 0.5), 2) : 0, hot = VX.hot(col);
  VX.add();
  VX.glow(x, H, R * 1.04, col, (L ? 0.3 : 0.2) + 0.3 * ctr);
  VX.wave(x, H, R, col, (L ? 0.3 : 0.24) * (0.85 + 0.15 * Math.sin(t * 1.3 + k)) + 0.5 * ctr, 0.1, true);
  const u0 = (t * 0.22 + k * 0.13) % 1;      // 안쪽으로 조여드는 옅은 물결 하나
  VX.wave(x, H, R * (1 - 0.75 * u0), col, (L ? 0.16 : 0.13) * Math.sin(Math.PI * u0), 0, true);
  VX.norm();
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {             // 가운데로 빨려 드는 빛줄기
    const sp = 0.55 + 0.35 * hash(k * 7 + i * 3.1), tt = t * sp + hash(k * 5 + i * 1.7) * 4, cyc = Math.floor(tt), ph = tt - cyc, side = (i + cyc) % 2 ? 1 : -1;
    const hy = R * (0.12 + 0.62 * hash(cyc * 2.3 + i * 5.9 + k)), half = Math.sqrt(Math.max(0, R * R - hy * hy)), e = VX.ease(ph, 2);
    const xa = x + side * half * (0.92 - 0.82 * e), len = (20 + 18 * hash(cyc + i * 9.7)) * (1 - 0.5 * e), a = Math.sin(Math.PI * ph) * (L ? 0.6 : 0.5);
    if (a < 0.03 || len < 2) continue;
    const yy = H - hy - hy * 0.08 * e, c2 = L ? VX.mix(col, -0.2) : hot;
    ctx.beginPath(); ctx.moveTo(xa, yy); ctx.lineTo(xa + side * len, yy + 1.5 * e);
    ctx.lineWidth = 5 * (1 - 0.4 * e); ctx.strokeStyle = rgba(col, a * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(xa, yy); ctx.lineTo(xa + side * len * 0.6, yy + e);
    ctx.lineWidth = 1.8 * (1 - 0.4 * e); ctx.strokeStyle = rgba(c2, a); ctx.stroke();
  }
  const now = C.S.t, c3 = L ? VX.mix(col, -0.25) : hot;
  for (const e of C.S.enemies) {
    if (e.dead || Math.abs(e.x - x) > R + e.r) continue;
    if (st.fldDps && e.crT != null && now - e.crT < 0.05) {   // 짓눌리는 적: 바깥에서 몸 쪽으로 조여 드는 짧은 빛줄기 셋 (각도, 빠르기, 길이가 저마다 다르다)
      const sd = e.r * 1.7 + e.y * 0.013;
      for (let q = 0; q < 3; q++) {
        const tt = t * (1.6 + 0.7 * hash(sd + q * 4.1)) + hash(sd * 2.3 + q), cyc = Math.floor(tt), ph = tt - cyc;
        const an = q * 2.09 + (hash(cyc * 1.9 + q * 6.3 + sd) - 0.5) * 1.4, ca = Math.cos(an), sa = Math.sin(an);
        const r0 = e.r * (1.05 + 0.85 * (1 - VX.ease(ph, 2))), ln = (6 + 6 * hash(cyc + q * 2.7 + sd)) * (1 - 0.6 * ph), a = Math.sin(Math.PI * ph) * (L ? 0.7 : 0.6);
        if (a < 0.04) continue;
        ctx.beginPath(); ctx.moveTo(e.x + ca * (r0 + ln), e.y + sa * (r0 + ln)); ctx.lineTo(e.x + ca * r0, e.y + sa * r0);
        ctx.lineWidth = 1.7; ctx.strokeStyle = rgba(c3, a); ctx.stroke();
      }
    }
    // 끌려가는 적: 끌려온 쪽으로 남는 꼬리 세 가닥
    if (e.pullT == null || now - e.pullT > 0.05 || Math.abs(e.x - x) > R) continue;
    const d = e.pullD || 1, bx = e.x - d * e.r * 0.8;
    for (let q = -1; q <= 1; q++) {
      const yy = e.y + q * e.r * 0.45, ln = (12 + 8 * hash(e.r + q * 3.3 + Math.floor(t * 9))) * (q ? 0.7 : 1);
      ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx - d * ln, yy);
      ctx.lineWidth = q ? 1.2 : 1.8; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : hot, q ? 0.35 : 0.55); ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// 예열: 총구 둘레의 붉은 열기, 위로 피어오르는 아지랑이, 가끔 튀는 불티
// 열파를 고른 난사 (T33e-그림): 탄띠를 쓸수록 포신 끝이 달아올라 끝 무렵에는 하얗게 빛나고, 그 위로 옅은 아지랑이가 오른다.
// 재장전 때 열파를 뿜고 식는 모습은 drawSpray. drawHeat 는 무기 아래(뒤), heatTip 은 무기 위에 그린다
const heatV = (hl) => Math.max(0, (hl - 0.3) / 0.7);
function drawHeat(x, H, hl, k) {
  const v = heatV(hl); if (v <= 0) return;
  const F = fireCol(), t = VX.t, L = VX.light, fl = 0.9 + 0.1 * Math.sin(t * 29 + k * 2);
  VX.add(); VX.glow(x, H - 12, 8 + 10 * v, F.o, (L ? 0.6 : 0.5) * v * fl); VX.norm();
  if (v > 0.5 && VX.rate(6 * v)) VX.spark(x + (Math.random() - 0.5) * 6, H - 14, (Math.random() - 0.5) * 30, -40 - 40 * Math.random(), 0.3 + 0.3 * Math.random(), 0.9 + 0.6 * Math.random(), Math.random() < 0.5 ? F.e : F.y, -20, 1.5, 2);
  ctx.lineWidth = 1; ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {                 // 아지랑이: 일렁이며 오르다 사라지는 가는 곡선
    const tt = t * 1.6 + i * 0.5 + k * 0.21, cyc = Math.floor(tt), ph = tt - cyc, a = Math.sin(Math.PI * ph) * (L ? 0.55 : 0.45) * v;
    if (a < 0.03) continue;
    const xx = x + (hash(cyc * 3.3 + i * 7.1 + k) - 0.5) * 10, yy = H - 17 - ph * 22, w = 1.5 + 2 * ph;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + w, yy - 3.5, xx, yy - 7); ctx.quadraticCurveTo(xx - w, yy - 10.5, xx, yy - 14);
    ctx.strokeStyle = rgba(L ? F.o : F.y, a); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
function heatTip(x, H, hl) {
  const v = heatV(hl); if (v <= 0) return;
  const F = fireCol(), L = VX.light, c = L ? VX.lerp(F.o, F.y, v) : VX.lerp(F.o, '#ffffff', v * v);
  ctx.fillStyle = rgba(c, 0.35 + 0.6 * v); ctx.beginPath(); ctx.moveTo(x, H - 13); ctx.lineTo(x + 4.5, H - 8); ctx.lineTo(x - 4.5, H - 8); ctx.closePath(); ctx.fill();
  VX.add(); hotSpot(x, H - 12, 3 + 4 * v, c, 0.85 * v); VX.norm();
}
// 난사의 탄피: 총구 오른쪽으로 튀어 돌며 떨어지고, 기지 선에 한 번 튄 뒤 잠깐 누워 있다 사라진다 (화면 전용)
const CAS = [];
let casW = 0;
function casingAdd(x, y, a, big) {   // big: 저격포 탄피 (길고 굵다, 조금 더 멀리 튄다)
  if (RM.matches) return;
  const o = CAS.length < 48 ? (CAS[CAS.length] = {}) : CAS[casW++ % 48];   // 가득 차면 오래된 것부터 덮어쓴다
  const s = (55 + 55 * Math.random()) * (big ? 1.25 : 1), up = 80 + 70 * Math.random();
  o.x = x; o.y = y; o.vx = Math.cos(a) * s + Math.sin(a) * 20; o.vy = Math.sin(a) * s - up; o.t = 0; o.d = (0.75 + 0.35 * Math.random()) * (big ? 1.3 : 1);
  o.r = Math.random() * TAU; o.w = (Math.random() < 0.5 ? -1 : 1) * (16 + 14 * Math.random()) * (big ? 0.7 : 1); o.b = 0; o.l = (3.8 + 1.4 * Math.random()) * (big ? 1.7 : 1); o.z = big ? 1.35 : 1;
}
function drawCasings(H) {
  if (VX.reset) { VX.reset = 0; CAS.length = 0; casW = 0; }
  if (!CAS.length) return;
  const dt = VX.dt || 0, gy = H - 5.5, L = VX.light, body = L ? '#9a6c1c' : '#d9a646', hi = L ? '#d9b25a' : '#fff0c2';
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < CAS.length; i++) {
      const o = CAS[i];
      if (pass === 0 && dt) {
        o.t += dt;
        if (o.t < o.d) {
          o.vy += 720 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.w * dt;
          if (o.y > gy) { o.y = gy; if (o.b++ < 1) { o.vy *= -0.32; o.vx *= 0.55; o.w *= 0.5; } else { o.vy = 0; o.vx *= 0.6; o.w = 0; } }   // 한 번 튀고 눕는다
        }
      }
      if (o.t >= o.d) continue;
      const a = Math.min(1, (o.d - o.t) / 0.25), cx = Math.cos(o.r) * o.l * 0.5, cy = Math.sin(o.r) * o.l * 0.5;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.moveTo(o.x - cx, o.y - cy); ctx.lineTo(o.x + cx, o.y + cy);
      if (pass === 0) { ctx.lineWidth = 2.1 * o.z; ctx.strokeStyle = body; } else { ctx.lineWidth = 0.8 * o.z; ctx.strokeStyle = hi; }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
// 난사의 재장전: 총구가 달아올랐다 식으며 김이 오르고, 무기 아래의 가는 탄띠가 왼쪽부터 차올라 무기로 들어간다. 다 차면 철컥 하고 한 번 빛난다
// 쏘는 동안에는 남은 탄띠가 옅게 줄어든다
const sprayCool = (q) => Math.min(1, 0.45 + q * 9) * Math.pow(1 - q, 1.4);   // 재장전 중 포신의 달아오름 (막 멈춘 직후 가장 뜨겁다)
function drawSpray(x, H, ss, k, col) {
  const L = VX.light, F = fireCol(), t = VX.t, hw = C.LW * 0.36, by = H - 6.5, bc = L ? VX.mix(col, -0.3) : col;
  const q = ss.rl, belt = q >= 0 ? q : ss.b;
  ctx.fillStyle = L ? 'rgba(40,52,72,.16)' : 'rgba(255,255,255,.10)'; ctx.fillRect(x - hw, by - 1.2, hw * 2, 2.4);   // 탄띠 자리
  ctx.fillStyle = rgba(bc, q >= 0 ? 0.95 : 0.45); ctx.fillRect(x - hw, by - 1.2, hw * 2 * belt, 2.4);
  if (q >= 0) {
    const e = sprayCool(q), hx = x - hw + hw * 2 * q;
    VX.add(); VX.glow(hx, by, 6, bc, 0.9); hotSpot(x, H - 12, 4 + 6 * e, F.o, 0.85 * e); VX.norm();
    if (e > 0.25 && VX.rate(10 * e)) VX.spark(x + (Math.random() - 0.5) * 6, H - 13, (Math.random() - 0.5) * 30, -30 - 40 * Math.random(), 0.3 + 0.3 * Math.random(), 0.9 + 0.6 * Math.random(), F.e, -20, 1.5, 2);
    const st = Math.min(1, q * 5) * (0.4 + 0.6 * (1 - q)), sc = L ? '#7b8798' : '#d5dde6';   // 김: 식는 동안 피어올라 퍼지며 흩어진다
    for (let i = 0; i < 4; i++) {
      const tt = t * 1.1 + i / 4 + k * 0.29, cyc = Math.floor(tt), ph = tt - cyc, sd = hash(cyc * 5.1 + i * 3.7 + k);
      const a = Math.sin(Math.PI * Math.min(1, ph * 1.1)) * st * (L ? 0.5 : 0.36); if (a < 0.02) continue;
      const rr = 5 + 13 * ph + 3 * sd, yy = H - 15 - ph * (30 + 14 * sd), xx = x + (sd - 0.5) * 8 + Math.sin(ph * 4 + sd * 6) * (2 + 5 * ph) + (hash(sd * 9) - 0.5) * 18 * ph;
      VX.glow(xx, yy, rr, sc, a, rr * 0.8);
    }
  }
  if (ss.end < 0.3) {                             // 철컥: 탄띠가 한 번 빛나고 총구에 작은 불빛
    const a = 1 - ss.end / 0.3;
    VX.add(); VX.glow(x, by, hw * 1.1, bc, 0.6 * a, 6); hotSpot(x, H - 12, 3 + 5 * a, bc, 0.8 * a); VX.norm();
  }
}
// 보조 포탑: 무기 옆에 살짝 떠서 흔들리는 작은 포탑. 조준한 쪽으로 돌고, 쏠 때 포신이 밀렸다가 돌아온다. 추적 드론이면 drawDrone
function drawTurret(w, k, q, st) {
  const dr = w.dr && w.dr[q]; if (dr) { drawDrone(w, k, q, st, dr); return; }
  const tp = C.turretPos(k, q), t = VX.t, ph = k * 1.7 + q * 2.3, L = VX.light, col = st.color;
  const x = tp[0] + Math.sin(t * 1.7 + ph) * 1.5, y = tp[1] - 3 + Math.sin(t * 2.6 + ph * 2) * 2.2;
  const ang = ((q ? w.g2 : w.g1) || 0) + Math.sin(t * 2.1 + ph) * 0.04;
  const ft = q ? w.f2 : w.f1, age = ft == null ? 9 : C.S.t - ft, rc = age < 0.18 ? 5 * Math.pow(1 - age / 0.18, 2) : 0;
  const edge = L ? VX.mix(col, -0.6) : '#ffffff', shell = L ? VX.mix(col, -0.14) : col, dark = L ? '#2f3644' : '#182033';
  VX.add(); VX.glow(x, tp[1] + 10, 11, col, (L ? 0.55 : 0.45) + 0.12 * Math.sin(t * 31 + ph), 4.5); VX.norm();   // 떠 있는 자리 아래의 옅은 빛
  ctx.save(); ctx.translate(x - Math.sin(ang) * rc * 0.35, y + Math.cos(ang) * rc * 0.35); ctx.rotate(ang);
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-2.6, -3 + rc); ctx.lineTo(-1.6, -15.5 + rc); ctx.lineTo(1.6, -15.5 + rc); ctx.lineTo(2.6, -3 + rc); ctx.closePath();   // 포신
  ctx.fillStyle = dark; ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(-0.8, -14.5 + rc, 1.6, 9);
  ctx.beginPath(); ctx.moveTo(-4.5, -2.5); ctx.lineTo(-11.5, 5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.moveTo(4.5, -2.5); ctx.lineTo(11.5, 5); ctx.lineTo(4, 5); ctx.closePath();   // 양옆 날개
  ctx.fillStyle = dark; ctx.fill();
  turBody(col, shell, edge, dark, L, age < 0.18 ? 1.2 * (1 - age / 0.18) : 0);
  ctx.restore();
  if (age < 0.09) { const kk = 1 - age / 0.09; VX.add(); hotSpot(x + Math.sin(ang) * 16, y - Math.cos(ang) * 16, 4 + 6 * kk, col, kk); VX.norm(); }   // 쏘는 순간 포구의 빛
}
function turBody(col, shell, edge, dark, L, eye) {   // 포탑 몸통 (둥근 몸, 가운데 눈). 지금 좌표계의 원점에
  ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.quadraticCurveTo(6.6, -6.4, 6.6, 0.4); ctx.quadraticCurveTo(6.2, 6.6, 0, 6.8); ctx.quadraticCurveTo(-6.2, 6.6, -6.6, 0.4); ctx.quadraticCurveTo(-6.6, -6.4, 0, -7.5); ctx.closePath();
  ctx.fillStyle = shell; ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = edge; ctx.stroke();
  ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, 0.2, 3.3, 0, TAU); ctx.fill();
  ctx.fillStyle = L ? VX.mix(col, 0.5) : '#ffffff'; ctx.beginPath(); ctx.arc(0, 0.2, 1.5 + eye, 0, TAU); ctx.fill();
}
// 모으는 빛 알갱이 (일제 포화, T33e-그림2): 둘레에서 흩어진 짧은 빛줄기가 휘어 돌며 한 점으로 빨려 들고, 그 점이 차오른다. ch 0~1
function chargeMotes(x, y, ch, col, sd, R) {
  if (ch <= 0) return;
  const t = VX.t, L = VX.light, hot = VX.hot(col);
  ctx.lineCap = 'round'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const tt = t * 2.3 + i / 5 + sd, c = Math.floor(tt), f = tt - c, a = hash(c * 7.3 + i * 1.9 + sd) * TAU + f * 1.5;
    const r = (R * 0.6 + R * 0.5 * hash(c * 3.1 + i + sd)) * Math.pow(1 - f, 1.4) + 1.5, r2 = r + 4 + 7 * (1 - f), al = Math.sin(Math.PI * f) * Math.min(1, ch * 1.6) * (L ? 0.9 : 0.8);
    if (al < 0.03) continue;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a - 0.25) * r2, y + Math.sin(a - 0.25) * r2); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : hot, al); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  VX.add(); VX.glow(x, y, 6 + 10 * ch, col, (L ? 0.5 : 0.45) * ch); hotSpot(x, y, 2.5 + 5.5 * ch * (0.9 + 0.1 * Math.sin(t * 40 + sd * 9)), col, 0.4 + 0.6 * ch); VX.norm();
}
// 일제 포화의 지원 포탑 (T33e-그림2): 보조 포탑보다 조금 크고 포신이 길며, 아래에 분사구. 날 때는 날개를 접고 자리에 서면 편다.
// 바깥 위에서 비스듬히 내려오며 분사 불꽃으로 속도를 줄이고(지나온 자리에 옅은 흔적), 모으는 동안 포구로 빛이 빨려 들고 끝 무렵 떨린다.
// 쏘면 크게 밀렸다가 불꽃을 세게 뿜으며 바깥 위로 떠난다. P = [x, y, 내려온 정도 0~1] (core volPos)
function drawSupport(w, k, j, st, P, tg) {
  const v = w.vs, e = P[2], fq = v.ph === 2 ? Math.min(1, Math.max(0, (v.t - 0.06) / (C.BL.volOut * 0.88))) : 0;   // 떠날 때는 쏜 직후부터 서서히 옅어진다
  const al = v.ph === 2 ? 1 - fq * fq * (3 - 2 * fq) : Math.min(1, 0.1 + e * 2.2); if (al < 0.03) return;
  const t = VX.t, ph = k * 1.7 + j * 2.9, L = VX.light, col = st.color, F = fireCol(), u = VX.ui(v);
  const ch = v.ph === 1 ? v.t / C.BL.volCh : 0, sh = ch > 0.65 ? (ch - 0.65) / 0.35 : 0, fa = v.ph === 2 ? v.t : 9;
  const x = P[0] + Math.sin(t * 1.5 + ph) * 1.2 * e + (sh ? (hash(t * 47 + j * 5.1) - 0.5) * 1.8 * sh : 0), y = P[1] - 3 + Math.sin(t * 2.2 + ph * 2) * 1.8 * e + (sh ? (hash(t * 53 + j) - 0.5) * 1.4 * sh : 0);
  if (!u.a) u.a = [];
  if (v.ph !== 2 && tg) u.a[j] = Math.atan2(tg.x - x, y - tg.y);   // 쏜 뒤에는 쏜 쪽을 그대로
  const ang = u.a[j] || 0, rc = fa < 0.22 ? 7 * Math.pow(1 - fa / 0.22, 2) : 0;
  const th = v.ph === 0 ? 0.35 + 0.65 * (1 - e) : v.ph === 1 ? 0.2 + 0.05 * Math.sin(t * 19 + ph) : fa < 0.1 ? 0.15 : 0.7 + 0.3 * (1 - e);   // 분사 세기
  const wg = v.ph === 1 ? Math.min(1, v.t / 0.2) : v.ph === 0 ? Math.max(0, (e - 0.8) / 0.2) : Math.max(0, 1 - fa / 0.14);   // 날개 펴짐
  const edge = L ? VX.mix(col, -0.6) : '#ffffff', shell = L ? VX.mix(col, -0.14) : col, dark = L ? '#2f3644' : '#182033', fl = 0.85 + 0.15 * Math.sin(t * 37 + ph * 3);
  ctx.save(); ctx.globalAlpha = al;
  if (e < 0.98) {                               // 흔적: 내려올 때는 위로, 떠날 때는 아래로 옅게 남는 빛줄기
    const up = v.ph === 0 ? -1 : 1, len = 70 * (1 - e) + 6, y1 = y + (up < 0 ? -9 : 12), y2 = y1 + up * len;
    const g = ctx.createLinearGradient(x, y1, x, y2); g.addColorStop(0, rgba(col, (L ? 0.35 : 0.3) * (1 - e * 0.6))); g.addColorStop(1, rgba(col, 0));
    ctx.beginPath(); ctx.moveTo(x - 2.5, y1); ctx.lineTo(x + 2.5, y1); ctx.lineTo(x + 0.6, y2); ctx.lineTo(x - 0.6, y2); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  }
  const fy = y + 9.5, flen = (5 + 15 * th) * fl;   // 분사 불꽃: 분사구 아래로 뻗는 물방울꼴, 안쪽은 달아오른 색
  VX.add(); VX.glow(x, fy + 3, 7 + 9 * th, col, (L ? 0.55 : 0.5) * (0.4 + 0.6 * th) * al); VX.norm(); ctx.globalAlpha = al;   // glow 가 투명도를 1로 되돌리므로 다시
  ctx.beginPath(); ctx.moveTo(x - 2.8, fy); ctx.quadraticCurveTo(x - 2.2, fy + flen * 0.55, x, fy + flen); ctx.quadraticCurveTo(x + 2.2, fy + flen * 0.55, x + 2.8, fy); ctx.closePath();
  ctx.fillStyle = rgba(L ? VX.mix(col, -0.1) : col, 0.55); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 1.3, fy); ctx.quadraticCurveTo(x - 1, fy + flen * 0.4, x, fy + flen * 0.6); ctx.quadraticCurveTo(x + 1, fy + flen * 0.4, x + 1.3, fy); ctx.closePath();
  ctx.fillStyle = L ? VX.mix(col, 0.55) : '#ffffff'; ctx.fill();
  if (th > 0.5 && VX.rate(14 * th * al)) VX.spark(x + (Math.random() - 0.5) * 3, fy + flen * 0.7, (Math.random() - 0.5) * 30, 90 + 60 * Math.random(), 0.15 + 0.12 * Math.random(), 1 + 0.6 * Math.random(), VX.hot(col), 0, 3, 2);
  ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - 3.6, y + 5); ctx.lineTo(x - 2.6, fy + 0.5); ctx.lineTo(x + 2.6, fy + 0.5); ctx.lineTo(x + 3.6, y + 5); ctx.closePath(); ctx.fillStyle = dark; ctx.fill();   // 분사구
  const sp = 4 + 9 * wg, dn = 2 + 5 * wg;   // 날개: 접히면 몸에 붙어 위로, 펴면 옆으로 넓게
  ctx.beginPath(); ctx.moveTo(x - 5, y - 1); ctx.lineTo(x - 5 - sp, y + dn); ctx.lineTo(x - 4.5, y + 5.5); ctx.closePath(); ctx.moveTo(x + 5, y - 1); ctx.lineTo(x + 5 + sp, y + dn); ctx.lineTo(x + 4.5, y + 5.5); ctx.closePath();
  ctx.fillStyle = dark; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? dark : col, L ? 0.9 : 0.6); ctx.stroke();   // 어두운 테마에서도 날개 윤곽이 보이게
  if (wg > 0.3) { ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : col, wg * 0.8); ctx.beginPath(); ctx.moveTo(x - 6, y + 1.5); ctx.lineTo(x - 4 - sp * 0.8, y + dn + 0.4); ctx.moveTo(x + 6, y + 1.5); ctx.lineTo(x + 4 + sp * 0.8, y + dn + 0.4); ctx.stroke(); }   // 날개 끝의 빛줄
  ctx.save(); ctx.translate(x - Math.sin(ang) * rc * 0.4, y + Math.cos(ang) * rc * 0.4); ctx.rotate(ang); ctx.scale(1.12, 1.12);
  ctx.beginPath(); ctx.moveTo(-2.4, -3 + rc); ctx.lineTo(-1.7, -18 + rc); ctx.lineTo(1.7, -18 + rc); ctx.lineTo(2.4, -3 + rc); ctx.closePath(); ctx.fillStyle = dark; ctx.fill();   // 긴 포신과 포구 고리
  ctx.fillRect(-2.7, -19 + rc, 5.4, 2.6);
  ctx.fillStyle = col; ctx.fillRect(-0.8, -17 + rc, 1.6, 11);
  turBody(col, shell, edge, dark, L, ch * 1.4);
  ctx.restore();
  ctx.restore();
  if (ch > 0) chargeMotes(x + Math.sin(ang) * 21, y - Math.cos(ang) * 21, ch, col, j * 0.31 + k, 22);   // 포구로 모이는 빛
}
// 일제 포화를 모으는 동안 본체와 보조 포탑의 포구에도 빛이 모인다
function drawVolCharge(w, k, st, tg) {
  const ch = w.vs.t / C.BL.volCh, H = C.H, x = (k + 0.5) * C.LW;
  chargeMotes(x, H - 16, ch, st.color, k * 0.7 + 0.5, 20);
  for (let q = 0; q < (st.turTwin ? 2 : 1); q++) {
    const tp = C.turretPos(k, q), a = tg ? Math.atan2(tg.x - tp[0], tp[1] - tg.y) : 0;
    chargeMotes(tp[0] + Math.sin(a) * 15, tp[1] - 3 - Math.cos(a) * 15, ch * 0.8, st.color, k + q * 0.43 + 0.2, 16);
  }
}
// 추적 드론 (T33e-그림2): 두 종류가 한눈에 다르게. 날쌘 드론은 작고 날렵한 화살촉 몸, 가는 긴 포신, 빠르게 도는 작은 날개 둘,
// 크게 기울고 길고 가는 흔적. 무거운 드론은 크고 넓은 장갑 몸, 굵은 쌍포신, 천천히 도는 큰 날개 넷(테 두름), 조금만 기울고
// 짧고 넓은 흔적, 쏠 때 크게 밀린다. 지나온 자리에 흔적, 가는 방향으로 기운다
function drawDrone(w, k, q, st, d) {
  const t = VX.t, ph = k * 1.7 + q * 2.3, L = VX.light, col = st.color, hv = q === 1;
  const x = d.x + Math.sin(t * (hv ? 1.1 : 2.4) + ph) * (hv ? 0.7 : 1.3), y = d.y - 3 + Math.sin(t * (hv ? 1.5 : 3.3) + ph * 2) * (hv ? 1.1 : 1.8);
  const tilt = droneTrail(d, x, y, col, L, hv), ang = ((q ? w.g2 : w.g1) || 0) + Math.sin(t * 2.1 + ph) * 0.04;
  const ft = q ? w.f2 : w.f1, age = ft == null ? 9 : C.S.t - ft, rt = hv ? 0.26 : 0.12, rc = age < rt ? (hv ? 7 : 3.5) * Math.pow(1 - age / rt, 2) : 0;
  const edge = L ? VX.mix(col, -0.6) : '#ffffff', shell = L ? VX.mix(col, -0.14) : col, dark = L ? '#2f3644' : '#182033', sc = hv ? 1.15 : 0.9;
  VX.add(); VX.glow(x, y + 13, hv ? 15 : 9, col, (L ? 0.5 : 0.42) + 0.1 * Math.sin(t * 31 + ph), hv ? 5 : 3.5); VX.norm();   // 아래의 옅은 빛 (무거운 쪽이 넓다)
  if (hv) droneRotors(x, y, tilt, ph, col, dark, L, sc, 0.55, 6.5, 1);   // 뒤쪽 날개 둘은 몸 아래에
  ctx.save(); ctx.translate(x - Math.sin(ang) * rc * 0.45, y + Math.cos(ang) * rc * 0.45); ctx.rotate(ang); ctx.scale(sc, sc);
  ctx.lineJoin = 'round';
  if (hv) {
    ctx.fillStyle = dark;
    for (let s = -1; s <= 1; s += 2) { ctx.fillRect(s * 2.6 - 1.5, -15 + rc, 3, 12); ctx.fillRect(s * 2.6 - 1.9, -16.5 + rc, 3.8, 2.4); }   // 굵은 쌍포신과 포구
    ctx.fillStyle = col; ctx.fillRect(-3.2, -14 + rc, 1.2, 8); ctx.fillRect(2, -14 + rc, 1.2, 8);
    ctx.beginPath();   // 넓은 장갑 몸 (팔각)
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, r = 8.6, px = Math.sin(a) * r * 1.08, py = -Math.cos(a) * r * 0.92 + 0.6; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fillStyle = shell; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = edge; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6.4, -3.4); ctx.lineTo(6.4, -3.4); ctx.moveTo(-6.4, 4.6); ctx.lineTo(6.4, 4.6); ctx.lineWidth = 1; ctx.strokeStyle = rgba(dark, 0.45); ctx.stroke();   // 장갑판 이음
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, 0.6, 3.6, 0, TAU); ctx.fill();
    ctx.fillStyle = L ? VX.mix(col, 0.5) : '#ffffff'; ctx.beginPath(); ctx.arc(0, 0.6, 1.7 + (age < rt ? 1.3 * (1 - age / rt) : 0), 0, TAU); ctx.fill();
  } else {
    ctx.fillStyle = dark; ctx.fillRect(-0.7, -18 + rc, 1.4, 12);   // 가는 긴 포신
    ctx.fillStyle = col; ctx.fillRect(-0.35, -17 + rc, 0.7, 9);
    ctx.beginPath(); ctx.moveTo(0, -10.5); ctx.lineTo(5.6, 4.5); ctx.quadraticCurveTo(0, 1.6, -5.6, 4.5); ctx.closePath();   // 화살촉 몸
    ctx.fillStyle = shell; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = edge; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(0, 1.5); ctx.lineWidth = 1; ctx.strokeStyle = rgba(dark, 0.5); ctx.stroke();   // 등줄
    ctx.fillStyle = L ? VX.mix(col, 0.5) : '#ffffff'; ctx.beginPath(); ctx.arc(0, -2.5, 1.3 + (age < rt ? 1 * (1 - age / rt) : 0), 0, TAU); ctx.fill();
  }
  ctx.restore();
  droneRotors(x, y, tilt, ph, col, dark, L, sc, hv ? 0.55 : 1.6, hv ? -7.5 : 1, hv);
  if (age < 0.09) { const kk = 1 - age / 0.09, m = (hv ? 18 : 16) * sc; VX.add(); hotSpot(x + Math.sin(ang) * m, y - Math.cos(ang) * m, (hv ? 5 : 3) + 6 * kk, col, kk); VX.norm(); }   // 쏘는 순간 포구의 빛
}
function droneTrail(d, x, y, col, L, hv) {
  const u = VX.ui(d), dt = VX.dt || 0, keep = hv ? 10 : 22;
  if (u.n || !u.h) { u.h = []; u.px = d.x; u.vx = 0; u.ht = 0; }
  if (dt > 0) { u.vx += ((d.x - u.px) / dt - u.vx) * Math.min(1, dt * 8); u.px = d.x; u.ht += dt; }
  if (u.ht >= 0.03) { u.ht = 0; u.h.push(x, y); if (u.h.length > keep) u.h.splice(0, 2); }
  const h = u.h, n = h.length / 2;
  if (n >= 3 && Math.hypot(h[h.length - 2] - h[0], h[h.length - 1] - h[1]) > 14) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {       // 오래된 쪽은 가늘고 옅게. 날쌘 쪽은 길고 가늘게, 무거운 쪽은 짧고 넓게
      const i0 = pass ? Math.floor(n / 2) : 0;
      ctx.beginPath(); ctx.moveTo(h[i0 * 2], h[i0 * 2 + 1]);
      for (let i = i0 + 1; i < n; i++) ctx.lineTo(h[i * 2], h[i * 2 + 1]);
      ctx.lineTo(x, y); ctx.lineWidth = hv ? (pass ? 6.5 : 3.5) : (pass ? 2.4 : 1.2); ctx.strokeStyle = rgba(col, (L ? 0.2 : 0.16) * (pass ? 1.2 : 0.8) * (hv ? 0.8 : 1.2)); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  return Math.max(-1, Math.min(1, u.vx / 300)) * (hv ? 0.2 : 0.55);
}
// 드론 날개 한 줄 (둘): 팔 끝의 흐린 원반과 돌아가는 날. cy: 몸 가운데에서의 높이, big: 무거운 드론 (원반이 크고 짙은 테, 팔이 굵다)
function droneRotors(x, y, tilt, ph, col, dark, L, sc, spin, cy, big) {
  const t = VX.t * spin, rx = big ? 7 : 5.2, ry = big ? 2.6 : 1.9, ax = big ? 12.5 : 9.5;
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); if (sc !== 1) ctx.scale(sc, sc);
  ctx.lineCap = 'round'; ctx.lineWidth = big ? 2.2 : 1.5; ctx.strokeStyle = dark;
  ctx.beginPath(); ctx.moveTo(-4, cy * 0.3); ctx.lineTo(-ax, cy); ctx.moveTo(4, cy * 0.3); ctx.lineTo(ax, cy); ctx.stroke();   // 팔
  for (let s = -1; s <= 1; s += 2) {
    const cx = s * ax;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.fillStyle = rgba(col, L ? 0.22 : 0.16); ctx.fill();
    ctx.lineWidth = big ? 1.5 : 0.9; ctx.strokeStyle = big ? rgba(dark, L ? 0.75 : 0.85) : rgba(L ? VX.mix(col, -0.4) : col, 0.55); ctx.stroke();
    ctx.lineWidth = big ? 1.6 : 1.1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.5) : '#ffffff', L ? 0.5 : 0.4); ctx.beginPath();
    for (let j = 0; j < 2; j++) { const a = t * 47 * s + ph + j * Math.PI / 2 + cy, c = Math.cos(a) * (rx - 0.6), sn = Math.sin(a) * (ry - 0.3); ctx.moveTo(cx - c, cy - sn); ctx.lineTo(cx + c, cy + sn); }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, big ? 1.6 : 1.1, 0, TAU); ctx.fillStyle = dark; ctx.fill();
  }
  ctx.restore(); ctx.lineCap = 'butt';
}
// 지뢰: 무기에서 던져져 내려앉는다(작은 지뢰는 터진 자리에서 흩어진다). 낮은 원판에 접촉 핀 넷, 가운데 불빛이 숨 쉬듯 깜빡이고 사라질 때가 되면 빨라진다
function mineBody(x, y, sc, rot, on, L, col) {   // T9a: 검은 몸이 벌레 같다는 평. 몸을 산탄포 색 계열로, 접촉 핀은 몸 색의 짧은 돌기로
  const rim = L ? VX.mix(col, -0.5) : VX.mix(col, -0.15), body = L ? VX.mix(col, -0.08) : VX.mix(col, -0.42), stud = L ? VX.mix(col, -0.32) : VX.mix(col, -0.05);
  ctx.lineCap = 'round'; ctx.lineWidth = 2.4 * sc; ctx.strokeStyle = stud;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a); ctx.moveTo(x + cs * 8.6 * sc, y + sn * 8.6 * sc); ctx.lineTo(x + cs * 10.4 * sc, y + sn * 10.4 * sc); }
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(x, y, 9 * sc, 0, TAU); ctx.fillStyle = body; ctx.fill();
  ctx.lineWidth = 1.8 * sc; ctx.strokeStyle = rim; ctx.stroke();
  ctx.beginPath(); ctx.arc(x - 1.6 * sc, y - 1.8 * sc, 6.2 * sc, Math.PI * 1.05, Math.PI * 1.6); ctx.lineWidth = 1.6 * sc; ctx.strokeStyle = L ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.3)'; ctx.stroke();   // 윗면의 반사광
  ctx.beginPath(); ctx.arc(x, y, 4 * sc, 0, TAU); ctx.fillStyle = L ? VX.mix(col, -0.55) : VX.mix(col, -0.7); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, 2.9 * sc, 0, TAU); ctx.fillStyle = VX.lerp('#8a2a2a', '#ff4d4d', on); ctx.fill();
  if (on > 0.5) { ctx.beginPath(); ctx.arc(x - 0.8 * sc, y - 0.8 * sc, 1.1 * sc, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${(0.8 * (on - 0.5) * 2).toFixed(2)})`; ctx.fill(); }
}
// 크레모아 몸 (T33f-그림): 위(적 쪽)로 굽은 두꺼운 판, 끝은 반듯. 앞면 안쪽에 가는 빛 테, 뒤로 벌어진 다리 둘, 판 뒤 가운데 감지등
function clayBody(x, y, sc, on, L, col) {
  const rim = L ? VX.mix(col, -0.5) : VX.mix(col, -0.15), body = L ? VX.mix(col, -0.08) : VX.mix(col, -0.42), R = 20 * sc, cy = y + 17 * sc, A = 0.6, T = 4.8 * sc, top = -Math.PI / 2;
  ctx.lineCap = 'round'; ctx.lineWidth = 1.8 * sc; ctx.strokeStyle = rim; ctx.beginPath();
  ctx.moveTo(x - 4 * sc, y + 3 * sc); ctx.lineTo(x - 8 * sc, y + 8 * sc); ctx.moveTo(x + 4 * sc, y + 3 * sc); ctx.lineTo(x + 8 * sc, y + 8 * sc); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, cy, R, top - A, top + A); ctx.arc(x, cy, R - T, top + A, top - A, true); ctx.closePath();
  ctx.fillStyle = body; ctx.fill(); ctx.lineWidth = 1.7 * sc; ctx.lineJoin = 'round'; ctx.strokeStyle = rim; ctx.stroke(); ctx.lineJoin = 'miter';
  ctx.beginPath(); ctx.arc(x, cy, R - 1.7 * sc, top - A * 0.8, top + A * 0.8); ctx.lineWidth = 1 * sc; ctx.strokeStyle = L ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.28)'; ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(x, y + 4 * sc, 1.8 * sc, 0, TAU); ctx.fillStyle = VX.lerp('#8a2a2a', '#ff4d4d', on); ctx.fill();
}
function drawMine(m) {
  const u = VX.ui(m), t = VX.t, L = VX.light, col = C.WEAPONS.shotgun.color, sc0 = m.mini ? 0.7 : 1.15, D = m.mini ? 0.3 : 0.36;
  if (u.n) {
    u.born = 12 - m.t > 0.25 || RM.matches ? -9 : t - (12 - m.t); u.land = u.born < 0 ? 1 : 0;
    if (m.ox != null) { u.ox = m.ox; u.oy = m.oy; } else { const k = C.S.slots.indexOf(m.wk); u.ox = k >= 0 ? (k + 0.5) * C.LW : m.x; u.oy = C.H - 8; }
  }
  const a = (t - u.born) / D, shadow = L ? 'rgba(40,44,60,' : 'rgba(0,0,0,';
  if (a < 1) {                                  // 날아오는 중: 포물선, 땅의 그림자, 빙글 도는 몸체
    const gx = u.ox + (m.x - u.ox) * a, gy = u.oy + (m.y - u.oy) * a, hgt = Math.sin(a * Math.PI) * (m.mini ? 26 : 46), k = sc0 * (0.75 + 0.3 * Math.sin(a * Math.PI));
    ctx.fillStyle = shadow + (0.12 + 0.2 * (1 - hgt / 46)).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(gx, gy + 3, 9 * sc0 * (1 - hgt / 120), 4 * sc0 * (1 - hgt / 120), 0, 0, TAU); ctx.fill();
    if (m.cl) clayBody(gx, gy - hgt, k, 0, L, col); else mineBody(gx, gy - hgt, k, m.ph + a * 8, 0, L, col);
    return;
  }
  const dust = L ? '#8d8676' : '#b9bfcc';
  if (!u.land) {                                // 내려앉는 순간: 옆으로 깔리는 먼지
    u.land = 1;
    for (let i = 0; i < (m.mini ? 4 : 7); i++) { const an = Math.random() * TAU, s = 50 + 70 * Math.random(); VX.spark(m.x + Math.cos(an) * 6, m.y + 3 + Math.sin(an) * 3, Math.cos(an) * s, Math.sin(an) * s * 0.45 - 12, 0.25 + 0.25 * Math.random(), 1.2 + 1.2 * Math.random(), dust, 30, 5, 0); }
  }
  const la = (t - u.born - D) / 0.32, out = Math.min(1, m.t / 0.25), sq = la < 1 ? Math.sin(la * Math.PI * 2) * 0.16 * (1 - la) : 0;
  if (la < 1) { const fd = VX.fade(la), d = (7 + 15 * VX.ease(la)) * sc0, rr = (8 + 7 * la) * sc0; VX.glow(m.x - d, m.y + 4, rr, dust, 0.7 * fd, rr * 0.55); VX.glow(m.x + d, m.y + 4, rr, dust, 0.7 * fd, rr * 0.55); }   // 양옆으로 깔리는 먼지
  const cyc = m.t < 3 || (m.cl && 12 - m.t < C.SG.clArm + 0.3) ? 0.24 : 1.15, bp = ((t / cyc + m.ph) % 1 + 1) % 1, on = RM.matches ? 0.6 : bp < 0.34 ? Math.sin(bp / 0.34 * Math.PI) : 0, sc = sc0 * out;
  ctx.fillStyle = shadow + (0.3 * out).toFixed(2) + ')'; ctx.beginPath(); ctx.ellipse(m.x, m.y + 3.5, 11.5 * sc, 5.5 * sc, 0, 0, TAU); ctx.fill();
  VX.add();
  if (m.cl) {                                   // 크레모아: 지키는 부채꼴이 내려앉은 뒤 앞으로 펼쳐지고, 옅은 훑는 띠가 천천히 오간다
    const G = C.SG, r = G.clT * out * VX.ease(Math.min(1, la * 0.6), 2), ba = -Math.PI / 2 + Math.sin(t * 1.1 + m.ph * 3) * G.clA * 0.8;
    clayFanAt(m.x, m.y + 2, r, col, (L ? 0.13 : 0.1) * (0.75 + 0.25 * on));
    ctx.save(); ctx.beginPath(); ctx.moveTo(m.x, m.y + 2); ctx.arc(m.x, m.y + 2, r + 2, ba - 0.07, ba + 0.07); ctx.closePath(); ctx.clip();
    clayFanAt(m.x, m.y + 2, r, col, L ? 0.2 : 0.16); ctx.restore();
  }
  else if (bp < 0.8) VX.wave(m.x, m.y, (9 + 14 * VX.ease(bp / 0.8, 2)) * sc, col, (L ? 0.5 : 0.4) * (1 - bp / 0.8) * out, 1);   // 감지 범위로 퍼지는 옅은 물결
  VX.glow(m.x, m.y, (9 + 9 * on) * sc, '#ff4d4d', 0.7 * on);
  VX.norm();
  if (sq) { ctx.save(); ctx.translate(m.x, m.y); ctx.scale(1 + sq, 1 - sq); if (m.cl) clayBody(0, 0, sc, on, L, col); else mineBody(0, 0, sc, m.ph, on, L, col); ctx.restore(); }
  else if (m.cl) clayBody(m.x, m.y, sc, on, L, col); else mineBody(m.x, m.y, sc, m.ph, on, L, col);
}
// 멈춘 빔의 끝: 처음 볼 때 둘레의 빛 알갱이가 끝점으로 모여들고, 끝의 빛 덩이는 오므라들며 옅어진다
function beamAbsorb(f, p, u) {
  const col = f.c === '#ffffff' ? C.WEAPONS.laser.color : f.c, x = f.x, y = f.y0, q = 1 - p;
  if (u.n) {
    for (let i = 0, n = 5 + Math.floor(Math.random() * 4); i < n; i++) {
      const an = Math.PI * (1.05 + 0.9 * Math.random()), d = 16 + 20 * Math.random(), life = 0.12 + 0.12 * Math.random();
      VX.spark(x + Math.cos(an) * d, y + Math.sin(an) * d * 0.8, -Math.cos(an) * d / life, -Math.sin(an) * d * 0.8 / life, life, 1 + Math.random(), Math.random() < 0.5 ? VX.hot(col) : col, 0, 1.6, 1);
    }
  }
  VX.add();
  VX.glow(x, y - 2, (9 + 16 * p) * (0.9 + 0.2 * u.sd), col, 0.55 * p, (7 + 10 * p));
  hotSpot(x, y, 4 + 6 * p - 2 * q, col, 0.9 * p);
  VX.norm();
}
/* ---------- 산성 분사기: 산성비, 점액 자국, 용해 ---------- */
// 산성비: 레인이 옅게 물들고, 비스듬한 빗줄기가 저마다 다른 빠르기로 떨어지며, 바닥에 작은 물방울 고리가 퍼졌다 사라진다
function drawRain(p) {
  const u = VX.ui(p), t = VX.t, L = VX.light, col = p.c, H = C.H, LW = C.LW, x0 = p.x - LW / 2, sd = u.sd * 53, age = p.d - p.t;
  const al = Math.min(1, age / 0.4, p.t / 0.5);
  VX.add(); VX.column(p.x, 0, H, LW * 0.55, col, (L ? 0.2 : 0.13) * al); VX.norm();
  ctx.lineCap = 'round'; ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : VX.mix(col, 0.35), 0.7 * al); ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const h1 = hash(sd + i * 3.7), h2 = hash(sd + i * 7.1), sp = 420 + 260 * h2, len = 9 + 11 * h1;
    const y = ((t * sp + h2 * H * 3) % (H + 40)) - 20, x = x0 + 6 + (LW - 12) * h1 + (y / H) * 5;
    ctx.moveTo(x, y); ctx.lineTo(x + 2.5, y + len);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const tt = t * 3.4 + i * 0.37 + sd, cyc = Math.floor(tt), ph = tt - cyc, rr = 2 + 7 * ph;
    const x = x0 + 8 + (LW - 16) * hash(cyc * 1.3 + i), y = H * (0.15 + 0.8 * hash(cyc * 2.9 + i * 5));
    ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.4, 0, 0, TAU); ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : col, 0.6 * al * (1 - ph)); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
// 용해: 몸(적의 색)이 납작하게 녹아 가라앉고, 산 자국이 번지며 거품이 올라와 터진다
function drawDissolve(f, p) {
  const u = VX.ui(f), q = 1 - p, col = seenCol(f.c), L = VX.light, hot = L ? VX.mix(col, -0.3) : VX.hot(col), ec = ECOL[f.et] || col;
  if (u.n) for (let i = 0; i < 8; i++) VX.spark(f.x + (Math.random() - 0.5) * f.r, f.y + (Math.random() - 0.5) * f.r * 0.6, (Math.random() - 0.5) * 30, -30 - 50 * Math.random(), 0.4 + 0.4 * Math.random(), 1.5 + 1.5 * Math.random(), hot, -20, 1, 0);
  const e = VX.ease(Math.min(1, q / 0.6), 2), r = f.r, by = f.y + r;
  ctx.beginPath(); ctx.ellipse(f.x, by - 2, r * (1 + 0.9 * e), r * (0.32 + 0.22 * e), 0, 0, TAU); ctx.fillStyle = rgba(col, 0.45 * p); ctx.fill();   // 녹은 자국
  const h = r * 0.7 * (1 - e), w = r * (1.05 + 0.45 * e);
  if (h > 0.6) {                              // 몸: 반쯤 녹은 둥근 덩어리가 가라앉는다
    ctx.beginPath(); ctx.ellipse(f.x, by - 2, w, h, 0, Math.PI, TAU); ctx.closePath();
    ctx.fillStyle = rgba(ec, 0.3 * p); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(ec, 0.85 * p); ctx.stroke();
  }
  ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(hot, 0.8 * p); ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const ph = (q * 1.6 + hash(u.sd * 31 + i)) % 1, bx = f.x + (hash(u.sd * 17 + i * 3) - 0.5) * w * 1.4, bY = by - 2 - ph * r * 1.4, br = 1.5 + 3 * ph;
    ctx.moveTo(bx + br, bY); ctx.arc(bx, bY, br, 0, TAU);
  }
  ctx.stroke();
}
// 왕수 (T33l-그림 2차, 2026-12-11 사용자: 빨리 지나가고 산성 초록과 같아 눈에 안 띔): 실제 왕수처럼 주황빛 산과 주황 연기.
// 무기 입에서 짙은 방울 줄기가 촘촘히 부채꼴로 뿜어져 포물선으로 날아가고(C.AC.wsT 초), 뒤로 주황 연기가 뭉게뭉게 번진다.
// 떨어진 자리에는 테두리 있는 얼룩과 앞으로 튄 잔방울이 남아 거품과 연기를 올리다가 마른다
const wsCol = () => VX.light ? '#e8590c' : '#ff9447';
function drawWs(f) {
  const u = VX.ui(f), T = f.d - f.t, L = VX.light, col = wsCol(), dc = L ? '#a8380a' : '#ff6a2a', hi = L ? '#ffd2a8' : '#fff0dc', fum = L ? '#e07a3a' : '#ffa45c', fl = C.AC.wsT, sd = (f.sd || 0) * 97, N = 90;
  const pT = u.n ? 0 : u.T; u.T = T;
  const at = (i) => { const h1 = hash(sd + i * 1.7), h2 = hash(sd + i * 3.1), h3 = hash(sd + i * 5.3); const a = f.a + (h1 * 2 - 1) * f.A * 0.95, d = f.L * (0.22 + 0.78 * Math.sqrt(h2)); return { a, d, h3, tau: fl * (0.5 + 0.5 * h2), x: f.x + Math.sin(a) * d, y: f.y - Math.cos(a) * d }; };
  const fade = Math.min(1, f.t / 0.8);
  if (T < fl + 0.9) {                            // 주황 산 연기: 방울을 따라 부채꼴로 뭉게뭉게 번지고 천천히 옅어진다
    const q = Math.min(1, T / (fl + 0.9)), e = VX.ease(Math.min(1, T / fl), 2), fa = (1 - q) * Math.min(1, T / 0.08);
    for (let i = 0; i < 5; i++) {
      const h1 = hash(sd + i * 11.3), h2 = hash(sd + i * 4.9), a = f.a + (h1 * 2 - 1) * f.A * 0.8, d = f.L * (0.12 + 0.75 * h2) * e, r = (16 + 20 * h2) * (0.5 + 0.8 * e) + 10 * q;
      VX.glow(f.x + Math.sin(a) * d, f.y - Math.cos(a) * d - 10 * q, r, fum, (L ? 0.34 : 0.26) * fa);
    }
    if (T < 0.3) { const k = T / 0.3; VX.add(); VX.glow(f.x, f.y - 8, 22 + 16 * k, col, (L ? 0.55 : 0.75) * (1 - k)); VX.norm(); }   // 뿜는 순간 입의 빛
  }
  if (T > fl * 0.45) {                           // 떨어진 자리: 테두리 있는 얼룩, 잔방울, 거품
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const q = at(i); if (T < q.tau) continue;
      const g = VX.ease(Math.min(1, (T - q.tau) / 0.16), 2), rx = (4 + 6 * q.h3) * (0.35 + 0.65 * g) * (0.7 + 0.3 * fade), ra = q.a - Math.PI / 2;
      ctx.moveTo(q.x + Math.cos(ra) * rx * 1.3, q.y + Math.sin(ra) * rx * 1.3); ctx.ellipse(q.x, q.y, rx * 1.3, rx * 0.66, ra, 0, TAU);
      const s = rx * (0.6 + 0.9 * g), sx = q.x + Math.cos(ra + (q.h3 - 0.5) * 0.9) * s * 1.9, sy = q.y + Math.sin(ra + (q.h3 - 0.5) * 0.9) * s * 1.9, sr = rx * 0.32;   // 앞으로 튄 잔방울
      ctx.moveTo(sx + sr, sy); ctx.arc(sx, sy, sr, 0, TAU);
      if (pT < q.tau && i % 3 === 0) for (let j = 0; j < 2; j++) VX.spark(q.x, q.y, Math.sin(q.a) * 40 + (Math.random() - 0.5) * 60, -40 - 60 * Math.random(), 0.3 + 0.2 * Math.random(), 1.4 + Math.random(), L ? dc : col, 260, 1, 0);
    }
    ctx.fillStyle = rgba(col, (L ? 0.58 : 0.44) * fade); ctx.fill();
    ctx.beginPath();                             // 큰 얼룩의 짙은 속 (테두리 선은 느려서 쓰지 않음)
    for (let i = 0; i < N; i += 3) { const q = at(i); if (T < q.tau) continue; const g = VX.ease(Math.min(1, (T - q.tau) / 0.16), 2), rx = (4 + 6 * q.h3) * (0.35 + 0.65 * g) * (0.7 + 0.3 * fade) * 0.55, ra = q.a - Math.PI / 2; ctx.moveTo(q.x + Math.cos(ra) * rx * 1.3, q.y + Math.sin(ra) * rx * 1.3); ctx.ellipse(q.x, q.y, rx * 1.3, rx * 0.66, ra, 0, TAU); }
    ctx.fillStyle = rgba(dc, (L ? 0.45 : 0.4) * fade); ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? dc : hi, (L ? 0.6 : 0.5) * fade); ctx.beginPath();
    for (let i = 0; i < N; i += 3) {             // 지글거리는 거품 (떨어지고 1.2초 동안)
      const q = at(i), a = T - q.tau; if (a < 0.05 || a > 1.25) continue;
      for (let j = 0; j < 2; j++) {
        const ph = (a * 2 + hash(sd + i * 7.7 + j * 3.3)) % 1, bx = q.x + (hash(sd + i * 2.9 + j) - 0.5) * 10, by = q.y - ph * 15, br = 0.8 + 1.8 * ph;
        ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, TAU);
      }
    }
    ctx.stroke();
    for (let i = 0; i < N; i += 15) {            // 얼룩에서 오르는 옅은 연기 (빛 번짐 수를 아낌)
      const q = at(i), a = T - q.tau; if (a < 0 || a > 1.4) continue;
      const v = a / 1.4; VX.glow(q.x + (q.h3 - 0.5) * 8, q.y - 6 - 22 * v, 8 + 12 * v, fum, (L ? 0.26 : 0.2) * Math.sin(v * Math.PI) * fade);
    }
    if (!L) { VX.add(); for (let i = 0; i < N; i += 6) { const q = at(i), a = T - q.tau; if (a < 0) continue; VX.glow(q.x, q.y, 14 + 10 * q.h3, col, (0.1 * fade + 0.4 * Math.exp(-a * 4)) * Math.min(1, a / 0.06)); } VX.norm(); }
  }
  const B = [[], [], []], tl = [];               // 날아가는 방울: 굵은 머리(굵기 세 가지, 테두리) + 꼬리
  for (let i = 0; i < N; i++) {
    const q = at(i), dl = 0.12 * hash(sd + i * 9.1), w = (T - dl) / (q.tau - dl); if (w >= 1 || w <= 0) continue;   // 조금씩 늦게 나가는 방울도 있다
    const hh = 30 + 45 * q.h3, pt = (v) => [f.x + Math.sin(q.a) * q.d * v, f.y - Math.cos(q.a) * q.d * v - 4 * hh * v * (1 - v)];
    B[q.h3 < 0.4 ? 0 : q.h3 < 0.8 ? 1 : 2].push(pt(Math.max(0, w - 6 / q.d)), pt(w)); tl.push(pt(Math.max(0, w - 30 / q.d)), pt(Math.max(0, w - 4 / q.d)));
  }
  ctx.lineCap = 'round';
  const seg = (P, lw, c, a) => { if (!P.length) return; ctx.beginPath(); for (let i = 0; i < P.length; i += 2) { ctx.moveTo(P[i][0], P[i][1]); ctx.lineTo(P[i + 1][0], P[i + 1][1]); } ctx.lineWidth = lw; ctx.strokeStyle = rgba(c, a); ctx.stroke(); };
  seg(tl, 2, col, L ? 0.45 : 0.35);
  const W = [3.2, 4.6, 6.4];
  for (let k = 0; k < 3; k++) seg(B[k], W[k] + 2, dc, L ? 0.9 : 0.6);   // 테두리
  for (let k = 0; k < 3; k++) seg(B[k], W[k], col, 1);
  { const P = B[2].filter((_, i) => i % 2).concat(B[1].filter((_, i) => i % 4 === 1)); ctx.beginPath(); for (const [x, y] of P) { ctx.moveTo(x - 0.4, y - 1); ctx.arc(x - 0.8, y - 1, 1.1, 0, TAU); } ctx.fillStyle = rgba(hi, 0.9); ctx.fill(); }   // 윤기
}
// 왕수에 맞은 적: 몸에서 산이 왕관 모양으로 튀고, 주황 연기가 오르며, 아래로 흘러내리고, 거품이 지글거린다
function drawWsHit(f) {
  const u = VX.ui(f), q = 1 - f.t / f.d, L = VX.light, col = wsCol(), dc = L ? '#a8380a' : '#ff6a2a', fum = L ? '#e07a3a' : '#ffa45c', sd = u.sd * 61, r = f.r;
  if (u.n) for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, s = 60 + 80 * Math.random(); VX.spark(f.x + Math.cos(a) * r * 0.6, f.y + Math.sin(a) * r * 0.6, Math.cos(a) * s, Math.sin(a) * s, 0.35 + 0.15 * Math.random(), 1.6 + 1 * Math.random(), L ? dc : col, 300, 1, 1); }
  VX.glow(f.x, f.y - r * 0.3 - 14 * q, r * (1 + 0.8 * q), fum, (L ? 0.35 : 0.3) * Math.sin(Math.min(1, q * 1.2) * Math.PI));   // 오르는 연기
  if (!L) { VX.add(); VX.glow(f.x, f.y, r * (1.3 + 0.6 * q), col, 0.65 * (1 - q) * (1 - q)); VX.norm(); }
  const al = Math.min(1, q / 0.08) * (1 - q);
  if (q < 0.45) {                                // 몸을 감싸며 번지는 산 막
    const k = q / 0.45; ctx.beginPath(); ctx.arc(f.x, f.y, r * (1 + 0.35 * VX.ease(k, 2)), 0, TAU); ctx.lineWidth = 2.4 * (1 - k); ctx.strokeStyle = rgba(col, 0.9 * (1 - k)); ctx.stroke();
  }
  ctx.lineCap = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = rgba(dc, 0.9 * al); ctx.fillStyle = rgba(dc, 0.9 * al); ctx.beginPath();
  const dr = [];
  for (let i = 0; i < 4; i++) {                  // 흘러내리는 줄기와 끝의 방울
    const ox = (hash(sd + i * 3.1) - 0.5) * r * 1.4, y0 = f.y + r * (0.25 + 0.2 * hash(sd + i * 5.7)), len = (6 + 11 * hash(sd + i * 1.9)) * VX.ease(Math.min(1, q / 0.7), 2);
    ctx.moveTo(f.x + ox, y0); ctx.lineTo(f.x + ox, y0 + len); dr.push(f.x + ox, y0 + len + 1.4);
  }
  ctx.stroke(); ctx.beginPath(); for (let i = 0; i < dr.length; i += 2) { ctx.moveTo(dr[i] + 2.2, dr[i + 1]); ctx.arc(dr[i], dr[i + 1], 2.2, 0, TAU); } ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(L ? dc : col, 0.8 * al); ctx.beginPath();
  for (let i = 0; i < 6; i++) {                  // 거품
    const ph = (q * 2.2 + hash(sd + i * 4.3)) % 1, bx = f.x + (hash(sd + i * 8.1) - 0.5) * r * 1.4, by = f.y - r * 0.2 - ph * (r * 0.6 + 14), br = 1 + 2.2 * ph;
    ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, TAU);
  }
  ctx.stroke();
}
// 점액 덩이 (T33l-그림): 출렁이는 반투명 반구 몸(또렷한 윤곽, 윗면의 하얀 윤기, 속에서 떠오르는 거품)과 두 눈(가끔 깜빡이고 가는 쪽을 봄).
// 기어가면 위아래로 늘었다 줄며 옅은 점액 자국이 잠깐 남고, 붙으면 적 위에 납작하게 퍼져 방울이 흘러내리고, 뛸 때는 포물선으로 늘어나며,
// 끝날 때는 녹아 퍼진다. 대왕은 두 배 크기에 작은 왕관을 쓰고 둘레가 옅게 빛난다. 붙은 덩이는 적 위에(top), 나머지는 적 아래에 그린다
function drawBlob(b, top) {
  const u = VX.ui(b), A = C.AC, L = VX.light, col = C.WEAPONS.acid.color, dc = L ? VX.mix(col, -0.42) : VX.mix(col, 0.2), R = A.bR * (b.k ? 2.3 : 1.5), t = VX.t + u.sd * 9;   // 그림 크기 (2026-12-11 사용자: 보통 덩이가 잘 안 보여 1.5배, 대왕은 그보다 크게 2.3배. 닿는 판정 A.bR 은 그대로)
  if (!top) {                                    // 움직임 (흔적·눈 방향): 그리는 차례마다 한 번
    if (u.n) { u.px = b.x; u.py = b.y; u.vx = 0; u.vy = 0; u.tr = []; u.t0 = VX.t; }
    const dt = VX.dt;
    if (dt > 0) { const k = Math.min(1, dt * 10); u.vx += ((b.x - u.px) / dt - u.vx) * k; u.vy += ((b.y - u.py) / dt - u.vy) * k; u.px = b.x; u.py = b.y; }
    const tr = u.tr, last = tr[tr.length - 1];
    if (!b.on && !(b.ht > 0) && (!last || Math.hypot(b.x - last.x, b.y - last.y) > 6)) { tr.push({ x: b.x, y: b.y + R * 0.3, t: VX.t }); if (tr.length > 12) tr.shift(); }
    while (tr.length && VX.t - tr[0].t > 0.6) tr.shift();
    if (tr.length > 1) {                         // 점액 자국: 옅은 띠, 최근 쪽은 한 번 더
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = R * 0.7; ctx.strokeStyle = rgba(col, L ? 0.09 : 0.07);
      for (let s = 0; s < 2; s++) { ctx.beginPath(); for (let i = s ? tr.length >> 1 : 0; i < tr.length; i++) (i === (s ? tr.length >> 1 : 0) ? ctx.moveTo : ctx.lineTo).call(ctx, tr[i].x, tr[i].y); if (!b.on && !(b.ht > 0)) ctx.lineTo(b.x, b.y + R * 0.3); ctx.stroke(); }
      ctx.lineJoin = 'miter';
    }
    if (b.on) return;
  } else if (!b.on) return;
  const sp = Math.hypot(u.vx, u.vy), mv = b.on || b.ht > 0 ? 0 : Math.min(1, sp / 60), dx = sp > 1 ? u.vx / sp : 0, dy = sp > 1 ? u.vy / sp : 0;
  const pop = VX.ease(Math.min(1, (VX.t - u.t0) / 0.3), 3), po = 0.4 + 0.6 * pop + 0.15 * Math.sin(Math.min(1, (VX.t - u.t0) / 0.3) * Math.PI);   // 솟아날 때 살짝 넘침
  const ml = b.t < 0.6 ? 1 - b.t / 0.6 : 0;      // 끝: 녹아 퍼짐
  let x = b.x, y = b.y, w = R, h = R, lean = dx * mv * R * 0.25;
  const cr = Math.sin(t * 11) * 0.13 * mv;       // 기어가는 꿈틀거림
  w *= 1 - cr; h *= 1 + cr + 0.05 * Math.sin(t * 3.3);
  if (b.on) { w *= 1.3; h *= 0.62; }
  if (b.ht > 0) { const v = 1 - b.ht / A.bHop; y -= Math.sin(v * Math.PI) * 26; h *= 1 + 0.25 * Math.sin(v * Math.PI); w *= 1 - 0.15 * Math.sin(v * Math.PI); }
  w *= po * (1 + 0.6 * ml); h *= po * (1 - 0.75 * ml);
  const y0 = y + R * 0.45, al = 1 - 0.5 * ml;
  if (b.k && !L) { VX.add(); VX.glow(x, y0 - h * 0.4, R * 2.1, col, 0.22 * al); VX.norm(); }
  let x0b = x; ctx.beginPath();                  // 몸: 출렁이는 둥근 반구, 밑은 살짝 부푼 곡선
  for (let i = 0; i <= 14; i++) {
    const th = Math.PI + Math.PI * i / 14, wb = 1 + 0.05 * Math.sin(3 * th + t * 5) + 0.035 * Math.sin(5 * th - t * 7), sk = Math.sin(Math.PI * i / 14);
    const px = x + Math.cos(th) * w * wb + lean * sk, py = y0 + Math.sin(th) * h * 1.1 * wb;
    if (i) ctx.lineTo(px, py); else { ctx.moveTo(px, py); x0b = px; }
  }
  ctx.quadraticCurveTo(x + w * 0.5 * Math.sin(t * 4), y0 + h * (0.18 + 0.05 * Math.sin(t * 3)), x0b, y0);
  ctx.closePath();
  ctx.fillStyle = rgba(col, (L ? 0.58 : 0.46) * al); ctx.fill(); ctx.lineWidth = b.k ? 2.4 : 2; ctx.strokeStyle = rgba(dc, al); ctx.stroke();
  const top_ = y0 - h * 1.1;
  ctx.beginPath(); ctx.ellipse(x - w * 0.38 + lean * 0.6, y0 - h * 0.78, w * 0.22, h * 0.12, -0.55, 0, TAU);   // 윤기
  ctx.fillStyle = rgba('#ffffff', (L ? 0.85 : 0.55) * al); ctx.fill();
  if (R > 8) {                                   // 속에서 떠오르는 거품
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? dc : '#ffffff', 0.5 * al); ctx.beginPath();
    for (let i = 0, n = b.k ? 3 : 1; i < n; i++) {
      const ph = (t * 0.55 + i / n) % 1, bx = x + (hash(u.sd * 13 + i * 2.3 + Math.floor(t * 0.55 + i / n)) - 0.5) * w * 0.9, by = y0 - 2 - ph * h * 0.85, br = (0.7 + 0.8 * ph) * R / 9;
      if (ph > 0.15 && ph < 0.92) { ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, TAU); }
    }
    ctx.stroke();
  }
  const bl = ((t * 0.37) % 1) < 0.045 ? 0.15 : 1, er = R * 0.14, ex = dx * R * 0.1, ey = dy * R * 0.06 - h * 0.15;   // 두 눈 (가는 쪽을 보고, 가끔 깜빡임)
  ctx.fillStyle = rgba(L ? '#1b2438' : '#08130a', al); ctx.beginPath();
  for (const s of [-1, 1]) { const cx = x + s * w * 0.3 + lean * 0.5 + ex, cy = y0 - h * 0.45 + ey; ctx.moveTo(cx + er, cy); ctx.ellipse(cx, cy, er, er * 1.25 * bl, 0, 0, TAU); }
  ctx.fill();
  if (b.on) {                                    // 붙음: 아래로 흐르는 방울 둘과 이따금 오르는 거품
    ctx.lineCap = 'round'; ctx.lineWidth = b.k ? 2 : 1.4; ctx.strokeStyle = rgba(dc, 0.8 * al); ctx.fillStyle = rgba(dc, 0.8 * al);
    for (const s of [-1, 1]) {
      const ph = (t * 0.8 + (s > 0 ? 0.5 : 0)) % 1, bx = x + s * w * (0.55 + 0.15 * hash(u.sd * 7 + s)), ln = ph * R * 0.9, dr = ph > 0.75 ? (ph - 0.75) * 4 : 0;
      ctx.beginPath(); ctx.moveTo(bx, y0); ctx.lineTo(bx, y0 + ln * (1 - dr)); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, y0 + ln + dr * R * 0.8, (b.k ? 2.2 : 1.5) * (1 - dr * 0.5), 0, TAU); ctx.fill();
    }
    for (let i = VX.rate(b.k ? 5 : 2); i > 0; i--) VX.spark(x + (Math.random() - 0.5) * w * 1.6, y0 - h * 0.3, (Math.random() - 0.5) * 10, -18 - 14 * Math.random(), 0.5, 1 + Math.random(), L ? dc : col, -10, 1, 0);
  }
  if (b.k) {                                     // 대왕의 왕관: 꼭짓점 셋에 작은 구슬, 몸과 함께 살짝 기울어 흔들린다
    const cw = R * 0.5, ch = R * 0.36;
    ctx.save(); ctx.translate(x + lean * 0.8, top_ + 1.5); ctx.rotate(Math.sin(t * 2.1) * 0.1 + lean / R * 0.4);
    ctx.beginPath(); ctx.moveTo(-cw, 0); ctx.lineTo(-cw * 1.1, -ch); ctx.lineTo(-cw * 0.45, -ch * 0.45); ctx.lineTo(0, -ch * 1.3); ctx.lineTo(cw * 0.45, -ch * 0.45); ctx.lineTo(cw * 1.1, -ch); ctx.lineTo(cw, 0); ctx.closePath();
    ctx.fillStyle = rgba(L ? VX.mix(col, 0.35) : col, 0.75 * al); ctx.fill(); ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(dc, al); ctx.stroke(); ctx.lineJoin = 'miter';
    ctx.fillStyle = rgba(dc, al); ctx.beginPath(); for (const [px, py] of [[-cw * 1.1, -ch], [0, -ch * 1.3], [cw * 1.1, -ch]]) { ctx.moveTo(px + 1.8, py); ctx.arc(px, py, 1.8, 0, TAU); } ctx.fill();
    ctx.restore();
  }
}
// 덩이가 솟음(blobup): 웅덩이에 납작한 물결이 번지고 방울 몇 개가 튄다. 대왕으로 합쳐짐(blobk): 세 갈래 점액이 가운데로 빨려 들어 출렁이고 위에서 작은 빛이 반짝인다
function drawBlobFx(f) {
  const u = VX.ui(f), q = 1 - f.t / f.d, L = VX.light, col = C.WEAPONS.acid.color, dc = L ? VX.mix(col, -0.42) : col, sd = u.sd * 29;
  if (f.k === 'blobup') {
    if (u.n) for (let i = 0; i < 4; i++) VX.spark(f.x + (Math.random() - 0.5) * 10, f.y, (Math.random() - 0.5) * 60, -40 - 40 * Math.random(), 0.3, 1.3 + Math.random(), dc, 300, 1, 0);
    const e = VX.ease(q, 2), r = 5 + 13 * e;
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 4, r, r * 0.42, 0, 0, TAU); ctx.fillStyle = rgba(col, (L ? 0.22 : 0.16) * (1 - q)); ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(dc, 0.6 * (1 - q) * (1 - q)); ctx.stroke();
    return;
  }
  const e = VX.ease(Math.min(1, q / 0.4), 2);
  if (q < 0.4) {                                 // 세 갈래 점액 구슬 줄이 가운데로 빨려 들며 작아진다
    ctx.fillStyle = rgba(col, L ? 0.6 : 0.5); ctx.strokeStyle = rgba(dc, 0.8); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = hash(sd) * TAU + i * TAU / 3 + (hash(sd + i) - 0.5) * 0.6, d0 = 30 + 10 * hash(sd + i * 3.3), cv = (hash(sd + i * 5.1) - 0.5) * 0.8;
      for (let j = 0; j < 4; j++) {
        const d = (d0 + j * 7) * (1 - e) + 3, r = (5.5 - j * 1.1) * (1 - 0.85 * e), aa = a + cv * (d / 40), px = f.x + Math.cos(aa) * d, py = f.y + Math.sin(aa) * d * 0.8;
        if (r > 0.4) { ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TAU); }
      }
    }
    ctx.fill(); ctx.stroke();
  } else if (u.sp !== 1) {                        // 다 모이면 한 번: 둘레로 튀는 방울
    u.sp = 1; for (let i = 0; i < 8; i++) { const a = Math.random() * TAU, v = 50 + 60 * Math.random(); VX.spark(f.x + Math.cos(a) * 10, f.y + Math.sin(a) * 6, Math.cos(a) * v, Math.sin(a) * v * 0.7 - 40, 0.35, 1.4 + Math.random(), dc, 260, 1, 0); }
  }
  if (q > 0.3) {                                 // 바닥에 옅게 번지는 자국과 위의 반짝임
    const v = (q - 0.3) / 0.7, ev = VX.ease(v, 2);
    ctx.beginPath(); ctx.ellipse(f.x, f.y + 10, 16 + 18 * ev, (16 + 18 * ev) * 0.4, 0, 0, TAU); ctx.fillStyle = rgba(col, (L ? 0.22 : 0.16) * (1 - v)); ctx.fill();
    const sx = f.x, sy = f.y - 30 - 6 * ev, s = 7 * Math.sin(Math.min(1, v * 1.6) * Math.PI);
    if (s > 0.3) { ctx.beginPath(); ctx.moveTo(sx, sy - s); ctx.quadraticCurveTo(sx, sy, sx + s * 0.7, sy); ctx.quadraticCurveTo(sx, sy, sx, sy + s); ctx.quadraticCurveTo(sx, sy, sx - s * 0.7, sy); ctx.quadraticCurveTo(sx, sy, sx, sy - s); ctx.fillStyle = rgba(L ? dc : '#ffffff', 0.9); ctx.fill(); }
  }
}
// 대왕 점액의 둘레 피해: 바닥을 따라 일렁이는 산 물결이 번지고(가장자리가 짙고 안은 옅음, 뒤따르는 잔물결), 물결 끝에 방울이 튀어 떨어진다
function drawBlobPulse(f) {
  const u = VX.ui(f), q = 1 - f.t / f.d, L = VX.light, col = C.WEAPONS.acid.color, dc = L ? VX.mix(col, -0.42) : col, e = VX.ease(q, 2), R = f.r * (0.25 + 0.75 * e), sd = u.sd * 37, fa = VX.fade(q);
  const ring = (rr, ph) => { ctx.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU, k = 1 + 0.05 * Math.sin(4 * a + sd + ph) + 0.035 * Math.sin(7 * a - sd * 2 + q * 3); const px = f.x + Math.cos(a) * rr * k, py = f.y + Math.sin(a) * rr * k * 0.8; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); } ctx.closePath(); };
  const gr = ctx.createRadialGradient(f.x, f.y, R * 0.45, f.x, f.y, R * 1.05);
  gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, (L ? 0.3 : 0.24) * fa));
  ring(R, 0); ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(dc, 0.6 * fa); ctx.stroke();
  if (q > 0.15) { ring(R * 0.72, 2); ctx.lineWidth = 1; ctx.strokeStyle = rgba(dc, 0.35 * fa); ctx.stroke(); }
  ctx.fillStyle = rgba(dc, 0.75 * (1 - q)); ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i + hash(sd + i)) / 12 * TAU, k = 0.9 + 0.16 * hash(sd + i * 2.3), hop = Math.sin(Math.min(1, q * 1.3) * Math.PI) * (4 + 5 * hash(sd + i * 4.1)), r = 1.2 + 1.2 * hash(sd + i * 6.7);
    const px = f.x + Math.cos(a) * R * k, py = f.y + Math.sin(a) * R * k * 0.8 - hop; ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TAU);
  }
  ctx.fill();
}
// 용해 폭발: 산이 터지며 퍼지고, 산 방울이 포물선으로 튀어 떨어진 자리에 작은 얼룩을 남긴다. 큰 폭발 단계(lv)가 오를수록 방울이 많고 멀리 튄다
function drawDsvBurst(f) {
  const u = VX.ui(f), T = f.d - f.t, R = f.r, col = seenCol(f.c), L = VX.light, lv = f.lv || 0, sd = u.sd * 41, dc = L ? VX.mix(col, -0.25) : col;
  if (u.n) for (let i = 0; i < 5 + lv; i++) { const a = Math.random() * TAU, sp = R * (2 + 2 * Math.random()); VX.spark(f.x, f.y, Math.cos(a) * sp, Math.sin(a) * sp * 0.7, 0.14 + 0.1 * Math.random(), 1.6, L ? dc : VX.hot(col), 0, 6, 1); }
  if (T < 0.42) {
    const q = T / 0.42, e = VX.ease(q, 3);
    VX.add();
    VX.glow(f.x, f.y, R * (0.5 + 0.5 * e), col, (L ? 0.7 : 0.6) * (1 - q));
    hotSpot(f.x, f.y, R * (0.24 + 0.16 * e), col, (1 - q) * (1 - q));
    VX.wave(f.x, f.y, R * (0.3 + 0.75 * e) / 0.95, col, 0.85 * VX.fade(q), 0.35 + 0.65 * q);
    VX.norm();
  }
  const n = 4 + 3 * lv, fade = Math.min(1, f.t / 0.5);
  ctx.beginPath(); let st = false;
  for (let i = 0; i < n; i++) {               // 떨어진 방울의 얼룩
    const h1 = hash(sd + i * 1.3), h2 = hash(sd + i * 2.7), h3 = hash(sd + i * 4.1), tau = 0.3 + 0.26 * h3;
    if (T < tau) continue;
    const a = h1 * TAU, d = R * (0.55 + 0.7 * h2) * (1 + 0.08 * lv), lx = f.x + Math.cos(a) * d, ly = f.y + Math.sin(a) * d * 0.75, g = Math.min(1, (T - tau) / 0.1);
    const rx = (3.2 + 2.6 * h3 + 0.3 * lv) * (0.5 + 0.5 * g); ctx.moveTo(lx + rx, ly); ctx.ellipse(lx, ly, rx, rx * 0.55, 0, 0, TAU); st = true;
  }
  if (st) { ctx.fillStyle = rgba(dc, (L ? 0.5 : 0.42) * fade); ctx.fill(); }
  ctx.beginPath(); st = false;
  for (let i = 0; i < n; i++) {               // 날아가는 방울
    const h1 = hash(sd + i * 1.3), h2 = hash(sd + i * 2.7), h3 = hash(sd + i * 4.1), tau = 0.3 + 0.26 * h3, w = T / tau;
    if (w >= 1) continue;
    const a = h1 * TAU, d = R * (0.55 + 0.7 * h2) * (1 + 0.08 * lv), hh = 16 + 30 * h2 + 4 * lv, gx = f.x + Math.cos(a) * d * w, gy = f.y + Math.sin(a) * d * 0.75 * w - 4 * hh * w * (1 - w);
    const rr = 1.6 + 1.4 * h3 + 0.15 * lv; ctx.moveTo(gx + rr, gy); ctx.arc(gx, gy, rr, 0, TAU); st = true;
  }
  if (st) { ctx.fillStyle = rgba(dc, 0.95); ctx.fill(); }
}
// 용해 직전: 용해 무기의 웅덩이 안에서 체력이 문턱의 2배 아래로 내려온 적은 녹기 시작한다 (문턱에 가까울수록 많이 녹는다. 문턱이 크면 일찍부터). 0~1
let meltCol = '';
function meltOf(e, list) {
  const hp = e.hp / e.maxHp; let m = 0;
  for (const p of list) {
    const d = p.st.dsv; if (hp > 2 * d) continue;
    const dx = e.x - p.x, dy = e.y - p.y, rr = p.r + e.r * 0.5; if (dx * dx + dy * dy > rr * rr) continue;
    const v = Math.min(1, (2 * d - hp) / d); if (v > m) { m = v; meltCol = p.c; }
  }
  return m;
}
// 녹는 적: 몸이 바닥 쪽으로 처지고, 밑에서 산이 방울져 흘러내려 떨어지며, 몸에서 거품이 오른다
function drawMelting(e, m) {
  const by = e.y + e.r, sy = 1 - 0.3 * m, sx = 1 + 0.14 * m, col = seenCol(meltCol), L = VX.light, t = VX.t, sd = VX.ui(e).sd * 40, dc = L ? VX.mix(col, -0.2) : col;
  ctx.beginPath(); ctx.ellipse(e.x, by - 1, e.r * (0.6 + 0.7 * m), e.r * (0.2 + 0.18 * m), 0, 0, TAU); ctx.fillStyle = rgba(col, 0.12 + (L ? 0.32 : 0.26) * m); ctx.fill();
  ctx.save(); ctx.translate(e.x, by); ctx.scale(sx, sy); ctx.translate(-e.x, -by); drawEnemy(e); ctx.restore();
  const n = 2 + Math.round(2 * m), y0 = by - 3, w = 1.3 + 1.1 * m;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const h1 = hash(sd + i * 3.7), xx = e.x + (h1 - 0.5) * e.r * 1.1 * sx, ph = (t * (0.8 + 0.5 * h1) + hash(sd + i)) % 1, L0 = e.r * (0.25 + 0.4 * m);
    if (ph < 0.75) {                          // 늘어지는 방울
      const len = L0 * (0.3 + 0.7 * ph / 0.75);
      ctx.moveTo(xx - w, y0); ctx.lineTo(xx + w, y0); ctx.lineTo(xx + w * 0.45, y0 + len); ctx.arc(xx, y0 + len, w * 0.8, 0, Math.PI); ctx.closePath();
    } else {                                  // 떨어지는 방울
      const fy = y0 + L0 + (ph - 0.75) / 0.25 * e.r * 0.45; ctx.moveTo(xx + w * 0.75, fy); ctx.arc(xx, fy, w * 0.75, 0, TAU);
    }
  }
  ctx.fillStyle = rgba(dc, 0.9); ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.35) : VX.hot(col), 0.85); ctx.beginPath();
  for (let i = 0; i < 1 + Math.round(2 * m); i++) {
    const ph = (t * 1.5 + hash(sd + i * 5.1)) % 1, bx = e.x + (hash(sd + i * 2.3) - 0.5) * e.r * sx, bY = by - 4 - ph * e.r * 1.1 * sy, br = 1 + 2 * ph;
    ctx.moveTo(bx + br, bY); ctx.arc(bx, bY, br, 0, TAU);
  }
  ctx.stroke();
}
// 산성 웅덩이: 일렁이는 웅덩이와 거품. 용해를 찍은 무기의 웅덩이는 끓어오른다 (용해 단계에 비례해 거품이 많고 빠르고, 터지며 작은 고리를 남긴다).
// 연쇄 용해의 웅덩이(fl)는 폭발 자리에서 흘러나오듯 손가락처럼 뻗으며 번진다
const PPX = new Float32Array(14), PPY = new Float32Array(14);
function drawAcidPool(p, nowT) {
  const al = Math.min(1, p.t / 0.6), wob = RM.matches ? 0 : 1, b = p.st.dsv ? Math.min(1, p.st.dsv / 0.15) : 0, L = VX.light;
  let rs = 1, fl = 0;
  if (p.fl && p.d) { const g = VX.ease(Math.min(1, (p.d - p.t) / 0.5), 2); rs = 0.22 + 0.78 * g; fl = 1 - g; }
  const R = p.r * rs, ts = nowT / (320 - 140 * b), amp = 0.05 + 0.03 * b, n = 14;
  for (let k = 0; k < n; k++) {               // 가장자리 점들 (번지는 중에는 손가락처럼 고르지 않게)
    const a = k * TAU / n, rr = R * (1 + wob * amp * Math.sin(ts + k * 1.9 + p.sd * 9) + fl * 0.34 * (hash(p.sd * 40 + k * 1.7) - 0.4));
    PPX[k] = p.x + Math.cos(a) * rr; PPY[k] = p.y + Math.sin(a) * rr;
  }
  ctx.beginPath(); ctx.moveTo((PPX[n - 1] + PPX[0]) / 2, (PPY[n - 1] + PPY[0]) / 2);   // 이웃 점의 가운데를 잇는 곡선 (각지지 않게)
  for (let k = 0; k < n; k++) { const j = (k + 1) % n; ctx.quadraticCurveTo(PPX[k], PPY[k], (PPX[k] + PPX[j]) / 2, (PPY[k] + PPY[j]) / 2); }
  ctx.closePath(); ctx.fillStyle = rgba(p.c, (0.26 + 0.06 * b) * al); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(p.c, 0.75 * al); ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.62, 0, TAU); ctx.fillStyle = rgba(L && b ? VX.mix(p.c, -0.15) : p.c, (0.14 + 0.12 * b) * al); ctx.fill();
  const nb = 6 + Math.round(10 * b); ctx.beginPath();
  let pop = null;
  for (let k = 0; k < nb; k++) {
    const boil = k >= 6, per = boil ? 480 + 260 * hash(p.sd * 20 + k) : 1100, ph = (nowT / per + k * 0.17 + p.sd) % 1;
    const a = hash(p.sd * 50 + k * 7.3) * TAU, d = Math.sqrt(hash(p.sd * 30 + k * 2.9)) * R * 0.8;
    const bx = p.x + Math.cos(a) * d, by = p.y + Math.sin(a) * d * 0.9 - ph * (boil ? 3 : 5), br = boil ? 1.2 + 3.6 * ph : 2 + 5 * ph;
    if (boil && ph > 0.86) { (pop || (pop = [])).push(bx, by, br * (1 + (ph - 0.86) * 9)); continue; }   // 터지는 거품
    ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, TAU);
  }
  ctx.fillStyle = rgba(p.c, 0.3 * al); ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(p.c, 0.9 * al); ctx.stroke();
  if (pop) {
    ctx.beginPath(); for (let i = 0; i < pop.length; i += 3) { ctx.moveTo(pop[i] + pop[i + 2], pop[i + 1]); ctx.arc(pop[i], pop[i + 1], pop[i + 2], 0, TAU); }
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(p.c, -0.25) : VX.hot(p.c), 0.6 * al); ctx.stroke();
  }
}
// 폭우의 고이는 웅덩이 (T10d): 같은 비의 덩이들을 따로 캔버스에 하나로 이어 그려 (겹친 곳에 테두리가 생기지 않고 번져 이어진다) 한 번에 옮긴다.
// 덩이마다 가장자리를 고르지 않게 흐트러뜨리고 (정해진 굴곡 + 천천히 일렁임), 비가 오는 동안에는 빗방울이 떨어져 물결이 번진다.
// 그친 뒤에는 줄어들며, 가장 컸던 자리에 옅은 젖은 자국이 남았다가 함께 사라진다. 판정 반경(p.r)과 그림의 반경이 같다
const PUD_K = 12, PUD_M = 48, PUD_F = new Float32Array(PUD_M * PUD_K), PUD_C = new Float32Array(PUD_M * PUD_K), PUD_S = new Float32Array(PUD_M * PUD_K), PUD_L = [], PUD_CV = [];
let pudFr = 0, pudN = 0;
function pudPath(g2, n, big, s, add) {
  g2.beginPath();
  for (let i = 0; i < n; i++) {
    const p = PUD_L[i], R = (big ? p.rm : p.r) * s, o = i * PUD_K; if (R + add < 0.6) continue;
    let px = 0, py = 0;
    for (let k = 0; k <= PUD_K + 1; k++) {   // 이웃 점의 가운데를 잇는 곡선 (각지지 않게)
      const j = o + k % PUD_K, rr = R * PUD_F[j] + add, qx = p.x + PUD_C[j] * rr, qy = p.y + PUD_S[j] * rr;
      if (k === 1) g2.moveTo((px + qx) / 2, (py + qy) / 2);
      else if (k > 1) g2.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
      px = qx; py = qy;
    }
    g2.closePath();
  }
}
function drawPuddles(g, nowT) {
  const u = VX.ui(g); if (u.fr === pudFr) return; u.fr = pudFr;
  const L = PUD_L; L.length = 0;
  for (const p of C.S.pools) if (p.rp === g && L.length < PUD_M) L.push(p);
  const n = L.length; if (!n) return;
  const p0 = L[0], age = p0.d - p0.t, dry = age > g.gr ? Math.min(1, (age - g.gr) / C.PUD_DRY) : 0, col = p0.c, Lt = VX.light, wob = RM.matches ? 0 : 1, ts = nowT / 320;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) {
    const p = L[i], e = (dry ? p.rm : p.r) * 1.2 + 3, o = i * PUD_K;
    for (let k = 0; k < PUD_K; k++) {
      const a = k * TAU / PUD_K + p.sd * 9;
      PUD_C[o + k] = Math.cos(a); PUD_S[o + k] = Math.sin(a);
      PUD_F[o + k] = 1 + 0.3 * (hash(p.sd * 40 + k * 1.7) - 0.5) + wob * 0.045 * Math.sin(ts + k * 1.9 + p.sd * 9);
    }
    if (e < 4) continue;
    if (p.x - e < x0) x0 = p.x - e; if (p.x + e > x1) x1 = p.x + e; if (p.y - e < y0) y0 = p.y - e; if (p.y + e > y1) y1 = p.y + e;
  }
  if (x1 < x0) return;
  const k = dpr * sc, cw = Math.ceil((x1 - x0) * k), ch = Math.ceil((y1 - y0) * k);
  let cv2 = PUD_CV[pudN]; if (!cv2) { cv2 = PUD_CV[pudN] = document.createElement('canvas'); cv2.width = cv2.height = 1; cv2.g = cv2.getContext('2d'); }
  pudN++;
  if (cv2.width < cw || cv2.height < ch) { cv2.width = Math.max(cv2.width, cw); cv2.height = Math.max(cv2.height, ch); }
  const g2 = cv2.g;
  g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, cw, ch);
  g2.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  if (dry) { pudPath(g2, n, 1, 1, 0); g2.fillStyle = rgba(col, (Lt ? 0.16 : 0.12) * (1 - dry)); g2.fill(); }   // 젖은 자국 (가장 컸던 자리)
  pudPath(g2, n, 0, 1, 1.1); g2.fillStyle = rgba(col, 0.75); g2.fill();   // 가장자리 띠: 바깥 덩어리에서 안쪽 덩어리를 파낸다
  pudPath(g2, n, 0, 1, -1.1); g2.globalCompositeOperation = 'destination-out'; g2.fillStyle = '#000'; g2.fill();
  g2.globalCompositeOperation = 'source-over'; g2.fillStyle = rgba(col, 0.26); g2.fill();
  pudPath(g2, n, 0, 0.62, 0); g2.fillStyle = rgba(col, 0.14); g2.fill();
  ctx.drawImage(cv2, 0, 0, cw, ch, x0, y0, cw / k, ch / k);
  // 비가 오는 동안: 빗방울이 떨어진 자리에 물결 (덩이마다 하나씩 번갈아, 퍼지며 옅어진다). 거품은 늘
  const tS = VX.t, hot = Lt ? VX.mix(col, -0.3) : VX.hot(col);   // 물결은 게임 시간 (멈추면 같이 멈춘다)
  ctx.lineWidth = 1;
  if (!dry && !RM.matches) for (let i = 0; i < n; i++) {
    const p = L[i]; if (p.r < 7) continue;
    const per = 0.45 + 0.35 * hash(p.sd * 7), tt = tS / per + hash(p.sd * 3), cyc = Math.floor(tt), ph = tt - cyc;
    const a = hash(cyc * 1.7 + p.sd * 11) * TAU, d = Math.sqrt(hash(cyc * 2.3 + p.sd * 5)) * 0.6 * p.r, rr = 1.5 + (2.5 + 0.22 * p.r) * VX.ease(ph, 2);
    ctx.beginPath(); ctx.ellipse(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.8, rr, rr * 0.5, 0, 0, TAU);
    ctx.strokeStyle = rgba(hot, 0.65 * (1 - ph)); ctx.stroke();
  }
  ctx.beginPath(); let any = false;
  for (let i = 0; i < n; i++) {
    const p = L[i]; if (p.r < 9) continue;
    const ph = (nowT / 1100 + hash(p.sd * 13)) % 1, cyc = Math.floor(nowT / 1100 + hash(p.sd * 13)), a = hash(cyc + p.sd * 17) * TAU, d = Math.sqrt(hash(cyc * 1.3 + p.sd * 19)) * 0.55 * p.r;
    const bx = p.x + Math.cos(a) * d, by = p.y + Math.sin(a) * d * 0.8 - ph * 4, br = 1.3 + 3 * ph * Math.min(1, p.r / 25);
    ctx.moveTo(bx + br, by); ctx.arc(bx, by, br, 0, TAU); any = true;
  }
  if (any) { ctx.fillStyle = rgba(col, 0.3); ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(col, 0.9); ctx.stroke(); }
}
// 다중 조준 (T33k-그림, 사용자 2026-12-11 다시): 차례가 오기 전 저격부터 (core maFill) 표적에 네 귀 꺾쇠가 하나씩 크게 나타나 돌며 조여 들어 붙고 ("삐빅"),
//   적을 따라다니며 저마다 다른 빠르기로 숨 쉰다. 차례의 조준이 시작되면 무기에서 붉은 점선이 모든 꺾쇠로 한꺼번에 뻗고 꺾쇠가 더 조여 밝아진 뒤, 저격과 함께 쏜다 (drawRailFx 의 f.ma)
function maBracket(x, y, s, rot, red, al, lw) {
  const l = Math.max(4, s * 0.38);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.beginPath();
  for (let c = 0; c < 4; c++) { const sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1; ctx.moveTo(sx * s, sy * (s - l)); ctx.lineTo(sx * s, sy * s); ctx.lineTo(sx * (s - l), sy * s); }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (lw > 2) { ctx.lineWidth = lw + 3; ctx.strokeStyle = rgba(red, 0.18 * al); ctx.stroke(); }
  ctx.lineWidth = lw; ctx.strokeStyle = rgba(red, al); ctx.stroke(); ctx.restore();
}
function drawMaLock(k, w) {
  const L = w.maT; if (!L || !L.length) return;
  const now = C.S.t, red = VX.light ? MARK_L : MARK_D, x0 = (k + 0.5) * C.LW, y0 = C.H - 2;
  const af = w.aimT > 0 && w.n % C.RL.maN === 0 ? w.aimFx : null, fq = af ? Math.max(0, Math.min(1, 1 - af.t / af.d)) : 0;   // 차례의 조준: 0 -> 1
  const fe = VX.ease(Math.min(1, fq / 0.6), 2);
  for (const m of L) {
    const a = now - m.t0, e = m.e; if (a < 0 || e.dead) continue;
    if (!m.sn) { m.sn = 1; if (a < 0.2) Snd.play('malock'); }
    const u = VX.ui(m), sd = u.sd * 31, v = Math.min(1, a / 0.2), ev = VX.ease(v, 3);
    const base = Math.max(11, e.r + 7), s = base * (1 + 0.9 * (1 - ev)) - fe * Math.min(5, base * 0.3) + (v < 1 ? 0 : 1.2 * Math.sin(now * (4.5 + 2 * hash(sd)) + hash(sd + 1) * 6.3) * (1 - fe));
    const rot = (1 - ev) * (hash(sd + 2) < 0.5 ? -1 : 1) * (0.9 + 0.5 * hash(sd + 3)) + 0.06 * Math.sin(now * 1.3 + sd);
    if (af) {                                   // 무기에서 꺾쇠로 뻗는 점선 (모두 한꺼번에)
      ctx.setLineDash([3, 5]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (e.x - x0) * fe, y0 + (e.y - y0) * fe);
      ctx.lineWidth = 1.1; ctx.strokeStyle = rgba(red, 0.55 * Math.min(1, fq * 3)); ctx.stroke(); ctx.setLineDash([]);
    }
    maBracket(e.x, e.y, s, rot, red, (0.3 + 0.55 * ev) + 0.15 * fe, 1.6 + 0.8 * ev + 0.8 * fe);
    ctx.beginPath(); ctx.arc(e.x, e.y, 1.6 + fe, 0, TAU); ctx.fillStyle = rgba(red, ev); ctx.fill();
    if (v < 1) { VX.add(); VX.glow(e.x, e.y, base * 1.1, red, 0.55 * (1 - v) * Math.min(1, v * 4)); VX.norm(); }   // 붙는 순간
    else if (fe > 0) { VX.add(); VX.glow(e.x, e.y, base * 0.9, red, 0.3 * fe); VX.norm(); }
  }
}
// 다중 조준 탄: 무기 색 저격선 대신 붉은 탄 (가늘고 곧은 심, 옅은 테). 맞은 자리에서 꺾쇠가 안으로 조여 닫히며 빛나고, 네 귀 쪽으로 짧은 불티
function drawMaShot(f, p) {
  const u = VX.ui(f), red = VX.light ? MARK_L : MARK_D, q = 1 - p, base = Math.max(11, (f.r || 10) + 7);
  if (u.n) {
    VX.trail(f.x0, f.y0, f.x1, f.y1, 1.6, red, 0.45, 1);
    for (let c = 0; c < 4; c++) { const b = Math.PI / 4 + c * Math.PI / 2 + (Math.random() - 0.5) * 0.4, v = 90 + 90 * Math.random(); VX.spark(f.ex, f.ey, Math.cos(b) * v, Math.sin(b) * v, 0.14 + 0.08 * Math.random(), 1.2, VX.hot(red), 0, 5, 1); }
  }
  ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1);
  ctx.lineWidth = 7 * p + 1; ctx.strokeStyle = rgba(red, 0.25 * p); ctx.stroke();
  ctx.lineWidth = 2.6 * p + 0.6; ctx.strokeStyle = rgba(red, 0.95 * p); ctx.stroke();
  ctx.lineWidth = 1 * p + 0.3; ctx.strokeStyle = `rgba(255,255,255,${0.9 * p})`; ctx.stroke();
  const c = Math.min(1, q / 0.35), ce = VX.ease(c, 2.5);   // 꺾쇠가 조여 닫힘
  if (c < 1 || p > 0.2) maBracket(f.ex, f.ey, base * (1 - 0.75 * ce) + 2, ce * 0.785, red, Math.min(1, p * 1.6), 2.4);
  VX.add(); hotSpot(f.ex, f.ey, 6 + 10 * ce, red, p); VX.norm();
}
// 임계 폭발 (T33k-그림): 보통 폭발 위에, 모인 치명타 수만큼 원 밖으로 뻗는 빛살과 튀는 눈금 조각
function drawBbBoom(f, p) {
  const u = VX.ui(f), q = 1 - p, col = seenCol(f.c), hot = VX.hot(col), R = f.r, n = f.bb || 0, m = 6 + n, sd = u.sd * 40;
  if (u.n) for (let i = 0; i < n; i++) { const b = -Math.PI / 2 + i * TAU / BB_N, s = R * (2.2 + 1.4 * Math.random()); VX.spark(f.x + Math.cos(b) * R * 0.6, f.y + Math.sin(b) * R * 0.6, Math.cos(b) * s, Math.sin(b) * s, 0.25 + 0.15 * Math.random(), 1.5, hot, 0, 4, 1); }
  const e = VX.ease(q, 2), fd = VX.fade(q);
  ctx.lineCap = 'round'; ctx.beginPath();
  for (let i = 0; i < m; i++) {
    const b = (i + hash(sd + i) * 0.6) / m * TAU, l = R * (0.55 + 0.45 * hash(sd + i * 3.7)), r0 = R * 0.15 + l * e * 0.55, r1 = R * 0.2 + l * (0.3 + 0.7 * e);
    ctx.moveTo(f.x + Math.cos(b) * r0, f.y + Math.sin(b) * r0); ctx.lineTo(f.x + Math.cos(b) * r1, f.y + Math.sin(b) * r1);
  }
  ctx.lineWidth = 1 + 2.2 * fd; ctx.strokeStyle = rgba(hot, 0.85 * fd); ctx.stroke();
}
/* ---------- 저격포: 저격선, 넘어가는 피해, 점사, 연속 사냥, 조준 레이저 (고정, 표식 이전, 균열) ---------- */
// 저격선: 굵고 밝은 선이 서서히 사라지고 가는 흔적이 잠깐 남는다. 포구에 반동 표시. ri: 넘어가는 피해 (가늘고, 넘어간 자리에 불티)
// bu: 점사 무기의 발 (1, 2, 3번째). 발마다 총구 불꽃이 터지고 탄피가 튀고 화약 연기가 조금 오른다 (반동 표시 대신)
function drawRailFx(f, p) {
  const u = VX.ui(f), col = seenCol(f.c), k = f.ri || f.bp ? 0.55 : f.bw ? 0.36 : f.tw ? 0.7 : 1, a = Math.atan2(f.x1 - f.x0, f.y0 - f.y1);
  if (u.n) {
    VX.trail(f.x0, f.y0, f.x1, f.y1, f.bw ? 1.1 : f.ri || f.bp ? 1.8 : 3, col, f.bw ? 0.3 : 0.5, 1);
    if (f.bp || f.bw) for (let i = 0; i < (f.bp ? 6 : 3); i++) { const b = Math.atan2(f.y0 - f.y1, f.x0 - f.x1) + (Math.random() - 0.5) * 2.2, s = (f.bp ? 60 : 50) + 120 * Math.random(); VX.spark(f.x1, f.y1, Math.cos(b) * s, Math.sin(b) * s, 0.12 + 0.12 * Math.random(), 1.1, VX.hot(col), 0, 5, 1); }   // 표지기를 박은 자리 / 감시 사격이 맞은 자리
    if (f.ri) for (let i = 0; i < 5; i++) { const b = Math.random() * TAU, s = 80 + 160 * Math.random(); VX.spark(f.x0, f.y0, Math.cos(b) * s, Math.sin(b) * s, 0.15 + 0.15 * Math.random(), 1.3, VX.hot(col), 0, 4, 1); }
    if (f.bu) railMuzBurst(f, a, col);
  }
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1);
  ctx.lineWidth = (14 * p + 2) * k; ctx.strokeStyle = rgba(col, 0.35 * p); ctx.stroke();
  ctx.lineWidth = (5 * p + 1) * k; ctx.strokeStyle = rgba(col, 0.95 * p); ctx.stroke();
  ctx.lineWidth = (2 * p + 0.5) * k; ctx.strokeStyle = `rgba(255,255,255,${p})`; ctx.stroke();
  if (f.ri) { VX.add(); hotSpot(f.x0, f.y0, 9 + 8 * (1 - p), col, p); VX.norm(); }   // 넘어간 자리
  else if (f.bp) { VX.add(); hotSpot(f.x1, f.y1, 8 + 10 * (1 - p), col, p); VX.norm(); }   // 표지기가 박힌 자리
  else if (f.bw) { VX.add(); hotSpot(f.x1, f.y1, 5 + 4 * (1 - p), col, p); VX.norm(); }   // 감시 사격 (접시의 불빛은 drawBeacon)
  if (f.bu) drawRailMuz(f, p, a, u.sd);
  else if (f.rc) {
    const q = 1 - p;
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(col, p); ctx.beginPath();
    ctx.moveTo(f.x0 - 10, f.y0 - 4); ctx.lineTo(f.x0, f.y0 - 14 - 8 * q); ctx.lineTo(f.x0 + 10, f.y0 - 4); ctx.stroke();
    ctx.beginPath(); ctx.arc(f.x0, f.y0 - 6, 6 + 10 * q, Math.PI, Math.PI * 2); ctx.lineWidth = 2; ctx.stroke();
  }
}
// 점사 한 발의 처음: 총구 앞으로 튀는 불티, 옆으로 튀는 큰 탄피
function railMuzBurst(f, a, col) {
  const sx = Math.sin(a), sy = -Math.cos(a), mx = f.x0 + sx * 11, my = f.y0 + sy * 11, F = fireCol();
  casingAdd(f.x0, f.y0 - 8, a, 1);
  for (let i = 0; i < 4; i++) {
    const b = a + (Math.random() - 0.5) * 0.7, s = 160 + 200 * Math.random();
    VX.spark(mx, my, Math.sin(b) * s, -Math.cos(b) * s, 0.07 + 0.08 * Math.random(), 1.2, i ? F.e : VX.hot(col), 0, 7, 1);
  }
}
// 점사의 총구 불꽃: 앞으로 뻗는 불꽃 혀와 양옆 제동기에서 옆으로 터지는 짧은 불꽃 (발마다 길이와 기울기가 다르다), 그 뒤 옅은 화약 연기가 흔들리며 오른다
function drawRailMuz(f, p, a, sd0) {
  const L = VX.light, F = fireCol(), q = 1 - p, sd = sd0 * 61 + (f.bu || 0) * 7.7, sx = Math.sin(a), sy = -Math.cos(a), nx = -sy, ny = sx;
  const mx = f.x0 + sx * 11, my = f.y0 + sy * 11;
  if (p > 0.45) {
    const e = (p - 0.45) / 0.55, g = 0.8 + 0.2 * VX.ease(Math.min(1, q * 4), 2);
    VX.add(); hotSpot(mx, my, (12 + 5 * hash(sd)) * (0.6 + 0.4 * e), F.o, 0.95 * e); VX.norm();
    for (let pass = 0; pass < 2; pass++) {
      const ks = pass ? 0.5 : 1;
      ctx.beginPath();
      const len = (27 + 13 * hash(sd + 1)) * g * ks, ab = a + (hash(sd + 2) - 0.5) * 0.16;
      flameTo(mx, my, mx + Math.sin(ab) * len, my - Math.cos(ab) * len, (pass ? 1.7 : 3.8), (hash(sd + 3) - 0.5) * 3);
      for (const sg of [-1, 1]) {               // 제동기 옆 불꽃
        const l2 = (11 + 8 * hash(sd + 4 + sg)) * g * ks, b = a + sg * (1.25 + 0.35 * hash(sd + 6 + sg));
        flameTo(mx - sx * 2, my - sy * 2, mx - sx * 2 + Math.sin(b) * l2, my - sy * 2 - Math.cos(b) * l2, pass ? 1.1 : 2.5, sg * 1.5);
      }
      ctx.fillStyle = pass ? (L ? rgba(F.o, 0.95 * e) : `rgba(255,250,230,${0.95 * e})`) : rgba(L ? F.e : F.o, 0.85 * e); ctx.fill();
    }
  }
  const sc = L ? '#7b8798' : '#c9d1db';         // 화약 연기: 퍼지며 옅어진다
  for (let i = 0; i < 3; i++) {
    const h = hash(sd + 11 + i), d = q * (10 + 14 * h), side = (h - 0.5) * 2;
    const x = mx + sx * d * 0.6 + nx * side * (4 + 10 * q) + Math.sin(q * 6 + i * 2) * 2, y = my + sy * d * 0.6 + ny * side * (4 + 10 * q) - q * (6 + 8 * h);
    VX.glow(x, y, 4 + 9 * q * (0.7 + 0.6 * h), sc, (L ? 0.32 : 0.2) * Math.sin(Math.PI * Math.min(1, q * 1.15)) * (0.6 + 0.4 * h));
  }
}
// 연속 사냥: 저격으로 처치한 자리에 작은 ✕ 자국. 두 획이 차례로 빠르게 그어지고 (기울기와 길이가 조금씩 다르다), 남았다가 옅어진다
function drawHuntX(f, p) {
  const u = VX.ui(f), q = 1 - p, sd = u.sd * 37, col = seenCol(f.c), L = VX.light, T = q * f.d;
  const s = 4.5 + Math.min(4, f.r * 0.22), rot = (hash(sd) - 0.5) * 0.5, al = Math.min(1, p / 0.55);
  if (u.n) for (let i = 0; i < 4; i++) { const b = Math.random() * TAU, v = 40 + 70 * Math.random(); VX.spark(f.x, f.y, Math.cos(b) * v, Math.sin(b) * v, 0.15 + 0.1 * Math.random(), 1, VX.hot(col), 0, 6, 1); }
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i < 2; i++) {
      const g = Math.max(0, Math.min(1, (T - i * 0.06) / 0.07)); if (!g) continue;
      const ang = rot + (i ? -1 : 1) * (0.78 + (hash(sd + 1 + i) - 0.5) * 0.25), l = s * (0.9 + 0.25 * hash(sd + 3 + i));
      const cx = Math.cos(ang) * l, cy = Math.sin(ang) * l;
      ctx.moveTo(f.x - cx, f.y - cy); ctx.lineTo(f.x - cx + 2 * cx * VX.ease(g, 2), f.y - cy + 2 * cy * VX.ease(g, 2));
    }
    if (pass === 0) { ctx.lineWidth = 4.2; ctx.strokeStyle = L ? rgba('#ffffff', 0.55 * al) : rgba(col, 0.25 * al); }
    else { ctx.lineWidth = 1.9; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.15) : VX.hot(col), 0.95 * al); }
    ctx.stroke();
  }
}
// 연속 사냥의 연속 처치 눈금: 무기 왼쪽 기지 선 위에 다섯 획 묶음 (넷은 세로, 다섯째는 가로질러 긋는다)
// 새 획은 위에서 내려 그어지며 한 번 빛나고, 연속이 끊기거나 한동안 처치가 없으면 흩어지며 옅어진다
function drawStreak(x, H, w, col) {
  const t = C.S.t, live = w.hs > 0, n = Math.min(5, live ? w.hs : w.hsL || 0); if (!n) return;
  const age = t - (w.hsT == null ? -9 : w.hsT), end = live ? 0 : t - (w.hsE == null ? -9 : w.hsE);
  const al = live ? (age < 3.5 ? 1 : Math.max(0, 1 - (age - 3.5) / 0.6)) : Math.max(0, 1 - end / 0.55);
  if (al <= 0) return;
  const L = VX.light, c = L ? VX.mix(col, -0.2) : col, by = H - 6.5, x0 = x - 38, drop = live ? 0 : end * 10;
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const fresh = live && i === n - 1 ? Math.min(1, age / 0.12) : 1, sd = hash(i * 3.1 + 0.7), dy = drop * (0.6 + sd);
    let ax, ay, bx, by2;
    if (i < 4) { ax = x0 + i * 5.6 + (sd - 0.5) * 1.2; ay = by - 10; bx = ax + 1.6 + (sd - 0.5); by2 = by; }
    else { ax = x0 - 3; ay = by - 2.5; bx = x0 + 20; by2 = by - 9; }
    const ex = ax + (bx - ax) * VX.ease(fresh, 2), ey = ay + (by2 - ay) * VX.ease(fresh, 2) + dy;
    ctx.beginPath(); ctx.moveTo(ax, ay + dy); ctx.lineTo(ex, ey);
    ctx.lineWidth = 4; ctx.strokeStyle = L ? rgba('#ffffff', 0.6 * al) : rgba(c, 0.22 * al); ctx.stroke();
    ctx.lineWidth = 1.9; ctx.strokeStyle = rgba(c, 0.95 * al); ctx.stroke();
    if (live && i === n - 1 && age < 0.3) { VX.add(); hotSpot(ex, ey, 5 + 4 * (1 - age / 0.3), c, 0.7 * (1 - age / 0.3)); VX.norm(); }
  }
}
// 조준 레이저 (T9e): 고정한 적까지 이어진 붉은 레이저와 겹수만큼 이어지는 표식 테두리 (다섯 조각, 천천히 돈다. 이어받은 겹의 끝수는 조각 일부).
//   새로 고정하면 테두리가 벌어졌다 조여 들고, 표식 이전이면 레이저 끝과 테두리가 죽은 자리에서 새 표적으로 미끄러진다 (지나온 자리에 옅은 자국).
//   균열: 겹마다 몸에 금이 하나씩 뻗고 (새 금은 가운데에서 자라 나온다), 겹이 다 차면 금 사이로 붉은 빛이 새어 나온다
const MARK_D = '#ff4660', MARK_L = '#d42a45', CRK = [];
function drawMark(k, w, st) {
  const e = w.mk; if (!e || e.dead || e.y + e.r <= 0) return;
  const u = VX.ui(w), now = C.S.t;
  if (u.lk !== e) { u.lk = e; u.lkT = now; u.cn = 0; }
  const x0 = (k + 0.5) * C.LW, y0 = C.H - 2, t = VX.t, L = VX.light, red = L ? MARK_L : MARK_D, n = Math.max(0, Math.min(5, w.mkN || 0));
  const mx = w.mkX, sl = mx ? Math.min(1, (now - mx.t) / 0.32) : 1, se = VX.ease(sl, 3);
  const tx = sl < 1 ? mx.x + (e.x - mx.x) * se : e.x, ty = sl < 1 ? mx.y + (e.y - mx.y) * se : e.y;
  ctx.lineCap = 'round';
  if (sl < 1) {                               // 미끄러진 자리: 옅어지는 가는 자국
    ctx.beginPath(); ctx.moveTo(mx.x, mx.y); ctx.lineTo(tx, ty);
    ctx.lineWidth = 2.5 * (1 - sl) + 0.5; ctx.strokeStyle = rgba(red, 0.4 * (1 - sl)); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(tx, ty);
  ctx.lineWidth = 3; ctx.strokeStyle = rgba(red, L ? 0.16 : 0.12); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(red, 0.5 + 0.15 * Math.sin(t * 9 + k)); ctx.stroke();
  const ql = mx ? 1 : Math.min(1, (now - u.lkT) / 0.28), R = e.r + 7 + 1.2 * Math.sin(t * 5 + k) + 15 * (1 - VX.ease(ql, 3)), a0 = t * 0.9 + k + 1.4 * (1 - ql);
  const nf = Math.floor(n + 1e-6), fr = n - nf;
  for (let i = 0; i < 5; i++) {
    const a = a0 + i * TAU / 5, on = i < nf, part = !on && i === nf && fr > 0.05, b = part ? TAU / 5 * 0.72 * fr : 0;
    if (part) {                               // 이어받은 겹의 끝수: 조각 일부만 밝게
      ctx.beginPath(); ctx.arc(tx, ty, R, a, a + b); ctx.lineWidth = 2; ctx.strokeStyle = rgba(red, 0.92); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(tx, ty, R + (on ? 0 : 1), a + b, a + TAU / 5 * (on ? 0.72 : 0.35));
    ctx.lineWidth = on ? 2 : 1; ctx.strokeStyle = rgba(red, on ? 0.92 * (0.4 + 0.6 * ql) : 0.3); ctx.stroke();
  }
  if (st.mkV && n > 0) {                     // 표식 (T33k-그림): 대각선 넷에서 몸을 가리키는 작은 화살촉, 겹이 많을수록 크고 진함. 안쪽으로 조금씩 찌르듯 움직인다
    const sz = 2.6 + 0.5 * n, al = 0.45 + 0.1 * n;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const b = Math.PI / 4 + i * Math.PI / 2, d = R + 7 + 2.5 * (1 - Math.abs(Math.sin(t * 4 + i * 0.6))), cx = tx + Math.cos(b) * d, cy = ty + Math.sin(b) * d, ux = -Math.cos(b), uy = -Math.sin(b);
      ctx.moveTo(cx + ux * sz, cy + uy * sz); ctx.lineTo(cx - ux * sz * 0.7 - uy * sz, cy - uy * sz * 0.7 + ux * sz); ctx.lineTo(cx - ux * sz * 0.2, cy - uy * sz * 0.2); ctx.lineTo(cx - ux * sz * 0.7 + uy * sz, cy - uy * sz * 0.7 - ux * sz); ctx.closePath();
    }
    ctx.fillStyle = rgba(red, al * 0.5); ctx.fill(); ctx.lineWidth = 1.2; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(red, al + 0.2); ctx.stroke();
  }
  if (st.crk && sl >= 1) drawCracks(e, u, n, red, now);
  VX.add(); VX.glow(tx, ty, 10, red, 0.35 + 0.1 * n); VX.norm();
}
// 균열의 금: 적마다 정해진 무늬. 금마다 가장자리의 한 점에서 시작해 가운데를 비껴 안쪽으로 잘게 꺾이며 뻗고 (시작 쪽이 굵고 끝이 가늘다),
//   몇 개는 중간에서 짧은 잔가지가 갈라진다. 가운데 한 점에 모이지 않게 해서 거미 다리처럼 보이지 않게 한다. 몸 모양으로 잘라 그린다
const CRB = [];
function drawCracks(e, u, n, red, now) {
  const m = Math.min(5, Math.ceil(n - 1e-6)); if (m <= 0) return;
  if (m > u.cn) { u.cT = u.cn ? now : now - 1; u.cn = m; }   // 새 금이 생긴 때 (처음 볼 때 이미 있던 금은 다 자란 것으로)
  const sd = VX.ui(e).sd * 50, r = e.r, full = n >= 5 - 1e-6, L = VX.light, grow = Math.min(1, (now - u.cT) / 0.16);
  CRK.length = 0; CRB.length = 0;
  for (let i = 0; i < m; i++) {
    const g = i === m - 1 ? grow : 1, a0 = (i * 0.382 + hash(sd)) * TAU, sx = e.x + Math.cos(a0) * r * 1.05, sy = e.y + Math.sin(a0) * r * 1.05;
    const ad = a0 + Math.PI + (hash(sd + i * 2.3) - 0.5) * 1.3, dx = Math.cos(ad), dy = Math.sin(ad), len = r * (0.8 + 0.5 * hash(sd + i * 4.7)) * g;
    const seg = [sx, sy]; let j0 = 0;
    for (let k = 1; k <= 6; k++) {            // 잘게 꺾인 줄기: 옆으로 흔들리되 한쪽으로 멀리 가지 않는다
      j0 = j0 * 0.5 + (hash(sd + i * 9 + k) - 0.5) * r * 0.2;
      const d = len * k / 6; seg.push(sx + dx * d - dy * j0, sy + dy * d + dx * j0);
    }
    CRK.push(seg);
    if (g >= 1 && hash(sd + i * 11) > 0.3) {  // 잔가지: 줄기 중간에서 비스듬히
      const b = 4 + 2 * Math.floor(hash(sd + i * 19) * 2), bx = seg[b], by = seg[b + 1], ab = ad + (hash(sd + i * 13) > 0.5 ? 0.75 : -0.75), bl = r * (0.25 + 0.2 * hash(sd + i * 17));
      CRB.push([bx, by, bx + Math.cos(ab) * bl * 0.5 + Math.cos(ab + 1.6) * r * 0.05, by + Math.sin(ab) * bl * 0.5 + Math.sin(ab + 1.6) * r * 0.05, bx + Math.cos(ab - 0.2) * bl, by + Math.sin(ab - 0.2) * bl]);
    }
  }
  const trace = (list, upto) => { for (const c of list) { const nn = Math.min(c.length, upto); ctx.moveTo(c[0], c[1]); for (let j = 2; j < nn; j += 2) ctx.lineTo(c[j], c[j + 1]); } };
  const dark = L ? 'rgba(60,0,12,' : 'rgba(22,0,8,', pu = full ? 0.8 + 0.2 * Math.sin(now * 7 + sd) : 1;
  ctx.save(); enemyPath(e); ctx.clip();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (full) {                                 // 금 사이로 새는 붉은 빛
    ctx.beginPath(); trace(CRK, 99); trace(CRB, 99); ctx.lineWidth = 4.5; ctx.strokeStyle = rgba(red, (L ? 0.36 : 0.45) * pu); ctx.stroke();
  }
  ctx.beginPath(); trace(CRK, 8); ctx.lineWidth = full ? 2 : 1.7; ctx.strokeStyle = dark + (full ? 0.78 : 0.72) + ')'; ctx.stroke();   // 시작 쪽 (굵게)
  ctx.beginPath(); trace(CRK, 99); trace(CRB, 99); ctx.lineWidth = full ? 1.1 : 0.9; ctx.strokeStyle = dark + '0.7)'; ctx.stroke();      // 전체 (가늘게)
  if (full) { ctx.beginPath(); trace(CRK, 10); ctx.lineWidth = 0.8; ctx.strokeStyle = rgba(VX.hot(red), 0.95 * pu); ctx.stroke(); }    // 달아오른 심
  else if (!L) { ctx.beginPath(); trace(CRK, 10); ctx.lineWidth = 0.7; ctx.strokeStyle = rgba(VX.mix(red, 0.25), 0.8); ctx.stroke(); }   // 어두운 테마: 어두운 몸에 묻히지 않게 붉은 가는 선
  ctx.restore();
  if (full) { VX.add(); VX.glow(e.x, e.y, r * 1.1, red, (L ? 0.22 : 0.3) * pu); VX.norm(); }
}
// 균열 조각: 금이 간 몸에서 적 색 조각이 떨어져 나가 튀었다 떨어지고, 맞은 자리에 붉은 빛이 잠깐 번진다
function drawChip(f, p) {
  const u = VX.ui(f), T = f.d - Math.max(0, f.t), q = T / f.d, col = ECOL[f.et] || '#ff6b6b', L = VX.light, red = L ? MARK_L : MARK_D, sd = u.sd * 60, r = f.r;
  if (u.n) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 40 + 60 * Math.random(); VX.spark(f.x + Math.cos(a) * r * 0.6, f.y + Math.sin(a) * r * 0.6, Math.cos(a) * v, Math.sin(a) * v, 0.25 + 0.2 * Math.random(), 1.2, VX.hot(red), 60, 3, 0); }
  if (T < 0.2) { VX.add(); hotSpot(f.x, f.y, r * (0.5 + 0.6 * T / 0.2), red, 0.7 * (1 - T / 0.2)); VX.norm(); }
  const nc = f.boss ? 7 : 4, al = Math.max(0, 1 - q * q);
  for (let i = 0; i < nc; i++) {               // 조각: 몸 가장자리에서 떨어져 나와 바깥 위로 튀고 돌며 떨어진다
    const a = (hash(sd + i * 3.3) - 0.5) * 3.4 - Math.PI / 2, v = 45 + hash(sd + i * 7.1) * 70, sz = (2.2 + hash(sd + i * 1.7) * 2.6) * (f.boss ? 1.4 : 1);
    const d = r * 0.75 + v * (1 - Math.exp(-4 * T)) / 4, px = f.x + Math.cos(a) * d, py = f.y + Math.sin(a) * d + 180 * T * T, rot = hash(sd + i + 5) * 6.3 + T * (hash(sd + i + 9) - 0.5) * 18;
    ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.beginPath(); ctx.moveTo(-sz, sz * 0.55); ctx.lineTo(sz, 0); ctx.lineTo(-sz * 0.25, -sz * 0.85); ctx.closePath();
    ctx.fillStyle = rgba(col, al); ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = L ? `rgba(60,0,10,${0.6 * al})` : rgba(red, 0.7 * al); ctx.stroke(); ctx.restore();
  }
}
/* ---------- 전격기: 낙뢰, 전기장, 먹구름, 전기 줄, 구전 ---------- */
// 지그재그 경로 (낙뢰 줄기): 옆으로 흔들리며 내려가다 끝에서 표적에 모인다. 점은 out 에 [x0, y0, x1, y1, ...]
function jagPts(out, ax, ay, bx, by, amp, seg) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, n = Math.max(3, Math.round(len / seg));
  out.length = 0; out.push(ax, ay);
  let off = 0;
  for (let j = 1; j < n; j++) {
    const s = j / n; off = off * 0.6 + (Math.random() - 0.5) * 2 * amp;   // 꺾임이 이어지되 한쪽으로 멀리 달아나지 않는다
    const k = Math.min(1, (1 - s) * 4), sl = s + (Math.random() - 0.5) * 0.4 / n;   // 끝 쪽은 표적으로 모인다
    out.push(ax + dx * sl + nx * off * k, ay + dy * sl + ny * off * k);
  }
  out.push(bx, by);
  return out;
}
function tracePts(a, upto) {
  const n = a.length / 2, m = upto == null ? n : Math.max(1, Math.min(n, upto));
  ctx.moveTo(a[0], a[1]);
  for (let i = 1; i < Math.floor(m); i++) ctx.lineTo(a[i * 2], a[i * 2 + 1]);
  const i = Math.floor(m), fr = m - i;
  if (i < n && fr > 0) ctx.lineTo(a[i * 2 - 2] + (a[i * 2] - a[i * 2 - 2]) * fr, a[i * 2 - 1] + (a[i * 2 + 1] - a[i * 2 - 1]) * fr);
}
// 번개 선 세 겹: 넓은 빛, 몸통, 하얀 심지 (밝은 테마는 짙은 몸통). 경로는 미리 만들어 둔다
function boltStroke(col, a, w) {
  const L = VX.light;
  VX.add(); ctx.lineWidth = w * 3.2; ctx.strokeStyle = rgba(col, (L ? 0.3 : 0.24) * a); ctx.stroke(); VX.norm();
  ctx.lineWidth = w; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.4) : col, Math.min(1, a)); ctx.stroke();
  if (!L) { ctx.lineWidth = w * 0.45; ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, a).toFixed(3)})`; ctx.stroke(); }
}
// 낙뢰: 하늘(또는 먹구름)에서 갈라지며 내려꽂히는 줄기. 앞잡이가 빠르게 내려가고 → 번쩍 → 한 번 더 번쩍 → 가는 흔적이 잠깐 남는다
function drawThunder(f, p) {
  const u = VX.ui(f), T = f.d - f.t, L = VX.light, col = f.c, hot = VX.hot(col);
  if (u.n) {
    u.pts = jagPts([], f.x0, f.y0, f.x, f.y, 13, 20);
    u.br = [];
    const n = u.pts.length / 2;
    for (let i = 0, m = 2 + Math.floor(Math.random() * 2); i < m; i++) {   // 곁가지: 줄기 중간에서 비스듬히 아래로
      const j = Math.floor(n * (0.25 + 0.5 * Math.random())), side = Math.random() < 0.5 ? -1 : 1, a = Math.PI / 2 + side * (0.5 + 0.5 * Math.random()), l = 22 + 34 * Math.random();
      const x = u.pts[j * 2], y = u.pts[j * 2 + 1];
      u.br.push(jagPts([], x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, 6, 9));
    }
    for (let i = 0; i < 9; i++) { const a = -Math.PI * Math.random(), s = 120 + 220 * Math.random(); VX.spark(f.x, f.y, Math.cos(a) * s, Math.sin(a) * s * 0.7, 0.18 + 0.2 * Math.random(), 1.5, i % 3 ? hot : col, 500, 3, 1); }
  }
  const lead = 0.05, n = u.pts.length / 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (T < lead) {                            // 앞잡이: 가늘고 흐린 줄기가 빠르게 내려간다
    ctx.beginPath(); tracePts(u.pts, 1 + (n - 1) * T / lead); boltStroke(col, 0.45, 1.3);
    return;
  }
  const s = (T - lead) / (f.d - lead), re = s > 0.28 && s < 0.42 ? 0.85 : 0;   // 한 번 더 번쩍 (같은 길로)
  const a = Math.max(re, VX.fade(s / 0.7)), trace = 0.22 * (1 - s);           // trace: 다 사라진 뒤에도 잠깐 남는 가는 흔적
  ctx.beginPath(); tracePts(u.pts);
  if (a > 0.02) boltStroke(col, a, 2.6); else boltStroke(col, trace, 1);
  if (a > 0.1) { ctx.beginPath(); for (const b of u.br) tracePts(b); boltStroke(col, a * 0.7, 1.3); }
  VX.add();
  const fl = Math.max(a, 0.15 * (1 - s));
  hotSpot(f.x, f.y, 12 + 10 * s, col, fl);                                   // 맞은 자리
  VX.glow(f.x, f.y, 34 + 26 * s, col, 0.5 * fl);
  if (a > 0.3) VX.glow(f.x0, f.y0 + 14, f.cl ? 40 : 46, col, (L ? 0.22 : 0.3) * a, f.cl ? 22 : 26);   // 하늘이 잠깐 밝아진다
  VX.norm();
  ctx.lineCap = 'butt';
}
// 전기장: 바닥에 옅게 번진 빛 위로 짧은 방전이 이리저리 튄다. 서서히 생기고 사라진다
function drawEField(p) {
  const u = VX.ui(p), t = VX.t, L = VX.light, col = p.c, hot = VX.hot(col), age = p.d - p.t, R = p.r, sd = u.sd * 97;
  const al = Math.min(1, age / 0.15) * Math.min(1, p.t / 0.6);
  VX.add(); VX.glow(p.x, p.y, R * (0.97 + 0.03 * Math.sin(t * 5 + sd)), col, (L ? 0.45 : 0.28) * al, R * 0.85); VX.norm();   // 빛 번짐 한 장 (전기장은 많이 깔려 그리기 비용을 아낀다)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  for (let i = 0; i < 2; i++) {             // 방전: 0.07초쯤마다 자리를 옮긴다 (줄마다 박자가 다르다)
    const cyc = Math.floor(t * (13 + 3 * i) + i * 0.37 + sd), h = (q) => hash(cyc * 3.1 + i * 17.3 + sd + q);
    if (h(9) < 0.25) continue;
    const a1 = h(1) * TAU, r1 = R * (0.15 + 0.7 * h(2)), a2 = a1 + (0.8 + 1.6 * h(3)) * (h(4) < 0.5 ? -1 : 1), r2 = R * (0.3 + 0.65 * h(5));
    boltTo(p.x + Math.cos(a1) * r1, p.y + Math.sin(a1) * r1 * 0.8, p.x + Math.cos(a2) * r2, p.y + Math.sin(a2) * r2 * 0.8, sd + i * 7, 5, t * 30);
  }
  ctx.lineWidth = L ? 1.5 : 1.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.35) : hot, 0.85 * al); ctx.stroke();
  if (al > 0.3 && VX.rate(5)) { const a = Math.random() * TAU, r = R * Math.sqrt(Math.random()) * 0.85; VX.spark(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.8, (Math.random() - 0.5) * 20, -18 - 26 * Math.random(), 0.3 + 0.3 * Math.random(), 1 + 0.8 * Math.random(), L ? VX.mix(col, -0.3) : hot, -10, 1, 2); }
  ctx.lineCap = 'butt';
}
// 전기 줄: 연쇄된 적 사이에서 굴곡이 계속 바뀌는 번개 줄. 닿는 폭만큼 빛이 넓다. 고압 방전이면 하얗고 굵다
function drawArc(p) {
  const u = VX.ui(p), t = VX.t, L = VX.light, col = p.c, sd = u.sd * 61, age = p.d - p.t;
  const al = Math.min(1, age / 0.06, p.t / 0.3), w = p.hw;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); boltTo(p.x0, p.y0, p.x1, p.y1, sd, 5 + w * 0.5, t * 16 + sd);
  VX.add(); ctx.lineWidth = w * 1.25; ctx.strokeStyle = rgba(col, (L ? 0.17 : 0.18) * al * (p.hv ? 1.3 : 1)); ctx.stroke(); VX.norm();   // 닿는 폭만큼의 옅은 빛
  if (p.hv) {                                // 고압: 짙은 테두리 안에 하얀 심지
    ctx.lineWidth = 3.8; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.35) : col, 0.95 * al); ctx.stroke();
    ctx.lineWidth = 1.8; ctx.strokeStyle = `rgba(255,255,255,${(0.95 * al).toFixed(3)})`; ctx.stroke();
  } else {
    ctx.lineWidth = L ? 1.6 : 1.8; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.35) : col, 0.9 * al); ctx.stroke();
    if (!L) { ctx.lineWidth = 0.8; ctx.strokeStyle = `rgba(255,255,255,${(0.8 * al).toFixed(3)})`; ctx.stroke(); }
  }
  if (hash(Math.floor(t * 9) * 1.7 + sd) > 0.55) {   // 가끔 곁줄 하나
    ctx.beginPath(); boltTo(p.x0, p.y0, p.x1, p.y1, sd + 13, 9 + w, t * 21);
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : VX.mix(col, 0.5), 0.6 * al); ctx.stroke();
  }
  if (al > 0.5 && VX.rate(2.5)) { const s = Math.random(); VX.spark(p.x0 + (p.x1 - p.x0) * s, p.y0 + (p.y1 - p.y0) * s, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0.2 + 0.2 * Math.random(), 1.2, L ? VX.mix(col, -0.3) : VX.hot(col), 0, 2, 1); }
  ctx.lineCap = 'butt';
}
// 고압 방전: 줄이 사라지는 순간 줄을 따라 굵고 하얀 번개가 번쩍이고 불티가 흩어진다
function drawArcZap(f, p) {
  const u = VX.ui(f), L = VX.light, col = f.c, hot = VX.hot(col);
  if (u.n) for (let i = 0; i < 7; i++) { const s = Math.random(), a = Math.random() * TAU, v = 60 + 120 * Math.random(); VX.spark(f.x0 + (f.x1 - f.x0) * s, f.y0 + (f.y1 - f.y0) * s, Math.cos(a) * v, Math.sin(a) * v, 0.2 + 0.2 * Math.random(), 1.4, i % 2 ? hot : col, 0, 3, 1); }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); boltTo(f.x0, f.y0, f.x1, f.y1, u.sd * 40, 11, u.sd * 9 + (p < 0.6 ? 1 : 0));
  boltStroke(col, p * 1.2, 1.4 + 2.4 * p);
  VX.add(); hotSpot(f.x0, f.y0, 9 + 6 * p, col, p); hotSpot(f.x1, f.y1, 9 + 6 * p, col, p); VX.norm();
  ctx.lineCap = 'butt';
}
// 구전: 천천히 떠가는 번개 구체. 달아오른 속, 닿는 범위만큼 옅게 번진 빛, 바깥으로 뻗었다 사라지는 촉수, 닿은 적에게 뻗는 줄기, 뒤에 남는 불티
const BALLT = [];
function drawBall(p) {
  const u = VX.ui(p), t = VX.t, L = VX.light, col = p.c, hot = VX.hot(col), sd = u.sd * 83, age = p.d - p.t, R = p.r;
  const grow = VX.ease(age / 0.3, 2), endK = p.boom ? 0.35 : 0.45, end = p.t < endK ? 1 - p.t / endK : 0;
  const sw0 = p.boom ? 1 + 0.3 * end : 1 - 0.6 * end, al = Math.min(1, grow) * (p.boom ? 1 : 1 - end), fl = 0.9 + 0.1 * Math.sin(t * 23 + sd) + (p.boom ? 0.4 * end * (0.5 + 0.5 * Math.sin(t * 60)) : 0);
  const gw = p.gw > 0 ? p.gw / 0.35 : 0, gs = gw > 0 ? Math.sin(Math.PI * (1 - gw)) : 0;   // 탐식 (T33j-그림): 막 삼킨 순간 1 → 0, 그동안 살짝 부풀었다 돌아온다
  const sw = sw0 * (1 + 0.1 * gs), rc = R * 0.27 * grow * sw;
  if (VX.rate(16)) VX.spark(p.x + (Math.random() - 0.5) * rc * 1.4, p.y + (Math.random() - 0.5) * rc * 1.4, -p.vx * 0.2 + (Math.random() - 0.5) * 30, -p.vy * 0.2 + (Math.random() - 0.5) * 30, 0.35 + 0.4 * Math.random(), 0.9 + 1 * Math.random(), L ? VX.mix(col, -0.3) : hot, 0, 1.5, 2);   // 뒤에 남는 불티
  VX.add();
  VX.glow(p.x, p.y, R * 0.85 * sw, col, (L ? 0.36 : 0.3) * al * (0.9 + 0.1 * Math.sin(t * 7 + sd)));   // 닿는 범위 (빛 번짐은 적게: 구체가 여럿 떠 있다)
  if (!L) VX.heat(p.x, p.y, rc * 1.7 * fl, col, al);
  if (gw > 0) {                              // 삼키는 순간: 바깥의 옅은 테가 몸 쪽으로 오므라들고 속이 한 번 밝아진다
    VX.glow(p.x, p.y, R * 0.9 * sw, col, (L ? 0.22 : 0.2) * gs * al);
    VX.wave(p.x, p.y, R * sw * (1 + 0.3 * gw), col, (L ? 0.26 : 0.3) * gs * al, 1);
    hotSpot(p.x, p.y, rc * (1.3 + 0.9 * gw), col, 0.55 * gs * al);
  }
  VX.norm();
  if (p.r0 && p.r > p.r0) {                  // 먹은 만큼 (최대 4개) 속을 도는 빛 알갱이: 궤도·빠르기가 저마다 조금씩 다르고 짧은 꼬리를 끈다
    const nm = Math.min(4, Math.round((p.r / p.r0 - 1) / C.TS.dvR));
    ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < nm; i++) {
      const rr = R * sw * (0.26 + 0.2 * hash(sd + i * 3.7)), a = t * (1.3 + 0.7 * hash(sd + i * 5.3)) + i * 2.4 + sd, wob = rr * (1 + 0.06 * Math.sin(t * 3 + i));
      ctx.moveTo(p.x + Math.cos(a - 0.8) * wob, p.y + Math.sin(a - 0.8) * wob); ctx.arc(p.x, p.y, wob, a - 0.8, a);
    }
    ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.3) : hot, 0.45 * al); ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < nm; i++) {
      const rr = R * sw * (0.26 + 0.2 * hash(sd + i * 3.7)), a = t * (1.3 + 0.7 * hash(sd + i * 5.3)) + i * 2.4 + sd, wob = rr * (1 + 0.06 * Math.sin(t * 3 + i));
      ctx.moveTo(p.x + Math.cos(a) * wob + 1.8, p.y + Math.sin(a) * wob); ctx.arc(p.x + Math.cos(a) * wob, p.y + Math.sin(a) * wob, 1.8, 0, TAU);
    }
    ctx.fillStyle = rgba(L ? VX.mix(col, -0.35) : hot, 0.9 * al); ctx.fill();
    ctx.lineCap = 'butt';
  }
  ctx.setLineDash([3, 6]); ctx.lineDashOffset = -t * 14 - sd;   // 닿는 범위: 가늘고 옅은 점선이 천천히 돈다 (빛 번짐보다 싸다)
  ctx.beginPath(); ctx.arc(p.x, p.y, R * sw * Math.min(1, grow), 0, TAU); ctx.lineWidth = 1; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.2) : col, (L ? 0.4 : 0.3) * al); ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
  if (L) {                                  // 밝은 테마: 짙은 테두리의 빛 구슬
    ctx.beginPath(); ctx.arc(p.x, p.y, rc * 0.8, 0, TAU); ctx.fillStyle = rgba(VX.mix(col, 0.35), al); ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(VX.mix(col, -0.42), al); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x - rc * 0.2, p.y - rc * 0.22, rc * 0.3, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${(0.9 * al).toFixed(3)})`; ctx.fill();
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  for (let i = 0; i < 4; i++) {             // 촉수: 속에서 바깥으로 뻗었다 바뀐다 (박자와 길이가 저마다 다르다)
    const cyc = Math.floor(t * (11 + 2 * i) + i * 0.41 + sd), h = (q) => hash(cyc * 2.7 + i * 13.1 + sd + q);
    if (h(7) < 0.2) continue;
    const a = h(1) * TAU, l = R * (0.3 + 0.38 * h(2)) * sw * grow;
    boltTo(p.x + Math.cos(a) * rc * 0.5, p.y + Math.sin(a) * rc * 0.5, p.x + Math.cos(a) * l, p.y + Math.sin(a) * l, sd + i * 5, 5 + 4 * h(3), t * 25);
  }
  let k = 0;                                 // 닿은 적에게 뻗는 줄기
  BALLT.length = 0;
  for (const e of C.S.enemies) { if (e.dead || e.y + e.r <= 0) continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d <= R * sw + e.r * 0.5) BALLT.push(d, e); }
  for (let i = 0; i < BALLT.length && k < 3; i += 2, k++) { const e = BALLT[i + 1]; boltTo(p.x, p.y, e.x, e.y, sd + i * 3, 6, t * 28 + i); }   // 닿은 적 셋까지
  ctx.lineWidth = L ? 1.1 : 1.3; ctx.strokeStyle = rgba(L ? VX.mix(col, -0.12) : hot, (L ? 0.6 : 0.85) * al); ctx.stroke();
  ctx.lineCap = 'butt';
}
// 스파크 (T33j-그림): 구체 속 빛 구슬의 가장자리에서 가까운 적에게 가는 번개가 튄다. 한 번 모양을 바꾸며 깜빡이고, 앞 모양의 옅은 자국이 잠깐 남는다
function drawZap(f, p) {
  const u = VX.ui(f), q = 1 - p, L = VX.light, col = f.c, hot = VX.hot(col), sd = u.sd * 53;
  const dx = f.x1 - f.x0, dy = f.y1 - f.y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const sx = f.x0 + ux * f.r * 0.22, sy = f.y0 + uy * f.r * 0.22, reach = Math.min(1, q / 0.14);
  const ex = sx + (f.x1 - sx) * reach, ey = sy + (f.y1 - sy) * reach, amp = Math.min(10, 3 + len * 0.06) * reach, dk = L ? VX.mix(col, -0.35) : col;
  if (reach >= 1 && !u.hit) {                // 닿는 순간: 작은 불티
    u.hit = 1;
    for (let i = 0; i < 4; i++) { const a = Math.atan2(-uy, -ux) + (Math.random() - 0.5) * 2.6, v = 50 + 70 * Math.random(); VX.spark(f.x1, f.y1, Math.cos(a) * v, Math.sin(a) * v, 0.15 + 0.12 * Math.random(), 1, i % 2 ? hot : col, 0, 2, 1); }
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const k = q < 0.45 ? 0 : 1, a = k ? 0.9 * VX.fade((q - 0.45) / 0.55) : 1;
  if (k) { ctx.beginPath(); boltTo(sx, sy, f.x1, f.y1, sd, amp, 0); ctx.lineWidth = 1; ctx.strokeStyle = rgba(dk, 0.3 * VX.fade((q - 0.45) / 0.55)); ctx.stroke(); }   // 앞 모양의 자국
  ctx.beginPath(); boltTo(sx, sy, ex, ey, sd, amp, k * 1.6);
  if (!k && reach >= 1) {                    // 끝 가까이에서 짧은 곁가지 하나
    const m = 0.62 + 0.15 * hash(sd), mx = sx + (f.x1 - sx) * m, my = sy + (f.y1 - sy) * m, s = hash(sd + 2) < 0.5 ? 1 : -1, bl = Math.min(14, len * 0.22);
    ctx.moveTo(mx, my); ctx.lineTo(mx + (ux * 0.6 - uy * s) * bl * 0.55, my + (uy * 0.6 + ux * s) * bl * 0.55); ctx.lineTo(mx + (ux - uy * s * 0.4) * bl, my + (uy + ux * s * 0.4) * bl);
  }
  boltStroke(col, a, L ? 1.5 : 1.2);
  VX.add();
  hotSpot(sx, sy, 5 + 3 * p, col, 0.8 * p);
  if (reach >= 1) hotSpot(f.x1, f.y1, 9 + 7 * q, col, p);
  VX.norm(); ctx.lineCap = 'butt';
}
// 탐식 (T33j-그림): 구체에 닿은 채 쓰러진 적의 빛 부스러기가 휘어 돌며 구체 속으로 빨려 든다 (점점 빨라지고, 지나온 자리에 짧은 꼬리)
function drawDvr(f, p) {
  const b = f.b; if (!b) return;
  const u = VX.ui(f), q = 1 - p, L = VX.light, col = f.c, hot = VX.hot(col), sd = u.sd * 37;
  if (u.n) {
    u.m = []; const n = 6 + Math.floor(hash(sd) * 3), a0 = hash(sd + 9) * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + (i + 0.6 * hash(sd + i * 1.3)) / n * TAU, r = f.r * (0.5 + 0.8 * hash(sd + i * 2.9)); u.m.push(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 0.5 + 0.7 * hash(sd + i * 4.7), 0.22 * hash(sd + i * 6.1)); }
  }
  const bx = b.x, by = b.y, m = u.m, pt = (i, w, o) => {   // 부스러기 i 의 w 지점: 끝으로 갈수록 빨라지며 한쪽으로 휘어 돈다
    const sx = m[i], sy = m[i + 1], dx = bx - sx, dy = by - sy, e = w * w, bend = m[i + 2] * Math.sin(Math.PI * e) * 0.5;
    o[0] = sx + dx * e - dy * bend; o[1] = sy + dy * e + dx * bend; return o;
  };
  const A = [0, 0], dk = L ? VX.mix(col, -0.3) : hot;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (!L) VX.add();
  for (let i = 0; i < m.length; i += 4) {
    const v = (q - m[i + 3]) / 0.72; if (v <= 0 || v >= 1) continue;
    const aa = Math.min(1, v * 5) * (v > 0.85 ? (1 - v) / 0.15 : 1);
    ctx.beginPath();
    for (let j = 0; j <= 5; j++) { pt(i, Math.max(0, v - 0.3) + Math.min(v, 0.3) * j / 5, A); if (j) ctx.lineTo(A[0], A[1]); else ctx.moveTo(A[0], A[1]); }
    ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(dk, 0.6 * aa); ctx.stroke();
    ctx.beginPath(); ctx.arc(A[0], A[1], 2.2, 0, TAU); ctx.fillStyle = rgba(dk, 0.95 * aa); ctx.fill();
  }
  VX.norm(); ctx.lineCap = 'butt';
}
// 쌍구전 폭발: 속이 번쩍하고, 번개 가지가 사방으로 뻗었다 사라지며, 가장자리만 밝은 물결이 퍼진다
function drawBallBoom(f, p) {
  const u = VX.ui(f), q = 1 - p, R = f.r, col = f.c, hot = VX.hot(col), L = VX.light, e = VX.ease(q, 3), sd = u.sd * 71;
  if (u.n) for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, s = 160 + 260 * Math.random(); VX.spark(f.x, f.y, Math.cos(a) * s, Math.sin(a) * s, 0.25 + 0.3 * Math.random(), 1.6, i % 3 ? hot : col, 0, 4, 1); }
  VX.add();
  hotSpot(f.x, f.y, 22 + 22 * q, col, p * p);
  VX.glow(f.x, f.y, R * (0.45 + 0.6 * e), col, 0.45 * p);
  VX.wave(f.x, f.y, R * (0.12 + 0.88 * e), col, 0.75 * VX.fade(q), q);
  VX.norm();
  if (q < 0.6) {
    const a1 = 1 - q / 0.6, reach = Math.min(1, q / 0.12);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const an = (i + hash(sd + i * 3.3) * 0.8) / 8 * TAU, l = R * (0.55 + 0.45 * hash(sd + i * 5.1)) * reach;
      boltTo(f.x, f.y, f.x + Math.cos(an) * l, f.y + Math.sin(an) * l, sd + i * 7, 7, q < 0.25 ? 0 : 1);
    }
    boltStroke(col, a1, 1.7);
    ctx.lineCap = 'butt';
  }
}
// 먹구름 그림: 겹친 부드러운 덩어리 (덩어리마다 위는 밝고 밑은 어둡다), 납작하고 어두운 밑면, 작은 덩어리로 결이 진 가장자리.
// 처음 쓸 때 한 번 그려 둔다 (모양 세 가지 x 밝은/어두운 테마). 번개 빛 그림은 같은 모양을 안쪽부터 밝게 칠한 것
const CLOUD = {}, CLOUD_W = 320, CLOUD_H = 160, CLOUD_B = 118;   // 그림 크기, 밑면 높이
function cloudBake(key, s) { CLOUD[key] = s; if (window.createImageBitmap) createImageBitmap(s).then((b) => { CLOUD[key] = b; }, () => {}); return s; }
function cloudSpr(v, L, sm) {
  const key = (sm ? 's' : 'k') + v + (L ? 'L' : 'D'); if (CLOUD[key]) return CLOUD[key];
  const s = document.createElement('canvas'); s.width = CLOUD_W; s.height = CLOUD_H;
  const g = s.getContext('2d'), tmp = document.createElement('canvas'), tg = tmp.getContext('2d'), B = CLOUD_B;
  const pal = sm ? (L ? ['#b9a998', '#8c7868', '#5e4c40'] : ['#cbc3c0', '#99908f', '#5f5658']) : L ? ['#d4d7df', '#9399a8', '#5d6372'] : ['#bcc4da', '#7b83a0', '#454b64'];
  let sd = v * 17.3 + 1.1; const rn = () => hash(sd += 1.618);
  const lobes = [];
  for (let i = 0; i < 7; i++) {                 // 큰 덩어리: 가운데가 높은 둥근 지붕
    const u = (i + 0.5) / 7, dome = Math.sin(Math.PI * u), r = 22 + 22 * dome + 8 * rn();
    lobes.push([34 + 252 * u + (rn() - 0.5) * 16, B - r * 0.45 - 28 * dome + (rn() - 0.5) * 8, r]);
  }
  for (let i = 0; i < 4; i++) {                 // 위로 솟은 덩어리
    const u = 0.22 + 0.56 * rn(), dome = Math.sin(Math.PI * u), r = 16 + 14 * dome + 6 * rn();
    lobes.push([34 + 252 * u, B - 38 - 40 * dome - r * 0.25, r]);
  }
  for (let i = 0; i < 18; i++) {                // 가장자리의 작은 덩어리 (결)
    const u = 0.04 + 0.92 * rn(), dome = Math.sin(Math.PI * u), r = 6 + 8 * rn();
    lobes.push([30 + 260 * u, B - 6 - (dome * 76 + 4) * (0.8 + 0.25 * rn()) + r * 0.35, r]);
  }
  lobes.sort((a, b) => a[1] - b[1]);            // 위(뒤)부터 그린다: 아래 덩어리의 밝은 윗면이 위 덩어리의 어두운 밑면을 덮어 덩어리가 겹쳐 보인다
  for (const [x, y, r] of lobes) {
    const n = Math.ceil(r * 2 + 4), c = n / 2; tmp.width = tmp.height = n;
    let gr = tg.createLinearGradient(0, c - r, 0, c + r); gr.addColorStop(0, pal[0]); gr.addColorStop(0.55, pal[1]); gr.addColorStop(1, pal[2]);
    tg.fillStyle = gr; tg.fillRect(0, 0, n, n);
    gr = tg.createRadialGradient(c, c - r * 0.1, 0, c, c, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,.95)'); gr.addColorStop(0.8, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = gr; tg.fillRect(0, 0, n, n); tg.globalCompositeOperation = 'source-over';
    g.drawImage(tmp, x - c, y - c);
  }
  let gr = g.createLinearGradient(0, B - 4, 0, B + 8);   // 밑면을 납작하게 자른다
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = gr; g.fillRect(0, B - 4, CLOUD_W, CLOUD_H);
  gr = g.createLinearGradient(0, B - 96, 0, B + 2);       // 전체가 위는 밝고 밑으로 갈수록 어둡다 (덩어리 하나하나가 공처럼 보이지 않게)
  gr.addColorStop(0, sm ? 'rgba(255,240,225,.3)' : 'rgba(240,244,255,.32)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, L ? 'rgba(34,38,50,.5)' : 'rgba(12,14,26,.55)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, CLOUD_W, CLOUD_H);
  g.globalCompositeOperation = 'source-over';
  return cloudBake(key, s);
}
function cloudLit(v, L, col, sm) {
  const key = 'l' + (sm ? 's' : '') + v + (L ? 'L' : 'D') + col; if (CLOUD[key]) return CLOUD[key];
  const s = document.createElement('canvas'); s.width = CLOUD_W; s.height = CLOUD_H;
  const g = s.getContext('2d'); g.drawImage(cloudSpr(v, L, sm), 0, 0);
  const gr = g.createRadialGradient(CLOUD_W / 2, CLOUD_B - 26, 0, CLOUD_W / 2, CLOUD_B - 26, CLOUD_W * 0.5);
  gr.addColorStop(0, VX.mix(col, 0.85)); gr.addColorStop(0.35, rgba(VX.mix(col, 0.55), 0.85)); gr.addColorStop(1, rgba(col, 0.2));
  g.globalCompositeOperation = 'source-in'; g.fillStyle = gr; g.fillRect(0, 0, CLOUD_W, CLOUD_H);
  return cloudBake(key, s);
}
// 낙진 구름 그림 (T33i-그림 3차): 밑면을 자르지 않은 둥근 뭉게 덩어리 (위는 밝고 밑은 탁하다). 모양 세 가지 x 밝은/어두운 테마.
// lit: 같은 모양을 가운데부터 무기 색으로 칠한 것 (속에서 비치는 빛)
const FALL_W = 220, FALL_H = 170;
function falloutSpr(v, L, col) {
  const key = 'f' + v + (L ? 'L' : 'D') + (col || ''); if (CLOUD[key]) return CLOUD[key];
  const s = document.createElement('canvas'); s.width = FALL_W; s.height = FALL_H;
  const g = s.getContext('2d');
  if (col) {
    g.drawImage(falloutSpr(v, L), 0, 0);
    const gr = g.createRadialGradient(FALL_W / 2, FALL_H * 0.56, 0, FALL_W / 2, FALL_H * 0.56, FALL_W * 0.46);
    gr.addColorStop(0, VX.mix(col, 0.6)); gr.addColorStop(0.4, rgba(col, 0.75)); gr.addColorStop(1, rgba(col, 0.08));
    g.globalCompositeOperation = 'source-in'; g.fillStyle = gr; g.fillRect(0, 0, FALL_W, FALL_H);
    return cloudBake(key, s);
  }
  const tmp = document.createElement('canvas'), tg = tmp.getContext('2d'), cx = FALL_W / 2, cy = FALL_H / 2 + 4;
  const pal = L ? ['#d3cbc1', '#a0968a', '#6b6158'] : ['#d2cbc3', '#9d948c', '#585154'];
  let sd = v * 23.1 + 4.2; const rn = () => hash(sd += 1.618);
  const lobes = [];
  for (let i = 0; i < 10; i++) {                // 둘레의 큰 덩어리 (위쪽이 더 크게 부푼다)
    const a = (i + (rn() - 0.5) * 0.5) / 10 * TAU, up = Math.max(0, -Math.sin(a));
    lobes.push([cx + Math.cos(a) * 62, cy + Math.sin(a) * 34, 21 + 9 * up + 6 * rn()]);
  }
  for (let i = 0; i < 5; i++) lobes.push([cx + (rn() - 0.5) * 70, cy + (rn() - 0.5) * 24, 28 + 8 * rn()]);   // 속을 채우는 덩어리
  for (let i = 0; i < 4; i++) { const u = 0.15 + 0.7 * rn(); lobes.push([cx - 58 + 116 * u, cy - 40 - 16 * Math.sin(Math.PI * u) * rn(), 14 + 8 * rn()]); }   // 위로 솟은 혹
  for (let i = 0; i < 12; i++) {                // 가장자리의 작은 덩어리 (결, 위쪽에 많게)
    const a = -Math.PI / 2 + (rn() - 0.5) * 4.2, k = 0.86 + 0.16 * rn();
    lobes.push([cx + Math.cos(a) * 76 * k, cy + Math.sin(a) * 44 * k - 4, 8 + 7 * rn()]);
  }
  lobes.sort((a, b) => a[1] - b[1]);            // 위(뒤)부터: 아래 덩어리의 밝은 윗면이 위 덩어리의 그늘진 밑면을 덮는다
  for (const [x, y, r] of lobes) {
    const n = Math.ceil(r * 2 + 4), c = n / 2; tmp.width = tmp.height = n;
    let gr = tg.createLinearGradient(0, c - r, 0, c + r); gr.addColorStop(0, pal[0]); gr.addColorStop(0.55, pal[1]); gr.addColorStop(1, pal[2]);
    tg.fillStyle = gr; tg.fillRect(0, 0, n, n);
    gr = tg.createRadialGradient(c, c - r * 0.1, 0, c, c, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,.95)'); gr.addColorStop(0.8, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = gr; tg.fillRect(0, 0, n, n); tg.globalCompositeOperation = 'source-over';
    g.drawImage(tmp, x - c, y - c);
  }
  const gr = g.createLinearGradient(0, cy - 70, 0, cy + 55);   // 전체가 위는 밝고 밑으로 갈수록 탁하다
  gr.addColorStop(0, 'rgba(255,246,232,.32)'); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, L ? 'rgba(40,34,30,.45)' : 'rgba(14,12,20,.55)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, FALL_W, FALL_H);
  g.globalCompositeOperation = 'source-over';
  return cloudBake(key, s);
}
// 먹구름: 전장 위쪽을 천천히 흘러 다닌다. 뒤의 작은 덩어리가 따로 흘러 윤곽이 천천히 바뀐다. 속에서 가끔 번개 빛이 비치고,
// 낙뢰를 떨어뜨리는 순간 속이 크게 밝아진다. 낙뢰 뒤에는 밑으로 옅은 비 자락이 비스듬히 내리다 그친다
const CLP = [0, 0], CLR = [];               // 먹구름 자리, 무기 칸별 마지막 낙뢰 때
function drawCloud(k, st) {
  const S = C.S, t = VX.t, L = VX.light, col = st.color, c = C.cloudPos(k, S.t, CLP), x = c[0], y = c[1];
  let flash = 0;
  if (CLR[k] == null || CLR[k] > S.t) CLR[k] = -9;   // 새 게임
  for (const f of S.fx) if (f.k === 'thunder' && f.cl && Math.abs(f.x0 - x) < 2 && Math.abs(f.y0 - y) < 2) { flash = Math.max(flash, f.t / f.d); CLR[k] = Math.max(CLR[k], S.t - (f.d - f.t)); }
  const v = k % 3, dw = 176, dh = dw * CLOUD_H / CLOUD_W, top = y + 12 - dh * CLOUD_B / CLOUD_H;
  const ox = Math.sin(t * 0.21 + k * 2.1) * 18, oy = Math.sin(t * 0.33 + k) * 3;   // 뒤 덩어리 (다른 모양, 작게)
  ctx.globalAlpha = L ? 0.8 : 0.85; ctx.drawImage(cloudSpr((v + 1) % 3, L), x - dw * 0.36 + ox, top - 14 + oy, dw * 0.72, dh * 0.72);
  ctx.globalAlpha = L ? 0.9 : 0.94; ctx.drawImage(cloudSpr(v, L), x - dw / 2, top, dw, dh);
  ctx.globalAlpha = 1;
  const amb = hash(Math.floor(t * 5) * 1.3 + k * 7.7) > 0.82 ? 0.25 + 0.2 * hash(Math.floor(t * 5) + k) : 0, lit = Math.max(flash, amb);   // 가끔 속에서 번쩍
  if (lit > 0.02) {
    VX.add();
    ctx.globalAlpha = Math.min(1, lit * (L ? 0.95 : 0.8)); ctx.drawImage(cloudLit(v, L, col), x - dw / 2, top, dw, dh); ctx.globalAlpha = 1;
    if (flash > 0.3) VX.glow(x, y + 10, 46, col, (L ? 0.45 : 0.6) * flash, 22);   // 낙뢰가 나가는 자리
    VX.norm();
  }
  const ra = Math.max(0, 1 - (S.t - CLR[k]) / 1.6);   // 비 자락
  if (ra > 0.02) {
    const y0 = y + 12, len = 120, rc = L ? '74,84,104' : '176,188,216', gr = ctx.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, `rgba(${rc},${(0.55 * ra).toFixed(3)})`); gr.addColorStop(1, `rgba(${rc},0)`);
    ctx.strokeStyle = gr; ctx.lineWidth = 1.1; ctx.lineCap = 'round'; ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const h1 = hash(k * 13 + i * 1.7), ph = (t * (1.2 + 0.5 * h1) + hash(i * 3.3 + k)) % 1, yy = y0 + ph * len, xx = x + (h1 - 0.5) * 130 - ph * len * 0.22;
      ctx.moveTo(xx, yy); ctx.lineTo(xx - 2.6, yy + 11);
    }
    ctx.stroke(); ctx.lineCap = 'butt';
  }
}
// 분열 탄창이 갈라지는 순간 (T32b): 맞은 자리에서 Y자 빛 줄 두 갈래가 짧게 뻗고, 뿌리부터 떨어져 잔상만 남았다 사라진다. 작은 파편 알갱이. 2차는 가늘고 옅다
function drawSplitFx(f, p) {
  const q = 1 - p, g1 = f.gen === 1, c = f.c, L = VX.light, Lg = g1 ? 34 : 24, hd = Lg * (1 - Math.pow(1 - Math.min(1, q * 2.6), 2)), tl = Lg * Math.max(0, (q - 0.22) / 0.78) * 0.92;
  if (!f.sp) { f.sp = 1; for (const a of f.a) for (let k = 0; k < (g1 ? 2 : 1); k++) { const v = 90 + 80 * Math.random(), b = a + (Math.random() - 0.5) * 0.6; VX.spark(f.x, f.y, Math.cos(b) * v, Math.sin(b) * v, 0.22 + 0.12 * Math.random(), 0.9 + 0.6 * Math.random(), L ? VX.hot(c) : VX.mix(c, 0.5), 0, 4, 0); } }
  if (g1) { VX.add(); VX.glow(f.x, f.y, 13 * (1 - 0.4 * q), c, 0.75 * p * p); VX.norm(); }   // 빛 번짐은 1차에만 (drawImage 를 아낀다)
  if (hd - tl < 1) return;
  ctx.lineCap = 'round';
  let sx = 0, sy = 0; for (const a of f.a) { sx += Math.cos(a); sy += Math.sin(a); }
  const sl = Math.hypot(sx, sy) || 1, ux = sx / sl, uy = sy / sl, st = Lg * 0.38 * Math.max(0, 1 - q * 1.6);   // 갈래의 가운데 방향, 들어온 쪽 줄기 (먼저 사라짐)
  if (st > 1) { ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - ux * st, f.y - uy * st); ctx.lineWidth = g1 ? 1.6 : 1.1; ctx.strokeStyle = rgba(L ? VX.mix(c, -0.25) : VX.mix(c, 0.55), 0.7 * p); ctx.stroke(); }
  for (let i = 0; i < f.a.length; i++) {
    const a = f.a[i], cs = Math.cos(a), sn = Math.sin(a), m = (tl + hd) / 2;   // 갈래는 가운데 방향으로 나와 바깥으로 휜다 (Y 자)
    const x0 = f.x + cs * tl, y0 = f.y + sn * tl, x1 = f.x + cs * hd, y1 = f.y + sn * hd, mx = f.x + (cs * 0.55 + ux * 0.45) * m, my = f.y + (sn * 0.55 + uy * 0.45) * m;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = (g1 ? 4.2 : 3) * (0.5 + 0.5 * p); ctx.strokeStyle = rgba(c, (L ? 0.32 : 0.3) * p); ctx.stroke();
    ctx.lineWidth = g1 ? 1.6 : 1.1; ctx.strokeStyle = rgba(L ? VX.mix(c, -0.25) : VX.mix(c, 0.55), 0.95 * p); ctx.stroke();
  }
}
// 사령 나팔의 소환 (T32e, 사용자가 고른 안 C): 쓰러진 자리에서 넋 한 줄기가 레인 아래로 흘러내리고,
// 바닥(무기 상태 글자 위)에서 납작한 소환진이 선을 따라 그려지며 열리고 짧은 빛 기둥이 솟았다 사그라든다
function drawAllySummon(f, p) {
  const T = (1 - p) * f.d, c = f.c, L = VX.light, ln = L ? VX.mix(c, -0.25) : VX.mix(c, 0.35), sd = f.sd;
  const R = (f.r * 1.5 + 9) * (f.big ? 1.15 : 1), y = f.y;
  // 넋: 쓰러진 자리 → 소환 자리, f.w 초(멀면 BUGLE.soul 초). 작은 불꽃 머리가 살짝 일렁이는 길을 후다닥 내려가다 소환 자리에 가까워질수록 주춤하며 느려지고(감속 곡선, 사용자 2026-12-11),
  // 꼬리는 머리가 조금 전에 있던 자리라 빠를 때 길고 느려지면 따라붙는다. 닿으면 바닥으로 빨려 든다
  const S0 = f.w || 0.2, T0 = S0 * 0.75;
  const dx = f.x - f.ex, dy = y - f.ey, D = Math.hypot(dx, dy);
  if (D > R * 1.5 && T < S0 + 0.25) {
    const eo = (v) => 1 - Math.pow(1 - v, 3), u = Math.min(1, T / S0), hd = eo(u), lu = 0.22, tl0 = eo(1 - lu);
    const tl = T < S0 ? eo(Math.max(0, u - lu)) : tl0 + (1 - tl0) * VX.ease(Math.min(1, (T - S0) / 0.25), 2), bw = (sd - 0.5) * 0.5 * D;
    const cx = (f.ex + f.x) / 2 + bw * dy / D, cy = (f.ey + y) / 2 - bw * dx / D, nx = -dy / D, ny = dx / D, ph = sd * 6.3 + VX.t * 9;
    const at = (v) => { const w = 1 - v, o = Math.sin(v * 9 + ph) * 3.5 * Math.sin(v * Math.PI); return [w * w * f.ex + 2 * w * v * cx + v * v * f.x + nx * o, w * w * f.ey + 2 * w * v * cy + v * v * y + ny * o]; };
    if (hd - tl > 0.004) {
      const N = 12; let [px, py] = at(tl);
      ctx.lineCap = 'round';
      for (let i = 1; i <= N; i++) {           // 꼬리: 머리 쪽으로 갈수록 굵고 진하다
        const s = i / N, [qx, qy] = at(tl + (hd - tl) * s), k = s * s;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy);
        ctx.lineWidth = 1 + 7 * k; ctx.strokeStyle = rgba(c, (L ? 0.2 : 0.18) * k); ctx.stroke();
        ctx.lineWidth = 0.6 + 1.8 * k; ctx.strokeStyle = rgba(ln, 0.85 * s); ctx.stroke();
        px = qx; py = qy;
      }
    }
    if (T < S0) {                               // 머리: 작은 넋불 (뒤로 꼬리 난 물방울), 둘레 빛과 흩어지는 불티
      const [hx, hy] = at(hd), [bx, by] = at(Math.max(0, hd - 0.03)), l = Math.hypot(hx - bx, hy - by) || 1, ux = (hx - bx) / l, uy = (hy - by) / l;
      const fl = 1 + 0.15 * Math.sin(VX.t * 37 + sd * 20), z = 3.6 * fl * Math.min(1, T / 0.06);
      VX.add(); VX.glow(hx, hy, 12, c, L ? 0.5 : 0.6); VX.norm();
      ctx.beginPath(); ctx.arc(hx, hy, z, Math.atan2(uy, ux) - Math.PI / 2, Math.atan2(uy, ux) + Math.PI / 2, true);
      ctx.lineTo(hx - ux * z * 2.6, hy - uy * z * 2.6); ctx.closePath();
      ctx.fillStyle = L ? rgba(c, 0.6) : VX.mix(c, 0.45); ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = L ? VX.mix(c, -0.3) : '#ffffff'; ctx.stroke();
      for (let n = VX.rate(40); n > 0; n--) VX.spark(hx + (Math.random() - 0.5) * 5, hy + (Math.random() - 0.5) * 5, -ux * 20 + (Math.random() - 0.5) * 30, -uy * 20 - 15 * Math.random(), 0.3 + 0.25 * Math.random(), 0.9 + 0.7 * Math.random(), L ? VX.hot(c) : VX.mix(c, 0.5), 0, 3, 2);
    }
  }
  if (T < T0) return;   // 넋이 닿을 무렵부터. s: 그 뒤 흐른 초. 열리는 빠르기는 그대로, 다 열린 뒤 천천히 은은하게 사그라든다(남는 시간 BUGLE.fade, 사용자 2026-12-11)
  const s = T - T0, hold = 0.45, out = Math.min(1, Math.max(0, (s - hold) / Math.max(0.2, f.d - T0 - hold))), sm = 0.8, al = 1 - out * out * (3 - 2 * out);
  {                           // 소환진: 납작한 고리가 선이 따라 그려지며 열리고, 조금 퍼지며 옅어진다. 안쪽 고리는 반대로 늦게
    const tr = VX.ease(Math.min(1, s / 0.28), 2), rx = R * sm * (0.8 + 0.2 * tr + 0.3 * out), ry = rx * 0.3, tilt = (sd - 0.5) * 0.12, P = rx * 6.6;
    ctx.beginPath(); ctx.ellipse(f.x, y - 2, rx, ry, tilt, 0, Math.PI * 2); ctx.fillStyle = rgba(c, (L ? 0.13 : 0.12) * tr * al); ctx.fill();
    ctx.setLineDash([P * tr, P]); ctx.lineDashOffset = -P * (0.25 + sd * 0.5);
    ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(ln, 0.85 * al); ctx.stroke();
    const t2 = VX.ease(Math.max(0, Math.min(1, (s - 0.09) / 0.3)), 2);
    if (t2 > 0) { ctx.beginPath(); ctx.ellipse(f.x, y - 2, rx * 0.62, ry * 0.62, -tilt, 0, Math.PI * 2); ctx.setLineDash([P * 0.62 * t2, P]); ctx.lineDashOffset = P * 0.62 * (0.75 - sd * 0.4);
      ctx.lineWidth = 1; ctx.strokeStyle = rgba(ln, 0.55 * al); ctx.stroke(); }
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
    for (let i = 0; i < 3; i++) {   // 고리 위 작은 마디 셋 (흐트러진 자리, 고리가 그려진 뒤 차례로)
      const u = Math.max(0, Math.min(1, (tr - 0.5 - i * 0.15) / 0.2)); if (u <= 0) continue;
      const a = (sd + i * 0.31 + hash(sd * 7 + i) * 0.12) * Math.PI * 2, px = f.x + Math.cos(a) * rx, py = y - 2 + Math.sin(a) * ry;
      ctx.beginPath(); ctx.moveTo(px, py - 2.5 * u); ctx.lineTo(px, py + 2.5 * u); ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(ln, 0.8 * al); ctx.stroke();
    }
  }
  {                           // 빛 기둥: 바닥에서 가는 빛 기둥이 짧게 솟았다 가늘어지며 사그라든다. 바닥에 옅은 빛, 불티 몇 개
    const up = VX.ease(Math.min(1, s / 0.2), 2), h = (66 + f.r * 2.4) * 0.7 * up * (1 - 0.35 * out), w = R * sm * 0.9 * (1 - 0.5 * out);
    VX.add();
    VX.column(f.x, y - h, y, w, c, (L ? 0.42 : 0.34) * al * (0.6 + 0.4 * up));
    if (s < 0.6) VX.glow(f.x, y - 2, R * sm * 1.1, c, (L ? 0.28 : 0.3) * (1 - s / 0.6), R * 0.35);
    VX.norm();
    const g = ctx.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, rgba(ln, 0)); g.addColorStop(1, rgba(ln, 0.7 * al));
    ctx.fillStyle = g; ctx.fillRect(f.x - 0.7, y - h, 1.4, h);
    if (s < 0.3 || out > 0 && out < 0.7) for (let n = VX.rate(s < 0.3 ? 14 : 3); n > 0; n--) VX.spark(f.x + (Math.random() - 0.5) * w * 1.4, y - 2 - Math.random() * h * 0.3, (Math.random() - 0.5) * 10, -40 - 50 * Math.random(), 0.4 + 0.3 * Math.random(), 0.9 + 0.7 * Math.random(), L ? VX.hot(c) : VX.mix(c, 0.5), 0, 2, 2);
  }
}
// 처치로 강화 조각을 얻음 (T32f 안 C, 자석 코어·강화 공명기·보급 상자 공용)
const SHD_F = '#ffc83d', SHD_S = '#b07a00';

function shdIcon(x, y, z, al, sx) {        // 강화 조각 그림(SHARD): 꼭짓점이 위인 노란 육각 + 금선, 마주 보는 꼭짓점을 잇는 옅은 선 셋. sx: 가로 눌림(돌 때)
  sx = sx == null ? 1 : sx; const P = [];
  for (let k = 0; k < 6; k++) { const b = -Math.PI / 2 + k * 1.0472; P.push([x + Math.cos(b) * z * sx, y + Math.sin(b) * z]); }
  ctx.beginPath(); P.forEach((q, k) => ctx[k ? 'lineTo' : 'moveTo'](q[0], q[1])); ctx.closePath();
  ctx.fillStyle = rgba(SHD_F, 0.92 * al); ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.1, z * 0.16); ctx.strokeStyle = rgba(SHD_S, al); ctx.stroke();
  ctx.beginPath(); for (let k = 0; k < 3; k++) { ctx.moveTo(P[k][0], P[k][1]); ctx.lineTo(P[k + 3][0], P[k + 3][1]); }
  ctx.lineWidth = Math.max(0.8, z * 0.09); ctx.strokeStyle = rgba(SHD_S, 0.45 * al); ctx.stroke(); ctx.lineJoin = 'miter';
}
function shdText(txt, x, y, px, al, align) {
  ctx.font = px + 'px "Do Hyeon", sans-serif'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.strokeStyle = `rgba(${TC.dmgStroke},${0.85 * al})`; ctx.strokeText(txt, x, y);
  ctx.fillStyle = `rgba(${TC.dmg3},${al})`; ctx.fillText(txt, x, y); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'miter';
}
function drawShardFx(f, p) {
  if (f.z) { ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.z, f.z); ctx.translate(-f.x, -f.y); drawShardFx(Object.assign({}, f, { z: 0 }), p); ctx.restore(); return; }
  const q = 1 - p, T = q * f.d, L = VX.light, txt = '+' + fmtInt(f.n);
  // 큰 조각 하나가 동전처럼 한 바퀴 돌며 천천히 떠오르고(면이 반짝), 아래에 작은 +N (T32f 안 C)
  const al = Math.min(1, T / 0.08, p / 0.35), y = f.y - f.r * 0.5 - 6 - 26 * VX.ease(q, 2), z = 11 * (0.6 + 0.4 * Math.min(1, T / 0.15));
  const sx = Math.cos(q * Math.PI * 2) * 0.75 + (Math.cos(q * Math.PI * 2) >= 0 ? 0.25 : -0.25);
  VX.add(); VX.glow(f.x, y, z * 2.2, SHD_F, (L ? 0.25 : 0.35) * al * Math.max(0, 1 - q * 1.3)); VX.norm();
  shdIcon(f.x, y, z, al, Math.abs(sx));
  const tw = Math.max(0, 1 - Math.abs(T - 0.3) / 0.14); if (tw > 0) m3Star(ctx, f.x + z * 0.45 * Math.abs(sx), y - z * 0.55, 7 * tw, L ? SHD_S : '#fff6d0', tw * al);
  shdText(txt, f.x, y + z + 10, 15, al);
}
// 결전의 북 (T33n): 보스가 나타나면 성벽 가운데에 북이 솟아 두 번 울리고, 울릴 때마다 붉은 물결 띠가 전장 아래에서 위로 올라간다 (북 쪽이 앞선 활 모양, 뒤로 불티).
// 무기 칸의 차례 맥박과 켜진 동안 줄어드는 띠는 spRally. 값: 울리는 때 b, 띠가 다 오르는 시간 up
const RALLY = { col: '#e5413b', b: [0.12, 0.44], up: 0.95, end: 1.7 };
function rallyFront(u, top, W, x, i, T) {   // 띠 앞머리의 높이: 가운데가 앞서고 양옆이 처지며 살짝 일렁인다
  const k = (x - W / 2) / (W / 2);
  return top - (top + 40) * VX.ease(u, 2) + (18 + 22 * u) * k * k + 3 * Math.sin(x * 0.045 + i * 2.1 + T * 5);
}
function drawRally(f, H) {
  const T = f.d - f.t; if (T > RALLY.end) return;
  const W = C.W, L = theme.scheme === 'light', rm = RM.matches, col = L ? '#d0302a' : RALLY.col, top = H - WALL.h - WALL.mh, cx = W / 2, N = 16;
  ctx.save();
  const edge = (u, i, dy, wob) => { for (let j = 0; j <= N; j++) { const x = W * j / N, y = rallyFront(u, top, W, x, i, T) + dy + (wob ? 2.5 * Math.sin(x * 0.06 - T * 7 + dy) : 0); if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); } };
  RALLY.b.forEach((b, i) => {                // 물결 띠 둘
    const u = (T - b) / RALLY.up; if (u <= 0 || u >= 1) return;
    const a = (i ? 0.75 : 1) * (L ? 0.32 : 0.5) * Math.pow(1 - u, 1.2), th = 24 + 28 * u, Y = rallyFront(u, top, W, cx, i, T);
    const gr = ctx.createLinearGradient(0, Y, 0, Y + th); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
    ctx.beginPath(); edge(u, i, 0);
    for (let j = N; j >= 0; j--) { const x = W * j / N; ctx.lineTo(x, rallyFront(u, top, W, x, i, T) + th); }
    ctx.closePath(); ctx.fillStyle = gr; ctx.fill();   // 보통 합성 (가산 합성은 넓은 면에서 비쌈)
    ctx.beginPath(); edge(u, i, 0); ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(L ? col : '#ff9a8a', a * 1.6); ctx.stroke();
    ctx.beginPath(); edge(u, i, 10 + 10 * u, 1); ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(col, a * 0.7); ctx.stroke();   // 뒤따르는 잔물결 (조금 다르게 일렁임)
    if (rm) return;
    ctx.beginPath();                         // 앞머리를 따라 오르다 처지는 불티 (한 번에 칠함)
    for (let j = 0; j < 12; j++) {
      const lg = 0.05 + 0.22 * hash(j * 3.1 + i), v = (T - b - lg) / RALLY.up; if (v <= 0 || v >= 1) continue;
      const x = W * (0.04 + 0.92 * hash(j * 7.3 + i * 1.7)), y = rallyFront(v, top, W, x, i, T) + 6 + 10 * hash(j * 1.9), z = (1 + 1.4 * hash(j * 5.7 + i)) * (1 - 0.5 * v);
      ctx.moveTo(x + z, y); ctx.arc(x, y, z, 0, TAU);
    }
    ctx.fillStyle = rgba(L ? col : '#ffb199', 0.8 * Math.pow(1 - u, 1.2)); ctx.fill();
  });
  const ap = Math.min(1, T / 0.1) * Math.min(1, (RALLY.end - 0.35 - T) / 0.4); if (ap > 0) {   // 북: 성벽 가운데에 솟아 두 번 울리고 가라앉는다
    let hit = 0, sw = 0;
    for (const b of RALLY.b) { if (T >= b) hit = Math.max(hit, Math.exp(-(T - b) / 0.07)); else sw = Math.max(sw, 1 - (b - T) / 0.12); }
    const s = 0.85 + 0.15 * Math.min(1, T / 0.1), R = 21 * s, sq = 1 - 0.13 * hit, y0 = top - 34 + 6 * (1 - ap), hy = 15 * s * sq, ink = L ? '#5a1d1a' : '#ffd3c9';
    ctx.globalAlpha = ap;
    if (hit > 0.05) { VX.add(); VX.glow(cx, y0 - hy * 0.6, 30 + 14 * hit, col, (L ? 0.3 : 0.45) * hit); VX.norm(); }   // 울리는 순간만 번지는 빛
    ctx.translate(cx, y0); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-R, -hy); ctx.lineTo(-R, -2); ctx.ellipse(0, -2, R, 4.6, 0, Math.PI, 0, true); ctx.lineTo(R, -hy); ctx.ellipse(0, -hy, R, 4.6, 0, 0, Math.PI); ctx.closePath();
    ctx.fillStyle = rgba(col, L ? 0.32 : 0.4); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -hy, R, 4.6, 0, 0, TAU); ctx.fillStyle = rgba(L ? '#fff3ee' : '#ffe5dc', 0.55 + 0.4 * hit); ctx.fill(); ctx.stroke();   // 북면 (울릴 때 밝게)
    ctx.beginPath(); for (let j = 0; j <= 4; j++) { const x = -R * 0.72 + R * 1.44 * j / 4; ctx.lineTo(x, j % 2 ? -4 : -hy + 3.5); }   // 북통을 감은 끈
    ctx.lineWidth = 1.1; ctx.strokeStyle = rgba(ink, 0.6); ctx.stroke();
    const lift = 1 - Math.max(sw, hit);
    ctx.beginPath();
    for (const sd of [-1, 1]) {              // 북채: 바깥 손잡이를 축으로 들었다가 울리는 때에 끝이 북면을 내리친다
      const hx = sd * (R + 7), hy0 = -hy - 11, tx = sd * R * 0.3, ty = -hy - 0.5, len = Math.hypot(tx - hx, ty - hy0), a = Math.atan2(ty - hy0, tx - hx) + sd * 0.85 * lift;
      const ex = hx + Math.cos(a) * len, ey = hy0 + Math.sin(a) * len;
      ctx.moveTo(hx, hy0); ctx.lineTo(ex, ey); ctx.moveTo(ex + 2.2, ey); ctx.arc(ex, ey, 2.2, 0, TAU);
    }
    ctx.lineWidth = 2.2; ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.stroke(); ctx.fill();
    if (hit > 0.02) {                        // 울림: 북면 양옆으로 퍼지는 옅은 활
      const q = 1 - hit; ctx.beginPath();
      for (const sd of [-1, 1]) { const ox = sd * (R + 2 + 10 * q), a0 = sd > 0 ? -0.9 : Math.PI - 0.9; ctx.moveTo(ox + (6 + 6 * q) * Math.cos(a0), -hy * 0.6 + (6 + 6 * q) * Math.sin(a0)); ctx.arc(ox, -hy * 0.6, 6 + 6 * q, a0, a0 + 1.8); }
      ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(col, 0.8 * hit); ctx.stroke();
    }
  }
  ctx.restore();
}
const BOLT_N = C.WEAPONS.tesla.chain + 1, BOLT_THK = 0.42;   // 번개: 기본 연쇄의 적 수, 그보다 남은 적 하나마다 굵어지는 비 (T33j). 하얀 속심은 거의 그대로 (밝은 테마에서 넓으면 속이 빈 관처럼 보임)
function drawFx(f, H) {
  const p = Math.max(0, f.t / f.d);
  switch (f.k) {
    case 'beam': {
      const u0 = VX.ui(f);
      if (u0.n && !f.h) VX.trail(f.x, f.y1, f.x, f.y0, f.g ? 4.2 : 2.6, f.c === '#ffffff' ? C.WEAPONS.laser.color : f.c, f.g ? 0.6 : 0.45, 1);   // 번쩍인 뒤 남는 가는 심지와 빛 알갱이
      ctx.fillStyle = rgba(f.c, 0.75 * p); ctx.fillRect(f.x - f.w * p / 2, f.y0, f.w * p, f.y1 - f.y0);
      ctx.fillStyle = `rgba(255,255,255,${0.8 * p})`; ctx.fillRect(f.x - 1.5, f.y0, 3, f.y1 - f.y0);
      if (f.ab) beamAbsorb(f, p, u0);       // 최대 타격 수에 걸려 멈춘 빔: 끝이 적에게 빨려 드는 빛
      if (f.sky) drawMirror(f, p);          // 궤도 거울: 위에서 빛을 꺾는 거울판 (T33g-그림)
      if (f.g) {                            // 빔 끝에 맺히는 눈부심
        const q = 1 - p, gy = f.y0 + 2;
        ctx.fillStyle = rgba(f.c, 0.3 * p); ctx.beginPath(); ctx.arc(f.x, gy, 12 + 14 * q + f.w * 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(f.c, 0.7 * p); ctx.beginPath(); ctx.arc(f.x, gy, 7 + 4 * q, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${0.9 * p})`; ctx.beginPath(); ctx.arc(f.x, gy, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(f.c, 0.8 * p); ctx.lineWidth = 2; ctx.beginPath();
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; ctx.moveTo(f.x + Math.cos(a) * 9, gy + Math.sin(a) * 9); ctx.lineTo(f.x + Math.cos(a) * (16 + 10 * q), gy + Math.sin(a) * (16 + 10 * q)); }
        ctx.stroke();
      }
      break;
    }
    case 'aim': {                           // 저격포 조준선: 가는 붉은 선과 표적 표시
      const q = 1 - p, al = 0.45 + 0.4 * Math.sin(q * 30), col = '255,70,90';
      ctx.lineCap = 'round'; ctx.lineWidth = 1.2; ctx.strokeStyle = `rgba(${col},${al})`;
      ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.stroke();
      const rr = 20 - 9 * q;
      ctx.lineWidth = 1.8; ctx.strokeStyle = `rgba(${col},0.9)`;
      ctx.beginPath(); ctx.arc(f.x1, f.y1, rr, 0, Math.PI * 2);
      ctx.moveTo(f.x1 - rr - 5, f.y1); ctx.lineTo(f.x1 - rr + 4, f.y1); ctx.moveTo(f.x1 + rr + 5, f.y1); ctx.lineTo(f.x1 + rr - 4, f.y1);
      ctx.moveTo(f.x1, f.y1 - rr - 5); ctx.lineTo(f.x1, f.y1 - rr + 4); ctx.moveTo(f.x1, f.y1 + rr + 5); ctx.lineTo(f.x1, f.y1 + rr - 4); ctx.stroke();
      break;
    }
    case 'rail': if (f.ma) drawMaShot(f, p); else drawRailFx(f, p); break;   // 저격선 (넘어가는 피해, 점사 포함). ma: 다중 조준 탄
    case 'hkx': drawHuntX(f, p); break;     // 연속 사냥: 처치한 자리의 ✕ 자국
    case 'smx': drawSplitFx(f, p); break;   // 분열 탄창: 갈라지는 순간
    case 'als': drawAllySummon(f, p); break;   // 사령 나팔: 소환
    case 'rally': drawRally(f, H); break;   // 결전의 북: 보스가 나타나 북이 두 번 울림 (T33n)
    case 'alx': drawAllyExit(f, p); break;     // 사령 나팔: 아군이 체력을 다 써 승천 (T32g)
    case 'shd': drawShardFx(f, p); break;   // 처치로 강화 조각을 얻음
    case 'chip': drawChip(f, p); break;         // 균열: 떨어져 나가는 조각
    case 'dsv': drawDissolve(f, p); break;      // 용해: 녹아 가라앉는 몸과 거품
    case 'dsvb': drawDsvBurst(f); break;        // 용해: 튀는 산 방울과 얼룩
    case 'ws': drawWs(f); break;                // 왕수: 부채꼴로 흩뿌림 (T33l-그림)
    case 'wsh': drawWsHit(f); break;           // 왕수에 맞은 적
    case 'blobup': case 'blobk': drawBlobFx(f); break;   // 점액 덩이가 솟음 / 대왕으로 합쳐짐
    case 'blobp': drawBlobPulse(f); break;      // 대왕 점액의 둘레 피해
    case 'muz': drawMuz(f, p); break;       // 블래스터 총구 섬광
    case 'fcone': drawFcone(f, p); break;   // 화염 산탄: 부채꼴로 뻗는 불꽃 혀
    case 'slugf': drawSlugFire(f, p); break;
    case 'roar': drawRoar(f, p); break;      // 용 머리가 튀어나오는 총구 불꽃
    case 'dbeam': {                         // 프리즘 (T9a): 본줄기에서 비스듬히 뻗어 옆 레인을 따라 위로 꺾이는 가지. 무지개는 줄마다 다른 색. 번쩍인 뒤 가는 심지와 빛 알갱이가 남는다
      const col = f.rb ? rainbowHex(f.rb) : f.c, xb = f.xb == null ? f.x1 : f.xb, yb = f.yb == null ? f.y1 : f.yb;
      if (VX.ui(f).n) { VX.trail(f.x0, f.y0, xb, yb, 3.4, col, 0.6, 1); if (yb - f.y1 > 2) VX.trail(xb, yb, f.x1, f.y1, 3.4, col, 0.6, 1); }
      const path = () => { ctx.beginPath(); ctx.moveTo(f.x0, f.y0); if (yb - f.y1 > 2) { ctx.arcTo(xb, yb, f.x1, f.y1, Math.min(18, (yb - f.y1) * 0.5)); ctx.lineTo(f.x1, f.y1); } else ctx.lineTo(xb, yb); };
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      VX.add(); VX.glow(f.x0, f.y0, 12 + 10 * p, col, 0.8 * p);
      path(); ctx.lineWidth = 11 * p + 2; ctx.strokeStyle = rgba(col, 0.4 * p); ctx.stroke();
      if (f.ab) hotSpot(f.x1, f.y1, 4 + 5 * p, col, 0.85 * p);   // 최대 타격 수에 걸려 멈춘 가지 끝
      VX.norm();
      ctx.lineWidth = 3.5 * p + 1; ctx.strokeStyle = rgba(col, Math.min(1, p * 2.5)); ctx.stroke();
      ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(255,255,255,${p})`; ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${0.85 * p})`; ctx.beginPath(); ctx.arc(f.x0, f.y0, 5 * p + 1, 0, Math.PI * 2); ctx.fill();   // 갈라지는 마디
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
      break;
    }
    case 'vap': drawVap(f, p); break;       // 증발
    case 'frz': drawFrz(f, p); break;       // 냉기 빔: 얼어붙는 순간
    case 'shat': drawShat(f, p); break;     // 얼음 파편
    case 'odup': drawOdUp(f, p); break;     // 과부하가 켜지는 순간
    case 'cone': {                          // 산탄 폭발: 부채꼴
      const q = 1 - p, len = 30 + 34 * q, sp = f.sp, sx = Math.sin(sp) * len, cy = Math.cos(sp) * len;
      for (const [k, al] of [[1, 0.42], [0.62, 0.55]]) {
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - sx * k, f.y - cy * k);
        ctx.quadraticCurveTo(f.x, f.y - len * 1.15 * k, f.x + sx * k, f.y - cy * k); ctx.closePath();
        ctx.fillStyle = k === 1 ? rgba(f.c, al * p) : `rgba(255,255,255,${al * p})`; ctx.fill();
        if (k === 1) { ctx.lineWidth = 2; ctx.strokeStyle = rgba(f.c, 0.9 * p); ctx.stroke(); }
      }
      break;
    }
    case 'smoke': {                         // 번지며 떠오르는 연기
      const q = 1 - p, r = f.r * (0.6 + 0.9 * q), y = f.y - q * 24;
      ctx.fillStyle = `rgba(140,146,158,${0.36 * p})`;
      ctx.beginPath(); ctx.arc(f.x, y, r, 0, Math.PI * 2); ctx.arc(f.x - r * 0.7, y + r * 0.2, r * 0.7, 0, Math.PI * 2); ctx.arc(f.x + r * 0.7, y + r * 0.1, r * 0.65, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'pulse': if (f.sm) drawPulseSm(f, p); else drawPulse(f, p); break;
    case 'airboom': drawAirBoom(f); break;  // 공습 폭발
    case 'eqk': drawEqk(f); break;      // 대지진 (T33i)
    case 'crater': {                        // 박격포 탄흔 (공습은 가로로 번진 그을음)
      if (f.air) { drawScorch(f, p); break; }
      const r = f.r * (0.85 + 0.15 * (1 - p));
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fillStyle = `rgba(50,40,30,${0.2 * p})`; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = rgba(f.c, 0.85 * p); ctx.stroke();
      ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.55, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(f.c, 0.5 * p); ctx.stroke();
      break;
    }
    case 'splat': {                         // 산성액이 터지는 순간
      const q = 1 - p, r = f.r * (0.3 + 0.7 * Math.sqrt(q));
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fillStyle = rgba(f.c, 0.28 * p); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = rgba(f.c, 0.85 * p); ctx.stroke();
      ctx.fillStyle = rgba(f.c, 0.9 * p);
      for (let k = 0; k < 8; k++) {
        const a = k * 0.785 + f.x, d = f.r * 0.9 * Math.sqrt(q) * (0.7 + 0.3 * ((k * 0.618) % 1));
        ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d - Math.sin(q * Math.PI) * 14, 3.5 * p + 1, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'spray': {                         // 산성 분사: 부채꼴과 흩어지는 방울
      const q = 1 - p, ang = (f.a || 0) * 1.15, sx = f.x, sy = f.y;
      const ex = sx + Math.sin(ang) * f.len, ey = sy - Math.cos(ang) * f.len, hw = 14 + 22 * q;
      const nx = Math.cos(ang), ny = Math.sin(ang);
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex - nx * hw, ey - ny * hw); ctx.lineTo(ex + nx * hw, ey + ny * hw); ctx.closePath();
      ctx.fillStyle = rgba(f.c, 0.2 * p); ctx.fill();
      for (let i = 0; i < 6; i++) {
        const u = (i * 0.618 + f.sd) % 1, a2 = ang + (u - 0.5) * 0.7, dd = f.len * (0.25 + 0.75 * ((u * 3.7) % 1)) * (0.45 + 0.55 * q);
        ctx.fillStyle = rgba(f.c, 0.85 * p); ctx.beginPath(); ctx.arc(sx + Math.sin(a2) * dd, sy - Math.cos(a2) * dd, 3.2 * p + 1, 0, 7); ctx.fill();
      }
      break;
    }
    case 'agbump': drawAgBump(f, p); break;   // 반중력 당구: 튕겨 나는 적이 다른 적에 부딪힌 자리
    case 'agbrk': drawAgBrk(f, p); break;     // 반중력: 펄스 범위가 튀어 나감
    case 'bfrip': drawBfRip(f, p); break;     // 완충막: 뚫고 들어온 자리의 출렁임 (보루)
    case 'gdhit': drawGdHit(f, p); break;     // 방호막이 대신 받음
    case 'gdbrk': drawGdBrk(f, p); break;     // 방호막이 깨짐
    case 'gdup': drawGdUp(f, p); break;       // 방호막이 다 참
    case 'twv': drawTwv(f, p); break;         // 시간 왜곡 물결
    case 'ring':
      if (f.nova) drawNova(f, p); else if (f.cl) drawClBoom(f, p); else drawRing(f, p);   // cl 붕괴 (T33h-그림)
      break;
    case 'nuke': drawNuke(f); break;
    case 'airwarn': drawAirWarn(f); break;
    case 'thunder': drawThunder(f, p); break;
    case 'arcz': drawArcZap(f, p); break;
    case 'ballboom': drawBallBoom(f, p); break;
    case 'zap': drawZap(f, p); break;       // 스파크 (T33j-그림)
    case 'dvr': drawDvr(f, p); break;       // 탐식 구체가 삼킴
    case 'pfmv': drawPfmv(f, p); break;     // 파편 이동 (T33e-그림)
    case 'pfsp': drawPfsp(f, p); break;     // 파편 확산
    case 'pfb': drawPfb(f, p); break;       // 파편 터짐 (유폭은 차례로)
    case 'hwave': drawHwave(f); break;   // 열파
    case 'boom':
      if (f.mt) drawMtBoom(f, p);             // 유성 (T33h-그림)
      else if (f.bb != null) { drawBoom(f, p); drawBbBoom(f, p); }   // 임계 폭발 (T33k-그림)
      else if (!f.mset && !f.nk) drawBoom(f, p);   // mset: 지뢰 설치 (지뢰가 내려앉는 모습은 drawMine 이 그린다), nk: 핵탄두 ('nuke' 가 그린다)
      break;
    case 'bolt': {                          // 번개: 꺾인 선, 곁가지, 맞은 적마다 불꽃
      const sd = f.pts[1][0] * 0.37 + Math.floor(performance.now() / 45), path = [f.pts[0]], cut = [0];   // cut: 적 하나씩 끊은 마디의 path 시작 번호
      let k = 0;
      for (let i = 1; i < f.pts.length; i++) {
        const o = f.pts[i - 1], q = f.pts[i], dx = q[0] - o[0], dy = q[1] - o[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const segs = Math.max(2, Math.round(len / 24)), amp = Math.min(24, len * 0.28);
        for (let j = 1; j <= segs; j++) {
          const u = j / segs, off = j === segs ? 0 : (hash(sd + k++) - 0.5) * 2 * amp;
          path.push([o[0] + dx * u + nx * off, o[1] + dy * u + ny * off]);
        }
        cut.push(path.length - 1);
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const trace = () => { ctx.beginPath(); path.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); };
      // 연쇄가 기본(적 BOLT_N 명)보다 길면 뿌리 쪽 마디일수록 굵다: 그 마디 뒤로 남은 적 수만큼 (T33j 갈래 번개)
      const nSeg = cut.length - 1, thk = (m) => (1 + BOLT_THK * Math.max(0, nSeg - m - BOLT_N));
      if (thk(0) === thk(nSeg - 1)) {
        const g = thk(0);
        trace(); ctx.lineWidth = 8 * g; ctx.strokeStyle = rgba(f.c, 0.22 * p); ctx.stroke();
        ctx.lineWidth = 3 * g; ctx.strokeStyle = rgba(f.c, p); ctx.stroke();
      } else for (let m = 0; m < nSeg; m++) {   // 마디마다 굵기 (둥근 끝이 이음매를 덮는다)
        const g = thk(m), part = () => { ctx.beginPath(); ctx.moveTo(path[cut[m]][0], path[cut[m]][1]); for (let i = cut[m] + 1; i <= cut[m + 1]; i++) ctx.lineTo(path[i][0], path[i][1]); };
        part(); ctx.lineWidth = 8 * g; ctx.strokeStyle = rgba(f.c, 0.22 * p); ctx.stroke();
        ctx.lineWidth = 3 * g; ctx.strokeStyle = rgba(f.c, p); ctx.stroke();
      }
      ctx.beginPath();                      // 곁가지
      for (let i = 1; i < path.length - 1; i++) {
        if (hash(sd * 1.7 + i) < 0.55) continue;
        const q = path[i], a = hash(sd + i * 3.1) * Math.PI * 2, l1 = 10 + hash(sd + i) * 14;
        const mx = q[0] + Math.cos(a) * l1, my = q[1] + Math.sin(a) * l1;
        ctx.moveTo(q[0], q[1]); ctx.lineTo(mx, my); ctx.lineTo(mx + Math.cos(a + 0.7) * l1 * 0.6, my + Math.sin(a + 0.7) * l1 * 0.6);
      }
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(f.c, 0.85 * p); ctx.stroke();
      if (nSeg > 1 && thk(0) > 1) for (let m = 0; m < nSeg; m++) {   // 하얀 속심도 뿌리 쪽이 굵다
        ctx.beginPath(); ctx.moveTo(path[cut[m]][0], path[cut[m]][1]); for (let i = cut[m] + 1; i <= cut[m + 1]; i++) ctx.lineTo(path[i][0], path[i][1]);
        ctx.lineWidth = 1.2 * (1 + 0.15 * (thk(m) - 1)); ctx.strokeStyle = `rgba(255,255,255,${p})`; ctx.stroke();
      } else { trace(); ctx.lineWidth = 1.2; ctx.strokeStyle = `rgba(255,255,255,${p})`; ctx.stroke(); }
      for (let i = 1; i < f.pts.length; i++) {   // 맞은 적 위치의 불꽃
        const q = f.pts[i], r = 6 + 6 * (1 - p);
        ctx.fillStyle = `rgba(255,255,255,${0.9 * p})`; ctx.beginPath(); ctx.arc(q[0], q[1], 3 * p + 1, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(f.c, p); ctx.lineWidth = 2; ctx.beginPath();
        for (let k2 = 0; k2 < 4; k2++) { const a = k2 * Math.PI / 2 + sd; ctx.moveTo(q[0] + Math.cos(a) * 3, q[1] + Math.sin(a) * 3); ctx.lineTo(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r); }
        ctx.stroke();
      }
      break;
    }
    case 'appear': {                        // 보스 등장 순간: 짧은 섬광
      const q = 1 - p;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.8 + 1.4 * q), 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.75 * p})`; ctx.fill();
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + 1.8 * q), 0, Math.PI * 2); ctx.lineWidth = 5 * p + 1; ctx.strokeStyle = rgba(ECOL[f.type] || '#ff3d3d', 0.9 * p); ctx.stroke();
      break;
    }
    case 'bosskill': drawBossKill(f); break;
    case 'fling': drawFling(f, p); break;   // 큰 한 방에 쓰러진 적 (T10c)
    case 'homer': drawHomer(f, p); break;   // 홈런 (T33f)
    case 'clay': drawClay(f, p); break;     // 크레모아 (T33f)
    case 'pop':
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.7 - p * 0.7), 0, Math.PI * 2);
      ctx.lineWidth = f.boss ? 5 : 2; ctx.strokeStyle = `rgba(255,150,150,${p})`; ctx.stroke();
      break;
    case 'spark': {                         // 피격 불꽃: 작은 빛과, 길이와 방향이 저마다 다른 빛줄기가 튀어 나가며 짧아진다
      const q = 1 - p, sd = f.x * 0.37 + f.y * 0.11, col = seenCol(f.c), e = VX.ease(q, 2);
      VX.add(); VX.glow(f.x, f.y, 8 + 5 * q, col, 0.85 * p); VX.norm();
      ctx.lineCap = 'round'; ctx.strokeStyle = rgba(VX.light ? VX.hot(col) : col, Math.min(1, p * 1.6)); ctx.lineWidth = 1.5 * p + 0.5; ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i + hash(sd + i * 2.9)) * 1.5708, l = 5 + 13 * hash(sd + i * 5.3), r0 = 2.5 + l * 0.9 * e, cs = Math.cos(a), sn = Math.sin(a);
        ctx.moveTo(f.x + cs * r0, f.y + sn * r0); ctx.lineTo(f.x + cs * (r0 + l * p), f.y + sn * (r0 + l * p));
      }
      ctx.stroke(); ctx.lineCap = 'butt';
      if (!VX.light) { ctx.fillStyle = `rgba(255,255,255,${p * 0.85})`; ctx.beginPath(); ctx.arc(f.x, f.y, 2.6 * p + 0.4, 0, 7); ctx.fill(); }
      break;
    }
    case 'num': {                           // 피해 숫자
      const y = f.y - (1 - p) * 28, al = Math.min(1, p * 2.4), big = f.c === 1;
      const txt = f.c === 5 ? 'IMMUNE' : (f.c === 3 || f.c === 4 ? '+' : '') + fmtDmg(f.v);   // 4: 망령 회복, 5: 천칭 무적
      ctx.font = (big ? 25 : f.c === 2 ? 15 : f.c === 4 ? 17 : f.c === 5 ? 16 : 19) + 'px "Do Hyeon", sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3.5; ctx.strokeStyle = `rgba(${TC.dmgStroke},${0.85 * al})`; ctx.strokeText(txt, f.x, y);
      ctx.fillStyle = `rgba(${big ? TC.dmgBig : f.c === 2 ? TC.dmg2 : f.c === 3 ? TC.dmg3 : f.c === 4 ? TC.ghostN : TC.dmgN},${al})`;
      if (f.c === 5) ctx.fillStyle = `rgba(141,153,179,${al})`;
      ctx.fillText(txt, f.x, y);
      break;
    }
    case 'flash':
      ctx.fillStyle = `rgba(255,255,255,${0.45 * p})`; ctx.fillRect(0, 0, C.W, H);
      break;
    case 'leak': {                          // 기지 피해: 닿은 자리에서 붉은 빛이 위로 번졌다 사라진다 (피해가 클수록 넓게, T17h)
      const I = hurtI(f.n), q = Math.min(1, (1 - p) * 8) * p * p;
      VX.glow(f.x + (hash(f.x) - 0.5) * 10, H, 56 + 74 * I, VX.light ? '#d0162e' : '#ff2c40', (VX.light ? 0.6 : 0.75) * (0.55 + 0.45 * I) * q, (30 + 46 * I) * (1.3 - 0.3 * p));
      ctx.fillStyle = `rgba(255,93,93,${p})`; ctx.font = '26px "Do Hyeon", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('-' + f.n, f.x, H - 12 - (1 - p) * 26);
      break;
    }
    case 'wave': {                          // 웨이브 시작: 보스 예고보다 가볍게. 위에서 살짝 내려오며 나타나고, 양옆 가는 선이 퍼졌다 사라진다
      const u = 1 - p, al = Math.min(1, u * 9, p * 3.2), y = H * 0.22 - 10 * Math.pow(Math.max(0, 1 - u * 5), 2);
      const W = C.W, ink = theme.v.ink, t1 = '웨이브 ' + f.n, t2 = f.text ? ' · ' + f.text : '';
      ctx.font = '30px "Do Hyeon", sans-serif'; const w1 = ctx.measureText(t1).width;
      ctx.font = '26px "Do Hyeon", sans-serif'; const w2 = t2 ? ctx.measureText(t2).width : 0;
      const x0 = W / 2 - (w1 + w2) / 2, x1 = x0 + w1 + w2, ln = 70 * (1 - Math.pow(1 - Math.min(1, u * 2.5), 3)), gp = 12, ly = y - 10;
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (const [a, b] of [[x0 - gp, x0 - gp - ln], [x1 + gp, x1 + gp + ln]]) {
        const g = ctx.createLinearGradient(a, 0, b, 0); g.addColorStop(0, rgba(ink, 0.5 * al)); g.addColorStop(1, rgba(ink, 0));
        ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(a, ly); ctx.lineTo(b, ly); ctx.stroke();
      }
      ctx.lineCap = 'butt'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = rgba(TC.bg, 0.8 * al);
      ctx.font = '30px "Do Hyeon", sans-serif'; ctx.strokeText(t1, x0, y); ctx.fillStyle = rgba(ink, al); ctx.fillText(t1, x0, y);
      if (t2) { ctx.font = '26px "Do Hyeon", sans-serif'; ctx.strokeText(t2, x0 + w1, y); ctx.fillStyle = rgba(TC.bossTxt, al); ctx.fillText(t2, x0 + w1, y); }
      ctx.textAlign = 'center';
      break;
    }
    case 'crland': {                        // 보급 상자가 땅에 닿음: 옆으로 퍼지며 옅어지는 흙먼지
      const u0 = VX.ui(f), q = 1 - p, sd = u0.sd * 50, light = theme.scheme === 'light', dc = light ? TC.crate : TC.crateL;
      if (u0.n && !RM.matches) for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1; VX.spark(f.x + side * f.r * (0.3 + 0.5 * Math.random()), f.y + f.r * 0.7, side * (40 + 70 * Math.random()), -10 - 25 * Math.random(), 0.45 + 0.3 * Math.random(), 1.8 + 1.6 * Math.random(), dc, 40, 3.5); }
      for (let i = 0; i < 6; i++) { const side = i % 2 ? 1 : -1, h1 = hash(sd + i); VX.glow(f.x + side * f.r * (0.45 + (0.5 + h1) * VX.ease(q, 2)), f.y + f.r * (0.6 - 0.15 * q) + (h1 - 0.5) * 5, 9 + 15 * q * (0.6 + 0.5 * h1), dc, (light ? 0.34 : 0.24) * p * p, 6 + 9 * q); }
      break;
    }
    case 'cropen': {                        // 보급 상자가 깨짐: 판자 조각이 돌며 튀어 떨어지고, 나온 것의 빛과 글자 (재화는 동전이 재화 숫자로 날아간다)
      const u0 = VX.ui(f), T = f.d - f.t, sd = f.x * 0.37 + f.y * 0.11, light = theme.scheme === 'light';
      const col = f.c === 0 ? TC.goldB : f.c === 1 ? (light ? '#b07a00' : '#ffc83d') : GHEX[f.g] || TC.crateL;
      if (u0.n) {
        if (!RM.matches) for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, v = 50 + 110 * Math.random(); VX.spark(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v - 40, 0.35 + 0.35 * Math.random(), 1.4 + 1.4 * Math.random(), light ? TC.crate : TC.crateL, 260, 1.5, 1); }
        if (f.c === 0) for (let i = 0; i < 6; i++) coinAdd({ x: f.x + (i - 2.5) * 5, y: f.y, r: f.r }, Math.random());
      }
      const al0 = T < 0.45 ? 1 : Math.max(0, 1 - (T - 0.45) / 0.45);
      if (al0 > 0) for (let i = 0; i < 7; i++) {
        const h1 = hash(sd + i), h2 = hash(sd + i * 3.7), a = -Math.PI / 2 + (h1 - 0.5) * 3.2, v = 110 + 120 * h2, tt = Math.min(T, 0.9);
        const L = 8 + 10 * h1, wd = 3.5 + 2 * h2;
        ctx.save(); ctx.translate(f.x + Math.cos(a) * v * tt, f.y + Math.sin(a) * v * tt + 330 * tt * tt); ctx.rotate((h2 - 0.5) * 14 * tt + h1 * 3); ctx.globalAlpha = al0;
        ctx.fillStyle = i % 3 ? TC.crate : TC.crateL; ctx.fillRect(-L / 2, -wd / 2, L, wd); ctx.lineWidth = 1; ctx.strokeStyle = TC.crateD; ctx.strokeRect(-L / 2, -wd / 2, L, wd);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      VX.add(); VX.glow(f.x, f.y, f.r * (1.6 + 1.4 * VX.ease(T / 0.5, 2)), col, (light ? 0.5 : 0.6) * Math.max(0, 1 - T / 0.55)); VX.norm();
      if (f.c === 1) drawShardFx({ x: Math.max(60, Math.min(C.W - 60, f.x)), y: f.y - f.r * 0.6, r: f.r, n: Math.round(f.v), d: f.d, z: 1.25 }, p);   // 조각: 처치 조각과 같은 연출 (T32f)
      else if (f.c === 0) {                   // 받은 재화: 위로 떠오르며 사라지는 글자
        const al = Math.min(1, T * 6, p * 2.5), tx = Math.max(60, Math.min(C.W - 60, f.x)), ty = f.y - f.r - (f.c === 0 ? 40 : 10) - 26 * VX.ease(T / f.d, 2);   // 재화는 튀어 오르는 동전 위에
        const txt = (f.c === 0 ? '◆ +' : '조각 +') + fmtInt(Math.round(f.v));
        ctx.font = '22px "Do Hyeon", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
        ctx.strokeStyle = `rgba(${TC.dmgStroke},${0.9 * al})`; ctx.strokeText(txt, tx, ty);
        ctx.fillStyle = f.c === 0 ? rgba(TC.gold, al) : `rgba(${TC.dmg3},${al})`; ctx.fillText(txt, tx, ty);
        ctx.lineJoin = 'miter';
      }
      break;
    }
    case 'crfade': {                        // 못 깬 보급 상자: 땅으로 가라앉듯 옅어지며 작아지고 먼지가 조금 인다
      const q = 1 - p, u0 = VX.ui(f);
      if (u0.n && !RM.matches) for (let i = 0; i < 5; i++) VX.spark(f.x + (Math.random() - 0.5) * f.r * 1.4, f.y + f.r * 0.5, (Math.random() - 0.5) * 50, -8 - Math.random() * 20, 0.5 + Math.random() * 0.3, 1.6 + Math.random() * 1.2, theme.scheme === 'light' ? TC.crate : TC.crateL, 20, 2.5);
      ctx.globalAlpha = p * p; crateBox(f.x, f.y + 3 * q, 1 - 0.18 * q, 0, crSd(f.id), 0, 0, 0); ctx.globalAlpha = 1;
      break;
    }
    case 'craway': {                        // 누르지 않은 보급 상자: 날갯짓이 빨라지며 떠올라 사라진다
      const T = f.d - f.t, q = 1 - p, now = performance.now(), light = theme.scheme === 'light';
      const x = f.x + f.vx * T * 0.8, y = f.y - CR_ALT - 50 * T - 160 * T * T, s = 1.12 + 0.3 * q, rot = Math.max(-0.14, Math.min(0.14, f.vx / 1000));
      ctx.globalAlpha = p * Math.sqrt(p);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); crateWings(C.CRATE.r * 0.86 * s, s, now / 1000 * TAU * 7, 1, light); ctx.restore();
      crateBox(x, y, s, rot, crSd(f.id), 0, 0, 0);
      ctx.globalAlpha = 1;
      break;
    }
    case 'coin': { const u0 = VX.ui(f); if (u0.n) coinAdd(f, u0.sd); break; }   // 황금체의 동전: 위 겹에서 재화 숫자로 날아간다
    case 'warn': {                          // 보스 등장: 경고 띠, 붉은 테두리, 큰 글자
      if (f.ty === 'gold') { drawGoldWarnBand(f, p, H); break; }
      const al = Math.min(1, (1 - p) * 8, p * 5), now = performance.now(), blink = 0.6 + 0.4 * Math.sin(now / 90);
      const W = C.W, y0 = H * 0.3, bh = f.hint ? 132 : 92;
      ctx.lineWidth = 18; ctx.strokeStyle = `rgba(255,50,50,${0.55 * al * blink})`; ctx.strokeRect(9, 9, W - 18, H - 18);
      ctx.fillStyle = `rgba(70,0,8,${0.8 * al})`; ctx.fillRect(0, y0, W, bh);
      ctx.fillStyle = `rgba(255,70,70,${0.9 * al})`;
      const off = (now / 14) % 36;
      for (let x = -40 + off; x < W + 40; x += 36) {
        for (const yy of [y0, y0 + bh - 10]) {
          ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + 18, yy); ctx.lineTo(x + 8, yy + 10); ctx.lineTo(x - 10, yy + 10); ctx.closePath(); ctx.fill();
        }
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,255,255,${al * blink})`; ctx.font = '44px "Do Hyeon", sans-serif';
      ctx.fillText('보스 접근', W / 2, y0 + (f.hint ? 44 : 50));
      ctx.fillStyle = `rgba(255,170,170,${al})`; ctx.font = (f.hint ? 24 : 20) + 'px "Do Hyeon", sans-serif';
      ctx.fillText(f.text, W / 2, y0 + (f.hint ? 72 : 74));
      if (f.hint) {                         // 능력 설명: 작은 글씨, 길면 두 줄
        ctx.fillStyle = `rgba(255,225,225,${al})`; ctx.font = '17px "Do Hyeon", sans-serif';
        const lines = []; let cur = '';
        for (const wd of f.hint.split(' ')) {
          if (cur && ctx.measureText(cur + ' ' + wd).width > W - 50) { lines.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd;
        }
        lines.push(cur);
        lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y0 + 96 + i * 20));
      }
      break;
    }
  }
}
// 오래 남는 효과: 불길(불바다), 용융선, 잔광(빛의 고리)
function drawKindPool(p, nowT, H) {
  if (p.kind === 'fire') drawFireStrip(p);
  else if (p.kind === 'melt') drawMelt(p, H);
  else if (p.kind === 'halo') drawHalo(p);
  else if (p.kind === 'rip') drawRip(p);   // 물결 (T33h)
  else if (p.kind === 'crk') drawCrack(p);   // 균열 (T33i)
  else if (p.kind === 'fall') drawFallout(p);   // 낙진 (T33i)
  else if (p.kind === 'efield') drawEField(p);   // 전기 줄과 구체, 산성비는 적 위에 따로 그린다
  else if (p.kind === 'bcn') drawBeacon(p);   // 표지기 (T33k)
}
// 표지기 (T33k-그림, 레이더): 바닥의 옅은 원 안에서 밝은 쓸기 선이 돌고, 지나간 자리에 옅은 부채꼴 잔광이 남는다. 가운데 말뚝 위 작은 접시가 쓸기를 따라 돈다.
//   쓸기 선이 원 안의 적을 지나면 적 둘레에 작은 조준 표시가 조여 들었다 옅어진다 (치명타가 걸린 표시). 박힐 때 원이 가운데에서 펼쳐진다.
//   감시 사격(p.sT)이면 접시가 쏜 쪽으로 잠깐 돌아선다. 임계 폭발이면 원 가장자리 눈금(BB_N 개)이 원 안의 치명타마다 하나씩 차오르고, 끝 무렵 쓸기가 빨라지며 원이 오므라든다
const BB_N = 20, BCW = [];
function drawBeacon(p) {
  const col = seenCol(p.c), hot = VX.hot(col), L = VX.light, u = VX.ui(p), age = p.d - p.t, t = VX.t, st = p.st || {}, bb = !!st.bb;
  const ain = VX.ease(Math.min(1, age / 0.4), 3), aout = bb ? 1 : Math.min(1, Math.max(0, p.t) / 0.45), a = Math.min(1, age / 0.12) * aout;
  const endU = bb ? Math.max(0, 1 - p.t / 1.3) : 0, R = p.r * (0.12 + 0.88 * ain) * (1 - 0.2 * endU * endU * endU), x = p.x, y = p.y;
  if (u.ang == null) { u.ang = u.sd * TAU; u.cn = 0; u.cT = -9; }
  u.ang += (VX.dt || 0) * 3.6 * (1 + 3.2 * endU * endU);      // 쓸기 (끝 무렵 빨라짐)
  const ang = u.ang % TAU, SPAN = 1.25;
  if (u.n) {                                   // 박히는 순간: 흙 튐
    for (let i = 0; i < 7; i++) { const b = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, s = 40 + 70 * Math.random(); VX.spark(x, y, Math.cos(b) * s, Math.sin(b) * s * 0.6, 0.3 + 0.2 * Math.random(), 1.2, L ? '#8d8676' : '#b9bfcc', 220, 3, 0); }
  }
  // 바닥 원: 옅은 면과 또렷한 테 (안쪽 거리 고리는 큰 원 선이 비싸 뺌)
  ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fillStyle = rgba(col, (L ? 0.07 : 0.06) * a); ctx.fill();
  ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(col, (0.55 + 0.3 * endU) * a); ctx.stroke();
  // 잔광 부채꼴: 쓸기 선 뒤로 옅어진다 (두 장을 겹쳐 쓸기 선 쪽이 진하다)
  ctx.fillStyle = rgba(col, (L ? 0.09 : 0.08) * a);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R, ang - SPAN, ang); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R, ang - SPAN * 0.4, ang); ctx.closePath(); ctx.fill();
  // 쓸기 선과 끝의 빛 알갱이
  const ex = x + Math.cos(ang) * R, ey = y + Math.sin(ang) * R;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey);
  ctx.lineWidth = 4; ctx.strokeStyle = rgba(col, 0.22 * a); ctx.stroke();
  ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(hot, 0.9 * a); ctx.stroke();
  ctx.beginPath(); ctx.arc(ex, ey, 2.2, 0, TAU); ctx.fillStyle = rgba(hot, 0.9 * a); ctx.fill();
  // 임계 폭발 눈금: 원 안의 치명타마다 하나씩 (새로 찬 눈금은 잠깐 밝게)
  if (bb) {
    const n = Math.min(BB_N, p.cn || 0); if (n > u.cn) { u.cn = n; u.cT = t; }
    const fl = Math.max(0, 1 - (t - u.cT) / 0.3), pu = endU > 0 ? 0.75 + 0.25 * Math.sin(t * 30) : 1;
    ctx.beginPath();
    for (let i = n; i < BB_N; i++) { const b = -Math.PI / 2 + i * TAU / BB_N; ctx.moveTo(x + Math.cos(b) * (R + 2), y + Math.sin(b) * (R + 2)); ctx.lineTo(x + Math.cos(b) * (R + 5), y + Math.sin(b) * (R + 5)); }
    ctx.lineWidth = 1; ctx.strokeStyle = rgba(col, 0.3 * a); ctx.stroke();
    if (n) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const b = -Math.PI / 2 + i * TAU / BB_N; ctx.moveTo(x + Math.cos(b) * (R + 1.5), y + Math.sin(b) * (R + 1.5)); ctx.lineTo(x + Math.cos(b) * (R + 7), y + Math.sin(b) * (R + 7)); }
      ctx.lineWidth = 2.2; ctx.strokeStyle = rgba(hot, 0.95 * a * pu); ctx.stroke();
      if (fl > 0) { const b = -Math.PI / 2 + (n - 1) * TAU / BB_N; VX.add(); VX.glow(x + Math.cos(b) * (R + 4), y + Math.sin(b) * (R + 4), 9, col, 0.8 * fl); VX.norm(); }
    }
    if (endU > 0) { VX.add(); VX.glow(x, y, R * 0.7, col, 0.3 * endU * endU); VX.norm(); }   // 터지기 직전 원 안이 밝아짐
  }
  // 조준 표시(블립): 쓸기 선이 막 지나간 원 안의 적
  const red = L ? MARK_L : MARK_D, bc = st.bcA ? red : L ? VX.mix(col, -0.25) : col, ES = C.S.enemies, RR = R + 0;
  BCW.length = 0;
  for (let i = 0, m = ES.length; i < m; i++) {
    const e = ES[i]; if (e.dead || e.y + e.r <= 0) continue;
    const dx = e.x - x, dy = e.y - y; if (dx * dx + dy * dy > (RR + e.r * 0.5) * (RR + e.r * 0.5)) continue;
    let dl = ang - Math.atan2(dy, dx); dl -= Math.floor(dl / TAU) * TAU;
    const k = Math.exp(-dl * 1.5); if (k < 0.06) continue;
    BCW.push(e, k);
  }
  if (BCW.length) {
    ctx.lineCap = 'butt';
    for (let i = 0; i < BCW.length; i += 2) {
      const e = BCW[i], k = BCW[i + 1], s = e.r + 4 + 7 * Math.max(0, k - 0.8) / 0.2, l = Math.min(6, s * 0.5);
      ctx.beginPath();
      for (let c = 0; c < 4; c++) { const sx = c & 1 ? 1 : -1, sy = c & 2 ? 1 : -1; ctx.moveTo(e.x + sx * s, e.y + sy * (s - l)); ctx.lineTo(e.x + sx * s, e.y + sy * s); ctx.lineTo(e.x + sx * (s - l), e.y + sy * s); }
      ctx.lineWidth = 1.8; ctx.strokeStyle = rgba(bc, Math.min(1, k * 1.3) * a); ctx.stroke();
      if (k > 0.8) { VX.add(); VX.glow(e.x, e.y, e.r + 8, bc, 0.4 * (k - 0.8) / 0.2 * a); VX.norm(); }
    }
    ctx.lineCap = 'round';
  }
  // 말뚝과 접시: 접시는 쓸기를 따라 돈다 (감시 사격 때는 쏜 쪽으로 돌아섬)
  const sh = p.sT != null ? Math.max(0, 1 - (C.S.t - p.sT) / 0.3) : 0, fa = sh > 0 ? p.sa : ang;
  const my = y - 17, cs = Math.cos(fa), dk = L ? VX.mix(col, -0.45) : VX.mix(col, -0.15);
  ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x, my + 2); ctx.lineWidth = 2.4; ctx.strokeStyle = rgba(dk, a); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 4, y + 1); ctx.lineTo(x, y - 5); ctx.lineTo(x + 4, y + 1); ctx.lineWidth = 1.2; ctx.stroke();   // 받침 다리
  const fx0 = x + cs * 1.5, DR = 7.5, sn = Math.abs(Math.sin(fa));   // 접시: 등 쪽으로 불룩한 그릇 + 앞면 테 (돌면 앞면이 좁아졌다 넓어짐)
  ctx.beginPath(); ctx.ellipse(fx0, my, Math.max(0.5, 4.2 * Math.abs(cs)), DR, 0, cs >= 0 ? Math.PI / 2 : -Math.PI / 2, cs >= 0 ? Math.PI * 1.5 : Math.PI / 2);
  ctx.closePath(); ctx.fillStyle = rgba(dk, (L ? 0.3 : 0.55) * a); ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(dk, a); ctx.stroke();
  const frx = 0.8 + 5.4 * sn;
  ctx.beginPath(); ctx.ellipse(fx0, my, frx, DR, 0, 0, TAU); ctx.fillStyle = rgba(L ? VX.mix(col, 0.72) : VX.mix(col, -0.55), a); ctx.fill(); ctx.stroke();
  if (sn > 0.3) { ctx.beginPath(); ctx.ellipse(fx0, my, frx * 0.5, DR * 0.5, 0, 0, TAU); ctx.lineWidth = 0.9; ctx.strokeStyle = rgba(dk, 0.55 * a * (sn - 0.3) / 0.7); ctx.stroke(); ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(dk, a); }   // 앞면의 안쪽 테
  const tx = fx0 + cs * 8, ty = my - 1;
  ctx.beginPath(); ctx.moveTo(fx0, my); ctx.lineTo(tx, ty); ctx.lineWidth = 1.2; ctx.stroke();   // 받는 막대
  const fast = endU > 0, bl = 0.5 + 0.5 * Math.sin(t * (fast ? 26 : 6) + u.sd * 9);
  ctx.beginPath(); ctx.arc(tx, ty, 1.8, 0, TAU); ctx.fillStyle = rgba(hot, (0.5 + 0.5 * bl) * a); ctx.fill();
  if (sh > 0) { VX.add(); hotSpot(tx, ty, 6 + 6 * sh, col, sh * a); VX.norm(); }
  else { ctx.beginPath(); ctx.arc(tx, ty, 3.6, 0, TAU); ctx.fillStyle = rgba(col, 0.25 * bl * a); ctx.fill(); }
}
function drawRange(w, rk) {
  const H = C.H, W = C.W, st = C.stats(w), wx = (rk + 0.5) * C.LW;
  ctx.fillStyle = rgba(st.color, 0.08); ctx.strokeStyle = rgba(st.color, 0.55); ctx.lineWidth = 1.5;
  const z = st.zone;   // 사거리 모양 (T42): 박격포 원, 저격포 세로 띠, 산성 정사각형 (core inZone 과 같은 크기)
  if (w.type === 'pulse') { ctx.beginPath(); ctx.arc(wx, H, st.radius, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  else if (z && z.r) { ctx.beginPath(); ctx.arc(wx, H, z.r, Math.PI, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  else if (z) {
    const x0 = Math.max(0, wx - z.hw), x1 = Math.min(W, wx + z.hw), y0 = z.h ? Math.max(0, H - z.h) : 0;
    ctx.fillRect(x0, y0, x1 - x0, H - y0); ctx.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, H - y0 + 4);
  } else {
    const x0 = Math.max(0, wx - (st.lanes + 0.5) * C.LW), x1 = Math.min(W, wx + (st.lanes + 0.5) * C.LW), y0 = H - st.range * H;
    ctx.fillRect(x0, y0, x1 - x0, H - y0); ctx.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, H - y0 + 4);
  }
}
// 보스 능력 예고선: 보스에서 대상까지 굵은 점선 빔, 끝에 맥동하는 표시와 남은 시간
// out: 대상이 전장 밖(인벤토리 칸)이다. 표시는 칸 안의 그림을 가리지 않게 작게, 남은 시간은 전장 아래쪽 선 옆에 쓴다
function aimBeam(g, x0, y0, tx, ty, c, rem, nowW, out, H, noTxt) {
  const pu = RM.matches ? 0.6 : 0.5 + 0.5 * Math.sin(nowW / 110), al = 0.7 + 0.3 * pu;
  g.lineCap = 'butt';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(tx, ty);
  g.lineWidth = 12; g.strokeStyle = `rgba(${c},.2)`; g.stroke();
  g.setLineDash([14, 9]); g.lineDashOffset = RM.matches ? 0 : -nowW / 22;
  g.lineWidth = 7; g.strokeStyle = `rgba(${c},${al})`; g.stroke();
  g.lineWidth = 2; g.strokeStyle = `rgba(255,255,255,${0.55 + 0.4 * pu})`; g.stroke();
  g.setLineDash([]); g.lineDashOffset = 0;
  let nx = tx, ny = ty - 24;
  if (out) {
    g.beginPath(); g.arc(tx, ty, 11 + 8 * pu, 0, Math.PI * 2); g.lineWidth = 3.5; g.strokeStyle = `rgba(${c},${1 - 0.5 * pu})`; g.stroke();
    g.beginPath(); g.arc(tx, ty, 5, 0, Math.PI * 2); g.fillStyle = `rgba(${c},1)`; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
    const q = ty > y0 ? Math.min(1, Math.max(0, (H - 30 - y0) / (ty - y0))) : 1;   // 선이 전장 아래쪽을 지나는 자리
    nx = Math.min(C.W - 22, Math.max(22, x0 + (tx - x0) * q + 26)); ny = y0 + (ty - y0) * q;
  } else {
    g.beginPath(); g.arc(tx, ty, 12 + 12 * pu, 0, Math.PI * 2); g.lineWidth = 4; g.strokeStyle = `rgba(${c},${1 - 0.5 * pu})`; g.stroke();
    g.beginPath(); g.arc(tx, ty, 8, 0, Math.PI * 2); g.fillStyle = `rgba(${c},1)`; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(tx - 5, ty); g.lineTo(tx + 5, ty); g.moveTo(tx, ty - 5); g.lineTo(tx, ty + 5); g.stroke();
  }
  if (noTxt) return;
  g.font = '17px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,.75)';
  const tt = Math.max(0, rem).toFixed(1); g.strokeText(tt, nx, ny); g.fillStyle = '#fff'; g.fillText(tt, nx, ny);
}
// 연결 판의 예고된 칸·줄의 가운데를 전장 좌표로 (전장 아래로 벗어난 값). cells: [열, 행] 목록(칸 단위, 가운데는 .5). 판이 화면에 없으면 null.
function boardAim(cells) {
  const b = C.S.m3; if (!b || !m3cv || !elB.contains(m3cv) || !cells.length) return null;
  const r = m3cv.getBoundingClientRect(), f = cv.getBoundingClientRect(); if (!r.width || !f.width) return null;
  return cells.map(q => [(r.left + q[0] * m3cw - f.left) / sc, (r.top + M3TOP + q[1] * m3ch - f.top) / sc]);
}
// 전장 canvas 밖으로 나간 예고선의 나머지를 화면 전체를 덮는 겹 canvas에 그린다 (같은 좌표계, 전장 아래만)
function drawAimOut(a, nowW, H) {
  if (!(a && a.length) && !coinRun.length && !castFx.length) { if (!aimCv.hidden) aimCv.hidden = true; return; }
  const ar = $('#app').getBoundingClientRect(), f = cv.getBoundingClientRect();
  const w = Math.round(ar.width * dpr), h = Math.round(ar.height * dpr);
  if (aimCv.width !== w || aimCv.height !== h) { aimCv.width = w; aimCv.height = h; }
  if (aimCv.hidden) aimCv.hidden = false;
  const g = aimCtx;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
  if (a) {
    g.setTransform(dpr * sc, 0, 0, dpr * sc, (f.left - ar.left) * dpr, (f.top - ar.top) * dpr);
    g.save(); g.beginPath(); g.rect(-C.W, H, C.W * 3, H * 3); g.clip();
    for (const q of a) aimBeam(g, q[0], q[1], q[2], q[3], q[4], q[5], nowW, true, H, q[6]);
    g.restore();
  }
  if (coinRun.length) { g.setTransform(dpr, 0, 0, dpr, 0, 0); drawCoins(g, nowW, ar); }
  if (castFx.length) { g.setTransform(dpr, 0, 0, dpr, 0, 0); drawCasts(g, ar, f, performance.now()); }   // T45: 보스 → 블록 빛줄기
}
// 황금체의 동전 (T11②): 맞은 자리에서 튀어 올랐다가 생성 버튼의 재화 숫자(◆)로 날아가 닿는다. 전장 밖까지 가므로 위 겹 캔버스에 화면 좌표로 그린다.
// 재화는 맞는 순간 이미 들어와 있다 (보이는 연출만). 생성 버튼이 없으면 (물건을 골랐거나 용해로) 튀어 오른 자리에서 옅어진다
// 동전 수는 받은 재화에 비례한다 (core 의 goldHit: 동전 하나 = 황금체 전체 재화의 1/GOLD.coin). 한 번에 많이 받으면 그만큼 한꺼번에 사방으로 터지고 (너무 많으면 수 대신 크기로), 조금씩 받으면 하나씩
const coinRun = [], COIN_POP = 260, COIN_FLY = 560, COIN_BURST = 28, COIN_MAX = 100;
let coinBumpAt = 0;
function coinAdd(f, sd) {
  if (RM.matches) { coinBump(); return; }
  const n = Math.max(1, f.n || 1), m = Math.min(n, COIN_BURST), big = n > COIN_BURST ? Math.min(1.8, 1 + 0.3 * Math.log2(n / COIN_BURST)) : 1;
  const ar = $('#app').getBoundingClientRect(), fr = cv.getBoundingClientRect(), now = performance.now();
  const x = fr.left - ar.left + f.x * sc, y = fr.top - ar.top + f.y * sc;
  for (let k = 0; k < m; k++) {
    if (coinRun.length >= COIN_MAX) coinRun.shift();
    const q = sd * 17.3 + k * 1.618;
    coinRun.push({ x, y, r: f.r * sc, t0: now + (m > 1 ? hash(q + 4) * 50 : 0), sd: q, m, s: big, fl: COIN_FLY * (0.85 + 0.35 * hash(q + 8)) });
  }
  if (m >= 8) Snd.play('coinburst');
}
function coinBump() {                        // 재화 숫자가 살짝 튄다 (자주 닿아도 0.12초에 한 번)
  const now = performance.now(); if (now - coinBumpAt < 120) return; coinBumpAt = now;
  const el = document.getElementById('genHave'); if (!el) return;
  el.classList.remove('cbump'); void el.offsetWidth; el.classList.add('cbump');
}
function coinPos(c, T, tx, ty, out) {        // 시각 T(ms)의 자리. out = [x, y, 크기, 알파], 다 왔으면 false
  const h1 = hash(c.sd * 13.1), h2 = hash(c.sd * 7.7 + 1), sp = 16 + 8 * Math.sqrt(c.m), an = -Math.PI / 2 + (h1 - 0.5) * (c.m > 1 ? 4.2 : 1.6);   // 많이 터질수록 넓게, 위쪽으로 치우쳐
  const px = c.x + Math.cos(an) * sp * (0.45 + 0.55 * h2), py = c.y - c.r * 0.3 + Math.sin(an) * sp * (0.45 + 0.55 * h2) - 8;
  if (T < 0) { out[0] = c.x; out[1] = c.y; out[2] = 0.5; out[3] = 0; return true; }
  if (T < COIN_POP) { const u = VX.ease(Math.max(0, T) / COIN_POP, 2); out[0] = c.x + (px - c.x) * u; out[1] = c.y + (py - c.y) * u; out[2] = 0.55 + 0.45 * u; out[3] = 1; return true; }
  if (tx == null) { const u = (T - COIN_POP) / 380; if (u >= 1) return false; out[0] = px; out[1] = py - 18 * u; out[2] = 1; out[3] = 1 - u; return true; }
  const u = (T - COIN_POP) / c.fl; if (u >= 1) return false;
  const e = u * u * (0.35 + 0.65 * u), mx = px + (h1 - 0.5) * 110, my = Math.min(py, ty) - 30 - 30 * h2, k = 1 - e;   // 옆으로 조금 휘어 가속하며 날아간다
  out[0] = k * k * px + 2 * k * e * mx + e * e * tx; out[1] = k * k * py + 2 * k * e * my + e * e * ty; out[2] = 1 - 0.25 * e; out[3] = 1; return true;
}
const COIN_P = [0, 0, 0, 0];
function drawCoins(g, now, ar) {
  const el = document.getElementById('genHave'), tr = el && el.getBoundingClientRect();
  const tx = tr && tr.width ? tr.left - ar.left + 9 : null, ty = tr ? tr.top - ar.top + tr.height / 2 : null;   // ◆ 기호 자리
  const light = theme.scheme === 'light', R0 = 6.5;
  for (let i = coinRun.length - 1; i >= 0; i--) {
    const c = coinRun[i], T = now - c.t0, R = R0 * c.s;
    if (!coinPos(c, T, tx, ty, COIN_P)) { coinRun.splice(i, 1); if (tx != null) { coinBump(); Snd.play('coin'); } continue; }
    if (T < 0) continue;
    for (let j = 3; j >= 0; j--) {           // 지나온 자리에 옅은 잔상 셋 (j = 0 이 동전)
      if (j && !coinPos(c, T - j * 26, tx, ty, COIN_P)) continue;
      if (!j) coinPos(c, T, tx, ty, COIN_P);
      const [x, y, k, al] = COIN_P, rr = R * k * (j ? 1 - j * 0.18 : 1), a = al * (j ? 0.32 - j * 0.08 : 1);
      if (!(a > 0.02)) continue;
      const sw = Math.max(0.22, Math.abs(Math.cos((T - j * 26) / 85 + c.sd * 6)));   // 돌며 날아간다
      g.globalAlpha = a; g.beginPath(); g.ellipse(x, y, rr * sw, rr, 0, 0, Math.PI * 2);
      g.fillStyle = TC.goldB; g.fill();
      if (!j) {
        g.lineWidth = 1.4; g.strokeStyle = TC.gold; g.stroke();
        g.beginPath(); g.ellipse(x - rr * sw * 0.25, y - rr * 0.3, rr * sw * 0.35, rr * 0.28, 0, 0, Math.PI * 2); g.fillStyle = light ? TC.goldA : '#fff7d6'; g.fill();
      }
    }
    g.globalAlpha = 1;
  }
}
/* ---------- 도전 웨이브의 전장 (T26) ---------- */
// 도전 창의 어둠이 전장에 남는다: 모든 테마에서 어두운 바닥에 옅은 악마 문장. 눈은 준비 카드가 걷히면 떴다가 은은해지고, 막으면 감기며 원래 전장으로 돌아온다
const AR = { on: false, k: 0, eo: 0, at: 0, S: null, th: null, img: null, g: null, key: '' };   // k: 바닥의 진하기, eo: 눈을 뜬 뒤 흐른 시간
cv.addEventListener('contextrestored', () => { AR.key = ''; });   // 전장 캔버스를 잃었다 되찾으면 바닥도 다시 굽는다
const AR_LN = new Path2D('M9-20Q19-27 20-44 33-28 24-3M-9-20Q-19-27-20-44-33-28-24-3M0-30 30 4 0 38-30 4z'), AR_EY = new Path2D('M4 10L17 2L14 11L7 13zM-4 10L-17 2L-14 11L-7 13z');   // DMN 의 선과 눈
const AR_TH = Object.assign({}, THEMES.find(t => t.id === 'charcoal'), { id: 'dare' }); AR_TH.v = Object.assign({}, AR_TH.v, { bg: '#170d11', panel: '#21161a', ink: '#efe3dc' });
const AR_TC = Object.assign({ bg: AR_TH.v.bg }, AR_TH.cv, { grid: 'rgba(255,128,118,.065)', lane: 'rgba(255,140,128,.24)' });
function arStep(S, now) {
  const on = !!S && !!S.ch && !!S.prep && S.prep.phase === 'wave', dt = Math.min(0.1, (now - AR.at) / 1000); AR.at = now;
  if (S !== AR.S) { AR.S = S; AR.k = AR.eo = 0; }
  if (on !== AR.on || (on && theme !== AR.th)) {   // 무기의 탄·빔도 어두운 바닥에 맞는 색으로 (판과 무기 칸의 색은 그대로)
    if (on && !AR.on) AR.key = '';                 // 도전마다 바닥을 새로 굽는다 (폰에서 잃은 그림을 다시 쓰지 않게)
    AR.on = on; AR.th = theme; for (const t in WC0) C.WEAPONS[t].fc = on ? WC0[t] : ''; C.GHOST.col = (on ? AR_TC : TC).ghostB;
    if (S) for (const w of S.slots) if (w) C.dirty(w);
  }
  AR.k = on ? 1 : Math.max(0, AR.k - dt / 0.85);
  AR.eo = !on ? Math.max(0, Math.min(AR.eo, 0.35) - dt * 0.5) : S.prep.rdy > 0 ? 0 : Math.min(9, AR.eo + dt);
}
function arPos(W, H) { const s = Math.min(W * 0.011, H * 0.0082); return [W / 2, H * 0.43 + 3 * s, s]; }
function arBake(W, H) {                       // 움직이지 않는 바닥은 크기마다 한 번 그려 둔다
  const key = cv.width + ',' + cv.height; if (AR.key === key && !(AR.g && AR.g.isContextLost && AR.g.isContextLost())) return; AR.key = key;
  const c = document.createElement('canvas'), g = c.getContext('2d'), [x, y, s] = arPos(W, H), q = g.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.78);
  c.width = cv.width; c.height = cv.height; g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  q.addColorStop(0, '#2b151a'); q.addColorStop(0.6, '#170d11'); q.addColorStop(1, '#0c0709'); g.fillStyle = q; g.fillRect(0, 0, W, H); fieldGrid(g, AR_TC, W, H);
  g.translate(x, y); g.scale(s, s); g.lineWidth = 1.8 / s; g.lineJoin = g.lineCap = 'round'; g.fillStyle = 'rgba(217,72,76,.04)'; g.fill(AR_LN); g.strokeStyle = 'rgba(217,72,76,.24)'; g.stroke(AR_LN);
  AR.img = c; AR.g = g; if (window.createImageBitmap) createImageBitmap(c).then(b => { if (AR.img === c) AR.img = b; }, () => {});
}
function arFloor(W, H, now) {
  const t = now / 1000, rm = RM.matches, burn = AR.k < 1 && !rm; arBake(W, H); ctx.save();
  if (burn) {                                  // 막음: 어둠이 가장자리부터 눈 쪽으로 타 들어가며 사라진다 (받을 때의 연출과 짝)
    const [x, y, s] = arPos(W, H), q = 1 - AR.k, R = Math.hypot(W / 2, H * 0.6) * 1.12 * (1 - q * q * (3 - 2 * q)), N = 72, P = new Path2D();
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, r = Math.max(0, R * (1 + 0.09 * Math.sin(a * 3 + 1.3 + q * 2) + 0.05 * Math.sin(a * 7 + 4 - q * 5) + 0.05 * (hash(i * 3.1) - 0.5))); P.lineTo(x + Math.cos(a) * r, y + 7.5 * s + Math.sin(a) * r * 0.86); }
    P.closePath(); ctx.lineJoin = 'round'; const f = Math.min(1, R / 40);
    ctx.lineWidth = 9 * f; ctx.strokeStyle = 'rgba(255,140,118,.5)'; ctx.stroke(P); ctx.lineWidth = 4 * f; ctx.strokeStyle = '#ffd9c8'; ctx.stroke(P); ctx.clip(P);
    ctx.drawImage(AR.img, 0, 0, W, H); ctx.lineWidth = 22 * f; ctx.strokeStyle = '#4d1318'; ctx.stroke(P); ctx.lineWidth = 13 * f; ctx.strokeStyle = '#a32b33'; ctx.stroke(P); ctx.lineWidth = 6 * f; ctx.strokeStyle = '#ff8c75'; ctx.stroke(P);
  } else { ctx.globalAlpha = AR.k; ctx.drawImage(AR.img, 0, 0, W, H); ctx.globalAlpha = 1; }
  if (AR.eo > 0) {                             // 눈: 뜨면서 번뜩였다가 은은하게 남고, 가끔 깜빡인다
    const [x, y, s] = arPos(W, H), o = Math.min(1, AR.eo / 0.35), b = t % 8.3 / 0.24, k = o * (2 - o) * (!rm && AR.eo > 3 && b < 1 ? Math.abs(2 * b - 1) : 1), f = AR.on ? Math.max(0, 1 - Math.max(0, AR.eo - 0.4) / 1.6) : 0;
    ctx.save(); ctx.translate(x, y + 7.5 * s); ctx.scale(s, s * k); ctx.translate(0, -7.5); ctx.fillStyle = `rgba(255,112,102,${(0.17 + 0.68 * f * f).toFixed(3)})`; ctx.fill(AR_EY); ctx.restore();
  }
  if (!rm) for (let q = 0; q < 3; q++) {       // 도전 창에서 이어지는 불티 (밝기 세 묶음)
    ctx.beginPath();
    for (let i = q; i < 15; i += 3) {
      const h1 = hash(i * 7.31), h2 = hash(i * 3.17 + 1), h3 = hash(i * 1.91 + 2), sp = H + 30, u = (t * (13 + 20 * h2) + h3 * sp) % sp, y = H + 12 - u, x = h1 * W + Math.sin(t * (0.4 + h2) + i) * 14, z = (1.5 + 1.7 * h3) * (1 - u * u / (sp * sp));
      ctx.moveTo(x, y - z); ctx.lineTo(x + z, y); ctx.lineTo(x, y + z); ctx.lineTo(x - z, y); ctx.closePath();
    }
    ctx.fillStyle = `rgba(255,122,108,${(AR.k * (0.2 + 0.15 * q)).toFixed(3)})`; ctx.fill();
  }
  ctx.restore();
}
function fieldGrid(g, T, W, H) {               // 모눈과 레인 구분선
  g.strokeStyle = T.grid; g.lineWidth = 1; g.beginPath();
  for (let x = 25; x < W; x += 25) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = H % 25; y < H; y += 25) { g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke();
  g.strokeStyle = T.lane; g.setLineDash([6, 8]); g.beginPath();
  for (let k = 1; k < C.LANES; k++) { g.moveTo(k * C.LW, 0); g.lineTo(k * C.LW, H); }
  g.stroke(); g.setLineDash([]);
}
function draw() {
  arStep(C.S, performance.now()); if (!AR.on) { drawAll(); return; }
  const th = theme, tc = TC, wc = {}; theme = AR_TH; TC = AR_TC;   // 도전 중: 전장을 그리는 동안만 어두운 테마의 색을 쓴다
  for (const t in WC0) { wc[t] = C.WEAPONS[t].color; C.WEAPONS[t].color = WC0[t]; }
  try { drawAll(); } finally { theme = th; TC = tc; VX.light = th.scheme === 'light'; for (const t in wc) C.WEAPONS[t].color = wc[t]; }
}
function drawAll() {
  const S = C.S, H = C.H, W = C.W;
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
  ctx.fillStyle = TC.bg; ctx.fillRect(0, 0, W, H);
  if (S) for (const f of S.fx) {           // 보스 처치: 짧은 화면 흔들림 (게임 시간 기준이라 멈추면 같이 멈춘다)
    if (f.k !== 'bosskill' || RM.matches) continue;
    const T = f.d - f.t; if (T < 0.35) ctx.translate(Math.sin(T * 130) * 7 * (1 - T / 0.35), Math.cos(T * 110) * 5 * (1 - T / 0.35));
  }
  if (S && !RM.matches) for (let i = S.fx.length - 1; i >= 0; i--) {   // 핵탄두: 짧고 약한 흔들림, 대지진은 세게 a (가장 최근 것 하나만)
    const f = S.fx[i]; if (f.k !== 'quake') continue;
    const T = f.d - f.t, q = (1 - T / f.d) * (f.a || 1); ctx.translate(Math.sin(T * 140) * 3 * q, Math.cos(T * 113) * 2.2 * q); break;
  }
  if (evoRun.length) evoShake();             // 진화의 쿵 (실제 시간 기준)
  if (AR.k < 1) fieldGrid(ctx, TC, W, H);
  if (AR.k > 0) arFloor(W, H, performance.now());
  VX.begin(S);
  if (!S) return;

  // 고른 무기의 공격 사거리. 끌고 있는 무기가 무기 칸 위에 있으면 그 칸에서의 범위를 미리 보여 준다
  const rk = sel && sel.from === 'slot' ? sel.k : -1;
  if (rk >= 0 && S.slots[rk]) drawRange(S.slots[rk], rk);
  else if (drag && drag.active && drag.over && drag.over.dataset.slot != null) {
    const sr = drag.src, dw = sr.from === 'slot' ? S.slots[sr.k] : S.inv[sr.i];
    if (dw && dw.kind === 'w') drawRange(dw, +drag.over.dataset.slot);
  }
  const bs = C.bstats(), nowT = performance.now();
  pudFr++; pudN = 0;                         // 폭우 웅덩이: 이번 그림에서 그린 비 묶음, 쓴 따로 캔버스 수
  if (bs.nearSlow) {                         // 감속 철조망 구역
    ctx.fillStyle = 'rgba(110,200,255,.06)'; ctx.fillRect(0, H * 0.75, W, H * 0.25);
    ctx.strokeStyle = 'rgba(110,200,255,.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 7]); ctx.beginPath(); ctx.moveTo(0, H * 0.75); ctx.lineTo(W, H * 0.75); ctx.stroke(); ctx.setLineDash([]);
  }
  if (bs.fence) {                            // 전기 울타리
    ctx.strokeStyle = TC.fence; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 0; x <= W; x += 20) { const y = H * 0.86 + ((x / 20 + Math.floor(nowT / 90)) % 2 ? -5 : 5); if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
  }
  drawGoldAmb(S, H, performance.now());      // 황금체가 있는 동안 전장의 금빛 (웅덩이와 적 아래에)
  for (const p of S.pools) {
    if (p.kind) { drawKindPool(p, nowT, H); continue; }
    if (p.acid) { if (p.rp) drawPuddles(p.rp, nowT); else drawAcidPool(p, nowT); continue; }   // 산성 웅덩이 (폭우의 고이는 웅덩이는 같은 비끼리 한 번에)
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.c ? rgba(p.c, 0.1 + 0.12 * Math.min(1, p.t)) : `rgba(255,140,60,${0.1 + 0.12 * Math.min(1, p.t)})`; ctx.fill();
    ctx.strokeStyle = p.c ? rgba(p.c, 0.55) : 'rgba(255,160,80,.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
  const nowW = performance.now();
  for (const m of S.mines) drawMine(m);
  if (S.blobs) for (const b of S.blobs) drawBlob(b, 0);   // 점액 덩이와 자국 (붙은 덩이는 적 위에 따로)
  if (S.pendingBoss) drawSummon(S.pendingBoss, H);
  let aimOut = null;                         // 전장 아래로 이어지는 예고선 (교란·석화: 판까지)
  for (const e of S.enemies) {              // 봉쇄, 교란, 석화, 부식 예고: 보스에서 대상 칸까지 굵은 점선 빔과 맥동하는 표시
    if (e.dead || !e.boss || e.y <= 0) continue;
    let tx = -1, ty = H - 24, c = '', rem = 0, out = false;
    if (e.type === 'jammer') { for (const j of Object.keys(S.locks)) if (S.locks[j].w > 0) { tx = (+j + 0.5) * C.LW; c = '255,61,90'; rem = S.locks[j].w; break; } }
    else if (e.type === 'corrode' && S.corr) { tx = (S.corr.k + 0.5) * C.LW; c = '200,90,255'; rem = S.corr.t; }
    else if ((e.type === 'jumble' && S.m3 && S.m3.jw && !S.m3.jw.rp) || (e.type === 'stone' && S.m3 && S.m3.sw)) {   // 판까지: 예고된 줄의 가운데, 굳을 칸 하나하나의 가운데
      const b = S.m3, J = e.type === 'jumble';
      c = J ? '255,79,163' : '224,120,92'; rem = J ? b.jw.t : Math.min(...b.sw.map(w => w.t));
      const pts = boardAim(J ? b.jw.rows.map(r => [b.C / 2, r + 0.5]).concat((b.jw.cols || []).map(q => [q + 0.5, b.R / 2])) : b.sw.map(w => [w.i % b.C + 0.5, Math.floor(w.i / b.C) + 0.5]));
      if (pts) {
        const from = pts.map(a => {            // 석화체는 얼굴을 가리지 않게 몸 아래 끝에서 나간다
          if (J) return [e.x, e.y];
          const dx = a[0] - e.x, dy = a[1] - e.y, q = Math.hypot(dx, dy) || 1, m = e.r * Math.min(1.3, 1.04 * q / Math.max(1, dy));
          return [e.x + dx / q * m, e.y + dy / q * m];
        });
        pts.forEach((a, i) => { aimBeam(ctx, from[i][0], from[i][1], a[0], a[1], c, rem, nowW, true, H, i > 0); });
        aimOut = pts.map((a, i) => [from[i][0], from[i][1], a[0], a[1], c, rem, i > 0]);
        continue;
      }
      tx = W / 2;
    }
    if (tx < 0) continue;
    aimBeam(ctx, e.x, e.y, tx, ty, c, rem, nowW, out, H);
  }
  drawAimOut(aimOut, nowW, H);
  for (const e of S.enemies) if (e.type === 'charge' && !e.dead) drawCharge(e, H, nowW);   // 돌격체: 예고 레인과 돌진 잔상 (몸 아래에)
  if (S.crate) crateShadow(S.crate.x, S.crate.y, crateAlt(S.crate, nowW, crSd(S.crate.id))[0], 1);   // 날거나 떨어지는 보급 상자의 그림자 (떨어질 자리)
  let dsvP = null;                           // 용해를 찍은 무기의 웅덩이 (녹기 시작하는 적)
  for (const p of S.pools) if (p.acid && p.st.dsv && p.r >= 1) (dsvP || (dsvP = [])).push(p);
  for (const e of S.enemies) {
    const age = (e.boss && !e.cr || e.by) && e.born != null ? S.t - e.born : 9, mt = dsvP && !e.boss && !e.dead ? meltOf(e, dsvP) : 0;
    if (age < 0.3) {                         // 보스 등장: 작게 시작해 살짝 넘쳤다가 제 크기로 (보이는 효과만)
      const u = age / 0.3, k = Math.max(0.05, 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2));
      ctx.save(); ctx.translate(e.x, e.y); ctx.scale(k, k); ctx.translate(-e.x, -e.y); drawEnemy(e); ctx.restore();
    } else if (mt > 0) drawMelting(e, mt);
    else drawEnemy(e);
    if (e.chs > 0 && !e.dead && !(e.ice && e.stunT > 0)) drawChill(e);   // 냉기 겹 (T33g-그림)
  }
  if (S.blobs) for (const b of S.blobs) if (b.on) drawBlob(b, 1);   // 적에게 붙은 점액 덩이 (T33l-그림)
  for (const b of S.beams) {                // 지속 빔: 꺼질 때는 가늘어지며 사라진다
    const u = VX.ui(b); if (u.n) u.t0 = S.t;
    drawHoldBeam(b.k, b.st, b, Math.min(1, b.t / 0.12, 0.45 + (S.t - u.t0) / 0.08), u.sd * 40);
  }
  for (const p of S.pools) { if (p.kind === 'arc') drawArc(p); else if (p.kind === 'ball') drawBall(p); else if (p.kind === 'rain') drawRain(p); }   // 전격기: 전기 줄, 구전. 산성비 (적 위에)
  for (let k = 0; k < C.LANES; k++) {       // 진화 무기의 스킬 표시 (항상 켜진 것들)
    const w = S.slots[k]; if (!w || !w.evo) continue;
    const st = C.stats(w), x = (k + 0.5) * C.LW;
    if (w.type === 'blaster' && st.hw) drawHeatCone(w, x, H, st, !w.off && w.rl && w.cd > 0 && !(S.prep && (S.prep.phase !== 'wave' || S.prep.rdy > 0)));   // 열파: 재장전 내내 (T33e-그림2)
    if (w.off && S.prep && S.prep.phase === 'wave' && w.type !== 'rail') continue;   // 꺼진 무기(봉쇄·연결 모자람·예열)는 상시 공격이 실제로 멈추므로 그리지 않는다
    if (w.type === 'laser' && st.always) { drawHoldBeam(w.lj != null ? w.lj : k, st, w, 1, k * 7.3 + 1, odLvl(w, st)); const ch = odCharge(w, st); if (ch > 0) drawOdCharge(x, ch, st.color, k * 7.3); }   // 상시 빔: 꺼지지 않는 빔. 과부하 중에는 굵게, 직전에는 빛이 모여듦 (T33g-그림)
    if (w.type === 'tesla' && st.cloud) drawCloud(k, st);   // 먹구름
    if (w.type === 'rail' && st.mkD) drawMark(k, w, st);     // 조준 레이저: 고정 레이저, 표식, 균열
    if (w.type === 'rail' && st.ma) drawMaLock(k, w);          // 다중 조준: 붙어 있는 꺾쇠
    if (w.type !== 'pulse') continue;
    if (st.fld) { drawField(x, H, st.radius * C.FLD_R, st, w, k); if (st.cl && w.cly != null) drawGather(x, w.cly, st, w); }   // 역장: 항상 켜진 막. 붕괴로 모이는 점 (T33h)
    if (st.agCd) drawAgMark(w, st);   // 반중력 (액티브): 날아가는 적의 꼬리
    if (st.bf) drawBuffer(x, st.radius, st, w, k);   // 완충막·방호막 (보루)
    if (st.tw) drawTwBoss(st);                       // 시간 왜곡이 걸린 보스
    if (st.orbs) {
      const sz = st.orbSize || 1;
      for (let i = 0; i < st.orbs; i++) C.orbPos(k, st, i, S.t, OPOS[i]);
      const mp = st.mt ? C.meteorPos(w, k, st) : null;   // 유성으로 날아간 구체 (T33h)
      for (let i = 0; i < st.orbs; i++) if (!mp || mp[2] !== i) drawOrb(k, st, i, OPOS[i], sz);
      if (mp) drawMeteor(w, k, st, mp);
    }
  }
  ctx.lineCap = 'round';
  for (const b of S.bullets) {
    const ev = b.st && b.st.evo, k = ev ? 1.2 : 1;   // 진화한 무기의 탄은 20% 크고 더 밝다
    if (b.al) { drawAlly(b); ctx.lineCap = 'round'; continue; }   // 사령 나팔의 아군
    if (b.smg) { drawSmagShot(b); continue; }   // 분열 탄창의 탄
    if (b.vl) { drawVolShot(b); continue; }   // 일제 포화 (T33e-그림)
    if (b.big) {                            // 슬러그탄
      drawSlug(b, k * 1.12);   // 조금 크게 (T33f-그림 2차)
      ctx.lineCap = 'round';
      continue;
    }
    if (b.drg) { dragonSeen(b); continue; }    // 용 머리: 탄 루프 뒤에 몸통과 함께 그린다
    if (b.fl) { drawFlameShot(b); continue; }   // 화염 산탄: 날아갈수록 커지는 불덩이
    if (b.sm) { drawTurShot(b); continue; }     // 보조 포탑의 작은 탄
    const ty = b.st && b.st.type;
    if (ty === 'blaster') {
      if (b.th) { drawGatShot(b); continue; }   // 개틀링: 가늘고 빠른 빛줄기
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.092 * k, b.y - b.vy * 0.092 * k);   // 아주 짧은 잔상
      ctx.lineWidth = 2.6 * k; ctx.strokeStyle = rgba(b.c, 0.16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.05 * k, b.y - b.vy * 0.05 * k);   // 날카로운 탄과 짧게 빛나는 꼬리
      ctx.lineWidth = 7 * k; ctx.strokeStyle = rgba(b.c, ev ? 0.45 : 0.25); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.03 * k, b.y - b.vy * 0.03 * k);
      ctx.lineWidth = 3 * k; ctx.strokeStyle = b.c; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x + b.vx * 0.006, b.y + b.vy * 0.006); ctx.lineTo(b.x - b.vx * 0.008 * k, b.y - b.vy * 0.008 * k);
      ctx.lineWidth = 2 * k; ctx.strokeStyle = '#fff'; ctx.stroke();
      continue;
    }
    if (ty === 'shotgun') {                 // 짧은 줄무늬 산탄
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.026 * k, b.y - b.vy * 0.026 * k);
      ctx.lineWidth = 4 * k; ctx.strokeStyle = rgba(b.c, ev ? 0.5 : 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.013 * k, b.y - b.vy * 0.013 * k);
      ctx.lineWidth = 2.4 * k; ctx.strokeStyle = ev ? '#fff' : b.c; ctx.stroke();
      continue;
    }
    ctx.strokeStyle = b.c; ctx.lineWidth = (b.r < 5 ? 2.5 : 4) * k; ctx.beginPath();
    ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.018 * k, b.y - b.vy * 0.018 * k); ctx.stroke();
    if (ev) { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.008, b.y - b.vy * 0.008); ctx.stroke(); }
  }
  ctx.lineCap = 'butt';
  drawShells();                              // 포탄, 미사일, 떨어지는 폭탄, 산성 덩어리 (연기는 그 아래)
  drawDragons(H);                            // 용 머리와 몸통 불길
  VX.draw();                                 // 잔상과 입자 (피해 숫자보다 아래)
  if (evoRun.length) drawEvoPillars(H);     // 진화의 빛기둥
  for (const f of S.fx) drawFx(f, H);
  if (S.crate) drawCrateAir(S.crate, nowW);   // 날거나 떨어지는 보급 상자 (모든 것 위에)
  // 보스가 살아 있는 동안 위쪽에 체력 막대
  let boss = null;
  for (const e of S.enemies) if (e.boss && !e.cr && (!boss || e.y > boss.y)) boss = e;
  if (boss) {
    const bw = W - 24, gd = boss.gd;
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(12, 8, bw, 11);
    ctx.fillStyle = gd ? TC.goldB : '#ff3d3d'; ctx.fillRect(12, 8, bw * Math.max(0, boss.hp / boss.maxHp), 11);
    ctx.lineWidth = 1.5; ctx.strokeStyle = TC.bossLine; ctx.strokeRect(12, 8, bw, 11);
    ctx.fillStyle = gd ? TC.gold : TC.bossTxt; ctx.font = '17px "Do Hyeon", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('보스 · ' + C.ENEMIES[boss.type].name + (gd ? ' · ◆ ' + fmtInt(Math.floor(gd.got)) : ''), 12, 38);   // 황금체: 지금까지 받은 재화
  }
  // 기지(성벽)와 포구
  drawWall(S, H, W);
  if (bs.turret) { ctx.fillStyle = TC.turret; ctx.fillRect(W / 2 - 10, H - 17, 20, 13); ctx.fillRect(W / 2 - 3, H - 26, 6, 11); }
  drawCasings(H);                            // 난사와 점사의 탄피
  for (let k = 0; k < C.LANES; k++) {
    const w = S.slots[k]; if (!w) continue;
    const x = (k + 0.5) * C.LW;
    if (w.type === 'laser' && w.cd > 0.05 && w.cd < 0.2) {   // 발사 직전 충전 빛 (막 쏘려는 순간에만)
      const q = 1 - (w.cd - 0.05) / 0.15, col = C.WEAPONS.laser.color;
      ctx.fillStyle = rgba(col, 0.18 + 0.3 * q); ctx.beginPath(); ctx.arc(x, H - 14, 8 + 16 * q, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(col, 0.9); ctx.beginPath(); ctx.arc(x, H - 14, 2 + 4 * q, 0, Math.PI * 2); ctx.fill();
    }
    const bst = w.evo && w.type === 'blaster' ? C.stats(w) : null, ss = bst && bst.spray ? C.sprayState(w) : null;
    let hl = w.evo ? C.heatLevel(w) : 0;
    if (ss && ss.rl >= 0) hl *= 0.2 + 0.8 * sprayCool(ss.rl);   // 난사 재장전: 포신이 식는 모습 (예열 단계는 그대로 남는다)
    if (hl > 0) drawHeat(x, H, hl, k);      // 열파를 고른 난사: 포신 끝 둘레가 달아오른다
    if (ss) drawSpray(x, H, ss, k, bst.color);   // 난사: 재장전과 탄띠
    const rst = w.evo && w.type === 'rail' ? C.stats(w) : null, ka = rst && rst.bst && w.sT != null ? S.t - w.sT : 9;
    const kick = ka >= 0 && ka < 0.14 && !RM.matches;   // 점사: 쏠 때마다 무기가 살짝 뒤로 튀었다 돌아온다
    if (kick) { const e = Math.pow(1 - ka / 0.14, 2); ctx.save(); ctx.translate((hash(w.sT * 7.3) - 0.5) * 2.4 * e, 3.2 * e); }
    ctx.fillStyle = C.WEAPONS[w.type].color; ctx.beginPath();
    ctx.moveTo(x, H - 13); ctx.lineTo(x + 9, H - 3); ctx.lineTo(x - 9, H - 3); ctx.closePath(); ctx.fill();
    if (hl > 0) heatTip(x, H, hl);
    if (bst && bst.tur) for (let q = 0; q < (bst.turTwin ? 2 : 1); q++) drawTurret(w, k, q, bst);
    if (bst && bst.vol && w.vs) { const ps = C.volPos(w, k), tg = C.volTarget(bst); ps.forEach((P, j) => drawSupport(w, k, j, bst, P, tg)); if (w.vs.ph === 1) { drawVolCharge(w, k, bst, tg); if (w.vs.t > C.BL.volCh - VOL_AIM) drawVolAim(w, k, bst, ps); } }   // 일제 포화: 지원 포탑이 내려와 힘을 모으고 떠남 (T33e-그림2)
    if (kick) ctx.restore();
    if (rst && rst.stk) drawStreak(x, H, w, seenCol(rst.color));   // 연속 사냥: 연속 처치 눈금
  }
  if (S.pipe && S.m3 && (prepWave() || outBoard())) drawPipeTags(S, H);
  if (pOut && !(pOut.ch && chHold())) drawWaveEnd(H, performance.now() - pOut.t0);   // 도전을 막았으면 어두운 막 위에 (chDimSync)
}
// 기지 성벽 (T44): 전장 바닥의 얇은 성벽. 여장 사이 레인 가운데로 포구가 나온다. 맞으면 잠깐 붉고 흔들리며(S.hitFlash),
// 남은 체력이 줄수록 금이 늘고 여장이 떨어져 나간다(체력이 차면 되돌아온다). 붉은 빛 번짐은 leak fx·hurtSync 몫
const WALL = { h: 8, mh: 6, mw: 11, crk: 9 };
function drawWall(S, H, W) {
  const LW = C.LW, hurt = Math.max(0, Math.min(1, 1 - S.hp / Math.max(1, S.maxHp))), fl = Math.max(0, S.hitFlash) / 0.3;
  const col = fl > 0 ? '#ff5d5d' : TC.turret, top = H - WALL.h, mt = top - WALL.mh, hw = WALL.mw / 2;
  ctx.save();
  if (fl > 0 && !RM.matches) ctx.translate(Math.sin(S.t * 97) * 2.2 * fl, Math.abs(Math.cos(S.t * 71)) * 1.4 * fl);
  ctx.beginPath(); ctx.moveTo(-4, top);
  for (let i = 0; i <= C.LANES * 4; i++) {
    if (i % 4 === 2) continue;                     // 레인 가운데: 포구 자리
    const x = i * LW / 4, gone = hash(i * 3.71 + 0.37) < hurt * 0.8;   // 무너진 여장: 낮은 그루터기만
    const y = gone ? top - 1.2 : mt;
    ctx.lineTo(x - hw, top); ctx.lineTo(x - hw + (gone ? 1.5 : 0), y); ctx.lineTo(x + hw - (gone ? 2.5 : 0), y); ctx.lineTo(x + hw, top);
  }
  ctx.lineTo(W + 4, top);
  ctx.lineTo(W + 4, H + 4); ctx.lineTo(-4, H + 4); ctx.closePath();
  ctx.fillStyle = rgba(col, fl > 0 ? 0.45 : 0.24); ctx.fill();
  ctx.lineJoin = 'round'; ctx.lineWidth = 1.6; ctx.strokeStyle = col; ctx.stroke(); ctx.lineJoin = 'miter';
  const n = Math.round(hurt * WALL.crk);           // 금: 체력이 줄수록 하나씩 (자리는 정해져 있다)
  if (n > 0) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      let x = ((i * 0.618034 + 0.21) % 1) * W; const lc = (Math.floor(x / LW) + 0.5) * LW; if (Math.abs(x - lc) < 12) x = lc + (x < lc ? -12 : 12);
      const s = hash(i * 5.3 + 1.7) < 0.5 ? -1 : 1, d = 2.2 + 1.8 * hash(i * 2.9);
      ctx.moveTo(x, top - 0.5); ctx.lineTo(x + s * d, top + 2.4); ctx.lineTo(x - s * d * 0.5, top + 4.6); ctx.lineTo(x + s * d * 0.9, H + 1);
      if (hash(i * 7.7) < 0.5) { ctx.moveTo(x - s * d * 0.5, top + 4.6); ctx.lineTo(x - s * (d + 4), top + 6); }   // 곁가지
    }
    ctx.lineCap = 'round'; ctx.lineWidth = 1.7; ctx.strokeStyle = theme.scheme === 'light' ? 'rgba(28,39,64,.55)' : rgba(TC.bg, 0.95); ctx.stroke(); ctx.lineCap = 'butt';
  }
  ctx.restore();
}
// 웨이브를 막음: 웨이브 시작 글자와 같은 자리에 아래에서 살짝 떠오르며 나타났다 서서히 사라진다 (실제 시간). 양옆 가는 선이 천천히 퍼진다
function drawWaveEnd(H, e) {
  const T = outMsg(), S = C.S; if (e >= T || !S.prep || S.prep.phase !== 'rest') return;
  const rm = RM.matches, al = Math.min(1, e / 320) * Math.min(1, (T - e) / 650), r = rm ? 1 : 1 - Math.pow(1 - Math.min(1, e / 750), 3);
  const y = H * 0.22 + 12 * (1 - r), W = C.W, ink = theme.v.ink, t1 = '웨이브 ' + pOut.n, t2 = ' 막음';
  ctx.font = '30px "Do Hyeon", sans-serif'; const w1 = ctx.measureText(t1).width;
  ctx.font = '26px "Do Hyeon", sans-serif'; const w2 = ctx.measureText(t2).width;
  const x0 = W / 2 - (w1 + w2) / 2, x1 = x0 + w1 + w2, ln = 26 + 50 * (rm ? 1 : 1 - Math.pow(1 - Math.min(1, e / 1100), 2)), gp = 12, ly = y - 10;
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const [a, b] of [[x0 - gp, x0 - gp - ln], [x1 + gp, x1 + gp + ln]]) {
    const g = ctx.createLinearGradient(a, 0, b, 0); g.addColorStop(0, rgba(ink, 0.42 * al)); g.addColorStop(1, rgba(ink, 0));
    ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(a, ly); ctx.lineTo(b, ly); ctx.stroke();
  }
  ctx.lineCap = 'butt'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = rgba(TC.bg, 0.8 * al);
  ctx.font = '30px "Do Hyeon", sans-serif'; ctx.strokeText(t1, x0, y); ctx.fillStyle = rgba(ink, al); ctx.fillText(t1, x0, y);
  ctx.font = '26px "Do Hyeon", sans-serif'; ctx.strokeText(t2, x0 + w1, y); ctx.fillStyle = rgba(theme.v.ok, al); ctx.fillText(t2, x0 + w1, y);
  ctx.textAlign = 'center';
  if (pOut.ch) drawLeap(W / 2, y + 20, e - (rm ? 0 : LEAP.at), al, rm);
  if (pOut.iv > 0) {                             // 이자 거래: 아래에 작게, 조금 늦게 떠오른다
    const e2 = e - 260, a2 = Math.max(0, Math.min(1, e2 / 320)) * Math.min(1, (T - e) / 650), r2 = rm ? 1 : 1 - Math.pow(1 - Math.max(0, Math.min(1, e2 / 750)), 3), y2 = y + (pOut.ch ? 104 : 30) + 8 * (1 - r2), t3 = '이자 ◆ +' + fmtInt(pOut.iv);
    ctx.font = '18px "Do Hyeon", sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = rgba(TC.bg, 0.8 * a2); ctx.strokeText(t3, W / 2, y2); ctx.fillStyle = rgba(TC.gold, a2); ctx.fillText(t3, W / 2, y2);
    pOut.ivX = W / 2; pOut.ivY = y2 - 8 * (1 - r2);   // 통장 동전이 나오는 자리 (T48-그림, bkInterest)
  }
}
// 연결: 레인 아래쪽에 연결 상태 (꺼짐, 공속 -50% ~ +%)
function spRate(w) { const st = C.stats(w); return (w.chg > 0 && st.coil ? 1 + st.coil : 1) * (w.qT > 0 && st.quick ? 1 + st.quick : 1) * (w.cbT > 0 ? C.CLUTCH.m : 1); }   // 특별 파츠 (T18): 잠깐 걸리는 공격 속도 배수 (충전 코일, 순발 회로, 사신의 서약)
function drawPipeTags(S, H) {
  const L = C.pipeLinks(), oa = outA(); if (oa <= 0) return;
  ctx.font = '14px "Do Hyeon", sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = oa;   // 웨이브를 막음: 판의 물길과 함께 꺼진다
  for (let k = 0; k < C.LANES; k++) {
    const w = S.slots[k]; if (!w) continue;
    const n = L[k][0], x = (k + 0.5) * C.LW, fr = !!L[k][3], on = fr || n >= C.pipeP().need, pc = Math.round(((fr ? 1 + (w.mvT > 0 ? C.stats(w).roam : 0) : C.pipeRate(n)) * spRate(w) - 1) * 100);   // fr: 유격 동력기 (T18)
    ctx.fillStyle = w.sz ? AB_COL.lock : w.gz && on ? TC.ghost : on ? C.WEAPONS[w.type].color : rgba(theme.v.ink || '#000', 0.45);
    const sp = sel && sel.from === 'slot' && sel.k === k && C.actReady(k) ? (apK === k ? ' ' : '한 번 더') : '';   // 사신의 서약·왕수: 한 번 눌렀음 (한 번 더 누르면 켜진다)
    ctx.fillText(sp || (w.sz ? '봉쇄' : w.gz && on ? '회복' : on ? (pc ? '공속 ' + (pc > 0 ? '+' : '') + pc + '%' : '공속 보통') : '꺼짐'), x, H - 22);
  }
  ctx.globalAlpha = 1;
}
/* ---------- 액티브 고르기 (2026-12-11 사용자) ---------- */
// 한 무기에 켤 수 있는 액티브가 둘 이상일 때 두 번째 누름에서 칸 위에 버튼을 띄우고, 누른 것 하나만 켠다. 게임은 그대로 흐른다.
// 버튼은 손을 뗀 뒤(click)에 만들고, 떠 있는 동안은 켤 수 있는지만 클래스로 바꾼다 (요소를 다시 만들지 않음)
const apEl = document.createElement('div'); apEl.id = 'actPk'; apEl.hidden = true; $('#app').appendChild(apEl);
let apK = -1, apW = null;
function apCol(id, w) { const l = theme.scheme === 'light'; return id === 'ws' ? (l ? '#6f9a12' : '#d6f58a') : id === 'nk' ? (l ? '#d9651c' : '#ffb27a') : id === 'ag' ? (l ? '#1d9a72' : '#7af0c1') : C.WEAPONS[w.type].color; }
const AP_PIC = { clutch: spHoodPic, ws: spDropPic, nk: spNkPic, ag: spCuePic };
const AP_RDY = { clutch: (k) => C.clutchReady(k), ws: (k) => C.wsReady(k), nk: (k) => C.nkReady(k), ag: (k) => C.agReady(k) };
function apOpen(k, ids) {
  const w = C.S.slots[k]; apK = k; apW = w;   // 버튼 차례는 칸 오른쪽 위 표식과 같게 (오른쪽부터 actList 차례)
  apEl.innerHTML = ids.slice().reverse().map((id) => `<button type="button" class="ap" data-ap="${id}" style="--c:${apCol(id, w)}"><canvas width="88" height="88"></canvas><span>${C.actName(id)}</span></button>`).join('') + '<i class="tip"></i>';
  const light = theme.scheme === 'light';
  apEl.querySelectorAll('button').forEach((b) => {
    const id = b.dataset.ap, g = b.querySelector('canvas').getContext('2d'), col = apCol(id, w), bg = col;
    g.setTransform(2, 0, 0, 2, 0, 0); g.beginPath(); g.arc(22, 22, 19, 0, 6.3); g.fillStyle = bg; g.fill();
    g.translate(22, 22); g.scale(2.1, 2.1); AP_PIC[id](g, light ? '#ffffff' : '#0a1020', bg);
  });
  apEl.hidden = false; apEl.classList.remove('in'); void apEl.offsetWidth; apEl.classList.add('in'); apSync();
}
function apClose() { if (apK < 0) return; apK = -1; apW = null; apEl.hidden = true; apEl.innerHTML = ''; }
function apGo(k, id) {
  if (apK >= 0 && !AP_RDY[id](k)) return;       // 고르기 칸의 꺼진 버튼 (그사이 못 쓰게 됨)
  const cb = id === 'clutch', ok = C.act(k, id);
  apClose(); sel = null; if (ok && cb) Snd.play('wave');
  renderWeapons(); renderBottom();
}
function apSync() {
  if (apK < 0) return;
  const S = C.S, k = apK, w = S && S.slots[k], P = S && S.prep;
  if (mode !== 'play' || !w || w !== apW || !sel || sel.from !== 'slot' || sel.k !== k || !P || P.phase !== 'wave' || S.over || !C.actReady(k)) { apClose(); return; }
  const el = elW.children[k]; if (!el) { apClose(); return; }
  const a = $('#app').getBoundingClientRect(), q = el.getBoundingClientRect(), bw = apEl.offsetWidth, bh = apEl.offsetHeight;
  const cx = q.left - a.left + q.width / 2, lf = Math.max(4, Math.min(a.width - bw - 4, cx - bw / 2)), tp = q.top - a.top - bh - 10;
  const L = lf.toFixed(1) + 'px', T = tp.toFixed(1) + 'px', X = (cx - lf).toFixed(1) + 'px';
  if (apEl.style.left !== L) apEl.style.left = L; if (apEl.style.top !== T) apEl.style.top = T; if (apEl.style.getPropertyValue('--tx') !== X) apEl.style.setProperty('--tx', X);
  for (const b of apEl.children) if (b.dataset && b.dataset.ap) { const off = !AP_RDY[b.dataset.ap](k); if (b.classList.contains('off') !== off) b.classList.toggle('off', off); }
}
/* ---------- 특별 파츠 (T18): 무기 칸 위의 그림 ---------- */
// 무기 칸은 다시 그려질 때마다 새 요소가 되므로, 그 위에 덮은 캔버스 하나에 매 프레임 그린다 (그릴 것이 있을 때만). 칸 위로 SPUP 만큼 전장에 걸친다.
// 충전 코일: 못 쏘는 동안 칸 테두리에 전선이 아래(물길)에서부터 감기고, 쏘면 흐르며 풀린다. 순발 회로: 칸 양옆의 회로가 켜지고 남은 시간만큼 남는다.
// 사신의 서약 (T23): 평소에는 칸 모서리에 두건 표식, 켜면 저승사자가 솟아 칸 전체를 덮고 눈이 타오른다(옷자락 길이가 남은 시간).
const spCv = document.createElement('canvas'); spCv.id = 'spCv'; spCv.hidden = true; spCv.setAttribute('aria-hidden', 'true'); $('#app').appendChild(spCv);
const spG = spCv.getContext('2d'), SPUP = 54, spV = new WeakMap();   // 무기마다 화면 상태
const spHas = (w) => { const s = C.stats(w); return s.coil || s.quick || s.clutchOn || s.roam || s.ws || s.nkCd || s.agCd || w.twU > C.S.t; };
function spSync(dt) {
  const S = C.S, rl = S && rallyK(S), on = S && S.pipe && S.m3 && mode !== 'start' && (prepWave() || outBoard()) && (rl || S.slots.some(w => w && spHas(w)));
  if (!on) { if (!spCv.hidden) spCv.hidden = true; return; }
  const a = $('#app').getBoundingClientRect(), r = elW.getBoundingClientRect(); if (r.width < 10) return;
  const d = Math.min(2.5, window.devicePixelRatio || 1), W = r.width, H = r.height + SPUP, pw = Math.round(W * d), ph = Math.round(H * d);
  if (spCv.width !== pw || spCv.height !== ph) { spCv.width = pw; spCv.height = ph; spCv.style.width = W + 'px'; spCv.style.height = H + 'px'; }
  const tp = (r.top - a.top - SPUP).toFixed(1) + 'px', lf = (r.left - a.left).toFixed(1) + 'px';
  if (spCv.style.top !== tp) spCv.style.top = tp; if (spCv.style.left !== lf) spCv.style.left = lf;
  if (spCv.hidden) spCv.hidden = false;
  const g = spG, now = performance.now(), pa = outA();
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (pa <= 0) return;
  let L = null;                                  // 물길 (충전 코일이 있을 때만, 한 프레임에 한 번)
  for (let k = 0; k < C.LANES; k++) {
    const w = S.slots[k], el = elW.children[k]; if (!w || !el || C.isClosed(k) || !spHas(w) || (drag && drag.active && drag.src && drag.src.from === 'slot' && drag.src.k === k)) continue;
    const st = C.stats(w), q = el.getBoundingClientRect(), x = q.left - r.left, y = q.top - r.top + SPUP, col = C.WEAPONS[w.type].color;
    let v = spV.get(w); if (!v) spV.set(w, v = { chg: 0, qa: 0, qT: 0, cb: w.cbT || 0, f0: -1e9, e0: -1e9, rd: 0 });
    g.globalAlpha = pa;
    if (st.coil && (w.chg > 0 || v.chg > 0.004)) spCoil(g, x, y, q.width, q.height, w, v, col, (L || (L = C.pipeLinks()))[k], now, dt, k);
    if (st.quick) spQuick(g, x, y, q.width, q.height, w, v, col, now, dt, k);
    if (st.roam) spRoam(g, x, y, q.width, q.height, w, v, col, now, dt, k);
    if (st.clutchOn) spClutch(g, x, y, q.width, q.height, w, v, col, now, dt, k);
    if (st.ws) spWs(g, x, y, q.width, w, v, now, dt, k, st.clutchOn ? 1 : 0);
    if (st.nkCd) spNk(g, x, y, q.width, w, v, now, dt, k, st.clutchOn ? 1 : 0, st.nkCd);   // 핵탄두 (박격포 액티브)
    if (st.agCd) spAg(g, x, y, q.width, w, v, now, dt, k, st.clutchOn ? 1 : 0, st.agCd);   // 반중력 (펄스 액티브)
    if (w.twU > C.S.t) spTw(g, x, y, q.width, q.height, w, now, k);   // 시간 왜곡을 받은 무기
  }
  if (rl) for (let k = 0; k < C.LANES; k++) {   // 결전의 북 (T33n): 모든 무기 칸
    const w = S.slots[k], el = elW.children[k]; if (!w || !el || C.isClosed(k) || (drag && drag.active && drag.src && drag.src.from === 'slot' && drag.src.k === k)) continue;
    const q = el.getBoundingClientRect(); g.globalAlpha = pa; spRally(g, q.left - r.left, q.top - r.top + SPUP, q.width, q.height, k, rl);
  }
  g.globalAlpha = 1;
}
// 결전의 북 (T33n): 켜진 뒤 흐른 시간 e 와 남은 몫 f (게임 시간이라 배속·멈춤을 따른다). 꺼지고 0.4초까지 [e, 0]
function rallyK(S) {
  if (!(S.rlT > 0)) return null; const D = C.bstats().rallyT; if (!D) return null;
  const e = S.t - (S.rlT - D); if (e < 0 || e > D + 0.4) return null; return [e, Math.max(0, (S.rlT - S.t) / D)];
}
function spRally(g, x, y, w, h, k, rl) {   // 북이 울릴 때 칸이 왼쪽부터 차례로 붉게 맥박치고, 켜진 동안 칸 아래에 붉은 띠가 가운데로 줄어든다
  const [e, f] = rl, L = theme.scheme === 'light', col = L ? '#d0302a' : RALLY.col, rm = RM.matches;
  g.save(); g.translate(x, y);
  const u = (e - RALLY.b[0] - 0.05 - k * 0.07) / 0.6;
  if (u > 0 && u < 1 && !rm) {
    const a = Math.pow(1 - u, 1.5), o = 1 + 5 * VX.ease(u, 2);
    g.beginPath(); g.roundRect(-o, -o, w + 2 * o, h + 2 * o, 6 + o); g.lineWidth = 2 + 4 * (1 - u); g.strokeStyle = rgba(col, 0.55 * a); g.stroke();
    g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 5); g.fillStyle = rgba(col, (L ? 0.16 : 0.22) * a); g.fill();
  }
  const fa = Math.min(1, e / 0.3) * (f > 0 ? 1 : Math.max(0, 1 - (e - C.bstats().rallyT) / 0.4));
  if (fa > 0) {                               // 남은 시간 띠: 칸 바로 아래 틈에, 끝 2초는 깜빡이며
    const bw = w - 10, by = h + 1.6, bl = f < 0.2 && !rm ? 0.55 + 0.45 * Math.cos(e * 14) : 1;
    g.fillStyle = rgba(col, 0.18 * fa); g.beginPath(); g.roundRect(5, by, bw, 2.6, 1.3); g.fill();
    if (f > 0) { g.fillStyle = rgba(col, 0.95 * fa * bl); g.beginPath(); g.roundRect(5 + bw * (1 - f) / 2, by, bw * f, 2.6, 1.3); g.fill(); }
  }
  g.restore();
}
// 칸 테두리 위의 점: 아래 가운데에서 한쪽(sd = 1 오른쪽, -1 왼쪽)으로 올라가 위 가운데까지. 거리 s 의 자리와 바깥 방향
function spEdge(w, h, R, s, sd) {
  const a = w / 2 - R, b = h - 2 * R, q = R * Math.PI / 2; let x, y, nx, ny;
  if (s < a) { x = s; y = h; nx = 0; ny = 1; }
  else if (s < a + q) { const t = (s - a) / R; nx = Math.sin(t); ny = Math.cos(t); x = a + nx * R; y = h - R + ny * R; }
  else if (s < a + q + b) { x = w / 2; y = h - R - (s - a - q); nx = 1; ny = 0; }
  else if (s < a + 2 * q + b) { const t = (s - a - q - b) / R; nx = Math.cos(t); ny = -Math.sin(t); x = a + nx * R; y = R + ny * R; }
  else { x = a - (s - a - 2 * q - b); y = 0; nx = 0; ny = -1; }
  return [w / 2 + sd * x, y, sd * nx, ny];
}
const spHalf = (w, h, R) => (w / 2 - R) * 2 + h - 2 * R + R * Math.PI;   // 테두리 반 바퀴
function spCoil(g, x, y, w, h, o, v, col, n, now, dt, k) {   // n: 이 무기의 물길 (pipeLinks)
  const fr = Math.min(1, (o.chg || 0) / C.COIL.cap), on = !o.sz && (n[3] || n[0] >= C.pipeP().need);   // on: 쏘는 중 (풀린다)
  v.chg += (fr - v.chg) * Math.min(1, dt * 10); if (v.chg < 0.004) return;
  const light = theme.scheme === 'light', rm = RM.matches, R = 6; x += 1.2; y += 1.2; w -= 2.4; h -= 2.4;
  const half = spHalf(w, h, R), N = Math.round(half / 4.4), gap = half / N, m = v.chg * N;
  g.save(); g.translate(x, y); g.lineCap = 'round'; g.lineJoin = 'round';
  const turns = (pick) => {                      // 감긴 줄: 테두리를 비스듬히 가로지르는 짧은 선들 (기울기와 길이가 조금씩 다르다)
    g.beginPath();
    for (const sd of [1, -1]) for (let i = 0; i < m; i++) {
      if (pick && !pick(i, sd)) continue;
      const e = Math.min(1, m - i), p = spEdge(w, h, R, Math.min(half - 0.01, (i + 0.5) * gap), sd), z = (2.4 + 0.5 * hash(i * 1.7 + sd + k)) * e, t = sd * (1.1 + 0.4 * hash(i * 2.9 + sd)), tx = p[3] * t, ty = -p[2] * t;
      g.moveTo(p[0] - p[2] * z - tx, p[1] - p[3] * z - ty); g.lineTo(p[0] + p[2] * z + tx, p[1] + p[3] * z + ty);
    }
  };
  const full = fr >= 0.999, br = rm ? 0.6 : 0.5 + 0.5 * Math.sin(now / (full ? 240 : 420));
  g.beginPath(); for (const sd of [1, -1]) for (let j = 0; j <= 30; j++) { const p = spEdge(w, h, R, Math.min(half - 0.01, m * gap) * j / 30, sd); if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
  g.lineWidth = 8; g.strokeStyle = rgba(col, on ? 0.26 : full ? 0.12 + 0.2 * br : 0.09); g.stroke();   // 둘레에 번지는 빛 (다 감기면 숨 쉰다)
  g.lineWidth = 1.4; g.strokeStyle = rgba(light ? '#39435a' : '#000000', light ? 0.45 : 0.6); g.stroke();   // 심
  turns(); g.lineWidth = 2; g.strokeStyle = col; g.stroke();
  const ph = rm ? 0 : now / (on ? 26 : 110);     // 흐르는 전류: 감길 때는 천천히, 풀릴 때는 빠르게 무기 위쪽으로
  turns((i, sd) => (i - ph + (sd > 0 ? 0 : 4.3) + 1e7) % 11 < (on ? 4 : 1.7)); g.lineWidth = light ? 3.2 : 1.2; g.strokeStyle = light ? col : 'rgba(255,255,255,.92)'; g.stroke();   // 밝은 테마: 굵은 마디가 지나간다
  if (!full) for (const sd of [1, -1]) {         // 감기는(풀리는) 끝의 불꽃
    const p = spEdge(w, h, R, Math.min(half - 0.1, m * gap), sd), z = 3.6 + 2 * (rm ? 0.5 : hash(Math.floor(now / 60) + sd * 3.1));
    const gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], z * 2); gr.addColorStop(0, rgba(col, 0.6)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(p[0] - z * 2, p[1] - z * 2, z * 4, z * 4);
    m3Star(g, p[0], p[1], z, '#ffffff', 0.95);
  }
  g.restore();
}
function spQuick(g, x, y, w, h, o, v, col, now, dt, k) {
  const T = C.QUICK.t, q = Math.max(0, o.qT || 0);
  if (q > v.qT + 0.2) { v.q0 = now; }            // 물길이 바뀌어 다시 켜짐
  v.qT = q; v.qa += ((q > 0 ? 1 : 0) - v.qa) * Math.min(1, dt * (q > 0 ? 14 : 5)); if (v.qa < 0.01) return;
  const rm = RM.matches, light = theme.scheme === 'light', e = rm ? 1 : Math.min(1, (now - (v.q0 || 0)) / 260), in1 = 1 - (1 - e) * (1 - e), f = Math.min(in1, Math.max(0.03, q / T)), a0 = g.globalAlpha;
  g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round'; g.globalAlpha = a0 * v.qa;
  if (!rm && now - (v.q0 || 0) < 420) {          // 켜지는 순간: 아래 가운데에서 양쪽으로 테두리를 훑고 올라가는 빛
    const u = (now - v.q0) / 420, half = (w / 2 - 7) * 2 + h - 14 + 7 * Math.PI, s1 = half * (1 - (1 - u) * (1 - u)), s0 = Math.max(0, s1 - half * 0.3 * (1 - u) - 6);
    for (const sd of [1, -1]) { g.beginPath(); for (let j = 0; j <= 10; j++) { const p = spEdge(w, h, 7, Math.min(half - 0.1, s0 + (s1 - s0) * j / 10), sd); if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.lineWidth = 5; g.strokeStyle = rgba(col, 0.35 * (1 - u)); g.stroke(); g.lineWidth = 2.4; g.strokeStyle = rgba(light ? col : '#ffffff', 1 - u); g.stroke(); }
  }
  for (const sd of [-1, 1]) for (let t = 0; t < 2; t++) {   // 한쪽에 회로 두 줄: 아래에서 올라와 45도로 꺾이고 동그란 단자에서 끝난다 (칸마다 꺾이는 자리가 다르다)
    const H1 = hash(k * 3.7 + sd * 1.9 + t * 5.3), H2 = hash(k * 7.1 + sd * 2.3 + t * 3.9), X = (m) => sd < 0 ? m : w - m;
    const m0 = t ? 12.5 : 6, m1 = t ? 16 + 1.5 * H1 : 10 + H1, y0 = h - 2, y1 = h * (t ? 0.8 + 0.06 * H1 : 0.62 + 0.14 * H1), y2 = t ? h * (0.6 + 0.07 * H2) : h * (0.3 + 0.1 * H2), jg = Math.abs(m1 - m0), y3 = t ? 0 : 7 + 7 * H1;
    const P = t ? [[m0, y0], [m0, y1], [m1, y1 - jg], [m1, y2]] : [[m0, y0], [m0, y1], [m1, y1 - jg], [m1, y2], [m0, y2 - jg], [m0, y3]];
    let len = 0; for (let j = 1; j < P.length; j++) len += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
    const path = () => { g.beginPath(); P.forEach((p, j) => { if (j) g.lineTo(X(p[0]), p[1]); else g.moveTo(X(p[0]), p[1]); }); };
    path(); g.lineWidth = 1.3; g.strokeStyle = rgba(col, 0.28); g.stroke();   // 꺼진 회로 자국
    g.setLineDash([len * f, len + 5]); g.lineWidth = 5; g.strokeStyle = rgba(col, 0.2); g.stroke(); g.lineWidth = 2; g.strokeStyle = col; g.stroke();   // 남은 시간만큼 켜진 회로
    if (!rm) { const sp = 22 + 6 * H2; g.save(); g.beginPath(); g.rect(0, h - 2 - (h - 2 - P[P.length - 1][1]) * f, w, h); g.clip(); path(); g.setLineDash([4.5, sp - 4.5]); g.lineDashOffset = -((now / (7 + 2 * H1)) % sp); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(); g.restore(); }   // 위로 달리는 신호
    g.setLineDash([]);
    const p = P[P.length - 1], lit = f > 0.97 || (!rm && hash(Math.floor(now / 90) + t + sd) < 0.5 && f > 0.6);
    g.beginPath(); g.arc(X(p[0]), p[1], 2.3, 0, 6.3); g.fillStyle = lit ? col : theme.v.panel; g.fill(); g.lineWidth = 1.4; g.strokeStyle = rgba(col, f > 0.6 ? 1 : 0.4); g.stroke();
  }
  g.restore();
}
// 유격 동력기 (T22): 칸을 옮기면 칸 아래에 무한궤도가 깔려 달려온 쪽으로 구르고, 남은 시간만큼 켜져 있다. 옮긴 순간 떠나온 칸에서 바람 줄기가 따라온다
function spRoam(g, x, y, w, h, o, v, col, now, dt, k) {
  const q = Math.max(0, o.mvT || 0), f = q / C.ROAM.t, rm = RM.matches, light = theme.scheme === 'light', wn = C.S.wn;
  if (q > 0 && (v.mk !== k || q > v.mT + 0.2)) { v.m0 = now; v.md = v.mk == null || v.mw !== wn ? 0 : v.mk - k; if (v.md) v.mdir = v.md > 0 ? -1 : 1; }   // md: 떠나온 칸 (칸 수, 정비 때 옮긴 것은 빼고)
  v.mT = q; v.mk = k; v.mw = wn;
  v.ma = (v.ma || 0) + ((q > 0 ? 1 : 0) - (v.ma || 0)) * Math.min(1, dt * (q > 0 ? 16 : 6)); if (v.ma < 0.01) return;
  const dir = v.mdir || 1, e = now - v.m0, e1 = rm ? 1 : Math.min(1, e / 220), up = Math.pow(1 - e1, 3);
  v.mr = ((v.mr || 0) + (rm ? 0 : dt * dir * (14 + 34 * Math.sqrt(f)))) % 600;   // 궤도가 구른 거리: 시간이 줄수록 느려진다
  g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round'; g.globalAlpha *= v.ma;
  if (!rm && v.md && e < 420) {                  // 바람 줄기 (높이·길이·빠르기가 저마다 다르다)
    const D = v.md * (w + 6), u = e / 420;
    for (let j = 0; j < 9; j++) {
      const H1 = hash(j * 3.1 + k), H2 = hash(j * 5.7 + k), hd = w / 2 + D * (1 - Math.min(1, u * (1.5 + 0.8 * H1))), tl = hd + D * 0.55 * (1 - u) * (0.6 + 0.6 * H2), yy = h * (0.08 + 0.1 * j) + 4 * H2;
      const gr = g.createLinearGradient(hd, 0, tl, 0); gr.addColorStop(0, rgba(col, 0.7 * (1 - u))); gr.addColorStop(1, rgba(col, 0));
      g.strokeStyle = gr; g.lineWidth = 1.2 + 1.8 * H1; g.beginPath(); g.moveTo(hd, yy); g.lineTo(tl, yy); g.stroke();
    }
  }
  const L = 3, W = w - 6, H = 10.6, t = h - 8.6 + 5 * up, r = H / 2;
  const belt = (c) => {                          // 궤도: 마디(점선), 안쪽 띠, 바퀴
    m3RR(g, L, t, W, H, r); g.fillStyle = theme.v.panel; g.fill();
    g.setLineDash([3.6, 2.4]); g.lineDashOffset = -v.mr; g.lineCap = 'butt'; g.lineWidth = 2.8; g.strokeStyle = c; g.stroke(); g.setLineDash([]);
    m3RR(g, L + 1.5, t + 1.5, W - 3, H - 3, r - 1.5); g.fillStyle = rgba(c, light ? 0.14 : 0.2); g.fill(); g.lineWidth = 1.2; g.stroke();
    g.fillStyle = c; g.beginPath(); for (let i = 0; i < 6; i++) { const X = L + r + (W - H) * i / 5; g.moveTo(X + 1.7, t + r); g.arc(X, t + r, 1.7, 0, 6.3); } g.fill();
  };
  belt(light ? '#a9b1bf' : '#56627a');           // 꺼진 궤도 위에 남은 시간만큼 켜진 궤도 (뒤에서부터 꺼진다)
  if (f > 0) { const z = (w + 4) * f; g.save(); g.beginPath(); g.rect(dir > 0 ? w + 2 - z : -2, t - 4, z, H + 8); g.clip(); belt(col); g.restore(); }
  if (!rm && q > 0) for (let j = 0; j < 6; j++) {   // 뒤로 튀는 불티 (꼬리가 남는다)
    const Q = now / (300 + 220 * hash(j * 3.3 + k)) + hash(j * 7.7), n = Math.floor(Q), u = Q - n, b = hash(n * 2.3 + j * 5.1), X = (u2) => (dir > 0 ? L + 2 : L + W - 2) - dir * u2 * (6 + 12 * b), Y = (u2) => t + H - 1 - Math.sin(Math.PI * u2 * 0.85) * (4 + 12 * b), u0 = Math.max(0, u - 0.2);
    g.strokeStyle = rgba(col, 0.8 * (1 - u) * Math.min(1, f * 4)); g.lineWidth = 0.9 + 0.9 * b; g.beginPath(); g.moveTo(X(u0), Y(u0)); g.lineTo(X(u), Y(u)); g.stroke();
  }
  g.restore();
}
// 눌러서 켜는 파츠의 표식: 칸 오른쪽 위의 작은 동그라미 (i 번째. 그런 파츠가 늘면 왼쪽으로 나란히 놓는다). 한 번 눌렀으면 색이 뒤집히고 떨린다
function spBadge(g, x, y, w, i, k, col, mine, now, pic) {
  const rm = RM.matches, light = theme.scheme === 'light', cx = x + w - 11 - i * 19, cy = y + 11, r = mine ? 8.6 : 7.6, bg = mine ? (light ? '#1b2438' : '#ffffff') : col, u = ((now + k * 370) % 2600) / 1100;
  if (!rm && u < 1) { g.beginPath(); g.arc(cx, cy, r + 6 * u, 0, 6.3); g.lineWidth = 1.6 * (1 - u); g.strokeStyle = rgba(col, 0.7 * (1 - u)); g.stroke(); }   // 이따금 번지는 옅은 고리
  g.save(); g.translate(cx + (mine && !rm ? Math.sin(now / 30) * 0.7 : 0), cy);
  g.beginPath(); g.arc(0, 0, r + 1.4, 0, 6.3); g.fillStyle = theme.v.panel; g.fill(); g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.fillStyle = bg; g.fill();
  pic(g, light ? '#ffffff' : '#0a1020', bg); g.restore();
}
// 왕수 (T33l): 칸 오른쪽 위의 방울 표식. 쓸 수 있으면 사신의 서약처럼 번지는 고리, 쿨타임이면 옅은 표식에 차오르는 고리 (웨이브 중만)
function spWs(g, x, y, w, o, v, now, dt, k, i) {
  const P = C.S.prep; if (!P || P.phase !== 'wave') return;
  const rdy = C.wsReady(k), cd = o.wsT > 0 ? o.wsT / C.AC.wsCd : 0, col = theme.scheme === 'light' ? '#6f9a12' : '#d6f58a';
  v.wr = (v.wr || 0) + ((rdy ? 1 : 0.45) - (v.wr || 0)) * Math.min(1, dt * 5);
  g.save(); g.globalAlpha *= v.wr; spBadge(g, x, y, w, i, k, col, rdy && sel && sel.from === 'slot' && sel.k === k, rdy ? now : 2000 - k * 370, spDropPic); g.restore();
  if (cd > 0) {                                  // 쿨타임: 표식 안에 산이 차오르고(잔물결), 둘레 고리가 찬다 (T33l-그림)
    const cx = x + w - 11 - i * 19, cy = y + 11, r = 7.6, lv = cy + r - 2 * r * (1 - cd), ph = RM.matches ? 0 : now / 380;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.clip(); g.beginPath(); g.moveTo(cx - r, cy + r); g.lineTo(cx - r, lv);
    for (let j = 1; j <= 4; j++) g.lineTo(cx - r + r * j / 2, lv + Math.sin(ph + j * 1.7) * 0.9);
    g.lineTo(cx + r, cy + r); g.closePath(); g.fillStyle = rgba(col, 0.6); g.fill(); g.restore();
    g.beginPath(); g.arc(cx, cy, 10, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - cd)); g.lineWidth = 1.8; g.strokeStyle = col; g.stroke();
  }
}
// 핵탄두 (박격포 액티브, 2026-12-10): 칸 오른쪽 위 방사능 표식. 쓸 수 있으면 번지는 고리, 쿨타임이면 옅은 표식에 둘레 고리가 찬다 (웨이브 중만)
function spNk(g, x, y, w, o, v, now, dt, k, i, T) {
  const P = C.S.prep; if (!P || P.phase !== 'wave') return;
  const rdy = C.nkReady(k), cd = o.nkT > 0 ? o.nkT / T : 0, col = theme.scheme === 'light' ? '#d9651c' : '#ffb27a';
  v.nr = (v.nr || 0) + ((rdy ? 1 : 0.45) - (v.nr || 0)) * Math.min(1, dt * 5);
  g.save(); g.globalAlpha *= v.nr; spBadge(g, x, y, w, i, k, col, rdy && sel && sel.from === 'slot' && sel.k === k, rdy ? now : 2000 - k * 370, spNkPic); g.restore();
  if (cd > 0) { const cx = x + w - 11 - i * 19, cy = y + 11; g.beginPath(); g.arc(cx, cy, 10, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - cd)); g.lineWidth = 1.8; g.strokeStyle = col; g.stroke(); }
}
// 반중력 (펄스 액티브, 2026-12-11): 칸 오른쪽 위 수구 표식. 쓸 수 있으면 번지는 고리, 쿨타임이면 옅은 표식에 둘레 고리가 찬다 (웨이브 중만)
function spAg(g, x, y, w, o, v, now, dt, k, i, T) {
  const P = C.S.prep; if (!P || P.phase !== 'wave') return;
  const rdy = C.agReady(k), cd = o.gvT > 0 ? o.gvT / T : 0, col = theme.scheme === 'light' ? '#1d9a72' : '#7af0c1';
  v.ar = (v.ar || 0) + ((rdy ? 1 : 0.45) - (v.ar || 0)) * Math.min(1, dt * 5);
  g.save(); g.globalAlpha *= v.ar; spBadge(g, x, y, w, i, k, col, rdy && sel && sel.from === 'slot' && sel.k === k, rdy ? now : 2000 - k * 370, spCuePic); g.restore();
  if (cd > 0) { const cx = x + w - 11 - i * 19, cy = y + 11; g.beginPath(); g.arc(cx, cy, 10, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - cd)); g.lineWidth = 1.8; g.strokeStyle = col; g.stroke(); }
}
function spCuePic(g, c, bg) {                    // 아래의 범위 반원이 공 셋을 위·옆으로 튕겨 내는 모습
  g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 5, 4.2, Math.PI, 0); g.stroke();
  g.fillStyle = c; for (const [dx, dy] of [[-4.4, -2.2], [0.6, -4.8], [4.8, -1.4]]) { g.beginPath(); g.arc(dx, dy, 1.6, 0, 6.3); g.fill(); }
}
// 시간 왜곡을 받은 무기 칸 (2026-12-11): 물결이 닿을 때 빛 띠가 칸을 가로질러 훑고 지나가고, 받는 동안 칸 왼쪽 위에 작은 시계 (남은 시간만큼 둘레 고리)
function spTw(g, x, y, w, h, o, now, k) {
  const S = C.S, col = theme.scheme === 'light' ? '#1d9a72' : '#7af0c1', m = S.t - (o.twS || -9), T = C.PL.twT, left = Math.max(0, o.twU - S.t) / T;
  if (m < 0.45 && !RM.matches) {                 // 훑고 지나가는 빛 띠 (아래에서 위로)
    const u = m / 0.45, by = y + h - (h + 20) * u;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const gr = g.createLinearGradient(0, by - 14, 0, by + 14); gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.5, rgba(col, 0.45 * (1 - u * 0.5))); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(x, by - 14, w, 28); g.restore();
  }
  const cx = x + 11, cy = y + 11, a = Math.min(1, left * T / 0.6);
  g.save(); g.globalAlpha *= a;
  g.beginPath(); g.arc(cx, cy, 7.6, 0, 6.3); g.fillStyle = theme.v.panel; g.fill(); g.lineWidth = 1.4; g.strokeStyle = col; g.stroke();
  const t = S.t, hh = t * 0.8, mm = t * 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(hh) * 3.2, cy - Math.cos(hh) * 3.2); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(mm) * 5, cy - Math.cos(mm) * 5);
  g.lineCap = 'round'; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(cx, cy, 10, -Math.PI / 2, -Math.PI / 2 + TAU * left); g.lineWidth = 1.6; g.stroke(); g.restore();
}
function spNkPic(g, c) {                         // 방사능 표식: 가운데 점과 부채꼴 셋
  g.fillStyle = c; g.beginPath(); g.arc(0, 0, 1.3, 0, 6.3); g.fill();
  for (let j = 0; j < 3; j++) { const a = -Math.PI / 2 + j * TAU / 3; g.beginPath(); g.arc(0, 0, 5.4, a - 0.5, a + 0.5); g.arc(0, 0, 2.3, a + 0.5, a - 0.5, true); g.closePath(); g.fill(); }
}
function spDropPic(g, c) {                       // 부채꼴로 흩어지는 물방울 셋 (가운데가 크고, 양옆은 바깥으로 기울어짐)
  g.fillStyle = c;
  for (const [dx, dy, r, an] of [[0, -0.4, 2.5, 0], [-4.1, 1.7, 1.75, -0.6], [4.1, 1.7, 1.75, 0.6]]) {
    g.save(); g.translate(dx, dy); g.rotate(an); g.beginPath(); g.moveTo(0, -r * 2); g.quadraticCurveTo(r, -r * 0.4, r, r * 0.2); g.arc(0, r * 0.2, r, 0, Math.PI); g.quadraticCurveTo(-r, -r * 0.4, 0, -r * 2); g.fill(); g.restore();
  }
}
function spHoodPic(g, c, bg) {                   // 두건과 눈
  g.beginPath(); g.moveTo(0.5, -5.6); g.bezierCurveTo(3.6, -3.6, 5.4, 0, 5.2, 3.2); g.quadraticCurveTo(0, 5.8, -5.2, 3.2); g.bezierCurveTo(-5.2, 0, -3.2, -3.4, 0.5, -5.6); g.fillStyle = c; g.fill();
  g.beginPath(); for (const z of [-1, 1]) { g.moveTo(z, 2); g.lineTo(z * 3, 0.5); } g.lineCap = 'round'; g.lineWidth = 1.7; g.strokeStyle = bg; g.stroke();
}
function spTear(g, x, y, w, h, sw) {             // 눈에서 타오르는 불꽃 하나 (sw: 끝이 휘는 쪽)
  g.beginPath(); g.moveTo(x + sw, y - h); g.bezierCurveTo(x + sw * 0.55 + w * 0.2, y - h * 0.68, x + w, y - h * 0.46, x + w * 0.8, y - h * 0.16);
  g.quadraticCurveTo(x + w * 0.55, y + h * 0.03, x, y + h * 0.03); g.quadraticCurveTo(x - w * 0.55, y + h * 0.03, x - w * 0.8, y - h * 0.16);
  g.bezierCurveTo(x - w, y - h * 0.46, x + sw * 0.55 - w * 0.2, y - h * 0.68, x + sw, y - h); g.closePath();
}
function spClutch(g, x, y, w, h, o, v, col, now, dt, k) {
  const T = C.CLUTCH.t, t = o.cbT || 0, on = t > 0, rm = RM.matches, light = theme.scheme === 'light', rdy = C.clutchReady(k), cx = x + w / 2;
  if (now - (v.ct || 0) > 400) v.cb = t;         // 정비 동안 그리지 않았으면 이어서 보지 않는다
  v.ct = now;
  if (on && !(v.cb > 0)) v.f0 = now;             // 켜짐: 아래에서 솟아오른다
  if (!on && v.cb > 0) v.e0 = now;               // 끝남: 떠오르며 흩어진다
  v.cb = t; v.rd += ((rdy ? 1 : 0) - v.rd) * Math.min(1, dt * 5);
  if (rdy) { if (v.rd > 0.01) { g.save(); g.globalAlpha *= v.rd; spBadge(g, x, y, w, 0, k, col, sel && sel.from === 'slot' && sel.k === k, now, spHoodPic); g.restore(); } return; }
  const el = now - v.f0, fr = t / T, u = on ? (rm ? 1 : 1 - Math.pow(1 - Math.min(1, el / 300), 3)) : Math.max(0, 1 - (now - v.e0) / 600); if (u <= 0) return;
  if (on) {                                      // 무기 색으로 물든 칸
    const gr = g.createLinearGradient(0, y + h, 0, y); gr.addColorStop(0, rgba(col, 0.5 * u)); gr.addColorStop(1, rgba(col, 0.1)); m3RR(g, x, y, w, h, 7); g.fillStyle = gr; g.fill();
    m3RR(g, x + 0.5, y + 0.5, w - 1, h - 1, 7); g.lineWidth = 6; g.strokeStyle = rgba(col, 0.22 * u); g.stroke(); g.lineWidth = 2.2; g.strokeStyle = col; g.stroke();
  }
  g.save(); g.globalAlpha *= on ? Math.min(1, u * 1.5) : u; g.translate(0, on ? 34 * (1 - u) : rm ? 0 : -22 * (1 - u)); g.lineJoin = g.lineCap = 'round';
  const hy = y + 40 + (rm ? 0 : Math.sin(now / 420) * 0.8);
  if (on) {                                      // 옷자락: 남은 시간만큼 길고 해진 끝이 나부낀다. 다 되어 가면 두건 밑으로 사라진다
    const e = Math.min(1, fr / 0.3), L = cx - 22 - (w / 2 - 20) * e, R = cx + 22 + (w / 2 - 20) * e, hem = y + 46 + (h - 45) * fr, sh = hy + 8 - 6 * (1 - e);
    g.beginPath(); g.moveTo(cx - 22, hy - 14); g.bezierCurveTo(L + 4, hy - 8, L - 1, hy, L, sh); g.lineTo(L, Math.max(sh, hem - 8));
    let X = L; for (let i = 0; X < R - 0.5 && i < 14; i++) {
      const X1 = Math.min(R, X + 5 + 9 * hash(i * 4.1 + k)), dn = hem + 2 - 9 * hash(i * 6.3 + k) + (rm ? 0 : Math.sin(now / 210 + i * 1.9) * 1.6), d = X1 - X;
      g.quadraticCurveTo(X + d * 0.15, dn - 4, X + d * 0.55, dn); g.quadraticCurveTo(X + d * 0.8, dn - 5, X1, dn - 8 - 5 * hash(i * 2.3 + k)); X = X1;
    }
    g.lineTo(R, sh); g.bezierCurveTo(R + 1, hy, R - 4, hy - 8, cx + 22, hy - 14); g.closePath();
    const gr = g.createLinearGradient(L, 0, R, 0); gr.addColorStop(0, '#33405b'); gr.addColorStop(0.5, '#1a2338'); gr.addColorStop(1, '#2a354e'); g.fillStyle = gr; g.fill(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke();
    g.save(); g.clip(); g.beginPath(); for (const q of [-25, -14, 13, 24]) { g.moveTo(cx + q * 0.7, hy + 12); g.quadraticCurveTo(cx + q, hy + 22, cx + q * 1.1, hem - 8); } g.lineWidth = 1.1; g.strokeStyle = 'rgba(150,166,196,.45)'; g.stroke(); g.restore();   // 주름
  }
  g.translate(cx, hy + 6); g.scale(1.95, 1.95);  // 두건
  g.beginPath(); g.moveTo(2.2, -27); g.bezierCurveTo(8, -22, 14.4, -13, 15, 1.2); g.quadraticCurveTo(8, 6.6, 0, 7); g.quadraticCurveTo(-8, 6.6, -15, 1.2); g.bezierCurveTo(-14.4, -12, -8, -20, 2.2, -27); g.closePath();
  if (on) { g.lineWidth = 3.4; g.strokeStyle = rgba(col, 0.3); g.stroke(); }
  const gh = g.createLinearGradient(-15, 0, 15, 0); gh.addColorStop(0, '#5b6884'); gh.addColorStop(0.45, '#3a4661'); gh.addColorStop(1, '#222c43'); g.fillStyle = gh; g.fill(); g.lineWidth = 1; g.strokeStyle = on ? col : '#7886a3'; g.stroke();
  g.beginPath(); g.moveTo(0.4, -17.5); g.bezierCurveTo(7.5, -15, 11.4, -8, 11, 0.8); g.quadraticCurveTo(0, 5, -11, 0.8); g.bezierCurveTo(-11.4, -8, -7.5, -15, 0.4, -17.5); g.fillStyle = '#04070f'; g.fill();
  for (const sd of [-1, 1]) {                    // 타오르는 눈
    if (on) { spTear(g, sd * 5, -4.4, 2.5, (7 + 8 * fr) * (rm ? 1 : 0.9 + 0.12 * Math.sin(now / 55 + sd)), sd * 3.4 + (rm ? 0 : Math.sin(now / 90) * 1.2)); g.fillStyle = rgba(col, 0.8); g.fill(); }
    g.beginPath(); g.moveTo(sd * 1.6, -2.6); g.quadraticCurveTo(sd * 4, -6.6, sd * 8, -7); g.quadraticCurveTo(sd * 7.2, -1.6, sd * 1.6, -2.6); g.fillStyle = on ? '#ffffff' : col; g.fill(); g.lineWidth = 0.7; g.strokeStyle = col; g.stroke();
  }
  g.restore();
  if (!on || rm) return;
  if (el < 220) { m3RR(g, x, y, w, h, 7); g.fillStyle = `rgba(255,255,255,${(0.85 * Math.pow(1 - el / 220, 3)).toFixed(3)})`; g.fill(); }
  g.lineCap = 'round';
  for (let j = 0; j < 10; j++) {                 // 칸 위로 날아오르는 불티 (자리와 빠르기가 저마다 다르고 꼬리가 남는다)
    const P = 420 + 420 * hash(j * 3.3 + k), Q = now / P + hash(j * 7.7), n = Math.floor(Q), q = Q - n, sx = x + w * (0.06 + 0.88 * hash(n * 2.3 + j * 5.1)), yy = y + h * 0.5 - (h * 0.5 + 46) * q, dx = Math.sin(q * 5 + j) * 4;
    g.strokeStyle = rgba(col, 0.9 * Math.sin(Math.PI * q) * u); g.lineWidth = (0.9 + 1.3 * hash(j * 1.9)) * (1.2 - 0.6 * q); g.beginPath(); g.moveTo(sx + dx, yy); g.lineTo(sx + dx * 0.6, yy + 4 + 5 * hash(j)); g.stroke();
  }
}
/* ---------- 상태 표시 ---------- */
const OPOS = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];   // 구체 위치 계산용 (매 프레임 새로 만들지 않는다)
const hudEl = { hp: $('#hpTxt'), fill: $('#hpFill'), t: $('#tTxt'), k: $('#kTxt') };
const hudPrev = {};
function setText(key, v) { if (hudPrev[key] !== v) { hudPrev[key] = v; hudEl[key].textContent = v; } }
function hud() {
  const S = C.S; if (!S) return;
  setText('hp', String(Math.ceil(S.hp)));
  const le = pOut && pOut.ch && !RM.matches ? Math.max(0, Math.min(1, (performance.now() - pOut.t0 - LEAP.at) / LEAP.d)) : 1;   // 웨이브를 건너뛰는 동안 숫자도 차례로 오른다
  setText('t', String(le < 1 ? pOut.n + Math.floor(le * (pOut.ch - 1)) : Math.max(1, S.wn || 0))); setText('k', String(S.kills));
  const w = Math.max(0, S.hp / S.maxHp * 100).toFixed(0) + '%';
  if (hudPrev.w !== w) { hudPrev.w = w; hudEl.fill.style.width = w; hudEl.fill.classList.toggle('low', S.hp / S.maxHp < 0.3); }
}
// 웨이브 막대 (연결 모드, 웨이브 중): HUD 아래 가장자리의 가는 막대가 적이 나오는 동안(PREP.spawnT) 차오른다.
// 보스 시각(wv.bt)마다 작은 마름모: 다가옴 옅게, 예고 중 깜빡임, 나와 있음 진하게, 사라짐 흐리게. 다 차면 남은 적(체력 합)이 줄어드는 만큼 막대가 옅어지고 끝이 숨 쉰다.
// 요소는 한 번만 만들고 매 프레임 바뀐 값만 쓴다 (손가락이 닿아 있어도 안전하다)
const waveEl = document.createElement('div'); waveEl.id = 'waveBar'; waveEl.hidden = true; waveEl.setAttribute('aria-hidden', 'true');
waveEl.innerHTML = '<i class="wf"></i><i class="wb" hidden></i><i class="wb" hidden></i><i class="wt" hidden></i>'; $('#hud').appendChild(waveEl);
const waveF = waveEl.firstChild, waveB = [waveEl.children[1], waveEl.children[2]];
const wvPrev = { on: false, p: '', o: '', cls: '', pos: '', b: ['', ''] }, wvEnd = { w: null, h: 0 };
// 배속 추천 (T13d): 적이 쉽게 쓰러지면(core spdTip) 1배 버튼이 숨 쉬듯 빛나고, 아래에서 작은 화살표가 버튼 쪽으로 올라간다.
// 2배를 누르거나 조건이 깨지면 서서히 사라지고, 눌리지 않으면 SPD_TIP.show 초(게임 시간) 뒤 사라진다. 한 웨이브에 한 번만. 설정 창에서 끌 수 있다
const spdBtn = $('#speedBtn'), spdEl = document.createElement('i'); spdEl.id = 'spdTip'; spdEl.hidden = true; spdEl.setAttribute('aria-hidden', 'true');
spdEl.innerHTML = '<b></b><b></b><b></b>'; $('#hud').appendChild(spdEl);
const spd = { on: false, S: null, wn: -1, t0: 0, chk: 0, off: 0 };   // 떠 있나, 그 게임, 이미 띄운 웨이브, 뜬 게임 시각, 다음 확인 시각, 숨기는 타이머
function spdSync() {
  const S = C.S;
  if (spd.S !== S) { spd.S = S; spd.wn = -1; spd.chk = 0; }
  const live = !!S && !!S.prep && S.prep.phase === 'wave' && !S.over && opts.spdTip && speed === 1 && (mode === 'play' || mode === 'pause');
  if (!live || spd.wn === S.wn) { if (spd.on) spdHide(); return; }
  if (mode !== 'play' || S.t < spd.chk && !(spd.on && S.t - spd.t0 >= C.SPD_TIP.show)) return;   // 일시정지 중에는 그대로 (시간도 멈춘다)
  if (S.t >= spd.chk) spd.chk = S.t + 0.25;
  const ok = C.spdTip();
  if (!spd.on) { if (ok) spdShow(S); }
  else if (!ok || S.t - spd.t0 >= C.SPD_TIP.show) spdHide();
}
function spdShow(S) {
  spd.on = true; spd.t0 = S.t; clearTimeout(spd.off);
  spdEl.hidden = false; spdBtn.classList.remove('tipo'); void spdEl.offsetWidth;   // 숨김을 푼 다음 프레임부터 서서히 나타나게
  spdEl.classList.add('on'); spdBtn.classList.add('tip');
}
function spdHide() {
  const S = C.S; spd.on = false; if (S) spd.wn = S.wn;   // 이번 웨이브에는 다시 뜨지 않는다
  spdEl.classList.remove('on'); if (spdBtn.classList.contains('tip')) spdBtn.classList.replace('tip', 'tipo');
  clearTimeout(spd.off); spd.off = setTimeout(() => { if (!spd.on) { spdEl.hidden = true; spdBtn.classList.remove('tipo'); } }, 900);
}
// 웨이브 앞 준비 시간 (T17e): 전장 가운데에 이번 웨이브의 그림·이름·한 줄과 남은 시간 띠, '바로 시작'. 다 되면 위로 흐려진다
const rdy = { on: false, off: 0, bar: null, k: '' };
function readySync() {
  const S = C.S, P = S && S.prep, wv = S && S.wave;
  const live = !!P && P.phase === 'wave' && P.rdy > 0 && !!wv && !S.over && (mode === 'play' || mode === 'pause');
  if (live) {
    if (!rdy.on) {
      const D = C.WAVES[wv.v] || C.WAVES.mix;
      rdy.on = true; clearTimeout(rdy.off);
      const t = `<div class="rc-t">웨이브 ${wv.n}${D.name ? `<b>${D.name}</b>` : ''}</div><div class="rc-d">${D.desc}</div>`, end = '<i class="rc-bar"><i></i></i><button type="button" class="btn sm" data-act="readyGo">바로 시작</button>';
      readyEl.classList.toggle('ch', !!S.ch);
      readyEl.innerHTML = S.ch ? `<div class="rc-h">${waveIc(wv.v, 46)}<div>${t}</div></div>` + S.ch.c.map((id, i) => `<div class="rc-c${i ? ' hid' : ''}">${chIc(id, 36)}<b>${C.CHAL_C[id].name}</b><small>${C.CHAL_C[id].desc}</small>${i ? chIc('hide', 36, 'q') : ''}</div>`).join('') + end   // 도전: 봉인된 조건이 여기서 드러난다
        : `<div class="rc-em">${waveIc(wv.v, 66)}</div>${t}${end}`;
      rdy.bar = readyEl.querySelector('.rc-bar i'); rdy.k = '';
      readyEl.classList.remove('out'); readyEl.hidden = false;
    }
    const k = Math.min(1, P.rdy / Math.max(0.01, C.readyT())).toFixed(3) + (mode === 'pause' ? 'p' : '');
    if (k !== rdy.k) { rdy.k = k; rdy.bar.style.transform = 'scaleX(' + parseFloat(k) + ')'; readyEl.classList.toggle('ps', mode === 'pause'); }
  } else if (rdy.on) {
    rdy.on = false;
    const go = !!P && P.phase === 'wave' && mode === 'play';   // 시작: 위로 흐려지며 사라진다 (다른 까닭이면 바로 숨김)
    if (go) { readyEl.classList.add('out'); rdy.off = setTimeout(() => { if (!rdy.on) { readyEl.hidden = true; readyEl.classList.remove('out'); } }, 320); }
    else readyEl.hidden = true;
  }
}
function waveSync() {
  const S = C.S, wv = S && S.wave, on = !!S && !!S.prep && S.prep.phase === 'wave' && !!wv && (mode === 'play' || mode === 'pause') && !S.over;
  if (wvPrev.on !== on) { wvPrev.on = on; waveEl.hidden = !on; }
  if (!on) return;
  const T = wv.sT || C.PREP.spawnT, el = S.wt - wv.t0, end = el >= T;
  const p = Math.min(1, Math.max(0, el / T)).toFixed(3);
  if (wvPrev.p !== p) { wvPrev.p = p; waveF.style.transform = 'scaleX(' + p + ')'; }
  let hp = 0, a0 = '', a1 = '';                  // 남은 적의 체력 합, 나와 있는 웨이브 보스의 종류
  const k0 = wv.n * 10;
  for (const e of S.enemies) {
    if (e.dead || e.cr) continue;
    hp += Math.max(0, e.hp);
    if (e.wb === k0) a0 = e.type; else if (e.wb === k0 + 1) a1 = e.type;
  }
  let o = '1';
  if (end) {                                     // 마무리 중: 다 찬 때의 남은 적을 1로 (분열·소환으로 늘면 그만큼 다시 잡는다)
    if (wvEnd.w !== wv) { wvEnd.w = wv; wvEnd.h = 0; }
    wvEnd.h = Math.max(wvEnd.h, hp);
    o = (0.3 + 0.7 * (wvEnd.h > 0 ? hp / wvEnd.h : 0)).toFixed(2);
  }
  if (wvPrev.o !== o) { wvPrev.o = o; waveF.style.opacity = o; }
  const cls = (end ? 'end' : '') + (mode === 'pause' ? ' ps' : '');
  if (wvPrev.cls !== cls) { wvPrev.cls = cls; waveEl.className = cls; }
  const bt = wv.bt || [], pos = wv.n + ':' + bt.join(',') + ':' + T;
  if (wvPrev.pos !== pos) {                      // 웨이브가 바뀔 때만 자리를 잡는다
    wvPrev.pos = pos;
    const td = wv.tide, wt = waveEl.children[3]; wt.hidden = !td; if (td) wt.style.left = (td.at / T * 100).toFixed(2) + '%';   // 밀물(도전): 몰려 나오는 구간
    for (let i = 0; i < 2; i++) { waveB[i].hidden = i >= bt.length; if (i < bt.length) waveB[i].style.left = (Math.min(1, bt[i] / T) * 100).toFixed(2) + '%'; }
  }
  const pb = S.pendingBoss, sh = bt.length - (wv.bq ? wv.bq.length : 0);   // sh: 예고를 시작한 보스 수
  for (let i = 0; i < bt.length && i < 2; i++) {
    let c, ty = '';
    if (pb && pb.wb === k0 + i) { c = 'warn'; ty = pb.type; }
    else if (i >= sh) c = 'up';
    else if ((ty = i ? a1 : a0)) c = 'on';
    else c = 'gone';
    c = 'wb ' + c + (ty === 'gold' ? ' gd' : '');
    if (wvPrev.b[i] !== c) { wvPrev.b[i] = c; waveB[i].className = c; }
  }
}

/* ---------- 도전 웨이브 (T11④ ②, T19) ---------- */
// 다음 웨이브를 누르면 뜨는 도전 창: 선으로 그린 악마 문장, 조건 둘(하나는 숨김), 15초 띠. 받으면 눈이 번뜩이며 준비 카드로 넘어간다
const chvEl = document.createElement('div'); chvEl.id = 'chv'; chvEl.hidden = true; elO.parentNode.insertBefore(chvEl, elO);
const DARE_LINES = ['겁나면 돌아가라.', '네 기지가 얼마나 버티나 보자.', '여기까지다. 아니면 증명해라.', '제법이군. 더 버틸 수 있나?'];
const dv = { fx: null, pre: false, O: null, at: 0, out: 0, go: false, s: '', bar: null, num: null };
const EMBERS = `<div class="dv-e">${Array.from({ length: 14 }, (_, i) => { const q = (k) => hash(i * 7.3 + k), d = 5 + q(2) * 6; return `<i style="left:${(4 + q(1) * 92).toFixed(1)}%;--s:${(2.5 + q(3) * 3.5).toFixed(1)}px;--x:${((q(4) - 0.5) * 90).toFixed(0)}px;--y:${(-38 - q(5) * 42).toFixed(0)}vh;animation-duration:${d.toFixed(1)}s;animation-delay:${(-q(6) * d).toFixed(1)}s"></i>`; }).join('')}</div>`;   // 떠오르는 불티
function dareHtml(O) {
  const S = C.S, d = C.CHAL_C[O.c[0]], n = (S.wn || 0) + 1;
  return `${EMBERS}<div class="dv-in">
    <svg class="dv-d" viewBox="-50 -50 100 92" aria-hidden="true">${DMN}</svg><div class="dv-n">현재 웨이브 <b>${n}</b></div>
    <h2 class="dv-t">도전</h2><p class="dv-q">‘${DARE_LINES[Math.floor(Math.random() * DARE_LINES.length)]}’</p>
    <div class="dv-cs"><div class="dv-c">${chIc(O.c[0], 46)}<b>${d.name}</b><small>${d.desc}</small></div>
      <div class="dv-c q">${chIc('hide', 46)}<b>숨은 조건</b><small>받아들이면 드러납니다</small></div></div>
    <p class="dv-r">막으면 <b>웨이브 +${C.CHAL.skip}</b> · 보상 카드 <b>${C.chalPickN()}장</b></p>
    <div class="dv-fu"><span><i></i></span><b></b></div>
    <button type="button" class="dv-ok" data-act="chYes">도전한다</button><button type="button" class="dv-no" data-act="chNo">물러난다</button></div>`;
}
function dareSync() {
  const S = C.S, on = mode === 'play' && !!S && C.chalOpen(), O = on ? S.chOff : null;
  if (on && dv.O !== O) {                        // 연다 (일시정지에서 돌아올 때는 등장 연출 없이)
    const back = dv.key === O.c.join() && dv.n === S.wn; clearTimeout(dv.out); dv.out = 0; dv.O = O; dv.fx = null; dv.pre = false; dv.key = O.c.join(); dv.n = S.wn; dv.go = false; dv.at = performance.now(); dv.s = '';
    chvEl.innerHTML = dareHtml(O); chvEl.className = back ? '' : 'in'; chvEl.hidden = false; dv.bar = chvEl.querySelector('.dv-fu i'); dv.num = chvEl.querySelector('.dv-fu b');
  } else if (!on && dv.O) {                      // 닫는다: 받았으면 타 들어가 눈만 남고(dvGo), 아니면 사그라든다
    dv.O = null;
    if (mode !== 'play' || !S || S.over) dareEnd();
    else { dv.key = ''; chvEl.className = dv.go ? 'go' : 'no'; dv.out = setTimeout(dareEnd, RM.matches ? 250 : dv.go ? DVG.end : 420); if (dv.go && !RM.matches) dvGo(); }
  }
  if (chvEl.hidden) return;
  if (dv.fx) dvDraw(); else if (O && !dv.pre && !RM.matches && performance.now() - dv.at > 1300) dvPre();
  if (O) {
    const p = Math.max(0, O.t / C.CHAL.wait), s = p.toFixed(3); if (s !== dv.s) { dv.s = s; dv.bar.style.width = (p * 100).toFixed(1) + '%'; const n = Math.ceil(O.t) + '초'; if (dv.num.textContent !== n) dv.num.textContent = n; chvEl.classList.toggle('hot', O.t <= 5); }
  }
}
function dareEnd() { clearTimeout(dv.out); dv.out = 0; dv.O = null; dv.fx = null; dv.pre = false; chvEl.hidden = true; chvEl.innerHTML = ''; }
function dareAns(yes) {
  if (mode !== 'play' || !dv.O || !C.chalOpen() || performance.now() - dv.at < 500) return;
  dv.go = yes; if (C.chalAnswer(yes)) { Snd.play(yes ? 'dareok' : 'tap'); prepSync(); } else dv.go = false;
}
/* 도전을 받는 연출 (T24): 문장의 선이 서서히 사라지고, 어둠이 화면 가장자리부터 종이처럼 타 들어와 눈만 남았다 감긴다. 타는 어둠과 불씨는 셰이더 */
const DVF = `precision highp float;
uniform vec2 R, C; uniform float S, T, D;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { return ns(p) * .55 + ns(p * 2.03 + 7.1) * .3 + ns(p * 4.1 + 3.7) * .15; }
float st(float e, float w, float x) { return smoothstep(e - w, e + w, x); }
// 다섯 단계로 끊은 불의 색
vec3 heat(float f) { vec3 c = vec3(.30, .075, .095); c = mix(c, vec3(.64, .17, .2), st(.2, .025, f)); c = mix(c, vec3(.87, .31, .31), st(.42, .025, f)); c = mix(c, vec3(1., .55, .46), st(.64, .025, f)); return mix(c, vec3(1., .87, .8), st(.84, .025, f)); }
// 떠오르는 불씨 한 겹 (x 세기, y 밝기): 크기·밝기·깜빡임이 저마다 다르다
vec2 em(vec2 q, float z, float v, float sd, float dn) {
  q.x += .06 * q.y; q.y += T * v + sd * 91.; float sl = cos(q.y * .012 + sd * 5. + T) * .2; q.x += sin(q.y * .012 + sd * 5. + T) * 17. + sin(q.y * .037 + sd) * 4.;
  vec2 i = floor(q / z), f = (fract(q / z) - .5) * z; float r = h1(i + sd), a = h1(i + sd + 3.1), b = h1(i + sd + 8.7);
  if (r > dn) return vec2(0);
  f -= (vec2(a, b) - .5) * z * .55; f.x += f.y * (sl - .06) + f.y * (b - .5) * .5; float w = .65 + min(z, 70.) * .013 * (.3 + 1.2 * a * a), d = length(f * vec2(1., 1. / (1.5 + v * .006))), k = max(.12, .45 + .55 * sin(T * (6. + 9. * b) + a * 40.));
  return vec2(smoothstep(w + .5, w - .5, d) * (.5 + .5 * k) + .16 * k * exp(-dot(f, f) / (w * w * 14.)), a * k);
}
void main() {
  vec2 q = vec2(gl_FragCoord.x, 0) / D; q.y = R.y - gl_FragCoord.y / D; vec2 p = (q - C) / S, n = (q - R * vec2(.5, .32)) / (R * vec2(.9, .6)), e = p - vec2(0, 7.5);   // p: 문장 단위, e: 눈에서 잰 자리
  vec3 bg = mix(vec3(.173, .078, .094), vec3(.059, .035, .047), clamp(length(n) / .62, 0., 1.)); bg = mix(bg, vec3(.016, .008, .012), clamp((length(n) - .62) / .38, 0., 1.));   // 도전 창의 바탕 (#chv::before)
  // 어둠: 네 가장자리(l = 1)에서 눈(0)으로 타 들어온다. g 는 남은 거리
  vec2 m = vec2(abs(q.x - C.x) / (R.x * .5), e.y < 0. ? -e.y * S / (C.y + 7.5 * S) : e.y * S / (R.y - C.y - 7.5 * S)); float l = pow(pow(m.x, 2.6) + pow(m.y, 2.6), 1. / 2.6), x = clamp((T - .4) / .95, 0., 1.);
  l = mix(length(e) * S / (R.x * .5), l, smoothstep(.1, .8, l));
  float g = mix(1.55, .36, x * (1.45 - .45 * x)) - .55 * smoothstep(1.5, 1.78, T) - l - (fb(q * .017) - .5) * .3 * smoothstep(0., .5, l) - (ns(q * .1) - .5) * .05, al = st(0., .006, g), b = clamp(1. - g / .13, 0., 1.);
  vec3 c = mix(bg, heat(b * b * 1.05), smoothstep(0., .25, b)) * al;
  float dn = .55 * smoothstep(.2, .6, T) * (1. - smoothstep(1.5, 1.95, T));
  if (dn > 0.) {           // 불씨: 타는 자리 가까이에서 많이, 사라지는 선에서도 떨어진다
    vec2 s = em(q, 58., 150., 1.7, dn), s2 = em(q, 34., 100., 4.2, dn * .7), s3 = em(q, 110., 270., 7.9, dn * .7); if (s2.x > s.x) s = s2; if (s3.x > s.x) s = s3;
    s.x *= (.25 + exp(-abs(g) * 5.)) * smoothstep(0., .25, dn);
    float k = smoothstep(.12, .4, T) * (1. - smoothstep(.75, 1.2, T)) * smoothstep(1.35, .75, length((p - vec2(0, -6)) / vec2(34., 44.))); if (k > 0.) { vec2 s4 = em(q, 15., 75., 2.9, .6 * k); if (s4.x > s.x) s = s4; }
    float z = clamp(s.x, 0., 1.); c = c * (1. - z) + mix(vec3(.82, .25, .27), vec3(1., .6, .48), smoothstep(.3, .8, s.y)) * z; al = al * (1. - z) + z;
  }
  gl_FragColor = vec4(c, al);
}`;
function dvGl(cv) {
  const g = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); if (!g) return null;
  const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); return o; }, P = g.createProgram();
  g.attachShader(P, sh(g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}')); g.attachShader(P, sh(g.FRAGMENT_SHADER, DVF)); g.linkProgram(P);
  if (!g.getProgramParameter(P, g.LINK_STATUS)) { console.error(g.getShaderInfoLog(g.getAttachedShaders(P)[1])); return null; }
  g.useProgram(P); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  const U = (n) => g.getUniformLocation(P, n), u = { R: U('R'), C: U('C'), S: U('S'), T: U('T'), D: U('D') };
  dvLost = () => g.isContextLost();
  return (t, W, H, x, y, s) => { g.viewport(0, 0, cv.width, cv.height); g.uniform2f(u.R, W, H); g.uniform2f(u.C, x, y); g.uniform1f(u.S, s); g.uniform1f(u.T, t); g.uniform1f(u.D, cv.width / W); g.drawArrays(g.TRIANGLES, 0, 3); };
}
const DVG = { end: 2000, ln: [.1, .8], ey: [1.48, 1.64] };   // end: 창을 지우는 때 (ms), ln: 선이 사라지는 때, ey: 눈이 감기는 때 (초)
let dvCv = null, dvPaint, dvLost = () => false;   // 셰이더 캔버스 하나를 계속 쓴다 (창이 떠 있는 동안 미리 만들어 누르는 순간이 끊기지 않게)
// 폰은 앱을 내렸다 올리면 WebGL 맥락을 잃곤 한다. 잃은 캔버스는 하얗게 덮으므로 버리고 새로 만든다
function dvFresh() { if (dvCv && dvPaint && !dvLost()) return; if (dvCv) dvCv.remove(); dvCv = document.createElement('canvas'); dvLost = () => false; dvPaint = dvGl(dvCv); if (dvPaint && dvLost()) dvPaint = null; }
function dvPre() {
  dvFresh();
  const d = Math.min(1.5, window.devicePixelRatio || 1), W = chvEl.clientWidth, H = chvEl.clientHeight; dvCv.width = Math.round(W * d); dvCv.height = Math.round(H * d); dvCv.style.visibility = 'hidden'; chvEl.appendChild(dvCv);
  if (dvPaint) dvPaint(0, W, H, W / 2, H / 4, 1); dv.pre = true;
}
function dvGo() {
  if (!dv.pre || (dvPaint && dvLost())) dvPre();
  const sv = chvEl.querySelector('.dv-d'), a = chvEl.getBoundingClientRect(), m = sv.getScreenCTM();
  dv.fx = { t0: performance.now(), W: a.width, H: a.height, x: m.e - a.left, y: m.f - a.top, s: m.a, ln: sv.querySelectorAll('.ln, .fa'), ey: sv.querySelector('.ey') };
  chvEl.classList.add(dvPaint ? 'gl' : 'nogl'); dvCv.style.visibility = dvPaint ? '' : 'hidden'; readyEl.style.setProperty('--qd', '1.6s'); dvDraw();
}
function dvDraw() {
  const f = dv.fx, t = (performance.now() - f.t0) / 1000, ss = (a, b) => { const x = v01((t - a) / (b - a)); return x * x * (3 - 2 * x); }, l = 1 - ss(...DVG.ln), q = ss(...DVG.ey);
  if (dvPaint && dvLost() && chvEl.classList.contains('gl')) { dvCv.style.visibility = 'hidden'; chvEl.classList.replace('gl', 'nogl'); }   // 연출 도중 잃으면 셰이더 없는 연출로
  else if (dvPaint) dvPaint(t, f.W, f.H, f.x, f.y, f.s);
  for (const e of f.ln) e.style.opacity = l.toFixed(3);
  const w = v01(t / .2), z = ss(DVG.ey[0] - .25, DVG.ey[0] + .05), mx = (a, b, k) => Math.round(a + (b - a) * k);   // 눈: 번뜩였다가 붉게 식으며 감긴다
  f.ey.style.fill = `rgb(255,${mx(mx(122, 230, w), 96, z)},${mx(mx(112, 223, w), 94, z)})`; f.ey.style.opacity = (1 - q * q).toFixed(3); f.ey.style.transform = `scale(${(1 + .12 * w).toFixed(3)},${((1 + .12 * w) * (1 - q)).toFixed(3)})`;
}
// 건너뛰는 선: 웨이브 n 에서 n+skip 으로 넘어가는 도면 (사이의 웨이브 자리에는 카드)
function leapSvg(n) {
  const k = C.CHAL.skip, X = (i) => 16 + i * 162 / k;
  let d = '';
  for (let i = 0; i <= k; i++) { const e = i === 0 || i === k; d += `${e ? '' : `<circle class="lp0" cx="${X(i).toFixed(1)}" cy="37" r="2.2"/>`}<text class="${e ? i ? 'lp2' : 'lp1' : 'lpn'}" x="${X(i).toFixed(1)}" y="${i === k ? 57 : 53}">${n + i}</text>`; }
  const cards = [[-9, -13], [0, 1], [9, 14]].map(([x, r]) => `<g transform="translate(${97 + x} ${23 + Math.abs(r) * 0.1}) rotate(${r})"><rect x="-5" y="-7.500" width="10" height="15" rx="1.600"/><path d="M-2.200 0L0-3 2.200 0 0 3z"/></g>`).join('');
  return `<svg class="leap" viewBox="0 0 194 56" aria-hidden="true"><path class="lpb" d="M16 37H178"/><path class="lpa" pathLength="100" d="M17 32C40-7 146-9 174 25"/><path class="lph" d="M165.500 20.500L175.500 28 177 15.500"/>
    <g class="lpc">${cards}</g><circle class="lps" cx="16" cy="37" r="4"/><circle class="lpe" cx="178" cy="37" r="5.500"/><circle class="lpd" cx="178" cy="37" r="2.200"/>${d}</svg>`;
}
const tagEl = document.createElement('button'); tagEl.id = 'chTag'; tagEl.type = 'button'; tagEl.dataset.act = 'chTag'; tagEl.hidden = true; tagEl.setAttribute('aria-label', '도전 조건 보기'); wrap.appendChild(tagEl);   // 도전 웨이브 중: 걸린 조건
let chT = null, chLow = null, chR = null, chRAt = 0;   // 보이는 조건 꼬리표, 보스 막대 아래인가, 열린 보상 카드와 연 때
const chWait = () => { const R = C.S && C.S.chRw; return !!R && !R.shut; };     // 보상 카드가 남아 있다 (닫을 때까지 정비 막대를 숨긴다)
const chRwReady = () => { const S = C.S; return chWait() && !!S.prep && S.prep.phase === 'rest' && !S.over && (!pOut || chR === S.chRw); };
const chHold = () => { const S = C.S; return chWait() && !!S.prep && S.prep.phase === 'rest' && !S.over; };   // 도전을 막은 때부터 보상 카드를 받을 때까지
/* 도전을 막은 뒤의 어두운 막: 건너뛰는 연출부터 보상 카드를 받을 때까지 이어서 깔리고, 아래(전장·무기 칸·생성·대장간)의 누름을 막는다.
   위쪽 상태 줄은 카드가 뜰 때 어두워진다 (연출 동안 웨이브 숫자가 오르고, 일시정지는 눌린다). 연출 글자는 막 위의 캔버스에 어두운 전장 색으로 그린다 */
const dimEl = document.createElement('div'); dimEl.id = 'chDim'; dimEl.hidden = true; dimEl.setAttribute('aria-hidden', 'true'); dimEl.innerHTML = '<i></i><i></i><canvas></canvas>'; elO.parentNode.appendChild(dimEl);
const dimCv = dimEl.lastChild, dimCx = dimCv.getContext('2d');
let dimOut = 0;
const DIM_TC = Object.assign({}, AR_TC, { bg: '#3b4254' });   // 밝은 테마의 막은 중간 밝기라 글자 테두리도 옅게
function chDimSync() {
  const now = performance.now(), cl = dimEl.classList;
  if (mode !== 'play') { dimEl.hidden = true; return; }          // 일시정지 등은 그 창이 어둡게 한다. 돌아오면 있던 그대로
  const on = chHold(), msg = on && !!pOut && pOut.ch > 0;
  if (on) {
    if (dimEl.hidden) { dimEl.style.setProperty('--hh', $('#hud').offsetHeight + 'px'); dimEl.style.setProperty('--dk', theme.scheme === 'light' ? '1' : '.72'); dimEl.hidden = false; void dimEl.offsetWidth; }
    cl.add('on'); cl.toggle('card', !!chR);
  } else if (cl.contains('on')) { cl.remove('on', 'card'); dimOut = now; }
  else if (!dimEl.hidden && now - dimOut > 400) dimEl.hidden = true;
  if (!msg) { if (dimCv.width) dimCv.width = dimCv.height = 0; return; }
  if (dimCv.width !== cv.width || dimCv.height !== cv.height) { dimCv.width = cv.width; dimCv.height = cv.height; dimCv.style.height = cv.clientHeight + 'px'; }
  const c = ctx, th = theme, tc = TC; ctx = dimCx; theme = AR_TH; TC = th.scheme === 'light' ? DIM_TC : AR_TC;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, dimCv.width, dimCv.height); ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
  try { drawWaveEnd(C.H, now - pOut.t0); } finally { ctx = c; theme = th; TC = tc; }
}
function chSync() {
  const S = C.S;
  const X = S && S.ch && !S.over && (mode === 'play' || mode === 'pause') ? S.ch : null;   // 도전 웨이브 중: 위쪽 웨이브 숫자와 조건 꼬리표
  if (X !== chT) {
    chT = X; const st = hudEl.t.parentNode; st.classList.toggle('ch', !!X); st.querySelector('small').textContent = X ? '도전' : '웨이브';
    if (X) tagEl.innerHTML = X.c.map(id => chIc(id, 22)).join('');
  }
  const tg = !!X && !(S.prep.rdy > 0); if (tagEl.hidden === tg) tagEl.hidden = !tg;   // 준비 카드가 걷힌 뒤에
  if (X) { const low = S.enemies.some(e => e.boss && !e.dead && !e.cr); if (low !== chLow) { chLow = low; tagEl.classList.toggle('low', low); } }
  if (!chR && mode === 'play' && chRwReady() && elO.hidden && !drag && !hold) renderOverlay();   // 웨이브를 건너뛰는 연출 뒤에 보상 카드
}
// 보상 카드: 뒷면 10장. 누르면 뒤집히고, 다 고르면 나머지도 뒤집혀 보인다
const CH_BACK = '<svg viewBox="0 0 54 78" preserveAspectRatio="none" aria-hidden="true"><path class="g" d="M9 4v70M18 4v70M27 4v70M36 4v70M45 4v70M4 12h46M4 21h46M4 30h46M4 39h46M4 48h46M4 57h46M4 66h46"/><rect class="f" x="4.500" y="4.500" width="45" height="69" rx="2.500"/><g class="dm" transform="translate(27 40.500) scale(.4)">' + DMN + '</g></svg>';
function chFace(c) {
  if (c.k === 'g') return `<span class="cf g"><i>◆</i><b data-n="${fmtInt(c.v).length}">+${fmtInt(c.v)}</b><small>재화</small></span>`;
  if (c.k === 's') return `<span class="cf s">${SHARD.replace('width="15" height="15"', 'width="26" height="26"')}<b data-n="${fmtInt(c.n).length}">+${fmtInt(c.n)}</b><small>강화 조각</small></span>`;
  const p = c.items[0];
  if (p.kind !== 'p') return `<span class="cf it">${itemPicN(p, 30, p.id === 'stone' ? '+' : '')}<small>${itemName(p)}</small></span>`;
  return `<span class="cf p">${picHtml(p)}<small>${C.PARTS[p.id].name}${c.items.length > 1 ? ' +' + (c.items.length - 1) : ''}</small></span>`;
}
const chPips = (R) => Array.from({ length: C.chalPickN() }, (_, i) => `<i class="${i < R.picked.length ? 'on' : ''}"></i>`).join('');
const chInfo = (R) => { const p = R.picked.map(i => R.cards[i]).filter(c => c.items).pop(); return p ? itemInfo(p.items[0]) : ''; };
const chQ = (c) => c.q != null ? c.q : c.k === 'p' ? 3 : 0;   // 카드 등급 (T25 전의 저장에는 없다)
function chRwHtml() {
  const R = C.S.chRw;
  const cards = R.cards.map((c, i) => {
    const pk = R.picked.indexOf(i) >= 0, up = pk || R.done;
    const st = `--r:${((hash(i * 3.3 + 0.7) - 0.5) * 5).toFixed(1)}deg;--y:${((hash(i * 5.1 + 0.2) - 0.5) * 5).toFixed(1)}px;--d:${Math.round(i * 45 + hash(i * 7.7) * 60)}ms;--fx:${(2 - i % 5) * 60}px;--fy:${i < 5 ? 130 : 45}px`;
    return `<button type="button" class="cc${up ? ' up' : ''}${pk ? ' pk' : ''}${up ? ' q' + chQ(c) : ''}" data-chc="${i}" aria-label="카드 ${i + 1}" style="${st}"><span class="ci"><span class="cb">${CH_BACK}</span><span class="cv">${up ? chFace(c) : ''}</span></span></button>`;
  }).join('');
  return `<div class="modal chrw${R.done ? ' done' : ''}"><div class="cr-h"><h2>도전 보상</h2><span class="cr-p">${chPips(R)}</span></div>
    <div class="cr-g">${cards}</div><div class="cr-i">${chInfo(R)}</div>
    <button type="button" class="btn primary" data-act="chRwOk"${R.done ? '' : ' disabled'}>받기</button></div>`;
}
function chCard(i) {
  const S = C.S, R = S && S.chRw, box = elO.querySelector('.chrw');
  if (mode !== 'play' || !R || chR !== R || !box || R.done || performance.now() - chRAt < (RM.matches ? 250 : 650)) return;
  const r = C.chalPick(i); if (!r.ok) return;
  const el = box.querySelectorAll('.cc')[i], q = chQ(r.card);
  Snd.play('chflip'); box.querySelector('.cr-p').innerHTML = chPips(R);
  const open = () => { chTurn(el, r.card, true); box.querySelector('.cr-i').innerHTML = chInfo(R); };
  if (RM.matches) { open(); if (q === 3) Snd.play('legend'); if (r.done) chRest(box, R); return; }
  cxOpen(el, i, r.card, open, r.done ? () => chRest(box, R) : null);
}
function chTurn(el, c, pk) { el.querySelector('.cv').innerHTML = chFace(c); el.classList.add('up', 'q' + chQ(c)); if (pk) el.classList.add('pk'); }
function chRest(box, R) {                    // 다 골랐다. 나머지: 조금씩 다른 때에 뒤집혀 옅게 보인다. 낮은 등급부터, 전설은 마지막
  if (!box.isConnected) return;
  const els = box.querySelectorAll('.cc'), rm = RM.matches; box.classList.add('done');
  R.cards.map((_, j) => j).filter(j => R.picked.indexOf(j) < 0).sort((a, b) => chQ(R.cards[a]) - chQ(R.cards[b]))
    .forEach((j, n) => setTimeout(() => { if (!box.isConnected) return; chTurn(els[j], R.cards[j], false); if (n % 2 === 0) Snd.play('chflip'); }, rm ? 0 : 130 + n * 115 + hash(j * 4.1) * 80));
  setTimeout(() => { const b = box.querySelector('[data-act=chRwOk]'); if (b) b.disabled = false; }, rm ? 400 : 1250);
}
/* 고른 카드를 뒤집는 연출 (T25d): 떠올라 돌다가, 앞면의 빛이 틈으로 새면 멈칫하고(어라?) 다시 돈다. 더 높은 빛(파랑 → 보라 → 주황)이 들 때마다
   더 오래 멈칫하고 더 느리게 돌다가 터진다 (일반은 그냥 뒤집힌다). hold: 단계 길이, p: 그 가운데 멈칫하는 동안. spd: 전체 빠르기, a: 단계가 끝날 때의 각도 (단계마다 같은 빠르기라 등급이 미리 보이지 않는다). 누르면 건너뛴다. 값은 등급·단계 순서 (ms, 도) */
const CXV = { spd: .6, z: 2.1, up: 210, hold: [0, 470, 680, 1290], p: [0, 250, 360, 540], s: [1.16, 1.38, 1.7, 2.1], m: [0, .15, .55, 1], a: [27, 55, 81, 140], veil: [0, .4, .66, .88], turn: 340, stay: [-130, 260, 720, 1450], back: 320, n: [0, 10, 22, 46], col: ['#dfe5f0', '#5cb8ff', '#c48bff', '#ffa63d'], hot: ['#ffffff', '#dff1ff', '#f1e4ff', '#fff0dc'] };   // hot: 빛 가운데의 밝은 심
// 단계마다 도는 모양 (0~1): 빛이 들면 급히 느려져 거의 멈췄다가, 다시 평소처럼 돈다
const CXT = CXV.hold.map((H, k) => {
  const a = [0]; for (let i = 0; i < 80; i++) { const t = (i + .5) / 80 * H, x = v01((t - CXV.p[k]) / 130); a.push(a[i] + .05 + .95 * Math.exp(-t / 28) + .95 * x * x * (3 - 2 * x)); }
  return a.map(x => x / a[80]);
});
const cxEl = document.createElement('div'); cxEl.id = 'cx'; cxEl.className = 'chrw'; cxEl.hidden = true; elO.parentNode.appendChild(cxEl);
let cxs = [], cxC = null, cxAt = 0;            // 뒤집히는 중인 카드들, 빛 캔버스, 지난 프레임 때
function cxOpen(el, i, card, open, then) {
  const a = cxEl.parentNode.getBoundingClientRect(), r = el.getBoundingClientRect(), g = el.parentNode.getBoundingClientRect(), q = chQ(card), w = el.offsetWidth, h = el.offsetHeight;
  if (cxEl.hidden) {
    cxEl.innerHTML = '<i class="v-bg"></i><canvas></canvas>'; cxEl.hidden = false; cxAt = performance.now();
    const cv = cxEl.lastChild, d = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(a.width * d); cv.height = Math.round(a.height * d);
    cxC = { c: cv.getContext('2d'), d, W: a.width, H: a.height };
  }
  const o = document.createElement('div'); o.className = 'cxo';
  o.innerHTML = `<div class="cc" style="width:${w}px;height:${h}px;left:${-w / 2}px;top:${-h / 2}px;zoom:${CXV.z}"><span class="ci"><span class="cb">${CH_BACK}<i class="xs"></i></span><span class="cv">${chFace(card)}<i class="xf"></i></span></span></div>`;
  cxEl.appendChild(o); el.classList.add('fly');
  const sd = i % 5 < 2 || (i % 5 === 2 && i < 5) ? -1 : 1, T = [0]; for (let k = 1; k <= q; k++) T.push(CXV.up + CXV.hold.slice(1, k).reduce((x, y) => x + y, 0));
  cxs.push({ el, i, q, o, open, then, sd, T, B: CXV.up + CXV.hold.slice(1, q + 1).reduce((x, y) => x + y, 0), t: 0, k: 0, ev: 0, sp: [], h, w, r: parseFloat(el.style.getPropertyValue('--r')) || 0,
    x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, gx: a.width / 2, gy: g.top - a.top + g.height / 2,
    cc: o.firstChild, ci: o.querySelector('.ci'), xs: o.querySelector('.xs'), xf: o.querySelector('.xf') });
  o.querySelector('.xs').classList.toggle('l', sd > 0); cxSync();
}
// 누르면: 걸려 있으면 바로 터지고, 터진 뒤면 제자리로 돌아간다. true 면 이 누름은 다른 일을 하지 않는다
function cxSkip() {
  let eat = false;
  for (const f of cxs) {
    const b = f.t - f.B; if (!f.q) continue;
    if (b < 0) { if (f.t > 260) { f.t = f.B; f.s0 = f.now; } eat = true; } else if (b < 200) eat = true; else f.t = Math.max(f.t, f.B + CXV.turn + CXV.stay[f.q]);
  }
  return eat;
}
function cxEnd() { cxs = []; cxEl.hidden = true; cxEl.innerHTML = ''; cxC = null; }
function cxSync() {
  if (!cxs.length) return;
  const now = performance.now(), dt = Math.min(50, now - cxAt); cxAt = now;
  if (mode !== 'play' || !chR || C.S.over || !cxs[0].el.isConnected) { cxEnd(); return; }
  const { c, d, W, H } = cxC; c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H); let veil = 0;
  for (const f of cxs) { f.t += dt * CXV.spd; veil = Math.max(veil, cxDraw(f, c, dt * CXV.spd / 1000)); }
  cxEl.firstChild.style.opacity = veil.toFixed(3);
  for (const f of cxs.filter(f => f.end)) { f.el.classList.remove('fly'); f.o.remove(); cxs.splice(cxs.indexOf(f), 1); if (f.then) f.then(); }
  if (!cxs.length) cxEnd();
}
function cxDraw(f, c, dt) {
  const V = CXV, q = f.q, t = f.t, b = t - f.B, tt = t / 1000;
  let k = 0; while (k < q && t >= f.T[k + 1]) k++;
  const u = k ? v01((t - f.T[k]) / V.hold[k]) : 0, e = k ? vOut(v01((t - f.T[k]) / 260)) : 0, L = (A, x = e) => k ? A[k - 1] + (A[k] - A[k - 1]) * x : A[0];
  const tk = t - f.T[k], g0 = k ? v01((tk - V.p[k]) / (V.hold[k] - V.p[k])) : 0, g = g0 * g0 * (3 - 2 * g0), fl0 = k && b < 0 ? Math.exp(-tk / 120) : 0;      // g: 다시 도는 동안 커지며 가운데로, fl0: 빛이 드는 순간의 번쩍임
  if (k > f.k) { f.k = k; if (b < 0) Snd.play('cx' + k); }
  const up = v01(t / V.up), lift = up * up * (3 - 2 * up), suck = k ? v01((tk - V.hold[k] + 140) / 140) * (1 - v01(b / 120)) : 0;      // suck: 단계가 끝날 때 빛이 움츠러든다 (다음 빛이 들거나 터진다)
  const bt = b >= V.turn + V.stay[q] ? v01((b - V.turn - V.stay[q]) / V.back) : 0, back = bt * bt * (3 - 2 * bt);
  if (b >= 0 && !f.ev) {                       // 터진다
    f.ev = 1; f.cc.style.removeProperty('--qc'); f.open(); f.cc.classList.add('up', 'pk', 'q' + q); if (q) Snd.play(['', 'ticket', 'aug', 'legend'][q]);
    const r = f.el.getBoundingClientRect(), a = cxEl.getBoundingClientRect(); f.x1 = r.left - a.left + r.width / 2; f.y1 = r.top - a.top + r.height / 2;
    if (q > 1) for (const o of f.el.parentNode.children) {                  // 둘레의 카드가 밀렸다 돌아온다
      if (o === f.el) continue;
      const z = o.getBoundingClientRect(), dx = z.left + z.width / 2 - a.left - f.px, dy = z.top + z.height / 2 - a.top - f.py, m = Math.hypot(dx, dy) || 1, p = (q === 3 ? 9 : 5) * Math.min(1, 90 / m);
      o.animate([{ translate: '0 0' }, { translate: `${(dx / m * p).toFixed(1)}px ${(dy / m * p).toFixed(1)}px`, offset: .25, easing: 'ease-out' }, { translate: '0 0' }], { duration: 860, delay: m * .6, easing: 'ease-out' });
    }
  }
  const ci = u * 80, c0 = Math.min(79, Math.floor(ci)), C = CXT[k];
  let th = k ? V.a[k - 1] + (V.a[k] - V.a[k - 1]) * (C[c0] + (C[c0 + 1] - C[c0]) * (ci - c0)) : V.a[0] * up * (1 + .545 * (1 - up));
  const tn = v01(b / V.turn); if (b >= 0) { const a0 = f.s0 ? f.s0[3] : V.a[q]; th = a0 + (180 - a0) * (q ? vBack(tn, 1.1) : .15 * tn * (1 - tn) * (1 - tn) + tn * tn * (3 - 2 * tn)); }
  const sh = b < 0 && k ? [0, .3, .7, 1.5][k] * u * u : 0, m = L(V.m, g), sc0 = (1 + (L(V.s, g) - 1) * lift) * (1 + (b < 0 && k ? .035 * k * Math.sin(Math.PI * v01(tk / 190)) : 0)) * (1 - .05 * suck) * (1 + (b >= 0 ? (.05 + .04 * q) * Math.sin(Math.PI * v01(b / 320)) : 0));
  let X = f.x + (f.gx - f.x) * m + Math.sin(t * .11) * sh, Y = f.y + (f.gy - f.y) * m - 7 * lift * (1 - m) + Math.cos(t * .093) * sh, sc = sc0;
  let vl = L(V.veil); if (f.s0) { const w = 1 - vOut(v01(b / 240)), s = f.s0; X += (s[0] - X) * w; Y += (s[1] - Y) * w; sc += (s[2] - sc) * w; vl += (s[4] - vl) * w; }   // 건너뛰었으면 있던 자리에서 이어진다
  if (back > 0) { X += (f.x1 - X) * back; Y += (f.y1 - Y) * back; sc += (1 - sc) * back; }
  f.px = X; f.py = Y; f.now = [X, Y, sc, th, vl];
  f.o.style.transform = `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) rotate(${(f.r * (1 - lift)).toFixed(2)}deg) scale(${(sc / V.z).toFixed(4)})`;
  f.ci.style.transform = `rotateY(${(th * f.sd).toFixed(2)}deg)`;
  const col = V.col[q && b >= 0 ? q : k], I = k ? ((k - 1 + e) / 3 * (.75 + .25 * u) * (1 - .65 * suck) + .18 + .3 * fl0) * (1 - v01(b / 240)) : 0;      // 터진 뒤에는 서서히 옅어진다
  if (b < 0) f.cc.style.setProperty('--qc', col);
  f.xs.style.setProperty('--x', col); f.xs.style.opacity = v01(th / 60).toFixed(2);
  f.xf.style.opacity = b >= 0 ? (q ? Math.pow(1 - v01((b - 60) / (260 + 110 * q)), 1.6) : 0).toFixed(3) : 1;
  c.globalCompositeOperation = 'lighter';
  if (I > 0) {                                 // 옆면을 지나면 앞면이 이쪽을 보므로 반대쪽으로도 퍼진다
    const ex = f.w / 2 * sc * Math.abs(Math.cos(th * Math.PI / 180)) * .8, o = v01((th - 88) / 45);
    cxLeak(c, -f.sd, col, X, Y, f.h / 2 * sc, I, tt, ex); if (o > 0) cxLeak(c, f.sd, col, X, Y, f.h / 2 * sc, I * o, tt + 9, ex);
  }
  if (fl0 > .02) { c.globalCompositeOperation = 'source-over'; fxGlow(c, col, X, Y, 90 + 35 * k, .8 * fl0); }
  if (q && b >= 0) {
    const al = 1 - back, fl = 1 - v01(b / (300 + 90 * q)), pw = [0, .6, .8, 1][q];
    fxGlow(c, col, X, Y, (80 + 60 * q) * (.85 + .4 * vOut(v01(b / 420))), pw * (fl * fl * .95 + .22 * al));
    if (q > 1) fxRays(c, col, X, Y, q, vOut(v01(b / 420)) * al, tt);
    if (f.ev < 2 && b > 90) { f.ev = 2; fxBurst(f.sp, X, Y, V.n[q]); }
    c.globalCompositeOperation = 'source-over'; fxSparks(c, col, f.sp, dt, al);
  }
  c.globalCompositeOperation = 'source-over';
  if (bt >= 1) f.end = 1;
  return vl * (1 - back);
}
// 틈으로 새는 빛: 앞면이 보는 쪽으로 굵기와 길이가 다른 빛줄기가 퍼지고, 카드 둘레로 옅게 번진다
function cxLeak(c, d, col, X, Y, hh, I, t, ex) {      // d: 퍼지는 쪽, ex: 가운데에서 카드 가장자리까지
  const R = 60 + 190 * I; X += d * ex;
  c.save(); c.translate(X + d * R * .12, Y); c.scale(.62, 1); fxGlow(c, col, 0, 0, hh + R * .55, .3 + .6 * I); c.restore();
  c.globalCompositeOperation = 'source-over';   // 더해서 겹치면 주황이 노랗게 떠 황금 색과 헷갈린다
  for (let z = 0; z < 3; z++) {                 // 줄기는 모두 빛이 다 옅어지는 데까지 뻗어 끝이 잘려 보이지 않는다. 길이는 겹마다 다르다
    const L = R * [1.2, .85, .58][z] + hh * .4, n = [4, 5, 6][z], gr = c.createRadialGradient(X, Y, 6, X, Y, L); gr.addColorStop(0, rgba(col, .4 * I + .08)); gr.addColorStop(.3, rgba(col, .2 * I + .04)); gr.addColorStop(.65, rgba(col, .07 * I)); gr.addColorStop(1, rgba(col, 0));
    const ht = c.createRadialGradient(X, Y, 6, X, Y, L * .46), w0 = CXV.hot[CXV.col.indexOf(col)]; ht.addColorStop(0, rgba(w0, .95 * I)); ht.addColorStop(.35, rgba(w0, .5 * I)); ht.addColorStop(1, rgba(w0, 0));
    for (const g of [1.9, 1.25, .5]) { c.fillStyle = g < 1 ? ht : gr; c.beginPath();      // 넓고 옅게, 좁고 진하게 겹쳐 가장자리를 부드럽게
    for (let i = 0; i < n; i++) {
      const u = (i + .15 + hash(i * 3.1 + z * 7 + d * 13) * .7) / n * 2 - 1, p = u * .75 + (hash(i * 9.7 + z + d * 5) - .5) * .25 + Math.sin(t * 2.1 + i * 2.3 + z) * .045, w = (.025 + .1 * hash(i * 5.9 + z * 3 + d * 17)) * (1 + .3 * Math.sin(t * 5 + i * 1.7)) * g, y = Y + u * hh * .9, l = L + hh;
      c.moveTo(X, y - 1.5 * g); c.lineTo(X + d * Math.cos(p - w) * l, y + Math.sin(p - w) * l); c.lineTo(X + d * Math.cos(p + w) * l, y + Math.sin(p + w) * l); c.lineTo(X, y + 1.5 * g); c.closePath();
    }
    c.fill(); }
  }
}
function chRwClose() {
  const S = C.S, R = S && S.chRw; if (mode !== 'play' || !R || !R.done || R.shut) return;
  R.shut = 1; chR = null; Snd.play('pick'); renderAll(); prepSync();
}
// 웨이브를 건너뛰는 선 (전장, 막은 글자 아래): 빛이 포물선을 그리며 날아가고 지나온 길이 옅게 남는다. 닿은 웨이브 숫자가 살짝 커졌다 돌아온다
function drawLeap(x, y, e, al, rm) {
  const n = pOut.ch, W = 192, x0 = x - W / 2, by = y + 34, ink = theme.v.ink, red = theme.v.danger;
  const p = rm ? 1 : Math.max(0, Math.min(1, e / LEAP.d)), q = p * p * (3 - 2 * p), in0 = rm ? 1 : Math.max(0, Math.min(1, (e + 260) / 260));
  if (in0 <= 0) return;
  const at = (u) => [x0 + W * u, by - 4 * u * (1 - u) * 34 - 3], A = al * in0, age = Math.max(0, e - LEAP.d), N = 26;
  ctx.save(); ctx.lineCap = 'round';
  ctx.setLineDash([2, 5]); ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(ink, 0.4 * A); ctx.beginPath(); ctx.moveTo(x0, by); ctx.lineTo(x0 + W, by); ctx.stroke(); ctx.setLineDash([]);
  const s = rm ? 1 : Math.min(1, age / 500);
  for (let i = 0; i < N && q > 0; i++) {         // 지나온 길: 머리 쪽이 진하고 굵다. 닿은 뒤에는 고르게 가라앉는다
    const a = at(q * i / N), b = at(q * (i + 1) / N), k = (i + 1) / N, f = k * k * (1 - s) + 0.55 * s;
    ctx.strokeStyle = rgba(red, A * (0.12 + 0.8 * f)); ctx.lineWidth = 1.2 + 2.2 * (k * (1 - s) + 0.35 * s); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (let i = 0; i <= n; i++) {
    const u = i / n, px = x0 + W * u, hit = q >= u - 0.001, end = i === n, c = end && hit ? red : ink, t = end && hit && !rm ? Math.max(0, 1 - age / 420) : 0;
    ctx.fillStyle = rgba(c, A * (hit ? 0.95 : 0.4)); ctx.beginPath(); ctx.arc(px, by, i === 0 || end ? 4 : hit ? 3 : 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${((end ? 21 : 15) + 7 * t * t).toFixed(1)}px "Do Hyeon", sans-serif`; ctx.lineWidth = 4; ctx.strokeStyle = rgba(TC.bg, 0.8 * A); ctx.strokeText(pOut.n + i, px, by + 22);
    ctx.fillStyle = rgba(c, A * (end || i === 0 ? (hit ? 1 : 0.45) : 0.5)); ctx.fillText(pOut.n + i, px, by + 22);
  }
  if (!rm && p > 0) {
    const h = at(q), g = p < 1 ? 1 : Math.max(0, 1 - age / 650), r = p < 1 ? 13 : 13 + 26 * (1 - g * g);
    if (g > 0) { const gr = ctx.createRadialGradient(h[0], h[1], 0, h[0], h[1], r); gr.addColorStop(0, rgba(red, 0.55 * g * A)); gr.addColorStop(1, rgba(red, 0)); ctx.fillStyle = gr; ctx.fillRect(h[0] - r, h[1] - r, r * 2, r * 2); }
    if (p < 1) { ctx.fillStyle = rgba(red, A); ctx.beginPath(); ctx.arc(h[0], h[1], 3.6, 0, Math.PI * 2); ctx.fill(); }
    else if (g > 0) for (let k = 0; k < 8; k++) {
      const a = -Math.PI * hash(k * 3.1 + pOut.n), d = (10 + 20 * hash(k * 7.7)) * (1 - g * g), z = 1 + 1.4 * hash(k * 5.9);
      ctx.fillStyle = rgba(red, 0.8 * g * A); ctx.beginPath(); ctx.arc(h[0] + Math.cos(a) * d, h[1] + Math.sin(a) * d * 0.8 + 10 * (1 - g) * (1 - g), z, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/* ---------- 연결 판 ---------- */
// 캔버스 하나에 그린다. 손가락이 닿아 있는 동안 DOM 을 다시 만들지 않도록 한 번 만든 캔버스를 계속 쓴다.
// 블록을 이웃 칸 쪽으로 밀면 두 블록이 자리를 바꾼다 (끌기 한 번에 한 번).
const M3TOP = 6;                                  // 열 위쪽의 무기 색 띠
let m3cv = null, m3g = null, m3b = null, m3t = null, m3cw = 1, m3ch = 1, m3lk = 0;   // m3lk: 고집 불통으로 판이 잠긴 때
const m3vis = new Map(), m3ic = {}, m3fx = [];   // m3fx: 판 위 연출 (교란으로 흩어지는 블록, 석화 돌가루, 황금 반짝임)
function m3Reset() { m3vis.clear(); m3b = null; m3t = null; m3fx.length = 0; blkReset(); }
function m3Mount() {
  if (m3cv && elB.contains(m3cv)) return;
  elB.classList.remove('melting'); elB.classList.add('m3on');
  elB.innerHTML = '<canvas id="m3cv" aria-label="블록판"></canvas>';
  m3cv = elB.querySelector('#m3cv'); m3g = m3cv.getContext('2d');
  m3cv.addEventListener('pointerdown', m3Down);
  m3cv.addEventListener('pointermove', m3Move);
  m3cv.addEventListener('pointerup', m3Up);
  m3cv.addEventListener('pointercancel', () => { m3t = null; });
}
function m3Can() { const S = C.S; return mode === 'play' && m3Shown() && !outBoard() && !S.over && !S.pendingAug && !S.pendingPact && wmodal < 0 && !bmodal && !partSwap && skK < 0 && evoK < 0 && swK < 0; }
function m3Cell(ev) {
  const b = C.S.m3, r = m3cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top - M3TOP;
  const c = Math.floor(x / m3cw), rr = Math.floor(y / m3ch);
  return { x: ev.clientX, y: ev.clientY, i: c >= 0 && c < b.C && rr >= 0 && rr < b.R ? rr * b.C + c : -1 };
}
function m3Down(ev) {
  if (!m3Can() || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  const p = m3Cell(ev); if (p.i < 0) return;
  m3t = { id: ev.pointerId, x0: p.x, y0: p.y, i: p.i, done: false, ax: 0 };
  if (m3dm && !m3dm.kill) m3dm.kill = performance.now();
  try { m3cv.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
}
function m3Move(ev) {
  if (!m3t || ev.pointerId !== m3t.id || !m3Can()) return;
  const b = C.S.m3, N = b.C, dx = ev.clientX - m3t.x0, dy = ev.clientY - m3t.y0, i = m3t.i, c = i % N;
  if (m3t.done) return;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.min(m3cw, m3ch) * 0.3) return;
  let j;
  if (Math.abs(dx) > Math.abs(dy)) j = dx > 0 ? (c < N - 1 ? i + 1 : -1) : (c > 0 ? i - 1 : -1);
  else j = dy > 0 ? i + N : i - N;
  m3t.done = true;
  if (j >= 0 && j < b.R * N) m3Try(i, j);
}
function m3Up(ev) {
  if (!m3t || ev.pointerId !== m3t.id) return;
  m3t = null;
}
function m3Try(i, j) {
  const b = C.S.m3, x = b.g[i], y = b.g[j];
  const r = C.m3Swap(i, j);
  if (r.ok) { m3sw = performance.now(); Snd.play('tap'); for (const o of [x, y]) { const v = m3vis.get(o.id); if (v) v.vy = 6; } return true; }
  if (r.gate) { Snd.play('stonetap'); const now = performance.now(); for (const o of [x, y]) { const v = o && m3vis.get(o.id); if (v) v.sh = now; } }   // 고집 불통: 판이 잠김
  if (r.smash) { m3ep.t = 0; if (RM.matches) Snd.play('smash'); else setTimeout(() => Snd.play('smash'), SMASH_HIT); return false; }   // 망치로 돌을 깸: 내리치는 때에 소리 (연출은 m3Ev 의 smash)
  if (r.stone) { Snd.play('stonetap'); const now = performance.now(); for (const o of [x, y]) { const v = o && o.st && m3vis.get(o.id); if (v) v.sh = now; } }   // 굳은 칸: 움찔하고 안 움직인다
  return false;
}
function m3RR(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function m3Icon(t) {                              // 무기 아이콘 그림 (처음 한 번 만든다)
  if (!(t in m3ic)) { m3ic[t] = null; loadSvgImg(icon(t, 64)).then(im => { m3ic[t] = im; }); }
  return m3ic[t];
}
// 결정 블록 (결정 배양기, T32c): 칸이 면 깎은 결정 조각 7개로 얼어붙는다. 조각마다 꼭대기에서 모서리로 삼각 면을 나눠 명암 세 단계(빛 보는 면 / 그대로 / 그늘)만 칠하고
// 선은 조각 경계를 한 번에 긋는다(겹침 없음). 가운데는 얼음이 얇아 무기 그림이 또렷하다. 다 덮으면 서리 테와 꼭짓점 반짝임.
// 결정이 온 쪽 조각부터 하나씩 탁 채워지고, 사라질 때는 먼 조각부터 빠진다. d: 온 쪽 [x, y], u: 덮은 정도(0~1), f: 투명도, e: 사라져 가는 정도(0~1), ic: 무기 그림을 위에 다시 그림
const CY_U = 0.42;   // 결정이 번지기 직전 이웃 블록에서 미리 덮은 정도 (m3Cryst 의 u)
const CY_N = 6, cyCache = new Map();
let cyCv = null;
function cyClip(P, a, b, c) {                    // 볼록 다각형을 a·x + b·y <= c 쪽만 남긴다
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], fp = a * p[0] + b * p[1] - c, fq = a * q[0] + b * q[1] - c;
    if (fp <= 0) out.push(p);
    if (fp * fq < 0) { const t = fp / (fp - fq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
function cyCen(P) { let a = 0, x = 0, y = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; } return a ? [x / (3 * a), y / (3 * a)] : P[0]; }
function cyVor(S, h) {
  return S.map((s, k) => {
    let P = [[-h, -h], [h, -h], [h, h], [-h, h]];
    S.forEach((t, m) => { if (m !== k) P = cyClip(P, t[0] - s[0], t[1] - s[1], (t[0] * t[0] + t[1] * t[1] - s[0] * s[0] - s[1] * s[1]) / 2); });
    return P;
  });
}
function cyCells(id, h) {                         // 고른 크기의 조각: 무작위 점을 세 번 고르게 편다(자잘한 조각이 안 생김). 블록마다 한 번만 만든다
  const key = id + '|' + h.toFixed(1); let c = cyCache.get(key);
  if (c) return c;
  let S = [];
  for (let k = 0; k < CY_N; k++) S.push([(hash(id * 3.1 + k * 1.7) - 0.5) * 1.7 * h, (hash(id * 5.3 + k * 2.9) - 0.5) * 1.7 * h]);
  for (let it = 0; it < 3; it++) S = cyVor(S, h).map(cyCen);
  c = cyVor(S, h).map((P, k) => { const m = cyCen(P); return { P, m, a: [m[0] + (hash(id * 9 + k) - 0.5) * h * 0.18, m[1] + (hash(id * 11 + k) - 0.5) * h * 0.18], k }; });
  if (cyCache.size > 300) cyCache.clear();
  cyCache.set(key, c); return c;
}
function m3Cryst(g, x, y, R, id, s, d, u, f, e, now, ic) {
  if (u <= 0 || f <= 0) return;
  const h = R * 1.05, col = C.WEAPONS[s].color, light = theme.scheme === 'light', sc = Math.max(0.8, R / 56);
  const ln = light ? VX.mix(col, -0.3) : VX.mix(col, 0.15), dk = light ? VX.mix(col, -0.35) : VX.mix(col, -0.2);
  const Z = Math.min(2.5, window.devicePixelRatio || 1), W = Math.ceil(h * 2 + 2);
  if (!cyCv) cyCv = document.createElement('canvas');
  if (cyCv.width < W * Z || cyCv.height < W * Z) { cyCv.width = cyCv.height = Math.ceil(W * Z); }
  const o = cyCv.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, cyCv.width, cyCv.height);
  o.setTransform(Z, 0, 0, Z, W * Z / 2, W * Z / 2); o.save(); m3RR(o, -h, -h, h * 2, h * 2, 7); o.clip();
  const cs = cyCells(id, h).map(c => ({ c, o: (h - (c.m[0] * d[0] + c.m[1] * d[1])) / (2 * h) + 0.06 * hash(id + c.k) })).sort((p, q) => p.o - q.o);
  const n = cs.length, on = [];
  cs.forEach((q, k) => {                          // 조각마다 덮인 정도: 온 쪽부터 차례로 탁, 사라질 때는 먼 조각부터
    const a = Math.min(1, Math.max(0, (u * n - k) * 2.5), Math.max(0, ((1 - e) * n - k) * 1.5));
    if (a > 0.01) on.push([q.c, a]);
  });
  o.lineJoin = 'round';
  for (const [c, a] of on) {
    const P = c.P, [ax, ay] = c.a;
    o.globalAlpha = a; o.beginPath(); P.forEach((p, i) => i ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1])); o.closePath();
    o.fillStyle = rgba(col, light ? 0.34 : 0.38); o.fill();
    for (let i = 0; i < P.length; i++) {          // 꼭대기에서 모서리로 삼각 면: 빛(왼쪽 위)을 보는 면은 밝게, 반대는 짙게, 옆은 그대로
      const p = P[i], q = P[(i + 1) % P.length], mx = (p[0] + q[0]) / 2 - ax, my = (p[1] + q[1]) / 2 - ay, dt = (-0.6 * mx - 0.8 * my) / (Math.hypot(mx, my) || 1);
      if (Math.abs(dt) < 0.3) continue;
      o.beginPath(); o.moveTo(ax, ay); o.lineTo(p[0], p[1]); o.lineTo(q[0], q[1]); o.closePath();
      o.fillStyle = dt > 0 ? rgba('#ffffff', light ? 0.5 : 0.2) : rgba(dk, light ? 0.2 : 0.32); o.fill();
    }
  }
  o.globalAlpha = 1; o.beginPath();               // 경계는 한 번에 그어 겹치지 않는다 (조각 투명도가 다를 때는 조각 것만 따로)
  for (const [c, a] of on) if (a >= 1) { c.P.forEach((p, i) => i ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1])); o.closePath(); }
  o.lineWidth = 1.3 * sc; o.strokeStyle = rgba(ln, 0.9); o.stroke();
  for (const [c, a] of on) if (a < 1) { o.beginPath(); c.P.forEach((p, i) => i ? o.lineTo(p[0], p[1]) : o.moveTo(p[0], p[1])); o.closePath(); o.strokeStyle = rgba(ln, 0.9 * a); o.stroke(); }
  const fz = Math.max(0, Math.min(1, (u - 0.85) / 0.15)) * (1 - e);
  if (fz > 0) { m3RR(o, -h + 2.2 * sc, -h + 2.2 * sc, h * 2 - 4.4 * sc, h * 2 - 4.4 * sc, 5); o.lineWidth = 1.2 * sc; o.strokeStyle = rgba('#ffffff', (light ? 0.75 : 0.4) * fz); o.stroke(); }   // 서리 테
  o.globalCompositeOperation = 'destination-out';   // 가운데는 얼음이 얇다
  const rg = o.createRadialGradient(0, 0, h * 0.18, 0, 0, h * 0.92);
  rg.addColorStop(0, 'rgba(0,0,0,0.6)'); rg.addColorStop(0.55, 'rgba(0,0,0,0.3)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  o.fillStyle = rg; o.fillRect(-h, -h, h * 2, h * 2); o.globalCompositeOperation = 'source-over'; o.restore();
  const ga = g.globalAlpha; g.globalAlpha = ga * f;
  g.drawImage(cyCv, 0, 0, W * Z, W * Z, x - W / 2, y - W / 2, W, W);
  if (ic) { const im = m3Icon(s); if (im) g.drawImage(im, x - h * 0.72, y - h * 0.72, h * 1.44, h * 1.44); }
  if (fz > 0) {                                   // 반짝임: 왼쪽 위에 가장 가까운 안쪽 꼭짓점에서 천천히 숨 쉰다
    let best = null;
    for (const [c] of on) for (const p of c.P) if (Math.abs(p[0]) < h * 0.9 && Math.abs(p[1]) < h * 0.9 && (!best || p[0] + p[1] < best[0] + best[1])) best = p;
    if (best) {
      const gx = x + best[0], gy = y + best[1], gl = RM.matches ? 1 : 0.55 + 0.45 * Math.sin(now / 700 + id * 1.3), r = 4.2 * sc * (0.8 + 0.2 * gl), q = 0.9 * sc;
      g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? q : r; g[i ? 'lineTo' : 'moveTo'](gx + Math.cos(a) * rr, gy + Math.sin(a) * rr); } g.closePath();
      g.fillStyle = `rgba(255,255,255,${0.95 * gl * fz})`; g.fill();
    }
  }
  g.globalAlpha = ga;
}
function m3Block(g, x, y, R, s) {              // 무기 블록 (무기 색 테두리 + 아이콘)
  const h = R * 1.05, col = C.WEAPONS[s].color;
  m3RR(g, x - h, y - h, h * 2, h * 2, 7);
  g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(col, 0.14); g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke();
  const im = m3Icon(s); if (im) g.drawImage(im, x - h * 0.72, y - h * 0.72, h * 1.44, h * 1.44);
}
// 판에 쓰는 작은 그림 (24 단위 SVG 경로): 돌(석화체, 능력 칩과 같은 그림), 섞기(교란체), 보석(황금 블록)
const G_ROCK = new Path2D('M5 18.5 3.5 12 7 6.5l6-2 5.5 3 2 6.5-3 4.5z'), G_ROCKC = new Path2D('M9 7.5 11 12l-3 3M11 12l4.5 1');
const G_MIX = new Path2D('M3 7h4c3 0 5 10 9 10h4M3 17h4c1.4 0 2.5-1.3 3.4-3M13.6 10c.9-1.7 2-3 3.4-3h3M18 4l3 3-3 3M18 14l3 3-3 3');
const G_RUST = new Path2D('M12 3.5c3.5 4.5 6 7.4 6 10.5a6 6 0 0 1-12 0c0-3.1 2.5-6 6-10.5z');   // 부식 (예고 배지: 물방울)
const G_GHOST = new Path2D('M4.5 21V10.5a7.5 7.5 0 0 1 15 0V21l-2.5-2-2.5 2-2.5-2-2.5 2-2.5-2z'), G_GHOSTE = new Path2D('M9.2 8.6a1.3 1.7 0 1 0 0 3.4 1.3 1.7 0 1 0 0-3.4zM14.8 8.6a1.3 1.7 0 1 0 0 3.4 1.3 1.7 0 1 0 0-3.4z');   // 망령 (예고 배지)
const G_GEM = new Path2D('M7.5 5h9l4 5L12 20 3.5 10z'), G_GEMF = new Path2D('M3.5 10h17M9.5 5 8 10l4 10 4-10-1.5-5');
// 망치 (석화체의 돌을 깨는 블록, T34): 24 단위, 머리가 위, 쥐는 곳 HAM_PV. 머리는 돌 색으로 옅게 칠하고 양 끝의 치는 면, 자루에 감은 줄 하나
const G_HAMD = new Path2D('M5.7 2.5h12.6a1.2 1.2 0 0 1 1.2 1.2v4.6a1.2 1.2 0 0 1-1.2 1.2H5.7a1.2 1.2 0 0 1-1.2-1.2V3.7a1.2 1.2 0 0 1 1.2-1.2z');
const G_HAMF = new Path2D('M7.7 2.5v7M16.3 2.5v7'), G_HAMS = new Path2D('M10.6 9.5h2.8v11a1.4 1.4 0 0 1-2.8 0z'), G_HAMG = new Path2D('M10.6 16.4h2.8');
const HAM_PV = 20.2, HAM_HD = 6.1;               // 쥐는 곳, 머리 가운데의 y
const SMASH_HIT = 170;                           // 망치를 돌 쪽으로 밀고 내리쳐 돌이 깨지는 때 (ms)
const m3hm = new Map();                          // 망치 블록 id -> 표식이 나타나는 때 (돌에서 날아와 박힌 뒤)
function m3HamDraw(g, x, y, s, rot, pv) {       // 크기 s, rot 만큼 돌린 망치. (x, y) 는 pv 면 쥐는 곳, 아니면 가운데
  const light = theme.scheme === 'light', k = s / 24;
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.translate(-12, pv ? -HAM_PV : -12);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = Math.max(1.2, s * 0.07) / k; g.strokeStyle = light ? VX.mix(TC.stone, -0.45) : VX.mix(TC.stone, 0.2);
  g.fillStyle = theme.v.panel; g.fill(G_HAMS); g.fillStyle = rgba(TC.stone, light ? 0.28 : 0.25); g.fill(G_HAMS); g.stroke(G_HAMS);
  g.fillStyle = theme.v.panel; g.fill(G_HAMD); g.fillStyle = rgba(TC.stone, light ? 0.55 : 0.45); g.fill(G_HAMD); g.stroke(G_HAMD);
  g.lineWidth *= 0.75; g.stroke(G_HAMF); g.stroke(G_HAMG);
  g.restore();
}
function hamPose(dx, dy) {                       // (dx, dy) 쪽을 내리치는 순간의 각과 휘두르는 방향(1: 시계 방향). 머리가 위쪽에 오게 쥔다
  const th = Math.atan2(dy, dx), a = th - Math.PI / 2, b = th + Math.PI / 2;
  return Math.sin(a) <= Math.sin(b) + 1e-9 ? [th, 1] : [th + Math.PI, -1];
}
function hamGrip(x, y, s, rot) { const d = (HAM_PV - 12) / 24 * s; return [x - Math.sin(rot) * d, y + Math.cos(rot) * d]; }   // 가운데가 (x, y) 일 때 쥐는 곳
const hamRest = (v) => v && v.ax != null ? (([r, sg]) => r - sg * 0.45)(hamPose(v.ax, v.ay)) : -0.75;   // 표식 속 망치가 쉬는 각 (깰 돌 쪽으로 조금 들고 있다)
// 망치 블록: 무기 블록 오른쪽 위 귀에 망치 표식 (무기 그림은 가리지 않는다). 깰 돌이 있으면 가장 가까운 돌 쪽으로 가끔 톡톡 두드린다.
// a: 나타난 정도(0~1, 표식 원이 살짝 부풀었다 자리 잡음), v: 블록의 보이는 상태(ax, ay: 가까운 돌 쪽, 부드럽게 따라감), up: 집어 든 정도
function m3Hammer(g, x, y, R, id, a, v, up, now) {
  const h = R * 1.05, r = h * 0.47, s = r * 1.6, t = a - 1, sc = a >= 1 ? 1 : Math.max(0, 1 + 2.6 * t * t * t + 1.6 * t * t);
  let rot = hamRest(v), nx = 0, ny = 0;
  if (v.ax != null && !RM.matches) {
    const [r0, sg] = hamPose(v.ax, v.ay), per = 2900 + 600 * hash(id * 2.3), q = ((now + hash(id * 5.1) * per) % per) / per;
    if (q < 0.3) {                               // 톡, 톡: 들었다가 빠르게 내리치고 천천히 다시 든다
      const p = (q / 0.15) % 1, L = p < 0.5 ? 0.45 + 0.5 * Math.sin(Math.PI / 2 * p / 0.5) : p < 0.7 ? 0.95 * (1 - (p - 0.5) / 0.2) : 0.45 * Math.sin(Math.PI / 2 * (p - 0.7) / 0.3);
      rot = r0 - sg * L;
      if (p > 0.62 && p < 0.82) { const k = (1 - Math.abs(p - 0.7) / 0.12) * 1.3 / (Math.hypot(v.ax, v.ay) || 1); nx = v.ax * k; ny = v.ay * k; }   // 칠 때 표식이 돌 쪽으로 조금
    }
  }
  g.save(); g.translate(x + h * 0.55 + nx, y - h * 0.55 + ny); g.scale(1 + 0.14 * up, 1 + 0.14 * up);
  if (sc > 0) { g.save(); g.scale(sc, sc); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(TC.stone, 0.12); g.fill(); g.lineWidth = 1.5; g.strokeStyle = rgba(TC.stone, 0.95); g.stroke(); g.restore(); }
  m3HamDraw(g, 0, 0, s, rot); g.restore();
}
// 망치 블록을 집으면 깰 수 있는 돌이 살짝 빛난다(바로 옆 돌은 더). 둘레에 옅은 빛, 테두리와 금이 강조색으로 숨 쉰다
function m3StoneGlow(g, x, y, R, id, f, now) {
  const h = R * 1.05, col = theme.v.accent, p = f * (RM.matches ? 1 : 0.8 + 0.2 * Math.sin(now / 170 + id));
  g.save(); g.beginPath(); g.rect(x - h * 1.8, y - h * 1.8, h * 3.6, h * 3.6);
  if (g.roundRect) g.roundRect(x - h, y - h, h * 2, h * 2, 6); else g.rect(x - h, y - h, h * 2, h * 2);
  g.clip('evenodd');
  const gr = g.createRadialGradient(x, y, h * 0.85, x, y, h * 1.65); gr.addColorStop(0, rgba(col, 0.38 * p)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(x - h * 1.8, y - h * 1.8, h * 3.6, h * 3.6); g.restore();
  m3RR(g, x - h, y - h, h * 2, h * 2, 6); g.lineWidth = 2; g.strokeStyle = rgba(col, 0.95 * p); g.stroke();
  m3Glyph(g, G_ROCKC, x, y, h * 1.3, rgba(col, p), 1.9);
}
function m3Glyph(g, p, x, y, s, col, lw, fill) {   // 가운데 (x, y), 크기 s 로 그린다
  g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24);
  if (fill) { g.fillStyle = fill; g.fill(p); }
  if (lw) { g.lineWidth = lw * 24 / s; g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = col; g.stroke(p); }
  g.restore();
}
function m3Hatch(g, x, y, w, h, col) {           // 빗금 (쓸 수 없는 칸: 기지 파츠, 닫힌 칸과 같은 135도)
  g.save(); m3RR(g, x, y, w, h, 6); g.clip(); g.beginPath();
  for (let k = -h; k < w; k += 7) { g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); }
  g.lineWidth = 3; g.strokeStyle = col; g.stroke(); g.restore();
}
// 황금 블록 (황금체): 금색 테두리와 옅은 금빛 바탕, 보석 그림. 전설 등급 물건처럼 이따금 빛이 비스듬히 지나간다
function m3Gold(g, x, y, R, id, now) {
  const h = R * 1.05, light = theme.scheme === 'light';
  m3RR(g, x - h, y - h, h * 2, h * 2, 6);
  g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(TC.goldB, light ? 0.2 : 0.22); g.fill(); g.lineWidth = 2; g.strokeStyle = TC.gold; g.stroke();
  m3Glyph(g, G_GEM, x, y, h * 1.35, TC.gold, 2, rgba(TC.goldB, light ? 0.35 : 0.3)); m3Glyph(g, G_GEMF, x, y, h * 1.35, TC.gold, 1.3);
  if (RM.matches) return;
  const per = 2600 + 900 * hash(id * 1.7), u = ((now + hash(id * 3.3) * per) % per) / per;
  if (u < 0.42) {
    const p = u / 0.42, c = -h * 1.6 + p * h * 3.2;
    g.save(); m3RR(g, x - h, y - h, h * 2, h * 2, 6); g.clip();
    const s = g.createLinearGradient(x + c - h * 0.5, y + c - h * 0.5, x + c + h * 0.5, y + c + h * 0.5);
    s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, `rgba(255,255,255,${((light ? 0.7 : 0.35) * Math.sin(Math.PI * p)).toFixed(3)})`); s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s; g.fillRect(x - h, y - h, h * 2, h * 2); g.restore();
  }
}
// 굳은 칸 (석화체): 무기 블록과 같은 틀에 돌 색 테두리, 빗금(쓸 수 없음), 돌 그림
function m3Stone(g, x, y, R, id, a) {
  const h = R * 1.05, col = TC.stone, a0 = g.globalAlpha;
  g.globalAlpha = a0 * a;
  m3RR(g, x - h, y - h, h * 2, h * 2, 6); g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(col, 0.18); g.fill();
  m3Hatch(g, x - h, y - h, h * 2, h * 2, rgba(col, 0.2));
  m3RR(g, x - h, y - h, h * 2, h * 2, 6); g.lineWidth = 2; g.strokeStyle = col; g.stroke();
  m3Glyph(g, G_ROCK, x, y, h * 1.3, col, 2, rgba(col, 0.3)); m3Glyph(g, G_ROCKC, x, y, h * 1.3, col, 1.6);
  g.globalAlpha = a0;
}
// 석판 각인기의 돌 (T18): 모서리가 깎인 돌판에 무기 그림을 파 새겼다. 판 바깥 테두리는 무기 색으로 물들고, 아래 점(SLAB_N 개)은 이음 몇 개로 세는지의 새김.
// 그 무기와 이어지면 새긴 홈에 빛이 흘러 천천히 숨 쉰다. 새 판에서는 빈 돌판에 끌이 지나가며 새겨진다. u: 새겨진 정도(0~1), lit: 이어짐
const m3lit = new Set();                         // 켜진 무기와 이어진 칸 (m3Pipes 가 채운다)
function m3Engr(t, col) {                        // 한 가지 색으로만 그린 무기 그림 (홈의 그늘과 빛)
  const k = t + col;
  if (!(k in m3ic)) { m3ic[k] = null; loadSvgImg(icon(t, 64).split(C.WEAPONS[t].color).join(col)).then(im => { m3ic[k] = im; }); }
  return m3ic[k];
}
function m3SlabDots(g, x, y, h, t) {   // 석판이 이음 몇 개로 세는지 (점 SLAB_N 개, 석판 그림과 같은 자리)
  const col = C.WEAPONS[t].color, light = theme.scheme === 'light';
  for (let n = C.SLAB_N, i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * 1.4; g.fillStyle = `rgba(255,255,255,${light ? 0.8 : 0.22})`; g.beginPath(); g.arc(x + k * h * 0.2 + 0.5, y + h * 0.73 + 0.7, 1.7, 0, 6.3); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x + k * h * 0.2, y + h * 0.73, 1.7, 0, 6.3); g.fill(); }
}
// 깬 석판 (T41): 보통 블록 귀퉁이 몇 곳에 석판 조각이 듬성듬성 붙어 남고, 돌 속에 있던 빛(무기 색)이 조각 사이 틈과 조각의 금으로 새어 나온다.
// 빛은 그 무기와 이어지면 더 밝게 숨 쉬고, 틈에서 작은 빛 알갱이가 이따금 떠오른다. 보통 블록(m3Block) 위에 덧그린다. lit: 이어짐(0~1)
function m3SlabBroken(g, x, y, R, o, lit, now) {
  const h = R * 1.05, id = o.id, col = C.WEAPONS[o.s].color, light = theme.scheme === 'light', rm = RM.matches;
  const I = (0.45 + 0.55 * lit) * (rm ? 1 : 0.8 + 0.2 * Math.sin(now / 620 + id));
  const core = light ? VX.mix(col, 0.25) : VX.mix(col, 0.6), edge = light ? VX.mix(TC.stone, -0.4) : VX.mix(TC.stone, 0.15);
  const skip = Math.floor(hash(id * 3.3 + 0.7) * 4), seams = [];
  g.save(); m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.clip(); g.translate(x, y); g.lineJoin = 'round'; g.lineCap = 'round';
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], k) => {
    if (k === skip) return;
    const r = (n) => hash(id * 5.7 + k * 3.1 + n * 1.37), big = k === (skip + 2) % 4;   // 건너뛴 귀의 맞은편 조각이 가장 크다
    const a = (big ? 0.76 : 0.56) + 0.18 * r(1), b = (big ? 0.7 : 0.5) + 0.18 * r(2);   // 위·아래 변, 옆 변을 따라 덮는 길이 (h 단위)
    const L = (u, v) => [sx * (h - u * h), sy * (h - v * h)];   // 귀에서 안쪽으로 (u, v)
    const S = [];                                 // 깨진 가장자리: 변의 한 점에서 다른 변의 한 점까지 들쭉날쭉
    for (let n = 0, N = 4; n <= N; n++) { const t = n / N + (n && n < N ? 0.08 * (r(n + 20) - 0.5) : 0), bu = 1 + 0.12 * Math.sin(Math.PI * t), z = n && n < N ? (n % 2 ? 0.2 : -0.14) * (0.6 + 0.8 * r(n + 3)) : 0; S.push(L(a * (1 - t) * (bu + z), b * t * (bu + z))); }
    const poly = () => { g.beginPath(); g.moveTo(...L(-0.2, -0.2)); g.lineTo(...L(a, -0.2)); S.forEach(p => g.lineTo(...p)); g.lineTo(...L(-0.2, b)); g.closePath(); };
    const line = (P) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); };
    line(S); g.lineWidth = 11; g.strokeStyle = rgba(col, (light ? 0.2 : 0.22) * I); g.stroke(); g.lineWidth = 5.5; g.strokeStyle = rgba(col, (light ? 0.4 : 0.42) * I); g.stroke();   // 틈에서 블록 쪽으로 번지는 빛
    poly(); g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(TC.stone, light ? 0.6 : 0.5); g.fill();
    g.save(); g.clip();
    g.fillStyle = `rgba(255,255,255,${light ? 0.45 : 0.12})`; g.beginPath(); g.moveTo(...L(-0.2, -0.2)); g.lineTo(...L(a, -0.2)); g.lineTo(...L(a * 0.7, 0.12)); g.lineTo(...L(0.12, 0.12)); g.lineTo(...L(0.12, b * 0.7)); g.lineTo(...L(-0.2, b)); g.closePath(); g.fill();   // 바깥 귀 쪽의 빛 받는 모
    for (let n = 0; n < 3; n++) { const p = L(0.08 + a * 0.6 * r(n + 11), 0.08 + b * 0.6 * r(n + 17)); g.fillStyle = n % 2 ? rgba(light ? '#3a2e1c' : '#000000', 0.22) : `rgba(255,255,255,${light ? 0.55 : 0.2})`; g.fillRect(p[0], p[1], 1.4, 1); }   // 돌 결
    const m = S[2 + Math.floor(r(9) * 2)], q = L(0.1 + 0.12 * r(7), 0.1 + 0.12 * r(8)), w = [(m[0] + q[0]) / 2 + sy * h * 0.06 * (r(6) - 0.5), (m[1] + q[1]) / 2 - sx * h * 0.06 * (r(6) - 0.5)];
    const ck = [m, w, q], br = [w, [(w[0] + S[r(5) < 0.5 ? 1 : 4][0]) / 2, (w[1] + S[r(5) < 0.5 ? 1 : 4][1]) / 2]];   // 조각을 가르는 금과 짧은 곁가지
    line(ck); g.lineWidth = 4.5; g.strokeStyle = rgba(col, 0.4 * I); g.stroke(); line(br); g.lineWidth = 3.5; g.stroke();
    line(ck); g.lineWidth = 1.5; g.strokeStyle = rgba(core, I); g.stroke(); line(br); g.lineWidth = 1.1; g.stroke();
    g.restore();
    line(S); g.lineWidth = 1.7; g.strokeStyle = edge; g.stroke();   // 조각의 또렷한 가장자리
    line(S); g.lineWidth = 1.5; g.strokeStyle = rgba(core, I); g.translate(-sx * 1.4, -sy * 1.4); g.stroke(); g.translate(sx * 1.4, sy * 1.4);   // 바로 안쪽 틈의 밝은 빛
    seams.push(S);
  });
  if (!rm) for (let k = 0; k < 3; k++) {          // 틈에서 떠오르는 빛 알갱이
    const per = 1700 + 500 * hash(id * 2.1 + k), q = ((now + hash(id * 9.3 + k * 4.1) * per) % per) / per, S = seams[k % seams.length];
    if (!S || q > 0.75) continue;
    const p = S[1 + Math.floor(hash(id + k * 7.7) * 4)], u = q / 0.75;
    g.fillStyle = rgba(core, Math.sin(Math.PI * u) * I); g.beginPath(); g.arc(p[0] + Math.sin(u * 5 + k) * 1.5, p[1] - u * h * 0.55, 1.4 * (1 - 0.4 * u), 0, 6.3); g.fill();
  }
  g.restore();
  m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.lineWidth = 2; g.strokeStyle = col; g.stroke();   // 블록 테는 조각 위로 다시 (옮길 수 있는 보통 블록)
  g.fillStyle = rgba(col, 0.22 * I); for (let n = C.SLAB_N, i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * 1.4; g.beginPath(); g.arc(x + k * h * 0.2 * 1.03, y + h * 1.03 * 0.73, 3.6, 0, 6.3); g.fill(); }   // 점(이음 몇 개로 세는지)도 은은히 빛난다
  m3SlabDots(g, x, y, h * 1.03, o.s);
}
// 망치로 깨지는 돌 연출의 돌: 석판 각인기의 석판(f.sl)이면 다 새겨진 석판, 아니면 석화체 돌. 이어짐 빛은 그 블록의 지금 빛을 따른다
function m3Rock(g, f, R, now, x, y) {
  if (!f.sl) { m3Stone(g, x, y, R, 0, 1); return; }
  const v = m3vis.get(f.id); m3Slab(g, x, y, R, { id: f.id, s: f.s }, 1, v ? v.li || 0 : 0, now);
}
function m3Slab(g, x, y, R, o, u, lit, now) {
  const h = R * 1.08, id = o.id, t = o.s, col = C.WEAPONS[t].color, light = theme.scheme === 'light', a0 = g.globalAlpha;
  const c = (k) => h * (0.2 + 0.26 * hash(id * 2.7 + k * 3.1)), j = (k) => h * 0.07 * hash(id * 4.9 + k * 1.7);   // 깎인 모서리, 조금 들쭉날쭉한 변
  const P = [[-h + c(0), -h + j(0)], [h - c(1), -h + j(1)], [h - j(2), -h + c(1) * 0.8], [h - j(3), h - c(2)], [h - c(2) * 0.8, h - j(4)], [-h + c(3), h - j(5)], [-h + j(6), h - c(3) * 0.9], [-h + j(7), -h + c(0) * 0.9]];
  const poly = (k, dx, dy) => { g.beginPath(); P.forEach((p, i) => { if (i) g.lineTo(p[0] * k + dx, p[1] * k + dy); else g.moveTo(p[0] * k + dx, p[1] * k + dy); }); g.closePath(); };
  g.save(); g.translate(x, y); g.lineJoin = 'round';
  poly(1, 0, 1.6); g.fillStyle = rgba(light ? '#1c2740' : '#000000', light ? 0.22 : 0.45); g.fill();   // 바닥에 놓인 그늘
  poly(1, 0, 0); g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(TC.stone, light ? 0.42 : 0.4); g.fill();
  g.save(); g.clip();
  g.fillStyle = `rgba(255,255,255,${light ? 0.5 : 0.16})`; g.beginPath(); g.moveTo(P[7][0], P[7][1]); g.lineTo(P[0][0], P[0][1]); g.lineTo(P[1][0], P[1][1]); g.lineTo(P[1][0] * 0.8, P[1][1] * 0.8); g.lineTo(P[0][0] * 0.8, P[0][1] * 0.8); g.lineTo(P[7][0] * 0.8, P[7][1] * 0.8); g.lineTo(P[6][0] * 0.8, P[6][1] * 0.8); g.lineTo(P[6][0], P[6][1]); g.closePath(); g.fill();   // 빛 받는 모 (위, 왼쪽)
  g.fillStyle = rgba(light ? '#3a2e1c' : '#000000', light ? 0.2 : 0.3); g.beginPath(); g.moveTo(P[2][0], P[2][1]); for (const i of [3, 4, 5]) g.lineTo(P[i][0], P[i][1]); for (const i of [5, 4, 3, 2]) g.lineTo(P[i][0] * 0.8, P[i][1] * 0.8); g.closePath(); g.fill();   // 그늘진 모 (아래, 오른쪽)
  for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? rgba(light ? '#3a2e1c' : '#000000', 0.22) : `rgba(255,255,255,${light ? 0.55 : 0.2})`; g.fillRect((hash(id * 7.1 + k * 2.3) - 0.5) * h * 1.6, (hash(id * 8.9 + k * 1.9) - 0.5) * h * 1.6, 1 + hash(k + id), 1); }   // 돌 결
  const s = h * 0.66, oy = -h * 0.1, e = Math.min(1, u * 1.15), x1 = -h + 2 * h * e;
  if (lit > 0) { const gr = g.createRadialGradient(0, oy, 0, 0, oy, h * 0.95), b = RM.matches ? 0.8 : 0.72 + 0.28 * Math.sin(now / 620 + id); gr.addColorStop(0, rgba(col, (light ? 0.34 : 0.42) * b * lit)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(-h, -h, h * 2, h * 2); }   // 홈에서 번지는 빛
  g.beginPath(); g.rect(-h, -h, x1 + h, h * 2); g.clip();   // 끌이 지나간 데까지 새겨짐
  const dk = m3Engr(t, light ? '#2b2417' : '#000000'), wh = m3Engr(t, '#ffffff'), im = m3Icon(t);
  if (dk && wh && im) {
    g.globalAlpha = a0 * (light ? 0.8 : 0.22); g.drawImage(wh, -s + 0.9, oy - s + 1.2, s * 2, s * 2);
    g.globalAlpha = a0 * (light ? 0.5 : 0.8); g.drawImage(dk, -s - 0.5, oy - s - 0.9, s * 2, s * 2);
    g.globalAlpha = a0; g.drawImage(im, -s, oy - s, s * 2, s * 2);
  }
  m3SlabDots(g, 0, 0, h, t);
  g.restore();
  poly(1, 0, 0); g.lineWidth = 2; if (e < 1) { g.strokeStyle = TC.stone; g.stroke(); } g.strokeStyle = rgba(col, e); g.stroke();
  if (e < 1 && !RM.matches) {                    // 끌 끝의 불티와 떨어지는 돌가루
    const q = Math.floor(now / 45), ty = oy + (hash(q * 1.3 + id) - 0.5) * s * 1.7;
    m3Star(g, x1, ty, 4 + 3 * hash(q), light ? col : '#ffffff', 0.9);
    for (let k = 0; k < 6; k++) { const v = (now / 420 + hash(id + k * 3.7)) % 1; g.fillStyle = rgba(TC.stone, 0.9 * (1 - v)); g.fillRect(x1 - h * 0.35 * hash(k * 5.1 + id) - v * 3, oy + (hash(k * 2.9 + id) - 0.5) * s + v * v * h * 1.1, 1.8, 1.8); }
  }
  g.restore();
}
// 잡석 (도전 웨이브): 깨진 돌 조각이 쌓인 더미. 굳은 칸과 달리 옮길 수 있으니 틀과 빗금이 없다. 조각 모양과 자리는 블록마다 조금씩 다르다
const RUB = [[-0.5, 0.48, 0.42], [0.06, 0.56, 0.36], [0.56, 0.44, 0.4], [-0.22, 0.02, 0.4], [0.32, -0.02, 0.36], [0.02, -0.46, 0.31]];   // 아래부터 [x, y, 크기] (블록 반 너비 단위)
function m3Rubble(g, x, y, R, id) {
  const h = R * 1.05, light = theme.scheme === 'light', col = TC.stone;
  g.save(); g.translate(x, y); if (hash(id * 6.1) > 0.5) g.scale(-1, 1);
  g.fillStyle = rgba(light ? '#1c2740' : '#000000', light ? 0.1 : 0.28); g.beginPath(); g.ellipse(0, h * 0.84, h * 0.95, h * 0.13, 0, 0, Math.PI * 2); g.fill();
  g.lineJoin = 'round'; g.lineWidth = 1.5;
  RUB.forEach(([px, py, s], k) => {
    const a0 = hash(id * 1.3 + k * 5.7) * 6.28, n = 5 + (hash(id * 2.1 + k) > 0.5 ? 1 : 0), P = [];
    const cx = (px + (hash(id * 3.7 + k * 2.9) - 0.5) * 0.14) * h, cy = (py + (hash(id * 4.3 + k * 1.7) - 0.5) * 0.1) * h;
    for (let j = 0; j < n; j++) { const a = a0 + j / n * 6.283 + (hash(id + k * 7 + j * 3.3) - 0.5) * 0.5, r = s * h * (0.86 + 0.34 * hash(id * 5.9 + k * 3 + j * 1.9)); P.push([cx + Math.cos(a) * r * 1.12, cy + Math.sin(a) * r * 0.88]); }
    g.beginPath(); P.forEach((p, j) => { if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath();
    g.fillStyle = theme.v.panel; g.fill(); g.fillStyle = rgba(col, 0.34 + 0.3 * hash(id * 8.3 + k * 2.2)); g.fill(); g.strokeStyle = col; g.stroke();
    let t = 0; P.forEach((p, j) => { if (p[1] < P[t][1]) t = j; });   // 윗면: 위 꼭짓점 둘레가 밝다
    const A = P[(t + n - 1) % n], B = P[(t + 1) % n], T = P[t];
    g.fillStyle = `rgba(255,255,255,${light ? 0.5 : 0.2})`; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(T[0], T[1]); g.lineTo(B[0], B[1]); g.lineTo(cx + (T[0] - cx) * 0.1, cy + (T[1] - cy) * 0.1); g.closePath(); g.fill();
  });
  g.restore();
}
// 부식 블록 (부식체): 무기 블록 위로 보랏빛 얼룩이 한 점에서 번져 덮는다. 얼룩은 자리와 크기가 조금씩 다른 덩이가 겹친 것이라 겹친 곳이 짙고,
// 가장자리가 천천히 일렁인다. 군데군데 짙은 녹 자국, 얼룩에서 흘러내리는 줄기(지나간 자리가 옅게 남는다). 테두리도 보라로 물든다. 아래 막대는 남은 시간.
// u: 번진 정도(0~1), f: 남은 정도(사라질 때 1 -> 0), rem: 남은 시간(초)
function m3Blob(g, x, y, r, sd, now, rm) {          // 일렁이는 덩이 하나 (매끈한 닫힌 곡선)
  const n = 9, p = [];
  for (let j = 0; j < n; j++) {
    const a = j / n * Math.PI * 2 + sd * 6.28, k = 1 + 0.2 * Math.sin(j * 2.3 + sd * 17) + (rm ? 0 : 0.08 * Math.sin(now / 760 + j * 1.9 + sd * 9));
    p.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.92]);
  }
  g.beginPath(); g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2);
  for (let j = 0; j < n; j++) { const q = p[(j + 1) % n]; g.quadraticCurveTo(p[j][0], p[j][1], (p[j][0] + q[0]) / 2, (p[j][1] + q[1]) / 2); }
  g.closePath();
}
function m3Rust(g, x, y, R, id, u, f, rem, now) {
  const h = R * 1.05, col = ECOL.corrode, rm = RM.matches, light = theme.scheme === 'light', dk = light ? '#6a1794' : '#e7a2ff';   // dk: 녹 자국과 얼룩 가장자리
  const sx = x + (hash(id * 1.31) - 0.5) * h * 0.9, sy = y + (hash(id * 2.97) - 0.5) * h * 0.9;   // 번지기 시작한 점
  const e = 1 - (1 - u) * (1 - u);
  g.save(); m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.clip();
  for (let k = 0; k < 6; k++) {                    // 덩이: 시작한 점에서 멀수록 늦게 커진다. 가운데는 옅고 가장자리가 짙어(먹어 들어간 자국) 겹치면 물결 무늬가 된다
    const q = Math.max(0, Math.min(1, u * 1.5 - k * 0.09)); if (q <= 0) continue;
    const a = hash(id * 3.7 + k * 1.3) * 6.28, d = k ? h * (0.3 + 0.55 * hash(id * 5.1 + k * 2.1)) : 0;
    const r = h * (0.5 + 0.35 * hash(id * 7.3 + k * 0.7)) * (1 - (1 - q) * (1 - q)), bx = sx + Math.cos(a) * d * e, by = sy + Math.sin(a) * d * e;
    if (r < 0.5) continue;
    const gr = g.createRadialGradient(bx, by, 0, bx, by, r * 1.15);
    gr.addColorStop(0, rgba(col, (light ? 0.16 : 0.2) * f)); gr.addColorStop(0.7, rgba(col, (light ? 0.3 : 0.3) * f)); gr.addColorStop(1, rgba(dk, (light ? 0.5 : 0.42) * f));
    g.fillStyle = gr; m3Blob(g, bx, by, r, hash(id * 9.1 + k), now, rm); g.fill();
  }
  const pa = Math.max(0, Math.min(1, u * 2 - 0.8)) * f;   // 녹 자국: 얼룩이 거의 번진 뒤에
  if (pa > 0) {
    g.fillStyle = rgba(dk, 0.8 * pa);
    for (let k = 0; k < 5; k++) {
      const px = sx + (hash(id * 11.3 + k * 4.1) - 0.5) * h * 1.6, py = sy + (hash(id * 13.7 + k * 2.9) - 0.5) * h * 1.5, z = 0.7 + 1.4 * hash(id * 17.1 + k);
      g.beginPath(); g.ellipse(px, py, z * 1.3, z, hash(id * 19 + k) * 3, 0, Math.PI * 2); g.fill();
    }
  }
  if (!rm && u >= 1) for (let k = 0; k < 2; k++) {   // 흘러내리는 줄기: 줄기마다 빠르기와 자리가 다르고, 한 번 흐를 때마다 자리가 바뀐다
    const P = 1900 + 1100 * hash(id * 5.7 + k), T = now + hash(id * 7.9 + k * 3.1) * P, n = Math.floor(T / P), t = (T % P) / P;
    const dx = x + (hash(id * 23.1 + k * 3.3 + n * 0.71) - 0.5) * h * 1.3, y0 = y - h * (0.2 + 0.4 * hash(id * 29.3 + n * 1.3 + k)), y1 = y0 + (y + h - y0) * Math.min(1, t * t * 1.6);
    const ta = Math.min(1, (1 - t) * 1.3) * f * 0.85;
    if (ta <= 0.01 || y1 - y0 < 1) continue;
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, rgba(dk, 0)); gr.addColorStop(1, rgba(dk, ta));
    g.strokeStyle = gr; g.lineWidth = 2 + 0.9 * hash(id * 31 + k); g.lineCap = 'round';
    g.beginPath(); g.moveTo(dx, y0); g.quadraticCurveTo(dx + (hash(n * 3.7 + k) - 0.5) * 3, (y0 + y1) / 2, dx, y1); g.stroke();
    g.fillStyle = rgba(dk, ta); g.beginPath(); g.ellipse(dx, y1, 2.2, 2.8, 0, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.lineWidth = 2; g.strokeStyle = rgba(col, Math.min(1, u * 1.4) * f); g.stroke();   // 테두리가 보라로 물든다
  if (rem > 0) {                                   // 남은 시간 막대 (예고 막대와 같은 모양)
    const bw = h * 2 - 8, bx = x - h + 4, by = y + h - 7, fr = Math.min(1, rem / C.RUST.dur);
    m3RR(g, bx, by, bw, 4.5, 2.25); g.fillStyle = `rgba(0,0,0,${0.5 * f * u})`; g.fill(); g.lineWidth = 1; g.strokeStyle = rgba('#ffffff', f * u); g.stroke();
    m3RR(g, bx + 0.5, by + 0.5, (bw - 1) * fr, 3.5, 1.75); g.fillStyle = rgba(col, f * u); g.fill();
  }
}
// 부식이 번지기 전: 부식 블록과 닿은 쪽 가장자리에서 얼룩이 스며들어 차오른다 (닿은 자리마다 깊이가 다르고, 다 차면 번진다). d: 부식이 오는 쪽 [x, y], u: 차오른 정도(0~1), f: 남은 정도
function m3Creep(g, x, y, R, id, d, u, f, now) {
  const h = R * 1.05, col = ECOL.corrode, rm = RM.matches, light = theme.scheme === 'light', dk = light ? '#6a1794' : '#e7a2ff';
  g.save(); m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.clip();
  const ex = x + d[0] * h, ey = y + d[1] * h, n = 6, dep = h * 2 * (0.1 + 0.78 * u), pts = [];
  for (let i = 0; i <= n; i++) {                  // 물드는 앞쪽 선: 자리마다 앞서거나 뒤처진다
    const a = (i / n - 0.5) * 2.1 * h, q = dep * (0.72 + 0.5 * hash(id * 3.1 + i * 1.7)) + (rm ? 0 : Math.sin(now / 420 + i * 1.9 + id) * h * 0.05);
    pts.push([ex - d[0] * q + d[1] * a, ey - d[1] * q + d[0] * a]);
  }
  g.beginPath(); g.moveTo(ex + d[0] * 4 - d[1] * 1.05 * h, ey + d[1] * 4 - d[0] * 1.05 * h); g.lineTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < n; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  g.lineTo(pts[n][0], pts[n][1]); g.lineTo(ex + d[0] * 4 + d[1] * 1.05 * h, ey + d[1] * 4 + d[0] * 1.05 * h); g.closePath();
  const gr = g.createLinearGradient(ex, ey, ex - d[0] * dep * 1.2, ey - d[1] * dep * 1.2);
  gr.addColorStop(0, rgba(col, (0.5 + 0.25 * u) * f)); gr.addColorStop(1, rgba(col, (0.2 + 0.2 * u) * f));
  g.fillStyle = gr; g.fill(); g.lineWidth = 1.4; g.strokeStyle = rgba(dk, (0.35 + 0.4 * u) * f); g.stroke();
  g.restore();
  m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.lineWidth = 2; g.strokeStyle = rgba(col, u * u * 0.9 * f); g.stroke();   // 번지기 직전에 테두리도 물든다
}
// 봉쇄 블록 (봉쇄체): 쇠사슬 두 줄이 양옆에서 엇갈려 미끄러져 들어와 블록을 위아래로 감고, 무기 그림은 그 사이로 보인다. 테두리는 빨강.
// 바탕의 붉은 기운이 남은 시간만큼 줄어든다. 풀릴 때는 사슬이 들어온 쪽으로 빠진다. u: 감긴 정도(0~1), f: 남은 정도(풀릴 때 1 -> 0), rem: 남은 시간(초)
function m3Chain(g, len, n, mt, P) {             // 가로로 놓인 사슬 (가운데가 원점): 앞을 보는 고리 n 개와 그 사이를 꿰는 옆 고리
  const st = len / n, l = 11, w = 7.6, lw = 2.3, b = (st - l + lw * 2 + 1.2) / 2, x0 = -len / 2;
  g.lineCap = 'round';
  const ln = (wd, c) => { g.lineWidth = wd; g.strokeStyle = c; g.stroke(); };
  for (let i = 0; i < n; i++) { m3RR(g, x0 + (i + 0.5) * st - l / 2, -w / 2, l, w, w / 2); g.fillStyle = P; g.fill(); ln(lw + 2.2, P); g.fillStyle = rgba(mt, 0.16); g.fill(); ln(lw, mt); }
  g.beginPath(); for (let i = 1; i < n; i++) { g.moveTo(x0 + i * st - b, 0); g.lineTo(x0 + i * st + b, 0); }
  ln(lw + 2.6, P); ln(lw + 0.5, mt);
}
function m3Seal(g, x, y, R, s, u, f, rem) {
  const h = R * 1.05, col = AB_COL.lock, wc = C.WEAPONS[s].color, P = theme.v.panel, light = theme.scheme === 'light', mt = steel();
  const ph = (t, a, b) => { const q = Math.max(0, Math.min(1, (t - a) / (b - a))); return 1 - Math.pow(1 - q, 3); };
  const k = Math.min(ph(u, 0, 0.5), ph(f, 0, 0.7)), fr = Math.min(1, rem / C.SEAL.dur), box = () => m3RR(g, -h, -h, h * 2, h * 2, 7);
  g.save(); g.translate(x, y);
  box(); g.fillStyle = P; g.fill(); g.fillStyle = rgba(wc, 0.14 * (1 - k)); g.fill(); g.fillStyle = rgba(col, 0.07 * k); g.fill();
  g.save(); box(); g.clip();
  if (fr > 0) { g.fillStyle = rgba(col, (light ? 0.2 : 0.3) * k); g.fillRect(-h, h - 2 * h * fr, h * 2, 2 * h * fr); }   // 남은 시간
  const im = m3Icon(s), z = h * (1.44 - 0.2 * k); if (im) g.drawImage(im, -z / 2, -z / 2, z, z);
  for (const d of [-1, 1]) {                     // 위 사슬은 왼쪽에서, 아래 사슬은 조금 늦게 오른쪽에서
    const e = d < 0 ? ph(u, 0.05, 0.6) * ph(f, 0, 0.8) : ph(u, 0.3, 0.85) * ph(f, 0.2, 1);
    if (e < 0.01) continue;
    g.save(); g.translate(0, d * h * 0.58); g.rotate(-0.16); g.translate(d * (1 - e) * h * 2.7, 0); g.scale(h / 20, h / 20); m3Chain(g, 60, 4, mt, P); g.restore();
  }
  g.restore();
  box(); g.lineWidth = 2; if (k < 1) { g.strokeStyle = wc; g.stroke(); } g.strokeStyle = rgba(col, k); g.stroke();
  g.restore();
}
// 망령 블록 (망령체, T13a): 블록이 빛을 잃고 흐려지며, 창백한 청록 안개가 아래에서부터 차올라 덮는다(자리와 크기가 다른 덩이가 겹쳐 가장자리가 천천히 일렁인다).
// 안개가 거의 덮으면 두 눈이 떠올라 천천히 떠다니고 가끔 감는다. 가는 연기 줄기가 자리와 빠르기를 달리해 위로 피어오르고 지나간 자리가 옅게 남는다.
// 테두리는 청록으로 천천히 숨 쉰다. 떠날 때는 안개가 위로 떠오르며 옅어진다. 아래 막대는 남은 시간. u: 덮인 정도(0~1), f: 남은 정도(1 -> 0), rem: 남은 시간(초)
const RW_U = 0.35;   // 부식 예고가 끝날 때 얼룩이 번진 정도 (m3Rust 의 u)
const GW_U = 0.35;   // 망령 예고가 끝날 때 안개가 덮은 정도 (m3Ghost 의 u. 눈과 연기 줄기는 아직 안 나온다)
function m3Ghost(g, x, y, R, id, u, f, rem, now) {
  const h = R * 1.05, rm = RM.matches, light = theme.scheme === 'light', col = TC.ghost, pale = light ? TC.ghost : TC.ghostB;
  const e = 1 - (1 - u) * (1 - u), lift = (1 - f) * h * 0.6;
  g.save(); m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.clip();
  g.fillStyle = rgba(theme.v.panel, 0.55 * f * e); g.fillRect(x - h, y - h, h * 2, h * 2);   // 블록이 빛을 잃는다 (아이콘이 흐려진다)
  for (let k = 0; k < 5; k++) {                    // 안개 덩이: 아래에서부터 조금씩 다른 때에 차오른다
    const q = Math.max(0, Math.min(1, u * 1.6 - k * 0.12)); if (q <= 0) continue;
    const bx = x + (hash(id * 3.3 + k * 1.7) - 0.5) * h * 1.3 + (rm ? 0 : Math.sin(now / 1300 + k * 1.9 + id) * h * 0.08);
    const by = y + h * (0.55 - 0.75 * q * (0.6 + 0.4 * hash(id * 4.9 + k))) - lift, r = h * (0.45 + 0.3 * hash(id * 6.1 + k * 0.9)) * (0.6 + 0.4 * q);
    const gr = g.createRadialGradient(bx, by, 0, bx, by, r * 1.2);
    gr.addColorStop(0, rgba(pale, (light ? 0.3 : 0.24) * f)); gr.addColorStop(0.6, rgba(pale, (light ? 0.15 : 0.11) * f)); gr.addColorStop(1, rgba(pale, 0));
    g.fillStyle = gr; m3Blob(g, bx, by, r, hash(id * 8.3 + k), now, rm); g.fill();
  }
  const ea = Math.max(0, Math.min(1, u * 2 - 0.9)) * f;   // 눈: 안개가 거의 덮은 뒤에 떠오른다 (밝은 테마는 짙게, 어두운 테마는 옅게 빛나게)
  if (ea > 0) {
    const ex = x + (hash(id * 9.7) - 0.5) * h * 0.3 + (rm ? 0 : Math.sin(now / 1100 + id) * h * 0.06), ey = y - h * 0.12 + (rm ? 0 : Math.sin(now / 1500 + id * 2) * h * 0.05) - lift;
    const T = 3600 + 1800 * hash(id * 2.1), bl = rm ? 1 : ((now + hash(id * 5.5) * T) % T < 150 ? 0.15 : 1), ec = light ? '#0b5662' : TC.ghostB;
    for (const k of [-1, 1]) {
      const qx = ex + k * h * 0.27;
      if (!light) { g.fillStyle = rgba(ec, 0.18 * ea); g.beginPath(); g.ellipse(qx, ey, h * 0.19, h * 0.24, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = rgba(ec, 0.8 * ea); g.beginPath(); g.ellipse(qx, ey, h * 0.09, h * 0.14 * bl, k * 0.1, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();
  if (!rm && u >= 0.5) for (let k = 0; k < 3; k++) {   // 피어오르는 연기 줄기: 줄기마다 빠르기와 자리가 다르고, 한 번 오를 때마다 자리가 바뀐다 (위 칸까지 조금 넘친다)
    const P = 1700 + 900 * hash(id * 4.3 + k), T = now + hash(id * 6.7 + k * 2.3) * P, n = Math.floor(T / P), t = (T % P) / P;
    const x0 = x + (hash(id * 12.7 + k * 3.1 + n * 0.37) - 0.5) * h * 1.2, y0 = y + h * 0.45, hy = y0 - h * 1.75 * t, tl = h * (0.5 + 0.4 * t);
    const a = Math.sin(Math.PI * t) * (light ? 0.55 : 0.5) * f * Math.min(1, (u - 0.5) * 3);
    if (a <= 0.01) continue;
    const gr = g.createLinearGradient(0, hy, 0, hy + tl); gr.addColorStop(0, rgba(pale, a)); gr.addColorStop(1, rgba(pale, 0));
    g.strokeStyle = gr; g.lineWidth = 1.3 + 1.3 * (1 - t); g.lineCap = 'round'; g.beginPath();
    for (let j = 0; j <= 6; j++) {
      const yy = Math.min(y0, hy + tl * j / 6), xx = x0 + Math.sin((yy - y0) / h * 2.4 + n * 1.7 + k) * h * 0.13 * (0.5 + t);
      if (j) g.lineTo(xx, yy); else g.moveTo(xx, yy);
    }
    g.stroke();
  }
  const br = rm ? 1 : 0.72 + 0.28 * Math.sin(now / 700 + id);   // 테두리: 천천히 숨 쉰다
  m3RR(g, x - h, y - h, h * 2, h * 2, 7); g.lineWidth = 2; g.strokeStyle = rgba(col, Math.min(1, u * 1.4) * f * br); g.stroke();
  if (rem > 0) {                                   // 남은 시간 막대
    const bw = h * 2 - 8, bx = x - h + 4, by = y + h - 7, fr = Math.min(1, rem / C.GHOST.dur);
    m3RR(g, bx, by, bw, 4.5, 2.25); g.fillStyle = `rgba(0,0,0,${0.5 * f * u})`; g.fill(); g.lineWidth = 1; g.strokeStyle = rgba('#ffffff', f * u); g.stroke();
    m3RR(g, bx + 0.5, by + 0.5, (bw - 1) * fr, 3.5, 1.75); g.fillStyle = rgba(light ? col : AB_COL.ghost, f * u); g.fill();
  }
}
// 보스 능력 예고 (무기 칸의 봉쇄·부식 예고와 같은 말투): 능력 색 테두리가 0.5초마다 깜빡이고(바탕이 짙어졌다 옅어짐, 바깥 고리와 안쪽 흰 선),
// 오른쪽 위에 능력 그림 배지(커졌다 작아짐), 아래에 줄어드는 막대
function abBlink(now) { if (RM.matches) return 0.6; const u = (now % 500) / 500; return 1 - Math.abs(1 - 2 * u); }
function m3WarnFill(g, x, y, w, h, col, b, fa) { m3RR(g, x, y, w, h, 6); g.fillStyle = rgba(col, (0.1 + 0.32 * b) * fa); g.fill(); }
function m3WarnEdge(g, x, y, w, h, col, b, fa, glyph, rem, now, T) {   // T: 예고 전체 시간 (없으면 AB_WARN)
  m3RR(g, x - 2.5, y - 2.5, w + 5, h + 5, 8); g.lineWidth = 3; g.strokeStyle = rgba(col, 0.85 * b * fa); g.stroke();   // 바깥 고리
  m3RR(g, x, y, w, h, 6); g.lineWidth = 2; g.strokeStyle = rgba(col, fa); g.stroke();
  m3RR(g, x + 2, y + 2, w - 4, h - 4, 5); g.lineWidth = 1.5; g.strokeStyle = rgba('#ffffff', 0.8 * b * fa); g.stroke();   // 안쪽 흰 선
  const bw = w - 8, by = y + h - 8;              // 줄어드는 막대
  m3RR(g, x + 4, by, bw, 5, 2.5); g.fillStyle = `rgba(0,0,0,${0.5 * fa})`; g.fill(); g.lineWidth = 1; g.strokeStyle = rgba('#ffffff', fa); g.stroke();
  const f = Math.max(0, Math.min(1, rem / (T || C.AB_WARN))); if (f > 0) { m3RR(g, x + 4.5, by + 0.5, (bw - 1) * f, 4, 2); g.fillStyle = rgba(col, fa); g.fill(); }
  const s = RM.matches ? 1 : 1.01 + 0.11 * Math.cos(Math.PI * ((now % 1000) / 500)), cx = x + w - 13, cy = y + 9;   // 배지
  g.save(); g.translate(cx, cy); g.scale(s, s);
  m3RR(g, -12, -8.5, 24, 17, 8.5); g.fillStyle = rgba(col, fa); g.fill(); g.lineWidth = 1.5; g.strokeStyle = rgba('#ffffff', fa); g.stroke();
  g.globalAlpha *= fa;
  if (glyph === G_GHOST) { m3Glyph(g, G_GHOST, 0, 0, 13, '#ffffff', 0, '#ffffff'); m3Glyph(g, G_GHOSTE, 0, 0, 13, col, 0, col); }   // 망령: 흰 몸에 능력 색 눈
  else { m3Glyph(g, glyph, 0, 0, 13, '#ffffff', 2, glyph === G_ROCK ? 'rgba(255,255,255,.35)' : null); if (glyph === G_ROCK) m3Glyph(g, G_ROCKC, 0, 0, 13, '#ffffff', 1.6); }
  g.restore();
}
function m3Star(g, x, y, s, col, a) {           // 네 갈래 작은 별 (판 캔버스)
  if (s <= 0 || a <= 0) return;
  g.fillStyle = rgba(col, a); g.beginPath();
  g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s); g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
}
// core 가 남긴 판 사건을 연출로 바꾼다
function m3Ev(b, now) {
  for (const ev of b.ev) {
    if (ev.k === 'cast') { if (castFx.length < 8 && !outBoard()) castFx.push({ c: ev.c, id: ev.id, i: ev.i, x: ev.x, y: ev.y, t0: now, sd: hash(ev.i * 3.7 + ev.id * 0.37 + (now % 91)) }); }
    else if (ev.k === 'jumble') for (const o of ev.old) {          // 바뀌는 블록: 제자리에서 흩어지며 옅어진다 (블록마다 방향과 빠르기가 조금씩 다르게)
      const v = m3vis.get(o.id), h1 = hash(o.id * 1.7), h2 = hash(o.id * 3.1);
      m3fx.push({ k: 'ghost', s: o.s, rb: v && v.rb ? o.id : 0, x: v ? v.x : o.i % b.C, y: v ? v.y : Math.floor(o.i / b.C), dx: (h1 - 0.5) * 0.6, dy: (h2 - 0.5) * 0.5 - 0.12, rot: (h1 - 0.5) * 0.7, t0: now, d: 380 + 200 * h2 });
    } else if (ev.k === 'stone') { for (let k = 0; k < 8; k++) m3fx.push({ k: 'dust', i: ev.i, sd: hash(ev.i * 7.7 + k * 2.3 + (now % 97)), t0: now + k * 22, d: 560 }); }
    else if (ev.k === 'hammer') {   // 돌이 거의 굳을 때 돌이 움찔하며 망치가 튀어나와, 돌며 포물선을 그려 블록 귀에 박힌다
      const N = b.C, o = b.g[ev.i], id = o ? o.id : 0, so = b.g[ev.from];
      if (RM.matches) m3hm.set(id, now);
      else {
        const dx = ev.i % N - ev.from % N, dy = Math.floor(ev.i / N) - Math.floor(ev.from / N), dist = Math.hypot(dx, dy), t0 = now + 330, d = 520 + 70 * dist, sd = hash(ev.i * 3.1 + (now % 53));
        m3fx.push({ k: 'hfly', i: ev.i, id, from: ev.from, dist, sd, t0, d });
        m3fx.push({ k: 'spk', i: ev.i, id, ox: 0.58, oy: -0.58, sd, n: 5, t0: t0 + d, d: 300 });   // 박힐 때 짧은 불티
        for (let k = 0; k < 4; k++) m3fx.push({ k: 'dust', i: ev.from, sd: hash(ev.from * 5.9 + k * 2.1 + (now % 41)), t0: t0 + k * 20, d: 420 });   // 빠져나올 때 돌가루
        m3hm.set(id, t0 + d);
        const sv = so && m3vis.get(so.id), v = m3vis.get(id); if (sv) sv.sh = t0; if (v) v.bp = t0 + d;   // 돌이 움찔, 박히는 블록은 살짝 눌림
      }
    }
    else if (ev.k === 'smash') {   // 돌이 깨짐: 망치 표식의 망치가 커지며 들렸다 돌을 내리치고, 맞은 자리에서 금이 퍼져 조각이 망치 반대쪽으로 튄다
      const N = b.C, dx = ev.i % N - ev.from % N, dy = Math.floor(ev.i / N) - Math.floor(ev.from / N), ho = b.g[ev.from], so = b.g[ev.i];
      const sl = ev.sl && so && C.WEAPONS[so.s] ? { sl: 1, id: so.id, s: so.s } : {};   // 석판 각인기의 석판: 돌 대신 석판이 깨지고 틈에서 무기 색 빛이 샌다
      if (RM.matches) m3fx.push({ k: 'slab', i: ev.i, t0: now, d: 220, ...sl });
      else {
        const sd = hash(ev.i * 4.3 + (now % 61)), ti = now + SMASH_HIT, hv = ho && m3vis.get(ho.id);
        m3fx.push({ k: 'swing', i: ev.i, from: ev.from, dx, dy, r: hamRest(hv), t0: now, d: SMASH_HIT + 280 });
        m3fx.push({ k: 'brk', i: ev.i, dx, dy, sd, t0: now, d: SMASH_HIT + 700, ...sl });
        if (sl.sl) for (let k = 0; k < 4; k++) m3fx.push({ k: 'glint', i: ev.i, c: C.WEAPONS[sl.s].color, sd: hash(ev.i * 5.1 + k * 2.7 + (now % 59)), t0: ti + 60 + k * 70, d: 520 });   // 깨진 틈에서 빛 알갱이
        m3fx.push({ k: 'spk', i: ev.i, ox: -dx * 0.55, oy: -dy * 0.55, sd, n: 6, t0: ti, d: 260 });
        for (let k = 0; k < 6; k++) m3fx.push({ k: 'chip', i: ev.i, c: TC.stone, sd: hash(ev.i * 4.3 + k * 2.9 + (now % 61)), t0: ti + 40 + k * 12, d: 480 + 160 * hash(k * 3.7 + ev.i) });
        for (let k = 0; k < 7; k++) m3fx.push({ k: 'dust', i: ev.i, sd: hash(ev.i * 6.7 + k * 1.9 + (now % 71)), t0: ti + k * 18, d: 540 });
      }
    }
    else if (ev.k === 'gold') { for (let k = 0; k < 5; k++) m3fx.push({ k: 'glint', i: ev.i, sd: hash(ev.i * 5.3 + k * 1.9 + (now % 89)), t0: now + k * 80, d: 620 }); }
    else if (ev.k === 'cryst' && !RM.matches) {   // 결정이 돋음: 작은 반짝임 셋 (무기 색)
      const o = b.g[ev.i]; if (o && C.WEAPONS[o.s]) for (let k = 0; k < 3; k++) m3fx.push({ k: 'glint', i: ev.i, c: C.WEAPONS[o.s].color, sd: hash(ev.i * 6.1 + k * 2.3 + (now % 61)), t0: now + 120 + k * 110, d: 520 });
    } else if (ev.k === 'crystEnd' && !RM.matches) {   // 결정이 사라짐: 작은 조각이 떨어지며 옅어진다
      const o = b.g[ev.i]; if (o && C.WEAPONS[o.s]) for (let k = 0; k < 5; k++) m3fx.push({ k: 'chip', i: ev.i, c: C.WEAPONS[o.s].color, sd: hash(ev.i * 4.7 + k * 3.3 + (now % 59)), t0: now + k * 30, d: 560 + 160 * hash(k * 2.1 + ev.i) });
    }
    else if (ev.k === 'rust' && !RM.matches) {   // 부식이 묻음: 번지기 시작한 점에서 방울이 튀어 떨어진다
      const o = b.g[ev.i], id = o ? o.id : 0, ox = (hash(id * 1.31) - 0.5) * 0.9, oy = (hash(id * 2.97) - 0.5) * 0.9;   // m3Rust 의 시작점 (블록 반 너비 단위)
      for (let k = 0; k < 7; k++) m3fx.push({ k: 'spl', i: ev.i, ox, oy, sd: hash(id * 3.3 + k * 2.7 + (now % 83)), t0: now + k * 25, d: 520 + 160 * hash(k * 5.1 + id) });
    } else if (ev.k === 'seal' && !RM.matches) {   // 봉쇄: 사슬이 팽팽해질 때 그 끝이 닿은 가장자리에서 짧은 불티가 튄다
      for (let k = 0; k < 6; k++) { const L = k % 2; m3fx.push({ k: 'snap', i: ev.i, ox: L ? -0.7 : 0.7, oy: L ? 0.7 : -0.7, sd: (L ? 0.5 : 0) + 0.28 * (hash(ev.i * 2.9 + k * 3.1 + (now % 71)) - 0.5), t0: now + (L ? 400 : 240) + k * 8, d: 240 + 120 * hash(k * 4.3 + ev.i) }); }
    } else if (ev.k === 'rustEnd' && !RM.matches) { for (let k = 0; k < 4; k++) m3fx.push({ k: 'fume', i: ev.i, sd: hash(ev.i * 4.1 + k * 3.7 + (now % 79)), t0: now + k * 90, d: 900 }); }
    else if (ev.k === 'ghost' && !RM.matches) {   // 망령이 깃듦: 옅은 빛 알갱이가 둘레에서 블록 쪽으로 모여들며 스민다
      for (let k = 0; k < 7; k++) m3fx.push({ k: 'mote', i: ev.i, sd: hash(ev.i * 3.9 + k * 2.3 + (now % 73)), t0: now + k * 45, d: 650 + 250 * hash(k * 2.7 + ev.i) });
    } else if (ev.k === 'ghostEnd' && !RM.matches) { for (let k = 0; k < 4; k++) m3fx.push({ k: 'fume', i: ev.i, c: TC.ghost, sd: hash(ev.i * 5.3 + k * 2.9 + (now % 67)), t0: now + k * 110, d: 1100 }); }
  }
  b.ev.length = 0;
  if (m3fx.length > 90) m3fx.splice(0, m3fx.length - 90);
}

// 연결: 무기 칸(위)에서 시작해 이어진 같은 종류 블록 사이에 물길을 그린다. 많이 이을수록 물길이 굵고 진해지고, 무늬가 길어지며 공격 속도에 맞춰 빨리 흐른다.
// 칸 바탕에는 빛 물결이 끝 블록에서 무기 쪽으로 올라간다 (공격 속도에 비례해 잦고 빠르다)
const m3ph = [0, 0, 0, 0, 0], m3pp = [0, 0, 0, 0, 0];   // 줄마다 흐름 위치, 물결 위치 (속도가 바뀌어도 튀지 않게 쌓는다)
const hexLum = (h) => { const n = parseInt(h.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };   // 0~255
function m3Pipes(g, S, b, cw, ch, cx, cy, Rb, now, dt) {
  const L = C.pipeLinks(), N = b.C, si = C.sealAt(b), gi = C.ghostAt(b), need = C.pipeP().need;   // need: 무기가 켜지는 연결 수 (굵은 물길이면 3)
  m3lit.clear();
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  L.forEach(([n, cells], k) => {
    if (n < need) return;
    for (const i of cells) m3lit.add(i);
    const col = C.WEAPONS[S.slots[k].type].color, set = new Set(cells), q = 1 - Math.exp(-(n - 1) / 4);
    const dk = hexLum(col) < 110;                 // 밝은 테마의 저격포처럼 어두운 회색 무기: 칸 바탕과 물길이 한 색으로 뭉치지 않게 바탕은 옅게, 물길은 진하게   // q: 1개 0 -> 많이 이을수록 1 에 가까이
    const par = new Map([[k, -1]]), dep = new Map([[k, 0]]), q2 = [k], kid = new Set();   // 무기 쪽(위)으로 흐르는 방향: 무기 칸에서부터 넓혀 간 부모, 무기 칸에서 몇 칸째인지
    while (q2.length) { const i = q2.shift(), c = i % N; for (const j of [i - N, i + N, c > 0 ? i - 1 : -1, c < N - 1 ? i + 1 : -1]) if (j >= 0 && set.has(j) && !par.has(j)) { par.set(j, i); dep.set(j, dep.get(i) + 1); kid.add(i); q2.push(j); } }
    const sl = set.has(si), rate = C.pipeRate(n);  // 봉쇄 블록과 이어진 줄: 흐름이 멈추고 붉다 / 부식 블록과 이어진 줄: 부식이 흘러든다
    if (!sl) { m3ph[k] = (m3ph[k] + dt * 34 * rate) % 1200; m3pp[k] = (m3pp[k] + dt * 0.8 * rate) % 1; }   // 1200 은 무늬 길이 12 의 배수
    const path = () => {                          // 무기에서 끝 블록까지 이어진 선들 (같은 곳에서 시작해 겹치는 마디의 무늬가 맞는다)
      g.beginPath();
      for (const [i] of par) {
        if (kid.has(i)) continue;
        const ln = []; for (let x = i; x >= 0; x = par.get(x)) ln.push(x);
        g.moveTo(cx(k % N), cy(-0.5) - 4);
        for (let m = ln.length - 1; m >= 0; m--) g.lineTo(cx(ln[m] % N), cy(Math.floor(ln[m] / N)));
      }
    };
    for (const i of cells) {                      // 칸 바탕: 많이 이을수록 진하고, 물결이 지나갈 때 밝아진다 (세 칸에 한 물결)
      const x = (m3pp[k] + dep.get(i) / 3) % 1, w = RM.matches ? 0 : Math.pow(0.5 + 0.5 * Math.cos(x * 6.2832), 4);
      m3RR(g, (i % N) * cw + 2, M3TOP + Math.floor(i / N) * ch + 1, cw - 4, ch - 2, 7); g.fillStyle = rgba(col, (0.09 + 0.15 * q + 0.2 * w) * (dk ? 0.45 : 1)); g.fill();
    }
    path();
    if (q > 0.05) { g.strokeStyle = rgba(col, 0.2 * q); g.lineWidth = Rb * (0.5 + 0.55 * q); g.stroke(); }   // 많이 이으면 물길 둘레가 번진다
    g.strokeStyle = rgba(col, dk ? 0.95 : 0.5 + 0.3 * q); g.lineWidth = Rb * (0.28 + 0.3 * q) * (dk ? 1.25 : 1); g.stroke();
    g.strokeStyle = sl ? rgba(AB_COL.lock, 0.95) : cells.some(i => b.g[i].ru > 0) ? rgba(ECOL.corrode, 0.95) : set.has(gi) ? rgba(TC.ghost, 0.95) : 'rgba(255,255,255,.75)';   // 망령 블록과 이어진 줄: 창백한 물길
    g.lineWidth = Rb * (0.12 + 0.1 * q);
    g.setLineDash([2.5 + 5 * q, 9.5 - 5 * q]); g.lineDashOffset = m3ph[k]; g.stroke(); g.setLineDash([]);   // 무기 쪽으로 흐른다. 빠를수록 무늬가 길게 끌린다
    const hz = []; for (const i of cells) { const c = blkKind(b.g[i]); if (c && hz.length < 3) hz.push([i, abCol(c)]); }   // T45: 걸린 블록에서 무기 쪽으로 그 색 맥박
    if (hz.length) m3Pulse(g, hz, par, k, N, cx, cy, Rb, ch, now);
  });
  g.restore();
}
function m3Draw(dt) {
  const S = C.S, b = S && S.m3;
  if (!b || !m3cv || !elB.contains(m3cv) || !m3Shown()) return;
  const N = b.C, R = b.R;
  if (b !== m3b) { m3Reset(); m3b = b; b.g.forEach((x, i) => { if (x) m3vis.set(x.id, { x: i % N, y: Math.floor(i / N), vy: 0 }); }); }   // 새 판: 처음 블록은 제자리에
  const rc = m3cv.getBoundingClientRect(); if (rc.width < 10) return;
  const d = Math.min(2.5, window.devicePixelRatio || 1), pw = Math.round(rc.width * d), ph = Math.round(rc.height * d);
  if (m3cv.width !== pw || m3cv.height !== ph) { m3cv.width = pw; m3cv.height = ph; }
  m3cw = rc.width / N; m3ch = (rc.height - M3TOP) / R;
  const g = m3g, cw = m3cw, ch = m3ch, Rb = Math.min(cw, ch) * 0.36;
  const cx = (x) => (x + 0.5) * cw, cy = (y) => M3TOP + (y + 0.5) * ch;
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, rc.width, rc.height);
  const now = performance.now(), AW = C.AB_WARN, jw = b.jw, sw = b.sw, rm = RM.matches;
  const po = outBoard() ? now - pOut.t0 : -1, OT = outT(), pa = outA();   // 웨이브를 막음: 지난 ms, 물길이 남은 정도
  g.globalAlpha = po < 0 ? 1 : Math.max(0, Math.min(1, (OT.sw - po) / 200));   // 빈 칸 바탕도 끝에 흐려진다 (그 자리에 인벤토리 칸이 떠오른다)
  for (let c = 0; c < N; c++) {                   // 빈 칸 바탕
    for (let r = 0; r < R; r++) {
      m3RR(g, c * cw + 3, M3TOP + r * ch + 2, cw - 6, ch - 4, 6);
      g.fillStyle = theme.v.panel; g.fill(); g.lineWidth = 1; g.strokeStyle = theme.v.line; g.stroke();
    }
  }
  g.globalAlpha = 1;
  if (b.ev.length) m3Ev(b, now);
  if (pa > 0) { g.globalAlpha = pa * pa * (3 - 2 * pa); m3Pipes(g, S, b, cw, ch, cx, cy, Rb, now, dt); g.globalAlpha = 1; }   // 무기와 이어진 블록 아래에 물길
  if (pa >= 1) m3Hook(b, now); else m3hk.clear();   // T45: 걸린 블록을 줄에서 뗌
  m3Help(b, dt, now, pa);
  const dm = m3Demo(now);                        // 손가락 시범 (블록도 손가락을 따라 밀린다)
  const pts = [], glw = [];                      // 망치로 깰 돌의 칸 (망치 표식이 가까운 돌 쪽으로 두드린다), 빛나는 돌
  b.g.forEach((o, i) => { if (o && o.st && (o.pt || o.sv)) pts.push(i); });   // 석판 각인기의 돌도 깬다
  const ht = m3t && !m3t.done && b.g[m3t.i], held = ht && ht.hm && !ht.st ? m3t.i : -1;   // 집어 든 망치 블록
  const bl = abBlink(now), wr = [], gwr = [];   // gwr: 망령 예고 (블록을 따라 움직인다)               // 예고 칸 (교란: 줄, 석화: 칸) [x, y, 너비, 높이, 색, 나타난 정도, 그림, 남은 시간]
  if (jw) for (const r of jw.rows) wr.push([3, M3TOP + r * ch + 1, rc.width - 6, ch - 2, ECOL.jumble, Math.min(1, (AW - jw.t) / 0.2), G_MIX, jw.t]);
  if (jw && jw.cols) for (const q of jw.cols) wr.push([q * cw + 3, M3TOP + 1, cw - 6, ch * R - 2, ECOL.jumble, Math.min(1, (AW - jw.t) / 0.2), G_MIX, jw.t]);
  if (sw) for (const w of sw) wr.push([(w.i % N) * cw + 3, M3TOP + Math.floor(w.i / N) * ch + 1, cw - 6, ch - 2, ECOL.stone, Math.min(1, (AW - w.t) / 0.2), G_ROCK, w.t, w.i]);
  if (pa < 1) for (const q of wr) q[5] *= pa;
  for (const q of wr) m3WarnFill(g, q[0], q[1], q[2], q[3], q[4], bl, q[5]);   // 블록 아래: 깜빡이는 바탕
  let creep = null, cgrow = null;                // 부식이 번질 칸 -> [오는 쪽 x, y, 차오른 정도] / 결정이 돋을 칸 (같은 모양)
  const cgSet = (j, dx, dy, u) => { const q = cgrow && cgrow.get(j); if (!q || q[2] < u) (cgrow || (cgrow = new Map())).set(j, [dx, dy, u]); };
  for (let i = 0; i < b.g.length; i++) {         // 결정 배양기 (T32b): 번지기 전에 이웃 블록의 닿은 쪽 가장자리에서 결정이 먼저 조금 돋는다
    const o = b.g[i]; if (!o || !(o.cy > 0) || o.cy < o.cs + 0.15) continue;
    for (const j of C.cyTo(b, i)) cgSet(j, i % N - j % N, Math.floor(i / N) - Math.floor(j / N), Math.max(0, 1 - o.cs / C.RUST.spread));
  }
  if (b.cyT != null) for (let k = 0; k < C.LANES; k++) {   // 무기 바로 아래 칸: 무기 쪽(위)에서 돋는다
    const w = S.slots[k], o = b.g[k];
    if (w && o && o.s === w.type && !(o.cy > 0.1) && !o.st && !o.rb && o.s !== 'gold' && !(o.ru > 0) && !o.sl && !o.gh && C.stats(w).cryst) cgSet(k, 0, -1, Math.max(0, 1 - b.cyT / C.RUST.spread));
  }
  for (let i = 0; i < b.g.length; i++) {
    const o = b.g[i]; if (!o || !(o.ru > 0) || o.ru < o.rs + 0.15) continue;   // 번지기 전에 사라질 부식은 빼고
    for (const j of C.rustTo(b, i)) { const u = Math.max(0, 1 - o.rs / C.RUST.spread), q = creep && creep.get(j); if (!q || q[2] < u) (creep || (creep = new Map())).set(j, [i % N - j % N, Math.floor(i / N) - Math.floor(j / N), u]); }
  }
  const k = 1 - Math.exp(-dt * 18), seen = new Set();
  g.save(); g.beginPath(); g.rect(0, M3TOP, rc.width, rc.height - M3TOP); g.clip();
  for (let i = 0; i < b.g.length; i++) {
    const o = b.g[i]; if (!o) continue;
    const tx = i % N, ty = Math.floor(i / N);
    let v = m3vis.get(o.id);
    if (!v) {
      if (o.jz) v = { x: tx, y: ty, vy: 0, a0: now + (rm ? 0 : 40 + hash(o.id * 2.3) * 200) };   // 교란으로 새로 생긴 블록: 제자리에서 조금씩 다른 때에 떠오른다
      else v = { x: tx + (o.fx || 0), y: ty + (o.fy || 0), vy: 3 };   // 새 블록: 판 밖(위, 아래, 옆)에서 들어온다
      v.s = o.s; m3vis.set(o.id, v);
    }
    if (v.s !== o.s) { if (o.s === 'gold') { v.ps = v.s; v.gt = now; } v.s = o.s; }   // 황금 블록이 됨
    if (o.st && !v.st) { v.st = 1; v.stt = now; }                                       // 돌로 굳음
    else if (!o.st && v.st) v.st = 0;                                                   // 망치로 깨짐 (깨지는 모습은 m3fx 'slab')
    if (o.ru > 0) { if (!v.rt || v.rx) { v.rt = v.rwt || v.ca > 0 ? now - RW_U * 900 : now; v.rx = 0; } } else if (v.rt && !v.rx) v.rx = now;   // 부식이 묻음 (예고 동안 번진 데서 이어서) / 걷힘
    if (o.ruw > 0 && !o.st && o.s !== 'gold') { if (!v.rwt) v.rwt = now; } else if (v.rwt) v.rwt = 0;   // 부식 예고: 망령 예고처럼 블록에 걸려 블록과 함께 옮겨진다
    if (o.sl > 0) { if (!v.lt || v.lx) { v.lt = now; v.lx = 0; } } else if (v.lt && !v.lx) v.lx = now;   // 봉쇄가 걸림 / 풀림
    if (o.ghw > 0 && !o.st && o.s !== 'gold') { if (!v.wt) v.wt = now; }   // 망령 예고 (T17c): 블록에 걸려 블록과 함께 옮겨진다
    else if (v.wt) { v.wt = 0; if (o.gh > 0 && (!v.ht || v.hx)) { v.ht = now - GW_U * 1000; v.hx = 0; } }   // 예고가 끝나 망령이 깃듦: 예고 동안 차오른 안개에서 이어서
    if (o.gh > 0) { if (!v.ht || v.hx) { v.ht = now; v.hx = 0; } } else if (v.ht && !v.hx) v.hx = now;   // 망령이 깃듦 / 떠남
    v.x += (tx - v.x) * k;
    if (v.y < ty - 0.001) { v.vy = Math.max(v.vy, 3) + 40 * dt; v.y = Math.min(ty, v.y + v.vy * dt); }   // 아래로는 떨어진다
    else { v.y += (ty - v.y) * k; v.vy = 0; }
    seen.add(o.id);
    let x = cx(v.x), y = cy(v.y), R = Rb, al = 1;
    if (v.a0) { const u = Math.max(0, Math.min(1, (now - v.a0) / 280)); al = u; R = Rb * (0.8 + 0.2 * (1 - (1 - u) * (1 - u))); if (u >= 1) v.a0 = 0; }
    if (jw && !o.st && !rm && C.jwHas(b, i)) {   // 바뀔 줄의 블록은 들썩인다 (때가 다가올수록 크게)
      const q = 1 - jw.t / AW; x += Math.sin(now / 52 + o.id * 1.3) * 1.8 * q; y += Math.cos(now / 67 + o.id * 2.1) * 1.3 * q;
    }
    if (v.sh) { const u = (now - v.sh) / 260; if (u >= 1) v.sh = 0; else if (u >= 0) x += Math.sin(u * 22) * 2.6 * (1 - u); }
    let tq = null;
    if (dm && o.id === m3dm.id) { x += m3dm.dx * cw * dm[0]; y += m3dm.dy * ch * dm[0]; if (!rm && dm[0] > 0.01) tq = [0, 0, (m3dm.dx || m3dm.dy * 0.5) * 0.06 * Math.sin(Math.PI * dm[0])]; }
    if (tq) { x += tq[0] * cw; y += tq[1] * ch; }
    if (v.bp) { const u = (now - v.bp) / 280; if (u >= 1) v.bp = 0; else if (u >= 0) { const q = Math.sin(Math.PI * u) * (1 - u); R *= 1 - 0.12 * q; y += 2.2 * q; } }   // 망치가 박힐 때 살짝 눌림
    if (po >= 0) {                               // 웨이브를 막음: 아래 줄부터 조금씩 다른 때에 가라앉으며 흐려진다 (움직임 줄이기: 다 같이 흐려지기만)
      const dl = rm ? 0 : (b.R - 1 - ty) * 45 + hash(o.id * 7.3 + 0.4) * 90, q = Math.max(0, Math.min(1, (po - dl) / (rm ? OT.sw - 40 : 340)));
      if (q >= 1) continue;
      al *= 1 - q * q * (3 - 2 * q);
      if (!rm) { y += q * q * ch * 0.42; x += (hash(o.id * 3.7 + 0.9) - 0.5) * cw * 0.08 * q; R *= 1 - 0.1 * q; }
    }
    if (al <= 0) continue;
    if (tq && tq[2]) { g.save(); g.translate(x, y); g.rotate(tq[2]); g.translate(-x, -y); }
    const gw = v.wt ? Math.min(1, (now - v.wt) / 200) * pa : 0;   // 망령 예고가 나타난 정도
    if (gw > 0) { const wx = x - cw / 2 + 3, wy = y - ch / 2 + 1; m3WarnFill(g, wx, wy, cw - 6, ch - 2, AB_COL.ghost, bl, gw * al); gwr.push([wx, wy, cw - 6, ch - 2, AB_COL.ghost, gw * al, G_GHOST, o.ghw, C.GHOST.warn]); }
    const rw = v.rwt ? Math.min(1, (now - v.rwt) / 200) * pa : 0;   // 부식 예고가 나타난 정도
    if (rw > 0) { const wx = x - cw / 2 + 3, wy = y - ch / 2 + 1; m3WarnFill(g, wx, wy, cw - 6, ch - 2, AB_COL.corr, bl, rw * al); gwr.push([wx, wy, cw - 6, ch - 2, AB_COL.corr, rw * al, G_RUST, o.ruw, C.RUST.warn]); }
    g.globalAlpha = al;
    if (o.st) {
      const u = rm ? 1 : Math.min(1, (now - v.stt) / 420);
      if (u < 1 && !o.sv) { g.globalAlpha = al * (1 - u); if (o.s === 'gold') m3Gold(g, x, y, R, o.id, now); else m3Block(g, x, y, R, o.s); g.globalAlpha = al; }
      if (o.sv) { v.li = (v.li || 0) + ((m3lit.has(i) ? pa : 0) - (v.li || 0)) * Math.min(1, dt * 6); m3Slab(g, x, y, R, o, rm ? 1 : Math.max(0, Math.min(1, (now - v.stt - 250 - 350 * hash(o.id * 3.9)) / 900)), v.li, now); }   // 석판 각인기의 돌: 돌마다 조금씩 다른 때에 새겨진다
      else m3Stone(g, x, y, R * (1.06 - 0.06 * u), o.id, u * (2 - u));
    } else if (o.s === 'gold') {
      const u = v.gt && !rm ? Math.min(1, (now - v.gt) / 560) : 1;
      if (u < 1 && v.ps && v.ps !== 'gold') { g.globalAlpha = al * (1 - u); m3Block(g, x, y, R, v.ps); g.globalAlpha = al * u; }
      m3Gold(g, x, y, R * (1 + 0.1 * Math.sin(Math.PI * u)), o.id, now);
    } else if (o.rb) { v.rb = 1; m3Rubble(g, x, y, R, o.id); }
    else {
      const f = !v.lt ? 0 : !v.lx ? 1 : rm ? 0 : 1 - (now - v.lx) / 520;   // 봉쇄 블록: 사슬이 감기고, 풀리면 빠진다
      if (o.sl > 0) v.lr = o.sl;                  // 일찍 풀려도 남은 시간의 붉은 기운이 한 번에 사라지지 않게
      if (f > 0) m3Seal(g, x, y, R, o.s, rm ? 1 : Math.min(1, (now - v.lt) / 650), f, v.lr || 0);
      else { v.lt = v.lx = 0; m3Block(g, x, y, R, o.s); }
      if (o.sv) { v.li = (v.li || 0) + ((m3lit.has(i) ? pa : 0) - (v.li || 0)) * Math.min(1, dt * 6); m3SlabBroken(g, x, y, R, o, v.li, now); }   // 깬 석판: 조각이 붙어 남고 틈으로 빛이 샌다
    }
    const cq = creep && creep.get(i);
    if (cq) { v.cd = cq; v.ca = 1; } else if (v.ca > 0) v.ca = Math.max(0, v.ca - dt * 2.5);   // 떼어 놓거나 번지면 옅어진다
    if (v.ca > 0 && !o.st && o.s !== 'gold') m3Creep(g, x, y, R, o.id, v.cd, v.cd[2], v.ca * pa, now);
    if (v.rt && !o.st && o.s !== 'gold') {       // 부식 블록: 얼룩이 번지고, 걷힐 때는 옅어진다
      const f = v.rx ? (rm ? 0 : 1 - (now - v.rx) / 700) : 1;
      if (f <= 0) v.rt = v.rx = 0;
      else m3Rust(g, x, y, R, o.id, rm ? 1 : Math.min(1, (now - v.rt) / 900), f, o.ru || 0, now);
    }
    else if (v.rwt && !o.st && o.s !== 'gold') m3Rust(g, x, y, R, o.id, RW_U * Math.max(0, 1 - (o.ruw || 0) / C.RUST.warn), 1, 0, now);   // 예고 동안 얼룩이 조금씩 번진다
    const gq = cgrow && !(o.cy > 0) && cgrow.get(i);   // 결정이 곧 돋을 칸: 옅게 조금씩 (떼어 놓으면 옅어진다)
    if (gq) { v.gd = gq; v.ga = 1; } else if (v.ga > 0 && !(o.cy > 0)) v.ga = Math.max(0, v.ga - dt * 2.5);
    if (o.cy > 0 && !o.st && o.s !== 'gold' && !(o.ru > 0)) {   // 결정 블록: 돋은 쪽에서 이어 자란다
      if (!v.yt || v.yx) {
        let d = v.ga > 0 && v.gd ? v.gd : null;
        if (!d) for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) { const c2 = tx + dx, r2 = ty + dy, p = c2 >= 0 && c2 < N && r2 >= 0 && r2 < b.R && b.g[r2 * N + c2]; if (r2 < 0 || (p && p.s === o.s && p.cy > 0)) { d = [dx, dy, 0]; break; } }
        v.yt = now; v.yx = 0; v.yd = d || [0, -1, 0]; v.yu = v.ga > 0 && v.gd ? CY_U * v.gd[2] : 0; v.ga = 0;
      }
      v.ye = o.s;
      m3Cryst(g, x, y, R, o.id, o.s, v.yd, rm ? 1 : v.yu + (1 - v.yu) * Math.min(1, (now - v.yt) / 550), 1, Math.max(0, Math.min(1, 1 - o.cy / 1.1)), now, !v.lt);
    } else {
      if (v.yt && !v.yx) v.yx = now;
      if (v.yx) { const f = rm ? 0 : 1 - (now - v.yx) / 420; if (f <= 0 || o.st || o.s === 'gold' || o.s !== v.ye) v.yt = v.yx = 0; else m3Cryst(g, x, y, R, o.id, o.s, v.yd, 1, f, 1, now, !v.lt); }
      if (v.ga > 0 && v.gd && !o.st && o.s !== 'gold') m3Cryst(g, x, y, R, o.id, o.s, v.gd, CY_U * v.gd[2], 0.6 * v.ga * pa, 0, now, 0);
    }
    if (v.ht && !o.st && o.s !== 'gold') {       // 망령 블록: 안개가 서서히 덮고, 떠날 때는 위로 흩어지며 옅어진다
      const f = v.hx ? (rm ? 0 : 1 - (now - v.hx) / 800) : 1;
      if (f <= 0) v.ht = v.hx = 0;
      else m3Ghost(g, x, y, R, o.id, rm ? 1 : Math.min(1, (now - v.ht) / 1000), f, o.gh || 0, now);
    } else if (v.wt && !o.st && o.s !== 'gold') m3Ghost(g, x, y, R, o.id, GW_U * Math.max(0, 1 - (o.ghw || 0) / C.GHOST.warn), 1, 0, now);   // 예고 동안 안개가 아래에서 조금씩 스민다
    if (o.st && (o.pt || o.sv)) {                // 망치를 집으면 돌이 빛난다 (바로 옆 돌은 더)
      const f = held < 0 ? 0 : Math.abs(held % N - tx) + Math.abs(Math.floor(held / N) - ty) === 1 ? 1 : 0.55;
      v.hg = (v.hg || 0) + (f - (v.hg || 0)) * Math.min(1, dt * (f > (v.hg || 0) ? 16 : 6));
      if (v.hg > 0.01) glw.push([x, y, R, o.id, v.hg * al * pa]);
    }
    if (o.hm && !o.st) {
      let bd = 1e9, bx = 0, by = 0;               // 가장 가까운 돌 쪽 (블록이 옮겨지면 망치가 천천히 돌아선다)
      for (const j of pts) { const dx = j % N - tx, dy = Math.floor(j / N) - ty, d = dx * dx + dy * dy; if (d < bd) { bd = d; bx = dx; by = dy; } }
      if (!pts.length) v.ax = null; else if (v.ax == null || rm) { v.ax = bx; v.ay = by; } else { const q = Math.min(1, dt * 8), L = Math.hypot(bx, by); v.ax += (bx / L - v.ax) * q; v.ay += (by / L - v.ay) * q; }
      v.hu = (v.hu || 0) + ((held === i ? 1 : 0) - (v.hu || 0)) * Math.min(1, dt * 14);
      const t0 = m3hm.get(o.id) || 0; if (rm || !t0 || now >= t0) m3Hammer(g, x, y, R, o.id, rm || !t0 ? 1 : Math.min(1, (now - t0) / 320), v, v.hu, now);
    }
    if (tq && tq[2]) g.restore();
    g.globalAlpha = 1;
  }
  for (const q of glw) { g.globalAlpha = 1; m3StoneGlow(g, q[0], q[1], q[2], q[3], q[4], now); }   // 이웃 블록 위로 번지게 블록을 다 그린 뒤
  const lk = C.gateLock();                       // 고집 불통: 준비 시간 뒤 판이 잠기면 블록 위에 바탕색이 옅게 덮인다 (예고는 그 위에)
  if (!lk) m3lk = 0; else if (!m3lk) m3lk = now;
  if (m3lk && pa > 0) {                         // 쓸 수 없는 칸과 같은 135도 빗금이 판 전체에 서서히 (블록은 조금 흐려진다)
    const u = pa * (rm ? 1 : Math.min(1, (now - m3lk) / 600)), H3 = rc.height - M3TOP;
    g.globalAlpha = 0.3 * u; g.fillStyle = theme.v.bg; g.fillRect(0, M3TOP, rc.width, H3);
    g.globalAlpha = u; m3Hatch(g, 1, M3TOP, rc.width - 2, H3, rgba(TC.stone, theme.scheme === 'light' ? 0.16 : 0.22)); g.globalAlpha = 1;
  }
  for (const q of wr) {                          // 블록 위: 테두리, 배지, 막대. 굳을 칸은 남은 시간이 줄수록 빗금이 짙어진다
    if (q.length > 8) { const h = Rb * 1.05, x = cx(q[8] % N), y = cy(Math.floor(q[8] / N)); m3Hatch(g, x - h, y - h, h * 2, h * 2, rgba(TC.stone, 0.45 * (1 - q[7] / AW) * q[5])); }
    m3WarnEdge(g, q[0], q[1], q[2], q[3], q[4], bl, q[5], q[6], q[7], now);
  }
  for (const q of gwr) m3WarnEdge(g, q[0], q[1], q[2], q[3], q[4], bl, q[5], q[6], q[7], now, q[8]);
  g.globalAlpha = pa;                            // 웨이브를 막음: 판 위 연출도 함께 꺼진다
  for (let n = m3fx.length - 1; n >= 0; n--) {   // 연출
    const f = m3fx[n], u = (now - f.t0) / f.d;
    if (u >= 1) { m3fx.splice(n, 1); continue; }
    if (u < 0) continue;
    if (f.k === 'ghost') {
      const e = 1 - (1 - u) * (1 - u);
      g.save(); g.translate(cx(f.x + f.dx * e), cy(f.y + f.dy * e)); g.rotate(f.rot * e); g.globalAlpha = Math.pow(1 - u, 1.6);
      if (f.s === 'gold') m3Gold(g, 0, 0, Rb * (1 - 0.3 * e), 0, now); else if (f.rb) m3Rubble(g, 0, 0, Rb * (1 - 0.3 * e), f.rb); else m3Block(g, 0, 0, Rb * (1 - 0.3 * e), f.s);
      g.restore();
    } else if (f.k === 'dust') {
      const a = f.sd * 6.28, d = Rb * (0.6 + 0.9 * u) * (0.7 + 0.6 * hash(f.sd * 9)), x = cx(f.i % N) + Math.cos(a) * d, y = cy(Math.floor(f.i / N)) + Math.sin(a) * d * 0.7 + u * u * Rb * 0.8;
      g.fillStyle = rgba(TC.stone, (hash(f.sd * 3) > 0.5 ? 0.9 : 0.55) * (1 - u)); const z = 1.4 + 2 * hash(f.sd * 5) * (1 - u * 0.5); g.fillRect(x - z / 2, y - z / 2, z, z);
    } else if (f.k === 'spl') {                   // 튀는 방울: 위와 옆으로 튀었다가 떨어지며 옅어진다
      const a = -Math.PI / 2 + (f.sd - 0.5) * 2.6, v = Rb * (1.1 + 0.9 * hash(f.sd * 7)), t = u * 0.9;
      const x = cx(f.i % N) + f.ox * Rb * 1.05 + Math.cos(a) * v * t, y = cy(Math.floor(f.i / N)) + f.oy * Rb * 1.05 + Math.sin(a) * v * t + 2.4 * Rb * t * t;
      g.fillStyle = rgba(ECOL.corrode, 0.85 * (1 - u)); const z = 1.2 + 1.6 * hash(f.sd * 13) * (1 - 0.5 * u);
      g.beginPath(); g.ellipse(x, y, z, z * 1.25, a, 0, Math.PI * 2); g.fill();
    } else if (f.k === 'snap') {                  // 불티: 짧은 선이 밖으로 튀며 짧아지고 옅어진다
      const a = f.sd * 6.28, x0 = cx(f.i % N) + f.ox * Rb * 1.05, y0 = cy(Math.floor(f.i / N)) + f.oy * Rb * 1.05, d0 = Rb * (0.45 + 0.6 * u), d1 = d0 + Rb * (0.35 + 0.3 * hash(f.sd * 7)) * (1 - u);
      g.strokeStyle = rgba(AB_COL.lock, 0.95 * (1 - u)); g.lineWidth = 1.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0 + Math.cos(a) * d0, y0 + Math.sin(a) * d0); g.lineTo(x0 + Math.cos(a) * d1, y0 + Math.sin(a) * d1); g.stroke();
    } else if (f.k === 'fume') {                  // 옅은 김: 커지며 올라가 흩어진다
      const x = cx(f.i % N) + (f.sd - 0.5) * Rb * 1.4 + Math.sin(u * 4 + f.sd * 9) * Rb * 0.15, y = cy(Math.floor(f.i / N)) - u * Rb * 1.1, r = Rb * (0.18 + 0.3 * u) * (0.8 + 0.4 * hash(f.sd * 3));
      g.fillStyle = rgba(f.c || ECOL.corrode, (f.c ? 0.3 : 0.22) * Math.sin(Math.PI * u)); m3Blob(g, x, y, r, f.sd, now, false); g.fill();
    } else if (f.k === 'mote') {                  // 망령 알갱이: 둘레의 흩어진 자리에서 블록 가운데로 휘어 들어오며 작아지고 옅어진다
      const a = f.sd * 6.28 + u * 1.2, d = Rb * (1.5 - 1.2 * u * u) * (0.8 + 0.4 * hash(f.sd * 7)), x = cx(f.i % N) + Math.cos(a) * d, y = cy(Math.floor(f.i / N)) + Math.sin(a) * d * 0.8;
      const z = (1.4 + 1.6 * hash(f.sd * 11)) * (1 - 0.6 * u), al = Math.sin(Math.PI * Math.min(1, u * 1.15));
      g.fillStyle = rgba(TC.ghost, 0.18 * al); g.beginPath(); g.arc(x, y, z * 2.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgba(theme.scheme === 'light' ? TC.ghost : TC.ghostB, 0.85 * al); g.beginPath(); g.arc(x, y, z, 0, Math.PI * 2); g.fill();
    } else if (f.k === 'glint') {
      const x = cx(f.i % N) + (f.sd - 0.5) * Rb * 2, y = cy(Math.floor(f.i / N)) + (hash(f.sd * 7) - 0.5) * Rb * 2 - u * Rb * 0.4;
      m3Star(g, x, y, (2.5 + 3 * hash(f.sd * 11)) * Math.sin(Math.PI * u), f.c ? (theme.scheme === 'light' ? VX.mix(f.c, -0.2) : VX.mix(f.c, 0.5)) : theme.scheme === 'light' ? TC.gold : TC.goldA, 0.9 * Math.sin(Math.PI * u));
    } else if (f.k === 'slab') {                  // 깨지는 돌 (움직임 줄이기: 옅어지기만)
      g.globalAlpha = pa * (1 - u); m3Rock(g, f, Rb, now, cx(f.i % N), cy(Math.floor(f.i / N))); g.globalAlpha = pa;
    } else if (f.k === 'hfly') {                  // 돌에서 튀어나와 돌며 포물선을 그려 망치 블록 귀에 박히는 망치. 지나간 길이 옅게 남는다
      const h = Rb * 1.05, v = m3vis.get(f.id), x0 = cx(f.from % N), y0 = cy(Math.floor(f.from / N)), x1 = (v ? cx(v.x) : cx(f.i % N)) + h * 0.55, y1 = (v ? cy(v.y) : cy(Math.floor(f.i / N))) - h * 0.55;
      const H = Rb * (1.1 + 0.45 * f.dist), S1 = h * 0.47 * 1.6, r1 = hamRest(v), spin = (x1 >= x0 ? 1 : -1) * Math.PI * 2 * (1 + Math.floor(f.dist * 0.6));
      const P = (e) => [x0 + (x1 - x0) * e, y0 + (y1 - y0) * e - Math.sin(Math.PI * e) * H];
      for (let k = 1; k <= 7; k++) {              // 꼬리: 지나온 길을 점점 가늘고 옅게
        const e0 = u - k * 0.03, e1 = u - (k - 1) * 0.03; if (e0 < 0) break;
        const [ax, ay] = P(e0), [bx, by] = P(e1);
        g.strokeStyle = rgba(TC.stone, 0.4 * (1 - k / 8) * Math.min(1, (1 - u) * 6)); g.lineWidth = Math.max(0.6, S1 * 0.22 * (1 - k / 8)); g.lineCap = 'round';
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      }
      const [x, y] = P(u), s = S1 * (0.35 + 0.65 * Math.min(1, u / 0.18)) * (1 + 0.9 * Math.sin(Math.PI * u));
      g.globalAlpha = pa * Math.min(1, u * 6); m3HamDraw(g, x, y, s, r1 - spin * (1 - u)); g.globalAlpha = pa;
    } else if (f.k === 'spk') {                   // 짧은 불티: 가는 선이 밖으로 튀며 짧아지고 옅어진다 (방향과 길이가 조금씩 다르게)
      const v = f.id && m3vis.get(f.id), x0 = (v ? cx(v.x) : cx(f.i % N)) + f.ox * Rb * 1.05, y0 = (v ? cy(v.y) : cy(Math.floor(f.i / N))) + f.oy * Rb * 1.05;
      g.strokeStyle = rgba(theme.scheme === 'light' ? VX.mix(TC.stone, -0.3) : VX.mix(TC.stone, 0.35), 0.9 * (1 - u)); g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath();
      for (let k = 0; k < f.n; k++) {
        const a = (k + 0.5 * hash(f.sd * 7 + k)) / f.n * 6.283 + f.sd * 6.283, d0 = Rb * (0.18 + 0.5 * u), d1 = d0 + Rb * (0.2 + 0.25 * hash(f.sd * 3 + k * 1.7)) * (1 - u);
        g.moveTo(x0 + Math.cos(a) * d0, y0 + Math.sin(a) * d0); g.lineTo(x0 + Math.cos(a) * d1, y0 + Math.sin(a) * d1);
      }
      g.stroke();
    } else if (f.k === 'swing') {                 // 망치 표식의 망치가 커지며 들렸다가 돌을 내리치고, 친 뒤에는 조금 튀어 오르며 옅어진다
      const el = now - f.t0, h = Rb * 1.05, L = Math.hypot(f.dx, f.dy) || 1, ux = f.dx / L, uy = f.dy / L, [r0, sg] = hamPose(ux, uy);
      const S0 = h * 0.47 * 1.6, S1 = Rb * 1.6, hd = (HAM_PV - HAM_HD) / 24 * S1;
      const tx = cx(f.i % N) - ux * h * 0.62, ty = cy(Math.floor(f.i / N)) - uy * h * 0.62;   // 내리치는 자리: 돌의 망치 쪽 가장자리 조금 안
      const px = tx - Math.sin(r0) * hd, py = ty + Math.cos(r0) * hd;                          // 그때 쥐는 곳
      const [gx, gy] = hamGrip(cx(f.from % N) + h * 0.55, cy(Math.floor(f.from / N)) - h * 0.55, S0, f.r);   // 표식 속 망치의 쥐는 곳
      const T1 = SMASH_HIT * 0.6, up = r0 - sg * 1.35;
      let x = px, y = py, s = S1, rot = r0, a = 1;
      if (el < T1) { const p = el / T1, e = 1 - (1 - p) * (1 - p); x = gx + (px - gx) * e; y = gy + (py - gy) * e; s = S0 + (S1 - S0) * e; rot = f.r + (up - f.r) * e; }   // 들어 올림
      else if (el < SMASH_HIT) { const p = (el - T1) / (SMASH_HIT - T1); rot = up + (r0 - up) * p * p; }                                                          // 내리침 (점점 빠르게)
      else { const p = (el - SMASH_HIT) / (f.d - SMASH_HIT); rot = r0 - sg * 0.4 * Math.sin(Math.PI / 2 * Math.min(1, p * 2)); y += p * p * Rb * 0.5; a = 1 - p; s *= 1 - 0.15 * p; }   // 튀어 오르며 옅어짐
      g.globalAlpha = pa * a; m3HamDraw(g, x, y, s, rot, true); g.globalAlpha = pa;
    } else if (f.k === 'brk') {                   // 깨지는 돌: 내리칠 때까지 그대로, 맞은 자리에서 금이 퍼지고 조각이 망치 반대쪽으로 튀어 떨어지며 옅어진다
      const el = now - f.t0, h = Rb * 1.05, hc = f.sl ? Rb * 1.12 : h, sx = cx(f.i % N), sy = cy(Math.floor(f.i / N));   // hc: 조각을 자르는 테 (석판은 블록보다 조금 큼)
      if (el < SMASH_HIT) { m3Rock(g, f, Rb, now, sx, sy); continue; }
      const L = Math.hypot(f.dx, f.dy) || 1, ux = f.dx / L, uy = f.dy / L, ox = sx - ux * h * 0.55, oy = sy - uy * h * 0.55, K = 5, CR = 70, q = el - SMASH_HIT;
      const A = []; for (let k = 0; k <= K; k++) A.push(f.sd * 6.283 + (k + (k < K ? 0.55 * (hash(f.sd * 9 + k * 2.3) - 0.5) : 0)) / K * 6.283);
      const wedge = (k, rr) => { const a0 = A[k], a1 = A[k + 1], am = (a0 + a1) / 2; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(a0) * rr, oy + Math.sin(a0) * rr); g.lineTo(ox + Math.cos(am) * rr, oy + Math.sin(am) * rr); g.lineTo(ox + Math.cos(a1) * rr, oy + Math.sin(a1) * rr); g.closePath(); };
      const ink = theme.scheme === 'light' ? VX.mix(TC.stone, -0.45) : VX.mix(TC.stone, 0.2);
      if (q < CR) {                               // 금이 맞은 자리에서 가장자리로 뻗는다
        m3Rock(g, f, Rb, now, sx, sy);
        g.save(); m3RR(g, sx - hc, sy - hc, hc * 2, hc * 2, 6); g.clip(); g.lineCap = 'round'; g.beginPath();
        for (let k = 0; k < K; k++) { const d = h * 2.4 * (q / CR) * (0.8 + 0.4 * hash(f.sd * 5 + k)); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(A[k]) * d, oy + Math.sin(A[k]) * d); }
        if (f.sl) { g.strokeStyle = rgba(C.WEAPONS[f.s].color, 0.35); g.lineWidth = 5; g.stroke(); }   // 석판: 금에서 무기 색 빛이 샌다
        g.strokeStyle = ink; g.lineWidth = 1.6; g.stroke(); g.restore(); continue;
      }
      const p = (q - CR) / (f.d - SMASH_HIT - CR), fa = Math.pow(1 - p, 1.3);
      for (let k = 0; k < K; k++) {
        const am = (A[k] + A[k + 1]) / 2, mx = Math.cos(am), my = Math.sin(am), sp = Rb * (1.1 + 0.6 * hash(f.sd * 11 + k));
        const dx = (mx * 0.9 + ux * 0.8) * sp * p, dy = (my * 0.9 + uy * 0.8) * sp * p - Rb * 1.1 * p + Rb * 3 * p * p, cxk = ox + mx * h * 0.6, cyk = oy + my * h * 0.6;
        g.save(); g.globalAlpha = pa * fa; g.translate(cxk + dx, cyk + dy); g.rotate((hash(f.sd * 13 + k) - 0.5) * 3.2 * p); g.scale(1 - 0.3 * p, 1 - 0.3 * p); g.translate(-cxk, -cyk);
        wedge(k, h * 3); g.clip(); m3RR(g, sx - hc, sy - hc, hc * 2, hc * 2, 6); g.clip(); m3Rock(g, f, Rb, now, sx, sy);
        g.beginPath(); for (const a of [A[k], A[k + 1]]) { g.moveTo(ox, oy); g.lineTo(ox + Math.cos(a) * h * 3, oy + Math.sin(a) * h * 3); }   // 깨진 면
        g.strokeStyle = ink; g.lineWidth = 2.6; g.stroke(); g.restore();
      }
      g.globalAlpha = pa;
    } else if (f.k === 'unh') {                   // T45: 걸린 블록을 줄에서 뗌
      const v = m3vis.get(f.id); m3Unhook(g, f, u, v ? cx(v.x) : cx(f.i % N), v ? cy(v.y) : cy(Math.floor(f.i / N)), Rb, now);
    } else if (f.k === 'chip') {                  // 결정 조각: 가장자리에서 떨어지며 돌고 옅어진다
      const a = f.sd * 6.28, x = cx(f.i % N) + Math.cos(a) * Rb * 0.7 + Math.cos(a) * Rb * 0.3 * u, y = cy(Math.floor(f.i / N)) + Math.sin(a) * Rb * 0.6 + 1.6 * Rb * u * u, z = (2.2 + 1.8 * hash(f.sd * 7)) * (1 - 0.4 * u), r = a + u * 5;
      g.beginPath(); g.moveTo(x + Math.cos(r) * z * 1.5, y + Math.sin(r) * z * 1.5); g.lineTo(x - Math.sin(r) * z * 0.6, y + Math.cos(r) * z * 0.6); g.lineTo(x - Math.cos(r) * z * 1.5, y - Math.sin(r) * z * 1.5); g.lineTo(x + Math.sin(r) * z * 0.6, y - Math.cos(r) * z * 0.6); g.closePath();
      g.fillStyle = rgba(f.c, 0.35 * (1 - u)); g.fill(); g.lineWidth = 1; g.strokeStyle = rgba(f.c, 0.9 * (1 - u)); g.stroke();
    }
  }
  if (dm) { const v = m3vis.get(m3dm.id); if (v) { g.globalAlpha = pa; m3Finger(g, cx(v.x), cy(v.y), m3dm.dx * cw * dm[4], m3dm.dy * ch * dm[4], dm, ch); } }
  g.restore(); g.globalAlpha = 1;
  for (const id of m3vis.keys()) if (!seen.has(id)) m3vis.delete(id);
  for (const id of m3hm.keys()) if (!seen.has(id)) m3hm.delete(id);
}

/* ---------- 대처가 필요한 보스 블록 알리기 (T45) ----------
   ① 보스가 판의 블록에 능력을 걸면(core 'cast') 보스 몸에서 그 색 빛줄기가 무기 칸 사이로 내려와 그 블록에 꽂힌다 (전장 밖까지 가므로 겹 캔버스 aimCv 에 화면 좌표로)
   ② 무기와 이어진 부식·봉쇄·망령 블록에서 무기까지 물길을 따라 그 색 빛이 무기 쪽으로 맥박친다(m3Pulse). 블록을 옮겨 줄에서 떼면 "탁" 풀리는 작은 연출(m3Hook, fx 'unh')
   ③ 그냥 두면 BTIP.demo 초 뒤 손가락 시범(꾹 누르기 시범과 같은 손가락)이 그 블록을 민다 (블록만 기울이는 예고는 '왜 움직이지?'로 읽혀 뺌, 사용자 2026-12-16).
      석화체 돌은 줄을 막고 있고 망치 블록이 있을 때만, 손가락은 망치를 돌 쪽으로. 설정 `블록 대처 시범`(opts.blkTip)으로 끈다 */
const BTIP = { demo: 4, again: 12, idle: 15, T: 1.6, n: 2, beam: 340, beamD: 640 };   // 초 / 시범 한 번 길이(초)와 횟수 / 빛줄기 날아가는 ms, 전체 ms
const castFx = [];                                 // 빛줄기 {c, id, i, x, y, t0, sd}
const m3hk = new Map();                            // 걸린 블록 id -> 지난 프레임에 무기와 이어져 있었는지
const m3nd = new Map();                            // 대처할 일 key -> 처음 본 때 (점검용)
const m3ep = { t: 0, dn: 0, idle: 0 };             // 그냥 둔 시간(초)·다음 시범 때(초)·대처할 일이 없던 시간(초). 블록이 사라져도 이어지고(봉쇄·망령은 시범 전에 끝남),
                                                   // 사람이 풀거나(풀림·돌 깸) BTIP.idle 초 동안 대처할 일이 없으면 처음부터
let m3sw = 0, m3ndAt = 0, m3ndL = [], m3dm = null; // 마지막으로 블록을 옮긴 때 / 대처할 일 목록을 다시 센 때, 목록 / 손가락 시범 {key, id, dx, dy, t0, kill}
function abCol(c) {                                // 능력 색 (판 그림과 같은 색)
  const light = theme.scheme === 'light';
  return c === 'sl' ? AB_COL.lock : c === 'gh' ? (light ? TC.ghost : TC.ghostB) : c === 'ru' ? ECOL.corrode : ECOL.stone;
}
function blkKind(o) { return !o ? null : o.sl > 0 ? 'sl' : o.gh > 0 ? 'gh' : o.ru > 0 ? 'ru' : null; }
function blkReset() { castFx.length = 0; m3hk.clear(); m3nd.clear(); m3ndL = []; m3dm = null; m3ep.t = 0; }
// ① 빛줄기: 보스 → 무기 칸 사이 틈 → 블록. 머리가 점점 빨라지며 내려오고 꼬리가 옅게 끌리며, 닿으면 블록에서 빛이 번지고 불티가 튄다. 지나온 길이 잠깐 옅게 남는다
function castPts(f, ar, fr) {
  const b = C.S && C.S.m3; if (!b || !m3cv || !elB.contains(m3cv)) return null;
  const mr = m3cv.getBoundingClientRect(), wr = $('#weapons').getBoundingClientRect(); if (mr.width < 10) return null;
  const N = b.C, v = f.c !== 'st' && m3vis.get(f.id), bx = v ? v.x : f.i % N, by = v ? v.y : Math.floor(f.i / N);
  const sx = fr.left - ar.left + f.x * sc, sy = Math.max(fr.top - ar.top + 14, fr.top - ar.top + f.y * sc);
  const ex = mr.left - ar.left + (bx + 0.5) * m3cw, ey = mr.top - ar.top + M3TOP + (by + 0.5) * m3ch;
  const c0 = Math.floor(bx + 0.5), ks = [c0, c0 + 1].filter(k => k > 0 && k < N);   // 그 블록 열의 양옆 틈 (바깥 가장자리는 빼고)
  const gk = ks.reduce((a, k) => Math.abs(mr.left - ar.left + k * m3cw - sx) < Math.abs(mr.left - ar.left + a * m3cw - sx) ? k : a, ks[0]);
  const gx = mr.left - ar.left + gk * m3cw, gy = wr.height > 4 ? wr.top - ar.top + wr.height * 0.5 : mr.top - ar.top - 8;
  const P = [], herm = (p0, p1, t0, t1, n, from) => {
    for (let j = from; j <= n; j++) {
      const s = j / n, s2 = s * s, s3 = s2 * s, h1 = 2 * s3 - 3 * s2 + 1, h2 = -2 * s3 + 3 * s2, h3 = s3 - 2 * s2 + s, h4 = s3 - s2;
      P.push([h1 * p0[0] + h2 * p1[0] + h3 * t0[0] + h4 * t1[0], h1 * p0[1] + h2 * p1[1] + h3 * t0[1] + h4 * t1[1]]);
    }
  };
  const L1 = Math.max(40, gy - sy), L2 = Math.max(20, ey - gy);
  herm([sx, sy], [gx, gy], [0, L1 * 0.7], [0, L1 * 1.1], 26, 0);
  herm([gx, gy], [ex, ey], [0, L2 * 1.3], [(ex - gx) * 1.6, L2 * 0.5], 14, 1);
  const D = [0]; for (let j = 1; j < P.length; j++) D.push(D[j - 1] + Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]));
  for (let j = 1; j < P.length - 1; j++) {         // 자리마다 조금씩 흔들린 길 (양 끝은 그대로)
    const a = Math.atan2(P[j + 1][1] - P[j - 1][1], P[j + 1][0] - P[j - 1][0]), w = (Math.sin(D[j] / 23 + f.sd * 6.3) * 1.7 + Math.sin(D[j] / 8.5 + f.sd * 13) * 0.6) * Math.min(1, j / 4, (P.length - 1 - j) / 4);
    P[j][0] -= Math.sin(a) * w; P[j][1] += Math.cos(a) * w;
  }
  return { P, D, L: D[D.length - 1], sx, sy, ex, ey, R: Math.min(m3cw, m3ch) * 0.38 };
}
function drawCasts(g, ar, fr, now) {
  const light = theme.scheme === 'light', rm = RM.matches;
  for (let n = castFx.length - 1; n >= 0; n--) {
    const f = castFx[n], el = now - f.t0;
    if (el >= BTIP.beamD || outBoard() || !m3Shown()) { castFx.splice(n, 1); continue; }
    const Q = castPts(f, ar, fr); if (!Q) continue;
    const { P, D, L } = Q, col = abCol(f.c), core = light ? VX.mix(col, -0.3) : VX.mix(col, 0.55);
    const at = (s) => { s = Math.max(0, Math.min(L, s)); let j = 1; while (j < D.length - 1 && D[j] < s) j++; const q = (s - D[j - 1]) / (D[j] - D[j - 1] || 1); return [P[j - 1][0] + (P[j][0] - P[j - 1][0]) * q, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * q]; };
    const T = BTIP.beam, p = Math.min(1, el / T), hs = (rm ? 1 : p * p * (3 - 2 * p) * 0.35 + p * p * 0.65) * L, af = el < T ? 1 : 1 - (el - T) / (BTIP.beamD - T);
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    if (rm) {                                      // 움직임 줄이기: 길 전체가 옅게 떴다 사라진다
      g.beginPath(); P.forEach((q, j) => j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]));
      g.strokeStyle = rgba(col, 0.25 * (1 - el / BTIP.beamD)); g.lineWidth = 5; g.stroke(); g.strokeStyle = rgba(core, 0.6 * (1 - el / BTIP.beamD)); g.lineWidth = 1.6; g.stroke();
    } else {
      if (hs > 4) {                                // 지나온 길: 옅게 남았다가 가라앉는다
        g.beginPath(); for (let j = 0; j < P.length && D[j] <= hs; j++) j ? g.lineTo(P[j][0], P[j][1]) : g.moveTo(P[j][0], P[j][1]);
        const h = at(hs); g.lineTo(h[0], h[1]); g.strokeStyle = rgba(col, (light ? 0.3 : 0.2) * af); g.lineWidth = 1.6; g.stroke();
      }
      const tl = Math.max(60, L * 0.32) * (el < T ? 1 : Math.max(0, 1 - (el - T) / 240)), s0 = hs - tl, K = 14;   // 꼬리: 머리 쪽이 굵고 진하다. 닿은 뒤에는 꼬리가 머리로 빨려 든다
      if (tl > 1) for (let k = 0; k < K; k++) {
        const a = s0 + tl * k / K, b2 = s0 + tl * (k + 1) / K; if (b2 <= 0) continue;
        const q = (k + 1) / K, A = at(a), B = at(b2);
        g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]);
        g.strokeStyle = rgba(col, (light ? 0.3 : 0.26) * q); g.lineWidth = 2.5 + 8 * q; g.stroke();
        g.strokeStyle = rgba(core, 0.95 * Math.pow(q, 1.4)); g.lineWidth = 1 + 2.4 * q; g.stroke();
      }
      if (el < T) {                                // 머리
        const h = at(hs), r = 13 + 3 * Math.sin(el / 40 + f.sd * 9), gr = g.createRadialGradient(h[0], h[1], 0, h[0], h[1], r);
        gr.addColorStop(0, rgba(core, 0.9)); gr.addColorStop(0.35, rgba(col, 0.45)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(h[0] - r, h[1] - r, r * 2, r * 2);
      }
      if (el < 260) {                              // 보스 몸에서 빛이 일었다 사라진다
        const u = el / 260, r = 14 + 16 * u, gr = g.createRadialGradient(Q.sx, Q.sy, 0, Q.sx, Q.sy, r);
        gr.addColorStop(0, rgba(col, 0.5 * (1 - u))); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(Q.sx - r, Q.sy - r, r * 2, r * 2);
      }
    }
    if (el >= T) {                                 // 꽂힘: 블록에서 빛이 번지고, 불티가 흩어진다
      const u = Math.min(1, (el - T) / (BTIP.beamD - T)), R = Q.R, r = R * (0.9 + 1.1 * Math.sqrt(u)), gr = g.createRadialGradient(Q.ex, Q.ey, 0, Q.ex, Q.ey, r);
      gr.addColorStop(0, rgba(core, 0.6 * (1 - u))); gr.addColorStop(0.45, rgba(col, 0.4 * (1 - u))); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(Q.ex - r, Q.ey - r, r * 2, r * 2);
      if (!rm) { g.strokeStyle = rgba(core, 0.85 * (1 - u)); g.lineWidth = 1.3; g.beginPath();
        for (let k = 0; k < 6; k++) { const a = (k + 0.6 * hash(f.sd * 7 + k)) / 6 * 6.283 + f.sd * 6.283, d0 = R * (0.35 + 0.9 * u), d1 = d0 + R * (0.25 + 0.3 * hash(f.sd * 3 + k)) * (1 - u); g.moveTo(Q.ex + Math.cos(a) * d0, Q.ey + Math.sin(a) * d0); g.lineTo(Q.ex + Math.cos(a) * d1, Q.ey + Math.sin(a) * d1); }
        g.stroke(); }
    }
    g.restore();
  }
}
// ② 물길 맥박: 블록(원인)에서 무기(결과) 쪽으로 그 색 빛이 물길을 따라 올라간다. hz: [[칸, 색]], par: 무기 쪽 부모
function m3Pulse(g, hz, par, k, N, cx, cy, Rb, ch, now) {
  const rm = RM.matches;
  for (const [i, col] of hz) {
    const P = []; for (let x = i; x >= 0; x = par.get(x)) P.push([cx(x % N), cy(Math.floor(x / N))]);
    P.push([cx(k % N), cy(-0.5) - 4]);
    const D = [0]; for (let j = 1; j < P.length; j++) D.push(D[j - 1] + Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]));
    const L = D[D.length - 1]; if (L < 1) continue;
    const at = (s) => { s = Math.max(0, Math.min(L, s)); let j = 1; while (j < D.length - 1 && D[j] < s) j++; const q = (s - D[j - 1]) / (D[j] - D[j - 1] || 1); return [P[j - 1][0] + (P[j][0] - P[j - 1][0]) * q, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * q]; };
    if (rm) { g.beginPath(); P.forEach((q, j) => j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.strokeStyle = rgba(col, 0.35); g.lineWidth = Rb * 0.5; g.stroke(); continue; }
    const len = ch * 0.95, T = 1000 + 160 * P.length, u = ((now + hash(i * 3.3 + k) * T) % T) / T, hs = u * (L + len * 0.6), K = 8;
    const fa = Math.min(1, u * 6) * Math.min(1, (1 - u) * 5);
    for (let m = 0; m < K; m++) {
      const a = hs - len + len * m / K, b2 = hs - len + len * (m + 1) / K; if (b2 <= 0 || a >= L) continue;
      const q = (m + 1) / K, A = at(a), B = at(b2);
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]);
      g.strokeStyle = rgba(col, 0.3 * q * fa); g.lineWidth = Rb * (0.3 + 0.4 * q); g.stroke();
      g.strokeStyle = rgba(col, 0.95 * q * q * fa); g.lineWidth = Rb * (0.1 + 0.14 * q); g.stroke();
    }
    if (hs < L + 2) { const h = at(hs), r = Rb * 0.55, gr = g.createRadialGradient(h[0], h[1], 0, h[0], h[1], r); gr.addColorStop(0, rgba(col, 0.45 * fa)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(h[0] - r, h[1] - r, r * 2, r * 2); }
  }
}
// ② 풀림: 무기와 이어져 있던 부식·봉쇄·망령 블록을 사람이 옮겨 줄에서 떼면 "탁" (보스가 끝내거나 다른 일로 떨어진 것은 조용히)
function m3Hook(b, now) {
  const seen = new Set(); let hit = false;
  b.g.forEach((o, i) => {
    const c = blkKind(o); if (!c) return;
    seen.add(o.id); const on = m3lit.has(i);
    if (m3hk.get(o.id) && !on && now - m3sw < 450) { hit = true; m3fx.push({ k: 'unh', c, id: o.id, i, sd: hash(o.id * 2.7 + (now % 67)), t0: now, d: c === 'gh' ? 760 : 620 }); }
    m3hk.set(o.id, on);
  });
  for (const id of m3hk.keys()) if (!seen.has(id)) m3hk.delete(id);
  if (hit) { Snd.play('unhook'); m3ep.t = 0; }   // 사람이 풀었다: 시범 시계도 처음부터
}
function m3Unhook(g, f, u, x, y, Rb, now) {      // 풀리는 연출 하나 (블록을 따라 움직인다)
  const col = abCol(f.c), light = theme.scheme === 'light', rm = RM.matches;
  const r = Rb * (1 + 0.5 * u), gr = g.createRadialGradient(x, y, 0, x, y, r * 1.2);   // 블록에서 잠깐 빛이 번졌다 걷힌다
  gr.addColorStop(0, rgba(col, 0.3 * (1 - u) * (1 - u))); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  if (rm) return;
  if (f.c === 'sl') {                             // 봉쇄: 끊긴 사슬 고리 셋이 튀어 올랐다 떨어지며 돌고, 끊긴 자리에 불티
    const mt = steel();
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k - 1) * 0.95 + (hash(f.sd * 5 + k) - 0.5) * 0.5, v = Rb * (1.3 + 0.6 * hash(f.sd * 7 + k)), t = u * 0.85;
      const px = x + Math.cos(a) * v * t, py = y - Rb * 0.2 + Math.sin(a) * v * t + 2.6 * Rb * t * t, rot = (k - 1) * 0.6 + (hash(f.sd * 3 + k) - 0.5) * 6 * u;
      g.save(); g.translate(px, py); g.rotate(rot); g.globalAlpha *= Math.min(1, (1 - u) * 2);
      m3RR(g, -Rb * 0.22, -Rb * 0.13, Rb * 0.44, Rb * 0.26, Rb * 0.13); g.lineWidth = 1.8; g.strokeStyle = mt; g.stroke(); g.restore();
    }
    g.strokeStyle = rgba(AB_COL.lock, 0.9 * (1 - u)); g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath();
    for (let k = 0; k < 5; k++) { const a = f.sd * 6.28 + k * 1.26, d0 = Rb * (0.3 + 0.7 * u), d1 = d0 + Rb * 0.3 * (1 - u); g.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0); g.lineTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1); }
    g.stroke();
  } else if (f.c === 'gh') {                      // 망령: 블록에서 옅은 빛 알갱이가 흩어져 올라간다 (깃들 때의 반대)
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (hash(f.sd * 9 + k) - 0.5) * 2.6, d = Rb * (0.3 + 1.3 * (1 - (1 - u) * (1 - u))) * (0.7 + 0.5 * hash(f.sd * 4 + k));
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.9 - u * Rb * 0.5, z = (1.3 + 1.5 * hash(f.sd * 11 + k)) * (1 - 0.4 * u), al = Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.08));
      g.fillStyle = rgba(TC.ghost, 0.2 * al); g.beginPath(); g.arc(px, py, z * 2.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgba(light ? TC.ghost : TC.ghostB, 0.85 * al); g.beginPath(); g.arc(px, py, z, 0, Math.PI * 2); g.fill();
    }
  } else {                                        // 부식: 얼룩 방울이 털려 튀었다 떨어진다
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (hash(f.sd * 6 + k) - 0.5) * 2.8, v = Rb * (1.2 + 0.8 * hash(f.sd * 7 + k)), t = u * 0.9;
      const px = x + Math.cos(a) * v * t, py = y + Math.sin(a) * v * t + 2.4 * Rb * t * t, z = 1.2 + 1.5 * hash(f.sd * 13 + k) * (1 - 0.5 * u);
      g.fillStyle = rgba(ECOL.corrode, 0.85 * (1 - u)); g.beginPath(); g.ellipse(px, py, z, z * 1.25, a, 0, Math.PI * 2); g.fill();
    }
  }
}
// ③ 대처할 일: 무기와 이어진 부식·봉쇄·망령 블록, 줄을 막고 있는 석화체 돌(망치 블록이 있을 때)
function m3Probs(b) {
  const out = [], N = b.C, need = C.pipeP().need;
  b.g.forEach((o, i) => { const c = blkKind(o); if (c && m3lit.has(i)) out.push({ key: 'b' + o.id, i, c }); });
  if (b.g.some(o => o && o.hm && !o.st)) b.g.forEach((o, i) => {
    if (!o || !o.st || !o.pt) return;
    const g2 = b.g.slice(); g2[i] = { s: o.s, id: o.id, sv: o.svx || undefined };
    if (C.pipeLinks({ C: N, R: b.R, g: g2 }).some(([n, cells]) => n >= need && cells.indexOf(i) >= 0)) out.push({ key: 's' + o.id, i, c: 'st' });
  });
  return out;
}
// 고칠 한 수: {from, dx, dy}. 걸린 블록은 옮기면 줄에서 떨어지는 쪽(그래도 이어지면 덜 잃는 쪽), 돌은 가장 가까운 망치를 돌 쪽으로 한 칸
function m3Fix(b, p) {
  const N = b.C, R = b.R, need = C.pipeP().need, nb = (i) => { const r = Math.floor(i / N), c = i % N; return [[0, -1, r > 0], [0, 1, r < R - 1], [-1, 0, c > 0], [1, 0, c < N - 1]].filter(q => q[2]).map(q => [i + q[0] + q[1] * N, q[0], q[1]]); };
  if (p.c === 'st') {
    let h = -1, hd = 1e9;
    b.g.forEach((o, i) => { if (o && o.hm && !o.st) { const d = Math.abs(i % N - p.i % N) + Math.abs(Math.floor(i / N) - Math.floor(p.i / N)); if (d < hd) { hd = d; h = i; } } });
    if (h < 0) return null;
    let best = null, bd = 1e9;
    for (const [j, dx, dy] of nb(h)) {           // 돌에 가까워지는 수 가운데 이어진 줄을 덜 끊는 쪽
      const o = b.g[j]; if (!o || (o.st && j !== p.i)) continue;
      let lit = 0;
      if (j !== p.i) { const g2 = b.g.slice(); g2[j] = b.g[h]; g2[h] = o; for (const [n] of C.pipeLinks({ C: N, R, g: g2 })) if (n >= need) lit += n; }
      const d = (Math.abs(j % N - p.i % N) + Math.abs(Math.floor(j / N) - Math.floor(p.i / N))) * 100 - lit + (dy ? 0.1 : 0);
      if (d < bd) { bd = d; best = { from: h, dx, dy }; }
    }
    return best;
  }
  let best = null, bc = 1e9;                     // 걸린 블록 모두에서 한 칸씩 옮겨 보고, 무기와 이어진 채 남는 걸린 블록이 가장 적은 수 (같으면 이음을 덜 잃는 쪽, 가로)
  b.g.forEach((q, i) => {
    if (!blkKind(q) || !m3lit.has(i)) return;
    for (const [j, dx, dy] of nb(i)) {
      const o = b.g[j]; if (!o || o.st) continue;
      const g2 = b.g.slice(); g2[j] = q; g2[i] = o;
      let hurt = 0, lit = 0;
      for (const [n, cells] of C.pipeLinks({ C: N, R, g: g2 })) if (n >= need) { lit += n; for (const x of cells) if (blkKind(g2[x])) hurt++; }
      const cost = hurt * 1000 - lit + (dy ? 0.5 : 0) + (i === p.i ? 0 : 0.2);
      if (cost < bc) { bc = cost; best = { from: i, dx, dy }; }
    }
  });
  return best;
}
function m3Help(b, dt, now, pa) {
  const E = m3ep;
  if (!opts.blkTip || !m3Can() || pa < 1 || C.gateLock()) { m3nd.clear(); m3ndL = []; E.t = 0; if (m3dm && !m3dm.kill) m3dm.kill = now; return; }
  if (now - m3ndAt > 250) {
    m3ndAt = now; m3ndL = m3Probs(b);
    const ks = new Set(m3ndL.map(p => p.key));
    for (const k of m3nd.keys()) if (!ks.has(k)) m3nd.delete(k);
    for (const p of m3ndL) if (!m3nd.has(p.key)) m3nd.set(p.key, now);
    if (!m3ndL.length && m3dm && !m3dm.kill) m3dm.kill = now;   // 다 풀리면 시범도 걷힌다
  }
  if (m3t) { if (m3dm && !m3dm.kill) m3dm.kill = now; return; }       // 손가락이 판에 닿아 있는 동안은 시계도 멈춘다
  if (!m3ndL.length) { if ((E.idle += dt) > BTIP.idle) E.t = 0; return; }
  E.idle = 0;
  if (!E.t) E.dn = BTIP.demo;
  E.t += dt;
  if (m3dm) return;
  const top = m3ndL.find(p => p.c !== 'st') || m3ndL[0];   // 걸린 블록이 먼저, 없으면 돌
  if (E.t >= E.dn) {
    E.dn = E.t + BTIP.again; const mv = m3Fix(b, top), o = mv && b.g[mv.from];
    if (o) m3dm = { key: top.key, id: o.id, dx: mv.dx, dy: mv.dy, t0: now, kill: 0 };
  }
}
// 손가락 시범: 한 번에 손가락이 내려와 블록을 누르고 옮길 쪽으로 반 칸 끌었다가 놓는다(블록은 제자리로 돌아온다). BTIP.n 번
function m3Demo(now) {                           // 지금 시범의 [블록 밀림(칸), 손가락 진하기, 눌림, 손가락 높이(px), 끈 거리(칸)], 없으면 null
  const d = m3dm; if (!d) return null;
  const T = BTIP.T * 1000, el = now - d.t0, c = Math.floor(el / T), v = (el - c * T) / 1000;
  const ka = d.kill ? Math.max(0, 1 - (now - d.kill) / 200) : 1;
  if (c >= BTIP.n || ka <= 0) { m3dm = null; return null; }
  const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, rm = RM.matches;
  let al, pr = 0, dy = 0, m = 0, tr = 0;
  if (v < 0.3) { const e = 1 - Math.pow(1 - v / 0.3, 3); al = e; dy = -16 * (1 - e); }
  else if (v < 0.4) { al = 1; pr = sm((v - 0.3) / 0.08); }
  else if (v < 1.0) { al = 1; pr = 1; m = sm((v - 0.4) / 0.6); tr = m; }
  else if (v < 1.12) { al = 1; pr = 1 - sm((v - 1.0) / 0.1); m = 1; tr = 1; }
  else { const e = sm((v - 1.12) / 0.4); al = 1 - e; dy = -14 * e; m = 1 - e; tr = 1; }
  const back = v < 1.12 ? m : 1 - sm((v - 1.12) / 0.3);   // 블록: 놓으면 제자리로
  if (rm) return [0, al * ka, pr, 0, 0.5];
  return [0.5 * back * ka, al * ka, pr, dy, 0.5 * (v < 1.12 ? m : 1) * tr];
}
const fgImg = {};
function fingerImg() {                            // 꾹 누르기 시범의 손가락 그림 (테마마다 한 번, 위쪽은 옅어진다)
  const k = theme.id; if (k in fgImg) return fgImg[k];
  fgImg[k] = null;
  const svg = FINGER.replace(/var\(--panel\)/g, theme.v.panel).replace(/var\(--ink\)/g, theme.v.ink)
    .replace(/(<svg[^>]*>)/, '$1<defs><linearGradient id="fgm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".38" stop-color="#fff"/></linearGradient><mask id="fgk"><rect width="30" height="66" fill="url(#fgm)"/></mask></defs><g mask="url(#fgk)">')
    .replace('</svg>', '</g></svg>');
  loadSvgImg(svg).then(im => { fgImg[k] = im; });
  return null;
}
function m3Finger(g, x0, y0, ox, oy, st, ch) {   // (x0, y0): 누를 블록 가운데, (ox, oy): 끈 거리(px). st: m3Demo 값
  const im = fingerImg(); const [, al, pr, dy] = st; if (al <= 0.01) return;
  const tx = x0 + ox, ty = y0 + oy, s = ch * 1.25 / 66;
  if (Math.hypot(ox, oy) > 2) {                   // 끈 자리: 옅은 자국
    const gr = g.createLinearGradient(x0, y0, tx, ty); gr.addColorStop(0, rgba(theme.v.ink, 0)); gr.addColorStop(1, rgba(theme.v.ink, 0.22 * al));
    g.strokeStyle = gr; g.lineWidth = ch * 0.16; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(tx, ty); g.stroke();
  }
  if (pr > 0.01 && !RM.matches) { const r = ch * 0.42 * (0.6 + 0.4 * pr), gr = g.createRadialGradient(tx, ty, 0, tx, ty, r); gr.addColorStop(0, rgba(theme.v.accent || theme.v.ink, 0.32 * pr * al)); gr.addColorStop(1, rgba(theme.v.accent || theme.v.ink, 0)); g.fillStyle = gr; g.fillRect(tx - r, ty - r, r * 2, r * 2); }
  if (!im) return;
  g.save(); g.globalAlpha *= al; g.translate(tx, ty + dy + 2 * pr); g.rotate(0.42); g.scale(s * (1 - 0.04 * pr), s * (1 - 0.04 * pr));
  g.drawImage(im, -15, -55, 30, 66); g.restore();
}

/* ---------- 진행 ---------- */
let last = 0, acc = 0, lightAt = 0;
// 기지 피해 (T17h): 화면 가장자리에 붉은 기운이 번졌다 사라진다(피해가 최대 체력에 비해 클수록 진하고 오래). 체력이 낮으면 옅게 맥박.
// 화면 전체를 덮는 덧층 셋(가장자리 테, 안쪽으로 번지는 얼룩, 맥박). 매 프레임 투명도와 크기만 바꾸고 무늬는 맞을 때만 새로 짠다
const hurtEl = document.createElement('div'); hurtEl.id = 'hurt'; hurtEl.hidden = true; hurtEl.setAttribute('aria-hidden', 'true');
hurtEl.innerHTML = '<i></i><i></i><i></i>'; $('#app').appendChild(hurtEl);
const [hrRim, hrBlot, hrBeat] = hurtEl.children;
const HURT = { k: 0.07, low: 0.3 };         // 피해 비율 k 에서 세기 약 0.7, 체력이 low 아래면 맥박
const hr = { env: 0, env2: 0, tau: 0.3, rim: 0, blot: 0, sc: 1, low: 0, at: 0, n: 0, th: '', o: ['', '', ''], s: '' };
function hurtI(n) { const S = C.S; return 0.22 + 0.78 * (1 - Math.exp(-(n / Math.max(1, S ? S.maxHp : 100)) / HURT.k)); }   // 한 번 맞은 세기 0.22~1
function hurtCol() { return theme.scheme === 'light' ? '206,22,44' : '255,44,64'; }
function hurtPaint() {                       // 무늬: 가장자리 테는 가운데가 조금 어긋난 비네트, 얼룩은 둘레의 여러 자리에서 크기가 제각각인 번짐
  const c = hurtCol(), n = ++hr.n, h = (i) => hash(n * 7.31 + i * 3.7);
  hrRim.style.background = `radial-gradient(ellipse farthest-corner at ${48 + 4 * h(1)}% ${47 + 6 * h(2)}%, rgba(${c},0) 52%, rgba(${c},.1) 68%, rgba(${c},.34) 85%, rgba(${c},.6) 100%)`;
  const g = [];
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.2 + 0.6 * h(i + 10)) / 9, side = Math.floor(u * 4), v = u * 4 - side, a = 0.22 + 0.24 * h(i + 20);   // 둘레를 고르게 나누되 자리를 흐트러뜨린다
    const x = side === 0 ? v * 100 : side === 2 ? 100 - v * 100 : side === 1 ? 100 : 0, y = side === 1 ? v * 100 : side === 3 ? 100 - v * 100 : side === 0 ? 0 : 100;
    const rx = side % 2 ? 13 + 13 * h(i + 30) : 30 + 26 * h(i + 30), ry = side % 2 ? 18 + 16 * h(i + 40) : 6 + 6 * h(i + 40);   // 옆은 좁고 길게, 위아래는 넓고 얇게 (둥근 얼룩으로 보이지 않게)
    g.push(`radial-gradient(ellipse ${rx.toFixed(1)}% ${ry.toFixed(1)}% at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(${c},${a.toFixed(2)}) 0%, rgba(${c},${(a * 0.55).toFixed(2)}) 32%, rgba(${c},${(a * 0.18).toFixed(2)}) 64%, rgba(${c},0) 100%)`);
  }
  hrBlot.style.background = g.join(',') + `, linear-gradient(rgba(${c},.05), rgba(${c},.05))`;   // 화면 전체에 아주 옅은 붉은 기
}
function hurtSync(ts) {
  const S = C.S, dt = hr.at ? Math.min(0.1, (ts - hr.at) / 1000) : 0, rm = RM.matches; hr.at = ts;
  if (hr.th !== theme.id) {                  // 맥박 무늬는 테마마다 한 번: 아래쪽과 모서리가 진한 비네트
    hr.th = theme.id; const c = hurtCol(), L = theme.scheme === 'light';   // 밝은 바탕에서는 옅은 빨강이 분홍으로만 보여 조금 진하게
    hrBeat.style.background = `radial-gradient(ellipse farthest-corner at 50% 44%, rgba(${c},0) 48%, rgba(${c},${L ? .2 : .14}) 72%, rgba(${c},${L ? .55 : .42}) 100%)`;
    if (hr.n) hurtPaint();
  }
  if (S && S.fx.length) for (const f of S.fx) {
    if (f.k !== 'leak' || f.hs) continue;
    f.hs = 1; const I = hurtI(f.n) * (rm ? 0.6 : 1);
    if (hr.blot < 0.15) hurtPaint();         // 보이는 동안에는 무늬를 바꾸지 않는다 (얼룩이 튀지 않게)
    hr.tau = Math.max((rm ? 0.15 : 0.28) + (rm ? 0.12 : 0.42) * I, hr.env > 0.3 ? hr.tau : 0);
    hr.env = Math.min(1, Math.max(hr.env, I) + 0.25 * Math.min(hr.env, I));   // 잇따라 맞으면 쌓인다
    hr.env2 = Math.max(hr.env2, hr.env * 0.9);
    if (!rm) hr.sc = Math.max(hr.sc, 1.08 + 0.07 * I);   // 얼룩은 화면 밖에서 안쪽으로 번져 들어온다
  }
  hr.env *= Math.exp(-dt / hr.tau); hr.env2 *= Math.exp(-dt / (hr.tau * 1.7));
  hr.rim += (hr.env - hr.rim) * Math.min(1, dt / 0.045);
  hr.blot += (hr.env2 - hr.blot) * Math.min(1, dt / 0.14);
  hr.sc += (1 - hr.sc) * Math.min(1, dt / 0.2);
  const r = S && !S.over ? S.hp / S.maxHp : 1, on = S && mode === 'play' && !S.over && (!S.prep || S.prep.phase === 'wave') && r < HURT.low;
  hr.low += ((on ? 0.4 + 0.6 * (HURT.low - r) / HURT.low : 0) - hr.low) * Math.min(1, dt / 0.6);
  let bo = 0;
  if (hr.low > 0.004) {                      // 심장 박동처럼 두 번 뛰고 쉰다. 체력이 낮을수록 조금 빠르게
    const T = 1.3 - 0.3 * hr.low, f = (ts / 1000 / T) % 1, pk = (c, w) => Math.exp(-Math.pow((f - c) / w, 2));
    bo = hr.low * (rm ? 0.45 : 0.25 + 0.6 * (pk(0.1, 0.07) + 0.6 * pk(0.32, 0.08)));
  }
  const o = [hr.rim > 0.005 ? hr.rim.toFixed(3) : '0', hr.blot > 0.005 ? hr.blot.toFixed(3) : '0', bo > 0.005 ? Math.min(1, bo).toFixed(3) : '0'];
  const vis = o[0] !== '0' || o[1] !== '0' || o[2] !== '0';
  if (hurtEl.hidden === vis) hurtEl.hidden = !vis;
  if (!vis) return;
  [hrRim, hrBlot, hrBeat].forEach((el, i) => { if (hr.o[i] !== o[i]) { hr.o[i] = o[i]; el.style.opacity = o[i]; } });
  const s = hr.sc > 1.002 ? `scale(${hr.sc.toFixed(3)})` : '';
  if (hr.s !== s) { hr.s = s; hrBlot.style.transform = s; }
}
function frame(ts) {
  const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
  const S = C.S;
  if (mode === 'play' && S && !S.pendingAug && !S.pendingPact && ((wmodal < 0 && !bmodal && !partSwap && skK < 0 && evoK < 0 && swK < 0) || (S.prep && S.prep.phase === 'rest'))) {
    if (!chR) legendMark();   // 보상 카드 창이 열린 동안 들어온 전설 파츠는 닫은 뒤에 금빛으로 알린다
    C.readyScale(1 / speed);                 // 웨이브 앞 준비 시간은 배속과 상관없이 실제 시간
    acc += dt * speed; let n = 0;
    while (acc >= 1 / 60 && n < 12) { C.step(1 / 60); acc -= 1 / 60; n++; }
    if (n === 12) acc = 0;
    if (S.prep) prepSync();                  // 웨이브를 막은 걸 인벤토리를 다시 그리기 전에 안다 (판이 가라앉을 동안 남긴다)
    if (S.snd && S.snd.length) { for (const n of S.snd) Snd.play(n); S.snd.length = 0; }
    if (S.rewq && S.rewq.length) bossRewards(S.rewq.splice(0));     // 인벤토리를 다시 그리기 전에: 날아오는 물건의 칸을 먼저 가린다
    if (S.invDirty) { S.invDirty = false; renderBottom(); }
    if (S.slotDirty) { S.slotDirty = false; renderWeapons(); }
    if (S.abfx && S.abfx.length) { for (const a of S.abfx.splice(0)) abHitFx(a.kind, a.i); }
    if (S.notes && S.notes.length) say(S.notes.splice(0).join('<br>'), true);
    if (S.evq && S.evq.length) drainEvq();
    if (S.revived) { S.revived = false; say('<b>비상 방벽</b>이 기지를 지켰습니다. 방벽 파츠는 사라졌습니다.'); }
    if (S.newDrop && !chR) { S.newDrop = false; legendScan(); }                 // 기다리던 보상이 늦게 들어올 때도 알림 글은 없다
    if (S.over) gameOver();
    else if (S.pendingPact) { renderAll(); }   // 천칭이 쓰러짐: 거래 제안 창을 연다
  }
  if (drag && performance.now() - drag.at > 6000) endDrag(false);   // 신호가 끊긴 끌기 정리
  draw(); hud(); updateChips();
  if (S && S.m3) m3Draw(dt);
  if (S && S.prep) prepSync(); else if (!prepEl.hidden) prepEl.hidden = true;
  bandSync();
  vltSync(); spSync(dt); apSync(); dareSync(); chSync(); chDimSync(); cxSync(); waveSync(); spdSync(); readySync(); hurtSync(ts);
  if (ts - lightAt > 120) { lightAt = ts; lightUpdate(); }
  requestAnimationFrame(frame);
}

function snapshot() {
  const S = C.S;
  if (!S || (mode !== 'play' && mode !== 'pause') || S.over) return {};
  const copy = Object.assign({}, S, {
    bullets: [], shells: [], pools: [], beams: [], mines: [], fx: [], snd: [], abfx: [], rewq: [], pendingAug: S.pendingAug,
    enemies: S.enemies.map(e => Object.assign({}, e, { burnSt: null, burnT: 0, burnDps: 0, fSt: null, fT: 0, fDps: 0, bn: null, fcB: null, slT: 0 })),
  });
  return { S: JSON.parse(JSON.stringify(copy)) };
}
function start(data) {
  applyTheme(loadTheme(), false);
  try {
    const s = data && data.S;
    if (s && s.v === 1 && Array.isArray(s.slots) && Array.isArray(s.inv) && !s.over) { C.setState(s); mode = 'pause'; if (isTest()) C.test.tuneLoad(loadTune()); }
  } catch (e) { /* 이어하기 실패 시 새로 시작 */ }
  if (!C.S) C.newGame(undefined, 'pipe');
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(wrap); else window.addEventListener('resize', resize);
  renderAll();
  requestAnimationFrame(frame);
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) { try { hot.snapshot(snapshot); } catch (e) { /* 무시 */ } }
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

// 점검용
window.__game = { start: startGame, get mode() { return mode; } };
window.__blk = { get cast() { return castFx; }, get ep() { return m3ep; }, get dm() { return m3dm; }, get list() { return m3ndL; }, fix: m3Fix };   // 점검용 (T45 tests/blk_shots.py)
window.__shareBlob = () => buildShare();   // 점검용: 공유 이미지(PNG Blob)를 지금 상태로 만든다
})();
