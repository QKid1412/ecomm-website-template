import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PageHeader } from '@/app/components/layout/PageHeader';
import { getStorefrontSettings } from '@/app/db/queries/settings';
import { policyPages } from '@/app/lib/settings';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const revalidate = 300;

async function findPolicy(params: PageProps['params']) {
  const { slug } = await params;
  return policyPages(await getStorefrontSettings()).find((policy) => policy.slug === slug) ?? null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const policy = await findPolicy(params);
  if (!policy) return { title: 'Page not found' };
  return { title: policy.title, alternates: { canonical: `/policies/${policy.slug}` } };
}

/** A policy written in the studio (Settings → Policies); a page without text does not exist. */
export default async function PolicyPage({ params }: PageProps) {
  const policy = await findPolicy(params);
  if (!policy) notFound();
  const paragraphs = policy.body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <>
      <PageHeader
        eyebrow="Policies"
        title={policy.title}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: policy.title }]}
      />
      <div className="container-editorial section">
        <div className="mx-auto max-w-measure space-y-5 text-body-lg text-muted-foreground">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))}
        </div>
      </div>
    </>
  );
}
