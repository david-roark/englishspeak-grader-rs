import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderOpen,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  Wand2,
} from "lucide-react";
import { api } from "../lib/api";
import {
  loadPromptSnippets,
  resetPromptSnippets,
  savePromptSnippets,
  type PromptSnippet,
} from "../lib/promptSnippets";
import { MarkdownContent } from "./MarkdownContent";
import type {
  AssessmentDetail,
  CriterionScore,
  StudentRecord,
} from "../lib/types";
import { Badge, Button, Card, useToast } from "./ui";

interface ResultViewProps {
  detail: AssessmentDetail;
  excelPath?: string | null;
  onDetailUpdated?: (updated: AssessmentDetail) => void;
  onSeekVideo?: (timestamp: string) => void;
}

function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : Number(n.toFixed(2)).toString();
}

function formatStudentPlainText(record: StudentRecord): string {
  const s = record.assessment;
  const lines: string[] = [
    `Học sinh: ${s.student_name}`,
    `Tổng điểm: ${fmtScore(s.total_score)} / ${fmtScore(s.max_total_score)} (${s.overall_level})`,
  ];
  if (s.criteria.length > 0) {
    lines.push("", "Chi tiết tiêu chí:");
    for (const c of s.criteria) {
      lines.push(
        `- ${c.criterion}: ${fmtScore(c.score)}/${fmtScore(c.max_score)}${c.comment ? ` — ${c.comment}` : ""}`
      );
    }
  }
  const sections: [string, string[]][] = [
    ["Điểm mạnh", s.strengths],
    ["Điểm yếu", s.weaknesses],
    ["Gợi ý cải thiện", s.improvement_suggestions],
    ["Hướng luyện tập", s.practice_directions],
  ];
  for (const [label, items] of sections) {
    if (items.length > 0) {
      lines.push("", `${label}:`);
      for (const it of items) {
        lines.push(`• ${it}`);
      }
    }
  }
  if (s.sentence_upgrades && s.sentence_upgrades.length > 0) {
    lines.push("", "Sửa câu & Nâng cấp diễn đạt:");
    for (const up of s.sentence_upgrades) {
      lines.push(`• "${up.original}" -> "${up.improved}" (${up.explanation})`);
    }
  }
  if (s.pronunciation_notes && s.pronunciation_notes.length > 0) {
    lines.push("", "Ghi chú phát âm:");
    for (const pn of s.pronunciation_notes) {
      lines.push(`• ${pn.word_or_phrase}: ${pn.issue} -> ${pn.tip}`);
    }
  }
  if (s.coach_summary?.trim()) {
    lines.push("", "Nhận xét tổng hợp của gia sư:", s.coach_summary.trim());
  }
  return lines.join("\n");
}

function getScoreTone(score: number, maxScore: number): {
  bar: string;
  badgeBg: string;
  badgeBorder: string;
  label: string;
  value: string;
} {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio >= 0.8) {
    return {
      bar: "bg-success",
      badgeBg: "bg-success-soft/90",
      badgeBorder: "border-success-border/90",
      label: "text-success-text",
      value: "text-success-strong",
    };
  }
  if (ratio >= 0.65) {
    return {
      bar: "bg-accent",
      badgeBg: "bg-accent-soft/90",
      badgeBorder: "border-accent-border/90",
      label: "text-accent-text",
      value: "text-accent-strong",
    };
  }
  if (ratio >= 0.5) {
    return {
      bar: "bg-warning",
      badgeBg: "bg-warning-soft/90",
      badgeBorder: "border-warning-border/90",
      label: "text-warning-text",
      value: "text-warning-strong",
    };
  }
  return {
    bar: "bg-danger",
    badgeBg: "bg-danger-soft/90",
    badgeBorder: "border-danger-border/90",
    label: "text-danger-text",
    value: "text-danger-strong",
  };
}

function StudentCard({
  index,
  record,
  assessmentId,
  videoPath,
  model,
  mediaResolution,
  feedbackLang,
  onRenamed,
  onDeepAnalysisSaved,
  onSeekVideo,
}: {
  index: number;
  record: StudentRecord;
  assessmentId: number;
  videoPath: string | null;
  model: string;
  mediaResolution: string;
  feedbackLang: string;
  onRenamed: (updated: AssessmentDetail) => void;
  onDeepAnalysisSaved: (studentId: number, markdown: string) => void;
  onSeekVideo?: (timestamp: string) => void;
}) {
  const toast = useToast();
  const s = record.assessment;
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(s.student_name);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const [editingEval, setEditingEval] = useState(false);
  const [savingEval, setSavingEval] = useState(false);
  const [copiedEval, setCopiedEval] = useState(false);
  const [copiedCoach, setCopiedCoach] = useState(false);

  // Lớp 2: Phân tích mở rộng tự do (Markdown) + Snippets mẫu prompt
  const [deepOpen, setDeepOpen] = useState(() =>
    Boolean(s.deep_analysis_md?.trim())
  );
  const [deepPrompt, setDeepPrompt] = useState("");
  const [deepLoading, setDeepLoading] = useState(false);
  const [deepResult, setDeepResult] = useState(s.deep_analysis_md ?? "");
  const [deepErr, setDeepErr] = useState("");
  const [copiedDeep, setCopiedDeep] = useState(false);

  const [snippets, setSnippets] = useState<PromptSnippet[]>(() =>
    loadPromptSnippets()
  );
  const [manageSnippetsOpen, setManageSnippetsOpen] = useState(false);
  const [editingSnippetId, setEditingSnippetId] = useState<string | null>(null);
  const [draftSnippetLabel, setDraftSnippetLabel] = useState("");
  const [draftSnippetPrompt, setDraftSnippetPrompt] = useState("");

  useEffect(() => {
    const saved = s.deep_analysis_md ?? "";
    setDeepResult(saved);
    if (saved.trim()) {
      setDeepOpen(true);
    }
  }, [record.id, s.deep_analysis_md]);

  function handleStartEditSnippet(snippet?: PromptSnippet) {
    if (snippet) {
      setEditingSnippetId(snippet.id);
      setDraftSnippetLabel(snippet.label);
      setDraftSnippetPrompt(snippet.prompt);
    } else {
      setEditingSnippetId("__new__");
      setDraftSnippetLabel("");
      setDraftSnippetPrompt(deepPrompt.trim());
    }
    setManageSnippetsOpen(true);
  }

  function handleSaveSnippet() {
    const label = draftSnippetLabel.trim();
    const prompt = draftSnippetPrompt.trim();
    if (!label || !prompt) {
      toast.error("Cần nhập đủ tên mẫu và nội dung prompt.");
      return;
    }
    const nextList =
      editingSnippetId && editingSnippetId !== "__new__"
        ? snippets.map((sn) =>
            sn.id === editingSnippetId ? { ...sn, label, prompt } : sn
          )
        : [
            ...snippets,
            { id: `snip_${Date.now()}`, label, prompt },
          ];
    const saved = savePromptSnippets(nextList);
    setSnippets(saved);
    setEditingSnippetId(null);
    setDraftSnippetLabel("");
    setDraftSnippetPrompt("");
    toast.success("Đã lưu mẫu prompt.");
  }

  function handleDeleteSnippet(id: string) {
    const saved = savePromptSnippets(snippets.filter((sn) => sn.id !== id));
    setSnippets(saved);
    if (editingSnippetId === id) {
      setEditingSnippetId(null);
    }
    toast.success("Đã xóa mẫu prompt.");
  }

  function handleResetSnippets() {
    setSnippets(resetPromptSnippets());
    setEditingSnippetId(null);
    toast.success("Đã khôi phục các mẫu prompt mặc định.");
  }

  async function handleRunDeepAnalysis(customPrompt?: string) {
    const query = (customPrompt ?? deepPrompt).trim();
    if (!query) {
      setDeepErr("Vui lòng nhập yêu cầu hoặc chọn một mẫu phân tích bên trên.");
      return;
    }
    setDeepOpen(true);
    setDeepPrompt(query);
    setDeepErr("");
    setDeepLoading(true);
    try {
      const text = await api.analyzeStudentDeeply({
        task_id: `deep_${Date.now()}_${record.id}`,
        video_path: videoPath,
        model: model || "gemini-flash-lite-latest",
        media_resolution: mediaResolution || "medium",
        feedback_lang: feedbackLang || "vi",
        student_id: record.id,
        student: s,
        user_request: query,
      });
      setDeepResult(text);
      onDeepAnalysisSaved(record.id, text);
    } catch (e) {
      setDeepErr(String(e));
    } finally {
      setDeepLoading(false);
    }
  }

  useEffect(() => {
    if (!editingEval || savingEval) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setEditingEval(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingEval, savingEval]);

  async function copyStudentEvaluation() {
    try {
      await navigator.clipboard.writeText(formatStudentPlainText(record));
      setCopiedEval(true);
      toast.success(`Đã sao chép nhận xét của ${s.student_name}.`);
      setTimeout(() => setCopiedEval(false), 2000);
    } catch {
      toast.error("Không thể sao chép vào clipboard.");
    }
  }
  const [draftTotal, setDraftTotal] = useState(s.total_score);
  const [draftLevel, setDraftLevel] = useState(s.overall_level);
  const [draftCriteria, setDraftCriteria] = useState<CriterionScore[]>(s.criteria);
  const [draftStrengths, setDraftStrengths] = useState(s.strengths.join("\n"));
  const [draftWeaknesses, setDraftWeaknesses] = useState(s.weaknesses.join("\n"));
  const [draftSuggestions, setDraftSuggestions] = useState(
    s.improvement_suggestions.join("\n")
  );
  const [draftPractice, setDraftPractice] = useState(
    s.practice_directions.join("\n")
  );

  const totalTone = getScoreTone(
    editingEval ? draftTotal : s.total_score,
    s.max_total_score
  );

  function startEditEval() {
    setDraftTotal(s.total_score);
    setDraftLevel(s.overall_level);
    setDraftCriteria(s.criteria.map((c) => ({ ...c })));
    setDraftStrengths(s.strengths.join("\n"));
    setDraftWeaknesses(s.weaknesses.join("\n"));
    setDraftSuggestions(s.improvement_suggestions.join("\n"));
    setDraftPractice(s.practice_directions.join("\n"));
    setEditingEval(true);
  }

  function updateCriterionDraft(
    idx: number,
    patch: Partial<CriterionScore>
  ) {
    setDraftCriteria((prev) => {
      const next = prev.map((c, i) => (i === idx ? { ...c, ...patch } : c));
      if (patch.score !== undefined && next.length > 0) {
        const sum = next.reduce((acc, c) => acc + (Number.isFinite(c.score) ? c.score : 0), 0);
        const clamped = Math.min(s.max_total_score, Math.max(0, sum));
        setDraftTotal(Number(clamped.toFixed(2)));
      }
      return next;
    });
  }

  function parseLines(text: string): string[] {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  async function saveEvaluation() {
    setSavingEval(true);
    try {
      const updated = await api.updateStudentEvaluation({
        assessmentId,
        studentAssessmentId: record.id,
        totalScore: Number.isFinite(draftTotal) ? draftTotal : s.total_score,
        maxTotalScore: s.max_total_score,
        overallLevel: draftLevel.trim() || s.overall_level,
        criteria: draftCriteria,
        strengths: parseLines(draftStrengths),
        weaknesses: parseLines(draftWeaknesses),
        improvementSuggestions: parseLines(draftSuggestions),
        practiceDirections: parseLines(draftPractice),
      });
      onRenamed(updated);
      setEditingEval(false);
      toast.success("Đã lưu điểm và nhận xét mới.");
    } catch (e) {
      toast.error(String(e), "Không thể lưu chỉnh sửa điểm");
    } finally {
      setSavingEval(false);
    }
  }

  async function saveName() {
    if (!draftName.trim()) {
      setErr("Tên không được để trống");
      return;
    }
    setSaving(true);
    setErr("");
    try {
      const updated = await api.renameStudent(
        assessmentId,
        record.id,
        draftName.trim()
      );
      onRenamed(updated);
      setEditing(false);
    } catch (e) {
      setErr(String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding="lg" elevated className="esg-animate-fade">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveName()}
                className="esg-input px-3 py-1.5 text-sm font-semibold"
                autoFocus
              />
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                onClick={saveName}
              >
                {saving ? "Đang lưu..." : "Lưu tên"}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditing(false);
                  setDraftName(s.student_name);
                  setErr("");
                }}
              >
                Hủy
              </Button>
              {err && <span className="text-xs font-medium text-danger-text">{err}</span>}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold tracking-tight text-ink">
                {index + 1}. {s.student_name}
              </h3>
              {s.name_confident ? (
                <Badge tone="success">
                  <UserCheck className="h-3 w-3" />
                  Đã xác định
                </Badge>
              ) : (
                <Badge tone="warning">
                  <AlertCircle className="h-3 w-3" />
                  Tên tạm — cần gán lại
                </Badge>
              )}
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setDraftName(s.student_name);
                  setEditing(true);
                }}
                leftIcon={<Edit3 className="h-3 w-3" />}
                title="Đổi / gán tên học sinh"
              >
                Gán tên
              </Button>
              {!editingEval && (
                <>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => void copyStudentEvaluation()}
                    leftIcon={
                      copiedEval ? (
                        <Check className="h-3 w-3 text-success-text" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )
                    }
                    title="Sao chép nhanh nhận xét dạng văn bản để dán gửi phụ huynh / học sinh"
                  >
                    {copiedEval ? "Đã chép" : "Sao chép nhận xét"}
                  </Button>
                  <Button
                    variant="soft"
                    size="xs"
                    onClick={startEditEval}
                    leftIcon={<Edit3 className="h-3 w-3" />}
                    title="Hiệu chỉnh điểm và nhận xét của AI"
                  >
                    Sửa điểm &amp; nhận xét
                  </Button>
                </>
              )}
            </div>
          )}
          {record.original_ai_name !== s.student_name && (
            <p className="mt-1 text-xs text-ink-subtle">
              AI nhận diện ban đầu: {record.original_ai_name}
            </p>
          )}
        </div>

        <div className="flex items-stretch gap-2.5">
          <div
            className={`rounded-xl border px-4 py-2 text-right ${totalTone.badgeBorder} ${totalTone.badgeBg}`}
          >
            <div
              className={`text-[11px] font-bold uppercase tracking-wider ${totalTone.label}`}
            >
              Tổng điểm
            </div>
            {editingEval ? (
              <div className="mt-1 flex items-center justify-end gap-1">
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={s.max_total_score}
                  value={draftTotal}
                  onChange={(e) => setDraftTotal(Number(e.target.value))}
                  aria-label="Tổng điểm"
                  className="esg-input w-20 px-2 py-1 text-right font-mono text-base font-bold tabular-nums"
                />
                <span className="text-xs font-semibold text-ink-muted">
                  / {fmtScore(s.max_total_score)}
                </span>
              </div>
            ) : (
              <div
                className={`text-2xl font-extrabold leading-tight tabular-nums ${totalTone.value}`}
              >
                {fmtScore(s.total_score)}
                <span className="text-sm font-semibold opacity-70">
                  {" "}
                  / {fmtScore(s.max_total_score)}
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-col justify-center rounded-xl border border-line bg-subtle/90 px-4 py-2 text-right">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Xếp loại
            </div>
            {editingEval ? (
              <input
                type="text"
                value={draftLevel}
                onChange={(e) => setDraftLevel(e.target.value)}
                aria-label="Xếp loại"
                className="esg-input mt-1 w-32 px-2 py-1 text-right text-sm font-bold"
              />
            ) : (
              <div className="text-base font-bold leading-tight text-ink">
                {s.overall_level}
              </div>
            )}
          </div>
        </div>
      </div>

      {editingEval && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent-border bg-accent-soft/60 px-3.5 py-2.5">
          <span className="text-xs font-semibold text-accent-strong">
            Đang hiệu chỉnh điểm &amp; nhận xét (mỗi dòng là 1 ý trong ô nhận xét)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="xs"
              disabled={savingEval}
              onClick={() => setEditingEval(false)}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="xs"
              loading={savingEval}
              onClick={() => void saveEvaluation()}
            >
              Lưu điểm &amp; nhận xét
            </Button>
          </div>
        </div>
      )}

      {/* Chi tiết từng tiêu chí với thanh tiến trình trực quan */}
      {(editingEval ? draftCriteria : s.criteria).length > 0 && (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {(editingEval ? draftCriteria : s.criteria).map((c, idx) => {
            const pct =
              c.max_score > 0
                ? Math.max(0, Math.min(100, (c.score / c.max_score) * 100))
                : 0;
            const tone = getScoreTone(c.score, c.max_score);
            return (
              <div
                key={idx}
                className="rounded-xl border border-line/70 bg-subtle/60 p-3.5 transition-colors hover:border-line-strong/80"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-ink">
                    {c.criterion}
                  </span>
                  {editingEval ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <input
                        type="number"
                        step="0.25"
                        min={0}
                        max={c.max_score}
                        value={c.score}
                        onChange={(e) =>
                          updateCriterionDraft(idx, {
                            score: Number(e.target.value),
                          })
                        }
                        aria-label={`Điểm ${c.criterion}`}
                        className="esg-input w-16 px-2 py-0.5 text-right font-mono text-xs font-bold tabular-nums"
                      />
                      <span className="text-xs font-medium text-ink-subtle">
                        / {fmtScore(c.max_score)}
                      </span>
                    </div>
                  ) : (
                    <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-accent-text">
                      {fmtScore(c.score)}
                      <span className="text-xs font-medium text-ink-subtle">
                        {" "}
                        / {fmtScore(c.max_score)}
                      </span>
                    </span>
                  )}
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-line/80">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {editingEval ? (
                  <textarea
                    rows={2}
                    value={c.comment}
                    onChange={(e) =>
                      updateCriterionDraft(idx, { comment: e.target.value })
                    }
                    aria-label={`Nhận xét ${c.criterion}`}
                    className="esg-input mt-2 w-full px-2.5 py-1.5 text-xs leading-relaxed"
                  />
                ) : (
                  c.comment && (
                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                      {c.comment}
                    </p>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Điểm mạnh, điểm yếu, gợi ý, luyện tập */}
      {editingEval ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
          {[
            {
              label: "Điểm mạnh",
              value: draftStrengths,
              onChange: setDraftStrengths,
            },
            {
              label: "Điểm yếu",
              value: draftWeaknesses,
              onChange: setDraftWeaknesses,
            },
            {
              label: "Gợi ý cải thiện",
              value: draftSuggestions,
              onChange: setDraftSuggestions,
            },
            {
              label: "Hướng luyện tập",
              value: draftPractice,
              onChange: setDraftPractice,
            },
          ].map((field) => (
            <div
              key={field.label}
              className="rounded-xl border border-line bg-subtle/60 p-3"
            >
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {field.label}
              </label>
              <textarea
                rows={4}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className="esg-input mt-1.5 w-full px-2.5 py-1.5 text-xs leading-relaxed"
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
          <FeedbackList title="Điểm mạnh" items={s.strengths} tone="emerald" />
          <FeedbackList title="Điểm yếu" items={s.weaknesses} tone="rose" />
          <FeedbackList
            title="Gợi ý cải thiện"
            items={s.improvement_suggestions}
            tone="amber"
          />
          <FeedbackList
            title="Hướng luyện tập"
            items={s.practice_directions}
            tone="indigo"
          />
        </div>
      )}

      {/* Dẫn chứng */}
      {s.evidence.length > 0 && (
        <div className="mt-4 rounded-xl border border-line/70 bg-subtle/70 p-4">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            Dẫn chứng trong video ({s.evidence.length})
          </h4>
          <ul className="mt-2.5 space-y-2 text-sm">
            {s.evidence.map((ev, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => onSeekVideo?.(ev.timestamp)}
                  disabled={!onSeekVideo}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-accent-border/80 bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-accent-text transition-colors hover:bg-accent-soft-hover disabled:cursor-default disabled:hover:bg-accent-soft"
                  title={
                    onSeekVideo
                      ? "Nhảy tới mốc thời gian trong video"
                      : undefined
                  }
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  {ev.timestamp}
                </button>
                <div className="leading-relaxed text-ink-secondary">
                  <span>{ev.quote}</span>{" "}
                  <span className="italic text-ink-muted">({ev.note})</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Lớp 1: Sửa câu & Nâng cấp diễn đạt */}
      {s.sentence_upgrades && s.sentence_upgrades.length > 0 && (
        <div className="mt-4 rounded-xl border border-accent-border/60 bg-accent-soft/30 p-4">
          <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent-text">
            <Wand2 className="h-3.5 w-3.5" />
            Sửa câu & Nâng cấp diễn đạt ({s.sentence_upgrades.length})
          </h4>
          <div className="mt-2.5 space-y-2.5">
            {s.sentence_upgrades.map((up, i) => (
              <div
                key={i}
                className="rounded-lg border border-line-subtle bg-card/85 p-3 text-xs leading-relaxed"
              >
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:gap-2">
                  <span className="text-danger-text line-through decoration-danger-border/80">
                    “{up.original}”
                  </span>
                  <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-ink-muted sm:inline" />
                  <span className="font-semibold text-success-text">
                    “{up.improved}”
                  </span>
                </div>
                {up.explanation.trim() && (
                  <p className="mt-1 text-ink-secondary">
                    <span className="font-medium text-ink">Lý do: </span>
                    {up.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lớp 1: Ghi chú phát âm */}
      {s.pronunciation_notes && s.pronunciation_notes.length > 0 && (
        <div className="mt-4 rounded-xl border border-warning-border/60 bg-warning-soft/30 p-4">
          <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-warning-text">
            <Mic className="h-3.5 w-3.5" />
            Ghi chú phát âm & Trọng âm ({s.pronunciation_notes.length})
          </h4>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {s.pronunciation_notes.map((pn, i) => (
              <div
                key={i}
                className="rounded-lg border border-line-subtle bg-card/85 p-2.5 text-xs leading-relaxed"
              >
                <div className="font-bold text-ink">{pn.word_or_phrase}</div>
                <div className="mt-0.5 text-ink-secondary">{pn.issue}</div>
                {pn.tip.trim() && (
                  <div className="mt-1 font-medium text-accent-text">
                    Mẹo sửa: {pn.tip}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lớp 1: Nhận xét tổng hợp của gia sư */}
      {s.coach_summary && s.coach_summary.trim() && (
        <div className="mt-4 rounded-xl border border-success-border/60 bg-success-soft/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-success-text">
              <Sparkles className="h-3.5 w-3.5" />
              Nhận xét tổng hợp (gửi HS / Phụ huynh)
            </h4>
            <Button
              variant="secondary"
              size="xs"
              leftIcon={
                copiedCoach ? (
                  <Check className="h-3 w-3 text-success-text" />
                ) : (
                  <Copy className="h-3 w-3" />
                )
              }
              onClick={() => {
                void navigator.clipboard
                  .writeText(s.coach_summary?.trim() || "")
                  .then(() => {
                    setCopiedCoach(true);
                    toast.success("Đã sao chép lời nhận xét tổng hợp.");
                    setTimeout(() => setCopiedCoach(false), 2000);
                  })
                  .catch(() =>
                    toast.error("Không thể sao chép vào clipboard.")
                  );
              }}
            >
              {copiedCoach ? "Đã chép" : "Chép lời nhận xét"}
            </Button>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink">
            {s.coach_summary}
          </p>
        </div>
      )}

      {/* Lớp 2: Phân tích mở rộng tự do theo yêu cầu giáo viên */}
      <div className="mt-4 rounded-xl border border-line bg-subtle/40 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4 text-accent-text" />
            <span className="text-xs font-bold text-ink">
              Hỏi sâu AI / Phân tích mở rộng (không giới hạn khuôn mẫu)
            </span>
          </div>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setDeepOpen((v) => !v)}
          >
            {deepOpen ? "Thu gọn" : "Mở phân tích thêm"}
          </Button>
        </div>

        {deepOpen && (
          <div className="mt-3 space-y-3 border-t border-line-subtle pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {snippets.map((snippet) => (
                  <button
                    key={snippet.id}
                    type="button"
                    disabled={deepLoading}
                    onClick={() => void handleRunDeepAnalysis(snippet.prompt)}
                    title={snippet.prompt}
                    className="rounded-full border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink-secondary transition hover:border-accent-border hover:bg-accent-soft hover:text-accent-text disabled:opacity-50"
                  >
                    + {snippet.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {deepPrompt.trim() && (
                  <Button
                    variant="ghost"
                    size="xs"
                    leftIcon={<BookmarkPlus className="h-3.5 w-3.5" />}
                    onClick={() => handleStartEditSnippet()}
                  >
                    Lưu thành mẫu
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="xs"
                  leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => setManageSnippetsOpen((v) => !v)}
                >
                  {manageSnippetsOpen ? "Đóng mẫu" : "Sửa mẫu"}
                </Button>
              </div>
            </div>

            {manageSnippetsOpen && (
              <div className="space-y-2.5 rounded-xl border border-line-subtle bg-card/85 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-ink">
                    Quản lý mẫu prompt gửi nhanh ({snippets.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="xs"
                      leftIcon={<BookmarkPlus className="h-3 w-3" />}
                      onClick={() => handleStartEditSnippet()}
                    >
                      Thêm mẫu
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      leftIcon={<RotateCcw className="h-3 w-3" />}
                      onClick={handleResetSnippets}
                    >
                      Mặc định
                    </Button>
                  </div>
                </div>

                {editingSnippetId && (
                  <div className="space-y-2 rounded-lg border border-accent-border/60 bg-accent-soft/20 p-2.5">
                    <input
                      type="text"
                      value={draftSnippetLabel}
                      onChange={(e) => setDraftSnippetLabel(e.target.value)}
                      placeholder="Tên nút ngắn gọn (VD: Nhận xét phụ huynh)"
                      className="esg-input w-full px-2.5 py-1.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={draftSnippetPrompt}
                      onChange={(e) => setDraftSnippetPrompt(e.target.value)}
                      placeholder="Nội dung prompt chi tiết sẽ gửi cho AI..."
                      className="esg-input w-full px-2.5 py-1.5 text-xs leading-relaxed"
                    />
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setEditingSnippetId(null)}
                      >
                        Hủy
                      </Button>
                      <Button
                        variant="primary"
                        size="xs"
                        onClick={handleSaveSnippet}
                      >
                        Lưu mẫu
                      </Button>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle">
                  {snippets.map((sn) => (
                    <div
                      key={sn.id}
                      className="flex items-start justify-between gap-2 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-ink">{sn.label}</div>
                        <div className="line-clamp-2 text-[11px] text-ink-muted">
                          {sn.prompt}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setDeepPrompt(sn.prompt);
                            setManageSnippetsOpen(false);
                          }}
                          className="rounded px-2 py-1 text-[11px] font-semibold text-accent-text hover:bg-accent-soft"
                        >
                          Điền
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditSnippet(sn)}
                          className="rounded p-1 text-ink-muted hover:bg-hover hover:text-ink"
                          aria-label={`Sửa mẫu ${sn.label}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSnippet(sn.id)}
                          className="rounded p-1 text-ink-muted hover:bg-hover hover:text-danger-text"
                          aria-label={`Xóa mẫu ${sn.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={deepPrompt}
                onChange={(e) => setDeepPrompt(e.target.value)}
                placeholder="Nhập bất kỳ yêu cầu nào cho học sinh này (VD: Soạn nhận xét gửi phụ huynh, lập lộ trình luyện 7 ngày, gợi ý bài tập sửa lỗi thì quá khứ...)"
                className="esg-input w-full flex-1 px-3 py-2 text-xs leading-relaxed"
              />
              <Button
                variant="primary"
                size="sm"
                disabled={deepLoading}
                leftIcon={
                  deepLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void handleRunDeepAnalysis()}
                className="shrink-0 self-end sm:self-stretch"
              >
                {deepLoading ? "Đang phân tích..." : "Phân tích ngay"}
              </Button>
            </div>

            {deepErr && (
              <p className="text-xs font-medium text-danger-text">{deepErr}</p>
            )}

            {deepResult && (
              <div className="rounded-xl border border-line bg-card p-3.5">
                <div className="mb-2 flex items-center justify-between gap-2 border-b border-line-subtle pb-2">
                  <span className="text-xs font-bold text-accent-text">
                    Kết quả phân tích mở rộng
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    leftIcon={
                      copiedDeep ? (
                        <Check className="h-3 w-3 text-success-text" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )
                    }
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(deepResult)
                        .then(() => {
                          setCopiedDeep(true);
                          toast.success("Đã sao chép kết quả phân tích.");
                          setTimeout(() => setCopiedDeep(false), 2000);
                        })
                        .catch(() =>
                          toast.error("Không thể sao chép vào clipboard.")
                        );
                    }}
                  >
                    {copiedDeep ? "Đã chép" : "Sao chép"}
                  </Button>
                </div>
                <MarkdownContent content={deepResult} />
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function FeedbackList({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: "emerald" | "rose" | "amber" | "indigo";
}) {
  if (items.length === 0) return null;
  const config = {
    emerald: {
      box: "border-success-border/70 border-l-success bg-success-soft/50 text-success-strong",
      heading: "text-success-strong",
      Icon: CheckCircle2,
    },
    rose: {
      box: "border-danger-border/70 border-l-danger bg-danger-soft/50 text-danger-strong",
      heading: "text-danger-strong",
      Icon: AlertCircle,
    },
    amber: {
      box: "border-warning-border/70 border-l-warning bg-warning-soft/50 text-warning-strong",
      heading: "text-warning-strong",
      Icon: Lightbulb,
    },
    indigo: {
      box: "border-accent-border/70 border-l-accent bg-accent-soft/50 text-accent-strong",
      heading: "text-accent-strong",
      Icon: Compass,
    },
  }[tone];

  const Icon = config.Icon;

  return (
    <div className={`rounded-xl border border-l-[3px] p-3.5 ${config.box}`}>
      <h4
        className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${config.heading}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {title}
      </h4>
      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm leading-relaxed">
        {items.map((it, idx) => (
          <li key={idx}>{it}</li>
        ))}
      </ul>
    </div>
  );
}

export function ResultView({
  detail,
  excelPath,
  onDetailUpdated,
  onSeekVideo,
}: ResultViewProps) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [lastExcel, setLastExcel] = useState<string | null>(excelPath ?? null);

  async function handleCopyMarkdown() {
    try {
      const md = await api.getAssessmentMarkdown(detail.id);
      await navigator.clipboard.writeText(md);
      setCopied(true);
      toast.success("Đã sao chép báo cáo Markdown.");
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      toast.error(String(e), "Không thể sao chép Markdown");
    }
  }

  async function handleExportSaveAs() {
    setExportMsg("");
    const baseName = `${detail.video_name.replace(/\.[^.]+$/, "") || "ket_qua"}.xlsx`;
    const target = await api.saveExcelDialog(baseName);
    if (!target) return;
    try {
      const saved = await api.exportAssessmentExcel(detail.id, target);
      setLastExcel(saved);
      setExportMsg(`Đã lưu Excel: ${saved}`);
      toast.success(`Đã lưu Excel: ${saved}`);
    } catch (e) {
      const msg = `Lỗi xuất Excel: ${e}`;
      setExportMsg(msg);
      toast.error(String(e), "Lỗi xuất Excel");
    }
  }

  async function handleQuickExport() {
    setExportMsg("");
    try {
      const saved = await api.exportAssessmentExcel(detail.id);
      setLastExcel(saved);
      setExportMsg(`Đã xuất Excel: ${saved}`);
      toast.success(`Đã xuất Excel: ${saved}`);
    } catch (e) {
      const msg = `Lỗi xuất Excel: ${e}`;
      setExportMsg(msg);
      toast.error(String(e), "Lỗi xuất Excel");
    }
  }

  return (
    <div className="space-y-4">
      {/* Header summary card */}
      <Card padding="lg" elevated>
        {/* Band 1: Full-width Title, Summary & General Notes */}
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="accent">
              <Sparkles className="h-3 w-3" />
              {detail.rubric_name}
            </Badge>
            <Badge tone="neutral" className="font-mono">
              {detail.model}
            </Badge>
            <Badge tone="neutral">
              <TrendingUp className="h-3 w-3" />
              Ngôn ngữ: {detail.detected_language}
            </Badge>
          </div>
          <h2 className="mt-2.5 text-lg font-bold tracking-tight text-ink">
            {detail.video_name}
          </h2>
          {detail.task_summary && (
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              {detail.task_summary}
            </p>
          )}
          {detail.general_notes && (
            <div className="mt-3 rounded-xl border border-line/70 bg-subtle/80 px-3.5 py-2.5 text-sm leading-relaxed text-ink-secondary">
              <span className="font-semibold text-ink">Ghi chú chung:</span>{" "}
              {detail.general_notes}
            </div>
          )}
        </div>

        {/* Band 2: Clean Action Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-line-subtle pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="success"
              size="sm"
              onClick={handleQuickExport}
              leftIcon={<FileSpreadsheet className="h-4 w-4" />}
            >
              Xuất lại Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportSaveAs}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Lưu thành...
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopyMarkdown}
              leftIcon={
                copied ? (
                  <Check className="h-4 w-4 text-success-text" />
                ) : (
                  <Copy className="h-4 w-4" />
                )
              }
            >
              {copied ? "Đã copy Markdown" : "Copy Markdown"}
            </Button>
          </div>

          {lastExcel && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="soft"
                size="sm"
                onClick={() => api.openLocalFile(lastExcel)}
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              >
                Mở file Excel
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => api.revealInFolder(lastExcel)}
                leftIcon={<FolderOpen className="h-4 w-4" />}
              >
                Mở thư mục
              </Button>
            </div>
          )}
        </div>

        {(exportMsg || lastExcel) && (
          <p
            className="mt-2.5 truncate text-xs text-ink-muted"
            title={exportMsg || lastExcel || undefined}
          >
            {exportMsg || `File Excel: ${lastExcel}`}
          </p>
        )}
      </Card>

      {/* Per-student cards */}
      {detail.students.map((rec, idx) => (
        <StudentCard
          key={rec.id}
          index={idx}
          record={rec}
          assessmentId={detail.id}
          videoPath={detail.video_path}
          model={detail.model}
          mediaResolution={detail.media_resolution}
          feedbackLang={detail.feedback_lang}
          onRenamed={(updated) => onDetailUpdated?.(updated)}
          onDeepAnalysisSaved={(studentId, markdown) => {
            if (!onDetailUpdated) return;
            onDetailUpdated({
              ...detail,
              students: detail.students.map((st) =>
                st.id === studentId
                  ? {
                      ...st,
                      assessment: {
                        ...st.assessment,
                        deep_analysis_md: markdown,
                      },
                    }
                  : st
              ),
            });
          }}
          onSeekVideo={onSeekVideo}
        />
      ))}
    </div>
  );
}
