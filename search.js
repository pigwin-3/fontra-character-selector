// Finds glyphs like the font overview does, and also by base letter ("z" finds
// ż), by Fontra's standard glyph name (when a font uses other names) and by
// Unicode name ("dot above"). The best matches come first.

const MAX_OTHER_CHARACTERS = 300;

const EXACT = 0;
const BASE_LETTER = 1;
const NAME_START = 2;
const UNICODE_NAME = 3;
const OTHER = 4;

export class GlyphSearch {
  constructor({ glyphData, glyphOrganizer }) {
    this.glyphData = glyphData;
    this.organizer = new glyphOrganizer.GlyphOrganizer();
  }

  // Returns the glyphs that match, and the matching characters that are not
  // among the glyphs. othersFirst: only the latter have what was typed exactly.
  find(glyphs, searchString, fontCharacterMap = {}) {
    const words = searchString.split(/\s+/).filter((word) => word);
    if (!words.length) {
      return { found: glyphs, others: [], othersFirst: false };
    }

    this.organizer.setSearchString(searchString);
    const known = new Set(glyphs);
    const matches = new Set(this.organizer.filterGlyphs(glyphs, true));

    const found = sortByRank(
      glyphs.map((glyph) => [
        this._rank(glyph, words) ?? (matches.has(glyph) ? OTHER : null),
        glyph,
      ])
    );

    const knownCodePoints = new Set(glyphs.flatMap((glyph) => glyph.codePoints));
    // Characters that were typed or pasted, such as "ż" or "U+017C"
    const others = [...matches].filter((glyph) => !known.has(glyph));
    others.forEach((glyph) => knownCodePoints.add(glyph.codePoints[0]));

    // One letter is in the names of far too many characters
    const maxRank =
      words.length === 1 && [...words[0]].length === 1 ? BASE_LETTER : OTHER;
    const ranked = [];
    for (const glyph of this._allCharacters()) {
      if (knownCodePoints.has(glyph.codePoints[0])) {
        continue;
      }
      const rank = this._rank(glyph, words);
      if (rank !== null && rank <= maxRank) {
        ranked.push([rank, glyph]);
      }
    }
    others.push(...sortByRank(ranked));

    const isExact = (glyph) => !!glyph && this._rank(glyph, words) === EXACT;
    return {
      found,
      othersFirst: isExact(others[0]) && !isExact(found[0]),
      others: others.slice(0, MAX_OTHER_CHARACTERS).map((glyph) => ({
        ...glyph,
        glyphName: fontCharacterMap[glyph.codePoints[0]] ?? glyph.glyphName,
      })),
    };
  }

  _rank(glyph, words) {
    const { names, characters, baseLetter, unicodeName } = this._getInfo(glyph);
    let best = null;
    const update = (rank) => (best = best === null ? rank : Math.min(best, rank));

    for (const word of words) {
      if (characters.includes(word.normalize("NFC")) || names.includes(word)) {
        update(EXACT);
      } else if (word === baseLetter) {
        update(BASE_LETTER);
      } else if (names.some((name) => name.startsWith(word))) {
        update(NAME_START);
      } else if (names.some((name) => name.includes(word))) {
        update(OTHER);
      }
    }

    if (unicodeName && words.some((word) => word.length > 1)) {
      const parts = unicodeName.split(/[\s-]+/);
      const matchesAll = words.every((word) => {
        word = word.toUpperCase();
        return parts.some((part) =>
          word.length > 1 ? part.startsWith(word) : part === word
        );
      });
      if (matchesAll) {
        // With several words, a match of all of them is better than of one
        update(words.length > 1 ? BASE_LETTER : UNICODE_NAME);
      }
    }
    return best;
  }

  _getInfo({ glyphName, codePoints }) {
    this._infoCache ??= new Map();
    const codePoint = codePoints[0];
    const key = `${codePoints} ${glyphName}`;
    let info = this._infoCache.get(key);
    if (!info) {
      const data =
        codePoint === undefined
          ? undefined
          : this.glyphData.getGlyphInfoFromCodePoint(codePoint);
      const character =
        codePoint === undefined ? undefined : String.fromCodePoint(codePoint);
      const decomposed = character ? [...character.normalize("NFD")] : [];
      info = {
        names: data && data.name !== glyphName ? [glyphName, data.name] : [glyphName],
        characters: codePoints.map((codePoint) => String.fromCodePoint(codePoint)),
        baseLetter: decomposed.length > 1 ? decomposed[0] : undefined,
        unicodeName: data?.description,
      };
      this._infoCache.set(key, info);
    }
    return info;
  }

  _allCharacters() {
    if (!this._characters) {
      this._characters = [];
      for (let codePoint = 0x20; codePoint < 0x20000; codePoint++) {
        const data = this.glyphData.getGlyphInfoFromCodePoint(codePoint);
        if (data) {
          this._characters.push({
            glyphName: data.name,
            codePoints: [codePoint],
            associatedCodePoints: [],
          });
        }
      }
    }
    return this._characters;
  }
}

function sortByRank(ranked) {
  // sort() keeps the order of glyphs with the same rank
  return ranked
    .filter(([rank]) => rank !== null)
    .sort((a, b) => a[0] - b[0])
    .map(([rank, glyph]) => glyph);
}
