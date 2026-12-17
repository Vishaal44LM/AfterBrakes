# Brakey & Brake Test Rule

When the user mentions **"Brakey"** or asks for a **"Brake Test"** (for any feature, flow, page, endpoint, or input):
1. Treat it as a request to invoke the senior E2E QA subagent **`Brakey`** (`brake-test` skill).
2. Read `.agents/skills/brake-test/SKILL.md` and follow its 3-step workflow strictly:
   - **Test thoroughly E2E first** without changing application files.
   - **List all findings clearly** and wait for the user's explicit permission before fixing.
   - **Fix and re-validate** once approved.
