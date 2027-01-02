import { message, localeTag, siteCodes, isRtl, localeNumber, localized } from '../shared/locale.js'
import { localNotice } from './mail-locales.mjs'
// Each audience gets a headline and one next step. Keep customer-entered text,
// payment details and document metadata in the authenticated application.
const messages = {
  'order.received': {
    customer: [
      [
        'We received your order',
        'We’ll review your request. Check the language direction and instructions in My orders. If anything needs changing, open a ticket for this order.',
      ],
      [
        'سفارش شما ثبت شد',
        'درخواست شما را بررسی می‌کنیم. زبان مبدأ و مقصد و توضیحات را در «سفارش‌های من» ببینید. اگر چیزی نیاز به اصلاح دارد، برای همین سفارش تیکت بفرستید.',
      ],
    ],
    admin: [
      [
        'New translation order',
        'Check the source, language direction and instructions in Orders. Accept the request when the team can take it on.',
      ],
      [
        'سفارش ترجمه جدید',
        'در بخش سفارش‌ها، متن مبدأ، جهت ترجمه و توضیحات مشتری را بررسی کنید. اگر امکان انجام کار هست، سفارش را بپذیرید.',
      ],
    ],
  },
  'order.accepted': {
    customer: [
      [
        'Your order was accepted',
        'Check Payment details for the current payment status. The turnaround estimate starts once we confirm payment and receive all required materials.',
      ],
      [
        'سفارش شما پذیرفته شد',
        'وضعیت پرداخت را در «جزئیات پرداخت» ببینید. زمان تقریبی تحویل از تأیید پرداخت و دریافت همه مدارک لازم محاسبه می‌شود.',
      ],
    ],
    admin: [
      [
        'Order accepted',
        'Check the payment status and make sure all required materials are available. If a link is still needed, assign one in Payments.',
      ],
      [
        'سفارش پذیرفته شد',
        'وضعیت پرداخت و کامل بودن مدارک را بررسی کنید. اگر هنوز لینک پرداخت لازم است، آن را در بخش پرداخت‌ها ثبت کنید.',
      ],
    ],
  },
  'order.started': {
    customer: [
      [
        'Your translation is underway',
        'Our team has started work. You can follow the order in your account. Send any questions or new instructions through a support ticket.',
      ],
      [
        'ترجمه سفارش شما آغاز شد',
        'تیم ما کار روی ترجمه را شروع کرده است. وضعیت سفارش را در حسابتان پیگیری کنید و پرسش‌ها یا توضیحات تازه را با تیکت بفرستید.',
      ],
    ],
    admin: [
      [
        'Translation started',
        'Review the customer’s instructions and agreed timing in Orders. Use a ticket if you need clarification.',
      ],
      [
        'ترجمه آغاز شد',
        'توضیحات مشتری و زمان توافق‌شده را در بخش سفارش‌ها مرور کنید. در صورت نیاز به توضیح بیشتر، از طریق تیکت پیگیری کنید.',
      ],
    ],
  },
  'order.paused': {
    customer: [
      [
        'Your translation is on hold',
        'Check your order and support tickets for updates. If you have a deadline, ask support to confirm the revised timing.',
      ],
      [
        'ترجمه شما موقتاً متوقف شد',
        'وضعیت سفارش و تیکت‌های پشتیبانی را بررسی کنید. اگر مهلت مشخصی دارید، زمان جدید تحویل را از پشتیبانی بپرسید.',
      ],
    ],
    admin: [
      [
        'Translation paused',
        'Review what is preventing work from continuing. Update the customer about any change in timing before resuming the order.',
      ],
      [
        'ترجمه موقتاً متوقف شد',
        'علت توقف را بررسی کنید. پیش از ادامه کار، هر تغییری در زمان تحویل را به مشتری اطلاع دهید.',
      ],
    ],
  },
  'order.cancelled': {
    customer: [
      [
        'Your order was cancelled',
        'Do not pay using any earlier checkout page. If you were charged, check Payment details and contact support through your account.',
      ],
      [
        'سفارش شما لغو شد',
        'از صفحه‌های پرداخت قبلی استفاده نکنید. اگر مبلغی از حسابتان کم شده، جزئیات پرداخت را بررسی و از داخل حسابتان با پشتیبانی تماس بگیرید.',
      ],
    ],
    admin: [
      [
        'Order cancelled',
        'Stop work on this order and disable any previous checkout at the provider. Check for outstanding payment questions in Tickets.',
      ],
      [
        'سفارش لغو شد',
        'کار روی این سفارش را متوقف و هر لینک پرداخت قبلی را در درگاه غیرفعال کنید. تیکت‌های مرتبط با پرداخت را بررسی کنید.',
      ],
    ],
  },
  'order.reopened': {
    customer: [
      [
        'Your order was reopened',
        'Review the current order details and check the payment status in your account. Wait for a current link before making a payment.',
      ],
      [
        'سفارش شما دوباره باز شد',
        'جزئیات سفارش و وضعیت پرداخت را در حسابتان بررسی کنید. پیش از پرداخت منتظر لینک معتبر همین سفارش بمانید.',
      ],
    ],
    admin: [
      [
        'Order reopened',
        'Recheck the scope and timing before resuming work. Review the current payment status and assign a fresh link if needed.',
      ],
      [
        'سفارش دوباره باز شد',
        'پیش از ادامه کار، محدوده پروژه و زمان تحویل را دوباره بررسی کنید. وضعیت پرداخت را ببینید و در صورت نیاز لینک تازه‌ای ثبت کنید.',
      ],
    ],
  },
  'order.delivered': {
    customer: [
      [
        'Your translation is ready',
        'Open My orders to download your translation. If you need a correction, send a ticket from this order.',
      ],
      [
        'ترجمه شما آماده است',
        'برای دریافت ترجمه، بخش «سفارش‌های من» را باز کنید. اگر اصلاحی لازم است، از همان سفارش تیکت بفرستید.',
      ],
    ],
    admin: [
      [
        'Translation delivered',
        'The customer can now download the translation. Check support tickets for questions or correction requests.',
      ],
      [
        'ترجمه تحویل شد',
        'مشتری اکنون می‌تواند ترجمه را دریافت کند. تیکت‌ها را برای پیگیری پرسش‌ها یا درخواست اصلاح بررسی کنید.',
      ],
    ],
  },
  'order.replaced': {
    customer: [
      [
        'Your revised translation is ready',
        'Download the latest translation from My orders and use it in place of your previous copy.',
      ],
      [
        'نسخه اصلاح‌شده ترجمه آماده است',
        'تازه‌ترین نسخه را از «سفارش‌های من» دریافت کنید و به جای نسخه قبلی به کار ببرید.',
      ],
    ],
    admin: [
      [
        'Translation replaced',
        'The latest translation is available to the customer. Follow up on any related correction ticket.',
      ],
      [
        'نسخه جدید ترجمه جایگزین شد',
        'آخرین نسخه ترجمه در دسترس مشتری است. اگر تیکتی برای اصلاح ثبت شده، آن را پیگیری کنید.',
      ],
    ],
  },
  'payment.quote': {
    customer: [
      [
        'Review your revised estimate',
        'Open Payment details to review the new price, turnaround and explanation. You can accept or decline before any payment.',
      ],
      [
        'برآورد جدید را بررسی کنید',
        'مبلغ، زمان تحویل و توضیحات جدید را در جزئیات پرداخت ببینید. پیش از پرداخت می‌توانید پیشنهاد را بپذیرید یا رد کنید.',
      ],
    ],
    admin: [
      [
        'Revised estimate sent',
        'Wait for the customer to approve the revised terms before preparing a payment link.',
      ],
      [
        'برآورد جدید ارسال شد',
        'پیش از آماده کردن لینک پرداخت، منتظر تأیید شرایط جدید از سوی مشتری بمانید.',
      ],
    ],
  },
  'payment.quote_accepted': {
    customer: [
      [
        'Revised estimate accepted',
        'Your new terms are saved. Review the exact amount in Payment details before using your assigned link.',
      ],
      [
        'برآورد جدید پذیرفته شد',
        'شرایط جدید شما ذخیره شد. پیش از استفاده از لینک اختصاصی سفارش، مبلغ دقیق را در جزئیات پرداخت بررسی کنید.',
      ],
    ],
    admin: [
      [
        'Customer approved the new price',
        'Check the approved terms and issue a dedicated payment link for the exact order and amount.',
      ],
      [
        'مشتری قیمت جدید را تأیید کرد',
        'شرایط تأییدشده را بررسی کنید و برای سفارش و مبلغ دقیق آن یک لینک پرداخت اختصاصی ایجاد کنید.',
      ],
    ],
  },
  'payment.quote_declined': {
    customer: [
      [
        'Revised estimate declined',
        'No payment is needed. Use a support ticket if you want to discuss your instructions or a different quote.',
      ],
      [
        'برآورد جدید رد شد',
        'نیازی به پرداخت نیست. برای بررسی دستورالعمل‌ها یا درخواست قیمت دیگری می‌توانید تیکت پشتیبانی ثبت کنید.',
      ],
    ],
    admin: [
      [
        'Customer declined the new price',
        'Contact the customer through support to discuss alternatives or close the order. Do not collect payment.',
      ],
      [
        'مشتری قیمت جدید را رد کرد',
        'از طریق پشتیبانی درباره راه‌حل‌های دیگر با مشتری صحبت کنید یا سفارش را ببندید. وجهی دریافت نکنید.',
      ],
    ],
  },
  'payment.assigned': {
    customer: [
      [
        'Your payment link is ready',
        'Sign in and open Payment details. Check the amount, currency and payee before continuing to the provider. If you already paid, report the transaction in your account.',
      ],
      [
        'لینک پرداخت شما آماده است',
        'وارد حساب شوید و «جزئیات پرداخت» را باز کنید. پیش از پرداخت، مبلغ، ارز و نام گیرنده را بررسی کنید. اگر قبلاً پرداخت کرده‌اید، تراکنش را در حسابتان اعلام کنید.',
      ],
    ],
    admin: [
      [
        'Payment link assigned',
        'The customer can open checkout from Payment details. Wait for the provider to confirm settlement before recording payment.',
      ],
      [
        'لینک پرداخت ثبت شد',
        'مشتری می‌تواند از بخش جزئیات پرداخت وارد درگاه شود. پیش از ثبت پرداخت، تسویه تراکنش را در درگاه بررسی کنید.',
      ],
    ],
  },
  'payment.replaced': {
    customer: [
      [
        'Your payment link changed',
        'Close any previous payment page and check the latest details in your account. If you already paid, contact support before trying again.',
      ],
      [
        'لینک پرداخت شما تغییر کرد',
        'صفحه پرداخت قبلی را ببندید و تازه‌ترین جزئیات را در حسابتان ببینید. اگر قبلاً پرداخت کرده‌اید، پیش از تلاش دوباره با پشتیبانی تماس بگیرید.',
      ],
    ],
    admin: [
      [
        'Payment link replaced',
        'Disable the old link at the provider and check whether any payment is still pending on it.',
      ],
      [
        'لینک پرداخت جایگزین شد',
        'لینک قبلی را در درگاه غیرفعال کنید و ببینید آیا تراکنشی با آن لینک هنوز در انتظار تأیید است.',
      ],
    ],
  },
  'payment.removed': {
    customer: [
      [
        'The previous payment link was removed',
        'Close any previous checkout page. Check your account for updates and contact support if a payment is already in progress.',
      ],
      [
        'لینک پرداخت قبلی حذف شد',
        'صفحه پرداخت قبلی را ببندید. وضعیت را در حسابتان پیگیری کنید و اگر پرداختی در جریان است با پشتیبانی تماس بگیرید.',
      ],
    ],
    admin: [
      [
        'Payment link removed',
        'Disable the checkout at the provider. Check for pending transactions before assigning another link.',
      ],
      [
        'لینک پرداخت حذف شد',
        'لینک را در درگاه هم غیرفعال کنید. پیش از ثبت لینک دیگر، تراکنش‌های در انتظار تأیید را بررسی کنید.',
      ],
    ],
  },
  'payment.reported': {
    customer: [
      [
        'Your payment is under review',
        'We received your transaction reference. Please wait while we verify it with the provider. Do not pay again.',
      ],
      [
        'پرداخت شما در حال بررسی است',
        'شناسه تراکنش شما را دریافت کردیم. لطفاً تا پایان بررسی در درگاه صبر کنید و دوباره پرداخت نکنید.',
      ],
    ],
    admin: [
      [
        'Payment needs verification',
        'The customer submitted a transaction reference. Check the payer, order, amount, currency and settlement status directly with the provider.',
      ],
      [
        'پرداخت نیاز به بررسی دارد',
        'مشتری شناسه تراکنش را ارسال کرده است. پرداخت‌کننده، سفارش، مبلغ، ارز و وضعیت تسویه را مستقیماً در درگاه بررسی کنید.',
      ],
    ],
  },
  'payment.rejected': {
    customer: [
      [
        'We could not verify your payment',
        'Read the team’s note in Payment details. Check the reference on your receipt and contact support if you were charged. Avoid paying twice.',
      ],
      [
        'امکان تأیید پرداخت شما نبود',
        'پیام تیم را در «جزئیات پرداخت» بخوانید. شناسه روی رسید را بررسی کنید و در صورت کسر وجه با پشتیبانی تماس بگیرید. از پرداخت دوباره خودداری کنید.',
      ],
    ],
    admin: [
      [
        'Payment could not be verified',
        'The customer can see the review note and submit a corrected reference. Follow up on any unsettled transaction with the provider.',
      ],
      [
        'پرداخت تأیید نشد',
        'مشتری می‌تواند توضیح ثبت‌شده را ببیند و شناسه درست را ارسال کند. اگر تراکنشی هنوز تسویه نشده، آن را در درگاه پیگیری کنید.',
      ],
    ],
  },
  'payment.paid': {
    customer: [
      [
        'Your payment is confirmed',
        'Your receipt is available in Payment details. You can follow the translation in My orders. No further payment is due.',
      ],
      [
        'پرداخت شما تأیید شد',
        'رسید شما در «جزئیات پرداخت» در دسترس است. ترجمه را در «سفارش‌های من» پیگیری کنید. نیازی به پرداخت دوباره نیست.',
      ],
    ],
    admin: [
      [
        'Payment confirmed',
        'Payment is recorded. Check that the team has the required materials and update the order when translation starts.',
      ],
      [
        'پرداخت تأیید شد',
        'پرداخت ثبت شده است. از کامل بودن مدارک مطمئن شوید و هنگام آغاز ترجمه، وضعیت سفارش را به‌روز کنید.',
      ],
    ],
  },
  'payment.refunded': {
    customer: [
      [
        'Your full refund is confirmed',
        'You can view the refund record in Payment details. Your bank may need additional time to credit your account.',
      ],
      [
        'بازپرداخت کامل شما تأیید شد',
        'رسید بازپرداخت را در «جزئیات پرداخت» ببینید. واریز وجه به حساب شما ممکن است بسته به بانک کمی زمان ببرد.',
      ],
    ],
    admin: [
      [
        'Full refund recorded',
        'The refund record is available to the customer. Check the order status and follow up on any related support ticket.',
      ],
      [
        'بازپرداخت کامل ثبت شد',
        'رسید بازپرداخت در دسترس مشتری است. وضعیت سفارش و تیکت‌های مرتبط را بررسی کنید.',
      ],
    ],
  },
  'proposal.received': {
    customer: [
      [
        'We received your custom request',
        'We’ll review the scope, deadline and budget. You can track the request and review any quote in your account before placing an order.',
      ],
      [
        'درخواست سفارشی شما ثبت شد',
        'شرح کار، مهلت و بودجه را بررسی می‌کنیم. پیش از ثبت سفارش می‌توانید درخواست را پیگیری کنید و پیشنهاد ما را در حسابتان ببینید.',
      ],
    ],
    admin: [
      [
        'New custom request',
        'Review the scope and requested deadline, including the time zone. Check availability before quoting a price, delivery time and certificate terms.',
      ],
      [
        'درخواست سفارشی جدید',
        'شرح کار، مهلت درخواستی و منطقه زمانی را بررسی کنید. پیش از اعلام قیمت، زمان تحویل و شرایط گواهی، از ظرفیت تیم مطمئن شوید.',
      ],
    ],
  },
  'proposal.quoted': {
    customer: [
      [
        'Your custom quote is ready',
        'Review the price, currency, delivery time and certificate terms in your account. Accept the quote there if you want to place the order.',
      ],
      [
        'پیشنهاد قیمت شما آماده است',
        'قیمت، ارز، زمان تحویل و شرایط گواهی را در حسابتان ببینید. برای ثبت سفارش، پیشنهاد را در همان بخش بپذیرید.',
      ],
    ],
    admin: [
      [
        'Custom quote sent',
        'The customer can now review the quote. Wait for acceptance before assigning a payment link to the resulting order.',
      ],
      [
        'پیشنهاد قیمت ارسال شد',
        'مشتری اکنون می‌تواند پیشنهاد را بررسی کند. پس از پذیرش پیشنهاد، برای سفارش جدید لینک پرداخت ثبت کنید.',
      ],
    ],
  },
  'proposal.revised': {
    customer: [
      [
        'Your custom quote changed',
        'Review the latest terms, including the price and delivery time. Only the current quote in your account is available for acceptance.',
      ],
      [
        'پیشنهاد قیمت شما تغییر کرد',
        'شرایط جدید از جمله قیمت و زمان تحویل را بررسی کنید. فقط تازه‌ترین پیشنهاد در حسابتان قابل پذیرش است.',
      ],
    ],
    admin: [
      [
        'Custom quote revised',
        'The latest terms are available for review. Check for customer questions and wait for acceptance before arranging payment.',
      ],
      [
        'پیشنهاد قیمت اصلاح شد',
        'شرایط جدید برای بررسی در دسترس مشتری است. پرسش‌های مشتری را پیگیری کنید و پس از پذیرش پیشنهاد به پرداخت بپردازید.',
      ],
    ],
  },
  'proposal.declined': {
    customer: [
      [
        'We couldn’t take on your custom request',
        'You can review the request in your account. If you can change the deadline or scope, contact support to discuss other options.',
      ],
      [
        'امکان پذیرش درخواست سفارشی شما نبود',
        'درخواست خود را در حسابتان ببینید. اگر امکان تغییر مهلت یا شرح کار را دارید، برای بررسی گزینه‌های دیگر با پشتیبانی تماس بگیرید.',
      ],
    ],
    admin: [
      [
        'Custom request declined',
        'The decision is visible to the customer. Check Tickets for any questions about alternatives.',
      ],
      [
        'درخواست سفارشی رد شد',
        'نتیجه بررسی برای مشتری قابل مشاهده است. پرسش‌های احتمالی درباره گزینه‌های دیگر را در بخش تیکت‌ها پیگیری کنید.',
      ],
    ],
  },
  'proposal.accepted': {
    customer: [
      [
        'Your custom order was placed',
        'We’ve recorded your acceptance. Open the order from your custom request to check payment details. Pay only through the current link in your account.',
      ],
      [
        'سفارش شما بر اساس پیشنهاد پذیرفته‌شده ثبت شد',
        'برای بررسی جزئیات پرداخت، سفارش را از بخش درخواست‌های سفارشی باز کنید. فقط از لینک معتبر داخل حسابتان پرداخت کنید.',
      ],
    ],
    admin: [
      [
        'Customer accepted the quote',
        'Check the new order against the agreed terms and assign a matching payment link. Confirm settlement before starting translation.',
      ],
      [
        'مشتری پیشنهاد را پذیرفت',
        'سفارش جدید را با شرایط توافق‌شده تطبیق دهید و لینک پرداخت مناسب را ثبت کنید. پیش از شروع ترجمه، تسویه را بررسی کنید.',
      ],
    ],
  },
  'ticket.opened': {
    customer: [
      [
        'We received your support ticket',
        'Keep any additional information in the same conversation so our team can review everything together.',
      ],
      [
        'تیکت پشتیبانی شما ثبت شد',
        'توضیحات بیشتر را در همین تیکت بفرستید تا تیم ما بتواند همه اطلاعات را با هم بررسی کند.',
      ],
    ],
    admin: [
      [
        'New support ticket',
        'Review the conversation and any linked order. Check the priority and reply through Tickets.',
      ],
      [
        'تیکت جدید پشتیبانی',
        'گفت‌وگو و سفارش مرتبط را بررسی کنید. اولویت را ببینید و در بخش تیکت‌ها پاسخ دهید.',
      ],
    ],
  },
  'ticket.customer_reply': {
    customer: [
      [
        'We received your reply',
        'Your message is in the ticket. Follow the conversation in your account for the team’s response.',
      ],
      [
        'پاسخ شما دریافت شد',
        'پیام شما به تیکت اضافه شد. برای دیدن پاسخ تیم، گفت‌وگو را در حسابتان پیگیری کنید.',
      ],
    ],
    admin: [
      [
        'A customer replied to a ticket',
        'Read the latest reply in context and check any linked order before responding in the same ticket.',
      ],
      [
        'پاسخ جدید مشتری به تیکت',
        'پیام جدید را همراه با پیام‌های قبلی بخوانید و پیش از پاسخ در همان تیکت، سفارش مرتبط را بررسی کنید.',
      ],
    ],
  },
  'ticket.support_reply': {
    customer: [
      [
        'Support replied to your ticket',
        'Sign in to read the team’s reply. If you have a follow-up question, send it in the same conversation.',
      ],
      [
        'پشتیبانی به تیکت شما پاسخ داد',
        'برای خواندن پاسخ تیم وارد حسابتان شوید. اگر پرسش دیگری دارید، آن را در همین گفت‌وگو بفرستید.',
      ],
    ],
    admin: [
      [
        'Support reply posted',
        'The customer can read the reply in their account. Review any actions promised in the conversation.',
      ],
      [
        'پاسخ پشتیبانی ثبت شد',
        'مشتری می‌تواند پاسخ را در حساب خود بخواند. اقداماتی را که در گفت‌وگو به مشتری وعده داده شده پیگیری کنید.',
      ],
    ],
  },
  'ticket.closed': {
    customer: [
      [
        'Your support ticket was closed',
        'Your conversation remains in your account. If you still need help, reopen the ticket and describe what remains unresolved.',
      ],
      [
        'تیکت پشتیبانی شما بسته شد',
        'گفت‌وگو در حسابتان باقی می‌ماند. اگر هنوز به کمک نیاز دارید، تیکت را دوباره باز کنید و درباره مشکل باقی‌مانده توضیح دهید.',
      ],
    ],
    admin: [
      [
        'Support ticket closed',
        'Check the final response and confirm that any follow-up on a linked order is complete.',
      ],
      [
        'تیکت پشتیبانی بسته شد',
        'پاسخ نهایی را بررسی کنید و مطمئن شوید پیگیری‌های لازم برای سفارش مرتبط انجام شده است.',
      ],
    ],
  },
  'ticket.reopened': {
    customer: [
      [
        'Your support ticket was reopened',
        'The conversation is open again. Check the latest messages and add any information the team needs.',
      ],
      [
        'تیکت شما دوباره باز شد',
        'گفت‌وگو دوباره در جریان است. پیام‌های اخیر را بخوانید و اطلاعاتی را که تیم نیاز دارد اضافه کنید.',
      ],
    ],
    admin: [
      [
        'Support ticket reopened',
        'Review the previous resolution and latest messages. Follow up with the customer in the same conversation.',
      ],
      [
        'تیکت پشتیبانی دوباره باز شد',
        'نتیجه بررسی قبلی و آخرین پیام‌ها را مرور کنید. موضوع را در همان گفت‌وگو با مشتری پیگیری کنید.',
      ],
    ],
  },
  'ticket.updated': {
    customer: [
      [
        'Your support ticket was updated',
        'Open the ticket to check its current status and see whether the team needs more information.',
      ],
      [
        'تیکت پشتیبانی شما به‌روز شد',
        'تیکت را باز کنید تا وضعیت فعلی را ببینید و بررسی کنید آیا تیم به اطلاعات بیشتری نیاز دارد.',
      ],
    ],
    admin: [
      [
        'Support ticket updated',
        'Check the current priority, status and latest response before taking further action.',
      ],
      ['تیکت پشتیبانی به‌روز شد', 'پیش از اقدام بعدی، اولویت، وضعیت فعلی و آخرین پاسخ را بررسی کنید.'],
    ],
  },
  'ticket.link_request': {
    customer: [
      [
        'We received your payment link request',
        'Follow this ticket while we check the payment options for your requested currency. Review the quoted amount and payee in Payment details before paying.',
      ],
      [
        'درخواست لینک پرداخت شما ثبت شد',
        'روش‌های پرداخت با ارز درخواستی شما را بررسی می‌کنیم. نتیجه را در همین تیکت پیگیری کنید و پیش از پرداخت، مبلغ پیشنهادی و نام گیرنده را در جزئیات پرداخت ببینید.',
      ],
    ],
    admin: [
      [
        'A customer requested a payment link',
        'Check the linked order and requested currency. Confirm the quote and provider support before assigning a matching link in Payments.',
      ],
      [
        'مشتری لینک پرداخت خواسته است',
        'سفارش مرتبط و ارز درخواستی را بررسی کنید. پیش از ثبت لینک در بخش پرداخت‌ها، قیمت و پشتیبانی درگاه از روش پرداخت را تأیید کنید.',
      ],
    ],
  },
  test: {
    admin: [
      [
        'Your test email arrived',
        'This message was requested from the control panel. Check the sender and language, then review notification settings before enabling delivery.',
      ],
      [
        'ایمیل آزمایشی شما رسید',
        'این پیام به درخواست شما از پنل مدیریت ارسال شد. فرستنده و زبان را بررسی کنید و پیش از فعال کردن ارسال، تنظیمات اعلان‌ها را مرور کنید.',
      ],
    ],
  },
}

export const mailKinds = Object.freeze(Object.keys(messages))

const escapeHtml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

export function renderMail({ kind, role, language, ref, origin, brand, certificate }) {
  if (
    !mailKinds.includes(kind) ||
    !['customer', 'admin'].includes(role) ||
    !messages[kind][role] ||
    !siteCodes.includes(language) ||
    (kind !== 'test' && (!Number.isSafeInteger(ref) || ref <= 0))
  ) {
    throw new TypeError('Invalid notification')
  }
  // Use a configured HTTPS origin only. Never resolve links from the request host.
  const site = typeof origin === 'string' && URL.parse(origin)
  if (
    !site ||
    site.protocol !== 'https:' ||
    site.username ||
    site.password ||
    site.href !== site.origin + '/'
  ) {
    throw new TypeError('Invalid notification origin')
  }
  const fa = language === 'fa'
  const t = (en, ir) => (fa ? ir : en)
  const copy = fa || language === 'en' ? null : localNotice(language, kind, role)
  const name =
    typeof brand === 'string' ? brand.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, ' ').trim() : ''
  const sender = name && name.length <= 80 && !/[:@/]|\.\w/.test(name) ? name : t('Nava', 'نوا')
  const [headline, body] = copy ? [copy.headline, copy.body] : messages[kind][role][fa ? 1 : 0]
  const ticket = kind.startsWith('ticket.')
  const proposal = kind.startsWith('proposal.')
  const payment = kind.startsWith('payment.') || kind === 'order.accepted'
  const context = copy
    ? copy.context
    : kind === 'test'
      ? t('Email test', 'آزمایش ایمیل')
      : ticket
        ? t('Ticket', 'تیکت')
        : proposal
          ? t('Custom request', 'درخواست سفارشی')
          : t('Order', 'سفارش')
  const reference =
    kind === 'test'
      ? context
      : context + t(' #', ' شماره ') + ref.toLocaleString(localeNumber(language), { useGrouping: false })
  const [path, defaultAction] =
    role === 'admin'
      ? ['admin', t('Open control panel', 'ورود به پنل مدیریت')]
      : ticket
        ? ['tickets/' + ref, t('View ticket', 'مشاهده تیکت')]
        : proposal
          ? ['proposals', t('View custom requests', 'مشاهده درخواست‌های سفارشی')]
          : payment
            ? ['payment/' + ref, t('View payment details', 'مشاهده جزئیات پرداخت')]
            : ['orders', t('View my orders', 'مشاهده سفارش‌های من')]
  const action = copy?.action ?? defaultAction
  const href = site.origin + localized('/', language) + '#account/' + path
  const note =
    certificate && ['order.delivered', 'order.replaced'].includes(kind)
      ? copy
        ? message(language, 'Includes a Nava Certificate of Translation')
        : t(
            'The Nava Certificate of Translation is available with the delivery.',
            'گواهی ترجمه نوا همراه با ترجمه در دسترس است.',
          )
      : ''
  const safety =
    copy?.safety ??
    t(
      'Never send passwords or payment information by email. You can change email preferences in Personal information.',
      'هرگز رمز عبور یا اطلاعات پرداخت را با ایمیل نفرستید. تنظیمات ایمیل را می‌توانید در بخش «اطلاعات شخصی» تغییر دهید.',
    )
  const subject = [headline, reference, sender].join(' · ')
  const text = [sender, reference, headline, body, note, action, safety].filter(Boolean).join('\n\n')
  const dir = isRtl(language) ? 'rtl' : 'ltr'
  const html = `<!doctype html>
<html lang="${localeTag(language)}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body dir="${dir}" style="margin:0;background:#f6f8fd;color:#101f43;font-family:Arial,Tahoma,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px">
<table dir="${dir}" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#fff;border:1px solid #dfe5f1;border-radius:18px">
<tr><td align="${isRtl(language) ? 'right' : 'left'}" style="padding:26px 6%;overflow-wrap:anywhere">
<div style="color:#315eea;font-size:22px;font-weight:bold" dir="auto">${escapeHtml(sender)}</div>
<p style="color:#50617b;font-size:14px;margin:24px 0 8px">${escapeHtml(reference)}</p>
<h1 style="font-size:23px;line-height:1.45;margin:0 0 14px">${escapeHtml(headline)}</h1>
<p style="font-size:16px;line-height:1.8;margin:0 0 24px">${escapeHtml(body)}${note ? '<br><br>' + escapeHtml(note) : ''}</p>
<a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 19px;border-radius:11px;background:#315eea;color:white;text-decoration:none;font-size:15px;font-weight:bold">${escapeHtml(action)}</a>
<p style="border-top:1px solid #dfe5f1;padding-top:18px;margin:26px 0 0;font-size:13px;line-height:1.7;color:#50617b">${escapeHtml(safety)}</p>
</td></tr></table>
</td></tr></table>
</body></html>`
  return { subject, html, text }
}
