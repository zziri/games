# 공튀기기 안드로이드 앱

웹 공튀기기를 앱 안에 넣어 WebView로 띄우는 앱.

- 게임 코드(`engine.js`, `levels.js`, `app.js`, `skins/`)는 `app/src/main/assets/game/bound`에 들어 있다.
- 앱 화면은 `app/src/main/assets/index.html`. `app.js`가 찾는 요소 id가 모두 있어야 한다.
- 폰트(Pretendard, Orbitron, OFL)는 `assets/fonts`에 들어 있어 오프라인에서도 동작한다.
- 타이틀의 "오픈소스 라이선스"는 `assets/licenses`와 `assets/fonts`의 라이선스 파일을 보여 준다. 의존성이 바뀌면 `THIRD-PARTY-NOTICES.txt`도 고친다.

## 빌드

```sh
cd bound
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Android Studio로 `bound`를 열어도 된다.
