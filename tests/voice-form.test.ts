import { describe, expect, it } from "vitest";

import { encodeWav, isSilent } from "@/lib/audio";
import { formRequestSchema, frameTimes, MAX_FRAMES, nearestFrame, parseFormAnswer } from "@/lib/form-check";

describe("encodeWav", () => {
  it("writes a 16-bit mono WAV header", async () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 0.5]), 16000);
    const bytes = new DataView(await wav.arrayBuffer());
    const text = (at: number) => String.fromCharCode(...new Uint8Array(bytes.buffer, at, 4));
    expect(wav.type).toBe("audio/wav");
    expect(bytes.byteLength).toBe(44 + 8);
    expect([text(0), text(8), text(12), text(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(bytes.getUint32(24, true)).toBe(16000);
    expect(bytes.getUint16(22, true)).toBe(1);
    expect([bytes.getInt16(46, true), bytes.getInt16(48, true)]).toEqual([32767, -32768]);
  });

  it("clips loud samples", async () => {
    const bytes = new DataView(await encodeWav(new Float32Array([3, -3]), 8000).arrayBuffer());
    expect([bytes.getInt16(44, true), bytes.getInt16(46, true)]).toEqual([32767, -32768]);
  });

  it("tells silence from speech", () => {
    expect(isSilent(new Float32Array(1600).fill(0.001))).toBe(true);
    const speech = new Float32Array(1600);
    speech[320] = 0.3;
    expect(isSilent(speech)).toBe(false);
  });
});

describe("frameTimes", () => {
  it("spreads about 2 pictures a second over the clip", () => {
    const times = frameTimes(5);
    expect(times.length).toBe(9);
    expect(times[0]).toBeGreaterThan(0);
    expect(times.at(-1)!).toBeLessThan(5);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("checks only the first 20 seconds", () => {
    const times = frameTimes(90);
    expect(times.length).toBe(MAX_FRAMES);
    expect(times.at(-1)!).toBeLessThanOrEqual(20);
  });

  it("handles very short and broken clips", () => {
    expect(frameTimes(0.3)).toHaveLength(1);
    expect(frameTimes(Number.NaN)).toEqual([]);
    expect(frameTimes(Infinity)).toEqual([]);
    expect(frameTimes(0)).toEqual([]);
  });
});

describe("form check request", () => {
  const frame = (t: number) => ({ t, jpeg: "A".repeat(200) });
  it("accepts a few pictures", () => {
    expect(formRequestSchema.safeParse({ exercise: { name: "Squat" }, frames: [frame(0), frame(1), frame(2)] }).success).toBe(true);
  });
  it("refuses too few, too many and non-base64 pictures", () => {
    expect(formRequestSchema.safeParse({ exercise: { name: "Squat" }, frames: [frame(0)] }).success).toBe(false);
    expect(formRequestSchema.safeParse({ exercise: { name: "Squat" }, frames: Array.from({ length: 17 }, (_, i) => frame(i)) }).success).toBe(false);
    expect(formRequestSchema.safeParse({ exercise: { name: "Squat" }, frames: [frame(0), frame(1), { t: 2, jpeg: "<script>".repeat(30) }] }).success).toBe(false);
  });
});

describe("parseFormAnswer", () => {
  it("keeps a good answer", () => {
    const answer = parseFormAnswer(
      JSON.stringify({
        matches: true,
        seen: "",
        rating: "okay",
        summary: "Nice depth.",
        good: ["Chest up", ""],
        fixes: [{ issue: "Knees cave in", tip: "Push knees out", at: 3.2 }, { issue: "", tip: "x", at: null }],
        safety: "",
        filming: "",
      }),
    );
    expect(answer?.rating).toBe("okay");
    expect(answer?.good).toEqual(["Chest up"]);
    expect(answer?.fixes).toEqual([{ issue: "Knees cave in", tip: "Push knees out", at: 3.2 }]);
  });

  it("makes odd answers safe", () => {
    const answer = parseFormAnswer(JSON.stringify({ matches: "yes", rating: "perfect", fixes: "none" }));
    expect(answer).toMatchObject({ matches: false, rating: "unclear", fixes: [], good: [] });
    expect(parseFormAnswer("not json")).toBeNull();
  });

  it("finds the picture nearest a moment", () => {
    expect(nearestFrame([0.4, 1, 1.6, 2.2], 1.5)).toBe(2);
    expect(nearestFrame([0.4, 1], null)).toBe(-1);
    expect(nearestFrame([], 2)).toBe(-1);
  });
});
