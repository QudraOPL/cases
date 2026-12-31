/* Qudra Cases — Arabic / English switch.
 * Arabic is the source language. In English mode every Arabic text node and
 * placeholder/title on the page is swapped for its English version as it appears.
 * The printable forms (.fpage / #print-root) are never touched: documents stay Arabic. */
(function () {
  var KEY = 'qudra_lang';
  var L = 'ar';
  try { L = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) { /* private mode */ }

  var D = {
    // ---- navigation / common
    'الحالات': 'Cases', 'الجهات': 'Organizations', 'المستخدمين': 'Users', 'الإعدادات': 'Settings', 'المحذوفات': 'Trash',
    'حسابي': 'My account', 'خروج': 'Log out', 'دخول': 'Sign in', 'رجوع': 'Back', 'حفظ': 'Save', 'إلغاء': 'Cancel', 'مسح': 'Delete',
    'تعديل': 'Edit', 'تحميل': 'Download', 'طباعة': 'Print', 'تغيير': 'Change', 'توليد': 'Generate', 'امسح': 'Delete', 'أيوه امسح': 'Yes, delete',
    'اتحفظ': 'Saved', 'اتمسح': 'Deleted', 'اتمسحت': 'Deleted', 'اترجع ✓': 'Restored ✓', 'اترفع ✓': 'Uploaded ✓', 'بيتجهز…': 'Preparing…',
    'بيترجع…': 'Restoring…', 'بيتحمّل…': 'Loading…', 'جرب تاني': 'Try again', 'إغلاق ✕': 'Close ✕', 'لسه مفيش': 'Nothing yet', 'متأكد؟': 'Are you sure?',
    'دوس تاني للتأكيد': 'Tap again to confirm', 'متأكد؟ دوس تاني للمسح': 'Sure? Tap again to delete', 'ملاحظات': 'Notes', 'ملاحظة (اختياري)': 'Note (optional)',
    'التاريخ': 'Date', 'الاسم': 'Name', 'النوع': 'Role', 'الحالة': 'Status', 'تليفون': 'Phone', 'اليوزرز': 'Users', 'لأ': 'No',
    'ملفات الحالات · مركز قدرة للأطراف الصناعية': 'Case files · Qudra Prosthetics Center',
    'لسه محتاج تحط لينك الـ Apps Script في ملف': 'You still need to put the Apps Script link in',
    'اسم المستخدم': 'Username', 'الباسورد': 'Password', 'سجّل دخول تاني': 'Please sign in again',
    'مفيش اتصال بالسيرفر. اتأكد من النت وجرب تاني.': 'Can’t reach the server. Check your connection and try again.',
    'رجوع للحالات': 'Back to cases', 'شاهد شرح الأبلكيشن': 'Watch the app tutorial', 'فيديو أقل من دقيقة': 'A video under a minute', 'إغلاق': 'Close', 'أدمن': 'Admin', 'موظف': 'Staff', 'جهة': 'Organization',
    // ---- statuses & visits
    'تقييم': 'Assessment', 'قياس': 'Measurement', 'تصنيع': 'Manufacturing', 'بروفة': 'Fitting', 'تسليم': 'Delivery', 'متابعة': 'Follow-up',
    'البروفات': 'Fittings', 'المتابعات': 'Follow-ups', 'البروفات والمتابعات': 'Fittings & follow-ups',
    '✓ حضر': '✓ Attended', '✗ لم يحضر': '✗ Missed', 'لسه متحددش': 'Not set yet', 'حفظ المواعيد': 'Save dates', 'اتحفظت المواعيد': 'Dates saved',
    'اتسجل إن الحالة حضرت': 'Marked as attended', 'اتسجل إن الحالة لم تحضر': 'Marked as missed', 'اتشال التسجيل': 'Attendance cleared',
    'الجهة بتشوف المواعيد والحضور عشان تعرف التأخير من فين': 'The organization sees the dates and attendance, so it can tell where delays come from',
    // ---- cases list / case page
    'حالة جديدة': 'New case', '+ حالة جديدة': '+ New case', 'كل الجهات': 'All organizations', 'بدون جهة': 'No organization', 'الكل': 'All',
    'بحث بالاسم أو التليفون أو رقم الملف أو الرقم القومي': 'Search by name, phone, file number or national ID',
    'مفيش حالات بالبحث ده': 'No cases match this search', 'لسه مفيش حالات متسجلة': 'No cases registered yet',
    'اسم العميل *': 'Client name *', 'اسم العميل': 'Client name', 'رقم التليفون': 'Phone number', 'الرقم القومي': 'National ID',
    'ولي الأمر (لو موجود)': 'Guardian (if any)', 'ولي الأمر': 'Guardian', 'الجهة': 'Organization', 'نوع الطرف': 'Prosthesis type',
    'اختار الجهة': 'Choose organization', 'بدون جهة (عميل مباشر)': 'No organization (direct client)',
    'فوق الركبة': 'Above knee', 'تحت الركبة': 'Below knee', 'طرف علوي': 'Upper limb', 'أخرى': 'Other', 'مفصل الركبة': 'Through knee', 'مفصل الحوض': 'Hip disarticulation', 'فوق الكوع': 'Above elbow', 'تحت الكوع': 'Below elbow', 'مشط القدم': 'Partial foot', 'مفصل الكتف': 'Shoulder disarticulation', 'بتر مشط القدم': 'Partial foot amputation', 'بتر مفصل الكتف': 'Shoulder disarticulation',
    'بتر مفصل الركبة': 'Through-knee amputation', 'بتر مفصل الحوض': 'Hip disarticulation', 'بتر فوق الكوع': 'Above-elbow amputation', 'بتر تحت الكوع': 'Below-elbow amputation',
    'تعديل بيانات الحالة': 'Edit case details', 'تعديل البيانات': 'Edit details', 'مسح الحالة': 'Delete case', 'تحديث الحالة': 'Update status',
    'اتحدثت الحالة': 'Status updated', 'الحالة والبيانات': 'Case & details', 'الصور والفيديوهات': 'Photos & videos', 'النماذج': 'Documents',
    'بيانات العميل': 'Client details', 'رقم الملف': 'File no.', 'تاريخ التسجيل': 'Registered on', 'سجل الحالة': 'Case history', 'تسجيل الحالة': 'Case registered',
    'ارفع صور أو فيديوهات': 'Upload photos or videos',
    'اسحب الملفات هنا أو دوس للاختيار — من الموبايل تقدر تصور على طول': 'Drag files here or tap to choose — on a phone you can take a photo directly',
    'لسه مفيش صور أو فيديوهات في الفولدر ده': 'No photos or videos in this folder yet', 'الملف جاهز، دوس تحميل': 'File ready, tap Download',
    'لسه مفيش نماذج للحالة دي': 'No documents for this case yet', 'تحميل PDF': 'Download PDF',
    // ---- documents
    'نموذج استلام نهائي': 'Final delivery form', 'استلام نهائي': 'Final delivery', 'كارت ضمان': 'Warranty card', 'إيصال دفع': 'Payment receipt',
    'حفظ وطباعة': 'Save & print', 'بيانات العميل متملية جاهزة': 'Client details are pre-filled', 'رقم الإيصال بيطلع أوتوماتيك': 'Receipt number is generated automatically',
    'رقم الكارت وتاريخ الانتهاء أوتوماتيك': 'Card number and expiry date are automatic', 'بيظهر بعد الحفظ': 'appears after saving',
    'اتحفظ ✓ ونسخة PDF بتتحفظ في فولدر الحالة': 'Saved ✓ — a PDF copy is being saved to the case folder',
    'مكتبة الـ PDF متحملتش، اتأكد من النت': 'The PDF library didn’t load, check your connection',
    'الملف اتحمّل، ارفقه في المحادثة': 'File downloaded — attach it in the chat',
    'النموذج ده يظهر للجهة؟': 'Show this document to the organization?', 'يظهر للجهة': 'Visible to organization', 'ميظهرش للجهة': 'Hidden from organization',
    'للمركز بس': 'Center only', 'تقدر تشوفه': 'can see it', '👁 ظاهر للجهة': '👁 Visible to org', '🔒 مخفي عن الجهة': '🔒 Hidden from org',
    'هتشوف النموذج ده في ملف الحالة وتقدر تطبعه وتحمّله، ولا يفضل جوه المركز بس؟': 'will see this document in the case file and can print and download it — or should it stay inside the center only?',
    'اسم المستلم': 'Received by', 'رقم الإيصال': 'Receipt no.', 'وذلك مقابل': 'For', 'طريقة الدفع': 'Payment method', 'كاش': 'Cash',
    'فيزا / كارت': 'Visa / card', 'InstaPay / تحويل بنكي': 'InstaPay / bank transfer', 'محفظة إلكترونية': 'Mobile wallet',
    'الإجمالي': 'Total', 'المدفوع': 'Paid', 'المتبقي': 'Remaining', 'احسب المتبقي أوتوماتيك': 'Calculate remaining automatically',
    'المبلغ المدفوع بالحروف': 'Amount in words', 'المدفوع قبل كده للحالة دي:': 'Previously paid for this case:',
    '· الإجمالي حسب آخر إيصال:': '· total per last receipt:', 'إجمالي المدفوع:': 'Total paid:', 'جنيه': 'EGP',
    'الضمان': 'Warranty', 'مدة الضمان': 'Warranty period', 'رقم الكارت': 'Card no.', 'رقم كارت الضمان': 'Warranty card no.', 'ينتهي الضمان في': 'Warranty ends on',
    'تاريخ الاستلام': 'Delivery date', 'تاريخ التركيب': 'Fitting date', 'الأخصائي المسؤول': 'Responsible specialist', 'ميعاد أول متابعة': 'First follow-up date',
    'المكونات': 'Components', 'المكوّن': 'Component', 'الماركة / الموديل': 'Brand / model', 'الرقم المسلسل / الكود': 'Serial no. / code',
    'السوكت': 'Socket', 'القدم': 'Foot', 'الركبة': 'Knee', 'اللاينر': 'Liner', 'الوصلات والمواسير': 'Adapters & pylons', 'رقم الطرف / الكود': 'Prosthesis no. / code',
    'لو أخرى، اكتب النوع': 'If other, write the type', 'تم مع العميل': 'Done with the client',
    'تجربة الطرف والتأكد من المقاس والضبط': 'Trial fitting and checking size and alignment',
    'تدريب العميل على اللبس والخلع والمشي': 'Training the client to put on, take off and walk',
    'شرح طريقة النضافة والعناية بالطرف': 'Explaining cleaning and care of the prosthesis',
    'تسليم كارت الضمان وشرح شروطه': 'Handing over the warranty card and explaining its terms',
    'سنة': '1 year', 'سنتين': '2 years', 'شهر': '1 month', 'شهرين': '2 months',
    'اسحب أي حالة لعمود تاني علشان تغيّر مرحلتها': 'Drag a case to another column to change its stage',
    // ---- specifications
    'التوصيف': 'Specifications', '+ توصيف جديد': '+ New specification', 'توصيف': 'Specification', 'توصيف الطرف': 'Prosthesis specification',
    'بحث باسم العميل أو رقم الملف': 'Search by client name or file number', 'لسه مفيش توصيفات': 'No specifications yet', 'مفيش توصيفات هنا': 'No specifications here',
    'بانتظار المراجعة': 'Pending review', 'معتمد': 'Approved', 'مرفوض': 'Rejected', 'إعادة نظر': 'Reconsider',
    'سبب الرفض:': 'Rejection reason:', 'سبب إعادة النظر:': 'Reconsider reason:', '✓ اعتماد': '✓ Approve', '✗ رفض': '✗ Reject', '↺ إعادة نظر': '↺ Reconsider',
    '✎ تعديل الفورم': '✎ Edit form', 'السجل': 'History', 'اتعمل': 'Created', 'اتعدل واتبعت للمراجعة': 'Edited & resubmitted', 'اتعتمد': 'Approved', 'اترفض': 'Rejected',
    'تعديل التوصيف': 'Edit specification', 'توصيف جديد': 'New specification', 'حفظ وإرسال للمراجعة': 'Save & submit for review', 'العميل': 'Client',
    'اختار الحالة': 'Choose the case', '— من غير حالة / اكتب الاسم بإيدك —': '— No case / type the name —', 'التوقيع': 'Signature', 'Signature (الاسم)': 'Signature (name)',
    '🎥 صوّر بالكاميرا (تختار الجودة)': '🎥 Camera (choose quality)', '🎥 كاميرا': '🎥 Camera', '📁 ارفع': '📁 Upload', '📷 صورة': '📷 Photo', '🎥 فيديو': '🎥 Video',
    'إعدادات الكاميرا': 'Camera settings', 'الجودة': 'Quality', 'الكاميرا': 'Camera', 'عادية · 720p': 'Standard · 720p', 'عالية · 1080p': 'High · 1080p', 'أعلى جودة · 4K': 'Best · 4K',
    'الخلفية': 'Back', 'الأمامية': 'Front', 'تسجيل الصوت مع الفيديو': 'Record sound with video', '⬆ ارفع': '⬆ Upload', 'وقّف التسجيل الأول': 'Stop recording first',
    'لازم تسمح للبورتال يستخدم الكاميرا من إعدادات المتصفح': 'Allow the portal to use the camera in your browser settings',
    'المتصفح ده مش بيدعم تسجيل الفيديو من جوه البورتال': "This browser can't record video inside the portal",
    'مقدرتش أفتح المايك، الفيديو هيتسجل من غير صوت': "Couldn't open the microphone; video will be recorded without sound",
    'المتصفح ده مش بيدعم الكاميرا من جوه البورتال، استخدم «ارفع» وصوّر من كاميرا الموبايل': "This browser doesn't support the in-portal camera; use Upload and the phone camera",
    'قفل': 'Close', 'الإعدادات': 'Settings', 'الفلاش': 'Flash', 'صوّر': 'Capture', 'قلب الكاميرا': 'Switch camera', 'شيل': 'Remove', '✕ تاني': '✕ again', 'افتح الحالة الأول': 'Open the case first',
    '📱 افتح كاميرا الموبايل بدل كده': "📱 Use the phone's camera instead", '📱 افتح كاميرا الموبايل': "📱 Open the phone's camera", '🔁 جرب تاني': '🔁 Try again', '▶ دوس هنا لتشغيل الكاميرا': '▶ Tap to start the camera',
    'ارفع اللي صورته الأول': 'Upload what you captured first', 'الكاميرا مشغولة في برنامج تاني، اقفله وجرب تاني.': 'The camera is busy in another app; close it and try again.',
    'المتصفح ده مش بيدعم الكاميرا من جوه البورتال، هفتحلك كاميرا الموبايل': "This browser doesn't support the in-portal camera; opening the phone camera",
    'المتصفح رافض يدّي البورتال الكاميرا. في الآيفون: الإعدادات ← Safari (أو Chrome/Brave) ← الكاميرا ← اسمح، أو دوس «aA» جنب العنوان ← إعدادات الموقع ← الكاميرا ← سماح.': 'The browser blocked the camera. On iPhone: Settings → Safari (or Chrome/Brave) → Camera → Allow, or tap «aA» by the address → Website Settings → Camera → Allow.',
    'اللي بيترفع على البورتال': 'What goes to the portal', 'نسخة مضغوطة': 'Compressed copy', 'نفس الجودة': 'Same quality', 'احفظ نسخة بالجودة الكاملة على الموبايل': 'Save a full-quality copy on the phone',
    'اترفعوا على البورتال، بس ماتحفظوش على الموبايل — دوس «💾 احفظ على الموبايل» تاني أو ✕ للقفل': 'Uploaded to the portal but not saved on the phone — tap «💾 Save to phone» again or ✕ to close',
    '+ بروفة': '+ Fitting', '+ متابعة': '+ Follow-up', 'اتمسحت البروفة': 'Fitting deleted', 'اتمسحت المتابعة': 'Follow-up deleted',
    'المهندس المسؤول': 'Responsible engineer', 'اكتب اسم المهندس': "Type the engineer's name",
    'عروض الأسعار': 'Quotations', 'عرض سعر': 'Quotation', 'عرض سعر جديد': 'New quotation', 'تعديل عرض السعر': 'Edit quotation', '💰 اعمل عرض سعر': '💰 Make a quotation',
    '📎 ضيفه لحالة': '📎 Add to a case', 'ضيف التوصيف لحالة': 'Add the specification to a case', '📎 ضيفه للنماذج': '📎 Add to its forms', 'ابحث باسم العميل أو رقم الملف': 'Search by client name or file no.',
    'اتحط في نماذج الحالة ✓': 'Added to the case forms ✓', 'نسخة التوصيف اللي في الحالة اتحدثت ✓': "The case's copy of the specification was updated ✓", 'اختار الحالة': 'Choose the case',
    '(متحط فيها قبل كده)': '(added before)', 'اتحط في حالة': 'Added to a case', 'اتعمله عرض سعر': 'Quotation made', '📐 افتح التوصيف': '📐 Open the specification', '📐 التوصيف': '📐 Specification',
    'مسح التوصيف من الحالة': 'Remove the specification from the case', 'الجهة المستفيدة': 'Beneficiary', 'إجمالي المبلغ (جنيه)': 'Total amount (EGP)', 'الشروط (صفحة 2)': 'Terms (page 2)',
    '↺ رجّع الشروط الأساسية': '↺ Restore the default terms', '⭐ خلّي دي الشروط الأساسية': '⭐ Make these the default terms', 'مين من الموظفين يشوفه': 'Which employees see it',
    'مسح عرض السعر': 'Delete quotation', 'لسه مفيش عروض أسعار': 'No quotations yet', 'مفيش نتايج': 'No results', 'عروض الأسعار اللي اتبعتتلك.': 'Quotations shared with you.',
    'بحث باسم العميل أو الجهة أو الرقم': 'Search by client, beneficiary or number', 'مش متبعت لحد': 'Not shared with anyone', 'اكتب الجهة المستفيدة': 'Enter the beneficiary', 'اكتب إجمالي المبلغ': 'Enter the total amount',
    '🔒 عرض السعر ده للعرض والطباعة بس. المبلغ والجهة والشروط بيحددها الأدمن.': '🔒 This quotation is view/print only. The amount, beneficiary and terms are set by an admin.',
    'اتحفظت كشروط أساسية لعروض الأسعار الجاية ✓': 'Saved as the default terms for future quotations ✓', 'عرض السعر مش موجود': 'Quotation not found', 'عرض السعر بيتعمل من توصيف معتمد بس': 'A quotation can only be made from an approved specification',
    'لسه المبلغ متكتبش': 'Amount not filled yet', 'لسه المبلغ والجهة متكتبوش': 'Amount and beneficiary not filled yet', 'اكتب المبلغ والجهة': 'Fill in the amount and beneficiary',
    'المكونات والشروط بيحددها الأدمن.': 'Components and terms are set by an admin.', 'المبلغ لازم يبقى رقم أكبر من صفر': 'The amount must be a number above zero',
    'الجهة والمبلغ اختياري: لو سبتهم فاضيين، الموظف اللي هتختاره تحت هو اللي يكتبهم.': 'Beneficiary and amount are optional: leave them empty and the employee you choose below fills them in.',
    'الإشعارات': 'Notifications', 'مفيش إشعارات': 'No notifications',
    '🗑 مسح الكل نهائي': '🗑 Delete all permanently', 'مسح كل المحذوفات نهائي': 'Permanently delete everything in the trash', 'أيوه امسح الكل نهائي': 'Yes, delete all permanently',
    'Report جديد': 'New report',
    'إفادة بالنقاط — اسم العميل متملي جاهز': 'Bullet-point letter — client name filled in',
    '🔒 التقارير دي داخلية للمركز بس، الجهات مش بتشوفها.': '🔒 Reports are internal to the center only; organizations never see them.',
    'لسه مفيش Report للحالة دي': 'No reports for this case yet',
    'تقرير (Report)': 'Report',
    'بيانات التقرير': 'Report details',
    'اسم العميل (بعد «الأستاذ/»)': 'Client name (after «الأستاذ/»)',
    '+ نقطة': '+ Point',
    'امسح النقطة': 'Delete point',
    'اكتب النقطة…': 'Write the point…',
    'بعد فحص الحالة تبين الآتي': 'After examining the case, the following was found',
    'ملاحظات التحليل الثابت (Static Observations)': 'Static Observations',
    'تحليل المشي الديناميكي (Dynamic Gait Analysis)': 'Dynamic Gait Analysis',
    'الخطة العلاجية والتوصيات (Treatment Plan & Recommendations)': 'Treatment Plan & Recommendations',
    'وبناءً على ذلك: قمنا بعمل فرش طبي متخصص (Custom insole)': 'Accordingly: we made a custom medical insole (Custom insole)',
    '⚠️ الكلام كتير على صفحة واحدة — جزء منه مش هيظهر. قلّل النقط أو اختصرها.': '⚠️ Too much text for one page — part of it will be cut off. Remove or shorten points.',
    'الخط اتصغّر شوية علشان كل النقط تيجي في صفحة واحدة.': 'The text was made a little smaller so all points fit on one page.',
    'تقارير': 'Reports',
    'Create report': 'Create report',
    'بيروح إشعار لقسم التقارير يملاه': 'Sends a notification to the reports team to fill it in',
    '🔒 التقارير دي داخلية للمركز بس، الجهات مش بتشوفها. بتتملى من قسم التقارير، وبعد الحفظ بتظهر هنا للعرض والطباعة.': '🔒 Reports are internal only; organizations never see them. The reports team fills them in, then they appear here to view and print.',
    '✓ اتملى': '✓ Filled',
    '⏳ بانتظار قسم التقارير': '⏳ Waiting for the reports team',
    '⏳ مطلوب': '⏳ Requested',
    'ملاحظة لقسم التقارير (اختياري)': 'Note for the reports team (optional)',
    'مثلاً: مطلوب للمدرسة': 'e.g. needed for school',
    'ابعت الطلب': 'Send request',
    'اتبعت ✓ — قسم التقارير وصله إشعار': 'Sent ✓ — the reports team was notified',
    'اتعمل الطلب ✓ (مفيش مستخدم بدور «تقارير» لسه)': 'Request created ✓ (no user has the Reports role yet)',
    'الطلبات اللي الموظفين بعتوها من الحالات. افتح الطلب واملاه واحفظه، وبعدها بيظهر للموظفين للعرض بس.': 'Requests sent by staff from cases. Open one, fill it in and save; staff then see it read-only.',
    'بحث باسم العميل أو رقم الملف': 'Search by client name or file number',
    'لسه مفيش طلبات Report': 'No report requests yet',
    '⏳ الطلب مستنيك تملاه. بعد «حفظ» الموظفين هيشوفوه للعرض بس.': '⏳ Waiting for you to fill it in. After «Save» staff can view it (read-only).',
    'اتحفظ ✓ — الموظفين يقدروا يشوفوه دلوقتي': 'Saved ✓ — staff can see it now',
    '✎ عدّل في Reports': '✎ Edit in Reports',
    '🔒 الـ Report للعرض والطباعة بس. بيتعدل من قسم التقارير.': '🔒 This report is view/print only. It is edited by the reports team.',
    '🗑 مسح الـ Report': '🗑 Delete report',
    'امسح الـ Report': 'Delete report',
    'مسح الـ Report': 'Delete report',
    'رفض التوصيف': 'Reject specification', 'صلاحيات الموظف': 'Staff permissions', 'تعديل الحالات والنماذج': 'Edit cases & forms', 'الصور والفيديوهات': 'Photos & videos', 'المسح': 'Deleting',
    'يعمل حالات ويعدّل بياناتها ومرحلتها والمتابعات والصيانة، ويعمل ويعدّل النماذج. من غيرها: يشوف الحالات بس من غير النماذج': 'Creates cases, edits their data, stage, visits and maintenance, and creates/edits forms. Without it: sees the cases only, without the forms',
    'يرفع صور وفيديوهات، ويغيّر أساميها، ويحدد اللي يظهر للجهة': 'Uploads photos & videos, renames them and chooses what the organization sees',
    'يمسح حالات ونماذج وصور وصيانة (بتروح المحذوفات)': 'Deletes cases, forms, photos and maintenance (they go to the trash)',
    'مشاهدة الحالات بس': 'View cases only', 'كل حاجة': 'Everything', 'الجهة / الصلاحيات': 'Organization / permissions', '✎ اسم تاني…': '✎ Another name…', 'الامتداد (زي .jpg أو .mp4) بيفضل زي ما هو لوحده. لو الاسم ده متاخد في نفس الحالة بيتزود جنبه رقم (2، 3…).': 'The extension (like .jpg or .mp4) is kept automatically. If the name is already used in this case a number is added (2, 3…).', 'السابق': 'Previous', 'التالي': 'Next', '✎ تغيير الاسم': '✎ Rename', 'تغيير اسم الملف': 'Rename file', 'الاسم الجديد': 'New name', 'اتغير الاسم ✓': 'Renamed ✓', 'اكتب الاسم': 'Type the name',
    'الامتداد (زي .jpg أو .mp4) بيفضل زي ما هو لوحده.': 'The extension (like .jpg or .mp4) is kept automatically.', 'مخفي عن الجهة': 'Hidden from org', '🚫 مخفي عن الجهة': '🚫 Hidden from org', '👁 ظاهر للجهة': '👁 Visible to org', '👁 إظهار الكل': '👁 Show all', '🚫 إخفاء الكل': '🚫 Hide all',
    'مخفي عن الجهة · دوس علشان يظهر': 'Hidden from the organization · click to show', 'ظاهر للجهة · دوس علشان يتخفى': 'Visible to the organization · click to hide',
    'اتخفى عن الجهة': 'Hidden from the organization', 'بقى ظاهر للجهة': 'Now visible to the organization', 'دوس تاني علشان تخفي الكل': 'Click again to hide all',
    'كل الصور والفيديوهات ظاهرة للجهة': 'All photos & videos are visible to the organization', 'كل الصور والفيديوهات مخفية عن الجهة': 'All photos & videos are hidden from the organization',
    'للجهة:': 'For the org:', 'ظاهر ·': 'visible ·', 'مخفي': 'hidden', '✎ تعديل': '✎ Edit', 'إلغاء التعديل': 'Cancel editing', '🔒 النموذج محفوظ. علشان تغيّر فيه دوس «✎ تعديل».': '🔒 This form is saved. Press “✎ Edit” to change it.',
    '✎ إنت بتعدّل النموذج دلوقتي. التغييرات مش بتتحفظ غير لما تدوس «حفظ».': '✎ You are editing this form. Changes are saved only when you press “Save”.',
    'المدفوع ده مجموع أكتر من مبلغ أو عملة، عدّل المبالغ في الجدول فوق': 'This paid amount adds up several amounts or currencies; edit the amounts in the table above', '⬇ تحميل كل الصور والفيديوهات': '⬇ Download all photos & videos', '⬇ بيجهّز الملف…': '⬇ Preparing the file…', 'اتحمّل ✓': 'Downloaded ✓',
    'مقدرتش أحمّل أداة الضغط، اتأكد من النت وجرب تاني': 'Couldn’t load the zip tool, check the internet and try again', 'حصلت مشكلة في التحميل': 'The download failed', 'السيريالات': 'Serial numbers', 'أكتر من قطعة / أكتر من سيريال': 'Several parts / several serials', 'القطعة': 'Part', 'السيريال / الكود': 'Serial / code',
    '+ قطعة تانية': '+ Another part', 'مثلاً: القدم': 'e.g. Foot', 'شيل': 'Remove',
    'السيريالات بتتطبع في المساحة الفاضية تحت رقم الكارت، وخانة «رقم الطرف» بيتكتب فيها عدد القطع.': 'The serials print in the free space under the card number, and the “serial” box shows how many parts there are.', 'المخزن': 'Warehouse', 'مخزن': 'Warehouse', '↻ تحديث': '↻ Refresh',
    'نفس مخزن أبلكيشن الموظفين: أي إضافة أو صرف هنا بيظهر هناك على طول. اعتماد التوصيف بيصرف الأصناف اللي فيه.': 'The same warehouse as the staff app: anything added or withdrawn here shows up there right away. Approving a specification withdraws the items in it.',
    'بحث بالاسم أو الكود أو الفئة': 'Search by name, code or category', 'قرب يخلص': 'Running low', 'خلصان': 'Out of stock',
    'الصنف': 'Item', 'الكود': 'Code', 'الفئة': 'Category', 'الكمية': 'Quantity', 'المكان': 'Location', '+ إضافة': '+ Add', '− صرف': '− Withdraw', 'الحركة': 'History',
    'إضافة للمخزن': 'Add to warehouse', 'صرف من المخزن': 'Withdraw from warehouse', 'ملاحظة (اتصرف لمين / ليه)': 'Note (for whom / why)', 'ملاحظة (جاي منين)': 'Note (where from)',
    'اتسجل ✓': 'Saved ✓', 'قفل': 'Close', 'لسه مفيش حركة': 'No movements yet', 'بعد': 'After', 'بواسطة': 'By', 'ملاحظة': 'Note', 'التاريخ': 'Date',
    'مفيش أصناف بالبحث ده': 'No items match this search', 'المخزن فاضي. الأصناف بتتضاف من أبلكيشن الموظفين': 'The warehouse is empty. Items are added from the staff app',
    'إضافة': 'Added', 'صرف': 'Withdrawn', 'جرد': 'Stock count', 'صنف جديد': 'New item', 'اتمسح': 'Deleted', 'منتج': 'Product', 'خامة': 'Material', 'قطعة': 'pc',
    '— اختار من المخزن —': '— Pick from warehouse —', '✎ صنف مش في المخزن (اكتبه بإيدك)': '✎ Not in the warehouse (type it)', '📦 اتصرف من المخزن:': '📦 Withdrawn from warehouse:',
    'هيتصرف من المخزن · دوس تاني للتأكيد': 'Will withdraw from warehouse · click again to confirm', '👤 عملها:': '👤 Created by:', 'إعادة نظر في التوصيف': 'Reconsider specification', 'السبب (لازم)': 'Reason (required)',
    'اكتب إيه اللي محتاج يتعدل': 'Write what needs to change', 'رفض': 'Reject', 'اكتب السبب': 'Enter the reason', 'اتبعت للمراجعة ✓': 'Submitted for review ✓',
    'مسح التوصيف': 'Delete specification', '✓ معتمد': '✓ Approved', '— ظاهر للأدمن بس': '— visible to admins only',
    ': يشوف صفحة التوصيف بس ويملا فورم توصيف الطرف': ': sees only the Specifications page and fills prosthesis specification forms',
    'التوصيف مش موجود': 'Specification not found', 'التوصيف ده معتمد. اعمل «إعادة نظر» الأول علشان يتعدل': 'This specification is approved. Use “Reconsider” first to edit it.',
    'إعادة النظر بتبقى بعد الاعتماد بس': 'Reconsider is only possible after approval', 'التوصيف ده مش مستني مراجعة': 'This specification is not pending review', 'إجراء غير معروف': 'Unknown action',
    // ---- maintenance
    'الصيانة': 'Maintenance', '+ استلام طرف للصيانة': '+ Receive a prosthesis for maintenance', 'استلام طرف للصيانة': 'Receive a prosthesis for maintenance',
    'صوّر الطرف من كل الجهات وقت ما تستلمه، قبل أي شغل عليه. كل صورة بتتسجل بتاريخها ووقتها واسم اللي رفعها، فوقت التسليم يبقى واضح الطرف كان جاي إزاي.':
      'Photograph the prosthesis from every side when you receive it, before any work on it. Each photo is saved with its date, time and uploader, so at pickup it\u2019s clear what condition it arrived in.',
    'لسه مفيش صيانة متسجلة للحالة دي': 'No maintenance recorded for this case yet', 'مستلم للصيانة': 'Received for maintenance', 'استلام:': 'Received:', '· تسليم:': '· Returned:', 'جاهز للتسليم': 'Ready for pickup',
    'اتسلم للعميل': 'Returned to client', '⚠️ لسه مفيش صور للطرف وقت الاستلام': '⚠️ No photos of the prosthesis at intake yet',
    'المطلوب / شكوى العميل': 'Requested work / client complaint', 'حالة الطرف وقت الاستلام': 'Condition at intake', 'صور الطرف وقت الاستلام': 'Photos at intake',
    'صور الطرف وقت التسليم': 'Photos at pickup', 'من كل الجهات، وأي خدش أو كسر أو جزء ناقص من قريب': 'From every side, with close-ups of any scratch, crack or missing part',
    '📷 صوّر / ارفع': '📷 Take / upload', 'لسه مفيش صور للطرف وقت الاستلام': 'No intake photos yet', 'لسه مفيش صور وقت التسليم': 'No pickup photos yet',
    'تاريخ الاستلام': 'Received on', 'تاريخ التسليم': 'Returned on', 'تعديل الصيانة': 'Edit maintenance', 'مسح الصيانة': 'Delete maintenance',
    'بعد الحفظ، صوّر الطرف وارفع الصور في «صور الطرف وقت الاستلام».': 'After saving, photograph the prosthesis and upload the photos under \u201cPhotos at intake\u201d.',
    'مثلاً: القدم بتعمل صوت، السوكت واسع': 'e.g. the foot squeaks, the socket is loose', 'اكتب أي خدش أو كسر أو جزء ناقص أو تالف': 'Note any scratch, crack, missing or damaged part',
    'مفيش صور استلام! دوس تاني للتأكيد': 'No intake photos! Tap again to confirm', 'صيانة': 'Maintenance',
    'الصيانة مش موجودة': 'Maintenance record not found', 'الصيانة بتاعته اتمسحت هي كمان. رجّع الصيانة الأول': 'Its maintenance record was deleted too. Restore that first',
    'المبالغ المدفوعة': 'Amounts paid', 'المبلغ': 'Amount', 'العملة': 'Currency', 'سعر الصرف': 'Exchange rate', 'بالجنيه': 'In EGP', 'المدفوع (بالجنيه)': 'Paid (EGP)',
    'لو الدفع بعملة غير الجنيه، اختار العملة واكتب سعر الصرف، والمعادل بالجنيه بيتحسب لوحده.': 'If paying in another currency, choose it and enter the exchange rate; the EGP equivalent is calculated automatically.',
    // ---- WhatsApp
    'ابعت على واتساب': 'Send on WhatsApp', 'واتساب': 'WhatsApp', 'ابعت لينك': 'Send link', 'ابعت الملف': 'Send file', 'رقم تاني': 'Another number',
    'لينك': 'Link', 'ملف': 'File', 'اكتب رقم واتساب صحيح': 'Enter a valid WhatsApp number', '(مفيش رقم متسجل)': '(no number saved)',
    ': الرسالة بتتبعت جاهزة ومعاها لينك الـ PDF، وأي حد معاه اللينك يقدر يفتحه.': ': the message goes ready with a link to the PDF; anyone with the link can open it.',
    ': الـ PDF بيتحمّل عندك والمحادثة بتفتح، وإنت ترفقه بنفسك.': ': the PDF downloads on your device and the chat opens; you attach it yourself.',
    // ---- organizations / users
    'جهة جديدة': 'New organization', '+ جهة جديدة': '+ New organization', 'اسم الجهة *': 'Organization name *', 'تعديل الجهة': 'Edit organization', 'مسح الجهة': 'Delete organization',
    'لسه مفيش جهات': 'No organizations yet', 'الجهة ملهاش يوزرز': 'The organization has no users', 'الجهة ملهاش حالات': 'The organization has no cases',
    'شغال': 'Active', 'شغالة': 'Active', 'موقوف': 'Disabled', 'موقوفة': 'Disabled', 'الحساب شغال': 'Account active',
    'الجهة شغالة (لو شلتها، يوزرز الجهة مش هيقدروا يدخلوا)': 'Organization active (if unchecked, its users can’t sign in)',
    'كل جهة ليها يوزرز بتشوف حالاتها بس. اعمل الجهة هنا، وبعدين اعملها يوزر من صفحة المستخدمين.': 'Each organization has users who see only its cases. Create the organization here, then give it a user from the Users page.',
    'مستخدم جديد': 'New user', '+ مستخدم جديد': '+ New user', 'تعديل المستخدم': 'Edit user', 'مسح المستخدم': 'Delete user',
    'اسم المستخدم (إنجليزي)': 'Username (English)', 'الباسورد (6 حروف على الأقل)': 'Password (at least 6 characters)',
    'باسورد جديد (سيبه فاضي لو مش عايز تغيّره)': 'New password (leave empty to keep it)',
    '— ابعت اليوزر والباسورد للشخص بنفسك': '— send the username and password to the person yourself',
    ': كل حاجة ·': ': everything ·', ': يسجل حالات ويرفع ملفات ويعمل نماذج ·': ': registers cases, uploads files and makes documents ·',
    ': يشوف حالات جهته بس من غير تعديل': ': sees only their organization’s cases, read-only',
    ': يشوف حالات جهته بس من غير تعديل ·': ': sees only their organization’s cases, read-only ·',
    // ---- account / settings
    'تغيير الباسورد': 'Change password', 'الباسورد الحالي': 'Current password', 'الباسورد الجديد': 'New password', 'اتغير الباسورد': 'Password changed',
    'الترقيم الأوتوماتيك': 'Automatic numbering', 'اكتب': 'Enter the', 'آخر رقم ملف': 'last file number',
    'استخدمته في الورق، والأبلكيشن هيكمل من الرقم اللي بعده. النماذج كلها بتاخد رقم ملف الحالة: إقرار التسليم وكارت الضمان بنفس الرقم (Q-0001)، والإيصالات بالترتيب (Q-0001-1، Q-0001-2…).':
      'you used on paper, and the app continues from the next one. All documents use the case’s file number: the delivery form and warranty card get the same number (Q-0001), and receipts go in order (Q-0001-1, Q-0001-2…).',
    // ---- trash
    'المحذوفات فاضية': 'Trash is empty', '↩︎ استرجاع': '↩︎ Restore', 'مسح نهائي': 'Delete forever', 'امسح نهائي': 'Delete forever', 'اتمسح نهائي': 'Deleted forever',
    'أي حاجة بتتمسح من الأبلكيشن بتيجي هنا، وإنت بس اللي شايف الصفحة دي. الصور والفيديوهات والنماذج بتفضل في سلة Drive لمدة 30 يوم بس، فرجّعها قبل كده.':
      'Anything deleted in the app comes here, and only you can see this page. Photos, videos and documents stay in the Drive trash for 30 days only, so restore them before then.',
    'حالة': 'Case', 'صورة / فيديو': 'Photo / video', 'نموذج': 'Document', 'مستخدم': 'User',
    // ---- server messages
    'الحساب موقوف': 'This account is disabled', 'انتهت الجلسة، سجّل دخول تاني': 'Session expired, please sign in again', 'حساب الجهة موقوف': 'This organization’s account is disabled',
    'لازم تسجل دخول': 'Please sign in', 'اسم المستخدم أو الباسورد غلط': 'Wrong username or password', 'الباسورد الحالي غلط': 'Current password is wrong',
    'مش مسموح لك تعمل كده': 'You’re not allowed to do that', 'مش مسموح': 'Not allowed', 'اختار نوع المستخدم': 'Choose the user role',
    'اسم المستخدم ده موجود قبل كده': 'This username already exists', 'اسم المستخدم: حروف إنجليزي صغيرة وأرقام بس (3 حروف على الأقل)': 'Username: lowercase English letters and numbers only (at least 3)',
    'اكتب اسم الجهة': 'Enter the organization name', 'اكتب اسم العميل': 'Enter the client name', 'البيانات كبيرة': 'Data too large', 'الجزء كبير': 'Chunk too large',
    'الجهة مش موجودة': 'Organization not found', 'الحالة بتاعته اتمسحت هي كمان. رجّع الحالة الأول': 'Its case was deleted too. Restore the case first',
    'حالة غير معروفة': 'Unknown status', 'ملف فاضي': 'Empty file', 'مينفعش تشيل صلاحية الأدمن من نفسك': 'You can’t remove your own admin role',
    'مينفعش تمسح حسابك إنت': 'You can’t delete your own account', 'نوع نموذج غير معروف': 'Unknown document type',
    'محاولات كتير غلط. استنى ربع ساعة وجرب تاني.': 'Too many failed attempts. Wait 15 minutes and try again.', 'الحالة مش موجودة': 'Case not found',
    'العنصر مش موجود في المحذوفات': 'Item not found in Trash', 'المستخدم مش موجود': 'User not found', 'الملف مش موجود': 'File not found',
    'النموذج مش موجود': 'Document not found', 'انتهت مدة الرفع، جرب تاني': 'Upload expired, try again', 'الباسورد لازم يكون 6 حروف على الأقل': 'Password must be at least 6 characters'
  };

  // Phrases that may sit inside a longer text node (modals that mix names and sentences)
  var SUBS = {
    'هتتمسح الحالة': 'This will delete the case', 'هيتمسح توصيف': 'This will delete the specification of', 'هتتمسح': 'This will delete', 'وكل صورها.': 'and all its photos.', 'وكل بياناتها.': 'and all its data.',
    'وهيتنقل للمحذوفات وتقدر ترجّعه من هناك.': 'It moves to Trash and you can restore it from there.',
    'وهيتنقل للمحذوفات، وصاحب الحساب بس اللي يقدر يرجّعه.': 'It moves to Trash, and only the account owner can restore it.',
    'هتتمسح جهة': 'This will delete the organization', 'يوزرز الجهة (': 'The organization’s users (',
    ') هيتمسحوا ومش هيقدروا يدخلوا تاني': ') will be deleted and won’t be able to sign in', 'حالاتها (': 'Its cases (',
    'مش هتتمسح': 'won’t be deleted', '، هتفضل موجودة وتبقى «بدون جهة»': '; they stay, under “No organization”',
    'هيتمسح حساب': 'This will delete the account of', ') ومش هيقدر يدخل تاني. الحالات والنماذج اللي عملها هتفضل زي ما هي.': ') and they won’t be able to sign in. Cases and documents they created stay as they are.',
    'هيتمسح من المحذوفات ومش هتقدر ترجّعه تاني. متأكد؟': 'will be removed from Trash and can’t be restored. Are you sure?',
    'هتشوف النموذج ده في ملف الحالة وتقدر تطبعه وتحمّله، ولا يفضل جوه المركز بس؟': 'will see this document in the case file and can print and download it — or should it stay inside the center only?',
    'تقدر تشوفه': 'can see it',
    'متأكد؟': 'Are you sure?', 'مركز قدرة للأطراف الصناعية': 'Qudra Prosthetics Center',
    'نموذج استلام نهائي': 'Final delivery form', 'كارت ضمان': 'Warranty card', 'إيصال دفع': 'Payment receipt'
  };

  function period(p) {
    var m;
    if (D[p]) return D[p];
    if ((m = p.match(/^(\d+) سنين$/))) return m[1] + ' years';
    if ((m = p.match(/^(\d+) (?:شهور|شهر)$/))) return m[1] + ' months';
    return p;
  }
  function days(p) {
    var m;
    if (p === 'يوم') return '1 day'; if (p === 'يومين') return '2 days';
    if ((m = p.match(/^(\d+) (?:أيام|يوم)$/))) return m[1] + ' days';
    return p;
  }
  function t1(s) { return D[s] || s; }

  var P = [
    [/^(.*) · (أدمن|موظف|جهة|توصيف|مخزن)$/, function (m) { return m[1] + ' · ' + t1(m[2]); }],
    [/^المدفوع قبل كده للحالة دي: (.+) جنيه$/, function (m) { return 'Previously paid for this case: EGP ' + m[1]; }],
    [/^· الإجمالي حسب آخر إيصال: (.+) · المتبقي:$/, function (m) { return '· total per last receipt: ' + m[1] + ' · remaining:'; }],
    [/^(.+) بيظهر بعد الحفظ$/, function (m) { return t1(m[1]) + ' appears after saving'; }],
    [/^(\d+ (?:شهور|شهر|سنين))$/, function (m) { return period(m[1]); }],
    [/^· (.+)$/, function (m) { return '· ' + tr(m[1]); }],
    [/^اتنقلت لـ (.+)$/, function (m) { return 'Moved to ' + t1(m[1]); }],
    [/^الكاميرا شغالة على (\S+)( — دي أعلى جودة الكاميرا دي بتدعمها)?$/, function (m) { return 'Camera running at ' + m[1] + (m[2] ? ' — the highest this camera supports' : ''); }],
    [/^⬆ ارفع \((\d+)\)$/, function (m) { return '⬆ Upload (' + m[1] + ')'; }],
    [/^بيترفع (\d+) (ملفات|ملف)$/, function (m) { return 'Uploading ' + m[1] + ' file' + (m[1] === '1' ? '' : 's'); }],
    [/^عندك (\d+) لسه مترفعوش — .*$/, function (m) { return m[1] + ' not uploaded yet — tap ✕ again to close without uploading'; }],
    [/^مقدرتش أفتح الكاميرا: (.*)$/, function (m) { return "Couldn't open the camera: " + m[1]; }],
    [/^مقدرتش أفتح الكاميرا \((.*)\)\.$/, function (m) { return "Couldn't open the camera (" + m[1] + ').'; }],
    [/^💾 احفظ على الموبايل \((\d+)\)$/, function (m) { return '💾 Save to phone (' + m[1] + ')'; }],
    [/^امسح (بروفة|متابعة) (\d+)$/, function (m) { return 'Delete ' + (m[1] === 'بروفة' ? 'fitting' : 'follow-up') + ' ' + m[2]; }],
    [/^اترجع ✓ — رقمه كان اتاخد لحالة تانية، فبقى (.*)$/, function (m) { return 'Restored ✓ — its number was taken by another case, so it is now ' + m[1]; }],
    [/^اتبعتلك عرض سعر (\S+) — (.*?)( · اكتب المبلغ والجهة المستفيدة)?$/, function (m) { return 'Quotation ' + m[1] + ' sent to you — ' + m[2] + (m[3] ? ' · fill in the amount and beneficiary' : ''); }],
    [/^🗑 مسح الكل نهائي \((\d+)\)$/, function (m) { return '🗑 Delete all permanently (' + m[1] + ')'; }],
    [/^اتمسح (\d+) عنصر نهائي$/, function (m) { return m[1] + ' items permanently deleted'; }],
    [/^هيتمسح (\d+) عنصر من المحذوفات، ومش هتقدر ترجّع أي حاجة فيهم تاني\. متأكد؟$/, function (m) { return m[1] + ' items will be removed from the trash and can never be restored. Sure?'; }],
    [/^السبب: (.*)$/, function (m) { return 'Reason: ' + m[1]; }],
    [/^الملفات الجديدة اللي هترفعها تظهر للجهة \((.*)\)$/, function (m) { return 'New files you upload are visible to the organization (' + m[1] + ')'; }],
    [/^(\d+) ملفا?ت?( · (.*))? — بينزلوا في ملف ZIP واحد$/, function (m) { return m[1] + ' files' + (m[2] ? ' · ' + m[3] : '') + ' — downloaded as one ZIP file'; }],
    [/^⬇ بيتحمّل (\d+)\/(\d+) · (\d+)%$/, function (m) { return '⬇ Downloading ' + m[1] + '/' + m[2] + ' · ' + m[3] + '%'; }],
    [/^(.*) — متاح ([\d.]+) ?(.*)$/, function (m) { return m[1] + ' — ' + m[2] + ' ' + (m[3] === 'قطعة' ? 'pc' : m[3]) + ' available'; }],
    [/^الحد الأدنى ([\d.]+)$/, function (m) { return 'Min ' + m[1]; }],
    [/^· الموجود دلوقتي: (.*)$/, function (m) { return '· In stock now: ' + m[1].replace('قطعة', 'pc'); }],
    [/^حركة · (.*)$/, function (m) { return 'History · ' + m[1]; }],
    [/^([\d.]+) قطعة$/, function (m) { return m[1] + ' pc'; }],
    [/^الكمية اللي في المخزن (.*) بس$/, function (m) { return 'Only ' + m[1] + ' in stock'; }],
    [/^مينفعش يتعتمد، المخزن مش مكفي: (.*)$/, function (m) { return 'Can’t approve, not enough stock: ' + m[1]; }],
    [/^توصيف الطرف · (.*)$/, function (m) { return 'Prosthesis specification · ' + m[1]; }],
    [/^صيانة (\d+)$/, function (m) { return 'Maintenance ' + m[1]; }],
    [/^استلام: (.*)$/, function (m) { return 'Received: ' + m[1]; }],
    [/^· تسليم: (.*)$/, function (m) { return '· Returned: ' + m[1]; }],
    [/^(بروفة|متابعة) (\d+)$/, function (m) { return t1(m[1]) + ' ' + m[2]; }],
    [/^(بروفة|متابعة|غياب) ×(\d+)$/, function (m) { return ({ 'بروفة': 'Fittings', 'متابعة': 'Follow-ups', 'غياب': 'Missed' })[m[1]] + ' ×' + m[2]; }],
    [/^عدد (.+)$/, function (m) { return 'Number of ' + t1(m[1]).toLowerCase(); }],
    [/^بعد (.+) من اللي قبلها$/, function (m) { return days(m[1]) + ' after the previous one'; }],
    [/^(.+) جديد$/, function (m) { return 'New ' + t1(m[1]).toLowerCase(); }],
    [/^في الانتظار · (.+)$/, function (m) { return 'Waiting · ' + m[1]; }],
    [/^بيترفع… (\d+)%$/, function (m) { return 'Uploading… ' + m[1] + '%'; }],
    [/^فشل: (.*)$/, function (m) { return 'Failed: ' + tr(m[1]); }],
    [/^آخر تحديث: (.*)$/, function (m) { return 'Last updated: ' + m[1]; }],
    [/^الجهة: (.*)$/, function (m) { return 'Organization: ' + m[1]; }],
    [/^العميل: (.*)$/, function (m) { return 'Client: ' + m[1]; }],
    [/^مدفوع ([\d,.]+) جنيه(?: · متبقي ([\d,.]+))?(?: · (.+))?$/, function (m) { return 'Paid EGP ' + m[1] + (m[2] ? ' · remaining ' + m[2] : '') + (m[3] ? ' · ' + m[3] : ''); }],
    [/^ضمان (.+?)(?: · لحد (.+))?$/, function (m) { return period(m[1]) + ' warranty' + (m[2] ? ' · until ' + m[2] : ''); }],
    [/^· لحد (.+)$/, function (m) { return '· until ' + m[1]; }],
    [/^اتسجلت الحالة واتعملها فولدر (.+)$/, function (m) { return 'Case registered and its folder created: ' + m[1]; }],
    [/^اترجع، بس (\d+) ملف كانوا اتمسحوا من Drive نهائي$/, function (m) { return 'Restored, but ' + m[1] + ' file(s) were already deleted from Drive for good'; }],
    [/^فاضل (\d+) يوم والملفات تتمسح من Drive$/, function (m) { return m[1] + ' days left before the files are deleted from Drive'; }],
    [/^(.+) · بواسطة (.+)$/, function (m) { return tr(m[1]) + ' · by ' + m[2]; }],
    [/^(.*\d{1,2}:\d{2}) ([مص])$/, function (m) { return m[1] + (m[2] === 'م' ? ' PM' : ' AM'); }]
  ];
  var SUBKEYS = Object.keys(SUBS).sort(function (a, b) { return b.length - a.length; });
  var AR = /[؀-ۿ]/;

  function tr(s) {
    if (L !== 'en' || !s || !AR.test(s)) return s;
    var m = s.match(/^(\s*)([\s\S]*?)(\s*)$/), core = m[2], out = D[core];
    if (out == null) {
      for (var i = 0; i < P.length; i++) { var r = core.match(P[i][0]); if (r) { out = P[i][1](r); break; } }
    }
    if (out == null) {
      out = core;
      SUBKEYS.forEach(function (k) { if (out.indexOf(k) >= 0) out = out.split(k).join(SUBS[k]); });
    }
    return m[1] + out + m[3];
  }

  function skip(el) { return el && el.closest && el.closest('.fpage, #print-root, [data-noi18n]'); }
  function doNode(n) {
    if (n.nodeType === 3) {
      if (!AR.test(n.nodeValue) || skip(n.parentElement)) return;
      var v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v;
    } else if (n.nodeType === 1) {
      if (skip(n)) return;
      ['placeholder', 'title', 'aria-label'].forEach(function (a) { var v = n.getAttribute(a); if (v && AR.test(v)) { var t2 = tr(v); if (t2 !== v) n.setAttribute(a, t2); } });
      if (n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit') && AR.test(n.value)) n.value = tr(n.value);
      var w = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      var x; while ((x = w.nextNode())) { if (x.nodeType === 3) doNode(x); else if (x.nodeType === 1) { if (skip(x)) continue; ['placeholder', 'title', 'aria-label'].forEach(function (a) { var v = x.getAttribute(a); if (v && AR.test(v)) { var t2 = tr(v); if (t2 !== v) x.setAttribute(a, t2); } }); } }
    }
  }

  window.I18N = {
    lang: L, en: L === 'en', t: tr,
    toggle: function () { try { localStorage.setItem(KEY, L === 'en' ? 'ar' : 'en'); } catch (e) { /* ignore */ } location.reload(); },
    button: function (cls) { return '<button type="button" class="langbtn ' + (cls || '') + '" data-noi18n onclick="I18N.toggle()">' + (L === 'en' ? 'عربي' : 'English') + '</button>'; }
  };

  if (L === 'en') {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    document.title = 'Qudra · Case files';
    var start = function () {
      doNode(document.body);
      new MutationObserver(function (list) {
        list.forEach(function (r) {
          if (r.type === 'characterData') doNode(r.target);
          else if (r.type === 'attributes') doNode(r.target);
          else r.addedNodes.forEach(doNode);
        });
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title'] });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
})();
