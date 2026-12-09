# Site API for Bundle Authors

Build an installable `.kawai` Bundle using the public `@kawaikara/site-api` contract. You do not need to modify Kawaikara's application code.

**Scope:** the App 3.0 development snapshot containing this guide, with manifest `schemaVersion: 1` and `apiVersion: 1`. Select the documentation for the App you test against. A package version or `apiVersion` alone does not guarantee that every example exists in an older App.

[한국어](../i18n/ko/BundleAuthoring/README.md)

## Choose your starting point

```mermaid
flowchart TB
    A["What are you building?"] --> B["New site / menu destination"]
    A --> C["Optional feature for an existing site"]
    B --> D["Bundle with a Provider"]
    C --> E["Plugin-only Bundle"]
    D --> F["Integrate through the public Site API"]
    E --> F
```

| Goal                                           | Follow this example                         |
| ---------------------------------------------- | ------------------------------------------- |
| Open a new site                                | [Your first Bundle](1.FirstBundle.md)       |
| Extend another Bundle's Provider               | [Plugin-only Bundle](6.PluginOnlyBundle.md) |
| Understand registration, execution and cleanup | [Lifecycle diagrams](5.Lifecycle.md)        |

## Learning path

1. [Your first Bundle](1.FirstBundle.md): template, matching API package, manifests, build and local activation.
2. [Page scripts and settings](2.PageAndSettings.md): execution boundaries, injection, settings and cleanup.
3. [Plugins and playback](3.PluginsAndPlayback.md): optional features, actions, TAB, Space and PiP.
4. [Testing and release](4.TestingAndRelease.md): debugging, validation, distribution and documentation publishing.
5. [Provider and page lifecycle](5.Lifecycle.md): call order, repeated hooks, failures and retirement.

## Choose the right extension unit

| Unit     | You own                                                         | Kawaikara provides                                 |
| -------- | --------------------------------------------------------------- | -------------------------------------------------- |
| Bundle   | Distribution archive, identity, version and permission envelope | Installation, validation and update handling       |
| Provider | A site's entry URL, page behavior and playback policy           | Viewer, settings UI, profiles, menu and PiP window |
| Plugin   | An optional feature attached to a Provider                      | Activation, scoped settings, actions and disposal  |

A Bundle needs at least one Provider or root Plugin. A Plugin-only Bundle can extend Providers installed by other Bundles. A Plugin can live under its Provider or at the Bundle root; a root Plugin can target Provider IDs. These are not arbitrary Electron extensions. Use the public API, not application internals, private IPC channels or direct Electron window manipulation.

## Find an API by task

| Task                                | Entry point                                                         |
| ----------------------------------- | ------------------------------------------------------------------- |
| Open the site                       | `AbstractUrlProvider`, `context.viewer.loadURL`                     |
| Read or change page DOM             | `context.page`, `serializePageInjectionWithOptions`                 |
| Add a setting                       | `@provider({ settings })`, `onSettingsChanged`                      |
| Add an optional feature             | `@plugin`, `AbstractPlugin`                                         |
| Route a UI action                   | `context.actions.createUrl`, `onAction`, Plugin `actions.register`  |
| Choose playback keyboard behavior   | `getTabNavigationPolicy`, `getSpaceKeyAction`                       |
| Restrict PiP or customize subtitles | `allowPictureInPicture`, `createPictureInPictureSubtitleController` |
| Integrate external login            | `context.externalBrowser.login`                                     |
| Share a typed service               | `defineCapability`, `context.capabilities`                          |

Use the [Site API reference](../../../packages/site-api) for signatures. The [Provider guide](../Plugins/2.Provider.md) and [Bundle architecture](../Architecture/5.Bundle.md) explain the remaining contracts. This tutorial focuses on the author workflow; it does not promise that every optional capability is available in every Provider context.

- [Keyboard shortcuts / 키보드 단축키](7.Shortcuts.md): OS mapping, overrides, dispatch and Fn limitations.
