import * as THREE from 'three';
import type { CharacterRig } from './models.ts';
import {
  FIRST_ENTRY_SPAWN,
  isWalkablePoint,
  walkableHeightAt,
  type WorldCollider,
} from './islandData.ts';
import { soundscape } from './soundscape.ts';

export interface MobileInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive = forward)
}

export interface SceneBoundsOverride {
  radius: number;
  groundY: number;
  colliders: WorldCollider[];
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _desiredVel = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _rayPoint = new THREE.Vector3();

/**
 * Smooth third-person character exploration controller with:
 * - Guaranteed Entrance Gate spawn standing cleanly on flat ground facing Central Plaza
 * - First-move detection so the unobtrusive movement hint disappears automatically
 * - Dynamic walkable bounds override for full-scale Memory Experience scenes
 * - Optional Memory Train seated ride mode
 * - Wall-aware camera collision clamping & mobile touch controls
 */
export class CharacterController {
  public position = new THREE.Vector3(FIRST_ENTRY_SPAWN.x, 1.0, FIRST_ENTRY_SPAWN.z);
  public facingYaw = FIRST_ENTRY_SPAWN.yaw;
  // facingYaw is the world direction the model looks along (sin, cos); the chase camera sits
  // directly behind it, i.e. cameraYaw = facingYaw + PI (see movement: forward = -sin/-cos of cameraYaw).
  public cameraYaw = FIRST_ENTRY_SPAWN.yaw + Math.PI;
  public cameraPitch = 0.4;
  public cameraDistance = 8.2;

  private velocity = new THREE.Vector3();
  private effectiveCamDistance = 8.2;
  private focusLookOverride: THREE.Vector3 | null = null;
  private focusBlend = 0;

  private rig: CharacterRig;
  private parkColliders: WorldCollider[];
  private sceneOverride: SceneBoundsOverride | null = null;
  private isRiding = false;
  private ridePos = new THREE.Vector3();
  private rideYaw = 0;

  private keys = new Set<string>();
  private walkCycle = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activePointerId: number | null = null;
  private mobileInput: MobileInputState = { moveX: 0, moveY: 0 };
  private controlsEnabled = true;
  private hasMovedOnce = false;
  private totalMovedDistance = 0;

  private domElement: HTMLElement;
  private onInteractKey: () => void;
  private onFirstMove?: () => void;

  constructor(
    rig: CharacterRig,
    colliders: WorldCollider[],
    domElement: HTMLElement,
    onInteractKey: () => void,
    onFirstMove?: () => void
  ) {
    this.rig = rig;
    this.parkColliders = colliders;
    this.domElement = domElement;
    this.onInteractKey = onInteractKey;
    this.onFirstMove = onFirstMove;

    this.position.set(
      FIRST_ENTRY_SPAWN.x,
      walkableHeightAt(FIRST_ENTRY_SPAWN.x, FIRST_ENTRY_SPAWN.z),
      FIRST_ENTRY_SPAWN.z
    );
    this.facingYaw = FIRST_ENTRY_SPAWN.yaw;
    this.cameraYaw = FIRST_ENTRY_SPAWN.yaw + Math.PI;
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.y = this.facingYaw;

    this.bindEvents();
  }

  public setControlsEnabled(enabled: boolean): void {
    this.controlsEnabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.isDragging = false;
      this.activePointerId = null;
      this.mobileInput.moveX = 0;
      this.mobileInput.moveY = 0;
    }
  }

  public setMobileMove(x: number, y: number): void {
    this.mobileInput.moveX = x;
    this.mobileInput.moveY = y;
  }

  public setViewerFocusPoint(worldPos: THREE.Vector3 | null): void {
    this.focusLookOverride = worldPos ? worldPos.clone() : null;
  }

  public setSceneBoundsOverride(override: SceneBoundsOverride | null): void {
    this.sceneOverride = override;
  }

  public setRidingMode(riding: boolean): void {
    this.isRiding = riding;
    if (riding) {
      this.velocity.set(0, 0, 0);
    }
  }

  public setRidingPose(worldPos: THREE.Vector3, yaw: number): void {
    this.ridePos.copy(worldPos);
    this.rideYaw = yaw;
  }

  private getActiveColliders(): WorldCollider[] {
    return this.sceneOverride ? this.sceneOverride.colliders : this.parkColliders;
  }

  private isPointWalkable(x: number, z: number): boolean {
    if (this.sceneOverride) {
      return Math.hypot(x, z) <= this.sceneOverride.radius;
    }
    return isWalkablePoint(x, z);
  }

  private getGroundHeight(x: number, z: number): number {
    if (this.sceneOverride) {
      return this.sceneOverride.groundY;
    }
    return walkableHeightAt(x, z);
  }

  public teleportTo(x: number, z: number, lookYaw?: number): void {
    const safeX = this.isPointWalkable(x, z) ? x : this.sceneOverride ? 0 : FIRST_ENTRY_SPAWN.x;
    const safeZ = this.isPointWalkable(x, z) ? z : this.sceneOverride ? 6.0 : FIRST_ENTRY_SPAWN.z;
    const safeY = this.getGroundHeight(safeX, safeZ);

    this.position.set(safeX, safeY, safeZ);
    this.velocity.set(0, 0, 0);
    this.resolveCollisions();
    this.position.y = this.getGroundHeight(this.position.x, this.position.z);

    if (typeof lookYaw === 'number') {
      this.facingYaw = lookYaw;
      this.cameraYaw = lookYaw + Math.PI;
    }
    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.y = this.facingYaw;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.controlsEnabled) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      this.onInteractKey();
      return;
    }
    if (
      [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'ShiftLeft',
        'ShiftRight',
      ].includes(code)
    ) {
      this.keys.add(code);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.isDragging = false;
    this.activePointerId = null;
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (!this.controlsEnabled) return;
    if (e.button !== 0 && e.button !== 2) return;
    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.controlsEnabled || !this.isDragging) return;
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.cameraYaw -= dx * 0.0055;
    this.cameraPitch = THREE.MathUtils.clamp(
      this.cameraPitch + dy * 0.0045,
      0.1,
      0.92
    );
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.activePointerId === e.pointerId) {
      this.isDragging = false;
      this.activePointerId = null;
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (!this.controlsEnabled) return;
    this.cameraDistance = THREE.MathUtils.clamp(
      this.cameraDistance + e.deltaY * 0.005,
      4.2,
      14.5
    );
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private isPointInsideSolidCollider(x: number, z: number, pad: number): boolean {
    const colliders = this.getActiveColliders();
    for (const col of colliders) {
      if (col.type === 'circle') {
        const dx = x - col.x;
        const dz = z - col.z;
        const r = col.radius + pad;
        if (dx * dx + dz * dz < r * r) return true;
      } else {
        if (
          Math.abs(x - col.cx) < col.halfW + pad &&
          Math.abs(z - col.cz) < col.halfD + pad
        ) {
          return true;
        }
      }
    }
    return false;
  }

  private computeSafeCameraDistance(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    maxDist: number
  ): number {
    const steps = 10;
    let safeDist = maxDist;
    for (let i = 2; i <= steps; i++) {
      const d = (i / steps) * maxDist;
      const sx = originX + dirX * d;
      const sy = originY + dirY * d;
      const sz = originZ + dirZ * d;
      const groundH = this.getGroundHeight(sx, sz) + 0.55;
      if (
        sy < groundH ||
        (sy < groundH + 3.4 && this.isPointInsideSolidCollider(sx, sz, 0.38))
      ) {
        safeDist = Math.max(2.4, ((i - 1) / steps) * maxDist);
        break;
      }
    }
    return safeDist;
  }

  private resolveCollisions(): void {
    const playerR = 0.48;
    const colliders = this.getActiveColliders();
    for (const col of colliders) {
      if (col.type === 'circle') {
        const dx = this.position.x - col.x;
        const dz = this.position.z - col.z;
        const minDist = col.radius + playerR;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist && distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = minDist - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        }
      } else {
        const closestX = THREE.MathUtils.clamp(
          this.position.x,
          col.cx - col.halfW,
          col.cx + col.halfW
        );
        const closestZ = THREE.MathUtils.clamp(
          this.position.z,
          col.cz - col.halfD,
          col.cz + col.halfD
        );
        const dx = this.position.x - closestX;
        const dz = this.position.z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < playerR * playerR) {
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = playerR - dist;
            this.position.x += (dx / dist) * push;
            this.position.z += (dz / dist) * push;
          } else {
            const penX = col.halfW - Math.abs(this.position.x - col.cx);
            const penZ = col.halfD - Math.abs(this.position.z - col.cz);
            if (penX < penZ) {
              this.position.x +=
                this.position.x >= col.cx ? penX + playerR : -(penX + playerR);
            } else {
              this.position.z +=
                this.position.z >= col.cz ? penZ + playerR : -(penZ + playerR);
            }
          }
        }
      }
    }
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    isTitleMode: boolean,
    elapsed: number,
    reducedMotion = false
  ): void {
    // Optional scenic Memory Train ride pose
    if (this.isRiding && !isTitleMode) {
      this.position.copy(this.ridePos);
      this.facingYaw = this.rideYaw;
      this.rig.group.position.copy(this.position);
      this.rig.group.rotation.y = this.facingYaw;
      this.rig.leftLeg.rotation.x = THREE.MathUtils.damp(this.rig.leftLeg.rotation.x, -0.7, 10, dt);
      this.rig.rightLeg.rotation.x = THREE.MathUtils.damp(this.rig.rightLeg.rotation.x, -0.7, 10, dt);
      this.rig.leftArm.rotation.x = THREE.MathUtils.damp(this.rig.leftArm.rotation.x, 0, 10, dt);
      this.rig.rightArm.rotation.x = THREE.MathUtils.damp(this.rig.rightArm.rotation.x, 0, 10, dt);
      this.rig.bodyGroup.position.y = -0.18;

      const camDist = 9.5;
      const dirX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch);
      const dirY = Math.sin(this.cameraPitch);
      const dirZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch);
      _desiredCamPos.set(
        this.position.x + dirX * camDist,
        this.position.y + 2.0 + dirY * camDist,
        this.position.z + dirZ * camDist
      );
      camera.position.lerp(_desiredCamPos, 1 - Math.exp(-6.5 * dt));
      _camTarget.set(this.position.x, this.position.y + 1.5, this.position.z);
      camera.lookAt(_camTarget);
      return;
    }

    let inputForward = 0;
    let inputRight = 0;
    let running = false;

    if (this.controlsEnabled && !isTitleMode) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

      inputForward += this.mobileInput.moveY;
      inputRight += this.mobileInput.moveX;

      running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    }

    const inputMag = Math.min(1, Math.hypot(inputForward, inputRight));

    if (inputMag > 0.04) {
      _forward.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw));
      _right.set(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw));

      _moveDir
        .set(0, 0, 0)
        .addScaledVector(_forward, inputForward)
        .addScaledVector(_right, inputRight)
        .normalize();

      const maxSpeed = (running ? 8.6 : 5.3) * inputMag;
      _desiredVel.copy(_moveDir).multiplyScalar(maxSpeed);
    } else {
      _desiredVel.set(0, 0, 0);
    }

    const accelLambda = inputMag > 0.04 ? 11.5 : 10.0;
    const velAlpha = 1 - Math.exp(-accelLambda * dt);
    this.velocity.x += (_desiredVel.x - this.velocity.x) * velAlpha;
    this.velocity.z += (_desiredVel.z - this.velocity.z) * velAlpha;

    const planarSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (planarSpeed > 0.03) {
      const prevX = this.position.x;
      const prevZ = this.position.z;
      const nextX = prevX + this.velocity.x * dt;
      const nextZ = prevZ + this.velocity.z * dt;

      if (this.isPointWalkable(nextX, nextZ)) {
        this.position.x = nextX;
        this.position.z = nextZ;
      } else if (this.isPointWalkable(nextX, prevZ)) {
        this.position.x = nextX;
        this.velocity.z *= 0.25;
      } else if (this.isPointWalkable(prevX, nextZ)) {
        this.position.z = nextZ;
        this.velocity.x *= 0.25;
      } else {
        this.velocity.multiplyScalar(0.2);
      }

      this.resolveCollisions();

      if (!this.isPointWalkable(this.position.x, this.position.z)) {
        this.position.x = prevX;
        this.position.z = prevZ;
        this.velocity.set(0, 0, 0);
      }

      if (!this.hasMovedOnce) {
        this.totalMovedDistance += Math.hypot(
          this.position.x - prevX,
          this.position.z - prevZ
        );
        if (this.totalMovedDistance > 0.25) {
          this.hasMovedOnce = true;
          this.onFirstMove?.();
        }
      }

      const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * (1 - Math.exp(-11 * dt));

      const targetLeanX = THREE.MathUtils.clamp(planarSpeed * 0.015, 0, 0.13);
      const targetLeanZ = THREE.MathUtils.clamp(-diff * 0.18, -0.14, 0.14);
      this.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.rig.bodyGroup.rotation.x,
        reducedMotion ? 0 : targetLeanX,
        10,
        dt
      );
      this.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.rig.bodyGroup.rotation.z,
        reducedMotion ? 0 : targetLeanZ,
        10,
        dt
      );

      this.walkCycle += dt * (2.2 + planarSpeed * 1.45);
      if (planarSpeed > 0.85) {
        soundscape.playFootstep(planarSpeed > 6.5);
      }
    } else {
      this.velocity.set(0, 0, 0);
      this.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
        this.rig.bodyGroup.rotation.x,
        0,
        10,
        dt
      );
      this.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(
        this.rig.bodyGroup.rotation.z,
        0,
        10,
        dt
      );
    }

    const targetY = this.getGroundHeight(this.position.x, this.position.z);
    this.position.y = THREE.MathUtils.damp(this.position.y, targetY, 15, dt);

    const speedRatio = THREE.MathUtils.clamp(planarSpeed / 5.4, 0, 1.55);
    const swing =
      !reducedMotion && speedRatio > 0.08
        ? Math.sin(this.walkCycle) * 0.44 * Math.min(speedRatio, 1.4)
        : 0;
    this.rig.leftLeg.rotation.x = THREE.MathUtils.damp(
      this.rig.leftLeg.rotation.x,
      swing,
      14,
      dt
    );
    this.rig.rightLeg.rotation.x = THREE.MathUtils.damp(
      this.rig.rightLeg.rotation.x,
      -swing,
      14,
      dt
    );
    this.rig.leftArm.rotation.x = THREE.MathUtils.damp(
      this.rig.leftArm.rotation.x,
      -swing * 0.78,
      14,
      dt
    );
    this.rig.rightArm.rotation.x = THREE.MathUtils.damp(
      this.rig.rightArm.rotation.x,
      swing * 0.78,
      14,
      dt
    );

    const bob = reducedMotion
      ? 0
      : speedRatio > 0.08
      ? Math.abs(Math.sin(this.walkCycle)) * 0.055 * Math.min(speedRatio, 1.2)
      : Math.sin(elapsed * 1.9) * 0.011;
    this.rig.bodyGroup.position.y = bob;
    this.rig.scarfTail.rotation.x = reducedMotion
      ? 0.35
      : 0.35 + speedRatio * 0.24 + Math.sin(elapsed * 2.4 + speedRatio * 4) * 0.05;

    this.rig.group.position.copy(this.position);
    this.rig.group.rotation.y = this.facingYaw;

    // Camera choreography:
    // Title screen frames the Entrance Gate looking directly down the grand promenade toward Central Plaza
    if (isTitleMode) {
      const sway = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 2.4;
      _desiredCamPos.set(
        sway,
        walkableHeightAt(0, 48) + 4.8 + (reducedMotion ? 0 : Math.cos(elapsed * 0.18) * 0.35),
        50.5
      );
      camera.position.lerp(_desiredCamPos, 1 - Math.exp(-3.0 * dt));
      _camTarget.set(0, 3.6, 12);
      camera.lookAt(_camTarget);
    } else {
      const originX = this.position.x;
      const originY = this.position.y + 1.62;
      const originZ = this.position.z;

      const dirX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch);
      const dirY = Math.sin(this.cameraPitch);
      const dirZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch);

      const safeDist = this.computeSafeCameraDistance(
        originX,
        originY,
        originZ,
        dirX,
        dirY,
        dirZ,
        this.cameraDistance
      );

      const distLambda = safeDist < this.effectiveCamDistance ? 16 : 6;
      this.effectiveCamDistance = THREE.MathUtils.damp(
        this.effectiveCamDistance,
        safeDist,
        distLambda,
        dt
      );

      _desiredCamPos.set(
        originX + dirX * this.effectiveCamDistance,
        Math.max(
          this.getGroundHeight(
            originX + dirX * this.effectiveCamDistance,
            originZ + dirZ * this.effectiveCamDistance
          ) + 0.72,
          originY + dirY * this.effectiveCamDistance
        ),
        originZ + dirZ * this.effectiveCamDistance
      );

      camera.position.lerp(_desiredCamPos, 1 - Math.exp(-8.5 * dt));

      this.focusBlend = THREE.MathUtils.damp(
        this.focusBlend,
        this.focusLookOverride && !reducedMotion ? 0.42 : 0,
        7,
        dt
      );
      _camTarget.set(this.position.x, this.position.y + 1.55, this.position.z);
      if (this.focusLookOverride && this.focusBlend > 0.005) {
        _rayPoint.copy(this.focusLookOverride);
        _rayPoint.y += 1.05;
        _camTarget.lerp(_rayPoint, this.focusBlend);
      }
      camera.lookAt(_camTarget);
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }
}
