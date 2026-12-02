import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Footprints, Move3d, PlayCircle } from "lucide-react";
import { Link } from "@/i18n/routing";
import { listTours } from "@/lib/tour360";
import { pageMetadata } from "@/lib/seo";

// Attività 1.5 del bando (Il FuturoMe.it): 10 video interattivi da aziende di
// diversi settori. Ogni video è un tour 360° in public/tour360; i posti ancora
// senza tour restano "in arrivo".
const TOTAL = 10;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "companyVideos" });
  return pageMetadata({
    locale,
    path: "/video-in-azienda",
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

// Primo paragrafo della descrizione del tour.
function lead(description?: string): string | undefined {
  return description?.split(/\n\s*\n/)[0]?.trim() || undefined;
}

export default async function CompanyVideosPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("companyVideos");
  const tt = await getTranslations("tour360");
  const tours = await listTours();
  const pending = Math.max(0, TOTAL - tours.length);

  const steps = [
    { icon: Move3d, title: t("how1Title"), desc: t("how1Desc") },
    { icon: Footprints, title: t("how2Title"), desc: t("how2Desc") },
    { icon: PlayCircle, title: t("how3Title"), desc: t("how3Desc") },
  ];
  const questions = [t("ask1"), t("ask2"), t("ask3"), t("ask4")];

  return (
    <div className="pb-24 md:pb-12">
      <header className="px-6 max-w-7xl mx-auto pt-12 pb-12">
        <p className="text-primary font-bold tracking-[0.2em] uppercase text-xs mb-4">
          {t("eyebrow")}
        </p>
        <h1 className="text-4xl md:text-6xl font-[var(--font-plus-jakarta)] font-extrabold text-secondary tracking-tighter leading-[0.95]">
          {t("title")}
        </h1>
        <p className="mt-6 text-xl text-on-surface max-w-3xl leading-relaxed">{t("lead")}</p>
        <p className="mt-4 text-lg text-on-surface-variant max-w-3xl leading-relaxed">{t("why")}</p>
      </header>

      <section className="bg-surface-container-low py-16">
        <div className="max-w-7xl mx-auto px-6 grid gap-12 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="text-3xl md:text-4xl font-[var(--font-plus-jakarta)] font-bold text-secondary tracking-tight">
              {t("howTitle")}
            </h2>
            <ol className="mt-8 grid gap-6 sm:grid-cols-3">
              {steps.map(({ icon: Icon, title, desc }, i) => (
                <li key={title}>
                  <span className="inline-flex size-12 items-center justify-center rounded-full bg-tertiary-fixed text-on-tertiary-fixed">
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-bold text-on-surface">
                    <span className="text-primary">{i + 1}.</span> {title}
                  </h3>
                  <p className="mt-2 text-on-surface-variant leading-relaxed">{desc}</p>
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-3xl bg-surface p-8">
            <h2 className="text-xl font-[var(--font-plus-jakarta)] font-bold text-secondary">
              {t("askTitle")}
            </h2>
            <ul className="mt-5 space-y-3">
              {questions.map((q) => (
                <li key={q} className="flex gap-3 text-on-surface leading-relaxed">
                  <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  {q}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 pt-20">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <h2 className="text-3xl md:text-5xl font-[var(--font-plus-jakarta)] font-extrabold text-secondary tracking-tighter">
            {t("toursTitle")}
          </h2>
          <p className="text-on-surface-variant font-bold">
            {t("progress", { ready: tours.length, total: TOTAL })}
          </p>
        </div>

        <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {tours.map((tour) => {
            const start = tour.scenes.find((s) => s.id === tour.startSceneId) ?? tour.scenes[0];
            const videos = tour.scenes.reduce(
              (n, s) => n + s.hotspots.filter((h) => h.action.type === "video").length,
              0,
            );
            const text = lead(tour.description);
            return (
              <li key={tour.slug}>
                <Link
                  href={`/tour360/${tour.slug}` as "/tour360/[slug]"}
                  className="group block h-full rounded-3xl overflow-hidden bg-surface-container hover:bg-surface-container-high transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                >
                  {start?.image.thumb && (
                    <div className="overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element -- miniatura statica già ottimizzata dall'export */}
                      <img
                        src={start.image.thumb}
                        alt=""
                        width={640}
                        height={320}
                        className="w-full aspect-[2/1] object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                      />
                    </div>
                  )}
                  <div className="p-6">
                    <h3 className="text-2xl font-[var(--font-plus-jakarta)] font-bold text-secondary tracking-tight group-hover:text-primary transition-colors">
                      {tour.title}
                    </h3>
                    <p className="mt-2 text-sm font-bold text-on-surface-variant">
                      {tt("scenesCount", { count: tour.scenes.length })}
                      {videos > 0 && ` · ${tt("videosCount", { count: videos })}`}
                    </p>
                    {text && (
                      <p className="mt-3 text-on-surface-variant leading-relaxed line-clamp-3">{text}</p>
                    )}
                    <span className="mt-6 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">
                      {tt("open")}
                      <span
                        aria-hidden="true"
                        className="h-px w-8 bg-primary/50 transition-all duration-500 group-hover:w-16 group-hover:bg-primary"
                      />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
          {Array.from({ length: pending }, (_, i) => (
            <li
              key={`pending-${i}`}
              className="flex min-h-48 flex-col justify-between rounded-3xl border-2 border-dashed border-outline-variant p-6"
            >
              <span className="text-5xl font-[var(--font-plus-jakarta)] font-extrabold text-outline-variant tracking-tighter">
                {String(tours.length + i + 1).padStart(2, "0")}
              </span>
              <span>
                <span className="block font-bold text-on-surface-variant">{t("comingSoon")}</span>
                <span className="block text-sm text-on-surface-variant">{t("comingSoonDesc")}</span>
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-16 max-w-3xl text-on-surface-variant leading-relaxed">
          {t("context")}{" "}
          <Link
            href="/mercato-lavoro"
            className="text-primary font-bold underline decoration-primary/30 decoration-1 underline-offset-[6px] hover:decoration-primary transition-colors"
          >
            {t("contextLink")}
          </Link>
        </p>
      </section>
    </div>
  );
}
