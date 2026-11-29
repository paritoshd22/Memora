/**
 * Pure state-machine & motion choreography helpers for the
 * MEMORA Elevator -> Memory Island departure sequence.
 */

export const MEMORY_ISLAND_PROJECT_URL =
  'https://memora-memory-island.ai.studio/';

export type MemoryIslandTransitPhase =
  | 'idle'
  | 'closing_doors'
  | 'ascending'
  | 'redirecting';

export interface MemoryIslandAscentMilestone {
  /** Normalized progress threshold in [0, 1] when this milestone activates. */
  atProgress: number;
  /** Short badge text for the cabin HUD (e.g. "F1", "F2", "SKY", "ISL"). */
  badge: string;
  /** Primary digital display text for the 3D cabin indicator screen. */
  indicatorText: string;
  /** Secondary subtitle shown on the 3D cabin indicator & HUD. */
  subtitle: string;
}

export interface MemoryIslandAscentPlan {
  startY: number;
  targetY: number;
  durationSec: number;
  milestones: MemoryIslandAscentMilestone[];
}

export interface MemoryIslandAscentFrame {
  rawT: number;
  easedT: number;
  cabinY: number;
  badge: string;
  indicatorText: string;
  subtitle: string;
  cabinLightIntensity: number;
  cabinLightYOffset: number;
  stripEmissiveIntensity: number;
  cameraYOffset: number;
  cameraZPullback: number;
  cameraLookYOffset: number;
  fadeOverlayOpacity: number;
  completed: boolean;
}

export interface MemoryIslandDepartureState {
  phase: MemoryIslandTransitPhase;
  isInsideCabin: boolean;
  redirectTriggered: boolean;
  targetUrl: string;
}

export function createInitialMemoryIslandDepartureState(): MemoryIslandDepartureState {
  return {
    phase: 'idle',
    isInsideCabin: false,
    redirectTriggered: false,
    targetUrl: MEMORY_ISLAND_PROJECT_URL,
  };
}

/**
 * Pure state transition when user enters or exits the elevator cabin.
 * Exiting before clicking hides the button and cleanly resets interaction state.
 * Once a departure has started, the user remains locked inside until redirect.
 */
export function updateMemoryIslandCabinPresence(
  state: MemoryIslandDepartureState,
  isInsideCabin: boolean,
): MemoryIslandDepartureState {
  if (state.phase !== 'idle') {
    // Keep passenger locked inside once departure animation is underway
    return {
      ...state,
      isInsideCabin: true,
    };
  }
  if (!isInsideCabin) {
    return {
      phase: 'idle',
      isInsideCabin: false,
      redirectTriggered: false,
      targetUrl: MEMORY_ISLAND_PROJECT_URL,
    };
  }
  return {
    ...state,
    isInsideCabin: true,
  };
}

/**
 * Pure guard for clicking "Enter Memory Island".
 * Prevents activation outside the elevator and blocks duplicate clicks
 * once departure has started.
 */
export function requestMemoryIslandDeparture(
  state: MemoryIslandDepartureState,
  isLiftBusy: boolean,
): { started: boolean; nextState: MemoryIslandDepartureState } {
  if (!state.isInsideCabin || state.phase !== 'idle' || isLiftBusy) {
    return { started: false, nextState: state };
  }
  return {
    started: true,
    nextState: {
      ...state,
      phase: 'closing_doors',
      isInsideCabin: true,
      redirectTriggered: false,
      targetUrl: MEMORY_ISLAND_PROJECT_URL,
    },
  };
}

/**
 * Computes a deterministic upward elevator ascent plan from any starting floor.
 * Always ascends smoothly upward—even when already on the museum's top floor.
 */
export function computeMemoryIslandAscentPlan(params: {
  startY: number;
  startFloorNum: number;
  totalFloors: number;
  floorHeight: number;
  reducedMotion?: boolean;
}): MemoryIslandAscentPlan {
  const safeStartY = Number.isFinite(params.startY) ? params.startY : 0;
  const safeFloorHeight =
    Number.isFinite(params.floorHeight) && params.floorHeight > 0
      ? params.floorHeight
      : 7.5;
  const safeTotalFloors = Math.max(
    1,
    Math.floor(Number.isFinite(params.totalFloors) ? params.totalFloors : 1),
  );
  const safeStartFloor = Math.max(
    0,
    Math.floor(
      Number.isFinite(params.startFloorNum) ? params.startFloorNum : 0,
    ),
  );

  // Always ascend cleanly upward by at least ~2.6 floor heights so motion is unmistakable
  const floorsAboveCurrent = Math.max(2, safeTotalFloors - safeStartFloor + 1);
  const riseDistance = Math.max(
    safeFloorHeight * 2.6,
    floorsAboveCurrent * safeFloorHeight * 0.95,
  );
  const targetY = safeStartY + riseDistance;
  const durationSec = params.reducedMotion ? 1.15 : 2.75;

  const currentDisplayFloor = safeStartFloor + 1;
  const nextDisplayFloor = currentDisplayFloor + 1;
  const upperDisplayFloor = Math.max(safeTotalFloors, nextDisplayFloor + 1);

  const milestones: MemoryIslandAscentMilestone[] = [
    {
      atProgress: 0,
      badge: `F${currentDisplayFloor}`,
      indicatorText: `▲ FL ${currentDisplayFloor}`,
      subtitle: 'DEPARTING MUSEUM ATRIUM',
    },
    {
      atProgress: 0.24,
      badge: `F${nextDisplayFloor}`,
      indicatorText: `▲ FL ${nextDisplayFloor}`,
      subtitle: 'ASCENDING LIFT SHAFT',
    },
    {
      atProgress: 0.5,
      badge: `F${upperDisplayFloor}`,
      indicatorText: `▲ FL ${upperDisplayFloor}`,
      subtitle: 'APPROACHING SKYWAY',
    },
    {
      atProgress: 0.72,
      badge: 'SKY',
      indicatorText: '▲ SKYWAY',
      subtitle: 'CROSSING TO MEMORY ISLAND',
    },
    {
      atProgress: 0.88,
      badge: 'ISL',
      indicatorText: '▲ MEMORY ISLAND',
      subtitle: 'ARRIVING AT MEMORY ISLAND',
    },
  ];

  return {
    startY: safeStartY,
    targetY,
    durationSec,
    milestones,
  };
}

/**
 * Evaluates a single frame of the upward elevator departure animation:
 * - Smooth cubic ease-in-out vertical rise
 * - Sequential floor indicator transitions
 * - Subtle moving cabin light & brass strip glow cues
 * - Gentle upward camera elevation & gaze transition
 * - Final warm transition veil opacity leading cleanly into redirect
 */
export function evaluateMemoryIslandAscentFrame(params: {
  elapsedSec: number;
  plan: MemoryIslandAscentPlan;
  reducedMotion?: boolean;
}): MemoryIslandAscentFrame {
  const safeDuration = Math.max(0.25, params.plan.durationSec);
  const safeElapsed = Math.max(
    0,
    Number.isFinite(params.elapsedSec) ? params.elapsedSec : 0,
  );
  const rawT = Math.min(1, safeElapsed / safeDuration);

  // Smooth cubic ease-in-out for realistic elevator acceleration & gentle arrival deceleration
  const easedT =
    rawT < 0.5
      ? 4 * rawT * rawT * rawT
      : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

  const cabinY =
    params.plan.startY + (params.plan.targetY - params.plan.startY) * easedT;

  // Resolve current milestone based on raw progress
  let activeMilestone = params.plan.milestones[0];
  for (let i = 0; i < params.plan.milestones.length; i++) {
    if (rawT >= params.plan.milestones[i].atProgress) {
      activeMilestone = params.plan.milestones[i];
    }
  }

  // Smoothly rising velocity envelope (0 at start/end, 1 at peak mid-ascent)
  const motionEnvelope = Math.sin(rawT * Math.PI);

  // Subtle moving light & pulsing side strip motion cues (attenuated under reducedMotion)
  const lightRipple = params.reducedMotion
    ? 0
    : Math.sin(safeElapsed * 8.5) * 0.24 * motionEnvelope;
  const cabinLightIntensity = 2.0 + easedT * 0.55 + lightRipple;
  const cabinLightYOffset = params.reducedMotion
    ? 0
    : Math.sin(safeElapsed * 6.0) * 0.14 * motionEnvelope;
  const stripEmissiveIntensity =
    0.85 +
    easedT * 0.65 +
    (params.reducedMotion ? 0 : Math.sin(safeElapsed * 10.5) * 0.32 * motionEnvelope);

  // Gentle cinematic camera transition: subtle upward drift & gaze toward the glowing display
  const cameraYOffset = params.reducedMotion ? 0 : easedT * 0.18;
  const cameraZPullback = params.reducedMotion ? 0 : easedT * 0.14;
  const cameraLookYOffset = params.reducedMotion ? 0.1 : 0.12 + easedT * 0.42;

  // Fade warm arrival veil in smoothly over the final 24% of the upward ascent
  const fadeStart = 0.76;
  const fadeRaw =
    rawT <= fadeStart ? 0 : Math.min(1, (rawT - fadeStart) / (1 - fadeStart));
  const fadeOverlayOpacity = fadeRaw * fadeRaw * (3 - 2 * fadeRaw);

  return {
    rawT,
    easedT,
    cabinY,
    badge: activeMilestone.badge,
    indicatorText: activeMilestone.indicatorText,
    subtitle: activeMilestone.subtitle,
    cabinLightIntensity,
    cabinLightYOffset,
    stripEmissiveIntensity,
    cameraYOffset,
    cameraZPullback,
    cameraLookYOffset,
    fadeOverlayOpacity,
    completed: rawT >= 1,
  };
}

/**
 * Navigates the browser to the exact Memory Island project URL once the elevator
 * ascent animation finishes. Safely attempts top-level navigation when embedded
 * inside a preview iframe and falls back cleanly to current-frame navigation.
 */
export function redirectToMemoryIsland(
  url: string = MEMORY_ISLAND_PROJECT_URL,
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined,
): 'top' | 'self' | 'none' {
  if (!win) return 'none';
  try {
    if (win.top && win.top !== win) {
      win.top.location.assign(url);
      return 'top';
    }
  } catch {
    // Cross-origin iframe sandbox may restrict top navigation without direct user gesture;
    // fall through to current browsing context navigation while keeping the <a target="_top"> fallback visible.
  }
  try {
    win.location.assign(url);
    return 'self';
  } catch {
    win.location.href = url;
    return 'self';
  }
}

