import * as THREE from 'three';
import { TEAMS } from './agents.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const dracoLoader = new DRACOLoader();
// Set decoder path - this should be relative to where the HTML is served from
dracoLoader.setDecoderPath('/libs/draco/');
dracoLoader.setDecoderConfig({ type: 'js' });

const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);

const texLoader = new THREE.TextureLoader();

export async function loadTexture(url) {
  if (!url) return null;
  try {
    return await new Promise((resolve, reject) => {
      texLoader.load(url, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        t.anisotropy = 4;
        resolve(t);
      }, undefined, (err) => {
        console.warn('[viewmodel] texture load failed:', url, err);
        resolve(null);
      });
    });
  } catch (e) {
    console.warn('[viewmodel] texture load error:', url, e);
    return null;
  }
}

// Only used for real skins. The default look is the base colour baked into each GLB.
export function applySkinTexture(root, texture) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      m.map = texture;
      m.color?.set?.(0xffffff);
      m.needsUpdate = true;
    }
  });
}

// Copy materials so a skin never overwrites the cached model.
export function cloneMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
  });
}

export function ensureVisibleMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.visible = true;
    o.frustumCulled = false;
    o.castShadow = false;
    o.receiveShadow = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      if (!m) return new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.6, metalness: 0.2 });
      // Keep existing material but make sure it renders in our simple lit scene.
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
        m.metalness = Math.min(0.35, m.metalness ?? 0.2);
        m.roughness = Math.max(0.2, m.roughness ?? 0.6);
        m.envMapIntensity = 0.5;
        m.side = THREE.FrontSide;
        // Fallback for missing texture map
        if (!m.map) {
          m.map = null; // ensure no broken texture reference
        }
        m.needsUpdate = true;
        return m;
      }
      // Convert unlit/unknown to standard so lights affect it.
      const converted = new THREE.MeshStandardMaterial({
        color: m.color ? m.color.clone() : new THREE.Color(0xb0b0b0),
        map: m.map || null,
        normalMap: m.normalMap || null,
        roughness: m.roughness ?? 0.55,
        metalness: m.metalness ?? 0.15,
      });
      converted.name = m.name || '';
      return converted;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
  });
}

const INCH = 0.0254;
// Agent bind space (inches, z up) -> forearm mesh space (metres, y up).
const AGENT_TO_MESH = new THREE.Matrix4()
  .makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0))
  .scale(new THREE.Vector3(INCH, INCH, INCH));

// Gun bone space (metres) -> rig bone space (inches).
const GUN_TO_RIG = new THREE.Matrix4()
  .makeRotationZ(-Math.PI / 2)
  .scale(new THREE.Vector3(1 / INCH, 1 / INCH, 1 / INCH));

function skinnedMeshes(root) {
  const out = [];
  root.traverse((o) => { if (o.isSkinnedMesh) { o.frustumCulled = false; out.push(o); } });
  return out;
}

// Drive sleeves and gloves with the weapon rig's bones (the names match).
function bindArms(arms, agent, bones, convert) {
  const bind = new Map();
  for (const { skeleton } of skinnedMeshes(agent)) {
    skeleton.bones.forEach((b, i) => bind.set(b.name, skeleton.boneInverses[i]));
  }
  for (const mesh of skinnedMeshes(arms)) {
    const { skeleton } = mesh;
    const names = skeleton.bones.map((b) => (bones.has(b.name) ? b.name : b.name.replace(/_TWIST\d*$/, '')));
    mesh.bind(new THREE.Skeleton(
      names.map((n) => bones.get(n) || bones.get('arm_upper_L')),
      names.map((n) => (bind.get(n) || bind.get('arm_upper_L')).clone().multiply(convert)),
    ), mesh.bindMatrix);
  }
}

// Drive the gun with the rig too, so bolt, clip and slide move with the animation.
function bindGun(gun, bones) {
  const hold = bones.get('weapon_offset');
  for (const mesh of skinnedMeshes(gun)) {
    const { skeleton } = mesh;
    const rootIndex = skeleton.bones.findIndex((b) => b.name === 'weapon_offset');
    // Some imported weapon meshes have their own unrelated skeleton. They must
    // stay self-contained rather than being rebound to the player weapon rig.
    if (rootIndex < 0 || !skeleton.boneInverses[rootIndex]) {
      console.warn('[viewmodel] skipped gun binding: weapon_offset bone is missing', mesh.name || mesh);
      continue;
    }

    // Where the gun's origin sits in the rig's hand, measured from any shared part.
    const offset = new THREE.Vector3();
    const shared = skeleton.bones.find((b) => b.parent?.name === 'weapon_offset' && bones.has(b.name));
    if (shared) offset.copy(bones.get(shared.name).position).sub(shared.position.clone().applyMatrix4(GUN_TO_RIG));

    const toHold = new THREE.Matrix4().makeTranslation(offset.x, offset.y, offset.z)
      .multiply(GUN_TO_RIG).multiply(skeleton.boneInverses[rootIndex]);

    const newBones = [];
    const inverses = skeleton.bones.map((b, i) => {
      const target = i !== rootIndex && b.parent?.name === 'weapon_offset' ? bones.get(b.name) : null;
      newBones.push(target || hold);
      return target ? GUN_TO_RIG.clone().multiply(skeleton.boneInverses[i]) : toHold.clone();
    });
    mesh.bind(new THREE.Skeleton(newBones, inverses), mesh.bindMatrix);
  }
}

// Dual knives (push daggers): each bone follows the rig bone of the same name. These
// models are already exported in the rig's space, so their bind matrices need no conversion.
function bindDual(gun, bones) {
  for (const mesh of skinnedMeshes(gun)) {
    const { skeleton } = mesh;
    mesh.bind(new THREE.Skeleton(skeleton.bones.map((bone) => bones.get(bone.name) || bones.get('weapon')), skeleton.boneInverses), mesh.bindMatrix);
  }
}

// The Molotov's skinned first-person model uses a different skeleton layout:
// its root is `weapon`, with bottle and lighter joints beneath it. Retarget
// every matching joint to the Molotov viewmodel rig instead of looking for the
// `weapon_offset` bone used by ordinary guns and the other grenades.
function bindMolotov(gun, bones) {
  const hold = bones.get('weapon');
  if (!hold) throw new Error('Molotov viewmodel is missing its weapon bone');

  let boundMeshes = 0;
  for (const mesh of skinnedMeshes(gun)) {
    const { skeleton } = mesh;
    const rootIndex = skeleton.bones.findIndex((b) => b.name === 'weapon');
    if (rootIndex < 0 || !skeleton.boneInverses[rootIndex]) {
      throw new Error(`Molotov model mesh "${mesh.name || 'unnamed'}" has no weapon root bone`);
    }

    const toHold = GUN_TO_RIG.clone().multiply(skeleton.boneInverses[rootIndex]);
    const newBones = [];
    const inverses = skeleton.bones.map((sourceBone, i) => {
      if (i === rootIndex) {
        newBones.push(hold);
        return toHold.clone();
      }

      let target = bones.get(sourceBone.name);
      if (!target) {
        // This Molotov export has a rag-jiggle joint that is absent from the
        // first-person rig. Recreate its rest transform under the matching
        // parent bone, converted from model metres/y-up to rig inches/z-up.
        const parent = bones.get(sourceBone.parent?.name) || hold;
        sourceBone.updateMatrix();
        const converted = GUN_TO_RIG.clone().multiply(sourceBone.matrix)
          .multiply(GUN_TO_RIG.clone().invert());
        target = new THREE.Bone();
        target.name = sourceBone.name;
        converted.decompose(target.position, target.quaternion, target.scale);
        parent.add(target);
        bones.set(target.name, target);
      }

      newBones.push(target);
      return GUN_TO_RIG.clone().multiply(skeleton.boneInverses[i]);
    });

    mesh.bind(new THREE.Skeleton(newBones, inverses), mesh.bindMatrix);
    mesh.frustumCulled = false;
    boundMeshes += 1;
  }

  if (!boundMeshes) throw new Error('Molotov model contains no skinned weapon mesh');
}

export async function createViewmodel() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.01, 20);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xe7edf5, 0x5a4a35, 1.25);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(0.6, 1.2, 0.8);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9db7ff, 0.55);
  fill.position.set(-1.0, 0.2, -0.4);
  scene.add(fill);

  const pivot = new THREE.Group();
  scene.add(pivot);

  // The rigs are authored around the eye, so the resting pose is the camera origin.
  const basePos = new THREE.Vector3();
  const baseRot = new THREE.Euler();

  // Spring-driven gun kick, tuned after clutcher: [value, velocity].
  const kick = { z: [0, 0], rise: [0, 0], roll: [0, 0] };
  const SPRINGS = {
    pistol: { k: 500, d: 32, back: 1.6, rise: 2.0 },
    rifle: { k: 390, d: 28, back: 1.6, rise: 1.5 },
    sniper: { k: 235, d: 22, back: 3.4, rise: 3.0 },
  };
  let spring = SPRINGS.rifle;
  function step(s, dt, k, d) {
    s[1] += (-k * s[0] - d * s[1]) * dt;
    s[0] += s[1] * dt;
  }
  let swayX = 0;
  let swayY = 0;

  const cache = new Map(); // url -> Promise<GLTF>
  async function loadGltf(url) {
    if (cache.has(url)) return cache.get(url);
    const p = loader.loadAsync(url).catch((e) => {
      console.error('GLB load failed', url, e);
      cache.delete(url);
      throw e;
    });
    cache.set(url, p);
    return p;
  }

  let current = {
    def: null,
    root: null,
    mixer: null,
    actions: new Map(),
    muzzleObject: null,
    skinId: null,
    weaponMixer: null,
    weaponActions: new Map(),
    weaponActiveAction: null,
    weaponAlt: false,
  };
  let equipToken = 0;

  function playWeaponAction(name) {
    if (!current.def?.printstreamButterfly || !current.weaponMixer) return;
    const aliases = { draw: 'deploy', idle: 'idle', slash: 'slash1', slash2: 'slash2', inspect: 'inspect' };
    const clipName = aliases[name] || name;
    const action = current.weaponActions.get(clipName);
    if (!action) return;
    if (current.weaponActiveAction && current.weaponActiveAction !== action) current.weaponActiveAction.fadeOut(0.06);
    action.reset();
    action.enabled = true;
    action.paused = false;
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    if (clipName === 'idle') {
      action.setLoop(THREE.LoopRepeat);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopOnce);
      action.clampWhenFinished = true;
    }
    action.fadeIn(0.06).play();
    current.weaponActiveAction = action;
  }

  function playAction(name, { loop = 'once', fade = 0.08, clamp = true, timeScale = 1 } = {}) {
    if (!current.mixer || !name) return null;
    playWeaponAction(name);
    const action = current.actions.get(name);
    if (!action) return null;
    // fade 0 cuts straight to the clip: fading a restarted clip in from zero makes the gun shake.
    if (!fade) current.mixer.stopAllAction();
    else if (current.activeAction && current.activeAction !== action) current.activeAction.fadeOut(fade);
    action.reset();
    action.enabled = true;
    action.paused = false;
    action.setEffectiveTimeScale(timeScale);
    action.setEffectiveWeight(1);
    if (loop === 'repeat') { action.setLoop(THREE.LoopRepeat); action.clampWhenFinished = false; }
    else { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = clamp; }
    if (fade) action.fadeIn(fade);
    action.play();
    current.activeAction = action;
    return action;
  }

  function getActionDuration(name) {
    const a = current.actions.get(name);
    return a?.getClip()?.duration ?? 0;
  }

  async function equip(def, skinDef, team = 'ct') {
    const kit = TEAMS[team];
    const token = ++equipToken;
    const [rigGltf, gunGltf, bodyGltf, agentGltf, glovesGltf, forearmGltf, skinTex] = await Promise.all([
      loadGltf(def.rig),
      loadGltf(def.model),
      loadGltf(`/assets/weapons/agents/${kit.body}.glb`),
      loadGltf(`/assets/weapons/agents/${kit.rig}.glb`),
      loadGltf(`/assets/weapons/agents/${kit.gloves}.glb`),
      kit.forearm ? loadGltf(`/assets/weapons/agents/${kit.forearm}.glb`) : Promise.resolve(null),
      loadTexture(skinDef?.color),
    ]);
    if (token !== equipToken) return { cancelled: true };

    // Tear down previous. Geometry and textures are shared with the cache.
    if (current.root) {
      pivot.remove(current.root);
      current.root.traverse((o) => {
        if (!o.isMesh) return;
        [o.material].flat().forEach((m) => m.dispose());
        o.skeleton?.dispose();
        if (o.userData.ownGeometry) o.geometry.dispose();
      });
    }
    if (current.mixer) { current.mixer.stopAllAction(); current.mixer.uncacheRoot(current.mixer.getRoot()); }
    if (current.weaponMixer) { current.weaponMixer.stopAllAction(); current.weaponMixer.uncacheRoot(current.weaponMixer.getRoot()); }
    current.weaponMixer = null;
    current.weaponActions.clear();
    current.weaponActiveAction = null;
    current.actions.clear();
    current.activeAction = null;
    current.def = def;
    current.skinId = skinDef?.id || 'default';

    const rig = cloneSkinned(rigGltf.scene);
    const gun = cloneSkinned(gunGltf.scene);
    const arms = cloneSkinned(bodyGltf.scene);
    const gloves = cloneSkinned(glovesGltf.scene);
    const forearm = forearmGltf ? cloneSkinned(forearmGltf.scene) : null;
    // Keep only the first-person meshes.
    for (const [part, tag] of [[arms, 'firstperson'], [gloves, '_fp'], ...(forearm ? [[forearm, 'firstperson']] : [])]) {
      const extra = [];
      part.traverse((o) => { if (o.isMesh && !o.name.includes(tag)) extra.push(o); });
      extra.forEach((o) => o.removeFromParent());
    }

    const bones = new Map();
    rig.traverse((o) => { if (o.name && !bones.has(o.name)) bones.set(o.name, o); });

    // The weapon bones are a separate tree in the rig: hang them off the arms' weapon bone.
    bones.get('wpn').add(bones.get('weapon'));

    for (const part of [gun, arms, gloves, ...(forearm ? [forearm] : [])]) { cloneMaterials(part); ensureVisibleMaterials(part); }
    if (skinTex) applySkinTexture(gun, skinTex);
    // The Molotov model is skinned to a different bone layout, so retarget it
    // to its own viewmodel rig. Other grenade models are static and can be
    // attached to the ordinary weapon_offset anchor.
    if (def.printstreamButterfly) {
      // This imported butterfly knife is a self-contained animated GLB. Its
      // internal joints do not use the standard weapon_offset skeleton, so
      // keep its skeleton intact and parent the complete model to the hand anchor.
      const anchor = bones.get('weapon_offset');
      if (!anchor) throw new Error('Butterfly knife viewmodel is missing weapon_offset anchor');
      anchor.add(gun);
      current.weaponMixer = new THREE.AnimationMixer(gun);
      for (const clip of gunGltf.animations || []) {
        current.weaponActions.set(clip.name, current.weaponMixer.clipAction(clip));
      }
    } else if (def.bindAll) {
      bindDual(gun, bones);
    } else if (def.id === 'molotov') {
      bindMolotov(gun, bones);
    } else if (def.class === 'grenade') {
      const upright = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
      gun.applyMatrix4(GUN_TO_RIG.clone().multiply(upright));
      const weaponAnchor = bones.get('weapon_offset');
      if (!weaponAnchor) throw new Error(`${def.name} viewmodel is missing weapon_offset anchor`);
      weaponAnchor.add(gun);
    } else {
      bindGun(gun, bones);
    }
    // The forearm mesh has no texture of its own, so give it a flat glove colour.
    bindArms(arms, agentGltf.scene, bones, AGENT_TO_MESH.clone().invert());
    if (forearm) bindArms(forearm, agentGltf.scene, bones, AGENT_TO_MESH.clone().invert());
    bindArms(gloves, agentGltf.scene, bones, new THREE.Matrix4());

    const root = new THREE.Group();
    root.rotation.y = Math.PI; // the rigs face +z, the camera looks down -z
    root.add(rig, arms, gloves);
    if (forearm) root.add(forearm);
    // The Molotov's skinned weapon model is now bound to bones in `rig`, so
    // it must be present as a sibling in the same viewmodel coordinate space.
    if ((def.class !== 'grenade' || def.id === 'molotov') && !def.printstreamButterfly) root.add(gun);
    pivot.add(root);
    const clips = rigGltf.animations || [];

    current.muzzleObject = bones.get('muzzle') || bones.get('weapon_offset');

    // Mixer (only if clips exist).
    if (clips.length) {
      const mixer = new THREE.AnimationMixer(rig);
      for (const clip of clips) mixer.clipAction(clip);
      current.mixer = mixer;
      for (const clip of clips) current.actions.set(clip.name, mixer.clipAction(clip));
      
      const idle = def.anim?.idle || 'idle';
      mixer.addEventListener('finished', (e) => {
        if (e.action !== current.activeAction) return;
        // Zero-length clips are held poses (grenade wind-up): stay on them until something else plays.
        if (e.action.getClip().duration < 0.01) return;
        if (current.next) { const name = current.next; current.next = null; playAction(name, { fade: 0.05 }); return; }
        playAction(idle, { loop: 'repeat', fade: 0.12 });
      });
      if (!playAction(def.anim?.draw || 'draw', { fade: 0 })) playAction(idle, { loop: 'repeat', fade: 0 });
    } else {
      current.mixer = null;
    }

    current.root = root;

    console.log('[viewmodel] equipped', def.id);

    const drawName = def.anim?.draw;
    return { drawDuration: (drawName && getActionDuration(drawName)) || def.draw || 0.5 };
  }

  function shoot() {
    const def = current.def;
    if (!def) return 0;
    if (def.class !== 'knife') {
      spring = SPRINGS[def.class] || SPRINGS.rifle;
      kick.z[1] += spring.back;
      kick.rise[1] += spring.rise;
      kick.roll[1] += (Math.random() - 0.5) * 0.5;
    }
    // The knife alternates its two slashes.
    current.alt = !current.alt;
    const name = current.alt && current.actions.has(def.anim?.shoot2) ? def.anim.shoot2 : def.anim?.shoot;
    return playAction(name, { fade: 0 }) ? getActionDuration(name) : 0;
  }

  function reload() {
    const def = current.def;
    if (!def) return 0;
    if (playAction(def.anim?.reload, { fade: 0.08 })) return getActionDuration(def.anim.reload) || def.reload || 2;
    return def.reload || 0;
  }

  // Ignored while an inspect is still playing; returns 0 in that case.
  function inspect() {
    const def = current.def;
    if (!def) return 0;
    const action = current.actions.get(def.anim?.inspect);
    if (!action || (current.activeAction === action && action.isRunning())) return 0;
    playAction(def.anim.inspect, { fade: 0.1 });
    return getActionDuration(def.anim.inspect);
  }

  // Play a clip by name, optionally followed by a held pose.
  function play(name, next = null) {
    current.next = next;
    playAction(name, { fade: 0.05 });
    return getActionDuration(name);
  }

  function getMuzzleWorldPosition(out = new THREE.Vector3()) {
    if (current.muzzleObject) { current.muzzleObject.getWorldPosition(out); return out; }
    out.set(0.25, -0.2, -0.8);
    return out;
  }

  let sprintBlend = 0;
  function update(dt, { lookDelta, bobPhase, bobAmount, sprint = false, strafe = 0 }) {
    if (current.mixer) current.mixer.update(dt);
    if (current.weaponMixer) current.weaponMixer.update(dt);

    const targetSwayX = THREE.MathUtils.clamp((lookDelta?.x || 0) * -0.00035, -0.04, 0.04);
    const targetSwayY = THREE.MathUtils.clamp((lookDelta?.y || 0) * -0.00025, -0.03, 0.03);
    swayX = THREE.MathUtils.damp(swayX, targetSwayX, 10, dt);
    swayY = THREE.MathUtils.damp(swayY, targetSwayY, 10, dt);

    // Sprinting drops and turns the gun, with a wider swing.
    sprintBlend = THREE.MathUtils.damp(sprintBlend, sprint ? 1 : 0, 9, dt);
    const swing = 1 + sprintBlend * 2.5;
    const bobY = Math.sin((bobPhase || 0) * 2) * 0.004 * (bobAmount || 0) * swing - sprintBlend * 0.025;
    const bobX = Math.cos((bobPhase || 0)) * 0.003 * (bobAmount || 0) * swing + strafe * 0.008 - sprintBlend * 0.02;
    // Small fixed sub-steps keep the spring stable on slow frames.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      step(kick.z, h, spring.k, spring.d);
      step(kick.rise, h, spring.k * 1.15, spring.d * 1.05);
      step(kick.roll, h, 300, 26);
    }

    pivot.position.x = THREE.MathUtils.damp(pivot.position.x, basePos.x + swayX + bobX, 9, dt);
    pivot.position.y = THREE.MathUtils.damp(pivot.position.y, basePos.y + swayY + bobY, 9, dt);
    pivot.position.z = basePos.z + Math.min(kick.z[0], 0.06);

    pivot.rotation.x = baseRot.x + swayY * 0.35 + kick.rise[0] * 0.45 - sprintBlend * 0.14;
    pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, baseRot.y + swayX * 0.35 + sprintBlend * 0.28, 10, dt);
    pivot.rotation.z = baseRot.z + swayX * -0.2 + kick.roll[0] * 0.3 - strafe * 0.035 + sprintBlend * 0.1;
  }

  // Hold a clip at a point from 0 to 1, for actions timed by the game.
  function seek(name, p) {
    const action = current.actions.get(name);
    if (!action) return;
    current.mixer.stopAllAction();
    action.reset().setLoop(THREE.LoopOnce).play();
    action.time = Math.min(p, 0.999) * action.getClip().duration;
    current.mixer.update(0);
  }

  function resize(w, h) {
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  return {
    scene, camera, equip, seek, play, getClipName: () => current.activeAction?.getClip().name, shoot, reload, inspect, update, resize,
    getMuzzleWorldPosition,
    getCurrentDef: () => current.def,
    getSkinId: () => current.skinId,
  };
}
