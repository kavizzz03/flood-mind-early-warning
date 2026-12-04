import { pickLocalizedName, type LocalizedName } from './format';

export const DISTRICT_NAMES_I18N: Record<string, LocalizedName> = {
  colombo: { en: 'Colombo', si: 'කොළඹ', ta: 'கொழும்பு' },
  gampaha: { en: 'Gampaha', si: 'ගම්පහ', ta: 'கம்பஹா' },
  kalutara: { en: 'Kalutara', si: 'කළුතර', ta: 'களுத்துறை' },
  kandy: { en: 'Kandy', si: 'මහනුවර', ta: 'கண்டி' },
  matale: { en: 'Matale', si: 'මාතලේ', ta: 'மாத்தளை' },
  'nuwara eliya': { en: 'Nuwara Eliya', si: 'නුවරඑළිය', ta: 'நுவரெலியா' },
  galle: { en: 'Galle', si: 'ගාල්ල', ta: 'காலி' },
  matara: { en: 'Matara', si: 'මාතර', ta: 'மாத்தறை' },
  hambantota: { en: 'Hambantota', si: 'හම්බන්තොට', ta: 'அம்பாந்தோட்டை' },
  jaffna: { en: 'Jaffna', si: 'යාපනය', ta: 'யாழ்ப்பாணம்' },
  kilinochchi: { en: 'Kilinochchi', si: 'කිලිනොච්චිය', ta: 'கிளிநொச்சி' },
  mannar: { en: 'Mannar', si: 'මන්නාරම', ta: 'மன்னார்' },
  vavuniya: { en: 'Vavuniya', si: 'වවුනියාව', ta: 'வவுனியா' },
  mullaitivu: { en: 'Mullaitivu', si: 'මුලතිව්', ta: 'முல்லைத்தீவு' },
  batticaloa: { en: 'Batticaloa', si: 'මඩකලපුව', ta: 'மட்டக்களப்பு' },
  ampara: { en: 'Ampara', si: 'අම්පාර', ta: 'அம்பாறை' },
  trincomalee: { en: 'Trincomalee', si: 'ත්‍රිකුණාමලය', ta: 'திருகோணமலை' },
  kurunegala: { en: 'Kurunegala', si: 'කුරුණෑගල', ta: 'குருநாகல்' },
  puttalam: { en: 'Puttalam', si: 'පුත්තලම', ta: 'புத்தளம்' },
  anuradhapura: { en: 'Anuradhapura', si: 'අනුරාධපුරය', ta: 'அனுராதபுரம்' },
  polonnaruwa: { en: 'Polonnaruwa', si: 'පොළොන්නරුව', ta: 'பொலன்னறுவை' },
  badulla: { en: 'Badulla', si: 'බදුල්ල', ta: 'பதுளை' },
  monaragala: { en: 'Monaragala', si: 'මොණරාගල', ta: 'மொனராகலை' },
  ratnapura: { en: 'Ratnapura', si: 'රත්නපුර', ta: 'இரத்தினபுரி' },
  rathnapura: { en: 'Ratnapura', si: 'රත්නපුර', ta: 'இரத்தினபுரி' },
  kegalle: { en: 'Kegalle', si: 'කෑගල්ල', ta: 'கேகாலை' },
};

export const PROVINCE_NAMES_I18N: Record<string, LocalizedName> = {
  'western province': { en: 'Western Province', si: 'බස්නාහිර පළාත', ta: 'மேல் மாகாணம்' },
  'central province': { en: 'Central Province', si: 'මධ්‍යම පළාත', ta: 'மத்திய மாகாணம்' },
  'southern province': { en: 'Southern Province', si: 'දකුණු පළාත', ta: 'தென் மாகாணம்' },
  'northern province': { en: 'Northern Province', si: 'උතුරු පළාත', ta: 'வட மாகாணம்' },
  'eastern province': { en: 'Eastern Province', si: 'නැගෙනහිර පළාත', ta: 'கிழக்கு மாகாணம்' },
  'north western province': { en: 'North Western Province', si: 'වයඹ පළාත', ta: 'வடமேல் மாகாணம்' },
  'north central province': { en: 'North Central Province', si: 'උතුරු මැද පළාත', ta: 'வடமத்திய மாகாணம்' },
  'uva province': { en: 'Uva Province', si: 'ඌව පළාත', ta: 'ஊவா மாகாணம்' },
  'sabaragamuwa province': { en: 'Sabaragamuwa Province', si: 'සබරගමුව පළාත', ta: 'சப்ரகமுவ மாகாணம்' },
};

export const LOCAL_AUTHORITY_NAMES_I18N: Record<string, LocalizedName> = {
  'colombo municipal council': {
    en: 'Colombo Municipal Council',
    si: 'කොළඹ මහ නගර සභාව',
    ta: 'கொழும்பு மாநகர சபை',
  },
  'homagama pradeshiya sabha': {
    en: 'Homagama Pradeshiya Sabha',
    si: 'හෝමාගම ප්‍රාදේශීය සභාව',
    ta: 'ஹோமாகம பிரதேச சபை',
  },
  'kaduwela municipal council': {
    en: 'Kaduwela Municipal Council',
    si: 'කඩුවෙල මහ නගර සභාව',
    ta: 'கடுவெல மாநகர சபை',
  },
  'kolonnawa urban council': {
    en: 'Kolonnawa Urban Council',
    si: 'කොළොන්නාව නගර සභාව',
    ta: 'கொலன்னாவ நகர சபை',
  },
  'seethawaka pradeshiya sabha': {
    en: 'Seethawaka Pradeshiya Sabha',
    si: 'සීතාවක ප්‍රාදේශීය සභාව',
    ta: 'சீதாவக்க பிரதேச சபை',
  },
  'biyagama pradeshiya sabha': {
    en: 'Biyagama Pradeshiya Sabha',
    si: 'බියගම ප්‍රාදේශීය සභාව',
    ta: 'பியகம பிரதேச சபை',
  },
  'dompe pradeshiya sabha': {
    en: 'Dompe Pradeshiya Sabha',
    si: 'දොම්පේ ප්‍රාදේශීය සභාව',
    ta: 'தொம்பே பிரதேச சபை',
  },
  'kelaniya pradeshiya sabha': {
    en: 'Kelaniya Pradeshiya Sabha',
    si: 'කැලණිය ප්‍රාදේශීය සභාව',
    ta: 'களனி பிரதேச சபை',
  },
  'wattala pradeshiya sabha': {
    en: 'Wattala Pradeshiya Sabha',
    si: 'වත්තල ප්‍රාදේශීය සභාව',
    ta: 'வத்தளை பிரதேச சபை',
  },
  'dehiowita pradeshiya sabha': {
    en: 'Dehiowita Pradeshiya Sabha',
    si: 'දෙහිඕවිට ප්‍රාදේශීය සභාව',
    ta: 'தெஹியோவிட்ட பிரதேச சபை',
  },
  'deraniyagala pradeshiya sabha': {
    en: 'Deraniyagala Pradeshiya Sabha',
    si: 'දැරණියගල ප්‍රාදේශීය සභාව',
    ta: 'தெரணியகலை பிரதேச சபை',
  },
  'galigamuwa pradeshiya sabha': {
    en: 'Galigamuwa Pradeshiya Sabha',
    si: 'ගලිගමුව ප්‍රාදේශීය සභාව',
    ta: 'கலிகமுவ பிரதேச சபை',
  },
  'ruwanwella pradeshiya sabha': {
    en: 'Ruwanwella Pradeshiya Sabha',
    si: 'රුවන්වැල්ල ප්‍රාදේශීය සභාව',
    ta: 'ருவன்வெல்ல பிரதேச சபை',
  },
  'ambagamuwa pradeshiya sabha': {
    en: 'Ambagamuwa Pradeshiya Sabha',
    si: 'අඹගමුව ප්‍රාදේශීය සභාව',
    ta: 'அம்பகமுவ பிரதேச சபை',
  },
  'nuwara eliya pradeshiya sabha': {
    en: 'Nuwara Eliya Pradeshiya Sabha',
    si: 'නුවරඑළිය ප්‍රාදේශීය සභාව',
    ta: 'நுவரெலியா பிரதேச சபை',
  },
  'agalawatta pradeshiya sabha': {
    en: 'Agalawatta Pradeshiya Sabha',
    si: 'අගලවත්ත ප්‍රාදේශීය සභාව',
    ta: 'அகலவத்தை பிரதேச சபை',
  },
  'ayagama pradeshiya sabha': {
    en: 'Ayagama Pradeshiya Sabha',
    si: 'අයගම ප්‍රාදේශීය සභාව',
    ta: 'அயகம பிரதேச சபை',
  },
  'bulathsinhala pradeshiya sabha': {
    en: 'Bulathsinhala Pradeshiya Sabha',
    si: 'බුලත්සිංහල ප්‍රාදේශීය සභාව',
    ta: 'புலத்சிங்கள பிரதேச சபை',
  },
  'dodangoda pradeshiya sabha': {
    en: 'Dodangoda Pradeshiya Sabha',
    si: 'දොඩන්ගොඩ ප්‍රාදේශීය සභාව',
    ta: 'தொடங்கொட பிரதேச சபை',
  },
  'elapatha pradeshiya sabha': {
    en: 'Elapatha Pradeshiya Sabha',
    si: 'ඇලපාත ප්‍රාදේශීය සභාව',
    ta: 'எலபாத்த பிரதேச சபை',
  },
  'horana pradeshiya sabha': {
    en: 'Horana Pradeshiya Sabha',
    si: 'හොරණ ප්‍රාදේශීය සභාව',
    ta: 'ஹொரணை பிரதேச சபை',
  },
  'horana urban council': {
    en: 'Horana Urban Council',
    si: 'හොරණ නගර සභාව',
    ta: 'ஹொரணை நகர சபை',
  },
  'ingiriya pradeshiya sabha': {
    en: 'Ingiriya Pradeshiya Sabha',
    si: 'ඉංගිරිය ප්‍රාදේශීය සභාව',
    ta: 'இங்கிரிய பிரதேச சபை',
  },
  'kalawana pradeshiya sabha': {
    en: 'Kalawana Pradeshiya Sabha',
    si: 'කලවාන ප්‍රාදේශීය සභාව',
    ta: 'கலவானை பிரதேச சபை',
  },
  'kalutara pradeshiya sabha': {
    en: 'Kalutara Pradeshiya Sabha',
    si: 'කළුතර ප්‍රාදේශීය සභාව',
    ta: 'களுத்துறை பிரதேச சபை',
  },
  'kalutara urban council': {
    en: 'Kalutara Urban Council',
    si: 'කළුතර නගර සභාව',
    ta: 'களுத்துறை நகர சபை',
  },
  'kiriella pradeshiya sabha': {
    en: 'Kiriella Pradeshiya Sabha',
    si: 'කිරිඇල්ල ප්‍රාදේශීය සභාව',
    ta: 'கிரியெல்ல பிரதேச சபை',
  },
  'kuruwita pradeshiya sabha': {
    en: 'Kuruwita Pradeshiya Sabha',
    si: 'කුරුවිට ප්‍රාදේශීය සභාව',
    ta: 'குருவிட்ட பிரதேச சபை',
  },
  'madurawala pradeshiya sabha': {
    en: 'Madurawala Pradeshiya Sabha',
    si: 'මදුරාවල ප්‍රාදේශීය සභාව',
    ta: 'மதுராவல பிரதேச சபை',
  },
  'millaniya pradeshiya sabha': {
    en: 'Millaniya Pradeshiya Sabha',
    si: 'මිල්ලනිය ප්‍රාදේශීය සභාව',
    ta: 'மில்லனிய பிரதேச சபை',
  },
  'nivithigala pradeshiya sabha': {
    en: 'Nivithigala Pradeshiya Sabha',
    si: 'නිවිතිගල ප්‍රාදේශීය සභාව',
    ta: 'நிவித்திகல பிரதேச சபை',
  },
  'palindanuwara pradeshiya sabha': {
    en: 'Palindanuwara Pradeshiya Sabha',
    si: 'පලින්දනුවර ප්‍රාදේශීය සභාව',
    ta: 'பலிந்தநுவர பிரதேச சபை',
  },
  'pelmadulla pradeshiya sabha': {
    en: 'Pelmadulla Pradeshiya Sabha',
    si: 'පැල්මඩුල්ල ප්‍රාදේශීය සභාව',
    ta: 'பெல்மதுளை பிரதேச சபை',
  },
  'ratnapura municipal council': {
    en: 'Ratnapura Municipal Council',
    si: 'රත්නපුර මහ නගර සභාව',
    ta: 'இரத்தினபுரி மாநகர சபை',
  },
  'ratnapura pradeshiya sabha': {
    en: 'Ratnapura Pradeshiya Sabha',
    si: 'රත්නපුර ප්‍රාදේශීය සභාව',
    ta: 'இரத்தினபுரி பிரதேச சபை',
  },
};

export const GN_ZONE_NAMES_I18N: Record<string, LocalizedName> = {
  'bloemendhal (63)': { en: 'Bloemendhal (63)', si: 'බ්ලූමැන්ඩල් (63)', ta: 'புளூமெண்டால் (63)' },
  'grandpass north (61)': { en: 'Grandpass North (61)', si: 'ග්‍රෑන්ඩ්පාස් උතුර (61)', ta: 'கிராண்ட்பாஸ் வடக்கு (61)' },
  'madiwela': { en: 'Madiwela', si: 'මාදිවෙල', ta: 'மடிவெல' },
  'mattakkuliya': { en: 'Mattakkuliya', si: 'මට්ටක්කුලිය', ta: 'மட்டக்குளி' },
  'orugodawatta (64)': { en: 'Orugodawatta (64)', si: 'ඔරුගොඩවත්ත (64)', ta: 'ஒருகொடவத்தை (64)' },
  'habarakada (470)': { en: 'Habarakada (470)', si: 'හබරකඩ (470)', ta: 'ஹபரகட (470)' },
  'bomiriya (463)': { en: 'Bomiriya (463)', si: 'බෝමිරිය (463)', ta: 'போமிரிய (463)' },
  'kaduwela ihala (460)': { en: 'Kaduwela Ihala (460)', si: 'කඩුවෙල ඉහළ (460)', ta: 'கடுவெல இஹல (460)' },
  'nawagamuwa (464)': { en: 'Nawagamuwa (464)', si: 'නවගමුව (464)', ta: 'நவகமுவ (464)' },
  'ranala (462)': { en: 'Ranala (462)', si: 'රණාල (462)', ta: 'ரணால (462)' },
  'welivita (461)': { en: 'Welivita (461)', si: 'වැලිවිට (461)', ta: 'வெலிவிட்ட (461)' },
  'ambatale (104b)': { en: 'Ambatale (104B)', si: 'අඹතලේ (104B)', ta: 'அம்பத்தளை (104B)' },
  'kohilawatta (106a)': { en: 'Kohilawatta (106A)', si: 'කොහිලවත්ත (106A)', ta: 'கொஹிலவத்தை (106A)' },
  'kotikawatta (106)': { en: 'Kotikawatta (106)', si: 'කොටිකාවත්ත (106)', ta: 'கொட்டிகாவத்தை (106)' },
  'megoda kolonnawa (105a)': { en: 'Megoda Kolonnawa (105A)', si: 'මෙගොඩ කොළොන්නාව (105A)', ta: 'மெகொட கொலன்னாவ (105A)' },
  'mulleriyawa north (107)': { en: 'Mulleriyawa North (107)', si: 'මුල්ලේරියාව උතුර (107)', ta: 'முல்லேரியாவ வடக்கு (107)' },
  'sedawatta (104)': { en: 'Sedawatta (104)', si: 'සේදවත්ත (104)', ta: 'சேதவத்தை (104)' },
  'wellampitiya (105)': { en: 'Wellampitiya (105)', si: 'වැල්ලම්පිටිය (105)', ta: 'வெல்லம்பிட்டிய (105)' },
  'daluaggala (452)': { en: 'Daluaggala (452)', si: 'දළුඅග්ගල (452)', ta: 'தளுஅக்கல (452)' },
  'hanwella north (450)': { en: 'Hanwella North (450)', si: 'හංවැල්ල උතුර (450)', ta: 'ஹன்வெல்ல வடக்கு (450)' },
  'hanwella south (451)': { en: 'Hanwella South (451)', si: 'හංවැල්ල දකුණ (451)', ta: 'ஹன்வெல்ல தெற்கு (451)' },
  'kosgama (448)': { en: 'Kosgama (448)', si: 'කොස්ගම (448)', ta: 'கொஸ்கம (448)' },
  'puswella (453)': { en: 'Puswella (453)', si: 'පුස්වැල්ල (453)', ta: 'புஸ்வெல்ல (453)' },
  'biyagama north': { en: 'Biyagama North', si: 'බියගම උතුර', ta: 'பியகம வடக்கு' },
  'mabima': { en: 'Mabima', si: 'මාබිම', ta: 'மாபிம' },
  'malwana (440)': { en: 'Malwana (440)', si: 'මල්වාන (440)', ta: 'மல்வானை (440)' },
  'mapitigama (442)': { en: 'Mapitigama (442)', si: 'මාපිටිගම (442)', ta: 'மாபிட்டிகம (442)' },
  'wehragolla (441)': { en: 'Wehragolla (441)', si: 'වෙහෙරගොල්ල (441)', ta: 'வெஹெரகொல்ல (441)' },
  'dippitigoda (115)': { en: 'Dippitigoda (115)', si: 'දිප්පිටිගොඩ (115)', ta: 'திப்பிட்டிகொட (115)' },
  'kelaniya gn (112)': { en: 'Kelaniya GN (112)', si: 'කැලණිය ග්‍රා.නි. (112)', ta: 'களனி கி.சே. (112)' },
  'peliyagoda gangabada (110)': { en: 'Peliyagoda Gangabada (110)', si: 'පෑලියගොඩ ගඟබඩ (110)', ta: 'பேலியகொடை கங்கபட (110)' },
  'sinharamulla (113)': { en: 'Sinharamulla (113)', si: 'සිංහාරමුල්ල (113)', ta: 'சிங்ஹாரமுல்ல (113)' },
  'waragoda (114)': { en: 'Waragoda (114)', si: 'වරාගොඩ (114)', ta: 'வராகொட (114)' },
  'elakanda (122)': { en: 'Elakanda (122)', si: 'ඇලකන්ද (122)', ta: 'எலகந்த (122)' },
  'enduramulla (120)': { en: 'Enduramulla (120)', si: 'එඬේරමුල්ල (120)', ta: 'எண்டேரமுல்ல (120)' },
  'algama (122)': { en: 'Algama (122)', si: 'අල්ගම (122)', ta: 'அல்கம (122)' },
  'dehiowita gn (120)': { en: 'Dehiowita GN (120)', si: 'දෙහිඕවිට ග්‍රා.නි. (120)', ta: 'தெஹியோவிட்ட கி.சே. (120)' },
  'karandana (115)': { en: 'Karandana (115)', si: 'කරඳන (115)', ta: 'கரந்தன (115)' },
  'pallewela (230)': { en: 'Pallewela (230)', si: 'පල්ලෙවෙල (230)', ta: 'பல்லெவெல (230)' },
  'sitawaka boundary lines (232)': { en: 'Sitawaka boundary lines (232)', si: 'සීතාවක මායිම් (232)', ta: 'சீதாவக்க எல்லைப் பகுதி (232)' },
  'anhettigama (222)': { en: 'Anhettigama (222)', si: 'අන්හෙට්ටිගම (222)', ta: 'அன்ஹெட்டிகம (222)' },
  'basnagala (224)': { en: 'Basnagala (224)', si: 'බස්නාගල (224)', ta: 'பஸ்நாகல (224)' },
  'deraniyagala town (220)': { en: 'Deraniyagala Town (220)', si: 'දැරණියගල නගරය (220)', ta: 'தெரணியகலை நகரம் (220)' },
  'noori (227)': { en: 'Noori (227)', si: 'නූරි (227)', ta: 'நூரி (227)' },
  'udapola (225)': { en: 'Udapola (225)', si: 'උඩපොල (225)', ta: 'உடபொல (225)' },
  'holombuwa gn (205)': { en: 'Holombuwa GN (205)', si: 'හොලොම්බුව ග්‍රා.නි. (205)', ta: 'ஹொலொம்புவ கி.சே. (205)' },
  'mahabage margins (214)': { en: 'Mahabage margins (214)', si: 'මහබාගේ මායිම් (214)', ta: 'மஹாபாகே எல்லை (214)' },
  'kehelwatugoda (210)': { en: 'Kehelwatugoda (210)', si: 'කෙහෙල්වතුගොඩ (210)', ta: 'கெஹெல்வத்துகொட (210)' },
  'kotiyakumbura (208)': { en: 'Kotiyakumbura (208)', si: 'කොටියාකුඹුර (208)', ta: 'கொட்டியாகும்புர (208)' },
  'morawaka (212)': { en: 'Morawaka (212)', si: 'මොරවක (212)', ta: 'மொரவக்க (212)' },
  'avissawella commercial center (435a)': { en: 'Avissawella Commercial Center (435A)', si: 'අවිස්සාවේල්ල වාණිජ මධ්‍යස්ථානය (435A)', ta: 'அவிசாவளை வர்த்தக மையம் (435A)' },
  'avissawella town (435)': { en: 'Avissawella Town (435)', si: 'අවිස්සාවේල්ල නගරය (435)', ta: 'அவிசாவளை நகரம் (435)' },
  'puwakpitiya (437)': { en: 'Puwakpitiya (437)', si: 'පුවක්පිටිය (437)', ta: 'புவக்பிட்டிய (437)' },
  'thalduwa (430)': { en: 'Thalduwa (430)', si: 'තල්දූව (430)', ta: 'தல்தூவ (430)' },
  'ukwatta (432)': { en: 'Ukwatta (432)', si: 'උක්වත්ත (432)', ta: 'உக்வத்தை (432)' },
  'castlereigh catchment lines (115)': { en: 'Castlereigh catchment lines (115)', si: 'කාසල්රි ජලපෝෂක ප්‍රදේශය (115)', ta: 'காசல்ரீ நீர்ப்பிடிப்புப் பகுதி (115)' },
  'dagampitiya (315)': { en: 'Dagampitiya (315)', si: 'දගම්පිටිය (315)', ta: 'தகம்பிட்டிய (315)' },
  'halgolla (305)': { en: 'Halgolla (305)', si: 'හල්ගොල්ල (305)', ta: 'ஹல்கொல்ல (305)' },
  'kithulgala gn (310)': { en: 'Kithulgala GN (310)', si: 'කිතුල්ගල ග්‍රා.නි. (310)', ta: 'கித்துல்கலை கி.சே. (310)' },
  'kitulwala (306)': { en: 'Kitulwala (306)', si: 'කිතුල්වල (306)', ta: 'கித்துல்வல (306)' },
  'mahabage (314)': { en: 'Mahabage (314)', si: 'මහබාගේ (314)', ta: 'மஹாபாகே (314)' },
  'malalpola (312)': { en: 'Malalpola (312)', si: 'මලල්පොල (312)', ta: 'மலல்பொல (312)' },
  'norwood bazaar (110a)': { en: 'Norwood Bazaar (110A)', si: 'නෝර්වුඩ් වෙළඳපොළ (110A)', ta: 'நோர்வூட் கடைத்தெரு (110A)' },
  'norwood gn (110)': { en: 'Norwood GN (110)', si: 'නෝර්වුඩ් ග්‍රා.නි. (110)', ta: 'நோர்வூட் கி.சே. (110)' },
  'tientsin (112)': { en: 'Tientsin (112)', si: 'ටියෙන්ට්සින් (112)', ta: 'டியென்ட்சின் (112)' },
  'venture (114)': { en: 'Venture (114)', si: 'වෙන්චර් (114)', ta: 'வென்ச்சர் (114)' },
  'stockholm (116)': { en: 'Stockholm (116)', si: 'ස්ටොක්හෝම් (116)', ta: 'ஸ்டொக்ஹோம் (116)' },
  // Kalu River Basin GN Zones
  'agalawatta': { en: 'Agalawatta', si: 'අගලවත්ත', ta: 'அகலவத்தை' },
  'angammana': { en: 'Angammana', si: 'අංගම්මන', ta: 'அங்கம்மன' },
  'anguruwatota': { en: 'Anguruwatota', si: 'අඟුරුවාතොට', ta: 'அங்குருவாதொட்டை' },
  'ayagama': { en: 'Ayagama', si: 'අයගම', ta: 'அயகம' },
  'baduraliya': { en: 'Baduraliya', si: 'බදුරලිය', ta: 'பதுரலிய' },
  'batugedara': { en: 'Batugedara', si: 'බටුගෙදර', ta: 'பட்டுகெதர' },
  'bellana': { en: 'Bellana', si: 'බෙල්ලන', ta: 'பெல்லன' },
  'bellapitiya': { en: 'Bellapitiya', si: 'බෙල්ලපිටිය', ta: 'பெல்லபிட்டிய' },
  'bombuwala': { en: 'Bombuwala', si: 'බෝඹුවල', ta: 'போம்புவல' },
  'botale': { en: 'Botale', si: 'බෝතලේ', ta: 'போதலே' },
  'bulathsinhala': { en: 'Bulathsinhala', si: 'බුලත්සිංහල', ta: 'புலத்சிங்கள' },
  'dambuluwana': { en: 'Dambuluwana', si: 'දඹුලුවන', ta: 'தம்புளுவன' },
  'dapiligoda': { en: 'Dapiligoda', si: 'දාපිලිගොඩ', ta: 'தாபிலிகொட' },
  'deldorawatta': { en: 'Deldorawatta', si: 'දෙල්දොරවත්ත', ta: 'தெல்தொரவத்தை' },
  'delgamuwa': { en: 'Delgamuwa', si: 'දෙල්ගමුව', ta: 'தெல்கமுவ' },
  'delmella': { en: 'Delmella', si: 'දෙල්මැල්ල', ta: 'தெல்மெல்ல' },
  'denawaka': { en: 'Denawaka', si: 'දෙනවක', ta: 'தெனவக்க' },
  'dodampe': { en: 'Dodampe', si: 'දොඩම්පේ', ta: 'தொடம்பே' },
  'dodangoda east': { en: 'Dodangoda East', si: 'දොඩන්ගොඩ නැගෙනහිර', ta: 'தொடங்கொட கிழக்கு' },
  'dodangoda west': { en: 'Dodangoda West', si: 'දොඩන්ගොඩ බටහිර', ta: 'தொடங்கொட மேற்கு' },
  'doloswala': { en: 'Doloswala', si: 'දොළොස්වල', ta: 'தொளொஸ்வல' },
  'dumbara': { en: 'Dumbara', si: 'දුම්බර', ta: 'தும்பர' },
  'dumbara manana': { en: 'Dumbara Manana', si: 'දුම්බර මානන', ta: 'தும்பர மானன' },
  'elapatha': { en: 'Elapatha', si: 'ඇලපාත', ta: 'எலபாத்த' },
  'ellagawa': { en: 'Ellagawa', si: 'ඇල්ලගාව', ta: 'எல்லகாவ' },
  'eratna': { en: 'Eratna', si: 'එරත්න', ta: 'எரத்ன' },
  'galatura': { en: 'Galatura', si: 'ගලතුර', ta: 'கலத்துர' },
  'galpatha': { en: 'Galpatha', si: 'ගල්පාත', ta: 'கல்பாத்த' },
  'gawaragiriya': { en: 'Gawaragiriya', si: 'ගවරගිරිය', ta: 'கவரகிரிய' },
  'gilimale': { en: 'Gilimale', si: 'ගිලීමලේ', ta: 'கிலிமலே' },
  'govinna': { en: 'Govinna', si: 'ගෝවින්න', ta: 'கோவின்ன' },
  'gurugoda': { en: 'Gurugoda', si: 'ගුරුගොඩ', ta: 'குருகொட' },
  'gurulubadda': { en: 'Gurulubadda', si: 'ගුරුළුබැද්ද', ta: 'குருளுபெத்த' },
  'haltota': { en: 'Haltota', si: 'හල්තොට', ta: 'ஹல்தொட்டை' },
  'halwatura': { en: 'Halwatura', si: 'හල්වතුර', ta: 'ஹல்வத்துர' },
  'handapangoda': { en: 'Handapangoda', si: 'හඳපාන්ගොඩ', ta: 'ஹந்தபாங்கொட' },
  'hangamuwa': { en: 'Hangamuwa', si: 'හංගමුව', ta: 'ஹங்கமுவ' },
  'hedigalla': { en: 'Hedigalla', si: 'හැඩිගල්ල', ta: 'ஹெடிகல்ல' },
  'hidellana': { en: 'Hidellana', si: 'හිදැල්ලන', ta: 'ஹிதெல்லன' },
  'horana town': { en: 'Horana Town', si: 'හොරණ නගරය', ta: 'ஹொரணை நகரம்' },
  'iddangoda': { en: 'Iddangoda', si: 'ඉද්දංගොඩ', ta: 'இத்தங்கொட' },
  'ihala welgama': { en: 'Ihala Welgama', si: 'ඉහළ වෙල්ගම', ta: 'இஹல வெல்கம' },
  'ingiriya north': { en: 'Ingiriya North', si: 'ඉංගිරිය උතුර', ta: 'இங்கிரிய வடக்கு' },
  'ingiriya south': { en: 'Ingiriya South', si: 'ඉංගිරිය දකුණ', ta: 'இங்கிரிய தெற்கு' },
  'ingiriya west': { en: 'Ingiriya West', si: 'ඉංගිරිය බටහිර', ta: 'இங்கிரிய மேற்கு' },
  'ingurudaluwa': { en: 'Ingurudaluwa', si: 'ඉඟුරුදළුව', ta: 'இங்குருதளுவ' },
  'kahangama': { en: 'Kahangama', si: 'කහංගම', ta: 'கஹங்கம' },
  'kalawana': { en: 'Kalawana', si: 'කලවාන', ta: 'கலவானை' },
  'kalawellawa': { en: 'Kalawellawa', si: 'කළවැල්ලාව', ta: 'களவெல்லாவ' },
  'kalutara north': { en: 'Kalutara North', si: 'කළුතර උතුර', ta: 'களுத்துறை வடக்கு' },
  'kalutara south': { en: 'Kalutara South', si: 'කළුතර දකුණ', ta: 'களுத்துறை தெற்கு' },
  'kamburawala': { en: 'Kamburawala', si: 'කඹුරාවල', ta: 'கம்புராவல' },
  'kananwila': { en: 'Kananwila', si: 'කනන්විල', ta: 'கனன்வில' },
  'karabagama': { en: 'Karabagama', si: 'කරබගම', ta: 'கரபகம' },
  'karandana': { en: 'Karandana', si: 'කරඳන', ta: 'கரந்தன' },
  'karawita': { en: 'Karawita', si: 'කරවිට', ta: 'கரவிட்ட' },
  'katukurunda': { en: 'Katukurunda', si: 'කටුකුරුන්ද', ta: 'கட்டுக்குருந்த' },
  'ketaliyanpalla': { en: 'Ketaliyanpalla', si: 'කැටලියන්පල්ල', ta: 'கெட்டலியன்பல்ல' },
  'kevitiyagala': { en: 'Kevitiyagala', si: 'කෙවිටියාගල', ta: 'கெவிட்டியாகல' },
  'kiriella': { en: 'Kiriella', si: 'කිරිඇල්ල', ta: 'கிரியெல்ல' },
  'kitulgoda': { en: 'Kitulgoda', si: 'කිතුල්ගොඩ', ta: 'கித்துல்கொட' },
  'koswatta': { en: 'Koswatta', si: 'කොස්වත්ත', ta: 'கொஸ்வத்தை' },
  'kotamulla': { en: 'Kotamulla', si: 'කොටමුල්ල', ta: 'கொட்டமுல்ல' },
  'kuda hinatiyangala': { en: 'Kuda Hinatiyangala', si: 'කුඩා හීනටියංගල', ta: 'குடா ஹீனட்டியங்கல' },
  'kuda uduwa': { en: 'Kuda Uduwa', si: 'කුඩා උඩුව', ta: 'குடா உடுவ' },
  'kudugalwatta': { en: 'Kudugalwatta', si: 'කුඩුගල්වත්ත', ta: 'குடுகல்வத்தை' },
  'kukulegama': { en: 'Kukulegama', si: 'කුකුළේගම', ta: 'குக்குளேகம' },
  'kurana': { en: 'Kurana', si: 'කුරණ', ta: 'குரண' },
  'kuruwita': { en: 'Kuruwita', si: 'කුරුවිට', ta: 'குருவிட்ட' },
  'lathpandura': { en: 'Lathpandura', si: 'ලත්පඳුර', ta: 'லத்பந்துர' },
  'lenawara': { en: 'Lenawara', si: 'ලෙනවර', ta: 'லெனவர' },
  'madurawala': { en: 'Madurawala', si: 'මදුරාවල', ta: 'மதுராவல' },
  'magura east': { en: 'Magura East', si: 'මගුර නැගෙනහිර', ta: 'மகுர கிழக்கு' },
  'magura west': { en: 'Magura West', si: 'මගුර බටහිර', ta: 'மகுர மேற்கு' },
  'maha hinatiyangala': { en: 'Maha Hinatiyangala', si: 'මහ හීනටියංගල', ta: 'மஹா ஹீனட்டியங்கல' },
  'maha uduwa': { en: 'Maha Uduwa', si: 'මහ උඩුව', ta: 'மஹா உடுவ' },
  'mahawaskaduwa': { en: 'Mahawaskaduwa', si: 'මහවස්කඩුව', ta: 'மஹாவஸ்கடுவ' },
  'malwala': { en: 'Malwala', si: 'මල්වල', ta: 'மல்வல' },
  'matuwagala': { en: 'Matuwagala', si: 'මටුවාගල', ta: 'மட்டுவாகல' },
  'menerigama': { en: 'Menerigama', si: 'මෙනේරිගම', ta: 'மெனேரிகம' },
  'millakanda': { en: 'Millakanda', si: 'මිල්ලකන්ද', ta: 'மில்லக்கந்த' },
  'millaniya': { en: 'Millaniya', si: 'මිල්ලනිය', ta: 'மில்லனிய' },
  'minipura': { en: 'Minipura', si: 'මිණිපුර', ta: 'மினிபுர' },
  'molkawa': { en: 'Molkawa', si: 'මොල්කාව', ta: 'மொல்காவ' },
  'morapitiya': { en: 'Morapitiya', si: 'මොරපිටිය', ta: 'மொரபிட்டிய' },
  'mudduwa': { en: 'Mudduwa', si: 'මුද්දුව', ta: 'முத்துவ' },
  'munagama': { en: 'Munagama', si: 'මුණගම', ta: 'முனகம' },
  'muwagama': { en: 'Muwagama', si: 'මුවගම', ta: 'முவகம' },
  'nagoda': { en: 'Nagoda', si: 'නාගොඩ', ta: 'நாகொட' },
  'nambapana': { en: 'Nambapana', si: 'නම්බපාන', ta: 'நம்பபான' },
  'neboda': { en: 'Neboda', si: 'නෑබොඩ', ta: 'நேபொட' },
  'nedurana': { en: 'Nedurana', si: 'නැදුරන', ta: 'நெதுரன' },
  'nehinna': { en: 'Nehinna', si: 'නෙහින්න', ta: 'நெஹின்ன' },
  'niggaha': { en: 'Niggaha', si: 'නිග්ගහ', ta: 'நிக்கஹ' },
  'nivithigala': { en: 'Nivithigala', si: 'නිවිතිගල', ta: 'நிவித்திகல' },
  'pahala welgama': { en: 'Pahala Welgama', si: 'පහළ වෙල්ගම', ta: 'பஹல வெல்கம' },
  'palatota': { en: 'Palatota', si: 'පලාතොට', ta: 'பலாத்தொட்டை' },
  'panape': { en: 'Panape', si: 'පනාපේ', ta: 'பனாபே' },
  'paradise': { en: 'Paradise', si: 'පැරඩයිස්', ta: 'பாரடைஸ்' },
  'paragastota': { en: 'Paragastota', si: 'පරගස්තොට', ta: 'பரகஸ்தொட்டை' },
  'paragoda': { en: 'Paragoda', si: 'පරගොඩ', ta: 'பரகொட' },
  'pathakada': { en: 'Pathakada', si: 'පතකඩ', ta: 'பதக்கட' },
  'pelawatta': { en: 'Pelawatta', si: 'පැලවත්ත', ta: 'பெலவத்தை' },
  'pelmadulla town': { en: 'Pelmadulla Town', si: 'පැල්මඩුල්ල නගරය', ta: 'பெல்மதுளை நகரம்' },
  'pimbura': { en: 'Pimbura', si: 'පිඹුර', ta: 'பிம்புர' },
  'pohorabawa': { en: 'Pohorabawa', si: 'පොහොරබාව', ta: 'பொஹொரபாவ' },
  'pokunuwita': { en: 'Pokunuwita', si: 'පොකුණුවිට', ta: 'பொக்குணுவவிட்ட' },
  'polegoda': { en: 'Polegoda', si: 'පොලේගොඩ', ta: 'பொலேகொட' },
  'poruwadanda': { en: 'Poruwadanda', si: 'පොරුවදණ්ඩ', ta: 'பொருவதண்ட' },
  'pothupitiya': { en: 'Pothupitiya', si: 'පොතුපිටිය', ta: 'பொத்துபிட்டிய' },
  'potupitiya': { en: 'Potupitiya', si: 'පොතුපිටිය', ta: 'பொத்துபிட்டிய' },
  'pulungupitiya': { en: 'Pulungupitiya', si: 'පුළුඟුපිටිය', ta: 'புளுங்குபிட்டிய' },
  'putupaula': { en: 'Putupaula', si: 'පුටුපාවුල', ta: 'புட்டுபவுல' },
  'raddella': { en: 'Raddella', si: 'රද්දැල්ල', ta: 'ரத்தெல்ல' },
  'rathmalgoda': { en: 'Rathmalgoda', si: 'රත්මල්ගොඩ', ta: 'ரத்மல்கொட' },
  'ratnapura town': { en: 'Ratnapura Town', si: 'රත්නපුර නගරය', ta: 'இரத்தினபுரி நகரம்' },
  'ratnapura town north': { en: 'Ratnapura Town North', si: 'රත්නපුර නගරය උතුර', ta: 'இரத்தினபுரி நகரம் வடக்கு' },
  'ratnapura town west': { en: 'Ratnapura Town West', si: 'රත්නපුර නගරය බටහිර', ta: 'இரத்தினபுரி நகரம் மேற்கு' },
  'remuna': { en: 'Remuna', si: 'රෙමුණ', ta: 'ரெமுன' },
  'serupita': { en: 'Serupita', si: 'සේරුපිට', ta: 'சேருபிட்ட' },
  'sinhalagoda': { en: 'Sinhalagoda', si: 'සිංහලගොඩ', ta: 'சிங்களகொட' },
  'soranathota': { en: 'Soranathota', si: 'සොරණාතොට', ta: 'சொரணாதொட்டை' },
  'tebuwana': { en: 'Tebuwana', si: 'තෙබුවන', ta: 'தெபுவன' },
  'teppanawa': { en: 'Teppanawa', si: 'තෙප්පනාව', ta: 'தெப்பனாவ' },
  'thudugala': { en: 'Thudugala', si: 'තුඩුගල', ta: 'துடுகல' },
  'tiruwanaketiya': { en: 'Tiruwanaketiya', si: 'තිරුවාණකැටිය', ta: 'திருவானகெட்டிய' },
  'udumulla': { en: 'Udumulla', si: 'උඩුමුල්ල', ta: 'உடுமுல்ல' },
  'uduwa': { en: 'Uduwa', si: 'උඩුව', ta: 'உடுவ' },
  'warakagoda': { en: 'Warakagoda', si: 'වරකාගොඩ', ta: 'வரக்காகொட' },
  'weddagala': { en: 'Weddagala', si: 'වැද්දාගල', ta: 'வெத்தாகல' },
  'weragama': { en: 'Weragama', si: 'වේරගම', ta: 'வேரகம' },
  'weralupa': { en: 'Weralupa', si: 'වෙරළුප', ta: 'வெரளுப' },
  'wettumakada': { en: 'Wettumakada', si: 'වෙට්ටුමකඩ', ta: 'வெட்டுமகட' },
  'yalagala': { en: 'Yalagala', si: 'යාලගල', ta: 'யாலகல' },
  'yatiyana': { en: 'Yatiyana', si: 'යටියන', ta: 'யட்டியன' },
};

export function getLocalizedDistrictName(name: string, locale: string): string {
  const key = name.trim().toLowerCase();
  const entry = DISTRICT_NAMES_I18N[key];
  return entry ? pickLocalizedName(entry, locale) : name;
}

export function getLocalizedProvinceName(name: string, locale: string): string {
  const key = name.trim().toLowerCase();
  const entry = PROVINCE_NAMES_I18N[key] || PROVINCE_NAMES_I18N[`${key} province`];
  return entry ? pickLocalizedName(entry, locale) : name;
}

export function getLocalizedLocalAuthorityName(name: string, locale: string): string {
  const trimmed = name.trim();
  const key = trimmed.toLowerCase();
  const entry = LOCAL_AUTHORITY_NAMES_I18N[key];
  if (entry) return pickLocalizedName(entry, locale);
  if (locale === 'si') {
    return trimmed
      .replace(/\bMunicipal Council\b/i, 'මහ නගර සභාව')
      .replace(/\bUrban Council\b/i, 'නගර සභාව')
      .replace(/\bPradeshiya Sabha\b/i, 'ප්‍රාදේශීය සභාව');
  }
  if (locale === 'ta') {
    return trimmed
      .replace(/\bMunicipal Council\b/i, 'மாநகர சபை')
      .replace(/\bUrban Council\b/i, 'நகர சபை')
      .replace(/\bPradeshiya Sabha\b/i, 'பிரதேச சபை');
  }
  return name;
}

export function getLocalizedGnZoneName(name: string, locale: string): string {
  const trimmed = name.trim();
  const key = trimmed.toLowerCase();
  const entry = GN_ZONE_NAMES_I18N[key];
  if (entry) return pickLocalizedName(entry, locale);
  if (locale === 'si') {
    return trimmed
      .replace(/\bNorth\b/gi, 'උතුර')
      .replace(/\bSouth\b/gi, 'දකුණ')
      .replace(/\bEast\b/gi, 'නැගෙනහිර')
      .replace(/\bWest\b/gi, 'බටහිර')
      .replace(/\bCentral\b/gi, 'මධ්‍යම')
      .replace(/\bTown\b/gi, 'නගරය')
      .replace(/\bGN\b/g, 'ග්‍රා.නි.');
  }
  if (locale === 'ta') {
    return trimmed
      .replace(/\bNorth\b/gi, 'வடக்கு')
      .replace(/\bSouth\b/gi, 'தெற்கு')
      .replace(/\bEast\b/gi, 'கிழக்கு')
      .replace(/\bWest\b/gi, 'மேற்கு')
      .replace(/\bCentral\b/gi, 'மத்திய')
      .replace(/\bTown\b/gi, 'நகரம்')
      .replace(/\bGN\b/g, 'கி.சே.');
  }
  return name;
}
