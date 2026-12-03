import { Storage } from '../save/Storage';
import { MissionSystem } from '../systems/MissionSystem';
import { el, iconButton, UiSound, vnd } from './kit';
import { uiIcon, type UiIcon } from './uiIcons';

export interface MainMenuActions {
  onPlay: () => void;
  onLeaderboard: () => void;
  onMissions: () => void;
  onUpgrades: () => void;
  onCredits: () => void;
  onSettings: () => void;
  onRename: () => void;
}

/**
 * Menu chính gọn: thanh trên (cán bộ · ví · cài đặt), logo nhỏ, khoảng giữa để thấy cảnh 3D đời thường,
 * dưới cùng là nút CHƠI to + hàng nút tròn (Xếp hạng, Nhiệm vụ, Nâng cấp, Credit). Mọi thông tin khác mở bằng hộp thoại.
 */
export class MainMenu {
  readonly root: HTMLDivElement;
  private readonly walletEl: HTMLSpanElement;
  private readonly nameEl: HTMLSpanElement;
  private readonly missionBadge: HTMLSpanElement;

  constructor(container: HTMLElement, a: MainMenuActions) {
    this.root = el('div', 'mm hidden');

    // Thanh trên
    const top = el('div', 'mm-top');
    const officer = el('button', 'mm-chip mm-officer');
    officer.type = 'button';
    officer.innerHTML = `<span class="mm-badge141">141</span>`;
    this.nameEl = el('span', 'mm-name');
    officer.appendChild(this.nameEl);
    officer.addEventListener('click', () => {
      UiSound.click();
      a.onRename();
    });
    const right = el('div', 'mm-top-right');
    const wallet = el('div', 'mm-chip mm-wallet', uiIcon('coins', 18));
    this.walletEl = el('span');
    wallet.appendChild(this.walletEl);
    right.append(wallet, iconButton('settings', 'Cài đặt', a.onSettings));
    top.append(officer, right);

    // Logo
    const logo = el('div', 'mm-logo', '<div class="mm-kicker">TỔ CÔNG TÁC ĐẶC BIỆT</div><h1>CHIẾN DỊCH <span>141</span></h1>');

    // Dưới cùng
    const bottom = el('div', 'mm-bottom');
    const play = el('button', 'mm-play', `${uiIcon('play', 30)}<span>CHƠI</span>`);
    play.type = 'button';
    play.addEventListener('click', () => {
      UiSound.click();
      a.onPlay();
    });
    const row = el('div', 'mm-row');
    const square = (icon: UiIcon, label: string, fn: () => void): HTMLButtonElement => {
      const b = el('button', 'mm-sq', `${uiIcon(icon, 26)}<span>${label}</span>`);
      b.type = 'button';
      b.addEventListener('click', () => {
        UiSound.click();
        fn();
      });
      return b;
    };
    const missions = square('missions', 'Nhiệm vụ', a.onMissions);
    this.missionBadge = el('span', 'mm-dot hidden');
    missions.appendChild(this.missionBadge);
    row.append(square('trophy', 'Xếp hạng', a.onLeaderboard), missions, square('upgrade', 'Nâng cấp', a.onUpgrades), square('info', 'Credit', a.onCredits));
    bottom.append(play, row);

    // Số phiên bản chìm ở góc dưới phải
    const ver = el('div', 'mm-version', `v${__APP_VERSION__}`);
    this.root.append(top, logo, bottom, ver);
    container.appendChild(this.root);
  }

  /** Cập nhật ví, tên cán bộ, chấm đỏ nhiệm vụ */
  refresh(): void {
    this.walletEl.textContent = vnd(Storage.getWallet());
    this.nameEl.textContent = Storage.getProfile().name || 'Đặt tên cán bộ';
    const n = MissionSystem.claimableCount();
    this.missionBadge.textContent = String(n);
    this.missionBadge.classList.toggle('hidden', n === 0);
  }

  show(): void {
    this.refresh();
    this.root.classList.remove('hidden');
    this.root.classList.remove('enter');
    void this.root.offsetWidth;
    this.root.classList.add('enter');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  dispose(): void {
    this.root.remove();
  }
}
