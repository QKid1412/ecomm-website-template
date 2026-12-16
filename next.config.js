/** @type {import('next').NextConfig} */
const nextConfig = {
  // No X-Powered-By: Next.js header.
  poweredByHeader: false,
  images: {
    // Modern formats first: product photography is the heaviest payload on the site.
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [360, 420, 640, 750, 828, 1080, 1200, 1440, 1920, 2048],
    imageSizes: [64, 96, 128, 200, 256, 384],
    // Uploaded images are served by this app at /media/... (app/media), so no remote hosts.
  },
};

module.exports = nextConfig;
