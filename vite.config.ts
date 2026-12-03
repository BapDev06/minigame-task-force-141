import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Phiên bản trong package.json → hằng __APP_VERSION__ (hiện chìm ở menu + Cài đặt) */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/**
 * SEO / ảnh chia sẻ: thẻ og:image, twitter:image, canonical cần URL tuyệt đối.
 * Đặt VITE_SITE_URL (vd https://mpc-ou.github.io/minigame-task-force-141/) lúc build để có link đầy đủ;
 * không đặt thì dùng đường dẫn tương đối (Facebook/Zalo có thể không lấy được ảnh).
 */
function siteMeta(siteUrl: string): Plugin {
  const base = siteUrl ? siteUrl.replace(/\/?$/, '/') : './';
  return {
    name: 'cd141-site-meta',
    transformIndexHtml(html) {
      return html.replaceAll('__SITE_URL__', base);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    // Đường dẫn tương đối: bản build chạy được ở mọi server/subpath (GitHub Pages, server tĩnh local...)
    base: './',
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [siteMeta((env.VITE_SITE_URL ?? '').trim())],
  };
});
