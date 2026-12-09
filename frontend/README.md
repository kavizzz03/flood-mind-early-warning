# FloodMind — Frontend (Next.js 16 + TypeScript)

Trilingual (**English / Sinhala / Tamil**) citizen dashboard, interactive Leaflet river & landslide risk maps, **Flow AI** conversational assistant with multilingual TTS, and the **Admin Command Center** for FloodMind.

## Key Features

- **Locale-routed UI (`next-intl`)**: Localized routes under `app/[locale]/` backed by `../messages/{en,si,ta}.json`.
- **Interactive Geospatial Maps (`Leaflet`)**: Sri Lanka district/DSD boundaries, HydroRIVERS basin geometries (`public/basins/`, `public/rivers/`, `public/geo/`), station monitoring cards, and multi-hazard overview maps.
- **Flow AI & Admin Help Desk**: Server-side Next.js API routes (`app/api/ask-flow/`, `app/api/admin-helpdesk/`) powered by `@google/genai` with multilingual TTS support.
- **Runtime API Proxy**: `app/api/[...path]/route.ts` forwards client requests to the FastAPI backend (`BACKEND_URL`).

## Getting Started

1. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server (or run `npm run dev` from the repository root to start both frontend and backend):
   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js development server on port `3000` |
| `npm run build` | Create an optimized production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint across the frontend codebase |
| `npm run test` | Run frontend unit tests (`node --test`) |

## Type Checking & i18n Validation

```bash
npx next typegen
npx tsc --noEmit --typeRoots ./node_modules/@types
```

From the repository root, validate translation keys across English, Sinhala, and Tamil:
```bash
npm run i18n:validate
```
