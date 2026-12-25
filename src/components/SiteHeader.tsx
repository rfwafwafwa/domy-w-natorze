import Link from "next/link";

const NAV = [
  { href: "/domki", label: "Domki" },
  { href: "/#kolekcje", label: "Kolekcje" },
  { href: "/#jak-to-dziala", label: "Jak to działa" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-sand-200/70 bg-sand-50/85 backdrop-blur-md">
      <div className="shell flex h-16 items-center justify-between gap-6 md:h-20">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-forest-800 text-sand-50">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3 11.5 12 4l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M5.5 10.5V20h13v-9.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.5 20v-5h5v5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="leading-none">
            <span className="display block text-lg tracking-tight text-forest-900 md:text-xl">Domy w Naturze</span>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.24em] text-muted md:block">
              Polska · premium
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-forest-900/80 transition-colors hover:text-forest-700"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link href="/domki" className="hidden btn-primary !px-5 !py-2.5 !text-xs sm:inline-flex">
            Zarezerwuj
          </Link>
          <details className="relative md:hidden">
            <summary className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full border border-sand-200 bg-white text-forest-900">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              </svg>
            </summary>
            <div className="absolute right-0 top-12 w-56 rounded-2xl border border-sand-200 bg-white p-2 shadow-xl">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="block rounded-xl px-4 py-3 text-sm font-medium text-forest-900 hover:bg-sand-100"
                >
                  {item.label}
                </Link>
              ))}
              <Link href="/domki" className="mt-1 block rounded-xl bg-forest-800 px-4 py-3 text-sm font-semibold text-sand-50">
                Zarezerwuj domek
              </Link>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
