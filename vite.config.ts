import { defineConfig, loadEnv, type Plugin } from 'vite';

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
    plugins: [siteMeta((env.VITE_SITE_URL ?? '').trim())],
  };
});
