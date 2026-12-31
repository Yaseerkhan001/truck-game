// Hand-painted truck art, drawn on canvas: borders, lotus, peacock, elephant, lettering.
import * as THREE from 'three';
import { canvasTex } from './util.js';
export const PAL = { red: '#b8231c', orange: '#e8741a', yellow: '#f4bd2a', green: '#12784a', blue: '#1b4fa0', pink: '#d63a78', cream: '#fff0cf', teal: '#12827f' };
const dots = (c, x0, y0, x1, y1, gap, r, cols) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / gap); for (let i = 0; i <= n; i++) { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.arc(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r, 0, 7); c.fill(); } };
export function border(c, w, h, b = 26, A = PAL.red, B = PAL.yellow) {
  c.fillStyle = A; c.fillRect(0, 0, w, b); c.fillRect(0, h - b, w, b); c.fillRect(0, 0, b, h); c.fillRect(w - b, 0, b, h);
  const g = b * .95, k = [B, PAL.cream, PAL.green]; dots(c, b / 2, b / 2, w - b / 2, b / 2, g, b * .3, k); dots(c, b / 2, h - b / 2, w - b / 2, h - b / 2, g, b * .3, k); dots(c, b / 2, b / 2, b / 2, h - b / 2, g, b * .3, k); dots(c, w - b / 2, b / 2, w - b / 2, h - b / 2, g, b * .3, k);
  c.strokeStyle = B; c.lineWidth = b * .16; c.strokeRect(b * 1.15, b * 1.15, w - b * 2.3, h - b * 2.3);
}
export function lotus(c, x, y, r) {
  const petal = (a, l, wd, col, e) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-wd, -l * .55, 0, -l); c.quadraticCurveTo(wd, -l * .55, 0, 0); c.fillStyle = col; c.fill(); c.strokeStyle = e; c.lineWidth = r * .035; c.stroke(); c.restore(); };
  for (const a of [-1.45, -1.05, 1.05, 1.45]) petal(a, r * .95, r * .3, PAL.green, '#0a4a2c'); for (const a of [-1.15, 1.15, -.75, .75]) petal(a, r, r * .33, '#e2508c', PAL.cream); for (const a of [-.38, .38, 0]) petal(a, r * 1.08, r * .33, '#f79ab9', PAL.cream);
  c.fillStyle = PAL.yellow; c.beginPath(); c.arc(x, y - r * .1, r * .15, 0, 7); c.fill();
}
export function star(c, x, y, r, n = 12, a = PAL.yellow, b = PAL.red, d = PAL.cream) { for (const [q, col, k] of [[1, a, 0], [.74, b, .5], [.5, d, 0], [.26, PAL.green, 0]]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n * 2; i++) { const g = (i / 2 + k) / n * 6.2832, e = r * q * (i % 2 ? .68 : 1); c.lineTo(x + Math.cos(g) * e, y + Math.sin(g) * e); } c.fill(); } }
export function peacock(c, x, y, s, f = 1) {
  c.save(); c.translate(x, y); c.scale(s * f, s);
  for (let i = 0; i < 11; i++) { const a = -2.75 + i * .2, l = 78 + 10 * Math.sin(i), ex = Math.cos(a) * l - 6, ey = Math.sin(a) * l; c.strokeStyle = '#0c6b45'; c.lineWidth = 5; c.beginPath(); c.moveTo(-6, 0); c.lineTo(ex, ey); c.stroke(); for (const [r, col] of [[13, '#128a55'], [9, PAL.yellow], [6, PAL.blue]]) { c.fillStyle = col; c.beginPath(); c.arc(ex, ey, r, 0, 7); c.fill(); } }
  c.fillStyle = '#1756b8'; c.beginPath(); c.ellipse(4, 2, 28, 17, -.35, 0, 7); c.fill(); c.beginPath(); c.moveTo(16, -2); c.quadraticCurveTo(44, -22, 34, -52); c.quadraticCurveTo(46, -58, 47, -44); c.quadraticCurveTo(58, -10, 26, 12); c.fill();
  c.beginPath(); c.arc(41, -52, 9, 0, 7); c.fill(); c.fillStyle = PAL.yellow; c.beginPath(); c.moveTo(49, -55); c.lineTo(63, -50); c.lineTo(49, -48); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(43, -54, 3, 0, 7); c.fill(); c.strokeStyle = PAL.yellow; c.lineWidth = 2.5; for (const o of [-6, 0, 6]) { c.beginPath(); c.moveTo(39, -60); c.lineTo(38 + o, -74); c.stroke(); } for (const o of [0, 10]) { c.beginPath(); c.moveTo(o, 16); c.lineTo(o + 2, 34); c.stroke(); } c.restore();
}
export function elephant(c, x, y, s, f = 1) {
  c.save(); c.translate(x, y); c.scale(s * f, s); c.fillStyle = '#6d7a8c'; c.beginPath(); c.ellipse(0, 0, 46, 32, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(44, -14, 24, 22, 0, 0, 7); c.fill(); for (const o of [-32, -12, 12, 30]) c.fillRect(o - 8, 14, 16, 40);
  c.strokeStyle = '#6d7a8c'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(62, -8); c.quadraticCurveTo(80, 24, 66, 40); c.quadraticCurveTo(76, 48, 84, 36); c.stroke(); c.fillStyle = '#566172'; c.beginPath(); c.ellipse(34, -10, 13, 19, .2, 0, 7); c.fill();
  c.fillStyle = PAL.red; c.beginPath(); c.moveTo(-26, -29); c.lineTo(20, -30); c.lineTo(24, 14); c.lineTo(-30, 14); c.fill(); c.strokeStyle = PAL.yellow; c.lineWidth = 5; c.stroke(); star(c, -3, -7, 14, 8); c.fillStyle = PAL.yellow; c.beginPath(); c.moveTo(40, -36); c.lineTo(62, -30); c.lineTo(56, -10); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(56, -16, 3, 0, 7); c.fill(); c.strokeStyle = '#fff8e2'; c.lineWidth = 6; c.beginPath(); c.moveTo(56, 2); c.quadraticCurveTo(68, 10, 74, 0); c.stroke(); c.restore();
}
export function letter(c, t, x, y, size, col = PAL.yellow, sh = PAL.red, max = 1e9) { let f = size; do c.font = `900 ${f}px "Rozha One","Barlow Condensed",serif`; while (c.measureText(t).width > max && (f -= 2)); c.textAlign = 'center'; c.lineJoin = 'round'; c.fillStyle = sh; for (let i = 5; i > 0; i--) c.fillText(t, x + i * f * .016, y + i * f * .016); c.strokeStyle = '#2b0d08'; c.lineWidth = f * .05; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }
export const artMat = (w, h, draw, o = {}) => new THREE.MeshPhysicalMaterial({ map: canvasTex(w, h, draw, { repeat: false }), roughness: .45, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.15, ...o });
