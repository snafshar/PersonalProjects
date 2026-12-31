import { createHash } from 'node:crypto'
import { paymentFaqEn, paymentFaqFa } from '../shared/home.js'
import { planRulesEn, planRulesFa, paymentRulesEn, paymentRulesFa } from '../shared/content.js'

// Fingerprints of the original bilingual defaults let us recognize untouched
// paragraphs and FAQ rows without overwriting admin edits or storing a second copy.
const previous = {
  faqEn: [
    '4d9f63516ac3b535d73ed8961e8f3c747bfe79d5095a3657379d5d88258f24df',
    'b2ad8d05b7fa674cc1900214bcd0c154cbc201aae8addbf78fa2114b5453346a',
    '683f016471a934174b4810c6f5bc715cc5f90ae4088b062cd2a272b68d585451',
    '102ffe4a98b44176a3d9a85fae19fa244f12d2759a74867b6d9892718e855828',
    '71bf4e9caa38a1428631104dab39a66dcd639e32d54a00ca844fbe114f79c92f',
  ],
  faqFa: [
    '160cf3fc7afe7fcbf2e9e4b0897f79df390b87e3d7941e4bd979db44a5f980b9',
    '0c37242849186bbb9c6111bf6f31a26dd3ae75231e7a1a1a2718ec9a1950d17b',
    '82370698e0f6a11efc9b53d4947caa19e5a08b4fa408cba915ed1771efedb47e',
    '750e0d5bc52cd19818380a8390b50ece0171b930b045f719fe06be1b51a3efcd',
    'f7c1a658dd2d454bb1a28800ecaad50e0c503ef01122428fe12dff87dc9b8c84',
  ],
  stepsEn: [
    '96496f4e44b979ded3e5fcc6b56d57a9de58aed46cdf9198ed89a9e8d3a17684',
    'd49690454bcb1aa61ef4c199c765035cf18ace28d8a0b212e333f694f46658e1',
    'f99cfb94cfe7628a21cc2704382bcb5f7cad9c8604023e85773f79ff0cd16cdb',
  ],
  stepsFa: [
    'dcbdc4c5d319072b9eae0fb38ddff1d56cc12c1067ef3fe866971f4b8e58cd1d',
    '899ce50c53f286edba1a412335d33468f640b7f85840b2a3576e7167831872f5',
    '67da0e47b998418b89afb83e9205c3e745ccf4ba632f094d4221b02f38c6509a',
  ],
  aboutEn: 'ab536e0fde8e231b13506a334fac763c84eedb4824e9a8c3d81820ee6f8185f5',
  aboutFa: 'a9d439bb901f542cb594a2008319f8adf451dbb67eda1a8643b05660c89fc9c8',
  rulesEn: '0b8d35a86f72d89e54f20d6adc6cfce3c7c92ef3a517153cf23dca8fd333a4ac',
  rulesFa: '0f811f62ab42e65ebb144c7993aee871888fc09f5cb1d647dc8988a6ba94921a',
}
const key = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function upgradePlanContent(settings, defaults) {
  for (const lang of ['En', 'Fa']) {
    for (const group of ['faq', 'steps']) {
      const field = group + lang
      settings[field] = settings[field].map((row) => {
        const index = previous[field].indexOf(key(row))
        return index >= 0 ? defaults[field][index] : row
      })
      if (group === 'faq') {
        for (const pair of defaults[field].slice(previous[field].length)) {
          if (settings[field].length < 12 && !settings[field].some(([question]) => question === pair[0]))
            settings[field].push(pair)
        }
      }
    }
    const about = 'about' + lang
    if (key(settings[about]) === previous[about]) settings[about] = defaults[about]
    const rules = 'rules' + lang
    const supplement = lang === 'En' ? planRulesEn : planRulesFa
    if (key(settings[rules]) === previous[rules]) settings[rules] = defaults[rules]
    else if (!settings[rules].includes(supplement)) settings[rules] += '\n\n' + supplement
  }
}

export function upgradePaymentContent(settings) {
  for (const [lang, oldText, newText, supplement, faqs] of [
    ['En', 'Prices are in US dollars.', 'Base prices are in US dollars.', paymentRulesEn, paymentFaqEn],
    [
      'Fa',
      'قیمت‌ها به دلار آمریکا هستند.',
      'قیمت‌های پایه به دلار آمریکا هستند.',
      paymentRulesFa,
      paymentFaqFa,
    ],
  ]) {
    const rules = 'rules' + lang
    settings[rules] = settings[rules].replace(oldText, newText)
    if (!settings[rules].includes(supplement)) settings[rules] += '\n\n' + supplement
    const rows = settings['faq' + lang]
    for (const row of faqs)
      if (rows.length < 12 && !rows.some(([question]) => question === row[0])) rows.push(row)
  }
}
