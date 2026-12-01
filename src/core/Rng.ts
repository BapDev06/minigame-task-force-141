/**
 * Bộ sinh số ngẫu nhiên có seed (Mulberry32).
 * Giúp tái lập chính xác cùng một màn chơi khi cần debug hoặc playtest.
 */
export class Rng {
  private readonly initialSeed: number;
  private state: number;

  constructor(seed: number = Date.now() >>> 0) {
    this.initialSeed = seed >>> 0;
    this.state = this.initialSeed;
  }

  get seed(): number {
    return this.initialSeed;
  }

  /** Trả về số thực trong khoảng [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Số thực trong khoảng [min, max) */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Số nguyên trong khoảng [min, max] (bao gồm cả hai đầu) */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Chọn ngẫu nhiên 1 phần tử từ mảng không rỗng */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Rng.pick: mảng rỗng');
    }
    return items[Math.floor(this.next() * items.length)];
  }

  reset(seed?: number): void {
    this.state = (seed ?? this.initialSeed) >>> 0;
  }
}
