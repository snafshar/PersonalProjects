import { languageNames, siteCodes } from './interfaces.js'
// Frozen at build time so browsers and the server agree even with different ICU versions.
// Columns are language ID, English, Persian and local name. IDs use ISO 639 codes
// and BCP 47 subtags with underscores to keep the legacy 'en-fa' format unambiguous.
const catalogue = `ab|Abkhazian|آبخازی|Аҧсуа
ace|Acehnese|آچئی|Bahsa Acèh
ach|Acoli|آچولیایی|Lwo
aa|Afar|آفاری|Qafar af
af|Afrikaans|آفریکانس|Afrikaans
ak|Akan|آکان|Akan
sq|Albanian|آلبانیایی|shqip
en_us|American English|انگلیسی آمریکا|American English
am|Amharic|امهری|አማርኛ
grc|Ancient Greek|یونانی کهن|Ἑλληνική
ar|Arabic|عربی|العربية
ar_eg|Arabic (Egypt)|عربی (مصر)|العربية (مصر)
ar_ma|Arabic (Morocco)|عربی (مراکش)|العربية (المغرب)
ar_sa|Arabic (Saudi Arabia)|عربی (عربستان سعودی)|العربية (المملكة العربية السعودية)
ar_ae|Arabic (United Arab Emirates)|عربی (امارات متحدهٔ عربی)|العربية (الإمارات العربية المتحدة)
an|Aragonese|آراگونی|aragonés
es_ar|Argentinian Spanish|اسپانیایی آرژانتین|español de Argentina
hy|Armenian|ارمنی|հայերեն
as|Assamese|آسامی|অসমীয়া
ast|Asturian|آستوری|asturianu
en_au|Australian English|انگلیسی استرالیا|Australian English
de_at|Austrian German|آلمانی اتریش|Österreichisches Deutsch
av|Avaric|آواری|авар мацӀ
ae|Avestan|اوستایی|Avesta
awa|Awadhi|اودهی|अवधी
ay|Aymara|آیمارایی|Aymar aru
az|Azerbaijani|ترکی آذربایجانی|azərbaycan
az_cyrl|Azerbaijani (Cyrillic)|ترکی آذربایجانی (سیریلی)|азәрбајҹан (Кирил)
az_latn|Azerbaijani (Latin)|ترکی آذربایجانی (لاتین)|azərbaycan (latın)
bqi|Bakhtiari|بختیاری|بختیاری
ban|Balinese|بالیایی|Basa Bali
bal|Baluchi|بلوچی|بلوچی
bm|Bambara|بامبارایی|bamanakan
ba|Bashkir|باشقیری|башҡорт
eu|Basque|باسکی|euskara
bar|Bavarian|باواریایی|Boarisch
be|Belarusian|بلاروسی|беларуская
fr_be|Belgian French|فرانسوی بلژیک|français de Belgique
bem|Bemba|بمبایی|Ichibemba
bn|Bengali|بنگالی|বাংলা
bn_bd|Bengali (Bangladesh)|بنگالی (بنگلادش)|বাংলা (বাংলাদেশ)
bn_in|Bengali (India)|بنگالی (هند)|বাংলা (ভারত)
bho|Bhojpuri|بوجپوری|भोजपुरी
bh|Bihari|بیهاری|बिहारी
bik|Bikol|بیکولی|Bikol
bin|Bini|بینی|Ẹ̀dó
bi|Bislama|بیسلاما|Bislama
brx|Bodo|بودویی|बर’
bs|Bosnian|بوسنیایی|bosanski
pt_br|Brazilian Portuguese|پرتغالی برزیل|português (Brasil)
br|Breton|برتون|brezhoneg
en_gb|British English|انگلیسی بریتانیا|British English
bug|Buginese|بوگینس|Basa Ugi
bg|Bulgarian|بلغاری|български
bua|Buriat|بوریاتی|буряад
my|Burmese|برمه‌ای|မြန်မာ
en_ca|Canadian English|انگلیسی کانادا|Canadian English
fr_ca|Canadian French|فرانسوی کانادا|français canadien
yue|Cantonese|کانتونی|粵語
ca|Catalan|کاتالان|català
ceb|Cebuano|سبویی|Cebuano
ckb|Central Kurdish (Sorani)|کردی سورانی|سۆرانی
ch|Chamorro|چامورویی|Chamoru
ce|Chechen|چچنی|нохчийн
chr|Cherokee|چروکی|ᏣᎳᎩ
chy|Cheyenne|شایانی|Tsėhésenėstsestȯtse
zh|Chinese|چینی|中文
zh_cn|Chinese (China)|چینی (چین)|中文（中国）
zh_hk|Chinese (Hong Kong)|چینی (هنگ‌کنگ)|中文（香港）
zh_tw|Chinese (Taiwan)|چینی (تایوان)|中文（台灣）
cu|Church Slavic|اسلاوی کلیسایی|Словѣньскъ
cv|Chuvash|چوواشی|чӑваш чӗлхи
ksh|Colognian|کولش|Kölsch
es_co|Colombian Spanish|اسپانیایی کلمبیا|español de Colombia
cop|Coptic|قبطی|ⲙⲉⲧⲣⲉⲙⲛ̀ⲭⲏⲙⲓ
kw|Cornish|کورنی|kernewek
co|Corsican|کورسی|corsu
cr|Cree|کریایی|ᓀᐦᐃᔭᐍᐏᐣ
crh|Crimean Tatar|ترکی کریمه|Qırımtatar tili
hr|Croatian|کروات|hrvatski
cs|Czech|چکی|čeština
da|Danish|دانمارکی|dansk
fa_af|Dari|دری|دری
din|Dinka|دینکایی|Thuɔŋjäŋ
dv|Divehi|دیوهی|ދިވެހި
doi|Dogri|دوگری|डोगरी
nl|Dutch|هلندی|Nederlands
nl_nl|Dutch (Netherlands)|هلندی (هلند)|Nederlands (Nederland)
dyu|Dyula|دایولایی|Jula
dz|Dzongkha|دزونگخا|རྫོང་ཁ
efi|Efik|افیکی|Efik
arz|Egyptian Arabic|عربی مصری|مصرى
en|English|انگلیسی|English
eo|Esperanto|اسپرانتو|Esperanto
et|Estonian|استونیایی|eesti
pt_pt|European Portuguese|پرتغالی اروپا|português europeu
es_es|European Spanish|اسپانیایی اروپا|español de España
ee|Ewe|اوه‌ای|eʋegbe
fo|Faroese|فارویی|føroyskt
hif|Fiji Hindi|هندی فیجیایی|फ़िजी हिन्दी
fj|Fijian|فیجیایی|Vosa Vakaviti
fil|Filipino|فیلیپینی|Filipino
fi|Finnish|فنلاندی|suomi
nl_be|Flemish|فلمنگی|Vlaams
fon|Fon|فونی|Fɔ̀ngbè
fr|French|فرانسوی|français
fr_fr|French (France)|فرانسوی (فرانسه)|français (France)
fur|Friulian|فریولیایی|furlan
ff|Fula|فولانی|Pulaar
gaa|Ga|گایی|Gã
gl|Galician|گالیسیایی|galego
lg|Ganda|گاندایی|Luganda
ka|Georgian|گرجی|ქართული
de|German|آلمانی|Deutsch
de_de|German (Germany)|آلمانی (آلمان)|Deutsch (Deutschland)
glk|Gilaki|گیلکی|گیلکی
hac|Gorani|گورانی|گۆرانی
gor|Gorontalo|گورونتالو|Bahasa Hulontalo
el|Greek|یونانی|Ελληνικά
gn|Guarani|گوارانی|Avañeʼẽ
gu|Gujarati|گجراتی|ગુજરાતી
ht|Haitian Creole|هائیتیایی|Kreyòl ayisyen
hak|Hakka Chinese|چینی هاکا|客家話
ha|Hausa|هوسایی|Hausa
haw|Hawaiian|هاوایی|ʻŌlelo Hawaiʻi
haz|Hazaragi|هزارگی|هزارگی
he|Hebrew|عبری|עברית
hz|Herero|هریرویی|Otjiherero
hil|Hiligaynon|هیلی‌گاینونی|Ilonggo
hi|Hindi|هندی|हिन्दी
ho|Hiri Motu|موتویی هیری|Hiri Motu
hmn|Hmong|همونگ|Hmoob
hu|Hungarian|مجاری|magyar
iba|Iban|ایبانی|Jaku Iban
is|Icelandic|ایسلندی|íslenska
io|Ido|ایدو|Ido
ig|Igbo|ایگبویی|Igbo
ilo|Iloko|ایلوکویی|Ilokano
smn|Inari Sami|ایناری سامی|anarâškielâ
en_in|Indian English|انگلیسی هند|Indian English
id|Indonesian|اندونزیایی|Bahasa Indonesia
ia|Interlingua|اینترلینگوا|interlingua
ie|Interlingue|اکسیدنتال|Interlingue
iu|Inuktitut|اینوکتیتوت|ᐃᓄᒃᑎᑐᑦ
ik|Inupiaq|اینوپیک|Iñupiaq
acm|Iraqi Arabic|عربی عراقی|العربية العراقية
ga|Irish|ایرلندی|Gaeilge
it|Italian|ایتالیایی|italiano
jam|Jamaican Patois|پاتوای جامائیکا|Patwa
ja|Japanese|ژاپنی|日本語
jv|Javanese|جاوه‌ای|Jawa
kab|Kabyle|قبایلی|Taqbaylit
kl|Kalaallisut|گرینلندی|kalaallisut
kn|Kannada|کانارا|ಕನ್ನಡ
kr|Kanuri|کانوریایی|Kanuri
krl|Karelian|کاریلیانی|karjala
ks|Kashmiri|کشمیری|کٲشُر
csb|Kashubian|کاشوبی|kaszëbsczi jãzëk
kk|Kazakh|قزاقی|қазақ тілі
kha|Khasi|خاسیایی|Khasi
km|Khmer|خمری|ខ្មែរ
ki|Kikuyu|کیکویویی|Gikuyu
rw|Kinyarwanda|کینیارواندایی|Ikinyarwanda
tlh|Klingon|کلینگون|tlhIngan Hol
kv|Komi|کومیایی|коми кыв
kg|Kongo|کنگویی|Kikongo
kok|Konkani|کنکانی|कोंकणी
ko|Korean|کره‌ای|한국어
kri|Krio|کریو|Krio
kj|Kuanyama|کوانیاما|Kuanyama
kum|Kumyk|کومیکی|къумукъ тил
ku|Kurdish|کردی|Kurdî
ku_arab|Kurdish (Arabic)|کردی (عربی)|کوردی
ku_latn|Kurdish (Latin)|کردی (لاتین)|Kurdî
ky|Kyrgyz|قرقیزی|кыргызча
quc|Kʼicheʼ|کیچه‌|Qatzijobʼal
lad|Ladino|لادینو|Ladino
lo|Lao|لائوسی|ລາວ
la|Latin|لاتین|Lingua Latina
es_419|Latin American Spanish|اسپانیایی امریکای لاتین|español latinoamericano
lv|Latvian|لتونیایی|latviešu
apc|Levantine Arabic|عربی شامی|العربية الشامية
lez|Lezghian|لزگی|лезги чӀал
li|Limburgish|لیمبورگی|Limburgs
ln|Lingala|لینگالا|lingála
lt|Lithuanian|لیتوانیایی|lietuvių
jbo|Lojban|لوجبان|lojban
lmo|Lombard|لومبارد|Lombard
nds|Low German|آلمانی سفلی|Neddersass’sch
dsb|Lower Sorbian|صُربی سفلی|dolnoserbšćina
lu|Luba-Katanga|لوبایی‐کاتانگا|Tshiluba
smj|Lule Sami|لوله سامی|julevsámegiella
lb|Luxembourgish|لوگزامبورگی|Lëtzebuergesch
mk|Macedonian|مقدونی|македонски
mai|Maithili|مایدیلی|मैथिली
mg|Malagasy|مالاگاسی|Malagasy
ms|Malay|مالایی|Melayu
ml|Malayalam|مالایالامی|മലയാളം
mt|Maltese|مالتی|Malti
mni|Manipuri|مانیپوری|মৈতৈলোন্
gv|Manx|مانی|Gaelg
mr|Marathi|مراتی|मराठी
mh|Marshallese|مارشالی|Kajin M̧ajeļ
mzn|Mazanderani|مازندرانی|مازرونی
es_mx|Mexican Spanish|اسپانیایی مکزیک|español de México
pal|Middle Persian|پهلوی|پارسی میانه
nan|Min Nan Chinese|چینی مین نان|閩南語
mn|Mongolian|مغولی|монгол
ary|Moroccan Arabic|عربی مراکشی|الدارجة المغربية
mos|Mossi|ماسیایی|Mòoré
mi|Māori|مائوری|Māori
na|Nauru|نائورویی|Dorerin Naoero
nv|Navajo|ناواهویی|Diné bizaad
ng|Ndonga|اندونگایی|Oshindonga
nap|Neapolitan|ناپلی|napulitano
ne|Nepali|نپالی|नेपाली
en_nz|New Zealand English|انگلیسی نیوزیلند|New Zealand English
new|Newari|نواریایی|नेपाल भाषा
nd|North Ndebele|انده‌بله‌ای شمالی|isiNdebele
kmr|Northern Kurdish (Kurmanji)|کردی کرمانجی|Kurmancî
lrc|Northern Luri|لری شمالی|لری
se|Northern Sami|سامی شمالی|davvisámegiella
nso|Northern Sotho|سوتویی شمالی|Sesotho sa Leboa
no|Norwegian|نروژی|norsk
nb|Norwegian Bokmål|نروژی بوک‌مُل|norsk bokmål
nn|Norwegian Nynorsk|نروژی نی‌نُشک|norsk nynorsk
ny|Nyanja|نیانجایی|Chichewa
oc|Occitan|اکسیتان|occitan
or|Odia|اوریه‌ای|ଓଡ଼ିଆ
oj|Ojibwa|اوجیبوایی|Anishinaabemowin
om|Oromo|اورومویی|Oromoo
os|Ossetic|آسی|ирон
pi|Pali|پالی|पालि
pam|Pampanga|پامپانگایی|Kapampangan
pag|Pangasinan|پانگاسینانی|Pangasinan
pap|Papiamento|پاپیامنتو|Papiamentu
ps|Pashto|پشتو|پښتو
fa|Persian|فارسی|فارسی
fa_ir|Persian (Iran)|فارسی (ایران)|فارسی (ایران)
pl|Polish|لهستانی|polski
pt|Portuguese|پرتغالی|português
pa|Punjabi|پنجابی|ਪੰਜਾਬੀ
pa_arab|Punjabi (Arabic)|پنجابی (عربی)|پنجابی (عربی)
pa_guru|Punjabi (Gurmukhi)|پنجابی (گورومخی)|ਪੰਜਾਬੀ (ਗੁਰਮੁਖੀ)
qu|Quechua|کچوایی|Runasimi
raj|Rajasthani|راجستانی|राजस्थानी
ro|Romanian|رومانیایی|română
ro_md|Romanian (Moldova)|رومانیایی (مولداوی)|română (Republica Moldova)
rm|Romansh|رومانش|rumantsch
rmy|Romany|رومانویی|romani čhib
rn|Rundi|روندیایی|Ikirundi
ru|Russian|روسی|русский
ru_ua|Russian (Ukraine)|روسی (اوکراین)|русский (Украина)
sm|Samoan|ساموآیی|Gagana Sāmoa
sg|Sango|سانگو|Sängö
sa|Sanskrit|سانسکریت|संस्कृत भाषा
sat|Santali|سانتالی|ᱥᱟᱱᱛᱟᱲᱤ
skr|Saraiki|سرائیکی|سرائیکی
sc|Sardinian|ساردینیایی|sardu
gd|Scottish Gaelic|گیلی اسکاتلندی|Gàidhlig
sr|Serbian|صربی|српски
sr_cyrl|Serbian (Cyrillic)|صربی (سیریلی)|српски (ћирилица)
sr_latn|Serbian (Latin)|صربی (لاتین)|srpski (latinica)
shn|Shan|شانی|တႆး
sn|Shona|شونایی|chiShona
ii|Sichuan Yi|یی سیچوان|ꆈꌠꉙ
scn|Sicilian|سیسیلی|sicilianu
bla|Siksiká|سیکسیکا|ᓱᖽᐧᖿ
zh_hans|Simplified Chinese|چینی ساده‌شده|简体中文
sd|Sindhi|سندی|سنڌي
si|Sinhala|سینهالی|සිංහල
sms|Skolt Sami|اسکولت سامی|sääʹmǩiõll
sk|Slovak|اسلواکی|slovenčina
sl|Slovenian|اسلوونیایی|slovenščina
sog|Sogdian|سغدی|سغدی
so|Somali|سومالیایی|Soomaali
en_za|South African English|انگلیسی آفریقای جنوبی|South African English
azb|South Azerbaijani|ترکی آذربایجانی جنوبی|تورکجه
nr|South Ndebele|انده‌بله‌ای جنوبی|isiNdebele
sdh|Southern Kurdish|کردی جنوبی|کوردی باشووری
sma|Southern Sami|سامی جنوبی|åarjelsaemien
st|Southern Sotho|سوتوی جنوبی|Sesotho
es|Spanish|اسپانیایی|español
zgh|Standard Moroccan Tamazight|آمازیغی معیار مراکش|ⵜⴰⵎⴰⵣⵉⵖⵜ
su|Sundanese|سوندایی|Basa Sunda
sw|Swahili|سواحیلی|Kiswahili
sw_ke|Swahili (Kenya)|سواحیلی (کنیا)|Kiswahili (Kenya)
sw_tz|Swahili (Tanzania)|سواحیلی (تانزانیا)|Kiswahili (Tanzania)
ss|Swati|سوازیایی|siSwati
sv|Swedish|سوئدی|svenska
sv_fi|Swedish (Finland)|سوئدی (فنلاند)|svenska (Finland)
fr_ch|Swiss French|فرانسوی سوئیس|français suisse
gsw|Swiss German|آلمانی سوئیسی|Schwiizertüütsch
de_ch|Swiss High German|آلمانی معیار سوئیس|Schweizer Hochdeutsch
it_ch|Swiss Italian|ایتالیایی سوئیس|italiano svizzero
syr|Syriac|سریانی|ܣܘܪܝܝܐ
tl|Tagalog|تاگالوگ|Tagalog
ty|Tahitian|تاهیتیایی|Reo Tahiti
tg|Tajik|تاجیکی|тоҷикӣ
tly|Talysh|تالشی|Tolışi
ta|Tamil|تامیلی|தமிழ்
tt|Tatar|تاتاری|татар
te|Telugu|تلوگویی|తెలుగు
tet|Tetum|تتومی|Tetun
th|Thai|تایلندی|ไทย
bo|Tibetan|تبتی|བོད་སྐད་
ti|Tigrinya|تیگرینیایی|ትግርኛ
tiv|Tiv|تیوی|Tiv
tpi|Tok Pisin|توک‌پیسینی|Tok Pisin
tok|Toki Pona|توکی پونا|toki pona
to|Tongan|تونگایی|lea fakatonga
zh_hant|Traditional Chinese|چینی سنتی|繁體中文
ts|Tsonga|تسونگایی|itsonga
tn|Tswana|تسوانایی|Setswana
tcy|Tulu|تولو|ತುಳು
tum|Tumbuka|تومبوکایی|chiTumbuka
aeb|Tunisian Arabic|عربی تونسی|تونسي
tr|Turkish|ترکی استانبولی|Türkçe
tk|Turkmen|ترکمنی|türkmen dili
tw|Twi|تویی|Twi
kcg|Tyap|تیاپی|Tyap
udm|Udmurt|اودمورتی|удмурт кыл
uk|Ukrainian|اوکراینی|українська
hsb|Upper Sorbian|صُربی علیا|hornjoserbšćina
ur|Urdu|اردو|اردو
ug|Uyghur|اویغوری|ئۇيغۇرچە
uz|Uzbek|ازبکی|o‘zbek
uz_cyrl|Uzbek (Cyrillic)|ازبکی (سیریلی)|ўзбекча (Кирил)
uz_latn|Uzbek (Latin)|ازبکی (لاتین)|o‘zbek (lotin)
ve|Venda|وندایی|Tshivenḓa
vec|Venetian|ونیزی|veneto
vi|Vietnamese|ویتنامی|Tiếng Việt
vo|Volapük|ولاپوک|Volapük
wa|Walloon|والونی|walon
war|Waray|وارایی|Winaray
cy|Welsh|ولزی|Cymraeg
fy|Western Frisian|فریسی غربی|Frysk
pnb|Western Panjabi|لاهندا|پنجابی
wo|Wolof|ولوفی|Wolof
wuu|Wu Chinese|وو چینی|吳語
xh|Xhosa|خوسایی|IsiXhosa
sah|Yakut|یاقوتی|саха тыла
yi|Yiddish|یدی|ייִדיש
yo|Yoruba|یوروبایی|Èdè Yorùbá
za|Zhuang|ژوانگی|Vahcuengh
zu|Zulu|زولویی|isiZulu`

export const languages = Object.freeze(
  catalogue.split('\n').map((line) => {
    const [code, en, fa, native] = line.split('|')
    return Object.freeze({ code, en, fa, native })
  }),
)
// The selected interface language and currency never set the document languages.
export function initialPair(settings, route = '/') {
  const preferred =
    route === '/persian-to-english'
      ? ['fa', 'en']
      : route === '/english-to-persian'
        ? ['en', 'fa']
        : ['it', 'es']
  const enabled = languages
    .map((l) => l.code)
    .filter((code) => !settings.disabledLanguages?.includes(code))
  const codes = [...new Set([...preferred.filter((k) => enabled.includes(k)), ...enabled])]
  return codes.slice(0, 2).join('-')
}

const byCode = new Map(languages.map((item) => [item.code, item]))
export const nameLimit = 40
export function languageName(code, fa = false, customName = '') {
  if (code === 'other') return customName || (fa ? 'زبان دیگر' : 'Other language')
  const lang = byCode.get(code)
  return lang ? (fa ? lang.fa : lang.en) : code
}
export function pairLabel(item, fa = false) {
  const [from, to] = item.direction.split('-')
  return (
    languageName(from, fa, item.sourceName) +
    (fa ? ' به ' : ' to ') +
    languageName(to, fa, item.targetName)
  )
}

// Treat differences in spacing, casing, joiners and punctuation as the same name.
const key = (value) =>
  value
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, '')
const labels = new Map()
let ready = false
// An unlisted request must not bypass the price or disabled flag by using
// a translated catalogue name. Only build the alias index for this path.
function loadAliases() {
  if (ready) return
  const readers = siteCodes.map(languageNames)
  for (const { code, en, fa, native } of languages) {
    for (const name of [code, en, fa, native, ...readers.map((read) => read(code))]) {
      if (!name) continue
      const id = key(name)
      if (!labels.has(id)) labels.set(id, new Set())
      labels.get(id).add(code)
    }
  }
  ready = true
}
function unlistedName(value) {
  if (
    typeof value !== 'string' ||
    value.length > nameLimit * 2 ||
    /[\p{L}\p{N}]\.[\p{L}\p{N}]{2,}/u.test(value) ||
    !/^[\p{L}\p{M}\p{N} \u200c\u200d'’.()،,·‐–-]+$/u.test(value)
  )
    throw new RangeError('Enter a language name without links, line breaks or symbols.')
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ')
  if (!/\p{L}/u.test(name) || [...name].length > nameLimit)
    throw new RangeError('Enter a language name up to 40 characters.')
  return name
}

// Only store free text for a deliberately unlisted language. A client cannot
// replace a catalogue label on a receipt, quote or certificate.
export function parsePair(input, settings = {}) {
  const direction = input?.direction
  if (typeof direction !== 'string' || direction.length > 35 || direction.split('-').length !== 2)
    throw new RangeError('Choose a source and target language.')
  const [from, to] = direction.split('-')
  const disabled = new Set(settings.disabledLanguages || [])
  const check = (code, value) => {
    if (code === 'other') {
      if (settings.allowUnlisted === false)
        throw new RangeError('Requests for unlisted languages are unavailable.')
      const name = unlistedName(value)
      loadAliases()
      const aliases = labels.get(key(name))
      if (aliases && [...aliases].some((alias) => disabled.has(alias)))
        throw new RangeError('This language is unavailable.')
      // A named catalogue entry must use its own rate, even if a customer
      // types its script, region code or translated name into the other field.
      if (settings.euroVersion && aliases && input.baseCurrency !== 'USD')
        throw new RangeError('Choose this language from the list for its correct price.')
      return name
    }
    if (!byCode.has(code) || disabled.has(code)) throw new RangeError('Choose an available language.')
    return ''
  }
  const sourceName = check(from, input.sourceName)
  const targetName = check(to, input.targetName)
  const sources = sourceName ? labels.get(key(sourceName)) : new Set([from])
  const targets = targetName ? labels.get(key(targetName)) : new Set([to])
  if (
    (sources && targets && [...sources].some((code) => targets.has(code))) ||
    (sourceName && targetName && key(sourceName) === key(targetName))
  )
    throw new RangeError('Choose two different languages.')
  return { direction, sourceName, targetName }
}
