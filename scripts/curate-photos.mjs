// One-off curation of the card photos: for every seeded image id (destinations, places, restaurants, hotels, trip and
// public-trip covers, seeded memories) pick a freely licensed photo on Wikimedia Commons, self-host it as WebP at two
// widths in public/photos and record the credit in src/lib/photos/photos.json (shown on /credits).
//
//   node scripts/curate-photos.mjs                       pick and encode every id that has no photo yet (resumable)
//   node scripts/curate-photos.mjs --only a,b            redo these ids (e.g. after changing PINNED or a query)
//   node scripts/curate-photos.mjs --candidates a,b --out x.html [--per 8]   contact sheet of search candidates, to choose pins
//   node scripts/curate-photos.mjs --sheet x.html        contact sheet of the chosen photos, to review them
//   node scripts/curate-photos.mjs --reencode            re-encode the chosen photos from the cached downloads (no network)
//
// Node 18–22 fetch ignores HTTPS_PROXY; behind a proxy run with NODE_USE_ENV_PROXY=1 (Node 22.21+).
// Encoding uses Playwright's Chromium (canvas → WebP); set PW_EXECUTABLE to a Chromium binary if Playwright's own
// download is missing. Commons answers 429 without a descriptive User-Agent and rate-limits bursts, so requests are
// about a second apart and back off. Search ranking is not to be trusted blindly: review the sheet, then pin files.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'public/photos')
const JSON_PATH = join(ROOT, 'src/lib/photos/photos.json')
const CACHE = join(ROOT, '.cache/curate-photos') // downloaded thumbnails and API answers (not committed)
const API = 'https://commons.wikimedia.org/w/api.php'
// No email or personal data here: a descriptive agent is all Commons asks for.
const UA = 'WayfarerPhotoCurator/1.0 (open-source travel app demo; one-off curation script)'
const WIDTHS = [640, 1280]
// WebP quality per width: the large file carries most of the bytes, and at 1280 px a little less detail doesn't show.
const QUALITY = { 640: 0.5, 1280: Number(process.env.WEBP_QUALITY) || 0.36 }

/** id → Commons search. Hotels are fictional: generic, unbranded resort/villa/room photos from the region only. */
const QUERIES = {
  // Catalogue is India-only. Destinations get a landmark, food stops the dish they're known for, sights "name + city".
  // Hotels are fictional: generic, unbranded Goa/India scenes (1 = outside, 2 = room, 3 = pool).
  goa: 'Colva beach',
  jaipur: 'Hawa Mahal Jaipur',
  delhi: 'Humayun Tomb Delhi',
  udaipur: 'Udaipur Lake Pichola City Palace',
  jodhpur: 'Mehrangarh Fort Jodhpur',
  manali: 'Manali Himachal',
  'goa-cover': 'Agonda beach',
  'pub-goa': 'Anjuna beach Goa',
  'pub-goa-food': 'Goan fish curry',
  'g-baga': 'Baga beach Goa',
  'g-fort-aguada': 'Fort Aguada Goa',
  'g-fontainhas': 'Fontainhas Panaji',
  'g-palolem': 'Palolem beach',
  'g-shack': 'beach shack Goa',
  mumbai: 'Gateway of India Mumbai',
  'navi-mumbai': 'Navi Mumbai skyline',
  pune: 'Pune skyline',
  lonavala: 'Lonavala',
  alibaug: 'Alibag beach',
  bengaluru: 'Vidhana Soudha Bengaluru',
  mysore: 'Mysore Palace',
  gokarna: 'Om beach Gokarna',
  kolkata: 'Howrah Bridge Kolkata',
  chennai: 'Chennai lighthouse Marina',
  mahabalipuram: 'Shore Temple Mahabalipuram',
  pondicherry: 'Pondicherry rock beach',
  thanjavur: 'Brihadeeswarar Temple Thanjavur',
  trichy: 'Rockfort Tiruchirappalli',
  rameswaram: 'Pamban bridge Rameswaram',
  coimbatore: 'Coimbatore Western Ghats',
  ooty: 'Ooty tea gardens Nilgiris',
  kodaikanal: 'Kodaikanal lake',
  yercaud: 'Yercaud hills',
  kochi: 'Chinese fishing nets Kochi',
  munnar: 'Munnar tea plantation',
  thekkady: 'Periyar lake Thekkady',
  varkala: 'Varkala cliff beach',
  hyderabad: 'Charminar Hyderabad',
  guwahati: 'Brahmaputra river Guwahati',
  varanasi: 'Varanasi ghats Ganges',
  prayagraj: 'Triveni Sangam Prayagraj',
  lucknow: 'Bara Imambara Lucknow',
  noida: 'Noida city',
  gurugram: 'Gurugram',
  chandigarh: 'Rock Garden Chandigarh',
  shimla: 'Shimla Mall Road Christ Church',
  kullu: 'Kullu valley Beas river',
  kasol: 'Parvati valley Kasol',
  dharamshala: 'HPCA Stadium Dharamshala',
  mcleodganj: 'McLeod Ganj Tsuglagkhang',
  jaisalmer: 'Jaisalmer Fort',
  bikaner: 'Junagarh Fort Bikaner',
  ahmedabad: 'Sabarmati Ashram',
  surat: 'Surat Tapi river',
  kutch: 'Great Rann of Kutch',
  patna: 'Golghar Patna',
  ranchi: 'Hundru Falls Ranchi',
  'p-goi': 'Dabolim Airport terminal',
  'p-candolim-village': 'Candolim',
  'p-candolim-beach': 'Candolim Beach Goa',
  'p-bom-jesus': 'Basilica of Bom Jesus Goa',
  'p-se-cathedral': 'Sé Cathedral Goa',
  'p-mandovi-cruise': 'Mandovi river Panaji',
  'p-mangueshi': 'Shri Mangueshi Temple Goa',
  'p-spice-farm': 'spice plantation Goa',
  'p-chapora-kayak': 'Chapora river',
  'p-chapora-fort': 'Chapora Fort Goa',
  'p-sinquerim': 'Sinquerim Beach Goa',
  'p-goa-spa': 'Ayurvedic massage',
  'p-panjim-market': 'Panaji market',
  'p-mapusa-market': 'Mapusa market',
  'p-divar': 'Divar island',
  'p-cabo-de-rama': 'Cabo de Rama Fort Goa',
  'p-butterfly-beach': 'Butterfly Beach Goa',
  'r-casa-xacuti': 'chicken xacuti',
  'r-candolim-cafe': 'Goan bread',
  'r-riverside-thali': 'Goan fish thali',
  'r-lantern-house': 'Goan prawn curry',
  'r-spice-kitchen': 'Goan thali',
  'r-assagao-plant': 'Indian vegetarian salad bowl',
  'r-anjuna-brunch': 'Indian breakfast',
  'r-sinquerim-shack': 'grilled fish Goa',
  'delhi-red-fort': 'Red Fort Delhi',
  'delhi-qutub-minar': 'Qutub Minar Delhi',
  'delhi-humayun': 'Humayuns Tomb Delhi',
  'delhi-lodhi-garden': 'Lodhi Garden Delhi',
  'r-delhi-chandni-chowk': 'paratha Chandni Chowk',
  'mumbai-gateway': 'Gateway of India Mumbai',
  'mumbai-marine-drive': 'Marine Drive, Mumbai',
  'mumbai-elephanta': 'Elephanta Caves Mumbai',
  'mumbai-csmt': 'Chhatrapati Shivaji Maharaj Terminus Mumbai',
  'r-mumbai-juhu': 'pav bhaji',
  'navi-mumbai-flamingos': 'Thane Creek Flamingo Sanctuary Navi Mumbai',
  'navi-mumbai-central-park': 'Central Park, Kharghar Navi Mumbai',
  'navi-mumbai-pandavkada': 'Pandavkada Falls Navi Mumbai',
  'navi-mumbai-wonders-park': 'Navi Mumbai',
  'r-navi-mumbai-koli': 'Bombay duck fry',
  'pune-shaniwar-wada': 'Shaniwar Wada Pune',
  'pune-aga-khan': 'Aga Khan Palace Pune',
  'pune-sinhagad': 'Sinhagad fort',
  'pune-dagdusheth': 'Dagdusheth Halwai Ganapati Temple Pune',
  'r-pune-misal': 'misal pav',
  'lonavala-tigers-leap': 'Lonavala valley',
  'lonavala-karla-caves': 'Karla caves',
  'lonavala-lohagad': 'Lohagad',
  'lonavala-bhushi-dam': 'Bhushi Dam Lonavala',
  'r-lonavala-chikki': 'chikki Lonavala',
  'alibaug-kolaba-fort': 'Kolaba Fort Alibaug',
  'alibaug-beach': 'Alibaug Beach Alibaug',
  'alibaug-kashid': 'Kashid Beach Alibaug',
  'alibaug-murud-janjira': 'Murud-Janjira Fort Alibaug',
  'r-alibaug-konkani': 'Malvani fish thali',
  'bengaluru-lalbagh': 'Lalbagh Botanical Garden Bengaluru',
  'bengaluru-palace': 'Bangalore Palace Bengaluru',
  'bengaluru-tipu': 'Tipu Sultans Summer Palace Bengaluru',
  'bengaluru-cubbon': 'Cubbon Park',
  'r-bengaluru-dosa': 'masala dosa filter coffee',
  'mysore-palace': 'Mysore Palace Mysore',
  'mysore-chamundi': 'Chamundi Hill Mysore',
  'mysore-brindavan': 'Krishna Raja Sagara',
  'mysore-devaraja': 'Devaraja Market Mysore',
  'r-mysore-dosa': 'Mysore masala dosa',
  'gokarna-om-beach': 'Om Beach Gokarna',
  'gokarna-kudle': 'Kudle Beach Gokarna',
  'gokarna-beach-trek': 'Gokarna beach',
  'gokarna-mahabaleshwar': 'Mahabaleshwar Temple Gokarna',
  'r-gokarna-thali': 'South Indian thali banana leaf',
  'kolkata-victoria': 'Victoria Memorial, Kolkata',
  'kolkata-howrah-bridge': 'Howrah Bridge Kolkata',
  'kolkata-dakshineswar': 'Dakshineswar Kali Temple Kolkata',
  'kolkata-kumartuli': 'Kumartuli Kolkata',
  'r-kolkata-kathi': 'kathi roll',
  'chennai-marina': 'Marina beach Chennai morning',
  'chennai-kapaleeshwarar': 'Kapaleeshwarar Temple Chennai',
  'chennai-fort-st-george': 'Fort St. George Chennai',
  'chennai-san-thome': 'San Thome Basilica Chennai',
  'r-chennai-idli': 'idli vada sambar',
  'mahabalipuram-shore-temple': 'Shore Temple Mahabalipuram',
  'mahabalipuram-rathas': 'Pancha Rathas Mahabalipuram',
  'mahabalipuram-arjunas-penance': 'Arjunas Penance Mahabalipuram',
  'mahabalipuram-butter-ball': 'Krishnas Butter Ball Mahabalipuram',
  'r-mahabalipuram-seafood': 'fried fish South India',
  'pondicherry-promenade': 'Promenade Beach Pondicherry',
  'pondicherry-white-town': 'White Town Pondicherry',
  'pondicherry-auroville': 'Auroville and the Matrimandir Pondicherry',
  'pondicherry-paradise-beach': 'Paradise beach Pondicherry',
  'r-pondicherry-creole': 'Pondicherry food',
  'thanjavur-brihadeeswarar': 'Brihadeeswarar Temple Thanjavur',
  'thanjavur-palace': 'Thanjavur Maratha Palace Thanjavur',
  'thanjavur-saraswathi-mahal': 'Saraswathi Mahal Library Thanjavur',
  'thanjavur-gangaikonda': 'Gangaikonda Cholapuram Thanjavur',
  'r-thanjavur-meals': 'South Indian meals banana leaf',
  'trichy-rock-fort': 'Rock Fort Temple Trichy',
  'trichy-srirangam': 'Sri Ranganathaswamy Temple, Srirangam Trichy',
  'trichy-jambukeswarar': 'Jambukeswarar Temple Trichy',
  'trichy-kallanai': 'Kallanai',
  'r-trichy-tiffin': 'pongal vada breakfast',
  'rameswaram-temple': 'Ramanathaswamy Temple Rameswaram',
  'rameswaram-dhanushkodi': 'Dhanushkodi Rameswaram',
  'rameswaram-pamban': 'Pamban Bridge Rameswaram',
  'rameswaram-kalam': 'Dhanushkodi',
  'r-rameswaram-seafood': 'Tamil fish curry',
  'coimbatore-adiyogi': 'Adiyogi Shiva Statue Coimbatore',
  'coimbatore-marudamalai': 'Marudamalai Temple Coimbatore',
  'coimbatore-kovai-kutralam': 'Siruvani waterfalls',
  'coimbatore-car-museum': 'Gedee Car Museum Coimbatore',
  'r-coimbatore-kongu': 'Tamil Nadu meals',
  'ooty-botanical': 'Government Botanical Garden Ooty',
  'ooty-doddabetta': 'Doddabetta Peak Ooty',
  'ooty-toy-train': 'Nilgiri Mountain Railway Ooty',
  'ooty-lake': 'Ooty Lake Ooty',
  'r-ooty-chocolate': 'homemade chocolates',
  'kodaikanal-lake': 'Kodaikanal Lake Kodaikanal',
  'kodaikanal-coakers': 'Coakers Walk Kodaikanal',
  'kodaikanal-pillar-rocks': 'Pillar Rocks Kodaikanal',
  'kodaikanal-bryant-park': 'Bryant Park Kodaikanal',
  'r-kodaikanal-cafe': 'South Indian breakfast plate',
  'yercaud-lake': 'Yercaud Lake Yercaud',
  'yercaud-ladys-seat': 'Ladys Seat Yercaud',
  'yercaud-shevaroy': 'Shevaroy Temple Yercaud',
  'yercaud-kiliyur': 'Kiliyur Falls Yercaud',
  'r-yercaud-estate': 'pepper chicken',
  'kochi-fishing-nets': 'Chinese Fishing Nets Kochi',
  'kochi-mattancherry': 'Mattancherry Palace Kochi',
  'kochi-jew-town': 'Jew Town and Paradesi Synagogue Kochi',
  'kochi-kathakali': 'Kathakali Performance Kochi',
  'r-kochi-fish-curry': 'Kerala fish curry',
  'munnar-tea-museum': 'Tea Museum Munnar',
  'munnar-eravikulam': 'Eravikulam National Park Munnar',
  'munnar-top-station': 'Top Station Munnar',
  'munnar-mattupetty': 'Mattupetty Dam Munnar',
  'r-munnar-appam': 'appam stew',
  'thekkady-periyar': 'Periyar lake',
  'thekkady-spice-garden': 'cardamom plantation Kerala',
  'thekkady-kalari': 'Kalaripayattu',
  'thekkady-chellarkovil': 'Idukki hills',
  'r-thekkady-sadya': 'Onam sadya',
  'varkala-cliff': 'Varkala Cliff Varkala',
  'varkala-papanasam': 'Papanasam Beach Varkala',
  'varkala-janardhana': 'Janardhana Swamy Temple Varkala',
  'varkala-kappil': 'Kappil beach',
  'r-varkala-seafood': 'Kerala seafood grilled',
  'hyderabad-charminar': 'Charminar Hyderabad',
  'hyderabad-golconda': 'Golconda Fort Hyderabad',
  'hyderabad-qutb-shahi': 'Qutb Shahi Tombs Hyderabad',
  'hyderabad-chowmahalla': 'Chowmahalla Palace Hyderabad',
  'r-hyderabad-biryani': 'Hyderabadi biryani',
  'guwahati-kamakhya': 'Kamakhya Temple Guwahati',
  'guwahati-umananda': 'Umananda Island Guwahati',
  'guwahati-cruise': 'Brahmaputra Guwahati',
  'guwahati-pobitora': 'Pobitora Wildlife Sanctuary Guwahati',
  'r-guwahati-assamese': 'Assamese thali',
  'varanasi-dashashwamedh': 'Ganga Aarti at Dashashwamedh Ghat Varanasi',
  'varanasi-boat': 'Sunrise Boat Ride on the Ganges Varanasi',
  'varanasi-kashi-vishwanath': 'Kashi Vishwanath Temple Varanasi',
  'varanasi-sarnath': 'Sarnath Varanasi',
  'r-varanasi-kachori': 'kachori jalebi',
  'prayagraj-sangam': 'Triveni Sangam Prayagraj',
  'prayagraj-anand-bhawan': 'Anand Bhawan Prayagraj',
  'prayagraj-all-saints': 'Patthar Girja',
  'prayagraj-khusro-bagh': 'Khusro Bagh Allahabad',
  'r-prayagraj-loknath': 'samosa',
  'lucknow-bara-imambara': 'Bara Imambara Lucknow',
  'lucknow-rumi-darwaza': 'Rumi Darwaza Lucknow',
  'lucknow-residency': 'Residency Lucknow ruins',
  'lucknow-chowk': 'Chikan embroidery',
  'r-lucknow-kebabs': 'galouti kebab',
  'noida-okhla': 'Okhla Bird Sanctuary Noida',
  'noida-botanical': 'botanical garden India',
  'noida-prerna-sthal': 'Rashtriya Dalit Prerna Sthal Noida',
  'noida-worlds-of-wonder': 'amusement park India',
  'r-noida-atta-market': 'chaat India street food',
  'gurugram-sultanpur': 'Sultanpur National Park Gurugram',
  'gurugram-museo-camera': 'Museo Camera Gurugram',
  'gurugram-damdama': 'Damdama lake',
  'gurugram-aravalli': 'Aravalli Biodiversity Park Gurugram',
  'r-gurugram-cyber-hub': 'butter chicken naan',
  'chandigarh-rock-garden': 'Rock Garden Chandigarh',
  'chandigarh-sukhna': 'Sukhna Lake Chandigarh',
  'chandigarh-capitol': 'Palace of Assembly Chandigarh',
  'chandigarh-rose-garden': 'Zakir Hussain Rose Garden Chandigarh',
  'r-chandigarh-dhaba': 'butter chicken',
  'shimla-mall-road': 'Mall Road and the Ridge Shimla',
  'shimla-jakhoo': 'Jakhoo Temple Shimla',
  'shimla-viceregal-lodge': 'Viceregal Lodge Shimla',
  'shimla-toy-train': 'Kalka–Shimla Toy Train Shimla',
  'r-shimla-dham': 'Himachali dham',
  'kullu-rafting': 'River Rafting on the Beas Kullu',
  'kullu-raghunath': 'Raghunath Temple Kullu',
  'kullu-naggar': 'Naggar Castle Kullu',
  'kullu-bijli-mahadev': 'Bijli Mahadev Kullu',
  'r-kullu-trout': 'trout fry',
  'manali-hadimba': 'Hadimba Temple Manali',
  'manali-solang': 'Solang Valley Manali',
  'manali-old-manali': 'Old Manali Manali',
  'manali-jogini': 'Jogini Falls Manali',
  'r-manali-trout': 'grilled trout',
  'kasol-kheerganga': 'Kheerganga Trek Kasol',
  'kasol-manikaran': 'Manikaran',
  'kasol-chalal': 'Chalal Village Kasol',
  'kasol-tosh': 'Parvati valley',
  'r-kasol-cafe': 'shakshuka',
  'dharamshala-stadium': 'HPCA Cricket Stadium Dharamshala',
  'dharamshala-kangra-fort': 'Kangra Fort Dharamshala',
  'dharamshala-norbulingka': 'Norbulingka Institute Dharamshala',
  'dharamshala-tea-garden': 'Dharamshala Tea Gardens Dharamshala',
  'r-dharamshala-dham': 'Himachali food',
  'mcleodganj-tsuglagkhang': 'Tsuglagkhang Complex McLeod Ganj',
  'mcleodganj-bhagsu': 'Bhagsu Waterfall McLeod Ganj',
  'mcleodganj-triund': 'Triund Trek McLeod Ganj',
  'mcleodganj-st-john': 'St. John in the Wilderness McLeod Ganj',
  'r-mcleodganj-momos': 'Tibetan momos',
  'jaipur-amber-fort': 'Amber Fort Jaipur',
  'jaipur-city-palace': 'City Palace Jaipur',
  'jaipur-jantar-mantar': 'Jantar Mantar Jaipur',
  'jaipur-nahargarh': 'Nahargarh Fort Jaipur',
  'r-jaipur-dal-baati': 'dal baati churma',
  'udaipur-city-palace': 'City Palace, Udaipur Udaipur',
  'udaipur-pichola-boat': 'Lake Pichola Boat Ride Udaipur',
  'udaipur-sajjangarh': 'Sajjangarh Monsoon Palace Udaipur',
  'udaipur-bagore': 'Gangaur ghat Udaipur',
  'r-udaipur-rooftop': 'Rajasthani food thali',
  'jodhpur-mehrangarh': 'Mehrangarh Fort Jodhpur',
  'jodhpur-jaswant-thada': 'Jaswant Thada Jodhpur',
  'jodhpur-umaid-bhawan': 'Umaid Bhawan Palace Museum Jodhpur',
  'jodhpur-toorji': 'Toorji ka Jhalra Jodhpur',
  'r-jodhpur-mirchi-vada': 'pakora chilli',
  'jaisalmer-fort': 'Jaisalmer Fort Jaisalmer',
  'jaisalmer-patwon': 'Patwon ki Haveli Jaisalmer',
  'jaisalmer-sam-dunes': 'Camel Safari at Sam Sand Dunes Jaisalmer',
  'jaisalmer-gadisar': 'Gadisar Lake Jaisalmer',
  'r-jaisalmer-thali': 'Rajasthani food',
  'bikaner-junagarh': 'Junagarh Fort Bikaner',
  'bikaner-karni-mata': 'Karni Mata Temple Bikaner',
  'bikaner-lalgarh': 'Lalgarh Palace Bikaner',
  'bikaner-camel-centre': 'National Research Centre on Camel Bikaner',
  'r-bikaner-bhujia': 'Bikaneri bhujia',
  'ahmedabad-sabarmati': 'Sabarmati Ashram Ahmedabad',
  'ahmedabad-adalaj': 'Adalaj Stepwell Ahmedabad',
  'ahmedabad-sidi-saiyyed': 'Sidi Saiyyed Mosque Ahmedabad',
  'ahmedabad-heritage-walk': 'Old City Heritage Walk Ahmedabad',
  'r-ahmedabad-manek-chowk': 'Manek Chowk Ahmedabad food',
  'surat-dumas': 'Dumas Beach Surat',
  'surat-castle': 'Surat Fort',
  'surat-dutch-garden': 'Dutch Garden and Cemetery Surat',
  'surat-sarthana': 'Sarthana Nature Park Surat',
  'r-surat-locho': 'locho Surat',
  'kutch-white-rann': 'White Rann at Dhordo Kutch',
  'kutch-aina-mahal': 'Aina Mahal, Bhuj Kutch',
  'kutch-dholavira': 'Dholavira Kutch',
  'kutch-bhujodi': 'Kutch embroidery',
  'r-kutch-dabeli': 'dabeli',
  'patna-golghar': 'Golghar Patna',
  'patna-bihar-museum': 'Bihar Museum Patna',
  'patna-harmandir': 'Takht Sri Patna Sahib Patna',
  'patna-nalanda': 'Nalanda',
  'r-patna-litti': 'litti chokha',
  'ranchi-hundru': 'Hundru Falls Ranchi',
  'ranchi-dassam': 'Dassam Falls Ranchi',
  'ranchi-jagannath': 'Jagannath Temple Ranchi',
  'ranchi-tagore-hill': 'Tagore Hill Ranchi',
  'r-ranchi-dhuska': 'dhuska',
  'h-candolim-garden1': 'Goa Portuguese house',
  'h-candolim-garden2': 'hotel room India bright',
  'h-candolim-garden3': 'swimming pool Goa',
  'h-casa-homestay1': 'Goa house facade',
  'h-casa-homestay2': 'heritage hotel room India',
  'h-casa-homestay3': 'swimming pool garden India',
  'pub-kerala': 'Kerala backwaters houseboat',
  'pub-udaipur': 'Lake Pichola Udaipur',
  'pub-rajasthan-budget': 'Jodhpur blue city',
  'pub-varanasi-3': 'Varanasi boats sunrise',
  'pub-pondy-slow': 'Pondicherry White Town street',
  'pub-mysore-3': 'Mysore Palace illuminated',
  'h-sunset-boutique1': 'Goa heritage house',
  'h-sunset-boutique2': 'hotel bedroom white',
  'h-sunset-boutique3': 'swimming pool hotel',
  'h-coral-resort1': 'beach resort cottages India',
  'h-coral-resort2': 'bright bedroom',
  'h-coral-resort3': 'resort swimming pool palm',
  'jaipur-cover': 'Hawa Mahal facade',
  'jaipur-1': 'City Palace Jaipur courtyard',
  'jaipur-2': 'dal baati',
  'jaipur-3': 'Amber Fort ramparts',
  'jaipur-4': 'Nahargarh Fort view Jaipur',
}

/** Hand-picked files for ids that search gets wrong (exact Commons titles, with "File:"). */
const PINNED = {
  'kolkata-victoria': 'File:Victoria Memorial, Kolkata - West facade 02.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'kullu-bijli-mahadev': 'File:BijliMahadev.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'mumbai-marine-drive': 'File:Marine drive Harbour Mumbai (20200).jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'mysore-brindavan': 'File:Krishna Raja Sagara Dam (7).jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'mumbai-gateway': 'File:Gateway Of India.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'patna-bihar-museum': 'File:Bihar Museum - Patna 01.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'prayagraj-khusro-bagh': 'File:Khusro Bagh 21.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  pune: 'File:Skyline of Pune from a hill.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'thekkady-spice-garden': 'File:Green Park Spices plantation-WUS07413.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  gurugram: 'File:Culture Gully, Kingdom of Dreams, Gurgaon 7.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'lucknow-residency': 'File:Ruins of Residency, Lucknow.jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  'surat-castle': 'File:Surat Fort (15345082318).jpg', // picked from a contact sheet; search ranked a map, plaque, night shot or another city first
  jodhpur: 'File:Mehrangarh Fort 2, Jodhpur, Rajasthan, India.jpg', // search: a hazy, washed-out city panorama
  manali: 'File:Snow Rohtang Range Manali May24 A7CR 00128.jpg', // search: a dark mountain road
  delhi: 'File:Humayun Tomb in Delhi-Front view.JPG', // clear daylight; India Gate shots were hazy or had a stage
  'goa-cover': 'File:Agonda beach - panoramio.jpg',
  'pub-goa': 'File:Anjuna Beach 25012016.jpg',
  'pub-goa-food': 'File:Goan typical meal -- fish, curry and rice.jpg',
  'g-baga': 'File:Baga Beach-Goa India-Andres Larin.jpg',
  'g-fort-aguada': 'File:Fort Aguada, Goa, India.jpg', // search: a resort from above
  'g-fontainhas': 'File:Streets of Fontainhas, Panaji (03).jpg',
  'g-palolem': 'File:Palolem Beach, South Goa.jpg',
  'g-shack': 'File:Sunloungers at Palolem beach.jpg', // shack loungers; search: named shacks and their signs
  goa: 'File:Colva beach area.jpg', // sunny; the first pick was hazy
}

/** Where to crop a tall photo, from 0 (top) to 1 (bottom); the default is the middle. */
const FOCUS = {}

const OK_LICENCE = /^(cc0|public domain|pd\b|pd-|cc[- ]by(-sa)?[- ]\d)/i
const BAD_LICENCE = /\b(nc|nd)\b|non-?commercial|no ?deriv|fair use/i

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const strip = (html = '') => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
let last = 0

/**
 * GET with a request every two seconds at most, and exponential back-off on 429/5xx (honours Retry-After, up to ten
 * minutes: retrying sooner only extends the block). `patient: false` gives up on the first 429, for thumbnails that have
 * another size to try.
 */
async function get(url, as = 'json', { patient = true } = {}) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + 2000 - Date.now()
    if (wait > 0) await sleep(wait)
    last = Date.now()
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } })
    if (res.ok) return as === 'json' ? res.json() : Buffer.from(await res.arrayBuffer())
    if ((res.status === 429 || res.status >= 500) && attempt < 6 && patient) {
      const after = Number(res.headers.get('retry-after')) || 0
      const ms = Math.min(Math.max(after * 1000, 2000 * 2 ** attempt), 600_000)
      console.warn(`  ${res.status}, retrying in ${Math.round(ms / 1000)} s`)
      await sleep(ms)
      continue
    }
    throw Object.assign(new Error(`${res.status} for ${url}`), { status: res.status })
  }
}

const IIPROP = 'iiprop=url|size|mime|extmetadata&iiurlwidth=1280&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl|UsageTerms|ObjectName|Categories|NonFree|Restrictions'

function cached(name, fn) {
  const file = join(CACHE, name.replace(/[^\w.-]+/g, '_').slice(0, 150) + '.json')
  if (existsSync(file)) return Promise.resolve(JSON.parse(readFileSync(file, 'utf8')))
  return fn().then((v) => (writeFileSync(file, JSON.stringify(v)), v))
}

const pagesOf = (json) => Object.values(json?.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))

async function search(query) {
  const url = `${API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=${encodeURIComponent(query + ' filetype:bitmap')}&prop=imageinfo&${IIPROP}`
  return pagesOf(await cached(`search ${query}`, () => get(url)))
}

async function fileInfo(title) {
  const url = `${API}?action=query&format=json&titles=${encodeURIComponent(title)}&prop=imageinfo&${IIPROP}`
  const page = pagesOf(await cached(`file ${title}`, () => get(url)))[0]
  if (!page?.imageinfo) throw new Error(`No such file: ${title}`)
  return page
}

/** Credit fields, or a reason the file can't be used. */
function describe(page) {
  const info = page.imageinfo?.[0]
  if (!info) return { reject: 'no image info' }
  const m = info.extmetadata ?? {}
  const licence = strip(m.LicenseShortName?.value)
  const author = strip(m.Artist?.value).replace(/^(\W+)/, '')
  if (m.NonFree?.value === 'true' || BAD_LICENCE.test(licence) || !OK_LICENCE.test(licence)) return { reject: `licence ${licence || '?'}` }
  if (!author) return { reject: 'no author' }
  if (!/jpeg|png/.test(info.mime)) return { reject: info.mime }
  let licenceUrl = m.LicenseUrl?.value?.replace(/^http:/, 'https:')
  if (!licenceUrl && /cc0/i.test(licence)) licenceUrl = 'https://creativecommons.org/publicdomain/zero/1.0/'
  if (!licenceUrl && /public domain|^pd/i.test(licence)) licenceUrl = 'https://commons.wikimedia.org/wiki/Commons:Copyright_tags#Public_domain'
  if (!licenceUrl) return { reject: 'no licence url' }
  return {
    file: page.title, title: strip(m.ObjectName?.value) || page.title.replace(/^File:/, '').replace(/\.\w+$/, ''), author: author.slice(0, 120), licence, licenceUrl,
    // Thumbnails are served from upload.wikimedia.org too (the API names thumb.wikimedia.org, which may be blocked).
    source: info.descriptionurl, thumb: (info.thumburl ?? info.url).replace('//thumb.wikimedia.org/', '//upload.wikimedia.org/').replace(/\?.*$/, '').replace(/\/\d+px-/, '/1280px-'), width: info.width, height: info.height,
    quality: /Quality images|Featured pictures|Valued images/.test(m.Categories?.value ?? ''),
  }
}

/** Search candidates that pass the licence and size rules, best first: big landscape files, Quality/Featured ones ahead. */
async function candidates(id, taken) {
  const pages = await search(QUERIES[id] ?? id)
  const ok = []
  pages.forEach((p, rank) => {
    const d = describe(p)
    if (d.reject || taken.has(d.file)) return
    if (d.width < 1600 || d.width / d.height < 1.25 || d.width / d.height > 2) return // landscape (not panoramic), at least 1600 px wide
    ok.push({ ...d, score: rank - (d.quality ? 6 : 0) })
  })
  return ok.sort((a, b) => a.score - b.score)
}

let browser
async function encoder() {
  browser ??= await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  return page
}

/**
 * Download the 1280 px thumbnail once (kept in the cache, so --reencode needs no network). It is requested from Commons'
 * own thumb.php at a standard width: upload.wikimedia.org answers 429 for minutes at a time when new renders come from
 * a shared address. Requests stay a few seconds apart, and a 429 is waited out like any other.
 */
async function download(id, d) {
  const src = join(CACHE, `${id}.jpg`)
  const key = join(CACHE, `${id}.src`)
  if (existsSync(src) && existsSync(key) && readFileSync(key, 'utf8') === d.thumb) return
  await sleep(3000)
  writeFileSync(src, await get(`https://commons.wikimedia.org/w/thumb.php?f=${encodeURIComponent(d.file.replace(/^File:/, ''))}&w=1280`, 'buffer'))
  writeFileSync(key, d.thumb)
}

/** Crop the downloaded file to between 16:10 and 2:1 and write WebP at each width. Returns the size and bytes per width. */
async function encode(id) {
  const src = join(CACHE, `${id}.jpg`)
  const page = await encoder()
  const dataUrl = `data:image/jpeg;base64,${readFileSync(src).toString('base64')}`
  const out = await page.evaluate(async ({ dataUrl, widths, quality, focus }) => { // (the browser sniffs PNG behind the JPEG label)
    const img = new Image()
    img.src = dataUrl
    await img.decode()
    let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0
    if (sw / sh > 2) { sw = sh * 2; sx = (img.naturalWidth - sw) / 2 }
    if (sw / sh < 1.6) { sh = sw / 1.6; sy = (img.naturalHeight - sh) * focus }
    const res = []
    for (const w of widths) {
      const c = document.createElement('canvas')
      c.width = w
      c.height = Math.round((w * sh) / sw)
      const ctx = c.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
      const blob = await new Promise((r) => c.toBlob(r, 'image/webp', quality[w]))
      res.push({ w, h: c.height, data: [...new Uint8Array(await blob.arrayBuffer())] })
    }
    return res
  }, { dataUrl, widths: WIDTHS, quality: QUALITY, focus: FOCUS[id] ?? 0.5 })
  await page.close()
  for (const o of out) writeFileSync(join(OUT_DIR, `${id}-${o.w}.webp`), Buffer.from(o.data))
  return { w: out.at(-1).w, h: out.at(-1).h, bytes: out.map((o) => o.data.length) }
}

function sheetHtml(rows, heading) {
  const cell = (r) => `<figure><img src="${r.img}" loading="lazy"><figcaption><b>${r.id}</b><br>${r.title}<br><i>${r.licence} · ${r.width ?? ''}${r.note ? ' · ' + r.note : ''}</i></figcaption></figure>`
  return `<!doctype html><meta charset="utf-8"><title>${heading}</title><style>body{font:12px system-ui;margin:12px;background:#fff}h1{font-size:16px}
main{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}figure{margin:0}img{width:100%;aspect-ratio:16/10;object-fit:cover;display:block;border-radius:4px}
figcaption{line-height:1.3;margin-top:3px;word-break:break-word}</style><h1>${heading}</h1><main>${rows.map(cell).join('')}</main>`
}

async function main() {
  const args = process.argv.slice(2)
  const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1] ?? '' }
  mkdirSync(CACHE, { recursive: true })
  mkdirSync(OUT_DIR, { recursive: true })
  mkdirSync(dirname(JSON_PATH), { recursive: true })
  const photos = existsSync(JSON_PATH) ? JSON.parse(readFileSync(JSON_PATH, 'utf8')) : {}

  if (flag('--sheet') !== undefined) {
    const rows = Object.entries(photos).map(([id, p]) => ({ id, img: `file://${join(OUT_DIR, `${id}-640.webp`)}`, title: p.title, licence: p.licence, width: p.width }))
    writeFileSync(flag('--sheet'), sheetHtml(rows, `Chosen photos (${rows.length})`))
    return console.log(`Wrote ${flag('--sheet')}`)
  }
  if (flag('--candidates') !== undefined) {
    // Small thumbnails are downloaded here (rate-limited) rather than hot-linked, so the sheet doesn't trip Commons' limits.
    const out = flag('--out') ?? join(CACHE, 'candidates.html')
    const rows = []
    for (const id of flag('--candidates').split(',')) {
      for (const d of (await candidates(id, new Set())).slice(0, Number(flag('--per')) || 8)) {
        const thumb = join(CACHE, 'thumbs', d.file.replace(/[^\w.-]+/g, '_') + '.jpg')
        mkdirSync(dirname(thumb), { recursive: true })
        try {
          if (!existsSync(thumb)) writeFileSync(thumb, await get(d.thumb.replace(/\/1280px-/, '/330px-'), 'buffer'))
        } catch (e) {
          console.warn(`${id}: ${e.message}`)
          continue
        }
        rows.push({ id, img: `file://${thumb}`, title: d.file, licence: d.licence, width: d.width, note: d.quality ? 'QI' : '' })
        writeFileSync(out, sheetHtml(rows, 'Candidates')) // after each one, so a slow run can be looked at part-way
      }
    }
    return console.log(`Wrote ${out}`)
  }

  if (args.includes('--reencode')) {
    // Re-encode every chosen photo from the cached download (after changing QUALITY or the crop).
    for (const id of Object.keys(photos)) {
      const enc = await encode(id)
      Object.assign(photos[id], { width: enc.w, height: enc.h })
      console.log(`${id}: ${enc.bytes.map((b) => Math.round(b / 1024) + ' KB').join(' / ')}`)
    }
    writeFileSync(JSON_PATH, JSON.stringify(sortKeys(photos), null, 2) + '\n')
    return browser?.close()
  }

  const only = flag('--only')?.split(',').filter(Boolean)
  const ids = only ?? Object.keys(QUERIES).filter((id) => !photos[id])
  for (const id of ids) {
    const taken = new Set(Object.entries(photos).filter(([k]) => k !== id).map(([, p]) => p.file))
    try {
      let d
      if (PINNED[id]) {
        d = describe(await fileInfo(PINNED[id]))
        if (d.reject) throw new Error(`pinned ${PINNED[id]}: ${d.reject}`)
        if (taken.has(d.file)) throw new Error(`pinned ${PINNED[id]} is already used by another id`)
      } else {
        d = (await candidates(id, taken))[0]
        if (!d) throw new Error('no usable search result: pin a file')
      }
      await download(id, d)
      const enc = await encode(id)
      photos[id] = {
        file: d.file, title: d.title, author: d.author, licence: d.licence, licenceUrl: d.licenceUrl, source: d.source, width: enc.w, height: enc.h,
      }
      writeFileSync(JSON_PATH, JSON.stringify(sortKeys(photos), null, 2) + '\n') // after each id, so a rerun resumes
      console.log(`${id}: ${d.file} (${d.licence}) ${enc.bytes.map((b) => Math.round(b / 1024) + ' KB').join(' / ')}`)
    } catch (e) {
      console.warn(`${id}: ${e.message}`)
    }
  }
  await browser?.close()
}

const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))

await main()
