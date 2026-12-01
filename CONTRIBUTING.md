# Contributing to Kawaikara

[한국어](./docs/CONTRIBUTING.ko.md)

Bug reports, documentation, translations, tests, and code improvements are welcome.
This guide covers the Kawaikara desktop repository. For the downloader, browser
extension, or KawaiUI, use the corresponding repository linked from the README.

## Before starting

- Search existing issues and pull requests to avoid duplicate work.
- For bugs, include reproduction steps, expected and actual behavior, app version,
  release channel, OS, and architecture. Include the affected Provider or media
  type when relevant, and remove account data from logs and screenshots.
- Discuss large features, architecture changes, new dependencies, and breaking
  API changes on Discord or in an issue before implementing them, and summarize
  the agreed direction in an issue. Small fixes and documentation
  improvements can go directly to a PR.
- Keep discussion respectful and feedback focused on the change.

## Discussion and Discord

Join the [Kawaikara Discord](https://discord.gg/JJs974BX45) to ask development
questions, share early ideas, discuss implementation approaches, or get feedback
before opening a PR. An idea does not need to be fully specified to start a discussion.

Use GitHub issues for reproducible bug reports and concrete work proposals, and
PR comments for review of an implementation. When a Discord discussion leads to
work, summarize the problem, agreed direction, and open questions in the relevant
issue or PR. A Discord message link can provide context, but include enough detail
for contributors to follow the decision without joining the server.

Joining Discord is optional; contributors can also discuss their proposal in a
GitHub issue. Discussion does not replace PR review.

## Branch and local setup

Create a topic branch from **`dev`** and target **`dev`** when opening a PR.
`main` is the Stable source line; changes targeting it should be coordinated with
a maintainer. See [branches and channels](./docs/Developer/1.BranchesAndChannels.md).

Fork the repository, clone your fork, and run from its root:

```bash
git switch dev
git switch -c fix/short-description
pnpm install --frozen-lockfile
pnpm dev
```

Use Node.js 22 or newer and the pnpm version pinned in `package.json` (currently
10.33.0). Install pnpm before running these commands. Dependencies include the
pinned GitHub KawaiUI package; a sibling KawaiUI checkout is not required.
Native playback builds may require platform-specific libmpv dependencies; see
the [build guide](./docs/build/1.BuildAndRelease.md) for platform prerequisites.
Signing and release credentials are not required for an ordinary contribution.

## Making a change

- Keep each PR focused on one problem. Avoid unrelated formatting or refactoring.
- Follow nearby code conventions and the [architecture guide](./docs/Developer/Architecture/1.Overview.md).
  Preserve Main, Preload, Renderer, and remote-page boundaries, and validate IPC inputs.
- Add regression coverage for behavior changes when practical. Tests should verify
  observable behavior, including relevant failure and cleanup paths.
- Update English TSDoc alongside changed contracts, following the
  [source comment guide](./docs/Developer/Documentation/2.SourceComments.md).
  Update user/developer documentation and affected locale catalogs when behavior changes.
- Explain compatibility effects for Site API, Bundle, Provider, IPC, saved data,
  and platform-specific changes. Describe migration requirements where applicable.
- Commit dependency changes together with `pnpm-lock.yaml`. Do not include generated
  builds, `docs/Reference/`, local profiles, `.env.local`, credentials, or signing keys.

### Make conditions express intent

When a condition combines several validation rules, extract named predicates so
the caller communicates **what is being checked and why it matters**. Separate
rules with different meanings, such as supported browser contexts, duplicates,
and whether link contexts can be combined with other contexts.

```ts
if (requiresBrowserContexts && !isValidBrowserContexts(item.contexts)) {
    throw new Error('Invalid browser contexts.');
}
```

Inside the predicate, use focused checks such as `hasDuplicateBrowserContexts`
and `mixesLinkWithOtherContexts`, with early returns for invalid input shapes.
Name functions after domain rules, not individual operators or implementation
details. Avoid vague names such as `check`, `validateData`, or `condition1`.
Use `is`/`has`/`can` for boolean queries; use `validate`/`assert` for checks that
throw, and make that failure behavior explicit in the contract.

Run `pnpm format` after source edits and `pnpm format:check` before committing.
These commands cover `src` and `site-api`; external Provider bundles keep their own style.
Prefer sequential guard clauses or named domain checks over long Boolean chains.
Use nested checks when they express a dependency, normally no deeper than three levels.

Keep obvious single comparisons inline. Do not create a helper for every token
or move an unreadable expression unchanged into a vaguely named function.
Start with local helpers; share them when callers genuinely enforce the same
rule. Preserve accepted inputs, rejection behavior, and short-circuit safety
when refactoring, and check representative valid and invalid inputs.

### Name regular-expression rules

Keep regular expressions inside intent-named predicates, parsers, or normalizers.
Callers should read `isProviderIcon(icon)` or `isConnectionInstanceId(value)`
instead of interpreting a pattern. Reuse an existing helper when both callers
have the same policy; similar character sets alone do not establish equivalence.
Preserve case sensitivity, size limits, anchors, and prefix-versus-full-match
behavior when moving a pattern. Prefer a named parsed result to capture indexes
in business logic. A focused parser or normalizer can keep its regex internally.

Share helpers within `src` or within `packages/site-api`. App internals must not
become a dependency of Site API. Internal Site API helpers are not automatically
public exports. Built-in Providers follow the external extension model: they may
use an offered public Site API helper, maintain their own helper, or keep a regex.
Do not enforce application-internal conventions on `packages/builtin-sites`.

## Validation

For code changes, run from the repository root:

```bash
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test` runs the Node suites (unit, integration, packaging, and native).
Electron, performance, and smoke probes are separate; a passing Node suite does
not establish that playback or the Electron UI works.

| Change | Additional checks |
| --- | --- |
| Renderer UI or stories | `pnpm storybook:build`; check the changed UI and attach before/after screenshots or a recording |
| Electron lifecycle, playback, login, or PiP | Run relevant Electron probes and manually verify the affected flow |
| Platform or native integration | Test on the affected OS/architecture, or explicitly report what remains untested |
| Packaging or updates | Run relevant packaging tests and follow the isolated checks in the build guide |
| Documentation only | Check links, paths, and command accuracy; app builds and tests are unnecessary unless executable behavior changes |

Use the runner to discover or select checks:

```bash
pnpm test electron --list
pnpm test unit video-seek.test.cjs
```

The [development workflow](./.github/workflows/build-dev-branch.yaml) also runs
type checks, selected regression tests, the production build, and the Storybook
build. It does not run every local test suite. Record exact commands and outcomes
in the PR, including skipped checks and their reasons. Do not report an unrun check
as passing; missing platform access can be called out for reviewer verification.

## Opening and reviewing a PR

Use a descriptive title, such as `Fix PiP focus after closing the viewer`.
The [PR template](./.github/pull_request_template.md) asks for:

- The problem, resulting behavior, and related issue (`Fixes #123` only if resolved).
- Important implementation choices, compatibility effects, and remaining limitations.
- Reproducible validation results, including OS/architecture and visual evidence when relevant.

Open a Draft PR when feedback is needed before the work is ready. Once ready,
address review feedback and CI failures, and rerun checks affected by subsequent
changes. Explain any remaining failures rather than hiding or disabling checks.
Release version bumps, tags, signing, and publishing belong to the release process;
ordinary PRs do not need to perform them. Contributions are provided under the
repository's MIT license; preserve attribution and compatible licensing for reused code.
