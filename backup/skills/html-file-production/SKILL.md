---
name: html-file-production
description: Create or modify standalone HTML files and HTML reports, dashboards, briefings, or visualizations using this skill's writing, layout, and design-system rules. Do not trigger for merely reading or explaining existing HTML.
---

# HTML 파일 제작

HTML 파일을 새로 만들거나 수정하는 요청에 사용해요. 채팅에 HTML 코드 조각만 설명하거나 기존 HTML을 읽고 검토하는 요청에는 사용하지 않아요.

## 필수 선행 작업

파일을 만들거나 코드를 쓰기 전에 반드시 이 스킬의 원칙 정본을 읽어요.

[`references/design-principles.md`](references/design-principles.md)

버튼·select·필터·아이콘 등 인터랙티브 컨트롤을 만들거나 수정할 때는 [아이콘·버튼 계약](references/icons-buttons.md)도 먼저 읽어요. Lucide 원본 viewBox/path와 safe zone, 별도 hit area, 컨트롤 안쪽 inset, 텍스트 간격, focus/keyboard를 해당 컨트롤의 수락 기준으로 둬요.

이 문서의 대원칙 4와 BDS 리포트 규칙이 이 스킬의 기준이에요. 정본과 이 스킬이 충돌하면 정본을 따르고, 사용자가 특정 디자인 시스템을 지정하면 그 지정이 BDS보다 우선해요.

BDS 토큰은 `references/bds/colors.md`, `typography.md`, `DS-REFERENCE.md`에서 읽어요.

## 제작 기준

- 누구나 이해하게 써요. 결론을 먼저 보여주고, 전문용어는 처음에 풀며, 숫자·파일명·날짜로 근거를 대요. 쉽게 쓰되 정보의 깊이는 줄이지 않아요.
- 여백으로 그룹과 단락을 분명히 나눠요. 그룹 사이 여백을 그룹 안보다 크게 두고, 섹션 사이에는 충분한 간격을 둬요.
- 첫 화면에서 핵심 결론이 3초 안에 읽히게 해요. 한 화면에는 한 메시지만 두고, 비교는 대비 구조로, 절차는 단계 흐름으로, 문제는 문제 목록으로 보여줘요.
- BDS의 색·타이포그래피·레이아웃·컴포넌트 토큰만 사용해요. 임의 색·폰트·장식을 추가하지 않아요.
- 반응형으로 만들고 가로 스크롤을 만들지 않아요. 의미 있는 HTML, 키보드 접근성, 충분한 색 대비, 이미지 대체 텍스트를 지켜요.

## 작업 방식

1. 대상 경로와 기존 프로젝트 구조를 먼저 읽고, 이미 있는 스타일·컴포넌트·토큰을 재사용해요.
2. HTML의 목적에 맞는 최소 구조를 고른 뒤 내용을 작성해요. 사용자가 요청하지 않은 프레임워크·의존성·추상화를 추가하지 않아요.
3. 완성 후 가능한 경우 브라우저나 렌더러로 전체 화면을 확인하고, 모바일 폭·첫 화면 결론·여백·색·가로 스크롤·접근성을 점검해요.
4. 수정한 컨트롤은 원본 캔버스·경로, 별도 클릭 영역, 안쪽 여백·텍스트 간격, native 의미·초점·키보드를 범위 안에서 확인해요. 소스 검사와 실제 화면/키보드 관측을 구분해요.
5. 시각 결과물을 만들었다면 내보내기 전에 `ben-ux-feedback`에 넣는다는 가정으로(가이드라인 4절 기준) 한 번 자체 비평하고, 발견한 문제를 바로 고쳐요.

## 예외

사용자가 HTML 파일 제작을 명시적으로 요청했으면 이 스킬을 생략하지 않아요. 정본을 읽을 수 없거나 BDS 토큰을 확인할 수 없으면 임의의 디자인으로 진행하지 말고, 확인할 수 없는 범위를 보고한 뒤 가장 가까운 안전한 대안을 선택해요.
