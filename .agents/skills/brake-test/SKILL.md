---
name: brake-test
description: Run a "Brake Test" using the senior QA subagent "Brakey" to perform rigorous end-to-end testing of a specified feature, flow, or input, list all findings clearly, wait for explicit user approval before editing, and validate fixes afterwards. Trigger whenever the user mentions "Brakey" or "Brake Test".
---

# Brake Test (Brakey Senior QA Workflow)

Whenever the user asks to run a **Brake Test** or invokes **Brakey** on a specific feature, page, API, or input:

## Step 1: Launch Brakey in Discovery & E2E Testing Mode
- Define (if not already defined in the current conversation) and invoke the `Brakey` subagent (`define_subagent` with `Name: "Brakey"`, `EnableWriteTools: true`, `EnableSubagentTools: true`, or `invoke_subagent` with `TypeName: "Brakey"`).
- Give `Brakey` the exact user target/input and explicitly instruct it:
  1. Perform thorough end-to-end testing (frontend UI/UX + client state + API endpoints + DB/validation + edge cases) using real commands/browser checks where applicable.
  2. Report a clear, severity-ranked list of issues that need fixing, with reproduction steps, exact file paths/lines, and expected vs. actual behavior.
  3. **DO NOT edit/fix any application source files yet** — stop after reporting findings so the user can review and approve.

## Step 2: Present Findings & Ask Approval
- Present Brakey's structured findings concisely to the user.
- Ask the user which issues they approve fixing (or if they approve fixing all of them).

## Step 3: Fix & Validate (Only After Explicit User Approval)
- After the user grants approval, message the same `Brakey` subagent (`send_message`) to implement the approved fixes and re-run full validation (builds, linters, API/E2E browser tests) until every check passes cleanly.
- Report only observed, verified test outcomes.
