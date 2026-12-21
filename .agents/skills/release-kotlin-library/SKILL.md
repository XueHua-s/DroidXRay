---
name: release-kotlin-library
description: >-
  Prepare, verify, and publish DroidXRay Kotlin/Android Maven releases
  (:droidxray and :droidxray-noop) with Binary Compatibility Validator checks,
  Release zero-footprint verification, explicit user approval before publishing,
  and post-publish artifact readback. Use when checking release readiness,
  preparing a release commit/tag, publishing artifacts, or recovering a partial
  release.
license: Apache-2.0 / MIT (Complete terms in LICENSE.txt)
metadata:
  author: Chris Banes
  upstream: chrisbanes/skills@release-kotlin-library
  optimized-for: DroidXRay Context Engineering
  modified-by: DroidXRay Contributors (see LICENSE.txt)
---

# Release Kotlin Library (DroidXRay)

## Core Principle

Never publish artifacts, push release tags, or trigger release CI without passing all repository gates **and** receiving explicit user approval on the prepared commit, changelog, version, and target coordinates.

## Pre-Release Verification Gates

Before preparing a release commit for `io.github.droidxray:droidxray` and `io.github.droidxray:droidxray-noop`:

1. **Publishing plugin & clean state**: Confirm both published modules apply `DroidXRayMavenPublishPlugin` (`id("droidxray.maven.publish")`, configuring core Gradle `maven-publish` + `signing`) and verify a clean Git worktree and expected branch/remote. Keep readiness reviews strictly read-only.
2. **Binary API parity & compatibility**: Run `./gradlew apiCheck verifyNoopApiParity` (Kotlin Binary Compatibility Validator `.api` dumps for `:droidxray` and `:droidxray-noop` must match byte-for-byte).
3. **Full verification, zero-footprint & POM purity gates**: Run `./gradlew check verifyReleaseZeroFootprint publishAllPublicationsToLocalStagingRepository verifyMavenPomPurity` covering unit tests (`G-*` golden fixtures), `verifyWebConsoleSize` (`droidxray/index.html.gzip <= 180 KB`), Release + Debug AAR size (`<= 350 KB`), Release APK zero-footprint assertions (`0` `io.droidxray.internal.*` classes, clean Manifest, `< 2 KB` DEX delta), and pure Maven POMs with zero leaked `compileOnly` dependencies.
4. **Credentials safety**: Never print, log, or shell-source secret files. For local publication, parse credential env files as data only; for tag-triggered CI, rely on CI-managed secrets.

## Release Procedure

1. **Prepare locally**: Update version properties, finalize changelog notes for the release version, re-run checks against the release state (a green parent commit does not validate changed release files), and create the release commit without pushing or publishing.
2. **Explicit approval gate**: Present the exact version, tag, release commit SHA, reviewable changelog diff, Maven coordinates, publishing mechanism (local vs tag-triggered CI — never both), next `-SNAPSHOT` version, and validation evidence. Wait for explicit user confirmation before pushing or publishing.
3. **Publish & verify readback**: Publish from the approved commit, verify the remote tag resolves to that commit, and read back the published Maven Central coordinates/versions (a green CLI exit code alone is not artifact proof).
4. **Post-release bump**: Only after artifact readback succeeds, commit and push the agreed next `-SNAPSHOT` version and create the GitHub Release from the finalized notes if configured.
5. **Partial failure recovery**: Stop dependent mutations immediately; inspect verified, failed, and unknown stages (artifact, remote tag, remote branch, CI run) without overwriting remote tags or blindly re-running publication.
