import type { BuffType } from '../config';
import { BUFF_COLORS, iconSvg } from './icons';
import { button, el } from './kit';

interface BuffInfo {
  id: BuffType;
  name: string;
  text: string;
}

/** Nội dung giới thiệu từng buff (chỉnh chữ tại đây) */
const INFO: Record<BuffType, BuffInfo> = {
  csgt: { id: 'csgt', name: 'CSGT DỌN ĐƯỜNG', text: '2 xe CSGT hú còi hộ tống: tăng tốc, BẤT TỬ vài giây, đẩy mọi vật cản và đồ ném dạt sang lề.' },
  cscd: { id: 'cscd', name: 'KHIÊN CSCĐ', text: 'Xe CSCĐ cầm khiên chạy trước bạn: đỡ được 1 lần va chạm, vỡ khiên còn bất tử thêm chốc lát.' },
  vacuum: { id: 'vacuum', name: 'NAM CHÂM HÚT TIỀN', text: 'Tự hút hết tiền rơi trên cả 3 làn trong bán kính 15 m — khỏi phải lượn nhặt.' },
  double: { id: 'double', name: 'NHÂN ĐÔI TIỀN', text: 'Mọi tờ tiền nhặt được trong lúc có buff đều được tính gấp đôi.' },
  exp: { id: 'exp', name: 'x2 EXP', text: 'Chỉ có ở Endless: mọi điểm kiếm được (quãng đường, lách sát, né đòn, lướt nóc) x2. Nâng cấp để kéo dài thời gian!' },
};

/** Trang giới thiệu buff: mỗi trang 1–2 buff */
export const BUFF_GUIDE_PAGES: readonly (readonly BuffType[])[] = [
  ['csgt', 'cscd'],
  ['vacuum', 'double'],
];
export const EXP_GUIDE_PAGES: readonly (readonly BuffType[])[] = [['exp']];

/** Hộp giới thiệu buff nhiều trang (Trước / Tiếp / Bắt đầu) */
export function buffGuidePanel(pages: readonly (readonly BuffType[])[], onDone: () => void, doneLabel = 'ĐÃ HIỂU!'): HTMLElement {
  const wrap = el('div', 'buff-guide');
  const body = el('div', 'bg-body');
  const dots = el('div', 'bg-dots');
  const nav = el('div', 'bg-nav');
  wrap.append(body, dots, nav);
  let page = 0;
  const render = (): void => {
    body.replaceChildren();
    for (const id of pages[page]) {
      const info = INFO[id];
      const card = el('div', 'bg-card');
      const ico = el('div', 'bg-ico', iconSvg(id, '#fff', 2.4));
      ico.style.background = BUFF_COLORS[id];
      const txt = el('div', 'bg-txt');
      txt.append(el('div', 'bg-name', info.name), el('div', 'bg-desc', info.text));
      card.append(ico, txt);
      body.appendChild(card);
    }
    dots.innerHTML = pages.length > 1 ? pages.map((_, i) => `<span class="${i === page ? 'on' : ''}"></span>`).join('') : '';
    nav.replaceChildren();
    if (page > 0) {
      nav.appendChild(
        button('‹ TRƯỚC', () => {
          page -= 1;
          render();
        }, 'ghost'),
      );
    }
    const last = page === pages.length - 1;
    nav.appendChild(
      button(last ? doneLabel : 'TIẾP ›', () => {
        if (last) onDone();
        else {
          page += 1;
          render();
        }
      }),
    );
  };
  render();
  return wrap;
}
