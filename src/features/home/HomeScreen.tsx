import { useEffect, useMemo, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ALL_IRREGULAR_VERBS } from '@/content/irregularVerbs'
import { dueVerbs } from '@/core/verbs'
import { Link } from 'react-router-dom'
import { PATHS } from '@/app/paths'
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher'
import { Panel } from '@/components/ui/Panel'
import { LANGUAGES } from '@/core/config/languages'
import { computeLanguageStats, db, planKey, type ExamResult, getAllCards, getGlobalCardStats, getNextDueDate } from '@/core/db'
import { formatTimeUntil } from '@/lib/format'
import { addDays, startOfDay } from '@/lib/date'
import { useNowTick } from '@/hooks/useNowTick'
import { useProgress } from '@/hooks/useProgress'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { countUp, enterStagger, withMotion } from '@/lib/motion'
import { HomeHero } from './HomeHero'
import { isStillStruggling } from '@/core/mastery'

/** O'yinlar ochilishi uchun kerakli ko'rilgan so'zlar (tezlik o'yini chegarasi) */
const GAMES_MIN_WORDS = 4
/** Qiyin so'z hisoblanish uchun eng kam unutishlar (profil bilan bir xil) */
const WEAK_MIN_LAPSES = 2
/** Bosh ekranda taklif chiqishi uchun eng kam qiyin so'zlar */
const WEAK_CARD_MIN = 2
/** Barqaror bo'sh obyekt — har renderda yangi `{}` yo'lni qayta hisoblatmasin */
const EMPTY_EXAMS: Record<string, ExamResult> = {}
import { LearningPath } from './LearningPath'
import { useTopicOrder } from './useTopicOrder'
import { buildUnits } from '@/core/path'
import { examResultsFor, pendingExam } from '@/core/exam'
import { buildBooks, nextUnitOfBook } from '@/core/books'
import { WordSky } from './WordSky'
import { WeeklyQuest } from './WeeklyQuest'
import { StreakTierToast } from './StreakTierToast'
import { Companion } from './Companion'
import { WordOfDay } from './WordOfDay'
import { PlanCard } from './PlanCard'
import { AdaptiveNotice } from './AdaptiveNotice'
import { InstallCard } from '@/components/ui/InstallCard'
import { currentUnitId } from '@/features/lesson/currentUnit'

/**
 * Bosh ekran (TZ 6.2): streak, kunlik maqsad progressi,
 * "Bugun takrorlash" tugmasi va lug'at holati.
 *
 * Barcha ko'rsatkichlar jonli: takrorlash ekranida javob berilsa,
 * bu yerdagi raqamlar o'zi yangilanadi.
 */
export function HomeScreen() {
  const learningLanguage = useSettingsStore((s) => s.learningLanguage)
  const startingLevel = useSettingsStore((s) => s.startingLevel)
  const dailyGoalWords = useSettingsStore((s) => s.dailyGoalWords)
  const language = learningLanguage ? LANGUAGES[learningLanguage] : null

  // `useLiveQuery` faqat bazaga yozuv bo'lganda qayta hisoblaydi. "Muddati
  // yetgan" va "bugungi kun" tushunchalari esa vaqtga bog'liq — shuning
  // uchun soat ham bog'liqlik sifatida qo'shiladi.
  const now = useNowTick()
  const progress = useProgress()

  /*
   * Kartalar BIR MARTA o'qiladi va ikki joyda ishlatiladi: statistika
   * uchun ham, o'quv yo'li uchun ham. Ilgari ularni ikkala qism alohida
   * o'qirdi — bitta ekran uchun butun jadval (4000+ yozuv) ikki marta
   * skanerlanardi.
   */
  /*
   * Natija TIL BILAN BIRGA qaytadi. `useLiveQuery` bog'liqlik o'zgarganda
   * yangi so'rov tugaguncha ESKI natijani ushlab turadi — til
   * almashtirilganda bir lahza "Arab tili" sarlavhasi ostida inglizcha
   * so'zlar soni ko'rinardi (auditda qayd etilgan). Til mos kelmasa
   * natija "yuklanmoqda" deb hisoblanadi.
   */
  const cardsResult = useLiveQuery(
    async () =>
      learningLanguage
        ? { language: learningLanguage, cards: await getAllCards(learningLanguage) }
        : undefined,
    [learningLanguage],
  )
  const cards = cardsResult?.language === learningLanguage ? cardsResult.cards : undefined

  const stats = useMemo(
    () => (cards ? computeLanguageStats(cards, now) : undefined),
    [cards, now],
  )

  /* Yo'ldosh BARCHA tillardagi ko'rilgan so'zlardan oziqlanadi — u bitta */
  const globalStats = useLiveQuery(() => getGlobalCardStats(), [])
  /** Fe'llar kartasi: takror kelgan bo'lsa — shu, aks holda progress */
  const verbProgress = useLiveQuery(async () => (await db.profile.get('me'))?.irregularVerbs ?? {}, [])
  const verbsDue = verbProgress ? dueVerbs(verbProgress, Date.now()).length : 0
  const verbsLearned = verbProgress ? Object.values(verbProgress).filter((v) => v.box >= 1).length : 0
  const verbStatus =
    verbsDue > 0
      ? `🔁 ${verbsDue} ta fe‘lni takrorlash vaqti keldi`
      : verbsLearned > 0
        ? `${verbsLearned}/${ALL_IRREGULAR_VERBS.length} o‘rganildi${verbsLearned >= ALL_IRREGULAR_VERBS.length ? ' · hammasi! 🎉' : ' · keyingi oilaga o‘ting'}`
        : 'go → went → gone · 76 fe‘l, 12 ta oila — naqsh bilan oson'

  const nextDueAt = useLiveQuery(
    () => (learningLanguage ? getNextDueDate(learningLanguage, now) : undefined),
    [learningLanguage, now],
  )

  // `undefined` — hali yuklanmoqda; uni "0 ta karta" deb ko'rsatish noto'g'ri
  const isLoading = stats === undefined
  const dueCount = stats?.due ?? 0

  const streak = progress?.streak.current ?? 0
  /** Ko'rilgan so'zlar — o'yinlar shundan ochiladi */
  const seenCount = cards ? cards.filter((card) => card.totalReviews > 0).length : null
  /** Hozir ham qiyin so'zlar — kamida 2 marta unutilgan va hali mustahkam emas */
  const strugglingCount = cards
    ? cards.filter((card) => isStillStruggling(card, WEAK_MIN_LAPSES)).length
    : 0
  const wordsToday = progress?.daily.cardIds.length ?? 0
  const level = progress?.level

  const rootRef = useRef<HTMLDivElement>(null)
  const totalXp = progress?.profile.totalXp ?? 0

  /*
   * Kutilayotgan YIG'MA IMTIHON: oxirgi tugallangan bo'lim uchun
   * imtihon topshirilmagan bo'lsa. Yo'l bilan bir xil bo'limlar —
   * ikkalasi bir manbadan (`buildUnits`) hisoblanadi.
   */
  const topicOrder = useTopicOrder(learningLanguage)
  const allExamResults = progress?.profile.examResults
  // Faqat SHU TIL natijalari — bo'lim id si tilsiz, kalit tilli
  const examResults = useMemo(
    () => (learningLanguage ? examResultsFor(allExamResults, learningLanguage) : EMPTY_EXAMS),
    [allExamResults, learningLanguage],
  )
  const exam = useMemo(() => {
    if (!cards || topicOrder === null) return null
    const units = buildUnits(cards, { minLevel: startingLevel, topicOrder })
    const pending = pendingExam(units, examResults)
    return pending ? { unitId: pending.unitId, count: pending.covered.length } : null
  }, [cards, topicOrder, startingLevel, examResults])

  /*
   * Asosiy tugma qaysi darsni ochadi. O'quv REJASI bo'lsa — rejadagi
   * kitobning keyingi darsi: aks holda qahramon tugmasi bir kitobga,
   * reja kartasi boshqasiga olib borardi (bitta ekranda ikki gap).
   */
  const studyPlans = progress?.profile.studyPlans
  const heroLessonTo = useMemo(() => {
    if (!cards || !learningLanguage || topicOrder === null || !studyPlans) return PATHS.lesson
    const planned = buildBooks(cards).find(
      (book) => studyPlans[planKey(learningLanguage, book.id)] !== undefined,
    )
    if (!planned) return PATHS.lesson
    const units = buildUnits(cards, { minLevel: startingLevel, topicOrder })
    const unitId = nextUnitOfBook(units, planned.id)
    return unitId ? PATHS.lessonById(unitId) : PATHS.lesson
  }, [cards, learningLanguage, topicOrder, studyPlans, startingLevel])

  /*
   * Kirish animatsiyasi: kartalar ketma-ket chiqadi, XP sanaladi.
   *
   * XP JSXda YAKUNIY qiymati bilan chiziladi — animatsiya bo'lmasa
   * foydalanuvchi to'g'ri sonni ko'radi, nolni emas.
   *
   * Bog'liqlik `totalXp`: son o'zgarganda (dars tugagach) hisob
   * qaytadan yuguradi va o'sish SEZILADI.
   */
  useEffect(() => {
    let cancelled = false
    let revert = () => {}

    void withMotion(rootRef.current, (gsap) => {
      enterStagger(gsap, '[data-home-card]', { stagger: 0.07, duration: 0.4, y: 18 })

      const xpNode = rootRef.current?.querySelector('[data-testid="total-xp"] [data-xp-value]')
      if (xpNode && totalXp > 0) countUp(gsap, xpNode, totalXp, 0.9)
    }).then((fn) => {
      if (cancelled) fn()
      else revert = fn
    })

    return () => {
      cancelled = true
      revert()
    }
  }, [totalXp])

  return (
    <div ref={rootRef} className="flex flex-col gap-4">
      {/* Yangi olov darajasi — bir marta, bosh ekranga kirganda */}
      {progress && <StreakTierToast streak={streak} />}

      {/* Qahramon: salom, streak, kunlik halqa, daraja, bitta katta tugma */}
      <HomeHero
        language={language}
        streak={streak}
        streakAtRisk={progress?.streak.atRisk ?? false}
        level={level ?? null}
        totalXp={totalXp}
        wordsToday={wordsToday}
        dailyGoalWords={dailyGoalWords}
        dueCount={dueCount}
        isLoading={isLoading}
        frozenYesterday={progress?.profile.frozenDays.includes(addDays(startOfDay(now), -1)) ?? false}
        freezesLeft={progress?.profile.freezesAvailable ?? 0}
        exam={exam}
        lessonTo={heroLessonTo}
      />

      {/* Yo'ldosh — so'zlar bilan o'sadigan jonzot (g'amxo'rlik effekti) */}
      {globalStats && (
        <Companion
          seenWords={globalStats.learned}
          longestStreak={progress?.longestStreak ?? 0}
          context={{
            streakAtRisk: progress?.streak.atRisk ?? false,
            goalDone: wordsToday >= dailyGoalWords,
            dueCount,
          }}
        />
      )}

      {/* Til almashtirgich: har til alohida progress bilan — istalgan payt
          o'tish mumkin, so'zlar yo'qolmaydi */}
      <LanguageSwitcher />

      {/* O'rnatish — faqat brauzer taklif qilsa; bosh ekran ikonkasi = kunlik signal */}
      <InstallCard />

      {/* Ilova o'zini sozlagan bo'lsa — bir marta aytiladi */}
      <AdaptiveNotice />

      {/* Bugungi reja — "nima qilishim kerak" savoliga bir qarashda javob */}
      <PlanCard cards={cards} />

      {/* Kunning so'zi — qiziquvchanlik bo'shlig'i, har kuni yangi sir */}
      {cards && learningLanguage && (
        <WordOfDay cards={cards} unitId={currentUnitId(cards, learningLanguage, startingLevel)} />
      )}

      {/*
        Takrorlash kartasi FAQAT ko'rilgan so'z bo'lsa: birinchi darsdan
        oldin "takrorlanadigan so'z yo'q" bo'sh xabar va bo'sh ekranga
        olib boruvchi tugma edi (audit #2, №1 — o'lik yo'l).
      */}
      {(seenCount ?? 0) > 0 && (
      <Panel interactive>
        <div className="mb-1 flex items-baseline justify-between">
          <h2 className="font-bold">Bugun takrorlash</h2>
          {dueCount > 0 && (
            <span className="rounded-full bg-brand-700 px-2.5 py-0.5 text-sm font-bold text-white">
              {dueCount}
            </span>
          )}
        </div>
        <p className="mb-3 text-sm text-ink-600">
          {isLoading
            ? 'Yuklanmoqda…'
            : dueCount > 0
              ? `${dueCount} ta so'z unutish arafasida.`
              : nextDueAt != null
                ? `Hammasi bajarildi. Keyingi takrorlash — ${formatTimeUntil(nextDueAt, now)}.`
                : 'Hozircha takrorlanadigan so‘z yo‘q.'}
        </p>
        {/*
          Takrorlash BOR bo'lsa asosiy tugma qahramon kartada — bu yerda
          ikkinchi marta takrorlanmaydi (NN/g #8). Yo'q bo'lsa — ochish
          havolasi shu yerda qoladi (qahramon tugmasi darsga olib boradi).
        */}
        {/*
          Takror 0 bo'lsa tugma YO'Q: u bo'sh ekranga olib borardi.
          Keyingi takror vaqti matnda — bola qachon qaytishni biladi.
        */}
      </Panel>
      )}

      {/* Haftalik sayohat — 7 qadam, 3 sandiq: "yetib borish" motivi */}
      <WeeklyQuest />

      {/*
        Noto'g'ri fe'llar — ingliz tilining eng og'ir qismi, alohida
        bo'lim. Faqat inglizcha o'rganilganda bosh ekranda: boshqa tilda
        u chalg'itadi (sahifa baribir /verbs da ochiq).
      */}
      {learningLanguage === 'en' && (
        <Link to={PATHS.verbs} className="tap-highlight-none block" data-testid="verbs-card">
          <Panel data-home-card interactive className="flex items-center gap-3">
            <span aria-hidden="true" className="text-3xl">
              🔤
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Noto‘g‘ri fe‘llar</span>
              <span className="block text-sm text-ink-600">
                {verbStatus}
              </span>
            </span>
            <span aria-hidden="true" className="shrink-0 text-ink-600">
              ›
            </span>
          </Panel>
        </Link>
      )}

      {/*
        O'yinlar — mashqning boshqa formati. Bosh ekranda o'quv
        yo'lidan OLDIN turadi: bola kunlik darsni bajargach shu
        yerdan davom etishi mumkin.
      */}
      {/*
        NN/g #5: 4 ta so'z ko'rilmaguncha o'yinlar QULF — aks holda yangi
        foydalanuvchi ichkarida uch marta "bo'lmaydi" ko'rardi. Qulf
        holati ham ma'lumot beradi: nima qilish kerak va qancha qoldi.
      */}
      {seenCount === null ? null : seenCount < GAMES_MIN_WORDS ? (
        <Panel data-home-card data-testid="games-locked" className="flex items-center gap-3 opacity-90">
          <span aria-hidden="true" className="text-3xl grayscale">
            🎮
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">🔒 O‘yinlar</span>
            <span className="block text-sm text-ink-600">
              Birinchi darsdan keyin ochiladi · {seenCount}/{GAMES_MIN_WORDS} so‘z
            </span>
          </span>
        </Panel>
      ) : (
        <Link to={PATHS.games} className="tap-highlight-none block">
          <Panel data-home-card interactive className="flex items-center gap-3">
            <span aria-hidden="true" className="text-3xl">
              🎮
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">O‘yinlar</span>
              <span className="block text-sm text-ink-600">
                Bilganingizni tez va qiziqarli mustahkamlang
              </span>
            </span>
            <span aria-hidden="true" className="shrink-0 text-ink-600">
              ›
            </span>
          </Panel>
        </Link>
      )}

      {/*
        Qiyin so'zlar bo'lsa — bosh ekranda taklif. Profildagi "Ustida
        ishlash kerak" bo'limini hamma ham topmaydi; eng foydali mashq
        (aynan qoqilayotgan so'zlar) bir bosishda bo'lishi kerak.
      */}
      {strugglingCount >= WEAK_CARD_MIN && (
        <Link to={PATHS.weakReview} className="tap-highlight-none block">
          <Panel data-home-card data-testid="weak-card" tone="warning" interactive className="flex items-center gap-3">
            <span aria-hidden="true" className="text-3xl">
              🧠
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{strugglingCount} ta qiyin so‘z</span>
              <span className="block text-sm text-ink-600">
                Qoqilayotgan so‘zlaringizni alohida mashq qiling
              </span>
            </span>
            <span aria-hidden="true" className="shrink-0 text-ink-600">
              ›
            </span>
          </Panel>
        </Link>
      )}

      <LearningPath cards={cards} examResults={examResults} pendingExamId={exam?.unitId ?? null} />

      {/* O'rganilgan so'zlar — shaxsiy osmon: raqam emas, tasvir */}
      {cards && <WordSky cards={cards} />}

      <section>
        <h2 className="mb-2 font-bold">Lug'at holati</h2>
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Yangi" value={stats?.fresh} accent="text-ink-600" />
          <StatTile label="O'rganilmoqda" value={stats?.learning} accent="text-flame-700" />
          <StatTile label="Mustahkam" value={stats?.mature} accent="text-brand-600" />
        </div>
      </section>

    </div>
  )
}


/** Bitta statistika katakchasi */
function StatTile({
  label,
  value,
  accent,
}: {
  label: string
  value: number | undefined
  accent: string
}) {
  return (
    // Kichik bo'shliq: uch ustunli tarmoqda 375 px li ekranda
    // "O'rganilmoqda" yorlig'i 4 px ga sig'may, kesilib qolardi
    <Panel padding="sm" className="text-center">
      <p className={`text-2xl font-extrabold ${accent}`}>{value ?? '—'}</p>
      <p className="mt-0.5 text-xs text-ink-600">{label}</p>
    </Panel>
  )
}
