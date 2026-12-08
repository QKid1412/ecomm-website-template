/**
 * Shown only in a studio preview (draft mode): the page uses the settings being edited, not the
 * published ones. Leaving switches the preview off for this browser.
 */
export function PreviewBar() {
  return (
    <div
      role="status"
      className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-gold px-4 py-2 text-center text-caption text-gold-foreground"
    >
      <span>Preview — unsaved settings. Visitors still see the published store.</span>
      {/* A plain link: the route sets a cookie and redirects, which client navigation would skip. */}
      <a
        href="/api/admin/preview?exit=1"
        target="_top"
        className="font-medium underline underline-offset-4"
      >
        Leave preview
      </a>
    </div>
  );
}
