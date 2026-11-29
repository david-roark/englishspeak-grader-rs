# EnglishSpeak Grader — Design System (`DESIGN.md`)

> **Mục đích tài liệu:** Đây là chuẩn thiết kế bắt buộc cho mọi nhà phát triển và **AI coding agents** khi xây dựng, sửa đổi hoặc mở rộng giao diện của **EnglishSpeak Grader** (`ui/`). Mọi màn hình mới, component mới và bản nâng cấp UI phải tuân thủ nghiêm ngặt các token, nguyên tắc bố cục và quy ước tương tác trong tài liệu này.

---

## 1. Triết lý thiết kế: *Warm Academic Studio*

EnglishSpeak Grader là công cụ desktop chuyên dụng cho **giáo viên tiếng Anh** chấm hàng chục video bài nói liên tục trong nhiều giờ. Giao diện phải tạo cảm giác:

1. **Êm mắt & ít mệt mỏi thị giác (Low Visual Fatigue):** Hỗ trợ 6 bộ chủ đề cố định (**Sáng chuẩn**, **Giấy ấm**, **Xám sương**, **Tối chuẩn**, **Đêm sâu**, **Rừng đêm**) với bảng màu nền/chữ/accent khóa sẵn đồng bộ, tránh tương phản gắt, tránh viền dày chằng chịt.
2. **Phân cấp thông tin rõ ràng (Calm Visual Hierarchy):** Nội dung quan trọng nhất — **Video bài nói**, **Bảng điểm & Tiêu chí**, **Nút hành động chính (Primary CTA)** — luôn nổi bật ngay trong tầm mắt; các cài đặt phụ được gom gọn vào Drawer hoặc Popover.
3. **Tin cậy & chuyên nghiệp kiểu công cụ học thuật (Editorial Precision):** Số liệu điểm số và timestamp luôn dùng `tabular-nums` / `font-mono`, thẻ nhận xét có mã màu ngữ nghĩa rõ ràng (Điểm mạnh = Emerald, Điểm yếu = Rose, Gợi ý = Amber, Luyện tập = Accent).
4. **Phản hồi tinh tế, không gây nhiễu (Quiet Micro-interactions):** Chỉ các nút CTA chính mới nâng độ nổi khi hover; tuyệt đối không làm rung/nhảy hàng loạt icon button, tab hay dòng bảng.

---

## 2. Kiến trúc Design Tokens (3 tầng)

Hệ thống token được đồng bộ giữa **file chuẩn JSON** và **CSS Custom Properties**:

| Tầng | Tệp nguồn | Vai trò |
| :--- | :--- | :--- |
| **Tầng 1 — Source of Truth (DTCG JSON)** | [`design/tokens.json`](design/tokens.json) | Định nghĩa chuẩn W3C Design Tokens để con người và AI agents tra cứu nhanh. |
| **Tầng 2 — Semantic CSS Variables** | [`ui/src/styles/tokens.css`](ui/src/styles/tokens.css) | Biến CSS theo ngữ nghĩa (`--surface-*`, `--text-*`, `--border-*`, `--accent-*`, `--status-*`, `--radius-*`, `--shadow-*`, `--motion-*`), tự động đổi theo `data-theme` (`light`, `sepia`, `mist`, `dark`, `midnight`, `forest`) và `data-color-scheme`. |
| **Tầng 3 — Primitives & Component Classes** | [`ui/src/styles/components.css`](ui/src/styles/components.css) & [`ui/src/components/ui/`](ui/src/components/ui/index.ts) | Các class chuẩn (`.esg-card`, `.esg-btn-primary`, `.esg-input`, `.esg-glass-bar`) và React primitives (`Button`, `Card`, `Badge`, `Alert`, `EmptyState`). |

### 2.1. Surface & Elevation Tokens

| Token | Light | Dark | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| `--surface-canvas` | `#f6f7fb` | `#0b1120` | Nền tổng thể ứng dụng |
| `--surface-card` | `#ffffff` | `#111a2e` | Thẻ nội dung chính, sidebar, modal, drawer |
| `--surface-subtle` | `#f1f4f9` | `#17223a` | Vùng lồng bên trong thẻ (inset box, segmented track, metadata strip) |
| `--surface-hover` | `#f8fafc` | `#1d2b47` | Nền hover cho dòng bảng, danh sách, nút phụ |
| `--surface-glass` | `rgba(255,255,255,0.84)` | `rgba(17,26,46,0.85)` | Topbar cố định có `backdrop-filter: blur(12px)` |
| `--surface-overlay` | `rgba(15,23,42,0.46)` | `rgba(2,6,23,0.72)` | Lớp phủ nền cho Modal & Slide-over Drawer |

### 2.2. Text & Border Tokens

- `--text-primary`: Tiêu đề, nội dung chính, nhãn trường quan trọng (tương phản WCAG AAA/AA).
- `--text-secondary`: Mô tả phụ, nội dung nhận xét, nhãn phụ.
- `--text-muted`: Thời gian, đường dẫn file, ghi chú phụ trợ (tối thiểu tương phản 4.5:1).
- `--border-subtle`: Đường phân tách nhẹ bên trong thẻ (`border-b`, `divide-y`).
- `--border-default`: Viền chuẩn của thẻ, ô nhập liệu, nút secondary.
- `--border-strong`: Viền khi hover ô nhập liệu hoặc nhấn mạnh khung.

### 2.3. Accent & Semantic Status Tokens

- **Accent cố định theo Theme (`--accent-solid`, `--accent-solid-hover`, `--accent-text`, `--accent-text-strong`, `--accent-soft-bg`, `--accent-soft-hover`, `--accent-soft-border`, `--accent-strong-border`):** Mỗi chủ đề cố định khóa sẵn một bảng màu nhấn tương thích (Light/Dark → Indigo, Sepia → Amber, Mist/Midnight → Sky, Forest → Emerald).
  - *Sử dụng qua Tailwind v4 (`@theme inline` trong `ui/src/index.css`):* Dùng các utility ngữ nghĩa (`bg-canvas`, `bg-card`, `bg-subtle`, `bg-muted`, `bg-hover`, `text-ink`, `text-ink-secondary`, `text-ink-muted`, `text-ink-subtle`, `border-line`, `bg-accent`, `bg-accent-soft`, `text-accent-text`, `bg-success-soft`, `bg-warning-soft`, `bg-danger-soft`, `bg-info-soft`...) thay cho các lớp màu thô (`bg-white`, `slate-*`, `indigo-*`, `emerald-*`, `amber-*`, `rose-*`, `sky-*`).
- **Trạng thái ngữ nghĩa (`--status-{success|warning|danger|info}-{solid|bg|border|text}`):**
  - **Success (`emerald`):** Đã xác định tên học sinh, xuất Excel thành công, FFmpeg sẵn sàng, điểm tốt (>= 80%).
  - **Warning (`amber`):** Tên tạm cần gán lại, thiếu FFmpeg, gợi ý cải thiện, điểm trung bình (50–64%).
  - **Danger (`rose`):** Lỗi API, hành động xóa, thiếu API Key, điểm yếu / điểm dưới 50%.
  - **Info (`sky`):** Thông tin gợi ý trung tính.

### 2.4. Typography & Thang chữ

- **Font chính:** `"Be Vietnam Pro"` (tối ưu dấu tiếng Việt), hỗ trợ chuyển đổi sang `"Lexend"`, `"Noto Sans"`, System, Serif, Mono trong `ThemeProvider`.
- **Font số/mã:** `--app-font-mono` kèm `tabular-nums` cho điểm số, phần trăm, timestamp, ID bản ghi.
- **Ngưỡng cỡ chữ tối thiểu:** **Không dùng chữ nhỏ hơn `11px` (`--text-micro`)** trong giao diện mới. Hạn chế tối đa `text-[10px]`; dùng `text-xs` (`12px`) cho metadata và `text-sm` (`14px`) cho nội dung đọc chính.

| Vai trò | Token | Cỡ mặc định | Font Weight |
| :--- | :--- | :--- | :--- |
| Nhãn badge / table header | `--text-micro` | `11px` | `600` (`uppercase tracking-wider`) |
| Metadata / nút nhỏ | `--text-caption` | `12px` | `500–600` |
| Điều hướng / bảng / danh sách | `--text-body-sm` | `13px` | `500–600` |
| Văn bản chính / ô nhập liệu | `--text-body` | `14px` | `400–500` |
| Tiêu đề thẻ / drawer | `--text-title-sm` | `16px` | `700` |
| Tiêu đề khối / tên học sinh | `--text-title-md` | `18px` | `700` |
| Tổng điểm / chỉ số chính | `--text-metric` | `28px` | `800` (`tabular-nums`) |

### 2.5. Spacing, Radius, Elevation & Motion

- **Nhịp khoảng cách (4px grid):** Padding thẻ chuẩn là `16px` (`p-4`) hoặc `20px` (`p-5`); khoảng cách giữa các thẻ là `16px` (`gap-4` / `space-y-4`); không dùng các giá trị lẻ như `p-3.5` tràn lan khi không cần thiết.
- **Bo góc thống nhất:**
  - `rounded-md` (`8px`): Input, button, select trigger, chip nhỏ.
  - `rounded-xl` (`12px`): Card, alert, dropdown menu, sidebar nav item.
  - `rounded-2xl` (`16px`): Modal dialog, featured empty state, studio panel lớn.
  - `rounded-full`: Badge trạng thái, avatar, thanh progress.
- **Chuyển động:** Dùng `esg-animate-fade`, `esg-animate-scale` (cho modal/popover), `esg-animate-slide-right` (cho slide-over drawer). Luôn tôn trọng `@media (prefers-reduced-motion: reduce)`.

---

## 3. Kiến trúc Bố cục (Shell & Page Patterns)

1. **App Shell (`App.tsx`):**
   - **Sidebar trái (`w-60` mở rộng / `w-16` thu gọn):** Chia rõ 2 nhóm điều hướng có tiêu đề nhóm nhỏ:
     - *Chấm điểm:* Chấm bài, Đề chấm lẻ, Rubric, Lịch sử.
     - *Công cụ & Hệ thống:* Xưởng Media, Cài đặt & Prompt.
     - Mục đang chọn có nền accent dịu + **thanh chỉ báo dọc (active pill)** bên trái.
     - Khối trạng thái hệ thống dưới cùng (`FFmpeg`, `API Key`) là **nút bấm được** — bấm vào để mở nhanh tab *Cài đặt & Prompt*.
   - **Top Utility Bar (sticky + `.esg-glass-bar`):** Hiển thị tiêu đề trang + mô tả ngắn bên trái; bên phải gồm nút cấu hình nhanh Gemini (hiển thị model hiện tại + chấm trạng thái API key) và `ThemeSwitcher`.
   - **Container nội dung:** `max-w-[1680px]`, padding ngang `px-4 sm:px-6`, padding dọc `py-5`.
2. **Split Workspace (`GradePage`, `MediaToolsPage`):**
   - Bố cục 12 cột: cột trái `md:col-span-5 xl:col-span-4` (`md:sticky md:top-16`) chứa thao tác nhập liệu & nút hành động chính; cột phải `md:col-span-7 xl:col-span-8` hiển thị kết quả, tiến trình và nhận xét.
   - Các cấu hình nâng cao (đề bài, ảnh đề, thang điểm, prompt profile) đặt trong **Slide-over Drawer** trượt từ phải sang để giữ màn hình chính thoáng đãng.
3. **Master-Detail (`HistoryPage`, `RubricsPage`, `AssignmentsPage`):**
   - Thanh công cụ (tìm kiếm + bộ lọc + chuyển chế độ xem) nằm gọn trong một thanh top bar thống nhất phía trên.
   - Danh sách trái có thanh cuộn độc lập, thẻ đang chọn có viền accent + bóng nhẹ.

---

## 4. Bộ UI Primitives dùng chung (`ui/src/components/ui/`)

Các AI agents **phải ưu tiên tái sử dụng** các component chuẩn trong `ui/src/components/ui/index.ts` thay vì tự viết lặp lại chuỗi Tailwind dài:

- **`Button`**: Hỗ trợ `variant` (`"primary" | "secondary" | "soft" | "ghost" | "danger" | "success"`) và `size` (`"xs" | "sm" | "md" | "lg"`). Tự động chuẩn hóa chiều cao, focus ring, disabled state và loading spinner.
- **`Card`**: Container chuẩn sử dụng `--surface-card`, `--border-default`, `--shadow-xs`, hỗ trợ `padding` (`"none" | "sm" | "md" | "lg"`) và `elevated`.
- **`Badge`**: Nhãn trạng thái theo `tone` (`"neutral" | "accent" | "success" | "warning" | "danger" | "info"`).
- **`Alert`**: Khối thông báo lỗi / cảnh báo / thành công / thông tin nhất quán với icon ngữ nghĩa rõ ràng (không dùng emoji `❌` / `⚠️` rời rạc trong khung cảnh báo mới).
- **`EmptyState`**: Trạng thái rỗng có icon khung mềm, tiêu đề rõ ràng, mô tả ngắn gọn và slot hành động/hướng dẫn.

---

## 5. Quy tắc bắt buộc cho AI Agents (Do & Don't)

### Nên làm (DO)
- **Đọc `DESIGN.md` và `design/tokens.json` trước** khi thêm trang mới hoặc sửa UI.
- **Tái sử dụng** `Button`, `Card`, `Badge`, `Alert`, `EmptyState`, `SelectField`, `ConfirmDialog` từ `ui/src/components/`.
- **Đảm bảo tương thích đa theme:** Kiểm tra component hoạt động tốt trên cả 6 theme cố định (`light`, `sepia`, `mist`, `dark`, `midnight`, `forest`) — **TUYỆT ĐỐI KHÔNG** dùng các lớp màu thô (`bg-white`, `text-white`, `slate-*`, `indigo-*`, `emerald-*`, `amber-*`, `rose-*`, `sky-*`, `gray-*`) hay hardcode mã hex trong component; luôn dùng token ngữ nghĩa (`bg-card`, `text-ink`, `border-line`, `bg-accent`, `bg-success-soft`, ...).
- **Dùng `focus-visible`** (`esg-focus-ring`) cho mọi thành phần tương tác bằng bàn phím, và `aria-label` cho mọi nút chỉ có icon.
- **Hiển thị số liệu bằng `tabular-nums`** để cột điểm, phần trăm và thời lượng không bị nhảy chữ.
- **Màu hóa điểm số theo ngữ nghĩa** trong các thẻ kết quả: `>= 80%` (Success/Emerald), `65–79%` (Accent), `50–64%` (Warning/Amber), `< 50%` (Danger/Rose).

### Tránh làm (DON'T)
- **KHÔNG** viết CSS global ép `transform` hoặc `box-shadow` lên mọi thẻ `button` (gây giật giao diện trên icon button và tab).
- **KHÔNG** lồng quá 2 lớp thẻ có viền đậm (`border-slate-200`) chồng lên nhau — dùng `--surface-subtle` không viền hoặc viền `--border-subtle` cho vùng lồng bên trong.
- **KHÔNG** dùng chữ `text-[9px]` hoặc lạm dụng `text-[10px]` cho nội dung cần đọc.
- **KHÔNG** đặt nhiều hơn 1 nút `variant="primary"` trong cùng một vùng thao tác (card hoặc modal footer).
- **KHÔNG** phá vỡ thuộc tính `data-theme`, `data-color-scheme`, `--accent-solid`, `--text-primary` vì `ThemeProvider` và unit test (`theme.test.tsx`) phụ thuộc trực tiếp vào chúng.
