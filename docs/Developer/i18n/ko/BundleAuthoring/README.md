# 번들 개발자를 위한 Site API

공개 계약인 `@kawaikara/site-api`로 설치 가능한 `.kawai` Bundle을 만듭니다. Kawaikara 앱 내부 코드를 수정할 필요는 없습니다.

**기준:** 이 가이드를 포함한 App 3.0 개발 스냅샷이며, manifest의 `schemaVersion`과 `apiVersion`은 모두 `1`입니다. 테스트할 앱에 맞는 문서 버전을 선택하세요. 패키지 버전이나 `apiVersion`이 같아도 이전 앱에 모든 예제 API가 있다는 뜻은 아닙니다.

[English](../../../BundleAuthoring/README.md)

## 만들려는 기능에 맞는 시작점

```mermaid
flowchart TB
    A["무엇을 만들까요?"] --> B["새 사이트·메뉴 항목"]
    A --> C["기존 사이트에 선택 기능"]
    B --> D["Provider를 포함하는 Bundle"]
    C --> E["Plugin만 포함하는 Bundle"]
    D --> F["공개 Site API로 연동"]
    E --> F
```

| 목표                               | 따라 할 예제                                      |
| ---------------------------------- | ------------------------------------------------- |
| 새 사이트 열기                     | [첫 Bundle 만들기](1.FirstBundle.md)              |
| 다른 Bundle의 Provider에 기능 추가 | [Plugin만 포함하는 Bundle](6.PluginOnlyBundle.md) |
| 언제 등록·실행·정리하는지 이해하기 | [생명주기 다이어그램](5.Lifecycle.md)             |

## 읽는 순서

1. [첫 Bundle 만들기](1.FirstBundle.md): 템플릿, API 패키지 선택, manifest, 빌드와 로컬 실행.
2. [페이지 스크립트와 설정](2.PageAndSettings.md): 실행 환경, 주입, 설정과 자원 정리.
3. [Plugin과 재생 제어](3.PluginsAndPlayback.md): 선택 기능, action, TAB, Space와 PiP.
4. [테스트와 배포](4.TestingAndRelease.md): 디버깅, 검증, 배포와 웹 문서 게시.
5. [Provider와 페이지 생명주기](5.Lifecycle.md): 호출 순서, 반복 실행, 실패와 자원 정리.

## 어떤 단위로 만들까?

| 단위     | 개발자가 구현하는 것                 | Kawaikara가 제공하는 것                |
| -------- | ------------------------------------ | -------------------------------------- |
| Bundle   | 배포 파일, 식별자, 버전과 권한 범위  | 설치, 검증과 업데이트 처리             |
| Provider | 사이트 주소, 페이지 동작과 재생 정책 | Viewer, 설정 UI, 프로필, 메뉴와 PiP 창 |
| Plugin   | Provider에 붙는 선택적 기능          | 활성화, 설정, action과 자원 해제       |

Bundle에는 Provider 또는 루트 Plugin이 하나 이상 필요합니다. Plugin만 넣은 Bundle도 다른 Bundle의 Provider에 기능을 추가할 수 있습니다. Plugin은 Provider 아래 또는 Bundle 루트에 두며 루트 Plugin은 대상 Provider ID를 지정할 수 있습니다. Electron을 임의로 확장하는 구조가 아니므로 앱 내부 모듈, 비공개 IPC, Electron 창 직접 조작 대신 공개 API를 사용하세요.

## 작업별 API 찾기

| 하고 싶은 일            | 시작할 API                                                           |
| ----------------------- | -------------------------------------------------------------------- |
| 사이트 열기             | `AbstractUrlProvider`, `context.viewer.loadURL`                      |
| 페이지 DOM 읽기·수정    | `context.page`, `serializePageInjectionWithOptions`                  |
| 설정 추가               | `@provider({ settings })`, `onSettingsChanged`                       |
| 선택적 기능 추가        | `@plugin`, `AbstractPlugin`                                          |
| UI 동작 연결            | `context.actions.createUrl`, `onAction`, Plugin의 `actions.register` |
| 재생 키보드 정책 선택   | `getTabNavigationPolicy`, `getSpaceKeyAction`                        |
| PiP 제한·자막 조정      | `allowPictureInPicture`, `createPictureInPictureSubtitleController`  |
| 외부 브라우저 로그인    | `context.externalBrowser.login`                                      |
| 타입이 있는 서비스 공유 | `defineCapability`, `context.capabilities`                           |

정확한 시그니처는 [Site API 레퍼런스](../../../../../packages/site-api)를 확인하세요. 나머지 계약은 [Provider 가이드](../../../Plugins/2.Provider.md)와 [Bundle 구조](../../../Architecture/5.Bundle.md)를 참고하세요. 이 튜토리얼은 개발 흐름을 다루며, 모든 Provider에서 모든 선택 API를 사용할 수 있다는 의미는 아닙니다.

- [Keyboard shortcuts / 키보드 단축키](7.Shortcuts.md): OS mapping, overrides, dispatch and Fn limitations.
