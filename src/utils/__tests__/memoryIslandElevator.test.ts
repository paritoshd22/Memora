import assert from 'node:assert/strict';
import {
  MEMORY_ISLAND_PROJECT_URL,
  computeMemoryIslandAscentPlan,
  createInitialMemoryIslandDepartureState,
  evaluateMemoryIslandAscentFrame,
  redirectToMemoryIsland,
  requestMemoryIslandDeparture,
  updateMemoryIslandCabinPresence,
} from '../memoryIslandElevator';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    throw err;
  }
}

console.log('Running Memory Island Elevator tests...');

test('uses the exact Memory Island project URL without alteration', () => {
  assert.equal(
    MEMORY_ISLAND_PROJECT_URL,
    'https://memora-memory-island.ai.studio/',
  );
});

test('prevents activation outside the elevator and hides/resets when user exits before clicking', () => {
  let state = createInitialMemoryIslandDepartureState();
  assert.equal(state.isInsideCabin, false);
  assert.equal(state.phase, 'idle');

  // Cannot trigger departure while outside the elevator
  const outsideAttempt = requestMemoryIslandDeparture(state, false);
  assert.equal(outsideAttempt.started, false);
  assert.equal(outsideAttempt.nextState.phase, 'idle');

  // Enter elevator -> button becomes available
  state = updateMemoryIslandCabinPresence(state, true);
  assert.equal(state.isInsideCabin, true);
  assert.equal(state.phase, 'idle');

  // Exit elevator before clicking -> button hides and state resets cleanly
  state = updateMemoryIslandCabinPresence(state, false);
  assert.equal(state.isInsideCabin, false);
  assert.equal(state.phase, 'idle');
  assert.equal(state.redirectTriggered, false);
});

test('prevents multiple clicks from starting duplicate departure animations', () => {
  let state = updateMemoryIslandCabinPresence(
    createInitialMemoryIslandDepartureState(),
    true,
  );

  // First click starts door-closing departure sequence
  const firstClick = requestMemoryIslandDeparture(state, false);
  assert.equal(firstClick.started, true);
  assert.equal(firstClick.nextState.phase, 'closing_doors');
  state = firstClick.nextState;

  // Second and third rapid clicks are rejected
  const secondClick = requestMemoryIslandDeparture(state, false);
  assert.equal(secondClick.started, false);
  assert.equal(secondClick.nextState.phase, 'closing_doors');

  const thirdClick = requestMemoryIslandDeparture(state, true);
  assert.equal(thirdClick.started, false);

  // Once departure starts, passenger stays locked inside the cabin
  const exitAttempt = updateMemoryIslandCabinPresence(state, false);
  assert.equal(exitAttempt.isInsideCabin, true);
  assert.equal(exitAttempt.phase, 'closing_doors');
});

test('blocks starting Memory Island departure if elevator is already busy traveling', () => {
  const state = updateMemoryIslandCabinPresence(
    createInitialMemoryIslandDepartureState(),
    true,
  );
  const busyAttempt = requestMemoryIslandDeparture(state, true);
  assert.equal(busyAttempt.started, false);
  assert.equal(busyAttempt.nextState.phase, 'idle');
});

test('always computes an upward ascent plan from Floor 1, middle floor, and top floor', () => {
  const floorHeight = 7.5;
  for (const startFloorNum of [0, 1, 2]) {
    const startY = startFloorNum * floorHeight;
    const plan = computeMemoryIslandAscentPlan({
      startY,
      startFloorNum,
      totalFloors: 3,
      floorHeight,
      reducedMotion: false,
    });
    assert.ok(
      plan.targetY > plan.startY + floorHeight * 2,
      `Expected substantial upward rise from floor ${startFloorNum + 1}`,
    );
    assert.ok(plan.durationSec >= 2.0, 'Expected smooth visible ascent duration');
    assert.ok(plan.milestones.length >= 4, 'Expected sequential floor milestones');
  }
});

test('upward ascent progresses smoothly with changing indicators, motion cues, and completes only at the end', () => {
  const plan = computeMemoryIslandAscentPlan({
    startY: 0,
    startFloorNum: 0,
    totalFloors: 3,
    floorHeight: 7.5,
    reducedMotion: false,
  });

  const startFrame = evaluateMemoryIslandAscentFrame({
    elapsedSec: 0,
    plan,
    reducedMotion: false,
  });
  const midFrame = evaluateMemoryIslandAscentFrame({
    elapsedSec: plan.durationSec * 0.52,
    plan,
    reducedMotion: false,
  });
  const lateFrame = evaluateMemoryIslandAscentFrame({
    elapsedSec: plan.durationSec * 0.85,
    plan,
    reducedMotion: false,
  });
  const endFrame = evaluateMemoryIslandAscentFrame({
    elapsedSec: plan.durationSec,
    plan,
    reducedMotion: false,
  });

  // Never completes prematurely before animation finishes
  assert.equal(startFrame.completed, false);
  assert.equal(midFrame.completed, false);
  assert.equal(lateFrame.completed, false);
  assert.equal(endFrame.completed, true);

  // Cabin rises monotonically upward
  assert.equal(startFrame.cabinY, plan.startY);
  assert.ok(midFrame.cabinY > startFrame.cabinY);
  assert.ok(lateFrame.cabinY > midFrame.cabinY);
  assert.equal(endFrame.cabinY, plan.targetY);

  // Indicators progress across floors to Skyway / Memory Island
  assert.notEqual(startFrame.indicatorText, midFrame.indicatorText);
  assert.match(endFrame.indicatorText, /MEMORY ISLAND/i);

  // Subtle upward camera & light transition cues progress smoothly
  assert.ok(endFrame.cameraYOffset > startFrame.cameraYOffset);
  assert.ok(endFrame.cameraLookYOffset > startFrame.cameraLookYOffset);
  assert.ok(endFrame.stripEmissiveIntensity > startFrame.stripEmissiveIntensity);

  // Arrival veil stays invisible early and reaches full opacity at completion
  assert.equal(startFrame.fadeOverlayOpacity, 0);
  assert.equal(midFrame.fadeOverlayOpacity, 0);
  assert.ok(lateFrame.fadeOverlayOpacity > 0 && lateFrame.fadeOverlayOpacity < 1);
  assert.equal(endFrame.fadeOverlayOpacity, 1);
});

test('respects reducedMotion by shortening ascent duration and disabling oscillation cues', () => {
  const normalPlan = computeMemoryIslandAscentPlan({
    startY: 0,
    startFloorNum: 0,
    totalFloors: 3,
    floorHeight: 7.5,
    reducedMotion: false,
  });
  const reducedPlan = computeMemoryIslandAscentPlan({
    startY: 0,
    startFloorNum: 0,
    totalFloors: 3,
    floorHeight: 7.5,
    reducedMotion: true,
  });

  assert.ok(reducedPlan.durationSec < normalPlan.durationSec);

  const reducedMid = evaluateMemoryIslandAscentFrame({
    elapsedSec: reducedPlan.durationSec * 0.5,
    plan: reducedPlan,
    reducedMotion: true,
  });
  assert.equal(reducedMid.cabinLightYOffset, 0);
  assert.equal(reducedMid.cameraYOffset, 0);
  assert.equal(reducedMid.cameraZPullback, 0);
});

test('redirectToMemoryIsland navigates top window when embedded and falls back cleanly on cross-origin restriction', () => {
  let topAssigned = '';
  const fakeTop = {
    location: {
      assign(url: string) {
        topAssigned = url;
      },
    },
  };
  let selfAssigned = '';
  const fakeWin = {
    top: fakeTop,
    location: {
      assign(url: string) {
        selfAssigned = url;
      },
    },
  } as unknown as Window;

  const mode1 = redirectToMemoryIsland(MEMORY_ISLAND_PROJECT_URL, fakeWin);
  assert.equal(mode1, 'top');
  assert.equal(topAssigned, 'https://memora-memory-island.ai.studio/');
  assert.equal(selfAssigned, '');

  // Simulate cross-origin iframe restriction on window.top.location
  const restrictedWin = {
    top: {
      location: {
        assign() {
          throw new Error('SecurityError');
        },
      },
    },
    location: {
      assign(url: string) {
        selfAssigned = url;
      },
    },
  } as unknown as Window;

  const mode2 = redirectToMemoryIsland(MEMORY_ISLAND_PROJECT_URL, restrictedWin);
  assert.equal(mode2, 'self');
  assert.equal(selfAssigned, 'https://memora-memory-island.ai.studio/');
});

console.log(`All ${passed} Memory Island Elevator tests passed.`);

