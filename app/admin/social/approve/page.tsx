"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { PostCard, type PostCardPost } from "@/components/social/PostCard";

export default function ApprovePage() {
  const [posts, setPosts] = useState<PostCardPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDrafts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/social/posts?status=DRAFT&limit=50");
      if (!res.ok) throw new Error("Failed to fetch posts");
      const data = await res.json();
      setPosts(data.posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה בטעינת הפוסטים");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDrafts();
  }, [fetchDrafts]);

  async function handleApprove(id: string) {
    await fetch(`/api/social/posts/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_ADMIN_SECRET ?? ""}`,
      },
      body: JSON.stringify({ action: "approve" }),
    });
  }

  async function handleReject(id: string, reason: string) {
    await fetch(`/api/social/posts/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_ADMIN_SECRET ?? ""}`,
      },
      body: JSON.stringify({ action: "reject", reason }),
    });
  }

  return (
    <div dir="rtl" style={{
      minHeight: "100vh",
      background: "linear-gradient(160deg, #0c1120 0%, #0f172a 50%, #0c1120 100%)",
      padding: "32px 24px",
      fontFamily: "var(--font-heebo), 'Heebo', sans-serif",
    }}>
      <div style={{ maxWidth: 1400, margin: "0 auto" }}>

        {/* ── Header ─────────────────────────────────────────────── */}
        <div style={{
          display: "flex", alignItems: "flex-start",
          justifyContent: "space-between", marginBottom: 36,
          flexWrap: "wrap", gap: 16,
        }}>
          <div>
            {/* Breadcrumb */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <Link href="/admin/social" style={{
                color: "rgba(255,255,255,0.3)", fontSize: 13, textDecoration: "none",
                transition: "color 0.15s",
              }}
                onMouseEnter={e => (e.currentTarget.style.color = "rgba(255,255,255,0.6)")}
                onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.3)")}
              >
                לוח בקרה
              </Link>
              <span style={{ color: "rgba(255,255,255,0.15)", fontSize: 13 }}>›</span>
              <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 13 }}>אישור פוסטים</span>
            </div>

            <h1 style={{
              color: "rgba(255,255,255,0.92)", fontSize: 26, fontWeight: 800,
              margin: 0, letterSpacing: "-0.5px",
            }}>
              תור אישורים
            </h1>

            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
              {loading ? (
                <span style={{
                  color: "rgba(255,255,255,0.3)", fontSize: 13,
                }}>
                  טוען...
                </span>
              ) : (
                <>
                  <div style={{
                    display: "flex", alignItems: "center", gap: 6,
                    background: "rgba(249,115,22,0.12)",
                    border: "1px solid rgba(249,115,22,0.25)",
                    borderRadius: 20, padding: "4px 12px",
                  }}>
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#f97316" }} />
                    <span style={{ color: "#fb923c", fontSize: 12, fontWeight: 700 }}>
                      {posts.length} ממתינים
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <Link href="/admin/social" style={{
            display: "flex", alignItems: "center", gap: 8,
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 12, padding: "10px 16px",
            color: "rgba(255,255,255,0.55)", fontSize: 13,
            textDecoration: "none", transition: "all 0.15s",
          }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.09)";
              (e.currentTarget as HTMLElement).style.color = "rgba(255,255,255,0.8)";
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.06)";
              (e.currentTarget as HTMLElement).style.color = "rgba(255,255,255,0.55)";
            }}
          >
            ← לוח בקרה
          </Link>
        </div>

        {/* ── Error ──────────────────────────────────────────────── */}
        {error && (
          <div style={{
            background: "rgba(239,68,68,0.1)",
            border: "1px solid rgba(239,68,68,0.25)",
            borderRadius: 12, padding: "12px 16px",
            color: "#f87171", fontSize: 13, marginBottom: 24,
          }}>
            {error}
          </div>
        )}

        {/* ── Loading skeletons ───────────────────────────────────── */}
        {loading ? (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: 20,
          }}>
            {[...Array(8)].map((_, i) => (
              <div key={i} style={{
                background: "linear-gradient(160deg, #1a2035 0%, #1e2844 100%)",
                borderRadius: 20,
                border: "1px solid rgba(255,255,255,0.07)",
                overflow: "hidden",
              }}>
                {/* Media skeleton - 4:5 */}
                <div style={{
                  aspectRatio: "4/5",
                  background: "rgba(255,255,255,0.04)",
                  position: "relative", overflow: "hidden",
                }}>
                  <div style={{
                    position: "absolute", inset: 0,
                    background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.03) 50%, transparent 100%)",
                    animation: `shimmer 1.6s ease-in-out ${i * 0.1}s infinite`,
                  }} />
                </div>
                {/* Text skeleton */}
                <div style={{ padding: "14px 16px 16px" }}>
                  <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                    <div style={{ height: 22, width: 60, background: "rgba(255,255,255,0.06)", borderRadius: 20 }} />
                    <div style={{ height: 22, width: 70, background: "rgba(255,255,255,0.06)", borderRadius: 20 }} />
                  </div>
                  <div style={{ height: 14, background: "rgba(255,255,255,0.06)", borderRadius: 6, marginBottom: 8 }} />
                  <div style={{ height: 14, background: "rgba(255,255,255,0.04)", borderRadius: 6, width: "70%", marginBottom: 8 }} />
                  <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
                    {[...Array(4)].map((_, j) => (
                      <div key={j} style={{ height: 18, width: 40, background: "rgba(255,255,255,0.04)", borderRadius: 4 }} />
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <div style={{ height: 40, flex: 1, background: "rgba(16,185,129,0.08)", borderRadius: 12 }} />
                    <div style={{ height: 40, flex: 1, background: "rgba(239,68,68,0.08)", borderRadius: 12 }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          /* ── Empty state ─────────────────────────────────────── */
          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center",
            justifyContent: "center", paddingTop: 96, paddingBottom: 96,
          }}>
            <div style={{
              width: 72, height: 72, borderRadius: "50%",
              background: "rgba(16,185,129,0.08)",
              border: "1px solid rgba(16,185,129,0.2)",
              display: "flex", alignItems: "center", justifyContent: "center",
              marginBottom: 20,
            }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 18, fontWeight: 700, margin: "0 0 8px" }}>
              הכול נקי
            </p>
            <p style={{ color: "rgba(255,255,255,0.3)", fontSize: 14, margin: 0 }}>
              אין פוסטים הממתינים לאישור
            </p>
            <Link href="/admin/social" style={{
              display: "inline-flex", alignItems: "center", gap: 8,
              marginTop: 28,
              background: "rgba(249,115,22,0.12)",
              border: "1px solid rgba(249,115,22,0.25)",
              borderRadius: 14, padding: "10px 20px",
              color: "#fb923c", fontSize: 13, fontWeight: 600,
              textDecoration: "none", transition: "all 0.15s",
            }}>
              ← לוח בקרה
            </Link>
          </div>
        ) : (
          /* ── Post grid ─────────────────────────────────────────── */
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: 20,
          }}>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                showActions
                onApprove={handleApprove}
                onReject={handleReject}
              />
            ))}
          </div>
        )}
      </div>

      <style>{`
        @keyframes shimmer {
          0%   { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
