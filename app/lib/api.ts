import type { Result } from './checkout/payment';
import type { FieldErrors, Parsed } from './validation';

/** Throw from anywhere inside a `route()` to answer `{ error, ...extra }` with this status. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra?: Record<string, unknown>,
    readonly headers?: HeadersInit
  ) {
    super(message);
  }
}

/** Wraps a route handler: HttpError becomes its response; anything else is logged and becomes a 500. */
export function route<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof HttpError) {
        return Response.json(
          { error: error.message, ...error.extra },
          { status: error.status, headers: error.headers }
        );
      }
      console.error(error);
      return Response.json({ error: 'Unexpected error' }, { status: 500 });
    }
  };
}

/** The request body as a JSON object, or a 400. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Expected a JSON object');
  }
  return body as Record<string, unknown>;
}

/** Errors by field, the shape every studio form shows beside its inputs. */
export const fieldErrors = (fields: FieldErrors, status = 400) =>
  new HttpError(status, 'Some fields need attention', { fields });

/** The parsed value, or a 400 with the errors by field. */
export function valid<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) throw fieldErrors(parsed.errors);
  return parsed.value;
}

export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new HttpError(result.status, result.error);
  return result.value;
}

export const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
