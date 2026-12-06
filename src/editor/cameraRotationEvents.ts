// Camera rotation events: authored start/end angles with easing, sampled into linear segments for hold generation.

export type CameraRotationAngle = number | 'native';

export const CAMERA_ROTATION_EASINGS = [
  'linear',
  'sineIn', 'sineOut', 'sineInOut',
  'quadIn', 'quadOut', 'quadInOut',
  'cubicIn', 'cubicOut', 'cubicInOut',
  'expoIn', 'expoOut', 'expoInOut',
] as const;

export type CameraRotationEasing = typeof CAMERA_ROTATION_EASINGS[number];

export interface CameraRotationEvent {
  start: number;
  end: number;
  startAngle: CameraRotationAngle;
  endAngle: CameraRotationAngle;
  easing: CameraRotationEasing;
}

// A linear piece of the target trajectory with resolved numeric angles.
export interface CameraRotationSegment {
  start: number;
  end: number;
  startAngle: number;
  endAngle: number;
}

export const CAMERA_ROTATION_LOCATION_PRECISION = 3;
const NATIVE_END_SAMPLE_OFFSET = 10 ** -CAMERA_ROTATION_LOCATION_PRECISION / 2;

export const roundCameraRotationLocation = (value: number) => {
  const roundedValue = Number(value.toFixed(CAMERA_ROTATION_LOCATION_PRECISION));
  return Object.is(roundedValue, -0) ? 0 : roundedValue;
};

const easeInOut = (easeIn: (t: number) => number) => (t: number) => (
  t < 0.5 ? easeIn(t * 2) / 2 : 1 - easeIn((1 - t) * 2) / 2
);
const sineIn = (t: number) => 1 - Math.cos((t * Math.PI) / 2);
const quadIn = (t: number) => t * t;
const cubicIn = (t: number) => t * t * t;
const expoIn = (t: number) => (t <= 0 ? 0 : 2 ** (10 * t - 10));

const EASING_FUNCTIONS: Record<CameraRotationEasing, (t: number) => number> = {
  linear: t => t,
  sineIn,
  sineOut: t => 1 - sineIn(1 - t),
  sineInOut: easeInOut(sineIn),
  quadIn,
  quadOut: t => 1 - quadIn(1 - t),
  quadInOut: easeInOut(quadIn),
  cubicIn,
  cubicOut: t => 1 - cubicIn(1 - t),
  cubicInOut: easeInOut(cubicIn),
  expoIn,
  expoOut: t => 1 - expoIn(1 - t),
  expoInOut: easeInOut(expoIn),
};

export const applyCameraRotationEasing = (easing: CameraRotationEasing, progress: number) => {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  if (clampedProgress <= 0) return 0;
  if (clampedProgress >= 1) return 1;
  return (EASING_FUNCTIONS[easing] ?? EASING_FUNCTIONS.linear)(clampedProgress);
};

export const parseCameraRotationAngle = (value: string): CameraRotationAngle | null => {
  const normalizedValue = value.trim().toLowerCase();
  if (normalizedValue === '' || normalizedValue === 'n' || normalizedValue === 'native') {
    return 'native';
  }

  const parsedValue = Number(normalizedValue);
  return Number.isFinite(parsedValue) ? parsedValue : null;
};

export const isNativeOnlyCameraRotationEvent = (event: CameraRotationEvent) => (
  event.startAngle === 'native' && event.endAngle === 'native'
);

// Resolves the numeric endpoints of an event; native ends follow the existing camera tilt.
export const resolveCameraRotationEventAngles = (
  event: CameraRotationEvent,
  getNativeAngle: (timepos: number) => number,
) => ({
  startAngle: event.startAngle === 'native' ? getNativeAngle(event.start) : event.startAngle,
  endAngle: event.endAngle === 'native'
    ? getNativeAngle(Math.max(event.start, event.end - NATIVE_END_SAMPLE_OFFSET))
    : event.endAngle,
});

export const getCameraRotationEventAngleAt = (
  event: CameraRotationEvent,
  timepos: number,
  getNativeAngle: (timepos: number) => number,
) => {
  if (isNativeOnlyCameraRotationEvent(event)) {
    return getNativeAngle(timepos);
  }

  const { startAngle, endAngle } = resolveCameraRotationEventAngles(event, getNativeAngle);
  const span = Math.max(0.000001, event.end - event.start);
  const easedProgress = applyCameraRotationEasing(event.easing, (timepos - event.start) / span);
  return startAngle + (endAngle - startAngle) * easedProgress;
};

// Splits each eased event into linear pieces; fully native events leave the chart untouched.
export const sampleCameraRotationEvents = (
  events: CameraRotationEvent[],
  stepsPerMeasure: number,
  getNativeAngle: (timepos: number) => number,
): CameraRotationSegment[] => {
  const segments: CameraRotationSegment[] = [];
  const sortedEvents = [...events].sort((a, b) => a.start - b.start);

  sortedEvents.forEach((event) => {
    if (isNativeOnlyCameraRotationEvent(event) || event.end - event.start <= 0) {
      return;
    }

    const stepCount = event.easing === 'linear'
      ? 1
      : Math.max(2, Math.ceil((event.end - event.start) * Math.max(1, stepsPerMeasure)));
    let previousLocation = event.start;
    let previousAngle = getCameraRotationEventAngleAt(event, event.start, getNativeAngle);

    for (let stepIndex = 1; stepIndex <= stepCount; stepIndex += 1) {
      const location = stepIndex === stepCount
        ? event.end
        : roundCameraRotationLocation(event.start + ((event.end - event.start) * stepIndex) / stepCount);
      if (location - previousLocation <= 0) {
        continue;
      }

      const angle = stepIndex === stepCount
        ? resolveCameraRotationEventAngles(event, getNativeAngle).endAngle
        : getCameraRotationEventAngleAt(event, location, getNativeAngle);
      segments.push({ start: previousLocation, end: location, startAngle: previousAngle, endAngle: angle });
      previousLocation = location;
      previousAngle = angle;
    }
  });

  return segments;
};

export const formatCameraRotationNumber = (value: number, precision = 4) => {
  const roundedValue = Number(value.toFixed(precision));
  return Object.is(roundedValue, -0) ? '0' : roundedValue.toString();
};

export const formatCameraRotationAngle = (angle: CameraRotationAngle) => (
  angle === 'native' ? 'n' : formatCameraRotationNumber(angle)
);
