# Figma → 구현 100% 일치 방법

> 출처: `daangn/seed-design@06ce65d`(Apache-2.0)와 seed-design.io의 공개 자료를 정리했다. 컴포넌트 API와 React 구현의 자세한 내용은 `seed-docs` MCP·공식 문서로 본다.

한 줄: **100% = ① Figma가 SEED를 정확히 쓴다 × ② 정해진 번역 규칙으로 옮긴다 × ③ 숫자로 대조해 맞출 때까지 반복한다.** 셋 중 하나라도 빠지면 "비슷한" 결과가 나온다.

## ① 디자인 쪽 조건 — 시안이 "번역 가능한" 상태여야 한다

1. **SEED 정식 컴포넌트(🟢)만 쓰고 detach 하지 않는다.** 코드 생성기는 Figma 인스턴스를 componentSetKey로 찾아 React 컴포넌트로 바꾼다. 못 찾으면 그냥 Box/Stack 덩어리가 된다.
2. **바리에이션은 속성으로 고른다**(Variant·Size·Layout·State). 값이 그대로 prop이 된다: `Variant=Brand Solid` → `variant="brandSolid"`, `XSmall` → `xsmall`.
3. **인스턴스 안쪽을 덮어쓰지 않는다.** 내부 스타일 override는 코드에 반영되지 않는다(주석만 남음). 필요한 변형이 없으면 디자인 시스템 쪽 결정 사항.
4. **모든 값은 변수로 묶는다.** 색=Color 컬렉션, 간격·모서리=Global, 글자=Platform·텍스트 스타일(`scale/t5-bold`). 묶인 값은 토큰 이름으로 넘어오고, 안 묶인 값은 추정되거나 하드코딩된다.
5. **오토레이아웃 + 간격 토큰**으로 배치한다(gap·padding이 `x4` 같은 토큰으로 넘어감). 절대 좌표 배치는 코드에서 다시 해석해야 한다.
6. **Figma 전용 부품은 코드 대응물을 정해 둔다.** OS.StatusBar·BottomIndicator(무시), Bottom Action Bar(앱별 하단 버튼 컴포넌트), 🟣 부품은 단독 사용 금지.
7. **대상 앱의 SEED 버전 기준으로 그린다.** 실제 앱은 SEED 버전이 v3보다 낮거나 앱마다 다를 수 있다(레포 최신은 v3). 버전마다 토큰·컴포넌트가 조금씩 다르다.

## ② 번역 규칙 — 같은 것을 부르는 이름이 4개다

| Figma | 토큰 원천 | CSS | React / vanilla-extract |
|---|---|---|---|
| `bg/brand-solid` | `$color.bg.brand-solid` | `--seed-color-bg-brand-solid` | `bg="bg.brandSolid"` / `vars.color.bg.brandSolid` |
| `dimension/x0,5` | `$dimension.x0_5` | `--seed-dimension-x0_5` | `p="x0_5"` |
| `scale/t5-bold` | `textStyle=t5Bold` | (recipe) | `textStyle="t5Bold"` / `...vars.typography.t5Bold` |

- React 키는 camelCase. kebab(`bg.layer-default`)는 오류 없이 배경이 사라진다.
- 같은 값이라도 Figma 컴포넌트 내부 토큰명과 코드 recipe 토큰명이 다를 수 있다(예: Figma 버튼 `bg/neutral-inverted` ↔ 코드 `bg.neutral-solid`). → **색을 베끼지 말고 컴포넌트+variant로 옮긴다.**
- 도구: 공식 Figma MCP `get_design_context`(토큰 이름+수치+스크린샷, 실측 확인), seed-design Figma 플러그인+MCP 브리지(선택 레이어→React), `seed-docs` MCP(컴포넌트 API). 컴포넌트↔코드 매핑은 공식 레포 `packages/figma`와 `seed-docs` MCP로 확인한다.

## ③ 검증 루프 — "눈대중"이 아니라 숫자로 맞춘다 (수치 대조 루프)

1. Figma에서 **블록별 고해상도 스크린샷** + **요소별 스펙 시트**(글자 크기·굵기·줄높이·색·gap·padding·radius·width)를 뽑는다.
2. 구현을 스토리북에 띄우고 **실제 계산된 스타일(computed style)을 잰다.**
3. 검수 에이전트가 스펙 ↔ 실측을 숫자로 대조해 차이 목록을 낸다. 점수는 참고일 뿐이다. 검수자는 고치지 않고, 고치는 쪽은 따로.
4. 최대 3회 반복. 정체되면 멈추고 남은 차이를 보고한다.
5. **Figma가 기준이다.** 구현이 더 나아 보여도 디자인을 임의로 바꾸지 않는다.

주의: **측정한 것만 맞춰진다.** 정적 화면 수치만 재면 눌림 효과·disabled·다크모드·글자 확대·긴 문구 같은 상태는 틀려도 통과한다. 100%를 원하면 이 상태들도 스펙 시트와 측정 대상에 넣어야 한다.

## 미리 알아야 할 "100%를 막는 지점"

시안·가이드·코드가 서로 다른 곳이다. 시안에서 의도를 명시하거나, 기준을 정해 둬야 한다.
- 체크박스·라디오·스위치 기본 색: 가이드 neutral ↔ 코드 brand(당근색)
- 스낵바: 가이드 대기열 ↔ 코드 즉시 교체
- ActionButton 높이 고정(32/36/40/52), 줄바꿈 안 됨
- AppBar 아이콘 버튼 눌림 효과·radius 스펙과 다름, 텍스트 버튼 React 미구현
- Skeleton 기본 radius 스펙 0 ↔ 코드 8
- Figma 전용 색 5개(`bg/layer-elevated` 등), 코드 전용 색 11개

## 요약 체크리스트 (시안 넘기기 전)

- [ ] 전부 🟢 SEED 인스턴스, detach·내부 override 없음
- [ ] 모든 색·간격·모서리·글자가 변수/스타일에 묶여 있음
- [ ] 오토레이아웃 + 간격 토큰
- [ ] Figma 전용 부품은 코드 대응물 표기
- [ ] 대상 앱 SEED 버전 확인
- [ ] 상태(pressed·disabled·dark·긴 문구) 프레임 포함
- [ ] 가이드↔코드 불일치 항목은 의도를 주석으로 명시
