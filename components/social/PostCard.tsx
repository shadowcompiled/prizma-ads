"use client";

import Image from "next/image";
import { useState, useCallback } from "react";

export interface PostCardPost {
  id: string;
  hook: string;
  caption: string;
  hashtags: string[];
  slide_texts: string[];
  image_urls: string[];
  audio_url: string | null;
  video_url?: string | null;
  pillar: string;
  post_type: string;
  status: string;
  created_at: Date | string;
}

const PILLAR_LABELS: Record<string, string> = {
  education: "חינוך",
  before_after: "לפני/אחרי",
  tips: "טיפים",
  proof: "הוכחה",
  bts: "מאחורי הקלעים",
};

const PILLAR_COLORS: Record<string, string> = {
  education:    "#3b82f6",
  before_after: "#8b5cf6",
  tips:         "#10b981",
  proof:        "#f59e0b",
  bts:          "#ec4899",
};

const STATUS_CONFIG: Record<string, { label: string; dot: string; bg: string; text: string }> = {
  DRAFT:     { label: "טיוטה",   dot: "#f59e0b", bg: "rgba(245,158,11,0.12)",  text: "#fbbf24" },
  APPROVED:  { label: "אושר",    dot: "#10b981", bg: "rgba(16,185,129,0.12)",  text: "#34d399" },
  REJECTED:  { label: "נדחה",    dot: "#ef4444", bg: "rgba(239,68,68,0.12)",   text: "#f87171" },
  SCHEDULED: { label: "מתוזמן",  dot: "#3b82f6", bg: "rgba(59,130,246,0.12)",  text: "#60a5fa" },
  PUBLISHED: { label: "פורסם",   dot: "#8b5cf6", bg: "rgba(139,92,246,0.12)",  text: "#a78bfa" },
  FAILED:    { label: "נכשל",    dot: "#ef4444", bg: "rgba(239,68,68,0.12)",   text: "#f87171" },
};

interface PostCardProps {
  post: PostCardPost;
  showActions?: boolean;
  onApprove?: (id: string) => Promise<void>;
  onReject?: (id: string, reason: string) => Promise<void>;
}

export function PostCard({ post, showActions, onApprove, onReject }: PostCardProps) {
  const [loading, setLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [done, setDone] = useState(false);
  const [approvedPost, setApprovedPost] = useState<PostCardPost | null>(null);
  const [imgError, setImgError] = useState<Record<number, boolean>>({});
  const [showCaption, setShowCaption] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const hasImages = post.image_urls.length > 0;
  const isReel = post.post_type === "reel" && post.video_url;
  const status = STATUS_CONFIG[post.status] ?? { label: post.status, dot: "#6b7280", bg: "rgba(107,114,128,0.12)", text: "#9ca3af" };
  const pillarColor = PILLAR_COLORS[post.pillar] ?? "#6b7280";

  const createdAt = new Date(post.created_at).toLocaleString("he-IL", {
    day: "2-digit", month: "2-digit", year: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });

  const prev = useCallback(() => {
    setActiveSlide(i => (i - 1 + post.image_urls.length) % post.image_urls.length);
  }, [post.image_urls.length]);

  const next = useCallback(() => {
    setActiveSlide(i => (i + 1) % post.image_urls.length);
  }, [post.image_urls.length]);

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  }

  async function handleApprove() {
    if (!onApprove) return;
    setLoading(true);
    await onApprove(post.id);
    // Re-fetch approved post to get all fields for the publish guide
    try {
      const updated = await fetch(`/api/social/posts/${post.id}`).then(r => r.json());
      setApprovedPost(updated);
    } catch {
      setApprovedPost(post);
    }
    setDone(true);
    setLoading(false);
  }

  async function handleReject() {
    if (!onReject) return;
    if (!showRejectInput) { setShowRejectInput(true); return; }
    setLoading(true);
    await onReject(post.id, rejectReason);
    setDone(true);
    setLoading(false);
  }

  if (done) {
    const p = approvedPost ?? post;
    const hashtags = p.hashtags.map(h => `#${h}`).join(" ");
    const imageCount = p.image_urls.length;

    return (
      <div style={{
        background: "linear-gradient(160deg, #1a2035 0%, #1e2844 100%)",
        borderRadius: 20,
        border: "1px solid rgba(255,255,255,0.07)",
        overflow: "hidden",
        boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
      }}>
        {/* Header */}
        <div style={{
          background: "linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.05))",
          borderBottom: "1px solid rgba(16,185,129,0.2)",
          padding: "14px 16px",
          display: "flex", alignItems: "center", gap: 10,
        }}>
          <div style={{
            width: 28, height: 28, borderRadius: "50%",
            background: "rgba(16,185,129,0.2)",
            border: "1px solid rgba(16,185,129,0.4)",
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "#34d399", fontSize: 14, flexShrink: 0,
          }}>✓</div>
          <div>
            <p style={{ color: "#34d399", fontSize: 13, fontWeight: 700, margin: 0 }}>אושר בהצלחה</p>
            <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 11, margin: 0 }}>הנה מה לעשות עכשיו</p>
          </div>
        </div>

        <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>

          {/* Download section */}
          <div>
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", margin: "0 0 8px", textTransform: "uppercase" }}>
              📥 הורדת קבצים
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <a
                href={`/api/social/posts/${p.id}/download-zip`}
                download
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  background: "rgba(249,115,22,0.12)",
                  border: "1px solid rgba(249,115,22,0.25)",
                  borderRadius: 10, padding: "7px 12px",
                  color: "#fb923c", fontSize: 12, fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                ⬇ ZIP ({imageCount} תמונות + כיתוב)
              </a>
              {p.audio_url && (
                <a
                  href={p.audio_url}
                  download
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6,
                    background: "rgba(139,92,246,0.12)",
                    border: "1px solid rgba(139,92,246,0.25)",
                    borderRadius: 10, padding: "7px 12px",
                    color: "#a78bfa", fontSize: 12, fontWeight: 600,
                    textDecoration: "none",
                  }}
                >
                  🔊 אודיו
                </a>
              )}
            </div>
          </div>

          {/* Copy section */}
          <div>
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", margin: "0 0 8px", textTransform: "uppercase" }}>
              📋 העתקת תוכן
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {[
                { key: "hook", label: "הוק", value: p.hook },
                { key: "caption", label: "כיתוב", value: p.caption },
                { key: "hashtags", label: "האשטאגים", value: hashtags },
              ].map(({ key, label, value }) => (
                <div key={key} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  background: "rgba(255,255,255,0.04)",
                  borderRadius: 8, padding: "6px 10px",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}>
                  <span style={{ color: "rgba(255,255,255,0.45)", fontSize: 11, direction: "rtl" }}>
                    {label}: <span style={{ color: "rgba(255,255,255,0.7)" }}>{value.slice(0, 35)}{value.length > 35 ? "..." : ""}</span>
                  </span>
                  <button
                    onClick={() => copyText(value, key)}
                    style={{
                      background: copied === key ? "rgba(16,185,129,0.15)" : "rgba(255,255,255,0.07)",
                      border: "1px solid rgba(255,255,255,0.12)",
                      borderRadius: 6, padding: "3px 8px",
                      color: copied === key ? "#34d399" : "rgba(255,255,255,0.5)",
                      fontSize: 10, cursor: "pointer", flexShrink: 0, marginRight: 8,
                      transition: "all 0.15s",
                    }}
                  >
                    {copied === key ? "הועתק ✓" : "העתק"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Publishing steps */}
          <div>
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", margin: "0 0 8px", textTransform: "uppercase" }}>
              📱 שלבי פרסום ב-Instagram
            </p>
            <ol style={{ margin: 0, padding: "0 16px", listStyle: "decimal" }}>
              {[
                "הורד את ה-ZIP ופתח את התמונות",
                "פתח Instagram ← לחץ + ← פוסט",
                "בחר את 9 התמונות לפי הסדר",
                "הדבק את הכיתוב בתיבת הטקסט",
                "פרסם ← הוסף האשטאגים בתגובה הראשונה",
              ].map((step, i) => (
                <li key={i} style={{
                  color: "rgba(255,255,255,0.5)", fontSize: 11,
                  lineHeight: 1.7, direction: "rtl",
                }}>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>

        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{
      background: "linear-gradient(160deg, #1a2035 0%, #1e2844 100%)",
      borderRadius: 20,
      border: "1px solid rgba(255,255,255,0.07)",
      overflow: "hidden",
      boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
      display: "flex",
      flexDirection: "column",
    }}>

      {/* ── Media section ──────────────────────────────────────── */}
      <div style={{ position: "relative", aspectRatio: "4/5", background: "#0d1117", overflow: "hidden" }}>

        {isReel ? (
          /* Video player for reels */
          <video
            src={post.video_url!}
            controls
            playsInline
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : hasImages && !imgError[activeSlide] ? (
          /* Image carousel */
          <>
            <Image
              src={post.image_urls[activeSlide]}
              alt={`שקופית ${activeSlide + 1}`}
              fill
              className="object-cover"
              sizes="(max-width: 640px) 100vw, 380px"
              onError={() => setImgError(prev => ({ ...prev, [activeSlide]: true }))}
              priority={activeSlide === 0}
            />

            {/* Slide count badge */}
            {post.image_urls.length > 1 && (
              <div style={{
                position: "absolute", top: 12, right: 12,
                background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)",
                borderRadius: 20, padding: "3px 10px",
                color: "white", fontSize: 11, fontWeight: 600,
                border: "1px solid rgba(255,255,255,0.15)",
              }}>
                {activeSlide + 1} / {post.image_urls.length}
              </div>
            )}

            {/* Prev arrow */}
            {post.image_urls.length > 1 && (
              <button
                onClick={prev}
                aria-label="הקודם"
                style={{
                  position: "absolute", left: 0, top: 0, bottom: 0,
                  width: 44, display: "flex", alignItems: "center", justifyContent: "center",
                  background: "linear-gradient(to right, rgba(0,0,0,0.35), transparent)",
                  border: "none", cursor: "pointer", color: "white", fontSize: 20,
                  opacity: 0.8, transition: "opacity 0.15s",
                }}
                onMouseEnter={e => (e.currentTarget.style.opacity = "1")}
                onMouseLeave={e => (e.currentTarget.style.opacity = "0.8")}
              >
                ‹
              </button>
            )}

            {/* Next arrow */}
            {post.image_urls.length > 1 && (
              <button
                onClick={next}
                aria-label="הבא"
                style={{
                  position: "absolute", right: 0, top: 0, bottom: 0,
                  width: 44, display: "flex", alignItems: "center", justifyContent: "center",
                  background: "linear-gradient(to left, rgba(0,0,0,0.35), transparent)",
                  border: "none", cursor: "pointer", color: "white", fontSize: 20,
                  opacity: 0.8, transition: "opacity 0.15s",
                }}
                onMouseEnter={e => (e.currentTarget.style.opacity = "1")}
                onMouseLeave={e => (e.currentTarget.style.opacity = "0.8")}
              >
                ›
              </button>
            )}

            {/* Slide text gradient overlay */}
            {post.slide_texts[activeSlide] && (
              <div style={{
                position: "absolute", bottom: 0, left: 0, right: 0,
                background: "linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.4) 60%, transparent 100%)",
                padding: "36px 14px 14px",
              }}>
                <p style={{
                  color: "white", fontSize: 13, fontWeight: 600,
                  lineHeight: 1.4, direction: "rtl", textAlign: "right",
                  textShadow: "0 1px 4px rgba(0,0,0,0.5)",
                  margin: 0,
                }}>
                  {post.slide_texts[activeSlide]}
                </p>
              </div>
            )}

            {/* Dot indicators */}
            {post.image_urls.length > 1 && (
              <div style={{
                position: "absolute", bottom: 10, left: 0, right: 0,
                display: "flex", justifyContent: "center", gap: 5,
                paddingBottom: post.slide_texts[activeSlide] ? 0 : 4,
              }}>
                {post.image_urls.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveSlide(i)}
                    style={{
                      width: i === activeSlide ? 18 : 6,
                      height: 6,
                      borderRadius: 3,
                      background: i === activeSlide ? "#f97316" : "rgba(255,255,255,0.4)",
                      border: "none", cursor: "pointer", padding: 0,
                      transition: "all 0.2s ease",
                    }}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          /* Empty state */
          <div style={{
            width: "100%", height: "100%",
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 8,
          }}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5">
              <rect x="3" y="3" width="18" height="18" rx="3"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <path d="m21 15-5-5L5 21"/>
            </svg>
            <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 12 }}>אין תמונות</span>
          </div>
        )}
      </div>

      {/* ── Info section ─────────────────────────────────────────── */}
      <div style={{ padding: "14px 16px 0", flex: 1, display: "flex", flexDirection: "column" }}>

        {/* Badges row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{
            display: "flex", alignItems: "center", gap: 5,
            background: status.bg, borderRadius: 20,
            padding: "3px 10px",
          }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: status.dot, flexShrink: 0 }} />
            <span style={{ color: status.text, fontSize: 11, fontWeight: 600 }}>{status.label}</span>
          </div>

          <div style={{
            display: "flex", alignItems: "center", gap: 5,
            background: `${pillarColor}18`, borderRadius: 20,
            padding: "3px 10px", border: `1px solid ${pillarColor}30`,
          }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: pillarColor, flexShrink: 0 }} />
            <span style={{ color: pillarColor, fontSize: 11, fontWeight: 600 }}>
              {PILLAR_LABELS[post.pillar] ?? post.pillar}
            </span>
          </div>
        </div>

        {/* Hook */}
        <p style={{
          color: "rgba(255,255,255,0.92)", fontSize: 14, fontWeight: 700,
          lineHeight: 1.45, margin: "0 0 8px", direction: "rtl",
        }}>
          {post.hook}
        </p>

        {/* Caption toggle */}
        <div style={{ marginBottom: 8 }}>
          <p style={{
            color: "rgba(255,255,255,0.45)", fontSize: 12, lineHeight: 1.5,
            margin: 0, direction: "rtl",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitBoxOrient: "vertical" as const,
            WebkitLineClamp: showCaption ? 999 : 2,
          } as React.CSSProperties}>
            {post.caption}
          </p>
          {post.caption.length > 80 && (
            <button
              onClick={() => setShowCaption(v => !v)}
              style={{
                color: "#f97316", fontSize: 11, background: "none",
                border: "none", cursor: "pointer", padding: "2px 0", marginTop: 2,
              }}
            >
              {showCaption ? "פחות" : "עוד..."}
            </button>
          )}
        </div>

        {/* Hashtags */}
        <div style={{
          display: "flex", flexWrap: "wrap", gap: 4,
          marginBottom: 10, direction: "rtl",
        }}>
          {post.hashtags.slice(0, 6).map((tag) => (
            <span key={tag} style={{
              background: "rgba(249,115,22,0.1)", color: "#fb923c",
              fontSize: 10, borderRadius: 4, padding: "2px 6px",
              border: "1px solid rgba(249,115,22,0.18)",
            }}>
              #{tag}
            </span>
          ))}
          {post.hashtags.length > 6 && (
            <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 10, padding: "2px 4px" }}>
              +{post.hashtags.length - 6}
            </span>
          )}
        </div>

        {/* Audio player */}
        {post.audio_url && (
          <div style={{ marginBottom: 10 }}>
            <audio
              controls
              style={{ width: "100%", height: 32, filter: "invert(1) hue-rotate(180deg) brightness(0.8)" }}
            >
              <source src={post.audio_url} type="audio/mpeg" />
            </audio>
          </div>
        )}

        {/* Meta row */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          marginBottom: 12,
        }}>
          <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 10 }}>{createdAt}</span>
          <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 10 }}>
            {hasImages ? `${post.image_urls.length} תמונות` : ""}
            {isReel ? " · ריל" : ""}
          </span>
        </div>
      </div>

      {/* ── Action buttons ────────────────────────────────────────── */}
      {showActions && (
        <div style={{ padding: "0 16px 16px" }}>
          {showRejectInput && (
            <input
              type="text"
              placeholder="סיבת הדחייה (אופציונלי)"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              style={{
                width: "100%", boxSizing: "border-box",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10, padding: "8px 12px",
                color: "rgba(255,255,255,0.8)", fontSize: 12,
                outline: "none", marginBottom: 8, direction: "rtl",
              }}
            />
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={handleApprove}
              disabled={loading}
              style={{
                flex: 1,
                background: loading ? "rgba(16,185,129,0.3)" : "linear-gradient(135deg, #059669, #10b981)",
                color: "white", border: "none", borderRadius: 12,
                padding: "10px 0", fontSize: 13, fontWeight: 700,
                cursor: loading ? "not-allowed" : "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                boxShadow: loading ? "none" : "0 4px 12px rgba(16,185,129,0.25)",
                transition: "all 0.15s",
              }}
            >
              {loading ? (
                <span style={{ display: "inline-block", width: 14, height: 14, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", animation: "spin 0.7s linear infinite" }} />
              ) : (
                <>✓ אשר</>
              )}
            </button>
            <button
              onClick={handleReject}
              disabled={loading}
              style={{
                flex: 1,
                background: loading ? "rgba(239,68,68,0.3)" : showRejectInput ? "linear-gradient(135deg, #b91c1c, #ef4444)" : "rgba(239,68,68,0.12)",
                color: showRejectInput ? "white" : "#f87171",
                border: showRejectInput ? "none" : "1px solid rgba(239,68,68,0.3)",
                borderRadius: 12, padding: "10px 0",
                fontSize: 13, fontWeight: 700,
                cursor: loading ? "not-allowed" : "pointer",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                transition: "all 0.15s",
              }}
            >
              {loading ? "..." : showRejectInput ? "✗ שלח" : "✗ דחה"}
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
