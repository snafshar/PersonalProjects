export async function switchInterface(page) {
  const picker = page.locator('header select[name=siteLanguage]')
  const locale = (await picker.inputValue()) === 'en' ? 'fa' : 'en'
  await picker.selectOption(locale)
  await page.locator('html[lang="' + locale + '"]').waitFor()
}
