import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { PATHS } from '@/app/paths'
import { Button } from '@/components/ui/Button'
import { ConfirmSheet } from '@/components/ui/ConfirmSheet'
import { LinkButton } from '@/components/ui/LinkButton'
import { Panel } from '@/components/ui/Panel'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { SpeakButton } from '@/components/ui/SpeakButton'
import {
  ALL_IRREGULAR_VERBS,
  VERB_FAMILIES,
  type IrregularVerb,
  type VerbFamily,
} from '@/content/irregularVerbs'
import { db, recordAnswer, recordLessonCompleted, recordVerbAnswer, saveVerbResults } from '@/core/db'
import {
  buildVerbLesson,
  dueVerbs,
  troubleVerbs,
  exercisesFor,
  familyStars,
  isCorrectForm,
  adaptVerbLesson,
  diagnoseVerbError,
  dominantError,
  ERROR_ADVICE,
  VERB_KIND_NAMES,
  type VerbErrorType,
  type VerbExercise,
  type VerbLessonAdaptation,
} from '@/core/verbs'
import { haptic } from '@/lib/haptics'
import { playCorrectSound, playMasteredSound, playWrongSound } from '@/lib/sound'
import { cancelSpeech, speak } from '@/lib/speech'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { cn } from '@/lib/cn'
import { FormWord } from './FormWord'
import { VerbExerciseView } from './VerbExerciseView'

const LOCALE = 'en-US'

/** To'g'ri javobdan keyin keyingisiga o'zi o'tish (ms) */
const AUTO_ADVANCE_MS = 1100

/** Takror seansidagi eng ko'p fe'l */
const REVIEW_SIZE = 10

type Phase = 'intro' | 'practice' | 'done'

/** Javob to'g'rimi — mashq turiga qarab */
function checkAnswer(exercise: VerbExercise, answer: string): boolean {
  switch (exercise.kind) {
    case 'meaning':
    case 'form':
    case 'cloze':
      return answer === exercise.correct
    case 'triplet':
      return answer === exercise.answer.join(' ')
    case 'type':
      return isCorrectForm(exercise.correct, answer)
  }
}

/** "go → went → gone" */
const tripletText = (verb: IrregularVerb) => `${verb.base} → ${verb.past} → ${verb.participle}`

/**
 * NOTO'G'RI FE'LLAR DARSI — bitta oila yoki takror.
 *
 * Duolingo oqimi: avval TANISHUV (qoida, ritm, jadval — o'zgargan
 * harflar rangda), keyin mashqlar (xato fe'l navbat oxiriga qaytadi —
 * dars hammasi to'g'ri topilmaguncha tugamaydi), oxirida natija:
 * qaysi fe'l yaxshi, qaysi biri qiynadi.
 */
export function VerbLessonScreen() {
  const navigate = useNavigate()
  const { familyId } = useParams<{ familyId: string }>()
  const isMistakes = familyId === 'mistakes'
  /** Takror yoki xatolar ustida ishlash — tanishuvsiz, aralash fe'llar */
  const isReview = familyId === 'review' || isMistakes
  const family = VERB_FAMILIES.find((item) => item.id === familyId) ?? null
  const dailyGoalWords = useSettingsStore((s) => s.dailyGoalWords)
  const soundEnabled = useSettingsStore((s) => s.soundEnabled)

  const profileData = useLiveQuery(async () => {
    const profile = await db.profile.get('me')
    return { progress: profile?.irregularVerbs ?? {}, stats: profile?.verbStats }
  }, [])
  const progress = profileData?.progress

  const [phase, setPhase] = useState<Phase>(isReview ? 'practice' : 'intro')
  const [queue, setQueue] = useState<VerbExercise[] | null>(null)
  const [index, setIndex] = useState(0)
  const [verdict, setVerdict] = useState<'correct' | 'wrong' | null>(null)
  const [combo, setCombo] = useState(0)
  const [xp, setXp] = useState(0)
  const [exitAsked, setExitAsked] = useState(false)
  /** Darsda adashilgan fe'llar — natijada "qiynaldingiz" */
  const missedRef = useRef(new Set<string>())
  /** Birinchi urinishdagi javoblar — aniqlik foizi */
  const firstTryRef = useRef({ correct: 0, total: 0 })
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Xatodan keyin qayta qo'shilgan mashqlar — aniqlik faqat birinchi urinishni sanaydi */
  const retriesRef = useRef(new WeakSet<VerbExercise>())

  /** Darsdagi fe'llar — oila yoki muddati kelgan takrorlar */
  const verbs = useMemo<IrregularVerb[]>(() => {
    if (family) return family.verbs
    if (!isReview || !progress) return []
    const due = isMistakes
      ? troubleVerbs(progress, profileData?.stats)
      : dueVerbs(progress, Date.now()).slice(0, REVIEW_SIZE)
    return due
      .map((base) => ALL_IRREGULAR_VERBS.find((verb) => verb.base === base))
      .filter((verb): verb is IrregularVerb => verb !== undefined)
  }, [family, isReview, isMistakes, progress, profileData?.stats])

  /**
   * Dars fe'llari BOSHIDA muzlatiladi: takror rejimida `verbs` jonli
   * hisoblanadi va natija saqlangach (fe'llar endi "muddati kelmagan")
   * bo'shab qolardi — yakundagi yaxshi/qiyin ro'yxatlari ham bo'sh chiqardi.
   */
  const [lessonVerbs, setLessonVerbs] = useState<IrregularVerb[]>([])
  /** Boshlanishda takror vaqti kelgan fe'llar — haqiqiy xotira sinovi */
  const measuredRef = useRef(new Set<string>())
  /** Murabbiy darsni qanday moslashtirdi — bolaga aytiladi */
  const [adaptation, setAdaptation] = useState<VerbLessonAdaptation | null>(null)

  // Navbat BIR MARTA tuziladi — progress jonli o'zgarsa ham qayta aralashmasin
  useEffect(() => {
    if (queue !== null || !progress || !profileData || verbs.length === 0) return
    const now = Date.now()
    const boxOf = (base: string) => progress[base]?.box ?? 0
    const base = isReview
      ? buildVerbLesson(verbs, (verbBase) => Math.max(2, boxOf(verbBase)), ALL_IRREGULAR_VERBS, Math.random, 20)
      : buildVerbLesson(verbs, boxOf, ALL_IRREGULAR_VERBS)
    // MOSLASHUV: zaif mashq turiga qo'shimcha, adashtirilgan juftlarga kontrast
    const adapted = adaptVerbLesson(base, verbs, profileData.stats, ALL_IRREGULAR_VERBS)

    measuredRef.current = new Set(
      verbs
        .filter((verb) => (progress[verb.base]?.box ?? 0) >= 1 && (progress[verb.base]?.due ?? Infinity) <= now)
        .map((verb) => verb.base),
    )
    setLessonVerbs([...verbs])
    setAdaptation(adapted.adaptation)
    setQueue(adapted.exercises)
  }, [queue, progress, profileData, verbs, isReview])

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      cancelSpeech()
    },
    [],
  )

  const exercise = queue?.[index] ?? null

  const finish = useCallback(async () => {
    setPhase('done')
    const results = lessonVerbs
      .map((verb) => ({
        base: verb.base,
        correct: !missedRef.current.has(verb.base),
        measured: measuredRef.current.has(verb.base),
      }))
      // Xatolar mashqida muddati kelmagan fe'l to'g'ri topilsa — qutisi
      // sakramaydi (Leitner faqat o'z vaqtidagi takrorni mukofotlaydi)
      .filter((result) => !isMistakes || !result.correct || result.measured)
    try {
      await saveVerbResults(results)
      if (!isReview) await recordLessonCompleted()
    } catch (error) {
      console.error('Fe‘l natijasini saqlab bo‘lmadi:', error)
    }
    if (soundEnabled) playMasteredSound()
    haptic('celebrate')
  }, [lessonVerbs, isReview, isMistakes, soundEnabled])

  const next = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setVerdict(null)
    if (!queue) return
    if (index + 1 >= queue.length) {
      void finish()
      return
    }
    setIndex(index + 1)
  }, [queue, index, finish])

  const handleAnswer = useCallback(
    (answer: string) => {
      if (!exercise || verdict !== null || !queue) return
      const correct = checkAnswer(exercise, answer)
      setVerdict(correct ? 'correct' : 'wrong')

      // Birinchi urinish (qayta kelgan mashq emas) — aniqlik uchun
      if (!retriesRef.current.has(exercise)) {
        firstTryRef.current.total += 1
        if (correct) firstTryRef.current.correct += 1
      }

      // MURABBIY: xato TASHXISI (qanday xato?) — keyingi darslar shunga moslanadi
      void recordVerbAnswer(
        exercise.kind,
        diagnoseVerbError(exercise, answer, ALL_IRREGULAR_VERBS),
        exercise.verb.base,
        answer,
      ).catch(() => {})

      // XP, streak, kunlik maqsad — asosiy ilova bilan bir tizim
      void recordAnswer({
        cardId: `irr:${exercise.verb.base}`,
        verdict: correct ? 'correct' : 'wrong',
        dailyGoalWords,
      })
        .then((result) => setXp((total) => total + result.xpGained))
        .catch(() => {})

      // Uchala shakl ovoz bilan — ritm xotirasi (har javobdan keyin)
      speak(`${exercise.verb.base}, ${exercise.verb.past.replace('/', ', ')}, ${exercise.verb.participle}`, LOCALE)

      if (correct) {
        const streak = combo + 1
        setCombo(streak)
        if (soundEnabled) playCorrectSound(Math.min(streak - 1, 6))
        haptic('success')
        timerRef.current = setTimeout(next, AUTO_ADVANCE_MS)
      } else {
        setCombo(0)
        missedRef.current.add(exercise.verb.base)
        if (soundEnabled) playWrongSound()
        /*
         * XATO QAYTA KELADI: shu fe'l uchun yangi mashq navbat oxiriga —
         * dars hamma fe'l to'g'ri topilmaguncha tugamaydi. Boshqa turdagi
         * mashq: bir xil savolni yodlab olmasin.
         */
        const retries = exercisesFor(exercise.verb, 1, ALL_IRREGULAR_VERBS).filter(
          (item) => item.kind !== exercise.kind,
        )
        const retry = retries[Math.floor(Math.random() * retries.length)] ?? { ...exercise }
        retriesRef.current.add(retry)
        setQueue([...queue, retry])
      }
    },
    [exercise, verdict, queue, dailyGoalWords, combo, soundEnabled, next],
  )

  const title = family
    ? `${family.emoji} ${family.title}`
    : isMistakes
      ? '🎯 Xatolar ustida ishlash'
      : '🔁 Fe‘llar takrori'

  return (
    <div className="flex flex-1 flex-col p-4">
      <div className="mb-3 flex items-center gap-3">
        <button
          type="button"
          onClick={() => (phase === 'practice' ? setExitAsked(true) : navigate(PATHS.verbs))}
          aria-label="Darsdan chiqish"
          className="tap-highlight-none -ms-2 flex h-11 w-11 items-center justify-center rounded-full text-2xl text-ink-600"
        >
          ✕
        </button>
        <h1 className="text-lg font-extrabold">{title}</h1>
        {phase === 'practice' && combo >= 3 && (
          <span className="ms-auto rounded-full bg-flame-500/15 px-2.5 py-0.5 text-sm font-extrabold text-flame-700" data-testid="verb-combo">
            🔥 {combo}
          </span>
        )}
      </div>

      {!family && !isReview && (
        <Panel className="text-ink-600">Bunday dars topilmadi.</Panel>
      )}

      {isReview && progress && verbs.length === 0 && queue === null && phase !== 'done' && (
        <div className="flex flex-col gap-3">
          <Panel className="text-center">
            <p className="text-4xl" aria-hidden="true">☕</p>
            <p className="mt-2 font-bold">
              {isMistakes ? 'Qiynagan fe‘llar yo‘q — zo‘r!' : 'Hozircha takrorlanadigan fe‘l yo‘q'}
            </p>
            <p className="text-sm text-ink-600">Yangi oila o‘rganing — keyingi takror o‘z vaqtida keladi.</p>
          </Panel>
          <LinkButton to={PATHS.verbs} block>
            Fe‘llar xaritasi
          </LinkButton>
        </div>
      )}

      {phase === 'intro' && family && (
        <FamilyIntro
          family={family}
          habit={dominantError(profileData?.stats)}
          onStart={() => setPhase('practice')}
        />
      )}

      {phase === 'practice' && exercise && queue && (
        <div className="flex flex-1 flex-col gap-3">
          <ProgressBar value={index} max={queue.length} label="Dars progressi" />
          {index === 0 && verdict === null && adaptation && (adaptation.extraKind || adaptation.contrasts > 0) && (
            <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700" data-testid="verb-adapted">
              🧬 Dars sizga moslashtirildi:{' '}
              {[
                adaptation.extraKind &&
                  `«${VERB_KIND_NAMES[adaptation.extraKind]}» mashqi ko‘proq (sizga qiyinroq)`,
                adaptation.contrasts > 0 &&
                  `${adaptation.contrasts} ta savolda adashtiradigan fe‘llaringiz yonma-yon`,
              ]
                .filter(Boolean)
                .join('; ')}
              .
            </p>
          )}
          <VerbExerciseView
            key={`${index}-${exercise.kind}-${exercise.verb.base}`}
            exercise={exercise}
            revealed={verdict !== null}
            onAnswer={handleAnswer}
          />
          {verdict !== null && (
            <Feedback verb={exercise.verb} correct={verdict === 'correct'} family={family} onNext={next} />
          )}
        </div>
      )}

      {phase === 'done' && (
        <VerbResults
          verbs={lessonVerbs}
          missed={missedRef.current}
          xp={xp}
          accuracy={
            firstTryRef.current.total === 0
              ? 0
              : Math.round((firstTryRef.current.correct / firstTryRef.current.total) * 100)
          }
          family={family}
          stars={family && progress ? familyStars(family.verbs.map((verb) => verb.base), progress) : null}
        />
      )}

      <ConfirmSheet
        open={exitAsked}
        title="Darsni tugatmasdan chiqasizmi?"
        primaryLabel="Davom etish"
        dangerLabel="Chiqish"
        onPrimary={() => setExitAsked(false)}
        onDanger={() => navigate(PATHS.verbs)}
      >
        Chiqsangiz dars boshidan boshlanadi. Olingan XP saqlanib qoladi.
      </ConfirmSheet>
    </div>
  )
}

/**
 * OILA BILAN TANISHUV — mashqdan oldin.
 *
 * Uch qatlam: qoida (bitta jumla), RITM (ovoz bilan — ritm va ohang
 * so'zni qo'shiqdek eslab qolishga yordam beradi) va jadval: har fe'lning
 * uchala shakli, o'zgargan harflar rangda, ma'nosi, ilgak yoki izoh.
 */
function FamilyIntro({
  family,
  habit,
  onStart,
}: {
  family: VerbFamily
  /** Murabbiy aniqlagan odatiy xato — tanishuvda oldindan ogohlantiriladi */
  habit: { type: VerbErrorType; count: number } | null
  onStart: () => void
}) {
  const [playing, setPlaying] = useState(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout)
      cancelSpeech()
    },
    [],
  )

  const playRhythm = () => {
    timers.current.forEach(clearTimeout)
    setPlaying(true)
    family.verbs.forEach((verb, order) => {
      timers.current.push(
        setTimeout(() => {
          speak(`${verb.base}, ${verb.past.replace('/', ', ')}, ${verb.participle}`, LOCALE, 0.8)
          if (order === family.verbs.length - 1) setTimeout(() => setPlaying(false), 2500)
        }, order * 2600),
      )
    })
  }

  return (
    <div className="flex flex-col gap-3" data-testid="verb-intro">
      <Panel tone="brand">
        <div className="flex items-center gap-3">
          <span className="text-4xl" aria-hidden="true">
            {family.emoji}
          </span>
          <div>
            <p className="inline-block rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-extrabold tracking-wider text-brand-700">
              {family.pattern}
            </p>
            <h2 className="mt-1 text-lg font-extrabold">{family.title}</h2>
          </div>
        </div>
        <p className="mt-2 text-sm">{family.rule}</p>
        {habit && (
          <p className="mt-2 rounded-xl bg-flame-500/10 px-2.5 py-1.5 text-xs" data-testid="verb-habit">
            🧬 <b>Sizning odatiy xatoingiz: {ERROR_ADVICE[habit.type].title}</b> ({habit.count} marta).{' '}
            {ERROR_ADVICE[habit.type].tip}
          </p>
        )}
        <Button size="sm" variant="secondary" className="mt-3" onClick={playRhythm} data-testid="verb-rhythm">
          {playing ? '🎵 Eshiting va takrorlang…' : '🔊 Ritm bilan eshitish'}
        </Button>
      </Panel>

      <ol className="flex flex-col gap-2">
        {family.verbs.map((verb) => (
          <li key={verb.base}>
            <Panel padding="sm" data-testid={`intro-${verb.base}`}>
              <div className="flex items-center gap-2">
                <div lang="en" className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-lg">
                  <span className="font-extrabold">{verb.base}</span>
                  <span className="text-ink-600" aria-hidden="true">→</span>
                  <FormWord base={verb.base} form={verb.past} />
                  <span className="text-ink-600" aria-hidden="true">→</span>
                  <FormWord base={verb.base} form={verb.participle} />
                </div>
                <span className="ms-auto">
                  <SpeakButton
                    text={`${verb.base}, ${verb.past.replace('/', ', ')}, ${verb.participle}`}
                    locale={LOCALE}
                  />
                </span>
              </div>
              <p className="text-sm font-semibold text-brand-700">{verb.uz}</p>
              {verb.hook && <p className="mt-1 text-xs text-ink-600">🔗 {verb.hook}</p>}
              {verb.note && <p className="mt-1 text-xs text-ink-600">💡 {verb.note}</p>}
            </Panel>
          </li>
        ))}
      </ol>

      <div className="sticky bottom-0 bg-gradient-to-t from-white via-white/95 to-white/0 pt-3 pb-1">
        <Button block size="lg" onClick={onStart} data-testid="verb-start">
          Mashqni boshlash
        </Button>
      </div>
    </div>
  )
}

/** Javobdan keyingi panel — to'g'ri yoki xato, uchala shakl va qoida */
function Feedback({
  verb,
  correct,
  family,
  onNext,
}: {
  verb: IrregularVerb
  correct: boolean
  family: VerbFamily | null
  onNext: () => void
}) {
  const ownFamily = family ?? VERB_FAMILIES.find((item) => item.verbs.includes(verb)) ?? null

  return (
    <div
      role="status"
      data-testid="verb-feedback"
      className={cn(
        'mt-auto rounded-2xl border-2 p-3',
        correct ? 'border-brand-500 bg-brand-50' : 'border-wrong-500/50 bg-wrong-500/10',
      )}
    >
      <p className={cn('font-extrabold', correct ? 'text-brand-700' : 'text-wrong-600')}>
        {correct ? '✓ To‘g‘ri!' : '✗ Qaytadan keladi — xotira shunday mustahkamlanadi'}
      </p>
      <p lang="en" className="mt-1 text-lg">
        <span className="font-extrabold">{verb.base}</span> →{' '}
        <FormWord base={verb.base} form={verb.past} /> →{' '}
        <FormWord base={verb.base} form={verb.participle} />
        <span className="ms-2 text-sm text-ink-600">({verb.uz})</span>
      </p>
      {!correct && ownFamily && (
        <p className="mt-1 text-xs text-ink-600">
          {ownFamily.emoji} {ownFamily.rule}
        </p>
      )}
      {!correct && verb.hook && <p className="mt-1 text-xs text-ink-600">🔗 {verb.hook}</p>}
      {!correct && (
        <Button block className="mt-2" onClick={onNext} data-testid="verb-next">
          Davom etish
        </Button>
      )}
    </div>
  )
}

/** Natija — yaxshi va qiyin fe'llar to'liq ro'yxati */
function VerbResults({
  verbs,
  missed,
  xp,
  accuracy,
  family,
  stars,
}: {
  verbs: readonly IrregularVerb[]
  missed: ReadonlySet<string>
  xp: number
  accuracy: number
  family: VerbFamily | null
  stars: number | null
}) {
  const good = verbs.filter((verb) => !missed.has(verb.base))
  const hard = verbs.filter((verb) => missed.has(verb.base))
  const nextFamily = family
    ? VERB_FAMILIES[VERB_FAMILIES.findIndex((item) => item.id === family.id) + 1]
    : undefined

  return (
    <div className="flex flex-col gap-3" data-testid="verb-results">
      <Panel tone="brand" className="text-center">
        <p className="text-4xl" aria-hidden="true">
          🏆
        </p>
        <p className="mt-1 text-xl font-extrabold">Dars tugadi!</p>
        <p className="text-sm text-ink-600">
          +{xp} XP · aniqlik {accuracy}%
          {stars !== null && stars > 0 && ` · ${'⭐'.repeat(stars)}`}
        </p>
      </Panel>

      {nextFamily && (
        <LinkButton to={PATHS.verbLesson(nextFamily.id)} block size="lg" data-testid="verb-next-family">
          Keyingi oila · {nextFamily.emoji} {nextFamily.title} →
        </LinkButton>
      )}
      <LinkButton to={PATHS.verbs} block variant={nextFamily ? 'secondary' : 'primary'}>
        Fe‘llar xaritasi
      </LinkButton>

      {good.length > 0 && (
        <VerbList title={`✅ Yaxshi yodladingiz — ${good.length} ta`} verbs={good} tone="good" />
      )}
      {hard.length > 0 && (
        <VerbList
          title={`⚠️ Qiynaldingiz — ${hard.length} ta`}
          hint="Ertaga birinchi bo‘lib takrorga chiqadi. Hozir bir marta ovoz chiqarib ayting."
          verbs={hard}
          tone="hard"
        />
      )}
    </div>
  )
}

function VerbList({
  title,
  hint,
  verbs,
  tone,
}: {
  title: string
  hint?: string
  verbs: readonly IrregularVerb[]
  tone: 'good' | 'hard'
}) {
  return (
    <div
      className={
        tone === 'good'
          ? 'rounded-2xl border-2 border-brand-500/40 bg-brand-50 p-3'
          : 'rounded-2xl border-2 border-flame-500/40 bg-flame-500/10 p-3'
      }
      data-testid={tone === 'good' ? 'verbs-good' : 'verbs-hard'}
    >
      <h3 className="font-extrabold">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-ink-600">{hint}</p>}
      <ul className="mt-2 flex flex-col divide-y divide-ink-300/40">
        {verbs.map((verb) => (
          <li key={verb.base} className="flex items-center gap-2 py-1.5">
            <span lang="en" className="min-w-0 flex-1">
              <span className="font-bold">{tripletText(verb)}</span>
              <span className="block text-xs text-ink-600">{verb.uz}</span>
            </span>
            <SpeakButton text={`${verb.base}, ${verb.past.replace('/', ', ')}, ${verb.participle}`} locale={LOCALE} />
          </li>
        ))}
      </ul>
    </div>
  )
}
