---
layout: default
title: AI usage disclosure
nav_order: 13
---

# AI usage disclosure
{: .no_toc }

Roughly 96% of this project's code was written by AI (Claude, via Claude Code). It is directed, reviewed and accepted by a senior software architect with 15 years of experience, who decides what gets built, how it is structured and what ships. The AI writes most of the code. A person owns the design and the result.

Checks are in place to keep quality up and to catch regressions and security flaws:

- Every change goes through a pull request tied to an issue. Nothing is committed straight to `main`.
- CI runs the TypeScript typecheck and the full Jest suite on every pull request and push to `main`, and again before any release APK is built (see [Tests and CI]({{ site.baseurl }}/development/#tests-and-ci)).
- New logic is kept in UI-free modules with unit tests, so behaviour is pinned down and regressions show up as failing tests.
- Changes are exercised in the browser preview and on a real Fire TV before release, because focus and remote handling can't be proven by unit tests alone.
- A [**Security** workflow](https://github.com/Nikorag/OrbitTV/blob/main/.github/workflows/security.yml) runs on every pull request, on `main` and weekly: `npm audit` on runtime dependencies (high and critical fail the build), dependency review of anything a PR adds, and a secret scan. GitHub's CodeQL code scanning (default setup, JavaScript/TypeScript and Actions) analyses the code alongside it, and Dependabot proposes dependency and Actions updates.
- Credentials are handled conservatively: Media server passwords are never stored (only the access token), and the app talks only to the servers you configure (see [Privacy]({{ site.baseurl }}/privacy/)).

None of this makes the software flawless. Orbit is a personal tool I built for my own household and have made public in case it's useful to others. It is provided as is, so if you find a bug or a security problem, please [open an issue](https://github.com/Nikorag/OrbitTV/issues/new/choose).
