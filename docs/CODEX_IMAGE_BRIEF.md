# LAST WALK 이미지 제작 지시서 (Codex 이미지 생성)

기준 문서: [DESIGN_WORK_ORDER.md](DESIGN_WORK_ORDER.md) 3장(무드·컬러)·6.2(작업 목록)

## 공통 규칙 (모든 work에 적용)

- **오리지널**: 특정 게임·애니메이션·브랜드의 캐릭터, 화풍 명칭, 로고를 모방하거나 언급하지 않습니다.
- **텍스트 금지**: 이미지 안에 글자, 숫자, 워터마크, 서명을 넣지 않습니다(무드보드의 색상 코드 라벨만 예외).
- **사람 없음**: 사람 얼굴·신체를 넣지 않습니다(강아지와 사물·풍경만).
- **강아지 일관성**: 모든 work에서 같은 "기준 강아지"를 씁니다.
  - 기준 강아지: 중형 믹스견, 크림색 바탕에 귀와 등 쪽 살구빛 갈색 얼룩, **왼쪽 귀만 접힘**, 가슴에 흰 무늬, 짙은 갈색 눈, 짧은 꼬리털. 실존 개체 사진이 아닌 생성 이미지.
- **팔레트**: 종이 아이보리 `#FAF7F1`, 크라프트 `#F3EEE4`, 숲 녹색 `#2F5A47`, 노을 살구 `#C8743E`, 저녁 라벤더 `#6E6A86`, 잉크 `#2A2622`. 채도 높은 원색·네온 금지.
- **분위기**: 늦은 오후의 산책길, 부드러운 역광, 따뜻하고 고요함. 슬픔을 강조하는 어두운 연출(비, 무덤, 촛불, 검은 배경) 금지.
- **산출 형식**: PNG(무드보드·예시) 또는 WebP(웹 사용본). 원본은 `design/source/`, 웹 사용본은 `public/images/` 아래 지정 파일명으로 저장합니다. 배경 투명이 필요한 삽화는 투명 PNG가 불가능하면 `#FAF7F1` 단색 배경으로 만들고 표시합니다.
- **보고**: 각 work 완료 시 파일 목록, 사용한 프롬프트, 규칙 위반 가능성(예: 손가락·다리 수 오류, 글자 혼입)을 `design/IMAGE_LOG.md`에 기록합니다.

---

## work 1 — 무드보드와 컬러 팔레트 (IMG-1)

목적: 디자인 토큰 확정 전에 팀이 분위기와 색을 합의합니다.

산출물
1. `design/source/moodboard.png` (1600×1200): 콜라주 3×3 — 해 질 녘 숲길, 오래된 종이와 연필, 크라프트 앨범 모서리, 강아지 발자국이 찍힌 흙길, 창가 햇빛 속 강아지 실루엣(기준 강아지), 마른 들꽃, 손글씨 편지지 질감, 저녁 하늘 그라데이션, 리드줄이 걸린 나무 후크.
2. `design/source/palette.png` (1600×900): 3.2의 색 역할별 스와치(이름+HEX 라벨 허용), 아래에 **실제 UI 조합 예시 4개**: (a) 아이보리 배경 위 녹색 기본 버튼, (b) 살구 강조 날짜 라벨, (c) 라벤더 포인트의 기억 모드 카드, (d) 상태 칩 4종. 각 조합에 대비가 낮아 보이는 곳이 있으면 조정안을 옆에 함께 표시.

프롬프트 요지(영문 권장)
> A calm moodboard collage for a private pet memory journaling app named LAST WALK. Theme: a late-afternoon walk. Warm backlight, paper ivory and kraft textures, deep forest green shade, apricot sunset light, soft lavender-grey dusk sky. Items: forest path at golden hour, aged paper and pencil, kraft photo album corner, dog paw prints on a dirt path, a mixed-breed cream dog with apricot patches and one folded left ear sitting by a sunny window, dried wildflowers, handwritten letter paper texture, dusk sky gradient, a leash hanging on a wooden hook. No people, no text, no logos. Soft, quiet, comforting, not gloomy.

---

## work 2 — 그림체 예시 3종 (IMG-2)

목적: 랜딩 결과 예시와 "캐릭터 만들기 2단계" 그림체 카드에서 사용자가 결과를 미리 상상하게 합니다.

산출물 (모두 1024×1024, 같은 구도: 기준 강아지 앉은 자세, 전신, 중앙, 단색 배경)
1. `public/images/styles/reference-photo.webp` — 사진풍 기준 이미지(실사 느낌의 생성 이미지, "예시"로 표시될 예정).
2. `public/images/styles/storybook.webp` — 동화책 수채화: 종이 결, 투명한 물감 번짐, 부드러운 윤곽.
3. `public/images/styles/companion.webp` — 따뜻한 게임 동료(기존 slug `npc`): 손으로 칠한 듯한 평면 채색, 또렷한 실루엣, 부드러운 외곽선, 흙빛 따뜻한 색. 특정 게임 화풍 모방 금지.
4. `public/images/styles/soft-3d.webp` — 말랑한 입체 그림(slug `soft-3d`): 점토 렌더 같은 둥근 형태와 부드러운 반사광, 단 결과물은 2D 일러스트 한 장.

검수 기준
- 4장 모두에서 **왼쪽 귀 접힘, 가슴 흰 무늬, 살구색 얼룩 위치**가 유지될 것(이 서비스의 핵심 약속인 "외형 유지"를 보여 주는 예시이므로 가장 중요).
- 다리 4개, 꼬리 1개, 강아지 1마리.
- 썸네일(240px)로 줄였을 때도 그림체 차이가 구분될 것.

---

## work 3 — 서비스 삽화 세트 (IMG-3)

목적: 랜딩·온보딩·빈 상태·404의 정서적 안내. 한 사람이 그린 것 같은 일관된 선화+수채 톤(work 2의 storybook보다 단순한 라인 일러스트).

| 파일 | 크기 | 장면 |
|---|---|---|
| `public/images/illustrations/hero.webp` | 1600×1200 | 숲길 끝에 앉아 뒤를 돌아보는 기준 강아지, 역광, 길 위 발자국(사람 없음) |
| `feature-album.webp` | 800×600 | 펼쳐진 크라프트 앨범과 폴라로이드 사진들, 말린 꽃 |
| `feature-letter.webp` | 800×600 | 편지지와 연필, 봉투 위에 놓인 강아지 목줄 |
| `feature-character.webp` | 800×600 | 이젤 위 캔버스에 그려진 강아지 그림과 옆에 앉은 기준 강아지 |
| `onboarding-1.webp` ~ `onboarding-3.webp` | 900×900 | 1 앨범을 덮는 앞발, 2 붓과 물감 옆 강아지, 3 작은 자물쇠가 달린 일기장 |
| `empty-pet.webp` | 600×600 | 빈 방석과 공 하나 |
| `empty-memory.webp` | 600×600 | 빈 액자 몇 개가 걸린 벽 |
| `empty-letter.webp` | 600×600 | 비어 있는 편지지와 깃펜 |
| `empty-character.webp` | 600×600 | 빈 캔버스와 붓 |
| `not-found.webp` | 900×700 | 갈림길 표지판 앞에서 고개를 갸웃하는 기준 강아지(표지판에 글자 없음) |

검수 기준: 선 굵기·채색 밀도 통일, 여백 넉넉히(UI 위 텍스트와 겹치지 않도록 상단 20% 비움), 배경 `#FAF7F1`.

---

## work 4 — 사진 가이드 예시 (IMG-4)

목적: 캐릭터 만들기 1단계에서 어떤 사진이 좋은지 보여 줍니다.

| 파일 | 내용 | 표시 |
|---|---|---|
| `public/images/guide/good-front.webp` | 기준 강아지 정면, 얼굴과 귀가 잘 보임, 밝은 실내 | 좋은 예 |
| `good-full.webp` | 기준 강아지 옆모습 전신, 무늬가 보임 | 좋은 예 |
| `bad-blur.webp` | 흔들려서 흐린 사진 | 피해 주세요 |
| `bad-many.webp` | 강아지 세 마리가 겹쳐 있는 사진 | 피해 주세요 |

크기 600×600, 사진풍 생성 이미지. 표시 문구는 이미지 안에 넣지 않고 UI에서 붙입니다.

---

## (선택) work 5 — 아이콘·OG 이미지 (IMG-5)

- `src/app/icon.png` 512×512: 발자국 두 개가 이어지는 단순한 심볼, 숲 녹색 배경 + 아이보리 심볼. 16px에서도 식별 가능.
- `src/app/opengraph-image.png` 1200×630: hero 삽화 축소 + 좌측 여백(제목은 UI 텍스트가 아니라 이미지 안에 넣어야 하므로 이 파일만 예외적으로 "LAST WALK" 워드마크 허용).

---

## 전달 순서

1. work 1 → 팀 리뷰(색 확정) → Claude W0 시작
2. work 2, work 3 병행 → W1(랜딩·온보딩)·W3(그림체 카드)에 투입
3. work 4 → W3 사진 단계
4. work 5는 W1 마무리 시점
