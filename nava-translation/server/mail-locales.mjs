// Short notice copy used only on the server. Match the site dictionary for
// shared statuses, but give staff and customers their own next actions.
import { message } from '../shared/locale.js'
import { messageLocales, messages } from '../shared/messages.js'

// fr, it, es, zh, ja, hi, ar, ru, de
const notices = {
  'Test email': [
    'E-mail de test',
    'Email di prova',
    'Correo de prueba',
    '测试邮件',
    'テストメール',
    'परीक्षण ईमेल',
    'رسالة تجريبية',
    'Тестовое письмо',
    'Test-E-Mail',
  ],
  'Translation started': [
    'Traduction en cours',
    'Traduzione iniziata',
    'Traducción iniciada',
    '翻译已开始',
    '翻訳を開始しました',
    'अनुवाद शुरू हुआ',
    'بدأت الترجمة',
    'Перевод начат',
    'Übersetzung begonnen',
  ],
  'Translation delivered': [
    'Traduction livrée',
    'Traduzione consegnata',
    'Traducción entregada',
    '翻译已交付',
    '翻訳を納品しました',
    'अनुवाद भेज दिया गया है',
    'تم تسليم الترجمة',
    'Перевод передан',
    'Übersetzung geliefert',
  ],
  'Updated translation': [
    'Nouvelle version de la traduction',
    'Traduzione aggiornata',
    'Traducción actualizada',
    '译文已更新',
    '翻訳が更新されました',
    'अनुवाद अपडेट हुआ',
    'تم تحديث الترجمة',
    'Перевод обновлён',
    'Übersetzung aktualisiert',
  ],
  'Ticket reopened': [
    'Ticket rouvert',
    'Ticket riaperto',
    'Solicitud de soporte reabierta',
    '工单已重新打开',
    'お問い合わせが再開されました',
    'टिकट फिर खोला गया',
    'أعيد فتح التذكرة',
    'Обращение снова открыто',
    'Ticket wieder geöffnet',
  ],
  'Ticket updated': [
    'Ticket mis à jour',
    'Ticket aggiornato',
    'Solicitud de soporte actualizada',
    '工单已更新',
    'お問い合わせが更新されました',
    'टिकट अपडेट हुआ',
    'تم تحديث التذكرة',
    'Обращение обновлено',
    'Ticket aktualisiert',
  ],
  'Ticket closed': [
    'Ticket fermé',
    'Ticket chiuso',
    'Solicitud de soporte cerrada',
    '工单已关闭',
    'お問い合わせが終了しました',
    'टिकट बंद हुआ',
    'أُغلقت التذكرة',
    'Обращение закрыто',
    'Ticket geschlossen',
  ],
  'Link requested': [
    'Demande de lien de paiement reçue',
    'Richiesta del link di pagamento ricevuta',
    'Solicitud de enlace de pago recibida',
    '已收到付款链接申请',
    '支払いリンクのリクエストを受け付けました',
    'भुगतान लिंक का अनुरोध मिला',
    'تم استلام طلب رابط الدفع',
    'Получен запрос ссылки на оплату',
    'Anfrage für einen Zahlungslink eingegangen',
  ],
  'Staff order': [
    'Consultez la commande et les consignes du client avant la prochaine étape.',
    'Controlla l’ordine e le istruzioni del cliente prima di procedere.',
    'Revisa el pedido y las instrucciones del cliente antes de continuar.',
    '请先查看订单和客户要求，再进行下一步。',
    '次に進む前に注文内容とお客様の指示を確認してください。',
    'अगले चरण से पहले ऑर्डर और ग्राहक के निर्देश जाँचें।',
    'راجع الطلب وتعليمات العميل قبل الانتقال للخطوة التالية.',
    'Прежде чем продолжить, проверьте заказ и указания клиента.',
    'Prüfen Sie den Auftrag und die Kundenhinweise, bevor Sie fortfahren.',
  ],
  'Staff payment': [
    'Vérifiez le montant, la devise et le statut du paiement auprès du prestataire avant de confirmer le règlement.',
    'Verifica importo, valuta e stato presso il gestore del pagamento prima di confermare l’incasso.',
    'Comprueba el importe, la moneda y el estado en la plataforma de pago antes de confirmar el cobro.',
    '确认收款前，请向支付服务商核实金额、币种及付款状态。',
    '入金を確定する前に、決済事業者の画面で金額、通貨、決済状況を確認してください。',
    'राशि की पुष्टि से पहले भुगतान प्रदाता से रकम, मुद्रा और भुगतान की स्थिति जाँचें।',
    'تحقق من المبلغ والعملة وحالة العملية لدى مزوّد الدفع قبل تأكيد استلام المبلغ.',
    'Перед подтверждением оплаты сверьте сумму, валюту и статус операции у платёжного провайдера.',
    'Prüfen Sie Betrag, Währung und Status beim Zahlungsdienstleister, bevor Sie den Eingang bestätigen.',
  ],
  'Staff proposal': [
    'Vérifiez le périmètre et le délai. Attendez l’accord du client avant de créer un lien de paiement.',
    'Controlla i requisiti e i tempi. Crea il link di pagamento solo dopo l’accettazione del cliente.',
    'Revisa el alcance y el plazo. Espera a que el cliente acepte antes de crear un enlace de pago.',
    '请核对项目范围及交付期限。客户接受报价后，方可提供付款链接。',
    '作業範囲と納期を確認し、お客様の承認後に支払いリンクを発行してください。',
    'काम का दायरा और समय सीमा जाँचें। ग्राहक की सहमति के बाद ही भुगतान लिंक बनाएँ।',
    'راجع نطاق العمل والموعد، وانتظر موافقة العميل قبل إنشاء رابط الدفع.',
    'Проверьте объём и срок работы. Выставляйте ссылку на оплату только после согласия клиента.',
    'Prüfen Sie Umfang und Termin. Erstellen Sie den Zahlungslink erst nach der Zustimmung des Kunden.',
  ],
  'Staff ticket': [
    'Consultez les derniers messages et la commande associée. Répondez dans le ticket si nécessaire.',
    'Controlla gli ultimi messaggi e l’eventuale ordine collegato. Se necessario, rispondi nel ticket.',
    'Revisa los últimos mensajes y el pedido asociado. Si hace falta, responde en la misma conversación.',
    '请查看最新消息及关联订单，必要时在该工单中回复。',
    '最新のメッセージと関連する注文を確認し、必要に応じて同じスレッドで返信してください。',
    'नए संदेश और संबंधित ऑर्डर जाँचें। ज़रूरत हो तो इसी टिकट में जवाब दें।',
    'اطّلع على آخر الرسائل والطلب المرتبط، ورُد في التذكرة نفسها عند الحاجة.',
    'Проверьте последние сообщения и связанный заказ. При необходимости ответьте в том же обращении.',
    'Lesen Sie die letzten Nachrichten und prüfen Sie den zugehörigen Auftrag. Antworten Sie bei Bedarf im Ticket.',
  ],
  'Customer order': [
    'Suivez la commande dans votre compte. Pour toute question ou modification, ouvrez un ticket lié à cette commande.',
    'Segui l’ordine nel tuo account. Per domande o modifiche, apri un ticket relativo all’ordine.',
    'Consulta el pedido en tu cuenta. Para hacer una consulta o solicitar un cambio, abre una solicitud de soporte desde el pedido.',
    '请登录账户查看订单进度。如有疑问或需要修改，请通过该订单提交工单。',
    'アカウントで進捗を確認できます。質問や変更のご希望は注文画面からお問い合わせください。',
    'अपने खाते में ऑर्डर की प्रगति देखें। सवाल या बदलाव के लिए इसी ऑर्डर से टिकट खोलें।',
    'تابع الطلب في حسابك. لأي سؤال أو تغيير، افتح تذكرة مرتبطة بالطلب.',
    'Следите за заказом в личном кабинете. Чтобы задать вопрос или внести изменения, откройте обращение из заказа.',
    'Verfolgen Sie den Auftrag in Ihrem Konto. Öffnen Sie bei Fragen oder Änderungen ein Ticket zu diesem Auftrag.',
  ],
  'Customer ticket': [
    'Retrouvez les messages dans votre compte. Pour ajouter des précisions, répondez dans la même conversation.',
    'Leggi i messaggi nel tuo account. Per aggiungere dettagli, rispondi nella stessa conversazione.',
    'Lee los mensajes en tu cuenta. Para añadir información, responde en la misma conversación.',
    '请登录账户查看消息。如需补充信息，请在同一工单中回复。',
    'アカウントでメッセージを確認できます。補足があれば同じスレッドで返信してください。',
    'अपने खाते में संदेश देखें। अधिक जानकारी देने के लिए इसी बातचीत में जवाब दें।',
    'اقرأ الرسائل في حسابك، ولإضافة معلومات رُد في المحادثة نفسها.',
    'Прочитайте сообщения в личном кабинете. Если хотите что-то добавить, ответьте в том же обращении.',
    'Lesen Sie die Nachrichten in Ihrem Konto. Antworten Sie im selben Ticket, wenn Sie etwas ergänzen möchten.',
  ],
  'Checkout changed': [
    'Fermez toute ancienne page de paiement. En cas de débit, contactez le support avant de réessayer.',
    'Chiudi le pagine di pagamento precedenti. Se è già avvenuto un addebito, contatta l’assistenza prima di riprovare.',
    'Cierra cualquier página de pago anterior. Si ya te han cobrado, contacta con soporte antes de volver a intentarlo.',
    '请关闭之前的付款页面。如果已扣款，请先联系客服，避免重复付款。',
    '古い支払いページを閉じてください。引き落とし済みの場合は再試行の前にサポートにご連絡ください。',
    'पुराने भुगतान पेज बंद करें। यदि पैसे कट गए हैं, तो फिर कोशिश करने से पहले सहायता टीम से संपर्क करें।',
    'أغلق صفحات الدفع السابقة. إذا خُصم المبلغ، تواصل مع الدعم قبل المحاولة مجددًا.',
    'Закройте предыдущие страницы оплаты. Если деньги уже списаны, свяжитесь с поддержкой, прежде чем повторять попытку.',
    'Schließen Sie frühere Zahlungsseiten. Falls bereits Geld abgebucht wurde, kontaktieren Sie vor einem neuen Versuch den Support.',
  ],
  'Delivery files': [
    'Téléchargez la dernière version dans « Mes commandes ». Pour demander une correction, ouvrez un ticket lié à la commande.',
    'Scarica l’ultima versione da I miei ordini. Per una correzione, apri un ticket relativo all’ordine.',
    'Descarga la última versión en Mis pedidos. Para solicitar una corrección, abre una consulta desde el pedido.',
    '请前往“我的订单”下载最新版本。如需修改，请通过订单提交工单。',
    '注文一覧から最新版をダウンロードしてください。修正のご依頼は注文画面からお問い合わせください。',
    'मेरे ऑर्डर में जाकर नया संस्करण डाउनलोड करें। सुधार के लिए ऑर्डर से टिकट खोलें।',
    'نزّل أحدث نسخة من «طلباتي». لطلب تصحيح، افتح تذكرة مرتبطة بالطلب.',
    'Скачайте последнюю версию из раздела «Мои заказы». Чтобы запросить исправление, откройте обращение из заказа.',
    'Laden Sie die neueste Version unter „Meine Aufträge“ herunter. Für Korrekturen öffnen Sie ein Ticket zum Auftrag.',
  ],
  'Test instructions': [
    'Vérifiez la langue et l’adresse de l’expéditeur avant d’activer les notifications.',
    'Verifica la lingua e l’indirizzo del mittente prima di attivare le notifiche.',
    'Comprueba el idioma y la dirección del remitente antes de activar las notificaciones.',
    '启用通知前，请核对语言和发件人地址。',
    '通知を有効にする前に、言語と送信元アドレスを確認してください。',
    'सूचनाएँ चालू करने से पहले भाषा और भेजने वाले का पता जाँचें।',
    'تحقق من اللغة وعنوان المرسِل قبل تفعيل الإشعارات.',
    'Перед включением уведомлений проверьте язык и адрес отправителя.',
    'Prüfen Sie vor dem Aktivieren der Benachrichtigungen Sprache und Absenderadresse.',
  ],
}

const lifecycle = {
  'order.received': ['Order submitted', 'Customer order', 'We received your order.'],
  'order.accepted': [
    'Order accepted',
    'Timing starts after payment is confirmed and all files are received. Check with the team to confirm a deadline.',
  ],
  'order.started': ['Translation started', 'Customer order'],
  'order.paused': ['Translation paused', 'Customer order'],
  'order.cancelled': [
    'Order cancelled',
    'Payment is closed for this order. Contact support if you were charged.',
  ],
  'order.reopened': ['Order reopened', 'Customer order'],
  'order.delivered': [
    'Translation delivered',
    'Delivery files',
    'Your translation is ready to download.',
  ],
  'order.replaced': ['Updated translation', 'Delivery files'],
  'payment.quote': ['Revised estimate', 'Review the new price and estimated time before accepting.'],
  'payment.quote_accepted': ['Quote accepted', 'Review the final amount with your payment link.'],
  'payment.quote_declined': [
    'Estimate declined',
    'Payment is paused. Contact support to discuss other options.',
  ],
  'payment.assigned': [
    'Payment link assigned',
    'After ordering, use the payment link in your account. Check the amount, currency and payee. If you have already paid, submit the reference and wait for confirmation.',
    'Your payment link is ready',
  ],
  'payment.replaced': ['Payment link replaced', 'Checkout changed'],
  'payment.removed': ['Payment link removed', 'Checkout changed'],
  'payment.reported': [
    'Payment reported for review',
    'We received your reference and will check it with the payment provider. Please do not pay again.',
  ],
  'payment.rejected': ['Payment could not be verified', 'Checkout changed'],
  'payment.paid': [
    'Payment confirmed',
    'Nava has confirmed your payment. Keep this record for your order.',
    'Your payment has been verified.',
  ],
  'payment.refunded': [
    'Full refund confirmed',
    'Nava has confirmed a full refund. Your bank may take time to post it.',
  ],
  'proposal.received': [
    'Proposal submitted',
    'Your request is awaiting review. Check here for a quote before placing your order.',
  ],
  'proposal.quoted': [
    'Quote sent',
    'Accepting creates an order. You can pay when the team adds your payment link.',
  ],
  'proposal.revised': ['Revised estimate', 'Review the new price and estimated time before accepting.'],
  'proposal.declined': ['Request declined', 'Contact support'],
  'proposal.accepted': ['Quote accepted', 'See the accepted order'],
  'ticket.opened': ['New ticket', 'Customer ticket'],
  'ticket.customer_reply': ['New reply', 'Customer ticket', 'Message received'],
  'ticket.support_reply': ['Message from support', 'Customer ticket'],
  'ticket.closed': ['Ticket closed', 'This ticket is closed. Send a reply to reopen it.'],
  'ticket.reopened': ['Ticket reopened', 'Customer ticket'],
  'ticket.updated': ['Ticket updated', 'Customer ticket'],
  'ticket.link_request': [
    'Link requested',
    'Your request is with support. Any payment link will appear here after review.',
  ],
  test: ['Test email', 'Test instructions'],
}

export function localNotice(language, kind, role) {
  const t = (label) => {
    if (Object.hasOwn(notices, label)) return notices[label][messageLocales.indexOf(language)]
    if (!Object.hasOwn(messages, label)) throw new TypeError('Unknown email message')
    return message(language, label)
  }
  const [staffHeadline, step, customerHeadline = staffHeadline] = lifecycle[kind]
  const admin = role === 'admin'
  const group = kind.split('.')[0]
  const context = {
    order: 'Order',
    payment: 'Order',
    proposal: 'Custom quote',
    ticket: 'Support tickets',
    test: 'Test email',
  }[group]
  const body =
    admin && kind !== 'test'
      ? {
          order: 'Staff order',
          payment: 'Staff payment',
          proposal: 'Staff proposal',
          ticket: 'Staff ticket',
        }[group]
      : step
  return {
    headline: t(admin ? staffHeadline : customerHeadline),
    body: t(body),
    context: t(context),
    action: t(admin ? 'Control panel' : 'Open your account'),
    safety: t(
      'Sign in to review the update. Keep payment details and private documents in your account.',
    ),
  }
}
