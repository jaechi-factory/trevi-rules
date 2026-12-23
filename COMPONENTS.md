# 트레비 부품 목록

설치 스크립트(`trevi-bots/setup/install.mjs`)가 이 표를 모두 맞춰요. 설정이 날아갔거나 새 컴퓨터를 쓰면 설치를 다시 실행해요.

## 이 저장소에 든 것

| 부품 | 놓이는 곳 | 하는 일 |
|---|---|---|
| `RULES.md` | `~/.claude/CLAUDE.md`에 연결 줄, `~/.codex/AGENTS.md`의 트레비 칸 | 공통 규칙 |
| `apply.mjs` | 이 저장소 | 규칙과 내 소개를 Codex에 넣고, 삭제 확인과 jev 실행 허용을 걸어요 |
| `codex.rules` | `~/.codex/rules/trevi-rules.rules` | Codex가 jev 명령을 묻지 않고 실행하게 해요 |
| `jev.mjs` | 이 저장소 | 요청의 종류와 진행 방식을 정해요. 키가 없어도 돼요 |
| `request-log.mjs` | 이 저장소 | 긴 작업에서 내가 했던 말만 대화 기록에서 뽑아요. 읽기만 하고 밖으로 보내지 않아요 |
| `hooks/delete-guard.js` | Claude Code 설정, `~/.codex/hooks.json` | 홈 폴더처럼 큰 폴더를 지우려 하면 멈춰요 |
| `hooks/review-gate.mjs` | 두 저장소의 `.git/hooks/pre-push` | 위험 파일이 검수 없이 올라가지 않게 해요. 끄기: 두 저장소에서 각각 `git config trevi.reviewGate off` |
| `backup/hooks/ko-guard.js` | `~/.claude/hooks/` | 답이 영어로 바뀌면 한국어로 돌려요 |
| `backup/claude-settings-part.json` | `~/.claude/settings.json`에 더함 | 자동 동작, 플러그인, 정해 둔 것이 없을 때의 모델 |
| `backup/skills/html-file-production` | `~/.claude/skills/` | HTML 문서 만드는 법 |
| `backup/skills/seed-design` | `~/.claude/skills/` | SEED 디자인 시스템 안내 |
| `backup/skills/plan-canvas`, `backup/commands`, `backup/bin` | `~/.claude/skills/`, `~/.claude/commands/`, `~/.local/bin/` | 계획을 브라우저에 띄워 승인받기 |

## 설치할 때 받는 것

| 부품 | 놓이는 곳 | 출처 |
|---|---|---|
| 스킬 `accessibility`, `benchmark-methodology`, `brand-discovery`, `competitive-platform-analysis`, `competitive-report-structure`, `council`, `design-system`, `frontend-design-direction`, `intent-driven-development`, `investor-materials`, `make-interfaces-feel-better`, `market-research`, `product-lens`, `search-first`, `verification-loop` | `~/.claude/skills/` | `affaan-m/ECC` |
| 에이전트 `architect`, `build-error-resolver`, `code-architect`, `code-explorer`, `code-reviewer`, `planner`, `security-reviewer` | `~/.claude/agents/` | 위와 같음 |
| 명령 `/aside`, `/build-fix`, `/feature-dev`, `/plan`, `/plan-prd`, `/prp-prd`, `/resume-session`, `/save-session` | `~/.claude/commands/` | 위와 같음 |
| plan-canvas 프로그램 | `~/.claude/ecc/` | 위와 같음 |
| `frontend-design` 스킬 | `~/.claude/skills/` | `anthropics/skills` |
| `ui-ux-pro-max` 스킬 (검색 기능은 Python 3 필요) | `~/.claude/skills/` | `nextlevelbuilder/ui-ux-pro-max-skill` |
| `ben-ux-writing`, `ben-ux-feedback` 스킬 | `~/.claude/skills/` | `jaechi-factory`의 같은 이름 저장소 |
| 포니테일 플러그인 | Claude Code, Codex | `DietrichGebert/ponytail` |

Codex는 `~/.agents/skills`에 만든 연결로 같은 스킬을 읽어요. `plan-canvas`와 `frontend-design`은 Claude Code에서만 써요.

## 잘 되는지 보기

```
node jev.test.mjs
node hooks/delete-guard.test.js
node hooks/review-gate.test.mjs
node request-log.test.mjs
node backup/hooks/ko-guard.test.js
```
