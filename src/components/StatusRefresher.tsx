"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Odświeża stronę rezerwacji co kilka sekund, dopóki płatność nie zostanie
 * potwierdzona – klient widzi zmianę statusu bez ręcznego odświeżania.
 */
export function StatusRefresher({ intervalMs = 8000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [router, intervalMs]);

  return (
    <p className="mt-3 flex items-center gap-2 text-xs text-muted">
      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-wood-500" />
      Status płatności sprawdzany automatycznie. Strona zaktualizuje się sama po jej potwierdzeniu.
    </p>
  );
}
