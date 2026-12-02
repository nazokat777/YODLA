import { splitChange } from '@/core/verbs'
import { cn } from '@/lib/cn'

interface FormWordProps {
  /** 1-shakl — o'zgarish shunga nisbatan ko'rsatiladi */
  base: string
  /** Ko'rsatiladigan shakl */
  form: string
  className?: string
}

/**
 * Shakl — O'ZGARGAN qismi rangda: sle**pt**, b**ought**, dr**a**nk.
 *
 * Ko'z naqshni o'zi ilg'aydi: "sleep → slept" da faqat "pt" yangi.
 * Bu "diqqatni yo'naltirish" (signaling, Mayer): miya butun so'zni emas,
 * faqat farqni eslab qolishi kerak — yuk ancha kamayadi.
 */
export function FormWord({ base, form, className }: FormWordProps) {
  if (form.includes('/')) {
    return <span className={cn('font-extrabold text-flame-700', className)}>{form}</span>
  }

  const [same, changed] = splitChange(base, form)
  return (
    <span className={cn('font-extrabold', className)}>
      <span>{same}</span>
      {changed && <span className="text-flame-700">{changed}</span>}
    </span>
  )
}
