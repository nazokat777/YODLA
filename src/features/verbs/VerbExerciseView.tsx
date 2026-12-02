import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { SpeakButton } from '@/components/ui/SpeakButton'
import { BLANK, type VerbExercise } from '@/core/verbs'
import { ChoiceGrid } from '@/features/session/ChoiceGrid'
import { cn } from '@/lib/cn'

const LOCALE = 'en-US'

interface VerbExerciseViewProps {
  exercise: VerbExercise
  /** Javob tekshirildi — variantlar rangli, qayta bosib bo'lmaydi */
  revealed: boolean
  /** Bola javob berdi — matn (variant, yozilgan so'z yoki "a b c") */
  onAnswer: (answer: string) => void
}

/** Savol sarlavhasi — har mashq turi uchun bir qator */
const FORM_LABEL = {
  past: '2-shakl — o‘tgan zamon (Past Simple)',
  participle: '3-shakl (Past Participle)',
} as const

/**
 * Bitta mashq. Javob holati shu yerda (tanlangan variant, plitkalar,
 * yozilgan matn); tekshirish va baholash — darsda.
 */
export function VerbExerciseView(props: VerbExerciseViewProps) {
  const { exercise } = props
  return (
    <div
      data-testid="verb-exercise"
      data-verb={exercise.verb.base}
      data-kind={exercise.kind}
      data-ask={'ask' in exercise ? exercise.ask : undefined}
    >
      <ExerciseBody {...props} />
    </div>
  )
}

function ExerciseBody({ exercise, revealed, onAnswer }: VerbExerciseViewProps) {
  switch (exercise.kind) {
    case 'meaning':
      return (
        <Choice
          prompt={<BigWord word={exercise.verb.base} />}
          question="Bu fe‘l nimani anglatadi?"
          options={exercise.options}
          correct={exercise.correct}
          revealed={revealed}
          onAnswer={onAnswer}
        />
      )
    case 'form':
      return (
        <Choice
          prompt={
            <div className="flex flex-col items-center gap-1">
              <BigWord word={exercise.verb.base} />
              <span className="text-sm text-ink-600">{exercise.verb.uz}</span>
            </div>
          }
          question={FORM_LABEL[exercise.ask]}
          options={exercise.options}
          correct={exercise.correct}
          revealed={revealed}
          onAnswer={onAnswer}
          optionsLang="en"
        />
      )
    case 'cloze':
      return (
        <Choice
          prompt={
            <div className="flex flex-col items-center gap-2 text-center">
              <p lang="en" className="text-xl font-bold">
                {exercise.sentence.split(BLANK).map((part, index, parts) => (
                  <span key={index}>
                    {part}
                    {index < parts.length - 1 && (
                      <span className="mx-1 inline-block min-w-16 border-b-4 border-brand-500 text-brand-700">
                        {revealed ? exercise.correct : ' '}
                      </span>
                    )}
                  </span>
                ))}
              </p>
              <p className="text-sm text-ink-600">{exercise.verb.example.uz}</p>
              <p className="text-xs font-bold text-ink-600">({exercise.verb.base})</p>
            </div>
          }
          question="Bo‘shliqqa qaysi shakl tushadi?"
          options={exercise.options}
          correct={exercise.correct}
          revealed={revealed}
          onAnswer={onAnswer}
          optionsLang="en"
        />
      )
    case 'triplet':
      return <Triplet key={exercise.verb.base} exercise={exercise} revealed={revealed} onAnswer={onAnswer} />
    case 'type':
      return <TypeForm key={`${exercise.verb.base}-${exercise.ask}`} exercise={exercise} revealed={revealed} onAnswer={onAnswer} />
  }
}

function BigWord({ word }: { word: string }) {
  return (
    <div className="flex items-center gap-2">
      <span lang="en" className="text-3xl font-extrabold">
        {word}
      </span>
      <SpeakButton text={word} locale={LOCALE} />
    </div>
  )
}

interface ChoiceProps {
  prompt: React.ReactNode
  question: string
  options: string[]
  correct: string
  revealed: boolean
  onAnswer: (answer: string) => void
  optionsLang?: string
}

function Choice({ prompt, question, options, correct, revealed, onAnswer, optionsLang }: ChoiceProps) {
  const [selected, setSelected] = useState<number | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex min-h-32 flex-col items-center justify-center py-6">{prompt}</Panel>
      <p className="text-sm font-semibold text-ink-600">{question}</p>
      <ChoiceGrid
        options={options}
        correctIndex={options.indexOf(correct)}
        selectedIndex={selected}
        revealed={revealed}
        lang={optionsLang}
        onSelect={(index) => {
          if (revealed) return
          setSelected(index)
          onAnswer(options[index]!)
        }}
      />
    </div>
  )
}

/**
 * UCH SHAKL — tartib bilan bosish: go → went → gone.
 *
 * Uchala shaklni BIR BUTUN sifatida yig'ish — ritm va ketma-ketlik
 * xotirasi (serial recall): keyin bola "go-went-gone" ni qo'shiqdek
 * birga eslaydi. Plitkalar orasida -ed li tuzoq bor.
 */
function Triplet({
  exercise,
  revealed,
  onAnswer,
}: {
  exercise: Extract<VerbExercise, { kind: 'triplet' }>
  revealed: boolean
  onAnswer: (answer: string) => void
}) {
  const [picked, setPicked] = useState<number[]>([])
  const labels = ['1-shakl', '2-shakl', '3-shakl']

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col items-center gap-1 py-5 text-center">
        <p className="text-sm font-semibold text-ink-600">Uchala shaklni tartib bilan bosing</p>
        <p className="text-lg font-bold">«{exercise.verb.uz}»</p>
      </Panel>

      <div className="grid grid-cols-3 gap-2" data-testid="triplet-slots">
        {labels.map((label, slot) => {
          const tileIndex = picked[slot]
          return (
            <button
              key={label}
              type="button"
              disabled={revealed || tileIndex === undefined}
              onClick={() => setPicked((current) => current.slice(0, slot))}
              className="tap-highlight-none flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ink-300 bg-white px-1"
            >
              <span className="text-[10px] font-bold text-ink-600 uppercase">{label}</span>
              <span lang="en" className="font-extrabold">
                {tileIndex !== undefined ? exercise.tiles[tileIndex] : '…'}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {exercise.tiles.map((tile, index) => (
          <button
            key={`${tile}-${index}`}
            type="button"
            lang="en"
            disabled={revealed || picked.includes(index) || picked.length >= 3}
            onClick={() => setPicked((current) => [...current, index])}
            aria-label={`${tile} — qo‘shish`}
            className={cn(
              'tap-highlight-none min-h-11 rounded-xl border-2 border-ink-300 bg-white px-4 py-2 font-bold shadow-[0_2px_0_0] shadow-ink-300',
              picked.includes(index) && 'invisible',
            )}
          >
            {tile}
          </button>
        ))}
      </div>

      <Button
        block
        size="lg"
        disabled={revealed || picked.length < 3}
        onClick={() => onAnswer(picked.map((index) => exercise.tiles[index]).join(' '))}
      >
        Tekshirish
      </Button>
    </div>
  )
}

/**
 * YOZISH — eng kuchli eslab chaqirish: variant yo'q, so'zni xotiradan
 * o'zi chiqaradi (generation effect).
 */
function TypeForm({
  exercise,
  revealed,
  onAnswer,
}: {
  exercise: Extract<VerbExercise, { kind: 'type' }>
  revealed: boolean
  onAnswer: (answer: string) => void
}) {
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => inputRef.current?.focus(), [])

  const submit = () => {
    if (!revealed && value.trim()) onAnswer(value)
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col items-center gap-1 py-5">
        <BigWord word={exercise.verb.base} />
        <span className="text-sm text-ink-600">{exercise.verb.uz}</span>
      </Panel>
      <label htmlFor="verb-type" className="text-sm font-semibold text-ink-600">
        {FORM_LABEL[exercise.ask]} — yozing
      </label>
      <input
        id="verb-type"
        ref={inputRef}
        lang="en"
        value={value}
        disabled={revealed}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') submit()
        }}
        className="h-14 rounded-2xl border-2 border-ink-300 bg-white px-4 text-xl font-bold focus:border-brand-500 focus:outline-none"
      />
      <Button block size="lg" disabled={revealed || !value.trim()} onClick={submit}>
        Tekshirish
      </Button>
    </div>
  )
}
