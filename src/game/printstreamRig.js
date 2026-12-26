// The Printstream knife plays its own clips. They have no arms, so the game's arms hold
// their idle pose and the right arm follows the knife's handle.
import * as THREE from 'three';
import { PRINTSTREAM_FIT } from './printstreamFit.js';

// Game animation name -> the Printstream's clip.
const CLIPS = {
  draw: 'deploy', idle: 'idle', idle2: 'idle', inspect: 'inspect',
  slash: 'slash1', slash2: 'slash2', slash_hit: 'midslash1', slash_hit2: 'midslash2',
  stab: 'stab_miss', stab_hit: 'stab', backstab: 'stab', backstab2: 'stab', stab_backstab: 'stab',
};
// Attacks swing the whole arm with the knife. Draw and inspect only move it, or the
// wrist would spin along with every flip.
const SWINGS = ['slash1', 'slash2', 'midslash1', 'midslash2', 'stab', 'stab_miss'];

// root: the viewmodel group (not yet parented), with the arm rig already in its idle pose.
// blade: the butterfly blade bone and its inverse bind matrix, used to line the knife up.
export function createPrintstreamRig({ root, skin, clips, blade, arm }) {
  const holder = new THREE.Group();
  holder.matrixAutoUpdate = false;
  holder.add(skin);

  const mixer = new THREE.AnimationMixer(skin);
  const actions = new Map();
  for (const [name, clipName] of Object.entries(CLIPS)) {
    const clip = THREE.AnimationClip.findByName(clips, clipName);
    if (clip) actions.set(name, mixer.clipAction(clip));
  }

  let mesh;
  skin.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; mesh ||= o; } });
  const index = (name) => mesh.skeleton.bones.findIndex((b) => b.name === name);
  const handle = mesh.skeleton.bones[index('def_l_handle')];

  // Line up once, on the first frame of idle, with where the butterfly knife sits in the hand.
  actions.get('idle').play();
  mixer.update(0);
  skin.updateMatrixWorld(true);
  root.updateMatrixWorld(true);
  const i = index('def_c_obj_01');
  const posed = mesh.skeleton.bones[i].matrixWorld.clone().multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix);
  holder.matrix.copy(blade.bone.matrixWorld).multiply(blade.inverse)
    .multiply(new THREE.Matrix4().set(...PRINTSTREAM_FIT.def_c_obj_01))
    .multiply(mesh.bindMatrix).multiply(posed.invert())
    .premultiply(root.matrixWorld.clone().invert());
  root.add(holder);

  const grip = () => holder.matrix.clone().multiply(handle.matrixWorld.clone().premultiply(holder.matrixWorld.clone().invert()));
  holder.updateMatrixWorld(true);
  const rest = grip();
  const restInverse = rest.clone().invert();
  const armRest = arm.matrixWorld.clone().premultiply(root.matrixWorld.clone().invert());

  function follow() {
    holder.updateMatrixWorld(true);
    const now = grip();
    const swinging = SWINGS.some((name) => {
      const a = mixer.existingAction(THREE.AnimationClip.findByName(clips, name));
      return a?.isRunning() && a.getEffectiveWeight() > 0.5;
    });
    // Move the arm with the grip, turning about it. A swing only takes part of the knife's
    // rotation: all of it would throw the whole arm out of view.
    const from = new THREE.Vector3(), to = new THREE.Vector3(), turn = new THREE.Quaternion();
    rest.decompose(from, new THREE.Quaternion(), new THREE.Vector3());
    const delta = now.clone().multiply(restInverse);
    to.setFromMatrixPosition(now);
    if (swinging) turn.slerp(new THREE.Quaternion().setFromRotationMatrix(delta.extractRotation(delta)), 0.3);
    const move = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z)
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
      .multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z));
    root.updateWorldMatrix(true, false);
    arm.parent.updateWorldMatrix(true, false);
    const local = arm.parent.matrixWorld.clone().invert().multiply(root.matrixWorld).multiply(move).multiply(armRest);
    local.decompose(arm.position, arm.quaternion, arm.scale);
  }
  follow();
  mixer.stopAllAction();

  return { mixer, actions, follow };
}
