// « Aujourd'hui » à l'heure de Paris, quel que soit le fuseau du téléphone.
const FORMAT_PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Date du jour à Paris, au format aaaa-mm-jj. */
export function aujourdhuiParis(maintenant: Date = new Date()): string {
  return FORMAT_PARIS.format(maintenant);
}
