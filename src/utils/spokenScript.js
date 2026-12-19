/**
 * Conversational Spoken Hindi Script Normalizer (`src/utils/spokenScript.js`).
 *
 * Strips raw UI syntax/symbols and converts numbers/metric units into natural,
 * warm spoken Hindi Devanagari phrasing — like a friendly Indian YouTube cooking creator —
 * while keeping crisp visual numbers/units completely separate in on-screen subtitles!
 */

const HINDI_ONES = {
  0: 'शून्य',
  1: 'एक',
  2: 'दो',
  3: 'तीन',
  4: 'चार',
  5: 'पाँच',
  6: 'छह',
  7: 'सात',
  8: 'आठ',
  9: 'नौ',
  10: 'दस',
  12: 'बारह',
  15: 'पंद्रह',
  20: 'बीस',
  25: 'पच्चीस',
  30: 'तीस',
  40: 'चालीस',
  45: 'पैंतालीस',
  50: 'पचास',
  60: 'साठ',
  75: 'पचहत्तर',
  80: 'अस्सी',
  90: 'नब्बे',
  100: 'सौ',
  120: 'एक सौ बीस',
  150: 'डेढ़ सौ',
  160: 'एक सौ साठ',
  180: 'एक सौ अस्सी',
  200: 'दो सौ',
  250: 'ढाई सौ',
  300: 'तीन सौ',
  350: 'साढ़े तीन सौ',
  400: 'चार सौ',
  500: 'पाँच सौ',
  600: 'छह सौ',
  750: 'साढ़े सात सौ',
  1000: 'एक हज़ार',
};

function numberToSpokenHindi(numStr) {
  const n = Number(numStr);
  if (!Number.isFinite(n)) return numStr;
  if (HINDI_ONES[n]) return HINDI_ONES[n];
  if (n > 100 && n % 100 === 0 && n <= 900) {
    const h = Math.floor(n / 100);
    return `${HINDI_ONES[h] || h} सौ`;
  }
  return String(n);
}

const CREATOR_OPENER_BY_KIND = {
  welcome: '',
  ingredients: '',
  step: '',
  serve: '',
};

function convertHindiFractions(str) {
  return String(str || '')
    .replace(/\b1¼/g, 'सवा ')
    .replace(/\b1½/g, 'डेढ़ ')
    .replace(/\b2½/g, 'ढाई ')
    .replace(/(\d+)¼/g, (_, n) => `सवा ${numberToSpokenHindi(n)} `)
    .replace(/(\d+)½/g, (_, n) => `साढ़े ${numberToSpokenHindi(n)} `)
    .replace(/(\d+)¾/g, (_, n) => `पौने ${numberToSpokenHindi(Number(n) + 1)} `)
    .replace(/(\d+)⅓/g, (_, n) => `${numberToSpokenHindi(n)} और एक तिहाई `)
    .replace(/(\d+)⅔/g, (_, n) => `${numberToSpokenHindi(n)} और दो तिहाई `)
    .replace(/¼/g, 'एक चौथाई ')
    .replace(/½/g, 'आधा ')
    .replace(/¾/g, 'तीन चौथाई ')
    .replace(/⅓/g, 'एक तिहाई ')
    .replace(/⅔/g, 'दो तिहाई ');
}

/**
 * Normalizes a raw recipe or UI narration line into warm spoken Hindi chunks.
 * @param {string} rawText - Input Devanagari or Hinglish sentence
 * @param {object} opts
 * @param {boolean} opts.isHindi - Whether target voice reads Devanagari Hindi
 * @param {'warm_creator' | 'crisp_quick'} opts.voiceStyle
 * @param {'welcome' | 'ingredients' | 'step' | 'serve'} [opts.sceneKind]
 * @returns {{ text: string, clauses: Array<{ text: string, pauseMs: number }>, rate: number, pitch: number }}
 */
export function normalizeSpokenScript(rawText, opts = {}) {
  const isHindi = opts.isHindi !== false;
  const style = opts.voiceStyle === 'crisp_quick' ? 'crisp_quick' : 'warm_creator';
  const sceneKind = opts.sceneKind || 'step';

  let text = String(rawText || '').trim();
  if (!text) {
    return {
      text: '',
      clauses: [],
      rate: style === 'crisp_quick' ? 1.04 : 0.92,
      pitch: style === 'crisp_quick' ? 1.02 : 1.04,
    };
  }

  // 1. Convert parenthesized dual-measurements smoothly BEFORE stripping parens
  //    e.g., "45 g (3 Bade Chamach)" -> "पैंतालीस ग्राम... यानी तीन बड़े चम्मच"
  if (isHindi) {
    text = text.replace(
      /(\d+(?:\.\d+)?)\s*(ml|g|kg|L|लीटर|ग्राम|एमएल)\s*\(([^)]+)\)/gi,
      (_, num, unit, household) => {
        const spokenNum = numberToSpokenHindi(num);
        const u = unit.toLowerCase();
        const spokenUnit =
          u === 'l' || u === 'लीटर'
            ? 'लीटर'
            : u === 'kg'
            ? 'किलो'
            : u === 'g' || u === 'ग्राम'
            ? 'ग्राम'
            : 'एम एल';
        const spokenHouse = convertHindiFractions(household)
          .replace(/bade chamach/gi, 'बड़े चम्मच')
          .replace(/bada chamach/gi, 'बड़ा चम्मच')
          .replace(/chhote chamach/gi, 'छोटे चम्मच')
          .replace(/chhota chamach/gi, 'छोटा चम्मच')
          .replace(/medium katori/gi, 'मीडियम कटोरी')
          .replace(/chhoti katori/gi, 'छोटी कटोरी')
          .replace(/steel glass/gi, 'स्टील गिलास')
          .replace(/chay cup/gi, 'चाय कप')
          .replace(/bottles?/gi, 'बोतल')
          .replace(/\b(\d+)\b/g, (m) => numberToSpokenHindi(m))
          .replace(/\s+/g, ' ')
          .trim();
        return `${spokenNum} ${spokenUnit}, यानी ${spokenHouse}`;
      }
    );

    // 2. Replace standalone technical units & fractions with natural spoken Hindi
    text = convertHindiFractions(text)
      .replace(/(\d+)\s*ml\b/gi, (_, n) => `${numberToSpokenHindi(n)} एम एल`)
      .replace(/(\d+)\s*g\b/gi, (_, n) => `${numberToSpokenHindi(n)} ग्राम`)
      .replace(/(\d+)\s*kg\b/gi, (_, n) => `${numberToSpokenHindi(n)} किलो`)
      .replace(/(\d+)\s*L\b/g, (_, n) => `${numberToSpokenHindi(n)} लीटर`)
      .replace(/\btbsp\b/gi, 'बड़ा चम्मच')
      .replace(/\btsp\b/gi, 'छोटा चम्मच')
      .replace(/(\d+)\s*mins?\b/gi, (_, n) => `${numberToSpokenHindi(n)} मिनट`)
      .replace(/(\d+)\s*secs?\b/gi, (_, n) => `${numberToSpokenHindi(n)} सेकंड`)
      .replace(/\bmins?\b/gi, 'मिनट')
      .replace(/\bsecs?\b/gi, 'सेकंड')
      .replace(/\bsrv\b/gi, 'लोगों के लिए');
  } else {
    text = text
      .replace(/\(([^)]+)\)/g, ', that is $1')
      .replace(/(\d+)\s*ml\b/gi, '$1 m l')
      .replace(/(\d+)\s*g\b/gi, '$1 grams')
      .replace(/\btbsp\b/gi, 'tablespoon')
      .replace(/\btsp\b/gi, 'teaspoon')
      .replace(/\bmins?\b/gi, 'minutes')
      .replace(/\bsrv\b/gi, 'servings');
  }

  // 3. Strip remaining UI symbols so voice never says "arrow", "pipe", "dot", etc.
  text = text
    .replace(/[→↔•·|[\]{}]+/g, ', ')
    .replace(/[—–]+/g, ', ')
    .replace(/\s*\(\s*|\s*\)\s*/g, ', ')
    .replace(/\s*\/\s*/g, isHindi ? ' या ' : ' or ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\s+,/g, ',')
    .replace(/^\s*,\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // 4. Add light creator warmth on intro/welcome without duplicating existing greetings
  if (
    isHindi &&
    style === 'warm_creator' &&
    sceneKind === 'step' &&
    !/^(अच्छा|देखो|अब|यहाँ|चलो|वाह|नमस्ते)/.test(text)
  ) {
    text = `अच्छा देखो, ${text}`;
  } else if (isHindi && CREATOR_OPENER_BY_KIND[sceneKind] && !text.startsWith('नमस्ते')) {
    const opener = CREATOR_OPENER_BY_KIND[sceneKind];
    if (opener && !text.includes(opener)) {
      text = `${opener} ${text}`;
    }
  }

  // 5. Split into punchy conversational chunks (max ~12–14 words per breath!)
  const rawSentences = text
    .split(/(?<=[।!?\.])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const sentencePause = style === 'crisp_quick' ? 190 : 300;
  const commaPause = style === 'crisp_quick' ? 135 : 220;

  const clauses = [];
  for (const sent of rawSentences) {
    const wordCount = sent.split(/\s+/).length;
    if (wordCount <= 14) {
      clauses.push({ text: sent, pauseMs: sentencePause });
      continue;
    }
    const subParts = sent
      .split(/(?<=[,;:])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    subParts.forEach((sub, idx) => {
      clauses.push({
        text: sub,
        pauseMs: idx === subParts.length - 1 ? sentencePause : commaPause,
      });
    });
  }

  return {
    text,
    clauses: clauses.length ? clauses : [{ text, pauseMs: sentencePause }],
    rate: style === 'crisp_quick' ? 1.04 : 0.92,
    pitch: style === 'crisp_quick' ? 1.02 : 1.04,
  };
}
