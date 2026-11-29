import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Music,
  Pencil,
  Play,
  Plus,
  Scissors,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { api } from "../lib/api";
import { roleBadgeStyle, type SubtitleFontName } from "../lib/scriptUtils";
import type {
  GenerateScriptResponse,
  MediaOutput,
  TranscriptSegment,
} from "../lib/types";
import { MediaResultCard } from "./MediaResultCard";
import { SelectField } from "./SelectField";
import { SubtitleIconQuickBar } from "./SubtitleIconQuickBar";

export interface FilteredScriptSegment {
  seg: TranscriptSegment;
  originalIdx: number;
}

interface MediaScriptResultPanelProps {
  scriptResult: GenerateScriptResponse;
  hasVideoSource: boolean;
  ffmpegAvailable: boolean;
  isTaskBusy: boolean;
  exportBusy: boolean;
  exportNotice: string;
  copiedMd: boolean;
  scriptDirty: boolean;
  scriptSearch: string;
  setScriptSearch: (val: string) => void;
  filteredSegments: FilteredScriptSegment[];
  activeSegmentIdx: number;
  editingSegIdx: number | null;
  setEditingSegIdx: (idx: number | null) => void;
  burnMode: "hardsub" | "softsub";
  setBurnMode: (mode: "hardsub" | "softsub") => void;
  subtitleFont: SubtitleFontName;
  setSubtitleFont: (font: SubtitleFontName) => void;
  showSubRole: boolean;
  setShowSubRole: (val: boolean) => void;
  showSubSpeaker: boolean;
  setShowSubSpeaker: (val: boolean) => void;
  showSubText: boolean;
  setShowSubText: (val: boolean) => void;
  showSubTranslation: boolean;
  setShowSubTranslation: (val: boolean) => void;
  showSubGrammar: boolean;
  setShowSubGrammar: (val: boolean) => void;
  enhanceExportAudio: boolean;
  setEnhanceExportAudio: (val: boolean) => void;
  hasVideoAdjustments: boolean;
  subtitledVideoOutput: MediaOutput | null;
  onCopyScriptMarkdown: () => void;
  onSaveUpdatedMarkdown: () => void;
  onExportScriptAs: (format: "srt" | "txt") => void;
  onSpeakerChange: (speakerId: string, newLabel: string, newRole: string) => void;
  onEmbedSubtitlesVideo: () => void;
  onExportSegmentClip: (idx: number) => void;
  onSeekPlayerTo: (rawTimestamp: string) => void;
  onInsertSegmentAfter: (idx: number | null) => void;
  onDeleteSegmentAt: (idx: number) => void;
  onAssignSegmentSpeaker: (idx: number, speakerId: string) => void;
  onCaptureSegmentTime: (idx: number, field: "start_time" | "end_time") => void;
  onUpdateSegmentAt: (idx: number, patch: Partial<TranscriptSegment>) => void;
}

export function MediaScriptResultPanel({
  scriptResult,
  hasVideoSource,
  ffmpegAvailable,
  isTaskBusy,
  exportBusy,
  exportNotice,
  copiedMd,
  scriptDirty,
  scriptSearch,
  setScriptSearch,
  filteredSegments,
  activeSegmentIdx,
  editingSegIdx,
  setEditingSegIdx,
  burnMode,
  setBurnMode,
  subtitleFont,
  setSubtitleFont,
  showSubRole,
  setShowSubRole,
  showSubSpeaker,
  setShowSubSpeaker,
  showSubText,
  setShowSubText,
  showSubTranslation,
  setShowSubTranslation,
  showSubGrammar,
  setShowSubGrammar,
  enhanceExportAudio,
  setEnhanceExportAudio,
  hasVideoAdjustments,
  subtitledVideoOutput,
  onCopyScriptMarkdown,
  onSaveUpdatedMarkdown,
  onExportScriptAs,
  onSpeakerChange,
  onEmbedSubtitlesVideo,
  onExportSegmentClip,
  onSeekPlayerTo,
  onInsertSegmentAfter,
  onDeleteSegmentAt,
  onAssignSegmentSpeaker,
  onCaptureSegmentTime,
  onUpdateSegmentAt,
}: MediaScriptResultPanelProps) {
  return (
    <div className="space-y-3 rounded-xl border border-accent-border bg-card p-4 shadow-xs">
      {/* Saved files banner */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-success-strong">
              ✅ Đã tạo Script: {scriptResult.script_output.file_name}
            </span>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
              {scriptResult.transcript.detected_language}
            </span>
            {scriptResult.reused_upload_cache && (
              <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-medium text-info-text">
                Dùng lại audio đã upload
              </span>
            )}
          </div>
          {scriptResult.transcript.summary && (
            <p className="text-xs text-ink-secondary">
              {scriptResult.transcript.summary}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
            <span>
              Script:{" "}
              <strong className="text-ink-secondary">
                {scriptResult.script_output.output_path}
              </strong>
            </span>
            {scriptResult.mp3_output && (
              <span>
                MP3:{" "}
                <strong className="text-ink-secondary">
                  {scriptResult.mp3_output.file_name}
                </strong>{" "}
                ({scriptResult.mp3_output.size_mb.toFixed(2)} MB)
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              api.openLocalFile(scriptResult.script_output.output_path)
            }
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-inverse hover:bg-accent-hover"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở Script
          </button>
          <button
            type="button"
            onClick={() =>
              api.revealInFolder(scriptResult.script_output.output_path)
            }
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-hover"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Thư mục
          </button>
          {scriptResult.mp3_output && (
            <button
              type="button"
              onClick={() =>
                api.openLocalFile(scriptResult.mp3_output!.output_path)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-success-border bg-success-soft px-2.5 py-1.5 text-xs font-semibold text-success-text hover:bg-success-soft-hover"
            >
              <Music className="h-3.5 w-3.5" />
              Mở MP3
            </button>
          )}
        </div>
      </div>

      {/* Action toolbar & search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onCopyScriptMarkdown}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-hover"
          >
            {copiedMd ? (
              <>
                <Check className="h-3.5 w-3.5 text-success-text" />
                Đã chép Markdown
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Sao chép Markdown
              </>
            )}
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={onSaveUpdatedMarkdown}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
              scriptDirty
                ? "border-warning-border bg-warning text-inverse shadow-sm ring-2 ring-warning-border hover:bg-warning-hover"
                : "border-accent-border bg-accent-soft text-accent-text hover:bg-accent-soft-hover"
            }`}
            title="Ghi đè lại file đã lưu sau khi chỉnh sửa script"
          >
            <Download className="h-3.5 w-3.5" />
            {scriptDirty ? "Lưu thay đổi vào file" : "Lưu cập nhật file"}
            {scriptDirty && (
              <span className="rounded bg-card/25 px-1.5 py-0.5 text-[10px] font-bold">
                Chưa lưu
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => onExportScriptAs("srt")}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-hover disabled:opacity-50"
          >
            Xuất phụ đề .srt
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => onExportScriptAs("txt")}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-hover disabled:opacity-50"
          >
            Xuất .txt
          </button>
        </div>

        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={scriptSearch}
            onChange={(e) => setScriptSearch(e.target.value)}
            placeholder="Tìm trong lời thoại..."
            className="w-full rounded-lg border border-line py-1.5 pl-8 pr-2.5 text-xs focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-lg bg-success-soft px-3 py-1.5 text-xs font-medium text-success-strong">
          ✅ {exportNotice}
        </div>
      )}

      {/* Quick Speaker Rename & Role Editor */}
      {scriptResult.transcript.speakers.length > 0 && (
        <div className="rounded-xl border border-line bg-subtle/80 p-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink-secondary">
            <Users className="h-3.5 w-3.5 text-accent-text" />
            Người nói được nhận diện (sửa tên/vai trò để cập nhật cả script):
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {scriptResult.transcript.speakers.map((sp) => (
              <div
                key={sp.id}
                className="flex items-center gap-1.5 rounded-lg border border-line bg-card p-1.5"
              >
                <SelectField
                  size="xs"
                  value={sp.role}
                  onChange={(val) => onSpeakerChange(sp.id, sp.label, val)}
                  ariaLabel={`Vai trò của ${sp.label}`}
                  className="w-28 shrink-0"
                  options={[
                    { value: "teacher", label: "Giáo viên" },
                    { value: "student", label: "Học sinh" },
                    { value: "other", label: "Khác" },
                  ]}
                />
                <input
                  type="text"
                  value={sp.label}
                  onChange={(e) =>
                    onSpeakerChange(sp.id, e.target.value, sp.role)
                  }
                  aria-label={`Tên hiển thị của ${sp.id}`}
                  className="min-w-0 flex-1 rounded border border-line px-2 py-1 text-xs font-semibold text-ink focus:border-accent focus:outline-none"
                />
                {!sp.name_confident && (
                  <span
                    className="shrink-0 rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning-text"
                    title="AI đặt nhãn tạm vì chưa nghe rõ tên thật"
                  >
                    Tạm
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Embed Script into Video Panel */}
      {hasVideoSource && (
        <div className="rounded-xl border border-accent-border bg-accent-soft/40 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-accent-strong">
              <Film className="h-4 w-4 text-accent-text" />
              Ghép Script hiện tại vào Video (Xuất MP4 có phụ đề)
            </div>
            <span className="text-[11px] text-accent-text">
              Dùng trực tiếp nội dung bạn vừa chỉnh sửa bên dưới
            </span>
          </div>
          <div className="mt-2.5 space-y-2.5">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-ink-secondary">
                  Kiểu ghép phụ đề
                </label>
                <SelectField
                  size="xs"
                  value={burnMode}
                  onChange={(val) =>
                    setBurnMode(val === "softsub" ? "softsub" : "hardsub")
                  }
                  ariaLabel="Kiểu ghép phụ đề vào video"
                  className="mt-1"
                  options={[
                    {
                      value: "hardsub",
                      label: "In cứng (Hardsub)",
                      badge: "Khuyên dùng",
                      description:
                        "Mọi thiết bị/Zalo đều hiện & giữ màu vai trò",
                    },
                    {
                      value: "softsub",
                      label: "Phụ đề mềm (Softsub mov_text)",
                      description:
                        "Xuất cực nhanh, người xem tự bật/tắt phụ đề",
                    },
                  ]}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-ink-secondary">
                  Font chữ Google (Tiếng Việt &amp; Icon)
                </label>
                <SelectField
                  size="xs"
                  value={subtitleFont}
                  onChange={(val) => setSubtitleFont(val as SubtitleFontName)}
                  disabled={burnMode === "softsub"}
                  ariaLabel="Chọn font chữ Google cho phụ đề"
                  className="mt-1"
                  options={[
                    {
                      value: "Be Vietnam Pro",
                      label: "Be Vietnam Pro",
                      badge: "Khuyên dùng",
                      description: "Dấu tiếng Việt cực nét, hiện đại",
                    },
                    {
                      value: "Noto Sans",
                      label: "Noto Sans",
                      description: "Chuẩn phiên âm IPA & đa ngôn ngữ",
                    },
                    {
                      value: "Lexend",
                      label: "Lexend",
                      description: "Khoáng đạt, dễ đọc khi luyện nghe",
                    },
                  ]}
                />
              </div>
            </div>

            <div className="rounded-lg border border-line bg-card p-2.5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink-secondary">
                  Thành phần hiển thị trên phụ đề (đồng bộ Xem trước &amp; Video):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSubRole(true);
                      setShowSubSpeaker(true);
                      setShowSubText(true);
                      setShowSubTranslation(true);
                      setShowSubGrammar(true);
                    }}
                    className="rounded-md border border-accent-border bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent-text hover:bg-accent-soft-hover"
                  >
                    Hiện đầy đủ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSubRole(false);
                      setShowSubSpeaker(false);
                      setShowSubText(true);
                      setShowSubTranslation(false);
                      setShowSubGrammar(false);
                    }}
                    className="rounded-md border border-line bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink-secondary hover:bg-hover"
                  >
                    Chỉ lời thoại sạch
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  {
                    id: "role",
                    label: "Vai trò (GV/HS)",
                    checked: showSubRole,
                    onChange: setShowSubRole,
                  },
                  {
                    id: "speaker",
                    label: "Tên người nói",
                    checked: showSubSpeaker,
                    onChange: setShowSubSpeaker,
                  },
                  {
                    id: "text",
                    label: "Lời thoại gốc",
                    checked: showSubText,
                    onChange: setShowSubText,
                  },
                  {
                    id: "translation",
                    label: "Bản dịch tiếng Việt",
                    checked: showSubTranslation,
                    onChange: setShowSubTranslation,
                  },
                  {
                    id: "grammar",
                    label: "Gợi ý sửa lỗi",
                    checked: showSubGrammar,
                    onChange: setShowSubGrammar,
                  },
                ].map((item) => (
                  <label
                    key={item.id}
                    className={`inline-flex cursor-pointer select-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      item.checked
                        ? "border-accent-border-strong bg-accent-soft text-accent-strong shadow-2xs"
                        : "border-line bg-subtle/70 text-ink-muted hover:border-line-strong hover:bg-hover"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="sr-only"
                    />
                    <span
                      className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded border transition ${
                        item.checked
                          ? "border-accent bg-accent text-inverse"
                          : "border-line-strong bg-card text-transparent"
                      }`}
                    >
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                    {item.label}
                  </label>
                ))}
              </div>
              {burnMode === "hardsub" && (
                <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-line-subtle pt-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={enhanceExportAudio}
                      onChange={(e) => setEnhanceExportAudio(e.target.checked)}
                      className="rounded border-line-strong"
                    />
                    <span>Lọc tạp âm &amp; cân bằng giọng nói khi ghép phụ đề</span>
                  </label>
                  {hasVideoAdjustments && (
                    <span className="rounded-full bg-warning-soft-hover px-2 py-0.5 text-[10px] font-semibold text-warning-strong">
                      Đang áp dụng chỉnh sáng/tối từ Player
                    </span>
                  )}
                </div>
              )}
            </div>

            {scriptDirty && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning-strong">
                <span>
                  Script vừa có chỉnh sửa chưa lưu ra file. Hãy lưu lại để đồng bộ với video xuất ra.
                </span>
                <button
                  type="button"
                  disabled={exportBusy}
                  onClick={onSaveUpdatedMarkdown}
                  className="inline-flex items-center gap-1 rounded-md bg-warning px-2.5 py-1 text-[11px] font-bold text-inverse hover:bg-warning-hover disabled:opacity-50"
                >
                  <Download className="h-3 w-3" />
                  Lưu file ngay
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`text-[11px] ${
                  !showSubText && !showSubTranslation && !showSubGrammar
                    ? "font-medium text-danger-text"
                    : "text-ink-muted"
                }`}
              >
                {!showSubText && !showSubTranslation && !showSubGrammar
                  ? "Hãy bật ít nhất 1 nội dung (Lời thoại, Dịch hoặc Gợi ý sửa)."
                  : burnMode === "hardsub"
                  ? "Tự đóng gói Noto Emoji vector & tự chỉnh cỡ chữ theo video ngang/dọc."
                  : "Softsub dùng font mặc định của trình phát video."}
              </span>
              <button
                type="button"
                onClick={onEmbedSubtitlesVideo}
                disabled={
                  isTaskBusy ||
                  !ffmpegAvailable ||
                  scriptResult.transcript.segments.length === 0 ||
                  (!showSubText && !showSubTranslation && !showSubGrammar)
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-bold text-inverse hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Film className="h-3.5 w-3.5" />
                Xuất Video + Script
              </button>
            </div>
          </div>
        </div>
      )}

      {subtitledVideoOutput && (
        <MediaResultCard
          output={subtitledVideoOutput}
          actionLabel={
            burnMode === "hardsub"
              ? "Video Hardsub (In cứng Script)"
              : "Video Softsub (Phụ đề mềm)"
          }
        />
      )}

      {/* Segments Timeline List with Inline Editor */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-ink-secondary">
            Lời thoại chi tiết ({scriptResult.transcript.segments.length} câu — bấm biểu tượng bút để sửa từng câu)
          </span>
          <button
            type="button"
            onClick={() => onInsertSegmentAfter(null)}
            className="inline-flex items-center gap-1 rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-text hover:bg-accent-soft-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm câu thoại
          </button>
        </div>

        {filteredSegments.length === 0 ? (
          <p className="rounded-lg bg-subtle py-6 text-center text-xs text-ink-muted">
            Không có đoạn hội thoại nào khớp với bộ lọc hiện tại.
          </p>
        ) : (
          filteredSegments.map(({ seg, originalIdx }) => {
            const roleInfo = roleBadgeStyle(seg.role);
            const timeLabel = seg.end_time.trim()
              ? `${seg.start_time.trim()} – ${seg.end_time.trim()}`
              : seg.start_time.trim();
            const isEditing = editingSegIdx === originalIdx;
            const isPlayingNow = activeSegmentIdx === originalIdx;

            return (
              <div
                key={`seg-${originalIdx}`}
                className={`rounded-xl border p-3 transition ${
                  isPlayingNow
                    ? "border-accent bg-accent-soft/40 ring-2 ring-accent-border"
                    : isEditing
                    ? "border-accent-border-strong bg-card shadow-xs"
                    : "border-line bg-subtle/50 hover:border-accent-border hover:bg-hover"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSeekPlayerTo(seg.start_time)}
                      title={`Tua player cột trái tới ${seg.start_time} và phát`}
                      className="inline-flex items-center gap-1 rounded-md border border-accent-border bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-text hover:bg-accent-soft-hover"
                    >
                      <Play className="h-2.5 w-2.5 fill-current" />
                      {timeLabel}
                    </button>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${roleInfo.badgeClass}`}
                    >
                      {roleInfo.label}
                    </span>
                    <span className="text-xs font-bold text-ink">
                      {seg.speaker_label}
                    </span>
                    {isPlayingNow && (
                      <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-inverse">
                        Đang phát
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingSegIdx(isEditing ? null : originalIdx)
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        isEditing
                          ? "border-accent bg-accent text-inverse"
                          : "border-line bg-card text-ink-secondary hover:bg-hover"
                      }`}
                      title={
                        isEditing
                          ? "Đóng trình sửa câu này"
                          : "Sửa lời thoại, thời gian hoặc người nói"
                      }
                    >
                      {isEditing ? (
                        <>
                          <Check className="h-3 w-3" />
                          Xong
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3 w-3" />
                          Sửa
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInsertSegmentAfter(originalIdx)}
                      className="rounded-md border border-line bg-card p-1 text-ink-muted hover:bg-accent-soft hover:text-accent-text"
                      title="Chèn thêm câu thoại ngay dưới dòng này"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    {hasVideoSource && (
                      <button
                        type="button"
                        disabled={!ffmpegAvailable || isTaskBusy}
                        onClick={() => onExportSegmentClip(originalIdx)}
                        className="rounded-md border border-line bg-card p-1 text-ink-muted hover:border-accent-border hover:bg-accent-soft hover:text-accent-text disabled:cursor-not-allowed disabled:opacity-40"
                        title="Cắt riêng clip video cho câu thoại này"
                        aria-label="Cắt clip câu thoại"
                      >
                        <Scissors className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteSegmentAt(originalIdx)}
                      className="rounded-md border border-line bg-card p-1 text-ink-muted hover:border-danger-border hover:bg-danger-soft hover:text-danger-text"
                      title="Xóa dòng thoại này"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2 border-t border-line-subtle pt-2.5">
                    <div className="grid gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="block text-[10px] font-semibold text-ink-secondary">
                          Chọn người nói
                        </label>
                        <SelectField
                          size="xs"
                          value={
                            scriptResult.transcript.speakers.some(
                              (s) => s.id === seg.speaker_id
                            )
                              ? seg.speaker_id
                              : ""
                          }
                          onChange={(val) => {
                            if (val) {
                              onAssignSegmentSpeaker(originalIdx, val);
                            }
                          }}
                          placeholder="-- Chọn người nói --"
                          ariaLabel="Chọn người nói cho đoạn thoại"
                          className="mt-0.5"
                          options={scriptResult.transcript.speakers.map(
                            (sp) => ({
                              value: sp.id,
                              label: sp.label,
                              badge: roleBadgeStyle(sp.role).label,
                            })
                          )}
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-semibold text-ink-secondary">
                            Bắt đầu
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              onCaptureSegmentTime(originalIdx, "start_time")
                            }
                            className="text-[10px] font-semibold text-accent-text hover:underline"
                          >
                            Lấy giờ Player
                          </button>
                        </div>
                        <input
                          type="text"
                          value={seg.start_time}
                          onChange={(e) =>
                            onUpdateSegmentAt(originalIdx, {
                              start_time: e.target.value,
                            })
                          }
                          className="mt-0.5 w-full rounded-md border border-line px-2 py-1 font-mono text-xs focus:border-accent focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-semibold text-ink-secondary">
                            Kết thúc
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              onCaptureSegmentTime(originalIdx, "end_time")
                            }
                            className="text-[10px] font-semibold text-accent-text hover:underline"
                          >
                            Lấy giờ Player
                          </button>
                        </div>
                        <input
                          type="text"
                          value={seg.end_time}
                          onChange={(e) =>
                            onUpdateSegmentAt(originalIdx, {
                              end_time: e.target.value,
                            })
                          }
                          className="mt-0.5 w-full rounded-md border border-line px-2 py-1 font-mono text-xs focus:border-accent focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-ink-secondary">
                        Nội dung lời nói
                      </label>
                      <textarea
                        rows={2}
                        value={seg.text}
                        onChange={(e) =>
                          onUpdateSegmentAt(originalIdx, {
                            text: e.target.value,
                          })
                        }
                        placeholder="Nhập lời nói chuẩn..."
                        className="mt-0.5 w-full rounded-md border border-line px-2.5 py-1.5 text-sm focus:border-accent focus:outline-none"
                      />
                      <SubtitleIconQuickBar
                        label="Chèn icon"
                        value={seg.text}
                        onChange={(next) =>
                          onUpdateSegmentAt(originalIdx, { text: next })
                        }
                      />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-ink-secondary">
                          Bản dịch tiếng Việt (tùy chọn)
                        </label>
                        <input
                          type="text"
                          value={seg.translation}
                          onChange={(e) =>
                            onUpdateSegmentAt(originalIdx, {
                              translation: e.target.value,
                            })
                          }
                          placeholder="Dịch nghĩa..."
                          className="mt-0.5 w-full rounded-md border border-line px-2 py-1 text-xs focus:border-accent focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-ink-secondary">
                          Gợi ý sửa lỗi / Nhận xét (tùy chọn)
                        </label>
                        <input
                          type="text"
                          value={seg.grammar_note}
                          onChange={(e) =>
                            onUpdateSegmentAt(originalIdx, {
                              grammar_note: e.target.value,
                            })
                          }
                          placeholder="VD: Nên dùng 'went' thay vì 'go'..."
                          className="mt-0.5 w-full rounded-md border border-line px-2 py-1 text-xs focus:border-accent focus:outline-none"
                        />
                        <SubtitleIconQuickBar
                          label="Icon sửa lỗi"
                          value={seg.grammar_note}
                          onChange={(next) =>
                            onUpdateSegmentAt(originalIdx, {
                              grammar_note: next,
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink">
                      {seg.text || (
                        <span className="italic text-ink-subtle">
                          (Chưa có lời thoại — bấm Sửa để nhập)
                        </span>
                      )}
                    </p>

                    {seg.translation.trim() && (
                      <p className="mt-1 text-xs italic text-ink-secondary">
                        Dịch: {seg.translation}
                      </p>
                    )}

                    {seg.grammar_note.trim() && (
                      <div className="mt-1.5 rounded-lg border border-warning-border bg-warning-soft/70 px-2.5 py-1.5 text-xs text-warning-strong">
                        💡 <strong>Gợi ý sửa:</strong> {seg.grammar_note}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
