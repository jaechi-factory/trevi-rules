import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
for (const file of ['colors.md', 'typography.md', 'DS-REFERENCE.md']) {
  assert.ok(existsSync(join(here, file)), `${file} fallback missing`);
}
const colors = readFileSync(join(here, 'colors.md'), 'utf8');
const hex = Object.fromEntries([...colors.matchAll(/--([a-z]+-\d+):(#[0-9a-f]{6});/gi)].map(m => [m[1], m[2]]));
const light = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(hex[a]), light(hex[b])].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
// 글 색은 놓일 수 있는 배경마다 WCAG AA(4.5:1)를 지킨다
const panels = ['gray-00', 'gray-100', 'gray-200'];
const pairs = [...['gray-1000', 'gray-900', 'gray-800'].map(t => [t, [...panels, 'blue-100', 'green-100', 'red-100', 'yellow-100']]), ...['blue', 'green', 'red', 'yellow'].map(c => [`${c}-800`, [...panels, `${c}-100`]]), ['gray-00', ['blue-800', 'blue-900']]];
for (const [text, backs] of pairs) for (const back of backs) {
  const n = contrast(text, back);
  if (process.argv.includes('--show')) console.log(`${text} / ${back} ${n.toFixed(2)}`);
  assert.ok(n >= 4.5, `${text} / ${back} 대비 ${n.toFixed(2)}`);
}
assert.match(readFileSync(join(here, 'typography.md'), 'utf8'), /--t5:17px/);
assert.match(readFileSync(join(here, '..', '..', 'SKILL.md'), 'utf8'), /references\/bds\/colors\.md/);
console.log('BDS fallback verified');
