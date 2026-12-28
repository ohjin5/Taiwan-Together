# Taiwan Together

두 사람의 2026년 12월 30일~2027년 1월 2일 타이베이 여행을 위한 모바일 웹앱입니다. Next.js App Router, TypeScript, React, Tailwind CSS, Supabase로 구성했습니다.

## 1. 내 PC에서 열기

Node.js 24 LTS와 pnpm 11을 준비하세요. Windows에서는 압축을 풀고 package.json이 보이는 폴더에서 터미널을 여세요.

```sh
npm install --global pnpm@11
pnpm install --frozen-lockfile
pnpm dev
```

[브라우저에서 앱 열기](http://localhost:3000). 첫 실행 시 환경변수가 비어 있으면 예시 캐릭터 2명이 있는 **체험 모드**로 열립니다. 상단 톱니바퀴에서 체험 사용자를 바꿀 수 있습니다. 이 모드의 수정 내용은 해당 브라우저에만 남으며 실제 여행방으로 이관되지 않습니다. 비공개 예약번호 등은 새로고침 시 지워지고 파일 업로드는 Supabase 연결 후 사용할 수 있습니다. 체험 데이터를 초기화하려면 해당 사이트의 저장 데이터만 지우세요.

두 휴대폰에서 같이 쓰려면 아래 2~5단계를 완료하세요. 운영 모드에서는 Supabase가 원본을 관리합니다. 예산 300만 원과 1 TWD당 44원은 수정 가능한 예시입니다. 여행 설정 → 예산 · 환율 설정에서 실제 값을 지정하세요.

## 2. Supabase 준비

1. [Supabase](https://supabase.com/dashboard)에서 새 프로젝트를 만들고 데이터베이스 비밀번호를 안전하게 보관하세요. 기존 테이블과 이름이 충돌하지 않도록 새 프로젝트 사용을 권장합니다.
2. SQL Editor에서 [첫 마이그레이션](supabase/migrations/001_trip.sql) 내용을 한 번 실행하세요. 다음으로 [초기 데이터](supabase/seed.sql) 전체를 실행하세요. 두 파일의 순서가 중요합니다. 첫 파일에서 테이블, 멤버 전용 조회 정책, RPC, Realtime 발행과 비공개 파일 버킷을 설정합니다. 둘째 파일은 여행방을 만들 때 한 번 복사할 템플릿입니다. 빈 방마다 비용을 따로 입력할 필요가 없습니다.
3. Auth에서 이메일 로그인을 활성화하세요. Site URL을 개발 중에는 `http://localhost:3000`으로 지정하고 Redirect URLs에도 같은 주소를 추가하세요. 배포 후에는 실제 HTTPS 주소로 Site URL을 바꾸고 해당 주소를 Redirect URLs에 추가하세요. 기본 이메일 매직 링크 템플릿을 사용합니다. Supabase 기본 발신 서비스의 수신자 제한에 걸리면 두 이메일로 보낼 수 있는 SMTP를 연결하세요.
4. 프로젝트 Connect 또는 API 설정에서 Project URL과 Publishable key를 확인하세요. 서버 전용 키 또는 service_role 값은 사용하지 않습니다. 프로젝트 폴더 안에 .env.example을 복사하여 .env.local로 저장하세요.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://프로젝트ID.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_발급받은값
```

5. 개발 서버를 재시작하세요. 이메일 로그인 화면이 표시돼야 합니다. Realtime의 supabase_realtime publication에 public.trips가 포함됐는지, Storage에서 trip-private이 private인지 확인하세요. 실제 예약번호는 로그인 후 예약 정보 창에서만 입력하세요.
6. 프로젝트에서 SQL을 기존에 적용한 상태라면 변경된 초기 데이터만 `seed.sql`로 갱신할 수 있습니다. 이미 생성된 방의 일정은 유지됩니다. 운영 DB의 스키마 변경은 새 번호의 마이그레이션을 작성해 적용하세요.

## 3. GitHub 저장소

GitHub에서 파일을 추가하지 않은 비공개 저장소를 하나 만드세요. 압축을 푼 폴더에서 아래를 순서대로 실행하세요. 마지막 두 줄에서 본인의 저장소 주소를 사용합니다.

```sh
git init -b main
git add .
git status --short
git commit -m "Build Taiwan Together"
git remote add origin https://github.com/OWNER/taiwan-together.git
git push -u origin main
```

.gitignore는 .env.local, .next, node_modules, Vercel 설정을 제외합니다. 공개 프로젝트에는 여행지와 사전 결제 금액이 포함된 초기 데이터가 노출될 수 있습니다. 비밀번호와 실제 예약번호는 코드나 초기 SQL에 넣지 마세요.

## 4. Vercel 및 설치

1. [Vercel의 새 프로젝트](https://vercel.com/new)에서 저장소를 가져옵니다. Root Directory에 package.json이 있는지 확인하세요. Framework Preset은 Next.js, Node.js는 24.x입니다. 잠금 파일은 pnpm-lock.yaml입니다.
2. Environment Variables에 2단계의 NEXT_PUBLIC 변수 2개를 Production에 입력한 뒤 Deploy를 누릅니다. 환경변수는 빌드 시 반영되므로 나중에 변경하면 다시 배포합니다. 테스트용 Preview는 별도 Supabase 프로젝트로 분리할 수 있습니다.
3. 배포된 HTTPS 주소를 Supabase의 인증 URL에 등록합니다. 메일의 링크가 배포된 도메인으로 돌아오는지 확인합니다. 실제 로그인 전 로컬에서 체험했다면 두 모드의 저장소는 독립적입니다.
4. iPhone은 Safari에서 공유 → 홈 화면에 추가, Android는 Chrome에서 앱 설치 또는 홈 화면에 추가를 선택합니다. 처음에는 인터넷에 연결된 상태에서 여행방과 필요한 사진을 열어 두세요. PWA는 프로덕션 빌드에서 활성화됩니다.
5. 여행방을 열고 비행기 모드로 전환하면 읽기 전용 알림이 표시됩니다. 연결이 돌아오면 다시 조회합니다. 로그아웃하면 그 기기의 방 캐시가 제거됩니다.

## 5. 두 사람의 시작 순서

- A가 새 여행방 만들기 → 이메일로 로그인 링크 받기 → 메일 열기 → 닉네임과 동물 선택 → 함께 시작하기를 누릅니다.
- A가 첫 화면의 초대 버튼 또는 설정 → 메이트 초대하기에서 일회용 링크를 공유하거나 코드를 복사합니다. 방장이 재발급하면 이전 코드는 즉시 만료됩니다. 한 코드는 24시간 유효합니다.
- B가 별도 계정으로 초대 링크를 열고 메일 로그인 후 초대받은 방 참여를 선택합니다. 기기나 메일 앱에서 브라우저가 바뀌면 전달받은 코드를 붙여넣으세요. 초대 코드는 이메일 확인용 링크와 별개입니다.
- 한 계정은 여행방 한 곳에만 참여합니다. 방당 슬롯은 A와 B 두 개입니다. 첫 화면에 두 닉네임이 보이면 각자 같은 날짜의 코디를 선택해 보세요.
- 일정의 화살표 또는 드래그로 순서를 바꿀 수 있습니다. 체크는 두 기기에 반영됩니다. 공동 준비물은 함께 편집하고 개인 준비물은 소유자가 관리합니다. 가계부와 예약, 사진은 두 여행자에게 공유됩니다.

## 6. 여행 데이터 사용법

- 출국과 귀국 항공권, 숙박비의 최초 합계는 1,632,953원입니다. 결제자는 미지정입니다. 예약과 가계부의 같은 ID가 지출 한 건을 가리킵니다. 가계부에서 사전 지출 세 건을 열어 결제자와 분담 기준을 지정하세요. 전체 합계는 개인경비를 포함하며 이체액은 공동경비만 반영합니다.
- 결제자가 미정인 지출은 총지출에 들어가고 정산에서는 대기합니다. 미지정 금액이 있으면 송금 완료를 확정할 수 없습니다. 부담 기준은 A의 퍼센트 또는 원화 고정액입니다. 반올림 후 남은 원화는 B에게 배분합니다. 기본 환율을 수정해도 각 거래의 저장 환율은 유지됩니다.
- 일정은 출도착 공항의 현지 시간을 사용합니다. 새해 자정 직후의 불꽃과 귀가는 12월 31일 저녁에 이어서 읽도록 DAY 2 끝에 두었습니다. 체크인, 불꽃 관람 위치, 투어 시간, 항공편명 및 특별 영업은 예약서와 당일 공지를 우선하세요.
- 사진은 비공개 버킷에 저장하며 업로드할 이미지는 최장 변 1800px 이하의 JPEG로 변환합니다. 8MB 이하 파일을 사용하세요. 예약에는 PDF도 허용합니다. 메이트에게 보이는 정보입니다. 5분간 유효한 열람 링크를 발급합니다. 원본 교체나 DB 저장 실패 시 연결이 끊긴 파일은 Storage에 남을 수 있어 백업 후 확인해서 정리하세요.
- 음식 26종의 지도와 길찾기는 구글 지도에서 열립니다. 메뉴별 가격은 계획용 추정치입니다. [여행 정보 조사 메모](TRAVEL.md)와 앱 하단 출처를 참고하세요.

## 7. 검증

```sh
pnpm test
pnpm build
pnpm start
```

- tests/seed.mjs는 seed SQL과 앱의 초기 데이터 일치 및 음식·장소 이미지 경로를 검사합니다. lib/seed.ts, lib/model.ts, lib/food.ts의 기본값을 바꾸면 `pnpm seed`로 SQL을 다시 만드세요.
- tests/db.test.mjs는 PGlite의 PostgreSQL에 실제 마이그레이션과 seed를 적용합니다. Auth UID, 인증 역할과 Storage용 최소 스키마를 만들고 SQL 정책을 실행합니다. 방장 A의 초대 재발급, B의 참여·금액 수정, C의 초대 재사용·조회·수정·파일 접근 차단, 개인 코디 및 준비물 소유권, 충돌과 트랜잭션 취소를 확인합니다.
- tests/money.test.mjs는 기본 비용, 10만 원과 4만 원의 정산, 개인 지출, 고정 환율 및 분할 계산을 검사합니다.

### 배포 후 두 휴대폰 점검

1. A와 B가 다른 메일 주소로 같은 방에 들어갑니다. 양쪽에서 초대 코드가 사라지는지 확인합니다.
2. A가 일정을 편집한 뒤 B 화면에 자동 반영되는지 봅니다. B는 공동 준비물 하나를 완료하고 A 화면에 B의 캐릭터가 표시되는지 확인합니다. A의 개인 준비물이나 개인 코디는 B가 수정할 수 없어야 합니다.
3. A와 B가 동일 항목 편집창을 열고 한 명이 먼저 저장합니다. 다른 사람은 최신 데이터 확인 안내를 받은 다음 다시 열어 저장합니다. 각 쓰기는 방 버전을 비교하고 한 트랜잭션으로 커밋합니다. 데이터가 변경되면 Realtime이 알려 주고 두 휴대폰은 최신 상태를 다시 읽습니다. 연결 복구, 화면 복귀 및 30초마다 보조 조회합니다.
4. 더미 사진 한 장을 업로드하고 상대방의 열람을 확인합니다. Supabase 비공개 버킷의 원본 주소를 로그아웃 상태로 열었을 때 내용이 반환되면 안 됩니다. 서명된 주소는 유효시간 동안 소지자가 볼 수 있습니다.
5. 다른 브라우저 C에서 이미 사용한 초대 코드로 참여가 거절되는지 확인합니다. 앱에서 별도의 방을 만든 후 C에게 A/B의 여행 정보가 표시되지 않아야 합니다.
6. 먼저 체험 모드에서 테스트할 때는 설정에서 체험 사용자를 전환하세요. 체험 데이터는 같은 브라우저에서만 공유됩니다.

## 8. 운영과 백업

- 가계부 아래 CSV 또는 JSON 저장을 누르세요. CSV는 UTF-8 BOM과 인용부호를 사용합니다. Google Sheets → 파일 → 가져오기 → 업로드 → 새 시트에 삽입을 선택하세요. 원화 금액과 두 사람의 최종 부담액을 포함합니다. 내보낸 파일은 여행방과 별도로 보관하세요.
- 전체 복원에는 Supabase DB와 Storage 파일이 모두 필요합니다. Supabase의 Database Backups에서 사용 가능한 복구 지점을 확인하거나 별도 관리 환경에서 Supabase CLI로 `supabase db dump --linked --schema public --data-only --use-copy -f trip-data.sql`을 실행하세요. Auth 사용자의 UUID 매핑, 마이그레이션과 seed도 보관합니다. 접속 비밀번호와 덤프 파일은 저장소 외부에 두세요. SQL 덤프는 DB 백업이며 파일 원본은 별개입니다.
- Supabase의 정식 복원 기능을 사용할 때는 격리된 복원 프로젝트에서 먼저 검증하세요. 수동 복구 시에는 인증 사용자 UUID와 프로필 관계를 일치시키고 마이그레이션 → seed → 저장 데이터 순으로 복구합니다. 실제 데이터를 기존 기본 데이터 위에 중복해서 넣지 않도록 빈 환경에서 진행하세요. Auth 사용자가 바뀌었다면 profiles, trip_members 및 참조하는 UUID를 함께 매핑해야 합니다.
- 첨부는 Storage의 trip-private에서 방 UUID/업로더 UUID/파일명 경로를 유지해 별도 보관하고 같은 경로로 복구합니다. 복구 후 두 사용자, 체크 완료 상태, 예약 세 건과 가계부 합계, 첨부 열람을 대조하세요.
- 서버 함수는 인증 UID에서 멤버 자격을 검사합니다. 클라이언트는 직접 쓰기 대신 RPC를 사용하며 방의 revision으로 동시 변경을 감지합니다. 체크리스트, 음식 로그 등은 테이블별 공통 PK와 데이터 JSONB를 사용합니다. 같은 저장 주기를 공유하는 코디 레이어, 첨부, 분담 입력과 분류는 security_invoker 뷰로 조회합니다. 사진과 비공개 예약정보는 방의 두 사람만 볼 수 있으며 개인 준비물은 멤버끼리 열람할 수 있고 본인만 수정합니다.
- 오프라인 캐시는 기기의 로그인 사용자 ID와 방 ID로 구분합니다. 예약번호, 항공편명, 메모, 외부 링크와 첨부파일 키는 캐시에서 제거됩니다. 서비스 워커는 공개 화면과 정적 리소스만 캐시합니다. 공유 기기 사용 후에는 설정 화면에서 로그아웃하세요.
- 기본 데이터의 지출과 예약을 다시 넣고 싶다면 기존 방을 덮어쓰기 전에 백업하세요. CSV와 JSON은 경비 보관용이며 전체 방을 자동 복구하는 파일은 아닙니다.

## 참고 문서

- [Supabase Auth 이메일 로그인](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [인증 URL](https://supabase.com/docs/guides/auth/redirect-urls) · [메일 발송 설정](https://supabase.com/docs/guides/auth/auth-smtp)
- [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) · [Storage 권한](https://supabase.com/docs/guides/storage/security/access-control) · [DB 백업](https://supabase.com/docs/guides/platform/backups)
- [GitHub 저장소에 기존 코드 올리기](https://docs.github.com/ko/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) · [Vercel 환경변수](https://vercel.com/docs/environment-variables) · [Next.js PWA](https://nextjs.org/docs/app/guides/progressive-web-apps)
