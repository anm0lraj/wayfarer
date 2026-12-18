import { haversineKm } from '@/lib/geo'
import type { GeoPoint } from '@/types'

/**
 * Airports offered in the flight search, with their position so a trip gets the one nearest its first stop as a default.
 * Static demo data like the timetable: only Mumbai ⇄ Goa has demo flights; every other pair finds none, honestly.
 */
export interface Airport {
  code: string
  city: string
  point: GeoPoint
}

export const AIRPORTS: Airport[] = [
  { code: 'AMD', city: 'Ahmedabad', point: { lat: 23.0772, lng: 72.6347 } },
  { code: 'ATQ', city: 'Amritsar', point: { lat: 31.7096, lng: 74.7973 } },
  { code: 'IXB', city: 'Bagdogra (Darjeeling, Sikkim)', point: { lat: 26.6812, lng: 88.3286 } },
  { code: 'BLR', city: 'Bengaluru', point: { lat: 13.1986, lng: 77.7066 } },
  { code: 'IXC', city: 'Chandigarh', point: { lat: 30.6735, lng: 76.7885 } },
  { code: 'MAA', city: 'Chennai', point: { lat: 12.9941, lng: 80.1709 } },
  { code: 'CJB', city: 'Coimbatore', point: { lat: 11.03, lng: 77.0434 } },
  { code: 'DED', city: 'Dehradun', point: { lat: 30.1897, lng: 78.1803 } },
  { code: 'DEL', city: 'Delhi', point: { lat: 28.5562, lng: 77.1 } },
  { code: 'DHM', city: 'Dharamshala (Kangra)', point: { lat: 32.1651, lng: 76.2634 } },
  { code: 'GOI', city: 'Goa', point: { lat: 15.3808, lng: 73.8314 } },
  { code: 'GAU', city: 'Guwahati', point: { lat: 26.1061, lng: 91.5859 } },
  { code: 'HYD', city: 'Hyderabad', point: { lat: 17.2403, lng: 78.4294 } },
  { code: 'JAI', city: 'Jaipur', point: { lat: 26.8242, lng: 75.8122 } },
  { code: 'JSA', city: 'Jaisalmer', point: { lat: 26.8887, lng: 70.865 } },
  { code: 'JDH', city: 'Jodhpur', point: { lat: 26.2511, lng: 73.0489 } },
  { code: 'COK', city: 'Kochi', point: { lat: 10.152, lng: 76.4019 } },
  { code: 'CCU', city: 'Kolkata', point: { lat: 22.6547, lng: 88.4467 } },
  { code: 'KUU', city: 'Kullu–Manali (Bhuntar)', point: { lat: 31.8767, lng: 77.1544 } },
  { code: 'IXL', city: 'Leh', point: { lat: 34.1359, lng: 77.5465 } },
  { code: 'LKO', city: 'Lucknow', point: { lat: 26.7606, lng: 80.8893 } },
  { code: 'IXM', city: 'Madurai', point: { lat: 9.8345, lng: 78.0934 } },
  { code: 'IXE', city: 'Mangaluru', point: { lat: 12.9613, lng: 74.8901 } },
  { code: 'BOM', city: 'Mumbai', point: { lat: 19.0896, lng: 72.8656 } },
  { code: 'MYQ', city: 'Mysuru', point: { lat: 12.23, lng: 76.6558 } },
  { code: 'PAT', city: 'Patna', point: { lat: 25.5913, lng: 85.088 } },
  { code: 'PNQ', city: 'Pune', point: { lat: 18.5821, lng: 73.9197 } },
  { code: 'IXR', city: 'Ranchi', point: { lat: 23.3143, lng: 85.3217 } },
  { code: 'SHL', city: 'Shillong', point: { lat: 25.7036, lng: 91.9787 } },
  { code: 'STV', city: 'Surat', point: { lat: 21.1141, lng: 72.7418 } },
  { code: 'TRV', city: 'Thiruvananthapuram', point: { lat: 8.4821, lng: 76.92 } },
  { code: 'TRZ', city: 'Tiruchirappalli', point: { lat: 10.7654, lng: 78.7097 } },
  { code: 'UDR', city: 'Udaipur', point: { lat: 24.6177, lng: 73.8961 } },
  { code: 'VNS', city: 'Varanasi', point: { lat: 25.4524, lng: 82.8593 } },
]

export const nearestAirport = (p: GeoPoint): Airport =>
  AIRPORTS.reduce((best, a) => (haversineKm(p, a.point) < haversineKm(p, best.point) ? a : best))

export const airportLabel = (a: Airport) => `${a.city} (${a.code})`
