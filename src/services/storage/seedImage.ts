/**
 * The picture for a seeded memory's key, `seed:<id>:<caption>`: the id's stock photo, else the generated illustration
 * (whose scene the caption steers: "Fish thali" draws food, "Painted houses" a town). Both modules load lazily, since
 * only the demo's seeded memories need them.
 */
export async function seedImage(key: string): Promise<string> {
  const rest = key.slice('seed:'.length)
  const id = rest.split(':')[0] ?? rest
  const { PHOTOS, photoSrc } = await import('@/lib/photos')
  const photo = PHOTOS[id]
  if (photo) return photoSrc(id, photo)
  return (await import('@/lib/placeholder')).placeholderImage(rest)
}
