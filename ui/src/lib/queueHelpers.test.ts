import { describe, expect, it } from "vitest";
import {
  computeRetryBackoffSeconds,
  isRateLimitError,
  isRetryableGradeError,
  sleepWithAbort,
} from "./queueHelpers";

describe("queueHelpers", () => {
  it("detects rate limit errors and non-retryable errors accurately", () => {
    expect(isRateLimitError("HTTP 429 Too Many Requests")).toBe(true);
    expect(isRateLimitError("RESOURCE_EXHAUSTED quota exceeded")).toBe(true);
    expect(isRateLimitError("Network timeout")).toBe(false);

    expect(isRetryableGradeError("HTTP 429 Too Many Requests")).toBe(true);
    expect(isRetryableGradeError("Lỗi kết nối mạng")).toBe(true);
    expect(isRetryableGradeError("Đã hủy bởi người dùng")).toBe(false);
    expect(isRetryableGradeError("Chưa có Gemini API Key")).toBe(false);
    expect(isRetryableGradeError("Không tìm thấy rubric")).toBe(false);
  });

  it("computes exponential backoff for normal vs rate-limit errors", () => {
    expect(computeRetryBackoffSeconds(1, false)).toBe(3);
    expect(computeRetryBackoffSeconds(2, false)).toBe(6);
    expect(computeRetryBackoffSeconds(3, false)).toBe(12);

    expect(computeRetryBackoffSeconds(1, true)).toBe(8);
    expect(computeRetryBackoffSeconds(2, true)).toBe(16);
    expect(computeRetryBackoffSeconds(3, true)).toBe(32);
  });

  it("aborts sleepWithAbort immediately when signal aborts", async () => {
    const controller = new AbortController();
    const promise = sleepWithAbort(10, controller.signal);
    controller.abort();
    await expect(promise).resolves.toBe(false);
  });
});
