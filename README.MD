# *KAWAIKARA*

<p align="center">
  <a href="./README.MD"><img alt="English" src="https://img.shields.io/badge/Language-English-2563EB?style=for-the-badge"></a>
  <a href="./docs/README/KR.MD"><img alt="한국어" src="https://img.shields.io/badge/언어-한국어-EA580C?style=for-the-badge"></a>
  <a href="./docs/README/JP.MD"><img alt="日本語" src="https://img.shields.io/badge/言語-日本語-DC2626?style=for-the-badge"></a>
</p>

<p align="center">
  <img src="./imgs/kawaikara_banner_title3.png" />
</p>
<p align="center">
<strong>KAWAIKARA</strong> is
<strong>OTT-Viewer</strong> based on 
<strong>Electron</strong>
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
I enjoy streaming on Discord and watching videos with my friends, and Discord's broadcasting works really well for me. However, there are a few limitations. Discord captures a single application window, and many streaming services use DRM.

Watching streaming services directly in a browser can be an alternative, but browsers waste a lot of screen space. I don't want actual fullscreen — I just want the content itself, without the address bar, scrollbars, tabs, and other browser UI.

That's why I decided to build Kawaikara — a super-duper tight & fit viewer for OTT and streaming services.

Over time, Kawaikara has grown beyond a simple OTT viewer. It's becoming a more flexible media platform, with local video playback, Discord-friendly streaming, browser integration, and an extensible Bundle & Plugin system — while keeping the original goal simple: just the content, without the clutter.


<p align="center">
  <img src="./imgs/v3Example0.png" />
  <img src="./imgs/v3Example1.png" />
</p>

<!-- Intorudction End -->
## Features
- **Focused OTT Viewing**
- **Discord-Friendly Streaming**
- **Local Video Playback**
- **Extensible Bundle & Plugin System**
- **Cross-Platform** (Windows / macOS)
- **Browser Integration** — Kawaikara Protocol & Chrome / Firefox Extension
## Release channels

Each channel is installed and updated independently. Its application identity,
updater feed, Chromium session data, Bundles, preferences, and video-library
history are isolated, so Stable, Staging, and Nightly can be installed together.

| Channel | Purpose | Releases |
| --- | --- | --- |
| **Stable** | Recommended production builds with the most conservative update cadence. | [Download Stable](https://github.com/fabyday/kawaikara/releases/latest) |
| **Staging (Beta)** | Manually promoted beta builds for validating changes before Stable. | [Download Staging](https://github.com/Kawaikara/kawaikara-staging/releases/latest) |
| **Nightly** | Automated development snapshots from `dev`; newest features and highest change risk. | [Download Nightly](https://github.com/Kawaikara/kawaikara-nightly/releases/latest) |

### For Mac Users


#### [Mac Installation Guide](https://github.com/Kawaikara/install-mac)
```
curl -fsSL https://raw.githubusercontent.com/Kawaikara/install-mac/main/install.sh | sh
```




### For more information, visit the Kawai-like Project Page

[![](https://img.shields.io/badge/kawaikara-webpage-blue?style=for-the-badge&labelColor=gray)](https://kawaikara.faby.day)
### See Also 

#### [KawaiDownloader](https://github.com/fabyday/yt-downloader)

* It's Stand-alone KAWAI Video Downloader
* Simple, Intuitive Usage
* Extendable, Versatile

#### [Kawaikara Web Extension](https://github.com/Kawaikara/KawaikaraWebExtension) [ Chrome | Firefox ]

* Open websties directly in **Kawaikara**
* Easily Share links with your friends


## [Docs](./docs/INDEX.MD)

## Contributing

See the [contribution guide](./CONTRIBUTING.md) ([한국어](./docs/CONTRIBUTING.ko.md))
for development setup, validation, and pull requests. Target `dev` for development contributions.

## MIT License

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


