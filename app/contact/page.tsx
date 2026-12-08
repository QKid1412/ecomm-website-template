import type { Metadata } from 'next';
import { Mail } from 'lucide-react';

import { ContactForm } from '@/app/components/ContactForm';
import { PageHeader } from '@/app/components/layout/PageHeader';
import { getStorefrontSettings } from '@/app/db/queries/settings';

export async function generateMetadata(): Promise<Metadata> {
  const { name } = await getStorefrontSettings();
  return {
    title: 'Contact',
    description: `Questions about a product or an order? Write to ${name} and we will reply within two working days.`,
    alternates: { canonical: '/contact' },
  };
}

export default async function ContactPage() {
  const { contactEmail, policies } = await getStorefrontSettings();

  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Get in touch"
        description="Questions about a product, or an order already placed — we read everything and reply within two working days."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Contact' }]}
      />

      <div className="container-editorial section">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            {contactEmail ? (
              <dl className="space-y-8">
                <div className="flex items-start gap-4">
                  <Mail
                    aria-hidden="true"
                    className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
                  />
                  <div>
                    <dt className="eyebrow">Email</dt>
                    <dd className="mt-2 text-body">
                      <a href={`mailto:${contactEmail}`} className="link-underline">
                        {contactEmail}
                      </a>
                    </dd>
                  </div>
                </div>
              </dl>
            ) : null}

            {policies.shipping ? (
              <div className={contactEmail ? 'mt-12 border-t border-border pt-8' : ''}>
                <h2 className="font-serif text-h4">Shipping and returns</h2>
                <p className="mt-3 max-w-measure whitespace-pre-line text-body text-muted-foreground">
                  {policies.shipping}
                </p>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-md border border-border p-6 sm:p-10">
              <h2 className="font-serif text-h3">Send a message</h2>
              <div className="mt-8">
                <ContactForm />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
