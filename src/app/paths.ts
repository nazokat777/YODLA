/**
 * Ilova marshrutlari (yo'llari) bir joyda.
 * Komponentlarda satrlarni qo'lda yozmang — shu konstantalardan foydalaning.
 */
export const PATHS = {
  onboarding: '/onboarding',
  home: '/',
  lesson: '/lesson',
  /** Aniq darsga o'tish: lessonPath('food-a1') → "/lesson/food-a1" */
  lessonById: (lessonId: string) => `/lesson/${lessonId}`,
  review: '/review',
  /**
   * Faqat QIYIN so'zlar seansi.
   *
   * Alohida yo'l (`/review` ga parametr emas): bu boshqa maqsadli
   * mashq — muddati yetganini emas, eng ko'p unutilganini beradi.
   */
  weakReview: '/review/weak',
  /** Faol eslash: o'zbekchasidan chet tilidagisini chiqarish, gap tuzish */
  activeReview: '/review/active',
  stats: '/stats',
  profile: '/profile',
  /** Foydalanuvchi yozgan mnemonik assotsiatsiyalar */
  mnemonics: '/mnemonics',
  /** Noto'g'ri fe'llar — oilalar yo'li */
  verbs: '/verbs',
  /** Oila darsi (`/verbs/ought`) yoki takror (`/verbs/review`) */
  verbLesson: (familyId: string) => `/verbs/${familyId}`,
  /** Mnemonika xaritasi: kitoblar va o'quv rejasi */
  books: '/books',
  /** Yig'ma imtihon: bo'lim tugagach, shu bo'limgacha bo'lgan hammasi */
  exam: '/exam',
  examById: (unitId: string) => `/exam/${unitId}`,
  league: '/league',
  /** O'yinlar sahifasi — bosh ekrandagi kartadan ochiladi */
  games: '/games',
  speedGame: '/games/speed',
  memoryGame: '/games/memory',
  trueFalseGame: '/games/truefalse',
} as const
