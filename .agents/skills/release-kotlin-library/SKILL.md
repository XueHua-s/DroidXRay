---
name: release-kotlin-library
description: >-
  Prepare, verify, and publish DroidMCP Kotlin/Android Maven releases
  (:droidmcp and :droidmcp-noop) with Binary Compatibility Validator checks,
  Release zero-footprint verification, explicit user approval before publishing,
  and post-publish artifact readback. Use when checking release readiness,
  preparing a release commit/tag, publishing artifacts, or recovering a partial
  release.
metadata:
  upstream: chrisbanes/skills@release-kotlin-library
  optimized-for: DroidMCP & Gemini 4 Neon Context Engineering
---

# Release Kotlin Library (DroidMCP)

## Core Principle

Never publish artifacts, push release tags, or trigger release CI without passing all repository gates **and** receiving explicit user approval on the prepared commit, changelog, version, and target coordinates.

## Pre-Release Verification Gates

Before preparing a release commit for `io.github.droidmcp:droidmcp` and `io.github.droidmcp:droidmcp-noop`:

1. **Publishing plugin & clean state**: Confirm both published modules apply `com.vanniktech.maven.publish` (directly or via convention plugin) and verify clean Git worktree and branch target. Keep readiness reviews strictly read-only.
2. **Binary API parity & compatibility**: Run `./gradlew apiCheck verifyNoopApiParity` (Kotlin Binary Compatibility Validator — DroidMCP uses `.api` dumps, not Metalava `api.txt`).
3. **Full verification & volume gates**: Run `./gradlew check` covering unit tests (`G-*` golden fixtures), `verifyWebConsoleSize` (`index.html.gz <= 180 KB`), Debug AAR size (`<= 350 KB`), and Release APK zero-footprint assertions (`0` `io.droidmcp.internal.*` classes, clean Manifest, `< 2 KB` DEX delta).
4. **Credentials safety**: Never print or shell-source secrets. For local publication, parse credential env files as data only; for tag-triggered CI, rely on CI-managed secrets.

## Release Procedure

1. **Prepare locally**: Update version properties, finalize changelog notes for the release version, re-run checks against the release state, and create the release commit (without pushing or publishing).
2. **Explicit approval gate**: Present the exact version, tag, release commit SHA, reviewable changelog diff, Maven coordinates, publishing mechanism (local vs tag-triggered CI — never both), and verification results. Wait for explicit user confirmation before pushing or publishing.
3. **Publish & verify readback**: Publish from the approved commit, verify the remote tag points to that commit, and read back the published Maven Central coordinates/versions (a green CLI exit code alone is not proof of publication).
4. **Post-release bump**: Only after artifact verification passes, advance to the agreed next `-SNAPSHOT` version and optionally create the GitHub Release from the finalized notes.
5. **Partial failure recovery**: Stop dependent mutations immediately; inspect verified, failed, and unknown stages without overwriting remote tags or blindly re-running publication.

## Bundled Scripts & Forms (Load On Demand)

- [references/helper.md](references/helper.md): CLI contract for `scripts/release.py` and `scripts/verify_release.py` (pass `--api-snapshots disabled` when using Kotlin Binary Compatibility Validator `.api` files instead of Metalava).
- [references/preparation-output.md](references/preparation-output.md): Structured summary checklist for release preparation.
- [references/recovery-output.md](references/recovery-output.md): Structured disposition form for partial-release recovery.
