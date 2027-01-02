// Replace only the previous stock wording. Preserve staff-authored policies,
// consent history and the currency agreed for every existing transaction.
const revisions = [
  [
    'New estimates and budgets are in euros (EUR).',
    'Plan prices and staff quotes use a euro (EUR) base. Enter your optional Custom budget in the selected payment currency. A proposed budget does not set the final price.',
  ],
  [
    'برآوردها و بودجه سفارش‌های جدید به یورو (EUR) هستند.',
    'مبنای محاسبه قیمت طرح‌ها و پیشنهاد نوا یورو (EUR) است. بودجه اختیاری طرح سفارشی را با ارز انتخابی برای پرداخت وارد کنید. بودجه پیشنهادی تعیین‌کننده مبلغ نهایی نیست.',
  ],
  [
    'Select where you are ordering from before submission.',
    'Select your payment currency before submission.',
  ],
  ['محل ثبت سفارش را پیش از ارسال انتخاب کنید', 'ارز پرداخت را پیش از ارسال انتخاب کنید'],
  [
    'For orders from Iran, select Iran when ordering.',
    'For orders from Iran, select Iranian rial (IRR) as your payment currency.',
  ],
  [
    'برای سفارش از ایران، هنگام ثبت سفارش گزینه ایران را انتخاب کنید.',
    'برای سفارش از ایران، ریال ایران (IRR) را به عنوان ارز پرداخت انتخاب کنید.',
  ],
]
export function upgradeCurrencyCopy(settings) {
  for (const [oldText, newText] of revisions) {
    for (const field of ['rulesEn', 'rulesFa'])
      settings[field] = settings[field].replaceAll(oldText, newText)
  }
}
