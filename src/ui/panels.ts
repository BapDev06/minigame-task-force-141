import { DAY, GRAPHICS_OPTIONS, type BuffType } from '../config';
import { CREDITS } from '../data/credits';
import { Storage, type SaveSettings } from '../save/Storage';
import { Fullscreen } from '../services/Fullscreen';
import { PerfGovernor } from '../systems/PerfGovernor';
import { LEADERBOARD } from '../config';
import { LeaderboardApi, LeaderboardError, type LeaderboardEntry } from '../services/LeaderboardApi';
import { MissionSystem, type MissionView } from '../systems/MissionSystem';
import { UpgradeSystem, type GameMode } from '../systems/UpgradeSystem';
import { BUFF_COLORS, iconSvg } from './icons';
import { button, el, num, UiSound, vnd } from './kit';
import type { Modal } from './Modal';
import { uiIcon } from './uiIcons';

/** Nội dung các hộp thoại của menu (mỗi hàm dựng 1 thân hộp thoại) */

const BUFF_META: ReadonlyArray<{ id: BuffType; name: string; desc: string }> = [
  { id: 'csgt', name: 'CSGT Dọn đường', desc: 'Tăng tốc, bất tử, đẩy vật cản dạt lề' },
  { id: 'cscd', name: 'Khiên CSCĐ', desc: 'Xe CSCĐ cầm khiên đỡ 1 va chạm' },
  { id: 'vacuum', name: 'Máy hút bụi', desc: 'Hút tiền 3 làn bán kính 15 m' },
  { id: 'double', name: 'Nhân đôi tiền', desc: 'Mọi tờ tiền nhặt được x2' },
  { id: 'exp', name: 'x2 EXP', desc: 'Mọi điểm kiếm được x2 (chỉ Vô tận)' },
];

// ===== Chọn chế độ =====
export function playModePanel(onPick: (mode: GameMode) => void, onSettings?: (s: Readonly<SaveSettings>) => void): HTMLElement {
  const outer = el('div', 'mode-panel');
  const wrap = el('div', 'mode-grid');
  // Nút tròn đổi ngày / đêm (áp dụng ngay lên cảnh menu phía sau)
  const dn = el('button', 'daynight-btn');
  dn.type = 'button';
  const paint = (): void => {
    const day = Storage.getSettings().dayMode;
    dn.classList.toggle('is-day', day);
    dn.innerHTML = `<span class="dn-ico">${day ? '☀' : '☾'}</span><span class="dn-lbl">${day ? 'NGÀY' : 'ĐÊM'}</span>`;
    dn.setAttribute('aria-label', day ? 'Đang chơi ban ngày, bấm để đổi sang đêm' : 'Đang chơi ban đêm, bấm để đổi sang ngày');
  };
  paint();
  dn.addEventListener('click', () => {
    UiSound.click();
    Storage.updateSettings({ dayMode: !Storage.getSettings().dayMode });
    onSettings?.(Storage.getSettings());
    paint();
  });
  outer.append(dn, wrap);
  const data = Storage.data;
  const card = (mode: GameMode, title: string, sub: string, best: string, icon: 'flag' | 'infinity'): HTMLElement => {
    const c = el('button', `mode-card mode-${mode}`);
    c.type = 'button';
    c.innerHTML =
      `<div class="mode-ico">${uiIcon(icon, 34)}</div><div class="mode-name">${title}</div>` +
      `<div class="mode-sub">${sub}</div><div class="mode-best">${best}</div>`;
    c.addEventListener('click', () => {
      UiSound.click();
      onPick(mode);
    });
    return c;
  };
  wrap.append(
    card('casual', 'THƯỜNG', 'Truy đuổi theo cốt truyện, bắt gọn tên cướp', `Kỷ lục ${num(data.bestScoreCasual)} điểm`, 'flag'),
    card('endless', 'ENDLESS', 'Chạy vô tận, áp dụng nâng cấp buff', `Kỷ lục ${num(data.bestDistance)} m`, 'infinity'),
  );
  return outer;
}

// ===== Cài đặt =====
export function settingsPanel(onChange: (s: Readonly<SaveSettings>) => void): HTMLElement {
  const wrap = el('div', 'settings-list');
  const render = (): void => {
    const s = Storage.getSettings();
    wrap.replaceChildren();
    const row = (label: string, value: string, act: () => void, disabled = false): void => {
      const r = el('button', `set-row${disabled ? ' disabled' : ''}`);
      r.type = 'button';
      r.innerHTML = `<span>${label}</span><b>${value}</b>`;
      r.disabled = disabled;
      r.addEventListener('click', () => {
        UiSound.click();
        act();
        onChange(Storage.getSettings());
        render();
      });
      wrap.appendChild(r);
    };
    // Thanh kéo âm lượng 0–100% (áp dụng ngay khi kéo, không dựng lại danh sách)
    const slider = (label: string, value: number, set: (v: number) => void): void => {
      const r = el('label', 'set-row set-slider');
      const pct = el('b', '', `${Math.round(value * 100)}%`);
      const input = el('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '5';
      input.value = String(Math.round(value * 100));
      input.addEventListener('input', () => {
        const v = Number(input.value) / 100;
        pct.textContent = `${input.value}%`;
        set(v);
        onChange(Storage.getSettings());
      });
      input.addEventListener('change', () => UiSound.click());
      r.append(el('span', '', label), input, pct);
      wrap.appendChild(r);
    };
    // Thanh kéo khoảng [min, max], hiện theo % so với 1
    const sliderRange = (label: string, value: number, min: number, max: number, set: (v: number) => void): void => {
      const r = el('label', 'set-row set-slider');
      const pct = el('b', '', `${Math.round(value * 100)}%`);
      const input = el('input');
      input.type = 'range';
      input.min = String(Math.round(min * 100));
      input.max = String(Math.round(max * 100));
      input.step = '5';
      input.value = String(Math.round(value * 100));
      input.addEventListener('input', () => {
        pct.textContent = `${input.value}%`;
        set(Number(input.value) / 100);
        onChange(Storage.getSettings());
      });
      input.addEventListener('change', () => UiSound.click());
      r.append(el('span', '', label), input, pct);
      wrap.appendChild(r);
    };
    const low = s.quality === 'low';
    const qLabel = { low: 'THẤP', medium: 'VỪA', high: 'CAO' } as const;
    const order = ['low', 'medium', 'high'] as const;
    row('Âm thanh', s.muted ? 'TẮT' : 'BẬT', () => Storage.updateSettings({ muted: !s.muted }));
    slider('Âm lượng hiệu ứng', s.sfxVolume, (v) => Storage.updateSettings({ sfxVolume: v }));
    slider('Âm lượng nhạc', s.musicVolume, (v) => Storage.updateSettings({ musicVolume: v }));
    if (Fullscreen.supported) row('Toàn màn hình', Fullscreen.active ? 'BẬT' : 'TẮT', () => void Fullscreen.toggle().then(render));
    row('Rung phản hồi', s.vibrate ? 'BẬT' : 'TẮT', () => Storage.updateSettings({ vibrate: !s.vibrate }));
    row('Đồ họa', qLabel[s.quality], () => Storage.updateSettings({ quality: order[(order.indexOf(s.quality) + 1) % 3] }));
    // Máy yếu: game tự hạ đồ hoạ khi FPS tụt (tắt hiệu ứng, độ phân giải 1x, bớt bóng) → cho xem + đặt lại
    const auto = PerfGovernor.savedLevel();
    if (auto > 0) row(`Đồ họa tự giảm nấc ${auto}${auto >= 2 ? ' (độ phân giải 1x)' : ''}`, 'ĐẶT LẠI', () => PerfGovernor.requestReset());
    row('Bóng đổ', low ? '—' : s.shadows ? 'BẬT' : 'TẮT', () => Storage.updateSettings({ shadows: !s.shadows }), low);
    const dayOff = s.dayMode && DAY.LIGHTS_OFF;
    row(dayOff ? 'Toả sáng (tắt khi chơi ban ngày)' : 'Toả sáng', low || dayOff ? '—' : s.bloom ? 'BẬT' : 'TẮT', () => Storage.updateSettings({ bloom: !s.bloom }), low || dayOff);
    const scales = GRAPHICS_OPTIONS.RENDER_SCALES;
    const si = Math.max(0, scales.indexOf(s.renderScale));
    row('Tỉ lệ render', `${Math.round(s.renderScale * 100)}%`, () => Storage.updateSettings({ renderScale: scales[(si + 1) % scales.length] }));
    row('Khử răng cưa (tải lại trang)', s.antialias ? 'BẬT' : 'TẮT', () => Storage.updateSettings({ antialias: !s.antialias }));
    sliderRange('Độ sáng', s.brightness, GRAPHICS_OPTIONS.BRIGHTNESS_MIN, GRAPHICS_OPTIONS.BRIGHTNESS_MAX, (v) => Storage.updateSettings({ brightness: v }));
    row('Độ sâu trường ảnh', low ? '—' : s.dof ? 'BẬT' : 'TẮT', () => Storage.updateSettings({ dof: !s.dof }), low);
    row('Mẹo: Tự chơi (không tính điểm)', s.autoPlay ? 'BẬT' : 'TẮT', () => Storage.updateSettings({ autoPlay: !s.autoPlay }));
    wrap.appendChild(el('div', 'set-version', `Phiên bản ${__APP_VERSION__}`));
  };
  render();
  return wrap;
}

// ===== Nâng cấp =====
export function upgradePanel(onWalletChange: () => void): HTMLElement {
  const wrap = el('div', 'upg-list');
  const render = (): void => {
    wrap.replaceChildren(el('div', 'upg-wallet', `${uiIcon('coins', 18)} ${vnd(Storage.getWallet())}`), el('p', 'upg-note', 'Chỉ áp dụng trong Endless — Thường luôn dùng mức gốc.'));
    for (const c of UpgradeSystem.getCards()) {
      const meta = BUFF_META.find((m) => m.id === c.buff);
      if (!meta) continue;
      const color = BUFF_COLORS[c.buff];
      const item = el('div', 'upg-item');
      item.style.setProperty('--c', color);
      const pips = Array.from({ length: c.maxLevel }, (_, i) => `<i class="${i < c.level ? 'on' : ''}"></i>`).join('');
      const dur = c.nextDurationSec === null ? `${c.currentDurationSec}s · tối đa` : `${c.currentDurationSec}s → <b>${c.nextDurationSec}s</b>`;
      item.innerHTML =
        `<div class="upg-ico">${iconSvg(c.buff, color)}</div>` +
        `<div class="upg-info"><div class="upg-name">${meta.name} <small>Cấp ${c.level}</small></div>` +
        `<div class="upg-pips">${pips}</div><div class="upg-desc">${meta.desc} · ${dur}</div></div>`;
      const buy = el('button', 'ui-btn ui-btn-primary upg-buy');
      buy.type = 'button';
      buy.textContent = c.nextCost === null ? 'MAX' : vnd(c.nextCost);
      buy.disabled = c.nextCost === null || !c.canAfford;
      buy.addEventListener('click', () => {
        if (UpgradeSystem.buy(c.buff)) {
          UiSound.coin();
          onWalletChange();
          render();
        }
      });
      item.appendChild(buy);
      wrap.appendChild(item);
    }
  };
  render();
  return wrap;
}

// ===== Nhiệm vụ & thành tựu =====
export function missionsPanel(onWalletChange: () => void): HTMLElement {
  const wrap = el('div', 'mis-wrap');
  let tab: 'daily' | 'ach' = 'daily';
  const render = (): void => {
    wrap.replaceChildren();
    const tabs = el('div', 'ui-tabs');
    for (const [id, label] of [
      ['daily', 'Hằng ngày'],
      ['ach', 'Thành tựu'],
    ] as const) {
      const t = el('button', `ui-tab${tab === id ? ' active' : ''}`, label);
      t.type = 'button';
      t.addEventListener('click', () => {
        UiSound.click();
        tab = id;
        render();
      });
      tabs.appendChild(t);
    }
    wrap.appendChild(tabs);
    const list: MissionView[] = tab === 'daily' ? MissionSystem.daily() : MissionSystem.achievements();
    if (tab === 'daily') wrap.appendChild(el('p', 'mis-hint', 'Làm mới lúc 0h mỗi ngày'));
    for (const m of list) {
      const row = el('div', `mis-row${m.claimed ? ' claimed' : m.done ? ' done' : ''}`);
      const pct = Math.round((m.progress / m.target) * 100);
      row.innerHTML =
        `<div class="mis-ico">${uiIcon(tab === 'daily' ? 'missions' : 'award', 22)}</div>` +
        `<div class="mis-info"><div class="mis-text">${m.text}</div>` +
        `<div class="mis-bar"><i style="width:${pct}%"></i></div>` +
        `<div class="mis-prog">${num(m.progress)} / ${num(m.target)}</div></div>`;
      const btn = el('button', 'ui-btn ui-btn-primary mis-claim');
      btn.type = 'button';
      btn.innerHTML = m.claimed ? 'ĐÃ NHẬN' : `${uiIcon('gift', 16)} ${vnd(m.reward)}`;
      btn.disabled = !m.done || m.claimed;
      btn.addEventListener('click', () => {
        const got = MissionSystem.claim(m.id);
        if (got > 0) {
          UiSound.stamp();
          UiSound.coin();
          onWalletChange();
          render();
        }
      });
      row.appendChild(btn);
      wrap.appendChild(row);
    }
  };
  render();
  return wrap;
}

// ===== Bảng xếp hạng (tách riêng Thường & Endless, chia 50/50) =====
export function leaderboardPanel(onRename: () => void, initialTab: 'casual' | 'endless' = 'casual'): HTMLElement {
  const wrap = el('div', 'lb-wrap');
  const me = Storage.getProfile();
  const bestCasual = Storage.data.bestScoreCasual;
  const bestEndless = Storage.data.bestScoreEndless;

  // Thanh thông tin cán bộ + kỷ lục riêng từng chế độ
  const mine = el('div', 'lb-me');
  const info = el('div', 'lb-me-info');
  info.innerHTML =
    `<div class="lb-me-user">${uiIcon('user', 18)} <b>${escapeHtml(me.name || 'Chưa đặt tên')}</b></div>` +
    `<div class="lb-me-scores">` +
    `<span><span class="lb-mode casual">THƯỜNG</span> <b>${num(bestCasual)}</b></span>` +
    `<span><span class="lb-mode endless">ENDLESS</span> <b>${num(bestEndless)}</b></span>` +
    `</div>`;
  const rename = button('Đổi tên', onRename, 'ghost', 'pencil');
  mine.append(info, rename);

  // Tab chuyển đổi 50/50 trên màn dọc điện thoại (PC hiện cả 2 cột 50/50 song song)
  const tabs = el('div', 'lb-tabs');
  const tabCasual = el('button', `lb-tab casual${initialTab === 'casual' ? ' active' : ''}`, 'THƯỜNG');
  tabCasual.type = 'button';
  const tabEndless = el('button', `lb-tab endless${initialTab === 'endless' ? ' active' : ''}`, 'ENDLESS');
  tabEndless.type = 'button';
  tabs.append(tabCasual, tabEndless);

  // 2 cột bảng xếp hạng chia 50/50
  const cols = el('div', 'lb-columns');

  const makeCol = (mode: 'casual' | 'endless', title: string) => {
    const col = el('div', `lb-col ${mode}${initialTab === mode ? ' active' : ''}`);
    const head = el('div', `lb-col-head ${mode}`);
    const titleEl = el('span', 'lb-col-title', title);
    const countEl = el('span', 'lb-col-count', `0/${LEADERBOARD.MAX_PER_MODE}`);
    head.append(titleEl, countEl);
    const list = el('div', 'lb-list', '<div class="lb-loading">Đang tải...</div>');
    col.append(head, list);
    return { col, countEl, list };
  };

  const casualCol = makeCol('casual', 'THƯỜNG (CASUAL)');
  const endlessCol = makeCol('endless', 'ENDLESS');
  cols.append(casualCol.col, endlessCol.col);

  const selectTab = (mode: 'casual' | 'endless'): void => {
    UiSound.click();
    tabCasual.classList.toggle('active', mode === 'casual');
    tabEndless.classList.toggle('active', mode === 'endless');
    casualCol.col.classList.toggle('active', mode === 'casual');
    endlessCol.col.classList.toggle('active', mode === 'endless');
  };
  tabCasual.addEventListener('click', () => selectTab('casual'));
  tabEndless.addEventListener('click', () => selectTab('endless'));

  wrap.append(mine, tabs, cols);

  const renderList = (target: HTMLElement, entries: LeaderboardEntry[], emptyText: string): void => {
    if (entries.length === 0) {
      target.innerHTML = `<div class="lb-loading">${emptyText}</div>`;
      return;
    }
    target.replaceChildren(
      ...entries.map((e, i) => {
        const r = el('div', `lb-row${e.playerId === me.playerId ? ' me' : ''}${i < 3 ? ` top${i + 1}` : ''}`);
        r.innerHTML =
          `<span class="lb-rank">${i + 1}</span>` +
          `<span class="lb-name">${escapeHtml(e.name)}</span>` +
          `<span class="lb-score">${num(e.score)}</span>`;
        return r;
      }),
    );
  };

  void (async () => {
    try {
      if (me.name && (bestCasual > 0 || bestEndless > 0)) {
        await LeaderboardApi.submitBest().catch(() => null);
      }
      const { casual, endless } = await LeaderboardApi.topSplit();
      casualCol.countEl.textContent = `${casual.length}/${LEADERBOARD.MAX_PER_MODE}`;
      endlessCol.countEl.textContent = `${endless.length}/${LEADERBOARD.MAX_PER_MODE}`;
      tabCasual.textContent = `THƯỜNG (${casual.length})`;
      tabEndless.textContent = `ENDLESS (${endless.length})`;
      renderList(casualCol.list, casual, 'Chưa có kỷ lục Thường. Hãy là người đầu tiên!');
      renderList(endlessCol.list, endless, 'Chưa có kỷ lục Endless. Hãy là người đầu tiên!');
    } catch (err) {
      const msg = err instanceof LeaderboardError ? err.message : 'Không tải được bảng xếp hạng';
      casualCol.list.innerHTML = `<div class="lb-loading">${msg}</div>`;
      endlessCol.list.innerHTML = `<div class="lb-loading">${msg}</div>`;
    }
  })();
  return wrap;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

// ===== Đặt tên cán bộ =====
const NAME_PARTS = {
  first: ['Thượng úy', 'Trung úy', 'Đại úy', 'Thiếu tá', 'Chiến sĩ', 'Cán bộ'],
  last: ['Hùng', 'Dũng', 'Tuấn', 'Lan', 'Mai', 'Nam', 'Hải', 'Linh', 'Quân', 'Bảo', 'Cáo Vàng', 'Phong'],
};

export function namePanel(onDone: (name: string) => void): HTMLElement {
  const wrap = el('div', 'name-wrap');
  wrap.appendChild(el('p', 'name-hint', 'Tên hiển thị trên bảng xếp hạng (được trùng tên, mỗi máy là 1 cán bộ riêng).'));
  const row = el('div', 'name-row');
  const input = el('input', 'name-input');
  input.maxLength = 24;
  input.placeholder = 'VD: Thượng úy Hùng';
  input.value = Storage.getProfile().name;
  const dice = el('button', 'ui-icon-btn', uiIcon('dice', 20));
  dice.type = 'button';
  dice.title = 'Tên ngẫu nhiên';
  dice.addEventListener('click', () => {
    UiSound.click();
    const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
    input.value = `${pick(NAME_PARTS.first)} ${pick(NAME_PARTS.last)}`;
  });
  row.append(input, dice);
  const ok = button('XÁC NHẬN', () => {
    const v = input.value.trim();
    if (!v) {
      input.classList.add('shake');
      setTimeout(() => input.classList.remove('shake'), 400);
      return;
    }
    Storage.setProfileName(v);
    onDone(v);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') ok.click();
  });
  wrap.append(row, ok);
  setTimeout(() => input.focus(), 50);
  return wrap;
}

// ===== Credit =====
export function creditsPanel(): HTMLElement {
  const wrap = el('div', 'credits');
  for (const g of CREDITS) {
    const sec = el('div', 'credit-sec');
    sec.innerHTML = `<h4>${g.title}</h4>${g.lines.map((l) => `<p>${l}</p>`).join('')}`;
    if (g.links?.length) {
      const row = el('div', 'credit-links');
      for (const lk of g.links) {
        const a = document.createElement('a');
        a.href = lk.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = lk.label;
        row.appendChild(a);
      }
      sec.appendChild(row);
    }
    wrap.appendChild(sec);
  }
  return wrap;
}

// ===== Hướng dẫn =====
export function tutorialPanel(onDone: () => void): HTMLElement {
  const wrap = el('div', 'tut');
  wrap.innerHTML =
    '<div class="tut-row"><b>← →</b><span>Vuốt ngang / phím mũi tên: đổi làn né xe</span></div>' +
    '<div class="tut-row"><b>↑</b><span>Vuốt lên / Space: nhảy qua ổ gà, thùng phuy, lên nóc xe tải</span></div>' +
    '<div class="tut-row"><b>↓</b><span>Vuốt xuống: chui gầm biển treo, barie, cột gãy</span></div>' +
    '<div class="tut-row"><b>!</b><span>Biển nháy trên làn: mũi tên lên = NHẢY, xuống = CHUI</span></div>' +
    '<div class="tut-row"><b>❚❚</b><span>Nút tạm dừng góc trên / phím Esc / nút Back</span></div>';
  wrap.appendChild(button('ĐÃ HIỂU — XUẤT PHÁT!', onDone));
  return wrap;
}

/** Mở hộp đặt tên nếu chưa có tên; gọi `then` khi đã có tên */
export function ensureName(modal: Modal, then: () => void): void {
  if (Storage.getProfile().name) {
    then();
    return;
  }
  modal.open(
    'ĐẶT TÊN CÁN BỘ',
    namePanel(() => {
      modal.close();
      then();
    }),
    { dismissible: false },
  );
}
