/**
 * Fetches offline Quran data (Medina Mushaf 604 pages, Uthmani script,
 * Elmir Kuliev Russian translation) from Quran.com public API v4
 * and writes compact JSON files into public/data/.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const API = 'https://api.quran.com/api/v4';
const OUT_DIR = join(process.cwd(), 'public', 'data');

// Authentic Russian surah names (standard Russian Mushaf transliteration)
const SURAH_NAMES_RU: Record<number, [string, string]> = {
  1: ['Аль-Фатиха', 'Открывающая'],
  2: ['Аль-Бакара', 'Корова'],
  3: ['Али Имран', 'Семейство Имрана'],
  4: ['Ан-Ниса', 'Женщины'],
  5: ['Аль-Маида', 'Трапеза'],
  6: ['Аль-Анам', 'Скот'],
  7: ['Аль-Араф', 'Ограды'],
  8: ['Аль-Анфаль', 'Трофеи'],
  9: ['Ат-Тауба', 'Покаяние'],
  10: ['Юнус', 'Йунус'],
  11: ['Худ', 'Худ'],
  12: ['Юсуф', 'Йусуф'],
  13: ['Ар-Рад', 'Гром'],
  14: ['Ибрахим', 'Ибрахим'],
  15: ['Аль-Хиджр', 'Хиджр'],
  16: ['Ан-Нахль', 'Пчёлы'],
  17: ['Аль-Исра', 'Ночной перенос'],
  18: ['Аль-Кахф', 'Пещера'],
  19: ['Марьям', 'Марьям'],
  20: ['Та Ха', 'Та Ха'],
  21: ['Аль-Анбия', 'Пророки'],
  22: ['Аль-Хадж', 'Паломничество'],
  23: ['Аль-Муминун', 'Верующие'],
  24: ['Ан-Нур', 'Свет'],
  25: ['Аль-Фуркан', 'Различение'],
  26: ['Аш-Шуара', 'Поэты'],
  27: ['Ан-Намль', 'Муравьи'],
  28: ['Аль-Касас', 'Рассказ'],
  29: ['Аль-Анкабут', 'Паук'],
  30: ['Ар-Рум', 'Римляне'],
  31: ['Лукман', 'Лукман'],
  32: ['Ас-Саджда', 'Земной поклон'],
  33: ['Аль-Ахзаб', 'Союзники'],
  34: ['Саба', 'Сава'],
  35: ['Фатыр', 'Творец'],
  36: ['Я Син', 'Йа Син'],
  37: ['Ас-Саффат', 'Выстроившиеся в ряды'],
  38: ['Сад', 'Сад'],
  39: ['Аз-Зумар', 'Толпы'],
  40: ['Гафир', 'Прощающий'],
  41: ['Фуссылят', 'Разъяснены'],
  42: ['Аш-Шура', 'Совет'],
  43: ['Аз-Зухруф', 'Украшения'],
  44: ['Ад-Духан', 'Дым'],
  45: ['Аль-Джасия', 'Коленопреклонённые'],
  46: ['Аль-Ахкаф', 'Барханы'],
  47: ['Мухаммад', 'Мухаммад'],
  48: ['Аль-Фатх', 'Победа'],
  49: ['Аль-Худжурат', 'Комнаты'],
  50: ['Каф', 'Каф'],
  51: ['Аз-Зарият', 'Рассеивающие прах'],
  52: ['Ат-Тур', 'Гора'],
  53: ['Ан-Наджм', 'Звезда'],
  54: ['Аль-Камар', 'Месяц'],
  55: ['Ар-Рахман', 'Милостивый'],
  56: ['Аль-Вакиа', 'Событие'],
  57: ['Аль-Хадид', 'Железо'],
  58: ['Аль-Муджадиля', 'Препирающаяся'],
  59: ['Аль-Хашр', 'Сбор'],
  60: ['Аль-Мумтахана', 'Испытуемая'],
  61: ['Ас-Сафф', 'Ряды'],
  62: ['Аль-Джумуа', 'Собрание'],
  63: ['Аль-Мунафикун', 'Лицемеры'],
  64: ['Ат-Тагабун', 'Взаимное обделение'],
  65: ['Ат-Таляк', 'Развод'],
  66: ['Ат-Тахрим', 'Запрещение'],
  67: ['Аль-Мульк', 'Власть'],
  68: ['Аль-Калям', 'Письменная трость'],
  69: ['Аль-Хакка', 'Неминуемое'],
  70: ['Аль-Мааридж', 'Ступени'],
  71: ['Нух', 'Нух'],
  72: ['Аль-Джинн', 'Джинны'],
  73: ['Аль-Муззаммиль', 'Закутавшийся'],
  74: ['Аль-Муддассир', 'Завернувшийся'],
  75: ['Аль-Кияма', 'Воскресение'],
  76: ['Аль-Инсан', 'Человек'],
  77: ['Аль-Мурсалят', 'Посылаемые'],
  78: ['Ан-Наба', 'Весть'],
  79: ['Ан-Назиат', 'Исторгающие'],
  80: ['Абаса', 'Нахмурился'],
  81: ['Ат-Таквир', 'Скручивание'],
  82: ['Аль-Инфитар', 'Раскалывание'],
  83: ['Аль-Мутаффифин', 'Обвешивающие'],
  84: ['Аль-Иншикак', 'Разверзнется'],
  85: ['Аль-Бурудж', 'Созвездия зодиака'],
  86: ['Ат-Тарик', 'Ночной путник'],
  87: ['Аль-Аля', 'Всевышний'],
  88: ['Аль-Гашия', 'Покрывающее'],
  89: ['Аль-Фаджр', 'Заря'],
  90: ['Аль-Баляд', 'Город'],
  91: ['Аш-Шамс', 'Солнце'],
  92: ['Аль-Ляйль', 'Ночь'],
  93: ['Ад-Духа', 'Утро'],
  94: ['Аш-Шарх', 'Раскрытие'],
  95: ['Ат-Тин', 'Смоковница'],
  96: ['Аль-Аляк', 'Сгусток'],
  97: ['Аль-Кадр', 'Предопределение'],
  98: ['Аль-Баййина', 'Ясное знамение'],
  99: ['Аз-Зальзаля', 'Сотрясение'],
  100: ['Аль-Адият', 'Скачущие'],
  101: ['Аль-Кариа', 'Великое бедствие'],
  102: ['Ат-Такасур', 'Страсть к приумножению'],
  103: ['Аль-Аср', 'Предвечернее время'],
  104: ['Аль-Хумаза', 'Хулитель'],
  105: ['Аль-Филь', 'Слон'],
  106: ['Курайш', 'Курайшиты'],
  107: ['Аль-Маун', 'Мелочь'],
  108: ['Аль-Каусар', 'Изобилие'],
  109: ['Аль-Кафирун', 'Неверующие'],
  110: ['Ан-Наср', 'Помощь'],
  111: ['Аль-Масад', 'Пальмовые волокна'],
  112: ['Аль-Ихляс', 'Очищение веры'],
  113: ['Аль-Фаляк', 'Рассвет'],
  114: ['Ан-Нас', 'Люди'],
};

async function fetchJson<T>(url: string): Promise<T> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return (await res.json()) as T;
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, attempt * 600));
    }
  }
  throw new Error('unreachable');
}

function cleanTranslation(html: string): string {
  return html
    .replace(/<sup[^>]*>.*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  console.log('1/4 Fetching chapters...');
  const chaptersRes = await fetchJson<{ chapters: any[] }>(`${API}/chapters?language=ru`);
  const surahs = chaptersRes.chapters.map((c) => {
    const ru = SURAH_NAMES_RU[c.id];
    return {
      id: c.id as number,
      nameAr: c.name_arabic as string,
      nameEn: c.name_simple as string,
      nameRu: ru ? ru[0] : (c.name_simple as string),
      meaningRu: ru ? ru[1] : (c.translated_name?.name ?? ''),
      versesCount: c.verses_count as number,
      revelationPlace: c.revelation_place as 'makkah' | 'madinah',
      bismillahPre: Boolean(c.bismillah_pre),
      pages: c.pages as [number, number],
    };
  });

  console.log('2/4 Fetching all 6236 Uthmani ayahs...');
  const uthmaniRes = await fetchJson<{ verses: { verse_key: string; text_uthmani: string }[] }>(
    `${API}/quran/verses/uthmani`
  );
  const uthmaniMap = new Map<string, string>();
  for (const v of uthmaniRes.verses) {
    uthmaniMap.set(v.verse_key, v.text_uthmani);
  }

  console.log('3/4 Fetching Russian translation (Elmir Kuliev, id=45)...');
  const transRes = await fetchJson<{ translations: { resource_id: number; text: string }[] }>(
    `${API}/quran/translations/45`
  );
  // translations array aligns 1:1 with uthmaniRes.verses order (1:1 .. 114:6)
  const translationRu: Record<string, string> = {};
  uthmaniRes.verses.forEach((v, idx) => {
    const raw = transRes.translations[idx]?.text ?? '';
    translationRu[v.verse_key] = cleanTranslation(raw);
  });

  console.log('4/4 Fetching Medina Mushaf 604 page mappings...');
  // Fetch per-chapter verse metadata (page_number, juz_number, hizb_number) in small concurrent batches
  type VerseMeta = {
    s: number;
    a: number;
    j: number;
    h: number;
    t: string;
  };
  const pages: Record<number, VerseMeta[]> = {};
  for (let p = 1; p <= 604; p++) pages[p] = [];

  const juzStart = new Map<number, { page: number; key: string; surahId: number }>();
  const hizbStart = new Map<number, { page: number; key: string; surahId: number; juz: number }>();

  const BATCH = 12;
  for (let start = 1; start <= 114; start += BATCH) {
    const batchIds = Array.from({ length: Math.min(BATCH, 115 - start) }, (_, i) => start + i);
    const results = await Promise.all(
      batchIds.map(async (chapterId) => {
        const verses: any[] = [];
        let page = 1;
        while (true) {
          const data = await fetchJson<{
            verses: any[];
            pagination: { next_page: number | null };
          }>(`${API}/verses/by_chapter/${chapterId}?per_page=50&page=${page}`);
          verses.push(...data.verses);
          if (!data.pagination.next_page) break;
          page = data.pagination.next_page;
        }
        return { chapterId, verses };
      })
    );

    for (const { chapterId, verses } of results) {
      for (const v of verses) {
        const pageNum: number = v.page_number;
        const juzNum: number = v.juz_number;
        const hizbNum: number = v.hizb_number;
        const key: string = v.verse_key;
        const ayahNum = Number(key.split(':')[1]);

        pages[pageNum].push({
          s: chapterId,
          a: ayahNum,
          j: juzNum,
          h: hizbNum,
          t: uthmaniMap.get(key) ?? '',
        });

        if (!juzStart.has(juzNum)) {
          juzStart.set(juzNum, { page: pageNum, key, surahId: chapterId });
        }
        if (!hizbStart.has(hizbNum)) {
          hizbStart.set(hizbNum, { page: pageNum, key, surahId: chapterId, juz: juzNum });
        }
      }
    }
    process.stdout.write(`  chapters ${start}..${Math.min(114, start + BATCH - 1)} done\n`);
  }

  const juzs = Array.from({ length: 30 }, (_, i) => {
    const id = i + 1;
    const info = juzStart.get(id)!;
    const surah = surahs[info.surahId - 1];
    return {
      id,
      startPage: info.page,
      firstVerseKey: info.key,
      surahId: info.surahId,
      surahNameRu: surah.nameRu,
    };
  });

  const hizbs = Array.from({ length: 60 }, (_, i) => {
    const id = i + 1;
    const info = hizbStart.get(id)!;
    const surah = surahs[info.surahId - 1];
    return {
      id,
      juz: info.juz,
      startPage: info.page,
      firstVerseKey: info.key,
      surahId: info.surahId,
      surahNameRu: surah.nameRu,
    };
  });

  // Pack pages as 1-indexed array (index 0 unused or pages[0] = page 1)
  const pagesArray = Array.from({ length: 604 }, (_, i) => pages[i + 1]);

  await writeFile(join(OUT_DIR, 'meta.json'), JSON.stringify({ surahs, juzs, hizbs }));
  await writeFile(join(OUT_DIR, 'pages-uthmani.json'), JSON.stringify(pagesArray));
  await writeFile(join(OUT_DIR, 'translation-ru.json'), JSON.stringify(translationRu));

  console.log('Done! Wrote meta.json, pages-uthmani.json, translation-ru.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
