import { useCallback, useRef, useState } from 'react';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

interface RunOptions<R> {
  /** Success toast title (string or derived from the result). */
  success?: string | ((result: R) => string);
  /** Re-throw errors after toasting (e.g. to keep a dialog open). */
  rethrow?: boolean;
}

/**
 * Runs a mutation with a busy flag, double-submit protection and toasts.
 * Errors are displayed using the API `message`.
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const run = useCallback(
    async <R,>(fn: () => Promise<R>, options: RunOptions<R> = {}): Promise<R | undefined> => {
      if (inFlight.current) return undefined;
      inFlight.current = true;
      setBusy(true);
      try {
        const result = await fn();
        if (options.success) {
          toast.success(typeof options.success === 'function' ? options.success(result) : options.success);
        }
        return result;
      } catch (err) {
        toast.error(errorMessage(err));
        if (options.rethrow) throw err;
        return undefined;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [toast],
  );

  return { busy, run };
}
