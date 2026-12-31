const paths = {
  tree: '<path d="M12 21V9m0 6-5-4m5 1 5-5M7 11V6m10 1V3M12 9l-3-4"/><path d="M8 21h8"/>',
  leaf: '<path d="M19.5 4.5c-7-2-14 2-14 8a6 6 0 0 0 6 6c6 0 10-7 8-14Z"/><path d="M4 21 15 10M8 17l-1-5m5 1 5 1"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 11h16m-11 4h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01"/>',
  book: '<path d="M5 4h13a2 2 0 0 1 2 2v14H7a3 3 0 0 1-3-3V6a2 2 0 0 1 1-2Z"/><path d="M7 4v13m-3 0h16M10 8h6m-6 4h4"/>',
  arrow: '<path d="m14 6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6Z"/>',
  sprout: '<path d="M12 21V10m0 6c-6 0-9-4-9-8 6-1 9 3 9 8Zm0-5c0-6 4-9 9-9 1 6-3 9-9 9Z"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h5a3 3 0 1 1-3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 6-5 4 3 3-4 5 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
} as const;

export function icon(name: keyof typeof paths, className = ''): string {
  return `<svg class="icon ${className}" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
