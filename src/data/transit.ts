import { transitCity } from './transitCities'
import type { TransitMode, TransitService } from '@/types'

/**
 * Sample timetable for the demo — static, bundled, never seeded into IndexedDB, and loaded lazily by the booking
 * mock. Times and fares are made up to look realistic; none of it is live. Fares are per person, in INR.
 * One row serves both directions: each end lists when the service leaves from there.
 */
type End = [city: string, code: string, stop: string, departs: string]
interface Row {
  mode: TransitMode
  number: string
  operator: string
  name: string
  seatClass: string
  fare: number
  durationMin: number
  a: End
  b: End
  note?: string
}

const IR = 'Indian Railways'
const train = (number: string, operator: string, name: string, seatClass: string, fare: number, durationMin: number, a: End, b: End): Row =>
  ({ mode: 'train', number, operator, name, seatClass, fare, durationMin, a, b })
const bus = (number: string, operator: string, name: string, seatClass: string, fare: number, durationMin: number, a: End, b: End, note?: string): Row =>
  ({ mode: 'bus', number, operator, name, seatClass, fare, durationMin, a, b, note })

const ROWS: Row[] = [
  train('12015', IR, 'Ajmer Shatabdi', 'AC Chair Car', 890, 265, ['delhi', 'NDLS', 'New Delhi', '06:05'], ['jaipur', 'JP', 'Jaipur Jn', '17:50']),
  train('12958', IR, 'Swarna Jayanti Rajdhani', 'AC 3 Tier', 1365, 255, ['delhi', 'NDLS', 'New Delhi', '19:40'], ['jaipur', 'JP', 'Jaipur Jn', '18:45']),
  train('12951', IR, 'Mumbai Rajdhani', 'AC 3 Tier', 3280, 910, ['delhi', 'NDLS', 'New Delhi', '16:55'], ['mumbai', 'MMCT', 'Mumbai Central', '17:00']),
  train('12963', IR, 'Mewar Express', 'AC 3 Tier', 1640, 745, ['delhi', 'NZM', 'Hazrat Nizamuddin', '19:00'], ['udaipur', 'UDZ', 'Udaipur City', '18:30']),
  train('12461', IR, 'Mandore Express', 'AC 3 Tier', 1320, 690, ['delhi', 'NDLS', 'New Delhi', '19:10'], ['jodhpur', 'JU', 'Jodhpur Jn', '19:25']),
  train('12780', IR, 'Goa Express', 'AC 3 Tier', 2520, 1650, ['delhi', 'NZM', 'Hazrat Nizamuddin', '15:00'], ['goa', 'MAO', 'Madgaon Jn', '08:50']),
  train('12465', IR, 'Jaipur–Jodhpur Intercity', 'AC Chair Car', 495, 330, ['jaipur', 'JP', 'Jaipur Jn', '05:50'], ['jodhpur', 'JU', 'Jodhpur Jn', '17:30']),
  train('12991', IR, 'Udaipur City Express', 'AC Chair Car', 745, 540, ['jaipur', 'JP', 'Jaipur Jn', '06:15'], ['udaipur', 'UDZ', 'Udaipur City', '17:20']),
  train('12956', IR, 'Jaipur SF Express', 'AC 3 Tier', 2140, 1100, ['mumbai', 'BDTS', 'Bandra Terminus', '18:50'], ['jaipur', 'JP', 'Jaipur Jn', '17:45']),
  train('10103', IR, 'Mandovi Express', 'AC Chair Car', 1180, 720, ['mumbai', 'CSMT', 'Mumbai CSMT', '07:10'], ['goa', 'MAO', 'Madgaon Jn', '09:30']),
  train('12051', IR, 'Jan Shatabdi', 'Chair Car', 640, 490, ['mumbai', 'CSMT', 'Mumbai CSMT', '05:25'], ['goa', 'MAO', 'Madgaon Jn', '14:05']),
  // Maharashtra and Gujarat
  train('12123', IR, 'Deccan Queen', 'AC Chair Car', 480, 195, ['mumbai', 'CSMT', 'Mumbai CSMT', '17:10'], ['pune', 'PUNE', 'Pune Jn', '07:15']),
  train('12127', IR, 'Mumbai–Pune Intercity', 'AC Chair Car', 455, 190, ['mumbai', 'CSMT', 'Mumbai CSMT', '06:40'], ['pune', 'PUNE', 'Pune Jn', '18:00']),
  train('11007', IR, 'Deccan Express', 'Second Seating', 110, 150, ['mumbai', 'CSMT', 'Mumbai CSMT', '07:00'], ['lonavala', 'LNL', 'Lonavala', '15:40']),
  train('12009', IR, 'Ahmedabad Shatabdi', 'AC Chair Car', 1215, 385, ['mumbai', 'MMCT', 'Mumbai Central', '06:20'], ['ahmedabad', 'ADI', 'Ahmedabad Jn', '14:40']),
  train('12921', IR, 'Flying Ranee', 'AC Chair Car', 520, 255, ['mumbai', 'MMCT', 'Mumbai Central', '17:55'], ['surat', 'ST', 'Surat', '05:10']),
  train('22955', IR, 'Kutch Express', 'AC 3 Tier', 1650, 900, ['mumbai', 'BDTS', 'Bandra Terminus', '17:40'], ['kutch', 'BHUJ', 'Bhuj', '19:25']),
  train('12701', IR, 'Hussainsagar Express', 'AC 3 Tier', 1290, 870, ['mumbai', 'CSMT', 'Mumbai CSMT', '21:50'], ['hyderabad', 'HYB', 'Hyderabad Deccan', '14:45']),
  // North and East
  train('12011', IR, 'Kalka Shatabdi', 'AC Chair Car', 910, 205, ['delhi', 'NDLS', 'New Delhi', '07:40'], ['chandigarh', 'CDG', 'Chandigarh', '18:20']),
  train('22436', IR, 'Vande Bharat Express', 'AC Chair Car', 1780, 480, ['delhi', 'NDLS', 'New Delhi', '06:00'], ['varanasi', 'BSB', 'Varanasi Jn', '15:00']),
  train('12004', IR, 'Lucknow Shatabdi', 'AC Chair Car', 1255, 390, ['delhi', 'NDLS', 'New Delhi', '06:10'], ['lucknow', 'LKO', 'Lucknow Charbagh', '15:35']),
  train('12418', IR, 'Prayagraj Express', 'AC 3 Tier', 1150, 530, ['delhi', 'NDLS', 'New Delhi', '22:10'], ['prayagraj', 'PRYJ', 'Prayagraj Jn', '21:30']),
  train('12394', IR, 'Sampoorna Kranti Express', 'AC 3 Tier', 1720, 720, ['delhi', 'NDLS', 'New Delhi', '17:15'], ['patna', 'RJPB', 'Rajendra Nagar Patna', '18:15']),
  train('12302', IR, 'Howrah Rajdhani', 'AC 3 Tier', 3150, 1025, ['delhi', 'NDLS', 'New Delhi', '16:50'], ['kolkata', 'HWH', 'Howrah Jn', '16:50']),
  train('12345', IR, 'Saraighat Express', 'AC 3 Tier', 1890, 1060, ['kolkata', 'HWH', 'Howrah Jn', '15:50'], ['guwahati', 'GHY', 'Guwahati', '12:30']),
  train('12019', IR, 'Ranchi Shatabdi', 'AC Chair Car', 1050, 430, ['kolkata', 'HWH', 'Howrah Jn', '06:05'], ['ranchi', 'RNC', 'Ranchi', '13:55']),
  train('12468', IR, 'Bikaner Intercity', 'AC Chair Car', 520, 395, ['jaipur', 'JP', 'Jaipur Jn', '15:30'], ['bikaner', 'BKN', 'Bikaner Jn', '05:30']),
  train('14810', IR, 'Jodhpur–Jaisalmer Express', 'Sleeper', 260, 330, ['jodhpur', 'JU', 'Jodhpur Jn', '05:45'], ['jaisalmer', 'JSM', 'Jaisalmer', '17:15']),
  // South
  train('12007', IR, 'Mysuru Shatabdi', 'AC Chair Car', 1100, 300, ['chennai', 'MAS', 'Chennai Central', '06:00'], ['bengaluru', 'SBC', 'KSR Bengaluru', '16:15']),
  train('12614', IR, 'Tippu Express', 'AC Chair Car', 380, 165, ['bengaluru', 'SBC', 'KSR Bengaluru', '15:00'], ['mysore', 'MYS', 'Mysuru Jn', '11:15']),
  train('20703', IR, 'Vande Bharat Express', 'AC Chair Car', 1600, 495, ['hyderabad', 'KCG', 'Kacheguda', '05:45'], ['bengaluru', 'YPR', 'Yesvantpur', '14:45']),
  train('12677', IR, 'Ernakulam Intercity', 'AC Chair Car', 990, 650, ['bengaluru', 'SBC', 'KSR Bengaluru', '06:10'], ['kochi', 'ERS', 'Ernakulam Jn', '09:10']),
  train('12675', IR, 'Kovai Express', 'AC Chair Car', 1020, 460, ['chennai', 'MAS', 'Chennai Central', '06:10'], ['coimbatore', 'CBE', 'Coimbatore Jn', '15:15']),
  train('12635', IR, 'Vaigai Express', 'AC Chair Car', 720, 310, ['chennai', 'MS', 'Chennai Egmore', '13:40'], ['trichy', 'TPJ', 'Tiruchirappalli Jn', '09:20']),
  train('16865', IR, 'Uzhavan Express', 'AC 3 Tier', 870, 420, ['chennai', 'MS', 'Chennai Egmore', '22:45'], ['thanjavur', 'TJ', 'Thanjavur Jn', '21:40']),
  train('16751', IR, 'Rameswaram Express', 'AC 3 Tier', 1150, 735, ['chennai', 'MS', 'Chennai Egmore', '19:15'], ['rameswaram', 'RMM', 'Rameswaram', '20:30']),
  train('16115', IR, 'Puducherry Express', 'Second Seating', 120, 225, ['chennai', 'MS', 'Chennai Egmore', '18:00'], ['pondicherry', 'PDY', 'Puducherry', '05:35']),
  train('16303', IR, 'Vanchinad Express', 'Chair Car', 230, 165, ['kochi', 'ERS', 'Ernakulam Jn', '06:00'], ['varkala', 'VAK', 'Varkala Sivagiri', '16:50']),

  bus('V101', 'RSRTC', 'Volvo AC day service', 'AC Seater', 720, 330, ['delhi', 'DKG', 'Kashmere Gate ISBT', '06:30'], ['jaipur', 'JSC', 'Sindhi Camp', '15:00']),
  bus('V103', 'RSRTC', 'Volvo AC night sleeper', 'AC Sleeper', 1050, 360, ['delhi', 'DKG', 'Kashmere Gate ISBT', '22:30'], ['jaipur', 'JSC', 'Sindhi Camp', '22:00']),
  bus('V240', 'RSRTC', 'Volvo overnight', 'AC Sleeper', 1150, 480, ['jaipur', 'JSC', 'Sindhi Camp', '21:30'], ['udaipur', 'UBS', 'Udaipur Bus Stand', '20:30']),
  bus('V150', 'RSRTC', 'Volvo day service', 'AC Seater', 520, 345, ['jaipur', 'JSC', 'Sindhi Camp', '07:00'], ['jodhpur', 'JBS', 'Jodhpur Raika Bagh', '14:00']),
  bus('V310', 'RSRTC', 'Volvo day service', 'AC Seater', 480, 345, ['udaipur', 'UBS', 'Udaipur Bus Stand', '07:30'], ['jodhpur', 'JBS', 'Jodhpur Raika Bagh', '08:15']),
  bus('V312', 'RSRTC', 'Express', 'Non-AC Seater', 340, 400, ['udaipur', 'UBS', 'Udaipur Bus Stand', '13:00'], ['jodhpur', 'JBS', 'Jodhpur Raika Bagh', '12:30']),
  bus('R10', 'RSRTC', 'Volvo day service', 'AC Seater', 750, 330, ['jaipur', 'JSC', 'Sindhi Camp', '08:00'], ['bikaner', 'BKB', 'Bikaner Central Bus Stand', '08:30']),
  bus('R20', 'RSRTC', 'Express', 'Non-AC Seater', 380, 330, ['jodhpur', 'JBS', 'Jodhpur Raika Bagh', '14:00'], ['jaisalmer', 'JSB', 'Jaisalmer Bus Stand', '07:00']),
  bus('H55', 'HRTC', 'Volvo AC', 'AC Seater', 1450, 840, ['delhi', 'DKG', 'Kashmere Gate ISBT', '18:00'], ['manali', 'MNB', 'Manali Bus Stand', '17:00']),
  bus('H58', 'Private operator', 'Overnight sleeper', 'AC Sleeper', 1850, 810, ['delhi', 'DKG', 'Kashmere Gate ISBT', '20:00'], ['manali', 'MNB', 'Manali Bus Stand', '19:30']),
  bus('H60', 'HRTC', 'Volvo AC', 'AC Seater', 1050, 540, ['delhi', 'DKG', 'Kashmere Gate ISBT', '21:30'], ['shimla', 'SML', 'Shimla ISBT', '21:00']),
  bus('H62', 'HRTC', 'Volvo AC', 'AC Seater', 520, 240, ['chandigarh', 'C43', 'ISBT Sector 43', '08:00'], ['shimla', 'SML', 'Shimla ISBT', '14:30']),
  bus('H70', 'HRTC', 'Volvo AC', 'AC Seater', 1300, 720, ['delhi', 'DKG', 'Kashmere Gate ISBT', '19:30'], ['kullu', 'KLU', 'Kullu Bus Stand', '18:30']),
  bus('H72', 'Private operator', 'Overnight sleeper', 'AC Sleeper', 1500, 780, ['delhi', 'MJK', 'Majnu ka Tilla', '18:30'], ['kasol', 'BHT', 'Bhuntar', '17:00'], 'Ends at Bhuntar; a local bus or cab covers the last 30 km to Kasol'),
  bus('H80', 'HRTC', 'Volvo AC', 'AC Seater', 1150, 600, ['delhi', 'DKG', 'Kashmere Gate ISBT', '20:00'], ['dharamshala', 'DHM', 'Dharamshala ISBT', '20:30']),
  bus('H82', 'Private operator', 'Overnight sleeper', 'AC Sleeper', 1400, 660, ['delhi', 'MJK', 'Majnu ka Tilla', '19:00'], ['mcleodganj', 'MLG', 'McLeod Ganj Bus Stand', '19:30']),
  bus('G22', 'Private operator', 'Overnight sleeper', 'AC Sleeper', 1350, 840, ['mumbai', 'MBB', 'Borivali', '18:00'], ['goa', 'PNJ', 'Panaji Bus Stand', '17:00']),
  bus('G30', 'KTC', 'Express', 'Non-AC Seater', 200, 240, ['goa', 'MGB', 'Margao Kadamba', '09:00'], ['gokarna', 'GOK', 'Gokarna Bus Stand', '14:00']),
  bus('A12', 'MSRTC', 'Shivneri AC', 'AC Seater', 550, 210, ['mumbai', 'DDR', 'Dadar', '06:30'], ['pune', 'SWG', 'Swargate', '14:00']),
  bus('A20', 'MSRTC', 'Shivshahi AC', 'AC Seater', 300, 210, ['mumbai', 'MCT', 'Mumbai Central', '07:00'], ['alibaug', 'ABG', 'Alibaug Bus Stand', '15:30'], 'The Gateway of India–Mandwa ferry is often faster'),
  bus('Y10', 'GSRTC', 'Volvo AC', 'AC Seater', 600, 390, ['ahmedabad', 'GTB', 'Geeta Mandir', '07:00'], ['kutch', 'BHB', 'Bhuj Bus Station', '14:30']),
  bus('Y12', 'GSRTC', 'Volvo AC', 'AC Seater', 350, 240, ['ahmedabad', 'GTB', 'Geeta Mandir', '09:00'], ['surat', 'SBS', 'Surat Central Bus Station', '15:00']),
  bus('U10', 'UPSRTC', 'Janrath AC', 'AC Seater', 420, 210, ['lucknow', 'ALB', 'Alambagh', '07:00'], ['prayagraj', 'CVL', 'Civil Lines Bus Stand', '14:00']),
  bus('U12', 'UPSRTC', 'Volvo AC', 'AC Seater', 520, 210, ['prayagraj', 'CVL', 'Civil Lines Bus Stand', '08:00'], ['varanasi', 'CNT', 'Varanasi Cantt Bus Stand', '15:30']),
  bus('B10', 'BSRTC', 'AC overnight', 'AC Seater', 650, 420, ['patna', 'BBS', 'Bairiya Bus Stand', '21:00'], ['ranchi', 'RBS', 'Khadgarha Bus Stand', '21:30']),
  bus('K10', 'KSRTC (Karnataka)', 'Airavat Club Class', 'AC Seater', 450, 210, ['bengaluru', 'SBS', 'Satellite Bus Stand', '07:00'], ['mysore', 'MYB', 'Mysuru Bus Stand', '16:00']),
  bus('K22', 'KSRTC (Karnataka)', 'Airavat sleeper', 'AC Sleeper', 1100, 480, ['bengaluru', 'KBS', 'Kempegowda Bus Station', '22:00'], ['ooty', 'OTY', 'Ooty Bus Stand', '21:00']),
  bus('K30', 'KSRTC (Karnataka)', 'Sleeper', 'AC Sleeper', 1050, 600, ['bengaluru', 'KBS', 'Kempegowda Bus Station', '21:30'], ['gokarna', 'GOK', 'Gokarna Bus Stand', '20:00']),
  bus('T12', 'TNSTC', 'ECR AC', 'AC Seater', 220, 210, ['chennai', 'KMB', 'Kilambakkam', '07:30'], ['pondicherry', 'PBS', 'Puducherry Bus Stand', '15:00']),
  bus('T14', 'MTC', 'Route 588', 'Non-AC Seater', 60, 90, ['chennai', 'TNG', 'T. Nagar', '08:00'], ['mahabalipuram', 'MBP', 'Mamallapuram Bus Stand', '16:30']),
  bus('T30', 'TNSTC', 'Ghat service', 'Non-AC Seater', 90, 210, ['coimbatore', 'GDB', 'Gandhipuram', '06:30'], ['ooty', 'OTY', 'Ooty Bus Stand', '14:00']),
  bus('T40', 'SETC', 'Overnight', 'AC Seater', 650, 510, ['chennai', 'KMB', 'Kilambakkam', '22:00'], ['kodaikanal', 'KOD', 'Kodaikanal Bus Stand', '21:00']),
  bus('T50', 'SETC', 'Ultra Deluxe', 'Non-AC Seater', 420, 420, ['chennai', 'KMB', 'Kilambakkam', '21:30'], ['yercaud', 'YCD', 'Yercaud Bus Stand', '08:00']),
  bus('T55', 'TNSTC', 'Express', 'Non-AC Seater', 70, 75, ['trichy', 'CBS', 'Chathiram Bus Stand', '09:00'], ['thanjavur', 'TJB', 'Thanjavur New Bus Stand', '15:00']),
  bus('L10', 'KSRTC (Kerala)', 'Fast Passenger', 'Non-AC Seater', 180, 270, ['kochi', 'EKM', 'Ernakulam KSRTC', '07:00'], ['munnar', 'MNR', 'Munnar KSRTC', '14:30']),
  bus('L12', 'KSRTC (Kerala)', 'Fast Passenger', 'Non-AC Seater', 210, 300, ['kochi', 'EKM', 'Ernakulam KSRTC', '06:30'], ['thekkady', 'KMY', 'Kumily Bus Stand', '13:00']),
  bus('L14', 'KSRTC (Kerala)', 'Fast Passenger', 'Non-AC Seater', 150, 210, ['munnar', 'MNR', 'Munnar KSRTC', '12:00'], ['thekkady', 'KMY', 'Kumily Bus Stand', '07:30']),
]

const pad = (n: number) => String(n).padStart(2, '0')
const offsetText = (min: number) => `${min < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(min) / 60))}:${pad(Math.abs(min) % 60)}`

/** An ISO time on `date` at a city's wall clock, carrying that city's offset. */
const stamp = (date: string, time: string, offsetMin: number): string => `${date}T${time}:00${offsetText(offsetMin)}`

/** The same instant plus `minutes`, written in another city's wall clock. */
export function shiftStamp(iso: string, minutes: number, offsetMin: number): string {
  const local = new Date(new Date(iso).getTime() + minutes * 60_000 + offsetMin * 60_000)
  return `${local.toISOString().slice(0, 19)}${offsetText(offsetMin)}`
}

const idOf = (mode: TransitMode, number: string, from: string, to: string, date: string) => `${mode === 'train' ? 'tr' : 'bs'}-${number}-${from}-${to}-${date}`

function service(row: Row, forward: boolean, date: string): TransitService {
  const [from, to] = forward ? [row.a, row.b] : [row.b, row.a]
  const fromOffset = transitCity(from[0])?.utcOffsetMin ?? 0
  const toOffset = transitCity(to[0])?.utcOffsetMin ?? 0
  const departAt = stamp(date, from[3], fromOffset)
  return {
    id: idOf(row.mode, row.number, from[1], to[1], date), mode: row.mode, operator: row.operator, number: row.number, name: row.name,
    from: { code: from[1], city: from[0], name: from[2] }, to: { code: to[1], city: to[0], name: to[2] },
    departAt, arriveAt: shiftStamp(departAt, row.durationMin, toOffset), durationMin: row.durationMin,
    seatClass: row.seatClass, price: { amount: row.fare, currency: 'INR' }, ...(row.note ? { note: row.note } : {}),
  }
}

/** Direct services between two cities (either direction) on a date, earliest departure first. */
export function searchTransit(mode: TransitMode, from: string, to: string, date: string): TransitService[] {
  const out: TransitService[] = []
  for (const row of ROWS) {
    if (row.mode !== mode) continue
    if (row.a[0] === from && row.b[0] === to) out.push(service(row, true, date))
    else if (row.b[0] === from && row.a[0] === to) out.push(service(row, false, date))
  }
  return out.sort((x, y) => x.departAt.slice(11, 16).localeCompare(y.departAt.slice(11, 16)))
}

export const TIMETABLE_ROWS: readonly Row[] = ROWS
