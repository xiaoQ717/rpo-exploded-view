// Builds the poster: hero exploded render, part close-ups, cards and leader lines.
import { THREE, Stage, loadModel, makeMesh, boxOf, viewDir } from './scene.js';
import { computeOffsets, offsetOf } from './explode.js';

const q = new URLSearchParams(location.search);
const PR = +(q.get('pr') ?? 2);
const HERO = { left: 560, top: 180, width: 880, height: 1146, az: +(q.get('az') ?? 30), el: +(q.get('el') ?? 13) };

// sel helpers ---------------------------------------------------------------
const L = (link, name, n = 0) => `${link}/${name}#${n}`;
const T = (name, n = 0) => L('torso_link', name, n);
const B = (name, n = 0) => L('base_link', name, n);

// Each thumb: { items:[{sel, at?}], label, sub, qty, az?, el?, spread? }
const GROUPS = [
  { side: 'R', title: '背板与操作件', spec: '把手 · 急停 · 电源开关', text: '把手、急停按钮与电源开关集中装在后夹板上，便于搬运和现场操作。',
    anchor: T('把手'), thumbs: [
      { items: [{ sel: T('把手') }], label: '金属把手', sub: '后夹板外侧', qty: 1, az: 205, el: 24 },
      { items: [{ sel: T('急停按钮') }], label: '急停按钮', sub: '蓝波 LB22', qty: 1, az: 215, el: 20 },
      { items: [{ sel: T('开关') }], label: '按钮开关', sub: '自锁 · 带灯', qty: 1, az: 215, el: 20 }] },
  { side: 'L', title: '胸腔与电池', spec: '6061 铝合金夹板 · <span>48 V 15 Ah</span>', text: '前后夹板、侧板与双肩块围成胸腔，电池居中，由 7075 底盖从下方托住。',
    anchor: T('胸腔前后夹板'), thumbs: [
      { items: [{ sel: T('胸腔前后夹板') }], label: '胸腔前夹板', sub: 'RB000171', qty: 1, az: 28, el: 10 },
      { items: [{ sel: T('胸腔夹板后') }], label: '胸腔后夹板', sub: 'RB000170', qty: 1, az: 152, el: 10 },
      { items: [{ sel: T('肩膀', 0) }, { sel: T('侧板横板', 0) }], label: '肩膀 · 侧板横板', sub: 'RB000160 · 157', qty: '2+2', az: -55, el: 16 }] },
  { side: 'L', title: '肩臂结构件', spec: '单臂 <span>5</span> 自由度 · 6061 铝合金', text: '电机座与 U 形件交替串联，臂筒把电机包在筒内，端盖封口。',
    anchor: L('right_arm_yaw_link', '手臂1'), thumbs: [
      { items: [{ sel: L('left_arm_pitch_link', '手臂1') }], label: '手臂1 · 5 电机座', sub: 'RB000152 · 179', qty: '2+2', az: 40, el: 22 },
      { items: [{ sel: L('left_arm_roll_link', '手臂2') }], label: '手臂2 U 形件', sub: 'RB000153', qty: 4, az: 50, el: 18 },
      { items: [{ sel: L('left_elbow_yaw_link', '手臂3') }, { sel: L('left_elbow_yaw_link', '手臂4') }], spread: 0.45, label: '手臂3 臂筒 · 手臂4', sub: 'RB000154 · 155', qty: '4+4', az: 62, el: 20 }] },
  { side: 'L', title: '手臂与踝部电机', spec: '<span>DM4340P × 14</span>', text: '每条手臂 5 台；每侧小腿另装 2 台，经并联连杆驱动踝关节。',
    anchor: L('right_knee_link', 'DM4340P'), thumbs: [
      { items: [{ sel: L('left_knee_link', 'DM4340P') }], label: '输出端', sub: 'Ø57 × 56.5 mm', az: 128, el: 22 },
      { items: [{ sel: L('left_knee_link', 'DM4340P') }], label: '背面', sub: '48 V', az: -52, el: 22 }] },
  { side: 'L', title: '髋部框架', spec: '单侧髋关节 <span>3</span> 自由度', text: '两块髋夹板夹住左右偏航电机，通用连接件依次接出横滚与俯仰两轴。',
    anchor: L('left_thigh_yaw_link', '通用连接件'), thumbs: [
      { items: [{ sel: B('髋夹板', 1) }], label: '髋夹板', sub: 'RB000177', qty: 2, az: 30, el: 48 },
      { items: [{ sel: B('髋关节固定') }], label: '髋关节固定', sub: 'RB000164', qty: 1, az: 40, el: 24 },
      { items: [{ sel: L('left_thigh_roll_link', '通用连接件') }, { sel: L('left_thigh_roll_link', '通用连接件扩孔法兰') }], spread: 0.55, label: '通用连接件 · 法兰', sub: 'RB000167 · 168', qty: '4+4', az: 62, el: 16 }] },
  { side: 'L', title: '踝部并联连杆', spec: '<span>45</span> 钢发黑 · 长短连杆各 <span>2</span> 根', text: '小腿上两台电机各推拉一根连杆，协同控制脚掌的俯仰与横滚。',
    anchor: L('right_knee_link', '长连杆'), anchorMode: 'bottom', thumbs: [
      { items: [{ sel: L('left_knee_link', '长连杆') }, { sel: L('left_knee_link', '短连杆') }], label: '长连杆 · 短连杆', sub: 'RB000175 · 176', qty: '2+2', az: 72, el: 10 },
      { items: [{ sel: L('left_knee_link', '输出法兰连杆') }], label: '输出法兰连杆', sub: 'RB000166', qty: 4, az: 60, el: 24 },
      { items: [{ sel: L('left_knee_link', '关节轴承') }], label: '向心关节轴承', sub: 'G 系列 8', qty: 8, az: 60, el: 24 }] },

  { side: 'R', title: '主控与电气', spec: '主控板 · 降压模块 · IMU', text: '主控板经打印支架固定在胸腔顶部，IMU 通过铝合金载板装在髋部。',
    anchor: T('主控板'), thumbs: [
      { items: [{ sel: T('主控板') }, { sel: T('主控载板支架') }], spread: 0.6, label: '主控板 · 载板支架', sub: '支架 3D 打印', qty: 1, az: 35, el: 26 },
      { items: [{ sel: T('降压模块') }], label: '降压模块', sub: '48 V → 5 V', qty: 1, az: 40, el: 28 },
      { items: [{ sel: B('IMU') }, { sel: B('IMU载板') }], spread: 0.35, label: 'IMU · 载板', sub: 'RB000156', qty: 1, az: 35, el: 26 }] },
  { side: 'R', title: '腰部回转支撑', spec: '深沟球轴承 <span>130 × 165 × 18</span>', text: '大口径轴承承托整个上身，腰部电机带动躯干绕竖轴左右转动。',
    anchor: T('深沟球轴承'), thumbs: [
      { items: [{ sel: T('深沟球轴承') }], label: '深沟球轴承', sub: 'GB/T 276', qty: 1, az: 35, el: 34 },
      { items: [{ sel: T('电池底盖') }], label: '电池底盖', sub: 'RB000159 · 7075', qty: 1, az: 35, el: 34 }] },
  { side: 'R', title: '腰髋膝关节电机', spec: '<span>DM10010L × 9</span>', text: '每侧髋部 3 台、膝部 1 台，另 1 台驱动腰部；髋部配推力滚针轴承。',
    anchor: L('left_thigh_pitch_link', 'DM10010L'), thumbs: [
      { items: [{ sel: L('left_thigh_pitch_link', 'DM10010L') }], label: '输出端', sub: 'Ø120 mm', az: 118, el: 20 },
      { items: [{ sel: L('left_thigh_pitch_link', 'DM10010L') }], label: '背面', sub: '48 V', az: -58, el: 20 },
      { items: [{ sel: L('left_thigh_roll_link', '推力滚针轴承') }], label: '推力滚针轴承', sub: 'AXK6085', qty: 9, az: 20, el: 26 }] },
  { side: 'R', title: '大腿与小腿', spec: '6061 铝合金骨架', text: '大腿内侧板连接髋与膝，小腿骨架内装两台踝部电机，限位销供标定用。',
    anchor: L('right_thigh_pitch_link', '大腿内侧'), thumbs: [
      { items: [{ sel: L('left_thigh_pitch_link', '大腿内侧') }], label: '大腿内侧', sub: 'RB000158', qty: 2, az: 62, el: 12 },
      { items: [{ sel: L('left_knee_link', '小腿') }], label: '小腿', sub: 'RB000169', qty: 2, az: 62, el: 12 },
      { items: [{ sel: L('left_thigh_pitch_link', '限位销'), at: [0, -0.016, 0.012] }, { sel: L('left_knee_link', '小腿轴承锁'), at: [0, 0.018, -0.012] }], label: '限位销 · 轴承锁', sub: 'RB000172 · 173', qty: '4+4', az: 40, el: 28 }] },
  { side: 'R', title: '踝部万向节', spec: '十字轴 <span>16 × 40</span> · 共 <span>2</span> 件', text: '十字轴连接小腿与足部，让脚掌既能前后俯仰，又能左右倾斜。',
    anchor: L('left_ankle_pitch_link', '十字轴'), thumbs: [
      { items: [{ sel: L('left_ankle_pitch_link', '十字轴') }], label: '万向节十字轴', sub: 'JIS G 4805', qty: 2, az: 40, el: 30 },
      { items: [{ sel: L('left_ankle_roll_link', '脚踝横滚连接件', 0) }, { sel: L('left_ankle_roll_link', '脚踝横滚连接件', 1) }], label: '横滚连接件', sub: 'RB000163', qty: 4, az: 50, el: 26 },
      { items: [{ sel: L('left_ankle_roll_link', '脚底连杆') }], label: '脚底连杆', sub: 'RB000162 · 45 钢', qty: 2, az: 40, el: 28 }] },
  { side: 'R', title: '足底组件', spec: '铝合金脚底板 · 橡胶垫', text: '脚底板把落地载荷分散到整个足底，橡胶垫贴地，缓冲冲击并防滑。',
    anchor: L('left_ankle_roll_link', '脚底板'), thumbs: [
      { items: [{ sel: L('left_ankle_roll_link', '脚底板') }], label: '脚底板', sub: 'RB000165', qty: 2, az: 55, el: 36 },
      { items: [{ sel: L('left_ankle_roll_link', '橡胶脚底') }], label: '橡胶脚底', sub: '橡胶', qty: 2, az: 55, el: 36 }] },
];

// Column and top-to-bottom order of every card (kept close to the height of the part it points at).
const PLACE = { 主控与电气: ['L', 1], 胸腔与电池: ['L', 2], 肩臂结构件: ['L', 3], 大腿与小腿: ['L', 4], 手臂与踝部电机: ['L', 5], 踝部并联连杆: ['L', 6],
  背板与操作件: ['R', 1], 腰部回转支撑: ['R', 2], 髋部框架: ['R', 3], 腰髋膝关节电机: ['R', 4], 踝部万向节: ['R', 5], 足底组件: ['R', 6] };
for (const g of GROUPS) [g.side, g.order] = PLACE[g.title];
GROUPS.sort((a, b) => (a.side === b.side ? a.order - b.order : a.side === 'L' ? -1 : 1));

// ---------------------------------------------------------------------------
const man = await loadModel();
computeOffsets(man);
const stage = new Stage();
const part = (sel) => {
  const p = man.byKey[sel];
  if (!p) throw new Error('unknown part ' + sel);
  return p;
};

function blit(target, w, h) {
  const src = stage.renderer.domElement;
  target.width = src.width; target.height = src.height;
  target.style.width = w + 'px'; target.style.height = h + 'px';
  target.getContext('2d').drawImage(src, 0, 0);
}

const groundMat = new THREE.ShadowMaterial({ opacity: 0.2 });
function shoot(meshes, canvas, w, h, az, el, opts = {}) {
  stage.root.clear();
  stage.root.add(...meshes);
  const box = boxOf(meshes);
  const diag = box.getSize(new THREE.Vector3()).length();
  if (opts.ground) {
    // shadow catcher just under the part, so close-ups sit on the page instead of floating
    const g = new THREE.Mesh(new THREE.PlaneGeometry(diag * 30, diag * 30), groundMat);
    g.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z - diag * 0.004);
    g.receiveShadow = true;
    stage.root.add(g);
  }
  stage.frame(box, viewDir(az, el), w, h, opts);
  stage.render(w, h, PR, { aoRadius: THREE.MathUtils.clamp(diag * 0.05, 0.003, 0.03) });
  blit(canvas, w, h);
}

// ---- header stats
const st = [
  ['big', '23', '自由度', 'TOTAL DOF'],
  ['', '5 × 2', '双臂', 'ARMS'],
  ['', '1', '腰部', 'WAIST'],
  ['', '6 × 2', '双腿', 'LEGS'],
  ['', '14 + 9', '关节电机', 'DM4340P + DM10010L'],
  ['', `${man.total_mass.toFixed(1)}<small>kg</small>`, '整机质量', 'URDF MASS'],
];
document.getElementById('stats').innerHTML = st.map(([c, v, k, s]) => `<div class="stat ${c}"><div class="v">${v}</div><div class="k">${k}</div><div class="s">${s}</div></div>`).join('');

// ---- cards + thumbs
const cols = { L: document.getElementById('colL'), R: document.getElementById('colR') };
GROUPS.forEach((g, i) => {
  const card = document.createElement('section');
  card.className = 'card';
  card.innerHTML = `<div class="txt"><div class="hd"><span class="no">${String(i + 1).padStart(2, '0')}</span><h2>${g.title}</h2></div>
    <div class="spec">${g.spec}</div><p>${g.text}</p></div><div class="thumbs"></div>`;
  cols[g.side].append(card);
  g.card = card;
});
for (const g of GROUPS) {
  const box = g.card.querySelector('.thumbs');
  const n = g.thumbs.length;
  const w = Math.floor((box.clientWidth - 4 * (n - 1)) / n), h = Math.min(120, box.clientHeight - 38);
  for (const t of g.thumbs) {
    const meshes = t.items.map((it) => {
      const p = part(it.sel), m = makeMesh(p);
      if (it.at) m.position.set(...it.at).sub(p.center);
      else m.position.copy(offsetOf(p, 0, t.spread ?? 0));
      return m;
    });
    const fig = document.createElement('figure'), cv = document.createElement('canvas');
    fig.append(cv);
    const qty = t.qty ? `<em>× ${t.qty}</em>` : '';
    fig.insertAdjacentHTML('beforeend', `<figcaption><b>${t.label}</b><span>${t.sub}${qty}</span></figcaption>`);
    box.append(fig);
    shoot(meshes, cv, w, h, t.az ?? 32, t.el ?? 20, { margin: 0.07, ground: true, shift: [0, -0.03] });
  }
}

// ---- assembled inset
const all = man.parts.map(makeMesh);
const asm = document.getElementById('assembled');
shoot(all, asm, 116, 178, HERO.az, HERO.el, { margin: 0.02 });
const inset = asm.parentElement;
inset.style.left = (+(q.get('ix') ?? 946)) + 'px'; inset.style.top = (+(q.get('iy') ?? 1062)) + 'px';
const b = man.bounds;
document.getElementById('dims').textContent = `站姿高约 ${(b.hi[2] - b.lo[2]).toFixed(2)} m`;

// ---- hero
for (const m of all) m.position.copy(offsetOf(m.userData.part, 1, 1));
const hero = document.getElementById('hero');
Object.assign(hero.style, { left: HERO.left + 'px', top: HERO.top + 'px' });
stage.root.clear();
stage.root.add(...all);
stage.frame(boxOf(all), viewDir(HERO.az, HERO.el), HERO.width, HERO.height, { margin: 0.006 });
stage.render(HERO.width, HERO.height, PR, { aoRadius: 0.03 });
blit(hero, HERO.width, HERO.height);

// ---- leader lines
function anchorOf(p, mode) {
  const off = offsetOf(p, 1, 1);
  const c = stage.project(p.center.clone().add(off), HERO.width, HERO.height);
  const pos = p.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 4000));
  let best = null, bd = Infinity;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += step) {
    const s = stage.project(v.fromBufferAttribute(pos, i).add(off), HERO.width, HERO.height);
    const d = mode === 'bottom' ? -s[1] : (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2;
    if (d < bd) { bd = d; best = s; }
  }
  return [best[0] + HERO.left, best[1] + HERO.top];
}
const svg = document.getElementById('leaders');
const PB = document.getElementById('poster').getBoundingClientRect();
let out = '';
const perSide = { L: 0, R: 0 };
for (const g of GROUPS) {
  const r = g.card.getBoundingClientRect();
  const dirx = g.side === 'L' ? 1 : -1;
  const sx = (g.side === 'L' ? r.right : r.left) - PB.left + dirx * 10;
  const sy = r.top - PB.top + r.height * 0.5 - 4;
  const [ax, ay] = anchorOf(part(g.anchor), g.anchorMode);
  const h1 = 18;
  const room = Math.max(10, Math.abs(ax - sx) - h1 - 16);
  const dy = ay - sy;
  const dx = Math.min(Math.abs(dy), room);
  const p1 = [sx + dirx * h1, sy], p2 = [p1[0] + dirx * dx, ay];
  out += `<path d="M${sx},${sy} L${p1[0]},${p1[1]} L${p2[0]},${p2[1]} L${ax},${ay}"/>`;
  out += `<path d="M${sx},${sy - 7} L${sx},${sy + 7}" style="stroke-width:2.5"/>`;
  out += `<circle class="o" cx="${ax}" cy="${ay}" r="6.5"/><circle class="d" cx="${ax}" cy="${ay}" r="2.6"/>`;
  perSide[g.side]++;
}
svg.setAttribute('viewBox', `0 0 ${PB.width} ${PB.height}`);
svg.innerHTML = out;
document.title = 'done';
window.__ready = true;
