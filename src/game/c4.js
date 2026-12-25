import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const MODEL = '/assets/c4/guns_c4.glb';
// Fed to a second viewmodel, so the plant uses the same arms and gloves as the guns.
export const C4_DEF = { id: 'c4', class: 'c4', model: MODEL, rig: '/assets/c4/firstperson_c4_anims.glb', anim: { draw: 'idle', idle: 'idle' } };

let model = null;
const load = () => (model ??= new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/libs/draco/').setDecoderConfig({ type: 'js' })).loadAsync(MODEL));

// The bomb lying flat with its base at the origin: on the site and in other players' hands.
export function createC4() {
  const g = new THREE.Group();
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.012), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
  lamp.position.set(0.05, 0.09, -0.05);
  g.add(lamp);
  g.userData.lamp = lamp;
  load().then((gltf) => {
    const body = clone(gltf.scene);
    body.position.y = 0.04;
    body.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    g.add(body);
  }).catch((e) => console.error('could not load the bomb', e));
  return g;
}
