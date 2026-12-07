'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import { formatDate, pluralize } from '@/app/lib/format';
import { cn } from '@/app/lib/utils';

interface Review {
  id: string;
  rating: number;
  comment: string;
  author: string;
  created_at: string;
  mine: boolean;
}

interface ReviewData {
  count: number;
  average: number | null;
  reviews: Review[];
  canReview: boolean;
  canModerate: boolean;
}

function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span role="img" aria-label={`${rating} out of 5`} className={cn('text-gold', className)}>
      {'★'.repeat(Math.round(rating))}
      <span className="text-border">{'★'.repeat(5 - Math.round(rating))}</span>
    </span>
  );
}

export function ProductReviews({ productId }: { productId: string }) {
  const url = `/api/products/${productId}/reviews`;
  const [data, setData] = useState<ReviewData | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(url, { cache: 'no-store' }).catch(() => null);
    if (!response?.ok) return;
    const next = (await response.json()) as ReviewData;
    setData(next);
    const mine = next.reviews.find((review) => review.mine);
    setRating(mine?.rating ?? 0);
    setComment(mine?.comment ?? '');
  }, [url]);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (method: 'PUT' | 'DELETE', query = '', body?: object) => {
    setSaving(true);
    try {
      const response = await fetch(url + query, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Could not save that');
      toast.success(method === 'PUT' ? 'Thank you for your review' : 'Review removed');
      await load();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!data) return null;
  const mine = data.reviews.find((review) => review.mine);

  return (
    <section className="border-t border-border">
      <div className="container-editorial section">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <p className="eyebrow">Reviews</p>
            {data.average === null ? (
              <p className="mt-5 text-body text-muted-foreground">
                No reviews yet. Customers can review a product once it has arrived.
              </p>
            ) : (
              <>
                <p className="mt-5 font-serif text-h1 font-light tabular-nums">
                  {data.average.toFixed(1)}
                </p>
                <Stars rating={data.average} className="mt-2 block text-h4" />
                <p className="mt-2 text-caption text-muted-foreground">
                  {pluralize(data.count, 'review')} from customers who received the product
                </p>
              </>
            )}

            {data.canReview ? (
              <form
                className="mt-10 space-y-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!rating) return toast.error('Choose a rating');
                  send('PUT', '', { rating, comment });
                }}
              >
                <p className="font-serif text-h4">{mine ? 'Your review' : 'Write a review'}</p>
                <div role="radiogroup" aria-label="Rating" className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={rating === value}
                      aria-label={pluralize(value, 'star')}
                      onClick={() => setRating(value)}
                      className={cn('text-h3', value <= rating ? 'text-gold' : 'text-border')}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="review-comment">Comment (optional)</Label>
                  <Textarea
                    id="review-comment"
                    rows={4}
                    maxLength={2000}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-6">
                  <Button type="submit" disabled={saving}>
                    {mine ? 'Update review' : 'Post review'}
                  </Button>
                  {mine ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => send('DELETE')}
                      className="link-underline text-caption text-muted-foreground"
                    >
                      Delete my review
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}
          </div>

          {data.reviews.length > 0 ? (
            <ul className="divide-y divide-border border-y border-border lg:col-span-8 lg:self-start">
              {data.reviews.map((review) => (
                <li key={review.id} className="py-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <Stars rating={review.rating} />
                    <span className="text-caption text-muted-foreground">
                      {review.author} · {formatDate(review.created_at)}
                    </span>
                  </div>
                  {review.comment ? (
                    <p className="mt-3 max-w-measure text-body text-muted-foreground">
                      {review.comment}
                    </p>
                  ) : null}
                  {data.canModerate && !review.mine ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        window.confirm('Remove this review?') &&
                        send('DELETE', `?review=${review.id}`)
                      }
                      className="link-underline mt-3 text-caption text-destructive"
                    >
                      Remove
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}
