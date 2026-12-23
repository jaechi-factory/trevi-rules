---
name: seed-design
description: 당근 SEED 디자인 시스템(@seed-design/*)으로 화면 시안·UI를 만들 때 로드한다. 사용자가 SEED를 디자인 시스템으로 정했거나 프로젝트가 이미 SEED를 쓸 때, SEED 토큰·컴포넌트 조회와 React 프로젝트 셋업에 사용한다. 다른 디자인 시스템을 쓰는 화면에는 사용하지 않는다.
---

# SEED Design — 당근의 공개 디자인 시스템 안내

> 당근(daangn)의 오픈소스 디자인 시스템. Web(React)·Android·iOS·Lynx·Figma·AI 통합.
> 공개 레포·문서와 SEED의 Figma 라이브러리를 보고 정리한 비공식 안내이며 당근과 제휴한 것이 아니다. SEED로 만들기로 한 화면에서는 임의 토큰/컴포넌트 대신 SEED 토큰·컴포넌트를 쓴다.

## 언제 쓰나

- SEED로 만들기로 한 화면 시안(HTML 시안 포함)·컴포넌트 구현 — SEED에 있는 컴포넌트를 먼저 쓰고, 없는 것만 직접 만든다
- SEED 토큰(Color/Typography/Iconography)·컴포넌트 사양 조회
- React 웹 프로젝트에 SEED 셋업

## 공식 리소스 (2026-10-12 확인)

- **시작**: https://seed-design.io/get-started · **React**: https://seed-design.io/react
- **설치**: Vite https://seed-design.io/react/getting-started/installation/vite · 수동 https://seed-design.io/react/getting-started/installation/manual
- **AI 통합**: Docs MCP https://seed-design.io/ai-integration/docs-mcp · Figma MCP https://seed-design.io/ai-integration/figma-mcp
- **GitHub (SSOT)**: https://github.com/daangn/seed-design
- **구성**: Foundation(Color/Typography/Iconography) · Components · Guidelines · Migration · Resources

## 조회 순서

1. **컴포넌트 API·prop·variant·설치** — 공식 문서 또는 `seed-docs` MCP가 현재 기준이다. 추측하지 않는다.
2. **시각 사양** — 공식 문서로 부족하면 공식 사이트가 안내하는 Figma 라이브러리를 Figma MCP로 본다(연결돼 있을 때만).

## MCP — 문서와 Figma는 별개 패키지

| 패키지 | 역할 | 등록 |
|---|---|---|
| `@seed-design/docs-mcp` (bin `seed-docs-mcp`) | 공식 문서·React 컴포넌트·유틸리티 조회. Figma 연결 불필요 | Claude: `claude mcp add seed-docs --scope user -- npx -y @seed-design/docs-mcp` · Codex: `codex mcp add seed-docs -- npx -y @seed-design/docs-mcp` |
| `@seed-design/mcp` (bin `mcp`) | 공식 Figma MCP. Figma 연결 필요 | [Figma MCP 문서](https://seed-design.io/ai-integration/figma-mcp)를 따른다 |

- MCP 등록·설치는 사용자에게 묻고 허락받은 뒤에 한다. MCP가 없으면 공식 문서를 직접 읽는다.

## npm 패키지 (`@seed-design/*`)

> 의존 흐름(2026-06-04 레포 `packages/AGENTS.md` 기준): **`rootage → qvism-preset/css → react-headless → react`**.
> 앞쪽(rootage·qvism-preset·react-headless)은 **내부 빌드 소스** — 직접 설치 대상 아님.
> 버전·peer는 2026-10-12 npm registry 확인값이다. 실제 프로젝트에서는 설치된 버전을 다시 확인한다.

**설치 타깃 (앱에서 직접 add)**

| 용도 | 패키지 | 비고 |
|---|---|---|
| React 완성형 컴포넌트 | `@seed-design/react` | 3.0.0. peer: `@seed-design/css` ^3.0.0 · react/react-dom ≥18 |
| 베이스 CSS / 토큰 | `@seed-design/css` | 최신 3.0.2. react가 의존하는 스타일 베이스 |
| 설치 CLI | `@seed-design/cli` (bin `seed-design`) | 공식 설치 흐름의 `init`, `add ui:action-button` 같은 컴포넌트 추가 |
| Stackflow 통합 | `@seed-design/stackflow` | 스택 내비게이션 쓸 때 |
| 빌드 플러그인 | `@seed-design/vite-plugin` · `webpack-plugin` · `rsbuild-plugin` | 번들러별 택1 |
| Tailwind | `@seed-design/tailwind4-theme` (v4) · `tailwind3-plugin` (v3) | Tailwind 쓸 때 |
| Figma 연동 | `@seed-design/figma` | |
| 문서 MCP | `@seed-design/docs-mcp` | 위 MCP 표 |
| Figma MCP | `@seed-design/mcp` | 위 MCP 표 |

**내부/소스 패키지 (직접 설치 X, 2026-06-04 기준)**: `rootage`(토큰 원천) · `qvism-preset` · `react-headless`(컴포넌트별 `@seed-design/react-*`) · `design-token` · `stylesheet` · `codemod` · `migration-index`. 토큰 원본이 필요하면 Foundations Figma나 rootage 소스를 참고.

### React 웹 셋업

```bash
pnpm add @seed-design/react @seed-design/css
```

- `@seed-design/react` 3.0.0은 `@seed-design/css` ^3.0.0·`react`/`react-dom` ≥18을 peer로 요구한다.
- **Vite**: `@seed-design/vite-plugin`의 `seedDesignPlugin`을 등록하고 `@seed-design/css`의 `base.css`를 임포트한다(공식 Vite 설치 문서).
- **수동 설치**: `@seed-design/css`의 `all.css`를 임포트한다(공식 수동 설치 문서).
- 컴포넌트 추가는 공식 설치 문서의 `@seed-design/cli` 흐름(`init` → `add ui:action-button` 등)을 따른다. 정확한 명령 형식은 문서에서 확인한다.
- 아이콘 데이터는 `@karrotmarket/icon-data`.

## 적용 규칙

0. **대상 앱 규칙 먼저** — 이미 있는 앱에서 작업하면 그 앱 저장소의 SEED 버전과 import 규칙(린트·배럴·스니펫 경로)을 먼저 확인한다. 그 규칙이 이 스킬의 v3 설치·import 안내보다 우선한다. 앱마다 SEED 버전이 다를 수 있고 `@seed-design/react` 직접 import를 린트로 막는 저장소도 있다. 아래 "React 웹 셋업"은 새 프로젝트용이다.
1. **토큰 우선** — 색·타이포·간격·radius는 하드코딩 대신 SEED 토큰/CSS 변수.
2. **컴포넌트 우선** — 버튼·인풋·시트 등은 `@seed-design/react` 완성형 우선, 필요 시 headless.
3. **추측 금지** — 컴포넌트 prop/variant는 공식 문서나 `seed-docs` MCP로 확인 후 사용.
4. **표현 한계** — SEED로 표현하기 어려운 요구는 임의 구현 말고 사용자에게 알린다.

## 구현과 시안 대조

- 시각 정밀도(글자 크기·굵기·줄높이·색·간격·모서리·폭)는 스크린샷 눈대중으로 판정하지 않는다. Figma 요소별 수치(`get_design_context`)와 구현의 계산값(computed style)을 숫자로 대조한다. 긴 화면은 블록별로 나눠 캡처한다.
- 눌림·비활성·다크·긴 문구·글자 확대 상태도 대조 대상에 넣는다. 정적 화면만 재면 이 상태들은 틀려도 통과한다.
- 검수자는 차이만 보고하고 고치지 않는다. 고치는 쪽과 판정하는 쪽을 나눈다.

## 알려진 불일치 (가이드·Figma·코드)

출처 `daangn/seed-design@06ce65d`(2026-10-13). 시안에 의도를 적거나 기준을 정해 둔다.

| 항목 | 가이드·스펙 | 실제 코드 |
|---|---|---|
| 체크박스·라디오·스위치 기본 색 | neutral(회색) | brand(당근색) |
| 스낵바 | 대기열 | 즉시 교체 |
| ActionButton 높이 | 최소 높이 | 고정 높이(32/36/40/52), 줄바꿈 안 됨 |
| 상단 바 아이콘 버튼 | 눌림 효과, 모서리 8 | 눌림 효과 없음, 모서리 4. 텍스트 버튼은 React 미구현 |
| Skeleton 기본 모서리 | 0 | 8 |
| 색 토큰 | Figma 전용 5개(`bg/layer-elevated` 등) | 코드 전용 11개 |

## 참고 자료

필요할 때만 읽는다. 컴포넌트 API·prop은 여기보다 공식 문서·`seed-docs` MCP가 우선이다.

- [Figma와 같게 구현하는 방법](references/implementation-match.md): 시안 조건·번역 규칙·수치 대조 루프·체크리스트
- [구조 개요](references/structure.md): 값 사전 → 스타일 → 컴포넌트 구조, 기준 값
