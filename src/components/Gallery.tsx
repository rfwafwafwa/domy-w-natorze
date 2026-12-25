"use client";

import { useCallback, useEffect, useState } from "react";

export function Gallery({ images, title }: { images: { id: string; src: string; alt: string }[]; title: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  const close = useCallback(() => setOpen(false), []);
  const next = useCallback(() => setIndex((i) => (i + 1) % images.length), [images.length]);
  const prev = useCallback(() => setIndex((i) => (i - 1 + images.length) % images.length), [images.length]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") prev();
    }
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close, next, prev]);

  if (images.length === 0) {
    return (
      <div className="grid h-72 place-items-center rounded-3xl bg-sand-100 text-sm text-muted">
        Zdjęcia pojawią się wkrótce
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-3 md:grid-cols-4 md:grid-rows-2">
        <button
          type="button"
          onClick={() => {
            setIndex(0);
            setOpen(true);
          }}
          className="group relative col-span-2 row-span-2 overflow-hidden rounded-3xl bg-sand-200 md:col-span-2"
        >
          <img src={images[0]!.src} alt={images[0]!.alt || title} className="h-64 w-full object-cover transition-transform duration-700 group-hover:scale-105 md:h-full" />
          <span className="absolute bottom-4 left-4 rounded-full bg-forest-950/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-sand-50">
            Galeria · {images.length} zdjęć
          </span>
        </button>

        {images.slice(1, 5).map((image, i) => (
          <button
            key={image.id}
            type="button"
            onClick={() => {
              setIndex(i + 1);
              setOpen(true);
            }}
            className="group relative overflow-hidden rounded-2xl bg-sand-200"
          >
            <img src={image.src} alt={image.alt || title} loading="lazy" className="h-40 w-full object-cover transition-transform duration-700 group-hover:scale-105" />
          </button>
        ))}
      </div>

      {open ? (
        <div className="fixed inset-0 z-[100] flex flex-col bg-forest-950/95 backdrop-blur-sm" onClick={close}>
          <div className="flex items-center justify-between px-5 py-4 text-sand-100">
            <span className="text-sm font-medium">
              {index + 1} / {images.length}
            </span>
            <button type="button" onClick={close} className="grid h-10 w-10 place-items-center rounded-full border border-white/20 text-lg">
              ✕
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center gap-3 px-3 pb-6" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={prev} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/20 text-sand-50">
              ‹
            </button>
            <img
              src={images[index]!.src}
              alt={images[index]!.alt || title}
              className="max-h-[78vh] w-auto max-w-full rounded-2xl object-contain"
            />
            <button type="button" onClick={next} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/20 text-sand-50">
              ›
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
