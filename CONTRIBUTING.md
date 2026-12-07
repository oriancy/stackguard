# Contributing to StackGuard

Thank you for helping make local-first DevSecOps auditing more accurate and verifiable!

## Principles

1. **Zero egress & zero telemetry:** Never introduce network calls, analytics, or external runtime dependencies into the core scanner.
2. **Zero false-positive tolerance:** Every new rule or heuristic must include both positive (vulnerable) and negative (hardened / edge-case) unit tests.
3. **Deterministic outputs:** Keep JSON, SARIF 2.1.0, CSV (with OWASP formula neutralization), and SHA-256 outputs reproducible across Node.js `>= 20`.

## Local Development

```bash
git clone https://github.com/sebastienborne42/stackguard.git
cd stackguard
npm ci
npm run typecheck
npm test
```

## Submitting a Pull Request

1. Fork the repository and create a focused branch (`feat/...`, `fix/...`, or `rules/...`).
2. Add or update unit tests covering your change under `tests/`.
3. Ensure `npm run typecheck` and `npm test` pass with 0 errors and 0 warnings.
4. Keep pull requests concise and explain the security rationale (CWE / SOC 2 / CIS / EU AI Act / DORA reference when applicable).
5. Reference the relevant rule ID in the PR title (see the full catalog at [https://stackguard.oriancy.com/rules.html](https://stackguard.oriancy.com/rules.html)).

## Reporting Bugs & False Positives

Open an issue with:
- Sanitized minimal input that reproduces the issue (never paste real secrets or tokens).
- Expected rule ID / behavior vs. actual output.
- Node.js version and OS.

## Code of Conduct

All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
