# Arbora IDE shared npm release lane contract

Provider: pipelines PIPE-RELEASE-R033
Consumer: arbora-ide IDE-PACKAGE-R001.1

The package releases through the shared npm lane that the city package uses. This repository adds no second release mechanism.

## Wire shape

`.github/workflows/ci.yml` calls `Knuckles-Team/pipelines/.github/workflows/npm_pipeline.yml@main` with the `with:` inputs `node-version`, `package-manager`, `typecheck`, `lint`, `test`, `build`, `pre-publish` and `publish`, and the secret `NPM_TOKEN`. The calling job grants `id-token: write`. A tag `v<version>` that equals the `package.json` version publishes with provenance. The `pre-publish` step runs `node scripts/build-data.mjs` so the tarball and `embed.lock.json` attach to the release.

## Refusal codes

The lane refuses with `TAG_VERSION_MISMATCH`, `VERSION_EXISTS`, `NPM_AUTH_MISSING`, `REGISTRY_UNREADABLE`, `BUMPVERSION_MISMATCH` and `GATE_FAILED`. Nothing publishes on a refusal. The package adds no code of its own.

## Authoritative types

The `on.workflow_call.inputs` block of `.github/workflows/npm_pipeline.yml` in the pipelines repository.

## Test vectors

`tests/hooks/test_npm_tag_version.py` and `tests/workflows/test_npm_pipeline.py` in the pipelines repository; `tests/package/exports.test.ts` in this repository.
