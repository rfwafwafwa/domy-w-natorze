import Link from "next/link";

export default function NotFound() {
  return (
    <div className="shell flex min-h-[70vh] flex-col items-center justify-center py-20 text-center">
      <p className="eyebrow">Błąd 404</p>
      <h1 className="mt-3 text-4xl leading-tight text-forest-900 md:text-5xl">
        Ta leśna ścieżka prowadzi donikąd
      </h1>
      <p className="mt-4 max-w-lg text-base leading-relaxed text-muted">
        Strona, której szukasz, nie istnieje lub oferta została już niedostępna. Sprawdź naszą kolekcję domków —
        mamy ponad dwanaście miejsc w całej Polsce.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/domki" className="btn-primary">
          Przeglądaj domki
        </Link>
        <Link href="/" className="btn-outline">
          Strona główna
        </Link>
      </div>
    </div>
  );
}
