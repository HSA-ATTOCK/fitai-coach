"use client";

import { useEffect, useRef, useState } from "react";
import { Keyboard, LoaderCircle, ScanBarcode, X } from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { NumberField } from "@/components/workout/number-field";
import { nutritionFor, productFromOff, productUrl, validBarcode, type Product } from "@/lib/barcode";
import { notifyDataUpdated } from "@/lib/data-events";
import { categoryForHour } from "@/lib/meal-photo";
import { createClient } from "@/lib/supabase/client";
import type { MealCategory } from "@/types/fitness";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];
const CATEGORIES: MealCategory[] = ["Breakfast", "Lunch", "Dinner", "Snack"];

interface Detector {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}

/** The phone's own reader when it has one, otherwise a reader served by this site. */
async function makeDetector(): Promise<Detector> {
  const Native = (window as unknown as { BarcodeDetector?: { new (options: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
  if (Native) {
    const supported = await Native.getSupportedFormats().catch((): string[] => []);
    if (FORMATS.some((format) => supported.includes(format))) return new Native({ formats: FORMATS });
  }
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/wasm/${path}` : prefix + path),
    },
  });
  return new BarcodeDetector({ formats: FORMATS as never });
}

type Stage = "camera" | "type" | "looking" | "found" | "missing";

/** Scans a packet and logs it with its nutrition label. */
export function BarcodeScanner({ onClose, onSaved }: { onClose: () => void; onSaved?: (name: string, calories: number) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [stage, setStage] = useState<Stage>("camera");
  const [note, setNote] = useState("");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [grams, setGrams] = useState(100);
  const [category, setCategory] = useState<MealCategory>(categoryForHour(new Date().getHours()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function lookUp(found: string) {
    setCode(found);
    setStage("looking");
    setError("");
    try {
      const response = await fetch(productUrl(found), { signal: AbortSignal.timeout(12000) });
      const result = productFromOff(response.ok ? await response.json() : null);
      if (!result) {
        setStage("missing");
        return;
      }
      setProduct(result);
      setGrams(result.servingGrams ?? 100);
      setStage("found");
    } catch {
      setError(navigator.onLine ? "The food database did not answer. Please try again." : "Scanning needs the internet. Please try again when you're connected.");
      setStage("type");
    }
  }

  // The camera runs only while scanning.
  useEffect(() => {
    if (stage !== "camera") return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer = 0;

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("No camera");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        setNote("Point the camera at the barcode.");
        const detector = await makeDetector();

        const scan = async () => {
          if (stopped || !video.current) return;
          try {
            const [first] = await detector.detect(video.current);
            if (first?.rawValue && /^\d{6,14}$/.test(first.rawValue)) {
              navigator.vibrate?.(80);
              void lookUp(first.rawValue);
              return;
            }
          } catch {
            // The next picture may work.
          }
          timer = window.setTimeout(scan, 250);
        };
        void scan();
      } catch (err) {
        if (stopped) return;
        console.error("Camera could not start:", err);
        setError("The camera could not start. Allow it in your browser, or type the number under the barcode.");
        setStage("type");
      }
    })();

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stage]);

  async function save() {
    if (!product) return;
    setSaving(true);
    setError("");
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError("Please log in again.");
      setSaving(false);
      return;
    }
    const item = nutritionFor(product, grams);
    const { error: saveError } = await supabase.from("meals").insert({
      id: crypto.randomUUID(),
      user_id: user.id,
      meal_type: category.toLowerCase(),
      description: item.name,
      calories: item.calories,
      protein_g: item.protein,
      carbs_g: item.carbs,
      fat_g: item.fat,
      ingredients: [item],
      logged_at: new Date().toISOString(),
    });
    if (saveError) {
      setError("It could not be saved. Please try again.");
      setSaving(false);
      return;
    }
    notifyDataUpdated();
    onSaved?.(item.name, item.calories);
    onClose();
  }

  const item = product ? nutritionFor(product, grams) : null;

  return (
    <Dialog labelledBy="barcode-title" onClose={onClose} locked={saving} startAtTop className="max-w-md">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="barcode-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <ScanBarcode size={19} className="text-lime-300" aria-hidden="true" /> Scan a barcode
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-400">Nutrition comes from Open Food Facts, a free food database.</p>
        </div>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-white">
          <X size={18} />
        </button>
      </div>

      {stage === "camera" && (
        <>
          <div className="relative overflow-hidden rounded-2xl bg-black">
            <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" aria-label="Camera view" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-lime-300/80" />
          </div>
          <p role="status" className="mt-2 text-center text-sm text-zinc-300">{note || "Starting the camera…"}</p>
          <button type="button" onClick={() => setStage("type")} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-sm font-semibold text-zinc-200">
            <Keyboard size={16} aria-hidden="true" /> Type the number instead
          </button>
        </>
      )}

      {stage === "type" && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const clean = typed.replace(/\s/g, "");
            if (!validBarcode(clean)) {
              setError("Check the number: it is 8 or 13 digits under the barcode.");
              return;
            }
            void lookUp(clean);
          }}
        >
          <label className="block text-sm font-semibold text-white">
            Number under the barcode
            <input value={typed} onChange={(event) => setTyped(event.target.value)} inputMode="numeric" autoComplete="off" placeholder="e.g. 5000159484695" className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white outline-none focus:border-lime-300" />
          </label>
          <button type="submit" className="mt-3 min-h-12 w-full rounded-xl bg-lime-300 text-sm font-bold text-zinc-950">Find this food</button>
          <button type="button" onClick={() => { setError(""); setStage("camera"); }} className="mt-2 min-h-11 w-full text-sm text-zinc-300">Use the camera</button>
        </form>
      )}

      {stage === "looking" && (
        <p role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-zinc-300">
          <LoaderCircle size={18} className="animate-spin text-lime-300" aria-hidden="true" /> Looking up {code}…
        </p>
      )}

      {stage === "missing" && (
        <div className="space-y-3 text-sm text-zinc-300">
          <p>
            {code} is not in the food database yet, or it has no nutrition
            label there. Try a meal photo, or add it by hand.
          </p>
          <button type="button" onClick={() => setStage("camera")} className="min-h-11 w-full rounded-xl border border-white/10 font-semibold text-zinc-200">Scan another</button>
        </div>
      )}

      {stage === "found" && product && item && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {product.image && (
              // A product picture from Open Food Facts.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.image} alt="" className="h-16 w-16 shrink-0 rounded-xl bg-white object-contain" />
            )}
            <div className="min-w-0">
              <p className="font-bold text-white">{product.name}</p>
              <p className="text-xs text-zinc-400">{[product.brand, `${product.per100.calories} kcal per 100 g`].filter(Boolean).join(" · ")}</p>
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-white">How much did you have?</p>
            <div className="flex flex-wrap gap-2">
              {[
                ...(product.servingGrams ? [[product.servingGrams, `1 serving (${product.servingLabel ?? `${product.servingGrams} g`})`] as const] : []),
                [100, "100 g"] as const,
              ].map(([value, label]) => (
                <button key={label} type="button" aria-pressed={grams === value} onClick={() => setGrams(value)} className={`min-h-11 rounded-xl px-3 text-xs font-bold ${grams === value ? "bg-lime-300 text-zinc-950" : "border border-white/10 text-zinc-300"}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-2">
              <NumberField label="Grams eaten" value={grams} min={1} max={2000} step={10} integer onChange={setGrams} />
            </div>
          </div>

          <label className="block text-sm font-semibold text-white">
            Meal
            <select value={category} onChange={(event) => setCategory(event.target.value as MealCategory)} className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white">
              {CATEGORIES.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>

          <dl className="grid grid-cols-4 gap-2 rounded-xl border border-lime-300/20 bg-lime-300/[0.05] p-3 text-xs">
            {[
              ["kcal", item.calories],
              ["Protein", `${item.protein} g`],
              ["Carbs", `${item.carbs} g`],
              ["Fat", `${item.fat} g`],
            ].map(([term, value]) => (
              <div key={term as string}>
                <dt className="text-zinc-400">{term}</dt>
                <dd className="font-bold text-white">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-zinc-400">From the package label, as entered in Open Food Facts. Check it against your packet.</p>

          <button type="button" onClick={save} disabled={saving} className="min-h-12 w-full rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 disabled:opacity-50">
            {saving ? "Saving…" : "Save meal"}
          </button>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    </Dialog>
  );
}
