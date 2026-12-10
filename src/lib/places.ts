/** "Goa, India", but just "India" when the place is the country (never "India, India"). */
export function placeName(d: { name: string; country?: string }): string {
  return d.country && d.country !== d.name ? `${d.name}, ${d.country}` : d.name
}
