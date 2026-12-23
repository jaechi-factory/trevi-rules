# Ben Design System — Color Tokens

BDS 색 토큰이에요. 값은 당근 SEED Design의 밝은 화면 팔레트와 그림자를 그대로 가져왔어요(Apache-2.0, `daangn/seed-design@06ce65d`의 `packages/rootage/color.yaml`·`shadow.yaml`). 값은 바꾸지 말고, 이 파일 밖의 임의 색은 만들지 않아요.

```css
:root {
  --gray-00:#ffffff; --gray-100:#f7f8f9; --gray-200:#f3f4f5; --gray-300:#eeeff1; --gray-400:#dcdee3; --gray-500:#d1d3d8; --gray-600:#b0b3ba; --gray-700:#868b94; --gray-800:#555d6d; --gray-900:#2a3038; --gray-1000:#1a1c20;
  --blue-100:#eff6ff; --blue-200:#e2edfc; --blue-300:#cbdffa; --blue-400:#aacefd; --blue-500:#85b8fd; --blue-600:#5e98fe; --blue-700:#217cf9; --blue-800:#135fcd; --blue-900:#0b4596; --blue-1000:#032451;
  --red-100:#fdf0f0; --red-200:#fde7e7; --red-300:#fed4d2; --red-400:#feb7b3; --red-500:#fe928d; --red-600:#fc6a66; --red-700:#fa342c; --red-800:#ca1d13; --red-900:#921708; --red-1000:#4a1209;
  --green-100:#edfaf6; --green-200:#d9f6e9; --green-300:#b9e9d2; --green-400:#7ddcb3; --green-500:#42c593; --green-600:#10ab7d; --green-700:#079171; --green-800:#00745f; --green-900:#075445; --green-1000:#0a2b24;
  --yellow-100:#fff7de; --yellow-200:#fdefb9; --yellow-300:#fbdc65; --yellow-400:#e9c647; --yellow-500:#d4ab28; --yellow-600:#c49725; --yellow-700:#9b7821; --yellow-800:#755b22; --yellow-900:#4f3e1f; --yellow-1000:#2c2512;
  --carrot-100:#fff2ec; --carrot-200:#ffe8db; --carrot-300:#ffd5c0; --carrot-400:#ffb999; --carrot-500:#ff9364; --carrot-600:#ff6600; --carrot-700:#e14d00; --carrot-800:#b93901; --carrot-900:#862b00; --carrot-1000:#471601;
  --purple-100:#f5f3fe; --purple-200:#efeafe; --purple-300:#e1d8ff; --purple-400:#d0c0ff; --purple-500:#b8a1ff; --purple-600:#9f84fb; --purple-700:#8969ea; --purple-800:#6d50cb; --purple-900:#50379b; --purple-1000:#29175d;
  --shadow-1:0px 1px 4px 0px #00000014; --shadow-2:0px 2px 10px 0px #0000001a; --shadow-3:0px 4px 16px 0px #0000001f;
}
```

## 역할

| 역할 | 토큰 |
|---|---|
| 제목 | `gray-1000` |
| 본문 | `gray-900` |
| 보조 글 | `gray-800` |
| 비활성 | `gray-600` (읽어야 하는 글에는 쓰지 않아요) |
| 배경 · 패널 · 보더 | `gray-00` · `gray-100`~`gray-200` · `gray-400` |
| 액센트 | 글·버튼 `blue-800`, hover·pressed `blue-900`, 약한 배경 `blue-100` |
| 성공 · 위험 · 경고 글 | `green-800` · `red-800` · `yellow-800`, 약한 배경은 같은 색의 `100` |
| 점·선·그래프 | 각 색의 `700` |

글과 배경의 대비는 4.5:1 이상을 지켜요. 위 글 색은 흰 배경, 패널, 약한 배경에서 모두 4.5:1을 넘어요. `verify.mjs`가 이 값을 다시 재요.
