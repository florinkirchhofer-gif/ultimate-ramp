const svg = (d) => `<svg viewBox="0 0 32 32" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  engine: svg('<path d="M4 13v9M4 17h4M8 12h4l2-3h7v4h3l3 3h2v8h-2l-3 3H12l-4-4zM14 6h8M18 6v3"/>'),
  tires: svg('<circle cx="16" cy="16" r="12"/><circle cx="16" cy="16" r="6.5"/><circle cx="16" cy="16" r="1.5"/><path d="M16 9.5V14M22 14l-4.4 1.4M20 21.2l-2.8-3.8M12 21.2l2.8-3.8M10 14l4.4 1.4"/>'),
  aero: svg('<path d="M3 9h15a4 4 0 1 0-4-4M3 15h22a3.5 3.5 0 1 1-3.5 3.5M3 21h11a3.5 3.5 0 1 1-3.5 3.5"/>'),
  weight: svg('<path d="M9 12h14l4 15H5zM16 12a4 4 0 1 0-4-4c0 1.6 1 3 2.400 3.700M11.500 20.500h9"/>'),
  boost: svg('<path d="M16 3c1 6 8 8 8 16a8 8 0 0 1-16 0c0-4 2-6 3-9 1.500 1 2.500 2.500 2.800 4C15.500 11 16.500 7 16 3zM16 27c-2.500 0-4-1.800-4-4 0-2.400 2.400-3.600 4-6 1.600 2.400 4 3.600 4 6 0 2.200-1.500 4-4 4z"/>'),
  susp: svg('<path d="M10 3h12M10 29h12M16 3v3M16 26v3M9 7.500l14 3.500M9 14.500L23 11M9 14.500l14 3.500M9 21.500L23 18M9 21.500L23 25"/>'),
  tank: svg('<path d="M6 28V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v22M4 28h17M9 8h7v6H9zM19 15h2a2 2 0 0 1 2 2v5a2.200 2.200 0 0 0 4.400 0V12l-4-4.500"/>'),
  sponsor: svg('<path d="M5 13v6h4l11 6V7L9 13zM9 19l2 8h4l-2-6M24 12c2 1.500 2 6.500 0 8"/>'),
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8.500 5v14M15.500 5v14"/></svg>',
};
