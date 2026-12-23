#!/usr/bin/env node
// 검수 도장: 위험 파일을 독립 검수 없이 GitHub에 올리지 못하게 git의 올리기 직전 검사(pre-push)에서 막는다.
//   도장 찍기: node review-gate.mjs stamp [--committed] '<검수자>' '<파일>' ...   (저장소 안에서, 검수를 통과한 파일만)
//     폴더에 있는 지금 내용에 찍고, --committed면 마지막 커밋의 내용에 찍는다(그 파일의 커밋 안 된 내용에 찍힌 도장은 취소한다).
//   올리기 전 검사: node review-gate.mjs pre-push <원격 이름> <주소>   (git이 부른다)
//   훅 내용 찍기: node review-gate.mjs hook   (팀 저장소 setup/install.mjs가 .git/hooks/pre-push에 써 넣는다)
// 위험 파일은 각 저장소의 .gitattributes에 trevi-review로 표시한다. 도장은 .git/trevi-review.jsonl에 쌓인다.
// 알려진 한계: 위험 표시는 펼쳐진 폴더의 .gitattributes로 읽는다. 표시가 없는 옛 가지를 펼쳤거나, 커밋하지 않은 .gitattributes 변경으로
//   표시가 지워진 상태면 막지 못한다. 이미 원격에 있는 옛 내용으로 되돌리는 강제 push나 합치기는 통과한다.
// 끄기: 저장소 안에서 git config trevi.reviewGate off / 다시 켜기: git config --unset trevi.reviewGate
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url).replace(/\\/g, '/');
const BLOCK = 10; // 훅은 이 종료 코드일 때만 막는다. 스크립트 오류(1 등)는 통과시킨다.
const DELETED = 'deleted';

function git(args, { input, allowFail } = {}) {
  const r = spawnSync('git', args, { encoding: 'utf8', input, maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args.join(' ')} 실패: ${r.stderr}`);
  return r.status === 0 ? r.stdout : '';
}
const root = () => git(['rev-parse', '--show-toplevel']).trim();
const stampFile = () => path.resolve(git(['rev-parse', '--git-common-dir']).trim(), 'trevi-review.jsonl');

function readStamps() {
  const file = stampFile();
  if (!fs.existsSync(file)) return [];
  // 쓰다 끊긴 줄 하나 때문에 검사 전체가 꺼지지 않게 그 줄만 건너뛴다.
  return fs.readFileSync(file, 'utf8').split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
}

// 같은 내용에 대한 마지막 기록이 도장이면 유효하고, 취소면 아니다
const stamped = (stamps, f, print) => stamps.findLast(s => s.files?.[f] === print || s.cancel?.[f] === print)?.files?.[f] === print;

function riskyOnly(files) {
  if (!files.length) return new Set();
  const out = git(['check-attr', '-z', '--stdin', 'trevi-review'], { input: files.join('\0') + '\0' }).split('\0');
  // 표시를 지워 검사를 빠져나가지 못하게 .gitattributes는 늘 위험 파일로 본다.
  const risky = new Set(files.filter(f => /(^|\/)\.gitattributes$/.test(f)));
  for (let i = 0; i + 2 < out.length; i += 3) if (out[i + 2] === 'set') risky.add(out[i]);
  return risky;
}

function stamp(argv) {
  const committed = argv.includes('--committed');
  const [by, ...files] = argv.filter(x => x !== '--committed');
  if (!by?.trim() || /[<>]/.test(by) || !files.length) {
    throw new Error("쓰는 법: node review-gate.mjs stamp [--committed] '검수자' '파일' ...  검수자에는 누가 검수했는지(예: 클로드 하위 에이전트)를 적어요.");
  }
  const top = fs.realpathSync.native(root()), cwd = fs.realpathSync.native('.');
  const head = new Map(git(['-C', top, 'ls-tree', '-r', '-z', 'HEAD'], { allowFail: !committed }).split('\0').filter(Boolean)
    .map(l => { const [meta, f] = l.split('\t'); return [f, meta.split(' ')[2]]; }));
  const names = committed ? [...head.keys()] : git(['-C', top, 'ls-files', '-co', '-z', '--exclude-standard']).split('\0').filter(Boolean);
  const inHistory = f => git(['log', '--all', '--no-merges', '-1', '--format=', '--name-only', '-z', '--', `:(top,literal)${f}`]).split('\0').includes(f);
  const folder = rel => (fs.existsSync(path.join(top, rel)) ? git(['hash-object', '--', path.join(top, rel)]).trim() : DELETED); // 줄바꿈을 맞춘 뒤의 지문이라 커밋된 내용의 지문과 같다
  const prints = {}, cancel = {};
  for (const f of files) {
    let rel = path.relative(top, path.resolve(cwd, f)).replace(/\\/g, '/');
    if (/^\.\.(\/|$)/.test(rel) || path.isAbsolute(rel)) throw new Error(`이 저장소 밖의 파일이에요: ${f}`);
    // 윈도우·맥은 대소문자가 달라도 같은 파일을 열어 주므로, 저장소에 적힌 이름으로 바꿔 기록한다.
    if (!names.includes(rel) && !(rel && inHistory(rel))) {
      rel = names.find(n => n.toLowerCase() === rel.toLowerCase());
      if (!rel) throw new Error(`저장소에 없는 파일이에요(폴더 말고 파일 이름을 적어요): ${f}`);
    }
    if (committed) {
      prints[rel] = head.get(rel) ?? DELETED;
      // 폴더 내용에 먼저 찍고 다시 찍는 경우, 검수받지 않은 폴더 쪽 도장이 남지 않게 한다.
      if (folder(rel) !== prints[rel]) cancel[rel] = folder(rel);
    } else prints[rel] = names.includes(rel) ? folder(rel) : DELETED;
  }
  const before = readStamps(), canceled = Object.keys(cancel).filter(f => stamped(before, f, cancel[f]));
  fs.appendFileSync(stampFile(), JSON.stringify({ at: new Date().toISOString(), by: by.trim(), files: prints, ...(committed ? { cancel } : {}) }) + '\n');
  const list = fs => fs.map(f => `  - ${f}${prints[f] === DELETED ? ' (지운 파일)' : ''}`).join('\n');
  console.log(`${committed ? '마지막 커밋의 내용에' : '폴더에 있는 지금 내용에'} 도장을 찍었어요 (검수자: ${by.trim()}). 파일을 더 고치면 다시 검수받고 찍어야 해요.\n${list(Object.keys(prints))}`);
  if (canceled.length) console.log(`\n아래 파일은 커밋 안 된 폴더 내용에 찍혀 있던 도장을 취소했어요. 그 내용을 올리려면 다시 검수받고 찍어야 해요.\n${list(canceled)}`);
  const differ = Object.keys(prints).filter(f => prints[f] !== (head.get(f) ?? DELETED));
  if (differ.length) console.log(`\n아래 파일은 폴더의 내용이 마지막 커밋과 달라요. 검수받은 것이 커밋된 내용이라면 stamp 뒤에 --committed를 붙여 다시 찍어요.\n${list(differ)}`);
}

// 올라가는 커밋과 비교할, 이미 원격에 있는 커밋들
function basesOf(local, remoteSha, remote) {
  const known = !/^0+$/.test(remoteSha) && git(['rev-parse', '--verify', '--quiet', `${remoteSha}^{commit}`], { allowFail: true });
  const out = git(['rev-list', '--boundary', local, '--not', ...(known ? [remoteSha] : []), `--remotes=${remote}`]).split('\n').filter(Boolean);
  if (!out.length) return null; // 원격에 다 있는 커밋이라 새로 올라가는 내용이 없다
  const edge = out.filter(l => l.startsWith('-')).map(l => l.slice(1));
  if (!edge.length) return [git(['hash-object', '-t', 'tree', '--stdin'], { input: '' }).trim()];
  // 다른 것의 조상인 옛 커밋은 뺀다. 남겨 두면 합치면서 검수된 내용을 옛것으로 되돌려도 통과한다.
  return git(['merge-base', '--independent', ...edge]).split('\n').filter(Boolean);
}

function changed(base, local) {
  const out = git(['diff-tree', '-r', '-z', '--raw', '--no-abbrev', '--no-renames', base, local]).split('\0');
  const files = new Map();
  for (let i = 0; i + 1 < out.length; i += 2) {
    const blob = out[i].split(' ')[3];
    files.set(out[i + 1], /^0+$/.test(blob) ? DELETED : blob);
  }
  return files;
}

function prePush([remote]) {
  if (git(['config', '--get', 'trevi.reviewGate'], { allowFail: true }).trim() === 'off') return;
  const stamps = readStamps();
  const bad = new Map(); // 파일 → 이유
  const diffs = [];
  for (const line of fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
    const [, local, , remoteSha] = line.split(' ');
    if (/^0+$/.test(local)) continue; // 원격 가지 지우기
    const bases = basesOf(local, remoteSha, remote);
    if (!bases) continue;
    // 합친 커밋이면 원격의 어느 쪽과도 다른 파일만 새 내용이다
    const [first, ...rest] = bases.map(b => changed(b, local));
    const files = [...first].filter(([f]) => rest.every(m => m.has(f)));
    const risky = riskyOnly(files.map(([f]) => f));
    const before = bad.size;
    for (const [f, print] of files) {
      if (!risky.has(f) || stamped(stamps, f, print)) continue;
      const why = stamps.some(s => s.files?.[f]) ? '도장 찍은 내용과 올리는 커밋의 내용이 달라요' : '도장이 없어요';
      bad.set(f, print === DELETED ? `지우는 파일이에요. ${why}` : why);
    }
    if (bad.size > before) diffs.push(`git diff ${bases[0].slice(0, 12)} ${local.slice(0, 12)}`);
  }
  if (!bad.size) return;
  const names = [...bad.keys()].map(f => `'${f}'`).join(' ');
  console.error(`
[트레비 검수 도장] 독립 검수 도장이 없는 위험 파일이 있어서 올리기를 막았어요.
저장소: ${root()}
${[...bad].map(([f, why]) => `  - ${f}: ${why}`).join('\n')}

다음에 할 일
1. 위 파일의 바뀐 내용을 독립 검수받아요. 지시문 틀은 ${path.posix.join(path.posix.dirname(SELF), '..', 'review-brief.md')}예요.
   바뀐 내용 보기: ${diffs.map(d => `${d} -- ${names}`).join('\n                  ')}
   검수를 맡길 수 없는 하위 작업자라면 여기서 멈추고, 맡긴 쪽에 이 글을 그대로 보고해요.
2. '수정 필요'가 나오면 고치고, 바뀐 부분을 다시 검수받아요.
3. '통과'가 나오면 위 저장소 폴더에서, 올리는 가지를 펼친 상태에서 도장을 찍어요. 도장은 폴더에 있는 지금 내용에 찍혀요.
   node "${SELF}" stamp '<누가 검수했는지>' ${names}
   폴더에 검수받지 않은 다른 수정이 섞여 있으면 그 수정은 그대로 두고, stamp 뒤에 --committed를 붙여 커밋된 내용에 찍어요.
4. 고친 것이 있으면 커밋해요. 올라갈 내용이 허락받은 것과 같으면 같은 git push를 다시 실행해요. 달라졌으면 무엇이 올라가는지 보여 드리고 다시 허락받아요.

검수 없이 도장만 찍지 않아요. git push --no-verify는 사용자님이 건너뛰라고 한 때만 써요.
`);
  process.exitCode = BLOCK;
}

const hook = () => console.log(`#!/bin/sh
# trevi-review-gate: 트레비 검수 도장. setup/install.mjs가 써 넣은 파일이라 직접 고치지 않는다.
# 검사가 고장 나면(node 없음, 스크립트 오류) 막지 않고 통과시킨다.
node "${SELF}" pre-push "$@"
code=$?
[ "$code" -eq ${BLOCK} ] && exit 1
[ "$code" -ne 0 ] && echo "[트레비 검수 도장] 검사가 고장 나서(종료 코드 $code) 확인하지 않고 통과시켰어요." >&2
exit 0`);

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'pre-push') prePush(args);
else if (cmd === 'hook') hook();
else {
  try { stamp(cmd === 'stamp' ? args : []); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
