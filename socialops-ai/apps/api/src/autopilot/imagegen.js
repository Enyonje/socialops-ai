/** Track B: generative image (OpenAI Images or fal.ai Flux) + upload to Supabase Storage. */
const NO_TEXT = "Do not render any text, letters, numbers, logos, watermarks or UI elements anywhere in the image.";

export function imageProviderName() {
  const pref = (process.env.IMAGE_PROVIDER || "").toLowerCase();
  if (pref === "fal" && process.env.FAL_KEY) return "fal";
  if (pref === "openai" && process.env.OPENAI_API_KEY) return "openai";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.FAL_KEY) return "fal";
  return null;
}

export function storageConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
}

export function imageGenerationReady() {
  return Boolean(imageProviderName() && storageConfigured());
}

export function estimateImageCostCents() {
  return Number(process.env.IMAGE_COST_CENTS || 4);
}

export async function generateImage({ prompt, styleKeywords = "" }) {
  const full = `${prompt}\nStyle: ${styleKeywords || "clean, modern, natural light"}.\n${NO_TEXT}`.slice(0, 3800);
  const provider = imageProviderName();
  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1", prompt: full, size: "1024x1024", n: 1 }),
      signal: AbortSignal.timeout(120000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `Image API HTTP ${res.status}`);
    const item = data?.data?.[0];
    if (item?.b64_json) return { buffer: Buffer.from(item.b64_json, "base64"), mime: "image/png", provider };
    if (item?.url) return { ...(await download(item.url)), provider };
    throw new Error("Image API returned no image");
  }
  if (provider === "fal") {
    const model = process.env.FAL_MODEL || "fal-ai/flux/schnell";
    const res = await fetch(`https://fal.run/${model}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${process.env.FAL_KEY}` },
      body: JSON.stringify({ prompt: full, image_size: "square_hd", num_images: 1 }),
      signal: AbortSignal.timeout(120000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.detail || data?.error || `fal HTTP ${res.status}`);
    const url = data?.images?.[0]?.url;
    if (!url) throw new Error("fal returned no image");
    return { ...(await download(url)), provider };
  }
  throw new Error("No image provider configured");
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`Image download HTTP ${res.status}`);
  const mime = res.headers.get("content-type") || "image/png";
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > 8 * 1024 * 1024) throw new Error("Generated image too large");
  return { buffer, mime };
}

export async function uploadAsset({ buffer, mime, key }) {
  const base = process.env.SUPABASE_URL.replace(/\/$/, "");
  const bucket = process.env.SUPABASE_BUCKET || "socialops-media";
  const res = await fetch(`${base}/storage/v1/object/${bucket}/${key}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_KEY}`, apikey: process.env.SUPABASE_SERVICE_KEY, "Content-Type": mime, "x-upsert": "true" },
    body: buffer,
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Storage upload failed (HTTP ${res.status})`);
  return `${base}/storage/v1/object/public/${bucket}/${key}`;
}
