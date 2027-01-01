import { createHash } from 'node:crypto'
import { posts } from '../shared/posts.js'
import { paymentRulesEn, paymentRulesFa } from '../shared/content.js'

// Match the original V2 text paragraph by paragraph. Entries point to the
// corresponding bilingual defaults. Unknown and edited content stays intact.
const originals = {
  faqEn: {
    '829a43bb2df3e032f1acfaf80a43407ddda761581bed17c601c4fa8e4d555c6f': 1,
    '71824cba4a315622c8e430873fcbca649191f9dbe9712571f248df1fd729b58c': 7,
  },
  rulesEn: {
    d30fe8310721970dd9a27fd90b76844e3343ad34384fc399c40cfa1ade432c1b: 6,
    bb8d690ae2a8074814c05f03a562c061b067e1478e4c66574af61e751a88fa5d: 19,
    '3a97f38caf92a9f625f1d269780ba7236e2c5d8312c7989456cf96ed7bf8e294': 39,
    eb88746c42fee82924b38b15ce8db7995b77d88cf1ec5bea0be3f910f7cb4328: 44,
    '9d2364ba9baa4950ce4c61cd9a13e8ff73cc2e9b05e315f06db4033a87c68578': 45,
    '2a9888c7a99581eff0b4c54ec55d1fd898f17fd066b45e9c286e0d83c3fcb247': 48,
  },
  faqFa: {
    dfff8e97778274d8d1a75bb350406d794baaf95778c26469fdaeb984596e0768: 1,
    a065e6bfafd829a80f18abeecd4105d2dc70353c21b2f92024dcec6a3e9290e6: 7,
  },
  rulesFa: {
    '56907da58375fedc569b93dcea51efa15c2063122a3fa99b6a369a4e22199e0e': 6,
    '1fabd4d8e263a90d0129c7df508174add6a0fff9af0ecaa5be3850781ab54461': 19,
    '8ac6e91e4e3646c74067d25193d7840f1c8497591fb94225e3a8935990cfecf2': 39,
    f6b8b650c5e1569912b8fd60f0203d22cfa5b3a872b15bd8c02d46993692e8f1: 44,
    '581695e5d78b983d38032a57bc241cc4d2ef1de50ac4b3b17ad0be3be8acd126': 45,
    a5dffbebb7c7fc456cfbd7b4730e4a7660920f069bb9096ad8d240c1e4c5a75b: 48,
  },
  article: [
    '3f8f8161160f0ef9dc605f1ad0f69c557678ee98189b3754a4e6757f33cd0a9f',
    '706a73299205c066e2c8f445afe62fa3fed11e0483a484227e763d5dfc154030',
  ],
}
const key = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export function upgradeEuroContent(settings, defaults) {
  for (const lang of ['En', 'Fa']) {
    const rules = 'rules' + lang
    const faq = 'faq' + lang
    const next = defaults[rules].split('\n\n')
    const rows = settings[rules].split('\n\n').map((p) => next[originals[rules][key(p)]] ?? p)
    const [heading, pricing, , domestic, iran] = (lang === 'En' ? paymentRulesEn : paymentRulesFa).split(
      '\n\n',
    )
    if (!rows.includes(iran)) rows.push(domestic, iran)
    if (!rows.includes(pricing)) rows.unshift(heading, pricing)
    settings[rules] = rows.join('\n\n')
    settings[faq] = settings[faq].map((row) => defaults[faq][originals[faq][key(row)]] ?? row)
  }
}

// Only replace unchanged, shipped text. A draft can differ from the live version.
export function updatePricingArticle(db) {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='blogPosts'").get()) return
  const post = posts.find((row) => row.slug === 'translation-price-word-count')
  const saved = db.prepare('SELECT id,draft,live FROM blogPosts WHERE slug=?').get(post.slug)
  if (!saved) return
  const update = (raw) => {
    if (!raw) return raw
    const article = JSON.parse(raw)
    let changed = false
    for (const [i, field] of ['bodyEn', 'bodyFa'].entries()) {
      if (typeof article[field] === 'string' && key(article[field]) === originals.article[i]) {
        article[field] = post[field]
        changed = true
      }
    }
    return changed ? JSON.stringify(article) : raw
  }
  const draft = update(saved.draft),
    live = update(saved.live)
  if (draft === saved.draft && live === saved.live) return
  const now = new Date().toISOString()
  db.prepare(
    'UPDATE blogPosts SET draft=?,live=?,revision=revision+1,editedAt=?,updatedAt=CASE WHEN ? THEN ? ELSE updatedAt END WHERE id=?',
  ).run(draft, live, now, Number(live !== saved.live), now, saved.id)
}
