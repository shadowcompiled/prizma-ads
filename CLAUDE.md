# Social Media Automation — Project Context

## What This Project Is

An **autonomous social media content engine** for MailFlow — an Israeli SaaS landing page platform targeting small/medium businesses (salons, restaurants, freelancers, agencies, real estate, e-commerce).

The system generates, schedules, and publishes Hebrew-language social media content to Instagram and Facebook **without manual intervention**. Every day it wakes up, creates posts using AI, and publishes them on a schedule.

---

## The Goal

Give MailFlow a consistent, high-quality social media presence in Hebrew — without a social media manager. The system handles the full loop:

1. **Generate** — AI writes Hebrew captions, generates images, composes carousel videos (MP4)
2. **Schedule** — posts queued per pillar and time-slot (morning + evening)
3. **Publish** — Meta Graph API posts to Instagram/Facebook automatically
4. **Measure** — nightly sync pulls engagement metrics back into the DB

---

## Content Strategy (5 Pillars)

| Pillar | Purpose |
|--------|---------|
| **Education** | Teach businesses about landing pages & email marketing |
| **Before/After** | Show transformation results from using MailFlow |
| **Tips** | Quick actionable advice for Israeli SMB owners |
| **Proof/Testimonials** | Social proof, customer results |
| **BTS (Behind the Scenes)** | Build brand trust, humanize MailFlow |

Each day's schedule cycles through these pillars so the feed stays varied.

---

## Post Types

- **Feed Post** — Static image + Hebrew caption + hashtags
- **Story** — Vertical format, published to IG + FB stories
- **Reel** — Short video; carousels are composed as MP4 reels (36% more reach than static carousel)
- **Carousel** — 7–10 slides compiled into a single MP4 → published as Reel

---

## Tech Stack

| Concern | Technology |
|---------|-----------|
| Framework | Next.js 15 (React 19) + TypeScript |
| Database | PostgreSQL (Neon) + Prisma 6 |
| Text generation | Google Gemini 2.5 Flash |
| Image generation | Google Imagen 3 → Pollinations.ai fallback |
| Video composition | Sharp (slides) + FFmpeg (MP4 + music) |
| Voice/TTS | Google Cloud TTS Chirp3 HD (Hebrew male voice) |
| Social publishing | Meta Graph API v21 (Instagram + Facebook) |
| Job scheduling | Trigger.dev v3 (cloud cron jobs) |
| Media hosting | Cloudinary |
| Dev port | 3002 |

---

## Database Models

- **SocialPost** — generated posts with status lifecycle: `draft → scheduled → publishing → published / failed`
- **SocialAccount** — connected IG/FB accounts + access tokens
- **PostMetrics** — likes, comments, shares, saves, reach, impressions, video views
- **GenerationLog** — tracks every AI generation attempt (tokens, model, success/failure)

---

## Scheduled Jobs (Trigger.dev)

| Job | Time | What it does |
|-----|------|-------------|
| `daily-content-generation` | 4am UTC (7am IL) | Generates next day's posts for all pillars |
| `post-publisher` | Every 3 hours | Publishes due posts to Meta API |
| `metrics-sync` | 8pm UTC (11pm IL) | Pulls engagement data from Meta for last 30 days |

---

## Key Design Decisions

- **Carousels → Reels**: Slides compiled into MP4 and posted as Reels for higher algorithmic reach
- **Brand-agnostic config**: All MailFlow-specific content/colors/voice/schedule lives in `lib/config/brands/mailflow.ts` — zero hardcoding in libs
- **Hebrew-first**: All AI prompts, TTS, and UI are built for Hebrew RTL
- **Fallback chain**: Imagen 3 → Pollinations.ai (free) for image generation resilience
- **Stateless generation**: Each post generated fresh; no cross-brand or cross-run reuse
- **Separate DB**: Fully independent from the landing-template project

---

## Brand Config (MailFlow)

- **Colors**: Navy `#1a1f3c` + Orange `#f97316`
- **Voice**: Hebrew male (Google Chirp3 HD Orus), natural speech rate
- **Schedule**: 9am IL (morning) + 7pm IL (evening) — 2 posts/day
- **Hashtags**: 12 base brand hashtags always included
- **CTA**: Phone + WhatsApp link

---

## Local Development

```bash
npm run dev                         # Start dev server on :3002
npm run generate [pillar] [type]    # Test generation locally (no Meta API)
#   e.g: npm run generate education carousel
#   Output goes to ./output/

npm run db:generate   # Regenerate Prisma client
npm run db:push       # Push schema to DB
npm run db:seed       # Seed sample data
```

---

## Required Environment Variables

```
DATABASE_URL, DIRECT_URL
META_PAGE_ID, META_IG_ACCOUNT_ID, META_PAGE_ACCESS_TOKEN
GOOGLE_API_KEY
CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
TRIGGER_API_KEY, TRIGGER_PROJECT_ID
# Optional:
ELEVENLABS_API_KEY, AZURE_TTS_KEY, AZURE_TTS_REGION, NANO_BANANA_API_KEY
```

---

## Admin Dashboard

Route: `/admin/social`

- Live view of scheduled + published posts
- Engagement metrics per post
- Pillar distribution chart
- Status breakdown (draft / scheduled / publishing / published / failed)
- Hebrew RTL layout
