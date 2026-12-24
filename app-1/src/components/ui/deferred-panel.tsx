import { Suspense, type ReactNode } from 'react';

export function DeferredPanel({ message, children }: { message: string; children: ReactNode }) {
  return (
    <Suspense fallback={
      <div role="status" className="fixed top-4 right-4 z-50 rounded-lg border bg-background p-3 text-sm shadow">
        {message}
      </div>
    }>
      {children}
    </Suspense>
  );
}
