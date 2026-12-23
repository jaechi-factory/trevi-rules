// 검수 도장 시험. 임시 저장소에서 임시 원격(bare)으로 진짜 git push를 한다. 실행: node hooks/review-gate.test.mjs
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const GATE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'review-gate.mjs');
const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'review-gate-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }));

const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const run = (cmd, args, cwd, env) => new Promise(done => execFile(cmd, args, { cwd, env, encoding: 'utf8' },
  (e, stdout, stderr) => done({ code: e ? e.code : 0, stdout, stderr })));

// 위험 파일(RULES.md, 규칙/ 폴더)과 작업물(work/)이 있고, 원격에 한 번 올라간 저장소
let n = 0;
async function repo({ gate = GATE, remote = true } = {}) {
  const base = path.join(tmp, `r${++n}`), dir = path.join(base, '저장소 폴더'), bare = path.join(base, 'remote.git');
  fs.mkdirSync(dir, { recursive: true });
  const config = path.join(base, 'gitconfig');
  fs.writeFileSync(config, '[user]\n\tname = t\n\temail = t@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = true\n');
  const env = { ...baseEnv, GIT_CONFIG_GLOBAL: config, GIT_TERMINAL_PROMPT: '0' };
  const r = {
    dir, bare, env,
    git: async (...a) => { const x = await run('git', a, dir, env); assert.equal(x.code, 0, `git ${a.join(' ')}\n${x.stderr}`); return x.stdout.trim(); },
    write: (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); },
    commit: async () => { await r.git('add', '-A'); await r.git('commit', '-qm', 'x'); },
    push: (...a) => run('git', ['push', '-q', ...(a.length ? a : ['origin', 'HEAD'])], dir, env),
    stamp: (...a) => run(process.execPath, [gate, 'stamp', ...a], dir, env),
    stamps: () => fs.readFileSync(path.join(dir, '.git', 'trevi-review.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)),
  };
  await r.git('init', '-q');
  await r.git('init', '-q', '--bare', bare);
  await r.git('remote', 'add', 'origin', bare);
  r.write('.gitattributes', '* text=auto eol=lf\n/RULES.md trevi-review\n/규칙/** trevi-review\n');
  r.write('RULES.md', '처음\n');
  r.write('규칙/가 나.md', '처음\n');
  r.write('work/a.md', '처음\n');
  await r.commit();
  if (remote) await r.git('push', '-q', 'origin', 'HEAD');
  const hook = await run(process.execPath, [gate, 'hook'], dir, env);
  assert.ok(hook.code === 0 && hook.stdout.startsWith('#!/bin/sh\n# trevi-review-gate:'), `훅 만들기 실패 (종료 코드 ${hook.code})\n${hook.stdout}${hook.stderr}`);
  fs.writeFileSync(path.join(dir, '.git', 'hooks', 'pre-push'), hook.stdout, { mode: 0o755 });
  return r;
}
const passed = async (r, x) => {
  assert.equal(x.code, 0, x.stderr);
  const branch = await r.git('rev-parse', '--abbrev-ref', 'HEAD');
  assert.equal((await r.git('ls-remote', 'origin', `refs/heads/${branch}`)).split('\t')[0], await r.git('rev-parse', 'HEAD'), '원격에 올라감');
};
const blocked = async (r, x, ...files) => {
  assert.notEqual(x.code, 0, `막혀야 하는데 통과함\n${x.stdout}${x.stderr}`);
  assert.match(x.stderr, /올리기를 막았어요/, `다른 까닭으로 실패함 (종료 코드 ${x.code})\n${x.stdout}${x.stderr}`);
  for (const f of files) assert.ok(x.stderr.includes(`  - ${f}: `), `${f} 이름이 나옴\n${x.stderr}`);
  assert.ok(!(await r.git('ls-remote', 'origin')).includes(await r.git('rev-parse', 'HEAD')), '원격에 안 올라감');
};

describe('검수 도장', { concurrency: 6 }, () => {
  it('도장 없음 → 막히고, 할 일이 나옴', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\n'); r.write('work/a.md', '바뀜\n');
    await r.commit();
    const x = await r.push();
    await blocked(r, x, 'RULES.md');
    assert.ok(!x.stderr.includes('work/a.md'), '작업물은 이름이 안 나옴');
    for (const s of ['review-brief.md', `stamp '<누가 검수했는지>' 'RULES.md'`, 'git diff ', '다시 실행해요']) assert.ok(x.stderr.includes(s), s);
  });
  it('도장 → 커밋 → push 통과, 기록에 시각·검수자·지문', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\n'); r.write('규칙/가 나.md', '바뀜\n');
    const s = await r.stamp('검수자 A', 'RULES.md', '규칙/가 나.md');
    assert.equal(s.code, 0, s.stderr);
    await r.commit();
    const x = await r.push();
    await passed(r, x);
    assert.equal(x.stderr, '');
    const [rec] = r.stamps();
    assert.ok(Math.abs(Date.now() - Date.parse(rec.at)) < 60000);
    assert.equal(rec.by, '검수자 A');
    assert.deepEqual(rec.files, { 'RULES.md': await r.git('rev-parse', 'HEAD:RULES.md'), '규칙/가 나.md': await r.git('rev-parse', 'HEAD:규칙/가 나.md') });
  });
  it('도장 뒤 다시 고침 → 막히고 파일 이름이 나옴', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\n');
    await r.stamp('A', 'RULES.md');
    r.write('RULES.md', '또 바뀜\n');
    await r.commit();
    const x = await r.push();
    await blocked(r, x, 'RULES.md');
    assert.match(x.stderr, /내용이 달라요/);
  });
  it('위험 파일 없는 push → 출력 없이 통과', async () => {
    const r = await repo();
    r.write('work/a.md', '바뀜\n');
    await r.commit();
    const x = await r.push();
    await passed(r, x);
    assert.equal(x.stdout + x.stderr, '');
  });
  it('커밋 2개 → 마지막 내용으로 판정 (중간 내용은 도장이 없어도 통과)', async () => {
    const r = await repo();
    r.write('RULES.md', '중간\n'); await r.commit();
    r.write('RULES.md', '마지막\n'); await r.stamp('A', 'RULES.md'); await r.commit();
    await passed(r, await r.push());
  });
  it('커밋 2개 → 중간 내용에만 도장이 있으면 막힘', async () => {
    const r = await repo();
    r.write('RULES.md', '중간\n'); await r.stamp('A', 'RULES.md'); await r.commit();
    r.write('RULES.md', '마지막\n'); await r.commit();
    await blocked(r, await r.push(), 'RULES.md');
  });
  it('새 가지 첫 push: 원격과 달라진 파일만 봄', async () => {
    const r = await repo();
    await r.git('checkout', '-qb', 'new');
    r.write('RULES.md', '바뀜\n'); await r.commit();
    const x = await r.push();
    await blocked(r, x, 'RULES.md');
    assert.ok(!x.stderr.includes('가 나.md'), '안 바뀐 위험 파일은 안 나옴');
    await r.stamp('A', 'RULES.md');
    await passed(r, await r.push());
  });
  it('빈 원격에 첫 push → 위험 파일 전부를 봄', async () => {
    const r = await repo({ remote: false });
    await blocked(r, await r.push(), 'RULES.md', '규칙/가 나.md', '.gitattributes');
    await r.stamp('A', 'RULES.md', '규칙/가 나.md', '.gitattributes');
    await passed(r, await r.push());
  });
  it('위험 파일 삭제 → 막히고, 지운 뒤 도장 찍으면 통과', async () => {
    const r = await repo();
    fs.rmSync(path.join(r.dir, 'RULES.md')); await r.commit();
    await blocked(r, await r.push(), 'RULES.md');
    const s = await r.stamp('A', 'RULES.md');
    assert.equal(s.code, 0, s.stderr);
    await passed(r, await r.push());
  });
  it('줄바꿈이 다른 파일(CRLF)에 찍은 도장도 커밋된 내용(LF)과 같음', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\r\n둘째 줄\r\n');
    await r.stamp('A', 'RULES.md');
    await r.commit();
    assert.equal(await r.git('cat-file', '-s', 'HEAD:RULES.md'), String(Buffer.byteLength('바뀜\n둘째 줄\n')), '커밋은 LF');
    await passed(r, await r.push());
  });
  it('위험 표시를 지우는 변경도 막힘', async () => {
    const r = await repo();
    r.write('.gitattributes', '* text=auto eol=lf\n'); r.write('RULES.md', '바뀜\n'); await r.commit();
    await blocked(r, await r.push(), '.gitattributes');
  });
  it('다른 가지를 합친 새 가지: 이미 원격에 있는 내용은 다시 묻지 않음', async () => {
    const r = await repo();
    await r.git('checkout', '-qb', 'a');
    r.write('RULES.md', '바뀜\n'); await r.stamp('A', 'RULES.md'); await r.commit(); await passed(r, await r.push());
    fs.rmSync(path.join(r.dir, '.git', 'trevi-review.jsonl')); // 다른 컴퓨터에서 찍은 것처럼
    await r.git('checkout', '-q', 'main'); await r.git('checkout', '-qb', 'b');
    r.write('work/a.md', '바뀜\n'); await r.commit();
    await r.push();
    await r.git('checkout', '-qb', 'c'); await r.git('merge', '-q', '--no-edit', 'a');
    await passed(r, await r.push());
  });
  it('원격에 있는 가지에 main을 합쳐 올리기: main에 이미 있는 내용은 통과, 합치면서 고친 내용은 막힘', async () => {
    const r = await repo();
    await r.git('push', '-q', '--no-verify', 'origin', 'HEAD:refs/heads/f');
    r.write('RULES.md', '바뀜\n'); await r.stamp('A', 'RULES.md'); await r.commit(); await passed(r, await r.push());
    fs.rmSync(path.join(r.dir, '.git', 'trevi-review.jsonl')); // 다른 컴퓨터에서 찍은 것처럼
    await r.git('checkout', '-q', '-b', 'f', 'origin/f');
    r.write('work/a.md', '바뀜\n'); await r.commit();
    await r.git('merge', '-q', '--no-edit', 'main');
    await passed(r, await r.push());
    // main이 또 바뀌고, 합치는 커밋에서 위험 파일을 새로 고침
    await r.git('checkout', '-q', 'main');
    r.write('RULES.md', '또 바뀜\n'); await r.commit(); await r.git('push', '-q', '--no-verify', 'origin', 'HEAD');
    await r.git('checkout', '-q', 'f');
    await r.git('merge', '-q', '--no-commit', '--no-ff', 'main');
    r.write('RULES.md', '합치면서 고침\n'); await r.commit();
    await blocked(r, await r.push(), 'RULES.md');
  });
  it('합치면서 검수된 내용을 옛것으로 되돌리면 막힘', async () => {
    const r = await repo();
    await r.git('checkout', '-qb', 'old');
    r.write('work/a.md', '바뀜\n'); await r.commit();
    await r.git('checkout', '-q', 'main');
    r.write('RULES.md', '새 규칙\n'); await r.commit(); await r.git('push', '-q', '--no-verify', 'origin', 'HEAD');
    await r.git('checkout', '-q', 'old');
    await r.git('merge', '-q', '--no-edit', '-s', 'ours', 'main');
    await blocked(r, await r.push('origin', 'HEAD:main'), 'RULES.md');
  });
  it('알려진 한계: 원격을 옛 커밋으로 되감는 강제 push는 통과, 되감은 뒤 새로 고친 것은 막힘', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\n'); await r.commit(); await r.git('push', '-q', '--no-verify', 'origin', 'HEAD');
    await r.git('reset', '-q', '--hard', 'HEAD~1');
    await passed(r, await r.push('--force', 'origin', 'HEAD'));
    r.write('RULES.md', '다르게 바뀜\n'); await r.commit();
    await blocked(r, await r.push('--force', 'origin', 'HEAD'), 'RULES.md');
  });
  it('커밋한 뒤 같은 파일에 다른 수정이 있음 → 도장 때 알리고, --committed로 찍으면 통과', async () => {
    const r = await repo();
    r.write('RULES.md', '검수받음\n'); await r.commit();
    r.write('RULES.md', '검수받음\n남의 수정\n');
    const s = await r.stamp('A', 'RULES.md');
    assert.match(s.stdout, /마지막 커밋과 달라요[^]*--committed/);
    await blocked(r, await r.push(), 'RULES.md');
    const c = await r.stamp('--committed', 'A', 'RULES.md');
    assert.equal(c.code, 0, c.stderr);
    assert.doesNotMatch(c.stdout, /달라요/);
    assert.equal(r.stamps()[1].files['RULES.md'], await r.git('rev-parse', 'HEAD:RULES.md'));
    await passed(r, await r.push());
    assert.equal(fs.readFileSync(path.join(r.dir, 'RULES.md'), 'utf8'), '검수받음\n남의 수정\n');
    await r.commit();
    await blocked(r, await r.push(), 'RULES.md'); // 남의 수정에는 도장이 없다
  });
  it('--committed가 폴더 내용의 도장을 취소하면 그 파일만 알리고, 취소할 도장이 없으면 알리지 않음', async () => {
    const r = await repo();
    r.write('RULES.md', '검수받음\n'); r.write('규칙/가 나.md', '검수받음\n'); await r.commit();
    r.write('RULES.md', '남의 수정\n'); r.write('규칙/가 나.md', '남의 수정\n');
    await r.stamp('A', 'RULES.md');
    const c = await r.stamp('--committed', 'A', 'RULES.md', '규칙/가 나.md');
    assert.equal(c.code, 0, c.stderr);
    assert.deepEqual(c.stdout.split('도장을 취소했어요')[1].match(/^  - .*$/gm), ['  - RULES.md']);
    const again = await r.stamp('--committed', 'A', 'RULES.md', '규칙/가 나.md');
    assert.doesNotMatch(again.stdout, /취소했어요/);
    await r.commit();
    await blocked(r, await r.push(), 'RULES.md', '규칙/가 나.md');
  });
  it('대소문자를 다르게 적은 도장 → 저장소에 적힌 이름으로 기록하고 통과, 새 파일도 됨', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\n'); r.write('규칙/New.md', '새 파일\n');
    const s = await r.stamp('A', 'rules.md', '규칙/new.md');
    assert.equal(s.code, 0, s.stderr);
    assert.deepEqual(Object.keys(r.stamps()[0].files), ['RULES.md', '규칙/New.md']);
    await r.commit();
    await passed(r, await r.push());
  });
  it('이름의 대소문자만 바꾸기 → 옛 이름·새 이름 둘 다 도장 찍으면 통과', async () => {
    const r = await repo();
    await r.git('mv', '규칙/가 나.md', '규칙/a.md'); await r.commit(); await r.git('push', '-q', '--no-verify', 'origin', 'HEAD');
    await r.git('mv', '규칙/a.md', '규칙/A.md'); await r.commit();
    await blocked(r, await r.push(), '규칙/a.md', '규칙/A.md');
    await r.stamp('A', '규칙/a.md', '규칙/A.md');
    await passed(r, await r.push());
  });
  it('원격 가지 지우기 → 통과', async () => {
    const r = await repo();
    await r.git('push', '-q', '--no-verify', 'origin', 'HEAD:old');
    const x = await r.push('origin', ':old');
    assert.equal(x.code, 0, x.stderr);
  });
  it('끄기 설정 → 통과, 다시 켜면 막힘', async () => {
    const r = await repo();
    r.write('RULES.md', '바뀜\n'); await r.commit();
    await r.git('config', '--global', 'trevi.reviewGate', 'off');
    await passed(r, await r.push());
    await r.git('config', '--global', '--unset', 'trevi.reviewGate');
    r.write('RULES.md', '또 바뀜\n'); await r.commit();
    await blocked(r, await r.push(), 'RULES.md');
  });
  it('스크립트 오류·스크립트 없음 → 통과하고 알림', async () => {
    const gate = path.join(tmp, 'broken-gate.mjs');
    fs.copyFileSync(GATE, gate);
    const r = await repo({ gate });
    for (const breakIt of [() => fs.writeFileSync(gate, 'throw new Error("고장");'), () => fs.rmSync(gate)]) {
      breakIt();
      r.write('RULES.md', `바뀜 ${breakIt}\n`); await r.commit();
      const x = await r.push();
      await passed(r, x);
      assert.match(x.stderr, /통과시켰어요/);
    }
  });
  it('도장 입력 오류: 검수자 없음·예시 글자 그대로·없는 파일·폴더·저장소 밖 → 찍지 않음', async () => {
    const r = await repo();
    for (const a of [[], ['A'], ['', 'RULES.md'], ['<누가 검수했는지>', 'RULES.md'], ['A', 'RULE.md'], ['A', '규칙'], ['A', '../x']]) {
      const x = await r.stamp(...a);
      assert.equal(x.code, 1, a.join(' '));
      assert.doesNotMatch(x.stderr, /at .*review-gate/);
    }
    assert.ok(!fs.existsSync(path.join(r.dir, '.git', 'trevi-review.jsonl')));
  });
});
