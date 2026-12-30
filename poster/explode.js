// Exploded-view layout.  All vectors are metres in the robot frame (x forward, y left, z up),
// written for the LEFT side; the right side mirrors y.
import { THREE } from './scene.js';

const U = [0.5, 0, 0.866];      // hip-yaw axis (tilted 30 deg)
const R = [0.866, 0, -0.5];     // hip-roll axis
const mul = (a, s) => a.map((x) => x * s);

// Offset of every link relative to its parent link.
export const LINK_STEP = {
  base_link: [0, 0, 0],
  torso_link: [0, 0, 0.25],
  arm_pitch_link: [0, 0.28, 0.02],
  arm_roll_link: [0, 0.11, -0.02],
  arm_yaw_link: [0, 0.07, -0.09],
  elbow_pitch_link: [0.0, 0.03, -0.27],
  elbow_yaw_link: [0.05, 0, -0.02],
  thigh_yaw_link: [-0.05, 0.19, -0.13],
  thigh_roll_link: [0.09, 0.06, -0.09],
  thigh_pitch_link: [0, 0.06, -0.12],
  knee_link: [0, 0.02, -0.12],
  ankle_pitch_link: [0, 0, -0.07],
  ankle_roll_link: [0, 0, -0.055],
};

// Offset of a part inside its link.  Value is a vector or a function (part, sign) -> vector,
// where sign = +1 for parts on the robot's left (y > 0) and -1 on the right.
const PART = {
  torso_link: {
    胸腔前后夹板: [0.17, 0, 0],
    胸腔夹板后: [-0.17, 0, 0],
    肩膀: (p, s) => [0, 0.08 * s, 0],
    侧板横板: (p, s) => [0, 0.11 * s, -0.01],
    电池底盖: [0, 0, -0.07],
    深沟球轴承: [0, 0, -0.11],
    降压模块: [0, 0, 0.03],
    主控载板支架: [0, 0, 0.065],
    主控板: [0, 0, 0.105],
    头下: [0, 0, 0.155],
    头上: [0, 0, 0.21],
    把手: [-0.27, 0, 0.02],
    急停按钮: [-0.27, 0, 0],
    开关: [-0.27, 0, 0],
  },
  base_link: {
    DM10010L: (p) => (Math.abs(p.cen[1]) < 0.03 ? [0, 0, 0.10] : [0, 0, 0]),
    髋夹板: (p) => (p.cen[2] > -0.035 ? mul(U, 0.07) : mul(U, -0.09)),
    IMU: [0.18, 0, 0],
    IMU载板: [0.12, 0, 0],
  },
  thigh_yaw_link: { DM10010L: mul(R, 0.09), 通用连接件扩孔法兰: mul(R, 0.16) },
  thigh_roll_link: {
    推力滚针轴承: mul(R, -0.05),
    DM10010L: [0, 0.09, 0],
    通用连接件扩孔法兰: [0, 0.16, 0],
  },
  thigh_pitch_link: { DM10010L: [0, -0.11, 0], 限位销: [0, 0.06, 0] },
  knee_link: {
    DM4340P: [0, -0.09, 0],
    输出法兰连杆: [0, 0.05, 0],
    关节轴承: [0, 0.09, 0],
    长连杆: [0, 0.13, 0],
    短连杆: [0, 0.13, 0],
    小腿轴承锁: (p, s, local) => [0, local[1] * s < -0.02 ? -0.04 : 0.04, -0.035],
  },
  ankle_roll_link: { 脚底连杆: [0, 0.06, 0.0], 脚底板: [0, 0, -0.05], 橡胶脚底: [0, 0, -0.085] },
  arm_pitch_link: { DM4340P: [-0.10, 0, 0] },
  arm_yaw_link: {
    手臂3: [0, 0, -0.09],
    手臂4: [0, 0, -0.15],
    手臂1: [0, 0, -0.20],
    DM4340P: (p, s, local) => (local[2] < -0.1 ? [0, -0.09, -0.20] : [0, 0, 0]),
  },
  elbow_yaw_link: { 手臂3: [0.09, 0, 0], 手臂4: [0.15, 0, 0] },
};

const kind = (link) => link.replace(/^(left|right)_/, '');

export function computeOffsets(man) {
  const linkOff = {};
  const get = (l) => {
    if (linkOff[l]) return linkOff[l];
    const info = man.links[l];
    const sgn = l.startsWith('right') ? -1 : 1;
    const st = LINK_STEP[kind(l)] || [0, 0, 0];
    const v = new THREE.Vector3(st[0], st[1] * sgn, st[2]);
    if (info.parent) v.add(get(info.parent));
    return (linkOff[l] = v);
  };
  for (const p of man.parts) {
    const sideSign = p.side === 'R' ? -1 : p.side === 'L' ? 1 : (p.cen[1] >= 0 ? 1 : -1);
    const mirror = p.side === 'R' ? -1 : 1;
    const local = [p.cen[0] - p.linkpos[0], p.cen[1] - p.linkpos[1], p.cen[2] - p.linkpos[2]];
    let o = (PART[kind(p.link)] || {})[p.name] || [0, 0, 0];
    if (typeof o === 'function') o = o(p, sideSign, local);
    // side links mirror y; centre links already used the sign explicitly
    p.linkOffset = get(p.link).clone();
    p.partOffset = new THREE.Vector3(o[0], o[1] * (p.side === 'C' ? 1 : mirror), o[2]);
  }
}

// e1: assemblies apart (0..1), e2: parts apart (0..1)
export function offsetOf(p, e1, e2 = e1) {
  return p.linkOffset.clone().multiplyScalar(e1).addScaledVector(p.partOffset, e2);
}
