import type { ReactNode } from "react";

export function LegalPage({ title, updatedAt, children }: { title: string; updatedAt: string; children: ReactNode }) {
  return (
    <div className="shell max-w-3xl py-14 md:py-20">
      <p className="eyebrow">Dokumenty</p>
      <h1 className="mt-3 text-3xl leading-tight text-forest-900 md:text-5xl">{title}</h1>
      <p className="mt-3 text-sm text-muted">Ostatnia aktualizacja: {updatedAt}</p>
      <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-forest-900/85 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:text-forest-900 [&_h3]:mt-6 [&_h3]:text-base [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:space-y-1.5">
        {children}
      </div>
    </div>
  );
}
