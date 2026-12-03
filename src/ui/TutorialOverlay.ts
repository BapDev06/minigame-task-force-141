import { el } from './kit';

/**
 * Lớp phủ màn hướng dẫn: thẻ bài học ở trên + gợi ý thao tác to giữa màn hình (khi game chạy chậm chờ người chơi).
 */
export class TutorialOverlay {
  private readonly root: HTMLDivElement;
  private readonly lessonTitle: HTMLDivElement;
  private readonly lessonText: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly arrow: HTMLDivElement;
  private readonly promptText: HTMLDivElement;
  private readonly praiseEl: HTMLDivElement;
  private praiseTimer = 0;

  constructor(container: HTMLElement, onSkip: () => void) {
    this.root = el('div', 'tut-overlay hidden');
    const card = el('div', 'tut-card');
    this.lessonTitle = el('div', 'tut-card-title');
    this.lessonText = el('div', 'tut-card-text');
    card.append(el('div', 'tut-card-kicker', 'HUẤN LUYỆN · KHÔNG TÍNH ĐIỂM'), this.lessonTitle, this.lessonText);
    this.prompt = el('div', 'tut-prompt hidden');
    this.arrow = el('div', 'tut-arrow');
    this.promptText = el('div', 'tut-prompt-text');
    this.prompt.append(this.arrow, this.promptText);
    this.praiseEl = el('div', 'tut-praise hidden', 'CHUẨN!');
    const skip = el('button', 'tut-skip', 'BỎ QUA ›');
    skip.type = 'button';
    // Không để chạm vào nút lọt xuống thành thao tác vuốt / chạm của game
    for (const ev of ['pointerdown', 'touchstart', 'mousedown'] as const) skip.addEventListener(ev, (e) => e.stopPropagation());
    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      onSkip();
    });
    this.root.append(card, this.prompt, this.praiseEl, skip);
    container.appendChild(this.root);
  }

  show(): void {
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.hidePrompt();
  }

  setLesson(title: string, text: string): void {
    this.lessonTitle.textContent = title;
    this.lessonText.textContent = text;
  }

  showPrompt(arrow: string, text: string): void {
    this.arrow.textContent = arrow;
    this.promptText.textContent = text;
    this.prompt.classList.remove('hidden');
  }

  hidePrompt(): void {
    this.prompt.classList.add('hidden');
  }

  /** Làm đúng: chữ khen bật lên chốc lát */
  praise(): void {
    this.praiseEl.classList.remove('hidden');
    window.clearTimeout(this.praiseTimer);
    this.praiseTimer = window.setTimeout(() => this.praiseEl.classList.add('hidden'), 650);
  }
}
