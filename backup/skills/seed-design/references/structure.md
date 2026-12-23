# SEED v3 — 레포·Figma 기준 구조 개요

> 출처: `daangn/seed-design@06ce65d`(Apache-2.0)와 seed-design.io의 공개 자료, SEED의 Figma 라이브러리 4개(Foundations·Icons·Components·Templates & Patterns)를 보고 정리했다. 컴포넌트 API와 React 구현의 자세한 내용은 `seed-docs` MCP·공식 문서로 본다.

확인한 판: 레포 `06ce65d`(2026-10-13) · `@seed-design/react` 3.0.0 · css/rootage 3.0.2.

## 1. 한 장 구조

```
Figma variables ──figma:sync──▶ rootage YAML (토큰·컴포넌트 스펙, 단일 원천)
                                   │ rootage:generate
                                   ▼
                     CSS 변수(--seed-*) + qvism recipe(스타일 규칙)
                                   │ qvism:generate
                                   ▼
                     @seed-design/css (.seed-<name>--<variant>_<value>)
                                   │
        react-headless(상태·접근성) ─┴─▶ @seed-design/react ──▶ CLI 스니펫(58개 래퍼)
                                                              ──▶ 문서·docs MCP
```
- 3겹: **Foundations**(토큰·원칙) → **Components**(스펙 105개 yaml, React 70여 개) → **Templates & Patterns**(Figma 전용 조합).
- 플랫폼: Web(React) · Lynx(별도 css/react 계열) · Figma. iOS/Android 네이티브 구현은 이 레포에 없다.

## 2. 같은 토큰, 4가지 표기

| 장소 | 표기 예 |
|---|---|
| Figma 변수 | `bg/brand-solid`, `dimension/x0,5`(소수점=쉼표), 텍스트 스타일 `scale/t5-bold` |
| rootage | `$color.bg.brand-solid`, `$dimension.x0_5`, `textStyle=t5Bold` |
| CSS | `--seed-color-bg-brand-solid`, `--seed-dimension-x0_5` |
| React prop | `bg="bg.brandSolid"`, `p="x0_5"`, `textStyle="t5Bold"` (**camelCase**) |

## 3. Foundations 핵심 값

- **색**: 역할 기반 = 속성(fg/bg/stroke) × 역할(brand·neutral·positive·warning·critical·informative) × 변형(solid/weak/contrast/muted/subtle) × 상태(-pressed). 팔레트는 예외용. 팔레트는 다크에서 명도 스케일이 뒤집힌다(gray-00 = #fff/#000).
  - 브랜드: `bg.brand-solid` = carrot-600 #ff6600(light) / carrot-700(dark, 같은 #ff6600). pressed는 light #e14d00 / dark #ff9e65.
  - 레이어: `bg.layer-basement`(0단계 바닥) · `layer-default`(1) · `layer-floating`(떠 있는 면). 다크에선 높을수록 밝다.
  - 원본 값 전체: `mcp__seed-docs__get_rootage /color.json` 또는 레포 `packages/rootage/color.yaml`.
- **간격**: `x0_5`=2 … `x4`=16 … `x16`=64 (4px 단위). 시맨틱: global-gutter 16 · between-chips 8 · component-default 12 · nav-to-title 20 · screen-bottom 56 · between-text 6.
- **Radius**: r0_5=2 … r3=12 · r4=16 · r5=20 · r6=24 · full=9999.
- **타이포**: t1–t14 = 11·12·13·14·16·18·20·22·24·26·28·32·40·48px(rem, 폰트 스케일링 반응). 줄높이 15·16·18·19·22·24·27·30·32·35·38·42·52·60. weight 400/500/700. `-static`은 px 고정. 시맨틱: screenTitle=t10/lh t10/bold, articleBody=t5/lh **t6**/regular, articleNote=t4/lh t5/regular. t11–t14는 sm(480)+ 전용 권장. 폰트 = 시스템 폰트(Windows만 Pretendard).
- **Elevation**: Global 0 basement · 1 default · 2 Bottom/Menu Sheet · 3 Alert Dialog. Local 1 콘텐츠 · 2 Floating(FAB 등) · 3 일시 피드백(Snackbar). 표현 = 면 색 > 그림자(s1–s3, 다크에서 약함 → 소수만) > stroke.
- **모션**: d1–d6 = 50–300ms. easing(0.35,0,0.35,1) 마이크로 · enter(0,0,0.15,1) · exit(0.35,0,1,1) · expressive 변형. 마이크로 ≤200ms.
- **눌림 피드백**: 색(-pressed 토큰, **면만** 바뀌고 글자·아이콘 색은 그대로) + 축소(`basis=max(h, w/4, 24)`, `scale=(basis-2)/basis`, 150ms, 중앙 기준, 레이아웃 불변). 상태를 색으로 표현하는 Switch·Tab은 축소만. loading·disabled는 축소 안 함. Reduce Motion이면 축소 꺼짐. 데스크톱 마우스에선 pressed 색이 hover로 나온다.
- **레이아웃**: breakpoint base 0 · sm 480 · md 768 · lg 1280 · xl 1440 (mobile-first). 콘텐츠 max-width 1040(넓으면 1280). Dashboard 거터 24 · 마진 32.
- **접근성**: APCA 본문 Lc 75+(권장 90) · 기타 Lc 60+(16px 미만은 bold) · placeholder/disabled Lc 30+. 터치 영역 44×44 권장, 최소 24×24.
- **라이팅**: 해요체·익숙한 말·존칭 최소(“-실 수 있어요” ✗)·아라비아 숫자·축약어 금지(끌올→끌어올리기)·긍정문·능동문·기능명보다 목적·상태값 붙여쓰기(예약중)·타이틀/버튼/20pt+ 문구엔 마침표 없음·주의 상황 자동 메시지는 “~니다”.
- **로케일(ko)**: 방금 전 / N분 전 … · `2015년 7월 16일` / `7월 16일` / `2015. 7. 16.` · `7월 16일 (수) 오후 9:41` · 1.2만·1.23억 · `1,234,567원` · 구간은 하이픈(-).

## 4. 시안이 실제와 어긋나는 함정 (쓰기 전 공식 문서로 재확인)

1. **기본 tone이 가이드와 반대**: Checkbox·Radio·Switch 가이드는 Neutral 기본인데 코드 기본값은 `brand`(당근색) → 회색을 원하면 `tone="neutral"` 명시.
2. **Snackbar**: 가이드는 대기열, 코드 기본 `strategy="immediate"`(교체) → `strategy="queued"`.
3. **ActionButton·Chip 높이 고정**: 스펙명은 minHeight지만 CSS는 `height` → 줄바꿈 안 됨. ActionButton: xsmall 32(pill)·small 36·medium 40·large 52.
4. **React 토큰 키는 camelCase**: `bg="bg.layer-default"`는 조용히 실패(배경 사라짐, 타입도 통과). `borderWidth`는 숫자만(“2px”→2pxpx).
5. **AppBar(상단 내비)**: 아이콘 버튼 눌림 배경 없음·radius 4(스펙 8)·텍스트 버튼 React 미구현·투명 그라데이션 66px(스펙 76).
6. **Skeleton** 기본 radius 스펙 0 / 코드 8. **MenuSheet**는 deprecated → `SwipeableMenuSheet`.
7. **Figma ↔ rootage 차이**: Figma 전용 색 5개(`bg/layer-elevated`·`bg/magic-solid`·`fg/magic-icon` 등), rootage 전용 11개(`fg.on-*-solid`·`bg.neutral-muted` 등). Bottom Navigation·Bottom Action Bar는 Figma 전용(코드 없음). Result Section·Side Navigation·Table Pagination은 rootage 스펙 없음.
8. **문서 자체 모순**: Spacing 문서의 수평/수직 제목이 토큰과 뒤바뀜(토큰명 `spacing-x/-y`가 정답). Layout 표의 base 마진 12px vs global-gutter 16px.

## 5. Figma 운영 규칙

- SEED 라이브러리는 Foundations·Icons·Components·Templates & Patterns 4개다. Figma 검색에 다른 디자인 시스템 라이브러리가 섞여 나올 수 있으니 `search_design_system`에 `includeLibraryKeys`로 SEED 라이브러리만 지정한다.
- 변수 컬렉션: Color(Light/Dark) · Global(dimension·radius) · Platform(font-size·line-height·font-weight) · Preview.
- 표기: `❖` 컴포넌트 페이지 · `✵` 템플릿/패턴 페이지 · `🟢` 정식 · `🟣` 조합 부품(단독 사용 금지) · `.` 비공개 하위 부품 · `🚫` 폐기 · `🚧` 작업 중 · `(Figma-Only)` 코드 없음 · `(Preset)` 미리 조합.
- 컴포넌트 페이지 공통 구성: `.Document / Header` → Theme(Light/Dark) → `🟢` 세트 → Examples(390×844 실제 화면) → 하위 부품.
- 아이콘: Monochrome 346(Line/Fill) + Multicolor 101(서비스 아이콘, 색 변경 불가). 이름 `icon_<사물>_<수식어>`. 기본 24px·최소 12px·작은 크기는 Fill.
- 템플릿/패턴: Result Page · Chatting(Chat Screen Preset, 서비스 11종) · EmbedViewType · Loading · Share Sheet.
- Figma MCP는 nodeId 없이 부르면 첫 페이지만 보여 준다 → 페이지마다 링크를 받아 조회한다.
- Figma→코드 codegen은 componentSetKey로 매칭, 값은 camelCase(`Brand Solid`→`brandSolid`). 인스턴스 내부 override는 코드에 반영되지 않는다.


## 6. 조회 우선순위

1. 값·스펙: `seed-docs` MCP `get_rootage`(레포 rootage, 실시간).
2. 사용법·prop: `seed-docs` MCP `get_doc`(section react/docs) 또는 seed-design.io.
3. codegen 매핑은 공식 레포 `packages/figma`.
