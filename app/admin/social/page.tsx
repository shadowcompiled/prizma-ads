import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { StatsOverview, PILLAR_LABELS } from "@/components/social/StatsOverview";
import { GenerateButton } from "@/components/social/GenerateButton";

const STATUS_CONFIG: Record<string, { label: string; dot: string; bg: string; text: string }> = {
  DRAFT:     { label: "טיוטה",   dot: "#f59e0b", bg: "rgba(245,158,11,0.12)",  text: "#fbbf24" },
  APPROVED:  { label: "אושר",    dot: "#10b981", bg: "rgba(16,185,129,0.12)",  text: "#34d399" },
  REJECTED:  { label: "נדחה",    dot: "#ef4444", bg: "rgba(239,68,68,0.12)",   text: "#f87171" },
  SCHEDULED: { label: "מתוזמן",  dot: "#3b82f6", bg: "rgba(59,130,246,0.12)",  text: "#60a5fa" },
  PUBLISHED: { label: "פורסם",   dot: "#8b5cf6", bg: "rgba(139,92,246,0.12)",  text: "#a78bfa" },
  FAILED:    { label: "נכשל",    dot: "#ef4444", bg: "rgba(239,68,68,0.12)",   text: "#f87171" },
};

const POST_TYPE_LABELS: Record<string, string> = {
  feed: "פיד",
  story: "סטורי",
  reel: "ריל",
  carousel: "קרוסלה",
};

export default async function SocialDashboard() {
  const [counts, recentPosts] = await Promise.all([
    prisma.socialPost.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
    prisma.socialPost.findMany({
      orderBy: { created_at: "desc" },
      take: 20,
      select: {
        id: true,
        hook: true,
        pillar: true,
        post_type: true,
        status: true,
        image_urls: true,
        created_at: true,
      },
    }),
  ]);

  const stats = {
    DRAFT: counts.find((c) => c.status === "DRAFT")?._count.id ?? 0,
    APPROVED: counts.find((c) => c.status === "APPROVED")?._count.id ?? 0,
    REJECTED: counts.find((c) => c.status === "REJECTED")?._count.id ?? 0,
    total: counts.reduce((sum, c) => sum + c._count.id, 0),
  };

  const draftCount = stats.DRAFT;

  return (
    <div
      dir="rtl"
      style={{
        minHeight: "100vh",
        background: "linear-gradient(160deg, #0c1120 0%, #0f172a 50%, #0c1120 100%)",
        padding: "32px 24px",
        fontFamily: "var(--font-heebo), 'Heebo', sans-serif",
      }}
    >
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>

        {/* ── Header ────────────────────────────────────────────── */}
        <div style={{
          display: "flex", alignItems: "flex-start",
          justifyContent: "space-between", marginBottom: 40,
          flexWrap: "wrap", gap: 16,
        }}>
          <div>
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              background: "rgba(249,115,22,0.1)",
              border: "1px solid rgba(249,115,22,0.2)",
              borderRadius: 20, padding: "4px 12px",
              marginBottom: 10,
            }}>
              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#f97316" }} />
              <span style={{ color: "#fb923c", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em" }}>
                MAILFLOW SOCIAL
              </span>
            </div>

            <h1 style={{
              color: "rgba(255,255,255,0.92)", fontSize: 28, fontWeight: 800,
              margin: 0, letterSpacing: "-0.5px",
            }}>
              לוח בקרה
            </h1>
            <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 14, margin: "6px 0 0" }}>
              ניהול תוכן רשתות חברתיות
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <GenerateButton />

            {draftCount > 0 && (
              <Link
                href="/admin/social/approve"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 8,
                  background: "linear-gradient(135deg, #ea580c, #f97316)",
                  borderRadius: 14, padding: "10px 18px",
                  color: "white", fontSize: 13, fontWeight: 700,
                  textDecoration: "none",
                  boxShadow: "0 4px 16px rgba(249,115,22,0.3)",
                  transition: "opacity 0.15s",
                }}
              >
                <span style={{
                  background: "rgba(255,255,255,0.2)",
                  borderRadius: "50%", width: 22, height: 22,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 12, fontWeight: 800,
                }}>
                  {draftCount}
                </span>
                אישור פוסטים
              </Link>
            )}
          </div>
        </div>

        {/* ── Stats ─────────────────────────────────────────────── */}
        <StatsOverview stats={stats} />

        {/* ── Recent posts table ─────────────────────────────────── */}
        <div style={{
          background: "linear-gradient(160deg, #141b2d 0%, #16213a 100%)",
          borderRadius: 20,
          border: "1px solid rgba(255,255,255,0.07)",
          overflow: "hidden",
          boxShadow: "0 4px 24px rgba(0,0,0,0.3)",
        }}>
          <div style={{
            padding: "18px 24px",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <h2 style={{
              color: "rgba(255,255,255,0.8)", fontSize: 15,
              fontWeight: 700, margin: 0,
            }}>
              פוסטים אחרונים
            </h2>
            <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 12 }}>
              {recentPosts.length} רשומות
            </span>
          </div>

          {recentPosts.length === 0 ? (
            <div style={{
              padding: "64px 24px",
              display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 10,
            }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1.5">
                <rect x="3" y="3" width="18" height="18" rx="3"/>
                <path d="M8 12h8M12 8v8"/>
              </svg>
              <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 15, fontWeight: 600, margin: 0 }}>
                אין פוסטים עדיין
              </p>
              <p style={{ color: "rgba(255,255,255,0.2)", fontSize: 13, margin: 0 }}>
                הפעל יצירת תוכן ידנית או המתן לשעה 07:00
              </p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                    {["הוק", "עמוד", "סוג", "תמונות", "סטטוס", "תאריך", ""].map((h) => (
                      <th
                        key={h}
                        style={{
                          textAlign: "right", padding: "10px 16px",
                          color: "rgba(255,255,255,0.25)", fontSize: 11,
                          fontWeight: 600, letterSpacing: "0.05em",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {recentPosts.map((post, i) => {
                    const st = STATUS_CONFIG[post.status] ?? { label: post.status, dot: "#6b7280", bg: "rgba(107,114,128,0.12)", text: "#9ca3af" };
                    return (
                      <tr
                        key={post.id}
                        className="post-row"
                        style={{
                          borderBottom: i < recentPosts.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                        }}
                      >
                        {/* Hook */}
                        <td style={{ padding: "14px 16px", maxWidth: 300 }}>
                          <p style={{
                            margin: 0, color: "rgba(255,255,255,0.8)",
                            fontWeight: 600, whiteSpace: "nowrap",
                            overflow: "hidden", textOverflow: "ellipsis",
                            maxWidth: 280,
                          }}>
                            {post.hook}
                          </p>
                        </td>

                        {/* Pillar */}
                        <td style={{ padding: "14px 16px", whiteSpace: "nowrap" }}>
                          <span style={{ color: "rgba(255,255,255,0.45)" }}>
                            {PILLAR_LABELS[post.pillar] ?? post.pillar}
                          </span>
                        </td>

                        {/* Post type */}
                        <td style={{ padding: "14px 16px", whiteSpace: "nowrap" }}>
                          <span style={{
                            background: "rgba(255,255,255,0.06)",
                            borderRadius: 6, padding: "3px 8px",
                            color: "rgba(255,255,255,0.4)", fontSize: 11,
                          }}>
                            {POST_TYPE_LABELS[post.post_type] ?? post.post_type}
                          </span>
                        </td>

                        {/* Image count */}
                        <td style={{ padding: "14px 16px", whiteSpace: "nowrap" }}>
                          <span style={{ color: "rgba(255,255,255,0.25)", fontSize: 12 }}>
                            {post.image_urls.length}
                          </span>
                        </td>

                        {/* Status badge */}
                        <td style={{ padding: "14px 16px", whiteSpace: "nowrap" }}>
                          <div style={{
                            display: "inline-flex", alignItems: "center", gap: 5,
                            background: st.bg, borderRadius: 20, padding: "3px 10px",
                          }}>
                            <div style={{ width: 5, height: 5, borderRadius: "50%", background: st.dot, flexShrink: 0 }} />
                            <span style={{ color: st.text, fontSize: 11, fontWeight: 600 }}>{st.label}</span>
                          </div>
                        </td>

                        {/* Date */}
                        <td style={{ padding: "14px 16px", whiteSpace: "nowrap" }}>
                          <span style={{ color: "rgba(255,255,255,0.22)", fontSize: 11 }}>
                            {new Date(post.created_at).toLocaleDateString("he-IL")}
                          </span>
                        </td>

                        {/* Action */}
                        <td style={{ padding: "14px 16px", whiteSpace: "nowrap" }}>
                          {post.status === "DRAFT" && (
                            <Link
                              href="/admin/social/approve"
                              className="approve-link"
                              style={{
                                color: "#fb923c", fontSize: 12, fontWeight: 600,
                                textDecoration: "none",
                              }}
                            >
                              לאישור ←
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .post-row { transition: background 0.12s; }
        .post-row:hover { background: rgba(255,255,255,0.025) !important; }
        .approve-link { transition: color 0.12s; }
        .approve-link:hover { color: #f97316 !important; }
      `}</style>
    </div>
  );
}
