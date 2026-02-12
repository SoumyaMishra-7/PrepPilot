# PrepPilot

PrepPilot is a Chrome extension that turns coding-problem pages into structured AI mock interviews.

Supported platforms:
- LeetCode
- HackerRank
- Codeforces

## Core Features
- Guided interview flow (basic, optimized, optimal)
- Interview modes: beginner, medium, hard
- Interviewer style: friendly or strict
- Live code review without execution
- Run-result aware hints after Run/Submit
- Auto-end interview on accepted solution
- Actionable score report with:
  - top 3 weaknesses
  - next 5 practice actions
  - suggested tags
- One-click export to Markdown and PDF

## Tech Stack
- React + TypeScript
- Vite + CRXJS plugin (Manifest V3)
- Chrome APIs: sidePanel, scripting, tabs, storage
- Groq-compatible chat-completions API

## Local Setup
1. Install dependencies:
   - `npm install`
2. Configure environment:
   - Create `.env.local`
   - Add `VITE_GROQ_API_KEY=...`
3. Build:
   - `npm run build`

## Load Extension (Chrome)
1. Open `chrome://extensions`
2. Enable Developer mode
3. Click `Load unpacked`
4. Select the `PrepPilot/dist` folder

## Deployment Checklist
- `npm run build` passes
- Manifest host permissions cover required domains
- Sidepanel opens on supported problem URLs
- Problem extraction works on all supported platforms
- Live review and run-result updates appear in sidepanel

## Notes
- Live review is static analysis (no code execution).
- Some Chrome sidepanel behaviors can vary by version/policy.
