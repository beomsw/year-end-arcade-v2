# 송년회 아케이드 Render 배포 안내

## 배포
1. 이 폴더의 파일을 GitHub **비공개 저장소** 루트에 업로드합니다. `public`, `vendor/QRCode` 폴더 구조를 유지합니다.
2. Render 대시보드에서 **New > Blueprint**를 선택하고 저장소를 연결합니다. `render.yaml` 설정으로 Node 웹 서비스를 생성합니다. Starter는 유료 플랜입니다.
3. 배포 후 Render 서비스의 **Environment**에서 `HOST_KEY` 값을 확인하고 안전하게 보관합니다. `HOST_KEY`를 바꾸면 기존 사회자 링크는 무효가 됩니다.
4. 공개 주소가 `https://YOUR-SERVICE.onrender.com`라면 사회자 주소는 `https://YOUR-SERVICE.onrender.com/host?key=HOST_KEY` 입니다. 이 주소는 **참가자에게 공유하지 마세요**. 참가자는 `https://YOUR-SERVICE.onrender.com/play` 또는 사회자 화면 QR로 접속합니다.
5. 필요하다면 환경변수 `PUBLIC_URL=https://YOUR-SERVICE.onrender.com`을 설정합니다(끝의 / 제외).

## 점검
- `/api/state` JSON 응답, `/api/qr.svg` QR 표시, `/rope_friend_0.png` 및 `/rope_wait_finance.png` 이미지 표시
- 모바일 LTE/5G로 `/play` 접속 후 이름/팀 등록, 사회자 화면의 인원 반영
- 박터트리기 시작/대기, 줄넘기 PASS/MISS, 돛단배 레이스 점수 갱신

## 운영 주의
- 현재 참가자와 게임 점수는 **서버 메모리**에 저장됩니다. 재시작/재배포 시 초기화됩니다. 행사 중 자동 배포는 피하세요.
- 이 앱은 단일 Node 프로세스에서만 일관된 상태를 유지합니다. 인스턴스를 여러 개로 늘리지 마세요.
- 사회자 인증은 URL의 비밀 키 방식입니다. URL 유출/브라우저 기록/스크린샷에 주의하세요. 대외 공개 행사는 별도의 인증과 요청 제한을 권장합니다.
- 실제 원격 스마트폰 통합 테스트는 배포 후 진행해야 합니다.
