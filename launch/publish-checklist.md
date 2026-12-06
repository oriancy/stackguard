# StackGuard v0.2.0 — Marketplace Publish Checklist (2-Minute Runbook)

Use this checklist as soon as the **Azure DevOps PAT** (VS Code Marketplace) and **Open VSX Access Token** are created. The packaged artifact `stackguard-0.2.0.vsix` (72 rules: 18 MCP + 20 n8n + 18 Docker Compose + 16 Caddy/Traefik) is already built and verified alongside the 4th live browser scanner (`/caddy-traefik-hardening.html`).

---

## 0. Pre-Flight Verification (15 seconds)

```bash
cd /Users/hermes/StackGuard
npm run typecheck
npm test
shasum -a 256 stackguard-0.2.0.vsix site/downloads/stackguard-0.2.0.vsix
```

Expected:
- `npm run typecheck`: 0 errors
- `npm test`: `108/108 PASS` (100% PASS, 72 rules: 18 MCP + 20 n8n + 18 Docker + 16 Caddy/Traefik)
- `stackguard-0.2.0.vsix` present (~156 KB) with identical SHA-256 to `site/downloads/stackguard-0.2.0.vsix`
- `publisher` in `package.json`: `"oriancy"`
- Version in `package.json`: `"0.2.0"`
- 4th live scanner deployed & verified: `https://stackguard.oriancy.com/caddy-traefik-hardening.html`

If `src/` changed since the last `.vsix` build, rebuild and sync the download copy:
```bash
npm run package
cp stackguard-0.2.0.vsix site/downloads/stackguard-0.2.0.vsix
```

---

## 1. Publish to Visual Studio Marketplace (VS Code) — 60 seconds

### One-Time Credential Setup (Browser)
1. Go to https://dev.azure.com/ -> User Settings -> **Personal access tokens** -> **New Token**.
   - **Organization:** `All accessible organizations`
   - **Scopes:** Custom defined -> **Marketplace** -> check **Manage** (`vso.gallery_manage`).
   - Copy the PAT (never commit it to Git or save it in `.env`).
2. Ensure publisher ID `oriancy` exists at https://marketplace.visualstudio.com/manage (Create Publisher -> ID: `oriancy`, Display Name: `Oriancy`).

### Publish Command
```bash
cd /Users/hermes/StackGuard
npx --yes @vscode/vsce publish --packagePath stackguard-0.2.0.vsix -p "$VSCE_PAT"
```

### Verify Live
- Marketplace page: `https://marketplace.visualstudio.com/items?itemName=oriancy.stackguard`
- CLI install check: `code --install-extension oriancy.stackguard`

---

## 2. Publish to Open VSX Registry (Cursor, Windsurf, VSCodium) — 45 seconds

### One-Time Credential Setup (Browser)
1. Sign in with GitHub at https://open-vsx.org/ and accept the Eclipse Foundation Publisher Agreement.
2. Go to **Settings -> Access Tokens -> Generate New Token** and copy the token.
3. Claim the `oriancy` namespace (one-time):
   ```bash
   npx --yes ovsx create-namespace oriancy -p "$OVSX_PAT"
   ```

### Publish Command
```bash
cd /Users/hermes/StackGuard
npx --yes ovsx publish stackguard-0.2.0.vsix -p "$OVSX_PAT"
```

### Verify Live
- Registry page: `https://open-vsx.org/extension/oriancy/stackguard`
- Cursor / Windsurf install check: `cursor --install-extension oriancy.stackguard`

---

## 3. Post-Publish Hygiene (15 seconds)

1. Unset tokens from the current shell (`unset VSCE_PAT OVSX_PAT`).
2. Confirm `git status` is clean (`0` secret files, `0` `.env*`).
3. Update `site/support.html`, `site/index.html`, and `site/caddy-traefik-hardening.html` to add direct Marketplace & Open VSX badges/links alongside the direct `stackguard-0.2.0.vsix` download, then run `npx wrangler deploy -c deploy/site-worker/wrangler.toml`.
