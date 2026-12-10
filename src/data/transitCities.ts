import type { GeoPoint } from '@/types'

/**
 * Cities the demo timetable and the local-transport estimates know about. Static and bundled — not seeded into
 * IndexedDB. Ids match destination ids, so a trip's first destination finds its city directly.
 */
export interface TransitCity {
  id: string
  name: string
  /** ISO country code: picks the fare table when a city has none of its own. */
  country: 'IN'
  centre: GeoPoint
  /** Minutes east of UTC. The timetable stamps each stop's own offset on its times, like flights. */
  utcOffsetMin: number
  /** The city a trip to this one usually starts from; the search's default "From". */
  startsFrom: string
}

export const TRANSIT_CITIES: TransitCity[] = [
  { id: 'delhi', name: 'Delhi', country: 'IN', centre: { lat: 28.6139, lng: 77.209 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'mumbai', name: 'Mumbai', country: 'IN', centre: { lat: 19.076, lng: 72.8777 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'navi-mumbai', name: 'Navi Mumbai', country: 'IN', centre: { lat: 19.033, lng: 73.0297 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'pune', name: 'Pune', country: 'IN', centre: { lat: 18.5204, lng: 73.8567 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'lonavala', name: 'Lonavala', country: 'IN', centre: { lat: 18.7546, lng: 73.4062 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'alibaug', name: 'Alibaug', country: 'IN', centre: { lat: 18.6414, lng: 72.8722 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'goa', name: 'Goa', country: 'IN', centre: { lat: 15.2993, lng: 74.124 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'gokarna', name: 'Gokarna', country: 'IN', centre: { lat: 14.5479, lng: 74.3188 }, utcOffsetMin: 330, startsFrom: 'goa' },
  { id: 'bengaluru', name: 'Bengaluru', country: 'IN', centre: { lat: 12.9716, lng: 77.5946 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'mysore', name: 'Mysuru', country: 'IN', centre: { lat: 12.2958, lng: 76.6394 }, utcOffsetMin: 330, startsFrom: 'bengaluru' },
  { id: 'kolkata', name: 'Kolkata', country: 'IN', centre: { lat: 22.5726, lng: 88.3639 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'chennai', name: 'Chennai', country: 'IN', centre: { lat: 13.0827, lng: 80.2707 }, utcOffsetMin: 330, startsFrom: 'bengaluru' },
  { id: 'mahabalipuram', name: 'Mahabalipuram', country: 'IN', centre: { lat: 12.6208, lng: 80.1945 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'pondicherry', name: 'Puducherry', country: 'IN', centre: { lat: 11.9416, lng: 79.8083 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'thanjavur', name: 'Thanjavur', country: 'IN', centre: { lat: 10.787, lng: 79.1378 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'trichy', name: 'Tiruchirappalli', country: 'IN', centre: { lat: 10.7905, lng: 78.7047 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'rameswaram', name: 'Rameswaram', country: 'IN', centre: { lat: 9.2876, lng: 79.3129 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'coimbatore', name: 'Coimbatore', country: 'IN', centre: { lat: 11.0168, lng: 76.9558 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'ooty', name: 'Ooty', country: 'IN', centre: { lat: 11.4102, lng: 76.695 }, utcOffsetMin: 330, startsFrom: 'coimbatore' },
  { id: 'kodaikanal', name: 'Kodaikanal', country: 'IN', centre: { lat: 10.2381, lng: 77.4892 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'yercaud', name: 'Yercaud', country: 'IN', centre: { lat: 11.7753, lng: 78.2093 }, utcOffsetMin: 330, startsFrom: 'chennai' },
  { id: 'kochi', name: 'Kochi', country: 'IN', centre: { lat: 9.9312, lng: 76.2673 }, utcOffsetMin: 330, startsFrom: 'bengaluru' },
  { id: 'munnar', name: 'Munnar', country: 'IN', centre: { lat: 10.0889, lng: 77.0595 }, utcOffsetMin: 330, startsFrom: 'kochi' },
  { id: 'thekkady', name: 'Thekkady', country: 'IN', centre: { lat: 9.6031, lng: 77.1615 }, utcOffsetMin: 330, startsFrom: 'kochi' },
  { id: 'varkala', name: 'Varkala', country: 'IN', centre: { lat: 8.7379, lng: 76.7163 }, utcOffsetMin: 330, startsFrom: 'kochi' },
  { id: 'hyderabad', name: 'Hyderabad', country: 'IN', centre: { lat: 17.385, lng: 78.4867 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'guwahati', name: 'Guwahati', country: 'IN', centre: { lat: 26.1445, lng: 91.7362 }, utcOffsetMin: 330, startsFrom: 'kolkata' },
  { id: 'varanasi', name: 'Varanasi', country: 'IN', centre: { lat: 25.3176, lng: 82.9739 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'prayagraj', name: 'Prayagraj', country: 'IN', centre: { lat: 25.4358, lng: 81.8463 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'lucknow', name: 'Lucknow', country: 'IN', centre: { lat: 26.8467, lng: 80.9462 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'noida', name: 'Noida', country: 'IN', centre: { lat: 28.5355, lng: 77.391 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'gurugram', name: 'Gurugram', country: 'IN', centre: { lat: 28.4595, lng: 77.0266 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'chandigarh', name: 'Chandigarh', country: 'IN', centre: { lat: 30.7333, lng: 76.7794 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'shimla', name: 'Shimla', country: 'IN', centre: { lat: 31.1048, lng: 77.1734 }, utcOffsetMin: 330, startsFrom: 'chandigarh' },
  { id: 'kullu', name: 'Kullu', country: 'IN', centre: { lat: 31.9579, lng: 77.1095 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'manali', name: 'Manali', country: 'IN', centre: { lat: 32.2396, lng: 77.1887 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'kasol', name: 'Kasol', country: 'IN', centre: { lat: 32.01, lng: 77.3148 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'dharamshala', name: 'Dharamshala', country: 'IN', centre: { lat: 32.219, lng: 76.3234 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'mcleodganj', name: 'McLeod Ganj', country: 'IN', centre: { lat: 32.2426, lng: 76.3213 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'jaipur', name: 'Jaipur', country: 'IN', centre: { lat: 26.9124, lng: 75.7873 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'udaipur', name: 'Udaipur', country: 'IN', centre: { lat: 24.5854, lng: 73.7125 }, utcOffsetMin: 330, startsFrom: 'jaipur' },
  { id: 'jodhpur', name: 'Jodhpur', country: 'IN', centre: { lat: 26.2389, lng: 73.0243 }, utcOffsetMin: 330, startsFrom: 'jaipur' },
  { id: 'jaisalmer', name: 'Jaisalmer', country: 'IN', centre: { lat: 26.9157, lng: 70.9083 }, utcOffsetMin: 330, startsFrom: 'jodhpur' },
  { id: 'bikaner', name: 'Bikaner', country: 'IN', centre: { lat: 28.0229, lng: 73.3119 }, utcOffsetMin: 330, startsFrom: 'jaipur' },
  { id: 'ahmedabad', name: 'Ahmedabad', country: 'IN', centre: { lat: 23.0225, lng: 72.5714 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'surat', name: 'Surat', country: 'IN', centre: { lat: 21.1702, lng: 72.8311 }, utcOffsetMin: 330, startsFrom: 'mumbai' },
  { id: 'kutch', name: 'Bhuj (Kutch)', country: 'IN', centre: { lat: 23.242, lng: 69.6669 }, utcOffsetMin: 330, startsFrom: 'ahmedabad' },
  { id: 'patna', name: 'Patna', country: 'IN', centre: { lat: 25.5941, lng: 85.1376 }, utcOffsetMin: 330, startsFrom: 'delhi' },
  { id: 'ranchi', name: 'Ranchi', country: 'IN', centre: { lat: 23.3441, lng: 85.3096 }, utcOffsetMin: 330, startsFrom: 'kolkata' },
]

const BY_ID = new Map(TRANSIT_CITIES.map((c) => [c.id, c]))

export const transitCity = (id: string | undefined): TransitCity | undefined => (id ? BY_ID.get(id) : undefined)
export const cityName = (id: string): string => BY_ID.get(id)?.name ?? id
