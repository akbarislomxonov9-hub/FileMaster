import type { Language } from '../types';

export interface Part2Strings {
  converter: {
    title: string;
    subtitle: string;
    dropTitle: string;
    dropHint: string;
    browseFiles: string;
    maxSize: string;
    supportedFormatsBtn: string;
    historyBtn: string;
    convertAll: string;
    converting: string;
    createZip: string;
    clearAll: string;
    convertOne: string;
    download: string;
    openViewer: string;
    remove: string;
    outputFormat: string;
    multiOutputHint: string;
    quality: string;
    low: string;
    medium: string;
    high: string;
    custom: string;
    keepDimensions: string;
    width: string;
    height: string;
    backgroundColor: string;
    bgColorHint: string;
    gifWarning: string;
    sheetLabel: string;
    delimiterLabel: string;
    encodingLabel: string;
    previewTable: string;
    bitrate: string;
    sampleRate: string;
    resolution: string;
    frameRate: string;
    includeAudio: string;
    originalLabel: string;
    beforeLabel: string;
    afterLabel: string;
    smallerBy: string;
    largerBy: string;
    sameSize: string;
    noTargetSupport: string;
    statusReady: string;
    statusUploading: string;
    statusProcessing: string;
    statusCompleted: string;
    statusFailed: string;
    engineBrowser: string;
    engineServer: string;
    serverReady: string;
    serverOffline: string;
    historyTitle: string;
    historyEmpty: string;
    clearHistory: string;
    privacyNote: string;
    tooLarge: string;
    zipSuccess: string;
  };
  viewer: {
    title: string;
    subtitle: string;
    dropTitle: string;
    browseFile: string;
    recentFiles: string;
    fileInfo: string;
    hideInfo: string;
    showInfo: string;
    download: string;
    openInConverter: string;
    removeFile: string;
    confirmDeleteTitle: string;
    confirmDeleteBody: string;
    zoomIn: string;
    zoomOut: string;
    fitScreen: string;
    originalSize: string;
    rotate: string;
    fullscreen: string;
    prevPage: string;
    nextPage: string;
    pageOf: string;
    searchPdf: string;
    matchesFound: string;
    noMatches: string;
    fitWidth: string;
    fitPage: string;
    sheetLabel: string;
    searchCells: string;
    selectedCell: string;
    slideLabel: string;
    prevSlide: string;
    nextSlide: string;
    pptNote: string;
    docNote: string;
    codecError: string;
    archiveContents: string;
    archiveEntries: string;
    archiveTruncated: string;
    archiveUnsafeWarning: string;
    extractItem: string;
    folder: string;
    infoName: string;
    infoExt: string;
    infoMime: string;
    infoSignature: string;
    infoSize: string;
    infoModified: string;
    infoDimensions: string;
    infoDuration: string;
    infoPages: string;
    infoSheets: string;
    infoSlides: string;
    unsupportedTitle: string;
    unsupportedBody: string;
    encoding: string;
  };
}

const UZ: Part2Strings = {
  converter: {
    title: 'Universal fayl konvertori',
    subtitle: 'Haqiqiy brauzer va server (FFmpeg) dvigatellari yordamida fayllarni mos formatlarga aylantiring.',
    dropTitle: 'Fayllarni bu yerga sudrab tashlang',
    dropHint: 'Bir nechta faylni yuklash va ommaviy (batch) konvertatsiya qo‘llab-quvvatlanadi.',
    browseFiles: 'Fayllarni tanlash',
    maxSize: 'Maksimal hajm: 100 MB / fayl',
    supportedFormatsBtn: 'Formatlar',
    historyBtn: 'Tarix',
    convertAll: 'Barchasini konvertatsiya qilish',
    converting: 'Konvertatsiya qilinmoqda...',
    createZip: 'ZIP arxiv yaratish',
    clearAll: 'Ro‘yxatni tozalash',
    convertOne: 'Aylantirish',
    download: 'Yuklab olish',
    openViewer: 'Ko‘rish',
    remove: 'O‘chirish',
    outputFormat: 'Chiqish formati',
    multiOutputHint: 'Bir nechta chiqish formatini tanlash mumkin',
    quality: 'Sifat',
    low: 'Past',
    medium: 'O‘rtacha',
    high: 'Yuqori',
    custom: 'Maxsus',
    keepDimensions: 'Asl o‘lchamni saqlash',
    width: 'Kenglik (px)',
    height: 'Balandlik (px)',
    backgroundColor: 'Fon rangi (shaffoflik uchun)',
    bgColorHint: 'JPG va BMP formatlarda shaffoflik saqlanmaydi.',
    gifWarning: 'GIF animatsiyasining faqat birinchi kadri eksport qilinadi.',
    sheetLabel: 'Varaq (Sheet)',
    delimiterLabel: 'Ajratgich',
    encodingLabel: 'Kodlash',
    previewTable: 'Jadvalni ko‘rish',
    bitrate: 'Bitreyt',
    sampleRate: 'Diskretizatsiya',
    resolution: 'Ruxsat (Resolution)',
    frameRate: 'Kadr tezligi (FPS)',
    includeAudio: 'Audioni saqlash',
    originalLabel: 'Asl',
    beforeLabel: 'Oldin',
    afterLabel: 'Keyin',
    smallerBy: 'kichikroq',
    largerBy: 'kattaroq',
    sameSize: 'Hajm o‘zgarmadi',
    noTargetSupport: 'Ushbu format uchun hozircha mos chiqish dvigateli ulanmagan.',
    statusReady: 'Tayyor',
    statusUploading: 'Yuklanmoqda',
    statusProcessing: 'Qayta ishlanmoqda',
    statusCompleted: 'Yakunlandi',
    statusFailed: 'Xatolik',
    engineBrowser: 'Brauzer dvigateli',
    engineServer: 'Server FFmpeg',
    serverReady: 'Media server faol (FFmpeg)',
    serverOffline: 'Media server ulanmagan',
    historyTitle: 'Konvertatsiya tarixi',
    historyEmpty: 'Hali birorta haqiqiy konvertatsiya bajarilmagan.',
    clearHistory: 'Tarixni tozalash',
    privacyNote: 'Rasm, hujjat, jadval va ZIP fayllar brauzerning o‘zida qayta ishlanadi. Media fayllar vaqtinchalik server katalogiga yuklanib, 15 daqiqada avtomatik o‘chiriladi.',
    tooLarge: 'Fayl 100 MB chegarasidan oshib ketdi.',
    zipSuccess: 'ZIP arxiv tayyorlandi va yuklab olishga berildi.',
  },
  viewer: {
    title: 'Universal fayl ko‘ruvchi',
    subtitle: 'Rasm, PDF, hujjat, jadval, taqdimot, audio, video va arxivlarni xavfsiz ko‘rib chiqing.',
    dropTitle: 'Ko‘rish uchun faylni tashlang yoki tanlang',
    browseFile: 'Fayl ochish',
    recentFiles: 'Yaqinda ochilgan',
    fileInfo: 'Fayl ma’lumotlari',
    hideInfo: 'Panelni yashirish',
    showInfo: 'Ma’lumotlar',
    download: 'Yuklab olish',
    openInConverter: 'Konvertorda ochish',
    removeFile: 'O‘chirish',
    confirmDeleteTitle: 'Faylni ko‘ruvchidan o‘chirish',
    confirmDeleteBody: 'Ushbu fayl joriy ko‘rish oynasidan olib tashlanadi. Qurilmangizdagi asl nusxa saqlanib qoladi.',
    zoomIn: 'Kattalashtirish',
    zoomOut: 'Kichiklashtirish',
    fitScreen: 'Ekranga moslash',
    originalSize: 'Asl o‘lcham',
    rotate: 'Aylantirish',
    fullscreen: 'To‘liq ekran',
    prevPage: 'Oldingi',
    nextPage: 'Keyingi',
    pageOf: 'Sahifa',
    searchPdf: 'PDF matnida qidirish...',
    matchesFound: 'natija topildi',
    noMatches: 'Topilmadi',
    fitWidth: 'Eniga mos',
    fitPage: 'Sahifaga mos',
    sheetLabel: 'Varaq',
    searchCells: 'Jadval ichida qidirish...',
    selectedCell: 'Tanlangan katak',
    slideLabel: 'Slayd',
    prevSlide: 'Oldingi',
    nextSlide: 'Keyingi',
    pptNote: 'Brauzerda slayd matni va tuzilmasi ko‘rsatilmoqda. To‘liq vizual maket uchun LibreOffice backend kerak.',
    docNote: 'Murakkab font va jadval maketlari brauzer ko‘ruvchisida soddalashtirilishi mumkin.',
    codecError: 'Brauzer ushbu video kodekni ijro eta olmaydi. Faylni Konvertor orqali MP4 formatiga o‘tkazing.',
    archiveContents: 'Arxiv tarkibi',
    archiveEntries: 'element',
    archiveTruncated: 'Xavfsizlik chegarasi sababli dastlabki 250 ta element ko‘rsatilmoqda.',
    archiveUnsafeWarning: 'Ba’zi xavfli yo‘llar (path traversal) bloklandi.',
    extractItem: 'Saqlash',
    folder: 'Papka',
    infoName: 'Fayl nomi',
    infoExt: 'Kengaytma',
    infoMime: 'MIME turi',
    infoSignature: 'Aniqlangan imzo',
    infoSize: 'Hajm',
    infoModified: 'O‘zgartirilgan sana',
    infoDimensions: 'O‘lchamlar',
    infoDuration: 'Davomiylik',
    infoPages: 'Sahifalar soni',
    infoSheets: 'Varaqlar soni',
    infoSlides: 'Slaydlar soni',
    unsupportedTitle: 'To‘g‘ridan-to‘g‘ri ko‘rish qo‘llab-quvvatlanmaydi',
    unsupportedBody: 'Bu fayl turi uchun brauzerda ko‘ruvchi mavjud emas. Uni yuklab olishingiz yoki ma’lumotlarini tekshirishingiz mumkin.',
    encoding: 'Kodlash',
  },
};

const RU: Part2Strings = {
  converter: {
    title: 'Универсальный конвертер файлов',
    subtitle: 'Преобразуйте файлы с помощью реальных браузерных и серверных (FFmpeg) движков.',
    dropTitle: 'Перетащите файлы сюда',
    dropHint: 'Поддерживается загрузка нескольких файлов и пакетная конвертация.',
    browseFiles: 'Выбрать файлы',
    maxSize: 'Макс. размер: 100 МБ / файл',
    supportedFormatsBtn: 'Форматы',
    historyBtn: 'История',
    convertAll: 'Конвертировать все',
    converting: 'Конвертация...',
    createZip: 'Создать ZIP архив',
    clearAll: 'Очистить список',
    convertOne: 'Конвертировать',
    download: 'Скачать',
    openViewer: 'Открыть',
    remove: 'Удалить',
    outputFormat: 'Выходной формат',
    multiOutputHint: 'Можно выбрать сразу несколько форматов вывода',
    quality: 'Качество',
    low: 'Низкое',
    medium: 'Среднее',
    high: 'Высокое',
    custom: 'Своё',
    keepDimensions: 'Сохранить исходный размер',
    width: 'Ширина (px)',
    height: 'Высота (px)',
    backgroundColor: 'Цвет фона (для прозрачности)',
    bgColorHint: 'JPG и BMP не поддерживают прозрачность.',
    gifWarning: 'Экспортируется только первый кадр GIF — анимация не сохраняется.',
    sheetLabel: 'Лист (Sheet)',
    delimiterLabel: 'Разделитель',
    encodingLabel: 'Кодировка',
    previewTable: 'Предпросмотр',
    bitrate: 'Битрейт',
    sampleRate: 'Частота',
    resolution: 'Разрешение',
    frameRate: 'Кадры (FPS)',
    includeAudio: 'Сохранить аудио',
    originalLabel: 'Исходный',
    beforeLabel: 'До',
    afterLabel: 'После',
    smallerBy: 'меньше',
    largerBy: 'больше',
    sameSize: 'Без изменений',
    noTargetSupport: 'Для этого формата пока не подключён движок преобразования.',
    statusReady: 'Готово',
    statusUploading: 'Загрузка',
    statusProcessing: 'Обработка',
    statusCompleted: 'Завершено',
    statusFailed: 'Ошибка',
    engineBrowser: 'Движок браузера',
    engineServer: 'Сервер FFmpeg',
    serverReady: 'Медиа-сервер активен (FFmpeg)',
    serverOffline: 'Медиа-сервер недоступен',
    historyTitle: 'История конвертаций',
    historyEmpty: 'Вы ещё не выполняли реальных конвертаций.',
    clearHistory: 'Очистить историю',
    privacyNote: 'Изображения, документы, таблицы и ZIP обрабатываются прямо в браузере. Медиафайлы удаляются с временного сервера через 15 минут.',
    tooLarge: 'Размер файла превышает лимит 100 МБ.',
    zipSuccess: 'ZIP архив создан и готов к скачиванию.',
  },
  viewer: {
    title: 'Универсальный просмотрщик файлов',
    subtitle: 'Безопасно открывайте изображения, PDF, документы, таблицы, презентации, аудио, видео и архивы.',
    dropTitle: 'Перетащите файл для просмотра или выберите с устройства',
    browseFile: 'Открыть файл',
    recentFiles: 'Недавние',
    fileInfo: 'Информация о файле',
    hideInfo: 'Скрыть панель',
    showInfo: 'Информация',
    download: 'Скачать',
    openInConverter: 'Конвертировать',
    removeFile: 'Удалить',
    confirmDeleteTitle: 'Убрать файл из просмотрщика',
    confirmDeleteBody: 'Файл будет закрыт в текущем окне. Оригинал на устройстве останется нетронутым.',
    zoomIn: 'Увеличить',
    zoomOut: 'Уменьшить',
    fitScreen: 'По экрану',
    originalSize: 'Исходный размер',
    rotate: 'Повернуть',
    fullscreen: 'На весь экран',
    prevPage: 'Назад',
    nextPage: 'Далее',
    pageOf: 'Страница',
    searchPdf: 'Поиск текста в PDF...',
    matchesFound: 'совпадений',
    noMatches: 'Не найдено',
    fitWidth: 'По ширине',
    fitPage: 'Вся страница',
    sheetLabel: 'Лист',
    searchCells: 'Поиск по ячейкам...',
    selectedCell: 'Выбранная ячейка',
    slideLabel: 'Слайд',
    prevSlide: 'Назад',
    nextSlide: 'Далее',
    pptNote: 'Показана текстовая структура слайдов. Для точного визуального рендера нужен LibreOffice backend.',
    docNote: 'Сложные шрифты и таблицы могут быть упрощены в браузерном предпросмотре.',
    codecError: 'Браузер не поддерживает этот видеокодек. Конвертируйте файл в MP4.',
    archiveContents: 'Содержимое архива',
    archiveEntries: 'объектов',
    archiveTruncated: 'В целях безопасности показаны первые 250 записей.',
    archiveUnsafeWarning: 'Обнаружены и заблокированы небезопасные пути (path traversal).',
    extractItem: 'Скачать',
    folder: 'Папка',
    infoName: 'Имя файла',
    infoExt: 'Расширение',
    infoMime: 'MIME-тип',
    infoSignature: 'Сигнатура',
    infoSize: 'Размер',
    infoModified: 'Изменён',
    infoDimensions: 'Разрешение',
    infoDuration: 'Длительность',
    infoPages: 'Страниц',
    infoSheets: 'Листов',
    infoSlides: 'Слайдов',
    unsupportedTitle: 'Прямой просмотр не поддерживается',
    unsupportedBody: 'Для этого формата нет встроенного рендера в браузере. Можно скачать файл или проверить его метаданные.',
    encoding: 'Кодировка',
  },
};

const EN: Part2Strings = {
  converter: {
    title: 'Universal File Converter',
    subtitle: 'Convert real files using in-browser engines and our live FFmpeg media server.',
    dropTitle: 'Drop your files here',
    dropHint: 'Supports multi-file uploads, multiple output formats, and batch conversion.',
    browseFiles: 'Browse Files',
    maxSize: 'Max size: 100 MB / file',
    supportedFormatsBtn: 'Formats',
    historyBtn: 'History',
    convertAll: 'Convert All',
    converting: 'Converting...',
    createZip: 'Create ZIP Archive',
    clearAll: 'Clear Queue',
    convertOne: 'Convert',
    download: 'Download',
    openViewer: 'Preview',
    remove: 'Remove',
    outputFormat: 'Output Format',
    multiOutputHint: 'Select one or more output formats',
    quality: 'Quality',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    custom: 'Custom',
    keepDimensions: 'Keep original dimensions',
    width: 'Width (px)',
    height: 'Height (px)',
    backgroundColor: 'Background color (transparency)',
    bgColorHint: 'JPG and BMP do not preserve alpha transparency.',
    gifWarning: 'Only the first frame of GIF is exported; animation is not preserved.',
    sheetLabel: 'Sheet',
    delimiterLabel: 'Delimiter',
    encodingLabel: 'Encoding',
    previewTable: 'Preview Table',
    bitrate: 'Bitrate',
    sampleRate: 'Sample Rate',
    resolution: 'Resolution',
    frameRate: 'Frame Rate (FPS)',
    includeAudio: 'Include Audio',
    originalLabel: 'Original',
    beforeLabel: 'Before',
    afterLabel: 'After',
    smallerBy: 'smaller',
    largerBy: 'larger',
    sameSize: 'Unchanged',
    noTargetSupport: 'No conversion engine is currently enabled for this source format.',
    statusReady: 'Ready',
    statusUploading: 'Uploading',
    statusProcessing: 'Processing',
    statusCompleted: 'Completed',
    statusFailed: 'Failed',
    engineBrowser: 'Browser Engine',
    engineServer: 'Server FFmpeg',
    serverReady: 'Media server ready (FFmpeg)',
    serverOffline: 'Media server offline',
    historyTitle: 'Conversion History',
    historyEmpty: 'No real conversions completed yet.',
    clearHistory: 'Clear History',
    privacyNote: 'Images, documents, spreadsheets, and ZIP files process directly in your browser. Media files uploaded to the server are auto-deleted after 15 minutes.',
    tooLarge: 'File exceeds the 100 MB limit.',
    zipSuccess: 'ZIP archive created and ready to download.',
  },
  viewer: {
    title: 'Universal File Viewer',
    subtitle: 'Safely preview images, PDFs, documents, spreadsheets, presentations, audio, video, and archives.',
    dropTitle: 'Drop a file here to inspect or browse from device',
    browseFile: 'Open File',
    recentFiles: 'Recent',
    fileInfo: 'File Information',
    hideInfo: 'Hide Info',
    showInfo: 'File Info',
    download: 'Download',
    openInConverter: 'Convert',
    removeFile: 'Remove',
    confirmDeleteTitle: 'Remove file from viewer',
    confirmDeleteBody: 'This closes the file inside the viewer. Your original file on disk is untouched.',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    fitScreen: 'Fit Screen',
    originalSize: 'Original Size',
    rotate: 'Rotate',
    fullscreen: 'Fullscreen',
    prevPage: 'Prev',
    nextPage: 'Next',
    pageOf: 'Page',
    searchPdf: 'Search text in PDF...',
    matchesFound: 'matches found',
    noMatches: 'No matches',
    fitWidth: 'Fit Width',
    fitPage: 'Fit Page',
    sheetLabel: 'Sheet',
    searchCells: 'Search cells...',
    selectedCell: 'Selected Cell',
    slideLabel: 'Slide',
    prevSlide: 'Prev',
    nextSlide: 'Next',
    pptNote: 'Showing extracted slide text structure. Exact visual slide layout requires a LibreOffice backend.',
    docNote: 'Complex fonts, tables, and page positioning may simplify in browser preview.',
    codecError: 'Your browser cannot play this video codec. Use the Converter to transcode it to MP4.',
    archiveContents: 'Archive Contents',
    archiveEntries: 'entries',
    archiveTruncated: 'Showing the first 250 entries for safety.',
    archiveUnsafeWarning: 'Unsafe entry paths (path traversal) were blocked.',
    extractItem: 'Extract',
    folder: 'Folder',
    infoName: 'File Name',
    infoExt: 'Extension',
    infoMime: 'MIME Type',
    infoSignature: 'Detected Signature',
    infoSize: 'Size',
    infoModified: 'Modified',
    infoDimensions: 'Dimensions',
    infoDuration: 'Duration',
    infoPages: 'Pages',
    infoSheets: 'Sheets',
    infoSlides: 'Slides',
    unsupportedTitle: 'Direct preview unavailable',
    unsupportedBody: 'No browser renderer is available for this format. You can still inspect its signature or download it.',
    encoding: 'Encoding',
  },
};

export const PART2_I18N: Record<Language, Part2Strings> = {
  uz: UZ,
  ru: RU,
  en: EN,
};
