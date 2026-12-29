import { chainBuild, chainOrigin } from "@/lib/chain-brand";

type Topic = { slug: string; title: string };
type Article = Topic & { updatedAt: Date; publishedAt: Date | null };

// Use the same visible titles and URLs as the breadcrumb. Never serialize
// a loader result: it may include session-specific fields or an editor draft.
export function HelpSchema({ collection, article, description }: {
  collection: Topic | null;
  article?: Article;
  description: string;
}) {
  if (!chainBuild) return null;
  const help = `${chainOrigin}/help`;
  const trail = [
    { name: "Help", item: help },
    ...(collection ? [{ name: collection.title, item: `${help}/collections/${collection.slug}` }] : []),
    ...(article ? [{ name: article.title, item: `${help}/${article.slug}` }] : []),
  ];
  const { name, item: url } = trail.at(-1)!;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: trail.map((entry, index) => ({ "@type": "ListItem", position: index + 1, ...entry })),
      },
      {
        "@type": article ? "TechArticle" : "CollectionPage",
        name, url, description, inLanguage: "en",
        ...(article && {
          headline: name,
          mainEntityOfPage: url,
          dateModified: new Date(article.updatedAt).toISOString(),
          ...(article.publishedAt && { datePublished: new Date(article.publishedAt).toISOString() }),
          publisher: { "@type": "Organization", name: "Polyphonic" },
        }),
      },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
