/** Przybliżone współrzędne popularnych miejscowości – używane, gdy nie podano lat/lng. */
export const PL_LOCATIONS: { name: string; lat: number; lng: number; voivodeship: string; region: string }[] = [
  { name: "Zakopane", lat: 49.2992, lng: 19.9496, voivodeship: "małopolskie", region: "Tatry" },
  { name: "Kościelisko", lat: 49.2904, lng: 19.8891, voivodeship: "małopolskie", region: "Tatry" },
  { name: "Bukowina Tatrzańska", lat: 49.3395, lng: 20.1063, voivodeship: "małopolskie", region: "Tatry" },
  { name: "Szczyrk", lat: 49.7172, lng: 19.0312, voivodeship: "śląskie", region: "Beskidy" },
  { name: "Wisła", lat: 49.6553, lng: 18.8581, voivodeship: "śląskie", region: "Beskidy" },
  { name: "Ustroń", lat: 49.7214, lng: 18.802, voivodeship: "śląskie", region: "Beskidy" },
  { name: "Karpacz", lat: 50.7767, lng: 15.7599, voivodeship: "dolnośląskie", region: "Karkonosze" },
  { name: "Szklarska Poręba", lat: 50.8259, lng: 15.5228, voivodeship: "dolnośląskie", region: "Karkonosze" },
  { name: "Świeradów-Zdrój", lat: 50.9096, lng: 15.3449, voivodeship: "dolnośląskie", region: "Góry Izerskie" },
  { name: "Międzygórze", lat: 50.2292, lng: 16.7712, voivodeship: "dolnośląskie", region: "Sudety" },
  { name: "Kudowa-Zdrój", lat: 50.4403, lng: 16.2446, voivodeship: "dolnośląskie", region: "Sudety" },
  { name: "Gorlice", lat: 49.6554, lng: 21.1604, voivodeship: "małopolskie", region: "Beskid Niski" },
  { name: "Wetlina", lat: 49.1473, lng: 22.5042, voivodeship: "podkarpackie", region: "Bieszczady" },
  { name: "Polańczyk", lat: 49.3681, lng: 22.4203, voivodeship: "podkarpackie", region: "Bieszczady" },
  { name: "Solina", lat: 49.3866, lng: 22.4637, voivodeship: "podkarpackie", region: "Bieszczady" },
  { name: "Mikołajki", lat: 53.802, lng: 21.5739, voivodeship: "warmińsko-mazurskie", region: "Mazury" },
  { name: "Giżycko", lat: 54.0381, lng: 21.7646, voivodeship: "warmińsko-mazurskie", region: "Mazury" },
  { name: "Mrągowo", lat: 53.8672, lng: 21.3006, voivodeship: "warmińsko-mazurskie", region: "Mazury" },
  { name: "Ruciane-Nida", lat: 53.6446, lng: 21.5421, voivodeship: "warmińsko-mazurskie", region: "Mazury" },
  { name: "Piecki", lat: 53.7558, lng: 21.3028, voivodeship: "warmińsko-mazurskie", region: "Mazury" },
  { name: "Kaszuby", lat: 54.1565, lng: 18.0115, voivodeship: "pomorskie", region: "Kaszuby" },
  { name: "Kościerzyna", lat: 54.1225, lng: 17.9812, voivodeship: "pomorskie", region: "Kaszuby" },
  { name: "Chmielno", lat: 54.3025, lng: 18.0968, voivodeship: "pomorskie", region: "Kaszuby" },
  { name: "Węgorzewo", lat: 54.2147, lng: 21.7385, voivodeship: "warmińsko-mazurskie", region: "Mazury" },
  { name: "Augustów", lat: 53.8434, lng: 22.9799, voivodeship: "podlaskie", region: "Suwalszczyzna" },
  { name: "Suwałki", lat: 54.1116, lng: 22.9309, voivodeship: "podlaskie", region: "Suwalszczyzna" },
  { name: "Białowieża", lat: 52.7006, lng: 23.8447, voivodeship: "podlaskie", region: "Puszcza Białowieska" },
  { name: "Bieszczady", lat: 49.2402, lng: 22.4726, voivodeship: "podkarpackie", region: "Bieszczady" },
  { name: "Zalipie", lat: 50.2469, lng: 20.8506, voivodeship: "małopolskie", region: "Powiat dąbrowski" },
  { name: "Chochołów", lat: 49.3392, lng: 19.8164, voivodeship: "małopolskie", region: "Tatry" },
  { name: "Sandomierz", lat: 50.6794, lng: 21.7495, voivodeship: "świętokrzyskie", region: "Sandomierskie" },
  { name: "Kazimierz Dolny", lat: 51.3207, lng: 21.9552, voivodeship: "lubelskie", region: "Małopolski Przełom Wisły" },
  { name: "Bory Tucholskie", lat: 53.7333, lng: 18.2333, voivodeship: "kujawsko-pomorskie", region: "Bory Tucholskie" },
  { name: "Tuchola", lat: 53.5873, lng: 17.8585, voivodeship: "kujawsko-pomorskie", region: "Bory Tucholskie" },
  { name: "Zielona Góra", lat: 51.9356, lng: 15.5062, voivodeship: "lubuskie", region: "Lubuskie" },
  { name: "Świnoujście", lat: 53.9105, lng: 14.2478, voivodeship: "zachodniopomorskie", region: "Wybrzeże" },
  { name: "Łeba", lat: 54.7604, lng: 17.5553, voivodeship: "pomorskie", region: "Wybrzeże" },
];

export const VOIVODESHIPS = [
  "dolnośląskie",
  "kujawsko-pomorskie",
  "lubelskie",
  "lubuskie",
  "łódzkie",
  "małopolskie",
  "mazowieckie",
  "opolskie",
  "podkarpackie",
  "podlaskie",
  "pomorskie",
  "śląskie",
  "świętokrzyskie",
  "warmińsko-mazurskie",
  "wielkopolskie",
  "zachodniopomorskie",
];

export function guessLocation(locationName: string): { lat: number; lng: number; region: string; voivodeship: string } | null {
  const needle = locationName.toLowerCase();
  const hit = PL_LOCATIONS.find(
    (loc) => needle.includes(loc.name.toLowerCase()) || loc.name.toLowerCase().includes(needle),
  );
  if (!hit) return null;
  return { lat: hit.lat, lng: hit.lng, region: hit.region, voivodeship: hit.voivodeship };
}

export function normalizeVoivodeship(value: string | undefined | null): string | null {
  if (!value) return null;
  const needle = value.toLowerCase().trim();
  const hit = VOIVODESHIPS.find((v) => v === needle || v.replace("ł", "l") === needle.replace("ł", "l"));
  return hit ?? null;
}
