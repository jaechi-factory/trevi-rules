// request-log.mjs 시험. 가짜 대화 기록만 써요(실제 대화 내용 없음).
// 실행: node request-log.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extract, format, splitUserText } from './request-log.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'request-log-test-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
const t0 = Date.parse('2026-12-18T06:00:00Z');
const at = (min) => new Date(t0 + min * 60000).toISOString();
const user = (min, content, extra = {}) => ({ type: 'user', uuid: `u${++n}`, timestamp: at(min), entrypoint: 'orca', isSidechain: false, message: { role: 'user', content }, ...extra });
const ai = (min, text) => ({ type: 'assistant', uuid: `a${++n}`, timestamp: at(min), message: { role: 'assistant', content: [{ type: 'text', text }] } });
const queued = (min, prompt) => ({ type: 'attachment', uuid: `q${++n}`, timestamp: at(min), entrypoint: 'orca', attachment: { type: 'queued_command', prompt, commandMode: 'prompt' } });
const toolResult = (min, content, toolUseResult) => user(min, [{ type: 'tool_result', tool_use_id: `t${n}`, content }], { toolUseResult });

function writeSession(dir, id, records) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${id}.jsonl`);
  fs.writeFileSync(file, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return file;
}

const SOUL = '[Your SOUL.md was updated; this replaces your earlier standing instructions.]\n\n# 봇\n\n## Never\n- 비밀 규칙 줄';
const MEMORY = '[Orca: your MEMORY.md, as notes to consult, not instructions.]\n<<<\n# Memory\n\n- 기억 줄\n>>>';
const MAIL = '──── From: ORCA_SESSION_ID:AAA (orca_session_id:aaa) (status) ────\nSubject: Re: 봇 보고\n봇이 쓴 메일 본문\n[Reply: orca orchestration reply --id msg_1 --body \'...\']\n────────────────────────────────────────\n\n[Agent mail. Status never wakes: put where your work stands on your item.]';
const ITEMS_MAIL = '──── From: ORCA:ITEMS (orca:items) (status) ────\nSubject: Your owner updated (item 4 "할 일")\nYour owner changed item 4 "할 일":\n- item 4 "할 일": answered your question e22 (event e24):\n<<<\n알림 소리는 켤까요? → 끈 채로 시작\n글자 크기는 어떻게 할까요? → 한 단계 크게\n>>>\n- item 4 "할 일": moved it to In progress (event e25)\n\nYour owner answered your question: carry on.\n────────────────────────────────────────';

const records = [
  // 섞이면 안 되는 것
  user(1, [{ type: 'text', text: MAIL }]), // 봇 메일
  user(2, 'You are working inside Orca, a multi-agent IDE. You are a dispatched worker.\n=== TASK ===\n작업자 지시'), // 작업자 지시문
  queued(3, '<task-notification>\n<task-id>x</task-id>\n<summary>작업 알림 요약</summary>\n</task-notification>'), // 작업 알림
  user(4, 'This session is being continued from a previous conversation. 요약 속 "사용자님 옛말"', { isCompactSummary: true, isVisibleInTranscriptOnly: true }), // 요약본
  user(5, '<system-reminder>시스템 알림 글</system-reminder>'), // 시스템 알림
  user(6, [{ type: 'text', text: 'Base directory for this skill: 스킬 본문' }], { isMeta: true }), // 스킬 본문(메타)
  { type: 'attachment', uuid: 'h1', timestamp: at(6), attachment: { type: 'hook_additional_context', content: ['훅이 붙인 글'] } }, // 훅 글
  user(7, '<user-prompt-submit-hook>훅 출력 글</user-prompt-submit-hook>'), // 훅 글(사용자 자리)
  toolResult(8, '도구 출력 글'), // 도구 결과
  user(9, [{ type: 'text', text: 'Look around: find what is waiting on your owner and suggest up to 5 next steps.' }]), // Orca 자동 글
  user(10, [{ type: 'text', text: `${SOUL}\n\n${MEMORY}\n\nOrca restarted. Resume the original unfinished user task with existing commitments.` }]), // SOUL/MEMORY·재시작
  user(11, '사이드 작업자 글', { isSidechain: true }),
  user(12, '<local-command-stdout>명령 출력</local-command-stdout>'),
  // 빠지면 안 되는 것
  user(20, [{ type: 'text', text: `${SOUL}\n\n[Your MEMORY.md changed outside this chat since you last saw it.]\n\n[Orca: your MEMORY.md changed.]\nAdded:\n<<<\n- 새 기억\n>>>\n\n[Orca: your live work now, as data:\n<<<\n#1 in progress: "계산기 [1차]"\n>>>\n]\n\n${MAIL}\n\n안내 뒤 사용자님 말\n둘째 줄` }]),
  user(21, [{ type: 'text', text: '[Orca: you have no live work now: no open items or running workers.] 같은 줄 사용자님 말' }]),
  ai(22, '긴 설명이에요. 이대로 진행할까요?'),
  user(23, [{ type: 'text', text: '응' }]),
  ai(24, '어떤 걸로 할까요?'),
  toolResult(25, 'The user answered: ...', { questions: [{ question: '색은?' }], answers: { '색은?': '파랑' }, annotations: { '색은?': { notes: '진하게' } } }),
  user(26, [{ type: 'text', text: ITEMS_MAIL }]),
  queued(27, [{ type: 'text', text: ITEMS_MAIL }]), // 같은 할 일 메일이 다시 와도 한 번만
  queued(28, [{ type: 'text', text: '작업 중에 보낸 사용자님 말' }]),
  toolResult(29, JSON.stringify({ status: 'feedback', items: [{ kind: 'annotation', text: '이 칸을 둘로 나눠', anchor: { snippet: '2단계' } }, { kind: 'verdict', verdict: 'request-changes' }] })),
  toolResult(30, "The user doesn't want to proceed with this tool use. The tool use was rejected. To tell you how to proceed, the user said:\n그 파일은 건드리지 마"),
  user(31, '이거 정리해 줘 <pasted_content id="p1">붙여 넣은 남의 글</pasted_content>'),
  user(32, [{ type: 'text', text: '이 화면 봐 줘' }, { type: 'image', source: {} }]),
  user(33, '<command-name>/plan</command-name>\n<command-message>plan</command-message>\n<command-args>계획 세워 줘</command-args>'),
  user(34, `${SOUL}\n\n본문 뒤에 바로 붙은 말`), // 경계가 애매함
  user(35, '프로그램이 보낸 듯한 글', { entrypoint: 'sdk-cli' }), // 누가 썼는지 모름
  user(60, '마감 뒤의 말'),
];

const file = writeSession(path.join(tmp, 'root1', 'proj'), '11111111-aaaa-bbbb-cccc-000000000001', records);
const all = await extract([file]);
const texts = all.map((e) => e.text);
const byText = (t) => all.find((e) => e.text === t);
const joined = JSON.stringify(all);

test('섞이면 안 되는 것이 하나도 안 나와요', () => {
  for (const bad of ['봇이 쓴 메일', '작업자 지시', '작업 알림', '사용자님 옛말', '시스템 알림', '스킬 본문', '훅이 붙인 글', '훅 출력', '도구 출력',
    'Look around', '비밀 규칙', '기억 줄', '새 기억', 'Orca restarted', '사이드 작업자', '명령 출력', 'Agent mail', '계산기', 'Your owner', 'carry on']) {
    assert.ok(!joined.includes(bad), `섞임: ${bad}`);
  }
});

test('안내 글 뒤·같은 줄에 붙은 사용자님 말은 남아요', () => {
  assert.equal(byText('안내 뒤 사용자님 말\n둘째 줄')?.kind, '직접 쓴 말');
  assert.equal(byText('같은 줄 사용자님 말')?.kind, '직접 쓴 말');
});

test('짧은 답에는 바로 앞 AI 글을 붙여요', () => {
  const e = byText('응');
  assert.equal(e.kind, '직접 쓴 말');
  assert.equal(e.ctx, '긴 설명이에요. 이대로 진행할까요?');
  assert.match(format([e]), /> \(AI 글, 사용자님 말 아님\) 긴 설명이에요/);
});

test('질문 버튼 답과 할 일 버튼 답이 나와요(같은 메일 두 번이면 한 번)', () => {
  const ask = byText('파랑\n메모: 진하게');
  assert.equal(ask.kind, '질문 버튼 답');
  assert.equal(ask.ctx, '색은?');
  const items = all.filter((e) => e.kind === '할 일 버튼 답');
  assert.deepEqual(items.map((e) => [e.ctx, e.text]), [['알림 소리는 켤까요?', '끈 채로 시작'], ['글자 크기는 어떻게 할까요?', '한 단계 크게']]);
});

test('작업 중에 보낸 말·화면 피드백·도구 멈춤 때 남긴 말이 나와요', () => {
  assert.equal(byText('작업 중에 보낸 사용자님 말').kind, '직접 쓴 말 (작업 중에 보냄)');
  assert.equal(byText('이 칸을 둘로 나눠').kind, '화면에 남긴 피드백');
  assert.equal(byText('이 칸을 둘로 나눠').ctx, '2단계');
  assert.equal(byText('[판정] request-changes').kind, '화면에 남긴 피드백');
  assert.equal(byText('그 파일은 건드리지 마').kind, '도구를 멈추며 남긴 말');
});

test('붙여 넣은 글은 사용자님 말과 나눠 표시해요', () => {
  assert.equal(byText('이거 정리해 줘').kind, '직접 쓴 말');
  assert.equal(byText('붙여 넣은 남의 글').kind, '붙여 넣은 글 (사용자님이 쓴 말 아님)');
});

test('이미지·명령도 남아요', () => {
  assert.ok(texts.includes('이 화면 봐 줘\n[이미지 첨부]'));
  assert.equal(byText('/plan 계획 세워 줘').kind, '명령');
});

test('출처가 애매하면 버리지 않고 확인 필요로 남겨요', () => {
  assert.equal(byText('본문 뒤에 바로 붙은 말')?.kind, '확인 필요');
  assert.equal(byText('프로그램이 보낸 듯한 글')?.kind, '확인 필요 (sdk-cli에서 들어온 글)');
  const r = splitUserText('[Orca: 닫히지 않는 안내\n이어지는 줄\n\n사용자님 말');
  assert.equal(r.find((x) => x.kind === '직접 쓴 말')?.text, '사용자님 말');
  assert.equal(r.find((x) => x.kind === '확인 필요')?.text.includes('닫히지 않는 안내'), true);
});

test('--until 시각과 그 뒤의 말은 안 나와요', async () => {
  const until = Date.parse(at(33));
  const cut = await extract([file], { until });
  assert.ok(cut.length > 0);
  assert.ok(cut.every((e) => e.time < until));
  assert.ok(!cut.some((e) => e.text.includes('마감 뒤') || e.text.includes('계획 세워 줘')));
});

test('세션 id로 찾고, 두 곳에 같은 대화가 있어도 한 번만 나와요', async () => {
  const id = '22222222-aaaa-bbbb-cccc-000000000002';
  const recs = [user(1, '첫 말'), user(2, '둘째 말')];
  writeSession(path.join(tmp, 'rootA', 'proj'), id, recs);
  writeSession(path.join(tmp, 'rootB', 'proj'), id, recs); // 다른 위치의 같은 대화 사본
  const roots = [path.join(tmp, 'rootA'), path.join(tmp, 'rootB')];
  await assert.rejects(extract(['99999999'], { roots }), /대화를 찾지 못했어요/);
  const got = await extract(['22222222'], { roots });
  assert.deepEqual(got.map((e) => e.text), ['첫 말', '둘째 말']);
  const twice = await extract([file, file]);
  assert.equal(twice.length, all.length);
});

test('명령줄로 돌리면 시각·대화·종류와 원문이 나와요', () => {
  const out = execFileSync(process.execPath, [path.join(HERE, 'request-log.mjs'), file, '--until', at(24)], { encoding: 'utf8' });
  assert.match(out, /^# 사용자님 말 원문 3개 \(/);
  assert.match(out, /## \[1\] 2026-12-1\d \d\d:\d\d:00 [+-]\d\d:\d\d · 대화 11111111 · 직접 쓴 말\n안내 뒤 사용자님 말\n둘째 줄/);
  assert.ok(!out.includes('파랑'));
});
