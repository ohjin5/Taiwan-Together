# Geoapify 설정 · Trip Together v2.9

## 1. API 키 발급

1. [Geoapify MyProjects](https://myprojects.geoapify.com/)에서 회원가입하고 로그인합니다.
2. 프로젝트 만들기(Create a project)를 눌러 Trip Together라는 이름으로 프로젝트를 만듭니다.
3. 프로젝트의 API keys 메뉴에서 기존 키를 복사하거나 브라우저용 키를 새로 생성합니다. 별도 Google Cloud 프로젝트나 결제 카드가 필요하지 않습니다.

## 2. 허용 주소 설정

[키 관리 안내](https://myprojects.geoapify.com/help/api-keys/)에서 Allowed HTTP referrers를 확인하고 배포한 웹사이트 주소를 허용합니다. 실제 호스트 이름으로 바꾸세요.

- 운영 사이트 예시 — https://my-trip.vercel.app/*
- 별도 도메인 예시 — https://travel.example.com/*
- 로컬 개발 예시 — http://localhost:3000/*

필요한 도메인만 허용하세요. 모든 Vercel 도메인을 열지 마세요. Preview 도메인은 운영 주소와 다를 수 있습니다. Allowed origins 방식이라면 경로 없이 https://my-trip.vercel.app 형태를 사용합니다. CORS 설정만으로 키 사용을 제한할 수는 없습니다.

## 3. Vercel

프로젝트 → Settings → Environment Variables에서 NEXT_PUBLIC_GEOAPIFY_API_KEY를 새로 만듭니다. Value에는 키 문자열만 따옴표 없이 붙여넣습니다. Production을 선택해 저장하고, 필요한 경우 Preview도 설정합니다. 기존 NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_REGISTER_ANON_KEY는 유지하세요.

Deployments에서 v2.9 커밋을 다시 배포합니다. 로컬은 .env.local에 같은 설정을 넣고 개발 서버를 다시 시작합니다. 이 키는 브라우저에 공개되므로 반드시 도메인을 제한하세요.

## 4. 확인과 비용

- 여행방 → 일정 → 날짜 선택 → 지도 열기에서 배경과 번호 마커를 확인합니다. 스크랩북 → 스크랩 추가에서 도시와 장소를 입력하고 검색 결과를 선택해 좌표가 채워지는지도 확인하세요.
- 실제 경로 조회 버튼이 없으면 환경변수 이름, 배포 환경, 재배포 여부를 확인합니다. 지도가 비어 있으면 실제 접속 호스트, 키 제한, 사용량과 브라우저 확장 프로그램을 확인하세요.
- [무료 플랜](https://www.geoapify.com/pricing/)은 하루 3,000크레딧, 기본 초당 5회 요청 기준입니다. 여러 사용자가 같은 프로젝트 한도를 공유합니다. 지도 한 화면에도 여러 타일이 필요합니다. 주소 검색은 별도 요청으로 계산됩니다. 날짜별로 열고 자주 쓰는 장소는 정확한 좌표를 선택해 저장하면 반복 조회를 줄일 수 있습니다.
- 키가 없어도 스크랩북, Google 지도 링크 분석, 좌표 직접 입력, 외부 Google 지도 열기와 길찾기는 가능합니다. Google 평점·사진·리뷰를 앱에 복제하지 않습니다.

[지도와 동선 최적화 안내](TRAVEL.md)
