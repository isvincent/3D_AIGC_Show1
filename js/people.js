// =========================================================
// 人物模組：以幾何體組成的低多邊形人物（老師、學生）
// 具備骨架式關節群組，可做坐姿、走路、舉手、書寫、指向等動作
// =========================================================
import * as THREE from 'three';

const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
const cap = (r, l, m) => { const g = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); g.castShadow = true; return g; };

const SKINS = [0xf2c9a5, 0xe8b48f, 0xf5d3b8, 0xd9a07a, 0xf0c09a];
const HAIRS = [0x1b1410, 0x2b1d14, 0x3a2716, 0x120d0b, 0x4b3420];

/**
 * 建立人物
 * @param {object} o 選項 { skin, hair, shirt, pants, hairStyle:'short'|'long'|'bob'|'pony', glasses, tie, scale }
 */
export function makePerson(o = {}) {
  const skin = mat(o.skin ?? SKINS[0], { roughness: 0.6 });
  const hairM = mat(o.hair ?? HAIRS[0], { roughness: 0.9 });
  const shirt = mat(o.shirt ?? 0xf5f7fb);
  const pants = mat(o.pants ?? 0x1e2a4a);
  const shoe = mat(0x1a1a1a, { roughness: 0.5 });

  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.92; root.add(hips);

  // 軀幹
  const torso = new THREE.Group(); hips.add(torso);
  const body = cap(0.16, 0.34, shirt); body.position.y = 0.3; body.scale.set(1.05, 1, 0.72); torso.add(body);
  const pelvis = cap(0.14, 0.08, pants); pelvis.position.y = 0.04; pelvis.scale.set(1.1, 1, 0.8); torso.add(pelvis);
  if (o.tie) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.01), mat(o.tie));
    tie.position.set(0, 0.36, 0.12); torso.add(tie);
  }
  if (o.vest) { // 背心 / 外套
    const v = cap(0.165, 0.3, mat(o.vest)); v.position.y = 0.29; v.scale.set(1.08, 0.98, 0.75); torso.add(v);
  }
  if (o.badge) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.01), mat(o.badge, { emissive: o.badge, emissiveIntensity: .2 }));
    b.position.set(-0.08, 0.42, 0.125); torso.add(b);
  }

  // 頭部
  const neck = cap(0.05, 0.06, skin); neck.position.y = 0.56; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.7; torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 18), skin); skull.scale.set(0.95, 1.08, 1); skull.castShadow = true; head.add(skull);
  const eyeM = mat(0x111111, { roughness: 0.3 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), eyeM);
    e.position.set(0.042 * s, 0.015, 0.108); head.add(e); eyes.push(e);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), hairM);
    brow.position.set(0.042 * s, 0.05, 0.11); brow.rotation.z = -0.1 * s; head.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), skin); ear.position.set(0.112 * s, 0, 0); ear.scale.set(0.5, 1, 0.8); head.add(ear);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12, Math.PI), mat(0xb54a4a));
  mouth.position.set(0, -0.045, 0.108); mouth.rotation.z = Math.PI; head.add(mouth);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), skin); nose.position.set(0, -0.01, 0.12); head.add(nose);
  if (o.glasses) {
    const gm = mat(0x222222, { metalness: .4 });
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 16), gm); r.position.set(0.042 * s, 0.015, 0.118); head.add(r);
    }
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.004), gm); br.position.set(0, 0.018, 0.12); head.add(br);
  }

  // 髮型
  const hs = o.hairStyle || 'short';
  const cap1 = new THREE.Mesh(new THREE.SphereGeometry(0.128, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), hairM);
  cap1.position.y = 0.012; cap1.rotation.x = -0.45; cap1.scale.set(1, 1.08, 1.05); cap1.castShadow = true; head.add(cap1);
  if (hs === 'long' || hs === 'bob' || hs === 'pony') {
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.13, hs === 'long' ? 0.32 : 0.16, 20, 1, true, Math.PI * 0.6, Math.PI * 1.8), hairM);
    back.position.set(0, hs === 'long' ? -0.09 : -0.02, -0.01); back.material.side = THREE.DoubleSide; head.add(back);
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.03), hairM); bang.position.set(0, 0.08, 0.1); bang.rotation.x = -0.3; head.add(bang);
  }
  if (hs === 'pony') {
    const p = cap(0.04, 0.16, hairM); p.position.set(0, -0.02, -0.15); p.rotation.x = 0.4; head.add(p);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 6, 12), mat(0xff6b8b)); tie.position.set(0, 0.06, -0.13); tie.rotation.x = 1.2; head.add(tie);
  }

  // 手臂（肩 → 肘）
  const arm = (side) => {
    const sh = new THREE.Group(); sh.position.set(0.21 * side, 0.47, 0); torso.add(sh);
    const up = cap(0.05, 0.2, shirt); up.position.y = -0.14; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
    const fo = cap(0.042, 0.19, o.shortSleeve ? skin : shirt); fo.position.y = -0.12; el.add(fo);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skin); hand.position.y = -0.27; hand.scale.set(0.9, 1.1, 0.7); el.add(hand);
    sh.rotation.z = 0.08 * side;
    return { sh, el, hand };
  };
  const L = arm(1), R = arm(-1);

  // 腿（髖 → 膝）
  const leg = (side) => {
    const hp = new THREE.Group(); hp.position.set(0.09 * side, 0, 0); hips.add(hp);
    const th = cap(0.07, 0.3, pants); th.position.y = -0.2; hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.43; hp.add(kn);
    const sn = cap(0.058, 0.3, pants); sn.position.y = -0.2; kn.add(sn);
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.22), shoe); sh.position.set(0, -0.44, 0.05); sh.castShadow = true; kn.add(sh);
    return { hp, kn };
  };
  const LL = leg(1), RL = leg(-1);

  if (o.skirt) {
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.25, 0.32, 20, 1, true), mat(o.skirt, { side: THREE.DoubleSide }));
    sk.position.y = -0.1; hips.add(sk); root.userData.skirt = sk;
  }

  root.scale.setScalar(o.scale ?? 1);
  root.userData.rig = { hips, torso, head, eyes, mouth, L, R, LL, RL };
  root.userData.anim = { state: 'idle', t: 0, phase: Math.random() * 10, seated: false, talk: 0 };
  root.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
  return root;
}

/** 設定坐姿 */
export function sit(p, seatH = 0.46) {
  const { hips, LL, RL } = p.userData.rig;
  hips.position.y = seatH + 0.06;
  for (const l of [LL, RL]) { l.hp.rotation.x = -Math.PI / 2; l.kn.rotation.x = Math.PI / 2; }
  if (p.userData.skirt) { p.userData.skirt.rotation.x = -1.2; p.userData.skirt.position.set(0, -0.02, 0.12); p.userData.skirt.scale.set(1, 0.7, 1); }
  p.userData.anim.seated = true;
  p.userData.anim.seatH = seatH;
}
export function stand(p) {
  const { hips, LL, RL } = p.userData.rig;
  hips.position.y = 0.92;
  for (const l of [LL, RL]) { l.hp.rotation.x = 0; l.kn.rotation.x = 0; }
  if (p.userData.skirt) { p.userData.skirt.rotation.x = 0; p.userData.skirt.position.set(0, -0.1, 0); p.userData.skirt.scale.set(1, 1, 1); }
  p.userData.anim.seated = false;
}

const lerp = THREE.MathUtils.lerp;
const damp = (cur, tgt, k, dt) => lerp(cur, tgt, 1 - Math.exp(-k * dt));

/**
 * 每幀更新人物動作
 * state: idle | raise | write | talk | point | walk | standup | cheer | type
 */
export function updatePerson(p, dt, time) {
  const a = p.userData.anim, r = p.userData.rig;
  a.t += dt;
  const ph = time + a.phase;
  const s = a.state;

  // 呼吸
  r.torso.position.y = Math.sin(ph * 1.6) * 0.006;
  // 眨眼
  const blink = (Math.sin(ph * 0.9) > 0.985) ? 0.15 : 1;
  r.eyes.forEach(e => e.scale.y = blink);
  // 說話嘴型
  if (a.talk > 0) { a.talk -= dt; r.mouth.scale.y = 1 + Math.abs(Math.sin(time * 14)) * 2.2; } else r.mouth.scale.y = 1;

  // 預設手臂目標
  let lsx = 0, lsz = 0.08, lex = 0, rsx = 0, rsz = -0.08, rex = 0;
  let headY = Math.sin(ph * 0.35) * 0.25, headX = 0, lean = 0;

  if (a.seated) { lsx = -0.55; lex = -0.9; rsx = -0.55; rex = -0.9; lean = 0.08; headX = 0.08; }

  switch (s) {
    case 'raise':
      rsx = -2.95; rsz = -0.15; rex = -0.1 + Math.sin(time * 6) * 0.08; headX = -0.15; headY = 0; lean = -0.04; break;
    case 'write':
      rsx = -0.75; rex = -1.0 + Math.sin(time * 9) * 0.12; rsz = 0.1; headX = 0.35; headY = 0; lean = 0.18; break;
    case 'type':
      lsx = -0.7; lex = -1.1 + Math.sin(time * 13) * 0.08; rsx = -0.7; rex = -1.1 + Math.cos(time * 12) * 0.08; headX = 0.25; headY = 0; break;
    case 'talk':
      rsx = -0.6 + Math.sin(time * 2.4) * 0.25; rex = -1.2; rsz = -0.25; lsx = -0.3; lex = -0.6 + Math.sin(time * 2) * 0.2; headY = Math.sin(time * 1.2) * 0.35; break;
    case 'point':
      rsx = -1.45; rsz = -0.5; rex = -0.05; headY = -0.6; lsx = -0.2; break;
    case 'cheer':
      rsx = -2.8 + Math.sin(time * 8) * 0.2; lsx = -2.8 + Math.cos(time * 8) * 0.2; rsz = -0.3; lsz = 0.3; headX = -0.2; break;
    case 'look':
      headY = a.lookY ?? 0; headX = -0.05; break;
  }

  r.R.sh.rotation.x = damp(r.R.sh.rotation.x, rsx, 6, dt);
  r.R.sh.rotation.z = damp(r.R.sh.rotation.z, rsz, 6, dt);
  r.R.el.rotation.x = damp(r.R.el.rotation.x, rex, 6, dt);
  r.L.sh.rotation.x = damp(r.L.sh.rotation.x, lsx, 6, dt);
  r.L.sh.rotation.z = damp(r.L.sh.rotation.z, lsz, 6, dt);
  r.L.el.rotation.x = damp(r.L.el.rotation.x, lex, 6, dt);
  r.head.rotation.y = damp(r.head.rotation.y, headY, 3, dt);
  r.head.rotation.x = damp(r.head.rotation.x, headX, 3, dt);
  r.torso.rotation.x = damp(r.torso.rotation.x, lean, 4, dt);

  // 走路
  if (s === 'walk' && !a.seated) {
    const w = Math.sin(a.t * 7);
    r.LL.hp.rotation.x = w * 0.5; r.RL.hp.rotation.x = -w * 0.5;
    r.LL.kn.rotation.x = Math.max(0, -w) * 0.6; r.RL.kn.rotation.x = Math.max(0, w) * 0.6;
    r.L.sh.rotation.x = -w * 0.4; r.R.sh.rotation.x = w * 0.4;
    r.hips.position.y = 0.92 + Math.abs(Math.cos(a.t * 7)) * 0.025;
  } else if (!a.seated) {
    for (const l of [r.LL, r.RL]) { l.hp.rotation.x = damp(l.hp.rotation.x, 0, 8, dt); l.kn.rotation.x = damp(l.kn.rotation.x, 0, 8, dt); }
  }
}

/** 隨機產生學生外觀 */
export function studentLook(i) {
  const girl = i % 2 === 1;
  const styles = girl ? ['long', 'bob', 'pony'] : ['short', 'short'];
  return {
    skin: SKINS[i % SKINS.length],
    hair: HAIRS[(i * 3) % HAIRS.length],
    shirt: i % 7 === 3 ? 0xdfe8f7 : 0xf7f8fb,
    pants: girl ? 0x2a3557 : 0x1f2b4d,
    skirt: girl && i % 3 !== 0 ? 0x2c3a66 : null,
    hairStyle: styles[i % styles.length],
    glasses: i % 5 === 2,
    vest: i % 6 === 4 ? 0x223567 : null,
    badge: 0x2f6bff,
    shortSleeve: i % 4 === 0,
    scale: 0.94 + ((i * 37) % 10) / 100,
  };
}
