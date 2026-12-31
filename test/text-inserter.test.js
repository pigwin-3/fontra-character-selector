import assert from "node:assert/strict";
import test from "node:test";
import { insertIntoText } from "../text-inserter.js";

for (const [name, text, glyphName, character, expected] of [
  // "|" is the cursor
  ["a character", "ab|cd", "zdotaccent", "ż", "abż|cd"],
  ["over a selection", "a|b|c", "zdotaccent", "ż", "aż|c"],
  ["a slash", "a|", "slash", "/", "a//|"],
  ["a glyph name at the end", "a|", "a.alt", undefined, "a/a.alt|"],
  ["a glyph name before text", "a|b", "a.alt", undefined, "a/a.alt |b"],
  ["a glyph name before a space", "a| b", "a.alt", undefined, "a/a.alt| b"],
  ["a glyph name with a space", "|", "a b", undefined, "/a\\ b|"],
  ["a character after a glyph name", "/a.alt|", "zdotaccent", "ż", "/a.alt ż|"],
  ["a glyph name after a glyph name", "/a.alt|", "b.alt", undefined, "/a.alt/b.alt|"],
  ["a character after a literal slash", "//a|", "zdotaccent", "ż", "//aż|"],
  ["a character after a placeholder", "/?|", "zdotaccent", "ż", "/?ż|"],
]) {
  test(name, () => {
    const [before, middle, rest] = text.split("|");
    const start = before.length;
    const end = rest === undefined ? start : start + middle.length;
    const plain = text.replaceAll("|", "");
    const result = insertIntoText(plain, start, end, glyphName, character);
    const { cursor } = result;
    assert.equal(
      result.text.slice(0, cursor) + "|" + result.text.slice(cursor),
      expected
    );
  });
}
