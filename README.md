# IRON LOG · v1.0

개인 운동 기록용 PWA. HTML/CSS/JavaScript, IndexedDB, Supabase Data API/PostgreSQL. AI API 필요 없음.

## GitHub Pages
1. 공개 GitHub 저장소에 이 압축의 **내용물**을 업로드합니다. 개인 seed JSON, DB 비밀번호, secret/service_role 키는 절대 업로드하지 않습니다.
2. Settings → Pages → Build and deployment → Deploy from a branch → main / (root) → Save.
3. 생성된 HTTPS 주소에서 실행합니다. Android Chrome 메뉴의 ‘홈 화면에 추가/앱 설치’를 이용합니다.

## Supabase
1. SQL Editor에서 `supabase-schema.sql`을 실행합니다.
2. Authentication에서 이메일/비밀번호를 쓸 앱 사용자 한 명을 생성합니다. 직접 활성화된 계정을 만든 뒤 공개 신규 가입을 비활성화합니다.
3. 프로젝트 URL, 공개 Publishable key(구 anon key도 가능)를 앱 설정에 입력합니다. DB 관리자 비밀번호나 secret/service_role 키는 금지입니다.
4. 앱 사용자 이메일/비밀번호로 앱에 로그인합니다. 초기 기록을 불러올 기기에서 먼저 개인 seed JSON을 가져오고 클라우드 연결을 승인합니다. 다른 기기는 같은 사용자로 로그인하고 클라우드 기록을 복원합니다.

## 데이터
- 현재 스키마는 한 사용자당 JSONB 기록 스냅샷 한 행 + revision으로 관리하며, SQL로 세트별 조회가 가능한 security_invoker 뷰를 둡니다. 계정 소유자만 접근하도록 RLS를 사용합니다.
- 앱은 입력 즉시 기기에 저장하고, 연결 시 변경 내용을 자동 전송합니다. 동시 수정 충돌 시 자동 덮어쓰지 않습니다. 두 기기에서 같은 운동을 동시에 기록하지 않는 것을 권합니다.
- 오프라인 사용은 HTTPS에서 최초 온라인 로딩과 서비스 워커 캐시 형성이 완료된 뒤 가능합니다. 브라우저 데이터 삭제/기기 변경 전 JSON 백업을 권장합니다.
- 로그아웃해도 이 기기의 로컬 운동 기록은 남습니다. 공용 PC에는 사용하지 않는 것이 좋습니다.
- 원본 운동 순서를 아는 경우만 비교합니다. 종목별 중량 증가 단위는 실제 머신에 맞게 설정하세요. 운동량·순서·피로 등은 단순 규칙으로만 추정하며 통증 및 개인 상태는 별도 판단해야 합니다.
- 기존 PR은 알려진 기록 범위에서 보존하고 새로운 기록은 같은 첫 중량별로 저장합니다. PREV는 가슴/어깨를 포함한 운동일 구분별로 갱신합니다. 새로운 세션은 자동 저장됩니다.
- 규칙은 설정에서 변경 가능. 증량 기준 반복수 예외(케이블 사래레 25회 등)는 종목 설정에서 변경.
- 백업은 JSON, 분석 전달은 텍스트 복사/다운로드.

## 로컬 테스트
정적 HTTP 서버에서 실행(파일을 직접 더블클릭하는 file:// 방식은 모듈/PWA 제약으로 비추천).
`python -m http.server 8000`
`npm test`는 핵심 로직 단위 테스트입니다.
