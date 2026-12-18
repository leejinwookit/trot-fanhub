# 트로트 팬 허브

가수 한 명의 **스케줄 · 새 영상 · 노래별 여러 버전 · 방송 출연 · SNS 소식**을 앱 하나에 모아 보여 주는 팬용 PWA.
카톡 링크 하나로 열리고, 홈 화면에 설치하면 앱처럼 동작합니다. 서버 비용 0원(정적 사이트 + 자동 수집).

## 지금 상태

- 5개 탭(홈 · 스케줄 · 노래 · 출연 · SNS) 화면 완성, **예시 데이터**로 동작 중
- 큰 글씨 / 글자 크기 3단계 / 구글 캘린더 담기 / 영상 앱 내 재생 / 카톡 공유 / 오프라인 열람
- 수집기: 유튜브(RSS·API) + 구글 뉴스 RSS(키 불필요, 제목·언론사·링크만) 자동 수집, 곡·버전·출연 프로그램 자동 분류. 네이버 뉴스 API 는 키가 있을 때만 추가로 사용
- 수동 입력 도구: 스케줄, 곡, 영상, SNS 글
- **보기 방식**: 기본은 "간단히"(메뉴 4개: 홈·스케줄·노래·소식, 큰 버튼). 상단 "자세히" 버튼으로 전체 메뉴(출연·SNS 포함)로 바꿀 수 있고 폰마다 기억해요
- **이어 듣기**: 노래 화면·곡 상세·출연 화면·간단 홈의 "▶ 이어 듣기/이어 보기" 버튼. 유튜브 IFrame API 로 한 편이 끝나면 다음 영상을 자동 재생(이전·다음·섞기·반복, 재생이 막힌 영상은 건너뜀, 재생 중 화면 꺼짐 방지 요청)
- **일정 후보**: 뉴스 제목에서 "M월 D일" + 공연 낱말을 찾아 `site/data/schedule-candidates.json` 을 만들고, 스케줄 화면에 "확인 필요" 후보로만 보여 줘요(`collector/candidates.mjs`). 확정은 `npm run add -- schedule ...`
- **홈 화면 추가 안내**: 카톡 링크를 누르면 카카오톡 안 브라우저(홈 화면 추가 불가)를 감지해 크롬/사파리로 열기 버튼(`kakaotalk://web/openExternal`)을 보여 주고, 일반 브라우저에서는 안드로이드 "홈 화면에 추가" 큰 버튼 / 아이폰 순서 안내를 띄워요. 링크 클릭만으로 아이콘이 저절로 생기게 하는 건 불가능(폰이 한 번 확인을 물어요). 카톡 미리보기용 og 메타 포함
- **새 노래 자동 등록**: 최근 120일 안에 공식 채널에 올라온 MV·음원 영상 제목에서 곡명을 뽑아 `songs.json` 에 추가해요(`extractSongTitle`, 티저·콘서트·예고 등은 제외, `artist.json` 의 `songs.autoDays` 로 조절, 0 이면 끔). 공식 채널이 MV/음원으로 올리지 않은 곡은 못 잡으니 `npm run add -- song ...` 로 보충
- **새 방송 프로그램**: 방송사 채널 영상은 프로그램 이름을 몰라도 "출연"에 들어가고(기타 출연), 이름을 `artist.json` 의 `programs`/`programAliases` 에 넣으면 프로그램별로 묶여요. 프로그램 이름은 자동 등록하지 않아요(오탐이 많음)
- **검색 노출 막기**: `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">`. (주소를 아는 사람은 누구나 열 수 있어요. 비공개 기능이 아닙니다)
- 아직 안 한 것: 푸시 알림, 팬 제보 폼, 로그인 (아래 "다음 단계")

## 미리보기

```powershell
node tools/serve.mjs 8093
# → http://localhost:8093
```

## 진짜 가수로 바꾸기

1. `site/data/artist.json` 을 채운다
   - `name`, `aliases`(별칭·팬 부르는 이름), `themeColor`
   - `youtube.channels[]`: `id` 는 `UC…` 로 시작하는 채널 ID. 가수 공식 채널은 `official: true`,
     방송사·제작사 채널은 `official: false` (가수 이름이 제목/설명에 있는 영상만 수집)
   - `naver.queries`, `sns[]`(공식 계정 링크), `links.reportForm`(제보 폼 주소), `links.openChat`
2. `npm run clear-demo` — 예시 데이터를 비운다 (한 번만)
3. `npm run config` — 이름·테마색을 index.html / manifest / 아이콘에 반영
4. 곡 목록 입력: `npm run add -- song "곡 제목" --release 2026-03-12 --alias "띄어쓰기없는제목,영문제목"`
   (영상 제목에서 곡을 찾는 기준이라, 별칭을 넉넉히 넣을수록 정확해집니다)
5. `npm run collect` — 영상·뉴스 수집. 유튜브 키가 있으면 처음 한 번 `npm run backfill` 로 공식 채널 전체 업로드를 가져옴

> 유튜브 채널 ID 찾기: 채널 페이지 → 소개 → "채널 공유" → "채널 ID 복사"

## 손으로 채우는 것들 (자동 수집이 못 하는 것)

```powershell
# 스케줄 (시간 미정이면 -)
npm run add -- schedule 2027-01-09 14:00 "새해 팬미팅" "서울 컨벤션홀" --cat 팬미팅 --link https://...
# 빠진 영상 한 개 (제목·채널은 자동으로 가져옴). 분류를 직접 지정할 수도 있음
npm run add -- video https://youtu.be/XXXXXXXXXXX --song s1 --type live --program "불후의 명곡" --date 2026-12-01
# SNS 글 링크 (공개 페이지의 미리보기 정보만 읽음)
npm run add -- sns https://www.instagram.com/p/XXXX/ --date 2026-12-17
```

`site/data/*.json` 은 사람이 직접 열어 고쳐도 됩니다. 영상 분류가 틀리면 `videos-manual.json` 에
`{ "id": "...", "type": "live", "songId": "s3", "program": null }` 처럼 적으면 자동 분류보다 우선합니다.

## 지금 배포된 주소

- 폰에서 열기: https://leejinwookit.github.io/trot-fanhub/ (카톡으로 이 링크를 보내면 돼요)
  - 안드로이드 크롬: 메뉴(⋮) → "홈 화면에 추가" / "앱 설치"
  - 아이폰 사파리: 공유 버튼 → "홈 화면에 추가"
- 저장소: https://github.com/leejinwookit/trot-fanhub (공개)
- 3시간마다 GitHub Actions 가 새 영상을 수집해 사이트를 갱신해요 (`.github/workflows/update.yml`).
- 내가 직접 고친 내용(스케줄 등)을 폰에 반영하려면:

```powershell
npm run deploy -- "일정 추가"   # 커밋 → 받아서 합치기 → 푸시 (1~2분 뒤 반영)
```

- 유튜브 키는 채팅이 아니라 `gh secret set YOUTUBE_API_KEY -R leejinwookit/trot-fanhub` 로 직접 입력하세요.
  (키가 있으면 채널마다 최신 업로드 100개를 API 로 확인하고, 키가 없거나 API 가 실패하면 RSS 최신 15개로 대신해요.)

## 자동 수집 + 배포 (GitHub Pages)

`.github/workflows/update.yml` 이 3시간마다 수집 → 데이터 커밋 → Pages 배포를 합니다.

1. 이 폴더를 GitHub 저장소로 올리고, Settings → Pages → Source 를 **GitHub Actions** 로
2. (선택) Settings → Secrets: `YOUTUBE_API_KEY`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`
   - 키 없이도 채널 RSS 로 최신 영상 15개씩은 계속 쌓입니다 (누적 저장)
   - 네이버 뉴스: 검색 API 가 기존 개발자센터(developers.naver.com)에서 **NAVER API HUB(네이버 클라우드)** 로 이전 중이라 키를 새로 발급받아야 할 수 있음.
     이전 방식은 호출 주소(`naverapihub.apigw.ntruss.com`)와 헤더 이름이 달라서, 키를 발급받은 뒤 `collector/naver.mjs` 를 맞춰야 함 (미확인·미적용)

## 구조

```
site/                 정적 사이트 (이 폴더만 배포됨)
  index.html app.js styles.css sw.js manifest.webmanifest icons/
  data/               artist · schedule · songs · videos · news · sns-posts · videos-manual · meta (.json)
collector/            collect.mjs(자동 수집) add.mjs(수동 추가) youtube/naver/classify/lib
tools/                serve.mjs(미리보기) apply-config.mjs clear-demo.mjs make-icons.mjs
```

## 데이터 출처와 저작권 원칙

- 영상은 **재업로드하지 않고** YouTube 임베드/링크로만 보여 줍니다.
- 기사·SNS 글은 제목과 짧은 요약 + **원문 링크**만 표시합니다. 본문을 복사하지 않습니다.
- 인스타·X·팬카페(네이버/다음)는 공개 API 가 막혀 있거나 유료라 **자동 수집하지 않고** 링크 모음(`add sns`)과 팬 제보로 채웁니다.
  로그인 우회나 크롤링은 약관 위반 위험이 커서 일부러 넣지 않았습니다.
- 푸터에 "비공식 팬 서비스 / 저작권은 원작자에게" 문구가 들어 있습니다. 소속사가 요청하면 해당 항목을 바로 내릴 수 있게 운영하세요.

## 다음 단계 (제안)

1. **제보 폼** — 구글 폼(일정/글/영상 제보)을 만들고 `links.reportForm` 에 주소만 넣으면 버튼이 활성화됨
2. **푸시 알림** — "내일 콘서트", "새 영상" 알림. PWA 푸시는 서버가 필요해서 별도 작업(예: Firebase)
3. **일정 자동 추출** — 공식 공지·팬카페 글에서 날짜를 뽑는 반자동 흐름 (사람이 승인)
4. **곡 자동 발견** — 공식 채널 MV 제목에서 곡 목록을 먼저 제안
