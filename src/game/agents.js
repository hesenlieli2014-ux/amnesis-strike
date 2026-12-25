import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

import { loadTexture, applySkinTexture, cloneMaterials, ensureVisibleMaterials } from './viewmodel.js';
import { WEAPONS, SKINS } from './weaponDefs.js';
import { createInspect } from './inspect.js';
import { createC4 } from './c4.js';

const DIR = '/assets/weapons/agents/';
export const TEAMS = {
  ct: { name: 'CT', rig: 'ctm_sas_rig', body: 'ctop', gloves: 'ctglove', gun: 'm4a4' },
  t: { name: 'T', rig: 'tm_phoenix_rig', body: 'ttop', gloves: 'tglove', gun: 'ak47' },
};
const INCH = 0.0254;
// Agent bind space (inches, z up) -> body mesh space (metres, y up).
const TO_METRES = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))
  .scale(new THREE.Vector3(INCH, INCH, INCH));
const loader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath('/libs/draco/');
draco.setDecoderConfig({ type: 'js' });
loader.setDRACOLoader(draco);
// Gun bone space (metres) -> rig bone space (inches).
const GUN_TO_RIG = new THREE.Matrix4().makeRotationZ(-Math.PI / 2).scale(new THREE.Vector3(1 / INCH, 1 / INCH, 1 / INCH));
const CLIPS = ['idle', 'idle_crouch', 'death_chest_a', 'death_chest_b', 'death_gut_a', 'inair_stand', 'flinch_chest',
  ...['walk', 'run', 'crouch'].flatMap((m) => ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].map((d) => `${m}_${d}`))];

const cache = new Map();
const load = (url) => { if (!cache.has(url)) cache.set(url, loader.loadAsync(url)); return cache.get(url); };

// The same model and skin the first-person view shows, ready to pin to an agent's hand.
async function buildHeld(id, skin) {
  const def = WEAPONS[id];
  const [gun, vm, texture] = await Promise.all([load(skin?.previewModel || def.model), load(def.rig), loadTexture(skin?.color)]);
  const source = clone(gun.scene);
  cloneMaterials(source);
  ensureVisibleMaterials(source);
  if (texture) applySkinTexture(source, texture);
  if (skin?.previewModel) source.scale.setScalar(0.08);
  let rig = vm.scene;
  if (def.bindAll) {
    // Daggers: pose a copy of the rig as it idles, to read where each one sits in its hand.
    rig = clone(vm.scene);
    const mixer = new THREE.AnimationMixer(rig);
    mixer.clipAction(vm.animations.find((c) => c.name === 'idle')).play();
    mixer.update(0);
    rig.getObjectByName('wpn').add(rig.getObjectByName('weapon'));
    rig.updateMatrixWorld(true);
  }
  return { source, vm: rig, dual: def.bindAll };
}

// Dual knives: one in each of the agent's hands.
function holdDual(root, gun, vmRig) {
  const group = new THREE.Group();
  const grips = new Map();
  const grip = (side) => {
    if (!grips.has(side)) {
      const bone = new THREE.Bone();
      bone.matrixAutoUpdate = false;
      bone.matrix.copy(vmRig.getObjectByName(`hand_${side}`).matrixWorld).invert()
        .multiply(vmRig.getObjectByName(`weapon_${side.toLowerCase()}`).matrixWorld);
      root.getObjectByName(`hand_${side}`).add(bone);
      grips.set(side, bone);
    }
    return grips.get(side);
  };
  gun.traverse((source) => {
    if (!source.isSkinnedMesh) return;
    const mesh = new THREE.SkinnedMesh(source.geometry, source.material);
    mesh.frustumCulled = false;
    mesh.bind(new THREE.Skeleton(source.skeleton.bones.map((b) => grip(b.name.endsWith('_l') ? 'L' : 'R')), source.skeleton.boneInverses), source.bindMatrix);
    group.add(mesh);
  });
  group.userData.grips = [...grips.values()];
  root.getObjectByName('wpn').add(group);
  return group;
}

// Pin a gun model to the animated weapon bone.
function holdGun(root, gun, vmRig) {
  const group = new THREE.Group();
  // The first-person rig holds the grip offset: wpn > weapon > weapon_offset > parts.
  const weapon = vmRig.getObjectByName('weapon');
  const offsetBone = vmRig.getObjectByName('weapon_offset');
  weapon.updateMatrix();
  offsetBone.updateMatrix();
  const hold = root.getObjectByName('wpn');
  const meshes = [];
  gun.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  for (const source of meshes) {
    const { skeleton } = source;
    const i = skeleton.bones.findIndex((b) => b.name === 'weapon_offset');
    const shared = skeleton.bones.find((b) => b.parent?.name === 'weapon_offset' && offsetBone.getObjectByName(b.name));
    const grip = new THREE.Vector3();
    if (shared) grip.copy(offsetBone.getObjectByName(shared.name).position).sub(shared.position.clone().applyMatrix4(GUN_TO_RIG));
    const mesh = new THREE.Mesh(source.geometry, source.material);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(weapon.matrix).multiply(offsetBone.matrix)
      .multiply(new THREE.Matrix4().makeTranslation(grip.x, grip.y, grip.z)).multiply(GUN_TO_RIG).multiply(skeleton.boneInverses[i]).multiply(source.bindMatrix);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  // Grenades have no skeleton: place them the way the first-person view does.
  if (!meshes.length) {
    const upright = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
    const inner = gun.clone();
    inner.applyMatrix4(weapon.matrix.clone().multiply(offsetBone.matrix).multiply(GUN_TO_RIG).multiply(upright));
    group.add(inner);
  }
  hold.add(group);
  return group;
}

async function buildTemplate(team) {
  const [rig, body, gloves] = await Promise.all([team.rig, team.body, team.gloves].map((n) => loader.loadAsync(`${DIR}${n}.glb`)));
  const root = rig.scene;
  root.updateMatrixWorld(true);
  const bones = new Map();
  const inverses = new Map();
  root.traverse((o) => {
    if (o.name && !bones.has(o.name)) bones.set(o.name, o);
    if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => inverses.set(b.name, o.skeleton.boneInverses[i]));
  });
  const placeholders = [];
  root.traverse((o) => { if (o.isMesh) placeholders.push(o); });
  placeholders.forEach((o) => { o.visible = false; });

  const toAgent = TO_METRES.clone().invert();
  const parts = [];
  body.scene.traverse((o) => { if (o.isSkinnedMesh && o.name.includes('thirdperson')) parts.push([o, toAgent]); });
  gloves.scene.traverse((o) => { if (o.isSkinnedMesh && o.name.endsWith('_tp')) parts.push([o, new THREE.Matrix4()]); });
  for (const [source, convert] of parts) {
    const names = source.skeleton.bones.map((b) => (bones.has(b.name) ? b.name : b.name.replace(/_TWIST\d*$/, '')));
    const mesh = new THREE.SkinnedMesh(source.geometry, source.material);
    mesh.frustumCulled = false;
    root.add(mesh);
    mesh.bind(new THREE.Skeleton(
      names.map((n) => bones.get(n) || bones.get('pelvis')),
      names.map((n) => (inverses.get(n) || inverses.get('pelvis')).clone().multiply(convert)),
    ), new THREE.Matrix4());
  }

  return root;
}

const SETS = ['rifle', 'pistol', 'knife'];
const poseFor = (type) => (type === 'pistol' ? 'pistol' : type === 'knife' || type === 'grenade' ? 'knife' : 'rifle');

export async function loadAgents() {
  const [acts, carry] = await Promise.all(['actions', 'carry'].map((n) => loader.loadAsync(`${DIR}kx7_${n}.glb`)));
  const extra = new Map([...acts.animations, ...carry.animations].map((c) => [c.name, c]));
  const [ct, t, ...motions] = await Promise.all([buildTemplate(TEAMS.ct), buildTemplate(TEAMS.t), ...SETS.map((s) => loader.loadAsync(`${DIR}kx7_locomotion_${s}.glb`))]);
  const templates = { ct, t };
  // Drop tracks for helper bones these skeletons do not have.
  const sets = motions.map((m) => CLIPS.map((name) => m.animations.find((c) => c.name === name)).filter(Boolean));
  for (const clip of [...sets.flat(), ...extra.values()]) clip.tracks = clip.tracks.filter((track) => ct.getObjectByName(track.name.split('.')[0]));

  return function createAgent(team) {
    const model = clone(templates[team]);
    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map(SETS.flatMap((s, i) => sets[i].map((c) => [`${s}:${c.name}`, mixer.clipAction(c)])));
    let current = null; let set = 'rifle'; let clip = 'idle';
    function play(name) {
      const next = actions.get(`${set}:${name}`);
      if (!next || next === current) return;
      clip = name;
      crouched = name.includes('crouch');
      if (name.startsWith('death')) { stop(); work(null); }
      next.reset();
      if (name.startsWith('death')) { next.setLoop(THREE.LoopOnce); next.clampWhenFinished = true; }
      next.play();
      if (current) current.crossFadeTo(next, 0.18, false);
      current = next;
    }
    let held = null; let wanted = ''; let weapon = TEAMS[team].gun; let crouched = false;
    let over = null; let job = null; let jobName = null;
    let asked = 0;
    const stop = () => {
      asked += 1; // also cancels an inspect that is still loading
      over?.action.stop();
      if (over?.inspect && held) { held.matrix.identity(); held.matrixWorldNeedsUpdate = true; }
      over = null;
    };

    async function look() {
      const id = weapon; const ticket = asked;
      const rig = await load(WEAPONS[id].rig);
      if (ticket !== asked || id !== weapon || !held || job || clip.startsWith('death')) return;
      stop();
      mixer.update(0); // back to the normal pose before the grip is measured
      const inspect = createInspect(rig, model);
      if (!inspect) return;
      const action = mixer.clipAction(inspect.arms);
      action.reset().setLoop(THREE.LoopOnce);
      action.blendMode = THREE.AdditiveAnimationBlendMode;
      action.setEffectiveWeight(0.45).play(); // full first-person motion is too wild on a body
      held.matrixAutoUpdate = false;
      over = { action, kind: 'inspect', inspect, left: inspect.duration };
    }

    // One-off moves layered over the legs: the clips only drive the upper body.
    function act(kind) {
      if (clip.startsWith('death')) return;
      if (kind === 'inspect') {
        if (!over || over.kind === 'flinch' || over.kind === 'inspect') look().catch((e) => console.error('inspect failed', e));
        return;
      }
      const def = WEAPONS[weapon];
      let name; let additive = false;
      if (kind === 'flinch') { name = `${set}:flinch_chest`; additive = true; }
      else if (def.class === 'knife' && kind === 'shoot') name = 'knife_swing';
      else if (def.class === 'grenade') name = kind === 'shoot' ? 'throw_overhand' : 'draw_grenade';
      else { name = `${kind}_${weapon}`; additive = kind === 'shoot'; }
      let action = actions.get(name);
      if (!action) {
        const low = crouched && (name === 'knife_swing' ? extra.get('knife_swing_crouch') : extra.get(`${kind}_crouch_${weapon}`));
        const source = low || extra.get(name);
        if (!source) return;
        action = mixer.clipAction(source);
      }
      // Do not let a flinch or a draw cut a reload short.
      if (over?.kind === 'reload' && over.left > 0 && (kind === 'flinch' || kind === 'shoot')) return;
      stop();
      const time = kind === 'reload' ? def.reload : action.getClip().duration;
      action.reset().setLoop(THREE.LoopOnce);
      action.blendMode = additive ? THREE.AdditiveAnimationBlendMode : THREE.NormalAnimationBlendMode;
      action.setDuration(time).setEffectiveWeight(additive ? 1 : 60).play();
      over = { action, kind, left: time };
    }

    // Planting and defusing hold their pose for as long as the work lasts.
    function work(kind) {
      const name = kind && (kind === 'plant' ? 'plant' : `defuse_${set}`);
      if (name === jobName) return;
      job?.fadeOut(0.15);
      jobName = name; job = null;
      if (!name || !extra.has(name)) return;
      stop();
      job = mixer.clipAction(extra.get(name));
      job.reset().setLoop(THREE.LoopOnce).setEffectiveWeight(60).fadeIn(0.15).play();
      job.clampWhenFinished = true;
    }
    // The bomb follows the hands, then is set on the ground.
    const c4 = createC4();
    c4.visible = false;
    model.add(c4);
    let planted = 0;
    const hands = ['hand_l', 'hand_r'].map((n) => {
      let found = null;
      model.traverse((o) => { if (!found && o.name.toLowerCase() === n) found = o; });
      return found;
    }).filter(Boolean);
    const floor = new THREE.Vector3(0, 0.05, 0.42);
    const at = new THREE.Vector3(); const point = new THREE.Vector3();
    function carryBomb(dt) {
      c4.visible = jobName === 'plant';
      if (held) held.visible = !c4.visible;
      if (!c4.visible) { planted = 0; return; }
      planted = Math.min(1, planted + dt / 3);
      model.updateWorldMatrix(true, true);
      at.set(0, 0, 0);
      for (const h of hands) at.add(model.worldToLocal(h.getWorldPosition(point)));
      if (hands.length) at.divideScalar(hands.length); else at.set(0, 0.75, 0.35);
      c4.position.lerpVectors(at, floor, THREE.MathUtils.smoothstep(planted, 0.7, 0.95));
    }
    async function hold(id, skinId) {
      if (!WEAPONS[id]) return;
      const key = `${id}:${skinId}`;
      if (key === wanted) return;
      wanted = key;
      try {
        const skin = skinId ? SKINS[id]?.find((s) => s.id === skinId) : null;
        const { source, vm, dual } = await buildHeld(id, skin);
        if (key !== wanted) return;
        const switched = !!held;
        held?.traverse((o) => { if (o.isMesh) [o.material].flat().forEach((m) => m.dispose()); });
        held?.removeFromParent();
        held?.userData.grips?.forEach((bone) => bone.removeFromParent());
        held = (dual ? holdDual : holdGun)(model, source, vm);
        // Body pose that matches the weapon. A dead body keeps its death pose.
        const next = poseFor(WEAPONS[id].class);
        if (next !== set && !clip.startsWith('death')) { set = next; play(clip); }
        weapon = id;
        if (switched) act('draw');
      } catch (e) { console.error('could not show weapon', id, e); }
    }
    hold(TEAMS[team].gun);
    play('idle');
    mixer.update(Math.random());
    const dispose = () => {
      wanted = 'disposed';
      model.traverse((o) => o.skeleton?.dispose());
      held?.traverse((o) => { if (o.isMesh) [o.material].flat().forEach((m) => m.dispose()); });
    };
    return { model, play, hold, act, work, dispose, update: (dt) => {
      if (over && (over.left -= dt) <= 0) stop();
      mixer.update(dt);
      carryBomb(dt);
      if (over?.inspect && held) over.inspect.apply(held);
    } };
  };
}
