#!/usr/bin/env node
// RULES.md와 내 소개(~/.trevi/me.md)를 코덱스 규칙 파일에 넣는다. 저장소 파일은 바꾸지 않는다. 윈도우·맥 공용.
// 파일을 새로 만들지 않고 같은 파일의 내용만 바꿔야 Orca 코덱스 쪽 연결(하드링크)이 유지된다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const home = os.homedir();
const repo = path.dirname(fileURLToPath(import.meta.url)).replace(/\\/g, '/');
const me = path.join(home, '.trevi', 'me.md'); // 클로드는 ~/.claude/CLAUDE.md의 연결 줄로 이 파일을 직접 읽는다
const rules = fs.readFileSync(new URL('./RULES.md', import.meta.url), 'utf8') + (fs.existsSync(me) ? `\n\n${fs.readFileSync(me, 'utf8')}` : '');
// Orca가 자기 코덱스에 쓰는 홈 폴더. 윈도우는 APPDATA, 맥은 Application Support 아래에 있다.
const orcaData = process.platform === 'win32' ? path.join(process.env.APPDATA ?? path.join(home, 'AppData', 'Roaming'), 'orca')
  : process.platform === 'darwin' ? path.join(home, 'Library', 'Application Support', 'orca')
  : path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, '.config'), 'orca');
const codexHome = path.join(home, '.codex');
// 고치기 전 원본은 ~/.trevi/backup/<시각>/ 에 복사해 둔다(install.mjs가 부르면 같은 폴더를 쓴다).
const backupDir = process.env.TREVI_BACKUP ?? path.join(home, '.trevi', 'backup', new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, ''));
function backupFile(file) {
  if (!fs.existsSync(file)) return;
  const rel = path.relative(home, file);
  const to = path.join(backupDir, rel.startsWith('..') ? path.basename(file) : rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(file, to);
  console.log(`BAK  ${to}`);
}
// 원래 없던 파일을 새로 만들면 ~/.trevi/created.txt에 적는다(지울 때 쓰는 목록, 자세한 것은 trevi-bots의 setup/install.mjs).
function noteCreated(file) {
  const list = path.join(home, '.trevi', 'created.txt'), backups = path.dirname(backupDir);
  const text = fs.existsSync(list) ? fs.readFileSync(list, 'utf8') : `# 트레비가 새로 만든 것 (첫 설치 ${path.basename(backupDir)})\n# 설치 전부터 있던 것은 적지 않아요. 쓰는 법은 ~/projects/trevi-bots/setup/INSTALL.md의 "지우기"에 있어요.\n`;
  const first = text.match(/\d{8}T\d{6}/)?.[0] ?? '', rel = path.relative(home, file), inHome = !rel.startsWith('..') && !path.isAbsolute(rel);
  const name = p => (inHome ? `~/${path.relative(home, p).replace(/\\/g, '/')}` : p), dir = path.dirname(file);
  if (inHome && fs.existsSync(backups) && fs.readdirSync(backups).some(s => /^\d{8}T\d{6}$/.test(s) && s >= first && fs.existsSync(path.join(backups, s, rel)))) return; // 원래 있던 자리다
  const add = [name(file), ...(fs.existsSync(dir) ? [] : [`${name(dir)}/  (비어 있을 때만)`])].map(l => `- ${l}`).filter(l => !text.split(/\r?\n/).includes(l));
  if (!add.length) return;
  fs.mkdirSync(path.dirname(list), { recursive: true });
  fs.writeFileSync(list, text + add.map(l => `${l}\n`).join(''));
}
function writeChanged(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  if (fs.existsSync(file)) backupFile(file); else noteCreated(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text); // 같은 파일 안을 다시 써서 Orca 쪽 하드링크가 끊기지 않게 한다
  return true;
}
// 이미 쓰던 지침은 지우지 않고, 표시한 칸 안만 바꾼다.
const START = '<!-- trevi:start (이 칸은 apply.mjs가 고쳐요. 내 지침은 칸 밖에 적어요) -->', END = '<!-- trevi:end -->';
function withBlock(text) {
  const block = `${START}\n${rules.trimEnd()}\n${END}`;
  const from = text.indexOf('<!-- trevi:start'), to = text.lastIndexOf(END);
  if (from !== -1 && to > from) return text.slice(0, from) + block + text.slice(to + END.length);
  return `${text.trim() ? `${text.trimEnd()}\n\n` : ''}${block}\n`;
}
const targets = [
  path.join(codexHome, 'AGENTS.md'),
  path.join(orcaData, 'codex-runtime-home', 'home', 'AGENTS.md'),
];

let failed = false;
for (const target of targets) {
  // 폴더가 없으면 그 코덱스가 설치되지 않은 것이라 알리고 넘어간다. 파일만 없으면(새 PC) 새로 만든다.
  if (!fs.existsSync(path.dirname(target))) { console.log(`MISS ${target} (폴더 없음, 코덱스 설치 후 다시 실행)`); continue; }
  const text = withBlock(fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '');
  writeChanged(target, text);
  const ok = fs.readFileSync(target, 'utf8') === text;
  failed ||= !ok;
  console.log(`${ok ? 'OK  ' : 'DIFF'} ${target}`);
}

if (fs.existsSync(codexHome)) {
  // jev 명령을 코덱스가 승인 없이 샌드박스 밖(인터넷 가능)에서 실행하도록 허용 규칙을 둔다. 이 컴퓨터의 실제 경로를 채워 넣는다.
  const rulesDir = path.join(codexHome, 'rules');
  const codexRules = fs.readFileSync(new URL('./codex.rules', import.meta.url), 'utf8').replaceAll('{{JEV}}', `${repo}/jev.mjs`);
  writeChanged(path.join(rulesDir, 'trevi-rules.rules'), codexRules);
  console.log(`OK   ${path.join(rulesDir, 'trevi-rules.rules')}`);

  // 삭제 차단 장치를 코덱스 PreToolUse에 넣는다. Orca가 hooks.json을 다시 써도 이 스크립트를 돌리면 되살아난다.
  // 처음 넣거나 바뀐 뒤에는 코덱스 /hooks에서 한 번 믿음 처리를 해야 동작한다.
  const hooksPath = path.join(codexHome, 'hooks.json');
  const guard = `node "${repo}/hooks/delete-guard.js"`;
  const conf = fs.existsSync(hooksPath) ? JSON.parse(fs.readFileSync(hooksPath, 'utf8').replace(/^\uFEFF/, '')) : {};
  conf.hooks ??= {};
  const pre = (conf.hooks.PreToolUse ??= []);
  if (!pre.some(e => (e.hooks || []).some(h => h.command === guard))) {
    // 맨 뒤에 넣는다. 코덱스는 믿음 상태를 순번으로 기억해서, 앞에 넣으면 Orca 항목의 믿음이 풀린다.
    pre.push({ hooks: [{ type: 'command', command: guard, timeout: 5 }] });
    writeChanged(hooksPath, JSON.stringify(conf, null, 2) + '\n');
    console.log(`ADD  ${hooksPath} (코덱스 /hooks에서 믿음 처리 필요)`);
  } else {
    console.log(`OK   ${hooksPath}`);
  }
} else {
  console.log(`MISS ${codexHome} (코덱스 없음: 허용 규칙·삭제 확인은 코덱스 설치 후 다시 실행)`);
}

process.exitCode = failed ? 1 : 0;
