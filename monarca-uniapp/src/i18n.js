import { defaultColorOptions } from './core/product-options.js';
import { iqdReferenceAmount } from './core/commerce.js';
import { state } from './store.js';
const dictionary = {
  women: ['للنساء', 'Women'], men: ['للرجال', 'Men'], kids: ['للأطفال', 'Kids'], chooseDepartment: ['اختيار المجموعة', 'Choose a department'],
  womenEdit: ['مختارات النساء', "Women's edit"], menEdit: ['مختارات الرجال', "Men's edit"],
  womenCollection: ['مجموعة النساء', "Women's Collection"], menCollection: ['مجموعة الرجال', "Men's Collection"], kidsCollection: ['مجموعة الأطفال', "Kids' Collection"],
  searchProducts: ['ابحث عن منتج', 'Search products'],
  searchByPhoto: ['البحث بالصورة', 'Search by photo'],
  photoSearch: ['البحث بالصورة', 'Search by photo'],
  photoSearchIntro: ['صوّري القطعة وابحثي عن قطع مشابهة', 'Find similar pieces from a photo'],
  photoSearchNote: ['اختاري صورة واضحة، وسنقارنها بصور المنتجات المتاحة.', 'Choose a clear photo and we will compare it with available products.'],
  photoSearchHint: ['صورة واضحة للقطعة', 'A clear photo of the piece'],
  takePhoto: ['التقاط صورة', 'Take a photo'],
  choosePhoto: ['اختيار من الجهاز', 'Choose from device'],
  photoSearching: ['جارٍ العثور على قطع مشابهة…', 'Finding similar pieces…'],
  photoSearchResults: ['قطع مشابهة', 'Similar pieces'],
  photoSearchNoResults: ['لم نعثر على قطع مشابهة', 'No similar pieces found'],
  photoSearchNoResultsNote: ['جرّبي صورة أوضح أو ابحثي بالكلمات.', 'Try a clearer photo or search by words.'],
  photoSearchFailed: ['تعذّر مطابقة الصورة. حاولي مرة أخرى.', 'Could not match this photo. Please try again.'],
  photoNotSelected: ['لم يتم اختيار صورة.', 'No photo selected.'],
  searchAction: ['بحث', 'Search'],
  readySource: ['جاهز · توصيل سريع', 'Ready · Express'], intlSource: ['شحن دولي', 'International'],
  allSourceHint: ['جميع القطع الجاهزة والدولية · التوصيل لكافة محافظات العراق', 'All ready & international pieces · Delivery across Iraq'],
  readySourceHint: ['متوفر جاهز في العراق · توصيل سريع خلال ٣–٤ أيام · مجاناً من ٧٥$', 'Ready in Iraq · Express delivery in 3–4 days · Free from $75'],
  intlSourceHint: ['شحن جوي من مستودعنا الدولي · ١٥–٢٠ يوماً · الدفع الآمن بالبطاقة', 'Air freight from our warehouse · 15–20 days · Secure card payment'],
  loadMore: ['عرض المزيد', 'Show more'], allLoaded: ['عُرضت جميع القطع', 'Showing all pieces'],
  sourceEmpty: ['لا توجد قطع ضمن هذا الخيار حالياً', 'No pieces in this delivery option yet'],
  sourceEmptyNote: ['اعرضي الكل لمشاهدة جميع القطع المتاحة.', 'Switch back to All to browse every available piece.'],
  showAllPieces: ['عرض جميع القطع', 'Show all pieces'],
  menHero: ['أسلوبك، كل يوم', 'Style for every day'], kidsHero: ['أناقة صغار', 'Little ones, big style'], kidsHeroNote: ['اكتشفي مجموعة الأطفال من Monarca.', 'Discover the Monarca kids collection.'], kidsAll: ['الكل', 'All'], girls: ['بنات', 'Girls'], boys: ['ولاد', 'Boys'], baby: ['رضّع', 'Baby'], menHeroNote: ['اكتشف مجموعة الرجال من Monarca.', 'Discover the Monarca menswear collection.'],
  departmentEmpty: ['قريباً، اختيارات جديدة', 'New pieces coming soon'], departmentEmptyNote: ['لا توجد قطع في هذه المجموعة حالياً.', 'There are no pieces in this collection yet.'],
  share: ['مشاركة القطعة', 'Share piece'],
  bagTitle: ['حقيبة التسوّق', 'Shopping bag'], selectAll: ['تحديد الكل', 'Select all'], saveForLater: ['نقل للمفضلة', 'Move to wishlist'],
  categories: ['الأقسام', 'Categories'], menu: ['القائمة', 'Menu'], viewAll: ['عرض الكل', 'View all'], selectedProducts: ['منتجات مختارة', 'Selected pieces'], shopCategory: ['التسوّق', 'Shop'], browseEdit: ['المختارات', 'The edit'], localTime: ['توصيل خلال ٣–٤ أيام', 'Delivery in 3–4 days'], internationalTime: ['توصيل خلال ١٥–٢٠ يوماً', 'Delivery in 15–20 days'],
  timeless: ['أناقة خالدة', 'Timeless elegance'], timelessNote: ['تفاصيل صغيرة تصنع فرقاً كبيراً', 'Small details make a lasting difference'], shopNow: ['التسوّق الآن', 'Shop now'],
  sourcing: ['اختيار جهة التوريد', 'Choose your delivery'], sourcingNote: ['التوصيل والدفع حسب جهة التوريد', 'Delivery and payment, at a glance'], localTitle: ['متوفر في العراق', 'Available in Iraq'], internationalTitle: ['شحن دولي', 'International collection'], cardOnly: ['الدفع الآمن بالبطاقة', 'Secure card payment'], browseProducts: ['عرض المنتجات', 'View pieces'],
  discoverCategories: ['استكشاف الأقسام', 'Discover categories'], categoryIntro: ['الأسلوب يبدأ من هنا.', 'Your style starts here.'], categoryNote: ['اختيار قسم لاستكشاف القطع المناسبة.', 'Find the pieces that feel like you.'], offers: ['العروض', 'Offers'], bestsellers: ['الأكثر طلباً', 'Customer favourites'], pieces: ['قطع', 'pieces'], chooseType: ['اختيار نوع القطعة', 'Choose a category'], curation: ['اختيارات تتناسق معاً', 'Considered together'], curationNote: ['إطلالات جاهزة للإلهام، وكل قطعة قابلة للتسوّق.', 'Discover pieces that work beautifully together.'],
  details: ['تفاصيل القطعة', 'Piece details'], zoom: ['اضغطي للتكبير', 'Tap to zoom'], fullPhoto: ['القطعة', 'Full view'], detailPhoto: ['تفصيل الصورة', 'Detail'], photoNote: ['عرض كامل + قصّة مكبّرة لنفس صورة العرض.', 'Full view and a detail crop of the same photo.'], aboutPiece: ['عن القطعة', 'About the piece'], deliveryReturns: ['التوصيل والاستبدال', 'Delivery & returns'], completeLook: ['أكملي الإطلالة', 'Complete the look'],
  yourDetails: ['تفاصيلك', 'Your details'], helpSection: ['نحن هنا للمساعدة', 'Here to help'], gift: ['الطلب هدية', 'This order is a gift'], selection: ['اختياراتك', 'Your selection'], paymentMethod: ['طريقة الدفع', 'Payment method'], orderSummary: ['ملخص الطلب', 'Order summary'], checkoutIntro: ['العنوان والتوصيل والدفع في صفحة واحدة.', 'Address, delivery and payment in one place.'], deliveryMethod: ['طريقة التوصيل', 'Delivery method'], bagIntro: ['قطع تستحق أن ترافقك.', 'Pieces worth keeping close.'], myAddress: ['تفاصيل واضحة تساعد في توصيل اختياراتك.', 'A few details to help your pieces find you.'],
  home: ['الرئيسية', 'Home'], catalog: ['المجموعة', 'Collection'], wishlist: ['المفضلة', 'Wishlist'], cart: ['السلة', 'Bag'], account: ['حسابي', 'Account'],
  back: ['رجوع', 'Back'], shop: ['تسوّقي المجموعة', 'Explore the collection'], new: ['مختارات موناركا', 'The Monarca edit'],
  hero: ['تفاصيل بسيطة، أناقة تدوم.', 'Small details. Lasting style.'], heroNote: ['قطع مختارة بعناية، تصلك إلى العراق.', 'Considered pieces, delivered across Iraq.'],
  search: ['ابحثي عن قطعة', 'Find your next piece'], all: ['الكل', 'All'], clothes: ['ملابس', 'Clothing'], shoes: ['أحذية', 'Shoes'], bags: ['حقائب', 'Bags'], accessories: ['إكسسوارات', 'Accessories'],
  sort: ['الترتيب', 'Sort'], newest: ['الأحدث', 'Newest'], priceLow: ['السعر: الأقل أولاً', 'Price: low to high'], priceHigh: ['السعر: الأعلى أولاً', 'Price: high to low'],
  filters: ['الفلاتر', 'Filters'], clearFilters: ['مسح الفلاتر', 'Clear filters'], resetAll: ['مسح الكل', 'Clear all'], minPrice: ['أقل سعر (USD)', 'Min price (USD)'], maxPrice: ['أعلى سعر (USD)', 'Max price (USD)'], priceRange: ['نطاق السعر (USD)', 'Price range (USD)'], anySize: ['كل المقاسات', 'Any size'], anyColor: ['كل الألوان', 'Any colour'], priceRangeInvalid: ['تحققي من نطاق السعر', 'Check the price range'],
  inStockOnly: ['المتوفر فقط', 'In stock only'], subcategory: ['الفئة الفرعية', 'Subcategory'], sourceLabel: ['التوريد', 'Fulfilment'], applyFilters: ['عرض النتائج', 'Show results'],
  recentSearches: ['عمليات البحث الأخيرة', 'Recent searches'], popularSearches: ['بحث سريع', 'Quick searches'], matchingPieces: ['قطع مطابقة', 'Matching pieces'], clearHistory: ['مسح', 'Clear'],
  noFilterResults: ['لا توجد قطع مطابقة للفلاتر', 'No pieces match your filters'], noFilterResultsNote: ['جرّبي إزالة أحد الفلاتر أو توسيع نطاق السعر.', 'Try removing a filter or widening your price range.'],
  priceUnder50: ['حتى 50 USD', 'Up to 50 USD'], price50to100: ['50 – 100 USD', '50 – 100 USD'], priceOver100: ['100+ USD', '100+ USD'],
  priceFromPrefix: ['من', 'From'], priceToPrefix: ['حتى', 'Up to'],
  't-shirts': ['تيشيرتات', 'T-shirts'], shirts: ['قمصان', 'Shirts'], blouses: ['بلوزات', 'Blouses'], shorts: ['شورتات', 'Shorts'], 'pants-jeans': ['بناطيل / جينز', 'Pants / Jeans'], trousers: ['بناطيل', 'Trousers'], 'jackets-coats': ['جاكيتات ومعاطف', 'Jackets / Coats'], jackets: ['جاكيتات', 'Jackets'], coats: ['معاطف', 'Coats'], dresses: ['فساتين', 'Dresses'], sets: ['أطقم', 'Sets'], knitwear: ['ملابس محبوكة', 'Knitwear'], hoodies: ['هوديز', 'Hoodies'],
  sneakers: ['أحذية رياضية', 'Sneakers'], heels: ['كعب عالٍ', 'Heels'], flats: ['أحذية مسطحة', 'Flats'], boots: ['بوت', 'Boots'], 'sandals-slippers': ['صنادل / شباشب', 'Sandals / Slippers'],
  handbags: ['حقائب يد', 'Handbags'], 'shoulder-bags': ['حقائب كتف', 'Shoulder bags'], tophandle: ['حقائب بمقبض علوي', 'Top-handle bags'], shoulder: ['حقائب كتف', 'Shoulder bags'], crossbody: ['حقائب كروس', 'Crossbody'], backpacks: ['حقائب ظهر', 'Backpacks'], wallets: ['محافظ', 'Wallets'], earrings: ['أقراط', 'Earrings'], jewelry: ['مجوهرات', 'Jewellery'],
  loading: ['جارٍ التحميل…', 'Loading…'], retry: ['حاولي مجدداً', 'Try again'], network: ['تعذّر الاتصال. تحققي من الإنترنت.', 'Could not connect. Check your connection.'], networkWifiNote: ['تعذر الوصول عبر شبكة الواي فاي الحالية. تأكدي من اتصالها بالإنترنت. إذا طلب iPhone إذن الشبكة، اختاري «الواي فاي والبيانات الخلوية» أو «الواي فاي فقط». لا يحتاج التطبيق إلى الوصول إلى أجهزة الشبكة المحلية.', 'This Wi‑Fi network could not reach the store. Check that it has internet access. If iPhone asks for network access, choose “Wi‑Fi & Cellular Data” or “Wi‑Fi Only”. The app does not need access to local network devices.'], networkMobileNote: ['تعذر الوصول إلى المتجر. تحققي من اتصال الإنترنت ثم حاولي مجدداً.', 'The store could not be reached. Check your internet connection and try again.'],
  empty: ['لا توجد قطع هنا بعد', 'Nothing here yet'], emptyBag: ['سلتك بانتظار اختياراتك', 'Your bag is ready for something lovely'],
  size: ['المقاس', 'Size'], color: ['اللون', 'Colour'], quantity: ['الكمية', 'Quantity'], editCartVariant: ['تعديل اللون والمقاس', 'Edit colour and size'], cartVariantQuantityUnavailable: ['هذه المواصفة لا تكفي للكمية الحالية.', 'This option does not have enough stock for the current quantity.'], pricePending: ['جاري تحديث التوصيل…', 'Updating delivery…'], cartCheckingDelivery: ['يتم تحديث التوصيل…', 'Updating delivery…'], cartNothingSelected: ['اختاري قطعة للمتابعة', 'Select items to continue'], addBag: ['أضيفي إلى السلة', 'Add to bag'], buyNow: ['اشتري الآن', 'Buy now'], added: ['تمت الإضافة إلى السلة', 'Added to your bag'],
  choose: ['اختاري اللون والمقاس المتاح', 'Choose an available colour and size'], chooseSize: ['اختاري المقاس', 'Choose a size'], unavailable: ['القطعة غير متوفرة', 'This piece is unavailable'],
  soldOut: ['نفد المخزون', 'Out of stock'], optionSoldOut: ['هذا الخيار غير متوفر حالياً', 'This option is currently out of stock'], chooseSizeStock: ['اختاري المقاس لمعرفة المتوفر', 'Select a size to view stock'], lowStock: ['كمية محدودة', 'Low stock'], onlyLeft: ['متبقي فقط', 'Only left'], sizeUnavailableHint: ['المقاسات المشطوبة غير متوفرة لهذا اللون حالياً.', 'Crossed-out sizes are currently unavailable for this colour.'], photoLoadFailed: ['تعذّر تحميل الصورة. تحققي من الاتصال وحاولي مجدداً.', 'Could not load this photo. Check your connection and try again.'], saveOff: ['خصم', 'Save'],
  stock: ['المتوفر', 'Available'], local: ['توصيل سريع · ٣–٤ أيام', 'Express delivery · 3–4 days'], international: ['شحن دولي · ١٥–٢٠ يوماً', 'International delivery · 15–20 days'],
  material: ['الخامة والعناية', 'Materials & care'], sizeGuide: ['دليل المقاسات', 'Measurements'], checkout: ['إتمام الطلب', 'Checkout'], remove: ['إزالة', 'Remove'],
  subtotal: ['قيمة المنتجات', 'Subtotal'], discount: ['الخصم', 'Discount'], shipping: ['التوصيل', 'Delivery'], total: ['الإجمالي', 'Total'], due: ['المبلغ المستحق', 'Amount due'],
  iqdCardEstimate: ['المبلغ التقديري بالبطاقة', 'Estimated card payment'],
  iqdRateNote: ['سعر الصرف التقديري \u20661 USD = 1,520 IQD\u2069. قد يختلف المبلغ الفعلي حسب سعر الصرف والرسوم لدى البنك أو مزوّد الدفع.', 'Estimated at 1 USD = 1,520 IQD. Your bank or payment provider’s exchange rate and fees may affect the final amount.'],
  address: ['عنوان التوصيل', 'Delivery address'], addresses: ['دفتر العناوين', 'Address book'], addAddress: ['إضافة عنوان', 'Add an address'], edit: ['تعديل', 'Edit'], save: ['حفظ', 'Save'],
  name: ['الاسم الكامل', 'Full name'], phone: ['رقم الهاتف العراقي', 'Iraqi phone number'], city: ['المحافظة', 'Governorate'], locality: ['المدينة / القضاء', 'City / district'], area: ['المنطقة', 'Area'], street: ['الشارع', 'Street'], landmark: ['أقرب نقطة دالة', 'Landmark'], building: ['المبنى', 'Building'], apartment: ['الشقة', 'Apartment'],
  invalidAddress: ['أكملي العنوان ورقم هاتف عراقي صحيح', 'Complete your address and enter a valid Iraqi mobile number'],
  coupon: ['رمز الخصم', 'Discount code'], apply: ['تطبيق', 'Apply'], note: ['ملاحظات التوصيل (اختياري)', 'Delivery notes (optional)'], currency: ['عملة الدفع', 'Pay in'],
  rate: ['سعر التحويل الثابت: 1 USD = 3.67 AED', 'Fixed rate: 1 USD = 3.67 AED'],
  termsAccept: ['أوافق على الشروط وسياسة الخصوصية', 'I agree to the terms and privacy policy'], acceptFirst: ['راجعي الشروط ووافقي قبل المتابعة', 'Please review and accept the terms first'],
  pay: ['المتابعة إلى Stripe', 'Continue to Stripe'], payment: ['الدفع الآمن', 'Secure payment'], stripeNote: ['تُدخل بيانات البطاقة على Stripe فقط. يتأكد المتجر من الدفع عبر الخادم.', 'Enter card details only on Stripe. The server confirms your payment.'],
  paymentReturn: ['بعد الدفع، عودي إلى التطبيق للتحقق من الطلب.', 'After paying, return to this app to confirm your order.'], openStripe: ['فتح صفحة الدفع', 'Open secure checkout'], checkPayment: ['التحقق من حالة الدفع', 'Check payment status'],
  paid: ['تم تأكيد الدفع', 'Payment confirmed'], pending: ['بانتظار تأكيد الدفع', 'Awaiting payment confirmation'], failed: ['لم يكتمل الدفع', 'Payment not completed'], noDuplicate: ['إذا خُصم المبلغ، لا تدفعي مجدداً. تحققي من الحالة أو تواصلي معنا.', 'If your card was charged, check the status or contact us before paying again.'],
  order: ['تفاصيل الطلب', 'Order details'], orders: ['طلباتي', 'My orders'], orderNumber: ['رقم الطلب', 'Order number'], recover: ['استعادة طلب برقم الطلب', 'Find an order by its number'], findOrder: ['عرض الطلب', 'Find order'],
  deviceOrders: ['تظهر الطلبات المحفوظة على هذا الجهاز. احتفظي برقم طلبك للاستعادة.', 'These are orders saved on this device. Keep your order number to find it again.'],
  placed: ['تم تأكيد الطلب', 'Order confirmed'], preparing: ['قيد التجهيز', 'Preparing'], shipped: ['تم الشحن', 'Shipped'], delivered: ['تم التسليم', 'Delivered'], cancelled: ['ملغي', 'Cancelled'], payment_pending: ['بانتظار الدفع', 'Awaiting payment'],
  tracking: ['تتبّع الطلب', 'Track order'], trackingNote: ['تعكس الحالة تحديثات المتجر. للتفاصيل حول شركة التوصيل تواصلي معنا.', 'Status reflects store updates. Contact us for carrier details.'],
  support: ['العناية بالعملاء', 'Customer care'], contact: ['تواصلي معنا', 'Get in touch'], whatsapp: ['التواصل عبر واتساب', 'Chat on WhatsApp'], email: ['البريد الإلكتروني', 'Email'],
  guest: ['مرحباً بكِ في Monarca', 'Welcome to Monarca'], guestNote: ['تسوّقي كضيفة. تُحفظ العناوين والمفضلة على هذا الجهاز.', 'Shop as a guest. Addresses and saved pieces stay on this device.'],
  settings: ['الإعدادات', 'Settings'], language: ['اللغة', 'Language'], policies: ['السياسات', 'Store policies'], privacy: ['سياسة الخصوصية', 'Privacy policy'], terms: ['الشروط والأحكام', 'Terms & conditions'], returns: ['الإرجاع والاسترداد', 'Returns & refunds'],
  metaAdsTitle: ['قياس إعلانات Meta', 'Meta ad measurement'],
  metaAdsDisclosure: ['نرسل أحداثاً أساسية مثل فتح التطبيق ومبالغ المشتريات المؤكدة وعملاتها إلى Meta تلقائياً لقياس إعلانات فيسبوك وإنستغرام. لا يتطلب ذلك إذن التتبع؛ لا يُرسل IDFA إلا بعد السماح بالتتبع في iOS. يمكنك إيقاف مشاركة الأحداث من هنا في أي وقت.', 'Basic events such as app opens and confirmed purchase amounts and currencies are sent to Meta automatically to measure Facebook and Instagram ads. Tracking permission is not required for these events. IDFA is sent only if you allow tracking in iOS. You can stop event sharing here at any time.'],
  metaAdsConsent: ['استئناف مشاركة الأحداث مع Meta', 'Resume sharing with Meta'],
  metaAdsStop: ['إيقاف المشاركة مع Meta', 'Turn off sharing with Meta'],
  metaAdsOn: ['مشاركة الأحداث الأساسية مفعّلة. لا يُستخدم IDFA دون إذن iOS. يمكنك إيقافها في أي وقت.', 'Basic event sharing is on. IDFA is not used without iOS permission. You can turn sharing off at any time.'],
  metaAdsOff: ['مشاركة الأحداث متوقفة بناءً على اختيارك.', 'Event sharing is off because of your choice.'],
  metaAdsDenied: ['الأحداث الأساسية مفعّلة، لكن IDFA غير مستخدم لأنك لم تسمح بالتتبع.', 'Basic events are on, but IDFA is not used because tracking permission was declined.'],
  metaAdsRestricted: ['الأحداث الأساسية مفعّلة، لكن IDFA غير مستخدم لأن التتبع مقيّد على هذا الجهاز.', 'Basic events are on, but IDFA is not used because tracking is restricted on this device.'],
  metaAdsNotDetermined: ['الأحداث الأساسية مفعّلة. يمكنك اختيار إذن التتبع من إعدادات iPhone.', 'Basic events are on. You can choose tracking permission in iPhone Settings.'],
  metaAdsUnavailable: ['المشاركة مع Meta غير متاحة حالياً.', 'Sharing with Meta is currently unavailable.'],
  metaAdsSaveFailed: ['تعذّر حفظ اختيار الخصوصية. حاولي مرة أخرى.', 'Could not save your privacy choice. Please try again.'],
  requestReturn: ['طلب إرجاع', 'Request a return'], reason: ['سبب الإرجاع', 'Reason for return'], sendRequest: ['إرسال الطلب', 'Submit request'], requested: ['تم إرسال الطلب للمراجعة', 'Request sent for review'], returnNote: ['لا ترسلي القطعة قبل استلام التعليمات. إرسال الطلب لا يؤكد الاسترداد.', 'Wait for instructions before sending an item back. A request does not confirm a refund.'],
  currencyNote: ['الأسعار بالدولار الأمريكي. اختاري USD أو AED عند الدفع.', 'Prices are in USD. Choose USD or AED at checkout.'],
  clearLocal: ['مسح العناوين والمفضلة من هذا الجهاز', 'Clear addresses and saved pieces on this device'], clearNote: ['لن تُحذف الطلبات أو سجلات المتجر.', 'Your orders and store records will remain.'], confirm: ['تأكيد', 'Confirm'], cancel: ['إلغاء', 'Cancel'],
  brown: ['بني', 'Brown'], black: ['أسود', 'Black'], cream: ['عاجي', 'Ivory'], gold: ['ذهبي', 'Gold'], olive: ['زيتي', 'Olive'], taupe: ['رمادي دافئ', 'Taupe'],
  storage: ['تعذّر حفظ البيانات. وفّري مساحة على الجهاز قبل الدفع.', 'Could not save data. Free up device storage before paying.'], changeTotal: ['تغير مبلغ الطلب. راجعي الإجمالي الجديد.', 'Your total changed. Please review the updated quote.'], copy: ['نسخ رقم الطلب', 'Copy order number'], receipt: ['ملخص الدفع', 'Payment summary']
};
export function t(key) {
  const category = state.categories.find(item => item.id === key);
  if (category) return state.language === 'en' ? category.nameEn || category.nameAr : category.nameAr || category.nameEn;
  return dictionary[key]?.[state.language === 'en' ? 1 : 0] || key;
}
export const text = (ar, en) => state.language === 'en' ? en : ar;
function findColor(code, product) {
  return product?.colorOptions?.find(o => o.key === code)
    || state.products.flatMap(p => p.colorOptions || []).find(o => o.key === code)
    || defaultColorOptions.find(o => o.key === code);
}
export function colorName(code, product) {
  const option = findColor(code, product);
  return option ? (state.language === 'en' ? option.nameEn : option.nameAr) : code || '—';
}
export function colorSwatch(code, product) { return findColor(code, product)?.hex || '#b0a090'; }

export const productName = product => state.language === 'en' ? product.enName || product.name : product.name;
export const formatCount = value => new Intl.NumberFormat(state.language === 'ar' ? 'ar-IQ' : 'en-US').format(Number(value || 0));
export const money = (amount, currency = 'USD') => `${new Intl.NumberFormat(state.language === 'ar' ? 'ar-IQ' : 'en-US', { maximumFractionDigits: 2 }).format(Number(amount || 0))} ${currency}`;
export const iqdReference = amount => `${new Intl.NumberFormat(state.language === 'ar' ? 'ar-IQ' : 'en-US', { maximumFractionDigits: 0 }).format(iqdReferenceAmount(amount))} IQD`;
export function errorText(error) {
  if (error?.message === 'INTERNATIONAL_SHIPPING_UNAVAILABLE') return text('تعذّر حساب الشحن الدولي لهذه القطعة. تواصلي مع المتجر.', 'International delivery is not available for this piece yet. Contact the store.');
  if (error?.message === 'CHECKOUT_TOTAL_CHANGED') return t('changeTotal');
  if (error?.message === 'STORAGE_UNAVAILABLE') return t('storage');
  if (error?.message === 'NETWORK_UNAVAILABLE') return t('network');
  return error?.message || t('network');
}
