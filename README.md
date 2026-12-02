# Jingle Brawl (JingleBash Family Fight)

A Christmas family team brawl with a simple Street Fighter style. Every character has two punches, two kicks and a special.
Phones are the controllers (join by QR code); the TV/laptop tab runs the fight. Forked from Super Ares Smash.

**Live game:** https://xmas-family-brawl.ystasyuk.workers.dev
The home screen is an arcade title screen + menu: Family Battle (Stasyuk family or Kibitskiy family, each with its own lobby, QR code and roster), Arcade 1P (`/solo`), Demo (`/demo`) and Join with Code for phones.

## This folder is the main working source

`C:\Users\ystasyuk\Apps\KIDS\JingleBash_FamilyFight` on Yuriy's PC is the source of truth.
You can edit files here and deploy from here. **Bots (Grok Bot) pull from this folder before making any change**, so your
manual edits are never overwritten. After a bot change, the folder is updated here first and then pushed to GitHub.

## Folders

| Folder | What it is |
|---|---|
| `game\` | The game: Cloudflare Worker + Durable Object (`Room`) + static assets. `src\` code, `public\` built app + sprites, `scripts\` build helpers, `tests\` Playwright e2e. See `game\README.md`. |
| `sprite-lab\` | Sprite pipeline: `bin\` scripts, `chars\<id>\desc.json` character descriptions, `pack\hatch-pet-skill` (Apache-2.0 Codex hatch-pet skill). |
| `print\` | Script for the printable character worksheet (`make_pdf.py`). |
| `screenshots\` | Test screenshots and clips from each stage. |

## Deploy from this PC

Requirements: Node.js 20+ and npm (already installed).

One time only (opens your browser, log in to the Cloudflare account ystasyuk@gmail.com):

```
cd game
npx wrangler login
```

Then, any time you change something:

```
cd game
npm install        # first time only
npm run deploy     # builds src -> public/app.js, app.css, then wrangler deploy
```

Or just double-click `deploy.bat` (this folder, or `game\deploy.bat`).

Other commands (from `game\`):

- `npm run dev`      local server at http://127.0.0.1:8787
- `npm run dry-run`  build and check the config without uploading
- `npx wrangler tail`  live logs

The Worker is `xmas-family-brawl`. `game\wrangler.jsonc` matches the live deployment: assets from `public` bound as `ASSETS`,
Durable Object `ROOMS` -> class `Room`, migration tag `v1` (SQLite). Don't change the migration tag or class name or Cloudflare will try to re-migrate the room storage.
If wrangler asks which account to use, pick the one for ystasyuk@gmail.com.

## Git and GitHub

This folder is a git repo. The public GitHub copy deliberately leaves out family photos and raw generations:

- not in git: `screenshots\`, `game\refs\`, `game\gen\`, `game\prototype\`, worksheet PDF/PNGs in `print\`,
  everything in `sprite-lab\` except scripts and the small json files (raw frames, reference photos, rounds, scratch, third-party tools),
  `node_modules`, `.wrangler`, `deploy-work`, `.dev.vars`/`.env`, tokens, Python venv, caches, and the bot-only upload helper `game\scripts\deploy_prep.py`.
- They all still live on this PC, they just aren't committed.

Push changes: `git add -A && git commit -m "message" && git push`.
