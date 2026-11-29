import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Film,
  History,
  KeyRound,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { api, MEDIA_RES_OPTIONS } from "./lib/api";
import {
  findActiveMediaElement,
  isEditableTarget,
  resolveTabShortcutIndex,
} from "./lib/keyboardShortcuts";
import type { AppBootstrap, MediaHandoffPayload } from "./lib/types";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { SelectField } from "./components/SelectField";
import { ThemeSwitcher } from "./components/ThemeSwitcher";
import { Button, useToast } from "./components/ui";
import { AssignmentsPage } from "./pages/AssignmentsPage";
import { GradePage } from "./pages/GradePage";
import { HistoryPage } from "./pages/HistoryPage";
import { MediaToolsPage } from "./pages/MediaToolsPage";
import { RubricsPage } from "./pages/RubricsPage";
import { SettingsPage } from "./pages/SettingsPage";

type TabKey =
  | "grade"
  | "rubrics"
  | "assignments"
  | "media"
  | "history"
  | "settings";

interface NavItem {
  key: TabKey;
  label: string;
  desc: string;
  group: "grading" | "workspace";
  icon: typeof Sparkles;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: "grade",
    label: "Chấm bài",
    desc: "Chấm video nói bằng AI",
    group: "grading",
    icon: Sparkles,
  },
  {
    key: "assignments",
    label: "Đề chấm lẻ",
    desc: "Quản lý đề linh hoạt & đợt chấm",
    group: "grading",
    icon: BookmarkCheck,
  },
  {
    key: "rubrics",
    label: "Rubric",
    desc: "Quản lý tiêu chuẩn chấm",
    group: "grading",
    icon: BookOpen,
  },
  {
    key: "history",
    label: "Lịch sử",
    desc: "Xem lại các bài đã chấm",
    group: "grading",
    icon: History,
  },
  {
    key: "media",
    label: "Xưởng Media",
    desc: "Nén, cắt, tách MP3 & Script AI",
    group: "workspace",
    icon: Film,
  },
  {
    key: "settings",
    label: "Cài đặt & Prompt",
    desc: "API Key, Prompt & Giao diện",
    group: "workspace",
    icon: Settings,
  },
];

export function App() {
  const toast = useToast();
  const [bootstrap, setBootstrap] = useState<AppBootstrap | null>(null);
  const [bootError, setBootError] = useState("");
  const [tab, setTab] = useState<TabKey>("grade");

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [mediaRes, setMediaRes] = useState("low");
  const [loadingModels, setLoadingModels] = useState(false);
  const [quickConfigOpen, setQuickConfigOpen] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingTab, setPendingTab] = useState<TabKey | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const [pendingAssignmentId, setPendingAssignmentId] = useState<string | null>(
    null
  );
  const [pendingMediaHandoff, setPendingMediaHandoff] =
    useState<MediaHandoffPayload | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("esg-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("esg-sidebar-collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    api
      .getBootstrap()
      .then((b) => {
        setBootstrap(b);
        setModels(b.fallback_models);
        setSelectedModel(b.default_model);
        setMediaRes(b.media_resolution);
      })
      .catch((e) => setBootError(String(e)));
  }, []);

  const requestTabChange = useCallback(
    (nextTab: TabKey) => {
      if (nextTab === tab) return;
      if (hasUnsavedChanges) {
        setPendingTab(nextTab);
        return;
      }
      setTab(nextTab);
    },
    [tab, hasUnsavedChanges]
  );

  useEffect(() => {
    function handleGlobalKeyDown(e: KeyboardEvent) {
      const tabIdx = resolveTabShortcutIndex(e, NAV_ITEMS.length);
      if (tabIdx !== null) {
        e.preventDefault();
        requestTabChange(NAV_ITEMS[tabIdx].key);
        return;
      }

      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target) ||
        document.querySelector('[role="dialog"]')
      ) {
        return;
      }

      if (e.key === " " || e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const media = findActiveMediaElement(mainRef.current);
        if (!media) return;
        e.preventDefault();
        if (e.key === " ") {
          if (media.paused) {
            void media.play().catch(() => {});
          } else {
            media.pause();
          }
        } else if (e.key === "ArrowLeft") {
          media.currentTime = Math.max(0, media.currentTime - 5);
        } else if (e.key === "ArrowRight") {
          const maxTime = Number.isFinite(media.duration)
            ? media.duration
            : media.currentTime + 5;
          media.currentTime = Math.min(maxTime, media.currentTime + 5);
        }
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [requestTabChange]);

  async function handleRefreshModels() {
    setLoadingModels(true);
    try {
      const fetched = await api.fetchModels(apiKeyInput.trim() || undefined);
      setModels(fetched);
      if (!fetched.includes(selectedModel) && fetched.length > 0) {
        setSelectedModel(fetched[0]);
      }
      toast.success(`Đã tải ${fetched.length} model từ tài khoản Gemini của bạn.`);
    } catch (e) {
      toast.error(String(e), "Không thể tải danh sách model");
    } finally {
      setLoadingModels(false);
    }
  }

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="esg-card-elevated esg-animate-scale max-w-lg border-danger-border p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-danger-border bg-danger-soft text-danger-text">
              <AlertCircle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-ink">
                Không thể khởi động ứng dụng
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {bootError}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-ink-muted">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-inverse shadow-md">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <p className="text-sm font-medium text-ink-secondary">
          Đang khởi tạo EnglishSpeak Grader...
        </p>
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((item) => item.key === tab) ?? NAV_ITEMS[0];
  const gradingNavItems = NAV_ITEMS.filter((i) => i.group === "grading");
  const workspaceNavItems = NAV_ITEMS.filter((i) => i.group === "workspace");
  const hasEffectiveApiKey = Boolean(bootstrap.has_api_key || apiKeyInput.trim());

  function renderNavButton({ key, label, icon: Icon }: NavItem) {
    const active = tab === key;
    const shortcutNum = NAV_ITEMS.findIndex((i) => i.key === key) + 1;
    return (
      <button
        key={key}
        type="button"
        onClick={() => requestTabChange(key)}
        title={`${label} (Ctrl+${shortcutNum})`}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={`relative flex w-full items-center rounded-xl py-2 text-[13px] font-semibold transition-colors ${
          sidebarCollapsed ? "justify-center px-2" : "gap-2.5 px-3 text-left"
        } ${
          active
            ? "bg-accent-soft text-accent-text"
            : "text-ink-secondary hover:bg-muted/80 hover:text-ink"
        }`}
      >
        {active && !sidebarCollapsed && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-accent"
          />
        )}
        <Icon
          className={`h-4 w-4 shrink-0 ${
            active ? "text-accent-text" : "text-ink-subtle"
          }`}
        />
        {!sidebarCollapsed && <span className="truncate">{label}</span>}
      </button>
    );
  }

  return (
    <div className="flex min-h-screen text-ink">
      {/* Desktop Left Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col justify-between border-r border-line/90 bg-card transition-[width] duration-200 md:flex ${
          sidebarCollapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Brand + Collapse Toggle */}
          <div
            className={`flex items-center border-b border-line-subtle py-3.5 ${
              sidebarCollapsed
                ? "flex-col justify-center gap-2 px-2"
                : "justify-between gap-2 px-4"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-inverse shadow-sm">
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5.5 4.5h11A2.5 2.5 0 0 1 19 7v5.5a2.5 2.5 0 0 1-2.5 2.5H9.2l-3.4 2.6c-.45.34-1.05.02-1.05-.54V14.8A2.5 2.5 0 0 1 3 12.4V7A2.5 2.5 0 0 1 5.5 4.5Z"
                    fill="currentColor"
                  />
                  <rect x="7" y="8.2" width="1.6" height="3.6" rx="0.8" fill="var(--accent-solid)" />
                  <rect x="10.2" y="6.8" width="1.6" height="6.4" rx="0.8" fill="var(--accent-solid)" />
                  <rect x="13.4" y="7.8" width="1.6" height="4.4" rx="0.8" fill="var(--accent-solid)" />
                  <circle cx="17.5" cy="16.5" r="4.2" fill="var(--status-success-solid)" stroke="var(--accent-solid)" strokeWidth="1.2" />
                  <path
                    d="m15.7 16.6 1.2 1.2 2.4-2.5"
                    stroke="var(--text-inverse)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 leading-tight">
                  <h1 className="truncate text-sm font-bold tracking-tight text-ink">
                    EnglishSpeak
                  </h1>
                  <p className="truncate text-[11px] font-medium text-ink-subtle">
                    AI Video Grader
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleSidebar}
              title={
                sidebarCollapsed
                  ? "Mở rộng thanh điều hướng"
                  : "Thu gọn thanh điều hướng"
              }
              aria-label={
                sidebarCollapsed
                  ? "Mở rộng thanh điều hướng"
                  : "Thu gọn thanh điều hướng"
              }
              aria-expanded={!sidebarCollapsed}
              className="rounded-lg p-1.5 text-ink-subtle hover:bg-hover hover:text-ink-secondary"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Grouped Vertical Navigation */}
          <nav
            className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3"
            aria-label="Điều hướng chính"
          >
            <div className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Chấm điểm
                </div>
              )}
              {gradingNavItems.map(renderNavButton)}
            </div>

            <div className="space-y-1">
              {!sidebarCollapsed ? (
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                  Công cụ &amp; Hệ thống
                </div>
              ) : (
                <div className="mx-2 border-t border-line-subtle" />
              )}
              {workspaceNavItems.map(renderNavButton)}
            </div>
          </nav>
        </div>

        {/* Bottom Interactive System Status */}
        <div className="space-y-1.5 border-t border-line-subtle p-2.5">
          <button
            type="button"
            onClick={() => requestTabChange("settings")}
            className={`flex w-full items-center rounded-lg bg-subtle/90 py-1.5 text-left transition-colors hover:bg-hover ${
              sidebarCollapsed ? "justify-center px-1.5" : "gap-2 px-2.5"
            }`}
            title={
              bootstrap.ffmpeg_path
                ? `FFmpeg: ${bootstrap.ffmpeg_path}`
                : "Chưa tìm thấy ffmpeg — bấm để cấu hình"
            }
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                bootstrap.ffmpeg_path ? "bg-success" : "bg-warning"
              }`}
            />
            {!sidebarCollapsed && (
              <span className="truncate text-[11px] font-medium text-ink-secondary">
                {bootstrap.ffmpeg_path ? "FFmpeg: Sẵn sàng" : "FFmpeg: Thiếu"}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => requestTabChange("settings")}
            className={`flex w-full items-center rounded-lg bg-subtle/90 py-1.5 text-left transition-colors hover:bg-hover ${
              sidebarCollapsed ? "justify-center px-1.5" : "gap-2 px-2.5"
            }`}
            title={
              apiKeyInput.trim()
                ? "Key: Nhập tay trong phiên"
                : bootstrap.has_api_key
                  ? `Key: ${bootstrap.masked_api_key}`
                  : "Chưa có API Key — bấm để cấu hình"
            }
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                hasEffectiveApiKey ? "bg-accent" : "bg-danger"
              }`}
            />
            {!sidebarCollapsed && (
              <span className="truncate text-[11px] font-medium text-ink-secondary">
                {apiKeyInput.trim()
                  ? "Key: Nhập tay"
                  : bootstrap.has_api_key
                    ? `Key: ${bootstrap.masked_api_key}`
                    : "Chưa có API Key"}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Frosted-Glass Top Utility Bar */}
        <header className="esg-glass-bar sticky top-0 z-30 border-b border-line/90">
          <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            {/* Mobile Brand + Active Page Title */}
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent text-inverse shadow-xs md:hidden">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <h2 className="truncate text-[15px] font-bold tracking-tight text-ink">
                  {activeNav.label}
                </h2>
                <p className="hidden truncate text-xs text-ink-muted sm:block">
                  {activeNav.desc}
                </p>
              </div>
            </div>

            {/* Right Controls: Quick Gemini Config Trigger + Theme Switcher */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuickConfigOpen((v) => !v)}
                aria-expanded={quickConfigOpen}
                title={
                  quickConfigOpen
                    ? "Thu gọn cấu hình Gemini"
                    : "Cấu hình nhanh Model, API Key & Độ phân giải"
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  quickConfigOpen
                    ? "border-accent-border-strong bg-accent-soft text-accent-text"
                    : "border-line bg-card text-ink-secondary hover:border-line-strong hover:bg-hover"
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    hasEffectiveApiKey ? "bg-success" : "bg-danger"
                  }`}
                />
                <SlidersHorizontal className="h-3.5 w-3.5 text-accent-text" />
                <span className="max-w-[140px] truncate font-mono text-[11px] sm:max-w-[200px]">
                  {selectedModel}
                </span>
                {quickConfigOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-ink-subtle" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-ink-subtle" />
                )}
              </button>
              <ThemeSwitcher />
            </div>
          </div>

          {/* Mobile Horizontal Nav (only on < md) */}
          <nav
            className="flex items-center gap-1 overflow-x-auto border-t border-line-subtle px-3 py-1.5 md:hidden"
            aria-label="Điều hướng di động"
          >
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => requestTabChange(key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-accent text-inverse shadow-2xs"
                      : "text-ink-secondary hover:bg-hover"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Collapsible Quick Config Bar */}
          {quickConfigOpen && (
            <div className="esg-animate-fade border-t border-line/80 bg-subtle/90 px-4 py-3 sm:px-6">
              <div className="mx-auto grid max-w-[1680px] gap-2.5 md:grid-cols-12">
                <div className="md:col-span-5">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-ink-secondary">
                      <KeyRound className="h-3.5 w-3.5 text-ink-subtle" />
                      API Key
                    </label>
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder={
                        bootstrap.has_api_key
                          ? "Đã lưu sẵn (để trống nếu dùng key này)"
                          : "Dán key từ https://aistudio.google.com"
                      }
                      className="esg-input min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="md:col-span-4">
                  <div className="flex items-center gap-1.5">
                    <label className="shrink-0 text-xs font-semibold text-ink-secondary">
                      Model
                    </label>
                    <SelectField
                      value={selectedModel}
                      onChange={setSelectedModel}
                      options={models.map((m) => ({ value: m, label: m }))}
                      size="xs"
                      className="min-w-0 flex-1"
                      ariaLabel="Chọn model"
                    />
                    <Button
                      variant="secondary"
                      size="xs"
                      loading={loadingModels}
                      onClick={handleRefreshModels}
                      leftIcon={
                        <RefreshCw className="h-3 w-3" />
                      }
                      title="Tải danh sách model thực tế từ tài khoản"
                    >
                      Tải
                    </Button>
                  </div>
                </div>

                <div className="md:col-span-3">
                  <div className="flex items-center gap-1.5">
                    <label className="shrink-0 text-xs font-semibold text-ink-secondary">
                      Quan sát
                    </label>
                    <SelectField
                      value={mediaRes}
                      onChange={setMediaRes}
                      options={MEDIA_RES_OPTIONS.map((o) => ({
                        value: o.value,
                        label: o.label,
                      }))}
                      size="xs"
                      className="min-w-0 flex-1"
                      ariaLabel="Mức độ quan sát media"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* Main Workspace */}
        <main
          ref={mainRef}
          className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-5 sm:px-6"
        >
          <div className={tab === "grade" ? "" : "hidden"}>
            <GradePage
              isActiveTab={tab === "grade"}
              apiKeyInput={apiKeyInput}
              model={selectedModel}
              mediaResolution={mediaRes}
              rubrics={bootstrap.rubrics}
              gradingAssignments={bootstrap.grading_assignments}
              promptProfiles={bootstrap.prompt_profiles}
              activePromptProfileId={bootstrap.active_prompt_profile_id}
              videoPresets={bootstrap.video_presets}
              ffmpegAvailable={Boolean(bootstrap.ffmpeg_path)}
              hasApiKey={hasEffectiveApiKey}
              exportDir={bootstrap.export_dir}
              hasCustomExportDir={bootstrap.has_custom_export_dir}
              onBootstrapUpdated={(next) => setBootstrap(next)}
              onAssignmentsChanged={(grading_assignments) =>
                setBootstrap((prev) =>
                  prev ? { ...prev, grading_assignments } : prev
                )
              }
              externalSelectedAssignmentId={pendingAssignmentId}
              onExternalAssignmentConsumed={() => setPendingAssignmentId(null)}
              onOpenAssignmentsManager={() => requestTabChange("assignments")}
              onOpenQuickConfig={() => setQuickConfigOpen(true)}
              onOpenSettings={() => requestTabChange("settings")}
              onSendToMediaTools={(payload) => {
                setPendingMediaHandoff(payload);
                requestTabChange("media");
              }}
            />
          </div>

          {tab === "rubrics" && (
            <RubricsPage
              rubrics={bootstrap.rubrics}
              promptProfiles={bootstrap.prompt_profiles}
              activePromptProfileId={bootstrap.active_prompt_profile_id}
              onRubricsChanged={(rubrics) =>
                setBootstrap((prev) => (prev ? { ...prev, rubrics } : prev))
              }
              onDirtyChange={setHasUnsavedChanges}
            />
          )}

          {tab === "assignments" && (
            <AssignmentsPage
              assignments={bootstrap.grading_assignments}
              rubrics={bootstrap.rubrics}
              promptProfiles={bootstrap.prompt_profiles}
              activePromptProfileId={bootstrap.active_prompt_profile_id}
              onAssignmentsChanged={(grading_assignments) =>
                setBootstrap((prev) =>
                  prev ? { ...prev, grading_assignments } : prev
                )
              }
              onUseAssignment={(assignment) => {
                setPendingAssignmentId(assignment.id);
                setHasUnsavedChanges(false);
                setTab("grade");
              }}
              onDirtyChange={setHasUnsavedChanges}
            />
          )}

          <div className={tab === "media" ? "" : "hidden"}>
            <MediaToolsPage
              apiKeyInput={apiKeyInput}
              model={selectedModel}
              videoPresets={bootstrap.video_presets}
              mp3Presets={bootstrap.mp3_presets}
              ffmpegAvailable={Boolean(bootstrap.ffmpeg_path)}
              defaultExportDir={bootstrap.export_dir}
              hasCustomExportDir={bootstrap.has_custom_export_dir}
              externalHandoff={pendingMediaHandoff}
              onExternalHandoffConsumed={() => setPendingMediaHandoff(null)}
            />
          </div>

          {tab === "history" && <HistoryPage />}

          {tab === "settings" && (
            <SettingsPage
              bootstrap={bootstrap}
              onBootstrapUpdated={(next) => {
                setBootstrap(next);
                setSelectedModel(next.default_model);
                setMediaRes(next.media_resolution);
              }}
              onDirtyChange={setHasUnsavedChanges}
            />
          )}
        </main>
      </div>

      <ConfirmDialog
        open={pendingTab !== null}
        title="Thay đổi chưa được lưu"
        description="Bạn đang có nội dung chỉnh sửa chưa lưu. Nếu chuyển sang trang khác ngay bây giờ, các thay đổi này sẽ bị mất."
        confirmLabel="Chuyển trang & bỏ thay đổi"
        cancelLabel="Ở lại trang này"
        onConfirm={() => {
          if (pendingTab) {
            setHasUnsavedChanges(false);
            setTab(pendingTab);
          }
          setPendingTab(null);
        }}
        onCancel={() => setPendingTab(null)}
      />
    </div>
  );
}

export default App;
