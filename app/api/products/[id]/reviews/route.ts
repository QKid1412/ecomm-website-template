import { visibleProductIds } from '@/app/db/queries/catalogue';
import {
  deleteReview,
  deleteReviewAsAdmin,
  getRatingSummary,
  getReviews,
  hasDeliveredPurchase,
  MAX_REVIEW_LENGTH,
  saveReview,
} from '@/app/db/queries/reviews';
import { HttpError, readBody, route, text } from '@/app/lib/api';
import { getSessionUser, getUserRoles, requireUser } from '@/app/lib/auth/server';
import { rateLimit } from '@/app/lib/rate-limit';
import { isUuid } from '@/app/lib/validation';

type Context = { params: Promise<{ id: string }> };

async function productId(context: Context) {
  const { id } = await context.params;
  if (!isUuid(id) || !(await visibleProductIds([id])).has(id)) {
    throw new HttpError(404, 'Product not found');
  }
  return id;
}

/**
 * Public reviews and the rating summary. For a signed-in visitor also: their own review,
 * whether they may write one (a delivered purchase), and whether they may remove any (admin).
 */
export const GET = route(async (_request: Request, context: Context) => {
  const id = await productId(context);
  const [list, summary, user] = await Promise.all([
    getReviews(id),
    getRatingSummary(id),
    getSessionUser(),
  ]);
  const [canReview, roles] = user
    ? await Promise.all([hasDeliveredPurchase(user.id, id), getUserRoles(user.id)])
    : [false, []];

  return Response.json({
    ...summary,
    reviews: list.map(({ userId, ...review }) => ({ ...review, mine: userId === user?.id })),
    canReview,
    canModerate: roles.includes('admin'),
  });
});

/** `{ rating: 1–5, comment }` — creates or replaces the visitor's review. */
export const PUT = route(async (request: Request, context: Context) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const id = await productId(context);
  const body = await readBody(request);
  const rating = body.rating;
  const comment = text(body.comment);

  if (!Number.isInteger(rating) || (rating as number) < 1 || (rating as number) > 5) {
    throw new HttpError(400, 'Rating must be a whole number from 1 to 5');
  }
  if (comment.length > MAX_REVIEW_LENGTH) throw new HttpError(400, 'Review is too long');
  if (!(await hasDeliveredPurchase(user.id, id))) {
    throw new HttpError(403, 'Reviews are open to customers once their product has arrived');
  }

  await saveReview(user.id, id, rating as number, comment);
  return Response.json({ ok: true });
});

/** Removes the visitor's own review, or with `?review=<id>` any review (administrators). */
export const DELETE = route(async (request: Request, context: Context) => {
  const user = await requireUser();
  await rateLimit('accountWrite', user.id);
  const id = await productId(context);
  const reviewId = new URL(request.url).searchParams.get('review');

  if (reviewId !== null) {
    if (!(await getUserRoles(user.id)).includes('admin')) {
      throw new HttpError(403, 'Administrator role required');
    }
    await rateLimit('adminWrite', user.id);
    if (!isUuid(reviewId) || !(await deleteReviewAsAdmin(user, reviewId))) {
      throw new HttpError(404, 'Review not found');
    }
  } else if (!(await deleteReview({ userId: user.id, productId: id }))) {
    throw new HttpError(404, 'Review not found');
  }
  return Response.json({ ok: true });
});
