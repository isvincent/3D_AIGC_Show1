// =========================================================
// AIGC × 視覺設計 3D 教室 — 主程式
// Three.js 場景、鏡頭控制、互動、課程內容、UI 與 PWA 註冊
// =========================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildClassroom, ROOM } from './classroom.js';
import { makePerson, sit, stand, updatePerson, studentLook } from './people.js';
import { initAudio, sfx, bell, setAmbient, setSound, soundOn, setTTS, ttsOn, speak, stopSpeak } from './audio.js';

const $ = (s) => document.querySelector(s);
const isTouch = matchMedia('(pointer: coarse)').matches;
const pad2 = (n) => String(n).padStart(2, '0');

// ---------- 狀態 ----------
const S = {
  course: [], unit: 0, slide: 0,
  auto: false, touring: false, explaining: false,
  lightsOn: true, blindsOpen: true, fanLevel: 0,
};

const progress = (p) => { $('#loadbar').style.width = `${Math.round(p * 100)}%`; };

// ---------- 渲染器 / 場景 / 鏡頭 ----------
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfd9ec);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.05, 60);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.6;
controls.maxDistance = 8.5;
controls.maxPolarAngle = Math.PI * 0.53;
controls.rotateSpeed = isTouch ? 0.6 : 0.8;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.7;
controls.screenSpacePanning = true;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

const VIEWS = {
  home: { p: [3.9, 2.75, 4.25], t: [-0.3, 1.0, -1.6] },
  screen: { p: [0, 1.6, -1.55], t: [0, 1.58, -4.5] },
  podium: { p: [-3.55, 1.85, -4.15], t: [0.2, 0.85, 1.2] },
  student: { p: [0.95, 1.18, 1.75], t: [0, 1.45, -4.5] },
  window: { p: [2.5, 1.7, 0.5], t: [-5, 1.6, 0] },
  back: { p: [-1.2, 1.9, -2.6], t: [0, 1.6, 4.5] },
};
camera.position.set(...VIEWS.home.p);
controls.target.set(...VIEWS.home.t);

// ---------- 燈光 ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0xb8a58a, 1.1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.position.set(-9, 6, 1.5);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 22 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const ceilingLights = [];
for (const [x, z] of [[-2.5, -2], [2.5, -2], [0, 2]]) {
  const l = new THREE.PointLight(0xfff8ee, 9, 9, 1.6);
  l.position.set(x, 2.95, z); scene.add(l); ceilingLights.push(l);
}
const screenGlow = new THREE.PointLight(0x9fc0ff, 1.6, 4, 2);
screenGlow.position.set(0, 1.6, -3.9); scene.add(screenGlow);

// ---------- 氣泡對話 ----------
const bubbleLayer = $('#bubbles');
const bubbles = new Map();
const tmpV = new THREE.Vector3();
function say(anchor, who, text, cls = '', ms = 0) {
  hideBubble(anchor);
  const el = document.createElement('div');
  el.className = `bubble ${cls}`;
  el.innerHTML = `<span class="who">${who}</span>${text}`;
  bubbleLayer.appendChild(el);
  const b = { el, anchor, timer: null };
  if (ms) b.timer = setTimeout(() => hideBubble(anchor), ms);
  bubbles.set(anchor, b);
  if (anchor.userData?.anim) anchor.userData.anim.talk = Math.min(8, Math.max(1.5, text.length * 0.12));
  return b;
}
function hideBubble(anchor) {
  const b = bubbles.get(anchor);
  if (b) { clearTimeout(b.timer); b.el.remove(); bubbles.delete(anchor); }
}
function updateBubbles() {
  for (const [a, b] of bubbles) {
    a.getWorldPosition(tmpV);
    tmpV.y += a.userData.bubbleY ?? 1.75 * (a.scale.y || 1);
    tmpV.project(camera);
    if (tmpV.z > 1) { b.el.style.display = 'none'; continue; }
    b.el.style.display = '';
    const x = (tmpV.x * 0.5 + 0.5) * innerWidth, y = (-tmpV.y * 0.5 + 0.5) * innerHeight;
    b.el.style.left = `${Math.max(90, Math.min(innerWidth - 90, x))}px`;
    b.el.style.top = `${Math.max(120, y)}px`;
  }
}

// ---------- UI 工具 ----------
let toastT;
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
function openModal(title, html, onMount) {
  $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').hidden = false;
  onMount && onMount($('#modalBody'));
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
$('#modalClose').onclick = closeModal;
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- 主流程 ----------
let room, teacher, students = [], robot;
const clock = new THREE.Clock();

async function boot() {
  progress(0.1);
  const res = await fetch('data/course.json');
  S.course = await res.json();
  progress(0.3);

  room = buildClassroom(scene, S.course);
  progress(0.6);
  robot = room.robot; robot.userData.bubbleY = 0.6;

  // 老師
  teacher = makePerson({ skin: 0xf0c7a4, hair: 0x2b1d14, hairStyle: 'bob', shirt: 0xeaf2ff, vest: 0x34507f, pants: 0x2b2f3a, glasses: true, badge: 0xffd84d, scale: 1.03 });
  teacher.position.set(-1.7, 0.15, -3.85);
  teacher.userData.name = '林老師';
  teacher.userData.walk = null;
  scene.add(teacher);
  markPerson(teacher, '林老師', '點擊：老師講解目前投影片');

  // 學生
  const names = ['小安', '子晴', '宇恩', '品妤', '柏翰', '語彤', '承恩', '芷涵', '冠廷', '思妤', '俊宇', '欣妍', '家豪', '詠晴', '彥廷', '佳穎', '睿哲', '雨萱', '昱辰', '心怡', '浩然', '亭妤'];
  const empty = new Set([7, 20]);
  let n = 0;
  for (const seat of room.seats) {
    if (empty.has(seat.idx)) { makeChairMovable(seat.chair); continue; }
    const look = studentLook(n);
    const p = makePerson(look);
    sit(p, 0.46);
    p.position.set(seat.x, 0, seat.z + 0.56);
    p.rotation.y = Math.PI;
    p.userData.name = names[n % names.length];
    p.userData.seat = seat;
    p.userData.anim.state = ['idle', 'write', 'idle', 'type', 'look'][n % 5];
    p.userData.nextAct = 3 + Math.random() * 8;
    scene.add(p); students.push(p);
    markPerson(p, `${p.userData.name}（${seat.idx + 1} 號）`, '點擊：和同學互動（提問 / 回答）');
    n++;
  }
  progress(0.8);

  wireInteractions();
  buildUnitList();
  await loadUnit(0, 0, true);
  progress(1);

  $('#enterBtn').hidden = false;
  $('#enterBtn').onclick = async () => {
    $('#loader').classList.add('hide');
    await initAudio();
    setAmbient('fan', S.fanLevel > 0);
    sfx('pop');
    setTimeout(() => {
      say(teacher, '林老師', `同學好！歡迎來到「AIGC × 視覺設計」課程 👋 今天我們上 <b>${esc(curUnit().id)} ${esc(curUnit().title)}</b>。點我可以聽講解，也可以點同學、講桌、大觸屏互動喔！`, 'teacher', 9000);
      speak(`同學好！歡迎來到 AIGC 與視覺設計課程。今天我們上 ${curUnit().title}`);
    }, 500);
    if (!localStorage.getItem('aigc-help-seen')) { setTimeout(showHelp, 1200); try { localStorage.setItem('aigc-help-seen', '1'); } catch (e) {} }
  };
  animate();
}

function markPerson(p, name, tip) {
  p.traverse((m) => { if (m.isMesh) { m.userData.interact = { name, tip, person: p }; room.interact.push(m); } });
}
function makeChairMovable(chair) {
  chair.userData.movable = { name: '空椅子' };
  room.movables.push(chair);
  chair.traverse((m) => { if (m.isMesh) { m.userData.interact = { name: '空椅子', tip: '按住拖曳：移動椅子', drag: true }; room.interact.push(m); } });
}

// ---------- 課程 / 投影片 ----------
const curUnit = () => S.course[S.unit];
const slideKey = (u, i) => `${u.id}-${pad2(i + 1)}`;
const imgCache = new Map();
function loadImg(u, i) {
  const key = slideKey(u, i);
  if (imgCache.has(key)) return imgCache.get(key);
  const pr = new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => { // 後備：原始 PNG
      const im2 = new Image(); im2.onload = () => resolve(im2); im2.onerror = () => resolve(null);
      im2.src = `Images/${u.id}(${i + 1}).png`;
    };
    img.src = `assets/slides/${key}.webp`;
  });
  imgCache.set(key, pr);
  return pr;
}

async function loadUnit(ui, si = 0, silent) {
  S.unit = (ui + S.course.length) % S.course.length;
  const u = curUnit();
  $('#unitTitle').textContent = `第 ${u.week} 週｜${u.id} ${u.title}`;
  $('#infoUnit').textContent = `單元 ${u.id}`;
  $('#infoWeek').textContent = `第 ${u.week} 週・${u.weekTitle}`;
  $('#infoGoals').innerHTML = u.goals.map((g) => `<li>${esc(g)}</li>`).join('');
  $('#thumbs').innerHTML = u.sections.map((s, i) => `<button data-i="${i}" title="${esc(s.title)}"><img loading="lazy" src="assets/thumbs/${slideKey(u, i)}.webp" alt="${esc(s.title)}"><span>${i + 1}</span></button>`).join('');
  $('#thumbs').querySelectorAll('button').forEach((b) => b.onclick = () => gotoSlide(+b.dataset.i));
  document.querySelectorAll('.unit-item').forEach((b) => b.classList.toggle('active', +b.dataset.u === S.unit));
  stopVideoOnScreen();
  await gotoSlide(si, silent);
  if (!silent) toast(`📚 已切換到單元 ${u.id}：${u.title}`);
}

async function gotoSlide(i, silent) {
  const u = curUnit();
  S.slide = Math.max(0, Math.min(9, i));
  const img = await loadImg(u, S.slide);
  room.screen.setImage(img, u.title, `${S.slide + 1}/10`);
  $('#slideCount').textContent = `${S.slide + 1} / 10`;
  const s = u.sections[S.slide] || u.sections[0];
  $('#secId').textContent = s.id;
  $('#secTitle').textContent = s.title;
  $('#secQ').textContent = `❓ ${s.question}`;
  $('#secPts').innerHTML = s.points.map((p) => `<li>${esc(p)}</li>`).join('');
  $('#secTags').innerHTML = s.tags.map((t) => `<span>#${esc(t)}</span>`).join('');
  $('#thumbs').querySelectorAll('button').forEach((b) => b.classList.toggle('active', +b.dataset.i === S.slide));
  if (!silent) sfx('slide');
  // 預載下一張
  if (S.slide < 9) loadImg(u, S.slide + 1);
  // 學生抬頭看螢幕
  students.forEach((p) => { if (Math.random() < 0.5 && p.userData.anim.state !== 'raise') { p.userData.anim.state = 'look'; p.userData.anim.lookY = 0; } });
}
function nextSlide() {
  if (S.slide < 9) gotoSlide(S.slide + 1);
  else { toast('🎉 本單元最後一張！可以做「課堂測驗」或切換下一單元'); }
}
function prevSlide() { if (S.slide > 0) gotoSlide(S.slide - 1); else toast('已經是第一張'); }

function buildUnitList() {
  const weeks = new Map();
  S.course.forEach((u, i) => { if (!weeks.has(u.week)) weeks.set(u.week, { t: u.weekTitle, units: [] }); weeks.get(u.week).units.push([u, i]); });
  $('#unitList').innerHTML = [...weeks].map(([w, d]) => `
    <div class="week"><h4><em>W${w}</em>${esc(d.t)}</h4>
    ${d.units.map(([u, i]) => `<button class="unit-item" data-u="${i}"><b>${u.id}</b><span>${esc(u.title)}</span></button>`).join('')}
    </div>`).join('');
  $('#unitList').querySelectorAll('.unit-item').forEach((b) => b.onclick = () => {
    loadUnit(+b.dataset.u); if (innerWidth < 900) toggleDrawer('unitDrawer', false);
  });
}

// ---------- 老師講解 ----------
let explainToken = 0;
async function teacherExplain() {
  const token = ++explainToken;
  S.explaining = true;
  const u = curUnit(), s = u.sections[S.slide];
  walkTeacher(S.slide % 2 ? 1.45 : -1.45, -3.85);
  await wait(1200);
  if (token !== explainToken) return;
  teacher.userData.anim.state = 'point';
  teacher.rotation.y = teacher.position.x < 0 ? 0.5 : -0.5;
  students.forEach((p) => { if (p.userData.anim.state !== 'raise') { p.userData.anim.state = 'look'; p.userData.anim.lookY = (p.position.x > 0 ? 0.25 : -0.25); } });
  const lines = [`📌 <b>${esc(s.title)}</b><br>${esc(s.question)}`, ...s.points.slice(0, 4).map((p, i) => `<b>${i + 1}.</b> ${esc(p)}`)];
  for (let i = 0; i < lines.length; i++) {
    if (token !== explainToken) return;
    say(teacher, '林老師', lines[i], 'teacher');
    teacher.userData.anim.state = i === 0 ? 'point' : 'talk';
    const plain = lines[i].replace(/<[^>]+>/g, '');
    await new Promise((r) => {
      let done = false; const fin = () => { if (!done) { done = true; r(); } };
      speak(plain, { onend: fin });
      setTimeout(fin, Math.max(3500, plain.length * (ttsOn() && soundOn() ? 260 : 140)));
    });
  }
  if (token !== explainToken) return;
  hideBubble(teacher);
  teacher.userData.anim.state = 'idle';
  S.explaining = false;
  // 隨機一位學生舉手
  if (!S.auto && Math.random() < 0.6) {
    const st = students[Math.floor(Math.random() * students.length)];
    st.userData.anim.state = 'raise'; sfx('hand');
    say(st, st.userData.name, '老師！我有問題 🙋（點我發問）', '', 5000);
    st.userData.wantAsk = true;
  }
  return true;
}
function stopExplain() { explainToken++; S.explaining = false; stopSpeak(); hideBubble(teacher); teacher.userData.anim.state = 'idle'; }

function walkTeacher(x, z) {
  teacher.userData.walk = { x, z };
  teacher.userData.anim.state = 'walk';
}

// ---------- 學生互動 ----------
const STUDENT_LINES = {
  1: ['我用 AI 幫我發想了 20 個主題，再自己挑 3 個！', '使用 AI 要記得標示出處喔！'],
  2: ['我在做品牌情緒板，AI 給了好多配色靈感！', 'Logo 要簡潔、好辨識，縮小也看得清楚。'],
  3: ['AI 生成的 Logo 太複雜了，我正在簡化成向量圖。', '去背之後顏色要再統一一下～'],
  4: ['這份資料用時間軸呈現比較清楚！', '我把文字整理成分類和階層了。'],
  5: ['AI 幫我摘要，但數據我有再查核一次！', '圖示風格要一致，看起來才專業。'],
  6: ['知識圖卡要有主標、重點句和引用來源。', '我把長文拆成 4 張連續圖卡了！'],
  7: ['IG 貼文用 4:5 比例比較好看！', '封面要一眼就吸引人點進來。'],
  8: ['我把 Logo 延伸做成活動海報和名片了！', '整套視覺系統顏色一致超有感！'],
  9: ['我的作品集有記錄提示詞和修正歷程。', '發表時要說明設計理念和 AI 使用策略。'],
};
async function studentInteract(p) {
  const u = curUnit();
  if (p.userData.wantAsk || Math.random() < 0.45) {
    p.userData.wantAsk = false;
    const s = u.sections[S.slide];
    p.userData.anim.state = 'raise'; sfx('hand');
    say(p, p.userData.name, `老師，請問：${esc(s.question)}`, '', 6000);
    speak(`老師，請問：${s.question}`, { pitch: 1.25, rate: 1.1 });
    await wait(2600);
    p.userData.anim.state = 'look';
    teacher.userData.anim.state = 'talk';
    teacher.lookAt(p.position.x, teacher.position.y, p.position.z);
    const ans = s.points[0] || s.title;
    say(teacher, '林老師', `好問題，${esc(p.userData.name)}！${esc(ans)}`, 'teacher', 9000);
    await wait(700);
    speak(`好問題！${ans}`);
    await wait(5000);
    teacher.userData.anim.state = 'idle';
  } else if (Math.random() < 0.5) {
    const s = u.sections[S.slide];
    const tag = s.tags[Math.floor(Math.random() * s.tags.length)] || s.title;
    p.userData.anim.state = 'cheer'; sfx('right');
    say(p, p.userData.name, `我知道！這頁的關鍵概念是「${esc(tag)}」！`, '', 4000);
    speak(`我知道！這頁的關鍵概念是${tag}`, { pitch: 1.3, rate: 1.1 });
    await wait(2200);
    p.userData.anim.state = 'write';
  } else {
    const arr = STUDENT_LINES[u.week] || STUDENT_LINES[1];
    p.userData.anim.state = 'talk';
    const line = arr[Math.floor(Math.random() * arr.length)];
    say(p, p.userData.name, line, '', 4200);
    speak(line, { pitch: 1.25, rate: 1.1 });
    await wait(3000);
    p.userData.anim.state = 'type';
  }
}

// ---------- AI 助教 ----------
const ROBOT_TIPS = [
  ['提示詞公式', 'Role（角色）+ Task（任務）+ Subject（主題）+ Style（風格）+ Composition（構圖）+ Constraints（限制）'],
  ['Logo 提示詞範例', 'minimalist flat vector logo of a coffee leaf, single color, white background, simple geometric shapes, no text'],
  ['資訊圖表提示', '請把以下文字整理成 5 個重點，並建議最適合的圖表類型（比較、流程、時間軸、比例）'],
  ['知識圖卡腳本', '請將這篇文章改寫成 4 張知識圖卡腳本：每張含主標題、副標題、1 句重點、圖像建議'],
  ['負面提示', '加上 no text, no watermark, no blurry 可以減少亂碼與浮水印'],
  ['倫理提醒', '不要寫 in the style of 在世藝術家；作品交付前記得標示 AI 參與並查核事實！'],
  ['風格一致', '系列圖卡固定：色票 HEX、字體、插畫風格關鍵字、圖示線條粗細'],
];
function robotTalk() {
  const [t, d] = ROBOT_TIPS[Math.floor(Math.random() * ROBOT_TIPS.length)];
  sfx('robot');
  robot.userData.spin = 1.2;
  say(robot, '🤖 AI 助教小 G', `<b>${esc(t)}</b><br><code style="font-size:12px">${esc(d)}</code>`, 'robot', 8000);
}

// ---------- 互動 / 射線 ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let down = null, dragging = null, drawing = false, lastInk = null, hoverT = 0;
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const dragHit = new THREE.Vector3();
const dragOff = new THREE.Vector3();

function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(room.interact, false);
  return hits[0] || null;
}
const movableOf = (o) => { while (o) { if (o.userData?.movable) return o; o = o.parent; } return null; };

function wireInteractions() {
  const el = renderer.domElement;
  // 捕獲階段：先於 OrbitControls 判斷是否要拖曳物件 / 在觸屏上畫線
  stage.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    stopTour();
    const h = pick(e);
    down = { x: e.clientX, y: e.clientY, hit: h, t: performance.now(), id: e.pointerId };
    if (!h) return;
    const mv = movableOf(h.object);
    if (mv) { controls.enabled = false; down.mv = mv; }
    if (h.object === room.screenMesh && room.screen.tool === 'pen') {
      const a = room.screen.hit(h.uv);
      if (a.action === 'content') { controls.enabled = false; drawing = true; lastInk = a; }
    }
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (down && down.mv && !dragging) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) {
        dragging = down.mv;
        dragPlane.constant = -dragging.position.y;
        const r = renderer.domElement.getBoundingClientRect();
        ndc.set(((down.x - r.left) / r.width) * 2 - 1, -((down.y - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera); ray.ray.intersectPlane(dragPlane, dragHit);
        dragOff.copy(dragging.position).sub(dragHit);
        dragging.userData.lift = 0.06;
        sfx('drag');
      }
    }
    if (dragging) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(dragPlane, dragHit)) {
        const p = dragHit.add(dragOff);
        dragging.position.x = THREE.MathUtils.clamp(p.x, -ROOM.w / 2 + 0.3, ROOM.w / 2 - 0.3);
        dragging.position.z = THREE.MathUtils.clamp(p.z, -ROOM.d / 2 + 0.3, ROOM.d / 2 - 0.3);
      }
      return;
    }
    if (drawing) {
      const h = pick(e);
      if (h && h.object === room.screenMesh) {
        const a = room.screen.hit(h.uv);
        if (a.action === 'content' && lastInk) { room.screen.stroke(lastInk, a); room.screen.render(); }
        lastInk = a.action === 'content' ? a : null;
      }
      return;
    }
    // 滑鼠懸停提示（桌機）
    if (!isTouch && !down) {
      const now = performance.now();
      if (now - hoverT < 60) return; hoverT = now;
      const h = pick(e), tt = $('#tooltip');
      if (h && h.object.userData.interact) {
        const it = h.object.userData.interact;
        tt.innerHTML = `<b>${esc(it.name)}</b>　${esc(it.tip || '')}`;
        tt.style.left = `${e.clientX + 14}px`; tt.style.top = `${e.clientY + 14}px`;
        tt.classList.add('show'); el.style.cursor = 'pointer';
      } else { tt.classList.remove('show'); el.style.cursor = 'grab'; }
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (dragging) { dragging.userData.lift = 0; sfx('drag'); toast(`📦 已移動：${dragging.userData.movable.name}`); }
    else if (drawing) { /* 結束畫線 */ }
    else if (moved < 8 && down.hit) handleClick(down.hit);
    dragging = null; drawing = false; lastInk = null; down = null;
    controls.enabled = true;
  });
  window.addEventListener('pointercancel', () => { dragging = null; drawing = false; down = null; controls.enabled = true; });
}

function handleClick(hit) {
  initAudio();
  const o = hit.object, it = o.userData.interact;
  if (!it) return;
  if (it.person) {
    sfx('pop');
    if (it.person === teacher) { if (S.explaining) stopExplain(); else teacherExplain(); }
    else studentInteract(it.person);
    return;
  }
  if (it.screen) return screenAction(room.screen.hit(hit.uv));
  if (it.drag) { sfx('click'); toast(`👉 按住「${it.name}」拖曳即可移動`); return; }
  sfx('click');
  switch (it.name) {
    case '電子講桌':
      sfx('key');
      room.podium.btns.forEach((b, i) => setTimeout(() => { b.material.emissive.setHex(0xffd84d); setTimeout(() => b.material.emissive.setHex(0x2f6bff), 300); }, i * 80));
      toggleDrawer('unitDrawer', true);
      toast('🎛️ 智慧講桌中控：請選擇要上課的單元');
      break;
    case '實物投影機': {
      const d = room.docCam; d.on = !d.on;
      toast(d.on ? '📷 實物投影機啟動：機械臂展開、補光燈開啟' : '📷 實物投影機關閉');
      break;
    }
    case '麥克風':
      room.mic.on = !room.mic.on;
      room.mic.led.material.color.setHex(room.mic.on ? 0xff3344 : 0x333333);
      toast(room.mic.on ? '🎙️ 麥克風開啟' : '🎙️ 麥克風靜音');
      break;
    case '教材': case '班級書櫃': showMaterial(); break;
    case '百葉窗':
      S.blindsOpen = !S.blindsOpen;
      room.blinds.forEach((b) => b.userData.target = S.blindsOpen ? 0.9 : 0);
      toast(S.blindsOpen ? '🪟 拉起百葉窗：陽光灑進教室' : '🪟 放下百葉窗：適合觀看投影');
      break;
    case '白板': {
      const g = o.parent; const out = g.userData.target === g.userData.baseX;
      g.userData.target = out ? g.userData.baseX + Math.sign(g.userData.baseX) * 0.9 : g.userData.baseX;
      sfx('door'); break;
    }
    case '時鐘': {
      const d = new Date(); toast(`🕒 現在時間 ${d.getHours()}:${pad2(d.getMinutes())}`); break;
    }
    case '廣播鐘': ringBell(); break;
    case '學生作品': {
      const k = o.userData.poster;
      openModal('🖼️ AIGC 作品展', `<img class="slide-big" src="assets/slides/${k}.webp" alt="作品"><p>同學運用 AIGC 完成的視覺作品（單元 ${k.slice(0, 3)}）。觀察它的版面、配色與資訊層級！</p>`);
      break;
    }
    case '前門': case '後門': {
      const d = o.parent; d.userData.target = d.userData.target ? 0 : 1; sfx('door');
      toast(d.userData.target ? `🚪 ${it.name}打開` : `🚪 ${it.name}關上`);
      break;
    }
    case '課程表': showSyllabus(); break;
    case 'AI 使用規範': showEthics(); break;
    case '冷氣': {
      const a = room.ac; a.on = !a.on;
      a.led.material.color.setHex(a.on ? 0x33ff88 : 0x444444); a.particles.visible = a.on;
      setAmbient('ac', a.on);
      toast(a.on ? '❄️ 冷氣開啟 26°C（節能溫度）' : '❄️ 冷氣關閉');
      break;
    }
    case '電燈開關': toggleLights(); break;
    case '吊扇': case '吊扇開關': {
      S.fanLevel = (S.fanLevel + 1) % 4;
      room.fans.forEach((f) => f.target = S.fanLevel * 4.5);
      room.fanSwitch.rotation.z = -S.fanLevel * 0.8;
      setAmbient('fan', S.fanLevel > 0);
      toast(S.fanLevel ? `🌀 吊扇 ${['', '弱', '中', '強'][S.fanLevel]}風` : '🌀 吊扇關閉');
      break;
    }
    case '飲水機': sfx('pop'); toast('💧 記得多喝水！專心上課也要照顧身體'); break;
    case 'AI 助教小 G': robotTalk(); break;
    case '校徽': case '課程 Logo':
      openModal('🏫 校徽與課程 Logo', '<div style="display:flex;gap:24px;align-items:center;justify-content:center;flex-wrap:wrap"><img src="assets/brand/school-emblem.png" alt="校徽" style="width:140px"><img src="assets/brand/course-logo.png" alt="課程 Logo" style="width:220px;border-radius:50%"></div><p style="text-align:center">課程 Logo 融合人像、眼睛與資料圖表，象徵「人類洞察 × AI 生成 × 視覺設計」。</p>'); break;
    default:
      if (it.name.startsWith('置物櫃')) { const pv = o.parent; pv.userData.target = pv.userData.target ? 0 : 1; sfx('door'); }
  }
}

function screenAction(a) {
  switch (a.action) {
    case 'prev': prevSlide(); break;
    case 'next': nextSlide(); break;
    case 'pen':
      room.screen.tool = room.screen.tool === 'pen' ? 'none' : 'pen';
      room.screen.render();
      toast(room.screen.tool === 'pen' ? '✏️ 畫筆模式：在觸屏上拖曳即可畫重點（再點一次關閉）' : '✏️ 已關閉畫筆');
      sfx('switch'); break;
    case 'clear': room.screen.clearInk(); room.screen.render(); sfx('switch'); break;
    case 'video': if (room.screen.video) stopVideoOnScreen(); else openVideo(); break;
    case 'home': gotoSlide(0); break;
    case 'content': if (room.screen.tool !== 'pen') (a.half === 'L' ? prevSlide() : nextSlide()); break;
  }
}

// ---------- 環境控制 ----------
function toggleLights() {
  S.lightsOn = !S.lightsOn;
  ceilingLights.forEach((l) => l.visible = S.lightsOn);
  room.tubeMat.emissiveIntensity = S.lightsOn ? 1.2 : 0.02;
  hemi.intensity = S.lightsOn ? 1.1 : 0.45;
  room.lightSwitch.forEach((k) => k.rotation.x = S.lightsOn ? 0 : 0.35);
  sfx('switch');
  toast(S.lightsOn ? '💡 日光燈開啟' : '💡 日光燈關閉（投影模式）');
}

async function ringBell() {
  const ms = bell();
  toast('🔔 叮咚～上課鐘響！ 班長：起立、敬禮、坐下');
  students.forEach((p, i) => setTimeout(() => { stand(p); p.userData.anim.state = 'idle'; }, 600 + i * 40));
  await wait(2600);
  students.forEach((p) => p.userData.anim.state = 'look');
  say(teacher, '林老師', '同學好～請坐！', 'teacher', 2500);
  await wait(1800);
  students.forEach((p, i) => setTimeout(() => { sit(p, 0.46); p.userData.anim.state = 'idle'; }, i * 50));
  return ms;
}

// ---------- 影片 ----------
const video = $('#lessonVideo');
function openVideo() {
  const u = curUnit();
  video.src = `Movies/${u.id}.mp4`;
  $('#videoTitle').textContent = `🎬 單元 ${u.id}｜${u.title}`;
  $('#videoModal').hidden = false;
  video.play().catch(() => {});
  room.screen.setVideo(video, u.title);
}
function closeVideo(keep) {
  $('#videoModal').hidden = true;
  if (!keep) stopVideoOnScreen();
}
function stopVideoOnScreen() {
  if (!video.paused) video.pause();
  if (room?.screen.video) { room.screen.clearVideo(); }
}
$('#videoClose').onclick = () => closeVideo(false);
$('#videoToScreen').onclick = () => { closeVideo(true); setView('screen'); toast('📺 影片已投放到大觸屏（點觸屏「影片」鈕可停止）'); };
video.addEventListener('error', () => toast('⚠️ 找不到影片檔，請確認 Movies 資料夾已上傳', 3500));

// ---------- 彈窗內容 ----------
function showSyllabus() {
  const weeks = new Map();
  S.course.forEach((u) => { if (!weeks.has(u.week)) weeks.set(u.week, { t: u.weekTitle, units: [] }); weeks.get(u.week).units.push(u); });
  openModal('📅 AIGC 視覺設計｜課程大綱', `<table class="syl"><tr><th>週</th><th>單元主題</th><th>核心學習重點</th></tr>
    ${[...weeks].map(([w, d]) => `<tr><td>${w}</td><td><b>${esc(d.t)}</b></td><td>${d.units.map((u) => `<a href="#" data-u="${S.course.indexOf(u)}">${u.id}</a> ${esc(u.title)}`).join('<br>')}</td></tr>`).join('')}</table>`,
  (b) => b.querySelectorAll('a[data-u]').forEach((a) => a.onclick = (e) => { e.preventDefault(); closeModal(); loadUnit(+a.dataset.u); }));
}
function showEthics() {
  const u = S.course.find((x) => x.id === '1-2');
  openModal('⚖️ AI 使用規範（單元 1-2）', u.sections.map((s) => `<details><summary>${esc(s.id)} ${esc(s.title)}</summary><p>${esc(s.question)}</p><ul>${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></details>`).join(''));
}
function showMaterial() {
  const u = curUnit();
  openModal(`📖 教材｜${u.id} ${u.title}`, `<p><b>學習目標</b></p><ul>${u.goals.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
    ${u.sections.map((s, i) => `<details><summary>${esc(s.id)} ${esc(s.title)}</summary><p style="color:#a1304b">❓ ${esc(s.question)}</p><ol>${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
    <button class="btn small" data-i="${i}">在大觸屏開啟此頁</button></details>`).join('')}`,
  (b) => b.querySelectorAll('button[data-i]').forEach((x) => x.onclick = () => { closeModal(); gotoSlide(+x.dataset.i); setView('screen'); }));
}
function showSlideBig() {
  const u = curUnit();
  const render = (b) => {
    b.innerHTML = `<img class="slide-big" src="assets/slides/${slideKey(u, S.slide)}.webp" onerror="this.src='Images/${u.id}(${S.slide + 1}).png'" alt="投影片">
      <div class="slide-nav"><button class="btn" id="bp">◀ 上一張</button><b>${S.slide + 1} / 10</b><button class="btn" id="bn">下一張 ▶</button></div>`;
    b.querySelector('#bp').onclick = async () => { await gotoSlide(S.slide - 1); render(b); };
    b.querySelector('#bn').onclick = async () => { await gotoSlide(S.slide + 1); render(b); };
  };
  openModal(`🔍 ${u.id} ${u.title}`, '', render);
}
function showHelp() {
  openModal('❔ 操作說明', `<div class="help-grid">
    <section><h3>🖱️ 桌機</h3><ul><li>左鍵拖曳：旋轉視角</li><li>滾輪：縮放</li><li>右鍵拖曳：平移</li><li>←/→：翻頁，H：回全景</li></ul></section>
    <section><h3>📱 手機 / 平板</h3><ul><li>單指拖曳：旋轉</li><li>雙指捏合：縮放（雙指拖曳平移）</li><li>點一下物件：互動</li><li>🏠 按鈕：回到全景</li></ul></section>
    <section><h3>🧑‍🏫 人物互動</h3><ul><li>點老師：講解目前投影片</li><li>點同學：提問、回答、分享作品</li><li>點 AI 助教小 G：提示詞技巧</li></ul></section>
    <section><h3>🏫 教室物件</h3><ul><li>大觸屏：翻頁、畫筆、播放影片</li><li>電子講桌：選擇單元、實物投影機、麥克風</li><li>電燈/吊扇開關、冷氣、百葉窗、門、置物櫃、白板</li><li>椅子、回收桶、盆栽、機器人：按住拖曳移動</li></ul></section>
  </div>`);
}

// ---------- 測驗 ----------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function makeQuiz(u) {
  const qs = [];
  const secs = shuffle([...u.sections]).slice(0, 5);
  secs.forEach((s, k) => {
    if (k % 2 === 0) {
      const pt = s.points[Math.floor(Math.random() * s.points.length)];
      const wrong = shuffle(u.sections.filter((x) => x !== s)).slice(0, 3);
      qs.push({ q: '下列這段重點，屬於哪一個小節的內容？', quote: pt, opts: shuffle([s, ...wrong].map((x) => ({ t: x.title, ok: x === s }))) });
    } else {
      const tag = s.tags[Math.floor(Math.random() * s.tags.length)];
      const others = shuffle(S.course.flatMap((x) => x.sections).filter((x) => !s.tags.includes(x.tags[0])).map((x) => x.tags[0]).filter(Boolean));
      const wrong = [...new Set(others)].slice(0, 3);
      qs.push({ q: `「${s.question}」這個問題，最相關的關鍵概念是？`, opts: shuffle([{ t: tag, ok: true }, ...wrong.map((w) => ({ t: w, ok: false }))]) });
    }
  });
  return qs;
}
function startQuiz() {
  const u = curUnit(), qs = makeQuiz(u);
  let i = 0, score = 0;
  openModal(`📝 課堂測驗｜${u.id} ${u.title}`, '', (b) => {
    const render = () => {
      if (i >= qs.length) {
        const stars = '⭐'.repeat(score) + '☆'.repeat(qs.length - score);
        b.innerHTML = `<div style="text-align:center"><div style="font-size:42px">${stars}</div><h3>得分 ${score} / ${qs.length}</h3><p>${score >= 4 ? '太棒了！全班為你歡呼 🎉' : '再複習一下投影片與教材，再挑戰一次！'}</p>
          <button class="btn primary" id="again">再測一次</button> <button class="btn" id="done">回到教室</button></div>`;
        b.querySelector('#again').onclick = () => { closeModal(); startQuiz(); };
        b.querySelector('#done').onclick = closeModal;
        if (score >= 4) { sfx('right'); students.forEach((p) => { p.userData.anim.state = 'cheer'; setTimeout(() => p.userData.anim.state = 'idle', 3500); }); }
        return;
      }
      const q = qs[i];
      b.innerHTML = `<div class="progress"><i style="width:${(i / qs.length) * 100}%"></i></div>
        <div class="quiz-q">第 ${i + 1} 題：${esc(q.q)}</div>${q.quote ? `<div class="quiz-quote">${esc(q.quote)}</div>` : ''}
        <div class="quiz-opts">${q.opts.map((o, k) => `<button data-k="${k}">${'ABCD'[k]}. ${esc(o.t)}</button>`).join('')}</div>
        <div class="quiz-foot"><span>目前得分 ${score}</span><span>${i + 1} / ${qs.length}</span></div>`;
      b.querySelectorAll('.quiz-opts button').forEach((btn) => btn.onclick = () => {
        const o = q.opts[+btn.dataset.k];
        b.querySelectorAll('.quiz-opts button').forEach((x, k) => { x.disabled = true; if (q.opts[k].ok) x.classList.add('right'); });
        if (o.ok) { score++; sfx('right'); } else { btn.classList.add('wrong'); sfx('wrong'); }
        setTimeout(() => { i++; render(); }, 1100);
      });
    };
    render();
  });
}

// ---------- 自動上課 / 導覽 ----------
async function autoLesson() {
  S.auto = !S.auto;
  $('#autoBtn').classList.toggle('on', S.auto);
  if (!S.auto) { stopExplain(); toast('⏸️ 自動上課暫停'); return; }
  toast('▶️ 自動上課：老師將逐頁講解');
  setView('home');
  while (S.auto) {
    const ok = await teacherExplain();
    if (!S.auto || !ok) break;
    await wait(800);
    if (S.slide >= 9) { S.auto = false; $('#autoBtn').classList.remove('on'); toast('✅ 本單元講解完畢，來做課堂測驗吧！', 3500); break; }
    await gotoSlide(S.slide + 1);
  }
}

let camAnim = null;
function setView(name, dur = 1.4) {
  const v = VIEWS[name]; if (!v) return;
  camAnim = { fp: camera.position.clone(), ft: controls.target.clone(), tp: new THREE.Vector3(...v.p), tt: new THREE.Vector3(...v.t), t: 0, dur };
}
const TOUR = ['home', 'screen', 'podium', 'window', 'back', 'student', 'home'];
async function startTour() {
  if (S.touring) return stopTour();
  S.touring = true; $('#tourBtn').classList.add('on');
  toast('🎥 自動導覽中（觸碰畫面可停止）');
  for (const v of TOUR) {
    if (!S.touring) break;
    setView(v, 2.4);
    await wait(3600);
  }
  stopTour();
}
function stopTour() { if (!S.touring) return; S.touring = false; $('#tourBtn').classList.remove('on'); }

// ---------- 介面事件 ----------
function toggleDrawer(id, force) {
  const d = document.getElementById(id);
  const open = force ?? !d.classList.contains('open');
  d.classList.toggle('open', open);
  if (open && innerWidth < 900) document.querySelectorAll('.drawer').forEach((x) => { if (x.id !== id) x.classList.remove('open'); });
}
$('#menuBtn').onclick = () => toggleDrawer('unitDrawer');
$('#infoBtn').onclick = () => toggleDrawer('infoPanel');
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => toggleDrawer(b.dataset.close, false));
$('#prevBtn').onclick = () => { initAudio(); prevSlide(); };
$('#nextBtn').onclick = () => { initAudio(); nextSlide(); };
$('#zoomSlideBtn').onclick = showSlideBig;
$('#videoBtn').onclick = () => { initAudio(); openVideo(); };
$('#teachBtn').onclick = () => { initAudio(); if (S.explaining) stopExplain(); else teacherExplain(); };
$('#autoBtn').onclick = () => { initAudio(); autoLesson(); };
$('#quizBtn').onclick = startQuiz;
$('#bellBtn').onclick = async () => { await initAudio(); ringBell(); };
$('#homeBtn').onclick = () => { stopTour(); setView('home'); };
$('#tourBtn').onclick = startTour;
document.querySelectorAll('[data-view]').forEach((b) => b.onclick = () => { stopTour(); setView(b.dataset.view); });
$('#helpBtn').onclick = showHelp;
$('#soundBtn').onclick = async () => { await initAudio(); setSound(!soundOn()); $('#soundBtn').classList.toggle('off', !soundOn()); $('#soundBtn').textContent = soundOn() ? '🔊' : '🔇'; };
$('#ttsBtn').onclick = () => { setTTS(!ttsOn()); $('#ttsBtn').classList.toggle('off', !ttsOn()); toast(ttsOn() ? '🗣️ 語音朗讀開啟' : '🗣️ 語音朗讀關閉'); };
if (innerWidth >= 1200) $('#infoPanel').classList.add('open');

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowRight') nextSlide();
  else if (e.key === 'ArrowLeft') prevSlide();
  else if (e.key.toLowerCase() === 'h') setView('home');
  else if (e.key === 'Escape') { closeModal(); if (!$('#videoModal').hidden) closeVideo(false); }
});

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 動畫迴圈 ----------
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
let screenT = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;

  // 鏡頭轉場
  if (camAnim) {
    camAnim.t += dt / camAnim.dur;
    const k = ease(Math.min(1, camAnim.t));
    camera.position.lerpVectors(camAnim.fp, camAnim.tp, k);
    controls.target.lerpVectors(camAnim.ft, camAnim.tt, k);
    if (camAnim.t >= 1) camAnim = null;
  }
  controls.update();
  // 鏡頭限制在教室內
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -ROOM.w / 2 + 0.15, ROOM.w / 2 - 0.15);
  camera.position.y = THREE.MathUtils.clamp(camera.position.y, 0.3, ROOM.h - 0.12);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, -ROOM.d / 2 + 0.25, ROOM.d / 2 - 0.15);

  // 場景更新
  room.updaters.forEach((f) => f(dt, t));
  room.fans.forEach((f) => { f.speed += (f.target - f.speed) * dt * 0.8; f.rotor.rotation.y += f.speed * dt; });
  room.blinds.forEach((b) => {
    const u = b.userData; u.open += (u.target - u.open) * dt * 3;
    u.slats.forEach((s, i) => { s.position.y = -0.04 - i * 0.075 * (1 - u.open * 0.92); s.rotation.z = u.open < 0.4 ? 1.3 : 0; });
  });
  const blindF = room.blinds[0].userData.open;
  sun.intensity = 0.4 + 2.4 * Math.min(1, blindF * 1.3);
  room.doors.forEach((d) => { const u = d.userData; u.open += (u.target - u.open) * dt * 4; d.rotation.y = -u.open * 1.6; });
  room.lockers.forEach((d) => { const u = d.userData; u.open += (u.target - u.open) * dt * 5; d.rotation.y = -u.open * 1.7; });
  room.boards.forEach((g) => { g.position.x += (g.userData.target - g.position.x) * dt * 3; });
  // 實物投影機
  const dc = room.docCam;
  dc.arm.rotation.x += ((dc.on ? 0.45 : -0.2) - dc.arm.rotation.x) * dt * 3;
  dc.head.rotation.x += ((dc.on ? -0.45 : 0.2) - dc.head.rotation.x) * dt * 3;
  dc.lampM.emissiveIntensity += ((dc.on ? 2 : 0) - dc.lampM.emissiveIntensity) * dt * 4;
  dc.light.intensity = dc.lampM.emissiveIntensity * 1.5;
  // 冷氣葉片
  const ac = room.ac;
  ac.flap.rotation.x += ((ac.on ? 0.5 + Math.sin(t * 0.8) * 0.4 : 0) - ac.flap.rotation.x) * dt * 2;
  // 機器人
  const rp = robot.userData.parts;
  robot.userData.spin = Math.max(0, (robot.userData.spin || 0) - dt);
  rp.head.rotation.y = Math.sin(t * 0.8) * 0.4 + (robot.userData.spin > 0 ? Math.sin(t * 12) * 0.3 : 0);
  rp.armL.rotation.z = 0.5 + Math.sin(t * 2) * 0.2; rp.armR.rotation.z = -0.5 - Math.sin(t * 2 + 1) * 0.2 - (robot.userData.spin > 0 ? 1.2 : 0);
  rp.glow.emissiveIntensity = 0.7 + Math.sin(t * 3) * 0.3;
  // 拖曳中的物件浮起
  room.movables.forEach((m) => {
    if (m.userData.baseY === undefined) m.userData.baseY = m.position.y;
    const target = m.userData.baseY + (m.userData.lift || 0);
    m.position.y += (target - m.position.y) * dt * 10;
  });

  // 老師移動
  const tw = teacher.userData.walk;
  if (tw) {
    const dx = tw.x - teacher.position.x, dz = tw.z - teacher.position.z, dist = Math.hypot(dx, dz);
    if (dist > 0.05) {
      teacher.rotation.y = Math.atan2(dx, dz);
      const sp = Math.min(dist, dt * 1.1);
      teacher.position.x += dx / dist * sp; teacher.position.z += dz / dist * sp;
    } else { teacher.userData.walk = null; teacher.rotation.y = 0; if (teacher.userData.anim.state === 'walk') teacher.userData.anim.state = 'idle'; }
  } else if (!S.explaining && teacher.userData.anim.state === 'idle') {
    // 閒置時在講台上踱步
    teacher.userData.idleT = (teacher.userData.idleT || 0) + dt;
    if (teacher.userData.idleT > 12) { teacher.userData.idleT = 0; walkTeacher(-2.2 + Math.random() * 4.4, -3.8 - Math.random() * 0.2); }
  }
  updatePerson(teacher, dt, t);

  // 學生自然行為
  for (const p of students) {
    const a = p.userData.anim;
    p.userData.nextAct -= dt;
    if (p.userData.nextAct <= 0 && !bubbles.has(p) && !p.userData.wantAsk && a.seated) {
      p.userData.nextAct = 5 + Math.random() * 10;
      const r = Math.random();
      a.state = r < 0.35 ? 'look' : r < 0.6 ? 'write' : r < 0.8 ? 'type' : 'idle';
      a.lookY = (Math.random() - 0.5) * 0.8;
      if (r > 0.985) { a.state = 'raise'; p.userData.wantAsk = true; setTimeout(() => { if (p.userData.wantAsk) { p.userData.wantAsk = false; a.state = 'idle'; } }, 6000); }
    }
    updatePerson(p, dt, t);
  }

  // 觸屏：播放影片時持續更新
  screenT += dt;
  if (room.screen.video && !room.screen.video.paused) room.screen.render();
  else if (screenT > 30) { screenT = 0; room.screen.render(); }

  updateBubbles();
  renderer.render(scene, camera);
}

// ---------- PWA ----------
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW 註冊失敗', e)));
}

boot().catch((e) => {
  console.error(e);
  $('#loader .loader-card p').textContent = '載入失敗：請以本機伺服器或 GitHub Pages 開啟（不支援直接雙擊 file://）';
});
