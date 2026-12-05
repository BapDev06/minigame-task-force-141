import '@fontsource/anton-sc';
import '@fontsource-variable/playpen-sans';
import './style.css';
import { Game } from './core/Game';
import { resetOldDataOnce } from './save/DataReset';

// Trước mọi thứ đọc localStorage: dọn dữ liệu cũ của đợt reset bảng xếp hạng
resetOldDataOnce();

const app = document.getElementById('app');
if (!app) {
  throw new Error('Không tìm thấy phần tử #app');
}

const isAnimViewer = new URLSearchParams(window.location.search).get('anim') === '1';

if (isAnimViewer) {
  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  app.appendChild(canvas);
  void import('./characters/AnimViewer').then(({ startAnimViewer }) =>
    startAnimViewer(canvas, app),
  );
} else {
  const game = new Game(app);
  game.start();

  // Dọn tài nguyên sạch sẽ khi hot-reload trong lúc phát triển
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      game.dispose();
    });
  }
}
