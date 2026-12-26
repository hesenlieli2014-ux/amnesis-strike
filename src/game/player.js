import { isTouch } from './touch.js';
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const WALK_SPEED = 4.8;
const SPRINT_SPEED = 7.25;
const CROUCH_SPEED = 2.45;
const ACCELERATION = 13;
const AIR_ACCELERATION = 3.2;
const GRAVITY = 20;
const JUMP_SPEED = 6.7;
const HOP_MAX = 9;
const HOP_BOOST = 0.35; // speed gained by each chained hop, up to HOP_MAX
const EARLY_PRESS = 0.03; // seconds a jump press is remembered before touchdown
const LATE_PRESS = 0.035; // seconds after touchdown before ground friction bites

function damp(current, target, smoothing, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-smoothing * dt));
}

export class Player {
  constructor({ camera, map, canvas, onLockChange, onLocationChange }) {
    this.camera = camera;
    this.map = map;
    this.canvas = canvas;
    this.onLockChange = onLockChange;
    this.onLocationChange = onLocationChange;

    this.position = new THREE.Vector3(0, 0, 29);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.radius = 0.34;
    this.height = 1.8;
    this.eyeHeight = 1.65;
    this.crouchTarget = 0;
    this.crouchBlend = 0;
    this.onGround = true;
    this.sprinting = false;
    this.crouching = false;
    this.locked = false;
    this.sensitivity = 1;
    this.invertY = false;
    this.viewBob = true;
    this.baseFov = 76;
    this.zoomFov = 0;
    this.bobPhase = 0;
    this.bobAmount = 0;
    this.lookDelta = { x: 0, y: 0 };
    this.punch = 0;
    this.punchTarget = 0;
    this.keys = new Set();
    this.jumpBuffer = 0;
    this.groundTime = 1;
    this.jumped = false;
    this.bhopping = false; // true from the second hop of a chain until you stay on the ground
    this.currentZone = 'T SPAWN';

    this.camera.rotation.order = 'YXZ';

    this.handleMouseMove = this.handleMouseMove.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handlePointerLock = this.handlePointerLock.bind(this);

    document.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('keydown', this.handleKeyDown);
    document.addEventListener('keyup', this.handleKeyUp);
    this.handleWheel = (event) => { if (this.locked && event.deltaY) this.jumpBuffer = EARLY_PRESS; }; // scroll to jump, as in CS
    document.addEventListener('wheel', this.handleWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLock);
  }

  requestLock() {
    if (isTouch) { this.setLocked(true); return; } // phones have no pointer lock
    this.canvas.requestPointerLock?.();
  }

  releaseLock() {
    if (isTouch) this.setLocked(false);
    else if (document.pointerLockElement) document.exitPointerLock();
  }

  setLocked(locked) {
    this.locked = locked;
    this.onLockChange?.(locked);
    if (!locked) this.keys.clear();
  }

  handlePointerLock() {
    this.setLocked(document.pointerLockElement === this.canvas);
  }

  handleMouseMove(event) {
    if (!this.locked) return;
    const sensitivity = 0.00205 * this.sensitivity * (this.zoomFov ? this.zoomFov / this.baseFov : 1); // slower aim while zoomed
    this.yaw -= event.movementX * sensitivity;
    this.pitch -= event.movementY * sensitivity * (this.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI * 0.48, Math.PI * 0.48);
    this.lookDelta.x += event.movementX;
    this.lookDelta.y += event.movementY;
  }

  handleKeyDown(event) {
    if (['Space', 'ControlLeft', 'ControlRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
      event.preventDefault();
    }
    this.keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) this.jumpBuffer = EARLY_PRESS;
  }

  handleKeyUp(event) {
    this.keys.delete(event.code);
  }

  reset(point) {
    this.jumped = false;
    this.bhopping = false;
    this.spawn = point.clone();
    this.position.copy(point);
    this.velocity.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
  }

  addRecoil(amount) {
    this.punchTarget = Math.min(0.09, this.punchTarget + amount * 1.8);
  }

  update(dt) {
    const movementEnabled = this.locked && !this.frozen;
    const forwardInput = movementEnabled
      ? Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'))
      : 0;
    const strafeInput = movementEnabled
      ? Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'))
      : 0;

    this.crouching = movementEnabled && (this.planting || this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.keys.has('ControlRight'));
    // Stay down while something is right above your head.
    if (!this.crouching && this.crouchBlend > 0.3 && this.map.castRay(this.position.clone().setY(this.position.y + 1.1), UP, 0.7)) this.crouching = true;
    this.crouchTarget = this.crouching ? 1 : 0;
    this.crouchBlend = damp(this.crouchBlend, this.crouchTarget, 12, dt);
    this.height = THREE.MathUtils.lerp(1.8, 1.22, this.crouchBlend);
    this.eyeHeight = THREE.MathUtils.lerp(1.65, 1.08, this.crouchBlend);

    const inputLength = Math.hypot(forwardInput, strafeInput);
    const normalizedForward = inputLength > 0 ? forwardInput / inputLength : 0;
    const normalizedStrafe = inputLength > 0 ? strafeInput / inputLength : 0;

    const sinYaw = Math.sin(this.yaw);
    const cosYaw = Math.cos(this.yaw);
    const forwardX = -sinYaw;
    const forwardZ = -cosYaw;
    const rightX = cosYaw;
    const rightZ = -sinYaw;

    const wantsSprint = movementEnabled && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
    this.sprinting = wantsSprint && forwardInput > 0 && !this.crouching;
    this.strafe = damp(this.strafe || 0, strafeInput, 10, dt); // -1 left, 1 right
    const speed = this.crouching ? CROUCH_SPEED : this.sprinting ? SPRINT_SPEED : WALK_SPEED;

    const desiredX = (forwardX * normalizedForward + rightX * normalizedStrafe) * speed;
    const desiredZ = (forwardZ * normalizedForward + rightZ * normalizedStrafe) * speed;
    // Bunny hop: hold Space to jump again the moment you land; chained hops build speed.
    // Shift plus one well-timed press (or scroll) per jump still works too.
    const autoHop = movementEnabled && this.keys.has('Space');
    if (autoHop && this.onGround) this.jumpBuffer = EARLY_PRESS;
    const hop = movementEnabled && this.onGround && this.jumpBuffer > 0;
    this.groundTime = this.onGround ? this.groundTime + dt : 0;
    // Letting go mid-air keeps your momentum until you touch down.
    const canHop = !this.crouching && (wantsSprint || autoHop || !this.onGround);
    const grounded = this.onGround && !(hop && canHop) && (!canHop || this.groundTime > LATE_PRESS);
    if (!canHop) {
      const flatSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (flatSpeed > speed) { this.velocity.x *= speed / flatSpeed; this.velocity.z *= speed / flatSpeed; }
    }
    const pace = Math.hypot(this.velocity.x, this.velocity.z);
    if (grounded || pace <= speed + 0.1) {
      const acceleration = grounded ? ACCELERATION : AIR_ACCELERATION;
      this.velocity.x = damp(this.velocity.x, desiredX, acceleration, dt);
      this.velocity.z = damp(this.velocity.z, desiredZ, acceleration, dt);
    } else if (inputLength > 0) {
      // Air strafing: steer (and gain a little) without losing the speed you built.
      const wishX = desiredX / speed; const wishZ = desiredZ / speed;
      const add = Math.min(0.8 - (this.velocity.x * wishX + this.velocity.z * wishZ), 40 * dt);
      if (add > 0) { this.velocity.x += wishX * add; this.velocity.z += wishZ * add; }
    }
    const now = Math.hypot(this.velocity.x, this.velocity.z);
    if (now > 0) {
      const scale = Math.min(HOP_MAX, now) / now;
      this.velocity.x *= scale; this.velocity.z *= scale;
    }

    if (grounded && inputLength === 0) {
      this.velocity.x = damp(this.velocity.x, 0, 15, dt);
      this.velocity.z = damp(this.velocity.z, 0, 15, dt);
    }

    const delta = new THREE.Vector3(this.velocity.x * dt, 0, this.velocity.z * dt);
    const resolved = this.map.resolvePosition(this.position, delta, this.radius, this.height);
    this.position.x = resolved.x;
    this.position.z = resolved.z;

    if (this.onGround && this.groundTime >= 0.1) { this.jumped = false; this.bhopping = false; }
    if (hop) {
      // A hop straight out of a landing speeds you up a little.
      const flat = Math.hypot(this.velocity.x, this.velocity.z);
      if (canHop && inputLength > 0 && this.groundTime < 0.1 && flat > 0.5) {
        const gain = Math.max(flat, Math.min(HOP_MAX, flat + HOP_BOOST)) / flat;
        this.velocity.x *= gain; this.velocity.z *= gain;
      }
      this.bhopping = this.jumped; // jumped again straight out of a landing
      this.jumped = true;
      this.velocity.y = JUMP_SPEED;
      this.onGround = false;
    }
    this.jumpBuffer -= dt;

    this.velocity.y -= GRAVITY * dt;
    this.position.y += this.velocity.y * dt;

    const groundHeight = this.map.groundHeightAt(this.position.x, this.position.z, this.position.y);
    // Stay glued to stairs and ramps on the way down.
    const snap = this.onGround && this.velocity.y <= 0 ? 0.3 : 0;
    if (this.position.y <= groundHeight + snap) {
      this.position.y = groundHeight;
      this.velocity.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    if (this.velocity.y > 0) {
      const head = this.position.clone();
      head.y += 1;
      if (this.map.castRay(head, UP, this.height - 1)) this.velocity.y = 0;
    }
    if (this.position.y < -8) this.reset(this.spawn);

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.viewBob && this.onGround && horizontalSpeed > 0.35) {
      this.bobPhase += dt * (this.sprinting ? 12.5 : 9.5);
      this.bobAmount = damp(this.bobAmount, Math.min(horizontalSpeed / WALK_SPEED, 1.2), 9, dt);
    } else {
      this.bobAmount = damp(this.bobAmount, 0, 9, dt);
    }

    const bobY = this.viewBob ? Math.sin(this.bobPhase * 2) * 0.025 * this.bobAmount : 0;
    const bobX = this.viewBob ? Math.cos(this.bobPhase) * 0.018 * this.bobAmount : 0;
    const right = new THREE.Vector3(rightX, 0, rightZ);

    this.camera.position.copy(this.position);
    this.camera.position.y += this.eyeHeight + bobY;
    this.camera.position.addScaledVector(right, bobX);
    // Aim punch eases up with each shot and settles back when you stop firing.
    this.punchTarget = damp(this.punchTarget, 0, 7, dt);
    this.punch = damp(this.punch, this.punchTarget, 20, dt);
    this.camera.rotation.set(this.pitch + this.punch, this.yaw, this.zoomFov ? 0 : -this.strafe * 0.014, 'YXZ'); // lean into strafes

    const targetFov = this.zoomFov || (this.sprinting ? this.baseFov + 6 : this.baseFov);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, targetFov, this.zoomFov ? 25 : 12, dt);
      this.camera.updateProjectionMatrix();
    }

    const zone = this.map.zoneAt(this.position.x, this.position.z);
    if (zone !== this.currentZone) {
      this.currentZone = zone;
      this.onLocationChange?.(zone);
    }
  }

  consumeLookDelta() {
    const delta = { ...this.lookDelta };
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
    return delta;
  }

  dispose() {
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('keyup', this.handleKeyUp);
    document.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('pointerlockchange', this.handlePointerLock);
  }
}
