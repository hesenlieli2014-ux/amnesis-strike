// The Printstream knife with its own arm animation, worn by the game's sleeves and gloves.
// printstream_arms.json holds where every arm and finger joint is on every frame (converted
// from "Printstream Apex Legends - Butterfly Knife", model ported by Sonlong).
import * as THREE from 'three';

const INCH = 0.0254;
const KNIFE_SIZE = 0.8; // 1 = original size
let data;
export async function loadPrintstreamArms() {
  data ||= fetch('/assets/weapons/printstream_arms.json').then((r) => {
    if (!r.ok) throw new Error(`printstream_arms.json: ${r.status}`);
    return r.json();
  }).catch((e) => { data = null; throw e; });
  return data;
}

// The joint each one points at. Fingertips carry on in the direction of the joint before.
function aim(name) {
  const [, finger, j, side] = name.match(/^finger_(\w+?)_(\d)_([LR])$/) || [];
  if (finger) return j < 2 ? [name, `finger_${finger}_${+j + 1}_${side}`] : [`finger_${finger}_1_${side}`, name];
  const s = name.slice(-1);
  if (name.startsWith('clavicle')) return [name, `arm_upper_${s}`];
  if (name.startsWith('arm_upper')) return [name, `arm_lower_${s}`];
  if (name.startsWith('arm_lower')) return [name, `hand_${s}`];
  return [name, `finger_middle_0_${s}`];
}

// Orientation of a joint, built the same way for both skeletons: along the bone, rolled
// to match the line across the knuckles.
function frame(name, at, out) {
  const [from, to] = aim(name);
  const s = name.slice(-1);
  const x = new THREE.Vector3().subVectors(at(to), at(from)).normalize();
  const across = new THREE.Vector3().subVectors(at(`finger_pinky_0_${s}`), at(`finger_index_0_${s}`));
  const y = across.addScaledVector(x, -across.dot(x)).normalize();
  return out.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
}

// root: the viewmodel group, in camera space. meshes: the sleeve and glove skinned meshes.
// agent: skinned meshes holding the game skeleton's bind pose. toAgent: per mesh, mesh -> agent space.
export function createPrintstreamRig({ root, skin, clips, arms, meshes, agent, toAgent }) {
  const bindPos = new Map();
  for (const { skeleton } of agent) {
    skeleton.bones.forEach((b, i) => bindPos.set(b.name, new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert())));
  }

  const joints = arms.joints.filter((n) => bindPos.has(n));
  const index = new Map(arms.joints.map((n, i) => [n, i]));
  const rest = new Map(joints.map((n) => [n, frame(n, (k) => bindPos.get(k), new THREE.Matrix4()).transpose()]));
  const bones = new Map();
  const boneFor = (name) => {
    // Twist bones and palm bones ride with the segment they belong to.
    let key = name.replace(/_TWIST\d*$/, '').replace(/^finger_\w+_meta_/, 'hand_');
    if (!rest.has(key)) key = `clavicle_${key.endsWith('_R') ? 'R' : 'L'}`;
    if (!bones.has(key)) {
      const bone = new THREE.Bone();
      bone.matrixAutoUpdate = false;
      root.add(bone);
      bones.set(key, bone);
    }
    return bones.get(key);
  };
  for (const [mesh, convert] of meshes.map((m) => [m, toAgent(m)])) {
    const names = mesh.skeleton.bones.map((b) => b.name);
    // Each bone here maps straight from the game skeleton's rest space to the camera,
    // so all the mesh needs first is to be put in that space.
    mesh.bind(new THREE.Skeleton(names.map(boneFor), names.map(() => convert.clone())), mesh.bindMatrix);
  }

  // The knife's scene faces +x, the camera looks down -z.
  const holder = new THREE.Group();
  holder.rotation.y = Math.PI / 2;
  holder.add(skin);
  holder.scale.setScalar(KNIFE_SIZE);
  root.add(holder);
  skin.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  const mixer = new THREE.AnimationMixer(skin);
  const actions = new Map();
  // Game animation name -> the Printstream's clip.
  const names = {
    draw: 'deploy', idle: 'hold', idle2: 'hold', inspect: 'inspect',
    slash: 'slash1', slash2: 'slash2', slash_hit: 'midslash1', slash_hit2: 'midslash2',
    stab: 'stab_miss', stab_hit: 'stab', backstab: 'stab', backstab2: 'stab', stab_backstab: 'stab',
  };
  // The pack's idle plays the same tricks as its inspect, so idle holds its first pose.
  const idle = THREE.AnimationClip.findByName(clips, 'idle');
  const hold = new THREE.AnimationClip('hold', 2, idle.tracks.map((track) => {
    const first = Array.from(track.values.slice(0, track.getValueSize()));
    return new track.constructor(track.name, [0, 2], [...first, ...first]);
  }));
  const holdFrames = arms.clips.idle.slice(0, arms.joints.length * 3);

  for (const [name, clipName] of Object.entries(names)) {
    const clip = clipName === 'hold' ? hold : THREE.AnimationClip.findByName(clips, clipName);
    if (clip) actions.set(name, mixer.clipAction(clip));
  }

  const scale = new THREE.Matrix4().makeScale(INCH, INCH, INCH);
  const pose = new THREE.Matrix4();
  // Along the bone, across the knuckles, through the palm.
  const slim = new THREE.Matrix4().makeScale(1, 0.88, 0.54);
  const back = new THREE.Matrix4();

  // Pose the arms to match whatever the knife is doing right now.
  function follow(action) {
    const clip = action?.getClip();
    const frames = clip && (clip === hold ? holdFrames : arms.clips[clip.name]);
    if (!frames) return;
    const stride = arms.joints.length * 3;
    const count = frames.length / stride;
    const t = THREE.MathUtils.clamp(action.time / clip.duration, 0, 1) * (count - 1);
    const a = Math.floor(t), b = Math.min(a + 1, count - 1), mix = t - a;
    const now = new Map();
    const at = (name) => {
      if (!now.has(name)) {
        const i = index.get(name) * 3;
        now.set(name, new THREE.Vector3().fromArray(frames, a * stride + i).lerp(new THREE.Vector3().fromArray(frames, b * stride + i), mix));
      }
      return now.get(name);
    };
    // Shrink the knife towards the right palm, so it stays in the hand.
    holder.position.copy(at('finger_middle_0_R')).multiplyScalar(1 - KNIFE_SIZE);
    for (const [name, bone] of bones) {
      const p = at(name), q = bindPos.get(name);
      frame(name, at, pose);
      // The game's gloves are much thicker than the hands this was animated with, so the
      // handles sink into the palm. Slim hands and fingers without shortening them.
      if (/^(hand|finger)_/.test(name)) pose.multiply(slim);
      pose.multiply(rest.get(name));
      bone.matrix.makeTranslation(p.x, p.y, p.z).multiply(pose).multiply(scale).multiply(back.makeTranslation(-q.x, -q.y, -q.z));
      bone.matrixWorldNeedsUpdate = true;
    }
  }

  return { mixer, actions, follow };
}
