'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/app/components/ui/button';
import { Overlay, OverlayHeader } from '@/app/components/ui/overlay';
import { cn } from '@/app/lib/utils';

interface PlannedRow {
  handle: string;
  name: string;
  line: number;
  action: 'create' | 'update' | 'unchanged' | 'invalid';
  errors: string[];
  stockChanges: number;
}

interface Plan {
  errors: string[];
  summary: { create: number; update: number; unchanged: number; invalid: number };
  products: PlannedRow[];
}

interface Result {
  handle: string;
  action: 'created' | 'updated' | 'failed';
  error?: string;
}

const ACTION_LABELS: Record<PlannedRow['action'], string> = {
  create: 'New',
  update: 'Changes',
  unchanged: 'No change',
  invalid: 'Needs fixing',
};

async function send(csv: string, apply: boolean) {
  const response = await fetch(`/api/admin/products/import${apply ? '?apply=1' : ''}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv' },
    body: csv,
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    plan?: Plan;
    results?: Result[];
  };
  if (!response.ok && !data.plan) throw new Error(data.error ?? 'Something went wrong');
  return data;
}

/** Export every product as CSV, or import a CSV: preview what would change, then apply it. */
export function ProductCsv() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setFile(null);
    setPlan(null);
    setResults(null);
    if (input.current) input.current.value = '';
  };
  const close = () => {
    setOpen(false);
    reset();
  };

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return;
    reset();
    if (chosen.size > 1_000_000) {
      toast.error('The file is over 1 MB; split it into several');
      return;
    }
    const text = await chosen.text();
    setFile({ name: chosen.name, text });
    setBusy(true);
    try {
      setPlan((await send(text, false)).plan ?? null);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const data = await send(file.text, true);
      if (data.plan) setPlan(data.plan);
      if (data.results) {
        setResults(data.results);
        const failed = data.results.filter((result) => result.action === 'failed').length;
        if (failed)
          toast.error(`${failed} ${failed === 1 ? 'product was' : 'products were'} not saved`);
        else toast.success('Import complete');
        router.refresh();
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const changes = plan ? plan.summary.create + plan.summary.update : 0;
  const blocked = !plan || plan.errors.length > 0 || plan.summary.invalid > 0;
  const shown = plan?.products.filter((row) => row.action !== 'unchanged') ?? [];

  return (
    <>
      <Button asChild variant="outline">
        <a href="/api/admin/products/export" download>
          <Download aria-hidden="true" className="h-4 w-4" />
          Export CSV
        </a>
      </Button>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Upload aria-hidden="true" className="h-4 w-4" />
        Import CSV
      </Button>

      <Overlay
        open={open}
        onClose={close}
        side="right"
        label="Import products"
        className="max-w-xl"
      >
        <OverlayHeader title="Import products" onClose={close} />
        <div className="flex-1 space-y-6 overflow-y-auto px-gutter py-6 text-body-sm">
          <div className="space-y-2 text-muted-foreground">
            <p>
              Start from an export: one row per variant, matched to existing products by{' '}
              <code className="text-foreground">handle</code> and to variants by SKU or options.
              Edit names, prices, stock levels and statuses; add rows for new products or variants.
            </p>
            <p>
              New products arrive as drafts unless the file says otherwise. Nothing is deleted, and
              images are added in the product editor. You will see what changes before anything is
              saved.
            </p>
          </div>

          <div>
            <input
              ref={input}
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => choose(event.target.files?.[0])}
            />
            <Button variant="outline" onClick={() => input.current?.click()} disabled={busy}>
              {file ? 'Choose another file' : 'Choose a CSV file'}
            </Button>
            {file ? <p className="mt-2 text-caption text-muted-foreground">{file.name}</p> : null}
          </div>

          {busy && !plan ? <p role="status">Checking the file…</p> : null}

          {plan ? (
            <section aria-label="What the import would do" className="space-y-4">
              {plan.errors.length ? (
                <ul
                  role="alert"
                  className="space-y-1 border border-destructive/40 p-3 text-destructive"
                >
                  {plan.errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              ) : null}
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(['create', 'update', 'unchanged', 'invalid'] as const).map((action) => (
                  <div key={action} className="border border-border p-3">
                    <dt className="text-caption text-muted-foreground">{ACTION_LABELS[action]}</dt>
                    <dd
                      className={cn(
                        'text-h4 tabular-nums',
                        action === 'invalid' && plan.summary.invalid > 0 && 'text-destructive'
                      )}
                    >
                      {plan.summary[action]}
                    </dd>
                  </div>
                ))}
              </dl>

              {shown.length ? (
                <ul className="divide-y divide-border border-y border-border">
                  {shown.slice(0, 200).map((row) => {
                    const result = results?.find((r) => r.handle === row.handle);
                    return (
                      <li key={row.handle} className="py-3">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-medium">{row.name}</span>
                          <span
                            className={cn(
                              'shrink-0 text-caption',
                              row.action === 'invalid' || result?.action === 'failed'
                                ? 'text-destructive'
                                : 'text-muted-foreground'
                            )}
                          >
                            {result
                              ? result.action === 'failed'
                                ? 'Not saved'
                                : result.action === 'created'
                                  ? 'Created'
                                  : 'Updated'
                              : ACTION_LABELS[row.action]}
                            {!result && row.stockChanges
                              ? ` · ${row.stockChanges} stock ${row.stockChanges === 1 ? 'level' : 'levels'}`
                              : ''}
                          </span>
                        </div>
                        <p className="text-caption text-muted-foreground">{row.handle}</p>
                        {[...row.errors, ...(result?.error ? [result.error] : [])].map((error) => (
                          <p key={error} className="mt-1 text-caption text-destructive">
                            {error}
                          </p>
                        ))}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {shown.length > 200 ? (
                <p className="text-caption text-muted-foreground">And {shown.length - 200} more.</p>
              ) : null}
            </section>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-border px-gutter py-4">
          <Button variant="outline" onClick={close}>
            {results ? 'Done' : 'Cancel'}
          </Button>
          {results ? null : (
            <Button onClick={apply} disabled={busy || blocked || changes === 0}>
              {busy && plan
                ? 'Importing…'
                : plan && blocked
                  ? 'Fix the file to import'
                  : changes
                    ? `Import ${changes} ${changes === 1 ? 'product' : 'products'}`
                    : 'Nothing to import'}
            </Button>
          )}
        </div>
      </Overlay>
    </>
  );
}
