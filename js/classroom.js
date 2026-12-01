// =========================================================
// 教室場景模組：建築結構、家具、設備與可互動物件
// 座標：x 左右（-5~5）、y 高度（0~3.2）、z 前後（-4.5 黑板端 ~ 4.5 後牆）
// =========================================================
import * as THREE from 'three';

export const ROOM = { w: 10, d: 9, h: 3.2 };
const HW = ROOM.w / 2, HD = ROOM.d / 2;

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });
function box(w, h, d, m, x = 0, y = 0, z = 0, parent) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true;
  parent && parent.add(b); return b;
}
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, parent, seg = 16) {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  c.position.set(x, y, z); c.castShadow = true; c.receiveShadow = true;
  parent && parent.add(c); return c;
}

// ---------- 畫布貼圖工具 ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const FONT = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';

function floorTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9b48f'; g.fillRect(0, 0, w, h);
    const n = 4;
    for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) {
      const l = 70 + Math.random() * 25;
      g.fillStyle = `hsl(${32 + Math.random() * 6},${30 + Math.random() * 10}%,${l}%)`;
      const off = (i % 2) * 32;
      g.fillRect(i * (w / n) + 1, j * (h / (n * 2)) + off + 1, w / n - 2, h / (n * 2) - 2);
      g.strokeStyle = 'rgba(120,90,50,.08)';
      for (let k = 0; k < 5; k++) { g.beginPath(); const yy = j * (h / (n * 2)) + off + Math.random() * 60; g.moveTo(i * (w / n), yy); g.lineTo((i + 1) * (w / n), yy + Math.random() * 6); g.stroke(); }
    }
  }, [5, 4.5]);
}
function wallTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f3efe6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.025})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }, [4, 2]);
}

// 白板手寫文字
function boardTex(lines, opts = {}) {
  return canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = opts.bg || '#fbfcfd'; g.fillRect(0, 0, w, h);
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, 'rgba(255,255,255,.0)'); grd.addColorStop(.5, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    let y = 70;
    for (const L of lines) {
      g.fillStyle = L.c || '#1d3b8f';
      g.font = `${L.b ? 900 : 500} ${L.s || 40}px ${FONT}`;
      g.fillText(L.t, L.x ?? 50, y);
      y += (L.s || 40) * 1.5;
    }
  });
}

/** 大觸屏畫面合成器：簡報/影片 + 側邊工具列 + 手寫註記 */
export class ScreenCanvas {
  constructor() {
    this.W = 1920; this.H = 1080; this.side = 150;
    this.c = document.createElement('canvas'); this.c.width = this.W; this.c.height = this.H;
    this.g = this.c.getContext('2d');
    this.ink = document.createElement('canvas'); this.ink.width = this.W; this.ink.height = this.H;
    this.ig = this.ink.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.img = null; this.video = null; this.title = ''; this.page = ''; this.tool = 'none'; this.penColor = '#ff3b6b';
    this.buttons = [
      { id: 'prev', side: 'L', y: 300, label: '◀', sub: '上一頁' },
      { id: 'next', side: 'R', y: 300, label: '▶', sub: '下一頁' },
      { id: 'pen', side: 'L', y: 520, label: '✎', sub: '畫筆' },
      { id: 'clear', side: 'L', y: 700, label: '⌫', sub: '清除' },
      { id: 'video', side: 'R', y: 520, label: '▶▶', sub: '影片' },
      { id: 'home', side: 'R', y: 700, label: '⌂', sub: '首頁' },
    ];
    this.render();
  }
  setImage(img, title, page) { this.img = img; this.video = null; this.title = title || ''; this.page = page || ''; this.clearInk(); this.render(); }
  setVideo(v, title) { this.video = v; this.title = title || ''; this.render(); }
  clearVideo() { this.video = null; this.render(); }
  clearInk() { this.ig.clearRect(0, 0, this.W, this.H); }
  drawContent(g, x, y, w, h) {
    const src = this.video && this.video.readyState >= 2 ? this.video : this.img;
    if (!src) {
      g.fillStyle = '#16307a'; g.fillRect(x, y, w, h);
      g.fillStyle = '#fff'; g.font = `900 72px ${FONT}`; g.textAlign = 'center'; g.fillText('AIGC × 視覺設計', x + w / 2, y + h / 2); g.textAlign = 'left';
      return;
    }
    const sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height;
    const s = Math.min(w / sw, h / sh), dw = sw * s, dh = sh * s;
    g.fillStyle = '#000'; g.fillRect(x, y, w, h);
    g.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  render() {
    const { g, W, H, side } = this;
    g.fillStyle = '#0d1530'; g.fillRect(0, 0, W, H);
    this.drawContent(g, side, 0, W - side * 2, H);
    g.drawImage(this.ink, 0, 0);
    // 工具列
    for (const sd of ['L', 'R']) {
      const x0 = sd === 'L' ? 0 : W - side;
      const grd = g.createLinearGradient(x0, 0, x0 + side, 0);
      grd.addColorStop(0, '#16224a'); grd.addColorStop(1, '#1e2f63');
      g.fillStyle = grd; g.fillRect(x0, 0, side, H);
    }
    g.textAlign = 'center';
    for (const b of this.buttons) {
      const cx = b.side === 'L' ? side / 2 : W - side / 2;
      const on = (b.id === 'pen' && this.tool === 'pen') || (b.id === 'video' && this.video);
      g.fillStyle = on ? '#ffd84d' : 'rgba(255,255,255,.12)';
      g.beginPath(); g.arc(cx, b.y, 48, 0, Math.PI * 2); g.fill();
      g.fillStyle = on ? '#142042' : '#fff'; g.font = `900 46px ${FONT}`; g.fillText(b.label, cx, b.y + 16);
      g.fillStyle = '#c9d6ff'; g.font = `500 24px ${FONT}`; g.fillText(b.sub, cx, b.y + 86);
    }
    g.fillStyle = '#ffd84d'; g.font = `900 30px ${FONT}`; g.fillText('AIGC', side / 2, 90);
    g.fillStyle = '#fff'; g.font = `700 26px ${FONT}`; g.fillText(this.page, W - side / 2, 90);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 20px ${FONT}`;
    const d = new Date(); g.fillText(`${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, W - side / 2, H - 40);
    g.textAlign = 'left';
    this.tex.needsUpdate = true;
  }
  /** uv → 動作 */
  hit(uv) {
    const x = uv.x * this.W, y = (1 - uv.y) * this.H;
    for (const b of this.buttons) {
      const cx = b.side === 'L' ? this.side / 2 : this.W - this.side / 2;
      if (Math.hypot(x - cx, y - b.y) < 70) return { action: b.id };
    }
    if (x > this.side && x < this.W - this.side) return { action: 'content', x, y, half: x < this.W / 2 ? 'L' : 'R' };
    return { action: 'none' };
  }
  stroke(p0, p1) {
    const g = this.ig; g.strokeStyle = this.penColor; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke();
  }
}

/** 公告欄課表貼圖 */
function scheduleTex(course) {
  return canvasTex(1024, 768, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#16307a'; g.fillRect(0, 0, w, 96);
    g.fillStyle = '#fff'; g.font = `900 46px ${FONT}`; g.fillText('AIGC 視覺設計｜課程表', 40, 64);
    const weeks = [...new Map(course.map(u => [u.week, u.weekTitle])).entries()];
    g.font = `500 30px ${FONT}`;
    weeks.forEach(([wk, t], i) => {
      const y = 140 + i * 68;
      g.fillStyle = i % 2 ? '#f2f6ff' : '#fff'; g.fillRect(20, y - 44, w - 40, 64);
      g.fillStyle = '#2f6bff'; g.font = `900 30px ${FONT}`; g.fillText(`W${wk}`, 40, y);
      g.fillStyle = '#142042'; g.font = `500 30px ${FONT}`; g.fillText(t, 130, y);
    });
  });
}

/** 時鐘面板 */
function clockFace() {
  return canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#16307a'; g.lineWidth = 16; g.stroke();
    g.fillStyle = '#142042'; g.font = `700 54px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; g.fillText(i, 256 + Math.sin(a) * 190, 256 - Math.cos(a) * 190); }
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; const r1 = i % 5 ? 228 : 215; g.lineWidth = i % 5 ? 3 : 7; g.beginPath(); g.moveTo(256 + Math.sin(a) * r1, 256 - Math.cos(a) * r1); g.lineTo(256 + Math.sin(a) * 238, 256 - Math.cos(a) * 238); g.stroke(); }
    g.font = `500 26px ${FONT}`; g.fillStyle = '#2f6bff'; g.fillText('AIGC', 256, 330);
  });
}

// =========================================================
export function buildClassroom(scene, course, slideUrl) {
  const api = { interact: [], movables: [], fans: [], lights: [], blinds: [], seats: [], updaters: [] };
  const reg = (obj, name, tip, onClick) => { obj.userData.interact = { name, tip, onClick }; api.interact.push(obj); return obj; };

  // ---------- 建築 ----------
  const wallM = M(0xf3efe6, { map: wallTex() });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), M(0xffffff, { map: floorTex(), roughness: 0.55 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'floor'; scene.add(floor);
  api.floor = floor;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), M(0xf7f7f4));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = ROOM.h; scene.add(ceil);
  // 天花板格線
  const gridM = M(0xd9d9d4);
  for (let x = -HW + 1; x < HW; x += 1.25) box(0.03, 0.02, ROOM.d, gridM, x, ROOM.h - 0.01, 0, scene).castShadow = false;
  for (let z = -HD + 1; z < HD; z += 1.25) box(ROOM.w, 0.02, 0.03, gridM, 0, ROOM.h - 0.01, z, scene).castShadow = false;

  const wainM = M(0x8fb3a8); // 牆裙
  // 前牆、後牆
  for (const zs of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), wallM);
    w.position.set(0, ROOM.h / 2, zs * HD); w.rotation.y = zs > 0 ? Math.PI : 0; w.receiveShadow = true; scene.add(w);
    box(ROOM.w, 0.9, 0.02, wainM, 0, 0.45, zs * (HD - 0.01), scene);
  }
  // 右牆（走廊側）
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.d, ROOM.h), wallM);
  rw.position.set(HW, ROOM.h / 2, 0); rw.rotation.y = -Math.PI / 2; rw.receiveShadow = true; scene.add(rw);
  box(0.02, 0.9, ROOM.d, wainM, HW - 0.01, 0.45, 0, scene);

  // 左牆（窗戶側）：以分段組成牆面留出窗洞
  const winY0 = 0.9, winY1 = 2.6, winZ = [[-3.6, -1.4], [-1.1, 1.1], [1.4, 3.6]];
  const lw = (z0, z1, y0, y1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, y1 - y0), wallM); m.position.set(-HW, (y0 + y1) / 2, (z0 + z1) / 2); m.rotation.y = Math.PI / 2; m.receiveShadow = true; scene.add(m); };
  lw(-HD, HD, 0, winY0); lw(-HD, HD, winY1, ROOM.h);
  let zc = -HD; for (const [a, b] of winZ) { lw(zc, a, winY0, winY1); zc = b; } lw(zc, HD, winY0, winY1);
  box(0.02, 0.9, ROOM.d, wainM, -HW + 0.01, 0.45, 0, scene);
  // 窗外景色
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(30, 12), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 400, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7fb6ff'); s.addColorStop(0.6, '#cfe6ff'); s.addColorStop(1, '#e9f4ff');
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 9; i++) { const x = Math.random() * w, y = 30 + Math.random() * 120; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + k * 22, y + Math.sin(k) * 8, 20 + Math.random() * 14, 0, 7); g.fill(); } }
    g.fillStyle = '#c8cdd6'; g.fillRect(0, 250, w, 60); // 對面校舍
    g.fillStyle = '#e2e5ea'; for (let x = 0; x < w; x += 46) g.fillRect(x + 6, 258, 30, 18);
    for (let i = 0; i < 26; i++) { const x = i * 42 + Math.random() * 20; g.fillStyle = `hsl(${105 + Math.random() * 30},45%,${30 + Math.random() * 15}%)`; g.beginPath(); g.arc(x, 300, 30 + Math.random() * 20, 0, 7); g.fill(); }
    g.fillStyle = '#7c9a5a'; g.fillRect(0, 320, w, 80);
  }) }));
  outside.position.set(-HW - 6, 2, 0); outside.rotation.y = Math.PI / 2; scene.add(outside);

  // 窗框、玻璃、百葉窗
  const frameM = M(0xb9c0c8, { metalness: 0.5, roughness: 0.4 });
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xddeeff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0 });
  const blindM = M(0xf2f2ee, { roughness: 0.6 });
  for (const [a, b] of winZ) {
    const zc2 = (a + b) / 2, wz = b - a;
    box(0.08, 0.06, wz, frameM, -HW, winY0, zc2, scene); box(0.08, 0.06, wz, frameM, -HW, winY1, zc2, scene);
    box(0.08, winY1 - winY0, 0.06, frameM, -HW, (winY0 + winY1) / 2, a, scene); box(0.08, winY1 - winY0, 0.06, frameM, -HW, (winY0 + winY1) / 2, b, scene);
    box(0.06, winY1 - winY0, 0.04, frameM, -HW, (winY0 + winY1) / 2, zc2, scene);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(wz, winY1 - winY0), glassM); gl.position.set(-HW + 0.01, (winY0 + winY1) / 2, zc2); gl.rotation.y = Math.PI / 2; scene.add(gl);
    box(0.25, 0.04, wz + 0.1, M(0xe8e4dc), -HW + 0.12, winY0 - 0.02, zc2, scene); // 窗台
    // 百葉窗
    const bl = new THREE.Group(); bl.position.set(-HW + 0.12, winY1 - 0.02, zc2); scene.add(bl);
    const head = box(0.06, 0.06, wz, M(0xdddddd), 0, 0.02, 0, bl);
    const slats = [];
    for (let i = 0; i < 22; i++) { const s = box(0.06, 0.008, wz - 0.04, blindM, 0, -0.04 - i * 0.075, 0, bl); s.castShadow = false; slats.push(s); }
    bl.userData = { slats, open: 0.9, target: 0.9 };
    api.blinds.push(bl);
    reg(head, '百葉窗', '點擊：拉起 / 放下百葉窗', () => {});
    for (const s of slats) reg(s, '百葉窗', '點擊：拉起 / 放下百葉窗', () => {});
  }

  // 講台（地台）
  const stageM = M(0x9b7a55, { roughness: 0.6 });
  box(ROOM.w, 0.15, 1.3, stageM, 0, 0.075, -HD + 0.65, scene);
  box(ROOM.w, 0.02, 0.04, M(0xd8c39e), 0, 0.15, -HD + 1.3, scene);

  // ---------- 前牆：大觸屏 + 兩側白板 ----------
  const screenC = new ScreenCanvas();
  api.screen = screenC;
  const scrG = new THREE.Group(); scrG.position.set(0, 1.58, -HD + 0.06); scene.add(scrG);
  box(2.42, 1.42, 0.08, M(0x111317, { roughness: 0.3, metalness: 0.4 }), 0, 0, 0, scrG);
  const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3 * 9 / 16), new THREE.MeshBasicMaterial({ map: screenC.tex, toneMapped: false }));
  scrMesh.position.z = 0.045; scrG.add(scrMesh);
  box(0.5, 0.05, 0.04, M(0x333840), 0, -0.73, 0.03, scrG); // 下緣喇叭條
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), new THREE.MeshBasicMaterial({ color: 0x33ff88 })); led.position.set(1.12, -0.68, 0.045); scrG.add(led);
  api.screenMesh = scrMesh;
  scrMesh.userData.interact = { name: '大觸屏', tip: '觸控：左右翻頁 / 工具列（畫筆、影片）', onClick: null, screen: true };
  api.interact.push(scrMesh);

  // 兩側白板（可左右推動）
  const wbFrame = M(0xc8ced6, { metalness: 0.6, roughness: 0.35 });
  const leftBoardTex = boardTex([
    { t: '今日課程 ✦', s: 48, b: 1, c: '#e0335a' },
    { t: 'AIGC × 視覺設計', s: 54, b: 1 },
    { t: '1. 打開教材與簡報', s: 38, c: '#333' },
    { t: '2. 觀看單元影片', s: 38, c: '#333' },
    { t: '3. 分組討論 + 課堂測驗', s: 38, c: '#333' },
    { t: '值日生：3號、17號', s: 34, c: '#2f6bff', x: 520 },
  ]);
  const rightBoardTex = boardTex([
    { t: '提示詞公式 Prompt', s: 48, b: 1, c: '#2f6bff' },
    { t: '角色 + 任務 + 主題', s: 44, c: '#142042' },
    { t: '+ 風格 + 構圖 + 限制', s: 44, c: '#142042' },
    { t: '✔ 人類主導審美決策', s: 38, c: '#1e9e7a' },
    { t: '✔ 標示 AI 參與、查核事實', s: 38, c: '#1e9e7a' },
    { t: '✘ 指定在世藝術家風格', s: 38, c: '#e0335a' },
  ]);
  const boards = [];
  [[-2.55, leftBoardTex], [2.55, rightBoardTex]].forEach(([x, t]) => {
    const g = new THREE.Group(); g.position.set(x, 1.55, -HD + 0.05); scene.add(g);
    box(2.36, 1.26, 0.04, wbFrame, 0, 0, 0, g);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 1.18), M(0xffffff, { map: t, roughness: 0.25 }));
    face.position.z = 0.025; g.add(face);
    box(2.2, 0.04, 0.08, wbFrame, 0, -0.66, 0.04, g); // 筆槽
    ['#e0335a', '#2f6bff', '#111', '#1e9e7a'].forEach((c, i) => {
      const mk = cyl(0.012, 0.012, 0.13, M(c), -0.5 + i * 0.16, -0.62, 0.05, g, 8); mk.rotation.z = Math.PI / 2;
    });
    g.userData = { baseX: x, target: x };
    boards.push(g);
    reg(face, '白板', '點擊：推動白板（滑軌）', () => {});
  });
  api.boards = boards;
  box(7.6, 0.04, 0.05, wbFrame, 0, 2.22, -HD + 0.03, scene); // 上滑軌

  // 時鐘
  const clock = new THREE.Group(); clock.position.set(0, 2.68, -HD + 0.05); scene.add(clock);
  cyl(0.2, 0.2, 0.04, M(0x16307a), 0, 0, 0, clock, 32).rotation.x = Math.PI / 2;
  const cf = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), new THREE.MeshBasicMaterial({ map: clockFace() })); cf.position.z = 0.022; clock.add(cf);
  const hand = (l, w, c, z) => { const p = new THREE.Group(); p.position.z = z; const m = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.004), new THREE.MeshBasicMaterial({ color: c })); m.position.y = l / 2 - 0.015; p.add(m); clock.add(p); return p; };
  const hH = hand(0.09, 0.012, 0x142042, 0.026), hM = hand(0.135, 0.008, 0x142042, 0.028), hS = hand(0.15, 0.003, 0xe0335a, 0.03);
  api.updaters.push(() => {
    const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    hS.rotation.z = -s / 60 * Math.PI * 2; hM.rotation.z = -m / 60 * Math.PI * 2; hH.rotation.z = -h / 12 * Math.PI * 2;
  });
  reg(cf, '時鐘', '目前時間（即時運轉）', () => {});

  // 校徽與課程 Logo（前牆時鐘兩側）
  const brandLoader = new THREE.TextureLoader();
  const brandPlane = (url, w, h, x, name, tip) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, color: 0xffffff }));
    brandLoader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; m.material.map = t; m.material.needsUpdate = true; });
    m.position.set(x, 2.68, -HD + 0.03); scene.add(m);
    reg(m, name, tip, () => {});
    return m;
  };
  api.emblem = brandPlane('assets/brand/school-emblem.png', 0.42, 0.39, -0.75, '校徽', '本校校徽');
  api.courseLogo = brandPlane('assets/brand/course-logo-256.png', 0.46, 0.46, 0.75, '課程 Logo', 'AIGC × 視覺設計 課程 Logo');
  const logoPod = new THREE.Mesh(new THREE.CircleGeometry(0.11, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  brandLoader.load('assets/brand/course-logo-256.png', t => { t.colorSpace = THREE.SRGBColorSpace; logoPod.material.map = t; logoPod.material.needsUpdate = true; });
  api.podLogo = logoPod;

  // 廣播喇叭 / 電鈴
  const spk = new THREE.Group(); spk.position.set(3.9, 2.75, -HD + 0.1); scene.add(spk);
  box(0.36, 0.24, 0.16, M(0xeeeeee), 0, 0, 0, spk);
  const grill = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), M(0x555555)); grill.position.z = 0.081; spk.add(grill);
  api.speaker = spk; reg(spk.children[0], '廣播鐘', '點擊：播放上下課鐘聲', () => {}); reg(grill, '廣播鐘', '點擊：播放上下課鐘聲', () => {});

  // ---------- 電子講桌 ----------
  const pod = new THREE.Group(); pod.position.set(-3.1, 0.15, -3.55); pod.rotation.y = 0.35; scene.add(pod);
  const podM = M(0xe9ecf2, { roughness: 0.5 }), podDark = M(0x2a3550, { roughness: 0.5 }), woodM = M(0xb48a5a, { roughness: 0.55 });
  box(1.1, 0.88, 0.62, podM, 0, 0.44, 0, pod);
  box(1.0, 0.7, 0.01, podDark, 0, 0.42, 0.315, pod); // 前面板
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshBasicMaterial({ map: canvasTex(512, 180, (g, w, h) => { g.fillStyle = '#2a3550'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd84d'; g.font = `900 70px ${FONT}`; g.fillText('AIGC', 30, 95); g.fillStyle = '#fff'; g.font = `500 34px ${FONT}`; g.fillText('智慧講桌 Smart Podium', 30, 150); }) }));
  logo.position.set(0.08, 0.55, 0.322); pod.add(logo);
  api.podLogo.position.set(-0.36, 0.55, 0.323); pod.add(api.podLogo);
  const top = box(1.2, 0.04, 0.7, woodM, 0, 0.9, 0, pod);
  // 側邊收納 + 抽屜
  const drawer = box(0.5, 0.12, 0.02, M(0xd4d9e2), -0.25, 0.75, -0.32, pod);
  // 螢幕（鏡像大觸屏）
  const mon = new THREE.Group(); mon.position.set(0.1, 0.92, -0.1); mon.rotation.x = -0.15; pod.add(mon);
  box(0.04, 0.22, 0.04, podDark, 0, 0.11, -0.03, mon);
  box(0.56, 0.34, 0.03, M(0x111111), 0, 0.36, 0, mon);
  const monScr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52 * 9 / 16), new THREE.MeshBasicMaterial({ map: screenC.tex, toneMapped: false }));
  monScr.position.set(0, 0.36, -0.016); monScr.rotation.y = Math.PI; mon.add(monScr);
  mon.rotation.y = Math.PI; // 面向老師（-z → 講桌後方）
  // 鍵盤滑鼠
  const kb = box(0.42, 0.015, 0.14, M(0x2b2b2b), 0.05, 0.93, 0.18, pod);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) box(0.026, 0.008, 0.024, M(0x444444), 0.05 - 0.18 + c * 0.031, 0.942, 0.13 + r * 0.03, pod).castShadow = false;
  const mouse = box(0.05, 0.02, 0.08, M(0x333333), 0.36, 0.93, 0.18, pod);
  // 中控面板（發光按鈕）
  const panel = box(0.22, 0.012, 0.12, M(0x1a1f2b), -0.38, 0.926, 0.2, pod);
  const btns = [];
  for (let i = 0; i < 6; i++) {
    const b = cyl(0.012, 0.012, 0.008, new THREE.MeshStandardMaterial({ color: 0x2f6bff, emissive: 0x2f6bff, emissiveIntensity: 0.6 }), -0.45 + (i % 3) * 0.07, 0.935, 0.17 + Math.floor(i / 3) * 0.06, pod, 10);
    btns.push(b);
  }
  // 實物投影機（可運轉的機械臂）
  const dc = new THREE.Group(); dc.position.set(-0.38, 0.92, -0.12); pod.add(dc);
  box(0.16, 0.03, 0.2, M(0x30343c), 0, 0.015, 0, dc);
  const dcArm = new THREE.Group(); dcArm.position.set(0, 0.03, -0.07); dc.add(dcArm);
  box(0.025, 0.32, 0.025, M(0x9aa3b0, { metalness: .6 }), 0, 0.16, 0, dcArm);
  const dcHead = new THREE.Group(); dcHead.position.y = 0.32; dcArm.add(dcHead);
  box(0.06, 0.04, 0.16, M(0x30343c), 0, 0, 0.06, dcHead);
  const dcLampM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c0, emissiveIntensity: 0 });
  const dcLamp = new THREE.Mesh(new THREE.CircleGeometry(0.015, 12), dcLampM); dcLamp.rotation.x = Math.PI / 2; dcLamp.position.set(0, -0.021, 0.11); dcHead.add(dcLamp);
  const dcLight = new THREE.SpotLight(0xfff2c0, 0, 1.2, 0.7, 0.5); dcLight.position.set(0, -0.02, 0.11); dcHead.add(dcLight); dcLight.target.position.set(0, -1, 0.11); dcHead.add(dcLight.target);
  api.docCam = { arm: dcArm, head: dcHead, lampM: dcLampM, light: dcLight, on: false };
  // 麥克風（鵝頸）
  const mic = new THREE.Group(); mic.position.set(0.48, 0.92, -0.15); pod.add(mic);
  cyl(0.035, 0.04, 0.02, M(0x222222), 0, 0.01, 0, mic);
  const neckCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, 0.2, 0.02), new THREE.Vector3(0, 0.3, 0.12), new THREE.Vector3(0, 0.32, 0.2)]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 20, 0.006, 6), M(0x333333, { metalness: .5 })); mic.add(neck);
  const micHead = cyl(0.014, 0.012, 0.06, M(0x222222), 0, 0.32, 0.22, mic, 10); micHead.rotation.x = Math.PI / 2.3;
  const micLed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3344 })); micLed.position.set(0, 0.3, 0.2); mic.add(micLed);
  api.mic = { led: micLed, on: true };
  // 教材書本
  const bookG = new THREE.Group(); bookG.position.set(0.45, 0.92, 0.12); pod.add(bookG);
  box(0.21, 0.04, 0.29, M(0x2f6bff), 0, 0.02, 0, bookG);
  box(0.2, 0.035, 0.28, M(0xffffff), 0.006, 0.02, 0, bookG);
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.28), new THREE.MeshBasicMaterial({ map: canvasTex(256, 360, (g, w, h) => { g.fillStyle = '#2f6bff'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd84d'; g.fillRect(0, 240, w, 120); g.fillStyle = '#fff'; g.font = `900 40px ${FONT}`; g.fillText('AIGC ×', 20, 80); g.fillText('視覺設計', 20, 130); g.fillStyle = '#142042'; g.font = `700 24px ${FONT}`; g.fillText('專業教材', 20, 300); }) }));
  cover.rotation.x = -Math.PI / 2; cover.position.y = 0.041; bookG.add(cover);

  api.podium = { group: pod, monitor: monScr, keyboard: kb, mouse, btns, drawer, book: cover };
  for (const m of [top, kb, mouse, panel, ...btns, logo]) reg(m, '電子講桌', '點擊：開啟講桌中控（選擇單元）', () => {});
  pod.children[0] && reg(pod.children[0], '電子講桌', '點擊：開啟講桌中控（選擇單元）', () => {});
  for (const m of dc.children.concat(dcArm.children, dcHead.children)) if (m.isMesh) reg(m, '實物投影機', '點擊：啟動實物投影機（機械臂運轉、補光燈）', () => {});
  reg(micHead, '麥克風', '點擊：麥克風開 / 關', () => {}); reg(neck, '麥克風', '點擊：麥克風開 / 關', () => {});
  reg(cover, '教材', '點擊：查看本單元教材重點', () => {});
  box(0.5, 0.02, 0.4, M(0x777777), 0, 0.01, 0.55, pod).castShadow = false; // 腳踏墊

  // 老師椅（可移動）
  const tChair = makeChair(M(0x22324f), M(0x666c78, { metalness: .6 }), true);
  tChair.position.set(-3.8, 0.15, -3.9); tChair.rotation.y = 0.6; scene.add(tChair);
  makeMovable(tChair, '講師椅', api);

  // ---------- 學生桌椅 ----------
  const deskTop = M(0xd8b98a, { roughness: 0.5 }), deskLeg = M(0x6c7380, { metalness: 0.6, roughness: 0.4 }), chairSeat = M(0x3b6fd8, { roughness: 0.55 });
  const cols = 6, rows = 4, sx = 1.3, sz = 1.35, z0 = -1.6;
  let idx = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * sx + (c >= 3 ? 0.25 : -0.25); // 中間走道
    const z = z0 + r * sz;
    const desk = makeDesk(deskTop, deskLeg); desk.position.set(x, 0, z); scene.add(desk);
    const chair = makeChair(chairSeat, deskLeg, false); chair.position.set(x, 0, z + 0.48); chair.rotation.y = Math.PI; scene.add(chair);
    // 桌上物品
    addDeskItems(desk, idx, course, slideUrl, api);
    api.seats.push({ x, z, desk, chair, idx });
    idx++;
  }

  // ---------- 後牆：置物櫃 + 作品展示 ----------
  const lockM = [M(0x5b8fd9), M(0x7fb069), M(0xf2b134), M(0xe86a6a)];
  const lockers = [];
  for (let i = 0; i < 12; i++) {
    const x = -4.2 + i * 0.62;
    const lk = new THREE.Group(); lk.position.set(x, 0, HD - 0.24); scene.add(lk);
    box(0.6, 1.1, 0.45, M(0xe6e8ec), 0, 0.55, 0, lk);
    for (let k = 0; k < 2; k++) {
      const pivot = new THREE.Group(); pivot.position.set(-0.28, 0.3 + k * 0.52, -0.23); lk.add(pivot);
      const door = box(0.56, 0.48, 0.02, lockM[(i + k) % 4], 0.28, 0, 0, pivot);
      box(0.08, 0.02, 0.02, M(0x333333), 0.48, 0.12, -0.02, pivot);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.05), new THREE.MeshBasicMaterial({ map: canvasTex(128, 48, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#142042'; g.font = `700 30px ${FONT}`; g.fillText(String(i * 2 + k + 1).padStart(2, '0'), 40, 36); }) }));
      tag.position.set(0.28, 0.16, -0.012); tag.rotation.y = Math.PI; pivot.add(tag);
      pivot.userData = { open: 0, target: 0 };
      lockers.push(pivot);
      reg(door, `置物櫃 ${i * 2 + k + 1} 號`, '點擊：開 / 關置物櫃', () => {});
    }
  }
  api.lockers = lockers;

  // 作品展示牆（使用第 8 單元簡報作為學生作品海報）
  const loader = new THREE.TextureLoader();
  const corkM = M(0xc49a6c, { roughness: 0.9 });
  box(7.2, 1.3, 0.03, corkM, 0, 2.05, HD - 0.02, scene);
  const showTitle = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.22), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 100, (g, w, h) => { g.fillStyle = '#16307a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd84d'; g.font = `900 60px ${FONT}`; g.textAlign = 'center'; g.fillText('★ AIGC 作品展 ★', w / 2, 72); }) }));
  showTitle.position.set(0, 2.82, HD - 0.04); showTitle.rotation.y = Math.PI; scene.add(showTitle);
  const posters = ['8-1-01', '8-1-05', '7-1-03', '3-2-06', '6-2-04', '8-2-07'];
  posters.forEach((k, i) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.64), M(0xffffff, { roughness: 0.6 }));
    loader.load(`assets/thumbs/${k}.webp`, t => { t.colorSpace = THREE.SRGBColorSpace; p.material.map = t; p.material.needsUpdate = true; });
    p.position.set(3 - i * 1.2, 2.0, HD - 0.04); p.rotation.y = Math.PI + (Math.random() - .5) * 0.04; p.rotation.z = (Math.random() - .5) * 0.05; scene.add(p);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), M([0xe0335a, 0x2f6bff, 0x1e9e7a][i % 3])); pin.position.set(3 - i * 1.2, 2.3, HD - 0.05); scene.add(pin);
    reg(p, '學生作品', '點擊：放大欣賞作品', () => {}).userData.poster = k;
  });

  // ---------- 右牆：門、公告欄、冷氣 ----------
  const doors = [];
  for (const dz of [-3.3, 3.3]) {
    const frame = M(0x8c6b4a);
    box(0.12, 2.15, 0.08, frame, HW - 0.04, 1.075, dz - 0.5, scene);
    box(0.12, 2.15, 0.08, frame, HW - 0.04, 1.075, dz + 0.5, scene);
    box(0.12, 0.08, 1.08, frame, HW - 0.04, 2.15, dz, scene);
    const pivot = new THREE.Group(); pivot.position.set(HW - 0.04, 0, dz - 0.46); scene.add(pivot);
    const door = box(0.04, 2.08, 0.92, M(0xb07a4a, { roughness: 0.55 }), 0, 1.04, 0.46, pivot);
    const dwin = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), glassM); dwin.position.set(-0.025, 1.5, 0.46); dwin.rotation.y = -Math.PI / 2; pivot.add(dwin);
    cyl(0.02, 0.02, 0.12, M(0xcccccc, { metalness: .8, roughness: .2 }), -0.06, 1.0, 0.82, pivot, 8).rotation.z = Math.PI / 2;
    // 走廊（門外）
    const hall = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.15), new THREE.MeshBasicMaterial({ color: 0xdde3ea })); hall.position.set(HW + 0.6, 1.075, dz); hall.rotation.y = -Math.PI / 2; scene.add(hall);
    pivot.userData = { open: 0, target: 0 };
    doors.push(pivot);
    reg(door, dz < 0 ? '前門' : '後門', '點擊：開門 / 關門', () => {});
    // 班牌
    if (dz < 0) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.16), new THREE.MeshBasicMaterial({ map: canvasTex(400, 128, (g, w, h) => { g.fillStyle = '#16307a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `900 56px ${FONT}`; g.textAlign = 'center'; g.fillText('AIGC 設計教室', w / 2, 84); }) }));
      sign.position.set(HW - 0.02, 2.45, dz); sign.rotation.y = -Math.PI / 2; scene.add(sign);
    }
  }
  api.doors = doors;
  // 公告欄（課表）
  const nb = new THREE.Group(); nb.position.set(HW - 0.03, 1.65, 0); nb.rotation.y = -Math.PI / 2; scene.add(nb);
  box(2.6, 1.5, 0.03, corkM, 0, 0, 0, nb);
  const sch = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.05), new THREE.MeshBasicMaterial({ map: scheduleTex(course) })); sch.position.set(-0.45, 0, 0.02); nb.add(sch);
  const notice = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.6), new THREE.MeshBasicMaterial({ map: canvasTex(512, 360, (g, w, h) => { g.fillStyle = '#fff7d1'; g.fillRect(0, 0, w, h); g.fillStyle = '#e0335a'; g.font = `900 44px ${FONT}`; g.fillText('AI 使用規範', 30, 70); g.fillStyle = '#142042'; g.font = `500 30px ${FONT}`; ['① 標示 AI 參與', '② 查核資料真實性', '③ 尊重著作權', '④ 不上傳個資'].forEach((t, i) => g.fillText(t, 40, 140 + i * 52)); }) }));
  notice.position.set(0.75, 0.15, 0.02); notice.rotation.z = 0.03; nb.add(notice);
  reg(sch, '課程表', '點擊：查看完整課程大綱', () => {});
  reg(notice, 'AI 使用規範', '點擊：查看 AI 使用規範', () => {});

  // 冷氣（分離式，出風葉片擺動）
  const ac = new THREE.Group(); ac.position.set(HW - 0.15, 2.75, 1.6); ac.rotation.y = -Math.PI / 2; scene.add(ac);
  const acBody = box(1.0, 0.3, 0.24, M(0xf7f7f7, { roughness: 0.3 }), 0, 0, 0, ac);
  const flap = new THREE.Group(); flap.position.set(0, -0.13, 0.11); ac.add(flap);
  box(0.9, 0.012, 0.08, M(0xe2e2e2), 0, 0, 0.04, flap);
  const acLed = new THREE.Mesh(new THREE.CircleGeometry(0.01, 8), new THREE.MeshBasicMaterial({ color: 0x444444 })); acLed.position.set(0.4, 0.05, 0.121); ac.add(acLed);
  api.ac = { flap, led: acLed, on: false };
  reg(acBody, '冷氣', '點擊：開 / 關冷氣（導風葉片擺動）', () => {});
  // 冷氣出風粒子
  const pc = 60, pg = new THREE.BufferGeometry(), pp = new Float32Array(pc * 3);
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const parts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xbfe3ff, size: 0.04, transparent: true, opacity: 0.6, depthWrite: false }));
  parts.visible = false; scene.add(parts);
  const seeds = Array.from({ length: pc }, () => Math.random());
  api.ac.particles = parts;
  api.updaters.push((dt, t) => {
    if (!api.ac.on) return;
    for (let i = 0; i < pc; i++) {
      const k = (seeds[i] + t * 0.25) % 1;
      pp[i * 3] = HW - 0.3 - k * 1.6; pp[i * 3 + 1] = 2.6 - k * 1.0 + Math.sin(i) * 0.05; pp[i * 3 + 2] = 1.6 + (seeds[(i * 7) % pc] - .5) * 0.9;
    }
    pg.attributes.position.needsUpdate = true;
  });

  // 牆面開關
  const sw = new THREE.Group(); sw.position.set(HW - 0.02, 1.3, -2.55); sw.rotation.y = -Math.PI / 2; scene.add(sw);
  const swPlate = box(0.14, 0.2, 0.02, M(0xfafafa), 0, 0, 0, sw);
  const swKeys = [box(0.04, 0.12, 0.02, M(0xdddddd), -0.03, 0, 0.015, sw), box(0.04, 0.12, 0.02, M(0xdddddd), 0.03, 0, 0.015, sw)];
  api.lightSwitch = swKeys;
  reg(swPlate, '電燈開關', '點擊：開 / 關日光燈', () => {}); swKeys.forEach(k => reg(k, '電燈開關', '點擊：開 / 關日光燈', () => {}));
  const fsw = new THREE.Group(); fsw.position.set(HW - 0.02, 1.3, -2.25); fsw.rotation.y = -Math.PI / 2; scene.add(fsw);
  const fPlate = box(0.14, 0.2, 0.02, M(0xfafafa), 0, 0, 0, fsw);
  const knob = cyl(0.035, 0.035, 0.03, M(0x2f6bff), 0, 0, 0.02, fsw, 16); knob.rotation.x = Math.PI / 2;
  api.fanSwitch = knob;
  reg(fPlate, '吊扇開關', '點擊：切換吊扇轉速', () => {}); reg(knob, '吊扇開關', '點擊：切換吊扇轉速', () => {});

  // ---------- 天花板：日光燈 + 吊扇 ----------
  const tubeOn = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.2 });
  api.tubeMat = tubeOn;
  for (let ix = -1; ix <= 1; ix++) for (let iz = 0; iz < 4; iz++) {
    const lx = ix * 3, lz = -3 + iz * 2.1;
    box(0.3, 0.06, 1.25, M(0xf0f0f0), lx, ROOM.h - 0.03, lz, scene).castShadow = false;
    for (const o of [-0.07, 0.07]) { const t = cyl(0.018, 0.018, 1.2, tubeOn, lx + o, ROOM.h - 0.07, lz, scene, 8); t.rotation.x = Math.PI / 2; t.castShadow = false; }
  }
  for (const fz of [-1.2, 2.2]) for (const fx of [-2.2, 2.2]) {
    const fan = new THREE.Group(); fan.position.set(fx, ROOM.h, fz); scene.add(fan);
    cyl(0.015, 0.015, 0.45, M(0xdddddd, { metalness: .5 }), 0, -0.22, 0, fan, 8);
    cyl(0.12, 0.1, 0.12, M(0xf2f2f2), 0, -0.5, 0, fan, 20);
    const rotor = new THREE.Group(); rotor.position.y = -0.54; fan.add(rotor);
    for (let b = 0; b < 3; b++) {
      const bl = box(0.6, 0.012, 0.12, M(0xf5f5f5, { roughness: .4 }), 0.38, 0, 0, null);
      const holder = new THREE.Group(); holder.rotation.y = b * Math.PI * 2 / 3; holder.add(bl); bl.rotation.x = 0.12; rotor.add(holder);
      reg(bl, '吊扇', '點擊：切換吊扇轉速', () => {});
    }
    reg(fan.children[1], '吊扇', '點擊：切換吊扇轉速', () => {});
    api.fans.push({ rotor, speed: 0, target: 0 });
  }

  // ---------- 其他物品 ----------
  // 回收桶（可拖曳）
  [[4.35, 2.4, 0x2f6bff, '紙類'], [4.35, 1.9, 0xf2b134, '塑膠'], [4.35, 1.4, 0x1e9e7a, '一般']].forEach(([x, z, c, t]) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    cyl(0.18, 0.15, 0.55, M(c), 0, 0.275, 0, g, 18);
    cyl(0.19, 0.19, 0.04, M(0x333333), 0, 0.56, 0, g, 18);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.1), new THREE.MeshBasicMaterial({ map: canvasTex(200, 90, (gg) => { gg.fillStyle = '#fff'; gg.fillRect(0, 0, 200, 90); gg.fillStyle = '#142042'; gg.font = `900 48px ${FONT}`; gg.textAlign = 'center'; gg.fillText(t, 100, 64); }) }));
    lab.position.set(-0.17, 0.35, 0); lab.rotation.y = -Math.PI / 2; g.add(lab);
    makeMovable(g, `回收桶（${t}）`, api);
  });
  // 盆栽（可拖曳）
  [[-4.5, 4.0], [4.5, -4.0], [-4.6, -1.25]].forEach(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, x > 0 && z < 0 ? 0.15 : 0, z); scene.add(g);
    cyl(0.16, 0.12, 0.3, M(0xd9734a), 0, 0.15, 0, g, 16);
    const lm = M(0x3f8f4f, { roughness: 0.8 });
    for (let k = 0; k < 7; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.12 + Math.random() * 0.06, 10, 8), lm); l.position.set((Math.random() - .5) * 0.25, 0.4 + Math.random() * 0.3, (Math.random() - .5) * 0.25); l.castShadow = true; g.add(l); }
    makeMovable(g, '盆栽', api);
  });
  // 掃具櫃 + 書櫃
  const shelf = new THREE.Group(); shelf.position.set(-4.75, 0, 2.3); shelf.rotation.y = Math.PI / 2; scene.add(shelf);
  box(1.6, 0.9, 0.35, M(0xc9a77a), 0, 0.45, 0, shelf);
  const bookCols = [0xe0335a, 0x2f6bff, 0xf2b134, 0x1e9e7a, 0x7b5cd6, 0xffffff];
  for (let k = 0; k < 2; k++) for (let b = 0; b < 16; b++) {
    const h = 0.24 + Math.random() * 0.1; box(0.06, h, 0.24, M(bookCols[(b + k) % 6]), -0.7 + b * 0.088, 0.08 + k * 0.42 + h / 2, 0.06, shelf).castShadow = false;
  }
  reg(shelf.children[0], '班級書櫃', '點擊：查看課程教材目錄', () => {});
  // 地球儀 → AI 機器人助教（呼應簡報吉祥物）
  const robot = makeRobot(); robot.position.set(-4.75, 0.9, 2.0); robot.rotation.y = Math.PI / 2; scene.add(robot);
  api.robot = robot;
  robot.traverse(m => { if (m.isMesh) reg(m, 'AI 助教小 G', '點擊：AI 助教給你提示詞小技巧', () => {}); });
  makeMovable(robot, 'AI 助教小 G', api, true);
  // 飲水機
  const wd = new THREE.Group(); wd.position.set(4.6, 0, 3.95); scene.add(wd);
  box(0.4, 1.0, 0.4, M(0xdfe3e8, { metalness: .3 }), 0, 0.5, 0, wd);
  const jug = cyl(0.13, 0.13, 0.36, new THREE.MeshPhysicalMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.5, roughness: .1 }), 0, 1.2, 0, wd, 18);
  box(0.06, 0.04, 0.04, M(0x2f6bff), -0.08, 0.7, 0.21, wd); box(0.06, 0.04, 0.04, M(0xe0335a), 0.08, 0.7, 0.21, wd);
  reg(wd.children[0], '飲水機', '點擊：裝水補充水分 💧', () => {}); reg(jug, '飲水機', '點擊：裝水補充水分 💧', () => {});
  // 投影燈軌 / 監視器（裝飾）
  const cam = new THREE.Group(); cam.position.set(-4.85, 2.95, -4.35); scene.add(cam);
  box(0.1, 0.08, 0.16, M(0xffffff), 0, 0, 0.05, cam); cam.rotation.y = 0.8; cam.rotation.x = -0.3;

  return api;
}

// ---------- 家具建構 ----------
function makeDesk(topM, legM) {
  const g = new THREE.Group();
  box(0.66, 0.035, 0.48, topM, 0, 0.72, 0, g);
  box(0.6, 0.18, 0.4, M(0x8a93a3, { metalness: .4 }), 0, 0.6, 0.02, g); // 抽屜
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.015, 0.015, 0.7, legM, sx * 0.3, 0.35, sz * 0.2, g, 8);
  // 書包掛勾
  cyl(0.008, 0.008, 0.06, legM, 0.34, 0.66, 0, g, 6).rotation.z = Math.PI / 2;
  return g;
}
function makeChair(seatM, legM, office) {
  const g = new THREE.Group();
  if (office) {
    box(0.48, 0.06, 0.46, seatM, 0, 0.48, 0, g);
    box(0.46, 0.5, 0.05, seatM, 0, 0.78, -0.22, g);
    cyl(0.025, 0.025, 0.38, legM, 0, 0.27, 0, g, 8);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const l = box(0.28, 0.025, 0.04, legM, Math.cos(a) * 0.14, 0.06, Math.sin(a) * 0.14, g); l.rotation.y = -a; cyl(0.025, 0.025, 0.04, M(0x111111), Math.cos(a) * 0.27, 0.025, Math.sin(a) * 0.27, g, 8); }
  } else {
    box(0.42, 0.03, 0.4, seatM, 0, 0.45, 0, g);
    box(0.4, 0.26, 0.025, seatM, 0, 0.72, -0.2, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.012, 0.012, 0.45, legM, sx * 0.18, 0.225, sz * 0.17, g, 6);
    for (const sx of [-1, 1]) cyl(0.012, 0.012, 0.3, legM, sx * 0.18, 0.6, -0.2, g, 6);
  }
  return g;
}

function makeMovable(group, name, api, keepY) {
  group.userData.movable = { name, keepY: !!keepY };
  group.traverse(m => { if (m.isMesh && !m.userData.interact) { m.userData.interact = { name, tip: '按住拖曳：移動物品', drag: true }; api.interact.push(m); } });
  api.movables.push(group);
}

function addDeskItems(desk, i, course, slideUrl, api) {
  const r = (i * 9301 + 49297) % 233280 / 233280;
  const kind = i % 4;
  if (kind === 0 || kind === 2) { // 筆電
    const lap = new THREE.Group(); lap.position.set(0.05, 0.74, 0.02); desk.add(lap);
    box(0.32, 0.015, 0.22, M(0xb9bec8, { metalness: .6, roughness: .3 }), 0, 0.008, 0, lap);
    const lid = new THREE.Group(); lid.position.set(0, 0.015, -0.11); lap.add(lid);
    box(0.32, 0.21, 0.01, M(0xb9bec8, { metalness: .6, roughness: .3 }), 0, 0.105, 0, lid);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.18), new THREE.MeshBasicMaterial({ color: 0x223 }));
    scr.position.set(0, 0.105, 0.006); lid.add(scr);
    lid.rotation.x = -0.25;
    // 學生螢幕顯示不同單元簡報縮圖
    const u = course[(i * 5) % course.length];
    new THREE.TextureLoader().load(`assets/thumbs/${u.id}-${String((i % 10) + 1).padStart(2, '0')}.webp`, t => { t.colorSpace = THREE.SRGBColorSpace; scr.material.map = t; scr.material.color.set(0xffffff); scr.material.needsUpdate = true; });
  } else if (kind === 1) { // 平板 + 觸控筆
    const tab = box(0.25, 0.01, 0.17, M(0x222222), -0.05, 0.745, 0.05, desk);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.15), new THREE.MeshBasicMaterial({ color: 0x334 }));
    scr.rotation.x = -Math.PI / 2; scr.position.set(-0.05, 0.751, 0.05); desk.add(scr);
    new THREE.TextureLoader().load(`assets/thumbs/${course[(i * 3) % course.length].id}-0${(i % 9) + 1}.webp`, t => { t.colorSpace = THREE.SRGBColorSpace; scr.material.map = t; scr.material.color.set(0xffffff); scr.material.needsUpdate = true; });
    const pen = cyl(0.005, 0.005, 0.14, M(0xffffff), 0.14, 0.745, 0.06, desk, 6); pen.rotation.x = Math.PI / 2;
  } else { // 課本 + 筆記本 + 鉛筆盒
    const b = box(0.2, 0.03, 0.27, M([0xe0335a, 0x2f6bff, 0x1e9e7a][i % 3]), -0.12, 0.752, 0.03, desk); b.rotation.y = 0.2 * (r - .5);
    box(0.18, 0.012, 0.25, M(0xfdfdf8), 0.12, 0.744, 0.06, desk);
    box(0.18, 0.04, 0.06, M(0x7b5cd6), 0.15, 0.758, -0.15, desk);
  }
  if (i % 3 === 0) { // 水壺
    cyl(0.035, 0.035, 0.2, M([0x2fbf9b, 0xff6b8b, 0x5b8fd9][i % 3], { metalness: .4, roughness: .3 }), 0.27, 0.84, -0.17, desk, 12);
  }
  if (i % 5 === 1) { // 書包掛在桌側
    const bag = box(0.08, 0.3, 0.26, M([0x16307a, 0x333333, 0x7a2a3a][i % 3]), 0.4, 0.45, 0, desk);
    bag.rotation.z = 0.05;
  }
}

function makeRobot() {
  const g = new THREE.Group();
  const white = M(0xfafbff, { roughness: 0.3 }), navy = M(0x16307a, { roughness: 0.3 }), glow = new THREE.MeshStandardMaterial({ color: 0x7fe8ff, emissive: 0x33ccff, emissiveIntensity: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), white); body.scale.set(1, 1.1, 0.9); body.position.y = 0.14; g.add(body);
  const head = new THREE.Group(); head.position.y = 0.34; g.add(head);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 18), white); hd.scale.set(1.15, 0.95, 1); head.add(hd);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18, 0, Math.PI * 2, 0, Math.PI / 2.4), navy); face.rotation.x = Math.PI / 2; face.position.z = 0.03; face.scale.set(1.15, 1, 0.8); head.add(face);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 12, Math.PI), glow); e.position.set(0.045 * s, 0.01, 0.12); head.add(e); }
  const sm = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12, Math.PI), glow); sm.rotation.z = Math.PI; sm.position.set(0, -0.035, 0.12); head.add(sm);
  const ant = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), glow); ant.position.y = 0.16; head.add(ant);
  const antS = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06), navy); antS.position.y = 0.13; head.add(antS);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 14), navy); ear.rotation.z = Math.PI / 2; ear.position.x = 0.15 * s; head.add(ear); }
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.08, 4, 8), white); armL.position.set(0.14, 0.14, 0); armL.rotation.z = 0.5; g.add(armL);
  const armR = armL.clone(); armR.position.x = -0.14; armR.rotation.z = -0.5; g.add(armR);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.03, 20), navy); base.position.y = 0.0; g.add(base);
  const ab = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.05), new THREE.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 80; const x = c.getContext('2d'); x.fillStyle = '#fafbff'; x.fillRect(0, 0, 128, 80); x.fillStyle = '#16307a'; x.font = '900 60px sans-serif'; x.textAlign = 'center'; x.fillText('AI', 64, 62); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), transparent: true }));
  ab.position.set(0, 0.13, 0.11); g.add(ab);
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  g.userData.parts = { head, armL, armR, glow };
  return g;
}
