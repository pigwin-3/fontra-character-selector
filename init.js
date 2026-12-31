import { CharacterSelector } from "./selector.js";
import { TextInserter } from "./text-inserter.js";

export function init(editor, pluginPath, fontra) {
  addToTextEntry(editor, fontra);
  addToReferenceFont(editor, fontra);
}

function addToTextEntry(editor, fontra) {
  const panel = editor.getSidebarPanel("text-entry");
  const textArea = panel?.textEntryElement;
  if (!textArea) {
    console.warn("[character-selector] could not find the text entry field");
    return;
  }
  const inserter = new TextInserter(editor, panel, textArea, fontra);
  const selector = new CharacterSelector(editor, fontra, {
    identifier: "text-entry",
    onPick: (glyph) => inserter.insert(glyph),
  });
  textArea.after(selector.element);
  // In a low window, scroll the panel instead of squeezing its parts
  const { style } = textArea.closest(".panel-section");
  style.gridAutoRows = "max-content";
  style.overflowY = "auto";
}

function addToReferenceFont(editor, fontra) {
  const panel = editor.getSidebarPanel("reference-font");
  const input = panel?.contentElement?.querySelector("#char-override");
  if (!input) {
    console.warn("[character-selector] could not find the custom character field");
    return;
  }
  const selector = new CharacterSelector(editor, fontra, {
    identifier: "reference-font",
    closed: true,
    // A reference font is looked up by character, not by glyph name
    onlyCharacters: true,
    onPick: (glyph) => {
      input.value = String.fromCodePoint(glyph.codePoints[0]);
      input.dispatchEvent(new Event("input")); // Fontra listens to this
    },
    getCurrentCharacter: () => panel.model.charOverride,
  });
  panel.controller.addKeyListener("charOverride", () => selector.showCurrent());
  input.parentElement.after(selector.element);
  // This panel can't scroll, and the selector may push the preview out of view
  input.closest(".panel-section").style.overflowY = "auto";
}
