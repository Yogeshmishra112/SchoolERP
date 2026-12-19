/** Today in the school's time zone (India), as YYYY-MM-DD; matches the API's own "today". */
export function localToday(timeZone = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
