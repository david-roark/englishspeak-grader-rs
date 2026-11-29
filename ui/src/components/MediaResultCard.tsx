import { ExternalLink, FolderOpen } from "lucide-react";
import { LocalMediaPlayer } from "./LocalMediaPlayer";
import { api } from "../lib/api";
import { isAudioFilePath } from "../lib/mediaUtils";
import type { MediaOutput } from "../lib/types";

interface MediaResultCardProps {
  output: MediaOutput;
  actionLabel?: string;
}

export function MediaResultCard({ output, actionLabel }: MediaResultCardProps) {
  const isAudio = isAudioFilePath(output.output_path);
  const deltaPct =
    output.orig_size_mb > 0
      ? ((1 - output.size_mb / output.orig_size_mb) * 100).toFixed(1)
      : null;

  return (
    <div className="space-y-3 rounded-xl border border-success-border bg-success-soft/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-success-strong">
            <span>✅ {output.file_name}</span>
            {actionLabel && (
              <span className="rounded-full bg-success-soft-hover px-2 py-0.5 text-[11px] font-semibold text-success-text">
                {actionLabel}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-success-strong">
            Dung lượng mới: <strong>{output.size_mb.toFixed(2)} MB</strong>
            {deltaPct !== null && Number(deltaPct) > 0 && (
              <span> (giảm {deltaPct}% so với gốc)</span>
            )}
          </div>
          <div
            className="mt-0.5 truncate text-[11px] text-success-text"
            title={output.output_path}
          >
            {output.output_path}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => api.openLocalFile(output.output_path)}
            className="inline-flex items-center gap-1 rounded-lg bg-success px-2.5 py-1.5 text-xs font-semibold text-inverse hover:bg-success-hover"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở file
          </button>
          <button
            type="button"
            onClick={() => api.revealInFolder(output.output_path)}
            className="inline-flex items-center gap-1 rounded-lg bg-card px-2.5 py-1.5 text-xs font-semibold text-success-text shadow-2xs hover:bg-success-soft-hover"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Mở thư mục
          </button>
        </div>
      </div>

      <LocalMediaPlayer
        path={output.output_path}
        kind={isAudio ? "audio" : "video"}
        className={
          isAudio
            ? "w-full"
            : "aspect-video max-h-[300px] w-full rounded-lg bg-media object-contain"
        }
      />
    </div>
  );
}
