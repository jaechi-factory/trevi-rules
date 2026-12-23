#!/usr/bin/env node
// 요청의 '일반화한 한 줄 요약'과 관찰 카드(객관식 값)로 작업을 분류한다.
// 종류(kind)는 jev(TypeSafe)가 고르고, 난도(level: 최상·상·중·하·최하)는 종류와 카드로, 진행 방식(flow)은 카드로 정한다.
// 키가 없거나 호출이 실패하거나 jev 확신이 낮으면 모델이 매긴 종류를 쓴다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const JEV_ENDPOINT = 'https://api.typesafe.ai/v1/systemone';
export const JEV_MODEL = 'jev-1.13.0'; // shortcut: 버전 고정, TypeSafe가 이 버전을 내리면 여기만 바꾼다
const CONFIDENT = 0.7; // 이 밑이면 jev 답 대신 모델 판정을 쓰고 '애매함'으로 표시한다

// 카드 칸과 허용 값. 요약을 빼면 이 목록 밖의 글자는 밖으로 나가지 않는다.
export const CARD = {
  asks: ['1', '2-3', '4+'],
  verbs: ['fix', 'build', 'change', 'review', 'research', 'write', 'publish', 'plan', 'explain', 'design', 'operate', 'other'],
  artifact: ['code', 'config', 'doc', 'report', 'html', 'slides', 'sheet', 'ui', 'copy', 'data', 'image', 'external-account', 'none', 'unknown'],
  target: ['exact', 'partial', 'none'],
  evidence: ['given', 'partial', 'none', 'n-a'],
  success: ['given', 'implied', 'none'],
  scope: ['single', 'few', 'project-wide', 'cross-project', 'unknown'],
  behaviorChange: ['yes', 'no', 'unknown'],
  externalEffect: ['none', 'publish', 'deploy', 'payment', 'account', 'message', 'delete'],
  sensitive: ['none', 'company-internal', 'personal-data', 'auth', 'permission', 'payment', 'data-loss'],
};
const LIST_FIELDS = new Set(['verbs', 'sensitive']);

// 판정 항목. kind 설명은 jev가 고를 때 읽는 공개 문장이다.
export const CLASSES = {
  kind: {
    answer: 'Explain or answer a question; no artifact is produced.',
    research: 'Gather and compare outside facts, markets, competitors or references.',
    'plan-design': 'Define or write a product, service or feature plan (PRD), requirements, policy or structure.',
    document: 'Write or edit a report, memo, deck or spreadsheet whose content is already decided.',
    'ui-mockup': 'Create or change screen mockups, UI or visual design.',
    'ux-writing': 'Write or review short product UI copy and microcopy.',
    'review-qa': 'Review or check existing work (design, document or code) and report problems.',
    'feature-change': 'Build or change working app behavior or code.',
    'bug-fix': 'Find the cause of an error and fix it.',
    'small-edit': 'Make a small, exact change to an existing file or setting.',
    'ops-publish': 'Install, configure, deploy, publish or operate tools or accounts.',
    mixed: 'Several different kinds of work in one request.',
  },
  uncertainty: { clear: '', 'target-unknown': '', 'success-unknown': '', 'evidence-missing': '', 'scope-unknown': '', 'mixed-intents': '' },
};
const KIND_IDS = Object.keys(CLASSES.kind);

// 밖으로 나가면 안 되는 낱말(회사·사람 이름 등)은 각자 저장소 밖 파일에 한 줄에 하나씩 적는다. 파일이 없으면 막는 낱말이 없다.
export function readBlockedWords(file = path.join(os.homedir(), '.trevi', 'blocked-words.txt')) {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(word => word.trim()).filter(Boolean);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new InputError(`막는 낱말 파일을 읽지 못해 멈췄어요: ${error.message}`);
  }
}
const PATH_LIKE = /[A-Za-z]:[\\/]|\\|\.(?:md|mjs|js|html|png|jpg|pdf|xlsx|docx|pptx)\b/i;

export class InputError extends Error {}

function checkSummary(text, blockedWords) {
  if (text.length > 200) throw new InputError('summary 는 200자 안으로 써 주세요.');
  const lower = text.toLowerCase();
  const hit = blockedWords.find(word => lower.includes(word.toLowerCase()));
  if (hit) throw new InputError(`summary 에 막아 둔 낱말(${hit})을 넣지 마세요. 일반적인 말로 바꿔 주세요.`);
  if (PATH_LIKE.test(text)) throw new InputError('summary 에 파일 이름·경로를 넣지 마세요.');
  return text;
}

export function parseArgs(argv, blockedWords = readBlockedWords()) {
  const card = {};
  const local = {};
  let summary = null;
  for (const arg of argv) {
    const match = /^([A-Za-z]+)=([\s\S]+)$/.exec(arg);
    if (!match) throw new InputError(`"${arg}" 형식이 틀렸어요. 칸=값 으로 써 주세요.`);
    const [, key, raw] = match;
    if (key in card || key in local || (key === 'summary' && summary !== null)) throw new InputError(`${key} 칸이 두 번 들어왔어요.`);
    if (key === 'summary') {
      summary = checkSummary(raw.trim(), blockedWords);
    } else if (Object.hasOwn(CARD, key)) {
      // 여러 값은 '/'로 잇는다. 쉼표는 PowerShell에서 배열로 읽혀 코덱스 허용 규칙에 맞지 않는다.
      const values = LIST_FIELDS.has(key) ? raw.split('/') : [raw];
      for (const value of values) {
        if (!CARD[key].includes(value)) throw new InputError(`${key}=${value} 는 허용 값이 아니에요. 허용: ${CARD[key].join(', ')}${raw.includes(',') ? ' (여러 개는 쉼표 대신 / 로 이어 주세요)' : ''}`);
      }
      card[key] = LIST_FIELDS.has(key) ? [...new Set(values)] : raw;
    } else if (Object.hasOwn(CLASSES, key)) {
      if (!Object.hasOwn(CLASSES[key], raw)) throw new InputError(`${key}=${raw} 는 허용 값이 아니에요. 허용: ${Object.keys(CLASSES[key]).join(', ')}`);
      local[key] = raw;
    } else {
      throw new InputError(`모르는 칸이에요: ${key}`);
    }
  }
  const missing = ['summary', ...Object.keys(CARD), 'kind', 'uncertainty'].filter(key => key === 'summary' ? summary === null : !(key in card) && !(key in local));
  if (missing.length) throw new InputError(`빠진 칸: ${missing.join(', ')}`);
  return { summary, card, local };
}

// 같은 입력이면 클로드·코덱스 모두 같은 답이 나온다.
// 큰 일: 계획 스킬로 계획하고, 난도를 한 단계 올린다.
function bigReasons(card) {
  const big = [];
  if (card.asks === '4+') big.push('요청 4개 이상');
  if (['project-wide', 'cross-project'].includes(card.scope)) big.push('범위가 프로젝트 전체 이상');
  return big;
}
// 막연한 일: 계획 스킬로 계획한다. 불분명함이라 난도는 올리지 않는다.
const isVague = card => card.target === 'none' && card.success === 'none';
// 확인이 필요한 일(불분명하거나 위험함): 짧은 계획으로 먼저 확인받는다.
function confirmReasons(card, uncertainty) {
  const reasons = [];
  if (card.asks === '2-3') reasons.push('요청 2~3개');
  if (card.target === 'partial') reasons.push('대상이 불분명');
  if (card.success === 'none') reasons.push('완성 모습 없음');
  if (card.evidence === 'none') reasons.push('자료 없음');
  if (uncertainty !== 'clear') reasons.push(`불확실성 ${uncertainty}`);
  if (card.behaviorChange === 'unknown') reasons.push('동작 변화 불명');
  if (card.externalEffect !== 'none') reasons.push(`밖에 영향 ${card.externalEffect}`);
  const risky = card.sensitive.filter(value => !['none', 'company-internal'].includes(value));
  if (risky.length) reasons.push(`민감 정보 ${risky.join('/')}`);
  return reasons;
}

// 진행 방식: 얼마나 크고, 먼저 확인할 것이 있는가로 정한다.
export function flowOf(card, uncertainty) {
  const plan = [...bigReasons(card), ...(isVague(card) ? ['대상과 완성 모습이 둘 다 없음'] : [])];
  if (plan.length) return { flow: '계획 스킬로 계획 → 승인', reason: plan.join(', ') };
  const confirm = confirmReasons(card, uncertainty);
  if (confirm.length) return { flow: '짧은 계획 → 승인', reason: confirm.join(', ') };
  return { flow: '바로 실행', reason: '대상·완성 모습·자료가 분명한 요청 하나' };
}

// 난도: 일의 성격이 기본값이고, 큰 일이면 한 단계 오른다.
// 불분명함은 질문으로, 위험은 승인·독립 검수로 다루므로 난도에 넣지 않는다.
const LEVELS = ['최하', '하', '중', '상', '최상'];
const BASE = { research: 3, 'review-qa': 3, 'plan-design': 3, 'feature-change': 3, 'bug-fix': 3, // 판단·추론이 핵심
  document: 2, 'ui-mockup': 2, 'ux-writing': 2, // 정해진 틀·스킬로 만드는 일
  'ops-publish': 1, answer: 0, 'small-edit': 0 };
// 질문·섞인 요청은 이 동사(조사·검토·기획·고치기·만들기)가 있으면 판단 위주로 보고 상에서 시작한다.
const THINKING_VERBS = ['research', 'review', 'plan', 'fix', 'build'];
const BY_VERBS = { answer: 0, mixed: 2 };
function baseOf(card, kind) {
  if (kind in BY_VERBS) return card.verbs.some(verb => THINKING_VERBS.includes(verb)) ? 3 : BY_VERBS[kind];
  return BASE[kind] ?? 2;
}
export function levelOf(card, kind) {
  const base = baseOf(card, kind);
  const big = bigReasons(card);
  const reasons = [`${kind}: 기본 ${LEVELS[base]}`];
  if (big.length) reasons.push(`큰 일(${big.join('·')})이라 한 단계 위`);
  return { level: LEVELS[base + (big.length ? 1 : 0)], reason: reasons.join(', ') };
}

// 키 찾는 순서: 환경 변수 → 저장소 밖 키 파일(~/.trevi/typesafe-key, 키 한 줄) → 윈도우 사용자 환경 변수(레지스트리).
// 키 값은 요청 머리글에만 쓰고 출력하지 않는다.
export function readKey(env = process.env, keyFile = path.join(os.homedir(), '.trevi', 'typesafe-key')) {
  if (env.TYPESAFE_API_KEY?.trim()) return env.TYPESAFE_API_KEY.trim();
  try {
    const fromFile = fs.readFileSync(keyFile, 'utf8').trim();
    if (fromFile) return fromFile;
  } catch {}
  if (process.platform !== 'win32') return null;
  // setx로 넣은 키를 Orca를 다시 켜지 않아도 읽도록 사용자 환경 변수를 직접 본다.
  try {
    const out = execFileSync('reg', ['query', 'HKCU\\Environment', '/v', 'TYPESAFE_API_KEY'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return /REG_(?:EXPAND_)?SZ\s+(\S.*?)\s*$/m.exec(out)?.[1] ?? null;
  } catch {
    return null;
  }
}

// 맡는 곳: 판단(설계·종합)은 높은 모델, 손일(찾기·읽기·모으기·반복 작업)은 낮은 모델(haiku·sonnet)이 한다.
// 이 대화는 지휘만 하고 모델을 바꾸지 않는다. 이미 깊게 생각하는 대화면 같은 Opus 작업자로 넘기지 않는다(맥락만 잃음).
const DEEP = ['high', 'xhigh', 'max'];
const LEGWORK = '손일: haiku·sonnet 작업자';
// 이 대화는 기본 모델(Opus)로 본다. 모델은 환경 변수로 알 수 없어서, 다른 모델로 시작한 대화는 규칙 글이 다룬다.
export function routeOf(level, effort) {
  const depth = String(effort ?? '').trim().toLowerCase();
  if (level === '최상') return `설계·종합: 작업자 model=fable effort=high / ${LEGWORK}`;
  if (level === '상') return DEEP.includes(depth) ? `설계·종합: 이 대화(추론 ${depth}) / ${LEGWORK}` : `설계·종합: 작업자 model=opus effort=high / ${LEGWORK}`;
  return '이 대화 (대량 읽기·찾기는 haiku 작업자)';
}

export async function classify(input, deps = {}) {
  const result = await classifyKind(input, deps);
  const { level, reason } = levelOf(input.card, result.kind);
  const { flow, reason: flowReason } = flowOf(input.card, input.local.uncertainty);
  // CLAUDE_EFFORT: 클로드가 세션마다 넣어 주는 추론 강도. 시작할 때 값이라 대화 중 /effort 변경은 반영되지 않을 수 있다. 없으면 기본(중간)으로 본다.
  const effort = 'effort' in deps ? deps.effort : process.env.CLAUDE_EFFORT;
  return { ...result, flow, flowReason, level, levelReason: reason, route: routeOf(level, effort) };
}

async function classifyKind({ summary, local }, deps = {}) {
  const base = { uncertainty: local.uncertainty };
  const fallback = (reason, extra = {}) => ({ source: 'local', reason, kind: local.kind, ...base, lowConfidence: false, ...extra });
  const key = 'key' in deps ? deps.key : readKey();
  if (!key) return fallback('KEY_MISSING');
  const question = {
    type: 'choice',
    instructions: 'Choose the kind of work this request describes.',
    criteria: Object.fromEntries(KIND_IDS.map((id, i) => [`option_${i + 1}`, `${id}: ${CLASSES.kind[id]}`])),
  };
  try {
    const response = await (deps.fetch ?? globalThis.fetch)(JEV_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ state: summary, model: JEV_MODEL, questions: { kind: question } }),
      redirect: 'error',
      signal: AbortSignal.timeout(deps.timeoutMs ?? 6000),
    });
    if (!response.ok) return fallback(`HTTP_${response.status}`);
    const answer = (await response.json())?.answers?.kind;
    const picked = KIND_IDS[Number(/^option_(\d+)$/.exec(answer?.choice ?? '')?.[1]) - 1];
    const confidence = answer?.confidence;
    if (!picked || !(confidence >= 0 && confidence <= 1)) return fallback('INVALID_RESPONSE');
    if (confidence < CONFIDENT) return fallback('LOW_CONFIDENCE', { jevKind: picked, confidence, lowConfidence: true });
    return { source: 'jev', reason: 'OK', kind: picked, confidence, ...base, lowConfidence: false };
  } catch (error) {
    return fallback(error?.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR');
  }
}

function help() {
  const lines = ["사용법: node jev.mjs 'summary=...' 칸=값 ... (목록 칸은 / 로 여러 개)", '', 'summary: 이름·회사명·제품명·파일명 없이 일반적인 말로 쓴 한 줄 요약 (작은따옴표로 통째로 감싼다)'];
  for (const [key, values] of Object.entries(CARD)) lines.push(`${key}${LIST_FIELDS.has(key) ? ' (여러 개)' : ''}: ${values.join(', ')}`);
  lines.push(`kind (내 판정): ${KIND_IDS.join(', ')}`);
  lines.push(`uncertainty (내 판정): ${Object.keys(CLASSES.uncertainty).join(', ')}`);
  lines.push('난도(level)·진행 방식(flow)은 카드와 종류로 정해지므로 넣지 않아요.');
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes('--help')) {
    console.log(help());
    process.exit(argv.length ? 0 : 2);
  }
  try {
    console.log(JSON.stringify(await classify(parseArgs(argv)), null, 2));
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    console.error(error.message);
    process.exit(2);
  }
}
