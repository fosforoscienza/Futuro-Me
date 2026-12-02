"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Viewer } from "@photo-sphere-viewer/core";
import type { MarkerConfig, MarkersPlugin } from "@photo-sphere-viewer/markers-plugin";
import type { Tour, TourAngles, TourHotspot, TourScene } from "@/lib/tour360";
import "@photo-sphere-viewer/core/index.css";
import "@photo-sphere-viewer/markers-plugin/index.css";
import "./tour360.css";

const deg = (n: number) => `${n}deg`;

// Stessa rotazione predefinita dell'editor per le frecce senza rotazione salvata.
const ARROW_ROLL: Record<string, number> = {
  avanti: 0,
  destra: 90,
  indietro: 180,
  sinistra: 270,
  su: 0,
  giu: 180,
};

function hotspotRotation(h: TourHotspot): TourAngles {
  if (h.rotation) return h.rotation;
  if (h.style.kind === "arrow") {
    const dir = h.style.direction ?? "avanti";
    return {
      yaw: 0,
      pitch: dir === "su" || dir === "giu" ? 0 : -60,
      roll: ARROW_ROLL[dir] ?? 0,
    };
  }
  return { yaw: 0, pitch: 0, roll: 0 };
}

// Segno di passaggio a terra: anello sottile con un chevron che indica la direzione.
const ARROW_SVG =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="ring" cx="24" cy="24" r="21"/><path class="chevron" d="M15.5 28 24 19.5l8.5 8.5"/></svg>';

// Stesse icone dell'editor (tratto su griglia 24×24).
const ICON_PATHS: Record<string, string> = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  lente: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  domanda:
    '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17v.01"/>',
  occhio:
    '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>',
  audio:
    '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  stella: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  persona: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5a7 7 0 0 1 14 0"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
};

const iconSvg = (name: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${
    ICON_PATHS[name] ?? ICON_PATHS.info
  }</svg>`;

type Labels = { goTo: string; playVideo: string; openLink: string };

function hotspotTitle(h: TourHotspot, labels: Labels): string {
  const label = "label" in h.style ? h.style.label?.trim() : undefined;
  switch (h.action.type) {
    case "goto":
      return label ? `${labels.goTo}: ${label}` : labels.goTo;
    case "video":
      return h.action.title?.trim() || label || labels.playVideo;
    case "url":
      return h.style.kind === "button" ? h.style.text : labels.openLink;
    default:
      return label ?? "";
  }
}

function hotspotElement(h: TourHotspot, labels: Labels): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "tour360-3d";
  if (h.style.kind === "icon") {
    const hs = document.createElement("div");
    hs.className = "tour360-hs tour360-hs--icon";
    hs.title = hotspotTitle(h, labels);
    const disc = document.createElement("span");
    disc.className = "tour360-hs__disc";
    disc.style.setProperty("--s", `${h.style.size ?? 44}px`);
    disc.innerHTML = iconSvg(h.style.icon);
    hs.appendChild(disc);
    wrap.appendChild(hs);
  } else if (h.style.kind === "button") {
    const hs = document.createElement("div");
    hs.className = "tour360-hs tour360-hs--button";
    hs.textContent = h.style.text;
    wrap.appendChild(hs);
  } else if (h.style.kind === "arrow") {
    const goLabel = hotspotTitle(h, labels);
    const size = h.style.size ?? 56;
    const hs = document.createElement("div");
    hs.className = "tour360-hs tour360-hs--arrow";
    hs.title = goLabel;
    const arrow = document.createElement("span");
    arrow.className = "tour360-hs__arrow";
    arrow.style.setProperty("--s", `${size}px`);
    arrow.innerHTML = ARROW_SVG;
    hs.appendChild(arrow);
    wrap.appendChild(hs);
  } else {
    const hs = document.createElement("div");
    hs.className = "tour360-hs tour360-hs--image";
    const img = document.createElement("img");
    img.src = h.style.src;
    img.alt = h.style.alt ?? "";
    img.width = h.style.width;
    img.draggable = false;
    hs.appendChild(img);
    wrap.appendChild(hs);
  }
  return wrap;
}

type MarkersCtx = { viewer?: Viewer; markers?: MarkersPlugin };

// L'etichetta è un marker 2D a parte: a ogni render la spostiamo sotto l'ingombro
// proiettato della freccia 3D, come fa l'editor.
const LABEL_GAP = 6;
function followArrow(wrap: HTMLElement, tag: HTMLElement, h: TourHotspot, ctx: MarkersCtx) {
  let scale = 0;
  (wrap as HTMLElement & { updateMarker?: () => void }).updateMarker = () => {
    const { viewer, markers } = ctx;
    if (!viewer || !markers) return;
    let arrow;
    try {
      arrow = markers.getMarker(h.id);
    } catch {
      return;
    }
    const object = arrow.threeElement;
    const hs = arrow.domElement.firstElementChild as HTMLElement | null;
    const box = hs?.firstElementChild as HTMLElement | null;
    if (!object || !hs || !box) return;
    if (!scale) {
      const m = /matrix\(([^,]+)/.exec(getComputedStyle(hs).transform);
      const k = m ? Number(m[1]) : NaN;
      scale = Number.isFinite(k) && k > 0 ? k : 1;
    }
    const hw = (box.offsetWidth * scale) / 2;
    const hh = (box.offsetHeight * scale) / 2;
    if (!hw || !hh) return;
    object.updateMatrixWorld(true);
    const dh = viewer.dataHelper;
    const anchor3d = dh.sphericalCoordsToVector3({
      yaw: (h.yaw * Math.PI) / 180,
      pitch: (h.pitch * Math.PI) / 180,
    });
    const anchor = dh.vector3ToViewerCoords(anchor3d);
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ]) {
      const p = dh.vector3ToViewerCoords(anchor3d.clone().set(x, y, 0).applyMatrix4(object.matrixWorld));
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const dx = (minX + maxX) / 2 - anchor.x;
    const dy = maxY - anchor.y + LABEL_GAP;
    tag.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`;
  };
}

function sceneMarkers(scene: TourScene, labels: Labels, ctx: MarkersCtx): MarkerConfig[] {
  return scene.hotspots.flatMap((h) => {
    const r = hotspotRotation(h);
    const position = { yaw: deg(h.yaw), pitch: deg(h.pitch) };
    const markers: MarkerConfig[] = [
      {
        id: h.id,
        elementLayer: hotspotElement(h, labels),
        position,
        rotation: { yaw: deg(r.yaw), pitch: deg(r.pitch), roll: deg(r.roll) },
        data: { hotspotId: h.id },
      },
    ];
    const label = "label" in h.style ? h.style.label?.trim() : undefined;
    if (label) {
      const wrap = document.createElement("div");
      wrap.className = "tour360-tag-wrap";
      const tag = document.createElement("span");
      tag.className = "tour360-tag";
      tag.textContent = label;
      wrap.appendChild(tag);
      followArrow(wrap, tag, h, ctx);
      markers.push({
        id: `${h.id}__label`,
        element: wrap,
        position,
        anchor: "top center",
        data: { hotspotId: h.id },
      });
    }
    return markers;
  });
}

function maxTextureSize(): number {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    return gl ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) : 4096;
  } catch {
    return 4096;
  }
}

function pickImage(scene: TourScene): string {
  if (!scene.image.mobile) return scene.image.src;
  const small = window.matchMedia("(max-width: 1023px)").matches;
  return small || maxTextureSize() < scene.image.width ? scene.image.mobile : scene.image.src;
}

function viewOptions(scene: TourScene) {
  const c = scene.correction ?? { pan: 0, tilt: 0, roll: 0 };
  return {
    position: { yaw: deg(scene.initialView.yaw), pitch: deg(scene.initialView.pitch) },
    zoom: scene.initialView.zoom,
    sphereCorrection: { pan: deg(c.pan), tilt: deg(c.tilt), roll: deg(c.roll) },
    caption: scene.title,
  };
}

export function TourViewer({ tour }: { tour: Tour }) {
  const t = useTranslations("tour360");
  const containerRef = useRef<HTMLDivElement>(null);
  const goToRef = useRef<(sceneId: string) => void>(() => {});
  const [sceneId, setSceneId] = useState(tour.startSceneId);
  const [error, setError] = useState(false);
  const [video, setVideo] = useState<{ src: string; title: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (video && !dialog.open) dialog.showModal();
    if (!video && dialog.open) dialog.close();
  }, [video]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let viewer: Viewer | undefined;
    let cancelled = false;
    const scenes = new Map(tour.scenes.map((s) => [s.id, s]));
    const start = scenes.get(tour.startSceneId) ?? tour.scenes[0];
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const labels: Labels = { goTo: t("goTo"), playVideo: t("playVideo"), openLink: t("openLink") };
    const ctx: MarkersCtx = {};

    (async () => {
      const [{ Viewer }, { MarkersPlugin }] = await Promise.all([
        import("@photo-sphere-viewer/core"),
        import("@photo-sphere-viewer/markers-plugin"),
      ]);
      if (cancelled) return;

      const v = new Viewer({
        container,
        panorama: pickImage(start),
        defaultYaw: deg(start.initialView.yaw),
        defaultPitch: deg(start.initialView.pitch),
        defaultZoomLvl: start.initialView.zoom,
        sphereCorrection: viewOptions(start).sphereCorrection,
        caption: start.title,
        navbar: ["zoom", "move", "caption", "fullscreen"],
        mousewheelCtrlKey: true,
        touchmoveTwoFingers: false,
        lang: {
          zoom: t("psv.zoom"),
          zoomOut: t("psv.zoomOut"),
          zoomIn: t("psv.zoomIn"),
          moveUp: t("psv.moveUp"),
          moveDown: t("psv.moveDown"),
          moveLeft: t("psv.moveLeft"),
          moveRight: t("psv.moveRight"),
          description: t("psv.description"),
          download: t("psv.download"),
          fullscreen: t("psv.fullscreen"),
          loading: t("psv.loading"),
          loadError: t("psv.loadError"),
          webglError: t("psv.webglError"),
          ctrlZoom: t("psv.ctrlZoom"),
          twoFingers: t("psv.twoFingers"),
          menu: t("psv.menu"),
          close: t("psv.close"),
        },
        plugins: [[MarkersPlugin, { markers: sceneMarkers(start, labels, ctx) }]],
      });
      viewer = v;
      const markers = v.getPlugin<MarkersPlugin>(MarkersPlugin);
      ctx.viewer = v;
      ctx.markers = markers;
      let current = start.id;
      let busy = false;

      const goTo = async (targetId: string) => {
        const target = scenes.get(targetId);
        if (!target || targetId === current || busy) return;
        busy = true;
        current = targetId;
        setSceneId(targetId);
        markers.clearMarkers();
        try {
          const done = await v.setPanorama(pickImage(target), {
            ...viewOptions(target),
            transition: reduceMotion ? false : { effect: "fade", rotation: false, speed: 900 },
          });
          if (done && current === targetId) markers.setMarkers(sceneMarkers(target, labels, ctx));
        } catch {
          setError(true);
        } finally {
          busy = false;
        }
      };
      goToRef.current = goTo;

      markers.addEventListener("select-marker", ({ marker }) => {
        const id = (marker.data as { hotspotId?: string } | undefined)?.hotspotId;
        const hotspot = scenes.get(current)?.hotspots.find((h) => h.id === id);
        const action = hotspot?.action;
        if (!hotspot || !action) return;
        if (action.type === "goto") void goTo(action.sceneId);
        else if (action.type === "video")
          setVideo({ src: action.video, title: hotspotTitle(hotspot, labels) });
        else if (action.type === "url") {
          if (action.newTab === false) window.location.assign(action.href);
          else window.open(action.href, "_blank", "noopener,noreferrer");
        }
      });
    })().catch(() => setError(true));

    return () => {
      cancelled = true;
      goToRef.current = () => {};
      viewer?.destroy();
    };
  }, [tour, t]);

  return (
    <div>
      <div
        ref={containerRef}
        className="tour360-viewer w-full h-[62dvh] min-h-[360px] md:h-[min(78dvh,760px)] md:min-h-[420px] rounded-3xl overflow-hidden bg-inverse-surface"
        role="application"
        aria-label={t("viewerLabel", { title: tour.title })}
      />
      {error && (
        <p role="alert" className="mt-4 text-error">
          {t("error")}
        </p>
      )}

      <dialog
        ref={dialogRef}
        className="tour360-video"
        aria-label={video?.title || t("playVideo")}
        onClose={() => setVideo(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setVideo(null);
        }}
      >
        {video && (
          <div className="tour360-video__body">
            <button
              type="button"
              className="tour360-video__close"
              onClick={() => setVideo(null)}
              aria-label={t("psv.close")}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
            <video key={video.src} src={video.src} controls autoPlay playsInline preload="auto" />
          </div>
        )}
      </dialog>

      <nav aria-label={t("scenesLabel")} className="mt-6">
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {tour.scenes.map((scene) => {
            const active = scene.id === sceneId;
            return (
              <li key={scene.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => goToRef.current(scene.id)}
                  aria-current={active ? "true" : undefined}
                  className={`group block w-44 text-left rounded-2xl overflow-hidden border-2 transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                    active
                      ? "border-primary bg-primary-fixed"
                      : "border-transparent bg-surface-container hover:bg-surface-container-high"
                  }`}
                >
                  {scene.image.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element -- miniatura statica già ottimizzata dall'export
                    <img
                      src={scene.image.thumb}
                      alt=""
                      width={176}
                      height={88}
                      loading="lazy"
                      className="w-full aspect-[2/1] object-cover"
                    />
                  )}
                  <span
                    className={`block px-3 py-2 text-sm font-bold ${
                      active ? "text-on-primary-fixed" : "text-on-surface"
                    }`}
                  >
                    {scene.title}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
