import type { MetaData, PageVerse, Surah } from './types';

export interface SearchResultItem {
  id: string;
  kind: 'jump' | 'surah' | 'ayah';
  title: string;
  subtitle: string;
  /** Optional Arabic snippet shown when query is Arabic */
  arabicSnippet?: string;
  /** Small pill tag (e.g. 'по смыслу', 'тафсир', 'стр. 42') */
  badge?: string;
  /** Terms to highlight in subtitle (lowercase) */
  highlightTerms?: string[];
  page: number;
  ayah?: { s: number; a: number; text: string };
}

interface IndexedVerse {
  idx: number;
  s: number;
  a: number;
  j: number;
  page: number;
  key: string;
  textAr: string;
  arNorm: string;
  arExpanded: string;
  textRu: string;
  ruNorm: string;
  tafsirText: string;
}

export interface QuranSearchIndex {
  verses: IndexedVerse[];
  byKey: Map<string, IndexedVerse>;
  arWordMap: Map<string, number[]>;
  ruStemMap: Map<string, number[]>;
  tafsirStemMap: Map<string, number[]>;
  ruUniqueStems: string[];
}

// ---------------------------------------------------------------------------
// Text Normalization & Stemming
// ---------------------------------------------------------------------------

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

export function hasArabic(text: string): boolean {
  return ARABIC_CHAR_RE.test(text);
}

/**
 * Normalizes Uthmani & standard Arabic for search:
 * strips harakat/tashkeel, tatweel, Quranic marks; folds alef/yaa/taa marbuta/hamza.
 */
export function normalizeArabic(text: string, expandDaggerAlef = false): string {
  let s = text;
  if (expandDaggerAlef) {
    // Uthmani spellings like ٱلصَّلَوٰةَ -> الصلاة, ٱلْعَـٰلَمِينَ -> العالمين
    s = s.replace(/وٰ/g, 'ا').replace(/ـٰ/g, 'ا').replace(/ٰ/g, 'ا');
  }
  return s
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06DF-\u06E8\u06EA-\u06ED]/g, '')
    .replace(/[أإآٱٲٳ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeRussian(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RU_STOP_WORDS = new Set([
  'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то', 'все',
  'она', 'так', 'его', 'но', 'да', 'ты', 'к', 'у', 'же', 'вы', 'за', 'бы', 'по',
  'ее', 'мне', 'было', 'вот', 'от', 'меня', 'еще', 'нет', 'о', 'из', 'ему', 'теперь',
  'когда', 'даже', 'ну', 'вдруг', 'ли', 'если', 'уже', 'или', 'ни', 'быть', 'был',
  'него', 'до', 'вас', 'нибудь', 'опять', 'уж', 'вам', 'ведь', 'там', 'потом', 'себя',
  'ничего', 'ей', 'может', 'они', 'тут', 'где', 'есть', 'надо', 'ней', 'для', 'мы',
  'тебя', 'их', 'чем', 'была', 'сам', 'чтоб', 'без', 'будто', 'чего', 'раз', 'тоже',
  'себе', 'под', 'будет', 'ж', 'тогда', 'кто', 'этот', 'того', 'потому', 'этого',
  'какой', 'совсем', 'ним', 'здесь', 'этом', 'один', 'почти', 'мой', 'тем', 'чтобы',
  'нее', 'сейчас', 'были', 'куда', 'зачем', 'всех', 'никогда', 'можно', 'при', 'наконец',
  'два', 'об', 'другой', 'хоть', 'после', 'над', 'больше', 'тот', 'через', 'эти', 'нас',
  'про', 'всего', 'них', 'какая', 'много', 'разве', 'три', 'эту', 'моя', 'впрочем',
  'хорошо', 'свою', 'этой', 'перед', 'иногда', 'лучше', 'чуть', 'том', 'нельзя', 'такой',
  'им', 'более', 'всегда', 'конечно', 'всю', 'между', 'тех', 'кто', 'которые', 'который',
  'которая', 'которое', 'которых', 'которым', 'которыми', 'однако', 'воистину',
]);

// Ordered longest-first so suffix stripping is deterministic
const RU_SUFFIXES = [
  'иями', 'ями', 'ами', 'ован', 'еван', 'ивал', 'ывал', 'овал', 'евал',
  'вшего', 'вшему', 'вшими', 'вшего', 'ущего', 'ющего', 'ащего', 'ящего',
  'вшись', 'аться', 'яться', 'иться', 'еться', 'оться', 'уться',
  'ивши', 'ывши', 'вши', 'ившись', 'ывшись',
  'иего', 'ыего', 'оего', 'еего', 'иему', 'ыему', 'оему', 'еему',
  'ими', 'ыми', 'его', 'ого', 'ему', 'ому', 'ее', 'ие', 'ые', 'ое',
  'ей', 'ий', 'ый', 'ой', 'ем', 'им', 'ым', 'ом', 'ех', 'их', 'ых', 'ох',
  'ую', 'юю', 'ая', 'яя', 'ою', 'ею',
  'ите', 'ете', 'ешь', 'ишь', 'ают', 'яют', 'уют', 'ют', 'ат', 'ят',
  'али', 'яли', 'или', 'ели', 'оли', 'ули', 'ала', 'яла', 'ила', 'ела', 'ола',
  'ал', 'ял', 'ил', 'ел', 'ол', 'ул', 'ть', 'ти',
  'ся', 'сь',
  'ов', 'ев', 'ей', 'ам', 'ям', 'ах', 'ях', 'ий', 'ия', 'ие', 'ию', 'ии',
  'а', 'я', 'о', 'е', 'и', 'ы', 'у', 'ю', 'ь', 'й',
];

const STEM_CACHE = new Map<string, string>();

/**
 * Lightweight Russian stemmer that preserves roots >= 3 chars (memoized for speed).
 * Maps e.g. "уверовали" / "уверовал" / "уверовавших" -> "уверов",
 * "молитву" / "молитве" / "молитвы" -> "молитв".
 */
export function stemRussian(word: string): string {
  const cached = STEM_CACHE.get(word);
  if (cached !== undefined) return cached;

  const w = word.toLowerCase().replace(/ё/g, 'е');
  if (w.length <= 3) {
    STEM_CACHE.set(word, w);
    return w;
  }

  let cur = w;
  for (let pass = 0; pass < 2; pass++) {
    let stripped = false;
    for (let i = 0; i < RU_SUFFIXES.length; i++) {
      const suf = RU_SUFFIXES[i];
      if (cur.length - suf.length >= 3 && cur.endsWith(suf)) {
        cur = cur.slice(0, -suf.length);
        stripped = true;
        break;
      }
    }
    if (!stripped) break;
  }
  STEM_CACHE.set(word, cur);
  return cur;
}

// ---------------------------------------------------------------------------
// Curated Semantic / Concept Synonym Groups (Russian + Islamic + Translit)
// ---------------------------------------------------------------------------

const CONCEPT_GROUPS: string[][] = [
  ['вера', 'уверовать', 'уверовали', 'верующий', 'верующие', 'иман', 'мумин', 'правоверный', 'убежденность'],
  ['неверие', 'неверующий', 'неверные', 'кафир', 'куфр', 'безбожник', 'отрицать', 'отвергать'],
  ['лицемер', 'лицемерие', 'мунафик', 'двуличие'],
  ['молитва', 'намаз', 'салят', 'молиться', 'поклон', 'земной поклон', 'суджуд', 'руку'],
  ['пост', 'ураза', 'сыям', 'поститься', 'рамадан'],
  ['милостыня', 'закят', 'садака', 'пожертвование', 'подаяние', 'расходовать'],
  ['паломничество', 'хадж', 'умра', 'кааба', 'мекка', 'заповедный'],
  ['рай', 'сад', 'сады', 'джаннат', 'фирдаус', 'эдем', 'райский', 'благоденствие'],
  ['ад', 'огонь', 'геенна', 'джаханнам', 'пламя', 'пекло', 'преисподняя', 'адский'],
  ['аллах', 'господь', 'бог', 'всевышний', 'творец', 'создатель', 'милостивый', 'милосердный'],
  ['пророк', 'посланник', 'наби', 'расуль', 'пророчество'],
  ['шайтан', 'сатана', 'дьявол', 'иблис', 'искуситель'],
  ['ангел', 'ангелы', 'маляк', 'джибриль', 'гавриил', 'микаиль'],
  ['джинн', 'джинны', 'духи'],
  ['грех', 'грехи', 'проступок', 'злодеяние', 'преступление', 'ослушание', 'беззаконие', 'нечестие'],
  ['покаяние', 'тауба', 'раскаяние', 'прощение', 'прощать', 'прощающий', 'милость', 'магфира'],
  ['терпение', 'сабр', 'стойкость', 'терпеливый', 'терпи', 'выдержка'],
  ['благодарность', 'шукр', 'хвала', 'хамд', 'благодарить', 'восхваление', 'признательность'],
  ['богобоязненность', 'таква', 'богобоязненный', 'праведный', 'благочестие', 'остерегаться'],
  ['единобожие', 'таухид', 'единый', 'единственный'],
  ['многобожие', 'ширк', 'многобожник', 'идол', 'сотоварищ', 'язычник'],
  ['судный', 'воскрешение', 'воскресение', 'ахират', 'последняя жизнь', 'воздаяние', 'расчет', 'час'],
  ['родители', 'мать', 'отец', 'мама', 'папа', 'родитель'],
  ['семья', 'дети', 'ребенок', 'сын', 'дочь', 'потомство'],
  ['сирота', 'сироты', 'бедняк', 'нищий', 'нуждающийся', 'путник', 'обездоленный'],
  ['брак', 'жена', 'муж', 'супруг', 'супруга', 'никах', 'развод'],
  ['ростовщичество', 'риба', 'процент', 'торговля', 'долг', 'сделка'],
  ['справедливость', 'честность', 'истина', 'правда', 'весы', 'мерило'],
  ['ложь', 'лжец', 'клевета', 'обман', 'обманывать'],
  ['знание', 'мудрость', 'разум', 'размышлять', 'знамение', 'знамения', 'обладающие разумом'],
  ['сердце', 'сердца', 'душа', 'дух', 'нафс', 'грудь'],
  ['смерть', 'умереть', 'умирать', 'могила', 'жизнь', 'оживлять'],
  ['вода', 'дождь', 'река', 'реки', 'море', 'источник', 'облако', 'тучи'],
  ['небо', 'небеса', 'земля', 'солнце', 'луна', 'звезды', 'ночь', 'день', 'свет', 'мрак', 'тьма'],
  ['коран', 'писание', 'книга', 'откровение', 'тора', 'таурат', 'евангелие', 'инджиль', 'псалтырь', 'забур'],
  ['муса', 'моисей', 'фараон', 'фираун', 'харун', 'аарон'],
  ['иса', 'иисус', 'мессия', 'масих', 'марьям', 'мария'],
  ['ибрахим', 'авраам', 'исмаил', 'исхак'],
  ['юсуф', 'иосиф', 'якуб', 'иаков'],
  ['нух', 'ной', 'ковчег', 'потоп'],
  ['сулейман', 'соломон', 'дауд', 'давид'],
  ['адам', 'хавва', 'ева'],
  ['мухаммад', 'ахмад'],
  ['лут', 'лот'],
  ['юнус', 'иона', 'кит'],
  ['айюб', 'иов'],
  ['закария', 'захария', 'яхья', 'иоанн'],
  ['дуа', 'мольба', 'взывать', 'воззвать', 'просить'],
  ['зикр', 'поминание', 'поминать', 'вспоминать'],
  ['таваккуль', 'упование', 'уповать', 'полагаться'],
  ['ризк', 'удел', 'пропитание', 'богатство', 'имущество', 'добро'],
  ['испытание', 'искушение', 'фитна', 'беда', 'несчастье', 'горе'],
  ['сражение', 'джихад', 'борьба', 'усердие', 'мир', 'перемирие'],
  ['вино', 'опьяняющее', 'азартные', 'свинина', 'запретное', 'харам', 'халяль', 'дозволенное'],
  ['добро', 'благо', 'благодеяние', 'праведное', 'доброе'],
  ['зло', 'вред', 'порча', 'нечестие', 'несправедливость'],
  ['награда', 'вознаграждение', 'милость', 'щедрость'],
  ['наказание', 'мучение', 'кара', 'страдание', 'мучительные'],
  ['прямой путь', 'наставление', 'руководство', 'хидаят', 'заблуждение'],
];

// Map from stemmed term -> Set of sibling stemmed terms
const SYNONYM_STEM_MAP = new Map<string, Set<string>>();
for (const group of CONCEPT_GROUPS) {
  const stems = group
    .flatMap((phrase) => normalizeRussian(phrase).split(' '))
    .filter((w) => w.length >= 2 && !RU_STOP_WORDS.has(w))
    .map(stemRussian);
  const unique = Array.from(new Set(stems));
  for (const st of unique) {
    let bucket = SYNONYM_STEM_MAP.get(st);
    if (!bucket) {
      bucket = new Set();
      SYNONYM_STEM_MAP.set(st, bucket);
    }
    for (const other of unique) {
      if (other !== st) bucket.add(other);
    }
  }
}

function getSemanticExpansions(stem: string): string[] {
  const direct = SYNONYM_STEM_MAP.get(stem);
  if (direct) return Array.from(direct);
  // Prefix fallback for partial words >= 4 chars (e.g. "молит" -> "молитв" -> "намаз")
  if (stem.length >= 4) {
    for (const [key, set] of SYNONYM_STEM_MAP) {
      if (key.startsWith(stem) || stem.startsWith(key)) {
        return Array.from(set);
      }
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// Index Builder (runs once lazily, ~30ms for all 6,236 ayahs)
// ---------------------------------------------------------------------------

function addPosting(map: Map<string, number[]>, token: string, docId: number) {
  if (!token) return;
  let list = map.get(token);
  if (!list) {
    list = [docId];
    map.set(token, list);
  } else if (list[list.length - 1] !== docId) {
    list.push(docId);
  }
}

export function buildQuranSearchIndex(
  pages: PageVerse[][],
  translation: Record<string, string> | null,
  tafsir: Record<string, string> | null
): QuranSearchIndex {
  const verses: IndexedVerse[] = [];
  const byKey = new Map<string, IndexedVerse>();
  const arWordMap = new Map<string, number[]>();
  const ruStemMap = new Map<string, number[]>();
  const tafsirStemMap = new Map<string, number[]>();

  let idx = 0;
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageNum = pIdx + 1;
    for (const v of pages[pIdx]) {
      const key = `${v.s}:${v.a}`;
      const textRu = translation?.[key] ?? '';
      const tafsirText = tafsir?.[key] ?? '';
      const arNorm = normalizeArabic(v.t, false);
      const arExpanded = normalizeArabic(v.t, true);
      const ruNorm = normalizeRussian(textRu);

      const entry: IndexedVerse = {
        idx,
        s: v.s,
        a: v.a,
        j: v.j,
        page: pageNum,
        key,
        textAr: v.t,
        arNorm,
        arExpanded,
        textRu,
        ruNorm,
        tafsirText,
      };
      verses.push(entry);
      byKey.set(key, entry);

      // Index Arabic tokens (both base and dagger-alef-expanded, plus without leading "ال")
      const arTokens = new Set<string>();
      for (const w of arNorm.split(' ')) {
        if (w.length >= 2) {
          arTokens.add(w);
          if (w.startsWith('ال') && w.length >= 4) arTokens.add(w.slice(2));
        }
      }
      for (const w of arExpanded.split(' ')) {
        if (w.length >= 2) {
          arTokens.add(w);
          if (w.startsWith('ال') && w.length >= 4) arTokens.add(w.slice(2));
        }
      }
      for (const tok of arTokens) {
        addPosting(arWordMap, tok, idx);
      }

      // Index Russian translation stems
      if (ruNorm) {
        const seen = new Set<string>();
        for (const w of ruNorm.split(' ')) {
          if (w.length < 2 || RU_STOP_WORDS.has(w)) continue;
          const st = stemRussian(w);
          if (st.length >= 2 && !seen.has(st)) {
            seen.add(st);
            addPosting(ruStemMap, st, idx);
          }
        }
      }

      // Index Tafsir As-Saadi stems (for semantic/topic search)
      if (tafsirText) {
        const tNorm = normalizeRussian(tafsirText);
        const seen = new Set<string>();
        for (const w of tNorm.split(' ')) {
          if (w.length < 3 || RU_STOP_WORDS.has(w)) continue;
          const st = stemRussian(w);
          if (st.length >= 3 && !seen.has(st)) {
            seen.add(st);
            addPosting(tafsirStemMap, st, idx);
          }
        }
      }

      idx++;
    }
  }

  return {
    verses,
    byKey,
    arWordMap,
    ruStemMap,
    tafsirStemMap,
    ruUniqueStems: Array.from(ruStemMap.keys()),
  };
}

/**
 * Non-blocking chunked index builder so UI animations never drop frames.
 * First builds Arabic + Russian translation in small time-sliced chunks,
 * then enriches with Tafsir As-Saadi in background chunks.
 */
export async function buildQuranSearchIndexAsync(
  pages: PageVerse[][],
  translation: Record<string, string> | null,
  tafsir: Record<string, string> | null,
  onReady?: (idx: QuranSearchIndex) => void
): Promise<QuranSearchIndex> {
  const verses: IndexedVerse[] = [];
  const byKey = new Map<string, IndexedVerse>();
  const arWordMap = new Map<string, number[]>();
  const ruStemMap = new Map<string, number[]>();
  const tafsirStemMap = new Map<string, number[]>();

  let idx = 0;
  let sliceStart = performance.now();
  const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageNum = pIdx + 1;
    for (const v of pages[pIdx]) {
      const key = `${v.s}:${v.a}`;
      const textRu = translation?.[key] ?? '';
      const tafsirText = tafsir?.[key] ?? '';
      const arNorm = normalizeArabic(v.t, false);
      const arExpanded = normalizeArabic(v.t, true);
      const ruNorm = normalizeRussian(textRu);

      const entry: IndexedVerse = {
        idx,
        s: v.s,
        a: v.a,
        j: v.j,
        page: pageNum,
        key,
        textAr: v.t,
        arNorm,
        arExpanded,
        textRu,
        ruNorm,
        tafsirText,
      };
      verses.push(entry);
      byKey.set(key, entry);

      for (const w of arNorm.split(' ')) {
        if (w.length >= 2) {
          addPosting(arWordMap, w, idx);
          if (w.startsWith('ال') && w.length >= 4) addPosting(arWordMap, w.slice(2), idx);
        }
      }
      for (const w of arExpanded.split(' ')) {
        if (w.length >= 2) {
          addPosting(arWordMap, w, idx);
          if (w.startsWith('ال') && w.length >= 4) addPosting(arWordMap, w.slice(2), idx);
        }
      }

      if (ruNorm) {
        for (const w of ruNorm.split(' ')) {
          if (w.length < 2 || RU_STOP_WORDS.has(w)) continue;
          const st = stemRussian(w);
          if (st.length >= 2) addPosting(ruStemMap, st, idx);
        }
      }
      idx++;
    }

    if (performance.now() - sliceStart > 12) {
      await yieldFrame();
      sliceStart = performance.now();
    }
  }

  const index: QuranSearchIndex = {
    verses,
    byKey,
    arWordMap,
    ruStemMap,
    tafsirStemMap,
    ruUniqueStems: Array.from(ruStemMap.keys()),
  };
  onReady?.(index);

  // Enrich with Tafsir As-Saadi in non-blocking slices
  if (tafsir) {
    sliceStart = performance.now();
    for (let i = 0; i < verses.length; i++) {
      const tafsirText = verses[i].tafsirText;
      if (tafsirText) {
        const tNorm = normalizeRussian(tafsirText);
        for (const w of tNorm.split(' ')) {
          if (w.length < 3 || RU_STOP_WORDS.has(w)) continue;
          const st = stemRussian(w);
          if (st.length >= 3) addPosting(tafsirStemMap, st, i);
        }
      }
      if ((i & 63) === 63 && performance.now() - sliceStart > 10) {
        await yieldFrame();
        sliceStart = performance.now();
      }
    }
  }

  return index;
}

// ---------------------------------------------------------------------------
// Fuzzy edit distance (max 1 edit for typo tolerance)
// ---------------------------------------------------------------------------

function withinEditDistance1(a: string, b: string): boolean {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  if (a === b) return true;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (la > lb) {
        i++;
      } else if (lb > la) {
        j++;
      } else {
        i++;
        j++;
      }
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Centered Snippet Builder
// ---------------------------------------------------------------------------

function buildCenteredSnippet(text: string, terms: string[], maxLen = 104): string {
  if (!text) return '';
  if (text.length <= maxLen) return text;

  const lower = text.toLowerCase().replace(/ё/g, 'е');
  let bestPos = -1;
  for (const t of terms) {
    if (t.length < 2) continue;
    const pos = lower.indexOf(t);
    if (pos !== -1 && (bestPos === -1 || pos < bestPos)) {
      bestPos = pos;
    }
  }

  if (bestPos === -1 || bestPos < maxLen * 0.55) {
    return text.slice(0, maxLen).trimEnd() + '…';
  }

  let start = Math.max(0, bestPos - Math.floor(maxLen * 0.35));
  if (start > 0) {
    const space = text.indexOf(' ', start);
    if (space !== -1 && space < bestPos) start = space + 1;
  }
  let end = Math.min(text.length, start + maxLen);
  if (end < text.length) {
    const lastSpace = text.lastIndexOf(' ', end);
    if (lastSpace > start + 20) end = lastSpace;
  }

  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return prefix + text.slice(start, end).trim() + suffix;
}

// ---------------------------------------------------------------------------
// Main Query Function
// ---------------------------------------------------------------------------

export function searchQuran(
  rawQuery: string,
  meta: MetaData,
  index: QuranSearchIndex
): SearchResultItem[] {
  const q = rawQuery.trim();
  if (!q) {
    const kursi = index.byKey.get('2:255');
    return [
      {
        id: 'quick-kursi',
        kind: 'ayah',
        title: 'Аят 2:255 — «Аль-Бакара»',
        subtitle: 'Аят аль-Курси · стр. 42',
        page: 42,
        ayah: kursi ? { s: 2, a: 255, text: kursi.textAr } : undefined,
      },
      {
        id: 'quick-kahf',
        kind: 'surah',
        title: 'Сура «Аль-Кахф»',
        subtitle: '18 · Пещера · стр. 293',
        page: meta.surahs[17]?.pages[0] ?? 293,
      },
      {
        id: 'quick-yasin',
        kind: 'surah',
        title: 'Сура «Я Син»',
        subtitle: '36 · Йа Син · стр. 440',
        page: meta.surahs[35]?.pages[0] ?? 440,
      },
      {
        id: 'quick-mulk',
        kind: 'surah',
        title: 'Сура «Аль-Мульк»',
        subtitle: '67 · Власть · стр. 562',
        page: meta.surahs[66]?.pages[0] ?? 562,
      },
    ];
  }

  const results: SearchResultItem[] = [];

  // 1. Direct verse jump: "2:255", "2 255", "2.255"
  const verseMatch = q.match(/^(\d{1,3})\s*[:.\s]\s*(\d{1,3})$/);
  if (verseMatch) {
    const s = Number(verseMatch[1]);
    const a = Number(verseMatch[2]);
    const surah = meta.surahs[s - 1];
    const found = index.byKey.get(`${s}:${a}`);
    if (surah && found) {
      results.push({
        id: `v-${s}-${a}`,
        kind: 'jump',
        title: `Аят ${s}:${a} — «${surah.nameRu}»`,
        subtitle: found.textRu ? buildCenteredSnippet(found.textRu, [], 96) : `Страница ${found.page}`,
        badge: `стр. ${found.page}`,
        page: found.page,
        ayah: { s, a, text: found.textAr },
      });
    }
  }

  // 2. Direct page / surah / juz number jump (also handles "стр 50", "джуз 30", "сура 18")
  const explicitPage = q.match(/^(?:стр\.?|страница|page|p)\s*(\d{1,3})$/i);
  const explicitJuz = q.match(/^(?:джуз|juz|j)\s*(\d{1,2})$/i);
  const explicitSurah = q.match(/^(?:сура|surah|s)\s*(\d{1,3})$/i);
  const plainNum = q.match(/^(\d{1,3})$/);

  const pageNum = explicitPage ? Number(explicitPage[1]) : plainNum ? Number(plainNum[1]) : 0;
  if (pageNum >= 1 && pageNum <= 604) {
    const firstVerse = index.verses.find((v) => v.page === pageNum);
    const surah = firstVerse ? meta.surahs[firstVerse.s - 1] : null;
    results.push({
      id: `p-${pageNum}`,
      kind: 'jump',
      title: `Страница ${pageNum}`,
      subtitle: surah ? `${surah.nameRu} · джуз ${firstVerse?.j ?? 1}` : 'Перейти на страницу',
      page: pageNum,
    });
  }

  const surahNum = explicitSurah ? Number(explicitSurah[1]) : plainNum ? Number(plainNum[1]) : 0;
  if (surahNum >= 1 && surahNum <= 114) {
    const surah = meta.surahs[surahNum - 1];
    results.push({
      id: `s-num-${surahNum}`,
      kind: 'surah',
      title: `Сура ${surahNum}. ${surah.nameRu}`,
      subtitle: `${surah.meaningRu} · ${surah.versesCount} аятов · стр. ${surah.pages[0]}`,
      page: surah.pages[0],
    });
  }

  const juzNum = explicitJuz ? Number(explicitJuz[1]) : plainNum ? Number(plainNum[1]) : 0;
  if (juzNum >= 1 && juzNum <= 30) {
    const juz = meta.juzs[juzNum - 1];
    results.push({
      id: `j-num-${juzNum}`,
      kind: 'jump',
      title: `Джуз ${juzNum}`,
      subtitle: `С суры «${juz.surahNameRu}» · стр. ${juz.startPage}`,
      page: juz.startPage,
    });
  }

  if (plainNum || explicitPage || explicitJuz || explicitSurah || verseMatch) {
    return results.slice(0, 12);
  }

  const isArabicQuery = hasArabic(q);
  const qRuNorm = normalizeRussian(q);
  const qArNorm = isArabicQuery ? normalizeArabic(q, false) : '';
  const qArExpanded = isArabicQuery ? normalizeArabic(q, true) : '';

  // 3. Surah name / meaning match (Russian, English, Arabic normalized)
  const matchedSurahs: Surah[] = [];
  if (isArabicQuery && qArNorm.length >= 2) {
    for (const s of meta.surahs) {
      const sAr = normalizeArabic(s.nameAr, false);
      const sArExp = normalizeArabic(s.nameAr, true);
      if (sAr.includes(qArNorm) || sArExp.includes(qArExpanded)) {
        matchedSurahs.push(s);
      }
    }
  } else if (qRuNorm.length >= 2) {
    const matchesField = (field: string): boolean => {
      if (qRuNorm.length >= 4) return field.includes(qRuNorm);
      // For short queries (e.g. "рай", "ад", "нух"), require word-start match so "рай" doesn't match "курайш"
      return field.split(/[\s-]+/).some((w) => w.startsWith(qRuNorm));
    };
    for (const s of meta.surahs) {
      const nameRu = normalizeRussian(s.nameRu);
      const meaningRu = normalizeRussian(s.meaningRu);
      const nameEn = s.nameEn.toLowerCase();
      const bareRu = nameRu.replace(/^(аль|ан|аш|ар|ас|ат|аз|ад)-/, '');
      if (
        matchesField(nameRu) ||
        matchesField(bareRu) ||
        matchesField(meaningRu) ||
        matchesField(nameEn)
      ) {
        matchedSurahs.push(s);
      }
    }
  }

  for (const s of matchedSurahs.slice(0, 4)) {
    results.push({
      id: `s-${s.id}`,
      kind: 'surah',
      title: `Сура «${s.nameRu}»`,
      subtitle: `${s.id} · ${s.meaningRu} · стр. ${s.pages[0]}`,
      arabicSnippet: isArabicQuery ? s.nameAr : undefined,
      page: s.pages[0],
    });
  }

  // 4. Full-text indexed Ayah search (Arabic or Russian + Semantic + Tafsir)
  interface ScoredDoc {
    docId: number;
    score: number;
    directHits: number;
    semanticHits: number;
    tafsirHits: number;
    matchedTerms: Set<string>;
  }

  const scores = new Map<number, ScoredDoc>();
  const getOrCreate = (docId: number): ScoredDoc => {
    let entry = scores.get(docId);
    if (!entry) {
      entry = {
        docId,
        score: 0,
        directHits: 0,
        semanticHits: 0,
        tafsirHits: 0,
        matchedTerms: new Set(),
      };
      scores.set(docId, entry);
    }
    return entry;
  };

  if (isArabicQuery) {
    const tokens = Array.from(
      new Set(
        [...qArNorm.split(' '), ...qArExpanded.split(' ')].filter((w) => w.length >= 2)
      )
    );
    const bareTokens = tokens.map((t) => (t.startsWith('ال') && t.length >= 4 ? t.slice(2) : t));
    const uniqueTokens = Array.from(new Set([...tokens, ...bareTokens]));

    if (uniqueTokens.length > 0) {
      // Exact token + prefix lookup in inverted Arabic index
      for (const tok of uniqueTokens) {
        const exact = index.arWordMap.get(tok);
        if (exact) {
          for (const docId of exact) {
            const d = getOrCreate(docId);
            d.score += 24;
            d.directHits++;
            d.matchedTerms.add(tok);
          }
        }
        // Prefix scan for partial typing (e.g. "الرحم" -> "الرحمن")
        if (tok.length >= 3) {
          for (const [word, docs] of index.arWordMap) {
            if (word !== tok && word.startsWith(tok)) {
              for (const docId of docs) {
                const d = getOrCreate(docId);
                d.score += 12;
                d.directHits++;
                d.matchedTerms.add(word);
              }
            }
          }
        }
      }

      // Exact phrase boost in normalized Arabic
      for (const d of scores.values()) {
        const v = index.verses[d.docId];
        if (
          (qArNorm.length >= 3 && v.arNorm.includes(qArNorm)) ||
          (qArExpanded.length >= 3 && v.arExpanded.includes(qArExpanded))
        ) {
          d.score += 55;
        }
      }
    }
  } else if (qRuNorm.length >= 2) {
    const rawWords = qRuNorm.split(' ').filter((w) => w.length >= 2);
    const contentWords = rawWords.filter((w) => !RU_STOP_WORDS.has(w));
    const queryWords = contentWords.length > 0 ? contentWords : rawWords;
    const queryStems = Array.from(new Set(queryWords.map(stemRussian)));

    for (let wi = 0; wi < queryStems.length; wi++) {
      const stem = queryStems[wi];
      const rawWord = queryWords[wi] ?? stem;

      // 4a. Exact stem match in Russian translation
      const directDocs = index.ruStemMap.get(stem);
      if (directDocs) {
        for (const docId of directDocs) {
          const d = getOrCreate(docId);
          d.score += 24;
          d.directHits++;
          d.matchedTerms.add(stem);
        }
      }

      // 4b. Prefix stem match (great while typing, e.g. "милосер" -> "милосердн")
      if (stem.length >= 3) {
        let prefixMatches = 0;
        for (const idxStem of index.ruUniqueStems) {
          if (idxStem !== stem && idxStem.startsWith(stem)) {
            const docs = index.ruStemMap.get(idxStem)!;
            for (const docId of docs) {
              const d = getOrCreate(docId);
              d.score += 14;
              d.directHits++;
              d.matchedTerms.add(idxStem);
            }
            prefixMatches++;
            if (prefixMatches >= 12) break;
          }
        }
      }

      // 4c. Typo tolerance (1-edit distance) if direct hits are sparse
      if (rawWord.length >= 5 && (!directDocs || directDocs.length < 5)) {
        let fuzzyMatches = 0;
        for (const idxStem of index.ruUniqueStems) {
          if (
            idxStem.length >= 4 &&
            idxStem[0] === stem[0] &&
            idxStem !== stem &&
            !idxStem.startsWith(stem) &&
            withinEditDistance1(stem, idxStem)
          ) {
            const docs = index.ruStemMap.get(idxStem)!;
            for (const docId of docs) {
              const d = getOrCreate(docId);
              d.score += 10;
              d.directHits++;
              d.matchedTerms.add(idxStem);
            }
            fuzzyMatches++;
            if (fuzzyMatches >= 6) break;
          }
        }
      }

      // 4d. Semantic / synonym expansion in Russian translation
      const synonyms = getSemanticExpansions(stem);
      for (const synStem of synonyms) {
        const synDocs = index.ruStemMap.get(synStem);
        if (synDocs) {
          for (const docId of synDocs) {
            const d = getOrCreate(docId);
            d.score += 9;
            d.semanticHits++;
            d.matchedTerms.add(synStem);
          }
        }
      }

      // 4e. Tafsir As-Saadi conceptual match (lower weight, helps find ayahs by meaning)
      if (stem.length >= 4) {
        const tafsirDocs = index.tafsirStemMap.get(stem);
        if (tafsirDocs) {
          for (const docId of tafsirDocs) {
            const d = getOrCreate(docId);
            d.score += 4;
            d.tafsirHits++;
          }
        }
      }
    }

    // Phrase & multi-term synergy bonus
    for (const d of scores.values()) {
      const v = index.verses[d.docId];
      if (queryWords.length >= 2 && d.directHits >= queryWords.length) {
        d.score += 22;
      }
      if (qRuNorm.length >= 4 && v.ruNorm.includes(qRuNorm)) {
        d.score += 45;
      }
    }
  }

  // Sort by descending score, then Quranic order (surah, ayah)
  const ranked = Array.from(scores.values())
    .filter((d) => d.score >= 8)
    .sort((a, b) => b.score - a.score || a.docId - b.docId)
    .slice(0, 32);

  for (const d of ranked) {
    const v = index.verses[d.docId];
    const surah = meta.surahs[v.s - 1];
    const terms = Array.from(d.matchedTerms);

    let badge: string | undefined;
    if (!isArabicQuery && d.directHits === 0) {
      if (d.semanticHits > 0) badge = 'по смыслу';
      else if (d.tafsirHits > 0) badge = 'тафсир';
    }

    const subtitle =
      !isArabicQuery && d.directHits === 0 && d.semanticHits === 0 && d.tafsirHits > 0 && v.tafsirText
        ? buildCenteredSnippet(v.tafsirText, [qRuNorm, ...terms], 108)
        : buildCenteredSnippet(v.textRu, [qRuNorm, ...terms], 108);

    results.push({
      id: `a-${v.key}`,
      kind: 'ayah',
      title: `${surah.nameRu} ${v.key}`,
      subtitle,
      arabicSnippet: isArabicQuery ? v.textAr : undefined,
      badge,
      highlightTerms: isArabicQuery ? undefined : [qRuNorm, ...terms],
      page: v.page,
      ayah: { s: v.s, a: v.a, text: v.textAr },
    });
  }

  return results.slice(0, 36);
}
