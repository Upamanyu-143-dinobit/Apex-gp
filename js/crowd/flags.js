// Flag registry. ratio = width / height. Add countries or teams here.
const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const v = (...c) => (g, W, H) => c.forEach((col, i) => fill(g, col, (i * W) / c.length, 0, W / c.length + 1, H));
const h = (...c) => (g, W, H) => c.forEach((col, i) => fill(g, col, 0, (i * H) / c.length, W, H / c.length + 1));
export const COUNTRIES = {
  Italy: { ratio: 1.5, draw: v('#008c45', '#f4f5f0', '#cd212a') }, France: { ratio: 1.5, draw: v('#002654', '#ffffff', '#ce1126') },
  Netherlands: { ratio: 1.5, draw: h('#ae1c28', '#ffffff', '#21468b') }, Austria: { ratio: 1.5, draw: h('#ed2939', '#ffffff', '#ed2939') },
  Germany: { ratio: 5 / 3, draw: h('#000000', '#dd0000', '#ffce00') }, Monaco: { ratio: 1.25, draw: h('#ce1126', '#ffffff') },
  Japan: { ratio: 1.5, draw: (g, W, H) => { fill(g, '#fff', 0, 0, W, H); g.fillStyle = '#bc002d'; g.beginPath(); g.arc(W / 2, H / 2, H * 0.3, 0, 7); g.fill(); } },
};
// Unofficial: colours and names only, no logos.
const team = (name, base, ink, trim) => ({ ratio: 1.6, draw: (g, W, H) => {
  fill(g, base, 0, 0, W, H); fill(g, trim, 0, H * 0.76, W, H * 0.09); fill(g, ink, 0, H * 0.88, W, H * 0.12);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `italic 900 ${H * 0.25}px sans-serif`; g.fillText(name, W / 2, H * 0.42, W * 0.9);
} });
export const TEAMS = {
  Ferrari: team('FERRARI', '#d40000', '#ffffff', '#ffe100'), McLaren: team('McLAREN', '#ff8000', '#101216', '#47c7fc'),
  Mercedes: team('MERCEDES', '#101010', '#d9dde0', '#00d2be'), RedBull: team('RED BULL', '#101b45', '#ffc400', '#d5001c'),
  AstonMartin: team('ASTON MARTIN', '#00594f', '#ffffff', '#cedc00'),
};
