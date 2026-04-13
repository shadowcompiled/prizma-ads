// lib/generation/voice-generator.ts
// Hebrew TTS using ElevenLabs v3.
// Model: eleven_v3, language_code: "he" (required for Hebrew phoneme processing).
//
// Uses /with-timestamps endpoint to capture word-level timing data for
// karaoke-style subtitle sync in Remotion reel videos.

import axios from "axios";
import { uploadBuffer } from "@/lib/media/cloudinary";
import { mailflow } from "@/lib/config/mailflow";

const ELEVENLABS_ENDPOINT = "https://api.elevenlabs.io/v1/text-to-speech";

export interface WordTiming {
  word: string;
  start: number;   // seconds
  end: number;     // seconds
}

export interface GeneratedAudio {
  cloudinaryUrl: string;
  durationEstimateSec: number;
  wordTimings: WordTiming[];    // per-word timing for karaoke subtitles
  provider: "elevenlabs-v3";
}

export class VoiceGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VoiceGenerationError";
  }
}

// ── Word timing extraction ────────────────────────────────────────────────────

interface ElevenLabsAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

/**
 * Converts ElevenLabs character-level alignment into word-level timings.
 * Groups consecutive non-space, non-newline characters into words.
 */
function extractWordTimings(alignment: ElevenLabsAlignment): WordTiming[] {
  const { characters, character_start_times_seconds, character_end_times_seconds } = alignment;
  const timings: WordTiming[] = [];

  let wordChars = "";
  let wordStart: number | null = null;
  let wordEndIdx = -1;

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];

    if (ch === " " || ch === "\n" || ch === "\r") {
      // Flush current word
      if (wordChars.trim() && wordStart !== null) {
        timings.push({
          word: wordChars,
          start: wordStart,
          end: character_end_times_seconds[wordEndIdx],
        });
      }
      wordChars = "";
      wordStart = null;
      wordEndIdx = -1;
    } else {
      if (wordStart === null) wordStart = character_start_times_seconds[i];
      wordChars += ch;
      wordEndIdx = i;
    }
  }

  // Flush last word
  if (wordChars.trim() && wordStart !== null) {
    timings.push({
      word: wordChars,
      start: wordStart,
      end: character_end_times_seconds[wordEndIdx],
    });
  }

  return timings;
}

// ── Main TTS function ─────────────────────────────────────────────────────────

/**
 * Generate Hebrew TTS audio using ElevenLabs v3 and upload to Cloudinary.
 * Returns word-level timing data alongside the audio URL for karaoke subtitles.
 *
 * CRITICAL settings:
 * - model_id: "eleven_v3" (not eleven_multilingual_v2)
 * - language_code: "he" (not "he-IL" — ElevenLabs v3 uses ISO 639-1)
 */
export async function generateHebrewTTS(
  hebrewText: string,
  pillar: string
): Promise<GeneratedAudio> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new VoiceGenerationError("ELEVENLABS_API_KEY not set");

  const { voiceId, model, language_code, stability, similarity_boost, style, use_speaker_boost } =
    mailflow.voice;

  // Estimate duration: Hebrew averages ~140 WPM
  const wordCount = hebrewText.split(/\s+/).filter(Boolean).length;
  const durationEstimateSec = Math.ceil((wordCount / 140) * 60);

  // Use /with-timestamps endpoint — returns JSON with audio_base64 + alignment
  const response = await axios.post(
    `${ELEVENLABS_ENDPOINT}/${voiceId}/with-timestamps`,
    {
      text: hebrewText,
      model_id: model,
      language_code,
      voice_settings: {
        stability,
        similarity_boost,
        style,
        use_speaker_boost,
      },
    },
    {
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
      },
      responseType: "json",
      timeout: 60_000,
    }
  );

  if (response.status !== 200) {
    throw new VoiceGenerationError(`ElevenLabs returned ${response.status}`);
  }

  const { audio_base64, alignment } = response.data as {
    audio_base64: string;
    alignment?: ElevenLabsAlignment;
  };

  if (!audio_base64) {
    throw new VoiceGenerationError("ElevenLabs /with-timestamps returned no audio_base64");
  }

  const audioBuffer = Buffer.from(audio_base64, "base64");
  if (audioBuffer.length < 1000) {
    throw new VoiceGenerationError(
      "ElevenLabs returned suspiciously small audio buffer — check API key and voice ID"
    );
  }

  // Extract word timings (empty array if alignment missing)
  const wordTimings = alignment ? extractWordTimings(alignment) : [];
  console.log(`[voice] ${wordTimings.length} word timings captured for karaoke subtitles`);

  const date = new Date().toISOString().split("T")[0];
  const filename = `tts-${pillar}-${Date.now()}`;

  // Upload to Cloudinary — use resource_type "video" for audio files
  const cloudinaryUrl = await uploadBuffer(audioBuffer, {
    folder: `mailflow/social/audio/${pillar}/${date}`,
    filename,
    resourceType: "video",
    format: "mp3",
  });

  return { cloudinaryUrl, durationEstimateSec, wordTimings, provider: "elevenlabs-v3" };
}
