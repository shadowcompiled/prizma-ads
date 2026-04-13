"use client";

interface Stats {
  DRAFT: number;
  APPROVED: number;
  REJECTED: number;
  total: number;
}

export const PILLAR_LABELS: Record<string, string> = {
  education: "חינוך",
  before_after: "לפני/אחרי",
  tips: "טיפים",
  proof: "הוכחה",
  bts: "מאחורי הקלעים",
};

const STAT_CARDS = [
  {
    key: "total" as keyof Stats,
    label: "סה״כ פוסטים",
    accent: "#60a5fa",
    bg: "rgba(96,165,250,0.08)",
    border: "rgba(96,165,250,0.18)",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/>
        <rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>
      </svg>
    ),
  },
  {
    key: "DRAFT" as keyof Stats,
    label: "ממתינים לאישור",
    accent: "#fbbf24",
    bg: "rgba(251,191,36,0.08)",
    border: "rgba(251,191,36,0.18)",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>
      </svg>
    ),
  },
  {
    key: "APPROVED" as keyof Stats,
    label: "אושרו",
    accent: "#34d399",
    bg: "rgba(52,211,153,0.08)",
    border: "rgba(52,211,153,0.18)",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
    ),
  },
  {
    key: "REJECTED" as keyof Stats,
    label: "נדחו",
    accent: "#f87171",
    bg: "rgba(248,113,113,0.08)",
    border: "rgba(248,113,113,0.18)",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
      </svg>
    ),
  },
];

export function StatsOverview({ stats }: { stats: Stats }) {
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
      gap: 14,
      marginBottom: 32,
    }}>
      {STAT_CARDS.map((card) => (
        <div
          key={card.key}
          style={{
            background: `linear-gradient(135deg, ${card.bg} 0%, rgba(255,255,255,0.02) 100%)`,
            border: `1px solid ${card.border}`,
            borderRadius: 16,
            padding: "18px 20px",
            position: "relative", overflow: "hidden",
          }}
        >
          {/* Accent line at bottom */}
          <div style={{
            position: "absolute", bottom: 0, left: 0, right: 0,
            height: 2, background: `linear-gradient(to right, ${card.accent}60, transparent)`,
          }} />

          {/* Icon + value row */}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 }}>
            <div style={{ color: card.accent, opacity: 0.7 }}>{card.icon}</div>
          </div>

          <div style={{
            fontSize: 32, fontWeight: 800,
            color: card.accent, lineHeight: 1,
            marginBottom: 6,
            fontVariantNumeric: "tabular-nums",
          }}>
            {stats[card.key]}
          </div>

          <div style={{
            fontSize: 12, color: "rgba(255,255,255,0.4)",
            fontWeight: 500, letterSpacing: "0.01em",
          }}>
            {card.label}
          </div>
        </div>
      ))}
    </div>
  );
}
