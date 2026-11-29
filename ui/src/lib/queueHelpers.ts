import type {
  AssessmentDetail,
  FileInfo,
  GenerateScriptResponse,
} from "./types";

export type QueueItemStatus =
  | "pending"
  | "grading"
  | "waiting"
  | "done"
  | "error"
  | "cancelled";

export interface VideoQueueItem {
  id: string;
  file: FileInfo;
  studentNames: string;
  status: QueueItemStatus;
  attempts: number;
  error?: string;
  detail?: AssessmentDetail;
  excelPath?: string | null;
  scriptResult?: GenerateScriptResponse | null;
}

export const MAX_AUTO_RETRIES = 3;

export const INTER_VIDEO_DELAY_OPTIONS = [
  { value: "0", label: "Không nghỉ (0s)" },
  { value: "5", label: "5 giây (Mặc định)" },
  { value: "10", label: "10 giây" },
  { value: "15", label: "15 giây" },
  { value: "20", label: "20 giây" },
];

export function isRateLimitError(errMsg: string): boolean {
  const lower = errMsg.toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("rate") ||
    lower.includes("quota") ||
    lower.includes("resource_exhausted") ||
    lower.includes("too many requests")
  );
}

export function isCancelledError(errMsg: string): boolean {
  const lower = errMsg.toLowerCase();
  return (
    lower.includes("đã hủy") ||
    lower.includes("cancelled") ||
    lower.includes("canceled")
  );
}

export function isRetryableGradeError(errMsg: string): boolean {
  if (isCancelledError(errMsg)) return false;
  const lower = errMsg.toLowerCase();
  if (
    lower.includes("chưa chọn file") ||
    lower.includes("chưa nhập yêu cầu") ||
    lower.includes("api key") ||
    lower.includes("chưa có gemini") ||
    lower.includes("không tìm thấy rubric")
  ) {
    return false;
  }
  return true;
}

/**
 * Exponential backoff (seconds) for auto-retry attempts 1..3.
 * Rate-limit errors wait longer (8s -> 16s -> 32s) than normal transient errors (3s -> 6s -> 12s).
 */
export function computeRetryBackoffSeconds(
  retryAttempt: number,
  rateLimited: boolean
): number {
  const base = rateLimited ? 8 : 3;
  const exp = Math.max(0, retryAttempt - 1);
  return base * Math.pow(2, exp);
}

export function sleepWithAbort(
  seconds: number,
  signal: AbortSignal,
  onTick?: (remainingSecs: number) => void
): Promise<boolean> {
  if (seconds <= 0) return Promise.resolve(!signal.aborted);
  if (signal.aborted) return Promise.resolve(false);

  return new Promise((resolve) => {
    let remaining = Math.ceil(seconds);
    onTick?.(remaining);

    const intervalId = window.setInterval(() => {
      if (signal.aborted) {
        window.clearInterval(intervalId);
        signal.removeEventListener("abort", onAbort);
        resolve(false);
        return;
      }
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(intervalId);
        signal.removeEventListener("abort", onAbort);
        resolve(true);
      } else {
        onTick?.(remaining);
      }
    }, 1000);

    function onAbort() {
      window.clearInterval(intervalId);
      signal.removeEventListener("abort", onAbort);
      resolve(false);
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}
