# MailFlow Social — Usage Guide

## Setup (first time)

1. Copy `.env.example` → `.env.local` and fill in your keys:

| Variable | Where to get it |
|---|---|
| `DATABASE_URL` | Neon dashboard → Connection Details → **Pooled** string |
| `DIRECT_URL` | Neon dashboard → Connection Details → **Direct** string |
| `GOOGLE_API_KEY` | [aistudio.google.com](https://aistudio.google.com) → Get API Key |
| `ELEVENLABS_API_KEY` | [elevenlabs.io](https://elevenlabs.io) → Profile → API Keys |
| `ELEVENLABS_VOICE_ID` | ElevenLabs → Voice Library → filter Hebrew → copy Voice ID |
| `TAVILY_API_KEY` | [tavily.com](https://tavily.com) → Dashboard |
| `CLOUDINARY_*` (3 vars) | [cloudinary.com](https://cloudinary.com) → Dashboard |
| `TRIGGER_API_KEY` | [trigger.dev](https://trigger.dev) → Project → API Keys |
| `TRIGGER_PROJECT_ID` | trigger.dev → Project Settings |
| `ADMIN_SECRET` | Any strong random string (e.g. `openssl rand -hex 32`) |
| `NEXT_PUBLIC_ADMIN_SECRET` | Same value as `ADMIN_SECRET` |

2. Push the database schema:
```bash
npx prisma db push
```

3. Start the dev server:
```bash
npm run dev
```

Open → http://localhost:3002

---

## Manual post creation (UI)

1. Go to **http://localhost:3002/admin/social**
2. Click **"+ צור פוסט"** (top right)
3. Select a content pillar:
   - **חינוך** — Why landing pages & email marketing matter
   - **לפני/אחרי** — Customer transformation stories
   - **טיפים** — Marketing tips for Israeli SMBs
   - **הוכחה** — Real results and testimonials
   - **מאחורי הקלעים** — Behind the scenes at MailFlow
4. Click **"צור פוסט"**
5. Wait 2–3 minutes (research → content → images → TTS audio)
6. The post appears as **DRAFT** in the dashboard

---

## Approving posts

1. Go to **http://localhost:3002/admin/social/approve**
2. Each card shows:
   - Carousel slide images (tap dots to browse)
   - Hebrew hook + caption preview
   - Audio player (TTS voiceover)
   - Pillar badge + creation time
3. Click **"✓ אשר"** → status becomes `APPROVED`
4. Click **"✗ דחה"** → optionally enter a reason → status becomes `REJECTED`

---

## Automatic daily schedule (Trigger.dev)

| Job | Time (Israel) | What it does |
|---|---|---|
| `daily-research` | 06:00 | Fetches trends (Tavily) + generates hooks (Gemini) for all 5 pillars |
| `daily-generation` | 07:00 | Generates 5 posts (one per pillar) → saves as DRAFT |

To start the scheduler locally:
```bash
npm run trigger:dev
```

To deploy to production:
```bash
npm run trigger:deploy
```

---

## Manual creation via API (curl / Postman)

**Trigger research for all pillars:**
```bash
curl -X POST http://localhost:3002/api/social/research \
  -H "Authorization: Bearer <ADMIN_SECRET>"
```

**Generate one post:**
```bash
curl -X POST http://localhost:3002/api/social/generate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_SECRET>" \
  -d '{"pillar": "education"}'
```

Valid pillar values: `education`, `before_after`, `tips`, `proof`, `bts`

**List posts (with filters):**
```bash
# All drafts
curl "http://localhost:3002/api/social/posts?status=DRAFT"

# By pillar
curl "http://localhost:3002/api/social/posts?pillar=tips&status=APPROVED"
```

**Approve/reject a post:**
```bash
curl -X PATCH http://localhost:3002/api/social/posts/<POST_ID> \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_SECRET>" \
  -d '{"action": "approve"}'

curl -X PATCH http://localhost:3002/api/social/posts/<POST_ID> \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <ADMIN_SECRET>" \
  -d '{"action": "reject", "reason": "תמונה לא מתאימה"}'
```

---

## Image generation

Images are generated via Google AI Studio (your `GOOGLE_API_KEY`):

| Priority | Model | Notes |
|---|---|---|
| 1st | **Imagen 3.5** | Best quality, native 4:5 portrait ratio |
| 2nd | **Gemini 2.0 Flash image** | Fallback if Imagen quota exceeded |
| 3rd | **Replicate SDXL** | Optional (`REPLICATE_API_TOKEN`) |

All images are 1080×1350 px (Instagram portrait format) and stored on Cloudinary.

---

## Audio (TTS)

- Model: **ElevenLabs v3** (`eleven_v3`)
- Language: Hebrew (`he`)
- Content: hook + first 2 slide texts (~30–45 seconds)
- Stored on Cloudinary as MP3

To find a Hebrew voice ID:
1. Go to [elevenlabs.io/voice-library](https://elevenlabs.io/voice-library)
2. Filter by language → Hebrew
3. Click a voice → copy the Voice ID
4. Paste into `ELEVENLABS_VOICE_ID` in `.env.local`

---

## Content pillars

Each post is generated for one of 5 pillars. The daily job creates one post per pillar = 5 posts/day.

| Key | Hebrew | Focus |
|---|---|---|
| `education` | חינוך | Why landing pages and email marketing matter |
| `before_after` | לפני/אחרי | Customer transformation results |
| `tips` | טיפים | Actionable marketing tips |
| `proof` | הוכחה | Real numbers and testimonials |
| `bts` | מאחורי הקלעים | Behind-the-scenes at MailFlow |
