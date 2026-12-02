import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { TourViewer } from "@/components/tour360/TourViewer";
import { getTour, listTourSlugs } from "@/lib/tour360";
import { pageMetadata } from "@/lib/seo";

// Un tour per ogni cartella di public/tour360: gli slug sconosciuti danno 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await listTourSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const tour = await getTour(slug);
  if (!tour) return {};
  const t = await getTranslations({ locale, namespace: "tour360" });
  return pageMetadata({
    locale,
    path: `/tour360/${slug}`,
    title: `${tour.title} · ${t("metaTitle")}`,
    description: tour.description
      ? tour.description.replace(/\s+/g, " ").slice(0, 155).replace(/\s\S*$/, "") + "…"
      : t("metaDescription"),
  });
}

export default async function TourPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const tour = await getTour(slug);
  if (!tour) notFound();
  const t = await getTranslations("tour360");
  const hasVideo = tour.scenes.some((s) => s.hotspots.some((h) => h.action.type === "video"));

  return (
    <div className="pb-24 md:pb-12">
      <header className="px-6 max-w-7xl mx-auto pt-12 pb-8">
        <nav aria-label={t("breadcrumb")} className="mb-4">
          <ol className="flex items-center gap-3 font-bold tracking-[0.2em] uppercase text-xs">
            <li>
              <Link
                href="/video-in-azienda"
                className="text-primary underline decoration-primary/30 decoration-1 underline-offset-[6px] hover:decoration-primary transition-colors"
              >
                {t("allTours")}
              </Link>
            </li>
            <li aria-hidden="true" className="h-px w-6 bg-outline-variant" />
            <li aria-current="page" className="text-on-surface-variant">
              {tour.title}
            </li>
          </ol>
        </nav>
        <h1 className="text-4xl md:text-6xl font-[var(--font-plus-jakarta)] font-extrabold text-secondary tracking-tighter leading-[0.95]">
          {tour.title}
        </h1>
        {tour.description && (
          <div className="mt-6 max-w-2xl space-y-3 text-lg text-on-surface leading-relaxed">
            {tour.description
              .split(/\n\s*\n/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((p, i) => (
                <p key={i}>{p}</p>
              ))}
          </div>
        )}
        <p className="mt-6 text-base text-on-surface-variant max-w-2xl leading-relaxed">
          {t("intro")}
          {hasVideo && ` ${t("introVideo")}`}
        </p>
      </header>
      <div className="max-w-7xl mx-auto px-4 md:px-6">
        <TourViewer tour={tour} />
      </div>
    </div>
  );
}
