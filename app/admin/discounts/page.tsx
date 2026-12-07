import { DiscountManager } from '@/app/components/studio/DiscountManager';
import { StudioHeader } from '@/app/components/studio/StudioHeader';
import { listDiscounts } from '@/app/db/queries/discounts';
import { requireAdminPage } from '@/app/lib/auth/server';

export const metadata = { title: 'Discounts' };

export default async function DiscountsPage() {
  await requireAdminPage('/admin/discounts');
  const discounts = await listDiscounts();
  return (
    <>
      <StudioHeader
        title="Discounts"
        description="Codes customers enter at checkout. The amount off is always worked out on the server. Codes are never deleted, since orders keep the code they used: switch one off to stop it."
        breadcrumbs={[{ label: 'Studio', href: '/admin' }, { label: 'Discounts' }]}
      />
      <DiscountManager discounts={discounts} />
    </>
  );
}
