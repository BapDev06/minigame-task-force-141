import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // Dev chạy ở '/', còn bản production build cho GitHub Pages dùng đúng subpath của repo
  base: command === 'build' ? '/minigame-task-force-141/' : '/',
}));
