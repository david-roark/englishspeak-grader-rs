import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ForwardedRef,
} from "react";
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react";
import { api } from "../lib/api";

interface LocalMediaPlayerProps {
  path: string;
  kind: "audio" | "video";
  className?: string;
  playbackRate?: number;
  videoFilterStyle?: string;
  onTimeUpdate?: (currentTimeSecs: number) => void;
  onLoadedMetadata?: () => void;
  onEnded?: () => void;
}

function assignMediaRef(
  target: ForwardedRef<HTMLMediaElement>,
  node: HTMLMediaElement | null
) {
  if (typeof target === "function") {
    target(node);
  } else if (target) {
    target.current = node;
  }
}

function describeMediaError(err: MediaError | null): string {
  if (!err) return "Trình phát media trong app không đọc được file này.";
  switch (err.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return "Quá trình tải media đã bị hủy.";
    case MediaError.MEDIA_ERR_NETWORK:
      return "Lỗi luồng dữ liệu khi đọc file media cục bộ.";
    case MediaError.MEDIA_ERR_DECODE:
      return "Không giải mã được codec của file này trong WebView.";
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "Định dạng hoặc codec của file chưa được WebView hỗ trợ trực tiếp.";
    default:
      return err.message || "Không phát được file media trong app.";
  }
}

export const LocalMediaPlayer = forwardRef<
  HTMLMediaElement,
  LocalMediaPlayerProps
>(function LocalMediaPlayer(
  {
    path,
    kind,
    className,
    playbackRate = 1,
    videoFilterStyle,
    onTimeUpdate,
    onLoadedMetadata,
    onEnded,
  },
  ref
) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [retriedAuth, setRetriedAuth] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [authorizedSrc, setAuthorizedSrc] = useState<{
    path: string;
    src: string;
  } | null>(null);
  const internalMediaRef = useRef<HTMLMediaElement | null>(null);

  const bindMediaRef = useCallback(
    (node: HTMLMediaElement | null) => {
      internalMediaRef.current = node;
      assignMediaRef(ref, node);
      if (node && Number.isFinite(playbackRate) && playbackRate > 0) {
        node.playbackRate = playbackRate;
      }
    },
    [ref, playbackRate]
  );

  useEffect(() => {
    const node = internalMediaRef.current;
    if (node && Number.isFinite(playbackRate) && playbackRate > 0) {
      node.playbackRate = playbackRate;
    }
  }, [playbackRate, path, reloadKey]);

  useEffect(() => {
    setErrorMsg(null);
    setReloadKey(0);
    setRetriedAuth(false);
  }, [path]);

  useEffect(() => {
    let cancelled = false;
    const maybeAuthorize = (
      api as { authorizeMediaPath?: (p: string) => Promise<string> }
    ).authorizeMediaPath;
    if (typeof maybeAuthorize !== "function") {
      return;
    }
    const currentUrl = api.mediaUrl(path);
    void maybeAuthorize(path)
      .then((freshUrl) => {
        if (!cancelled && freshUrl) {
          let isSameDecoded = freshUrl === currentUrl;
          if (!isSameDecoded) {
            try {
              isSameDecoded =
                decodeURIComponent(freshUrl) === decodeURIComponent(currentUrl);
            } catch {
              isSameDecoded = false;
            }
          }
          if (!isSameDecoded) {
            setAuthorizedSrc({ path, src: freshUrl });
          }
        }
      })
      .catch(() => {
        // Fallback synchronously computed url handles offline/mock cases; onError reports playback failures
      });
    return () => {
      cancelled = true;
    };
  }, [path, reloadKey]);

  const src =
    authorizedSrc && authorizedSrc.path === path
      ? authorizedSrc.src
      : api.mediaUrl(path);

  function handlePlaybackError(mediaError: MediaError | null) {
    const maybeAuthorize = (
      api as { authorizeMediaPath?: (p: string) => Promise<string> }
    ).authorizeMediaPath;
    if (!retriedAuth && typeof maybeAuthorize === "function") {
      setRetriedAuth(true);
      void maybeAuthorize(path)
        .then((freshUrl) => {
          if (freshUrl && freshUrl !== src) {
            setAuthorizedSrc({ path, src: freshUrl });
            setReloadKey((k) => k + 1);
            setErrorMsg(null);
          } else {
            const msg = describeMediaError(mediaError);
            setErrorMsg(msg);
            void (api as { logClientEvent?: (l: string, c: string, m: string) => Promise<void> }).logClientEvent?.(
              "ERROR",
              "player",
              `Lỗi phát ${path.split(/[/\\]/).pop() || path}: ${msg}`
            );
          }
        })
        .catch(() => {
          const msg = describeMediaError(mediaError);
          setErrorMsg(msg);
          void (api as { logClientEvent?: (l: string, c: string, m: string) => Promise<void> }).logClientEvent?.(
            "ERROR",
            "player",
            `Lỗi phát ${path.split(/[/\\]/).pop() || path}: ${msg}`
          );
        });
      return;
    }
    const msg = describeMediaError(mediaError);
    setErrorMsg(msg);
    void (api as { logClientEvent?: (l: string, c: string, m: string) => Promise<void> }).logClientEvent?.(
      "ERROR",
      "player",
      `Lỗi phát ${path.split(/[/\\]/).pop() || path}: ${msg}`
    );
  }

  return (
    <div className="space-y-1.5">
      {kind === "audio" ? (
        <audio
          key={reloadKey}
          ref={bindMediaRef}
          src={src}
          controls
          preload="auto"
          onLoadedMetadata={() => {
            setErrorMsg(null);
            onLoadedMetadata?.();
          }}
          onTimeUpdate={(e) => onTimeUpdate?.(e.currentTarget.currentTime)}
          onSeeked={(e) => onTimeUpdate?.(e.currentTarget.currentTime)}
          onEnded={() => onEnded?.()}
          onError={(e) => handlePlaybackError(e.currentTarget.error)}
          className={className ?? "w-full"}
        />
      ) : (
        <div
          className={
            isPortrait
              ? "flex justify-center overflow-hidden rounded-lg bg-media"
              : "overflow-hidden rounded-lg bg-media"
          }
        >
          <video
            key={reloadKey}
            ref={bindMediaRef}
            src={src}
            controls
            playsInline
            preload="auto"
            style={videoFilterStyle ? { filter: videoFilterStyle } : undefined}
            onLoadedMetadata={(e) => {
              setErrorMsg(null);
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                setIsPortrait(v.videoHeight > v.videoWidth);
              }
              onLoadedMetadata?.();
            }}
            onTimeUpdate={(e) => onTimeUpdate?.(e.currentTarget.currentTime)}
            onSeeked={(e) => onTimeUpdate?.(e.currentTarget.currentTime)}
            onEnded={() => onEnded?.()}
            onError={(e) => handlePlaybackError(e.currentTarget.error)}
            className={
              className ??
              (isPortrait
                ? "max-h-[min(56vh,460px)] w-auto max-w-full object-contain"
                : "aspect-video max-h-[300px] w-full object-contain")
            }
          />
        </div>
      )}

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-soft px-3 py-2 text-xs text-warning-strong">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-text" />
            <div>
              <p className="font-medium">{errorMsg}</p>
              <p className="text-[11px] text-warning-text">
                Bạn vẫn có thể chấm điểm / xử lý FFmpeg bình thường hoặc mở bằng trình phát của hệ thống.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setRetriedAuth(false);
                setReloadKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-warning-border bg-card px-2 py-1 text-[11px] font-semibold text-warning-strong hover:bg-warning-soft-hover"
            >
              <RefreshCw className="h-3 w-3" />
              Thử lại
            </button>
            <button
              type="button"
              onClick={() => void api.openLocalFile(path)}
              className="inline-flex items-center gap-1 rounded-md bg-warning-hover px-2.5 py-1 text-[11px] font-semibold text-inverse hover:bg-warning-hover"
            >
              <ExternalLink className="h-3 w-3" />
              Mở trình phát ngoài
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
