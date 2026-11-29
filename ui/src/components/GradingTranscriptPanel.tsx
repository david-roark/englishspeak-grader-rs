import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Languages,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { buildMarkdownScript, roleBadgeStyle } from "../lib/scriptUtils";
import type { GenerateScriptResponse } from "../lib/types";
import { Alert, Button, useToast } from "./ui";

interface GradingTranscriptPanelProps {
  scriptResult: GenerateScriptResponse | null;
  ffmpegAvailable: boolean;
  isBusy: boolean;
  isGeneratingScript: boolean;
  verbatimMode: "verbatim" | "clean";
  onVerbatimModeChange: (mode: "verbatim" | "clean") => void;
  includeTranslation: boolean;
  onIncludeTranslationChange: (val: boolean) => void;
  includeGrammarNotes: boolean;
  onIncludeGrammarNotesChange: (val: boolean) => void;
  onGenerateScript: () => void;
  onSeekVideo: (timestamp: string) => void;
  onOpenInMediaTools?: () => void;
}

export function GradingTranscriptPanel({
  scriptResult,
  ffmpegAvailable,
  isBusy,
  isGeneratingScript,
  verbatimMode,
  onVerbatimModeChange,
  includeTranslation,
  onIncludeTranslationChange,
  includeGrammarNotes,
  onIncludeGrammarNotesChange,
  onGenerateScript,
  onSeekVideo,
  onOpenInMediaTools,
}: GradingTranscriptPanelProps) {
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedMd, setCopiedMd] = useState(false);

  const filteredSegments = useMemo(() => {
    if (!scriptResult) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scriptResult.transcript.segments;
    return scriptResult.transcript.segments.filter(
      (seg) =>
        seg.text.toLowerCase().includes(q) ||
        seg.speaker_label.toLowerCase().includes(q) ||
        seg.translation.toLowerCase().includes(q) ||
        seg.grammar_note.toLowerCase().includes(q)
    );
  }, [scriptResult, searchQuery]);

  async function handleCopyMarkdown() {
    if (!scriptResult) return;
    try {
      const md = buildMarkdownScript(
        scriptResult.transcript,
        scriptResult.source_name
      );
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      toast.success("Đã sao chép Script (Markdown) vào clipboard.");
      window.setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      toast.error("Không thể sao chép vào clipboard.");
    }
  }

  function renderOptionsBar(compact = false) {
    return (
      <div
        className={`flex flex-wrap items-center gap-2 ${
          compact ? "pt-1" : "justify-center"
        }`}
      >
        <div className="inline-flex rounded-lg border border-line bg-subtle p-0.5 text-xs">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onVerbatimModeChange("verbatim")}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              verbatimMode === "verbatim"
                ? "bg-card text-ink shadow-xs"
                : "text-ink-muted hover:text-ink"
            }`}
            title="Giữ nguyên lỗi ngữ pháp, ngập ngừng, lặp từ của học sinh"
          >
            Nguyên trạng (giữ lỗi)
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onVerbatimModeChange("clean")}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              verbatimMode === "clean"
                ? "bg-card text-ink shadow-xs"
                : "text-ink-muted hover:text-ink"
            }`}
            title="Lược bỏ từ đệm (um, uh) cho dễ đọc"
          >
            Làm sạch
          </button>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-subtle bg-subtle px-2.5 py-1.5 text-xs text-ink-secondary hover:bg-hover">
          <input
            type="checkbox"
            checked={includeTranslation}
            disabled={isBusy}
            onChange={(e) => onIncludeTranslationChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-line accent-accent"
          />
          <Languages className="h-3.5 w-3.5 text-ink-muted" />
          Dịch tiếng Việt
        </label>

        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-subtle bg-subtle px-2.5 py-1.5 text-xs text-ink-secondary hover:bg-hover">
          <input
            type="checkbox"
            checked={includeGrammarNotes}
            disabled={isBusy}
            onChange={(e) => onIncludeGrammarNotesChange(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-line accent-accent"
          />
          Ghi chú lỗi/ngữ pháp
        </label>
      </div>
    );
  }

  if (!scriptResult) {
    return (
      <div className="esg-card p-6 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-text">
          <FileText className="h-5 w-5" />
        </div>
        <h3 className="mt-3 text-sm font-bold text-ink">
          Tạo Script lời thoại đối chiếu
        </h3>
        <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-ink-muted">
          Trích xuất bản ghi lời nói kèm mốc thời gian từ video đang chấm. Bạn có
          thể bấm trực tiếp vào từng mốc thời gian để nhảy video kiểm tra phát âm
          và đối chiếu với nhận xét của AI.
        </p>

        {!ffmpegAvailable && (
          <div className="mx-auto mt-4 max-w-lg text-left">
            <Alert tone="warning">
              Cần có FFmpeg để tách âm thanh từ video trước khi tạo Script. Hãy
              kiểm tra lại FFmpeg trong phần Cài đặt.
            </Alert>
          </div>
        )}

        <div className="mt-4">{renderOptionsBar(false)}</div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            variant="primary"
            size="md"
            disabled={!ffmpegAvailable || isBusy}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={onGenerateScript}
          >
            {isGeneratingScript ? "Đang tạo Script..." : "Tạo Script lời thoại"}
          </Button>
          {onOpenInMediaTools && (
            <Button
              variant="secondary"
              size="md"
              disabled={isBusy}
              leftIcon={<ExternalLink className="h-4 w-4" />}
              onClick={onOpenInMediaTools}
              title="Mở video này trong Xưởng Media để cắt, nén, tách MP3 hoặc tạo Script nâng cao"
            >
              Mở ở Xưởng Media
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { transcript } = scriptResult;

  return (
    <div className="space-y-3">
      {/* Header & Actions */}
      <div className="esg-card space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
              <FileText className="h-3.5 w-3.5" />
              {transcript.segments.length} đoạn thoại
            </span>
            {transcript.detected_language && (
              <span className="rounded-full border border-line-subtle bg-subtle px-2.5 py-0.5 text-xs text-ink-secondary">
                Ngôn ngữ: {transcript.detected_language}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="xs"
              leftIcon={
                copiedMd ? (
                  <Check className="h-3.5 w-3.5 text-success-text" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )
              }
              onClick={() => void handleCopyMarkdown()}
            >
              {copiedMd ? "Đã chép" : "Chép Markdown"}
            </Button>
            <Button
              variant="secondary"
              size="xs"
              disabled={!ffmpegAvailable || isBusy}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={onGenerateScript}
            >
              {isGeneratingScript ? "Đang tạo..." : "Tạo lại"}
            </Button>
            {onOpenInMediaTools && (
              <Button
                variant="primary"
                size="xs"
                disabled={isBusy}
                leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                onClick={onOpenInMediaTools}
                title="Mang video và Script này sang Xưởng Media để sửa lời thoại, xuất SRT hoặc gắn phụ đề vào video"
              >
                Mang sang Xưởng Media
              </Button>
            )}
          </div>
        </div>

        {renderOptionsBar(true)}

        {transcript.summary.trim() && (
          <div className="rounded-xl border border-line-subtle bg-subtle px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
            <span className="font-semibold text-ink">Tóm tắt nội dung: </span>
            {transcript.summary}
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm từ khóa hoặc tên người nói trong lời thoại..."
            className="esg-input w-full py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Segment List */}
      <div className="esg-card divide-y divide-line-subtle overflow-hidden">
        {filteredSegments.length === 0 ? (
          <div className="p-6 text-center text-xs text-ink-muted">
            Không có đoạn thoại nào khớp với từ khóa "{searchQuery}".
          </div>
        ) : (
          filteredSegments.map((seg, idx) => {
            const roleInfo = roleBadgeStyle(seg.role);
            return (
              <div
                key={`${seg.start_time}_${idx}`}
                className="space-y-1.5 px-4 py-3 transition hover:bg-hover/50"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSeekVideo(seg.start_time)}
                    className="inline-flex items-center gap-1 rounded-md border border-accent-border bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent-text transition hover:bg-accent-soft-hover"
                    title={`Nhảy video đến ${seg.start_time}`}
                  >
                    <Play className="h-3 w-3 fill-current" />
                    {seg.start_time}
                    {seg.end_time ? ` – ${seg.end_time}` : ""}
                  </button>

                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium ${roleInfo.badgeClass}`}
                  >
                    {seg.speaker_label.trim() || roleInfo.label}
                  </span>
                </div>

                <p className="text-sm leading-relaxed text-ink">{seg.text}</p>

                {seg.translation.trim() && (
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    <span className="font-semibold">Dịch: </span>
                    {seg.translation}
                  </p>
                )}

                {seg.grammar_note.trim() && (
                  <p className="rounded-lg bg-warning-soft/50 px-2.5 py-1 text-xs leading-relaxed text-warning-text">
                    <span className="font-semibold">Ghi chú: </span>
                    {seg.grammar_note}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
