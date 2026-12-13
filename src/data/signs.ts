import { SignCategory, SignDefinition, SignType } from '../types';

export interface SignCategoryMeta {
  id: SignCategory;
  groupNum: number;
  titleUz: string;
}

export const SIGN_CATEGORIES: SignCategoryMeta[] = [
  { id: 'warning', groupNum: 1, titleUz: '1-guruh: Ogohlantiruvchi' },
  { id: 'priority', groupNum: 2, titleUz: '2-guruh: Imtiyoz belgilari' },
  { id: 'prohibitory', groupNum: 3, titleUz: '3-guruh: Taqiqlovchi' },
  { id: 'mandatory', groupNum: 4, titleUz: '4-guruh: Buyuruvchi' },
  { id: 'info', groupNum: 5, titleUz: '5-guruh: Axborot-ishora' },
  { id: 'service', groupNum: 6, titleUz: '6-guruh: Servis belgilari' },
  { id: 'additional', groupNum: 7, titleUz: '7-guruh: Qo‘shimcha axborot' },
];

export interface RoadMarkingInfo {
  code: string;
  nameUz: string;
  ruleUz: string;
}

export const ROAD_MARKINGS: RoadMarkingInfo[] = [
  {
    code: '1.1',
    nameUz: 'Uzluksiz oq chiziq',
    ruleUz: 'Qarama-qarshi yo‘nalishdagi oqimlarni ajratadi. Bu chiziqni bosish yoki kesib o‘tish qat’iyan taqiqlanadi.',
  },
  {
    code: '1.3',
    nameUz: 'Qo‘shaloq uzluksiz chiziq',
    ruleUz: 'To‘rt va undan ko‘p bo‘lakli yo‘llarda qarama-qarshi oqimlarni ajratadi. Kesib o‘tish qat’iyan man etiladi.',
  },
  {
    code: '1.5',
    nameUz: 'Uzuq-uzuq oq chiziq',
    ruleUz: 'Bir xil yoki qarama-qarshi yo‘nalishdagi bo‘laklarni ajratadi — xavfsizlikni ta’minlab kesib o‘tishga ruxsat etiladi.',
  },
  {
    code: '1.12',
    nameUz: 'To‘xtash chizig‘i (Stop-liniya)',
    ruleUz: 'Svetoforning qizil chirog‘i, STOP belgisi yoki piyodalar o‘tish joyi oldida to‘xtash chegarasini ko‘rsatadi.',
  },
  {
    code: '1.14',
    nameUz: 'Zebra — Piyodalar o‘tish joyi',
    ruleUz: 'Piyodalar yo‘lni kesib o‘tadigan hudud. Piyoda yo‘lga chiqqanda to‘xtash chizig‘i oldida to‘xtab yo‘l bering.',
  },
];

function defSign(
  type: SignType,
  code: string,
  fileName: string,
  nameUz: string,
  descriptionUz: string,
  speechUz: string,
  category: SignCategory,
  categoryUz: string
): SignDefinition {
  return {
    id: type,
    type,
    code,
    nameUz,
    descriptionUz,
    ruleUz: descriptionUz,
    speechUz,
    category,
    categoryUz,
    imagePath: `./signs/${fileName}`,
  };
}

/**
 * Central Official Uzbekistan Traffic Signs Registry.
 * Every single entry maps to a verified, local official SVG file in `public/signs/`.
 */
export const SIGN_CATALOG: Record<SignType, SignDefinition> = {
  // === 1-GURUH: OGOHLANTIRUVCHI BELGILAR ===
  pedestrian_warn: defSign(
    'pedestrian_warn', '1.20', '1.20.svg',
    'Piyodalar o‘tish joyi (ogohlantiruvchi)',
    'Oldinda piyodalar o‘tish joyi bor — tezlikni pasaytiring va piyodalarga yo‘l berishga tayyor turing.',
    'Diqqat! Oldinda piyodalar o‘tish joyi.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  school: defSign(
    'school', '1.21', '1.21.svg',
    'Bolalar — Maktab hududi',
    'Maktab yaqinida tezlikni 30 km/soatgacha tushiring va yo‘lga chiqishi mumkin bo‘lgan bolalarga hushyor bo‘ling.',
    'Diqqat, bolalar! Maktab hududida sekin harakatlaning.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  dangerous_turn: defSign(
    'dangerous_turn', '1.11', '1.11.svg',
    'Xavfli burilish',
    'Oldinda keskin burilish bor — tezlikni pasaytiring va o‘z bo‘lagingizda ehtiyotkorlik bilan buriling.',
    'Diqqat! Oldinda xavfli burilish. Tezlikni pasaytiring.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  railway_crossing: defSign(
    'railway_crossing', '1.1', '1.1.svg',
    'Shlagbaumli temir yo‘l kesishmasi',
    'Shlagbaum yopilganda yoki qizil chiroq yonganda to‘xtash chizig‘i oldida to‘liq to‘xtang.',
    'Diqqat! Temir yo‘l kesishmasi. Shlagbaum va chiroqqa e’tibor bering.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  slippery_road: defSign(
    'slippery_road', '1.15', '1.15.svg',
    'Sirpanchiq yo‘l',
    'Ho‘l yoki muzlagan asfaltda tormoz masofasi uzayadi — tezlikni pasaytiring va keskin burilmang.',
    'Diqqat! Sirpanchiq yo‘l. Ehtiyotkorlik bilan harakatlaning.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  roadworks: defSign(
    'roadworks', '1.23', '1.23.svg',
    'Yo‘l ta’mirlash ishlari',
    'Oldinda yo‘l ta’mirlash ishlari olib borilmoqda — tezlikni pasaytiring va to‘siqlarni ehtiyotkorlik bilan aylanib o‘ting.',
    'Diqqat! Yo‘l ta’mirlash ishlari. Tezlikni kamaytiring.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  traffic_light: defSign(
    'traffic_light', '1.8', '1.8.svg',
    'Svetofor bilan tartibga solingan',
    'Oldinda svetoforli chorraha bor — qizil chiroqda oq to‘xtash chizig‘i oldida to‘xtang.',
    'Oldinda svetoforli chorraha.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  intersection_warn: defSign(
    'intersection_warn', '1.6', '1.6.svg',
    'Teng ahamiyatli yo‘llar kesishuvi',
    'Tartibga solinmagan chorrahada o‘ng tomondan yaqinlashayotgan transport vositalariga yo‘l bering.',
    'Teng ahamiyatli chorraha. O‘ng qo‘l qoidasiga amal qiling.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  steep_descent: defSign(
    'steep_descent', '1.13', '1.13.svg',
    'Tik nishablik',
    'Ko‘prik yoki tik nishablikda tezlikni nazorat qiling, dvigatel bilan tormozlashdan foydalaning.',
    'Diqqat! Tik nishablik. Tezlikni nazorat qiling.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),

  // === 2-GURUH: IMTIYOZ BELGILARI ===
  main_road: defSign(
    'main_road', '2.1', '2.1.svg',
    'Asosiy yo‘l',
    'Tartibga solinmagan chorrahalarda birinchi bo‘lib o‘tish imtiyoziga egasiz.',
    'Asosiy yo‘l belgisi. Sizda ustuvorlik bor.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),
  end_main_road: defSign(
    'end_main_road', '2.2', '2.2.svg',
    'Asosiy yo‘lning oxiri',
    'Asosiy yo‘l imtiyozi tugadi — keyingi chorrahada belgilarga va o‘ng qo‘l qoidasiga e’tibor bering.',
    'Asosiy yo‘l tugadi.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),
  give_way: defSign(
    'give_way', '2.4', '2.4.svg',
    'Yo‘l bering',
    'Asosiy yo‘lda harakatlanayotgan transport vositalariga yo‘l bering, kerak bo‘lsa to‘xtang.',
    'Yo‘l bering belgisi. Asosiy yo‘ldagi mashinalarga yo‘l bering.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),
  stop: defSign(
    'stop', '2.5', '2.5.svg',
    'STOP — To‘xtamasdan harakatlanish taqiqlangan',
    'Oq to‘xtash chizig‘i oldida kamida 2 soniya to‘liq to‘xtang va yo‘l bo‘shligiga ishonch hosil qiling.',
    'Stop belgisi. To‘liq to‘xtang.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),
  oncoming_priority: defSign(
    'oncoming_priority', '2.6', '2.6.svg',
    'Ro‘para harakatning ustunligi',
    'Yo‘lning toraygan qismida qarama-qarshi kelayotgan transport vositalariga yo‘l bering.',
    'Ro‘para harakat ustun. Qarama-qarshi mashinani o‘tkazing.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),

  // === 3-GURUH: TAQIQLOVCHI BELGILAR ===
  no_entry: defSign(
    'no_entry', '3.1', '3.1.svg',
    'Kirish taqiqlangan (Kirpich)',
    'Ushbu yo‘nalishda barcha transportlar kirishi qat’iyan man etiladi — ruxsat etilgan yo‘ldan yuring.',
    'Diqqat! Kirish taqiqlangan. Boshqa yo‘ldan harakatlaning.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_driving: defSign(
    'no_driving', '3.2', '3.2.svg',
    'Harakatlanish taqiqlangan',
    'Ushbu hududga barcha transport vositalarining harakatlanishi taqiqlangan.',
    'Harakatlanish taqiqlangan belgisi.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_right_turn: defSign(
    'no_right_turn', '3.18.1', '3.18.1.svg',
    'O‘ngga burilish taqiqlangan',
    'Yaqinlashayotgan chorrahada o‘ngga burilish taqiqlanadi — to‘g‘riga yoki chapga yuring.',
    'O‘ngga burilish taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_left_turn: defSign(
    'no_left_turn', '3.18.2', '3.18.2.svg',
    'Chapga burilish taqiqlangan',
    'Chorrahada chapga burilish man etiladi, ammo qayrilib olishga ruxsat beriladi.',
    'Chapga burilish taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_uturn: defSign(
    'no_uturn', '3.19', '3.19.svg',
    'Qayrilib olish taqiqlangan',
    'Ushbu yo‘l qismida orqaga qayrilib olish (U-turn) qat’iyan man etiladi.',
    'Qayrilib olish taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_overtaking: defSign(
    'no_overtaking', '3.20', '3.20.svg',
    'Quvib o‘tish taqiqlangan',
    'Oldindagi transport vositalarini quvib o‘tish qat’iyan taqiqlanadi — o‘z bo‘lagingizda qoling.',
    'Quvib o‘tish taqiqlangan. O‘z bo‘lagingizda harakatlaning.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_20: defSign(
    'speed_20', '3.24', '3.24_20.svg',
    'Tezlik cheklovi — 20 km/soat',
    'Turar-joy dahasi va tor ko‘chalarda 20 km/soatdan oshirmasdan juda ehtiyotkor harakatlaning.',
    'Tezlik cheklovi yigirma kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_30: defSign(
    'speed_30', '3.24', '3.24_30.svg',
    'Tezlik cheklovi — 30 km/soat',
    'Maktab va bolalar muassasalari hududida soatiga 30 kilometrdan oshirmasdan harakatlaning.',
    'Tezlik cheklovi o‘ttiz kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_50: defSign(
    'speed_50', '3.24', '3.24_50.svg',
    'Tezlik cheklovi — 50 km/soat',
    'Shahar markaziy ko‘chasida ruxsat etilgan maksimal tezlik soatiga 50 kilometr.',
    'Tezlik cheklovi ellik kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_60: defSign(
    'speed_60', '3.24', '3.24_60.svg',
    'Tezlik cheklovi — 60 km/soat',
    'O‘zbekiston shahar va aholi punktlarida umumiy maksimal ruxsat etilgan tezlik 60 km/soat.',
    'Tezlik cheklovi oltmish kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_70: defSign(
    'speed_70', '3.24', '3.24_70.svg',
    'Tezlik cheklovi — 70 km/soat',
    'Keng shohko‘chada soatiga 70 kilometrgacha harakatlanishga ruxsat beriladi.',
    'Tezlik cheklovi yetmish kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_90: defSign(
    'speed_90', '3.24', '3.24_90.svg',
    'Tezlik cheklovi — 90 km/soat',
    'Shahar tashqarisidagi yo‘lda 90 km/soatgacha harakatlanish mumkin.',
    'Tezlik cheklovi to‘qson kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  speed_100: defSign(
    'speed_100', '3.24', '3.24_100.svg',
    'Tezlik cheklovi — 100 km/soat',
    'Aholi punktidan tashqari va avtomagistralda maksimal ruxsat etilgan tezlik 100 km/soat.',
    'Tezlik cheklovi yuz kilometr soat.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_horn: defSign(
    'no_horn', '3.26', '3.26.svg',
    'Tovush signali taqiqlangan',
    'Kasalxona va turar-joy yaqinida tovush signalini (H) chalish taqiqlanadi (YTH oldini olishdan tashqari).',
    'Tovush signali taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_stopping: defSign(
    'no_stopping', '3.27', '3.27.svg',
    'To‘xtash taqiqlangan',
    'Ushbu belgi ta’sir zonasida avtomobilni hatto qisqa muddatga ham to‘xtatish man etiladi.',
    'To‘xtash taqiqlangan. Bu yerda to‘xtamang.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_parking: defSign(
    'no_parking', '3.28', '3.28.svg',
    'To‘xtab turish taqiqlangan',
    'Avtomobilni uzoq muddatga qoldirish (to‘xtab turish) taqiqlanadi.',
    'To‘xtab turish taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),

  // === 4-GURUH: BUYURUVCHI BELGILAR ===
  straight_only: defSign(
    'straight_only', '4.1.1', '4.1.1.svg',
    'Faqat to‘g‘riga harakatlanish',
    'Chorrahada burilish mumkin emas — faqat to‘g‘ri yo‘nalishda harakatlanish majburiy.',
    'Faqat to‘g‘riga harakatlanish majburiy.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  turn_right: defSign(
    'turn_right', '4.1.2', '4.1.2.svg',
    'Faqat o‘ngga burilish',
    'Burilishdan oldin o‘ng burilish chirog‘ini (E) yoqing va o‘ngga harakatlaning.',
    'Faqat o‘ngga burilish. O‘ng povorotnikni yoqing.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  turn_left: defSign(
    'turn_left', '4.1.3', '4.1.3.svg',
    'Faqat chapga burilish',
    'Burilishdan oldin chap burilish chirog‘ini (Q) yoqing va chapga harakatlaning.',
    'Faqat chapga burilish. Chap povorotnikni yoqing.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  roundabout: defSign(
    'roundabout', '4.3', '4.3.svg',
    'Aylanma harakat',
    'Aylanma yo‘lga soat miliga teskari kiring, aylanmadagi mashinalarga yo‘l bering, chiqishda o‘ng chiroq (E) yoqing.',
    'Aylanma harakat. Soat miliga teskari yo‘nalishda harakatlaning.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  pedestrian_path: defSign(
    'pedestrian_path', '4.5', '4.5.svg',
    'Piyodalar yo‘lkasi',
    'Faqat piyodalar harakatlanishi uchun mo‘ljallangan yo‘lka — avtomobil kirishi taqiqlanadi.',
    'Piyodalar yo‘lkasi.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  min_speed_50: defSign(
    'min_speed_50', '4.6', '4.6.svg',
    'Minimal tezlik — 50 km/soat',
    'Ushbu bo‘lakda 50 km/soatdan kam bo‘lmagan tezlikda harakatlanish talab etiladi.',
    'Minimal tezlik ellik kilometr soat.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),

  // === 5-GURUH: AXBOROT-ISHORA BELGILARI ===
  highway: defSign(
    'highway', '5.1', '5.1.svg',
    'Avtomagistral',
    'Tezyurar avtomagistral (100 km/soatgacha). To‘xtash, orqaga yurish va qayrilish taqiqlanadi.',
    'Avtomagistralga kirdingiz. Maksimal tezlik yuz kilometr soat.',
    'info', '5-guruh • Axborot-ishora'
  ),
  one_way: defSign(
    'one_way', '5.5', '5.5.svg',
    'Bir tomonlama harakat',
    'Yo‘l bo‘ylab barcha bo‘laklarda harakat faqat bir yo‘nalishda amalga oshiriladi.',
    'Bir tomonlama harakatli yo‘l.',
    'info', '5-guruh • Axborot-ishora'
  ),
  bus_lane: defSign(
    'bus_lane', '5.9', '5.9.svg',
    'Avtobus yo‘lagi (A)',
    'Jamoat transporti uchun maxsus ajratilgan bo‘lak — yengil avtomobillar kirishi taqiqlanadi va avtobusga yo‘l bering.',
    'Avtobus yo‘lagi. Jamoat transportiga yo‘l bering.',
    'info', '5-guruh • Axborot-ishora'
  ),
  pedestrian: defSign(
    'pedestrian', '5.16', '5.16.svg',
    'Piyodalar o‘tish joyi',
    'Oq to‘xtash chizig‘i oldida to‘xtang va zebra chizig‘idan o‘tayotgan piyodalarga to‘liq yo‘l bering.',
    'Piyodalar o‘tish joyi. Piyodalarga yo‘l bering.',
    'info', '5-guruh • Axborot-ishora'
  ),
  parking: defSign(
    'parking', '5.15', '5.15.svg',
    'Avtoturargoh (Parkovka)',
    'Belgilangan ko‘k P hududida avtomobilni xavfsiz to‘xtatib parkovka qilishingiz mumkin.',
    'Avtoturargoh belgisi. Shu yerda to‘xtashga ruxsat beriladi.',
    'info', '5-guruh • Axborot-ishora'
  ),
  residential_zone: defSign(
    'residential_zone', '5.38', '5.38.svg',
    'Turar-joy dahasi (20 km/soat)',
    'Hovli va turar-joy hududida maksimal tezlik 20 km/soat, piyodalar barcha yo‘l qismida ustunlikka ega.',
    'Turar-joy dahasi. Tezlikni yigirma kilometr soatgacha tushiring.',
    'info', '5-guruh • Axborot-ishora'
  ),

  // === 6-GURUH: SERVIS BELGILARI ===
  gas_station: defSign(
    'gas_station', '6.3', '6.3.svg',
    'AYOQSH — Yonilg‘i / Zaryadlash shoxobchasi',
    'Yoqilg‘i yoki elektr quvvati kamayganda AYOQSH hududiga kirib to‘ldiring.',
    'Oldinda yonilg‘i quyish va zaryadlash shoxobchasi.',
    'service', '6-guruh • Servis belgisi'
  ),
  hospital: defSign(
    'hospital', '6.2', '6.2.svg',
    'Kasalxona',
    'Kasalxona yaqinida tinchlikni saqlang, tez yordam mashinalariga darhol yo‘l bering.',
    'Kasalxona hududi. Ehtiyotkorlik bilan harakatlaning.',
    'service', '6-guruh • Servis belgisi'
  ),
  auto_service: defSign(
    'auto_service', '6.4', '6.4.svg',
    'Texnik xizmat ko‘rsatish',
    'Avtomobilga texnik xizmat ko‘rsatish va ta’mirlash shoxobchasi yaqinida joylashgan.',
    'Texnik xizmat ko‘rsatish shoxobchasi.',
    'service', '6-guruh • Servis belgisi'
  ),
  rest_area: defSign(
    'rest_area', '6.11', '6.11.svg',
    'Dam olish joyi',
    'Uzoq safar davomida xavfsiz to‘xtab dam olish uchun mo‘ljallangan hudud.',
    'Dam olish joyi.',
    'service', '6-guruh • Servis belgisi'
  ),

  // === 7-GURUH: QO'SHIMCHA AXBOROT BELGILARI ===
  distance_100m: defSign(
    'distance_100m', '7.1.1', '7.1.1.svg',
    'Obyektgacha masofa',
    'Asosiy belgi ko‘rsatgan obyekt yoki cheklov ko‘rsatilgan masofadan keyin boshlanishini bildiradi.',
    'Ko‘rsatilgan masofadan keyin belgi kuchga kiradi.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
  distance_300m: defSign(
    'distance_300m', '7.2.1', '7.2.1.svg',
    'Ta’sir oralig‘i',
    'Yuqoridagi belgining amal qilish masofasi (ta’sir oralig‘i) qancha ekanligini ko‘rsatadi.',
    'Belgining ta’sir oralig‘i.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
  wet_road: defSign(
    'wet_road', '7.16', '7.16.svg',
    'Nam qoplama',
    'Asosiy belgi yomg‘ir yoki ho‘l asfalt sharoitida amal qilishini bildiradi.',
    'Nam qoplama belgisi. Yomg‘irda ehtiyot bo‘ling.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
  disabled_access: defSign(
    'disabled_access', '7.17', '7.17.svg',
    'Nogironlar uchun',
    'Maxsus ruxsatga ega nogironlar transporti uchun ajratilgan joy yoki imtiyoz.',
    'Nogironlar uchun mo‘ljallangan belgi.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),

  // === QO'SHIMCHA RASMIY O'ZBEKISTON BELGILARI (BARCHA 7 GURUH TO'LIQ) ===
  railway_no_barrier: defSign(
    'railway_no_barrier', '1.2', '1.2.svg',
    'Shlagbaumsiz temir yo‘l kesishmasi',
    'Oldinda shlagbaumsiz temir yo‘l kesishmasi bor. To‘xtab ikki tomonga qarash va poyezd yo‘qligiga ishonch hosil qilish shart.',
    'Shlagbaumsiz temir yo‘l kesishmasi. Ehtiyot bo‘ling.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  roundabout_warn: defSign(
    'roundabout_warn', '1.7', '1.7.svg',
    'Aylanma harakat bilan kesishuv',
    'Oldinda aylanma harakat tashkil etilgan chorraha yaqinlashmoqda — tezlikni pasaytiring.',
    'Oldinda aylanma harakat chorrahasi.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  steep_ascent: defSign(
    'steep_ascent', '1.14', '1.14.svg',
    'Tik balandlik',
    'Oldinda tik ko‘tarilish qismi boshlanadi. Pastroq uzatmadan foydalanib barqaror tezlikda chiqing.',
    'Oldinda tik balandlik.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  uneven_road: defSign(
    'uneven_road', '1.16', '1.16.svg',
    'Notekis yo‘l',
    'Oldinda chuqurchalar yoki sun’iy notekisliklar mavjud — tezlikni pasaytiring.',
    'Oldinda notekis yo‘l qismi.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  cyclist_crossing: defSign(
    'cyclist_crossing', '1.22', '1.22.svg',
    'Velosiped yo‘lkasi bilan kesishuv',
    'Yo‘l velosipedchilar o‘tish joyi bilan kesishadi. Velosipedchilarga yo‘l bering.',
    'Velosiped yo‘lkasi bilan kesishuv.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  animals_crossing: defSign(
    'animals_crossing', '1.24', '1.24.svg',
    'Hayvonlar haydab o‘tish joyi',
    'Yo‘lga uy hayvonlari chiqib qolishi mumkin. Tezlikni kamaytiring va ehtiyot bo‘ling.',
    'Hayvonlar chiqishi mumkin bo‘lgan hudud.',
    'warning', '1-guruh • Ogohlantiruvchi'
  ),
  side_road_cross: defSign(
    'side_road_cross', '2.3.1', '2.3.1.svg',
    'Ikkinchi darajali yo‘l bilan kesishuv',
    'Siz asosiy yo‘lda harakatlanmoqdasiz, ikki yondan ikkinchi darajali yo‘llar tutashadi.',
    'Ikkinchi darajali yo‘l bilan kesishuv. Sizda ustunlik bor.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),
  priority_over_oncoming: defSign(
    'priority_over_oncoming', '2.7', '2.7.svg',
    'Qarama-qarshi harakatlanishdan ustunlik',
    'Tor yo‘l qismida qarama-qarshi kelayotgan transportga nisbatan birinchi o‘tish huquqini beradi.',
    'Tor yo‘lda sizda ustunlik bor.',
    'priority', '2-guruh • Imtiyoz belgisi'
  ),
  no_trucks: defSign(
    'no_trucks', '3.4', '3.4.svg',
    'Yuk avtomobillari harakati taqiqlangan',
    'To‘liq vazni 3,5 tonnadan ortiq yuk avtomobillarining harakati man etiladi.',
    'Yuk avtomobillari harakati taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  no_pedestrians: defSign(
    'no_pedestrians', '3.10', '3.10.svg',
    'Piyodalar harakati taqiqlangan',
    'Ushbu yo‘l qismida piyodalarning yurishi qat’iyan taqiqlanadi.',
    'Piyodalar harakati taqiqlangan.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  end_no_overtaking: defSign(
    'end_no_overtaking', '3.21', '3.21.svg',
    'Quvib o‘tish taqiqlangan hududning oxiri',
    '3.20 «Quvib o‘tish taqiqlangan» belgisi ta’sir doirasi tugaganini bildiradi.',
    'Quvib o‘tish taqiqi tugadi.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  end_speed_limit: defSign(
    'end_speed_limit', '3.25', '3.25.svg',
    'Yuqori tezlik cheklangan hududning oxiri',
    'Avvalgi 3.24 tezlik cheklovi tugadi — umumiy YHQ tezlik qoidasiga qaytiladi.',
    'Tezlik cheklovi hududi tugadi.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  end_all_restrictions: defSign(
    'end_all_restrictions', '3.31', '3.31.svg',
    'Barcha cheklovlar hududining oxiri',
    'Avval o‘rnatilgan barcha tezlik, quvib o‘tish va to‘xtash cheklovlari bekor qilinadi.',
    'Barcha cheklovlar hududi tugadi.',
    'prohibitory', '3-guruh • Taqiqlovchi'
  ),
  straight_or_right: defSign(
    'straight_or_right', '4.1.4', '4.1.4.svg',
    'To‘g‘riga yoki o‘ngga harakatlanish',
    'Chorrahada faqat to‘g‘riga yoki o‘ngga burilishga ruxsat etiladi; chapga burilish va qayrilib olish taqiqlanadi.',
    'Faqat to‘g‘riga yoki o‘ngga harakatlaning.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  straight_or_left: defSign(
    'straight_or_left', '4.1.5', '4.1.5.svg',
    'To‘g‘riga yoki chapga harakatlanish',
    'Chorrahada faqat to‘g‘riga, chapga burilish yoki qayrilib olishga ruxsat etiladi; o‘ngga burilish taqiqlanadi.',
    'Faqat to‘g‘riga yoki chapga harakatlaning.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  keep_right: defSign(
    'keep_right', '4.2.1', '4.2.1.svg',
    'To‘siqni o‘ngdan aylanib o‘tish',
    'Ajratuvchi orolcha yoki yo‘ldagi to‘siqni faqat o‘ng tomondan aylanib o‘tish majburiy.',
    'To‘siqni o‘ng tomondan aylanib o‘ting.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  bike_path: defSign(
    'bike_path', '4.4', '4.4.svg',
    'Velosiped yo‘lkasi',
    'Faqat velosipedlar harakatlanishi uchun ajratilgan maxsus yo‘lka; avtomobillar kirishi taqiqlanadi.',
    'Velosiped yo‘lkasi.',
    'mandatory', '4-guruh • Buyuruvchi'
  ),
  end_highway: defSign(
    'end_highway', '5.2', '5.2.svg',
    'Avtomagistralning oxiri',
    'Avtomagistral (100 km/soat) rejimi tugadi — tezlikni shahar yoki umumiy yo‘l me’yoriga tushiring.',
    'Avtomagistral tugadi. Tezlikni pasaytiring.',
    'info', '5-guruh • Axborot-ishora'
  ),
  end_one_way: defSign(
    'end_one_way', '5.6', '5.6.svg',
    'Bir tomonlama harakatli yo‘lning oxiri',
    'Oldinda ikki tomonlama harakat boshlanadi — o‘ng qatorga o‘tib qarama-qarshi oqimga tayyor turing.',
    'Bir tomonlama harakat tugadi.',
    'info', '5-guruh • Axborot-ishora'
  ),
  uturn_place: defSign(
    'uturn_place', '5.11.1', '5.11.1.svg',
    'Qayrilib olish joyi',
    'Ushbu joyda xavfsiz qayrilib olishga ruxsat etiladi; chapga burilish esa taqiqlanadi.',
    'Qayrilib olish joyi.',
    'info', '5-guruh • Axborot-ishora'
  ),
  underpass: defSign(
    'underpass', '5.17.1', '5.17.1.svg',
    'Yer osti piyodalar o‘tish joyi',
    'Piyodalar uchun yer osti o‘tish joyi mavjudligini bildiradi.',
    'Yer osti piyodalar o‘tish joyi.',
    'info', '5-guruh • Axborot-ishora'
  ),
  first_aid: defSign(
    'first_aid', '6.1', '6.1.svg',
    'Birinchi tibbiy yordam punkti',
    'Yaqin atrofda shoshilinch birinchi tibbiy yordam ko‘rsatish punkti joylashgan.',
    'Birinchi tibbiy yordam punkti.',
    'service', '6-guruh • Servis belgisi'
  ),
  car_wash: defSign(
    'car_wash', '6.5', '6.5.svg',
    'Avtomobillarni yuvish joyi',
    'Transport vositalarini yuvish shoxobchasi mavjudligini ko‘rsatadi.',
    'Avtomobil yuvish shoxobchasi.',
    'service', '6-guruh • Servis belgisi'
  ),
  food_point: defSign(
    'food_point', '6.7', '6.7.svg',
    'Ovqatlanish punkti',
    'Yo‘l bo‘yida kafe yoki ovqatlanish maskani joylashganini bildiradi.',
    'Ovqatlanish punkti.',
    'service', '6-guruh • Servis belgisi'
  ),
  hotel: defSign(
    'hotel', '6.9', '6.9.svg',
    'Mehmonxona yoki motel',
    'Safar davomida tunab qolish uchun mehmonxona yoki motel borligini bildiradi.',
    'Mehmonxona.',
    'service', '6-guruh • Servis belgisi'
  ),
  direction_right: defSign(
    'direction_right', '7.3.1', '7.3.1.svg',
    'Ta’sir yo‘nalishi (o‘ngga)',
    'Asosiy yo‘l belgisi chorrahadan o‘ng tomondagi ko‘chaga taalluqli ekanini bildiradi.',
    'Belgining ta’sir yo‘nalishi o‘ngga.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
  main_road_dir: defSign(
    'main_road_dir', '7.13', '7.13.svg',
    'Asosiy yo‘lning yo‘nalishi',
    'Chorrahada asosiy yo‘l qaysi yo‘nalishda burilishini qalin chiziq bilan ko‘rsatadi.',
    'Asosiy yo‘l yo‘nalishi jadvali.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
  blind_pedestrians: defSign(
    'blind_pedestrians', '7.15', '7.15.svg',
    'Ko‘zi ojiz piyodalar',
    'Piyodalar o‘tish joyidan ko‘zi ojiz insonlar ham o‘tishini bildiradi — alohida ehtiyot bo‘ling va har doim yo‘l bering.',
    'Ko‘zi ojiz piyodalar o‘tish joyi. Alohida ehtiyot bo‘ling.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
  photo_radar: defSign(
    'photo_radar', '7.19', '7.19.svg',
    'Foto va video qayd etish (Radar)',
    'Ushbu yo‘l qismida tezlik va YHQ buzilishlari avtomatik kamera/radar orqali qayd etiladi.',
    'Diqqat, foto va video radar nazorati hududi.',
    'additional', '7-guruh • Qo‘shimcha axborot'
  ),
};

export const ALL_SIGN_TYPES: SignType[] = Object.keys(SIGN_CATALOG) as SignType[];
export const SIGNS_LIST: SignDefinition[] = ALL_SIGN_TYPES.map((t) => SIGN_CATALOG[t]);

export function getSignImagePath(type: SignType): string {
  return SIGN_CATALOG[type]?.imagePath ?? './signs/2.5.svg';
}

export function getSpeedLimitSignPath(limitKmh: number): string {
  if (limitKmh <= 20) return SIGN_CATALOG.speed_20.imagePath;
  if (limitKmh <= 30) return SIGN_CATALOG.speed_30.imagePath;
  if (limitKmh <= 50) return SIGN_CATALOG.speed_50.imagePath;
  if (limitKmh <= 60) return SIGN_CATALOG.speed_60.imagePath;
  if (limitKmh <= 70) return SIGN_CATALOG.speed_70.imagePath;
  if (limitKmh <= 90) return SIGN_CATALOG.speed_90.imagePath;
  return SIGN_CATALOG.speed_100.imagePath;
}
