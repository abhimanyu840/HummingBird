# Phase 23 (U2): First-Run Experience and Onboarding — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 4, Section 5 Phase U2, Section 6, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** Answer "what do I do?" on first login — provide a live setup checklist on Home, an Add-a-server wizard, a Monitor-without-installing wizard, a first-login welcome screen, a guided tour, sample data sandbox mode, contextual empty states across views, in-context "?" help panels, and role-specific starting points.

## Scope (Phase U2 Tasks: `U2-01..U2-09`)

- **U2-01: Setup checklist on Home for new workspaces**
  - Steps with live completion:
    1. Add your first server (`fleet.activeHosts > 0`)
    2. Create your first alert rule (`alertRulesCount > 0` or from `/api/v1/alerts/rules`)
    3. Add a notification channel (`webhooks/channelsCount > 0`)
    4. Invite a teammate (or configure user/access)
    5. Connect an existing tool (optional — ServiceNow/Dynatrace/ManageEngine/connectors > 0)
    6. Turn on AI explanations (optional — AI engine configured)
  - Progress bar, each step deep-links to the right page/wizard, dismissible (persisted per workspace/user), and reappears from Help.
- **U2-02: "Add a server" wizard**
  - Choose OS (Linux / Windows / other), generate/copy one install command with embedded single-use enrollment token (15-min expiry, via `/api/v1/connections/agents/enrollment-tokens`), live `"Waiting for first data..."` polling `/api/v1/hosts` with success state when the host appears, and a troubleshooting panel for common failures (firewall, DNS, TLS certs).
- **U2-03: "Monitor without installing anything" wizard**
  - Pick type (`SNMP device`, `Windows via WinRM`, `Linux via SSH`, `REST / Redfish`, `Cloud account`), guided form with secret reference (`SecretRefField`, never inline plaintext secrets), `"Test connection"` step with clear plain-language errors, and save via `/api/v1/connections/sources` or `/api/v1/telemetry/targets`.
- **U2-04: Welcome screen after first login**
  - Short value statement (the 3 promises from Section 2), what you can do now, `"Take a 60-second tour"` and `"Load sample data"` buttons (dismissible, re-openable from Help).
- **U2-05: Guided product tour**
  - 6–8 step overlay tour (Home, Servers & Devices, Problems, Alert Rules, Add Data / Integrations, Help); skippable, re-runnable from Help, keyboard accessible (Escape / Next / Back / Focus management).
- **U2-06: Sample data mode for evaluation**
  - `"Explore with sample data"` activates a clearly labeled sandbox/demo workspace (`DEMO DATA` / `SAMPLE WORKSPACE` ribbon, never mixed with Live mode, easy exit back to Live).
- **U2-07: Contextual empty states (`F-24`)**
  - Every empty view (`Servers & Devices`, `Problems`, `Alert Rules`, `Logs`, `Service Map`, `Add Data / Integrations`, `Admin`) has: icon, plain-language explanation of what will appear here, primary action button, secondary `"Learn more"` (opening Help / in-context help), and where sensible a template or sample.
- **U2-08: In-context help**
  - `"?"` icon beside every section/page title (`PageHeader` or `HelpDrawer`) opens a side panel (`Drawer`) with a 2–3 sentence explanation, offline SVG/visual walkthrough preview (shipped offline, zero external URLs), and a link to the full `Help` guide (`#/help/guides`).
- **U2-09: Role-specific starting point**
  - `admin` sees setup checklist + fleet summary; `operator` sees Needs Attention / active issues focus; `viewer` (and `auditor`) sees health summary.

## Constraints & Hard Rules
- **Offline / Air-gapped:** No external CDNs, fonts, scripts, or images. All illustrations/walkthroughs must be inline SVG or local assets.
- **Preserve U0 & U1 guarantees:** Keep `summarySlice`, `ErrorPanel`, `FreshnessBadge`, `DEMO DATA` banner, `PageHeader`, `en.json` i18n, role-based nav, and all existing Vitest + Playwright tests passing.
- **Secrets safety:** Enrollment tokens and secret references must never leak inline plaintext secrets or persist auth tokens to `localStorage`.
- **Do NOT include U3-01 (LDAP removal from LoginPage) or U4+ full Home redesign tasks** — keep strictly within `U2-01..U2-09`.
