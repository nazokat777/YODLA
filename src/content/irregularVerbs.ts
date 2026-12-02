/**
 * NOTO'G'RI FE'LLAR — oilalar bo'yicha.
 *
 * NEGA OILALAR: 76 ta fe'lni alohida-alohida yodlash — 228 ta shakl.
 * Lekin ular tasodifiy emas: ko'pchiligi bir necha NAQSHga bo'ysunadi
 * (cut-cut-cut, buy-bought-bought, drink-drank-drunk). Miya naqshni bir
 * marta tushunsa, 76 ta narsa o'rniga 12 ta qoidani eslaydi (chunking,
 * Miller 1956). Har oila — bitta dars.
 *
 * Tartib — OSONDAN QIYINGA: avval o'zgarmaslar (A-A-A), keyin ikki
 * shakli bir xillar (A-B-B), keyin bumerang (A-B-A), oxirida uchala
 * shakli har xillar (A-B-C) va hech qoidaga bo'ysunmaydigan "sehrgarlar".
 *
 * `example.en` da o'tgan zamon shakli (`past`) AYNAN shu ko'rinishda
 * uchraydi — "gap ichida" mashqi uni bo'shliq bilan almashtiradi.
 */
export interface IrregularVerb {
  /** 1-shakl (infinitiv) */
  base: string
  /** 2-shakl — Past Simple. `be` uchun "was/were" */
  past: string
  /** 3-shakl — Past Participle */
  participle: string
  /** O'zbekcha ma'nosi */
  uz: string
  /** O'tgan zamondagi misol — `past` (yoki was/were dan biri) ichida bor */
  example: { en: string; uz: string }
  /** Kuchli ilgak (faqat haqiqatan yaxshi topilganlariga) */
  hook?: string
  /** Talaffuz yoki ishlatish izohi */
  note?: string
}

export interface VerbFamily {
  id: string
  emoji: string
  title: string
  /** Naqsh: "A – B – B" */
  pattern: string
  /** Oila qoidasi — bitta jumla */
  rule: string
  /** Ritm: ovoz chiqarib aytiladigan qator */
  rhythm: string
  verbs: IrregularVerb[]
}

export const VERB_FAMILIES: VerbFamily[] = [
  {
    id: 'same',
    emoji: '✂️',
    title: 'O‘zgarmaslar',
    pattern: 'A – A – A',
    rule: 'Uchala shakl BIR XIL. O‘tgan zamon ekanini gapdagi «yesterday», «last week» aytadi.',
    rhythm: 'put, put, put — cut, cut, cut — let, let, let',
    verbs: [
      { base: 'put', past: 'put', participle: 'put', uz: 'qo‘ymoq', example: { en: 'She put the book on the table.', uz: 'U kitobni stolga qo‘ydi.' } },
      { base: 'cut', past: 'cut', participle: 'cut', uz: 'kesmoq', example: { en: 'Yesterday I cut my finger.', uz: 'Kecha barmog‘imni kesib oldim.' } },
      { base: 'let', past: 'let', participle: 'let', uz: 'ruxsat bermoq', example: { en: 'Mom let me play outside.', uz: 'Oyim tashqarida o‘ynashimga ruxsat berdi.' } },
      { base: 'hit', past: 'hit', participle: 'hit', uz: 'urmoq', example: { en: 'He hit the ball.', uz: 'U to‘pni urdi.' } },
      { base: 'shut', past: 'shut', participle: 'shut', uz: 'yopmoq', example: { en: 'She shut the door.', uz: 'U eshikni yopdi.' } },
      { base: 'cost', past: 'cost', participle: 'cost', uz: 'turmoq (narxi)', example: { en: 'The bike cost a lot.', uz: 'Velosiped ancha qimmat turdi.' } },
      { base: 'hurt', past: 'hurt', participle: 'hurt', uz: 'og‘ritmoq', example: { en: 'I hurt my leg.', uz: 'Oyog‘imni og‘ritib oldim.' } },
      { base: 'set', past: 'set', participle: 'set', uz: 'qo‘ymoq, tuzmoq', example: { en: 'We set the table.', uz: 'Biz dasturxon yozdik.' } },
      {
        base: 'read',
        past: 'read',
        participle: 'read',
        uz: 'o‘qimoq',
        example: { en: 'I read a story last night.', uz: 'Kecha kechqurun hikoya o‘qidim.' },
        note: 'Yozilishi bir xil, lekin o‘qilishi o‘zgaradi: [riːd] → [red] → [red].',
      },
    ],
  },
  {
    id: 'ought',
    emoji: '🛒',
    title: '«-ought» oilasi',
    pattern: 'A – B – B',
    rule: '2- va 3-shakl bir xil va [o:t] bilan tugaydi. Yozilishi -ought yoki -aught.',
    rhythm: 'buy, bought — bring, brought — think, thought — catch, caught',
    verbs: [
      {
        base: 'buy',
        past: 'bought',
        participle: 'bought',
        uz: 'sotib olmoq',
        example: { en: 'I bought a new bag.', uz: 'Men yangi sumka sotib oldim.' },
        hook: '«bought» — «bot»: do‘kondan robot-bot sotib oldim.',
      },
      { base: 'bring', past: 'brought', participle: 'brought', uz: 'olib kelmoq', example: { en: 'She brought a cake.', uz: 'U tort olib keldi.' } },
      { base: 'think', past: 'thought', participle: 'thought', uz: 'o‘ylamoq', example: { en: 'I thought about you.', uz: 'Seni o‘yladim.' } },
      { base: 'fight', past: 'fought', participle: 'fought', uz: 'urishmoq', example: { en: 'The cats fought all night.', uz: 'Mushuklar tun bo‘yi urishdi.' } },
      { base: 'catch', past: 'caught', participle: 'caught', uz: 'tutmoq', example: { en: 'He caught the ball.', uz: 'U to‘pni ilib oldi.' } },
      { base: 'teach', past: 'taught', participle: 'taught', uz: 'o‘rgatmoq', example: { en: 'My mother taught me to cook.', uz: 'Onam menga ovqat pishirishni o‘rgatdi.' } },
    ],
  },
  {
    id: 'dt',
    emoji: '📨',
    title: '«d» → «t»',
    pattern: 'A – B – B',
    rule: 'Oxiridagi «d» harfi «t» ga aylanadi: send → sent.',
    rhythm: 'send, sent — spend, spent — lend, lent — build, built',
    verbs: [
      { base: 'send', past: 'sent', participle: 'sent', uz: 'yubormoq', example: { en: 'I sent a letter.', uz: 'Men xat yubordim.' } },
      { base: 'spend', past: 'spent', participle: 'spent', uz: 'sarflamoq', example: { en: 'We spent all our money.', uz: 'Biz hamma pulimizni sarfladik.' } },
      { base: 'lend', past: 'lent', participle: 'lent', uz: 'qarz bermoq', example: { en: 'She lent me her pen.', uz: 'U menga ruchkasini berib turdi.' } },
      { base: 'build', past: 'built', participle: 'built', uz: 'qurmoq', example: { en: 'They built a house.', uz: 'Ular uy qurishdi.' } },
    ],
  },
  {
    id: 'short',
    emoji: '😴',
    title: 'Uzun → qisqa',
    pattern: 'A – B – B',
    rule: 'Cho‘ziq [i:] qisqa [e] ga aylanadi: sleep → slept, meet → met.',
    rhythm: 'sleep, slept — keep, kept — feel, felt — meet, met',
    verbs: [
      { base: 'sleep', past: 'slept', participle: 'slept', uz: 'uxlamoq', example: { en: 'I slept well.', uz: 'Men yaxshi uxladim.' } },
      { base: 'keep', past: 'kept', participle: 'kept', uz: 'saqlamoq', example: { en: 'He kept the secret.', uz: 'U sirni saqladi.' } },
      { base: 'feel', past: 'felt', participle: 'felt', uz: 'his qilmoq', example: { en: 'I felt happy.', uz: 'O‘zimni baxtli his qildim.' } },
      { base: 'meet', past: 'met', participle: 'met', uz: 'uchrashmoq', example: { en: 'We met at school.', uz: 'Biz maktabda uchrashdik.' } },
      { base: 'leave', past: 'left', participle: 'left', uz: 'ketmoq, qoldirmoq', example: { en: 'She left early.', uz: 'U erta ketdi.' } },
      { base: 'mean', past: 'meant', participle: 'meant', uz: 'anglatmoq', example: { en: 'I meant something else.', uz: 'Men boshqa narsani nazarda tutdim.' } },
      { base: 'feed', past: 'fed', participle: 'fed', uz: 'boqmoq', example: { en: 'I fed the cat.', uz: 'Men mushukni boqdim.' } },
      { base: 'lead', past: 'led', participle: 'led', uz: 'boshqarmoq', example: { en: 'He led the team.', uz: 'U jamoani boshqardi.' } },
    ],
  },
  {
    id: 'daily',
    emoji: '🏠',
    title: 'Har kungi fe‘llar',
    pattern: 'A – B – B',
    rule: 'Eng ko‘p ishlatiladiganlar: 2- va 3-shakl bir xil. Har birini gapda yodlang.',
    rhythm: 'have, had — make, made — say, said — find, found',
    verbs: [
      { base: 'have', past: 'had', participle: 'had', uz: 'ega bo‘lmoq', example: { en: 'I had a dog.', uz: 'Mening itim bor edi.' } },
      { base: 'make', past: 'made', participle: 'made', uz: 'yasamoq', example: { en: 'We made a snowman.', uz: 'Biz qorbobo yasadik.' } },
      {
        base: 'say',
        past: 'said',
        participle: 'said',
        uz: 'aytmoq',
        example: { en: 'He said hello.', uz: 'U salom dedi.' },
        note: '«said» [sed] deb o‘qiladi, «seyd» emas.',
      },
      { base: 'pay', past: 'paid', participle: 'paid', uz: 'to‘lamoq', example: { en: 'Dad paid for lunch.', uz: 'Dadam tushlik uchun to‘ladi.' } },
      { base: 'hear', past: 'heard', participle: 'heard', uz: 'eshitmoq', example: { en: 'I heard a noise.', uz: 'Men shovqin eshitdim.' } },
      { base: 'find', past: 'found', participle: 'found', uz: 'topmoq', example: { en: 'I found my keys.', uz: 'Kalitlarimni topdim.' } },
      { base: 'lose', past: 'lost', participle: 'lost', uz: 'yo‘qotmoq', example: { en: 'She lost her phone.', uz: 'U telefonini yo‘qotdi.' } },
      { base: 'get', past: 'got', participle: 'got', uz: 'olmoq', example: { en: 'I got a present.', uz: 'Men sovg‘a oldim.' }, note: 'Amerikada 3-shakl ko‘pincha «gotten».' },
    ],
  },
  {
    id: 'stood',
    emoji: '🧍',
    title: '«-old» va «-ood»',
    pattern: 'A – B – B',
    rule: 'sell → sold, tell → told, stand → stood: ikkinchi va uchinchi shakl bir xil.',
    rhythm: 'sell, sold — tell, told — hold, held — stand, stood',
    verbs: [
      { base: 'sell', past: 'sold', participle: 'sold', uz: 'sotmoq', example: { en: 'He sold his bike.', uz: 'U velosipedini sotdi.' } },
      { base: 'tell', past: 'told', participle: 'told', uz: 'aytib bermoq', example: { en: 'Grandma told a story.', uz: 'Buvim ertak aytib berdi.' } },
      { base: 'hold', past: 'held', participle: 'held', uz: 'ushlamoq', example: { en: 'She held the baby.', uz: 'U chaqaloqni quchog‘ida tutdi.' } },
      { base: 'stand', past: 'stood', participle: 'stood', uz: 'turmoq', example: { en: 'We stood in line.', uz: 'Biz navbatda turdik.' } },
      { base: 'understand', past: 'understood', participle: 'understood', uz: 'tushunmoq', example: { en: 'I understood the lesson.', uz: 'Men darsni tushundim.' } },
      { base: 'sit', past: 'sat', participle: 'sat', uz: 'o‘tirmoq', example: { en: 'The cat sat on the mat.', uz: 'Mushuk gilamchada o‘tirdi.' } },
      {
        base: 'win',
        past: 'won',
        participle: 'won',
        uz: 'yutmoq',
        example: { en: 'Our team won!', uz: 'Bizning jamoa yutdi!' },
        note: '«won» [wʌn] — «one» (bir) bilan bir xil o‘qiladi.',
      },
    ],
  },
  {
    id: 'boomerang',
    emoji: '🪃',
    title: 'Bumerang',
    pattern: 'A – B – A',
    rule: '3-shakl birinchisiga QAYTIB keladi — xuddi bumerang: come → came → come.',
    rhythm: 'come, came, come — run, ran, run — become, became, become',
    verbs: [
      { base: 'come', past: 'came', participle: 'come', uz: 'kelmoq', example: { en: 'He came home late.', uz: 'U uyga kech keldi.' } },
      { base: 'become', past: 'became', participle: 'become', uz: 'bo‘lib qolmoq', example: { en: 'She became a doctor.', uz: 'U shifokor bo‘ldi.' } },
      { base: 'run', past: 'ran', participle: 'run', uz: 'yugurmoq', example: { en: 'I ran to school.', uz: 'Men maktabga yugurdim.' } },
    ],
  },
  {
    id: 'iau',
    emoji: '🎵',
    title: 'I – A – U qo‘shig‘i',
    pattern: 'A – B – C',
    rule: 'Unli harf qo‘shiq aytadi: i → a → u. drink → drank → drunk.',
    rhythm: 'drink, drank, drunk — sing, sang, sung — swim, swam, swum',
    verbs: [
      { base: 'begin', past: 'began', participle: 'begun', uz: 'boshlamoq', example: { en: 'The lesson began at nine.', uz: 'Dars soat to‘qqizda boshlandi.' } },
      { base: 'drink', past: 'drank', participle: 'drunk', uz: 'ichmoq', example: { en: 'I drank some milk.', uz: 'Men sut ichdim.' } },
      { base: 'sing', past: 'sang', participle: 'sung', uz: 'qo‘shiq aytmoq', example: { en: 'We sang a song.', uz: 'Biz qo‘shiq aytdik.' } },
      { base: 'swim', past: 'swam', participle: 'swum', uz: 'suzmoq', example: { en: 'They swam in the lake.', uz: 'Ular ko‘lda suzishdi.' } },
      { base: 'ring', past: 'rang', participle: 'rung', uz: 'jiringlamoq', example: { en: 'The phone rang.', uz: 'Telefon jiringladi.' } },
    ],
  },
  {
    id: 'ew',
    emoji: '🌱',
    title: '«-ew» / «-own»',
    pattern: 'A – B – C',
    rule: 'O‘tgan zamon -ew, 3-shakl -own (yoki -awn): grow → grew → grown.',
    rhythm: 'know, knew, known — grow, grew, grown — throw, threw, thrown',
    verbs: [
      { base: 'know', past: 'knew', participle: 'known', uz: 'bilmoq', example: { en: 'I knew the answer.', uz: 'Men javobni bilardim.' }, note: 'Boshidagi «k» o‘qilmaydi: [nəʊ].' },
      { base: 'grow', past: 'grew', participle: 'grown', uz: 'o‘smoq', example: { en: 'The tree grew fast.', uz: 'Daraxt tez o‘sdi.' } },
      { base: 'throw', past: 'threw', participle: 'thrown', uz: 'otmoq', example: { en: 'He threw the ball.', uz: 'U to‘pni otdi.' } },
      { base: 'blow', past: 'blew', participle: 'blown', uz: 'puflamoq, esmoq', example: { en: 'The wind blew hard.', uz: 'Shamol qattiq esdi.' } },
      { base: 'fly', past: 'flew', participle: 'flown', uz: 'uchmoq', example: { en: 'The bird flew away.', uz: 'Qush uchib ketdi.' } },
      { base: 'draw', past: 'drew', participle: 'drawn', uz: 'chizmoq', example: { en: 'She drew a cat.', uz: 'U mushuk chizdi.' } },
    ],
  },
  {
    id: 'oen',
    emoji: '🗣️',
    title: '«o» va «-en»',
    pattern: 'A – B – C',
    rule: 'O‘tgan zamonda unli «o» bo‘ladi, 3-shaklga «-en» qo‘shiladi: speak → spoke → spoken.',
    rhythm: 'speak, spoke, spoken — break, broke, broken — choose, chose, chosen',
    verbs: [
      { base: 'speak', past: 'spoke', participle: 'spoken', uz: 'gapirmoq', example: { en: 'She spoke English.', uz: 'U inglizcha gapirdi.' } },
      { base: 'break', past: 'broke', participle: 'broken', uz: 'sindirmoq', example: { en: 'I broke the cup.', uz: 'Men piyolani sindirdim.' } },
      { base: 'choose', past: 'chose', participle: 'chosen', uz: 'tanlamoq', example: { en: 'He chose a red pen.', uz: 'U qizil ruchka tanladi.' } },
      { base: 'steal', past: 'stole', participle: 'stolen', uz: 'o‘g‘irlamoq', example: { en: 'The fox stole an egg.', uz: 'Tulki tuxum o‘g‘irladi.' } },
      { base: 'wake', past: 'woke', participle: 'woken', uz: 'uyg‘onmoq', example: { en: 'I woke up early.', uz: 'Men erta uyg‘ondim.' } },
      { base: 'forget', past: 'forgot', participle: 'forgotten', uz: 'unutmoq', example: { en: 'I forgot my homework.', uz: 'Uy vazifamni unutib qo‘ydim.' } },
      { base: 'freeze', past: 'froze', participle: 'frozen', uz: 'muzlamoq', example: { en: 'The lake froze.', uz: 'Ko‘l muzladi.' } },
    ],
  },
  {
    id: 'en',
    emoji: '✍️',
    title: '«-en» bilan tugaydiganlar',
    pattern: 'A – B – C',
    rule: '3-shakl «-en» bilan tugaydi: write → wrote → written, take → took → taken.',
    rhythm: 'write, wrote, written — take, took, taken — eat, ate, eaten',
    verbs: [
      { base: 'write', past: 'wrote', participle: 'written', uz: 'yozmoq', example: { en: 'I wrote a letter.', uz: 'Men xat yozdim.' } },
      { base: 'ride', past: 'rode', participle: 'ridden', uz: 'minmoq', example: { en: 'She rode a horse.', uz: 'U otga mindi.' } },
      { base: 'drive', past: 'drove', participle: 'driven', uz: 'haydamoq', example: { en: 'Dad drove the car.', uz: 'Dadam mashina haydadi.' } },
      { base: 'give', past: 'gave', participle: 'given', uz: 'bermoq', example: { en: 'She gave me a gift.', uz: 'U menga sovg‘a berdi.' } },
      { base: 'take', past: 'took', participle: 'taken', uz: 'olmoq', example: { en: 'I took a photo.', uz: 'Men surat oldim.' } },
      { base: 'eat', past: 'ate', participle: 'eaten', uz: 'yemoq', example: { en: 'We ate pizza.', uz: 'Biz pitsa yedik.' } },
      { base: 'fall', past: 'fell', participle: 'fallen', uz: 'yiqilmoq', example: { en: 'He fell off the bike.', uz: 'U velosipeddan yiqildi.' } },
      { base: 'see', past: 'saw', participle: 'seen', uz: 'ko‘rmoq', example: { en: 'I saw a rainbow.', uz: 'Men kamalak ko‘rdim.' } },
    ],
  },
  {
    id: 'wizards',
    emoji: '🧙',
    title: 'Sehrgarlar',
    pattern: '? – ? – ?',
    rule: 'Hech qaysi qoidaga bo‘ysunmaydi — ularni hikoya va ritm bilan yodlaymiz.',
    rhythm: 'go, went, gone — do, did, done — be, was, been',
    verbs: [
      {
        base: 'be',
        past: 'was/were',
        participle: 'been',
        uz: 'bo‘lmoq',
        example: { en: 'I was tired.', uz: 'Men charchagan edim.' },
        note: 'I, he, she, it → was; you, we, they → were.',
      },
      { base: 'do', past: 'did', participle: 'done', uz: 'qilmoq', example: { en: 'I did my homework.', uz: 'Men uy vazifamni qildim.' } },
      {
        base: 'go',
        past: 'went',
        participle: 'gone',
        uz: 'bormoq',
        example: { en: 'We went to the park.', uz: 'Biz bog‘ga bordik.' },
        hook: 'Go — bor! U ventilyator (went) yoniga bordi-yu, g‘oyib (gone) bo‘ldi.',
      },
      { base: 'wear', past: 'wore', participle: 'worn', uz: 'kiymoq', example: { en: 'She wore a red dress.', uz: 'U qizil ko‘ylak kiydi.' } },
      { base: 'show', past: 'showed', participle: 'shown', uz: 'ko‘rsatmoq', example: { en: 'He showed me his room.', uz: 'U menga xonasini ko‘rsatdi.' } },
    ],
  },
]

/** Barcha fe'llar — bir ro'yxat */
export const ALL_IRREGULAR_VERBS: IrregularVerb[] = VERB_FAMILIES.flatMap((family) => family.verbs)
