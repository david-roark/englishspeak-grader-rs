import { useEffect, useRef, useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  FileText,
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
import { GradingTranscriptPanel } from "../components/GradingTranscriptPanel";
import { LocalMediaPlayer } from "../components/LocalMediaPlayer";
import { ProgressPanel } from "../components/ProgressPanel";
import { ResultView } from "../components/ResultView";
import { SelectField } from "../components/SelectField";
import { VideoQueuePanel } from "../components/VideoQueuePanel";
import { Alert, Button, useToast } from "../components/ui";
import { api, LANG_LABELS, TASK_LABELS } from "../lib/api";
import {
  computeRetryBackoffSeconds,
  isCancelledError,
  isRateLimitError,
  isRetryableGradeError,
  MAX_AUTO_RETRIES,
  sleepWithAbort,
  type VideoQueueItem,
} from "../lib/queueHelpers";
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
  GenerateScriptResponse,
  GradingAssignment,
  MediaHandoffPayload,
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
  onSendToMediaTools?: (payload: MediaHandoffPayload) => void;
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
  onSendToMediaTools,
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
  const [customScaleOpen, setCustomScaleOpen] = useState(false);
  const [topicExpandedInResult, setTopicExpandedInResult] = useState(false);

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
  const [resultTab, setResultTab] = useState<"grading" | "script">("grading");
  const [scriptResult, setScriptResult] =
    useState<GenerateScriptResponse | null>(null);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [scriptVerbatimMode, setScriptVerbatimMode] = useState<
    "verbatim" | "clean"
  >("verbatim");
  const [scriptIncludeTranslation, setScriptIncludeTranslation] =
    useState(false);
  const [scriptIncludeGrammarNotes, setScriptIncludeGrammarNotes] =
    useState(false);

  // Multi-video queue & auto-batch state
  const [videoQueue, setVideoQueue] = useState<VideoQueueItem[]>([]);
  const [activeQueueIndex, setActiveQueueIndex] = useState<number>(-1);
  const [autoBatchRunning, setAutoBatchRunning] = useState(false);
  const [autoStatusText, setAutoStatusText] = useState("");
  const [interVideoDelaySecs, setInterVideoDelaySecs] = useState(5);
  const [exportingBatch, setExportingBatch] = useState(false);
  const autoBatchAbortRef = useRef<AbortController | null>(null);
  const busyTaskIdRef = useRef<string | null>(null);
  const videoQueueRef = useRef<VideoQueueItem[]>([]);
  videoQueueRef.current = videoQueue;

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

  function selectQueueItem(index: number, queueOverride?: VideoQueueItem[]) {
    const list = queueOverride ?? videoQueueRef.current;
    const item = list[index];
    if (!item) return;
    setActiveQueueIndex(index);
    setVideoInfo(item.file);
    setOrigFileInfo(item.file);
    setStudentNames(item.studentNames);
    setResultDetail(item.detail ?? null);
    setExcelPath(item.excelPath ?? null);
    setScriptResult(item.scriptResult ?? null);
    setResultTab("grading");
    setErrorMsg(item.error ?? "");
  }

  function updateStudentNamesWithQueue(val: string) {
    setStudentNames(val);
    if (activeQueueIndex >= 0) {
      setVideoQueue((prev) =>
        prev.map((it, idx) =>
          idx === activeQueueIndex ? { ...it, studentNames: val } : it
        )
      );
    }
  }

  async function addVideosToQueue(
    paths: string[],
    replaceIfSinglePending = false
  ) {
    if (paths.length === 0) return;
    setErrorMsg("");
    try {
      const infos = await Promise.all(paths.map((p) => api.inspectFile(p)));
      const current = videoQueueRef.current;
      const shouldReplace =
        replaceIfSinglePending &&
        current.length <= 1 &&
        (current.length === 0 || !current[0].detail);

      const baseList = shouldReplace ? [] : current;
      const existingPaths = new Set(baseList.map((it) => it.file.path));
      const newItems: VideoQueueItem[] = infos
        .filter((info) => !existingPaths.has(info.path))
        .map((info, i) => ({
          id: `q_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          file: info,
          studentNames: "",
          status: "pending",
          attempts: 0,
        }));

      if (newItems.length === 0) {
        toast.info("Các video này đã có trong hàng đợi.");
        return;
      }

      const nextQueue = [...baseList, ...newItems];
      setVideoQueue(nextQueue);

      if (baseList.length === 0 || activeQueueIndex < 0) {
        selectQueueItem(0, nextQueue);
      }

      if (nextQueue.length === 1) {
        setStatusMsg(
          `Đã chọn video: ${nextQueue[0].file.name} (${nextQueue[0].file.size_mb.toFixed(2)} MB).`
        );
      } else {
        setStatusMsg(
          `Đã thêm ${newItems.length} video vào hàng đợi (tổng ${nextQueue.length} video).`
        );
      }
    } catch (e) {
      setErrorMsg(String(e));
    }
  }

  async function handlePickVideo(appendMode = false) {
    setErrorMsg("");
    const paths = await api.pickVideoFiles();
    if (!paths || paths.length === 0) return;
    await addVideosToQueue(paths, !appendMode);
  }

  function handleRemoveQueueItem(index: number) {
    const next = videoQueue.filter((_, i) => i !== index);
    setVideoQueue(next);
    if (next.length === 0) {
      setActiveQueueIndex(-1);
      setVideoInfo(null);
      setOrigFileInfo(null);
      setStudentNames("");
      setResultDetail(null);
      setScriptResult(null);
      setExcelPath(null);
      return;
    }
    const nextIdx =
      activeQueueIndex === index
        ? Math.min(index, next.length - 1)
        : activeQueueIndex > index
          ? activeQueueIndex - 1
          : activeQueueIndex;
    selectQueueItem(nextIdx, next);
  }

  function handleClearQueue() {
    setVideoQueue([]);
    setActiveQueueIndex(-1);
    setVideoInfo(null);
    setOrigFileInfo(null);
    setStudentNames("");
    setResultDetail(null);
    setScriptResult(null);
    setExcelPath(null);
    setErrorMsg("");
    setStatusMsg("Đã xóa hàng đợi video.");
  }

  const { isDraggingOver: isVideoDragging } = useFileDrop({
    targetRef: videoDropRef,
    disabled: busyTaskId !== null || autoBatchRunning,
    acceptedExtensions: VIDEO_EXTENSIONS,
    onDropFiles: (paths) => {
      if (paths.length > 0) void addVideosToQueue(paths, false);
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

  function updateQueueItem(
    index: number,
    patch: Partial<VideoQueueItem>
  ) {
    setVideoQueue((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it))
    );
  }

  async function gradeQueueItemAt(
    index: number,
    useAutoRetry: boolean,
    abortSignal?: AbortSignal
  ): Promise<"done" | "error" | "cancelled"> {
    const targetItem = videoQueueRef.current[index];
    if (!targetItem) return "error";

    if (
      gradingMode === "flexible" &&
      !extraInstructions.trim() &&
      images.length === 0
    ) {
      setErrorMsg(
        "Chế độ chấm linh hoạt cần nhập yêu cầu chấm hoặc đính kèm ít nhất 1 ảnh đề bài."
      );
      return "error";
    }

    setErrorMsg("");
    setResultTab("grading");

    let retryAttempt = 0;
    while (true) {
      if (abortSignal?.aborted) {
        updateQueueItem(index, { status: "cancelled" });
        return "cancelled";
      }

      const taskId = `grade_${Date.now()}_${index}`;
      busyTaskIdRef.current = taskId;
      setBusyTaskId(taskId);
      setProgressStage("Đang kết nối Gemini...");
      setProgressPercent(2);
      updateQueueItem(index, {
        status: "grading",
        attempts: retryAttempt + 1,
        error: undefined,
      });

      const unlisten = await api.listenProgress(taskId, (p) => {
        setProgressStage(p.stage);
        setProgressPercent(p.percent);
      });

      try {
        const resp = await api.gradeVideo({
          task_id: taskId,
          api_key: apiKeyInput.trim() || undefined,
          video_path: targetItem.file.path,
          rubric_id: rubricId,
          task_type: taskType,
          feedback_lang: feedbackLang,
          model,
          student_names_raw: targetItem.studentNames,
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

        updateQueueItem(index, {
          status: "done",
          detail: resp.detail,
          excelPath: resp.excel_path,
          error: undefined,
        });
        setResultDetail(resp.detail);
        setExcelPath(resp.excel_path);
        setStatusMsg(
          `✅ Đã chấm ${resp.detail.students.length} học sinh (${targetItem.file.name}).${
            resp.reused_upload_cache
              ? " (Dùng lại video đã tải trên Gemini — siêu nhanh)"
              : ""
          }`
        );
        return "done";
      } catch (e) {
        const errMsg = String(e);
        if (abortSignal?.aborted || isCancelledError(errMsg)) {
          updateQueueItem(index, {
            status: "cancelled",
            error: "Đã hủy bởi người dùng.",
          });
          setErrorMsg("Đã hủy chấm bài.");
          return "cancelled";
        }

        if (
          useAutoRetry &&
          retryAttempt < MAX_AUTO_RETRIES &&
          isRetryableGradeError(errMsg) &&
          abortSignal
        ) {
          retryAttempt += 1;
          const backoffSecs = computeRetryBackoffSeconds(
            retryAttempt,
            isRateLimitError(errMsg)
          );
          updateQueueItem(index, {
            status: "waiting",
            error: `Lỗi tạm thời — thử lại ${retryAttempt}/${MAX_AUTO_RETRIES} sau ${backoffSecs}s`,
          });
          const completedWait = await sleepWithAbort(
            backoffSecs,
            abortSignal,
            (rem) =>
              setAutoStatusText(
                `Gặp lỗi (${targetItem.file.name}) — tự động thử lại lần ${retryAttempt}/${MAX_AUTO_RETRIES} sau ${rem}s...`
              )
          );
          if (!completedWait) {
            updateQueueItem(index, {
              status: "cancelled",
              error: "Đã dừng tự động.",
            });
            return "cancelled";
          }
          continue;
        }

        updateQueueItem(index, {
          status: "error",
          error: errMsg,
        });
        setErrorMsg(errMsg);
        return "error";
      } finally {
        unlisten();
        busyTaskIdRef.current = null;
        setBusyTaskId(null);
      }
    }
  }

  async function handleGrade() {
    if (!videoInfo) {
      setErrorMsg("Chưa chọn video bài nói.");
      return;
    }
    const idx = activeQueueIndex >= 0 ? activeQueueIndex : 0;
    if (videoQueueRef.current.length === 0) {
      const seed: VideoQueueItem = {
        id: `q_${Date.now()}`,
        file: videoInfo,
        studentNames,
        status: "pending",
        attempts: 0,
      };
      videoQueueRef.current = [seed];
      setVideoQueue([seed]);
      setActiveQueueIndex(0);
    }
    await gradeQueueItemAt(idx, false);
  }

  async function handleStartAutoBatch() {
    if (autoBatchRunning || busyTaskId !== null) return;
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

    const pendingIndices = videoQueueRef.current
      .map((it, idx) => (it.status !== "done" ? idx : -1))
      .filter((idx) => idx >= 0);

    if (pendingIndices.length === 0) {
      toast.info("Tất cả video trong hàng đợi đã được chấm xong.");
      return;
    }

    const controller = new AbortController();
    autoBatchAbortRef.current = controller;
    setAutoBatchRunning(true);
    setErrorMsg("");

    let doneInRun = 0;
    for (let pos = 0; pos < pendingIndices.length; pos++) {
      if (controller.signal.aborted) break;
      const idx = pendingIndices[pos];
      selectQueueItem(idx);
      const item = videoQueueRef.current[idx];
      setAutoStatusText(
        `Đang chấm tự động (${pos + 1}/${pendingIndices.length}): ${item?.file.name ?? ""}`
      );

      const outcome = await gradeQueueItemAt(idx, true, controller.signal);
      if (outcome === "done") {
        doneInRun += 1;
      } else if (outcome === "cancelled") {
        break;
      }

      if (
        pos + 1 < pendingIndices.length &&
        interVideoDelaySecs > 0 &&
        !controller.signal.aborted
      ) {
        const nextIdx = pendingIndices[pos + 1];
        updateQueueItem(nextIdx, { status: "waiting" });
        const ok = await sleepWithAbort(
          interVideoDelaySecs,
          controller.signal,
          (rem) =>
            setAutoStatusText(
              `Nghỉ ${rem}s trước video tiếp theo (${pos + 2}/${pendingIndices.length}) để tránh rate limit...`
            )
        );
        if (!ok) {
          updateQueueItem(nextIdx, { status: "pending" });
          break;
        }
      }
    }

    autoBatchAbortRef.current = null;
    setAutoBatchRunning(false);
    setAutoStatusText("");
    if (controller.signal.aborted) {
      toast.info(`Đã dừng chạy tự động (đã chấm ${doneInRun} video).`);
    } else {
      toast.success(
        `Hoàn tất hàng đợi: ${doneInRun}/${pendingIndices.length} video chấm thành công.`
      );
    }
  }

  function handleStopAutoBatch() {
    autoBatchAbortRef.current?.abort();
    if (busyTaskIdRef.current) {
      void api.cancelTask(busyTaskIdRef.current);
    }
  }

  async function handleExportBatchExcel() {
    const doneIds = videoQueue
      .filter((it) => it.status === "done" && it.detail?.id)
      .map((it) => it.detail!.id);
    if (doneIds.length < 2) {
      toast.info("Cần ít nhất 2 bài đã chấm xong để xuất Excel tổng hợp.");
      return;
    }
    setExportingBatch(true);
    try {
      const outPath = await api.exportBatchExcel(doneIds);
      toast.success(`Đã xuất Excel tổng hợp (${doneIds.length} bài): ${outPath}`);
      void api.openLocalFile(outPath);
    } catch (e) {
      toast.error(`Xuất Excel thất bại: ${String(e)}`);
    } finally {
      setExportingBatch(false);
    }
  }

  async function handleCancel() {
    if (autoBatchRunning) {
      handleStopAutoBatch();
      return;
    }
    if (!busyTaskId) return;
    await api.cancelTask(busyTaskId);
  }

  async function handleGenerateScript() {
    if (!videoInfo) {
      setErrorMsg("Chưa chọn video bài nói.");
      return;
    }
    if (!ffmpegAvailable) {
      setErrorMsg("Cần có FFmpeg để tách âm thanh trước khi tạo Script.");
      return;
    }
    setErrorMsg("");
    setResultTab("script");
    const taskId = `grade_script_${Date.now()}`;
    setBusyTaskId(taskId);
    setGeneratingScript(true);
    setProgressStage("Đang chuẩn bị tách âm thanh tạo Script...");
    setProgressPercent(2);

    const unlisten = await api.listenProgress(taskId, (p) => {
      setProgressStage(p.stage);
      setProgressPercent(p.percent);
    });

    const interactionMode =
      taskType === "monologue" ||
      taskType === "interview" ||
      taskType === "pair" ||
      taskType === "group"
        ? taskType
        : "auto";

    try {
      const resp = await api.generateScript({
        task_id: taskId,
        api_key: apiKeyInput.trim() || undefined,
        input_path: videoInfo.path,
        model,
        mp3_preset: "balanced",
        enhance_speech: false,
        keep_mp3: false,
        interaction_mode: interactionMode,
        speaker_hints: studentNames.trim(),
        verbatim_mode: scriptVerbatimMode,
        include_translation: scriptIncludeTranslation,
        include_grammar_notes: scriptIncludeGrammarNotes,
        extra_instructions: "",
      });
      setScriptResult(resp);
      if (activeQueueIndex >= 0) {
        updateQueueItem(activeQueueIndex, { scriptResult: resp });
      }
      toast.success(
        `Đã tạo Script (${resp.transcript.segments.length} đoạn thoại).`
      );
    } catch (e) {
      setErrorMsg(String(e));
    } finally {
      unlisten();
      setGeneratingScript(false);
      setBusyTaskId(null);
    }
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
    if (
      activeQueueIndex >= 0 &&
      activeQueueIndex + 1 < videoQueue.length
    ) {
      const nextIdx = activeQueueIndex + 1;
      selectQueueItem(nextIdx);
      setStatusMsg(
        `Đã chuyển sang video ${nextIdx + 1}/${videoQueue.length}: ${videoQueue[nextIdx].file.name}`
      );
      return;
    }

    setVideoQueue([]);
    setActiveQueueIndex(-1);
    setVideoInfo(null);
    setOrigFileInfo(null);
    setStudentNames("");
    setResultDetail(null);
    setScriptResult(null);
    setResultTab("grading");
    setExcelPath(null);
    setErrorMsg("");
    setStatusMsg("Sẵn sàng chấm video tiếp theo — đề bài & tiêu chí vẫn được giữ nguyên.");
    void handlePickVideo(false);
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
  const isCustomScale =
    customScaleOpen ||
    !FLEX_SCALE_PRESETS.some((sc) => Math.abs(flexibleMaxScore - sc) < 1e-6);
  const readinessSummary =
    gradingMode === "flexible"
      ? `Thang ${formatScoreNum(flexibleMaxScore)}đ${
          images.length > 0 ? ` · ${images.length} ảnh đề` : ""
        }`
      : `Rubric: ${activeRubricName}`;
  const isResultViewMode =
    busyTaskId !== null || resultDetail !== null || autoBatchRunning;

  function renderStepOneCard() {
    return (
      <div className="esg-card space-y-4 p-5">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent-text">
              1
            </span>
            <h2 className="text-[15px] font-bold text-ink">
              Đề bài &amp; Tiêu chí chấm
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="xs"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={() => void handleOpenPromptPreview()}
              title="Xem trước toàn bộ câu lệnh (Prompt) sẽ gửi cho Gemini"
            >
              Xem Prompt
            </Button>
            <Button
              variant="ghost"
              size="xs"
              disabled={busyTaskId !== null}
              leftIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
              onClick={handleOpenSavePanel}
              title="Lưu đề bài, thang điểm và ảnh đề để dùng lại cho nhiều video"
            >
              {selectedAssignmentId ? "Cập nhật đề" : "Lưu đề"}
            </Button>
          </div>
        </div>

        {/* Saved Assignment Selector (Tonal well — no outer border clutter) */}
        <div className="rounded-xl bg-subtle/80 p-2.5">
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
              <Button
                variant="ghost"
                size="xs"
                onClick={onOpenAssignmentsManager}
                leftIcon={<BookmarkCheck className="h-3.5 w-3.5 text-ink-muted" />}
                title="Mở trang quản lý Đề chấm lẻ"
              >
                Quản lý
              </Button>
            )}
          </div>

          {savePanelOpen && (
            <div className="mt-2.5 space-y-2 rounded-lg bg-card p-3">
              <label className="block text-xs font-semibold text-ink-secondary">
                Tên đề bài / đợt chấm
              </label>
              <input
                type="text"
                value={saveNameInput}
                onChange={(e) => setSaveNameInput(e.target.value)}
                placeholder="VD: Lớp 8A - Speaking Unit 5"
                className="esg-input w-full px-3 py-2 text-sm"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedAssignmentId ? (
                  <>
                    <Button
                      variant="primary"
                      size="xs"
                      loading={savingAssignment}
                      leftIcon={<Save className="h-3 w-3" />}
                      onClick={() => void handleSaveAssignment(false)}
                    >
                      Cập nhật đề này
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={savingAssignment}
                      onClick={() => void handleSaveAssignment(true)}
                    >
                      Lưu thành đề mới
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="primary"
                    size="xs"
                    loading={savingAssignment}
                    leftIcon={<Save className="h-3 w-3" />}
                    onClick={() => void handleSaveAssignment(true)}
                  >
                    Lưu đề
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setSavePanelOpen(false)}
                >
                  Hủy
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Mode Toggle: Flexible vs Standard Rubric (Tonal segmented track) */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-subtle p-1">
          <button
            type="button"
            onClick={() => setGradingMode("flexible")}
            disabled={busyTaskId !== null}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              gradingMode === "flexible"
                ? "bg-card text-ink shadow-xs"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-accent-text" />
            Chấm theo đề bài
          </button>
          <button
            type="button"
            onClick={() => setGradingMode("rubric")}
            disabled={busyTaskId !== null}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              gradingMode === "rubric"
                ? "bg-card text-ink shadow-xs"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            Dùng Rubric chuẩn
          </button>
        </div>

        {gradingMode === "flexible" ? (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Thang điểm tổng
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {FLEX_SCALE_PRESETS.map((sc) => {
                    const active =
                      !customScaleOpen &&
                      Math.abs(flexibleMaxScore - sc) < 1e-6;
                    return (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => {
                          setCustomScaleOpen(false);
                          setFlexibleMaxScore(sc);
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "bg-accent text-inverse shadow-2xs"
                            : "bg-subtle text-ink-secondary hover:bg-hover hover:text-ink"
                        }`}
                      >
                        {sc}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCustomScaleOpen(true)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isCustomScale
                        ? "bg-accent text-inverse shadow-2xs"
                        : "bg-subtle text-ink-secondary hover:bg-hover hover:text-ink"
                    }`}
                  >
                    Khác
                  </button>
                  {isCustomScale && (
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
                      className="esg-input w-20 px-2.5 py-1.5 text-xs font-semibold"
                    />
                  )}
                </div>
              </div>

              <div className="min-w-[150px]">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Làm tròn điểm
                </label>
                <SelectField
                  value={flexibleRoundingStep}
                  onChange={setFlexibleRoundingStep}
                  options={FLEX_ROUNDING_OPTIONS}
                  size="xs"
                  className="mt-1.5 w-full"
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
                    className="text-xs font-medium text-ink-subtle hover:text-danger-text"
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
                className="esg-input mt-1.5 w-full px-3 py-2.5 text-sm leading-relaxed"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_REQUIREMENT_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => appendQuickRequirement(chip.text)}
                    className="rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary transition hover:bg-hover hover:text-ink"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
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
                className="mt-1.5 w-full"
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
                className="esg-input mt-1.5 w-full px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {/* Exam / Prompt Images Well (Tonal background — dashed border only during drag) */}
        <div
          ref={imageDropRef}
          className={`rounded-xl p-3 transition ${
            isImageDragging
              ? "border border-dashed border-accent bg-accent-soft/40"
              : "bg-subtle/75"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <ImagePlus className="h-3.5 w-3.5 text-ink-muted" />
              Ảnh đề bài / Tranh ({images.length})
            </span>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <ClipboardPaste className="h-3 w-3" />
                Ctrl+V để dán
              </span>
              <Button
                variant="secondary"
                size="xs"
                disabled={busyTaskId !== null}
                onClick={() => void handlePickImages()}
              >
                + Chọn ảnh
              </Button>
            </div>
          </div>

          {images.length === 0 ? (
            <p className="mt-1.5 text-xs text-ink-muted">
              {isImageDragging
                ? "Thả ảnh đề bài vào đây..."
                : "Tùy chọn: chọn file, kéo thả hoặc dán ảnh chụp đề bài cho AI đối chiếu."}
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {images.map((img, idx) => (
                <div
                  key={`${img.name}-${idx}`}
                  className="group relative h-14 w-14 overflow-hidden rounded-lg bg-card shadow-xs"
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
        <div className="border-t border-line-subtle pt-3">
          <button
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-medium text-ink-muted hover:text-ink"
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
            <div className="mt-3 space-y-3 rounded-xl bg-subtle/70 p-3.5">
              {gradingMode === "flexible" && (
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    Tên đề hiển thị trong Lịch sử &amp; Excel
                  </label>
                  <input
                    type="text"
                    value={assignmentName}
                    onChange={(e) => setAssignmentName(e.target.value)}
                    disabled={busyTaskId !== null}
                    placeholder={`Mặc định: Chấm linh hoạt (Thang ${formatScoreNum(flexibleMaxScore)})`}
                    className="esg-input mt-1.5 w-full px-3 py-2 text-xs"
                  />
                </div>
              )}

              {promptProfiles.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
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
                    className="mt-1.5 w-full"
                    ariaLabel="Chọn hồ sơ Prompt"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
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
                    className="mt-1.5 w-full"
                    ariaLabel="Loại bài nói"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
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
                    className="mt-1.5 w-full"
                    ariaLabel="Ngôn ngữ nhận xét"
                  />
                </div>
              </div>

              <div className="rounded-lg bg-card p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-secondary">
                    Thư mục lưu Excel
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={busyTaskId !== null}
                    leftIcon={<FolderOpen className="h-3 w-3" />}
                    onClick={() => void handleChooseExportDir()}
                  >
                    Đổi thư mục...
                  </Button>
                </div>
                <div
                  className="mt-1 truncate text-xs text-ink-muted"
                  title={exportDir}
                >
                  <code>{exportDir}</code>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hasApiKey && (
        <div
          role="region"
          aria-label="Hướng dẫn kết nối Gemini API Key"
          className="esg-animate-fade flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-soft/80 px-4 py-3.5"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-warning-text">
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
            <Button variant="secondary" size="xs" onClick={onOpenSettings}>
              Mở Cài đặt hệ thống
            </Button>
          </div>
        </div>
      )}

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      {!isResultViewMode ? (
        /* Pre-Grading State: Balanced 2-Column 50/50 Workspace (all fits above the fold) */
        <div className="grid items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6">{renderStepOneCard()}</div>

          <div
            ref={videoDropRef}
            className={`esg-card space-y-4 p-5 transition lg:col-span-6 ${
              isVideoDragging ? "border-accent ring-2 ring-accent/30" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent-text">
                  2
                </span>
                <h2 className="text-[15px] font-bold text-ink">
                  Video bài nói &amp; Chấm điểm
                </h2>
              </div>
              {videoInfo && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={busyTaskId !== null || autoBatchRunning}
                    leftIcon={<Upload className="h-3.5 w-3.5" />}
                    onClick={() => void handlePickVideo(false)}
                  >
                    Đổi video
                  </Button>
                </div>
              )}
            </div>

            {videoInfo ? (
              <div className="space-y-2.5">
                <LocalMediaPlayer
                  ref={videoRef}
                  path={videoInfo.path}
                  kind="video"
                />
                <div className="flex items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-2 text-xs text-ink-secondary">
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
                onClick={() => void handlePickVideo(false)}
                className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-subtle/60 px-5 py-10 text-center transition hover:border-accent-border-strong hover:bg-subtle"
              >
                <FileVideo className="h-8 w-8 text-ink-subtle" />
                <span className="mt-2.5 text-sm font-semibold text-ink">
                  {isVideoDragging
                    ? "Thả video vào đây ngay..."
                    : "Kéo thả hoặc bấm để chọn 1 hoặc nhiều video"}
                </span>
                <span className="mt-1 text-xs text-ink-muted">
                  Hỗ trợ .mp4, .mov, .webm... (chọn nhiều file để chấm theo hàng đợi)
                </span>
              </button>
            )}

            {videoQueue.length >= 2 && (
              <VideoQueuePanel
                items={videoQueue}
                activeIndex={activeQueueIndex}
                autoRunning={autoBatchRunning}
                autoStatusText={autoStatusText}
                delaySeconds={interVideoDelaySecs}
                onDelaySecondsChange={setInterVideoDelaySecs}
                isBusy={busyTaskId !== null}
                exportingBatch={exportingBatch}
                onSelectItem={(idx) => selectQueueItem(idx)}
                onUpdateItemStudentNames={(idx, name) => {
                  updateQueueItem(idx, { studentNames: name });
                  if (idx === activeQueueIndex) {
                    setStudentNames(name);
                  }
                }}
                onAddVideos={() => void handlePickVideo(true)}
                onRemoveItem={handleRemoveQueueItem}
                onClearQueue={handleClearQueue}
                onStartAutoBatch={() => void handleStartAutoBatch()}
                onStopAutoBatch={handleStopAutoBatch}
                onRetryItem={(idx) => {
                  selectQueueItem(idx);
                  void gradeQueueItemAt(idx, false);
                }}
                onExportBatchExcel={() => void handleExportBatchExcel()}
              />
            )}

            {videoQueue.length < 2 && (
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Tên học sinh (tùy chọn)
                </label>
                <input
                  type="text"
                  value={studentNames}
                  onChange={(e) => updateStudentNamesWithQueue(e.target.value)}
                  placeholder="VD: An, Bình — để trống nếu muốn AI tự nhận diện"
                  className="esg-input mt-1.5 w-full px-3 py-2.5 text-sm"
                />
              </div>
            )}

            {/* Optional Video Compression */}
            <div className="border-t border-line-subtle pt-3">
              <button
                type="button"
                onClick={() => setCompressOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left text-xs font-medium text-ink-muted hover:text-ink"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Minimize2 className="h-3.5 w-3.5" />
                  Giảm dung lượng video nếu file nặng (tùy chọn)
                  {videoInfo && videoInfo.size_mb > 50 && (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-text">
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
                <div className="mt-2.5 space-y-2.5 rounded-xl bg-subtle/75 p-3">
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
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    loading={compressing}
                    disabled={
                      !videoInfo ||
                      compressing ||
                      busyTaskId !== null ||
                      !ffmpegAvailable
                    }
                    onClick={handleCompressInline}
                  >
                    {compressing ? "Đang nén video..." : "Thực hiện nén từ file gốc"}
                  </Button>
                </div>
              )}
            </div>

            {/* Primary Grading Action */}
            <div className="space-y-2.5 border-t border-line-subtle pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                <span>
                  {!hasApiKey ? (
                    <span className="font-medium text-warning-text">
                      Cần nhập Gemini API Key trước khi chấm.
                    </span>
                  ) : !videoInfo ? (
                    statusMsg
                  ) : (
                    <span>
                      Sẵn sàng chấm{" "}
                      <strong className="text-ink">{videoInfo.name}</strong> (
                      {readinessSummary}).
                    </span>
                  )}
                </span>
              </div>

              <button
                type="button"
                onClick={handleGrade}
                disabled={!videoInfo || busyTaskId !== null}
                title="Bắt đầu chấm bài (Ctrl+Enter)"
                className="esg-btn-primary inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Rocket className="h-4 w-4" />
                Chấm điểm bằng AI
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Grading / Result State: Sticky Video & Collapsed Topic on Left, Wide Result on Right */
        <div className="grid items-start gap-5 md:grid-cols-12">
          <div className="space-y-3.5 md:sticky md:top-16 md:col-span-5 xl:col-span-4">
            {/* Compact Topic Summary + Expandable Inline Editor */}
            <div className="esg-card p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink-muted">
                    Đề bài &amp; Tiêu chí
                  </div>
                  <div className="truncate text-sm font-bold text-ink">
                    {readinessSummary}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="xs"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => void handleOpenPromptPreview()}
                  >
                    Prompt
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => setTopicExpandedInResult((v) => !v)}
                  >
                    {topicExpandedInResult ? "Thu gọn" : "Sửa đề"}
                  </Button>
                </div>
              </div>
            </div>

            {topicExpandedInResult && renderStepOneCard()}

            {/* Video Player & Next Student Controls */}
            <div ref={videoDropRef} className="esg-card space-y-3 p-4">
              {videoInfo && (
                <>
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
                    </span>
                  </div>
                </>
              )}

              {videoQueue.length < 2 && (
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">
                    Tên học sinh (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={studentNames}
                    onChange={(e) => updateStudentNamesWithQueue(e.target.value)}
                    placeholder="VD: An, Bình"
                    className="esg-input mt-1 w-full px-3 py-2 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!videoInfo || busyTaskId !== null || autoBatchRunning}
                  leftIcon={<Rocket className="h-3.5 w-3.5" />}
                  onClick={handleGrade}
                  title="Chấm lại video này với cấu hình mới (Ctrl+Enter)"
                >
                  {busyTaskId && !compressing && !generatingScript
                    ? "Đang chấm..."
                    : "Chấm lại"}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busyTaskId !== null || autoBatchRunning}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={handleGradeNextVideo}
                >
                  {activeQueueIndex >= 0 &&
                  activeQueueIndex + 1 < videoQueue.length
                    ? `Video tiếp (${activeQueueIndex + 2}/${videoQueue.length})`
                    : "Video tiếp theo"}
                </Button>
              </div>
            </div>

            {videoQueue.length >= 2 && (
              <VideoQueuePanel
                items={videoQueue}
                activeIndex={activeQueueIndex}
                autoRunning={autoBatchRunning}
                autoStatusText={autoStatusText}
                delaySeconds={interVideoDelaySecs}
                onDelaySecondsChange={setInterVideoDelaySecs}
                isBusy={busyTaskId !== null}
                exportingBatch={exportingBatch}
                onSelectItem={(idx) => selectQueueItem(idx)}
                onUpdateItemStudentNames={(idx, name) => {
                  updateQueueItem(idx, { studentNames: name });
                  if (idx === activeQueueIndex) {
                    setStudentNames(name);
                  }
                }}
                onAddVideos={() => void handlePickVideo(true)}
                onRemoveItem={handleRemoveQueueItem}
                onClearQueue={handleClearQueue}
                onStartAutoBatch={() => void handleStartAutoBatch()}
                onStopAutoBatch={handleStopAutoBatch}
                onRetryItem={(idx) => {
                  selectQueueItem(idx);
                  void gradeQueueItemAt(idx, false);
                }}
                onExportBatchExcel={() => void handleExportBatchExcel()}
              />
            )}
          </div>

          <div className="space-y-3.5 md:col-span-7 xl:col-span-8">
            {busyTaskId && (
              <ProgressPanel
                stage={progressStage}
                percent={progressPercent}
                onCancel={handleCancel}
              />
            )}

            {resultDetail && (
              <div className="space-y-3.5">
                <div className="esg-card inline-flex w-full items-center gap-1.5 p-1.5 sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setResultTab("grading")}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:flex-initial ${
                      resultTab === "grading"
                        ? "bg-accent text-white shadow-xs"
                        : "text-ink-secondary hover:bg-hover hover:text-ink"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Nhận xét & Điểm AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultTab("script")}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:flex-initial ${
                      resultTab === "script"
                        ? "bg-accent text-white shadow-xs"
                        : "text-ink-secondary hover:bg-hover hover:text-ink"
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Script lời thoại
                    {scriptResult && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                          resultTab === "script"
                            ? "bg-white/20 text-white"
                            : "bg-accent-soft text-accent-text"
                        }`}
                      >
                        {scriptResult.transcript.segments.length}
                      </span>
                    )}
                  </button>
                </div>

                {resultTab === "grading" ? (
                  <ResultView
                    detail={resultDetail}
                    excelPath={excelPath}
                    onDetailUpdated={(updated) => {
                      setResultDetail(updated);
                      if (activeQueueIndex >= 0) {
                        updateQueueItem(activeQueueIndex, { detail: updated });
                      }
                    }}
                    onSeekVideo={handleSeek}
                  />
                ) : (
                  <GradingTranscriptPanel
                    scriptResult={scriptResult}
                    ffmpegAvailable={ffmpegAvailable}
                    isBusy={busyTaskId !== null}
                    isGeneratingScript={generatingScript}
                    verbatimMode={scriptVerbatimMode}
                    onVerbatimModeChange={setScriptVerbatimMode}
                    includeTranslation={scriptIncludeTranslation}
                    onIncludeTranslationChange={setScriptIncludeTranslation}
                    includeGrammarNotes={scriptIncludeGrammarNotes}
                    onIncludeGrammarNotesChange={setScriptIncludeGrammarNotes}
                    onGenerateScript={() => void handleGenerateScript()}
                    onSeekVideo={handleSeek}
                    onOpenInMediaTools={
                      onSendToMediaTools && videoInfo
                        ? () =>
                            onSendToMediaTools({
                              id: `handoff_${Date.now()}`,
                              file: videoInfo,
                              scriptResult,
                              targetTool: scriptResult ? "script" : "edit",
                              speakerHints: studentNames.trim(),
                              verbatimMode: scriptVerbatimMode,
                              includeTranslation: scriptIncludeTranslation,
                              includeGrammarNotes: scriptIncludeGrammarNotes,
                            })
                        : undefined
                    }
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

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
