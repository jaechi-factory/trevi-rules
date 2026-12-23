// node ko-guard.test.js — ko-guard.js 자체 점검 (가짜 예시 + 실제 대화 기록 되돌려 보기)
const assert = require('assert');
const fs = require('fs');
const g = require('./ko-guard.js');
const EN = 'Now I will take a screenshot of the page to check nothing is left empty or broken.';
const KO = '이제 화면을 캡처해서 빈 곳이나 깨진 곳이 없는지 확인할게요.';
const u = (t) => ({ type: 'user', message: { content: t } });
const a = (t) => ({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } });
const tu = (id) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id }] } });
const tr = (id) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id }] } });
const run = (ev, lines, extra = {}) => g.handle({ hook_event_name: ev, ...extra }, () => lines);

assert(g.isEnglish(EN) && !g.isEnglish(KO) && !g.isEnglish('`npm run build` 실행했어요'));
assert.match(run('UserPromptSubmit', []).hookSpecificOutput.additionalContext, /한국어/);
// 영어 안내 직후 도구 → 교정, 결과가 먼저 기록돼 있어도 교정
assert(run('PostToolUse', [u('해줘'), a(EN), tu('t1')], { tool_use_id: 't1' }));
assert(run('PostToolUse', [u('해줘'), a(EN), tu('t1'), tr('t1')], { tool_use_id: 't1' }));
// 같은 영어 문장으로 다음 도구에서 또 교정하지 않음
assert.equal(run('PostToolUse', [u('해줘'), a(EN), tu('t1'), tr('t1'), tu('t2')], { tool_use_id: 't2' }), null);
// 한국어 안내 → 아무것도 안 넣음
assert.equal(run('PostToolUse', [u('해줘'), a(KO), tu('t1')], { tool_use_id: 't1' }), null);
// Stop: 영어 턴 → 막음, 재작성 중(stop_hook_active) → 통과, 한국어 → 통과
assert.equal(run('Stop', [u('해줘'), a(EN)]).decision, 'block');
assert.equal(run('Stop', [u('해줘'), a(EN)], { stop_hook_active: true }), null);
assert.equal(run('Stop', [u('해줘'), a(KO)]), null);
// 중간에 영어 안내가 있었어도 최종 답이 한국어면 통과
assert.equal(run('Stop', [u('해줘'), a(EN), tu('t1'), tr('t1'), a(KO)]), null);

// 실제 기록 되돌려 보기: 영어 안내마다 정확히 한 번 교정되는지
const f = process.argv[2];
if (f && fs.existsSync(f)) {
	const L = fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
	let fixes = 0, enNarr = 0;
	L.forEach((d, i) => {
		if (d.type !== 'assistant') return;
		for (const b of d.message.content || []) {
			if (b.type === 'text' && g.isEnglish(b.text) && L.slice(i + 1, i + 6).some((x) => x.type === 'assistant' && x.message.content.some((c) => c.type === 'tool_use'))) enNarr++;
			if (b.type === 'tool_use' && run('PostToolUse', L.slice(0, i + 1), { tool_use_id: b.id })) fixes++;
		}
	});
	console.log(`실제 기록: 도구 직전 영어 안내 ${enNarr}개 / 교정 알림 ${fixes}번`);
}
console.log('모든 점검 통과');
