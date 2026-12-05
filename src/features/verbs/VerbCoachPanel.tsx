import { Panel } from '@/components/ui/Panel'
import { measuredRetention } from '@/core/adaptive'
import {
  dominantError,
  ERROR_ADVICE,
  topConfusions,
  VERB_KIND_NAMES,
  VERB_MIN_RECALL_SAMPLES,
  weakestVerbKind,
  type VerbAdaptiveStats,
} from '@/core/verbs'
import { ALL_IRREGULAR_VERBS } from '@/content/irregularVerbs'

/** "go → went → gone" */
function triplet(base: string): string {
  const verb = ALL_IRREGULAR_VERBS.find((item) => item.base === base)
  return verb ? `${verb.base} → ${verb.past} → ${verb.participle}` : base
}

/**
 * FE'LLAR MURABBIYI — ilova nimani o'rgandi va o'zini qanday sozladi.
 *
 * Har qator dalil bilan: "-ed qo'shish — 7 marta", "Yozish — 62%",
 * "buy ↔ bring — 3 marta". Ilova "qora quti" emas: bola o'z xatosining
 * TURINI ko'radi — bu o'z-o'zini anglash (metakognitsiya) va xatoni
 * ongli tuzatishning birinchi qadami.
 */
export function VerbCoachPanel({ stats }: { stats: VerbAdaptiveStats | undefined }) {
  const habit = dominantError(stats)
  const weak = weakestVerbKind(stats)
  const pairs = topConfusions(stats, 3)
  const log = stats?.recallLog ?? []
  const retention = measuredRetention(log)
  const modifier = stats?.intervalModifier ?? 1
  const answered = Object.values(stats?.kinds ?? {}).reduce((sum, kind) => sum + (kind?.answered ?? 0), 0)

  return (
    <Panel padding="sm" data-testid="verb-coach">
      <h2 className="font-extrabold">🧬 Murabbiy sizni o‘rganmoqda</h2>

      {answered === 0 ? (
        <p className="mt-1 text-xs text-ink-600">
          Birinchi darsdan keyin bu yerda xatolaringiz TURI, eng qiyin mashq va adashtiradigan
          fe‘llaringiz paydo bo‘ladi — darslar shunga moslanadi.
        </p>
      ) : (
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          <li className="rounded-xl bg-flame-500/10 px-3 py-2" data-testid="coach-habit">
            <p className="font-bold">🎯 Odatiy xato</p>
            {habit ? (
              <>
                <p className="text-xs text-ink-600">
                  {ERROR_ADVICE[habit.type].title} — {habit.count} marta. {ERROR_ADVICE[habit.type].tip}
                </p>
                {(stats?.examples?.[habit.type]?.length ?? 0) > 0 && (
                  <p lang="en" className="mt-1 text-xs font-semibold text-flame-700" data-testid="coach-examples">
                    <span lang="uz">Sizning xatolaringiz: </span>
                    {stats!.examples![habit.type]!.join(' · ')}
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-ink-600">
                Takrorlanadigan xato turi yo‘q — zo‘r! ({answered} ta javob tahlil qilindi)
              </p>
            )}
          </li>

          {weak && (
            <li className="rounded-xl bg-ink-300/15 px-3 py-2" data-testid="coach-kind">
              <p className="font-bold">💪 Eng qiyin mashq: {VERB_KIND_NAMES[weak.kind]}</p>
              <p className="text-xs text-ink-600">
                Aniqlik {Math.round(weak.accuracy * 100)}% ({weak.answered} ta javob) — darslarda shu
                mashq har fe‘lga qo‘shimcha beriladi.
              </p>
            </li>
          )}

          {pairs.length > 0 && (
            <li className="rounded-xl bg-ink-300/15 px-3 py-2" data-testid="coach-pairs">
              <p className="font-bold">🔀 Adashtiradigan fe‘llar</p>
              <ul className="mt-1 flex flex-col gap-1 text-xs text-ink-600">
                {pairs.map((pair) => (
                  <li key={`${pair.verb}-${pair.with}`} lang="en">
                    <b>{triplet(pair.verb)}</b> ↔ {triplet(pair.with)}{' '}
                    <span lang="uz">— {pair.count} marta; endi yonma-yon so‘raladi</span>
                  </li>
                ))}
              </ul>
            </li>
          )}

          <li className="rounded-xl bg-brand-50 px-3 py-2" data-testid="coach-retention">
            <p className="font-bold">📅 Takror oraliqlari</p>
            <p className="text-xs text-ink-600">
              {log.length < VERB_MIN_RECALL_SAMPLES
                ? `O‘lchanmoqda: ${log.length}/${VERB_MIN_RECALL_SAMPLES} takror. Keyin oraliqlar sizning xotirangizga moslanadi.`
                : `Takrorda ${Math.round((retention ?? 0) * 100)}% fe‘lni eslayapsiz. ${
                    modifier > 1.01
                      ? `Oraliqlar ${Math.round((modifier - 1) * 100)}% uzaytirildi.`
                      : modifier < 0.99
                        ? `Oraliqlar ${Math.round((1 - modifier) * 100)}% qisqartirildi — unutilmasdan oldin qaytadi.`
                        : 'Oraliqlar aynan sizga mos.'
                  }`}
            </p>
          </li>
        </ul>
      )}
    </Panel>
  )
}
