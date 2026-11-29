import { FileOutput, Folder, FolderOpen, HardDrive } from "lucide-react";
import { api } from "../lib/api";
import { getParentDir } from "../lib/mediaUtils";
import type { OutputTargetState } from "../lib/outputTarget";

interface OutputLocationPickerProps {
  defaultExportDir: string;
  sourceFilePath?: string | null;
  defaultFileName: string;
  fileFilterName: string;
  fileExtensions: string[];
  value: OutputTargetState;
  onChange: (next: OutputTargetState) => void;
  disabled?: boolean;
}

export function OutputLocationPicker({
  defaultExportDir,
  sourceFilePath,
  defaultFileName,
  fileFilterName,
  fileExtensions,
  value,
  onChange,
  disabled = false,
}: OutputLocationPickerProps) {
  const sourceDir = sourceFilePath ? getParentDir(sourceFilePath) : "";

  async function handlePickFolder() {
    const dir = await api.pickFolder("Chọn thư mục lưu file kết quả");
    if (dir) {
      onChange({ ...value, mode: "custom_dir", customDir: dir });
    }
  }

  async function handlePickSaveFile() {
    const filePath = await api.saveMediaDialog({
      title: "Chọn nơi lưu & đặt tên file kết quả",
      defaultName: defaultFileName,
      filterName: fileFilterName,
      extensions: fileExtensions,
    });
    if (filePath) {
      const parentDir = getParentDir(filePath);
      onChange({
        mode: "custom_file",
        customDir: parentDir || value.customDir,
        customFilePath: filePath,
      });
    }
  }

  let resolvedDisplay = defaultExportDir;
  if (value.mode === "source_dir") {
    resolvedDisplay =
      sourceDir || "Cùng thư mục với file nguồn (không lưu vào AppData)";
  } else if (value.mode === "custom_dir" && value.customDir) {
    resolvedDisplay = value.customDir;
  } else if (value.mode === "custom_file" && value.customFilePath) {
    resolvedDisplay = value.customFilePath;
  }

  return (
    <div className="space-y-2 rounded-xl border border-line bg-card p-3.5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-ink">
          Nơi lưu kết quả
        </span>
        <span className="text-[11px] text-ink-muted">
          {value.mode === "custom_file"
            ? "Tên file riêng"
            : "Tự nhớ cho lần sau"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...value, mode: "source_dir" })}
          title={
            sourceDir
              ? `Lưu cùng thư mục file nguồn (${sourceDir})`
              : "Lưu ngay cạnh file nguồn khi chọn file"
          }
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition disabled:opacity-50 ${
            value.mode === "source_dir"
              ? "border-accent-border-strong bg-accent-soft text-accent-strong"
              : "border-line text-ink-secondary hover:bg-hover"
          }`}
        >
          <Folder className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Cùng file gốc</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => void handlePickFolder()}
          title={
            value.customDir
              ? `Thư mục đã chọn: ${value.customDir}`
              : "Chọn thư mục lưu cố định cho mọi lần sau"
          }
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition disabled:opacity-50 ${
            value.mode === "custom_dir"
              ? "border-accent-border-strong bg-accent-soft text-accent-strong"
              : "border-line text-ink-secondary hover:bg-hover"
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {value.mode === "custom_dir" && value.customDir
              ? "Đổi thư mục..."
              : "Chọn thư mục..."}
          </span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange({ ...value, mode: "default" })}
          title={`Thư mục xuất của app: ${defaultExportDir}`}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition disabled:opacity-50 ${
            value.mode === "default"
              ? "border-accent-border-strong bg-accent-soft text-accent-strong"
              : "border-line text-ink-secondary hover:bg-hover"
          }`}
        >
          <HardDrive className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Thư mục xuất app</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => void handlePickSaveFile()}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition disabled:opacity-50 ${
            value.mode === "custom_file"
              ? "border-accent-border-strong bg-accent-soft text-accent-strong"
              : "border-line text-ink-secondary hover:bg-hover"
          }`}
        >
          <FileOutput className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Lưu thành file...</span>
        </button>
      </div>

      <div
        className="truncate rounded-lg bg-subtle px-2.5 py-1.5 text-[11px] text-ink-secondary"
        title={resolvedDisplay}
      >
        <span className="font-semibold">Đích: </span>
        <code>{resolvedDisplay}</code>
      </div>
    </div>
  );
}
