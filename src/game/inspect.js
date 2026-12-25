import * as THREE from 'three';

// Third-person inspect, built from the first-person rig's own clip: the arms get its
// motion as an additive layer. The gun is locked to the right hand, and the fingers keep
// their grip, so it can never drift away from the body.
export function createInspect(vm, model) {
  const source = vm.animations.find((c) => c.name === 'inspect');
  if (!source) return null;
  const arms = source.clone();
  arms.tracks = arms.tracks.filter((t) => {
    const bone = t.name.split('.')[0];
    return /^(arm_upper|arm_lower|hand)\w*\.quaternion$/.test(t.name)
      && model.getObjectByName(bone);
  });
  THREE.AnimationUtils.makeClipAdditive(arms);

  const hand = model.getObjectByName('hand_R');
  const wpn = model.getObjectByName('wpn');
  // Where the gun sits in the hand. Read now, while the body is in its normal pose.
  model.updateMatrixWorld(true);
  const grip = new THREE.Matrix4().copy(hand.matrixWorld).invert().multiply(wpn.matrixWorld);

  return {
    arms,
    duration: source.duration,
    // Call after the body has been posed for this frame.
    apply(held) {
      model.updateMatrixWorld(true);
      held.matrix.copy(wpn.matrixWorld).invert().multiply(hand.matrixWorld).multiply(grip);
      held.matrixWorldNeedsUpdate = true;
    },
  };
}
