import { MediaLibrary } from '@/app/components/studio/MediaLibrary';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { listMedia } from '@/app/db/queries/studio-media';
import { requireAdminPage } from '@/app/lib/auth/server';
import { pluralize } from '@/app/lib/format';

export const metadata = { title: 'Media' };

export default async function MediaPage() {
  await requireAdminPage('/admin/media');
  const items = await listMedia();
  return (
    <>
      <StudioHeader
        title="Media"
        description={
          items
            ? `${pluralize(items.length, 'image')} stored. Images are added where they are used; here you can see where each one appears and remove the ones nothing uses.`
            : undefined
        }
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Media' }]}
      />
      {items ? (
        <MediaLibrary items={items} />
      ) : (
        <div className="border border-border bg-background px-6 py-16 text-center">
          <p className="font-serif text-h4">Image storage is not set up</p>
          <p className="mt-2 text-body-sm text-muted-foreground">
            Connect Cloudflare R2 (the R2_* variables), or set LOCAL_MEDIA_DIR for local
            development. See the deployment guide.
          </p>
        </div>
      )}
    </>
  );
}
