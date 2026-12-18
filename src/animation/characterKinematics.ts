import { CharacterAction, VisemeType } from '../types/cooking';

export interface Vec2 {
  x: number;
  y: number;
}

export type HandPose =
  | 'open_talk'
  | 'one_finger'
  | 'two_fingers'
  | 'half_cue'
  | 'hold_spoon_show'
  | 'hold_half_spoon_show'
  | 'hold_cup_show'
  | 'hold_whisk'
  | 'hold_ladle'
  | 'hold_pitcher'
  | 'hold_bowl'
  | 'hold_tadka_pan'
  | 'point_knuckle'
  | 'taste_pinch'
  | 'rest_soft';

export interface RigState {
  pelvis: Vec2;
  torsoLean: number;
  torsoBob: number;
  headPos: Vec2;
  headTilt: number;
  hipSway: number;

  leftShoulder: Vec2;
  rightShoulder: Vec2;

  leftElbow: Vec2;
  leftHand: Vec2;
  leftWristAngle: number;
  leftHandPose: HandPose;

  rightElbow: Vec2;
  rightHand: Vec2;
  rightWristAngle: number;
  rightHandPose: HandPose;

  palluNodes: [Vec2, Vec2, Vec2, Vec2];
  palluVelocities: [Vec2, Vec2, Vec2, Vec2];

  earringSwing: number;
  earringVel: number;

  blinkAmount: number;
  gazeOffset: Vec2;
  browRaise: number;
  smileAmount: number;
  mouthOpen: number;
  mouthRound: number;
  viseme: VisemeType;

  propPhase: number;
}

export interface TargetPose {
  torsoLean: number;
  hipSway: number;
  torsoBob: number;
  headTilt: number;
  leftHand: Vec2;
  rightHand: Vec2;
  leftWristAngle: number;
  rightWristAngle: number;
  leftHandPose: HandPose;
  rightHandPose: HandPose;
  gazeTarget: Vec2;
  browRaise: number;
  smileAmount: number;
  propPhase: number;
}

const UPPER_ARM_LEN = 96;
const FOREARM_LEN = 88;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

export function solveTwoBoneIK(
  shoulder: Vec2,
  target: Vec2,
  l1 = UPPER_ARM_LEN,
  l2 = FOREARM_LEN,
  bendSign: 1 | -1 = 1
): { elbow: Vec2; hand: Vec2 } {
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const rawDist = Math.hypot(dx, dy) || 0.001;
  const minDist = Math.abs(l1 - l2) + 6;
  const maxDist = l1 + l2 - 3;
  const dist = clamp(rawDist, minDist, maxDist);

  const clampedHand =
    rawDist > maxDist || rawDist < minDist
      ? {
          x: shoulder.x + (dx / rawDist) * dist,
          y: shoulder.y + (dy / rawDist) * dist,
        }
      : target;

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const elbowAngle = baseAngle + bendSign * Math.acos(cosAngle);

  const elbow: Vec2 = {
    x: shoulder.x + Math.cos(elbowAngle) * l1,
    y: shoulder.y + Math.sin(elbowAngle) * l1,
  };

  return { elbow, hand: clampedHand };
}

/**
 * Generates expressive YouTube-vlog hand choreographies anchored around basePelvisX.
 * Vessel center sits at basePelvisX + 215, counter surface at y = 482.
 */
export function computeActionTargetPose(
  action: CharacterAction,
  t: number,
  speechAmp: number,
  isSpeaking: boolean,
  basePelvisX = 248
): TargetPose {
  const breath = Math.sin(t * 2.1);
  const gentleSway = Math.sin(t * 0.95);
  const talkGesture = isSpeaking ? Math.sin(t * 4.2) * (0.4 + speechAmp * 0.75) : Math.sin(t * 1.3) * 0.14;
  const cx = basePelvisX;
  const vx = basePelvisX + 114; // Kadhai / stove burner directly in front of host right hand!

  switch (action) {
    case 'intro_show_lists': {
      // Gesturing gracefully toward Left Ingredients & Right Alternatives cards like a YouTube host
      const altPhase = Math.sin(t * 1.4);
      return {
        torsoLean: altPhase * 0.025,
        hipSway: altPhase * 6,
        torsoBob: breath * 2.2,
        headTilt: -altPhase * 0.055,
        leftHand: { x: cx - 104, y: 312 + Math.sin(t * 2.8) * 9 },
        rightHand: { x: cx + 128, y: 306 + Math.cos(t * 2.8) * 9 },
        leftWristAngle: -2.45 + Math.sin(t * 2.4) * 0.14,
        rightWristAngle: -0.35 + Math.cos(t * 2.4) * 0.14,
        leftHandPose: 'open_talk',
        rightHandPose: 'open_talk',
        gazeTarget: { x: altPhase * 1.8, y: 0.1 },
        browRaise: 0.35 + speechAmp * 0.22,
        smileAmount: 0.9,
        propPhase: 0.5 + 0.5 * altPhase,
      };
    }

    case 'measure_half_spoon':
    case 'measure_one_spoon':
    case 'measure_two_spoons': {
      // Natural stirring & measuring posture directly over the kadhai right in front of her
      const stir = Math.sin(t * 2.5);
      const bob = Math.sin(t * 2.2) * 3;
      return {
        torsoLean: 0.05 + bob * 0.002,
        hipSway: gentleSway * 2.5,
        torsoBob: breath * 1.8,
        headTilt: 0.045,
        leftHand: { x: cx - 76, y: 364 + bob }, // gesturing softly toward left ingredients
        rightHand: { x: vx - 4 + stir * 10, y: 358 + Math.cos(t * 2.5) * 4 }, // ladle inside kadhai!
        leftWristAngle: -2.4,
        rightWristAngle: 0.1,
        leftHandPose: action === 'measure_two_spoons' ? 'two_fingers' : action === 'measure_one_spoon' ? 'one_finger' : 'half_cue',
        rightHandPose: 'hold_ladle',
        gazeTarget: { x: 2.2, y: 2.4 },
        browRaise: 0.25,
        smileAmount: 0.86,
        propPhase: 0.5 + 0.5 * stir,
      };
    }

    case 'measure_pinch': {
      // Delicate "चुटकी भर" pinch gesture held forward + expressive palm
      const sprinkle = Math.sin(t * 5.0) * 5;
      return {
        torsoLean: 0.03,
        hipSway: gentleSway * 3,
        torsoBob: breath * 1.8,
        headTilt: 0.04,
        leftHand: { x: cx - 72, y: 374 + breath * 2 },
        rightHand: { x: cx + 116, y: 294 + sprinkle },
        leftWristAngle: 0.25,
        rightWristAngle: -0.3 + Math.sin(t * 5) * 0.15,
        leftHandPose: 'rest_soft',
        rightHandPose: 'taste_pinch',
        gazeTarget: { x: 1.0, y: 0.3 },
        browRaise: 0.28,
        smileAmount: 0.86,
        propPhase: 0.5 + 0.5 * Math.sin(t * 5),
      };
    }

    case 'measure_cup': {
      // Holding up katori / cup cleanly at chest level!
      return {
        torsoLean: 0.025,
        hipSway: gentleSway * 3,
        torsoBob: breath * 2,
        headTilt: 0.02,
        leftHand: { x: cx - 86, y: 364 + talkGesture * 6 },
        rightHand: { x: cx + 114, y: 312 + Math.sin(t * 2.2) * 4 },
        leftWristAngle: 0.2,
        rightWristAngle: -0.1,
        leftHandPose: 'open_talk',
        rightHandPose: 'hold_cup_show',
        gazeTarget: { x: 0.8, y: 0.2 },
        browRaise: 0.26,
        smileAmount: 0.86,
        propPhase: 0.8,
      };
    }

    case 'froth_whisk': {
      const whiskCycle = t * 15.5;
      const orbitX = Math.cos(whiskCycle) * 12;
      const orbitY = Math.sin(whiskCycle) * 7;
      return {
        torsoLean: 0.075 + Math.sin(whiskCycle * 0.5) * 0.012,
        hipSway: -3 + Math.sin(t * 2.2) * 3,
        torsoBob: Math.sin(whiskCycle * 0.5) * 2.2 + breath * 1.8,
        headTilt: 0.055 + Math.sin(t * 1.8) * 0.022,
        leftHand: { x: vx - 42, y: 416 + breath * 1.5 },
        rightHand: { x: vx - 2 + orbitX, y: 332 + orbitY },
        leftWristAngle: -0.15,
        rightWristAngle: -0.35 + Math.sin(whiskCycle) * 0.2,
        leftHandPose: 'rest_soft',
        rightHandPose: 'hold_whisk',
        gazeTarget: { x: 3.1, y: 2.7 },
        browRaise: 0.2,
        smileAmount: 0.82,
        propPhase: whiskCycle,
      };
    }

    case 'pour_stream': {
      const pourSway = Math.sin(t * 1.45);
      const pourDip = 0.5 + 0.5 * Math.sin(t * 1.1);
      return {
        torsoLean: 0.065 + pourDip * 0.02,
        hipSway: 4 + gentleSway * 3,
        torsoBob: breath * 2,
        headTilt: 0.07 + pourSway * 0.022,
        leftHand: { x: vx - 56, y: 420 + breath * 1.5 },
        rightHand: { x: vx + 44 + pourSway * 5, y: 286 - pourDip * 8 },
        leftWristAngle: -0.1,
        rightWristAngle: -0.58 - pourDip * 0.22,
        leftHandPose: 'rest_soft',
        rightHandPose: 'hold_pitcher',
        gazeTarget: { x: 3.4, y: 3.0 },
        browRaise: 0.16,
        smileAmount: 0.78,
        propPhase: pourDip,
      };
    }

    case 'rinse_drain': {
      const swirl = t * 4.2;
      const tiltBeat = Math.max(0, Math.sin(t * 1.25));
      const rx = Math.cos(swirl) * 10;
      const ry = Math.sin(swirl) * 5;
      return {
        torsoLean: 0.095 + tiltBeat * 0.03,
        hipSway: Math.sin(t * 1.4) * 5,
        torsoBob: breath * 2 + Math.sin(swirl) * 2,
        headTilt: 0.08 + tiltBeat * 0.04,
        leftHand: { x: vx - 56 + rx, y: 410 + ry - tiltBeat * 9 },
        rightHand: { x: vx + 22 + rx, y: 416 + ry + tiltBeat * 11 },
        leftWristAngle: 0.22 + tiltBeat * 0.3,
        rightWristAngle: -0.25 + tiltBeat * 0.38,
        leftHandPose: 'hold_bowl',
        rightHandPose: 'hold_bowl',
        gazeTarget: { x: 3.0, y: 3.4 },
        browRaise: 0.08,
        smileAmount: 0.7,
        propPhase: tiltBeat,
      };
    }

    case 'stir_simmer': {
      const stirCycle = t * 2.8;
      const sx = Math.cos(stirCycle) * 14;
      const sy = Math.sin(stirCycle) * 6;
      return {
        torsoLean: 0.06 + Math.sin(stirCycle) * 0.012,
        hipSway: Math.sin(t * 0.85) * 3,
        torsoBob: breath * 1.8,
        headTilt: 0.045,
        leftHand: { x: cx - 72, y: 374 + breath * 1.5 }, // natural balance near hip/counter
        rightHand: { x: vx - 4 + sx, y: 356 + sy }, // ladle stirring inside kadhai!
        leftWristAngle: -2.35,
        rightWristAngle: 0.08,
        leftHandPose: 'rest_soft',
        rightHandPose: 'hold_ladle',
        gazeTarget: { x: 2.6, y: 2.6 },
        browRaise: 0.16,
        smileAmount: 0.82,
        propPhase: 0.5 + 0.5 * Math.sin(stirCycle),
      };
    }

    case 'saute_toss': {
      // Dynamic wrist-flick pan toss for Pasta / Hakka Noodles / Pancakes!
      const toss = Math.sin(t * 5.2);
      const flick = Math.pow(Math.max(0, Math.sin(t * 2.6)), 2);
      return {
        torsoLean: 0.06 + flick * 0.025,
        hipSway: gentleSway * 4,
        torsoBob: breath * 2 - flick * 3,
        headTilt: 0.045,
        leftHand: { x: cx - 78, y: 368 + talkGesture * 8 },
        rightHand: { x: vx - 4 + toss * 10, y: 354 - flick * 20 },
        leftWristAngle: 0.2,
        rightWristAngle: -0.24 - flick * 0.28,
        leftHandPose: isSpeaking ? 'open_talk' : 'rest_soft',
        rightHandPose: 'hold_ladle',
        gazeTarget: { x: 3.1, y: 2.4 },
        browRaise: 0.22,
        smileAmount: 0.86,
        propPhase: flick,
      };
    }

    case 'tadka_temper': {
      const pourPulse = Math.pow(Math.max(0, Math.sin(t * 0.9 - 0.5)), 2);
      const swirl = t * 7.4;
      return {
        torsoLean: 0.07 + pourPulse * 0.035,
        hipSway: gentleSway * 4,
        torsoBob: breath * 2,
        headTilt: 0.035 + pourPulse * 0.04,
        leftHand: { x: cx - 74, y: 366 + talkGesture * 8 },
        rightHand: {
          x: lerp(vx + 54 + Math.cos(swirl) * 7, vx + 8, pourPulse),
          y: lerp(378 + Math.sin(swirl) * 4, 326, pourPulse),
        },
        leftWristAngle: 0.2 + talkGesture * 0.14,
        rightWristAngle: lerp(-0.12 + Math.cos(swirl) * 0.08, -0.68, pourPulse),
        leftHandPose: isSpeaking ? 'open_talk' : 'rest_soft',
        rightHandPose: 'hold_tadka_pan',
        gazeTarget: { x: 3.5, y: 2.5 },
        browRaise: 0.26,
        smileAmount: 0.85,
        propPhase: pourPulse,
      };
    }

    case 'check_consistency': {
      const demoDip = Math.sin(t * 2.1) * 8;
      return {
        torsoLean: 0.055,
        hipSway: gentleSway * 3.5,
        torsoBob: breath * 1.8,
        headTilt: -0.02 + Math.sin(t * 1.2) * 0.03,
        leftHand: { x: cx + 96, y: 408 + breath * 1.5 },
        rightHand: { x: vx - 14, y: 336 + demoDip },
        leftWristAngle: -0.08,
        rightWristAngle: 0.22,
        leftHandPose: 'rest_soft',
        rightHandPose: 'point_knuckle',
        gazeTarget: isSpeaking ? { x: 1.5, y: 0.6 } : { x: 3.0, y: 2.2 },
        browRaise: 0.34,
        smileAmount: 0.78,
        propPhase: 0.5 + 0.5 * Math.sin(t * 2.1),
      };
    }

    case 'taste_finish': {
      const tasteCycle = 0.5 + 0.5 * Math.sin(t * 1.6);
      return {
        torsoLean: 0.02 + tasteCycle * 0.025,
        hipSway: gentleSway * 3.5,
        torsoBob: breath * 1.8,
        headTilt: -0.04 + tasteCycle * 0.06,
        leftHand: { x: cx - 72, y: 374 + breath * 1.5 },
        rightHand: {
          x: lerp(cx + 150, cx + 62, tasteCycle),
          y: lerp(358, 258, tasteCycle),
        },
        leftWristAngle: 0.08,
        rightWristAngle: lerp(-0.2, 0.35, tasteCycle),
        leftHandPose: 'rest_soft',
        rightHandPose: 'taste_pinch',
        gazeTarget: { x: 0.6, y: -0.2 },
        browRaise: 0.15 + tasteCycle * 0.22,
        smileAmount: 0.92,
        propPhase: tasteCycle,
      };
    }

    case 'alternative_callout': {
      const cardGesture = Math.sin(t * 3.0);
      return {
        torsoLean: -0.025,
        hipSway: 7 + Math.sin(t * 1.1) * 3,
        torsoBob: breath * 2.2,
        headTilt: -0.06 + Math.sin(t * 1.7) * 0.03,
        leftHand: { x: cx - 84 + cardGesture * 8, y: 344 + Math.cos(t * 2.6) * 8 },
        rightHand: { x: cx + 156 + cardGesture * 9, y: 274 + Math.sin(t * 2.5) * 9 },
        leftWristAngle: -2.2 + cardGesture * 0.12,
        rightWristAngle: -0.22 + cardGesture * 0.12,
        leftHandPose: 'open_talk',
        rightHandPose: 'open_talk',
        gazeTarget: { x: 3.2, y: -0.4 },
        browRaise: 0.52,
        smileAmount: 0.94,
        propPhase: 0.5 + 0.5 * cardGesture,
      };
    }

    case 'greet_explain':
    default: {
      const gestureArc = Math.sin(t * 2.5);
      const gestureLift = Math.cos(t * 1.8);
      return {
        torsoLean: 0.02 + Math.sin(t * 0.9) * 0.015,
        hipSway: gentleSway * 4.5,
        torsoBob: breath * 2.2,
        headTilt: Math.sin(t * 1.3) * 0.04,
        leftHand: {
          x: cx - 88 + talkGesture * 10,
          y: 368 + gestureLift * (isSpeaking ? 11 : 4),
        },
        rightHand: {
          x: cx + 128 + gestureArc * (isSpeaking ? 16 : 6),
          y: 318 - Math.abs(gestureLift) * (isSpeaking ? 20 : 6),
        },
        leftWristAngle: -2.35 + talkGesture * 0.14,
        rightWristAngle: -0.2 + gestureArc * 0.2,
        leftHandPose: isSpeaking ? 'open_talk' : 'rest_soft',
        rightHandPose: 'open_talk',
        gazeTarget: { x: 0.8, y: 0.1 },
        browRaise: isSpeaking ? 0.25 + speechAmp * 0.26 : 0.12,
        smileAmount: 0.86,
        propPhase: 0,
      };
    }
  }
}

export function createInitialRigState(basePelvisX = 248): RigState {
  return {
    pelvis: { x: basePelvisX, y: 440 },
    torsoLean: 0.02,
    torsoBob: 0,
    headPos: { x: basePelvisX + 6, y: 184 },
    headTilt: 0.02,
    hipSway: 0,
    leftShoulder: { x: basePelvisX - 49, y: 266 },
    rightShoulder: { x: basePelvisX + 49, y: 270 },
    leftElbow: { x: basePelvisX - 80, y: 344 },
    leftHand: { x: basePelvisX - 90, y: 366 },
    leftWristAngle: -2.3,
    leftHandPose: 'open_talk',
    rightElbow: { x: basePelvisX + 86, y: 348 },
    rightHand: { x: basePelvisX + 128, y: 318 },
    rightWristAngle: -0.2,
    rightHandPose: 'open_talk',
    palluNodes: [
      { x: basePelvisX - 50, y: 266 },
      { x: basePelvisX - 88, y: 336 },
      { x: basePelvisX - 108, y: 416 },
      { x: basePelvisX - 114, y: 494 },
    ],
    palluVelocities: [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ],
    earringSwing: 0,
    earringVel: 0,
    blinkAmount: 0,
    gazeOffset: { x: 0.8, y: 0.2 },
    browRaise: 0.16,
    smileAmount: 0.86,
    mouthOpen: 0,
    mouthRound: 0,
    viseme: 'rest',
    propPhase: 0,
  };
}

export function stepRigPhysics(
  prev: RigState,
  action: CharacterAction,
  t: number,
  dt: number,
  speechAmp: number,
  isSpeaking: boolean,
  basePelvisX = 248,
  activeViseme: VisemeType = 'rest',
  emphasizeMeasure = false
): RigState {
  const safeDt = clamp(dt, 0.004, 0.05);
  const blend = 1 - Math.exp(-safeDt * 8.5);
  const fastBlend = 1 - Math.exp(-safeDt * 22);

  const target = computeActionTargetPose(action, t, speechAmp, isSpeaking, basePelvisX);

  const torsoLean = lerp(prev.torsoLean, target.torsoLean, blend);
  const hipSway = lerp(prev.hipSway, target.hipSway, blend);
  const torsoBob = lerp(prev.torsoBob, target.torsoBob, blend);
  // Subtle emphasis tilt when speaking exact measurements (e.g. "3 bade chamach", "500 ml")
  const headTilt = lerp(
    prev.headTilt,
    target.headTilt + (emphasizeMeasure && isSpeaking ? -0.045 : 0),
    blend
  );

  const pelvis: Vec2 = {
    x: lerp(prev.pelvis.x, basePelvisX + hipSway, blend),
    y: 440 + torsoBob * 0.45,
  };

  const spineLen = 176;
  const shoulderMid: Vec2 = {
    x: pelvis.x + Math.sin(torsoLean) * spineLen,
    y: pelvis.y - Math.cos(torsoLean) * spineLen + torsoBob,
  };

  // Subtle counter-tilt of shoulders with hip sway for natural weight shift
  const shoulderCounterTilt = hipSway * -0.0035;
  const shoulderWidthHalf = 47;
  const leftShoulder: Vec2 = {
    x: shoulderMid.x - Math.cos(torsoLean + shoulderCounterTilt) * shoulderWidthHalf,
    y: shoulderMid.y - Math.sin(torsoLean + shoulderCounterTilt) * shoulderWidthHalf * 0.65 - 2,
  };
  const rightShoulder: Vec2 = {
    x: shoulderMid.x + Math.cos(torsoLean + shoulderCounterTilt) * shoulderWidthHalf,
    y: shoulderMid.y + Math.sin(torsoLean + shoulderCounterTilt) * shoulderWidthHalf * 0.65 + 2,
  };

  // Conversational head nod when speaking + extra gentle nod when emphasizing exact measurements
  const speechNod = isSpeaking
    ? Math.sin(t * 3.4) * clamp(speechAmp, 0, 1) * 0.042 +
      (emphasizeMeasure ? Math.sin(t * 5.2) * 0.055 + 0.035 : 0)
    : 0;
  const headPos: Vec2 = {
    x: shoulderMid.x + Math.sin(torsoLean + headTilt * 0.4) * 75,
    y: shoulderMid.y - Math.cos(torsoLean) * 75 + torsoBob * 0.35 + speechNod * 20,
  };

  const desiredLeftHand = lerpVec2(prev.leftHand, target.leftHand, blend);
  const desiredRightHand = lerpVec2(prev.rightHand, target.rightHand, blend);

  // Subtle wrist lag follow-through from hand motion velocity
  const leftVelY = (desiredLeftHand.y - prev.leftHand.y) / safeDt;
  const rightVelY = (desiredRightHand.y - prev.rightHand.y) / safeDt;
  const leftWristFollow = clamp(-leftVelY * 0.0012, -0.18, 0.18);
  const rightWristFollow = clamp(-rightVelY * 0.0012, -0.18, 0.18);

  const leftBend: 1 | -1 = desiredLeftHand.x < leftShoulder.x ? -1 : 1;
  const leftIK = solveTwoBoneIK(leftShoulder, desiredLeftHand, 98, 88, leftBend);
  const rightIK = solveTwoBoneIK(rightShoulder, desiredRightHand, 100, 92, 1);

  const shoulderVelX = (leftShoulder.x - prev.leftShoulder.x) / safeDt;
  const breeze = Math.sin(t * 1.9) * 14 + Math.cos(t * 3.1) * 6;
  const restOffsets: Vec2[] = [
    { x: -2, y: 2 },
    { x: -34, y: 66 },
    { x: -54, y: 146 },
    { x: -64, y: 226 },
  ];

  const palluNodes: [Vec2, Vec2, Vec2, Vec2] = [
    { x: leftShoulder.x + restOffsets[0].x, y: leftShoulder.y + restOffsets[0].y },
    { ...prev.palluNodes[1] },
    { ...prev.palluNodes[2] },
    { ...prev.palluNodes[3] },
  ];
  const palluVelocities: [Vec2, Vec2, Vec2, Vec2] = [
    { x: 0, y: 0 },
    { ...prev.palluVelocities[1] },
    { ...prev.palluVelocities[2] },
    { ...prev.palluVelocities[3] },
  ];

  for (let i = 1; i < 4; i++) {
    const anchorTargetX = leftShoulder.x + restOffsets[i].x - torsoLean * (30 * i) + breeze * (i * 0.32);
    const anchorTargetY = leftShoulder.y + restOffsets[i].y + Math.abs(torsoLean) * (8 * i);
    const stiffness = 34 - i * 4;
    const damping = 5.4;

    const ax = (anchorTargetX - palluNodes[i].x) * stiffness - palluVelocities[i].x * damping - shoulderVelX * 0.08 * i;
    const ay = (anchorTargetY - palluNodes[i].y) * stiffness - palluVelocities[i].y * damping;

    palluVelocities[i] = {
      x: palluVelocities[i].x + ax * safeDt,
      y: palluVelocities[i].y + ay * safeDt,
    };
    palluNodes[i] = {
      x: palluNodes[i].x + palluVelocities[i].x * safeDt,
      y: palluNodes[i].y + palluVelocities[i].y * safeDt,
    };
  }

  const headVel = (headTilt - prev.headTilt) / safeDt;
  const earringAcc = -headTilt * 18 - prev.earringSwing * 36 - prev.earringVel * 5.2 - headVel * 1.4;
  const earringVel = prev.earringVel + earringAcc * safeDt;
  const earringSwing = clamp(prev.earringSwing + earringVel * safeDt, -0.45, 0.45);

  // Organic, non-robotic eye blinking every ~3.2 to 4.9 seconds
  const blinkCycle = 16.3;
  const blinkTime = t % blinkCycle;
  const blinkMarks = [3.4, 7.7, 11.2, 15.6];
  let blinkAmount = 0;
  for (const mark of blinkMarks) {
    const delta = blinkTime - mark;
    if (delta >= 0 && delta < 0.14) {
      blinkAmount = Math.sin((delta / 0.14) * Math.PI);
      break;
    }
  }

  const viseme: VisemeType = isSpeaking ? activeViseme : 'rest';
  const visemeOpenMap: Record<VisemeType, number> = {
    rest: 0,
    closed_mbp: 0.06,
    slight: 0.32,
    open_ah: 0.88,
    wide_ee: 0.56,
    round_oo: 0.5,
  };
  const visemeRoundMap: Record<VisemeType, number> = {
    rest: 0,
    closed_mbp: 0,
    slight: 0.2,
    open_ah: 0.25,
    wide_ee: 0.05,
    round_oo: 0.96,
  };
  const targetMouthOpen = isSpeaking
    ? Math.max(visemeOpenMap[viseme], clamp(speechAmp * 0.48, 0, 0.48))
    : 0;
  const targetMouthRound = isSpeaking ? visemeRoundMap[viseme] : 0;
  const targetBrowRaise =
    target.browRaise + (emphasizeMeasure && isSpeaking ? 0.34 : 0);

  return {
    pelvis,
    torsoLean,
    torsoBob,
    headPos,
    headTilt,
    hipSway,
    leftShoulder,
    rightShoulder,
    leftElbow: leftIK.elbow,
    leftHand: leftIK.hand,
    leftWristAngle: lerp(prev.leftWristAngle, target.leftWristAngle + leftWristFollow, blend),
    leftHandPose: target.leftHandPose,
    rightElbow: rightIK.elbow,
    rightHand: rightIK.hand,
    rightWristAngle: lerp(prev.rightWristAngle, target.rightWristAngle + rightWristFollow, blend),
    rightHandPose: target.rightHandPose,
    palluNodes,
    palluVelocities,
    earringSwing,
    earringVel,
    blinkAmount,
    gazeOffset: lerpVec2(prev.gazeOffset, target.gazeTarget, blend),
    browRaise: lerp(prev.browRaise, targetBrowRaise, fastBlend),
    smileAmount: lerp(prev.smileAmount, target.smileAmount, blend),
    mouthOpen: lerp(prev.mouthOpen, targetMouthOpen, fastBlend),
    mouthRound: lerp(prev.mouthRound, targetMouthRound, fastBlend),
    viseme,
    propPhase: target.propPhase,
  };
}
