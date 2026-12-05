import type { SpeedChange } from '../types/editorTypes';
import { SNAP_EPSILON } from './editorViewConstants';
import type { PreviewCameraMovementInterval, PreviewCameraMovementSegment, SpeedDistancePoint } from './editorLocalTypes';

export const buildSpeedDistanceIndex = (speedChanges: SpeedChange[]) => {
  const sortedSpeedChanges = [...speedChanges].sort((a, b) => a.timepos - b.timepos);
  const points: SpeedDistancePoint[] = [{
    timepos: 0,
    distance: 0,
    speed: 1,
  }];
  let distance = 0;
  let activeSpeed = 1;
  let previousTimepos = 0;

  sortedSpeedChanges.forEach((change) => {
    const changeTimepos = Math.max(0, change.timepos);
    const clampedChangeTimepos = Math.max(previousTimepos, changeTimepos);
    distance += activeSpeed * (clampedChangeTimepos - previousTimepos);
    activeSpeed = change.speedChange;
    previousTimepos = clampedChangeTimepos;
    points.push({
      timepos: clampedChangeTimepos,
      distance,
      speed: activeSpeed,
    });
  });

  return points;
};

export const getSpeedDistanceAtTimepos = (timepos: number, speedDistanceIndex: SpeedDistancePoint[]) => {
  const targetTimepos = Math.max(0, timepos);
  let low = 0;
  let high = speedDistanceIndex.length - 1;
  let activePoint = speedDistanceIndex[0] ?? { timepos: 0, distance: 0, speed: 1 };

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const point = speedDistanceIndex[mid];
    if (point.timepos <= targetTimepos) {
      activePoint = point;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return activePoint.distance + activePoint.speed * (targetTimepos - activePoint.timepos);
};

export const buildPreviewCameraMovementIntervals = (
  segments: PreviewCameraMovementSegment[],
): PreviewCameraMovementInterval[] => {
  const events: Array<{ time: number; slopeDelta: number; interceptDelta: number }> = [];

  segments.forEach((segment) => {
    const segmentStartTime = Math.min(segment.startTime, segment.endTime);
    const segmentEndTime = Math.max(segment.startTime, segment.endTime);
    const duration = segmentEndTime - segmentStartTime;

    if (duration <= SNAP_EPSILON) {
      events.push({ time: segmentEndTime, slopeDelta: 0, interceptDelta: segment.deltaXPosition });
      return;
    }

    const slope = segment.deltaXPosition / duration;
    const intercept = -slope * segmentStartTime;

    events.push(
      { time: segmentStartTime, slopeDelta: slope, interceptDelta: intercept },
      { time: segmentEndTime, slopeDelta: -slope, interceptDelta: segment.deltaXPosition - intercept },
    );
  });

  events.sort((a, b) => a.time - b.time);

  const intervals: PreviewCameraMovementInterval[] = [];
  let activeSlope = 0;
  let activeIntercept = 0;
  let eventIndex = 0;

  while (eventIndex < events.length) {
    const time = events[eventIndex].time;

    while (
      eventIndex < events.length
      && Math.abs(events[eventIndex].time - time) <= SNAP_EPSILON
    ) {
      activeSlope += events[eventIndex].slopeDelta;
      activeIntercept += events[eventIndex].interceptDelta;
      eventIndex += 1;
    }

    const nextTime = events[eventIndex]?.time;
    if (nextTime !== undefined && nextTime - time > SNAP_EPSILON) {
      intervals.push({
        startTime: time,
        endTime: nextTime,
        offsetAtStart: activeSlope * time + activeIntercept,
        slope: activeSlope,
      });
    } else if (nextTime === undefined && Math.abs(activeSlope * time + activeIntercept) > SNAP_EPSILON) {
      intervals.push({
        startTime: time,
        endTime: Number.POSITIVE_INFINITY,
        offsetAtStart: activeSlope * time + activeIntercept,
        slope: activeSlope,
      });
    }
  }

  return intervals;
};

export const getPreviewCameraXPositionOffset = (
  intervals: PreviewCameraMovementInterval[],
  currentTime: number,
) => {
  let low = 0;
  let high = intervals.length;

  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (intervals[mid].startTime <= currentTime) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  const interval = intervals[low - 1];
  return interval && currentTime < interval.endTime - SNAP_EPSILON
    ? interval.offsetAtStart + interval.slope * (currentTime - interval.startTime)
    : 0;
};
