import { getTranslations } from '../lang';

export const DR3FP_PREVIEW_RECEIVER_ORIGIN = 'http://127.0.0.1:27373';
export const DR3FP_PREVIEW_RECEIVER_TIMEOUT_MS = 30_000;
export const DR3FP_PREVIEW_RECEIVER_POLL_MS = 250;

export type Dr3FpPreviewStage = 'idle' | 'exporting' | 'launching' | 'receiver' | 'uploading' | 'complete' | 'failed';

export type Dr3FpPreviewFailureKind = 'export' | 'launch' | 'receiver' | 'upload';

export interface Dr3FpPreviewStatus {
  stage: Dr3FpPreviewStage;
  failureKind?: Dr3FpPreviewFailureKind;
  readonly title: string;
  readonly message: string;
  detail?: string;
}

export interface Dr3FpPreviewLogEntry {
  id: string;
  time: string;
  message: string;
  detail?: string;
}

export class Dr3FpPreviewError extends Error {
  kind: Dr3FpPreviewFailureKind;
  detail?: string;

  constructor(kind: Dr3FpPreviewFailureKind, message: string, detail?: string) {
    super(message);
    this.name = 'Dr3FpPreviewError';
    this.kind = kind;
    this.detail = detail;
  }
}

const createStageStatus = (stage: Exclude<Dr3FpPreviewStage, 'failed'>): Dr3FpPreviewStatus => ({
  stage,
  get title() {
    return getTranslations().dr3FpStatus[stage].title;
  },
  get message() {
    return getTranslations().dr3FpStatus[stage].message;
  },
});

export const DR3FP_PREVIEW_STATUS: Record<Exclude<Dr3FpPreviewStage, 'failed'>, Dr3FpPreviewStatus> = {
  idle: createStageStatus('idle'),
  exporting: createStageStatus('exporting'),
  launching: createStageStatus('launching'),
  receiver: createStageStatus('receiver'),
  uploading: createStageStatus('uploading'),
  complete: createStageStatus('complete'),
};

export const createDr3FpPreviewFailureStatus = (
  kind: Dr3FpPreviewFailureKind,
  message: string,
  detail?: string,
): Dr3FpPreviewStatus => ({
  stage: 'failed',
  failureKind: kind,
  get title() {
    return getTranslations().dr3FpStatus.failures[kind];
  },
  message,
  detail,
});
