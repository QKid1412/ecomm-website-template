import { after } from 'next/server';

import { takeStockAlerts } from '@/app/db/queries/account';
import { sendEmail } from '@/app/lib/email';
import { siteUrl } from '@/app/lib/site';

/** After a restock, emails everyone waiting for the variant (after the response is sent). */
export function announceRestock(variantId: string) {
  after(async () => {
    try {
      for (const { email, name, slug } of await takeStockAlerts(variantId)) {
        await sendEmail({
          to: email,
          subject: `${name} is back`,
          text: `${name} is back in stock:\n\n${siteUrl()}/products/${slug}`,
        }).catch((error) => console.error(`Restock email for ${variantId} failed`, error));
      }
    } catch (error) {
      console.error(`Restock alerts for ${variantId} failed`, error);
    }
  });
}
