/** A shipment's tracking, as the studio recorded it when marking the order shipped. */
export interface Tracking {
  carrier: string | null;
  number: string;
}

/** The tracking in an `order.ship` event's changes, or null if none was given. */
export function trackingFromChanges(changes: Record<string, unknown> | undefined): Tracking | null {
  const number = changes?.tracking_number;
  if (typeof number !== 'string' || !number) return null;
  const carrier = changes?.carrier;
  return { carrier: typeof carrier === 'string' && carrier ? carrier : null, number };
}

const CARRIER_LINKS: [RegExp, (number: string) => string][] = [
  [/usps|postal service/i, (n) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`],
  [/\bups\b/i, (n) => `https://www.ups.com/track?tracknum=${n}`],
  [/fedex/i, (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}`],
  [/dhl/i, (n) => `https://www.dhl.com/global-en/home/tracking.html?tracking-id=${n}`],
  [
    /canada post|postes canada/i,
    (n) => `https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor=${n}`,
  ],
];

/** The carrier's own tracking page for a well-known carrier, else null. */
export function trackingUrl(tracking: Tracking): string | null {
  if (!tracking.carrier) return null;
  const match = CARRIER_LINKS.find(([pattern]) => pattern.test(tracking.carrier!));
  return match ? match[1](encodeURIComponent(tracking.number)) : null;
}
