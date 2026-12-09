# Contributing to FloodMind

Thank you for your interest in contributing to **FloodMind** — Sri Lanka's multi-basin flood & landslide early warning platform.

## Branching & Pull Request Workflow

1. **Fork or branch from `develop`**:
   - Feature work: `feature/<short-description>`
   - Bug fixes: `fix/<short-description>`
   - Documentation: `docs/<short-description>`
2. **Follow [Conventional Commits](https://www.conventionalcommits.org/)**:
   - Examples: `feat(ui): add landslide severity filter`, `fix(backend): handle empty NBRO bulletin PDF`, `docs(readme): add architecture diagram`.
3. **Keep PRs focused and small**, targeting `develop` (releases merge from `develop` → `main`).
4. **Fill out the Pull Request template** and include screenshots/recordings for UI changes.

## Local Development Setup

### Prerequisites
- **Python 3.12+**
- **Node.js 22+** and `npm`
- **Firebase service account key** (`backend/serviceAccountKey.json`) or Firestore Emulator (`npm run emulators`)

### Installation
```bash
# Backend dependencies
pip install -r backend/requirements.txt

# Frontend dependencies
cd frontend && npm install && cd ..
```

Copy the environment templates and fill in your local values:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Start both services together:
```bash
npm run dev
```

## Testing & Verification Checklist

Before opening a pull request, please verify:

```bash
# 1. Backend & ML test suite
python -m pytest backend/tests -v

# 2. Frontend unit tests
node --test frontend/tests/alert_and_zone.test.mjs

# 3. Frontend TypeScript & lint checks
cd frontend
npx next typegen
npx tsc --noEmit --typeRoots ./node_modules/@types
npm run lint
cd ..

# 4. Translation integrity (if you modified messages/*.json)
npm run i18n:validate
```

## Translations (English / Sinhala / Tamil)

- Source strings live in `messages/en.json`, with Sinhala (`messages/si.json`) and Tamil (`messages/ta.json`) equivalents.
- Backend alert templates live in `backend/app/core/alerts_messages/`.
- Run `npm run i18n:validate` after editing any translation keys.

## Code of Conduct

Be respectful, constructive, and collaborative. FloodMind is a public-safety platform — prioritize accuracy, clarity, and reliability in all hydrological and emergency-alert logic.
