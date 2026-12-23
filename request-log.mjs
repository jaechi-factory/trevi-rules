#!/usr/bin/env node
// 대화 기록(jsonl)에서 사용자님이 직접 쓴 말만 시각과 함께 원문 그대로 뽑아요.
// 쓰는 법: node request-log.mjs <세션 id 또는 jsonl 경로>... [--until <시각>]
// 읽기만 하고, 네트워크를 쓰지 않아요. Node 기본 기능만 써요.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

const KIND = {
  typed: '직접 쓴 말',
  queued: '직접 쓴 말 (작업 중에 보냄)',
  command: '명령',
  askAnswer: '질문 버튼 답',
  itemAnswer: '할 일 버튼 답',
  itemNote: '할 일에 남긴 말',
  rejectNote: '도구를 멈추며 남긴 말',
  canvas: '화면에 남긴 피드백',
  pasted: '붙여 넣은 글 (사용자님이 쓴 말 아님)',
  unsure: '확인 필요',
};
const SHORT = 15; // 이 글자 수 이하 답에는 바로 앞 AI 글을 붙여요

// Orca·Claude Code가 사용자 자리에 붙이는 안내 글의 시작
const NOTE_START = /^\s*\[(Orca\b|Your (SOUL|MEMORY)\.md|Your memory|Agent mail|Reply:|Payload:|To give this worker|Harness note|Request interrupted)/;
// 대괄호 뒤에 감싸지 않은 본문(SOUL·규칙 글)이 이어지는 안내
const NOTE_WITH_BODY = /^\s*\[(Your SOUL\.md was updated|Orca: you are in your first run|Orca rules update)/;
// 대괄호 없이 Orca가 보내는 고정 문장(문단째 버려요)
const ORCA_SENTENCE = /^(Orca restarted\. Resume the original unfinished user task|Orca: you were just created|Google setup started by your owner)/;
const MAIL_START = /^──── From: /;
const MAIL_END = /^─{8,}\s*$/;
const DROP_TAGS = /<(system-reminder|task-notification|local-command-[\w-]+|command-message|bash-[\w-]+|ide_[\w-]+|user-prompt-submit-hook)>[\s\S]*?<\/\1>/g;
const WORKER_BRIEF = /^\s*You are working inside Orca, a multi-agent IDE\. You are a dispatched worker/;
// 메시지 전체가 Orca 자동 작업 글인 것(둘러보기·멈춘 할 일 점검·이전 대화 이어받기·대화 이름 짓기)
const ORCA_PROMPT = /^\s*(Look around: find what is waiting on your owner|Idle or stale items and their owning chats|Continue work from the prior Orca session|Name this chat from the user's first request)/;

/** 사용자 자리 글 하나를 사용자님 말과 나머지로 나눠요. */
export function splitUserText(text) {
  const found = []; // {kind, text, ctx?, key?}
  if (WORKER_BRIEF.test(text) || ORCA_PROMPT.test(text)) return found; // 작업자 지시문·Orca 자동 글
  text = text.replace(/<pasted_content\b[^>]*>([\s\S]*?)<\/pasted_content>/g, (_, body) => {
    found.push({ kind: KIND.pasted, text: body.trim() });
    return '';
  });
  const name = text.match(/<command-name>([\s\S]*?)<\/command-name>/);
  if (name) {
    const args = (text.match(/<command-args>([\s\S]*?)<\/command-args>/) || [])[1] || '';
    found.push({ kind: KIND.command, text: `${name[1].trim()} ${args.trim()}`.trim() });
    text = text.replace(/<command-(name|args)>[\s\S]*?<\/command-\1>/g, '');
  }
  text = text.replace(DROP_TAGS, '');

  const lines = text.split('\n');
  const owner = [];
  let k = 0;
  while (k < lines.length) {
    const line = lines[k];
    if (MAIL_START.test(line)) {
      let j = k + 1;
      while (j < lines.length && !MAIL_END.test(lines[j])) j++;
      if (/^──── From: ORCA:ITEMS\b/.test(line)) found.push(...itemAnswers(lines.slice(k, j)));
      if (j >= lines.length) {
        const last = lines.slice(k).join('\n').trim().split(/\n\s*\n/).pop();
        found.push({ kind: KIND.unsure, text: `(메일 끝 표시가 없어 메일 마지막 문단을 남김)\n${last}` });
      }
      k = j + 1;
      continue;
    }
    if (NOTE_START.test(line)) {
      const note = closeNote(lines, k);
      if (note.tail.trim()) owner.push(note.tail);
      if (!note.closed) found.push({ kind: KIND.unsure, text: `(닫는 괄호가 없는 안내 글 문단)\n${lines.slice(k, note.next).join('\n')}` });
      k = note.next;
      if (NOTE_WITH_BODY.test(line)) {
        const start = k;
        while (k < lines.length && !NOTE_START.test(lines[k]) && !MAIL_START.test(lines[k]) && !ORCA_SENTENCE.test(lines[k])) k++;
        if (k === lines.length) {
          // 본문이 글 끝까지 가면 사용자님 말이 본문 끝에 붙었는지 알 수 없어요
          const last = lines.slice(start).join('\n').trim().split(/\n\s*\n/).pop();
          if (last) found.push({ kind: KIND.unsure, text: last });
        }
      }
      continue;
    }
    if (ORCA_SENTENCE.test(line)) {
      while (k < lines.length && lines[k].trim()) k++;
      continue;
    }
    owner.push(line);
    k++;
  }
  const said = owner.join('\n').trim();
  if (said && !ORCA_PROMPT.test(said)) found.unshift({ kind: KIND.typed, text: said });
  return found;
}

// [로 시작한 안내 글이 끝나는 곳을 찾아요. <<< >>> 자료 칸 안의 괄호는 세지 않아요.
function closeNote(lines, k) {
  let depth = 0;
  let data = false;
  for (let i = k; i < lines.length; i++) {
    const t = lines[i].trim();
    if (i > k && t === '<<<') { data = true; continue; }
    if (data) { if (t === '>>>') data = false; continue; }
    const s = lines[i];
    for (let c = i === k ? s.indexOf('[') : 0; c < s.length; c++) {
      if (s[c] === '[') depth++;
      else if (s[c] === ']' && --depth === 0) {
        // 안내 바로 뒤의 <<< >>> 자료 칸(앞에 'Added:' 같은 이름표 줄이 올 수 있음)도 안내에 속해요
        let next = i + 1;
        for (;;) {
          let p = next;
          while (p < lines.length && !lines[p].trim()) p++;
          if (p < lines.length && /^\S[^<>]{0,30}:\s*$/.test(lines[p]) && lines[p + 1]?.trim() === '<<<') p++;
          if (p >= lines.length || lines[p].trim() !== '<<<') break;
          while (p < lines.length && lines[p].trim() !== '>>>') p++;
          next = p + 1;
        }
        return { closed: true, next, tail: s.slice(c + 1) };
      }
    }
  }
  // 닫는 괄호가 없으면 첫 빈 줄까지만 안내로 봐요
  let i = k + 1;
  while (i < lines.length && lines[i].trim()) i++;
  return { closed: false, next: i, tail: '' };
}

// Orca 할 일 메일에서 사용자님이 누른 답·남긴 말을 꺼내요.
function itemAnswers(mail) {
  const out = [];
  for (let i = 0; i < mail.length; i++) {
    const head = mail[i].match(/^- item (\d+) .*: (.*)\((event \w+)\):\s*$/);
    if (!head || mail[i + 1]?.trim() !== '<<<') continue;
    let j = i + 2;
    const body = [];
    while (j < mail.length && mail[j].trim() !== '>>>') body.push(mail[j++]);
    const key = `item ${head[1]} ${head[3]}`;
    if (!/answered your question/.test(head[2])) {
      out.push({ kind: KIND.itemNote, text: body.join('\n').trim(), key });
    } else {
      for (const l of body) {
        if (!l.trim()) continue;
        const a = l.indexOf(' → ');
        out.push(a < 0
          ? { kind: KIND.itemAnswer, text: l.trim(), key }
          : { kind: KIND.itemAnswer, text: l.slice(a + 3).trim(), ctx: l.slice(0, a).trim(), key });
      }
    }
    i = j;
  }
  return out;
}

// 도구 결과 중 사용자님 말이 담긴 것만 꺼내요.
function fromToolResult(part, rec) {
  const r = rec.toolUseResult;
  if (r && typeof r === 'object' && Array.isArray(r.questions) && r.answers && typeof r.answers === 'object') {
    const notes = r.annotations || {};
    return Object.entries(r.answers).map(([q, a]) => ({
      kind: KIND.askAnswer,
      text: [String(a), notes[q]?.notes].filter(Boolean).join('\n메모: '),
      ctx: q,
    }));
  }
  const body = typeof part.content === 'string' ? part.content
    : Array.isArray(part.content) ? part.content.map((x) => x.text || '').join('\n') : '';
  if (body.startsWith("The user doesn't want to proceed")) {
    const m = body.match(/the user said:\s*\n([\s\S]+)$/i);
    return m ? [{ kind: KIND.rejectNote, text: m[1].trim() }] : [];
  }
  // plan-canvas await 결과(JSON 전체가 피드백일 때만)
  if (body.trimStart().startsWith('{') && body.includes('"feedback"')) {
    try {
      const j = JSON.parse(body);
      if (j.status === 'feedback' && Array.isArray(j.items)) {
        return j.items.map((it) => ({
          kind: KIND.canvas,
          text: it.kind === 'verdict' ? `[판정] ${it.verdict}` : String(it.text ?? ''),
          ctx: it.anchor?.snippet,
        }));
      }
    } catch { /* 피드백 JSON이 아니면 버려요 */ }
  }
  return [];
}

function lastAiText(rec) {
  const c = rec.message?.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c.filter((x) => x.type === 'text').map((x) => x.text).join('\n');
}

/** jsonl 파일 하나를 읽어 사용자님 말 목록을 돌려줘요. seen은 여러 파일 사이 중복 제거용이에요. */
export async function readSession(file, { until, seen = new Set() } = {}) {
  const entries = [];
  const sessionId = path.basename(file, '.jsonl');
  let prevAi = '';
  const rl = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.includes('"type":"user"') && !line.includes('"type":"assistant"') && !line.includes('"queued_command"')) continue;
    let rec;
    try { rec = JSON.parse(line); } catch { continue; }
    if (rec.type === 'assistant') {
      const t = lastAiText(rec).trim();
      if (t) prevAi = t;
      continue;
    }
    if (rec.uuid) {
      if (seen.has(rec.uuid)) continue;
      seen.add(rec.uuid);
    }
    const ts = Date.parse(rec.timestamp);
    if (until !== undefined && !(ts < until)) continue;
    if (rec.isSidechain || rec.isMeta || rec.isCompactSummary || rec.isVisibleInTranscriptOnly) continue;

    let found = [];
    let queued = false;
    if (rec.type === 'attachment') {
      if (rec.attachment?.type !== 'queued_command') continue;
      const p = rec.attachment.prompt;
      const text = typeof p === 'string' ? p : (p || []).filter((x) => x.type === 'text').map((x) => x.text).join('\n');
      found = splitUserText(text);
      queued = true;
    } else if (rec.type === 'user') {
      const c = rec.message?.content;
      if (Array.isArray(c) && c.some((x) => x.type === 'tool_result')) {
        for (const part of c) if (part.type === 'tool_result') found.push(...fromToolResult(part, rec));
      } else {
        const parts = typeof c === 'string' ? [{ type: 'text', text: c }] : (c || []);
        const text = parts.map((x) => (x.type === 'text' ? x.text : `[${x.type === 'image' ? '이미지 첨부' : x.type}]`)).join('\n');
        found = splitUserText(text);
        // 이미지만 있고 글이 없을 때도 남겨요
        if (!found.length && parts.some((x) => x.type === 'image')) found = [{ kind: KIND.typed, text: '[이미지 첨부]' }];
      }
    } else continue;

    // Orca·Claude Code 앱 밖(claude -p 등)에서 들어온 글은 누가 썼는지 몰라요
    const unknownSource = rec.entrypoint && !['orca', 'cli'].includes(rec.entrypoint);
    for (const f of found) {
      if (f.key) {
        const key = `${sessionId} ${f.key} ${f.text}`;
        if (seen.has(key)) continue;
        seen.add(key);
      }
      let kind = f.kind;
      if (queued && kind === KIND.typed) kind = KIND.queued;
      if (unknownSource && kind !== KIND.pasted) kind = `${KIND.unsure} (${rec.entrypoint}에서 들어온 글)`;
      const e = { time: ts, session: sessionId, kind, text: f.text };
      if (f.ctx) e.ctx = f.ctx;
      else if ((kind === KIND.typed || kind === KIND.queued) && f.text.length <= SHORT && prevAi) e.ctx = prevAi;
      entries.push(e);
    }
  }
  return entries;
}

function appDataDir() {
  if (process.env.APPDATA) return process.env.APPDATA;
  return process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support')
    : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
}

/** 대화 기록이 있는 폴더들(실제 경로 기준 중복 제거). */
export function projectRoots() {
  const roots = [path.join(os.homedir(), '.claude', 'projects')];
  const profiles = path.join(appDataDir(), 'orca', 'claude-profiles');
  if (fs.existsSync(profiles)) {
    for (const p of fs.readdirSync(profiles)) roots.push(path.join(profiles, p, 'home', 'projects'));
  }
  const real = new Map();
  for (const r of roots) {
    try { const rp = fs.realpathSync(r); if (!real.has(rp)) real.set(rp, r); } catch { /* 없는 폴더 */ }
  }
  return [...real.keys()];
}

/** 경로나 세션 id(앞부분도 됨)를 실제 파일 경로 목록으로 바꿔요. */
export function resolveTargets(targets, roots = projectRoots()) {
  const files = new Set();
  for (const t of targets) {
    if (t.endsWith('.jsonl') || fs.existsSync(t)) {
      if (!fs.existsSync(t)) throw new Error(`파일이 없어요: ${t}`);
      files.add(fs.realpathSync(t));
      continue;
    }
    const hits = new Set();
    for (const r of roots) {
      for (const d of fs.readdirSync(r)) {
        const dir = path.join(r, d);
        if (!fs.statSync(dir).isDirectory()) continue;
        for (const f of fs.readdirSync(dir)) {
          if (f.endsWith('.jsonl') && f.startsWith(t)) hits.add(fs.realpathSync(path.join(dir, f)));
        }
      }
    }
    const ids = new Set([...hits].map((h) => path.basename(h)));
    if (!hits.size) throw new Error(`대화를 찾지 못했어요: ${t} (찾은 곳: ${roots.join(', ')})`);
    if (ids.size > 1) throw new Error(`'${t}'로 시작하는 대화가 여러 개예요: ${[...ids].join(', ')}`);
    hits.forEach((h) => files.add(h));
  }
  return [...files];
}

export async function extract(targets, opts = {}) {
  const seen = new Set();
  const all = [];
  for (const f of resolveTargets(targets, opts.roots)) all.push(...await readSession(f, { until: opts.until, seen }));
  return all.sort((a, b) => a.time - b.time);
}

function localTime(ms) {
  const d = new Date(ms);
  const off = -d.getTimezoneOffset();
  const pad = (n) => String(Math.abs(n)).padStart(2, '0');
  const local = new Date(ms + off * 60000).toISOString().slice(0, 19).replace('T', ' ');
  return `${local} ${off >= 0 ? '+' : '-'}${pad(Math.trunc(off / 60))}:${pad(off % 60)}`;
}

export function format(entries, { until } = {}) {
  const shorten = (s, n) => {
    const one = s.replace(/\s+/g, ' ').trim();
    return one.length > n ? `…${one.slice(-n)}` : one;
  };
  const out = [`# 사용자님 말 원문 ${entries.length}개${until !== undefined ? ` (${localTime(until)} 전까지)` : ''}`, ''];
  entries.forEach((e, i) => {
    out.push(`## [${i + 1}] ${localTime(e.time)} · 대화 ${e.session.slice(0, 8)} · ${e.kind}`);
    if (e.ctx) out.push(`> (AI 글, 사용자님 말 아님) ${shorten(e.ctx, 200)}`);
    out.push(e.text, '');
  });
  return out.join('\n');
}

async function main(argv) {
  const targets = [];
  let until;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--until') {
      until = Date.parse(argv[++i]);
      if (Number.isNaN(until)) throw new Error(`--until 시각을 읽지 못했어요: ${argv[i]} (예: 2026-12-18T15:00+09:00)`);
    } else if (argv[i] === '-h' || argv[i] === '--help') {
      targets.length = 0;
      break;
    } else targets.push(argv[i]);
  }
  if (!targets.length) {
    console.log('쓰는 법: node request-log.mjs <세션 id 또는 jsonl 경로>... [--until <시각>]\n'
      + '  --until 2026-12-18T15:00+09:00  그 시각 전의 말만 (시간대가 없으면 이 컴퓨터 시각으로 봐요)');
    return;
  }
  const entries = await extract(targets, { until });
  process.stdout.write(format(entries, { until }));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
