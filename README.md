# 반편성 프로 (Class Pro)

동학년 선생님끼리 쓰는 초등학교 반 편성 도우미입니다. 설치 없이 주소로 여는 웹앱이며, PC용 실행 파일(v0.4.2)은 [Releases](https://github.com/heatlove-1/ClassPro/releases)에 있습니다.

**주소: https://heatlove-1.github.io/ClassPro/**
제작: SmartVibe

## 하는 일

1. 명렬표(엑셀·CSV·붙여넣기)를 넣고 학생 특성, 분리·쌍둥이·무리·친한 친구를 표시합니다.
2. 담임별로 입력한 파일을 한꺼번에 합칩니다.
3. 자동 편성으로 후보 3개를 만들고, 끌어 옮기기·맞바꾸기 추천·조금만 다듬기로 손봅니다.
4. 명단, 안내표, 안내 쪽지를 인쇄하고 엑셀·나이스 양식·학교 한글(HWPX) 양식에 채웁니다.

## 학생 자료

- 자료를 보낼 서버가 없습니다. `index.html`의 보안 정책(`connect-src 'none'`)으로 페이지의 외부 통신을 막아 두었습니다.
- `.cpro` 파일과 브라우저 임시 보관은 학년 비밀번호로 암호화합니다(scrypt, AES-256-GCM). PC용 v0.4.2와 같은 형식이라 서로 열립니다.
- **이 저장소는 공개입니다. 학생 명단이나 `.cpro` 파일을 올리지 마세요.** (`.gitignore`로도 막아 두었습니다)

## 파일

- `engine.js` 편성·균형표·번호·병합 계산 / `files.js` 암호화·엑셀·한글 파일 / `app.js` 화면 동작 / `app.css` 모양 / `sw.js` 오프라인 열기
- 고친 뒤에는 `index.html`과 `sw.js`의 `?v=` 숫자를 함께 올려 주세요.
- 라이브러리: SheetJS(Apache-2.0), fflate·noble-hashes(MIT) / 글꼴: Pretendard(OFL, `fonts` 폴더 참고)
