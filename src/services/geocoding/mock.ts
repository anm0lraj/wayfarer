import { haversineKm } from '@/lib/geo'
import type { GeoPoint } from '@/types'
import type { CityResult, GeocodeResult, GeocodingService } from './types'

/** A small fixed catalogue so the picker works in the demo and in tests. `area` holds extra words people may type. */
const PLACES: Array<GeocodeResult & { area: string }> = [
  { id: 'mock:fishermans-wharf', name: 'Fisherman’s Wharf', address: 'Candolim, Goa, India', area: 'goa candolim', point: { lat: 15.5189, lng: 73.7623 } },
  { id: 'mock:chapora-fort', name: 'Chapora Fort', address: 'Chapora, Goa, India', area: 'goa chapora', point: { lat: 15.6054, lng: 73.7364 } },
  { id: 'mock:fontainhas', name: 'Fontainhas Latin Quarter', address: 'Panaji, Goa, India', area: 'goa panaji', point: { lat: 15.4966, lng: 73.8312 } },
  { id: 'mock:anjuna-flea', name: 'Anjuna Flea Market', address: 'Anjuna, Goa, India', area: 'goa anjuna', point: { lat: 15.5733, lng: 73.7405 } },
  { id: 'mock:calangute', name: 'Calangute Beach', address: 'Calangute, Goa, India', area: 'goa calangute', point: { lat: 15.5439, lng: 73.7553 } },
  { id: 'mock:gateway', name: 'Gateway of India', address: 'Apollo Bandar, Colaba, Mumbai, India', area: 'mumbai colaba', point: { lat: 18.922, lng: 72.8347 } },
  { id: 'mock:cafe-mondegar', name: 'Café Mondegar', address: 'Colaba Causeway, Mumbai, India', area: 'mumbai colaba cafe', point: { lat: 18.9229, lng: 72.8318 } },
  { id: 'mock:marine-drive', name: 'Marine Drive', address: 'Netaji Subhash Chandra Bose Road, Mumbai, India', area: 'mumbai churchgate', point: { lat: 18.944, lng: 72.823 } },
  { id: 'mock:fort-kochi', name: 'Fort Kochi Beach', address: 'Fort Kochi, Kochi, Kerala, India', area: 'kochi kerala', point: { lat: 9.964, lng: 76.237 } },
  { id: 'mock:mysore-palace', name: 'Mysore Palace', address: 'Sayyaji Rao Road, Mysuru, Karnataka, India', area: 'mysore mysuru karnataka', point: { lat: 12.3052, lng: 76.6552 } },
  { id: 'mock:charminar', name: 'Charminar', address: 'Charminar, Hyderabad, Telangana, India', area: 'hyderabad old city', point: { lat: 17.3616, lng: 78.4747 } },
  { id: 'mock:victoria-memorial', name: 'Victoria Memorial', address: 'Queens Way, Kolkata, West Bengal, India', area: 'kolkata maidan', point: { lat: 22.5448, lng: 88.3426 } },
  { id: 'mock:marina-beach', name: 'Marina Beach', address: 'Kamarajar Salai, Chennai, Tamil Nadu, India', area: 'chennai mylapore', point: { lat: 13.05, lng: 80.2824 } },
  { id: 'mock:hawa-mahal', name: 'Hawa Mahal', address: 'Badi Choupad, Jaipur, Rajasthan, India', area: 'jaipur rajasthan', point: { lat: 26.9239, lng: 75.8267 } },
  { id: 'mock:amer-fort', name: 'Amer Fort', address: 'Amer, Jaipur, Rajasthan, India', area: 'jaipur amber amer rajasthan', point: { lat: 26.9855, lng: 75.8513 } },
  { id: 'mock:india-gate', name: 'India Gate', address: 'Rajpath, New Delhi, India', area: 'delhi new delhi', point: { lat: 28.6129, lng: 77.2295 } },
  { id: 'mock:humayun', name: 'Humayun’s Tomb', address: 'Nizamuddin, New Delhi, India', area: 'delhi new delhi nizamuddin', point: { lat: 28.5933, lng: 77.2507 } },
  { id: 'mock:city-palace-udaipur', name: 'City Palace Udaipur', address: 'Lake Pichola, Udaipur, Rajasthan, India', area: 'udaipur rajasthan', point: { lat: 24.5764, lng: 73.6835 } },
]

/** Towns outside the built-in guide, so choosing "any city" works in the demo and in tests. */
const CITIES: Array<CityResult & { timezone: string }> = [
  { id: 'mock-city:hampi', name: 'Hampi', region: 'Karnataka', country: 'India', point: { lat: 15.335, lng: 76.46 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:gangtok', name: 'Gangtok', region: 'Sikkim', country: 'India', point: { lat: 27.3389, lng: 88.6065 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:shillong', name: 'Shillong', region: 'Meghalaya', country: 'India', point: { lat: 25.5788, lng: 91.8933 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:leh', name: 'Leh', region: 'Ladakh', country: 'India', point: { lat: 34.1526, lng: 77.5771 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:rishikesh', name: 'Rishikesh', region: 'Uttarakhand', country: 'India', point: { lat: 30.0869, lng: 78.2676 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:darjeeling', name: 'Darjeeling', region: 'West Bengal', country: 'India', point: { lat: 27.041, lng: 88.2663 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:amritsar', name: 'Amritsar', region: 'Punjab', country: 'India', point: { lat: 31.634, lng: 74.8723 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:madikeri', name: 'Madikeri (Coorg)', region: 'Karnataka', country: 'India', point: { lat: 12.4244, lng: 75.7382 }, timezone: 'Asia/Kolkata' },
  { id: 'mock-city:kathmandu', name: 'Kathmandu', region: 'Bagmati', country: 'Nepal', point: { lat: 27.7172, lng: 85.324 }, timezone: 'Asia/Kathmandu' },
]

/** Accents don't get in the way of typing ("cafe" finds "Café"). */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
}

const result = (p: (typeof PLACES)[number]): GeocodeResult => ({ id: p.id, name: p.name, address: p.address, point: p.point })

/** Mock geocoder: substring match over a fixed catalogue, nearest to `near` first. Deterministic. */
export const mockGeocoding: GeocodingService = {
  attribution: 'Demo places — nothing is sent anywhere',

  async search(query, near, signal) {
    throwIfAborted(signal)
    const q = fold(query.trim())
    if (!q) return []
    const distance = (p: GeoPoint) => (near ? haversineKm(near, p) : 0)
    return PLACES.filter((p) => fold(`${p.name} ${p.address} ${p.area}`).includes(q))
      .sort((a, b) => distance(a.point) - distance(b.point) || a.name.localeCompare(b.name))
      .slice(0, 5)
      .map(result)
  },

  async searchCities(query, signal) {
    throwIfAborted(signal)
    const q = fold(query.trim())
    if (q.length < 2) return []
    return CITIES.filter((c) => fold(`${c.name} ${c.region ?? ''} ${c.country}`).includes(q)).slice(0, 6).map(({ timezone: _t, ...c }) => c)
  },

  async timezoneAt(point, signal) {
    throwIfAborted(signal)
    return CITIES.find((c) => haversineKm(c.point, point) < 30)?.timezone
  },

  async reverse(point, signal) {
    throwIfAborted(signal)
    const nearest = [...PLACES].sort((a, b) => haversineKm(point, a.point) - haversineKm(point, b.point))[0]
    return nearest && haversineKm(point, nearest.point) <= 1 ? { ...result(nearest), point } : undefined
  },
}
