/**
 * Thư viện âm thanh thay thế, QUÉT THƯ MỤC lúc build (Vite import.meta.glob):
 * - src/assets/audio/sfx/<khoá>.mp3|ogg|wav|m4a   → thay tiếng tổng hợp (vd money.mp3, crash.ogg)
 * - src/assets/audio/voice/<mã thoại>.*          → lồng tiếng cutscene / bong bóng thoại (vd cs0_1.mp3)
 * - src/assets/audio/music/bg.*                  → thay nhạc nền mặc định public/music/bg.mp3
 * Danh sách khoá + lời thoại: src/data/audio-manifest.json (`npm run audio:manifest` để kiểm tra).
 */
const SFX = import.meta.glob('../assets/audio/sfx/*.{mp3,ogg,wav,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const VOICE = import.meta.glob('../assets/audio/voice/*.{mp3,ogg,wav,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const MUSIC = import.meta.glob('../assets/audio/music/*.{mp3,ogg,wav,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** "../assets/audio/sfx/money.mp3" → "money" */
function byKey(files: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [path, url] of Object.entries(files)) {
    const name = path.split('/').pop() ?? '';
    map.set(name.replace(/\.[^.]+$/, '').toLowerCase(), url);
  }
  return map;
}

const sfx = byKey(SFX);
const voice = byKey(VOICE);
const music = byKey(MUSIC);

export const AudioLibrary = {
  sfxUrl(key: string): string | null {
    return sfx.get(key) ?? null;
  },
  voiceUrl(id: string): string | null {
    return voice.get(id) ?? null;
  },
  /**
   * Nhạc theo khoá (src/assets/audio/music/<khoá>.*):
   * - phase1 / phase2 / phase3 / bg: thiếu file thì dùng bg (rồi tới public/music/bg.mp3)
   * - menu, intro, crash_slowmo, win, lose: thiếu file thì trả null (im lặng / tiếng tổng hợp)
   */
  musicUrl(key = 'bg'): string | null {
    const own = music.get(key);
    if (own) return own;
    if (key === 'bg' || key === 'phase1' || key === 'phase2' || key === 'phase3') {
      return music.get('bg') ?? `${import.meta.env.BASE_URL}music/bg.mp3`;
    }
    return null;
  },
  /** Tất cả url cần tải trước (sfx + voice) */
  allPreloadUrls(): Array<{ kind: 'sfx' | 'voice'; key: string; url: string }> {
    return [
      ...[...sfx].map(([key, url]) => ({ kind: 'sfx' as const, key, url })),
      ...[...voice].map(([key, url]) => ({ kind: 'voice' as const, key, url })),
    ];
  },
};
