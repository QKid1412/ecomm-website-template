import type { Metadata } from 'next';
import Link from 'next/link';

import { getStorefrontSettings } from '@/app/db/queries/settings';

export async function generateMetadata(): Promise<Metadata> {
  const { about, name } = await getStorefrontSettings();
  return {
    title: about.title,
    description: about.intro || `About ${name}.`,
    alternates: { canonical: '/about' },
  };
}

export default async function AboutPage() {
  const { about, story } = await getStorefrontSettings();
  const paragraphs = about.body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  return (
    <>
      <section className="border-b border-border">
        <div className="container-editorial py-20 sm:py-28 lg:py-32">
          <p className="eyebrow">About</p>
          <h1 className="mt-6 max-w-[16ch] text-display font-light">{about.title}</h1>
          {about.intro ? (
            <p className="mt-8 max-w-prose text-body-lg text-muted-foreground">{about.intro}</p>
          ) : null}
        </div>
      </section>

      {paragraphs.length > 0 ? (
        <section className="section">
          <div className="container-editorial">
            <div className="mx-auto max-w-measure space-y-5 text-body-lg text-muted-foreground">
              {paragraphs.map((paragraph, index) => (
                <p key={index} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {story.steps.length > 0 ? (
        <section className="section-bottom">
          <div className="container-editorial">
            <ol
              className={`grid gap-px border-t border-border bg-border ${
                story.steps.length > 2 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'
              }`}
            >
              {story.steps.map((step, index) => (
                <li key={`${index}-${step.title}`} className="bg-background py-8 sm:px-6 sm:py-10">
                  <p className="eyebrow tabular-nums">{String(index + 1).padStart(2, '0')}</p>
                  <h3 className="mt-4 font-serif text-h4">{step.title}</h3>
                  {step.text ? (
                    <p className="mt-3 max-w-[40ch] text-body text-muted-foreground">{step.text}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </section>
      ) : null}

      <section className="section-bottom">
        <div className="container-editorial">
          <div className="border-t border-border pt-12 sm:pt-16">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <h2 className="max-w-[20ch] text-h2">See what is in the shop right now.</h2>
              <div className="flex flex-wrap gap-4">
                <Link
                  href="/shop"
                  className="inline-flex h-14 items-center rounded-md border border-foreground bg-foreground px-9 text-nav font-medium uppercase text-background transition-colors duration-base ease-soft hover:bg-transparent hover:text-foreground"
                >
                  Shop all products
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex h-14 items-center rounded-md border border-foreground px-9 text-nav font-medium uppercase transition-colors duration-base ease-soft hover:bg-foreground hover:text-background"
                >
                  Contact us
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
