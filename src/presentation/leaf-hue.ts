/** Hue-only editing preserves the saved saturation and lightness of the leaves. */
export function hueOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const sector = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return Math.round(sector * 60);
}

export function withHue(hex: string, hue: number): string {
  const rgb = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const max = Math.max(...rgb), min = Math.min(...rgb), lightness = (max + min) / 2;
  const saturation = max === min ? 0.25 : (max - min) / (1 - Math.abs(2 * lightness - 1));
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const h = ((hue % 360) + 360) % 360 / 60, x = chroma * (1 - Math.abs(h % 2 - 1));
  const sectors = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]];
  return '#' + sectors[Math.floor(h)].map(channel => Math.round((channel + lightness - chroma / 2) * 255).toString(16).padStart(2, '0')).join('');
}
