import { functionError } from './fines.service';

/**
 * supabase-js reports every non-2xx from an Edge Function with the same
 * sentence and hides the body on error.context. These pin the unwrapping,
 * because without it the Giphy proxy's five distinct messages all reach the
 * person as "Edge Function returned a non-2xx status code".
 */
describe('functionError', () => {
  function withBody(body: unknown, status = 409): { message: string; context: Response; } {
    return {
      message: 'Edge Function returned a non-2xx status code',
      context: { status, json: async () => body } as unknown as Response,
    };
  }

  it('returns the message the function actually sent', async () => {
    const e = withBody({ error: 'No Giphy key is saved for your team yet.' });
    expect(await functionError(e)).toBe('No Giphy key is saved for your team yet.');
  });

  it('falls back to the status when the body carries no error', async () => {
    expect(await functionError(withBody({ ok: true }, 502))).toBe('The server returned 502.');
  });

  it('falls back to the status when the body is not JSON', async () => {
    const e = {
      message: 'Edge Function returned a non-2xx status code',
      context: {
        status: 500,
        json: async () => {
          throw new SyntaxError('not json');
        },
      } as unknown as Response,
    };
    expect(await functionError(e)).toBe('The server returned 500.');
  });

  it('uses a plain Error when there is no context at all', async () => {
    expect(await functionError(new Error('offline'))).toBe('offline');
  });
});
