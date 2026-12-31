import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { motion } from 'motion/react';
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eraser,
  Maximize2,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { formatTranslation, useTranslations } from '../lang';
import CommitInput from './CommitInput';
import {
  dialogFooterClassName,
  dialogHeaderClassName,
  dialogSurfaceClassName,
  getDialogMotionProps,
  getOverlayClassName,
  getOverlayMotionProps,
} from './editorDesign';
import {
  CAMERA_ROTATION_EASINGS,
  applyCameraRotationEasing,
  formatCameraRotationAngle,
  formatCameraRotationNumber,
  getCameraRotationEventAngleAt,
  isNativeOnlyCameraRotationEvent,
  parseCameraRotationAngle,
  resolveCameraRotationEventAngles,
  roundCameraRotationLocation,
  type CameraRotationEasing,
  type CameraRotationEvent,
} from '../editor/cameraRotationEvents';

export interface CameraRotationToolRequest {
  events: CameraRotationEvent[];
  stepsPerMeasure: number;
}

export interface CameraRotationToolResult {
  generatedNoteCount: number;
  intervalCount: number;
  message: string;
}

interface CameraRotationEventDraft extends CameraRotationEvent {
  id: string;
}

interface EditorCameraRotationToolModalProps {
  isOpen: boolean;
  onClose: () => void;
  chartDurationTimepos: number;
  isBackdropBlurDisabled: boolean;
  isAnimationDisabled: boolean;
  getNativeAngleAtTimepos: (timepos: number) => number;
  onApply: (request: CameraRotationToolRequest) => CameraRotationToolResult;
}

type DragMode = 'move' | 'start' | 'end';

interface DragState {
  mode: DragMode;
  pointerId: number;
  anchorId: string;
  originClientY: number;
  originRanges: Map<string, { start: number; end: number }>;
  hasMoved: boolean;
}

// Snap sizes in measures; 0 disables snapping.
const SNAP_OPTIONS = [
  { value: 0, label: '' },
  { value: 1, label: '1/1' },
  { value: 1 / 2, label: '1/2' },
  { value: 1 / 3, label: '1/3' },
  { value: 1 / 4, label: '1/4' },
  { value: 1 / 6, label: '1/6' },
  { value: 1 / 8, label: '1/8' },
  { value: 1 / 12, label: '1/12' },
  { value: 1 / 16, label: '1/16' },
  { value: 1 / 24, label: '1/24' },
  { value: 1 / 32, label: '1/32' },
];
const DEFAULT_SNAP = 1 / 4;
const STEP_OPTIONS = [4, 8, 16, 32, 64];
const DEFAULT_STEPS_PER_MEASURE = 16;
const DEFAULT_PIXELS_PER_MEASURE = 96;
const MIN_PIXELS_PER_MEASURE = 16;
const MAX_PIXELS_PER_MEASURE = 960;
const MIN_EVENT_LENGTH = 0.001;
const LOCATION_EPSILON = 0.0005;
const TIMELINE_PADDING = 24;
const HEADER_HEIGHT = 28;
const EVENT_LANE_WIDTH = 168;
const DRAG_THRESHOLD_PX = 3;
const HISTORY_LIMIT = 100;
const MAX_GRID_LINES = 6000;
const MAX_NATIVE_SAMPLES = 2000;

let eventIdCounter = 0;
const createEventId = () => `camera-rotation-event-${Date.now().toString(36)}-${(eventIdCounter++).toString(36)}`;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const sortEvents = <T extends CameraRotationEvent>(events: T[]) => [...events].sort((a, b) => a.start - b.start);

const toPlainEvent = ({ start, end, startAngle, endAngle, easing }: CameraRotationEvent): CameraRotationEvent => ({
  start, end, startAngle, endAngle, easing,
});

const getOverlappingEventIds = (events: CameraRotationEventDraft[]) => {
  const overlappingIds = new Set<string>();
  let furthestEvent: CameraRotationEventDraft | null = null;
  sortEvents(events).forEach((event) => {
    if (furthestEvent && event.start < furthestEvent.end - LOCATION_EPSILON) {
      overlappingIds.add(event.id);
      overlappingIds.add(furthestEvent.id);
    }

    if (!furthestEvent || event.end > furthestEvent.end) {
      furthestEvent = event;
    }
  });
  return overlappingIds;
};

const getNiceAngleStep = (range: number) => {
  const steps = [5, 10, 15, 30, 45, 90, 180, 360, 720];
  return steps.find(step => range / step <= 8) ?? 1440;
};

function EasingPreview({ easing }: { easing: CameraRotationEasing }) {
  const path = Array.from({ length: 33 }, (_, index) => {
    const progress = index / 32;
    const x = 4 + progress * 40;
    const y = 44 - applyCameraRotationEasing(easing, progress) * 40;
    return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');

  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0 rounded border border-neutral-800 bg-neutral-900/70">
      <path d={path} fill="none" stroke="rgb(129,140,248)" strokeWidth="2" />
    </svg>
  );
}

export default function EditorCameraRotationToolModal({
  isOpen,
  onClose,
  chartDurationTimepos,
  isBackdropBlurDisabled,
  isAnimationDisabled,
  getNativeAngleAtTimepos,
  onApply,
}: EditorCameraRotationToolModalProps) {
  const allText = useTranslations();
  const text = allText.cameraRotationTool;
  const duration = Math.max(0.001, chartDurationTimepos);
  const [events, setEvents] = useState<CameraRotationEventDraft[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  // Time position under the user's pointer; drives event creation and pasting.
  const [cursorTimepos, setCursorTimepos] = useState(0);
  const [isCursorVisible, setIsCursorVisible] = useState(false);
  // Start of an event being placed with P, until P is pressed again.
  const [pendingStart, setPendingStart] = useState<number | null>(null);
  const [clipboard, setClipboard] = useState<CameraRotationEvent[]>([]);
  const [past, setPast] = useState<CameraRotationEventDraft[][]>([]);
  const [future, setFuture] = useState<CameraRotationEventDraft[][]>([]);
  const [snapSize, setSnapSize] = useState(DEFAULT_SNAP);
  const [stepsPerMeasure, setStepsPerMeasure] = useState(DEFAULT_STEPS_PER_MEASURE);
  const [pixelsPerMeasure, setPixelsPerMeasure] = useState(DEFAULT_PIXELS_PER_MEASURE);
  const [statusMessage, setStatusMessage] = useState('');
  // Bumped to reset inspector inputs after a rejected value.
  const [inputRevision, setInputRevision] = useState(0);
  const eventsRef = useRef(events);
  const dragRef = useRef<DragState | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const pendingZoomAnchorRef = useRef<{ timepos: number; offsetY: number } | null>(null);
  // Scroll position kept across closing and reopening the tool.
  const savedViewRef = useRef<{ timepos: number; offsetY: number } | null>(null);
  const lastPointerRef = useRef<{ clientY: number; isSnapDisabled: boolean } | null>(null);
  eventsRef.current = events;

  const contentHeight = duration * pixelsPerMeasure + TIMELINE_PADDING * 2;
  const getY = (timepos: number) => TIMELINE_PADDING + (duration - timepos) * pixelsPerMeasure;
  const getScrollTopForTimepos = (timepos: number, offsetY: number) => (
    HEADER_HEIGHT + TIMELINE_PADDING + (duration - timepos) * pixelsPerMeasure - offsetY
  );

  useEffect(() => {
    if (!isOpen) {
      setStatusMessage('');
      setPendingStart(null);
      setIsCursorVisible(false);
      lastPointerRef.current = null;
      return;
    }

    dialogRef.current?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const currentEvents = eventsRef.current;
      const savedView = savedViewRef.current;
      if (currentEvents.length === 0) {
        viewport.scrollTop = viewport.scrollHeight;
      } else if (savedView) {
        viewport.scrollTop = getScrollTopForTimepos(savedView.timepos, savedView.offsetY);
      } else {
        // Center the earliest event.
        const firstStart = Math.min(...currentEvents.map(event => event.start));
        viewport.scrollTop = getScrollTopForTimepos(firstStart, viewport.clientHeight / 2);
      }
    });
    return () => cancelAnimationFrame(frame);
    // Only runs when the tool opens.
  }, [isOpen]);

  // Keeps the anchored timepos at the same screen position after zooming.
  useLayoutEffect(() => {
    const anchor = pendingZoomAnchorRef.current;
    const viewport = viewportRef.current;
    if (!anchor || !viewport) return;
    pendingZoomAnchorRef.current = null;
    viewport.scrollTop = getScrollTopForTimepos(anchor.timepos, anchor.offsetY);
  }, [duration, pixelsPerMeasure]);

  const zoomTo = (nextPixelsPerMeasure: number, anchorClientY?: number) => {
    const viewport = viewportRef.current;
    const clampedPixels = clamp(Math.round(nextPixelsPerMeasure), MIN_PIXELS_PER_MEASURE, MAX_PIXELS_PER_MEASURE);
    if (viewport) {
      const rect = viewport.getBoundingClientRect();
      const offsetY = anchorClientY === undefined ? rect.height / 2 : anchorClientY - rect.top;
      const timepos = duration - (viewport.scrollTop + offsetY - HEADER_HEIGHT - TIMELINE_PADDING) / pixelsPerMeasure;
      pendingZoomAnchorRef.current = { timepos: clamp(timepos, 0, duration), offsetY };
    }
    setPixelsPerMeasure(clampedPixels);
  };

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!isOpen || !viewport) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      zoomTo(pixelsPerMeasure * (event.deltaY < 0 ? 1.2 : 1 / 1.2), event.clientY);
    };
    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  });

  const sortedEvents = useMemo(() => sortEvents(events), [events]);
  const overlappingIds = useMemo(() => getOverlappingEventIds(events), [events]);
  const selectedEvents = useMemo(
    () => sortedEvents.filter(event => selectedIds.has(event.id)),
    [selectedIds, sortedEvents],
  );
  const singleSelectedEvent = selectedEvents.length === 1 ? selectedEvents[0] : null;

  const nativeSamples = useMemo(() => {
    if (!isOpen) return [];
    const step = Math.max(1 / 16, duration / MAX_NATIVE_SAMPLES);
    const samples: Array<{ timepos: number; angle: number }> = [];
    for (let timepos = 0; timepos < duration; timepos += step) {
      samples.push({ timepos, angle: getNativeAngleAtTimepos(timepos) });
    }
    samples.push({ timepos: duration, angle: getNativeAngleAtTimepos(Math.max(0, duration - LOCATION_EPSILON)) });
    return samples;
  }, [duration, getNativeAngleAtTimepos, isOpen]);

  // Continuous runs of events form one trajectory path.
  const trajectoryRuns = useMemo(() => {
    if (!isOpen) return [];
    const runs: Array<Array<{ timepos: number; angle: number }>> = [];
    let previousEvent: CameraRotationEventDraft | null = null;
    sortedEvents.forEach((event) => {
      const length = event.end - event.start;
      const isCurved = event.easing !== 'linear' || isNativeOnlyCameraRotationEvent(event);
      const sampleCount = isCurved ? clamp(Math.ceil(length * 24), 8, 256) : 1;
      const points = Array.from({ length: sampleCount + 1 }, (_, index) => {
        const timepos = index === sampleCount ? event.end : event.start + (length * index) / sampleCount;
        const angle = index === sampleCount && !isNativeOnlyCameraRotationEvent(event)
          ? resolveCameraRotationEventAngles(event, getNativeAngleAtTimepos).endAngle
          : getCameraRotationEventAngleAt(event, timepos, getNativeAngleAtTimepos);
        return { timepos, angle };
      });
      const continuesPrevious = previousEvent && Math.abs(previousEvent.end - event.start) <= LOCATION_EPSILON;
      if (continuesPrevious && runs.length > 0) {
        runs[runs.length - 1].push(...points);
      } else {
        runs.push(points);
      }
      previousEvent = event;
    });
    return runs;
  }, [getNativeAngleAtTimepos, isOpen, sortedEvents]);

  const usesDr3FpOnlyAngles = useMemo(() => events.some((event) => {
    const { startAngle, endAngle } = resolveCameraRotationEventAngles(event, getNativeAngleAtTimepos);
    return Math.abs(startAngle) > 180 || Math.abs(endAngle) > 180 || Math.abs(endAngle - startAngle) > 180;
  }), [events, getNativeAngleAtTimepos]);

  const angleAxis = useMemo(() => {
    const angles = [
      0,
      ...nativeSamples.map(sample => sample.angle),
      ...trajectoryRuns.flatMap(run => run.map(point => point.angle)),
    ];
    const rawMin = Math.min(-30, ...angles);
    const rawMax = Math.max(30, ...angles);
    const tickStep = getNiceAngleStep(rawMax - rawMin);
    const min = Math.floor(rawMin / tickStep) * tickStep;
    const max = Math.ceil(rawMax / tickStep) * tickStep;
    const ticks: number[] = [];
    for (let tick = min; tick <= max + 0.0001; tick += tickStep) {
      ticks.push(tick);
    }
    return { min, max, ticks };
  }, [nativeSamples, trajectoryRuns]);

  const getGraphX = (angle: number) => 4 + ((angle - angleAxis.min) / Math.max(1, angleAxis.max - angleAxis.min)) * 92;
  const buildPath = (points: Array<{ timepos: number; angle: number }>) => points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${getGraphX(point.angle)} ${getY(point.timepos)}`)
    .join(' ');

  const gridLines = useMemo(() => {
    const measureLines = Array.from({ length: Math.floor(duration) + 1 }, (_, index) => index);
    const subdivisionLines: number[] = [];
    if (snapSize > 0 && snapSize < 1 && snapSize * pixelsPerMeasure >= 8 && duration / snapSize <= MAX_GRID_LINES) {
      const count = Math.floor(duration / snapSize + LOCATION_EPSILON);
      for (let index = 1; index <= count; index += 1) {
        const timepos = index * snapSize;
        if (Math.abs(timepos - Math.round(timepos)) > LOCATION_EPSILON) {
          subdivisionLines.push(timepos);
        }
      }
    }
    return { measureLines, subdivisionLines };
  }, [duration, pixelsPerMeasure, snapSize]);
  const measureLabelInterval = [1, 2, 4, 8, 16, 32].find(interval => interval * pixelsPerMeasure >= 20) ?? 64;

  if (!isOpen) {
    return null;
  }

  const snapLocation = (timepos: number, isSnapDisabled = false) => {
    const snapped = snapSize > 0 && !isSnapDisabled ? Math.round(timepos / snapSize) * snapSize : timepos;
    return roundCameraRotationLocation(clamp(snapped, 0, duration));
  };

  const getTimeposFromClientY = (clientY: number) => {
    const rect = contentRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return clamp(duration - (clientY - rect.top - TIMELINE_PADDING) / pixelsPerMeasure, 0, duration);
  };

  const commitEvents = (nextEvents: CameraRotationEventDraft[]) => {
    setPast(currentPast => [...currentPast.slice(-(HISTORY_LIMIT - 1)), eventsRef.current]);
    setFuture([]);
    setEvents(nextEvents);
  };

  const undo = () => {
    const previous = past[past.length - 1];
    if (!previous) return;
    setPast(past.slice(0, -1));
    setFuture(currentFuture => [eventsRef.current, ...currentFuture]);
    setEvents(previous);
    setSelectedIds(currentIds => new Set([...currentIds].filter(id => previous.some(event => event.id === id))));
  };

  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast(currentPast => [...currentPast, eventsRef.current]);
    setEvents(next);
    setSelectedIds(currentIds => new Set([...currentIds].filter(id => next.some(event => event.id === id))));
  };

  const updateEvent = (id: string, updates: Partial<CameraRotationEvent>) => {
    setStatusMessage('');
    commitEvents(events.map(event => (event.id === id ? { ...event, ...updates } : event)));
  };

  // The angle an event starting here should inherit: the end angle of the event right before it.
  const getInheritedStartAngle = (timepos: number) => {
    const previousEvent = sortedEvents
      .filter(event => event.end <= timepos + LOCATION_EPSILON)
      .reduce<CameraRotationEventDraft | null>((latest, event) => (
        !latest || event.end >= latest.end ? event : latest
      ), null);
    return previousEvent ? previousEvent.endAngle : 'native';
  };

  // Free range around an anchor, bounded by neighboring events, so a new event never overlaps.
  const getPendingRange = (anchor: number, timepos: number) => {
    const gapStart = sortedEvents
      .filter(event => event.end <= anchor + LOCATION_EPSILON)
      .reduce((latestEnd, event) => Math.max(latestEnd, event.end), 0);
    const gapEnd = sortedEvents
      .filter(event => event.start >= anchor - LOCATION_EPSILON)
      .reduce((earliestStart, event) => Math.min(earliestStart, event.start), duration);
    return {
      start: roundCameraRotationLocation(clamp(Math.min(anchor, timepos), gapStart, gapEnd)),
      end: roundCameraRotationLocation(clamp(Math.max(anchor, timepos), gapStart, gapEnd)),
    };
  };

  // R starts an event at the cursor; R again ends it at the cursor.
  const togglePendingEvent = () => {
    if (pendingStart === null) {
      const isInsideEvent = sortedEvents.some(event => (
        cursorTimepos > event.start + LOCATION_EPSILON && cursorTimepos < event.end - LOCATION_EPSILON
      ));
      if (isInsideEvent) {
        setStatusMessage(text.cursorInsideEvent);
        return;
      }

      setPendingStart(cursorTimepos);
      setSelectedIds(new Set());
      setStatusMessage(text.placingEvent);
      return;
    }

    const { start, end } = getPendingRange(pendingStart, cursorTimepos);
    setPendingStart(null);
    if (end - start < MIN_EVENT_LENGTH) {
      setStatusMessage(text.noRoomForEvent);
      return;
    }

    const newEvent: CameraRotationEventDraft = {
      id: createEventId(),
      start,
      end,
      startAngle: getInheritedStartAngle(start),
      endAngle: 'native',
      easing: 'linear',
    };
    setStatusMessage('');
    commitEvents([...events, newEvent]);
    setSelectedIds(new Set([newEvent.id]));
  };

  const copySelection = () => {
    if (selectedEvents.length === 0) return;
    const origin = selectedEvents[0].start;
    setClipboard(selectedEvents.map(event => ({
      ...toPlainEvent(event),
      start: event.start - origin,
      end: event.end - origin,
    })));
    setStatusMessage(formatTranslation(text.copied, { count: selectedEvents.length }));
  };

  const pasteAt = (timepos: number, sourceEvents = clipboard) => {
    if (sourceEvents.length === 0) {
      setStatusMessage(text.clipboardEmpty);
      return;
    }

    const origin = roundCameraRotationLocation(clamp(timepos, 0, duration));
    const pastedEvents = sourceEvents
      .map(event => ({
        ...event,
        id: createEventId(),
        start: roundCameraRotationLocation(origin + event.start),
        end: roundCameraRotationLocation(Math.min(duration, origin + event.end)),
      }))
      .filter(event => event.end - event.start >= MIN_EVENT_LENGTH);
    if (pastedEvents.length === 0) {
      setStatusMessage(text.noRoomForEvent);
      return;
    }

    commitEvents([...events, ...pastedEvents]);
    setSelectedIds(new Set(pastedEvents.map(event => event.id)));
    setStatusMessage(formatTranslation(text.pasted, { count: pastedEvents.length }));
  };

  const duplicateSelection = () => {
    if (selectedEvents.length === 0) return;
    const origin = selectedEvents[0].start;
    const selectionEnd = Math.max(...selectedEvents.map(event => event.end));
    pasteAt(selectionEnd, selectedEvents.map(event => ({
      ...toPlainEvent(event),
      start: event.start - origin,
      end: event.end - origin,
    })));
  };

  const deleteSelection = () => {
    if (selectedEvents.length === 0) return;
    setStatusMessage('');
    commitEvents(events.filter(event => !selectedIds.has(event.id)));
    setSelectedIds(new Set());
  };

  const clearEvents = () => {
    if (events.length === 0) return;
    setStatusMessage('');
    commitEvents([]);
    setSelectedIds(new Set());
  };

  const applyEvents = () => {
    if (events.length === 0) {
      setStatusMessage(text.needOneEvent);
      return;
    }

    if (overlappingIds.size > 0) {
      setStatusMessage(text.overlappingEvents);
      return;
    }

    if (events.some(event => event.start < 0 || event.end > duration + LOCATION_EPSILON || event.end - event.start < MIN_EVENT_LENGTH)) {
      setStatusMessage(text.invalidLocation);
      return;
    }

    const result = onApply({ events: sortedEvents.map(toPlainEvent), stepsPerMeasure });
    setStatusMessage(result.message);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // Keep the editor's global hotkeys from firing underneath the modal.
    event.stopPropagation();
    const target = event.target as HTMLElement;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
      return;
    }

    const key = event.key.toLowerCase();
    const hasModifier = event.ctrlKey || event.metaKey;
    const handlers: Array<[boolean, () => void]> = [
      [key === 'escape', () => {
        if (pendingStart !== null) {
          setPendingStart(null);
          setStatusMessage('');
        } else if (selectedIds.size > 0) {
          setSelectedIds(new Set());
        } else {
          onClose();
        }
      }],
      [!hasModifier && !event.altKey && key === 'r' && !event.repeat, togglePendingEvent],
      [hasModifier && key === 'c', copySelection],
      [hasModifier && key === 'v', () => pasteAt(cursorTimepos)],
      [hasModifier && key === 'd', duplicateSelection],
      [hasModifier && key === 'a', () => setSelectedIds(new Set(events.map(item => item.id)))],
      [hasModifier && key === 'z' && !event.shiftKey, undo],
      [hasModifier && (key === 'y' || (key === 'z' && event.shiftKey)), redo],
      [!hasModifier && (key === 'delete' || key === 'backspace'), deleteSelection],
    ];
    const handler = handlers.find(([matches]) => matches);
    if (handler) {
      event.preventDefault();
      handler[1]();
    }
  };

  const updateCursorFromPointer = (clientY: number, isSnapDisabled: boolean) => {
    lastPointerRef.current = { clientY, isSnapDisabled };
    setCursorTimepos(snapLocation(getTimeposFromClientY(clientY), isSnapDisabled));
    setIsCursorVisible(true);
  };

  const handleViewportScroll = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    savedViewRef.current = {
      timepos: clamp(duration - (viewport.scrollTop - HEADER_HEIGHT - TIMELINE_PADDING) / pixelsPerMeasure, 0, duration),
      offsetY: 0,
    };

    // The content moves under a still pointer, so the cursor time changes too.
    const lastPointer = lastPointerRef.current;
    if (lastPointer && isCursorVisible) {
      setCursorTimepos(snapLocation(getTimeposFromClientY(lastPointer.clientY), lastPointer.isSnapDisabled));
    }
  };

  const handleTimelinePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    updateCursorFromPointer(event.clientY, event.altKey);
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey) {
      setSelectedIds(new Set());
    }
  };

  const handleEventPointerDown = (event: React.PointerEvent<HTMLDivElement>, rotationEvent: CameraRotationEventDraft, mode: DragMode) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      setSelectedIds((currentIds) => {
        const nextIds = new Set(currentIds);
        if (nextIds.has(rotationEvent.id)) {
          nextIds.delete(rotationEvent.id);
        } else {
          nextIds.add(rotationEvent.id);
        }
        return nextIds;
      });
      return;
    }

    const isAlreadySelected = selectedIds.has(rotationEvent.id);
    const draggedIds = mode === 'move' && isAlreadySelected ? selectedIds : new Set([rotationEvent.id]);
    if (!isAlreadySelected) {
      setSelectedIds(new Set([rotationEvent.id]));
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      mode,
      pointerId: event.pointerId,
      anchorId: rotationEvent.id,
      originClientY: event.clientY,
      originRanges: new Map(events
        .filter(item => draggedIds.has(item.id))
        .map(item => [item.id, { start: item.start, end: item.end }])),
      hasMoved: false,
    };
  };

  const handleEventPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const deltaY = event.clientY - drag.originClientY;
    if (!drag.hasMoved && Math.abs(deltaY) < DRAG_THRESHOLD_PX) return;
    if (!drag.hasMoved) {
      drag.hasMoved = true;
      setPast(currentPast => [...currentPast.slice(-(HISTORY_LIMIT - 1)), eventsRef.current]);
      setFuture([]);
      setStatusMessage('');
    }

    const anchor = drag.originRanges.get(drag.anchorId);
    if (!anchor) return;
    const deltaMeasures = -deltaY / pixelsPerMeasure;
    let nextRanges = drag.originRanges;

    if (drag.mode === 'move') {
      const ranges = [...drag.originRanges.values()];
      const minStart = Math.min(...ranges.map(range => range.start));
      const maxEnd = Math.max(...ranges.map(range => range.end));
      const snappedAnchorStart = snapLocation(anchor.start + deltaMeasures, event.altKey);
      const shift = clamp(snappedAnchorStart - anchor.start, -minStart, duration - maxEnd);
      nextRanges = new Map([...drag.originRanges].map(([id, range]) => [id, {
        start: roundCameraRotationLocation(range.start + shift),
        end: roundCameraRotationLocation(range.end + shift),
      }]));
    } else if (drag.mode === 'start') {
      const start = clamp(snapLocation(anchor.start + deltaMeasures, event.altKey), 0, anchor.end - MIN_EVENT_LENGTH);
      nextRanges = new Map([[drag.anchorId, { start: roundCameraRotationLocation(start), end: anchor.end }]]);
    } else {
      const end = clamp(snapLocation(anchor.end + deltaMeasures, event.altKey), anchor.start + MIN_EVENT_LENGTH, duration);
      nextRanges = new Map([[drag.anchorId, { start: anchor.start, end: roundCameraRotationLocation(end) }]]);
    }

    setEvents(currentEvents => currentEvents.map(item => {
      const range = nextRanges.get(item.id);
      return range ? { ...item, ...range } : item;
    }));
  };

  const handleEventPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    // A plain click inside a multi-selection narrows it to that event.
    if (!drag.hasMoved && drag.originRanges.size > 1) {
      setSelectedIds(new Set([drag.anchorId]));
    }
  };

  const commitLocation = (rotationEvent: CameraRotationEventDraft, field: 'start' | 'end', value: string) => {
    const parsedValue = Number(value);
    const nextStart = field === 'start' ? parsedValue : rotationEvent.start;
    const nextEnd = field === 'end' ? parsedValue : rotationEvent.end;
    if (
      value.trim() === ''
      || !Number.isFinite(parsedValue)
      || nextStart < 0
      || nextEnd > duration + LOCATION_EPSILON
      || nextEnd - nextStart < MIN_EVENT_LENGTH
    ) {
      setStatusMessage(text.invalidLocation);
      setInputRevision(revision => revision + 1);
      return;
    }

    updateEvent(rotationEvent.id, { [field]: roundCameraRotationLocation(parsedValue) });
  };

  const commitAngle = (rotationEvent: CameraRotationEventDraft, field: 'startAngle' | 'endAngle', value: string) => {
    const parsedAngle = parseCameraRotationAngle(value);
    if (parsedAngle === null) {
      setStatusMessage(text.invalidAngle);
      setInputRevision(revision => revision + 1);
      return;
    }

    updateEvent(rotationEvent.id, { [field]: parsedAngle });
  };

  const setSelectionEasing = (easing: CameraRotationEasing) => {
    setStatusMessage('');
    commitEvents(events.map(event => (selectedIds.has(event.id) ? { ...event, easing } : event)));
  };

  const toolbarButtonClassName = 'inline-flex h-8 items-center gap-1.5 rounded border border-neutral-700 bg-neutral-800 px-2.5 text-xs font-semibold text-neutral-300 transition-colors hover:bg-neutral-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-neutral-800 disabled:hover:text-neutral-300';
  const iconButtonClassName = 'inline-flex h-8 w-8 items-center justify-center rounded border border-neutral-700 bg-neutral-800 text-neutral-300 transition-colors hover:bg-neutral-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40';
  const inputClassName = 'w-full min-w-0 rounded border border-neutral-700 bg-neutral-800 px-2 py-1.5 font-mono text-sm text-neutral-100 outline-none focus:border-indigo-500';
  const fieldLabelClassName = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-neutral-500';
  const cursorY = getY(cursorTimepos);
  const pendingRange = pendingStart === null ? null : getPendingRange(pendingStart, cursorTimepos);

  const renderAngleField = (rotationEvent: CameraRotationEventDraft, field: 'startAngle' | 'endAngle') => {
    const angle = rotationEvent[field];
    const nativeAngle = field === 'startAngle'
      ? getNativeAngleAtTimepos(rotationEvent.start)
      : resolveCameraRotationEventAngles({ ...rotationEvent, endAngle: 'native' }, getNativeAngleAtTimepos).endAngle;
    return (
      <label className="block">
        <span className={fieldLabelClassName}>{field === 'startAngle' ? text.startAngle : text.endAngle}</span>
        <div className="flex items-center gap-1.5">
          <CommitInput
            key={`${field}-${inputRevision}`}
            value={formatCameraRotationAngle(angle)}
            onCommit={value => commitAngle(rotationEvent, field, value)}
            placeholder={text.nativePlaceholder}
            inputMode="decimal"
            className={inputClassName}
          />
          <button
            type="button"
            onClick={() => updateEvent(rotationEvent.id, { [field]: 'native' })}
            className={`h-8 shrink-0 rounded border px-2 text-[11px] font-semibold transition-colors ${
              angle === 'native'
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                : 'border-neutral-700 bg-neutral-800 text-neutral-400 hover:bg-neutral-700 hover:text-white'
            }`}
            title={text.native}
          >
            N
          </button>
        </div>
        <span className="mt-1 block text-[11px] text-neutral-500">
          {text.native}: {formatCameraRotationNumber(nativeAngle, 2)}°
        </span>
      </label>
    );
  };

  return (
    <motion.div
      className={`${getOverlayClassName(isBackdropBlurDisabled, isAnimationDisabled, 'z-[65]')} text-neutral-100`}
      {...getOverlayMotionProps(isAnimationDisabled)}
      onMouseDown={onClose}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="camera-rotation-tool-title"
        tabIndex={-1}
        className={`relative h-[92vh] w-full max-w-6xl outline-none ${dialogSurfaceClassName}`}
        {...getDialogMotionProps(isAnimationDisabled)}
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className={`${dialogHeaderClassName} flex items-start justify-between gap-4`}>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">{text.title}</div>
            <h2 id="camera-rotation-tool-title" className="mt-1 text-xl font-semibold text-white">
              {text.heading}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-neutral-400">{text.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
            aria-label={text.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          <section className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2.5">
              <button type="button" onClick={copySelection} disabled={selectedEvents.length === 0} className={toolbarButtonClassName}>
                <Copy className="h-4 w-4" />
                {text.copyEvents}
              </button>
              <button type="button" onClick={() => pasteAt(cursorTimepos)} disabled={clipboard.length === 0} className={toolbarButtonClassName}>
                <ClipboardPaste className="h-4 w-4" />
                {text.pasteEvents}
              </button>
              <button type="button" onClick={duplicateSelection} disabled={selectedEvents.length === 0} className={toolbarButtonClassName}>
                <CopyPlus className="h-4 w-4" />
                {text.duplicateEvents}
              </button>
              <button type="button" onClick={deleteSelection} disabled={selectedEvents.length === 0} className={toolbarButtonClassName}>
                <Trash2 className="h-4 w-4" />
                {text.deleteEvents}
              </button>
              <div className="mx-1 h-6 w-px bg-white/10" />
              <button type="button" onClick={undo} disabled={past.length === 0} className={iconButtonClassName} aria-label={text.undo} title={text.undo}>
                <Undo2 className="h-4 w-4" />
              </button>
              <button type="button" onClick={redo} disabled={future.length === 0} className={iconButtonClassName} aria-label={text.redo} title={text.redo}>
                <Redo2 className="h-4 w-4" />
              </button>
              <div className="ml-auto flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  {text.snap}
                  <select
                    value={snapSize}
                    onChange={(event) => setSnapSize(Number(event.target.value))}
                    className="h-8 rounded border border-neutral-700 bg-neutral-800 px-1.5 text-xs font-semibold normal-case text-neutral-200 outline-none focus:border-indigo-500"
                  >
                    {SNAP_OPTIONS.map(option => (
                      <option key={option.value} value={option.value}>{option.value === 0 ? text.snapOff : option.label}</option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => zoomTo(pixelsPerMeasure / 1.5)} className={iconButtonClassName} aria-label={text.zoomOut} title={text.zoomOut}>
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => zoomTo(pixelsPerMeasure * 1.5)} className={iconButtonClassName} aria-label={text.zoomIn} title={text.zoomIn}>
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => zoomTo(DEFAULT_PIXELS_PER_MEASURE)} className={iconButtonClassName} aria-label={text.resetView} title={text.resetView}>
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              ref={viewportRef}
              className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-neutral-950/60"
              onScroll={handleViewportScroll}
            >
              <div
                className="sticky top-0 z-20 flex border-b border-white/10 bg-neutral-950/95 text-[10px] font-mono text-neutral-500"
                style={{ height: HEADER_HEIGHT }}
              >
                <div className="flex shrink-0 items-center px-2 font-sans font-semibold uppercase tracking-wider" style={{ width: EVENT_LANE_WIDTH }}>
                  {formatTranslation(text.eventCount, { count: events.length })}
                </div>
                <div className="relative min-w-0 flex-1">
                  {angleAxis.ticks.map(tick => (
                    <div key={tick} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${getGraphX(tick)}%` }}>
                      {formatCameraRotationNumber(tick, 1)}°
                    </div>
                  ))}
                </div>
              </div>

              <div
                ref={contentRef}
                className="relative flex"
                style={{ height: contentHeight }}
                onPointerDown={handleTimelinePointerDown}
                onPointerMove={(event) => updateCursorFromPointer(event.clientY, event.altKey)}
                onPointerLeave={() => setIsCursorVisible(false)}
              >
                <svg
                  viewBox={`0 0 100 ${contentHeight}`}
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  {gridLines.subdivisionLines.map(timepos => (
                    <line key={`sub-${timepos}`} x1="0" x2="100" y1={getY(timepos)} y2={getY(timepos)} stroke="rgba(82,82,82,0.25)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  ))}
                  {gridLines.measureLines.map(measure => (
                    <line key={`measure-${measure}`} x1="0" x2="100" y1={getY(measure)} y2={getY(measure)} stroke="rgba(115,115,115,0.45)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                  ))}
                </svg>

                <div className="relative shrink-0 border-r border-white/10" style={{ width: EVENT_LANE_WIDTH }}>
                  {pendingRange && (
                    <div
                      className="pointer-events-none absolute left-2 right-2 z-10 rounded-md border-2 border-dashed border-amber-300 bg-amber-400/15"
                      style={{ top: getY(pendingRange.end), height: Math.max(2, (pendingRange.end - pendingRange.start) * pixelsPerMeasure) }}
                    />
                  )}
                  {sortedEvents.map((rotationEvent) => {
                    const top = getY(rotationEvent.end);
                    const height = Math.max(6, (rotationEvent.end - rotationEvent.start) * pixelsPerMeasure);
                    const isSelected = selectedIds.has(rotationEvent.id);
                    const isOverlapping = overlappingIds.has(rotationEvent.id);
                    const isNativeOnly = isNativeOnlyCameraRotationEvent(rotationEvent);
                    const colorClassName = isOverlapping
                      ? 'border-red-400 bg-red-500/25'
                      : isSelected
                        ? 'border-indigo-300 bg-indigo-500/45 shadow-lg shadow-indigo-500/20'
                        : isNativeOnly
                          ? 'border-emerald-600/60 bg-emerald-500/10 hover:bg-emerald-500/20'
                          : 'border-indigo-500/60 bg-indigo-500/20 hover:bg-indigo-500/30';
                    const dragProps = {
                      onPointerMove: handleEventPointerMove,
                      onPointerUp: handleEventPointerUp,
                      onPointerCancel: handleEventPointerUp,
                    };
                    return (
                      <div
                        key={rotationEvent.id}
                        className={`absolute left-2 right-2 cursor-grab touch-none select-none overflow-hidden rounded-md border text-[11px] text-neutral-100 transition-colors active:cursor-grabbing ${colorClassName}`}
                        style={{ top, height }}
                        onPointerDown={(event) => handleEventPointerDown(event, rotationEvent, 'move')}
                        {...dragProps}
                      >
                        {height >= 30 && (
                          <>
                            <div className="pointer-events-none absolute left-1.5 right-1.5 top-1 flex justify-between font-mono">
                              <span>{formatCameraRotationAngle(rotationEvent.endAngle)}</span>
                              <span className="text-neutral-400">{formatCameraRotationNumber(rotationEvent.end, 3)}</span>
                            </div>
                            <div className="pointer-events-none absolute bottom-1 left-1.5 right-1.5 flex justify-between font-mono">
                              <span>{formatCameraRotationAngle(rotationEvent.startAngle)}</span>
                              <span className="text-neutral-400">{formatCameraRotationNumber(rotationEvent.start, 3)}</span>
                            </div>
                          </>
                        )}
                        {height >= 52 && (
                          <div className="pointer-events-none absolute inset-x-1.5 top-1/2 -translate-y-1/2 truncate text-center text-[10px] uppercase tracking-wider text-neutral-300">
                            {text.easingOptions[rotationEvent.easing]}
                          </div>
                        )}
                        <div
                          className="absolute inset-x-0 top-0 h-1.5 cursor-ns-resize hover:bg-white/30"
                          onPointerDown={(event) => handleEventPointerDown(event, rotationEvent, 'end')}
                          {...dragProps}
                        />
                        <div
                          className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize hover:bg-white/30"
                          onPointerDown={(event) => handleEventPointerDown(event, rotationEvent, 'start')}
                          {...dragProps}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="relative min-w-0 flex-1">
                  <svg
                    viewBox={`0 0 100 ${contentHeight}`}
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    {angleAxis.ticks.map(tick => (
                      <line
                        key={`tick-${tick}`}
                        x1={getGraphX(tick)}
                        x2={getGraphX(tick)}
                        y1="0"
                        y2={contentHeight}
                        stroke={tick === 0 ? 'rgba(163,163,163,0.4)' : 'rgba(82,82,82,0.3)'}
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                    {sortedEvents.map(rotationEvent => (
                      <rect
                        key={`band-${rotationEvent.id}`}
                        x="0"
                        width="100"
                        y={getY(rotationEvent.end)}
                        height={(rotationEvent.end - rotationEvent.start) * pixelsPerMeasure}
                        fill={selectedIds.has(rotationEvent.id) ? 'rgba(99,102,241,0.10)' : 'rgba(99,102,241,0.04)'}
                      />
                    ))}
                    {nativeSamples.length > 1 && (
                      <path
                        d={buildPath(nativeSamples)}
                        fill="none"
                        stroke="rgba(52,211,153,0.55)"
                        strokeWidth="1.25"
                        strokeDasharray="4 4"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {trajectoryRuns.map((run, index) => (
                      <path
                        key={`run-${index}`}
                        d={buildPath(run)}
                        fill="none"
                        stroke="rgb(165,180,252)"
                        strokeWidth="2"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                  {sortedEvents.flatMap((rotationEvent) => {
                    const { startAngle, endAngle } = resolveCameraRotationEventAngles(rotationEvent, getNativeAngleAtTimepos);
                    return [
                      { key: `${rotationEvent.id}-start`, timepos: rotationEvent.start, angle: startAngle, isNative: rotationEvent.startAngle === 'native' },
                      { key: `${rotationEvent.id}-end`, timepos: rotationEvent.end, angle: endAngle, isNative: rotationEvent.endAngle === 'native' },
                    ];
                  }).map(point => (
                    <div
                      key={point.key}
                      className={`pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                        point.isNative ? 'border-emerald-700 bg-emerald-300' : 'border-indigo-700 bg-indigo-200'
                      }`}
                      style={{ left: `${getGraphX(point.angle)}%`, top: getY(point.timepos) }}
                    />
                  ))}
                </div>

                {(isCursorVisible || pendingStart !== null) && (
                  <>
                    <div
                      className="pointer-events-none absolute inset-x-0 z-10 border-t border-amber-400/80"
                      style={{ top: cursorY }}
                    />
                    <div
                      className="pointer-events-none absolute left-0 z-20 -translate-y-full rounded-tr bg-amber-400 px-1.5 font-mono text-[10px] font-semibold text-neutral-950"
                      style={{ top: cursorY }}
                    >
                      {formatCameraRotationNumber(cursorTimepos, 3)}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 px-4 py-2 text-[11px] text-neutral-500">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-indigo-300" />
                {text.trajectory}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-4 border-t border-dashed border-emerald-400" />
                {text.nativeTilt}
              </span>
              <span className="min-w-0 flex-1 truncate" title={text.shortcuts}>{text.hint}</span>
            </div>
          </section>

          <aside className="flex w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-white/10 p-4">
            <div>
              <div className="mb-2 text-sm font-semibold text-neutral-100">{text.inspector}</div>
              {singleSelectedEvent ? (
                <div key={singleSelectedEvent.id} className="grid gap-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(['start', 'end'] as const).map(field => (
                      <label key={field} className="block">
                        <span className={fieldLabelClassName}>{field === 'start' ? text.start : text.end}</span>
                        <CommitInput
                          key={`${field}-${inputRevision}`}
                          value={formatCameraRotationNumber(singleSelectedEvent[field], 3)}
                          onCommit={value => commitLocation(singleSelectedEvent, field, value)}
                          inputMode="decimal"
                          className={inputClassName}
                        />
                      </label>
                    ))}
                  </div>
                  {renderAngleField(singleSelectedEvent, 'startAngle')}
                  {renderAngleField(singleSelectedEvent, 'endAngle')}
                  <label className="block">
                    <span className={fieldLabelClassName}>{text.easing}</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={singleSelectedEvent.easing}
                        onChange={(event) => setSelectionEasing(event.target.value as CameraRotationEasing)}
                        className={inputClassName}
                      >
                        {CAMERA_ROTATION_EASINGS.map(easing => (
                          <option key={easing} value={easing}>{text.easingOptions[easing]}</option>
                        ))}
                      </select>
                      <EasingPreview easing={singleSelectedEvent.easing} />
                    </div>
                  </label>
                </div>
              ) : selectedEvents.length > 1 ? (
                <div className="grid gap-3">
                  <div className="text-xs text-neutral-400">{formatTranslation(text.multipleSelected, { count: selectedEvents.length })}</div>
                  <label className="block">
                    <span className={fieldLabelClassName}>{text.easing}</span>
                    <select
                      value={selectedEvents.every(event => event.easing === selectedEvents[0].easing) ? selectedEvents[0].easing : ''}
                      onChange={(event) => setSelectionEasing(event.target.value as CameraRotationEasing)}
                      className={inputClassName}
                    >
                      <option value="" disabled>—</option>
                      {CAMERA_ROTATION_EASINGS.map(easing => (
                        <option key={easing} value={easing}>{text.easingOptions[easing]}</option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : (
                <div className="text-xs leading-relaxed text-neutral-500">{text.noSelection}</div>
              )}
            </div>

            {usesDr3FpOnlyAngles && (
              <div className="rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
                {text.dr3FpOnlyAngleWarning}
              </div>
            )}

            <div className="mt-auto grid gap-3 border-t border-white/10 pt-4">
              <label className="block">
                <span className={fieldLabelClassName}>{text.stepsPerMeasure}</span>
                <select
                  value={stepsPerMeasure}
                  onChange={(event) => setStepsPerMeasure(Number(event.target.value))}
                  className={inputClassName}
                >
                  {STEP_OPTIONS.map(steps => (
                    <option key={steps} value={steps}>{steps}</option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] leading-relaxed text-neutral-500">{text.stepsPerMeasureDescription}</span>
              </label>
              <div className="text-[11px] leading-relaxed text-neutral-500">{text.shortcuts}</div>
              <div className="text-[11px] text-neutral-500">
                {formatTranslation(text.cursor, { location: formatCameraRotationNumber(cursorTimepos, 3) })}
                {' · '}
                {formatTranslation(text.duration, { duration: formatCameraRotationNumber(duration, 3) })}
              </div>
              <button type="button" onClick={clearEvents} disabled={events.length === 0} className={`${toolbarButtonClassName} justify-center`}>
                <Eraser className="h-4 w-4" />
                {text.clearEvents}
              </button>
            </div>
          </aside>
        </div>

        <div className={`${dialogFooterClassName} flex flex-wrap items-center justify-between gap-3`}>
          <div className="min-h-5 text-xs text-neutral-400">{statusMessage}</div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-semibold text-neutral-300 transition-colors hover:bg-neutral-700 hover:text-white"
            >
              {allText.common.cancel}
            </button>
            <button
              type="button"
              onClick={applyEvents}
              className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {text.apply}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
