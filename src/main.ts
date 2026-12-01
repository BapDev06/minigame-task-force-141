import './style.css';
import { Game } from './core/Game';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Không tìm thấy phần tử #app');
}

const game = new Game(app);
game.start();

// Dọn tài nguyên sạch sẽ khi hot-reload trong lúc phát triển
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.dispose();
  });
}
