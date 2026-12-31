import assert from "node:assert/strict";
import test from "node:test";
import { GlyphSearch } from "../search.js";

const DATA = [
  [0x5a, "Z", "LATIN CAPITAL LETTER Z"],
  [0x7a, "z", "LATIN SMALL LETTER Z"],
  [0x30, "zero", "DIGIT ZERO"],
  [0x17a, "zacute", "LATIN SMALL LETTER Z WITH ACUTE"],
  [0x17c, "zdotaccent", "LATIN SMALL LETTER Z WITH DOT ABOVE"],
  [0x142, "lslash", "LATIN SMALL LETTER L WITH STROKE"],
];

// Stands in for Fontra's, which matches parts of glyph names, and adds
// characters that were typed but are not among the glyphs
class GlyphOrganizer {
  setSearchString(searchString) {
    this.words = searchString.split(/\s+/).filter((word) => word);
  }
  filterGlyphs(glyphs) {
    const found = glyphs.filter(({ glyphName, codePoints }) =>
      this.words.some(
        (word) =>
          glyphName.includes(word) ||
          ([...word].length === 1 && codePoints.includes(word.codePointAt(0)))
      )
    );
    for (const word of this.words) {
      const codePoint = word.codePointAt(0);
      if (
        [...word].length === 1 &&
        !found.some((glyph) => glyph.codePoints.includes(codePoint))
      ) {
        const name = DATA.find(([value]) => value === codePoint)?.[1] ?? "unknown";
        found.push({ glyphName: name, codePoints: [codePoint] });
      }
    }
    return found;
  }
}

function find(glyphs, searchString) {
  const search = new GlyphSearch({
    glyphData: {
      getGlyphInfoFromCodePoint: (codePoint) => {
        const data = DATA.find(([value]) => value === codePoint);
        return data && { unicode: data[0], name: data[1], description: data[2] };
      },
    },
    glyphOrganizer: { GlyphOrganizer },
  });
  const items = Object.entries(glyphs).map(([glyphName, codePoints]) => ({
    glyphName,
    codePoints,
  }));
  const { found, others, othersFirst } = search.find(items, searchString);
  const names = (glyphs) => glyphs.map((glyph) => glyph.glyphName).join(" ");
  return [names(found), names(others), othersFirst];
}

const FONT = { zero: [0x30], z: [0x7a], zdotaccent: [0x17c] };

test("without a search, all glyphs", () => {
  assert.deepEqual(find(FONT, " "), ["zero z zdotaccent", "", false]);
});
test("a letter: itself, then with accents, then names", () => {
  assert.deepEqual(find(FONT, "z"), ["z zdotaccent zero", "zacute", false]);
});
test("part of a glyph name", () => {
  assert.deepEqual(find(FONT, "zdot"), ["zdotaccent", "", false]);
  assert.deepEqual(find({}, "zdot"), ["", "zdotaccent", false]);
});
test("the standard name of a glyph with another name", () => {
  assert.deepEqual(find({ uni017C: [0x17c] }, "zdot"), ["uni017C", "", false]);
});
test("Unicode name", () => {
  assert.deepEqual(find(FONT, "dot above"), ["zdotaccent", "", false]);
  assert.deepEqual(find(FONT, "stroke"), ["", "lslash", false]);
});
test("a character in two parts", () => {
  assert.equal(find(FONT, "z\u0307")[0].split(" ")[0], "zdotaccent");
});
test("a glyph with several characters", () => {
  assert.deepEqual(find({ zero: [0x30], Z: [0x5a, 0x7a] }, "z")[0], "Z zero");
});
test("what was typed comes first, also when it is not in the glyph sets", () => {
  assert.deepEqual(find({ zacute: [0x17a] }, "z"), ["zacute", "z zdotaccent", true]);
});
