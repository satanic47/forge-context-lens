# ContextLens — Teamwork Graph & Rovo Context Steward (Codegeist 2026)

**Platform:** Atlassian Forge (`nodejs22.x`) · Jira Issue Panel + Rovo Agent + Teamwork Graph

ContextLens connects Jira issues to **Atlassian Teamwork Graph** goals, Confluence Architecture Decision Records (ADRs), and upstream blockers—computing a live **Context Health Score (0–100)** so teams ship with full organizational context.

## Features
- **Jira Issue Panel (`jira:issuePanel`)**: Displays Context Health Score, linked Goals/Decisions/PRs, and missing context alerts.
- **Rovo Agent (`rovo:agent`)**: `ContextLens Steward` answers natural-language questions about why an issue is blocked or what ADR governs it.
- **Teamwork Graph API (`src/contextEngine.js`)**: Executes Cypher queries against `graphStore` with graceful fallback.

## Deploy & Install (Atlassian Forge CLI)

```bash
npm install
forge register
forge deploy
forge install --product jira --site your-site.atlassian.net
```

## Run Automated Tests

```bash
node --test tests/context.test.mjs
```
