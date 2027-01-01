# VERITY.md — Quality Gate

> This project uses [Verity](https://verity.md) to enforce quality and security standards on AI-generated code.

**URL:** <https://server.verity.md/functions/v1>
**Project:** a90c89d6-03fa-407d-a4ff-833fe5fd4894
**Standard:** v1 (derived from this codebase · Trivy)

## Quality Dimensions

- comprehensibility
- modularity
- type_safety
- test_adequacy

## Review Packs

- verity/core
- verity/agent-behavior
- verity/cli

The Verity service expands each pack into its patterns. What each pack holds: `verity standard catalogue <pack>`, or <https://verity.md/review-packs>. What this project's review reads: `verity standard get --resolved`

## Project Patterns

- read-http-through-getjson
- fixed-tool-routes-and-ids
- erp-read-client-allowlist
- write-preview-confirm-audit
- reuse-preview-hmac
- format-and-mask-tool-results
- no-response-content-storage
- pinned-nonroot-docker-images

## How It Works

Every time the coding agent stops, the Verity hook:

1. Runs static analysis via @codacy/analysis-cli
2. Sends results + code to the Verity service
3. An independent model reviews the code
4. Returns PASS / WARN / FAIL with actionable findings

Prompt text and local agent plans may also be sent to the service
(`verity intent capture` and `verity analyze`).
Do not put secrets, tokens or personal data (CPF/CNPJ, tenant or owner names)
in prompts or agent plans for this repository.

_This Standard was derived from the codebase: languages, frameworks and
architecture were detected, and the rules come from Verity's research-backed
patterns reference. Project-specific patterns are not part of it yet — add them
to `custom_patterns` in `.verity/standard.yaml` and run `verity standard push`._
