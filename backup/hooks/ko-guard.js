// 한국어 출력 지킴이 (ko-reminder.js + ko-stop-check.js 통합)
// 진단: 영어 답변이 대화에 한 번 남으면 다음 답변도 영어로 끌려간다(최근 20개 중 영어 0개→3%, 5개+→64%).
// 그래서 턴 끝에서 통째로 다시 쓰게 하는 대신, 영어 문장이 처음 나온 도구 실행 직후에 바로 잡는다.
//  - UserPromptSubmit: 짧은 한국어 알림 1줄 (사용자 메시지마다 1번)
//  - PostToolUse: 직전 안내 문장이 영어일 때만 한국어 교정 알림 (평소엔 아무것도 안 넣음 → 토큰 절약)
//  - Stop: 그래도 이번 턴 답이 영어 위주면 한 번만 다시 쓰게 함 (최후 안전망)
const fs = require('fs');

const isEnglish = (text) => {
	const plain = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '').replace(/https?:\/\/\S+/g, '');
	const ko = (plain.match(/[가-힣]/g) || []).length;
	const en = (plain.match(/[A-Za-z]/g) || []).length;
	return en > 40 && en > ko * 1.5;
};

const isRealUser = (d) => d.type === 'user' && !(Array.isArray(d.message?.content) && d.message.content.some((b) => b.type === 'tool_result'));

// 대화 기록이 수십 MB까지 커지므로 끝부분만 읽는다.
// shortcut: 끝 1MB만 봄, 한 턴이 1MB를 넘으면 그 앞부분은 못 봄 — 문제 되면 크기를 키울 것
const readTail = (file, bytes = 1 << 20) => {
	const fd = fs.openSync(file, 'r');
	try {
		const size = fs.fstatSync(fd).size;
		const start = Math.max(0, size - bytes);
		const buf = Buffer.alloc(size - start);
		fs.readSync(fd, buf, 0, buf.length, start);
		const lines = buf.toString('utf8').split('\n');
		if (start > 0) lines.shift(); // 잘린 첫 줄 버림
		return lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
	} finally { fs.closeSync(fd); }
};

// 이번 도구 호출 직전에 새로 쓴 안내 문장 (이전 도구 결과까지 거슬러 올라가며 찾음)
const latestNarration = (lines, toolUseId) => {
	for (let i = lines.length - 1; i >= 0; i--) {
		const d = lines[i];
		if (isRealUser(d)) return '';
		if (d.type === 'user') {
			const own = d.message.content.every((b) => b.type !== 'tool_result' || b.tool_use_id === toolUseId);
			if (!own) return ''; // 앞선 도구 결과 이후로 새 문장 없음 → 이미 검사함
			continue;
		}
		if (d.type !== 'assistant') continue;
		const text = (d.message?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
		if (text) return text;
	}
	return '';
};

// 최종 답(이번 턴의 마지막 문장 묶음)만 본다. 중간 안내는 PostToolUse에서 이미 교정했으므로 다시 세지 않는다.
const turnText = (lines) => {
	for (let i = lines.length - 1; i >= 0; i--) {
		const d = lines[i];
		if (isRealUser(d)) return '';
		if (d.type !== 'assistant') continue;
		const text = (d.message?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
		if (text) return text;
	}
	return '';
};

const REMIND = '[출력 언어: 한국어] 사용자에게 보이는 모든 문장(도구 사이 진행 안내 포함)은 한국어 해요체로 써요. 코드·명령어·파일 이름·고유명사만 원문 그대로 둬요.';
const FIX = '[언어 교정] 방금 쓴 진행 안내가 영어였어요. 다음 문장부터 다시 한국어 해요체로 써요. 앞의 영어 문장을 따라 하지 마세요.';
const REWRITE = '방금 답변이 영어로 쓰였어요. 같은 내용을 한국어 해요체로 다시 써서 사용자에게 보여 주세요. (코드·명령어·고유명사만 원문 유지)';

const handle = (input, lines) => {
	const event = input.hook_event_name;
	const ctx = (text) => ({ hookSpecificOutput: { hookEventName: event, additionalContext: text } });
	if (event === 'UserPromptSubmit') return ctx(REMIND);
	if (event === 'PostToolUse') return isEnglish(latestNarration(lines(), input.tool_use_id)) ? ctx(FIX) : null;
	if (event === 'Stop' && !input.stop_hook_active) return isEnglish(turnText(lines())) ? { decision: 'block', reason: REWRITE } : null;
	return null;
};

module.exports = { isEnglish, latestNarration, turnText, handle };

if (require.main === module) {
	let raw = '';
	process.stdin.on('data', (c) => (raw += c));
	process.stdin.on('end', () => {
		try {
			const input = JSON.parse(raw);
			const out = handle(input, () => readTail(input.transcript_path));
			if (out) process.stdout.write(JSON.stringify(out));
		} catch {} // 훅 오류로 작업이 멈추면 안 되므로 조용히 넘어감
	});
}
