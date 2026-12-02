import { defineConfig } from 'vite';

export default defineConfig({
  // Đường dẫn tương đối: bản build chạy được ở mọi server/subpath (GitHub Pages, server tĩnh local...)
  base: './',
});
