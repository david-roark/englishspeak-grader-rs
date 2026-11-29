import { useRef } from "react";
import { FileAudio, FileVideo, Upload, X } from "lucide-react";
import {
  formatDuration,
  isAudioFilePath,
  MEDIA_EXTENSIONS,
} from "../lib/mediaUtils";
import { useFileDrop } from "../lib/useFileDrop";
import type { FileInfo } from "../lib/types";
import { Badge, Button } from "./ui";

interface MediaDropZoneProps {
  file: FileInfo | null;
  durationSecs?: number | null;
  disabled?: boolean;
  acceptedExtensions?: string[];
  emptyTitle?: string;
  emptySubtitle?: string;
  onPickFile: () => void;
  onDropFile: (path: string) => void;
  onClear?: () => void;
  onInvalidDrop?: (message: string) => void;
}

export function MediaDropZone({
  file,
  durationSecs,
  disabled = false,
  acceptedExtensions = MEDIA_EXTENSIONS,
  emptyTitle = "Kéo & thả file Video / Audio vào đây",
  emptySubtitle = "Hoặc bấm để chọn file (.mp4, .mov, .mkv, .mp3, .wav, .m4a...)",
  onPickFile,
  onDropFile,
  onClear,
  onInvalidDrop,
}: MediaDropZoneProps) {
  const dropRef = useRef<HTMLDivElement | null>(null);

  const { isDraggingOver } = useFileDrop({
    targetRef: dropRef,
    disabled,
    acceptedExtensions,
    onDropFiles: (paths) => {
      if (paths[0]) onDropFile(paths[0]);
    },
    onRejected: onInvalidDrop,
  });

  const isAudio = file ? isAudioFilePath(file.path) : false;

  return (
    <div
      ref={dropRef}
      className={`rounded-xl border-2 border-dashed p-4 transition-colors ${
        isDraggingOver
          ? "border-accent bg-accent-soft/80 ring-4 ring-accent/10"
          : "border-line bg-subtle/70 hover:border-accent-border-strong"
      }`}
    >
      {file ? (
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft-hover text-accent-text">
                {isAudio ? (
                  <FileAudio className="h-4 w-4" />
                ) : (
                  <FileVideo className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <div
                  className="truncate text-sm font-bold text-ink"
                  title={file.path}
                >
                  {file.name}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="accent" className="font-mono tabular-nums">
                    {file.size_mb.toFixed(2)} MB
                  </Badge>
                  {durationSecs != null && (
                    <Badge tone="neutral" className="font-mono tabular-nums">
                      {formatDuration(durationSecs)}
                    </Badge>
                  )}
                </div>
                <div
                  className="mt-1 truncate font-mono text-[11px] text-ink-subtle"
                  title={file.path}
                >
                  {file.path}
                </div>
              </div>
            </div>

            {onClear && (
              <button
                type="button"
                onClick={onClear}
                disabled={disabled}
                aria-label="Bỏ chọn file"
                className="shrink-0 rounded-lg p-1.5 text-ink-subtle hover:bg-hover hover:text-danger-text disabled:opacity-40"
                title="Bỏ chọn file"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-2.5">
            <span className="text-xs text-ink-muted">
              {isDraggingOver
                ? "Thả để thay thế file hiện tại"
                : "Kéo thả file khác vào đây để đổi nhanh"}
            </span>
            <Button
              variant="secondary"
              size="xs"
              onClick={onPickFile}
              disabled={disabled}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
            >
              Đổi file
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onPickFile}
          disabled={disabled}
          className="flex w-full flex-col items-center justify-center py-5 text-center disabled:opacity-50"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-accent-border bg-accent-soft text-accent-text shadow-2xs">
            <Upload className="h-5 w-5" />
          </div>
          <span className="mt-3 text-sm font-semibold text-ink">
            {isDraggingOver ? "Thả file vào đây ngay..." : emptyTitle}
          </span>
          <span className="mt-1 text-xs text-ink-muted">{emptySubtitle}</span>
        </button>
      )}
    </div>
  );
}
