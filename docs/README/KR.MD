# *KAWAIKARA*

<p align="center">
  <a href="../../README.MD"><img alt="English" src="https://img.shields.io/badge/Language-English-2563EB?style=for-the-badge"></a>
  <a href="./KR.MD"><img alt="한국어" src="https://img.shields.io/badge/언어-한국어-EA580C?style=for-the-badge"></a>
  <a href="./JP.MD"><img alt="日本語" src="https://img.shields.io/badge/言語-日本語-DC2626?style=for-the-badge"></a>
</p>

<p align="center">
  <img src="../../imgs/kawaikara_banner_title3.png" />
</p>
<p align="center">
<strong>KAWAIKARA</strong> 는
<strong>Electron</strong> 기반의
<strong>OTT 뷰어</strong>입니다.
</p>




<!-- Badges  -->
![Windows Support](https://img.shields.io/badge/Windows-Supported-0078D4?style=flat&logo=windows)
![macOS Support](https://img.shields.io/badge/macOS-Supported-0078D4?style=flat&logo=apple)
[![](https://dcbadge.vercel.app/api/server/JJs974BX45?style=flat)](https://discord.gg/JJs974BX45)



<!-- Download Badges -->
[![GitHub release](https://img.shields.io/github/release/fabyday/kawaikara.svg?logo=github)](https://github.com/fabyday/kawaikara/releases/2.1.2)
[![GitHub downloads](https://img.shields.io/github/downloads/fabyday/kawaikara/latest/total.svg?logo=github)](https://github.com/fabyday/kawaikara/releases/latest)
[![GitHub downloads](https://img.shields.io/github/downloads/fabyday/kawaikara/total.svg?logo=github)](https://github.com/fabyday/kawaikara/releases)


<!-- Build Status Badges -->

![build](https://github.com/fabyday/kawaikara/actions/workflows/publish.yaml/badge.svg)
![build](https://github.com/fabyday/kawaikara/actions/workflows/build-dev-branch.yaml/badge.svg)

<!-- Badge End -->

<!-- Intorudction Start -->
저는 Discord에서 화면을 공유하며 친구들과 함께 영상을 보는 것을 좋아합니다. Discord의 방송 기능은 잘 작동하지만 몇 가지 제약이 있습니다. Discord는 하나의 애플리케이션 창을 캡처하며, 많은 스트리밍 서비스는 DRM을 사용합니다.

브라우저에서 스트리밍 서비스를 직접 시청할 수도 있지만, 브라우저 UI는 화면 공간을 많이 차지합니다. 제가 원하는 것은 완전한 전체화면이 아니라 주소창, 스크롤바, 탭 같은 UI 없이 콘텐츠만 보여주는 화면입니다.

그래서 OTT와 스트리밍 콘텐츠에 꼭 맞는 뷰어, Kawaikara를 만들기 시작했습니다.

Kawaikara는 이제 단순한 OTT 뷰어를 넘어, 로컬 영상 재생, Discord 화면 공유, 브라우저 연동, 확장 가능한 Bundle·Plugin 시스템을 갖춘 유연한 미디어 플랫폼으로 발전하고 있습니다. 불필요한 요소 없이 콘텐츠에 집중한다는 처음의 목표는 그대로입니다.

<p align="center">
  <img src="../../imgs/v3Example0.png" />
  <img src="../../imgs/v3Example1.png" />
</p>

<!-- Intorudction End -->
## 주요 기능
- **콘텐츠에 집중하는 OTT 시청**
- **Discord에 적합한 화면 공유**
- **로컬 영상 재생**
- **확장 가능한 Bundle·Plugin 시스템**
- **크로스 플랫폼 지원** (Windows / macOS)
- **브라우저 연동** — Kawaikara 프로토콜 및 Chrome / Firefox 확장 프로그램
## 배포 채널

각 채널은 독립적으로 설치되고 업데이트됩니다. 앱 식별자, 업데이트 피드, Chromium 세션 데이터, Bundle, 설정, 영상 라이브러리 기록이 분리되므로 Stable, Staging, Nightly를 함께 설치할 수 있습니다.

| 채널 | 용도 | 다운로드 |
| --- | --- | --- |
| **Stable** | 가장 보수적인 업데이트 주기를 따르는 권장 정식 빌드입니다. | [Stable 다운로드](https://github.com/fabyday/kawaikara/releases/latest) |
| **Staging (Beta)** | Stable에 반영하기 전 변경사항을 검증하도록 수동 승격한 베타 빌드입니다. | [Staging 다운로드](https://github.com/Kawaikara/kawaikara-staging/releases/latest) |
| **Nightly** | `dev`에서 자동 생성되는 개발 빌드입니다. 최신 기능을 제공하지만 변경에 따른 위험이 가장 높습니다. | [Nightly 다운로드](https://github.com/Kawaikara/kawaikara-nightly/releases/latest) |

### Mac 사용자 안내


#### [Mac 설치 가이드](https://github.com/Kawaikara/install-mac)
```
curl -fsSL https://raw.githubusercontent.com/Kawaikara/install-mac/main/install.sh | sh
```




### 자세한 내용은 프로젝트 홈페이지를 확인하세요

[![](https://img.shields.io/badge/kawaikara-webpage-blue?style=for-the-badge&labelColor=gray)](https://kawaikara.faby.day)
### 관련 프로젝트

#### [KawaiDownloader](https://github.com/fabyday/yt-downloader)

* 독립 실행형 KAWAI 영상 다운로더
* 간단하고 직관적인 사용법
* 확장성과 다양한 활용

#### [Kawaikara Web Extension](https://github.com/Kawaikara/KawaikaraWebExtension) [ Chrome | Firefox ]

* 웹사이트를 **Kawaikara**에서 바로 열기
* 친구들과 간편하게 링크 공유


## [문서](../INDEX.MD)

## 기여하기

개발 환경, 검증 방법, PR 작성 기준은 [기여 가이드](../CONTRIBUTING.ko.md)를
참고하세요. 개발 기여 PR은 `dev`를 대상으로 합니다.

## MIT 라이선스

Copyright (c) 2024 fabyday

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
