import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

// Tour 360° esportati dall'editor: ogni cartella public/tour360/<slug>/ contiene
// tour.json e media/. Il formato è quello dell'export; qui ne teniamo solo i
// campi che il visore usa. Per aggiungere un tour basta copiare la cartella
// dell'export (senza player.js, player.css e index.html).

export type TourAngles = { yaw: number; pitch: number; roll: number };

export type TourHotspotStyle =
  | { kind: "arrow"; direction?: string; label?: string; size?: number }
  | { kind: "icon"; icon: string; label?: string; size?: number }
  | { kind: "button"; text: string }
  | { kind: "image"; src: string; width: number; alt?: string };

export type TourHotspotAction =
  | { type: "goto"; sceneId: string; keepDirection?: boolean }
  | { type: "info"; title?: string; text?: string }
  | { type: "video"; video: string; title?: string }
  | { type: "url"; href: string; newTab?: boolean };

const STYLE_KINDS = new Set(["arrow", "icon", "button", "image"]);
const ACTION_TYPES = new Set(["goto", "info", "video", "url"]);

export type TourHotspot = {
  id: string;
  yaw: number;
  pitch: number;
  rotation?: TourAngles;
  style: TourHotspotStyle;
  action: TourHotspotAction;
};

export type TourScene = {
  id: string;
  title: string;
  image: {
    src: string;
    mobile?: string;
    thumb?: string;
    width: number;
    height: number;
  };
  correction?: { pan: number; tilt: number; roll: number };
  initialView: { yaw: number; pitch: number; zoom: number };
  hotspots: TourHotspot[];
};

export type Tour = {
  slug: string;
  title: string;
  description?: string;
  startSceneId: string;
  scenes: TourScene[];
};

const TOURS_DIR = path.join(process.cwd(), "public", "tour360");
const SLUG_RE = /^[a-z0-9-]+$/;

export async function listTourSlugs(): Promise<string[]> {
  try {
    const entries = await readdir(TOURS_DIR, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory() && SLUG_RE.test(e.name))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

// Le descrizioni scritte nell'editor usano emoji come elenco puntato: sul sito
// le togliamo, riga per riga, senza toccare il resto del testo.
function plainText(text?: string): string | undefined {
  const clean = text
    ?.split("\n")
    .map((line) => line.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/ {2,}/g, " ").trim())
    .join("\n")
    .trim();
  return clean || undefined;
}

export async function getTour(slug: string): Promise<Tour | null> {
  if (!SLUG_RE.test(slug)) return null;
  let raw: string;
  try {
    raw = await readFile(path.join(TOURS_DIR, slug, "tour.json"), "utf8");
  } catch {
    return null;
  }
  const data = JSON.parse(raw) as Tour & { protected?: boolean; mode?: string };
  // I tour protetti o in modalità gioco usano le API dell'editor: qui non sono supportati.
  if (data.protected || (data.mode && data.mode !== "tour")) return null;
  const base = `/tour360/${slug}/`;
  const asset = (src: string | undefined) =>
    src && !/^[a-z]+:|^\//i.test(src) ? base + src : src;

  return {
    slug,
    title: data.title,
    description: plainText(data.description),
    startSceneId: data.startSceneId,
    scenes: data.scenes.map((scene) => ({
      id: scene.id,
      title: scene.title,
      image: {
        ...scene.image,
        src: asset(scene.image.src)!,
        mobile: asset(scene.image.mobile),
        thumb: asset(scene.image.thumb),
      },
      correction: scene.correction,
      initialView: scene.initialView,
      // Gli hotspot di tipi che il visore non sa mostrare (o con link non web,
      // o video su YouTube) vengono saltati invece di rompere la pagina.
      hotspots: scene.hotspots
        .filter(
          (h) =>
            STYLE_KINDS.has(h.style.kind) &&
            ACTION_TYPES.has(h.action.type) &&
            (h.action.type !== "url" || /^https?:\/\//i.test(h.action.href)) &&
            (h.action.type !== "video" || Boolean(h.action.video)),
        )
        .map((h) => ({
          id: h.id,
          yaw: h.yaw,
          pitch: h.pitch,
          rotation: h.rotation,
          style:
            h.style.kind === "image" ? { ...h.style, src: asset(h.style.src)! } : h.style,
          action:
            h.action.type === "video" ? { ...h.action, video: asset(h.action.video)! } : h.action,
        })),
    })),
  };
}

// Tutti i tour pubblicabili, in ordine di titolo.
export async function listTours(): Promise<Tour[]> {
  const tours = await Promise.all((await listTourSlugs()).map((slug) => getTour(slug)));
  return tours
    .filter((t): t is Tour => t !== null)
    .sort((a, b) => a.title.localeCompare(b.title, "it"));
}
