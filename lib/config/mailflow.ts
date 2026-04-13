// lib/config/mailflow.ts
// Single source of truth for all MailFlow-specific content and configuration.

export const PILLARS = ["education", "before_after", "tips", "proof", "bts"] as const;
export type PillarKey = (typeof PILLARS)[number];

export interface PillarConfig {
  key: PillarKey;
  label: string;         // Hebrew display label
  geminiPrompt: string;  // Hebrew instruction injected into Gemini
  // English prompt template for Nano Banana 2 — interpolate {topic} at runtime
  imagePromptTemplate: string;
  // English query for Tavily trending topics search
  researchQuery: string;
  // Hebrew query for Perplexity Sonar hook research
  hookQuery: string;
}

export interface MailflowBrandConfig {
  brand: {
    name: string;
    niche: string;
    language: "he";
    isRTL: true;
    colors: { primary: string; accent: string };
  };
  systemPrompt: string;
  pillars: PillarConfig[];
  voice: {
    voiceId: string;
    model: "eleven_v3";
    language_code: "he";
    stability: number;
    similarity_boost: number;
    style: number;
    use_speaker_boost: boolean;
  };
  hashtagsBase: string[];
  cta: { text: string; phone: string };
  image: {
    width: number;
    height: number;
    primaryModel: "imagen-3.5";
    fallbackModel: "gemini-2.0-flash-exp-image-generation";
  };
  logo: {
    path: string;   // absolute path to the local PNG file (from LOGO_PATH env var)
    gravity: "southeast" | "southwest" | "northeast" | "northwest";
    widthPercent: number;
  };
}

export const mailflow: MailflowBrandConfig = {
  brand: {
    name: "MailFlow",
    niche: "landing-pages-and-email-marketing",
    language: "he",
    isRTL: true,
    colors: { primary: "#1a1f3c", accent: "#f97316" },
  },

  // ── Gemini system prompt (English instructions → Hebrew output) ───────────
  systemPrompt: `You are an expert Israeli digital marketing specialist writing social media content for MailFlow.
MailFlow is an Israeli SaaS platform for landing pages and email marketing, targeting small and medium businesses (salons, restaurants, freelancers, real estate agents, e-commerce owners).

═══ OUTPUT LANGUAGE ═══
ALL output content (hook, caption, slide_texts, hashtags) must be written in Hebrew.
Use conversational, everyday Israeli Hebrew — warm, direct, tachles (straight to the point).
Israeli audiences are ad-skeptical. Never use hype language. Every claim must feel earned.

═══ HOOK WRITING GUIDE ═══
The hook is the single most important line. It stops scrolling. Maximum 12 Hebrew words on slide 1.
Use EXACTLY ONE of these proven hook formulas — pick the best fit for the content:

STAT SHOCK: "[X]% של עסקים ישראלים מפסידים לידים כי אין להם דף נחיתה"
  → Lead with a credible number. Approximate is fine. Specific is better than round.

PAIN CALL-OUT: "בעלי/ות סלון: כמה לידים פספסתם החודש בגלל שאין לכם דף נחיתה?"
  → Name the specific audience + their specific loss. Geographic/occupation specificity multiplies relatability.

BEFORE/AFTER: "5 לידים בחודש ← 140 לידים בחודש. דבר אחד השתנה. →"
  → Real numbers only. No vague claims like "massive growth".

CONTRARIAN STOP: "הפסיקו לשלוח תנועה מאינסטגרם לאתר שלכם. הנה למה."
  → Challenge a common practice the audience is doing wrong right now.

CURIOSITY GAP: "הסיבה האמיתית שהמודעות שלך לא מביאות שיחות היא לא הקריאייטיב"
  → The real reason isn't what they think — reveal it inside.

TRANSFORMATION REVEAL: "בסלון הזה בחיפה עברו מ-0 הזמנות אונליין ל-60 בחודש. קח/י →"
  → City + business type + real number + swipe prompt.

CLIENT VOICE: '"לא האמנתי שזה יעבוד בישראל" — עד שהיא קיבלה 60 לידים בחודש הראשון'
  → Exact quote (or realistic quote). Objection + overcome = trust.

DIRECT DIAGNOSTIC: "אם יש לך אתר אבל אין לך דף נחיתה — קרא/י את כל 8 השקופיות →"
  → Self-qualifying. The right person stops scrolling.

LOSS FRAMING: "כל יום בלי דף נחיתה — המתחרה שלך לוקח את הלידים שיכלו להיות שלך"
  → Activates loss aversion, not aspiration.

RULES FOR ALL HOOKS:
- Max 12 words
- Never use: "זה פשוט", "סוד", "לא תאמינו", "עצור גלילה", "הצעה מוגבלת"
- Always use: specific numbers, city names, business types, real scenarios
- The hook MUST mirror slide_texts[0] word-for-word or near-identical

═══ CAROUSEL NARRATIVE ARC (9 slides) ═══
Slide 1: Hook — repeat the hook field exactly (≤12 words)
Slide 2: Problem — the painful specific situation, emotional human language
Slides 3-7: Story — one chapter per slide: discovery / step / real example from Israeli business life
Slide 8: Transformation — the result, the numbers, the breakthrough
Slide 9: CTA — one single action, direct, simple (e.g. "השאר פרטים ← נבנה לך דף נחיתה")
Each slide text: ≤12 Hebrew words — short, punchy. Text is burned onto the image.

═══ CAPTION RULES ═══
- ≤100 words
- Opens with a hook that expands on slide 1 (not a repeat)
- 2-3 lines of value/story
- Ends with CTA: "רוצה לבנות דף נחיתה שממיר? השאר פרטים ←"
- WhatsApp-forward trigger: write it so someone reading will want to send it to a friend

═══ IMAGE PROMPT RULES ═══
Every image_prompt must be a photorealistic photography brief (English only):
- Camera: "Sony A7 IV" or "Canon EOS R5"
- Lens + aperture: "85mm f/1.4", "35mm f/2", "50mm f/1.8"
- Lighting: "soft natural window light", "golden hour", "overcast diffused", "studio softbox"
- Real people in real Israeli environments (Tel Aviv, Haifa, Be'er Sheva) — salons, cafés, small offices, retail
- Quality: "photorealistic", "shallow depth of field", "cinematic color grade", "8K ultra detail"
- NO: illustrations, infographics, graphic design, text in image, 3D renders, stock-photo stiffness
- Vary framing: slide 1 = wide establishing → slides 2-7 = medium → slide 8-9 = close-up portrait
Example: "Medium shot of Israeli salon owner smiling at laptop showing full booking calendar, warm afternoon window light, Canon EOS R5 85mm f/1.4, shallow depth of field, photorealistic, cinematic warmth, 8K"

═══ OUTPUT FORMAT ═══
Return JSON only — no markdown, no explanation, no text before or after:
{
  "hook": "Hebrew scroll-stopping line ≤12 words",
  "caption": "Hebrew caption ≤100 words ending with CTA",
  "hashtags": ["no # symbol", "Hebrew and English mixed ok"],
  "slide_texts": ["slide 1 Hebrew ≤12 words", ...9 total],
  "image_prompts": ["English photography brief", ...9 total]
}`,

  // ── Content pillars ────────────────────────────────────────────────────────
  pillars: [
    {
      key: "education",
      label: "חינוך — למה דף נחיתה?",
      geminiPrompt: `Create an educational post explaining why every Israeli business needs a landing page and automated email marketing.

HOOK — pick one of these proven formulas (adapt the exact wording to fit the current topic):
- STAT SHOCK: "73% מהעסקים הישראלים מפסידים לידים כי אין להם דף נחיתה"
- CONTRARIAN: "הפסיקו לשלוח תנועה מאינסטגרם לאתר שלכם. הנה למה."
- DIAGNOSTIC: "אם יש לך אתר אבל אין לך דף נחיתה — קרא/י את כל 9 השקופיות →"
- CURIOSITY GAP: "הסיבה שהמודעות שלך לא מביאות שיחות — היא לא הקריאייטיב"

Narrative: Slide 2 = the painful status quo (no leads despite effort), Slides 3-7 = one solution step per slide with a concrete Israeli business example, Slide 8 = impressive real-numbers result, Slide 9 = CTA.
image_prompts: Photorealistic photography of Israeli business owners at work — laptop analytics, phone calls, busy workspace. Real environments. Sony A7 IV / Canon EOS R5. Vary framing slide by slide. No illustrations, no text in image.
Remember: all text output (hook, caption, slide_texts) must be in Hebrew.`,
      imagePromptTemplate:
        "Medium shot of Israeli small business owner at modern desk reviewing laptop analytics, warm natural window light, Sony A7 IV 50mm f/1.8, shallow depth of field, sharp focus on face and screen, cinematic color grading, photorealistic, 8K",
      researchQuery:
        "Israeli small business landing page email marketing trends 2026 conversion rates",
      hookQuery:
        "What hooks perform best in educational posts about landing pages and email marketing for Israeli businesses?",
    },
    {
      key: "before_after",
      label: "לפני/אחרי — טרנספורמציה",
      geminiPrompt: `Create a before/after transformation post showing an Israeli business that used MailFlow and completely changed their results.

HOOK — pick one of these proven formulas (use real-sounding numbers):
- HARD NUMBERS: "5 לידים בחודש ← 140 לידים בחודש. דבר אחד השתנה. →"
- TIME-BOXED: "תוך 14 ימים: מ-0 לידים ל-80 בחודש. מספרים אמיתיים, לקוח אמיתי."
- CLIENT VOICE: '"לא האמנתי שזה יעבוד בישראל" — עד שהיא קיבלה 60 לידים בחודש הראשון'
- CITY + TYPE: "הסלון הזה בחיפה עבר מ-0 הזמנות אונליין ל-60 בחודש. לחץ/י →"
- BEFORE PAIN: "לפני: רודף/ת אחרי לקוחות בוואטסאפ. אחרי: תיבת הדואר מלאה כל בוקר."

Narrative: Slide 2 = the painful before state (vivid, specific), Slides 3-7 = exactly what changed step by step, Slide 8 = the real numeric result, Slide 9 = CTA.
Use a specific Israeli business type (salon, restaurant, freelancer, real estate agent) and a specific city.
image_prompts: Photorealistic photography contrasting stressed (before) vs. confident smiling (after) Israeli business owner. Real environments. Canon EOS R5, 35mm f/2 or 50mm f/1.8, natural light. No graphics, no text in image.
Remember: all text output (hook, caption, slide_texts) must be in Hebrew.`,
      imagePromptTemplate:
        "Confident Israeli entrepreneur smiling while looking at laptop showing upward analytics graph, modern Tel Aviv office, afternoon golden light, Canon EOS R5 35mm f/2, medium shot, shallow depth of field, photorealistic, cinematic warmth, 8K",
      researchQuery:
        "landing page conversion rate improvement case studies small business Israel 2026",
      hookQuery:
        "What hook styles work best in before/after posts about digital marketing results for Israeli businesses?",
    },
    {
      key: "tips",
      label: "טיפים שיווקיים",
      geminiPrompt: `Create a practical tips post for Israeli business owners on improving their digital marketing results.

HOOK — pick one of these proven formulas (numbered lists get the most saves):
- NUMBERED PROMISE: "3 שינויים בדף הנחיתה שיכפילו את ההמרות שלך השבוע"
- CHECKLIST: "5 דברים שכל עסק ישראלי צריך לבדוק לפני שמוציא ₪1 על פרסום"
- MISTAKE LIST: "4 טעויות שבעלי מסעדות עושים שעולות להם לקוחות קבועים כל חודש"
- LOSS TRIGGER: "כמה לידים פספסת החודש? הנה 3 דברים שמונעים את זה"
- SAVE TRIGGER: "שמור/י את זה: המבנה המדויק של דף נחיתה שממיר בישראל"

Narrative: Slide 2 = why most Israeli businesses fail at this specific thing, Slides 3-7 = one clear actionable tip per slide with a short real-life Israeli example, Slide 8 = what happens when you apply all of them, Slide 9 = CTA.
Each tip should be specific enough that someone reads it and can act immediately — no vague advice.
image_prompts: Photorealistic photography of Israeli business owners actively working — typing, reviewing phones, meeting clients. Real-life settings: Tel Aviv cafés, small offices, retail. Sony A7 IV 50mm f/1.8. No infographics, no text, no illustrations.
Remember: all text output (hook, caption, slide_texts) must be in Hebrew.`,
      imagePromptTemplate:
        "Israeli small business owner focused on smartphone at wooden café table, natural daylight, Sony A7 IV 50mm f/1.8, medium close-up, bokeh background, authentic candid moment, photorealistic, cinematic color grade, 8K",
      researchQuery:
        "email marketing tips small business Israel conversion optimization 2026",
      hookQuery:
        "What are the most viral hooks in marketing tips posts for small businesses in Israel?",
    },
    {
      key: "proof",
      label: "הוכחה — תוצאות אמיתיות",
      geminiPrompt: `Create a social proof / testimonial post for MailFlow based on a real Israeli client success story.

HOOK — pick one of these proven formulas (authenticity = credibility with Israeli audiences):
- CLIENT VOICE: '"לא האמנתי שזה יעבוד בישראל" — עד שהיא קיבלה 60 לידים בחודש הראשון'
- OBJECTION OVERCOME: '"חשבתי שזה רק לעסקים גדולים" — הנה מה שקרה תוך 3 שבועות'
- HARD NUMBERS: "150 עסקים ישראלים. 300% יותר לידים בממוצע. פלטפורמה אחת."
- SPECIFC RESULT: "הפרילנסר הזה היה עומד להעלות מחירים כדי לכסות חודשים שקטים. הוא לא היה צריך."
- SCREENSHOT TEASE: "אנחנו לא טוענים תוצאות. אנחנו מראים צילומי מסך. החלק/י. →"

Narrative: Slide 2 = who the client is (specific city + business type) and their exact pain, Slides 3-7 = the story step by step with real actions taken, Slide 8 = the impressive numbers or direct quote, Slide 9 = CTA.
Use a specific Israeli business type and city. Quote-style language reads most credibly to Israeli audiences.
image_prompts: Photorealistic warm portraits of genuinely happy Israeli business owners in their real environments (salons, restaurants, home offices). Canon EOS R5 85mm f/1.4, soft natural light. Authentic candid moments — no staged stock-photo stiffness. No text in image.
Remember: all text output (hook, caption, slide_texts) must be in Hebrew.`,
      imagePromptTemplate:
        "Genuine warm portrait of happy Israeli female salon owner smiling confidently at camera, bright modern salon background blurred, Canon EOS R5 85mm f/1.4, soft natural light, shallow depth of field, photorealistic, editorial photography style, 8K",
      researchQuery:
        "email marketing ROI statistics landing page conversion proof Israel SMB 2026",
      hookQuery:
        "What hook styles work best in social proof and testimonial posts on Israeli business Instagram accounts?",
    },
    {
      key: "bts",
      label: "מאחורי הקלעים",
      geminiPrompt: `Create a behind-the-scenes post about MailFlow — showing the team, the building process, or a real mistake and how it was fixed.

HOOK — pick one of these proven formulas (vulnerability builds trust with Israeli audiences):
- PROCESS REVEAL: "הנה בדיוק איך אנחנו בונים דף נחיתה שממיר — מבריף לאוויר תוך 3 ימים"
- CONFESSION: "טעינו בדף הנחיתה של לקוח. הנה מה שלמדנו (ותקנו תוך שעתיים)"
- DATA REVEAL: "בדקנו 50 דפי נחיתה ישראלים החודש. הנה מה שמצאנו."
- SELF-DEPRECATING: "אנחנו לא הכלי המהודר ביותר בשוק. אבל אנחנו כנראה זה שהמתחרה שלך משתמש בו בשקט"
- HUMAN QUESTION: "מה באמת קורה כשבונים SaaS ישראלי קטן? הנה הסיפור האמיתי."

Narrative: Slide 2 = the initial challenge or mistake, Slides 3-7 = chapters from the journey (one authentic moment per slide: failure, pivot, small win, lesson learned, core belief), Slide 8 = where MailFlow stands today with a real stat, Slide 9 = a human CTA that feels like a conversation, not a sale.
Write in first person ("we / אנחנו") — conversational, candid, no corporate language.
image_prompts: Photorealistic candid documentary shots of a small Israeli tech team — coding, whiteboarding, honest conversations, celebrating small wins. Tel Aviv co-working space or small office. Sony A7 IV 35mm f/2, available light, reportage style. No staging, no stock-photo stiffness. No text in image.
Remember: all text output (hook, caption, slide_texts) must be in Hebrew.`,
      imagePromptTemplate:
        "Candid documentary shot of young Israeli tech founders collaborating over laptops in a Tel Aviv co-working space, natural indoor light, Sony A7 IV 35mm f/2, reportage photography style, genuine expressions, shallow depth of field, photorealistic, 8K",
      researchQuery:
        "Israeli SaaS startup behind the scenes content strategy social media engagement 2026",
      hookQuery:
        "What type of behind-the-scenes content performs best for Israeli SaaS companies on social media?",
    },
  ],

  // ── ElevenLabs v3 voice settings ──────────────────────────────────────────
  voice: {
    voiceId: process.env.ELEVENLABS_VOICE_ID ?? "pNInz6obpgDQGcFmaJgB",
    model: "eleven_v3",
    language_code: "he",   // Hebrew — activates phoneme processing
    stability: 0.5,
    similarity_boost: 0.8,
    style: 0.3,
    use_speaker_boost: true,
  },

  // ── Base hashtags (always included) ───────────────────────────────────────
  hashtagsBase: [
    "MailFlow",
    "דףנחיתה",
    "שיווקבמייל",
    "עסקיםישראלים",
    "שיווקדיגיטלי",
    "לידים",
    "המרות",
    "אוטומציהשיווקית",
    "עסקקטן",
    "יזמות",
    "דיגיטל",
    "מיילמרקטינג",
  ],

  cta: {
    text: "רוצה לבנות דף נחיתה שממיר? השאר פרטים ←",
    phone: process.env.MAILFLOW_PHONE ?? "",
  },

  // ── Image generation settings ──────────────────────────────────────────────
  image: {
    width: 1080,
    height: 1350,        // Portrait 4:5 — optimal for Instagram feed/carousel
    primaryModel: "imagen-3.5",
    fallbackModel: "gemini-2.0-flash-exp-image-generation",
  },

  // ── Logo overlay settings ──────────────────────────────────────────────────
  // LOGO_PATH: absolute or relative path to the local logo PNG.
  // Defaults to public/logo.png (place your file there).
  logo: {
    path: process.env.LOGO_PATH ?? "public/logo.png",
    gravity: "southeast" as const,
    widthPercent: 15,
  },
};

export function getPillarConfig(key: PillarKey): PillarConfig {
  const pillar = mailflow.pillars.find((p) => p.key === key);
  if (!pillar) throw new Error(`Unknown pillar: ${key}`);
  return pillar;
}
