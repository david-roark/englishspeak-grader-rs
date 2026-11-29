import { useEffect, useRef, useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  FileVideo,
  FolderOpen,
  ImagePlus,
  KeyRound,
  Loader2,
  Minimize2,
  Rocket,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import { LocalMediaPlayer } from "../components/LocalMediaPlayer";
import { ProgressPanel } from "../components/ProgressPanel";
import { ResultView } from "../components/ResultView";
import { SelectField } from "../components/SelectField";
import { Alert, Button, useToast } from "../components/ui";
import { api, LANG_LABELS, TASK_LABELS } from "../lib/api";
import {
  FLEX_ROUNDING_OPTIONS,
  FLEX_SCALE_PRESETS,
  readClipboardImageFile,
} from "../lib/gradingConstants";
import {
  getParentDir,
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
} from "../lib/mediaUtils";
import { formatScoreNum, slugifyRubricId } from "../lib/rubricUtils";
import { useFileDrop } from "../lib/useFileDrop";
import type {
  AppBootstrap,
  AssessmentDetail,
  AssignmentImage,
  FileInfo,
  GradingAssignment,
  PromptParts,
  PromptProfile,
  Rubric,
  VideoPreset,
} from "../lib/types";

interface GradePageProps {
  isActiveTab: boolean;
  apiKeyInput: string;
  model: string;
  mediaResolution: string;
  rubrics: Rubric[];
  gradingAssignments: GradingAssignment[];
  promptProfiles: PromptProfile[];
  activePromptProfileId: string;
  videoPresets: VideoPreset[];
  ffmpegAvailable: boolean;
  hasApiKey: boolean;
  exportDir: string;
  hasCustomExportDir: boolean;
  onBootstrapUpdated: (next: AppBootstrap) => void;
  onAssignmentsChanged: (next: GradingAssignment[]) => void;
  externalSelectedAssignmentId?: string | null;
  onExternalAssignmentConsumed?: () => void;
  onOpenAssignmentsManager?: () => void;
  onOpenQuickConfig: () => void;
  onOpenSettings: () => void;
}

const QUICK_REQUIREMENT_CHIPS = [
  {
    label: "+ Chia điểm 4-3-3",
    text: "Nội dung & đúng đề (4đ), Phát âm & Trôi chảy (3đ), Từ vựng & Ngữ pháp (3đ).",
  },
  {
    label: "+ Thời lượng ≥ 1p30",
    text: "Thời lượng nói tối thiểu 1 phút 30 giây (nói quá ngắn trừ điểm).",
  },
  {
    label: "+ Đúng từ vựng bài",
    text: "Kiểm tra việc sử dụng từ vựng và cấu trúc ngữ pháp mục tiêu của bài.",
  },
  {
    label: "+ Trừ đọc kịch bản",
    text: "Nếu học sinh nhìn giấy đọc máy móc, thiếu tự nhiên thì trừ điểm.",
  },
];

function parseTimestampToSeconds(ts: string): number | null {
  const parts = ts
    .trim()
    .split(":")
    .map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

export function GradePage({
  isActiveTab,
  apiKeyInput,
  model,
  mediaResolution,
  rubrics,
  gradingAssignments,
  promptProfiles,
  activePromptProfileId,
  videoPresets,
  ffmpegAvailable,
  hasApiKey,
  exportDir,
  hasCustomExportDir,
  onBootstrapUpdated,
  onAssignmentsChanged,
  externalSelectedAssignmentId,
  onExternalAssignmentConsumed,
  onOpenAssignmentsManager,
  onOpenQuickConfig,
  onOpenSettings,
}: GradePageProps) {
  const toast = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoDropRef = useRef<HTMLDivElement | null>(null);
  const imageDropRef = useRef<HTMLDivElement | null>(null);

  const [videoInfo, setVideoInfo] = useState<FileInfo | null>(null);
  const [origFileInfo, setOrigFileInfo] = useState<FileInfo | null>(null);

  const [compressOpen, setCompressOpen] = useState(false);
  const [compressPreset, setCompressPreset] = useState("balanced");
  const [compressing, setCompressing] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [promptPreviewOpen, setPromptPreviewOpen] = useState(false);
  const [promptPreviewLoading, setPromptPreviewLoading] = useState(false);
  const [promptPreviewData, setPromptPreviewData] = useState<PromptParts | null>(
    null
  );
  const [promptPreviewErr, setPromptPreviewErr] = useState("");

  const [gradingMode, setGradingMode] = useState<"flexible" | "rubric">("flexible");
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [assignmentName, setAssignmentName] = useState("");
  const [flexibleMaxScore, setFlexibleMaxScore] = useState<number>(10);
  const [flexibleRoundingStep, setFlexibleRoundingStep] = useState<string>("0.5");
  const [images, setImages] = useState<AssignmentImage[]>([]);
  const [previewImage, setPreviewImage] = useState<AssignmentImage | null>(null);
  const [savePanelOpen, setSavePanelOpen] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState("");
  const [savingAssignment, setSavingAssignment] = useState(false);

  const [rubricId, setRubricId] = useState(rubrics[0]?.id ?? "ielts_speaking");
  const [promptProfileId, setPromptProfileId] = useState(
    activePromptProfileId || "default"
  );
  const [taskType, setTaskType] = useState("presentation");

  useEffect(() => {
    if (promptProfiles.some((p) => p.id === activePromptProfileId)) {
      setPromptProfileId(activePromptProfileId);
    }
  }, [activePromptProfileId, promptProfiles]);
  const [feedbackLang, setFeedbackLang] = useState("vi");
  const [studentNames, setStudentNames] = useState("");
  const [extraInstructions, setExtraInstructions] = useState("");

  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [progressStage, setProgressStage] = useState("");
  const [progressPercent, setProgressPercent] = useState<number | null>(null);

  const [statusMsg, setStatusMsg] = useState(
    "Sẵn sàng. Chọn video bài nói, nêu yêu cầu hoặc đính kèm ảnh đề bài rồi bấm Chấm điểm."
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [resultDetail, setResultDetail] = useState<AssessmentDetail | null>(null);
  const [excelPath, setExcelPath] = useState<string | null>(null);

  async function loadImagesFromPaths(paths: string[]) {
    if (paths.length === 0) return;
    setErrorMsg("");
    try {
      const loaded = await Promise.all(paths.map((p) => api.loadImageFile(p)));
      setImages((prev) => [...prev, ...loaded]);
      setStatusMsg(`✅ Đã đính kèm thêm ${loaded.length} ảnh đề bài.`);
    } catch (e) {
      setErrorMsg(String(e));
    }
  }

  async function handlePickImages() {
    setErrorMsg("");
    const paths = await api.pickImageFiles();
    if (paths.length === 0) return;
    await loadImagesFromPaths(paths);
  }

  function removeImage(idx: number) {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  }

  useEffect(() => {
    function handleWindowPaste(e: ClipboardEvent) {
      if (busyTaskId !== null) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length === 0) return;
      e.preventDefault();
      setErrorMsg("");
      void Promise.all(imageFiles.map((f) => readClipboardImageFile(f)))
        .then((loaded) => {
          setImages((prev) => [...prev, ...loaded]);
          setStatusMsg(`✅ Đã dán ${loaded.length} ảnh đề bài từ clipboard.`);
        })
        .catch((err) => setErrorMsg(String(err)));
    }

    window.addEventListener("paste", handleWindowPaste);
    return () => window.removeEventListener("paste", handleWindowPaste);
  }, [busyTaskId]);

  function handleSelectAssignment(nextId: string) {
    setErrorMsg("");
    setSavePanelOpen(false);
    setSelectedAssignmentId(nextId);
    if (!nextId) {
      setAssignmentName("");
      return;
    }
    const found = gradingAssignments.find((a) => a.id === nextId);
    if (!found) return;
    setAssignmentName(found.name);
    setGradingMode(found.mode === "rubric" ? "rubric" : "flexible");
    if (found.rubric_id && rubrics.some((r) => r.id === found.rubric_id)) {
      setRubricId(found.rubric_id);
    }
    setFlexibleMaxScore(found.max_score > 0 ? found.max_score : 10);
    setFlexibleRoundingStep(
      typeof found.rounding_step === "number" && found.rounding_step > 0
        ? String(found.rounding_step)
        : ""
    );
    setExtraInstructions(found.requirements ?? "");
    if (found.task_type) setTaskType(found.task_type);
    if (found.feedback_lang) setFeedbackLang(found.feedback_lang);
    if (
      found.prompt_profile_id &&
      promptProfiles.some((p) => p.id === found.prompt_profile_id)
    ) {
      setPromptProfileId(found.prompt_profile_id);
    }
    setImages(found.images ?? []);
    setStatusMsg(
      `✅ Đã nạp đợt chấm "${found.name}". Chỉ cần đổi video tiếp theo và bấm Chấm điểm.`
    );
  }

  function handleOpenSavePanel() {
    setErrorMsg("");
    if (savePanelOpen) {
      setSavePanelOpen(false);
      return;
    }
    const existing = gradingAssignments.find(
      (a) => a.id === selectedAssignmentId
    );
    setSaveNameInput(existing?.name || assignmentName || "");
    setSavePanelOpen(true);
  }

  async function handleSaveAssignment(asNew: boolean) {
    const cleanName = saveNameInput.trim();
    if (!cleanName) {
      setErrorMsg("Hãy nhập tên cho đợt chấm / đề bài trước khi lưu.");
      return;
    }
    setErrorMsg("");
    setSavingAssignment(true);
    try {
      const targetId =
        !asNew && selectedAssignmentId
          ? selectedAssignmentId
          : `${slugifyRubricId(cleanName)}_${Date.now().toString().slice(-4)}`;
      const payload: GradingAssignment = {
        id: targetId,
        name: cleanName,
        mode: gradingMode,
        rubric_id: gradingMode === "rubric" ? rubricId : null,
        max_score:
          Number.isFinite(flexibleMaxScore) && flexibleMaxScore > 0
            ? flexibleMaxScore
            : 10,
        rounding_step: flexibleRoundingStep ? Number(flexibleRoundingStep) : null,
        requirements: extraInstructions,
        task_type: taskType,
        feedback_lang: feedbackLang,
        prompt_profile_id: promptProfileId || null,
        images,
      };
      const updated = await api.saveGradingAssignment(payload);
      onAssignmentsChanged(updated);
      setSelectedAssignmentId(targetId);
      setAssignmentName(cleanName);
      setSavePanelOpen(false);
      setStatusMsg(
        `✅ Đã lưu đợt chấm "${cleanName}" (${images.length} ảnh đề). Các video sau chỉ cần đổi video rồi bấm Chấm điểm.`
      );
    } catch (e) {
      setErrorMsg(String(e));
    } finally {
      setSavingAssignment(false);
    }
  }

  useEffect(() => {
    if (!externalSelectedAssignmentId) return;
    handleSelectAssignment(externalSelectedAssignmentId);
    onExternalAssignmentConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSelectedAssignmentId]);

  function appendQuickRequirement(snippet: string) {
    setExtraInstructions((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return snippet;
      if (trimmed.includes(snippet)) return prev;
      return `${trimmed}\n${snippet}`;
    });
  }

  async function loadVideoFromPath(path: string) {
    setErrorMsg("");
    try {
      const info = await api.inspectFile(path);
      setVideoInfo(info);
      setOrigFileInfo(info);
      setStatusMsg(`Đã chọn video: ${info.name} (${info.size_mb.toFixed(2)} MB).`);
    } catch (e) {
      setErrorMsg(String(e));
    }
  }

  async function handlePickVideo() {
    setErrorMsg("");
    const path = await api.pickVideoFile();
    if (!path) return;
    await loadVideoFromPath(path);
  }

  const { isDraggingOver: isVideoDragging } = useFileDrop({
    targetRef: videoDropRef,
    disabled: busyTaskId !== null,
    acceptedExtensions: VIDEO_EXTENSIONS,
    onDropFiles: (paths) => {
      if (paths[0]) void loadVideoFromPath(paths[0]);
    },
    onRejected: (msg) => setErrorMsg(msg),
  });

  const { isDraggingOver: isImageDragging } = useFileDrop({
    targetRef: imageDropRef,
    disabled: busyTaskId !== null,
    acceptedExtensions: IMAGE_EXTENSIONS,
    onDropFiles: (paths) => {
      void loadImagesFromPaths(paths);
    },
    onRejected: (msg) => setErrorMsg(msg),
  });

  async function handleCompressInline() {
    const source = origFileInfo ?? videoInfo;
    if (!source) {
      setErrorMsg("Hãy chọn video trước khi nén.");
      return;
    }
    setErrorMsg("");
    const taskId = `compress_${Date.now()}`;
    setCompressing(true);
    setBusyTaskId(taskId);
    setProgressStage("Đang chuẩn bị nén video...");
    setProgressPercent(0);

    const unlisten = await api.listenProgress(taskId, (p) => {
      setProgressStage(p.stage);
      setProgressPercent(p.percent);
    });

    try {
      const outDirOverride = hasCustomExportDir
        ? exportDir
        : getParentDir(source.path) || undefined;
      const out = await api.compressVideo({
        taskId,
        videoPath: source.path,
        preset: compressPreset,
        outDirOverride,
      });
      const newInfo = await api.inspectFile(out.output_path);
      setVideoInfo(newInfo);
      const savedPct =
        source.size_mb > 0
          ? ((1 - out.size_mb / source.size_mb) * 100).toFixed(1)
          : "0";
      setStatusMsg(
        `✅ Đã nén xong: ${out.file_name} (${out.size_mb.toFixed(2)} MB — giảm ${savedPct}% từ ${source.size_mb.toFixed(2)} MB). Sẵn sàng chấm bài!`
      );
    } catch (e) {
      setErrorMsg(String(e));
    } finally {
      unlisten();
      setCompressing(false);
      setBusyTaskId(null);
    }
  }

  async function handleChooseExportDir() {
    setErrorMsg("");
    const dir = await api.pickFolder("Chọn thư mục lưu kết quả mặc định");
    if (!dir) return;
    try {
      const updated = await api.saveSettings({ export_dir: dir });
      onBootstrapUpdated(updated);
      setStatusMsg(`✅ Đã lưu thư mục xuất mặc định: ${updated.export_dir}`);
    } catch (e) {
      setErrorMsg(String(e));
    }
  }

  async function handleGrade() {
    if (!videoInfo) {
      setErrorMsg("Chưa chọn video bài nói.");
      return;
    }
    if (
      gradingMode === "flexible" &&
      !extraInstructions.trim() &&
      images.length === 0
    ) {
      setErrorMsg(
        "Chế độ chấm linh hoạt cần nhập yêu cầu chấm hoặc đính kèm ít nhất 1 ảnh đề bài."
      );
      return;
    }
    setErrorMsg("");
    const taskId = `grade_${Date.now()}`;
    setBusyTaskId(taskId);
    setProgressStage("Đang kết nối Gemini...");
    setProgressPercent(2);

    const unlisten = await api.listenProgress(taskId, (p) => {
      setProgressStage(p.stage);
      setProgressPercent(p.percent);
    });

    try {
      const resp = await api.gradeVideo({
        task_id: taskId,
        api_key: apiKeyInput.trim() || undefined,
        video_path: videoInfo.path,
        rubric_id: rubricId,
        task_type: taskType,
        feedback_lang: feedbackLang,
        model,
        student_names_raw: studentNames,
        extra_instructions: extraInstructions,
        media_resolution: mediaResolution,
        prompt_profile_id: promptProfileId,
        grading_mode: gradingMode,
        assignment_name:
          gradingMode === "flexible"
            ? assignmentName.trim() || undefined
            : undefined,
        flexible_max_score:
          gradingMode === "flexible" ? flexibleMaxScore : undefined,
        flexible_rounding_step:
          gradingMode === "flexible"
            ? flexibleRoundingStep
              ? Number(flexibleRoundingStep)
              : null
            : undefined,
        images,
      });
      setResultDetail(resp.detail);
      setExcelPath(resp.excel_path);
      setStatusMsg(
        `✅ Đã chấm ${resp.detail.students.length} học sinh.${
          resp.reused_upload_cache
            ? " (Dùng lại video đã tải trên Gemini — siêu nhanh)"
            : ""
        } ${
          gradingMode === "flexible"
            ? "Yêu cầu & ảnh đề được giữ nguyên — chỉ cần chọn video tiếp theo để chấm tiếp cả đợt."
            : "Đổi rubric / loại bài / ngôn ngữ rồi bấm Chấm điểm lại sẽ không cần upload lại video."
        }`
      );
    } catch (e) {
      setErrorMsg(String(e));
    } finally {
      unlisten();
      setBusyTaskId(null);
    }
  }

  async function handleCancel() {
    if (!busyTaskId) return;
    await api.cancelTask(busyTaskId);
  }

  function handleSeek(ts: string) {
    const secs = parseTimestampToSeconds(ts);
    if (secs !== null && videoRef.current) {
      videoRef.current.currentTime = secs;
      void videoRef.current.play();
    }
  }

  async function handleOpenPromptPreview() {
    setPromptPreviewOpen(true);
    setPromptPreviewLoading(true);
    setPromptPreviewErr("");
    try {
      const parts = await api.previewGradingPrompt({
        profileId: promptProfileId || undefined,
        rubricId: gradingMode === "rubric" ? rubricId : undefined,
        gradingMode,
        flexibleMaxScore,
        flexibleRoundingStep: flexibleRoundingStep
          ? Number(flexibleRoundingStep)
          : null,
        taskType,
        feedbackLang,
        studentNamesRaw: studentNames,
        extraInstructions,
      });
      setPromptPreviewData(parts);
    } catch (e) {
      setPromptPreviewErr(String(e));
    } finally {
      setPromptPreviewLoading(false);
    }
  }

  async function handleCopyPromptText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép ${label}.`);
    } catch {
      toast.error("Không thể sao chép vào clipboard.");
    }
  }

  function handleGradeNextVideo() {
    setVideoInfo(null);
    setOrigFileInfo(null);
    setStudentNames("");
    setResultDetail(null);
    setExcelPath(null);
    setErrorMsg("");
    setStatusMsg("Sẵn sàng chấm video tiếp theo — đề bài & tiêu chí vẫn được giữ nguyên.");
    void handlePickVideo();
  }

  useEffect(() => {
    if (!promptPreviewOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPromptPreviewOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [promptPreviewOpen]);

  const gradeActionRef = useRef(handleGrade);
  gradeActionRef.current = handleGrade;

  useEffect(() => {
    if (!isActiveTab) return;
    function onKeyDown(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key === "Enter" &&
        videoInfo &&
        busyTaskId === null &&
        !promptPreviewOpen
      ) {
        e.preventDefault();
        void gradeActionRef.current();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isActiveTab, videoInfo, busyTaskId, promptPreviewOpen]);

  const activeRubricName =
    rubrics.find((r) => r.id === rubricId)?.name ?? rubricId;
  const hasTopicReady =
    gradingMode === "rubric" ||
    extraInstructions.trim().length > 0 ||
    images.length > 0 ||
    Boolean(selectedAssignmentId);
  const readinessSummary =
    gradingMode === "flexible"
      ? `Thang ${formatScoreNum(flexibleMaxScore)}đ${
          images.length > 0 ? ` · ${images.length} ảnh đề` : ""
        }`
      : `Rubric: ${activeRubricName}`;

  return (
    <div className="space-y-3">
      {!hasApiKey && (
        <div
          role="region"
          aria-label="Hướng dẫn kết nối Gemini API Key"
          className="esg-animate-fade flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-soft/80 px-4 py-3.5 shadow-2xs"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning-border bg-card text-warning-text">
              <KeyRound className="h-4 w-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-xs font-bold text-warning-strong">
                Chưa kết nối Gemini API Key
              </h3>
              <p className="text-xs leading-relaxed text-ink-secondary">
                Bước 1: Lấy key miễn phí tại{" "}
                <span className="font-mono font-semibold text-ink">
                  aistudio.google.com
                </span>
                . Bước 2: Dán key vào thanh cấu hình nhanh hoặc lưu cố định trong Cài đặt trước khi chấm bài.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="xs"
              leftIcon={<KeyRound className="h-3.5 w-3.5" />}
              onClick={onOpenQuickConfig}
            >
              Nhập nhanh API Key
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={onOpenSettings}
            >
              Mở Cài đặt hệ thống
            </Button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-4 md:grid-cols-12">
        {/* Left column: Clear 3-step linear grading workflow */}
        <div className="space-y-3.5 md:col-span-5 xl:col-span-5">
          {/* Step 1: Topic, Criteria & Exam Images */}
          <div className="esg-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-inverse">
                  1
                </span>
                <h2 className="text-sm font-bold text-ink">
                  Đề bài &amp; Tiêu chí chấm
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleOpenPromptPreview()}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-secondary hover:border-accent-border-strong hover:bg-accent-soft hover:text-accent-text"
                  title="Xem trước toàn bộ câu lệnh (Prompt) sẽ gửi cho Gemini"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Xem trước Prompt
                </button>
                <button
                  type="button"
                  onClick={handleOpenSavePanel}
                  disabled={busyTaskId !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-text hover:bg-accent-soft-hover disabled:opacity-50"
                  title="Lưu đề bài, thang điểm và ảnh đề để dùng lại cho nhiều video"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  {selectedAssignmentId ? "Cập nhật đề" : "Lưu đề"}
                </button>
              </div>
            </div>

            {/* Saved Assignment Quick Selector */}
            <div className="rounded-lg border border-line bg-subtle/70 p-2.5">
              <div className="flex items-center gap-1.5">
                <SelectField
                  value={selectedAssignmentId}
                  onChange={handleSelectAssignment}
                  disabled={busyTaskId !== null}
                  options={[
                    { value: "", label: "— Soạn đề mới / Chấm lẻ —" },
                    ...gradingAssignments.map((a) => ({
                      value: a.id,
                      label: a.name,
                      badge: `${
                        a.mode === "flexible"
                          ? `Thang ${formatScoreNum(a.max_score)}đ`
                          : "Rubric"
                      }${a.images.length > 0 ? ` · ${a.images.length} ảnh` : ""}`,
                    })),
                  ]}
                  size="xs"
                  className="min-w-0 flex-1"
                  ariaLabel="Chọn nhanh đề bài đã lưu"
                />
                {onOpenAssignmentsManager && (
                  <button
                    type="button"
                    onClick={onOpenAssignmentsManager}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-card px-2 py-1.5 text-[11px] font-semibold text-ink-secondary hover:bg-hover"
                    title="Mở trang quản lý Đề chấm lẻ"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5 text-accent-text" />
                    Quản lý
                  </button>
                )}
              </div>

              {savePanelOpen && (
                <div className="mt-2 space-y-2 rounded-lg border border-accent-border bg-card p-2.5">
                  <label className="block text-[11px] font-semibold text-ink-secondary">
                    Tên đề bài / đợt chấm
                  </label>
                  <input
                    type="text"
                    value={saveNameInput}
                    onChange={(e) => setSaveNameInput(e.target.value)}
                    placeholder="VD: Lớp 8A - Speaking Unit 5"
                    className="esg-input w-full px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedAssignmentId ? (
                      <>
                        <button
                          type="button"
                          disabled={savingAssignment}
                          onClick={() => void handleSaveAssignment(false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-inverse hover:bg-accent-hover disabled:opacity-50"
                        >
                          <Save className="h-3 w-3" />
                          Cập nhật đề này
                        </button>
                        <button
                          type="button"
                          disabled={savingAssignment}
                          onClick={() => void handleSaveAssignment(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-text hover:bg-accent-soft-hover disabled:opacity-50"
                        >
                          Lưu thành đề mới
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={savingAssignment}
                        onClick={() => void handleSaveAssignment(true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-inverse hover:bg-accent-hover disabled:opacity-50"
                      >
                        <Save className="h-3 w-3" />
                        Lưu đề
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSavePanelOpen(false)}
                      className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:bg-hover"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mode Toggle: Flexible vs Standard Rubric */}
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-muted p-1">
              <button
                type="button"
                onClick={() => setGradingMode("flexible")}
                disabled={busyTaskId !== null}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                  gradingMode === "flexible"
                    ? "bg-card text-accent-text shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Chấm theo đề bài
              </button>
              <button
                type="button"
                onClick={() => setGradingMode("rubric")}
                disabled={busyTaskId !== null}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                  gradingMode === "rubric"
                    ? "bg-card text-accent-text shadow-xs"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                Dùng Rubric chuẩn
              </button>
            </div>

            {gradingMode === "flexible" ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-7">
                    <label className="block text-[11px] font-semibold text-ink-secondary">
                      Thang điểm tổng
                    </label>
                    <div className="mt-1 flex items-center gap-1">
                      {FLEX_SCALE_PRESETS.map((sc) => {
                        const active = Math.abs(flexibleMaxScore - sc) < 1e-6;
                        return (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => setFlexibleMaxScore(sc)}
                            className={`rounded-md border px-2 py-1 text-xs font-semibold transition ${
                              active
                                ? "border-accent bg-accent-soft text-accent-text"
                                : "border-line bg-card text-ink-secondary hover:bg-hover"
                            }`}
                          >
                            {sc}
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min="1"
                        step="0.5"
                        value={flexibleMaxScore}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (Number.isFinite(val) && val > 0) {
                            setFlexibleMaxScore(val);
                          }
                        }}
                        aria-label="Thang điểm tối đa tùy chỉnh"
                        className="esg-input min-w-0 flex-1 px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                  <div className="col-span-5">
                    <label className="block text-[11px] font-semibold text-ink-secondary">
                      Làm tròn
                    </label>
                    <SelectField
                      value={flexibleRoundingStep}
                      onChange={setFlexibleRoundingStep}
                      options={FLEX_ROUNDING_OPTIONS}
                      size="xs"
                      className="mt-1 w-full"
                      ariaLabel="Bước làm tròn điểm"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-ink-secondary">
                      Yêu cầu chấm &amp; Nội dung đề bài
                    </label>
                    {extraInstructions.trim() && (
                      <button
                        type="button"
                        onClick={() => setExtraInstructions("")}
                        className="text-[11px] font-medium text-ink-subtle hover:text-danger-text"
                      >
                        Xóa chữ
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={extraInstructions}
                    onChange={(e) => setExtraInstructions(e.target.value)}
                    placeholder="VD: Chấm bài nói Unit 5 theo đề trong ảnh. Trả lời đủ 4 câu hỏi (4đ), phát âm & trôi chảy (3đ), từ vựng & ngữ pháp (3đ)."
                    className="esg-input mt-1 w-full px-2.5 py-2 text-xs leading-relaxed"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {QUICK_REQUIREMENT_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => appendQuickRequirement(chip.text)}
                        className="rounded-full border border-line bg-subtle px-2 py-0.5 text-[10px] font-medium text-ink-secondary hover:border-accent-border-strong hover:bg-accent-soft hover:text-accent-text"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    Chọn Rubric chuẩn
                  </label>
                  <SelectField
                    value={rubricId}
                    onChange={setRubricId}
                    options={rubrics.map((r) => ({
                      value: r.id,
                      label: r.name,
                      badge: r.is_builtin ? "Mặc định" : "Tùy chỉnh",
                    }))}
                    size="sm"
                    className="mt-1 w-full"
                    ariaLabel="Rubric tiêu chuẩn chấm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    Ghi chú thêm cho AI (tùy chọn)
                  </label>
                  <textarea
                    rows={2}
                    value={extraInstructions}
                    onChange={(e) => setExtraInstructions(e.target.value)}
                    placeholder="VD: chú trọng phát âm; bỏ qua phần chào hỏi..."
                    className="esg-input mt-1 w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            {/* Multimodal Exam / Prompt Images Dropzone */}
            <div
              ref={imageDropRef}
              className={`rounded-xl border border-dashed p-2.5 transition ${
                isImageDragging
                  ? "border-accent bg-accent-soft/40 ring-2 ring-accent/20"
                  : "border-line bg-subtle/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <ImagePlus className="h-3.5 w-3.5 text-accent-text" />
                  Ảnh đề bài / Tranh ({images.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded bg-card px-1.5 py-0.5 text-[10px] font-medium text-ink-muted ring-1 ring-line">
                    <ClipboardPaste className="h-2.5 w-2.5" />
                    Ctrl+V dán
                  </span>
                  <button
                    type="button"
                    onClick={() => void handlePickImages()}
                    disabled={busyTaskId !== null}
                    className="inline-flex items-center gap-1 rounded-md border border-accent-border bg-card px-2 py-0.5 text-[11px] font-semibold text-accent-text hover:bg-accent-soft disabled:opacity-50"
                  >
                    + Chọn ảnh
                  </button>
                </div>
              </div>

              {images.length === 0 ? (
                <p className="mt-1.5 text-[11px] text-ink-muted">
                  {isImageDragging
                    ? "Thả ảnh đề bài vào đây..."
                    : "Tùy chọn: chọn file, kéo thả hoặc bấm Ctrl+V để dán ảnh chụp đề bài / tranh."}
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {images.map((img, idx) => (
                    <div
                      key={`${img.name}-${idx}`}
                      className="group relative h-14 w-14 overflow-hidden rounded-lg border border-line bg-card shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewImage(img)}
                        className="block h-full w-full"
                        title={`Xem phóng to: ${img.name}`}
                      >
                        <img
                          src={`data:${img.mime_type};base64,${img.data_base64}`}
                          alt={img.name}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-overlay opacity-0 transition group-hover:opacity-100">
                          <ZoomIn className="h-4 w-4 text-inverse" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        disabled={busyTaskId !== null}
                        className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-media/75 text-inverse hover:bg-danger-hover"
                        title="Xóa ảnh này"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Collapsible Advanced Options */}
            <div className="border-t border-line-subtle pt-2">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left text-xs font-semibold text-ink-muted hover:text-accent-text"
              >
                <span>
                  Tùy chọn nâng cao ({TASK_LABELS[taskType] ?? taskType} ·{" "}
                  {LANG_LABELS[feedbackLang] ?? feedbackLang})
                </span>
                {advancedOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              {advancedOpen && (
                <div className="mt-2.5 space-y-2.5 rounded-xl border border-line bg-subtle/50 p-3">
                  {gradingMode === "flexible" && (
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary">
                        Tên đề hiển thị trong Lịch sử &amp; Excel
                      </label>
                      <input
                        type="text"
                        value={assignmentName}
                        onChange={(e) => setAssignmentName(e.target.value)}
                        disabled={busyTaskId !== null}
                        placeholder={`Mặc định: Chấm linh hoạt (Thang ${formatScoreNum(flexibleMaxScore)})`}
                        className="esg-input mt-1 w-full px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}

                  {promptProfiles.length > 0 && (
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary">
                        Hồ sơ Prompt
                      </label>
                      <SelectField
                        value={promptProfileId}
                        onChange={setPromptProfileId}
                        options={promptProfiles.map((p) => ({
                          value: p.id,
                          label: p.name,
                          badge:
                            p.id === activePromptProfileId
                              ? "Mặc định"
                              : p.strictness === "strict"
                                ? "Khắt khe"
                                : p.strictness === "encouraging"
                                  ? "Khuyến khích"
                                  : "Tiêu chuẩn",
                        }))}
                        size="xs"
                        className="mt-1 w-full"
                        ariaLabel="Chọn hồ sơ Prompt"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary">
                        Loại bài nói
                      </label>
                      <SelectField
                        value={taskType}
                        onChange={setTaskType}
                        options={Object.entries(TASK_LABELS).map(([k, label]) => ({
                          value: k,
                          label,
                        }))}
                        size="xs"
                        className="mt-1 w-full"
                        ariaLabel="Loại bài nói"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-ink-secondary">
                        Ngôn ngữ nhận xét
                      </label>
                      <SelectField
                        value={feedbackLang}
                        onChange={setFeedbackLang}
                        options={Object.entries(LANG_LABELS).map(([k, label]) => ({
                          value: k,
                          label,
                        }))}
                        size="xs"
                        className="mt-1 w-full"
                        ariaLabel="Ngôn ngữ nhận xét"
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-line bg-card px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-ink-secondary">
                        Thư mục lưu Excel
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleChooseExportDir()}
                        disabled={busyTaskId !== null}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-secondary hover:bg-hover disabled:opacity-50"
                      >
                        <FolderOpen className="h-3 w-3" />
                        Đổi thư mục...
                      </button>
                    </div>
                    <div
                      className="mt-1 truncate text-[11px] text-ink-muted"
                      title={exportDir}
                    >
                      <code>{exportDir}</code>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Student Video & Name */}
          <div
            ref={videoDropRef}
            className={`esg-card p-4 transition ${
              isVideoDragging ? "border-accent ring-2 ring-accent/30" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-inverse">
                  2
                </span>
                <h2 className="text-sm font-bold text-ink">
                  Video bài nói &amp; Học sinh
                </h2>
              </div>
              <button
                type="button"
                onClick={handlePickVideo}
                disabled={busyTaskId !== null}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent-text hover:bg-accent-soft-hover disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {videoInfo ? "Đổi video" : "Chọn video"}
              </button>
            </div>

            {videoInfo ? (
              <div className="mt-3 space-y-2">
                <LocalMediaPlayer
                  ref={videoRef}
                  path={videoInfo.path}
                  kind="video"
                />
                <div className="flex items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-1.5 text-xs text-ink-secondary">
                  <span className="truncate font-medium" title={videoInfo.path}>
                    {videoInfo.name}
                  </span>
                  <span className="shrink-0 font-semibold text-accent-text">
                    {videoInfo.size_mb.toFixed(2)} MB
                    {origFileInfo &&
                      origFileInfo.path !== videoInfo.path &&
                      origFileInfo.size_mb > 0 && (
                        <span className="ml-1 text-success-text">
                          (-
                          {(
                            (1 - videoInfo.size_mb / origFileInfo.size_mb) *
                            100
                          ).toFixed(0)}
                          %)
                        </span>
                      )}
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handlePickVideo}
                className="mt-3 flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-subtle/70 px-4 py-5 text-center hover:border-accent-border-strong hover:bg-accent-soft/30"
              >
                <FileVideo className="h-6 w-6 text-ink-subtle" />
                <span className="mt-1.5 text-xs font-semibold text-ink-secondary">
                  {isVideoDragging
                    ? "Thả video vào đây ngay..."
                    : "Kéo thả hoặc bấm để chọn video (.mp4, .mov, .webm...)"}
                </span>
                <span className="mt-0.5 text-[11px] text-ink-subtle">
                  Hỗ trợ tối đa 2GB
                </span>
              </button>
            )}

            <div className="mt-3">
              <label className="block text-xs font-semibold text-ink-secondary">
                Tên học sinh (tùy chọn)
              </label>
              <input
                type="text"
                value={studentNames}
                onChange={(e) => setStudentNames(e.target.value)}
                placeholder="VD: An, Bình — để trống nếu muốn AI tự nhận diện"
                className="esg-input mt-1 w-full px-3 py-2 text-xs"
              />
            </div>

            {/* Optional video compression */}
            <div className="mt-3 border-t border-line-subtle pt-2.5">
              <button
                type="button"
                onClick={() => setCompressOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left text-xs font-semibold text-ink-muted hover:text-accent-text"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Minimize2 className="h-3.5 w-3.5" />
                  Giảm dung lượng video nếu file nặng (tùy chọn)
                  {videoInfo && videoInfo.size_mb > 50 && (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-bold text-warning-text">
                      Khuyên dùng
                    </span>
                  )}
                </span>
                {compressOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              {compressOpen && (
                <div className="mt-2 space-y-2 rounded-lg bg-subtle p-2.5">
                  {!ffmpegAvailable && (
                    <Alert tone="warning">
                      Chưa tìm thấy ffmpeg. Hãy cài ffmpeg hoặc cấu hình trong tab Cài đặt.
                    </Alert>
                  )}
                  <SelectField
                    value={compressPreset}
                    onChange={setCompressPreset}
                    options={videoPresets.map((p) => ({
                      value: p.key,
                      label: p.label,
                    }))}
                    size="xs"
                    ariaLabel="Mức nén video"
                  />
                  <button
                    type="button"
                    onClick={handleCompressInline}
                    disabled={!videoInfo || compressing || busyTaskId !== null || !ffmpegAvailable}
                    className="w-full rounded-lg border border-accent-border bg-card px-3 py-1.5 text-xs font-semibold text-accent-text hover:bg-accent-soft disabled:opacity-50"
                  >
                    {compressing ? "Đang nén video..." : "Thực hiện nén từ file gốc"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Step 3: Grade Summary & Primary Action */}
          <div className="esg-card space-y-2.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-inverse">
                  3
                </span>
                <h2 className="text-sm font-bold text-ink">Chấm bài</h2>
              </div>
              <span className="truncate text-[11px] font-medium text-ink-muted">
                {readinessSummary}
              </span>
            </div>

            <div className="rounded-lg bg-subtle px-3 py-2 text-xs text-ink-secondary">
              {!hasApiKey ? (
                <span className="font-medium text-warning-text">
                  Cần nhập Gemini API Key trước khi chấm bài.
                </span>
              ) : !videoInfo ? (
                <span>Hãy chọn video bài nói ở Bước 2 để bắt đầu.</span>
              ) : (
                <span>
                  Sẵn sàng chấm{" "}
                  <strong className="text-ink">{videoInfo.name}</strong> ({readinessSummary}).
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleGrade}
              disabled={!videoInfo || busyTaskId !== null}
              title="Bắt đầu chấm bài (Ctrl+Enter)"
              className="esg-btn-primary inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" />
              {busyTaskId && !compressing ? "Đang chấm bài..." : "Chấm điểm bằng AI"}
            </button>

            {resultDetail && (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                disabled={busyTaskId !== null}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                onClick={handleGradeNextVideo}
              >
                Chấm video tiếp theo (giữ nguyên đề)
              </Button>
            )}
          </div>
        </div>

        {/* Right column: Status, Progress, Results or Interactive Checklist */}
        <div className="space-y-3 md:sticky md:top-16 md:col-span-7 xl:col-span-7">
          {busyTaskId && (
            <ProgressPanel
              stage={progressStage}
              percent={progressPercent}
              onCancel={handleCancel}
            />
          )}

          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          {!errorMsg && statusMsg && (
            <div className="rounded-xl border border-line bg-card px-4 py-2.5 text-xs text-ink-secondary">
              {statusMsg}
            </div>
          )}

          {resultDetail ? (
            <ResultView
              detail={resultDetail}
              excelPath={excelPath}
              onDetailUpdated={(updated) => setResultDetail(updated)}
              onSeekVideo={handleSeek}
            />
          ) : (
            <div className="esg-animate-fade rounded-2xl border border-line bg-card p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
                <div>
                  <h3 className="text-base font-bold text-ink">
                    Bảng kiểm tra trước khi chấm
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Hoàn thành các bước bên trái — hệ thống tự đánh dấu xanh khi sẵn sàng.
                  </p>
                </div>
                <Button
                  variant="soft"
                  size="xs"
                  leftIcon={<Eye className="h-3.5 w-3.5" />}
                  onClick={() => void handleOpenPromptPreview()}
                >
                  Xem trước Prompt gửi AI
                </Button>
              </div>

              <div className="mt-4 space-y-2.5">
                {[
                  {
                    step: "01",
                    done: hasApiKey,
                    title: "Kết nối Gemini API Key",
                    desc: hasApiKey
                      ? "Đã sẵn sàng kết nối Gemini AI."
                      : "Cần dán key miễn phí từ aistudio.google.com.",
                    action: !hasApiKey ? (
                      <Button
                        variant="primary"
                        size="xs"
                        onClick={onOpenQuickConfig}
                      >
                        Nhập API Key
                      </Button>
                    ) : null,
                  },
                  {
                    step: "02",
                    done: hasTopicReady,
                    title: "Thiết lập Đề bài / Rubric",
                    desc: `${readinessSummary} — có thể chỉnh ngay ở Bước 1 hoặc xem trước Prompt.`,
                    action: null,
                  },
                  {
                    step: "03",
                    done: Boolean(videoInfo),
                    title: "Chọn video bài nói",
                    desc: videoInfo
                      ? `Đã chọn: ${videoInfo.name} (${videoInfo.size_mb.toFixed(1)} MB)`
                      : "Kéo thả hoặc chọn file video học sinh ở Bước 2.",
                    action: !videoInfo ? (
                      <Button
                        variant="soft"
                        size="xs"
                        leftIcon={<Upload className="h-3.5 w-3.5" />}
                        onClick={() => void handlePickVideo()}
                      >
                        Chọn video
                      </Button>
                    ) : null,
                  },
                  {
                    step: "04",
                    done: false,
                    title: "Chấm điểm bằng AI & đối chiếu kết quả",
                    desc: "Bấm nút Chấm điểm bằng AI (hoặc Ctrl+Enter). Kết quả, dẫn chứng video và nút sửa điểm sẽ hiển thị tại đây.",
                    action:
                      hasApiKey && videoInfo && busyTaskId === null ? (
                        <Button
                          variant="primary"
                          size="xs"
                          leftIcon={<Rocket className="h-3.5 w-3.5" />}
                          onClick={() => void handleGrade()}
                        >
                          Chấm ngay
                        </Button>
                      ) : null,
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition ${
                      item.done
                        ? "border-success-border bg-success-soft/40"
                        : "border-line bg-subtle/50"
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                          item.done
                            ? "bg-success text-inverse"
                            : "bg-muted text-ink-muted"
                        }`}
                      >
                        {item.done ? <Check className="h-3.5 w-3.5" /> : item.step}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink">
                          {item.title}
                        </div>
                        <div className="mt-0.5 text-xs text-ink-muted">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                    {item.action && <div className="shrink-0">{item.action}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Prompt Preview Modal */}
      {promptPreviewOpen && (
        <div
          className="esg-animate-fade fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-xs"
          onClick={() => setPromptPreviewOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xem trước Prompt gửi AI"
            className="esg-animate-scale flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-line-subtle px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Eye className="h-4 w-4 text-accent-text" />
                  Xem trước Prompt sẽ gửi cho Gemini AI
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Kiểm tra lại hướng dẫn hệ thống và nội dung đề bài trước khi chấm ({readinessSummary}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPromptPreviewOpen(false)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-hover hover:text-ink"
                aria-label="Đóng xem trước Prompt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {promptPreviewLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs font-medium text-ink-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-text" />
                  Đang tạo bản xem trước Prompt...
                </div>
              ) : promptPreviewErr ? (
                <Alert tone="danger">{promptPreviewErr}</Alert>
              ) : promptPreviewData ? (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        System Instruction (Vai trò &amp; Quy tắc chấm)
                      </span>
                      <Button
                        variant="ghost"
                        size="xs"
                        leftIcon={<Copy className="h-3 w-3" />}
                        onClick={() =>
                          void handleCopyPromptText(
                            promptPreviewData.system_instruction,
                            "System Instruction"
                          )
                        }
                      >
                        Sao chép
                      </Button>
                    </div>
                    <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-subtle p-3 font-mono text-xs leading-relaxed text-ink-secondary">
                      {promptPreviewData.system_instruction}
                    </pre>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        User Prompt (Đề bài &amp; Yêu cầu cụ thể)
                      </span>
                      <Button
                        variant="ghost"
                        size="xs"
                        leftIcon={<Copy className="h-3 w-3" />}
                        onClick={() =>
                          void handleCopyPromptText(
                            promptPreviewData.user_prompt,
                            "User Prompt"
                          )
                        }
                      >
                        Sao chép
                      </Button>
                    </div>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-subtle p-3 font-mono text-xs leading-relaxed text-ink-secondary">
                      {promptPreviewData.user_prompt}
                    </pre>
                  </div>
                </>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle px-5 py-3">
              {promptPreviewData ? (
                <Button
                  variant="soft"
                  size="xs"
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  onClick={() =>
                    void handleCopyPromptText(
                      `=== SYSTEM INSTRUCTION ===\n${promptPreviewData.system_instruction}\n\n=== USER PROMPT ===\n${promptPreviewData.user_prompt}`,
                      "toàn bộ Prompt"
                    )
                  }
                >
                  Sao chép toàn bộ Prompt
                </Button>
              ) : (
                <span />
              )}
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setPromptPreviewOpen(false)}
              >
                Đóng
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview Lightbox Modal */}
      {previewImage && (
        <div
          className="esg-animate-fade fixed inset-0 z-50 flex items-center justify-center bg-media/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="esg-animate-scale relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-card p-2.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-2 pb-2">
              <span className="truncate text-xs font-semibold text-ink-secondary">
                {previewImage.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={`data:${previewImage.mime_type};base64,${previewImage.data_base64}`}
              alt={previewImage.name}
              className="max-h-[80vh] max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
