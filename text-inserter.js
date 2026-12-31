// Puts picked glyphs in the text: at the cursor of the text field if that was
// used last, else after the selected glyph, else at the end.

export class TextInserter {
  constructor(editor, panel, textArea, fontra) {
    this.editor = editor;
    this.textArea = textArea;
    this.findNestedActiveElement = fontra.core.utils.findNestedActiveElement;
    this.useCursor = false;
    this.queue = Promise.resolve();

    textArea.addEventListener("focus", () => (this.useCursor = true));

    const controller = editor.sceneSettingsController;
    controller.addKeyListener("text", (event) => {
      // Fontra moves the cursor to the start when the text changes elsewhere
      if (event.senderInfo !== panel) {
        this.useCursor = false;
      }
    });
    controller.addKeyListener("selectedGlyph", (event) => {
      if (event.newValue) {
        this.useCursor = false;
      }
    });
  }

  insert(glyph) {
    // One at a time, as inserting after a glyph waits for the new layout
    this.queue = this.queue
      .then(() => this._insert(glyph))
      .catch((e) => console.error("[character-selector] could not insert", e));
    return this.queue;
  }

  async _insert({ glyphName, codePoints }) {
    const character = codePoints.length
      ? String.fromCodePoint(codePoints[0])
      : undefined;

    if (
      !this.useCursor &&
      this.editor.sceneSettings.selectedGlyph &&
      this.editor.sceneModel.getSelectedPositionedGlyph()
    ) {
      await this.editor.insertGlyphInfos([{ glyphName, character }], 1, true);
      return;
    }

    const { textArea } = this;
    const length = textArea.value.length;
    const { text, cursor } = insertIntoText(
      textArea.value,
      this.useCursor ? textArea.selectionStart : length,
      this.useCursor ? textArea.selectionEnd : length,
      glyphName,
      character
    );
    textArea.value = text;
    // In Safari, setSelectionRange() moves the focus
    const activeElement = this.findNestedActiveElement();
    textArea.setSelectionRange(cursor, cursor);
    activeElement?.focus();
    this.useCursor = true;
    textArea.dispatchEvent(new Event("input")); // Fontra listens to this
  }
}

// In Fontra's text, "/name" is a glyph name, which ends at a space or a slash,
// and "//" is a slash
export function insertIntoText(text, start, end, glyphName, character) {
  let before = text.slice(0, start);
  const after = text.slice(end);

  let inserted;
  if (character === "/") {
    inserted = "//";
  } else if (character) {
    inserted = character;
  } else {
    inserted = "/" + glyphName.replaceAll(" ", "\\ ");
    if (after && !/^[\s/]/.test(after)) {
      inserted += " ";
    }
  }

  if (!inserted.startsWith("/") && endsInGlyphName(before)) {
    before += " ";
  } else if (character === "/" && endsInLoneSlash(before)) {
    before += " ";
  }

  return { text: before + inserted + after, cursor: before.length + inserted.length };
}

function endsInGlyphName(text) {
  return /^\/[^/?]/.test(lastToken(text));
}

function endsInLoneSlash(text) {
  return lastToken(text) === "/";
}

function lastToken(text) {
  const tokens = text.match(/\/\/|\/\?|\/(?:\\ |[^\s/])*|[^/]/gu);
  return tokens?.at(-1) ?? "";
}
