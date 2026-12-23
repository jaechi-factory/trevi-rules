# 아이콘·버튼 규격

HTML에서 버튼·select·필터·아이콘을 만들거나 고칠 때 봐요. 제품에 이미 정한 규격이 있으면 그것을 먼저 따라요.

## 공식 기준

| 출처 | 기준 |
|---|---|
| [Lucide design principles](https://lucide.dev/contribute/icons/design-principles) | 캔버스 24×24px, 선과 캔버스 가장자리 사이 최소 1px. 24는 안쪽 여백까지 포함한 크기예요 |
| [Lucide React sizing](https://lucide.dev/guide/react/basics/sizing) | 기본 표시 크기 24×24px. `size`나 CSS `width`/`height`로 SVG 전체 크기를 바꿔요 |
| [Apple UI Design Tips](https://developer.apple.com/design/tips/) | 터치 영역 최소 44×44pt |
| [Android Touch target size](https://support.google.com/accessibility/android/answer/7101858) | 터치 영역 최소 48×48dp 권장 |

CSS px·pt·dp는 서로 다른 단위라 그대로 바꿔 쓰지 않아요.

## 이 스킬의 기본값 (공식 수치가 아니라 선택값)

- 버튼은 누르는 영역 최소 48×48 CSS px, 가운데에 24px SVG, 아이콘과 글자 간격 8px.
- 버튼 CSS: `box-sizing:border-box; min-width:48px; min-height:48px; display:inline-flex; align-items:center; justify-content:center; gap:8px`. SVG에는 `flex-shrink:0`.
- select: 오른쪽 화살표는 Lucide chevron-down(`m6 9 6 6 6-6`) 24px, 오른쪽 안쪽 여백 16px, 글자 오른쪽 padding 56px, 최소 높이 48px.

## 캔버스와 누르는 영역

- 원본 `viewBox="0 0 24 24"`, 경로, 선 속성, 안쪽 여백을 그대로 둬요. viewBox를 줄이거나 경로를 키워 꽉 채우지 않아요.
- 누르는 영역은 `button` 상자로 만들어요. SVG를 고치거나 바깥 margin을 더해서 대신하지 않아요.
- 긴 글이면 버튼 높이가 늘어나게 해서 이름과 초점 표시가 잘리지 않게 해요.

## 의미·접근성·상태

| 항목 | 기준 |
|---|---|
| 이름 | 행동은 `<button>`을 쓰고 `type`을 적어요. 아이콘만 있으면 `aria-label`이나 `aria-labelledby`로 목적을 적어요 |
| 장식 SVG | 버튼에 이름이 있으면 `aria-hidden="true"`로 두고 따로 초점을 받지 않게 해요 |
| hover | 터치에서도 필요한 정보와 행동은 hover 없이 보여야 해요 |
| pressed | 누르는 동안의 표시예요. `aria-pressed`는 켜짐·꺼짐이 남는 버튼에만 써요 |
| disabled | native `disabled`로 막고 이유를 가까운 글로 알려요 |
| focus-visible | 초점 표시(예: 2px outline, offset 2px)를 지우지 않고, 가려지지 않는지 확인해요 |
| 키보드 | Tab/Shift+Tab으로 옮기고 Enter/Space로 한 번만 실행돼요. select와 radio는 native 화살표 동작을 유지해요 |

## 확인

코드만 보고 통과로 치지 않아요. 실제 화면에서 누르는 영역 크기, 대비, 키보드 이동을 재고, 확인하지 못한 것은 따로 적어요.
