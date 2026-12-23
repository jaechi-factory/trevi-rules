#!/usr/bin/env node
// PreToolUse: 홈·projects·설정 폴더·드라이브 루트를 통째로 지우는 명령만 골라 사람에게 확인받는다.
// 그 아래 개별 폴더 삭제는 묻지 않는다. 판단 중 오류가 나면 묻지 않고 통과시킨다(exit 0).
// shortcut: 명령 글자만 본다. echo·커밋 메시지 속 삭제 명령 글자도 막히고, Python·Node 코드로 지우는 것은 못 본다.
'use strict';

const HOME = (process.env.USERPROFILE || process.env.HOME || require('os').homedir()).replace(/\\/g, '/').toLowerCase();
const PROTECTED = new Set(['/', 'c:', 'c:/users', '/users', '/home', HOME, ...['projects', '.claude', '.codex', '.agents', 'desktop', 'documents', 'appdata', 'library'].map(d => `${HOME}/${d}`)]);

// 재귀 삭제 명령인지 (rm -r/-rf/--recursive, Remove-Item -Recurse/-Rec, rd|rmdir|del /s, rimraf)
const DELETE_RE = /(^|[\s;&|({])(rm\s+([^;&|\n]*\s)?(-\w*[rR]\w*|--recursive)\b|(remove-item|ri|rm|del|erase|rd|rmdir)\b[^;&|\n]*\s(-r(ec\w*)?\b|\/s\b)|rimraf\b)/i;
const HOME_RE = /^(~|\$home|\$\{home\}|\$userprofile|\$\{userprofile\}|\$env:userprofile|\$\{env:userprofile\}|\$env:home|\$\{env:home\}|%userprofile%)(?=\/|$)/;
const CD_RE = /(?:^|[\s(])(cd|set-location|sl|pushd|chdir)(?=\s|$)(.*)$/i; // bash -c cd ~ 처럼 앞에 다른 글자가 있어도 찾는다
const VALUE_FLAGS = new Set(['-m', '--message', '-exclude', '-include', '-filter']); // 뒤 값은 경로가 아니다

// 따옴표 안 글자는 한 덩어리로 다루려고 공백·구분 기호를 잠시 다른 글자로 바꿔 둔다.
const hide = s => s.replace(/[\s;&|()]/g, c => String.fromCharCode(0xe000 + c.charCodeAt(0)));
const unhide = s => s.replace(/[\ue000-\ue07f]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xe000));

// 경로를 소문자·슬래시 절대 경로로 바꾼다. 기준 폴더를 모르는 상대 경로는 '' (판단 안 함).
function resolve(token, base) {
  let t = unhide(token).replace(/\\/g, '/').toLowerCase().replace(HOME_RE, HOME);
  t = t.replace(/^\/([a-z])(?=\/|$)/, '$1:'); // Git Bash /c/... → c:/...
  const rooted = t.startsWith('/');
  while (/\/(\*|\.\*|\.)?$/.test(t) && t.length > 1) t = t.replace(/\/(\*|\.\*|\.)?$/, ''); // 끝의 / /* /.* /. 제거
  if (t === '' && rooted) t = '/';
  if (['', '.', '*', '.*', './*'].includes(t)) t = '.';
  const absolute = /^[a-z]:/.test(t) || t.startsWith('/');
  if (!absolute) { if (!base) return ''; t = `${base}/${t}`; }
  const parts = [];
  for (const p of t.split('/')) {
    if (p === '' || p === '.') continue;
    if (p === '..') { if (parts.length > 1 || (parts.length === 1 && !/^[a-z]:$/.test(parts[0]))) parts.pop(); continue; }
    parts.push(p);
  }
  return (t.startsWith('/') ? '/' : '') + parts.join('/');
}

const DELETE_WORD = /\b(rm|rd|rmdir|del|erase|remove-item|ri|rimraf)\b/i;
// 글자일 뿐인 자리: 커밋 메시지, echo·Write-Host 출력, grep·findstr 검색어
const TEXT_ARG = /((?:^|[\s;&|(])(?:-m|--message|echo|printf|write-host|write-output|findstr|select-string(?:\s+-pattern)?|grep|rg)(?:\s+-[\w-]+)*\s+)("(?:[^"\\]|\\.)*"|'[^']*')/gi;

const EXECUTES = /\|\s*(sh|bash|zsh|dash|pwsh|powershell(\.exe)?|cmd(\.exe)?|iex|invoke-expression|source)\b|\$\(|(^|[\s;&|(])(sh|bash|zsh|dash|pwsh|powershell(\.exe)?|iex|invoke-expression)(\s|$)/i;

function check(command, cwd, depth = 0) {
  let base = cwd ? resolve(cwd, '') : '';
  // 안전장치라 놓치는 것보다 잘못 막는 쪽을 택한다: 따옴표 안에 삭제 명령 글자가 있으면 따옴표를 풀어 함께 검사한다.
  // 검사하지 않는 것: heredoc 본문, 글자 자리의 따옴표, 삭제 명령 글자가 없는 따옴표(공백 든 경로 등)는 한 덩어리로 둔다.
  let text = command.replace(/[`\\]\r?\n/g, ' '); // 줄 이어 쓰기 (PowerShell `, bash \)
  // 글자를 셸로 넘겨 실행하는 명령(| sh, bash <<EOF, $(...), iex)이 있으면 위 예외를 하나도 쓰지 않는다.
  if (!EXECUTES.test(text)) {
    text = text
      .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2[ \t]*(?=\n|$)/g, m => m.split('\n')[0]) // heredoc 본문
      .replace(TEXT_ARG, (m, head) => `${head}""`);
  }
  text = text
    .replace(/\\"|`"/g, ' ') // 따옴표 안의 따옴표 (\" `")
    .replace(/\$\{(\w+(?::\w+)?)\}/g, '$$$1'); // ${HOME} → $HOME (중괄호를 구분 글자로 자르기 전에)
  // PowerShell -EncodedCommand 는 풀어서 검사한다.
  for (const m of text.matchAll(/\s-e\w*\s+([A-Za-z0-9+/=]{8,})/gi)) {
    const hit = depth < 3 && check(Buffer.from(m[1], 'base64').toString('utf16le'), cwd, depth + 1);
    if (hit) return hit;
  }
  // 겹친 따옴표(sh -c 'bash -c "rm -rf ~"')는 바깥부터 한 겹씩 푼다.
  for (let i = 0, prev = ''; i < 4 && prev !== text; i++) {
    prev = text;
    text = text.replace(/"([^"]*)"|'([^']*)'/g, (m, a, b) => { const s = a ?? b; return DELETE_WORD.test(s) ? ` ${s} ` : hide(s); });
  }
  text = text.replace(/`/g, '');
  // 조각마다 본다 (`rm -rf build && cd ~` 같은 줄을 잘못 막지 않게). cd로 옮긴 폴더는 다음 조각의 기준이 된다.
  for (let segment of text.split(/;|&&|\|\||\||\n/)) {
    segment = segment.replace(/(^|\s)#.*$/, ''); // 주석
    const cd = !DELETE_RE.test(segment) && segment.match(CD_RE);
    if (cd) {
      const args = cd[2].split(/[\s)]+/).filter(a => a && !/^(\/d|-path|-literalpath)$/i.test(a));
      base = !args.length ? HOME : args[0] === '-' ? '' : resolve(args[0], base);
      continue;
    }
    if (!DELETE_RE.test(segment)) continue;
    const tokens = segment.split(/[\s(){}]+/);
    for (let i = 0; i < tokens.length; i++) {
      let raw = tokens[i];
      if (!raw || raw === '\\') continue;
      if (VALUE_FLAGS.has(raw.toLowerCase())) { i++; continue; }
      if (raw.startsWith('-')) { const v = raw.match(/^-\w+:(.+)$/); if (!v) continue; raw = v[1]; } // -Path:C:\...
      // shortcut: /c 같은 한 글자 스위치는 건너뛴다. Git Bash에서 `rm -rf /c`(C 드라이브)는 못 막는다.
      if (/^\/[a-z]$/i.test(raw)) continue;
      const t = resolve(raw, base);
      if (PROTECTED.has(t)) return t;
    }
  }
  return null;
}

// 지울지는 사람이 정한다. --ask(클로드): 확인 창을 띄운다. 그 밖(코덱스, 확인 창 기능 없음): 멈추고 사람에게 묻게 한다.
function main(input, ask) {
  const ti = input.tool_input || {};
  const command = Array.isArray(ti.command) ? ti.command.join(' ') : String(ti.command || '');
  const hit = check(command, input.cwd);
  if (!hit) return 0;
  const what = `"${hit}"를 통째로 지우는 명령이에요 (홈·projects·설정 폴더·드라이브 루트).`;
  if (ask) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `트레비 삭제 확인: ${what} 정말 실행할지 정해 주세요.` } }));
    return 0;
  }
  process.stderr.write(`트레비 삭제 확인: ${what} 이 명령은 사람의 확인이 필요해서 멈췄어요. 다른 방법으로 지우려 하지 마세요. 이 명령과 지우려는 이유를 사용자에게 그대로 보여 드리고 여쭤보세요. 허락하시면 직접 실행할 명령을 안내하세요.\n`);
  return 2;
}

if (require.main === module) {
  let buf = '';
  process.stdin.on('data', d => (buf += d)).on('end', () => {
    let code = 0;
    try { code = main(JSON.parse(buf || '{}'), process.argv.includes('--ask')); } catch { code = 0; }
    process.exit(code);
  });
}

module.exports = { check };
