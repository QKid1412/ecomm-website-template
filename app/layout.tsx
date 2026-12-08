import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter, Jost } from 'next/font/google';
import { Toaster } from 'sonner';

import ClientLayout from './components/ClientLayout';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SettingsProvider } from './components/SettingsProvider';
import { AuthProvider } from './context/AuthContext';
import { PreviewBar } from './components/layout/PreviewBar';
import { getStorefrontSettings, isPreviewing } from './db/queries/settings';
import { siteUrl } from './lib/site';
import { themeTokens, themeVariables } from './lib/themes';
import './globals.css';

/* The fonts a theme can choose from (app/lib/themes.ts → FONTS). */
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-cormorant',
  display: 'swap',
});
const jost = Jost({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  variable: '--font-jost',
  display: 'swap',
});
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getStorefrontSettings();
  const title = settings.seo.title || [settings.name, settings.tagline].filter(Boolean).join(' — ');
  const description = settings.seo.description || settings.tagline;
  const images = settings.brand.shareImage ? [{ url: settings.brand.shareImage }] : undefined;
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: title, template: `%s — ${settings.name}` },
    description,
    applicationName: settings.name,
    openGraph: {
      type: 'website',
      siteName: settings.name,
      title,
      description,
      url: siteUrl(),
      images,
    },
    twitter: { card: 'summary_large_image', title, description, images },
    robots: { index: true, follow: true },
    ...(settings.brand.favicon
      ? { icons: { icon: settings.brand.favicon, apple: settings.brand.favicon } }
      : {}),
  };
}

export async function generateViewport(): Promise<Viewport> {
  const { tokens, dark } = themeTokens((await getStorefrontSettings()).theme);
  return {
    themeColor: `hsl(${tokens.background})`,
    colorScheme: dark ? 'dark' : 'light',
    width: 'device-width',
    initialScale: 1,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings, previewing] = await Promise.all([getStorefrontSettings(), isPreviewing()]);
  return (
    <html
      lang="en"
      className={`${jost.variable} ${cormorant.variable} ${inter.variable}${
        settings.announcement ? '' : ' no-announcement'
      }`}
      style={themeVariables(settings.theme) as React.CSSProperties}
    >
      <body>
        {previewing ? <PreviewBar /> : null}
        <ErrorBoundary>
          <SettingsProvider settings={settings}>
            <AuthProvider>
              <ClientLayout>{children}</ClientLayout>
            </AuthProvider>
          </SettingsProvider>
        </ErrorBoundary>
        {/* Top-centred and offset below the header: the bottom of the screen is
            already owned by the sticky purchase bar and the cart drawer's CTA. */}
        <Toaster
          position="top-center"
          offset="7.25rem"
          mobileOffset="6rem"
          gap={10}
          toastOptions={{
            classNames: {
              toast:
                'rounded-md border border-border bg-background text-foreground shadow-overlay font-sans',
              title: 'font-sans text-body-sm font-normal',
              description: 'font-sans text-caption text-muted-foreground',
              actionButton: 'rounded-md bg-foreground text-background',
              cancelButton: 'rounded-md bg-secondary text-foreground',
            },
          }}
        />
      </body>
    </html>
  );
}
