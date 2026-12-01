# Chiến Dịch 141 — Bộ prompt cho Claude Code

Game web lane-runner 3 làn: CSHS lái xe máy rượt tên cướp ôm bao tiền qua phố đêm Việt Nam.
Stack: **Vite + TypeScript + Three.js**. UI là HTML/CSS overlay. Font: **Anton SC** (tiêu đề) + **Playpen Sans** (nội dung).

## Cấu trúc

```
CLAUDE.md                 ← context chung, Claude Code tự đọc mỗi phiên (= Prompt 0)
design/tokens.css         ← design tokens khởi đầu (màu, font, bo góc) — cập nhật sau khi làm D0
prompts/code/phase-01.md … phase-09.md
prompts/code/fix.md       ← sửa lỗi khi phase chưa đạt nghiệm thu
prompts/code/review.md    ← review trước khi sang phase mới
prompts/design/D0.md … D8.md
```

## Cách dùng với Claude Code

1. Giải nén vào thư mục gốc của repo game (CLAUDE.md nằm ở root).
2. Mở Claude Code trong thư mục đó và gõ:
   `Làm theo prompts/code/phase-01.md`
3. Chạy thử, đối chiếu **Tiêu chí nghiệm thu** cuối mỗi file. Đạt thì gõ tiếp `Làm theo prompts/code/phase-02.md`.
4. Chưa đạt → mở `prompts/code/fix.md`, điền chỗ `[...]` rồi dán vào.
5. Trước mỗi phase mới (đặc biệt trước 4, 7, 8) nên chạy `prompts/code/review.md`.

| Phase | Kết quả |
| --- | --- |
| 1–3 | Đường 3 làn, điều khiển, segment JSON + vấp là thua |
| 4–6 | **Prototype Casual 190s đầy đủ luật** (hình khối placeholder) → playtest cân bằng |
| 7 | Endless + ví tiền + nâng cấp buff |
| 8 | Art pass: model, ánh sáng đêm, UI theo design D0–D8, âm thanh |
| 9 | Cutscene thật, polish, deploy |

## Luồng Design

Dán `prompts/design/D0.md` vào tool thiết kế trước (Claude Design, Figma AI…), giữ nguyên bảng màu/font cho D1–D8.
Nên làm D4 (component) và D5 (icon) sớm. Kết quả D0 → cập nhật `design/tokens.css`; ảnh D1–D8 bỏ vào `design/screens/` để Phase 8 dùng.
