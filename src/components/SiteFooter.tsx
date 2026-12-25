import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-forest-950 text-sand-100">
      <div className="shell grid gap-12 py-16 md:grid-cols-4">
        <div className="md:col-span-2">
          <span className="display text-2xl text-sand-50">Domy w Naturze</span>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-sand-200/80">
            Wyjątkowe domki, niezwykłe widoki i chwile, których nie zapomnisz. Wybieramy dla Ciebie miejsca,
            w których naprawdę wypoczniesz — w lesie, w górach i nad jeziorem.
          </p>
          <div className="mt-6 space-y-1 text-sm text-sand-200/80">
            <p>kontakt@domywnaturze.pl</p>
            <p>+48 600 000 000</p>
          </div>
        </div>
        <div>
          <p className="eyebrow !text-sand-300">Odkrywaj</p>
          <ul className="mt-4 space-y-2.5 text-sm text-sand-200/80">
            <li><Link className="hover:text-sand-50" href="/domki">Wszystkie domki</Link></li>
            <li><Link className="hover:text-sand-50" href="/domki?collection=gory">Domki w górach</Link></li>
            <li><Link className="hover:text-sand-50" href="/domki?collection=las">Domki w lesie</Link></li>
            <li><Link className="hover:text-sand-50" href="/domki?collection=jezioro">Domki nad jeziorem</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow !text-sand-300">Informacje</p>
          <ul className="mt-4 space-y-2.5 text-sm text-sand-200/80">
            <li><Link className="hover:text-sand-50" href="/regulamin">Regulamin rezerwacji</Link></li>
            <li><Link className="hover:text-sand-50" href="/polityka-anulacji">Polityka anulacji i zwrotów</Link></li>
            <li><Link className="hover:text-sand-50" href="/polityka-prywatnosci">Polityka prywatności i RODO</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
