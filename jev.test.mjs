import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, classify, levelOf, routeOf, flowOf, readKey, readBlockedWords } from './jev.mjs';

const ARGS = ['summary=Rewrite three login error messages to sound friendlier', 'asks=1', 'verbs=write/research', 'artifact=copy', 'target=exact', 'evidence=given',
  'success=implied', 'scope=single', 'behaviorChange=no', 'externalEffect=none', 'sensitive=company-internal', 'kind=ux-writing', 'uncertainty=clear'];
const swap = (key, value) => ARGS.map(arg => (arg.startsWith(`${key}=`) ? `${key}=${value}` : arg));
const reply = (choice, confidence) => async () => ({ ok: true, json: async () => ({ answers: { kind: { choice, confidence } } }) });

test('요약·카드·내 판정을 읽는다', () => {
  const { summary, card, local } = parseArgs(ARGS);
  assert.equal(summary, 'Rewrite three login error messages to sound friendlier');
  assert.deepEqual(card.verbs, ['write', 'research']);
  assert.deepEqual(local, { kind: 'ux-writing', uncertainty: 'clear' });
});

test('허용 값 밖의 글자·빠진 칸·모르는 칸은 거부한다', () => {
  assert.throws(() => parseArgs(swap('artifact', '가나다 기획서')));
  assert.throws(() => parseArgs(swap('kind', 'toString')));
  assert.throws(() => parseArgs([...ARGS, 'constructor=x']));
  assert.throws(() => parseArgs(ARGS.slice(1)));
  assert.throws(() => parseArgs([...ARGS, 'asks=1']));
  assert.throws(() => parseArgs(swap('verbs', 'write,research')), /\//);
});

test('요약에 각자 막아 둔 낱말이나 파일 경로가 있으면 거부한다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jev-words-'));
  try {
    const file = path.join(dir, 'blocked-words.txt');
    assert.deepEqual(readBlockedWords(file), []);
    fs.writeFileSync(file, '\uFEFF우리회사\r\n\r\n Acme \r\n');
    assert.deepEqual(readBlockedWords(file), ['우리회사', 'Acme']);
    assert.throws(() => parseArgs(swap('summary', '우리회사 앱 알림 기획서 쓰기'), readBlockedWords(file)), /막아 둔 낱말/);
    assert.throws(() => parseArgs(swap('summary', 'fix acme app'), readBlockedWords(file)), /막아 둔 낱말/);
    assert.throws(() => readBlockedWords(dir), /읽지 못해/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.throws(() => parseArgs(swap('summary', 'fix C:\\Users\\me\\app.mjs')), /파일/);
  assert.throws(() => parseArgs(swap('summary', 'edit RULES.md wording')), /파일/);
  assert.throws(() => parseArgs(swap('summary', 'x'.repeat(201))), /200/);
});

const BASE_CARD = { asks: '1', verbs: ['write'], target: 'exact', evidence: 'given', success: 'given', scope: 'single', behaviorChange: 'no', externalEffect: 'none', sensitive: ['none'] };

test('난도는 일의 성격이 기본이고, 큰 일이면 한 단계 오른다', () => {
  const base = BASE_CARD;
  const lv = (card, kind) => levelOf(card, kind).level;
  // 판단·추론이 핵심인 일은 상
  for (const kind of ['research', 'plan-design', 'feature-change', 'bug-fix', 'review-qa']) assert.equal(lv(base, kind), '상', kind);
  // 틀·스킬로 만드는 일은 중, 설치·설정은 하, 설명·작은 수정은 최하
  for (const kind of ['document', 'ui-mockup', 'ux-writing']) assert.equal(lv(base, kind), '중', kind);
  assert.equal(lv(base, 'ops-publish'), '하');
  assert.equal(lv(base, 'answer'), '최하');
  assert.equal(lv(base, 'small-edit'), '최하');
  // 큰 일(요청 4개 이상·범위 전체)이면 한 단계 위
  assert.equal(lv({ ...base, scope: 'project-wide' }, 'research'), '최상');
  assert.equal(lv({ ...base, asks: '4+' }, 'plan-design'), '최상');
  assert.equal(lv({ ...base, scope: 'cross-project' }, 'ops-publish'), '중');
  assert.equal(lv({ ...base, asks: '4+' }, 'small-edit'), '하');
  // 막연한 일(대상·완성 모습 둘 다 없음)은 불분명함이라 난도를 올리지 않는다
  assert.equal(lv({ ...base, target: 'none', success: 'none' }, 'plan-design'), '상');
  assert.equal(flowOf({ ...base, target: 'none', success: 'none' }, 'clear').flow, '계획 스킬로 계획 → 승인');
  // 질문·섞인 요청은 판단 동사가 있으면 상
  assert.equal(lv({ ...base, verbs: ['research', 'write'] }, 'mixed'), '상');
  assert.equal(lv({ ...base, verbs: ['write', 'design'] }, 'mixed'), '중');
  assert.equal(lv({ ...base, verbs: ['fix', 'write'], scope: 'project-wide' }, 'mixed'), '최상');
  assert.equal(lv({ ...base, verbs: ['review', 'explain'] }, 'answer'), '상');
  assert.equal(lv({ ...base, verbs: ['explain'] }, 'answer'), '최하');
});

test('불분명하거나 위험해도 난도는 그대로이고 진행 방식만 바뀐다', () => {
  const base = BASE_CARD;
  const risky = { ...base, target: 'partial', evidence: 'none', sensitive: ['auth'], externalEffect: 'deploy', behaviorChange: 'unknown' };
  assert.equal(levelOf(risky, 'bug-fix').level, '상');
  assert.equal(levelOf(risky, 'document').level, '중');
  assert.equal(flowOf(risky, 'target-unknown').flow, '짧은 계획 → 승인');
});

test('진행 방식은 넓고 분명한 정도로 정해진다', () => {
  const base = BASE_CARD;
  assert.equal(flowOf(base, 'clear').flow, '바로 실행');
  assert.equal(flowOf({ ...base, target: 'partial' }, 'clear').flow, '짧은 계획 → 승인');
  assert.equal(flowOf(base, 'evidence-missing').flow, '짧은 계획 → 승인');
  assert.equal(flowOf({ ...base, sensitive: ['company-internal'] }, 'clear').flow, '바로 실행');
  assert.equal(flowOf({ ...base, asks: '4+' }, 'clear').flow, '계획 스킬로 계획 → 승인');
  assert.match(flowOf({ ...base, externalEffect: 'deploy' }, 'clear').reason, /deploy/);
});

test('키가 없으면 부르지 않고 내 판정을 쓴다', async () => {
  let called = false;
  const result = await classify(parseArgs(ARGS), { key: null, fetch: () => { called = true; } });
  assert.equal(called, false);
  assert.deepEqual([result.source, result.reason, result.kind, result.level], ['local', 'KEY_MISSING', 'ux-writing', '중']);
});

test('jev가 확신하면 그 종류를 쓰고, 요약만 보낸다', async () => {
  let sent;
  const fetch = async (url, options) => { sent = JSON.parse(options.body); return reply('option_4', 0.95)(); };
  const result = await classify(parseArgs(ARGS), { key: 'k', fetch });
  assert.deepEqual([result.source, result.kind, result.level, result.lowConfidence], ['jev', 'document', '중', false]);
  assert.equal(sent.state, 'Rewrite three login error messages to sound friendlier');
  assert.deepEqual(Object.keys(sent.questions), ['kind']);
});

test('jev 확신이 낮으면 내 판정을 쓰고 애매함을 표시한다', async () => {
  const result = await classify(parseArgs(ARGS), { key: 'k', fetch: reply('option_4', 0.5) });
  assert.deepEqual([result.source, result.reason, result.kind, result.jevKind, result.lowConfidence], ['local', 'LOW_CONFIDENCE', 'ux-writing', 'document', true]);
});

test('판단은 높은 모델, 손일은 낮은 모델에게 나눠 맡긴다', async () => {
  const LEG = '손일: haiku·sonnet 작업자';
  const HERE = '이 대화 (대량 읽기·찾기는 haiku 작업자)';
  assert.equal(routeOf('최상', 'medium'), `설계·종합: 작업자 model=fable effort=high / ${LEG}`);
  assert.equal(routeOf('상', 'medium'), `설계·종합: 작업자 model=opus effort=high / ${LEG}`);
  assert.equal(routeOf('상', undefined), `설계·종합: 작업자 model=opus effort=high / ${LEG}`);
  // 이 대화가 이미 깊게 생각하면 같은 Opus 작업자로 넘기지 않는다. Fable은 더 높은 모델이라 그대로 넘긴다.
  assert.equal(routeOf('상', 'max'), `설계·종합: 이 대화(추론 max) / ${LEG}`);
  assert.equal(routeOf('상', 'high'), `설계·종합: 이 대화(추론 high) / ${LEG}`);
  assert.equal(routeOf('상', ' MAX '), `설계·종합: 이 대화(추론 max) / ${LEG}`);
  assert.equal(routeOf('상', 'nonsense'), `설계·종합: 작업자 model=opus effort=high / ${LEG}`);
  assert.equal(routeOf('최상', 'max'), `설계·종합: 작업자 model=fable effort=high / ${LEG}`);
  for (const level of ['중', '하', '최하']) assert.equal(routeOf(level, 'max'), HERE);
  const down = await classify(parseArgs(ARGS), { key: null, effort: 'medium' });
  assert.equal(down.route, HERE);
  // jev가 조사로 판정하고 범위가 넓으면 Fable 설계 + 낮은 모델 손일 + 계획 스킬
  const wide = await classify(parseArgs(swap('scope', 'project-wide')), { key: 'k', fetch: reply('option_2', 0.95), effort: 'max' });
  assert.deepEqual([wide.kind, wide.level, wide.route, wide.flow], ['research', '최상', `설계·종합: 작업자 model=fable effort=high / ${LEG}`, '계획 스킬로 계획 → 승인']);
});

test('서버 오류·이상한 답이면 내 판정을 쓴다', async () => {
  const down = await classify(parseArgs(ARGS), { key: 'k', fetch: async () => ({ ok: false, status: 500 }) });
  assert.equal(down.reason, 'HTTP_500');
  const odd = await classify(parseArgs(ARGS), { key: 'k', fetch: reply('option_99', 0.9) });
  assert.deepEqual([odd.reason, odd.kind], ['INVALID_RESPONSE', 'ux-writing']);
});

test('키는 환경 변수 → 키 파일 순서로 읽고, 결과에 키 값을 내보내지 않는다', async () => {
  const FAKE = 'fake-key-for-test-0000';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jev-key-'));
  const file = path.join(dir, 'typesafe-key');
  try {
    fs.writeFileSync(file, `\uFEFF${FAKE}\r\n`); // 메모장이 붙이는 BOM·윈도우 줄바꿈도 견딘다
    assert.equal(readKey({}, file), FAKE);
    assert.equal(readKey({ TYPESAFE_API_KEY: ' env-key ' }, file), 'env-key');
    assert.equal(readKey({}, path.join(dir, 'none')) === FAKE, false);
    let sent;
    const result = await classify(parseArgs(ARGS), { key: readKey({}, file), fetch: async (url, init) => { sent = init.headers.Authorization; throw new Error(`boom ${FAKE}`); } });
    assert.equal(sent, `Bearer ${FAKE}`);
    assert.equal(result.reason, 'NETWORK_ERROR');
    assert.ok(!JSON.stringify(result).includes(FAKE));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
