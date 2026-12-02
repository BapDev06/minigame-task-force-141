# Biển hiệu & poster 2 bên đường

Game tự **quét 2 thư mục này lúc build** (Vite `import.meta.glob`) và gắn ngẫu nhiên lên nhà phố:

| Thư mục | Dùng cho | Tỉ lệ khuyên dùng |
| --- | --- | --- |
| `building/` | Biển hiệu treo trên mặt tiền nhà | 3:1 (vd 900×300) |
| `wall/` | Poster / tranh tường ở tầng trệt (trộn cùng graffiti chữ) | 2:1 (vd 800×400) |

- Định dạng: `.png`, `.jpg`, `.jpeg`, `.webp`, `.svg` (SVG nhớ khai báo `width`/`height`).
- Thêm / xoá file rồi chạy lại `npm run dev` hoặc `npm run build` là xong, không cần sửa code.
- Thư mục `building/` trống → game dùng biển tên tiệm tự vẽ.
- Ảnh nên nhẹ (< 200 KB) để tải nhanh trên điện thoại.
