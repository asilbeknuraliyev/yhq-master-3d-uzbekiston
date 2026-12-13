import { QuizQuestion, SignType } from '../types';
import { getSignImagePath } from './signs';

function q(
  id: string,
  questionUz: string,
  options: string[],
  correctIndex: number,
  explanationUz: string,
  signType?: SignType
): QuizQuestion {
  return {
    id,
    signType,
    signImage: signType ? getSignImagePath(signType) : undefined,
    questionUz,
    options,
    correctIndex,
    explanationUz,
  };
}

/**
 * Comprehensive Uzbekistan Driver's License ("Prava") YHQ Quiz Bank — 88 unique questions!
 * Covers all 7 official sign categories (with real SVG sign images from public/signs/),
 * traffic lights, YPX officer gestures, pedestrian rules, speed limits, priority,
 * overtaking, parking, emergency vehicles, railway crossings, and safe weather driving.
 */
export const QUIZ_BANK: QuizQuestion[] = [
  // ================= 1-GURUH: OGOHLANTIRUVCHI BELGILAR =================
  q(
    'q_ped_warn',
    'Qizil uchburchak ichidagi piyoda tasviri (1.20) haydovchini nimadan ogohlantiradi?',
    [
      'Oldinda piyodalar o‘tish joyi yaqinlashayotganidan',
      'Piyodalar harakati taqiqlanganidan',
      'Faqat piyodalar yo‘lkasi boshlanishidan',
      'Tezlikni 80 km/soatga oshirish mumkinligidan',
    ],
    0,
    '1.20 ogohlantiruvchi belgisi oldinda tartibga solinmagan piyodalar o‘tish joyi borligini bildiradi — tezlikni kamaytiring.',
    'pedestrian_warn'
  ),
  q(
    'q_school',
    '«Bolalar» (1.21) belgisi ko‘ringanda haydovchi qanday chora ko‘rishi shart?',
    [
      'Tezlikni 30 km/soatgacha pasaytirib, yo‘lga yugurib chiqishi mumkin bo‘lgan bolalarga hushyor bo‘lishi',
      'Odatdagi 60 km/soat tezlikda davom etishi',
      'Uzluksiz signal chalib o‘tishi',
      'Faqat tunda tezlikni pasaytirishi',
    ],
    0,
    'Maktab va bolalar muassasalari yaqinida (1.21) maksimal tezlik 30 km/soat etib belgilangan va o‘ta hushyorlik talab qilinadi.',
    'school'
  ),
  q(
    'q_dangerous_turn',
    '«Xavfli burilish» (1.11) ogohlantiruvchi belgisi nimani talab qiladi?',
    [
      'Burilishdan oldin tezlikni pasaytirib, o‘z bo‘lagida ehtiyotkorlik bilan burilishni',
      'Burilishni tezroq o‘tish uchun qarama-qarshi bo‘lakka chiqishni',
      'Burilish o‘rtasida to‘xtab turishni',
    ],
    0,
    'Xavfli burilish oldidan tezlikni kamaytirish, quvib o‘tmaslik va o‘z bo‘lagida qolish xavfsizlikni ta’minlaydi.',
    'dangerous_turn'
  ),
  q(
    'q_railway_1',
    'Shlagbaumli temir yo‘l kesishmasi (1.1) oldida qizil chiroq yonganda haydovchi nima qiladi?',
    [
      'Tezlikni oshirib shlagbaum yopilmasdan o‘tib ketadi',
      'To‘xtash chizig‘i oldida to‘liq to‘xtab, poyezd o‘tishi va shlagbaum ochilishini kutadi',
      'Qarama-qarshi bo‘lakdan aylanib o‘tadi',
    ],
    1,
    'Temir yo‘l kesishmasida qizil chiroq yonganda yoki shlagbaum tushayotganda o‘tish qat’iyan taqiqlanadi.',
    'railway_crossing'
  ),
  q(
    'q_railway_2',
    'Temir yo‘l kesishmasiga necha metr qolganda quvib o‘tish taqiqlanadi?',
    [
      'Kesishmadan oldin 100 metrdan kam masofada va kesishmaning o‘zida',
      'Faqat 10 metr qolganda',
      'Shlagbaum ochiq bo‘lsa quvib o‘tish mumkin',
    ],
    0,
    'O‘zbekiston YHQ bo‘yicha temir yo‘l kesishmasida va unga 100 metrdan kam masofa qolganda quvib o‘tish taqiqlanadi.',
    'railway_crossing'
  ),
  q(
    'q_slippery',
    '«Sirpanchiq yo‘l» (1.15) belgisi ko‘ringanda qanday boshqaruv usuli eng xavfsiz?',
    [
      'Tezlikni pasaytirish, oraliq masofani oshirish va keskin tormoz hamda burilishdan saqlanish',
      'Tezlikni oshirib tezroq o‘tib ketish',
      'Qo‘l tormozidan tez-tez foydalanish',
      'Neytral (N) uzatmada sirpanib yurish',
    ],
    0,
    'Sirpanchiq yo‘lda shinalarning asfalt bilan ilashishi keskin kamayadi, shuning uchun ravon harakatlanish zarur.',
    'slippery_road'
  ),
  q(
    'q_roadworks',
    '«Yo‘l ta’mirlash ishlari» (1.23) belgisi oldida haydovchi qanday harakatlanishi lozim?',
    [
      'Tezlikni pasaytirib, ishchilar va vaqtinchalik to‘siqlardan ehtiyotkorlik bilan o‘tish',
      'Tovush signalini uzluksiz chalib tez o‘tish',
      'Trotuar orqali aylanib o‘tish',
    ],
    0,
    'Ta’mirlash hududida yo‘l toraygan va xodimlar bo‘lishi mumkin — tezlikni pasaytiring va vaqtinchalik belgilarga bo‘ysuning.',
    'roadworks'
  ),
  q(
    'q_tl_warn',
    '1.8 «Svetofor bilan tartibga solish» belgisi nimani bildiradi?',
    [
      'Oldinda svetofor bilan tartibga solinadigan chorraha yoki o‘tish joyi borligini',
      'Svetofor ishlamayotganini',
      'Faqat yashil chiroq yonib turishini',
    ],
    0,
    '1.8 belgisi ko‘rish cheklangan yoki shahar tashqarisidagi yo‘llarda oldinda svetofor borligidan oldindan ogohlantiradi.',
    'traffic_light'
  ),
  q(
    'q_inter_warn',
    'Teng ahamiyatli yo‘llar kesishuvi (1.6) belgisidan keyingi chorrahada kimga yo‘l beriladi?',
    [
      'Chap tomondan kelayotgan transportga',
      'O‘ng tomondan yaqinlashayotgan transport vositasiga',
      'Katta yuk mashinalariga',
      'Tezroq kelayotgan avtomobilga',
    ],
    1,
    'Teng ahamiyatli tartibga solinmagan chorrahada «O‘ng qo‘l qoidasi» amal qiladi — o‘ngdan kelayotganga yo‘l beriladi.',
    'intersection_warn'
  ),
  q(
    'q_steep_descent',
    '«Tik nishablik» (1.13) belgisida qaysi harakat eng xavfsiz hisoblanadi?',
    [
      'Past uzatmaga o‘tib dvigatel bilan tormozlash va tezlikni nazorat qilish',
      'Uzatmani neytral (N) holatga qo‘yib tez tushish',
      'Dvigatelni o‘chirib harakatlanish',
    ],
    0,
    'Tik nishablikda neytral uzatmada tushish tormoz qizib ketishiga olib keladi — dvigatel bilan tormozlash xavfsizdir.',
    'steep_descent'
  ),

  // ================= 2-GURUH: IMTIYOZ BELGILARI =================
  q(
    'q_main_road',
    'Sariq romb shaklidagi «Asosiy yo‘l» (2.1) belgisi haydovchiga qanday huquq beradi?',
    [
      'Tartibga solinmagan chorrahada birinchi bo‘lib o‘tish imtiyozini',
      'Tezlik chekloviga amal qilmaslik huquqini',
      'Qizil chiroqda ham to‘xtamasdan o‘tish huquqini',
    ],
    0,
    '2.1 «Asosiy yo‘l» belgisi tartibga solinmagan chorrahalarda ikkinchi darajali yo‘ldagi transportlarga nisbatan ustuvorlik beradi.',
    'main_road'
  ),
  q(
    'q_end_main',
    'Chizib tashlangan sariq romb (2.2) belgisi nimani anglatadi?',
    [
      'Asosiy yo‘l imtiyozining tugashini',
      'Yo‘lning butunlay yopilishini',
      'Barcha cheklovlar bekor qilinganini',
    ],
    0,
    '2.2 belgisi asosiy yo‘l tugaganini bildiradi — keyingi chorrahada boshqa imtiyoz belgilariga yoki o‘ng qo‘l qoidasiga qarang.',
    'end_main_road'
  ),
  q(
    'q_give_way',
    'Teskari uchburchak «Yo‘l bering» (2.4) belgisi oldida haydovchi nima qilishi kerak?',
    [
      'Asosiy yo‘lda harakatlanayotgan transport vositalariga yo‘l berishi (kerak bo‘lsa to‘xtashi)',
      'Yo‘l bo‘sh bo‘lsa ham majburan 5 soniya to‘xtab turishi',
      'Birinchi bo‘lib o‘tib ketishi',
    ],
    0,
    '2.4 «Yo‘l bering» belgisi asosiy yo‘ldagi transportga xalaqit bermasdan yo‘l berishni talab qiladi.',
    'give_way'
  ),
  q(
    'q_stop',
    '«STOP» (2.5) belgisi oldida yo‘lda hech kim bo‘lmasa ham haydovchi nima qilishi shart?',
    [
      'Tezlikni biroz pasaytirib to‘xtamasdan o‘tib ketishi',
      'Oq to‘xtash chizig‘i oldida g‘ildiraklarni to‘liq to‘xtatib, atrofni kuzatishi',
      'Signal chalib davom etishi',
    ],
    1,
    '2.5 STOP belgisida yo‘l bo‘sh bo‘lsa ham to‘xtash chizig‘i oldida to‘liq to‘xtash majburiydir.',
    'stop'
  ),
  q(
    'q_oncoming_prio',
    '2.6 «Ro‘para harakatning ustunligi» belgisi nimani talab qiladi?',
    [
      'Yo‘lning toraygan qismida qarama-qarshi kelayotgan transport vositasiga yo‘l berishni',
      'Siz birinchi bo‘lib o‘tish huquqiga ega ekanligingizni',
      'Qarama-qarshi yo‘nalishda harakatlanishni',
    ],
    0,
    '2.6 belgisida qizil strelka sizning yo‘nalishingizda to‘siq borligini bildiradi — ro‘paradan kelayotgan transportga yo‘l bering.',
    'oncoming_priority'
  ),

  // ================= 3-GURUH: TAQIQLOVCHI BELGILAR =================
  q(
    'q_no_entry',
    'Qizil doira ichidagi oq to‘g‘ri burchak («Kirpich» 3.1) nimani bildiradi?',
    [
      'To‘xtash taqiqlangan',
      'Ushbu yo‘nalishga barcha transport vositalarining kirishi taqiqlangan',
      'Faqat yuk mashinalari kirishi mumkin',
      'Piyodalar o‘tish joyi',
    ],
    1,
    '3.1 «Kirish taqiqlangan» belgisi odatda bir tomonlama ko‘chaning qarama-qarshi kirishiga qo‘yiladi — kirish qat’iyan man etiladi.',
    'no_entry'
  ),
  q(
    'q_no_driving',
    'Oq fonda qizil hoshiyali bo‘sh doira (3.2) belgisi nimani anglatadi?',
    [
      'Barcha transport vositalarining harakatlanishi taqiqlangan',
      'Tezlik cheklovi bekor qilingan',
      'Avtoturargoh hududi',
    ],
    0,
    '3.2 belgisi ikki tomondan ham barcha transport vositalari harakatini taqiqlaydi (istisno transportlardan tashqari).',
    'no_driving'
  ),
  q(
    'q_no_right',
    '3.18.1 «O‘ngga burilish taqiqlangan» belgisi chorrahada qaysi yo‘nalishlarga ruxsat beradi?',
    [
      'To‘g‘riga, chapga va qayrilib olishga (boshqa cheklov bo‘lmasa)',
      'Faqat o‘ngga burilishga',
      'Barcha yo‘nalishlarni taqiqlaydi',
    ],
    0,
    '3.18.1 faqat o‘ngga burilishni taqiqlaydi; to‘g‘riga, chapga va qayrilib olishga ruxsat saqlanadi.',
    'no_right_turn'
  ),
  q(
    'q_no_left',
    '3.18.2 «Chapga burilish taqiqlangan» belgisi qayrilib olishni (U-turn) ham taqiqlaydimi?',
    [
      'Ha, ikkalasini ham taqiqlaydi',
      'Yo‘q, faqat chapga burilishni taqiqlaydi — qayrilib olishga ruxsat etiladi',
      'Faqat o‘ngga burilishni taqiqlaydi',
    ],
    1,
    'O‘zbekiston YHQ bo‘yicha 3.18.2 faqat chapga burilishni taqiqlaydi, orqaga qayrilib olishni taqiqlamaydi.',
    'no_left_turn'
  ),
  q(
    'q_no_uturn',
    '3.19 «Qayrilib olish taqiqlangan» belgisi chapga burilishni taqiqlaydimi?',
    [
      'Ha, chapga burilish ham taqiqlanadi',
      'Yo‘q, faqat qayrilib olish taqiqlanadi — chapga burilish mumkin',
      'Faqat to‘g‘riga yurish mumkin',
    ],
    1,
    '3.19 belgisi faqat qayrilib olishni (U-turn) man etadi, chapga burilishga ruxsat saqlanadi.',
    'no_uturn'
  ),
  q(
    'q_no_overtaking',
    '3.20 «Quvib o‘tish taqiqlangan» hududida haydovchi qanday harakatlanishi kerak?',
    [
      'Oldindagi avtomobillarni quvib o‘tmasdan o‘z bo‘lagida harakatlanishi',
      'Faqat chap bo‘lakda yurishi',
      'Tezlikni 20 km/soatgacha tushirishi',
    ],
    0,
    '3.20 belgisi ta’sir zonasida barcha avtomobillarni quvib o‘tish qat’iyan man etiladi (30 km/soatdan sekin maxsus transportlardan tashqari).',
    'no_overtaking'
  ),
  q(
    'q_speed_20',
    '«20» (3.24) belgisi qaysi hududlarda qo‘llaniladi va nimani anglatadi?',
    [
      'Turar-joy dahalari va tor ko‘chalarda maksimal 20 km/soat tezlik cheklovini',
      'Kamida 20 km/soat tezlikda yurish majburiyatini',
      '20 metrdan keyin to‘xtashni',
    ],
    0,
    'Qizil hoshiyali doira ichidagi 20 raqami maksimal tezlik 20 km/soatdan oshmasligini talab qiladi.',
    'speed_20'
  ),
  q(
    'q_speed_30',
    '«30» (3.24) tezlik cheklovi belgisi hududida ruxsat etilgan maksimal tezlik qancha?',
    ['30 km/soat', '50 km/soat', '60 km/soat', '40 km/soat'],
    0,
    '3.24 belgisi ko‘rsatilgan raqamdan (30 km/soat) yuqori tezlikda harakatlanishni taqiqlaydi.',
    'speed_30'
  ),
  q(
    'q_speed_50',
    'Shahar markaziy ko‘chasida «50» (3.24) belgisi o‘rnatilgan bo‘lsa qanday tezlikda yurish kerak?',
    [
      'Kamida 50 km/soat tezlikda',
      'Soatiga 50 kilometrdan oshirmasdan',
      'Faqat kechasi 50 km/soatdan oshirmasdan',
    ],
    1,
    '50 tezlik cheklovi belgisi kunning istalgan vaqtida 50 km/soatdan oshirmaslikni talab qiladi.',
    'speed_50'
  ),
  q(
    'q_speed_60',
    'O‘zbekiston shaharlari va aholi punktlarida boshqa belgi bo‘lmasa umumiy maksimal tezlik qancha?',
    ['50 km/soat', '60 km/soat', '70 km/soat', '80 km/soat'],
    1,
    'O‘zbekiston Respublikasi YHQ ga ko‘ra aholi punktlarida (shaharlarda) umumiy maksimal tezlik 60 km/soat etib belgilangan.',
    'speed_60'
  ),
  q(
    'q_speed_70',
    '«70» (3.24) belgisi o‘rnatilgan keng shohko‘chada maksimal ruxsat etilgan tezlik qancha?',
    ['60 km/soat', '70 km/soat', '90 km/soat'],
    1,
    '3.24 «70» belgisi ushbu yo‘l qismida 70 km/soatgacha harakatlanishga ruxsat beradi.',
    'speed_70'
  ),
  q(
    'q_speed_90',
    '«90» (3.24) belgisi nimani bildiradi?',
    [
      'Maksimal ruxsat etilgan tezlik 90 km/soat ekanligini',
      '90 metrdan keyin chorraha borligini',
      'Minimal tezlik 90 km/soat ekanligini',
    ],
    0,
    'Qizil hoshiyali 90 belgisi ushbu uchastkada 90 km/soatdan oshirmaslikni buyuradi.',
    'speed_90'
  ),
  q(
    'q_speed_100',
    'O‘zbekiston YHQ bo‘yicha yengil avtomobillar aholi punktidan tashqaridagi yo‘llarda ko‘pi bilan qancha tezlikda yurishi mumkin?',
    ['80 km/soat', '100 km/soat', '130 km/soat', '120 km/soat'],
    1,
    'Aholi punktlaridan tashqari yo‘llarda yengil avtomobillar uchun maksimal ruxsat etilgan tezlik 100 km/soat.',
    'speed_100'
  ),
  q(
    'q_no_horn',
    '3.26 «Tovush signali taqiqlangan» belgisi hududida qaysi holatda signal chalishga ruxsat beriladi?',
    [
      'Faqat yo‘l-transport hodisasining (YTH) oldini olish uchun zarur bo‘lganda',
      'Oldindagi mashinani shoshirish uchun',
      'Tanishlarga salom berish uchun',
    ],
    0,
    '3.26 hududida tovush signalidan faqat muqarrar YTH ning oldini olish maqsadidagina foydalanish mumkin.',
    'no_horn'
  ),
  q(
    'q_no_stopping',
    'Ko‘k fonda qizil X chiziqli 3.27 belgisi nimani taqiqlaydi?',
    [
      'Transport vositasini hatto qisqa muddatga ham to‘xtatish va to‘xtab turishni',
      'Faqat uzoq muddatli to‘xtab turishni',
      'Chapga burilishni',
    ],
    0,
    '3.27 «To‘xtash taqiqlangan» belgisi yo‘lovchi tushirish yoki yuk ortish uchun ham to‘xtashni man etadi.',
    'no_stopping'
  ),
  q(
    'q_no_parking',
    'Bitta qizil qiya chiziqli ko‘k doira (3.28) 3.27 belgisidan nimasi bilan farq qiladi?',
    [
      '3.28 uzoq to‘xtab turishni taqiqlaydi, lekin yo‘lovchi tushirish/chiqarish uchun qisqa to‘xtashga ruxsat beradi',
      'Hech qanday farqi yo‘q',
      '3.28 faqat yuk mashinalariga tegishli',
    ],
    0,
    '3.28 «To‘xtab turish taqiqlangan» — 5 daqiqagacha (yoki yo‘lovchi/yuk tushirish uchun) qisqa to‘xtashga ruxsat beradi.',
    'no_parking'
  ),

  // ================= 4-GURUH: BUYURUVCHI BELGILAR =================
  q(
    'q_straight_only',
    'Ko‘k doira ichidagi tepaga yo‘nalgan oq strelka (4.1.1) nimani buyuradi?',
    [
      'Chorrahada faqat to‘g‘riga harakatlanishni',
      'Bir tomonlama ko‘cha boshlanishini',
      'Orqaga qayrilishga ruxsat berilishini',
    ],
    0,
    '4.1.1 buyuruvchi belgisi chorrahada o‘ngga, chapga burilish va qayrilishni taqiqlab, faqat to‘g‘riga yurishni buyuradi.',
    'straight_only'
  ),
  q(
    'q_turn_right',
    'Ko‘k doira ichidagi o‘ngga strelka (4.1.2) oldida haydovchi nima qilishi shart?',
    [
      'O‘ng burilish chirog‘ini (E) yoqib, faqat o‘ngga burilishi',
      'To‘g‘riga harakatni davom ettirishi',
      'O‘ngga burilmasligi',
    ],
    0,
    '4.1.2 buyuruvchi belgisi faqat o‘ngga burilishni majburiy qiladi; burilishdan oldin o‘ng povorotnik yoqiladi.',
    'turn_right'
  ),
  q(
    'q_turn_left',
    '4.1.3 «Faqat chapga harakatlanish» belgisi orqaga qayrilib olishga ruxsat beradimi?',
    [
      'Ha, chapga burilishga ruxsat beruvchi buyuruvchi belgi qayrilib olishga ham ruxsat beradi',
      'Yo‘q, qayrilib olish qat’iyan taqiqlanadi',
      'Faqat o‘ngga burilish mumkin',
    ],
    0,
    'YHQ qoidasiga ko‘ra 4.1.3 belgisi chapga burilish bilan birga qayrilib olishga ham ruxsat beradi.',
    'turn_left'
  ),
  q(
    'q_roundabout_dir',
    '«Aylanma harakat» (4.3) chorrahasiga kirganda qaysi yo‘nalishda harakatlaniladi?',
    [
      'Soat miliga teskari yo‘nalishda',
      'Soat mili bo‘ylab',
      'Istalgan qisqa yo‘nalishda',
    ],
    0,
    '4.3 aylanma harakat chorrahasida harakat faqat strelkalar bo‘ylab — soat miliga teskari amalga oshiriladi.',
    'roundabout'
  ),
  q(
    'q_roundabout_exit',
    'Aylanma harakatli chorrahadan (4.3) chiqishda qaysi burilish chirog‘ini yoqish majburiy?',
    [
      'Chap burilish chirog‘ini (Q)',
      'O‘ng burilish chirog‘ini (E)',
      'Avariya chiroqlarini (X)',
      'Chiroq yoqish shart emas',
    ],
    1,
    'Aylanma harakatdan chiqayotganda har doim o‘ng burilish chirog‘i (E) yoqiladi va o‘ng chekka bo‘lakdan chiqiladi.',
    'roundabout'
  ),
  q(
    'q_roundabout_prio',
    'O‘zbekiston YHQ ga ko‘ra aylanma harakat chorrahasida ustuvorlik kimga tegishli (boshqa belgi bo‘lmasa)?',
    [
      'Aylanma yo‘l ichida harakatlanayotgan transport vositalariga',
      'Aylanmaga yangi kirib kelayotganlarga',
      'Katta tezlikda kelayotganlarga',
    ],
    0,
    'YHQ ning amaldagi qoidalariga muvofiq aylanma harakat chorrahasida aylanma ichida yurayotgan transportlar ustunlikka ega.',
    'roundabout'
  ),
  q(
    'q_ped_path',
    'Ko‘k doira ichidagi piyoda belgisi (4.5) qaysi hududni bildiradi?',
    [
      'Faqat piyodalar harakatlanishi uchun mo‘ljallangan yo‘lkani (avtomobil kirishi man etiladi)',
      'Avtomobil o‘tish joyini',
      'Avtoturargohni',
    ],
    0,
    '4.5 «Piyodalar yo‘lkasi» buyuruvchi belgisi bo‘lib, u yerga avtomobillar kirishi taqiqlanadi.',
    'pedestrian_path'
  ),
  q(
    'q_min_speed',
    'Ko‘k doira ichidagi oq «50» (4.6) belgisi nimani anglatadi?',
    [
      '50 km/soatdan tez yurish taqiqlanganini',
      '50 km/soatdan kam bo‘lmagan (minimal) tezlikda harakatlanish majburiyligini',
      '50 metrdan keyin to‘xtashni',
    ],
    1,
    'Ko‘k doira ichidagi raqam (4.6) minimal tezlik chegarasini belgilaydi — bundan sekin yurish oqimga xalaqit beradi.',
    'min_speed_50'
  ),

  // ================= 5-GURUH: AXBOROT-ISHORA BELGILARI =================
  q(
    'q_highway_rules',
    '«Avtomagistral» (5.1) belgisi ta’sirida qaysi harakat qat’iyan taqiqlanadi?',
    [
      'Orqaga yurish, qayrilish va ajratilmagan joyda to‘xtash',
      '90 km/soat tezlikda yurish',
      'O‘ng bo‘lakda harakatlanish',
      'Faralarni yoqib yurish',
    ],
    0,
    'Avtomagistralda orqaga yurish, texnologik uzilishlarda qayrilish va maxsus maydonchadan tashqarida to‘xtash taqiqlanadi.',
    'highway'
  ),
  q(
    'q_highway_speed',
    '5.1 «Avtomagistral» belgisida yengil avtomobillar uchun maksimal tezlik qancha?',
    ['60 km/soat', '80 km/soat', '100 km/soat'],
    2,
    'O‘zbekiston YHQ da avtomagistral va aholi punktidan tashqari yo‘llarda yengil mashinalar maksimal 100 km/soat yuradi.',
    'highway'
  ),
  q(
    'q_one_way',
    '«Bir tomonlama harakat» (5.5) ko‘chasida qaysi harakat man etiladi?',
    [
      'Qarama-qarshi yo‘nalishda qayrilib harakatlanish',
      'Chap bo‘lakka o‘tish',
      'O‘ng tomonda ruxsat etilgan joyda to‘xtash',
    ],
    0,
    '5.5 belgisi bo‘lgan ko‘chada barcha bo‘laklar faqat bir yo‘nalishda harakatlanadi — qarama-qarshi yurish og‘ir qoidabuzarlikdir.',
    'one_way'
  ),
  q(
    'q_bus_lane',
    '«Avtobus yo‘lagi» (5.9) belgisi bo‘lgan maxsus «A» bo‘lakda kimlar harakatlanishi mumkin?',
    [
      'Faqat yo‘nalishli jamoat transporti (avtobuslar) va maxsus ruxsatli xizmat mashinalari',
      'Barcha yengil avtomobillar',
      'Faqat yuk mashinalari',
    ],
    0,
    '5.9 belgisi bilan ajratilgan jamoat transporti bo‘lagiga yengil avtomobillar kirishi taqiqlanadi (burilishda uzuq chiziqdan tashqari).',
    'bus_lane'
  ),
  q(
    'q_ped_516',
    '5.16 «Piyodalar o‘tish joyi» belgisida piyoda zebraga qadam qo‘yganda haydovchi nima qiladi?',
    [
      'Oq to‘xtash chizig‘i oldida to‘xtab, piyoda yo‘lni to‘liq kesib o‘tguncha kutadi',
      'Tezlikni oshirib piyodadan oldin o‘tib ketadi',
      'Signal chalib piyodani to‘xtatadi',
    ],
    0,
    'YHQ 109-bandi: Piyodalar o‘tish joyida piyoda mutlaq ustunlikka ega — to‘xtash chizig‘i oldida to‘xtab yo‘l bering.',
    'pedestrian'
  ),
  q(
    'q_parking_515',
    'Ko‘k kvadrat ichidagi oq «P» (5.15) belgisi nimani bildiradi?',
    [
      'Ruxsat etilgan avtoturargoh (parkovka) joyini',
      'Piyodalar hududini',
      'To‘xtash taqiqlangan joyni',
    ],
    0,
    '5.15 «P» belgisi avtomobillarni qonuniy to‘xtatish va parkovka qilish uchun ajratilgan hududni bildiradi.',
    'parking'
  ),
  q(
    'q_residential_speed',
    '5.38 «Turar-joy dahasi» hududida maksimal tezlik qancha va kim ustuvorlikka ega?',
    [
      '20 km/soat; piyodalar butun hovli va yo‘l qismida ustuvorlikka ega',
      '50 km/soat; avtomobillar ustuvorlikka ega',
      '40 km/soat; faqat trotuarda piyoda yuradi',
    ],
    0,
    'Turar-joy dahasida (5.38) maksimal tezlik 20 km/soat, piyodalar yo‘lning qatnov qismida ham ustunlikka ega.',
    'residential_zone'
  ),

  // ================= 6-GURUH: SERVIS BELGILARI =================
  q(
    'q_gas_station',
    '6.3 servis belgisi nimani bildiradi?',
    [
      'Yonilg‘i quyish / elektr zaryadlash shoxobchasi (AYOQSH)',
      'Kasalxona',
      'Avtomobil yuvish shoxobchasi',
    ],
    0,
    '6.3 servis belgisi yaqin atrofda yonilg‘i quyish shoxobchasi (AYOQSH) mavjudligini bildiradi.',
    'gas_station'
  ),
  q(
    'q_hospital',
    '6.2 «Kasalxona» servis belgisi yaqinida haydovchi nimaga alohida e’tibor berishi kerak?',
    [
      'Ortiqcha shovqin va tovush signalidan tiyilish hamda tez yordam mashinalariga yo‘l berishga',
      'Tezlikni 90 km/soatga oshirishga',
      'Kasalxona darvozasi oldida mashinani qoldirishga',
    ],
    0,
    'Kasalxona hududida sokinlikni saqlash va kirib-chiqayotgan tez yordam mashinalariga darhol yo‘l berish zarur.',
    'hospital'
  ),
  q(
    'q_auto_service',
    'Kalit tasviri tushirilgan 6.4 servis belgisi nimani ko‘rsatadi?',
    [
      'Avtomobillarga texnik xizmat ko‘rsatish va ta’mirlash ustaxonasini',
      'Yo‘l ta’mirlash ishlarini',
      'Dam olish maskanini',
    ],
    0,
    '6.4 belgisi haydovchiga yaqin masofada texnik xizmat ko‘rsatish (STO) borligini bildiradi.',
    'auto_service'
  ),
  q(
    'q_rest_area',
    'Daraxt va stol tasvirli 6.11 servis belgisi nimani anglatadi?',
    [
      'Uzoq safarda to‘xtab dam olish uchun ajratilgan xavfsiz joyni',
      'O‘rmon yong‘ini xavfini',
      'To‘xtash taqiqlangan hududni',
    ],
    0,
    '6.11 belgisi shahar tashqarisidagi yo‘llarda xavfsiz dam olish maydonchasi mavjudligini bildiradi.',
    'rest_area'
  ),

  // ================= 7-GURUH: QO'SHIMCHA AXBOROT BELGILARI =================
  q(
    'q_dist_100',
    '7.1.1 qo‘shimcha axborot taxtachasi (masalan «300 m») asosiy belgi ostida nimani bildiradi?',
    [
      'Asosiy belgi ko‘rsatgan obyekt yoki cheklovgacha bo‘lgan masofani',
      'Belgining ta’sir uzunligini',
      'Avtomobilning ruxsat etilgan og‘irligini',
    ],
    0,
    '7.1.1 taxtachasi (yon strelkasiz raqam) asosiy belgidan xavfli uchastka yoki obyektgacha qolgan masofani bildiradi.',
    'distance_100m'
  ),
  q(
    'q_dist_300',
    'Yon tomonida ikkita tepaga yo‘nalgan strelkali 7.2.1 taxtachasi nimani bildiradi?',
    [
      'Yuqoridagi belgining amal qilish masofasini (ta’sir oralig‘ini)',
      'Obyektgacha bo‘lgan masofani',
      'Yo‘lning kengligini',
    ],
    0,
    '7.2.1 (ikkita yuqoriga strelka bilan) yuqoridagi belgi aynan qancha masofa davomida kuchda bo‘lishini ko‘rsatadi.',
    'distance_300m'
  ),
  q(
    'q_wet_road',
    'Bulut va yomg‘ir tasvirli 7.16 «Nam qoplama» taxtachasi qachon amal qiladi?',
    [
      'Yo‘l qoplamasi ho‘l bo‘lgan (yomg‘ir, erigan qor) sharoitlarda asosiy belgi kuchga kiradi',
      'Faqat quyoshli issiq havoda',
      'Faqat tungi vaqtda',
    ],
    0,
    '7.16 taxtachasi bilan birga o‘rnatilgan tezlik yoki cheklov belgisi asfalt nam bo‘lganda amal qiladi.',
    'wet_road'
  ),
  q(
    'q_disabled',
    '7.17 «Nogironlar» qo‘shimcha belgisi o‘rnatilgan parkovka joyiga kimlar qo‘yishi mumkin?',
    [
      'Faqat «Nogiron haydovchi» taniqlik belgisiga ega maxsus ruxsatli transport vositalari',
      'Bo‘sh bo‘lsa istalgan yengil mashina',
      'Faqat taksi mashinalari',
    ],
    0,
    '7.17 belgisi bilan ajratilgan joylarga oddiy avtomobillarni qo‘yish qat’iyan taqiqlanadi va jarimaga sabab bo‘ladi.',
    'disabled_access'
  ),

  // ================= SVETOFOR VA YPX TARTIBGA SOLUVCHI =================
  q(
    'q_tl_yellow',
    'Svetoforning sariq chirog‘i yonganda haydovchi qanday harakat qilishi kerak?',
    [
      'Harakatni taqiqlaydi — keskin tormozsiz to‘xtash imkoni bo‘lsa, stop-liniya oldida to‘xtash',
      'Gazni bosib chorrahadan tez o‘tib ketish',
      'Darhol orqaga yurish',
    ],
    0,
    'Sariq chiroq harakatni taqiqlaydi; faqat keskin tormoz bermasdan to‘xtashning iloji bo‘lmagandagina chorrahadan chiqish mumkin.',
    'traffic_light'
  ),
  q(
    'q_tl_red_yellow',
    'Svetoforning qizil va sariq chiroqlari bir vaqtda yonganda bu nimani bildiradi?',
    [
      'Harakat hali taqiqlangan, tez orada yashil chiroq yonishi haqida ogohlantiradi',
      'Darhol yurishga ruxsat beriladi',
      'Svetofor buzilganini bildiradi',
    ],
    0,
    'Qizil + sariq birga yonishi harakatni taqiqlaydi — faqat yashil chiroq to‘liq yongandan keyingina harakat boshlanadi.',
    'traffic_light'
  ),
  q(
    'q_tl_flash_green',
    'Svetoforning yashil chirog‘i miltillay boshlasa bu nimani anglatadi?',
    [
      'Harakatga ruxsat saqlanadi, ammo tez orada taqiqlovchi chiroq (sariq/qizil) yonishi haqida ogohlantiradi',
      'Darhol chorraha o‘rtasida to‘xtash kerak',
      'Burilish taqiqlanganini bildiradi',
    ],
    0,
    'Miltillovchi yashil ruxsat etuvchi fazaning tugayotganini bildiradi — to‘xtashga tayyorlaning.',
    'traffic_light'
  ),
  q(
    'q_tl_flash_yellow',
    'Svetoforda faqat sariq chiroq uzluksiz miltillab tursa chorraha qanday hisoblanadi?',
    [
      'Tartibga solinmagan chorraha — imtiyoz belgilari va o‘ng qo‘l qoidasi bo‘yicha o‘tiladi',
      'Harakat butunlay yopilgan',
      'Barcha yo‘nalishda to‘xtash majburiy',
    ],
    0,
    'Miltillovchi sariq chiroq chorraha tartibga solinmaganligini bildiradi; imtiyoz belgilari (2.1, 2.4) kuchga kiradi.',
    'traffic_light'
  ),
  q(
    'q_tl_arrow',
    'Asosiy qizil chiroq bilan birga qo‘shimcha o‘ngga yashil strelka yonganda haydovchi nima qiladi?',
    [
      'Boshqa yo‘nalishlardan kelayotgan transportlarga yo‘l berib, o‘ngga burilishi mumkin',
      'Ustuvorlik bilan to‘xtamasdan o‘ngga buriladi',
      'To‘g‘riga ham yurishi mumkin',
    ],
    0,
    'Asosiy qizil + yashil qo‘shimcha strelkada burilish mumkin, lekin asosiy yashilda yurayotgan barcha transportlarga yo‘l berish shart.',
    'traffic_light'
  ),
  q(
    'q_officer_up',
    'YPX tartibga soluvchisi tayoqchasini (jezlini) yuqoriga ko‘targanda bu nimani anglatadi?',
    [
      'Barcha yo‘nalishdagi transport vositalari va piyodalar harakati taqiqlanadi (TO‘XTANG)',
      'Faqat to‘g‘riga yurishga ruxsat beriladi',
      'O‘ngga burilishga ruxsat beriladi',
    ],
    0,
    'Tartibga soluvchining qo‘li yuqoriga ko‘tarilganda barcha qatnashchilar harakatni to‘xtatishi shart.',
  ),
  q(
    'q_officer_chest',
    'YPX tartibga soluvchisi sizga ko‘kragi yoki orqasi bilan (qo‘llari yoniga yoki pastga) qarab tursa nima qilasiz?',
    [
      'To‘xtash chizig‘i oldida to‘xtaysiz — harakat taqiqlangan',
      'To‘g‘riga harakatni davom ettirasiz',
      'Faqat chapga burilasiz',
    ],
    0,
    '«Ko‘krak va orqa — devor»: tartibga soluvchining ko‘krak va orqa tomonidan harakatlanish qat’iyan taqiqlanadi.',
  ),
  q(
    'q_officer_side',
    'YPX tartibga soluvchisi sizga yon tomoni bilan (qo‘llari yoniga yozilgan yoki tushirilgan) tursa qayerga yurish mumkin?',
    [
      'To‘g‘riga va o‘ngga harakatlanishga ruxsat beriladi',
      'Faqat chapga burilishga',
      'Harakat butunlay taqiqlangan',
    ],
    0,
    'Tartibga soluvchi yon tomoni bilan turganda avtomobillar to‘g‘riga va o‘ngga yurishi mumkin.',
  ),
  q(
    'q_officer_priority',
    'Agar YPX tartibga soluvchining ishorasi svetofor chirog‘iga zid kelsa, haydovchi nimaga amal qiladi?',
    [
      'YPX tartibga soluvchining ishorasiga (u svetofor va belgilardan ustun turadi)',
      'Svetofor chirog‘iga',
      'Yo‘l belgilariga',
    ],
    0,
    'O‘zbekiston YHQ 38-bandi: Tartibga soluvchining ishoralari svetofor chiroqlari va barcha yo‘l belgilaridan ustundir.',
  ),

  // ================= YO'L CHIZIQLARI VA MANEVRLAR =================
  q(
    'q_solid_11',
    'Yo‘l o‘rtasidagi 1.1 uzluksiz oq chiziqni kesib o‘tish mumkinmi?',
    [
      'Yo‘q, 1.1 uzluksiz chiziqni bosish va kesib o‘tish qat’iyan taqiqlanadi',
      'Ha, oldindagi mashina sekin yursa quvib o‘tish mumkin',
      'Faqat kechasi mumkin',
    ],
    0,
    '1.1 uzluksiz chiziq qarama-qarshi yo‘nalishlarni ajratadi — uni kesib o‘tish og‘ir qoidabuzarlik hisoblanadi.',
  ),
  q(
    'q_double_solid_13',
    '1.3 qo‘shaloq uzluksiz chiziq qanday yo‘llarga chiziladi?',
    [
      'To‘rt va undan ortiq harakat bo‘lagiga ega ikki tomonlama yo‘llarga',
      'Tor bir tomonlama ko‘chalarga',
      'Faqat avtoturargohlarga',
    ],
    0,
    '1.3 qo‘shaloq uzluksiz chiziq 4 va undan ko‘p bo‘lakli yo‘llarda qarama-qarshi oqimlarni ajratadi; kesib o‘tish man etiladi.',
  ),
  q(
    'q_dashed_15',
    '1.5 uzuq-uzuq oq chiziq nimaga ruxsat beradi?',
    [
      'Xavfsizlikni ta’minlab, burilish chirog‘ini yoqqan holda qator almashish va quvib o‘tishga',
      'Faqat to‘xtashga',
      'Hech qanday kesib o‘tishga ruxsat bermaydi',
    ],
    0,
    '1.5 uzuq-uzuq chiziqni xavfsizlikni tekshirib va povorotnik yoqib kesib o‘tishga ruxsat etiladi.',
  ),
  q(
    'q_turn_signal_timing',
    'Burilish yoki qator o‘zgartirish chirog‘i (povorotnik) qachon yoqilishi kerak?',
    [
      'Manevrni boshlashdan oldindan (boshqa haydovchilarni ogohlantirish uchun) va manevr tugagach o‘chiriladi',
      'Burilib bo‘lgandan keyin',
      'Faqat orqada mashina bo‘lsagina',
    ],
    0,
    'YHQ 53-bandi: Burilish chirog‘i har doim manevr boshlanishidan oldin yoqilishi va tugashi bilan darhol o‘chirilishi shart.',
  ),
  q(
    'q_turn_lane',
    'O‘ngga burilishdan oldin haydovchi qaysi bo‘lakni egallashi shart?',
    [
      'Oldindan yo‘lning eng o‘ng chekka bo‘lagini',
      'Eng chap bo‘lakni',
      'Istalgan bo‘lakdan burilish mumkin',
    ],
    0,
    'O‘ngga burilishdan oldin oldindan tegishli o‘ng chekka holatni egallash majburiy (boshqa belgi bo‘lmasa).',
    'turn_right'
  ),
  q(
    'q_reverse_forbidden',
    'Quyidagi qaysi joyda orqaga harakatlanish (R) qat’iyan taqiqlanadi?',
    [
      'Chorrahalarda, piyodalar o‘tish joylarida, ko‘priklarda va avtomagistrallarda',
      'Keng avtoturargoh ichida',
      'Hovlida parkovka paytida',
    ],
    0,
    'Chorraha, zebra o‘tish joyi, tunnel, ko‘prik, temir yo‘l kesishmasi va avtomagistralda orqaga yurish qat’iyan taqiqlangan.',
  ),
  q(
    'q_overtake_ped',
    'Piyodalar o‘tish joyida oldindagi avtomobil sekinlashsa yoki to‘xtasa nima qilasiz?',
    [
      'Siz ham darhol tezlikni pasaytirib to‘xtaysiz — zebrada piyoda bo‘lishi mumkin',
      'Yon bo‘lakdan uni tezda quvib o‘tasiz',
      'Signal chalib harakatni davom ettirasiz',
    ],
    0,
    'Eng xavfli vaziyatlardan biri: qo‘shni qatordagi mashina to‘xtaganda uning oldidan piyoda chiqishi mumkin — albatta to‘xtang!',
    'pedestrian'
  ),
  q(
    'q_overtake_forbidden_places',
    'Quyidagi qaysi joyda quvib o‘tish taqiqlanadi?',
    [
      'Tartibga solinadigan chorrahalarda, piyodalar o‘tish joylarida va ko‘rish cheklangan burilishlarda',
      'To‘g‘ri keng ikki bo‘lakli ko‘chada 1.5 chiziq bo‘ylab',
      'Barcha avtomagistrallarda',
    ],
    0,
    'Chorraha, zebra, temir yo‘l kesishmasi, ko‘prik va ko‘rinish cheklangan ko‘tarilish/burilishlarda quvib o‘tish taqiqlanadi.',
    'no_overtaking'
  ),

  // ================= TO'XTASH VA PARKOVKA QOIDALARI =================
  q(
    'q_park_crosswalk',
    'Piyodalar o‘tish joyidan (zebradan) oldin kamida necha metr masofada to‘xtash taqiqlanadi?',
    ['5 metrdan kam masofada', '1 metr masofada', 'Zebra ustida qisqa to‘xtash mumkin'],
    0,
    'YHQ bo‘yicha piyodalar o‘tish joyida va unga 5 metrdan kam masofa qolganda to‘xtash taqiqlanadi (ko‘rishni to‘smaslik uchun).',
    'pedestrian'
  ),
  q(
    'q_park_intersection',
    'Chorraha qatnov qismlari kesishuvidan necha metrdan kam masofada to‘xtash taqiqlanadi?',
    ['5 metrdan kam masofada', '2 metrdan kam masofada', 'Chorraha burchagida to‘xtash mumkin'],
    0,
    'Chorraha kesishuvidan 5 metrdan kam masofada to‘xtash boshqa transportlar burilishi va ko‘rishiga xalaqit beradi.',
  ),
  q(
    'q_park_bus_stop',
    'Jamoat transporti bekatidan necha metr yaqinlikda to‘xtab turish taqiqlanadi?',
    ['15 metrdan kam masofada', '3 metrdan kam masofada', 'Bekat ichida istalgancha turish mumkin'],
    0,
    'Avtobus bekatlariga 15 metrdan yaqin masofada to‘xtash/to‘xtab turish jamoat transporti harakatiga to‘sqinlik qiladi.',
    'bus_lane'
  ),
  q(
    'q_sidewalk_driving',
    'Tirbandlikni aylanib o‘tish uchun piyodalar yo‘lakchasi (trotuar) dan yurish mumkinmi?',
    [
      'Yo‘q, trotuar va yo‘l chetidan harakatlanish qat’iyan taqiqlanadi',
      'Ha, agar piyodalar bo‘lmasa',
      'Faqat avariya chiroqlarini yoqib yurish mumkin',
    ],
    0,
    'Trotuar faqat piyodalar uchun mo‘ljallangan — u yerda avtomobil haydash YHQ ni qo‘pol buzishdir.',
    'pedestrian_path'
  ),

  // ================= MAXSUS TRANSPORT, XAVFSIZLIK VA OB-HAVO =================
  q(
    'q_emergency_yield',
    'Ko‘k-qizil mayoqcha va sirena yoqqan Tez Yordam yoki O‘t o‘chirish mashinasi yaqinlashsa nima qilasiz?',
    [
      'Darhol o‘ng chetga chiqib sekinlashasiz yoki to‘xtab to‘siqsiz o‘tkazib yuborasiz',
      'Tezlikni oshirib oldinda qochib ketasiz',
      'O‘z qatoringizda to‘xtamasdan davom etasiz',
    ],
    0,
    'YHQ 25-bandi: Sirena va ko‘k-qizil mayoqcha yoqqan maxsus transport vositalariga darhol yo‘l berish majburiydir.',
  ),
  q(
    'q_seatbelt',
    'O‘zbekiston YHQ 9-bandiga ko‘ra xavfsizlik kamarini kimlar taqishi majburiy?',
    [
      'Haydovchi va old o‘rindiqdagi yo‘lovchi harakatni boshlashdan oldin taqishi shart',
      'Faqat shahar tashqarisida yurilganda',
      'Faqat tezlik 60 km/soatdan oshganda',
    ],
    0,
    'Xavfsizlik kamari harakat boshlanishidan oldin taqilishi shart — u to‘qnashuvda hayotni saqlab qoladi.',
  ),
  q(
    'q_headlights_weather',
    'Yomg‘ir, qor, tuman va tungi sharoitda haydovchi qaysi chiroqlarni yoqishi majburiy?',
    [
      'Yaqinni yorituvchi faralarni (L) va ko‘rinish yomon bo‘lsa oyna tozalagichni (V)',
      'Faqat salon chirog‘ini',
      'Chiroqlarni o‘chirib yurish kerak',
    ],
    0,
    'YHQ 138-bandi: Qorong‘ida va ko‘rinish cheklangan ob-havoda yaqinni yorituvchi faralarni yoqish majburiydir.',
    'wet_road'
  ),
  q(
    'q_fog_lights',
    'Qalin tumanda qaysi chiroqlardan foydalanish yo‘lni eng yaxshi ko‘rsatadi?',
    [
      'Yaqinni yorituvchi faralar va tumanga qarshi chiroqlar',
      'Uzoqni yorituvchi (dalniy) faralar — ular tumandan qaytib ko‘zni qamashtiradi',
      'Faqat burilish chiroqlari',
    ],
    0,
    'Qalin tumanda uzoqni yorituvchi nur suv tomchilaridan qaytib ko‘rishni yomonlashtiradi — yaqin faralardan foydalaning.',
  ),
  q(
    'q_rain_braking',
    'Ho‘l yoki qorli yo‘lda tormoz masofasi quruq asfaltga nisbatan qanday o‘zgaradi?',
    [
      '1.5–3 barobargacha uzayadi, shuning uchun tezlikni kamaytirib oraliq masofani oshirish kerak',
      'Qisqaradi',
      'O‘zgarmaydi',
    ],
    0,
    'Suv va qor shina ilashishini keskin kamaytiradi; tormoz masofasi sezilarli uzayadi.',
    'slippery_road'
  ),
  q(
    'q_safe_distance',
    'Oldindagi avtomobil bilan xavfsiz oraliq masofani qanday saqlash tavsiya etiladi?',
    [
      'Kamida 2–3 soniyalik (yomg‘ir va qorda 4–5 soniyalik) to‘xtashga yetarli masofa',
      'Bamper-bamperga yaqin (1 metr) yurish',
      'Faqat shahar tashqarisida masofa saqlash',
    ],
    0,
    '«2–3 soniya qoidasi» kutilmagan keskin tormozda orqadan urilishning oldini oladi.',
  ),
  q(
    'q_hazard_lights',
    'Avariya yorug‘lik ishorasi (X — avariyka) qaysi holatda yoqilishi shart?',
    [
      'YTH sodir bo‘lganda, majburiy to‘xtaganda yoki shatakka olinganda',
      'Tezlikni oshirib yurayotganda',
      'Qizil chiroqdan o‘tayotganda',
    ],
    0,
    'Avariya chiroqlari boshqa haydovchilarni xavf yoki majburiy to‘xtash haqida ogohlantirish uchun yoqiladi.',
  ),
  q(
    'q_phone_driving',
    'Avtomobil boshqarayotganda qo‘lda mobil telefondan foydalanish mumkinmi?',
    [
      'Yo‘q, qo‘lda telefon ishlatish va xabar yozish taqiqlanadi (faqat qo‘lsiz — hands-free qurilma mumkin)',
      'Ha, agar tezlik 40 km/soatdan past bo‘lsa',
      'Faqat svetoforda emas, yurayotganda ham bemalol mumkin',
    ],
    0,
    'Telefon diqqatni chalg‘itadi va reaksiya vaqtini 2 barobar sekinlashtiradi — O‘zbekiston YHQ da qo‘lda ishlatish taqiqlangan.',
  ),
  q(
    'q_alcohol_zero',
    'Spirtli ichimlik iste’mol qilgan holatda avtomobil boshqarishga qanday cheklov bor?',
    [
      'Qat’iyan taqiqlanadi — haydovchilik huquqidan mahrum qilish va katta jarimaga sabab bo‘ladi',
      'Qisqa masofaga ruxsat beriladi',
      'Faqat tunda taqiqlanadi',
    ],
    0,
    'Mast holda transport boshqarish eng og‘ir YHQ huquqbuzarligi bo‘lib, hayot uchun o‘ta xavflidir.',
  ),
  q(
    'q_mirror_check',
    'Qatorni almashtirishdan oldin haydovchi nimalarni tekshirishi shart?',
    [
      'Yon va orqa ko‘zgularni hamda «ko‘rinmas hudud» (blind spot) ni tekshirib, povorotnik yoqishi',
      'Faqat oldinga qarashi yetarli',
      'Hech narsa tekshirmasdan tez burilishi',
    ],
    0,
    'Ko‘zgularni tekshirish va yon qatordagi mashinalarga yo‘l berish xavfsiz qator almashtirish garovidir.',
  ),
  q(
    'q_left_turn_yield',
    'Teng ahamiyatli chorrahada chapga burilayotgan haydovchi kimga yo‘l berishi shart?',
    [
      'Qarama-qarshi yo‘nalishdan to‘g‘riga kelayotgan va o‘ngga burilayotgan transport vositalariga',
      'Hech kimga yo‘l bermaydi',
      'Faqat orqadan kelayotgan mashinalarga',
    ],
    0,
    'Chapga burilishda yoki qayrilishda qarama-qarshi yo‘nalishdan to‘g‘riga yoki o‘ngga harakatlanayotgan transportlarga yo‘l beriladi.',
  ),
  q(
    'q_high_beam_oncoming',
    'Kechasi qarama-qarshi avtomobil yaqinlashganda uzoqni yorituvchi (dalniy) faralar qachon yaqinga o‘tkaziladi?',
    [
      'Kamida 150 metr masofada (yoki qarama-qarshi haydovchi chiroq miltillatib so‘raganda)',
      'Faqat 10 metr qolganda',
      'Hech qachon o‘tkazish shart emas',
    ],
    0,
    'Uzoqni yorituvchi faralar qarama-qarshi haydovchining ko‘zini qamashtiradi — kamida 150 m qolganda yaqin chiroqqa o‘ting.',
  ),
  q(
    'q_ped_turning',
    'Chorrahadan o‘ngga yoki chapga burilayotganda kesib o‘tayotgan piyodaga nima qilasiz?',
    [
      'Albatta to‘xtab piyodani o‘tkazib yuborasiz, hatto sizda yashil chiroq bo‘lsa ham',
      'Yashil chiroq sizda bo‘lgani uchun birinchi o‘tasiz',
      'Signal chalib piyodani to‘xtatasiz',
    ],
    0,
    'YHQ bo‘yicha burilayotgan haydovchi o‘zi kirayotgan ko‘chani kesib o‘tayotgan piyodalarga har doim yo‘l berishi shart.',
    'pedestrian'
  ),
  q(
    'q_gridlock',
    'Agar chorraha ortida tirbandlik (probka) yuzaga kelgan bo‘lsa, yashil chiroqda chorrahaga kirish mumkinmi?',
    [
      'Yo‘q, agar chorraha ichida to‘xtab qolib ko‘ndalang harakatni to‘sib qo‘yadigan bo‘lsangiz kirish taqiqlanadi',
      'Ha, yashil chiroqda har doim kirish kerak',
      'Faqat signal chalib kirish mumkin',
    ],
    0,
    'Tirband chorrahaga kirib ko‘ndalang yo‘nalishni yopib qo‘yish taqiqlanadi — oldinda joy bo‘shashini kuting.',
  ),
  q(
    'q_school_bus',
    '«Bolalar» taniqlik belgisi va avariya chirog‘ini yoqib to‘xtab turgan avtobus yonidan qanday o‘tiladi?',
    [
      'Tezlikni keskin pasaytirib, bolalar chiqib qolsa darhol to‘xtashga tayyor holda',
      'Odatdagi 60 km/soat tezlikda',
      'Uzoq signal chalib tezda o‘tib ketiladi',
    ],
    0,
    'Avtobus oldidan yoki ortidan bolalar kutilmaganda yo‘lga yugurib chiqishi mumkin — maksimal ehtiyotkorlik shart.',
    'school'
  ),
  q(
    'q_hydroplaning',
    'Kuchli yomg‘irda katta ko‘lmak ustidan yuqori tezlikda o‘tganda nima xavfi bor?',
    [
      'Akvaplaning — shinalar suv qatlamida sirpanib rul va tormoz boshqaruvi yo‘qolishi mumkin',
      'Yoqilg‘i tejaladi',
      'Tormoz yanada kuchayadi',
    ],
    0,
    'Yomg‘irda ko‘lmaklarga kirishdan oldin tezlikni pasaytiring va rulni mahkam to‘g‘ri ushlang.',
    'wet_road'
  ),
  q(
    'q_towing_speed',
    'Boshqa avtomobilni shatakka (buksirga) olganda maksimal ruxsat etilgan tezlik qancha?',
    ['50 km/soat', '80 km/soat', '100 km/soat', '70 km/soat'],
    0,
    'O‘zbekiston YHQ ga ko‘ra mexanik transport vositalarini shatakka olishda tezlik 50 km/soatdan oshmasligi kerak.',
  ),
  q(
    'q_gear_park',
    'Avtomat (P-R-N-D) uzatmali avtomobilni qiyalikda parkovka qilganda qanday ketma-ketlik xavfsiz?',
    [
      'To‘liq to‘xtab, avval qo‘l tormozini tortish, keyin P (Parkovka) uzatmasiga qo‘yish',
      'Harakatlanayotganda P ga urish',
      'Faqat N (Neytral) da qoldirish',
    ],
    0,
    'Avval qo‘l tormozini tortish, so‘ngra P ga qo‘yish uzatmalar qutisi mexanizmini ortiqcha yukdan himoya qiladi.',
  ),
  q(
    'q_tire_skid',
    'Qorli yo‘lda orqa g‘ildiraklar sirpana boshlasa qanday chora ko‘riladi?',
    [
      'Keskin tormoz bosmasdan gazni yumshoq kamaytirish va rulni sirpanish tomonga ravon to‘g‘rilash',
      'Qo‘l tormozini keskin tortish',
      'Rulni qarama-qarshi tomonga keskin burish',
    ],
    0,
    'Muzlama va qorda keskin harakatlar sirpanishni kuchaytiradi — yumshoq boshqaruv barqarorlikni qaytaradi.',
    'slippery_road'
  ),
  q(
    'q_night_ped',
    'Tungi vaqtda shahar ko‘chalarida nima uchun tezlikni ehtiyotkor saqlash zarur?',
    [
      'Qorong‘i kiyimdagi piyodalar va to‘siqlar kech ko‘rinadi, to‘xtash uchun qo‘shimcha vaqt kerak',
      'Kechasi tormoz ishlamaydi',
      'Kechasi barcha belgilar bekor qilinadi',
    ],
    0,
    'Tunda ko‘rish masofasi faralar nuri bilan cheklangan — tezlik to‘xtash masofasidan oshmasligi lozim.',
  ),
  q(
    'q_documents',
    'Haydovchi avtomobil boshqarayotganda yonida qaysi asosiy hujjatlar (yoki elektron shakli) bo‘lishi kerak?',
    [
      'Haydovchilik guvohnomasi (Prava), texpasport va majburiy sug‘urta polisi',
      'Faqat pasport nusxasi yetarli',
      'Hech qanday hujjat shart emas',
    ],
    0,
    'YHQ bo‘yicha haydovchi guvohnoma, transportni ro‘yxatdan o‘tkazish guvohnomasi va sug‘urta polisiga ega bo‘lishi shart.',
  ),
  q(
    'q_crosswalk_stop_line',
    'Piyodalar o‘tish joyi oldidagi 1.12 oq to‘xtash chizig‘i nima uchun chizilgan?',
    [
      'Piyoda o‘tayotganda avtomobil aynan shu chiziq oldida xavfsiz masofada to‘xtashi uchun',
      'Mashinani shu chiziq ustida parkovka qilish uchun',
      'Tezlikni oshirish chegarasini ko‘rsatish uchun',
    ],
    0,
    'To‘xtash chizig‘i (1.12) piyodalar xavfsizligi uchun bufer zona yaratadi — bamper chiziqdan o‘tmasligi kerak.',
    'pedestrian'
  ),
  q(
    'q_roundabout_entry_signal',
    'Aylanma harakatga kirishda va ichida harakatlanishda asosiy xavfsizlik qoidasi qaysi?',
    [
      'Aylanma ichidagi transportlarga yo‘l berish, qatorni saqlash va chiqishda o‘ng povorotnik yoqish',
      'To‘xtamasdan eng ichki qatordan darhol chiqib ketish',
      'Aylanma ichida orqaga yurish',
    ],
    0,
    'Aylanma harakatda tartibli qator va o‘z vaqtida yoqilgan o‘ng burilish chirog‘i to‘qnashuvlarning oldini oladi.',
    'roundabout'
  ),
  q(
    'q_bus_leaving_stop',
    'Aholi punktida maxsus cho‘ntakli bekatdan harakatni boshlayotgan avtobusga haydovchi nima qilishi kerak?',
    [
      'Yo‘l berishi shart (avtobus harakat boshlashda ustunlikka ega)',
      'Signal chalib uni to‘xtatishi kerak',
      'Faqat kechasi yo‘l beradi',
    ],
    0,
    'O‘zbekiston YHQ bo‘yicha aholi punktlarida belgilangan bekatdan chiqayotgan yo‘nalishli transportga yo‘l berish majburiy.',
    'bus_lane'
  ),
  q(
    'q_ambulance_no_siren',
    'Agar Tez Yordam mashinasida ko‘k-qizil mayoqcha va sirena O‘CHIQ bo‘lsa, u qanday harakatlanadi?',
    [
      'Boshqa barcha avtomobillar singari umumiy YHQ qoidalari asosida',
      'Baribir qizil chiroqdan o‘tish huquqiga ega',
      'Har doim qarama-qarshi bo‘lakda yurishi mumkin',
    ],
    0,
    'Maxsus transport vositalari faqat ko‘k/qizil mayoqcha va tovush sirenasi yoqilgandagina ustuvorlik huquqidan foydalanadi.',
  ),
  q(
    'q_temp_sign_priority',
    'Agar yo‘l ta’mirlash hududida vaqtinchalik (sariq fonli) belgi doimiy belgiga zid kelsa qaysi biri amal qiladi?',
    [
      'Vaqtinchalik o‘rnatilgan belgi doimiy belgidan ustun turadi',
      'Doimiy belgi ustun turadi',
      'Ikkalasi ham amal qilmaydi',
    ],
    0,
    'Yo‘l ta’mirlash va favqulodda holatlarda o‘rnatilgan vaqtinchalik belgilar doimiy belgilardan ustun kuchga ega.',
    'roadworks'
  ),
  q(
    'q_blind_corner_horn',
    'Aholi punktidan tashqarida ko‘rinish cheklangan xavfli burilishda boshqa haydovchini ogohlantirish uchun nima qilish mumkin?',
    [
      'Qisqa tovush signali (H) berish yoki faralarni qisqa yoqib-o‘chirish',
      'Tezlikni 100 km/soatga oshirish',
      'Faralarni butunlay o‘chirish',
    ],
    0,
    'Shahar tashqarisida xavfli ko‘rinmas burilishlarda ogohlantirish signali to‘qnashuv xavfini kamaytiradi.',
    'dangerous_turn'
  ),
  q(
    'q_fuel_highway',
    'Uzoq safarda yonilg‘i tugab qolmasligi uchun qaysi servis belgisiga e’tibor beriladi?',
    [
      '6.3 AYOQSH (Yonilg‘i / zaryadlash shoxobchasi) belgisiga',
      '3.1 Kirpich belgisiga',
      '4.3 Aylanma harakat belgisiga',
    ],
    0,
    '6.3 servis belgisi oldinda yonilg‘i quyish yoki elektr zaryadlash shoxobchasi borligini ko‘rsatadi.',
    'gas_station'
  ),
  q(
    'q_uncontrolled_ped_night',
    'Kechasi tartibga solinmagan piyodalar o‘tish joyiga yaqinlashganda eng to‘g‘ri harakat qaysi?',
    [
      'Tezlikni pasaytirish, yaqin faralar bilan ikki chetni sinchiklab kuzatish va to‘xtashga tayyor turish',
      'Tezlikni oshirib tezroq o‘tib ketish',
      'Faralarni o‘chirib o‘tish',
    ],
    0,
    'Tunda piyodalar qiyin ko‘rinadi — zebra yaqinida tezlikni kamaytirish hayotni saqlaydi.',
    'pedestrian_warn'
  ),
  q(
    'q_two_lanes_same_dir',
    'Bir yo‘nalishda ikki bo‘lakli yo‘lda ikkita mashina bir vaqtda bir-birining bo‘lagiga o‘tmoqchi bo‘lsa kim yo‘l beradi?',
    [
      'Chap tarafdagi haydovchi o‘ng tomondan o‘tayotgan haydovchiga yo‘l beradi (O‘ng qo‘l qoidasi)',
      'O‘ng tarafdagi haydovchi chapga yo‘l beradi',
      'Kattaroq mashina birinchi o‘tadi',
    ],
    0,
    'Bir vaqtda o‘zaro qator almashtirishda o‘ng tomondagi transport vositasi ustuvorlikka ega.',
  ),
  q(
    'q_emergency_stop_triangle',
    'Shahar ichida majburiy to‘xtaganda avariya to‘xtash uchburchagi mashinadan kamida necha metr orqaga qo‘yiladi?',
    [
      'Aholi punktida kamida 15 metr, shahar tashqarisida kamida 30 metr masofada',
      'Atigi 2 metr masofada',
      'Mashinaning tomiga qo‘yiladi',
    ],
    0,
    'Avariya belgisi boshqa haydovchilar o‘z vaqtida ko‘rishi uchun shaharda ≥15 m, tashqarida ≥30 m masofaga o‘rnatiladi.',
  ),
  q(
    'q_children_car_seat',
    'Avtomobilning old o‘rindig‘ida 12 yoshgacha bo‘lgan bolalarni tashish qoidasi qanday?',
    [
      'Faqat maxsus bolalar ushlab turuvchi qurilmasi (avtokreslo) bo‘lgandagina ruxsat etiladi',
      'Kamarsiz o‘tirishi mumkin',
      'Hech qanday cheklov yo‘q',
    ],
    0,
    '12 yoshgacha bo‘lgan bolalarni old o‘rindiqda maxsus bolalar kreslosisiz tashish YHQ bo‘yicha taqiqlanadi.',
  ),
  q(
    'q_speed_camera_smooth',
    'Silliq va tejamkor haydash (eco-driving) nimaga yordam beradi?',
    [
      'Tormoz masofasini boshqarish, yoqilg‘i tejash va kutilmagan vaziyatlarda YTH xavfini kamaytirishga',
      'Dvigatelni tezroq eskirishiga',
      'Faqat poyga treklarida foydali',
    ],
    0,
    'Keskin gaz va keskin tormozsiz silliq haydash xavfsizlikni oshiradi va avtomobil resursini asraydi.',
  ),
];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Persistent non-repeating session deck so players see fresh questions continuously
let sessionDeck: QuizQuestion[] = [];

function refillDeck(): void {
  sessionDeck = shuffleArray(QUIZ_BANK);
}

export function pickQuizQuestion(preferredSignType?: SignType, usedIds?: Set<string>): QuizQuestion {
  const isUnused = (item: QuizQuestion) => !usedIds || !usedIds.has(item.id);

  if (preferredSignType) {
    const matching = shuffleArray(
      QUIZ_BANK.filter((item) => item.signType === preferredSignType && isUnused(item))
    );
    if (matching.length > 0) return matching[0];
  }

  if (sessionDeck.length === 0) refillDeck();
  const idx = sessionDeck.findIndex(isUnused);
  if (idx !== -1) {
    const [picked] = sessionDeck.splice(idx, 1);
    return picked;
  }

  // Fallback if all 88 questions were answered in one marathon session
  refillDeck();
  return sessionDeck.pop() ?? QUIZ_BANK[0];
}

export function pickTheoryExamQuestions(count: number): QuizQuestion[] {
  const shuffled = shuffleArray(QUIZ_BANK);
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
