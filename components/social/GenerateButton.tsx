"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { estimateCost, estimateAllTypes, formatCost, estimateDailyCost } from "@/lib/costs";
import type { PostConcept } from "@/lib/generation/content-generator";

const PILLARS = [
  { key: "education",    label: "חינוך" },
  { key: "before_after", label: "לפני/אחרי" },
  { key: "tips",         label: "טיפים" },
  { key: "proof",        label: "הוכחה" },
  { key: "bts",          label: "מאחורי הקלעים" },
] as const;

type PillarKey = (typeof PILLARS)[number]["key"];
type PostTypeKey = "carousel" | "reel" | "feed" | "story";
type Step = "configure" | "previewing" | "preview" | "generating" | "done";

interface GenerateResult {
  success: boolean;
  message: string;
  cost?: {
    total_formatted: string;
    breakdown: { images: number; content: number; audio: number; research: number };
    image_model: string;
  };
}

const IMAGE_MODEL = process.env.NEXT_PUBLIC_IMAGE_GEN_MODEL ?? "gemini-3.1-flash-image-preview";
const ADMIN_SECRET = process.env.NEXT_PUBLIC_ADMIN_SECRET ?? "";

export function GenerateButton() {
  const router = useRouter();

  // Wizard state
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("configure");

  // Configuration
  const [pillar, setPillar] = useState<PillarKey>("education");
  const [postType, setPostType] = useState<PostTypeKey>("carousel");

  // Concept preview
  const [concept, setConcept] = useState<PostConcept | null>(null);
  const [conceptError, setConceptError] = useState<string | null>(null);

  // Reference photo
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referencePreviewUrl, setReferencePreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Final result
  const [result, setResult] = useState<GenerateResult | null>(null);

  const estimate = estimateCost({ imageModel: IMAGE_MODEL, postType });
  const allTypes = estimateAllTypes(IMAGE_MODEL);
  const daily = estimateDailyCost(IMAGE_MODEL);

  // ── Step 1 → 2: Preview concept ─────────────────────────────────────────
  async function handlePreviewConcept() {
    setStep("previewing");
    setConceptError(null);

    try {
      const res = await fetch("/api/social/preview-concept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_SECRET}`,
        },
        body: JSON.stringify({ pillar, postType }),
      });

      const data = await res.json();

      if (!res.ok) {
        setConceptError(data.error ?? "שגיאה בטעינת תצוגה מקדימה");
        setStep("configure");
        return;
      }

      setConcept(data as PostConcept);
      setStep("preview");
    } catch {
      setConceptError("שגיאת רשת — בדוק שהשרת פועל");
      setStep("configure");
    }
  }

  // ── Reference photo file selection ───────────────────────────────────────
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl);
    setReferenceFile(file);
    setReferencePreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  function handleRemoveFile() {
    if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl);
    setReferenceFile(null);
    setReferencePreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // ── Step 3 → 4: Generate post ────────────────────────────────────────────
  async function handleGenerate() {
    setStep("generating");
    setResult(null);

    try {
      // Upload reference photo first if user selected one
      let uploadedRefUrl: string | undefined;
      if (referenceFile) {
        const form = new FormData();
        form.append("file", referenceFile);
        const uploadRes = await fetch("/api/social/upload-reference", {
          method: "POST",
          headers: { Authorization: `Bearer ${ADMIN_SECRET}` },
          body: form,
        });
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          uploadedRefUrl = uploadData.url;
        } else {
          console.warn("[generate-button] Reference photo upload failed — continuing without");
        }
      }

      // Generate the post
      const res = await fetch("/api/social/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_SECRET}`,
        },
        body: JSON.stringify({ pillar, postType, referencePhotoUrl: uploadedRefUrl }),
      });

      const data = await res.json();

      if (!res.ok) {
        setResult({ success: false, message: data.error ?? "שגיאה בלתי צפויה" });
      } else {
        const parts = [
          `${data.images_generated} תמונות`,
          data.audio_generated ? "אודיו" : null,
          data.video_generated ? "וידאו MP4" : null,
        ].filter(Boolean).join(" + ");

        setResult({
          success: true,
          message: `נוצר! ${parts}`,
          cost: data.cost,
        });
        setTimeout(() => {
          handleClose();
          router.refresh();
        }, 5000);
      }
    } catch {
      setResult({ success: false, message: "שגיאת רשת — בדוק שהשרת פועל" });
    }

    setStep("done");
  }

  // ── Close and reset all state ─────────────────────────────────────────────
  function handleClose() {
    if (referencePreviewUrl) URL.revokeObjectURL(referencePreviewUrl);
    setOpen(false);
    setStep("configure");
    setConcept(null);
    setConceptError(null);
    setReferenceFile(null);
    setReferencePreviewUrl(null);
    setResult(null);
  }

  const isLoading = step === "previewing" || step === "generating";

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors"
        style={{ backgroundColor: "#1a1f3c" }}
      >
        + צור פוסט
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div
            className="bg-white rounded-2xl shadow-xl w-full mx-4 p-6 overflow-y-auto"
            style={{ maxWidth: "420px", maxHeight: "90vh" }}
            dir="rtl"
          >

            {/* ── Step: configure ────────────────────────────────────── */}
            {step === "configure" && (
              <>
                <h2 className="text-lg font-bold text-gray-900 mb-1">יצירת פוסט</h2>
                <p className="text-xs text-gray-400 mb-4">בחר עמוד ותצוגה מקדימה תיווצר לפני הייצור</p>

                {/* Cost estimate */}
                <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 mb-4">
                  <p className="text-xs font-semibold text-blue-700 mb-1">עלות משוערת — {postType === "carousel" ? "קרוסלה" : postType === "reel" ? "ריל" : postType === "feed" ? "פיד" : "סטורי"}</p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs text-blue-600">
                    <span>תמונות ({estimate.imageCount}×)</span>
                    <span className="font-mono text-left">{formatCost(estimate.images)}</span>
                    <span>טקסט</span>
                    <span className="font-mono text-left">{formatCost(estimate.content)}</span>
                    {estimate.audio > 0 && <>
                      <span>אודיו</span>
                      <span className="font-mono text-left">{formatCost(estimate.audio)}</span>
                    </>}
                    <span>מחקר</span>
                    <span className="font-mono text-left">{formatCost(estimate.research)}</span>
                    <span className="font-semibold text-blue-800 border-t border-blue-200 pt-1 mt-0.5">סה״כ</span>
                    <span className="font-mono font-semibold text-blue-800 border-t border-blue-200 pt-1 mt-0.5 text-left">
                      {formatCost(estimate.total)}
                    </span>
                  </div>
                  {/* All-types comparison */}
                  <div className="mt-2 pt-2 border-t border-blue-200 grid grid-cols-4 gap-1 text-center">
                    {(["feed", "story", "carousel", "reel"] as const).map((t) => (
                      <div key={t} className={`rounded-lg px-1 py-1 ${t === postType ? "bg-blue-200" : ""}`}>
                        <p className="text-blue-500" style={{ fontSize: "10px" }}>
                          {t === "carousel" ? "קרוסלה" : t === "reel" ? "ריל" : t === "feed" ? "פיד" : "סטורי"}
                        </p>
                        <p className="font-mono font-semibold text-blue-700" style={{ fontSize: "10px" }}>
                          {formatCost(allTypes[t].total)}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-blue-400 mt-2">
                    יומי (5 קרוסלות): {formatCost(daily.daily)} · חודשי: {formatCost(daily.monthly)}
                  </p>
                </div>

                {/* Post type selector */}
                <label className="block text-sm font-medium text-gray-700 mb-2">סוג פוסט</label>
                <div className="grid grid-cols-4 gap-1.5 mb-4">
                  {(["carousel", "reel", "feed", "story"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setPostType(t)}
                      className={`px-2 py-2 rounded-lg border text-xs font-medium transition-colors ${
                        postType === t
                          ? "border-orange-400 bg-orange-50 text-orange-700"
                          : "border-gray-200 text-gray-600 hover:border-gray-300"
                      }`}
                    >
                      {t === "carousel" ? "קרוסלה" : t === "reel" ? "ריל" : t === "feed" ? "פיד" : "סטורי"}
                    </button>
                  ))}
                </div>

                {/* Pillar selector */}
                <label className="block text-sm font-medium text-gray-700 mb-2">עמוד תוכן</label>
                <div className="grid grid-cols-1 gap-2 mb-5">
                  {PILLARS.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => setPillar(p.key)}
                      className={`text-right px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                        pillar === p.key
                          ? "border-orange-400 bg-orange-50 text-orange-700"
                          : "border-gray-200 text-gray-700 hover:border-gray-300"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {conceptError && (
                  <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-3">{conceptError}</p>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={handlePreviewConcept}
                    className="flex-1 text-white font-medium py-2.5 rounded-xl text-sm transition-colors"
                    style={{ backgroundColor: "#1a1f3c" }}
                  >
                    תצוגה מקדימה
                  </button>
                  <button
                    onClick={handleClose}
                    className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm hover:bg-gray-50 transition-colors"
                  >
                    ביטול
                  </button>
                </div>
              </>
            )}

            {/* ── Step: previewing ───────────────────────────────────── */}
            {step === "previewing" && (
              <div className="flex flex-col items-center justify-center py-10 gap-4">
                <div className="w-8 h-8 border-4 border-gray-200 border-t-orange-400 rounded-full animate-spin" />
                <p className="text-sm text-gray-600 font-medium">מייצר תצוגה מקדימה...</p>
                <p className="text-xs text-gray-400">כ-5 שניות</p>
              </div>
            )}

            {/* ── Step: preview ──────────────────────────────────────── */}
            {step === "preview" && concept && (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold text-gray-900">תצוגה מקדימה</h2>
                  <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                    {PILLARS.find(p => p.key === concept.pillar)?.label}
                  </span>
                </div>

                {/* Hook */}
                <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 mb-4">
                  <p className="text-xs font-semibold text-orange-600 mb-1">הוק</p>
                  <p className="text-sm font-medium text-gray-800">{concept.hook}</p>
                </div>

                {/* Slide titles */}
                <div className="mb-4">
                  <p className="text-xs font-semibold text-gray-500 mb-2">שקופיות מתוכננות</p>
                  <div className="space-y-1">
                    {concept.slide_titles.map((title, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <span className="text-xs text-gray-400 mt-0.5 w-4 flex-shrink-0">{i + 1}.</span>
                        <span className="text-xs text-gray-700">{title}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Visual direction */}
                <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 mb-4">
                  <p className="text-xs font-semibold text-gray-500 mb-1">כיוון ויזואלי</p>
                  <p className="text-xs text-gray-600">{concept.first_image_description}</p>
                </div>

                {/* Reference tip */}
                <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-4">
                  <p className="text-xs font-semibold text-blue-600 mb-1">טיפ לתמונת רפרנס</p>
                  <p className="text-xs text-blue-700">{concept.reference_tip}</p>
                </div>

                {/* Photo upload */}
                <div className="mb-5">
                  <p className="text-xs font-semibold text-gray-600 mb-2">
                    תמונת רפרנס (אופציונלי)
                  </p>

                  {referencePreviewUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-gray-200 mb-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={referencePreviewUrl}
                        alt="reference preview"
                        className="w-full h-32 object-cover"
                      />
                      <button
                        onClick={handleRemoveFile}
                        className="absolute top-2 left-2 bg-white/90 text-gray-700 text-xs px-2 py-1 rounded-lg border border-gray-200 hover:bg-white transition-colors"
                      >
                        הסר
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full border-2 border-dashed border-gray-300 rounded-xl py-4 text-center text-sm text-gray-500 hover:border-orange-300 hover:text-orange-500 transition-colors"
                    >
                      לחץ להעלאת תמונה
                      <br />
                      <span className="text-xs text-gray-400">JPG, PNG, WebP — עד 10MB</span>
                    </button>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic"
                    className="hidden"
                    onChange={handleFileChange}
                  />

                  {!referenceFile && (
                    <p className="text-xs text-gray-400 mt-1.5 text-center">
                      ללא תמונה — יחפש אוטומטית ב-Pexels
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setStep("configure")}
                    className="px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm hover:bg-gray-50 transition-colors"
                  >
                    חזור
                  </button>
                  <button
                    onClick={handleGenerate}
                    className="flex-1 text-white font-medium py-2.5 rounded-xl text-sm transition-colors"
                    style={{ backgroundColor: "#f97316" }}
                  >
                    צור פוסט · {formatCost(estimate.total)}
                  </button>
                </div>
              </>
            )}

            {/* ── Step: generating ───────────────────────────────────── */}
            {step === "generating" && (
              <div className="flex flex-col items-center justify-center py-10 gap-4">
                <div className="w-8 h-8 border-4 border-gray-200 border-t-orange-400 rounded-full animate-spin" />
                <p className="text-sm text-gray-700 font-medium">יוצר... (2–3 דק׳)</p>
                {concept?.hook && (
                  <p className="text-xs text-gray-400 italic text-center px-4 leading-relaxed">
                    {concept.hook}
                  </p>
                )}
                {referenceFile && (
                  <p className="text-xs text-blue-500">משתמש בתמונת הרפרנס שהעלית</p>
                )}
              </div>
            )}

            {/* ── Step: done ─────────────────────────────────────────── */}
            {step === "done" && result && (
              <>
                <h2 className="text-lg font-bold text-gray-900 mb-4">
                  {result.success ? "פוסט נוצר" : "שגיאה"}
                </h2>

                <div
                  className={`rounded-xl px-4 py-4 mb-4 ${
                    result.success
                      ? "bg-green-50 border border-green-200"
                      : "bg-red-50 border border-red-200"
                  }`}
                >
                  <p className={`text-sm font-medium mb-2 ${result.success ? "text-green-700" : "text-red-700"}`}>
                    {result.success ? "✓ " : "✗ "}{result.message}
                  </p>

                  {result.success && result.cost && (
                    <div className="border-t border-green-200 pt-2 mt-2">
                      <p className="text-xs font-semibold text-green-700 mb-1">עלות בפועל</p>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs text-green-600">
                        <span>תמונות</span>
                        <span className="font-mono text-left">{formatCost(result.cost.breakdown.images)}</span>
                        <span>טקסט</span>
                        <span className="font-mono text-left">{formatCost(result.cost.breakdown.content)}</span>
                        <span>אודיו</span>
                        <span className="font-mono text-left">{formatCost(result.cost.breakdown.audio)}</span>
                        <span>מחקר</span>
                        <span className="font-mono text-left">{formatCost(result.cost.breakdown.research)}</span>
                        <span className="font-semibold text-green-800 border-t border-green-200 pt-1 mt-0.5">סה״כ</span>
                        <span className="font-mono font-bold text-green-800 border-t border-green-200 pt-1 mt-0.5 text-left">
                          {result.cost.total_formatted}
                        </span>
                      </div>
                      <p className="text-xs text-green-400 mt-1">{result.cost.image_model}</p>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleClose}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm hover:bg-gray-50 transition-colors"
                >
                  סגור
                </button>
              </>
            )}

          </div>
        </div>
      )}
    </>
  );
}
