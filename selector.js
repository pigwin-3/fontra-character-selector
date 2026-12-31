// A small font overview for in a sidebar panel: a search field, the glyphs, and
// the glyph sets. The glyph sets are Fontra's own, so that a change here, in the
// Glyph Search panel or in the font overview is a change in all of them.

import { translate } from "./localization.js";
import { GlyphSearch } from "./search.js";

const STYLES = `
  :host {
    min-width: 0;
  }

  .ui-accordion-item-content {
    overflow: hidden;
  }

  .selector {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5em;
  }

  .glyphs {
    box-sizing: border-box;
    height: 17em;
    min-height: 6em;
    overflow: hidden auto;
    resize: vertical;
  }

  /* Fontra's invisible input for typing a glyph name takes up a line */
  .hidden-text-entry {
    display: block;
  }

  .nothing-found {
    opacity: 50%;
  }

  .nothing-found[hidden] {
    display: none;
  }
`;

export class CharacterSelector {
  // options:
  //   identifier: to remember whether it is open
  //   closed: start closed, until the user opens it
  //   onPick(glyph): called with { glyphName, codePoints }
  //   onlyCharacters: leave out glyphs without a character
  //   getCurrentCharacter(): the character to show as selected
  constructor(editor, fontra, options) {
    this.editor = editor;
    this.fontra = fontra;
    this.options = options;
    this.fontController = editor.fontController;
    this.sceneSettingsController = editor.sceneSettingsController;
    this.search = new GlyphSearch(fontra.core);
    this.storageKey = `character-selector.${options.identifier}.open`;
    this.isVisible = false;
    this.needsUpdate = true;

    const storedOpen = localStorage.getItem(this.storageKey);

    this.content = document.createElement("div");
    this.content.className = "selector";

    this.element = new fontra.webComponents.uiAccordion.Accordion();
    this.element.appendStyle(STYLES);
    this.element.items = [
      {
        id: "character-selector",
        label: translate("character-selector.title"),
        open: storedOpen === null ? !options.closed : storedOpen === "true",
        content: this.content,
      },
    ];
    this.element.onItemOpenClose = (item, isOpen) => {
      localStorage.setItem(this.storageKey, String(isOpen));
    };

    // Do nothing until it is seen, to not slow down the start of the editor
    new IntersectionObserver((entries) => {
      this.isVisible = entries.at(-1).isIntersecting;
      if (this.isVisible) {
        this._setup().then(() => this.needsUpdate && this.update());
      }
    }).observe(this.content);
  }

  _setup() {
    this._setupPromise ??= this._doSetup().catch((e) =>
      console.error("[character-selector] could not set up", e)
    );
    return this._setupPromise;
  }

  async _doSetup() {
    const { core, webComponents } = this.fontra;
    await this.fontController.ensureInitialized;
    await this._selectGlyphSets();

    // The cells are drawn at the location of the editor
    const { fontLocationSourceMapped } = this.sceneSettingsController.model;
    this.settingsController = new core.observableObject.ObservableController({
      searchString: "",
      fontLocationSourceMapped,
      glyphSelection: new Set(),
      closedGlyphSections: new Set(),
    });
    this.settings = this.settingsController.model;
    this.sceneSettingsController.addKeyListener("fontLocationSourceMapped", (event) => {
      this.settings.fontLocationSourceMapped = event.newValue;
    });

    this.searchField = new webComponents.glyphSearchField.GlyphSearchField({
      settingsController: this.settingsController,
      searchStringKey: "searchString",
    });
    this.searchField.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        this._pickFirst();
      }
    });

    this.cellView = new webComponents.glyphCellView.GlyphCellView(
      this.fontController,
      this.settingsController
    );
    this.cellView.magnification = 0.58; // five in a row
    // Enter, with the arrow keys to choose
    this.cellView.onOpenSelectedGlyphs = () => {
      const [glyph] = this.cellView.getSelectedGlyphInfo();
      if (glyph) {
        this._pick(glyph);
      }
    };

    this.nothingFound = document.createElement("div");
    this.nothingFound.className = "nothing-found";
    this.nothingFound.textContent = translate("character-selector.nothing-found");
    this.nothingFound.hidden = true;

    this.glyphsElement = document.createElement("div");
    this.glyphsElement.className = "glyphs";
    this.glyphsElement.append(this.nothingFound, this.cellView);
    this._setupClicks();

    this.content.append(this.searchField, this.glyphsElement, this._makeGlyphSets());

    const requestUpdate = () => this.requestUpdate();
    this.settingsController.addKeyListener("searchString", requestUpdate);
    this.sceneSettingsController.addKeyListener(
      [
        "projectGlyphSets",
        "myGlyphSets",
        "projectGlyphSetSelection",
        "myGlyphSetSelection",
      ],
      requestUpdate
    );
    this.fontController.addChangeListener({ glyphMap: null }, requestUpdate);
  }

  async _selectGlyphSets() {
    // The settings in the address of the page come first; Fontra reads those
    // shortly after it starts
    for (let i = 0; i < 100 && !this.editor._didFirstSetup; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    // Start as the font overview does: without a choice, all of the project's
    const settings = this.sceneSettingsController.model;
    if (
      !settings.projectGlyphSetSelection.length &&
      !settings.myGlyphSetSelection.length
    ) {
      settings.projectGlyphSetSelection = Object.keys(settings.projectGlyphSets);
    }
  }

  _makeGlyphSets() {
    const { core, webComponents } = this.fontra;
    const accordion = new webComponents.uiAccordion.Accordion();
    accordion.appendStyle(core.glyphsetsUi.glyphSetsUIStyles);
    accordion.items = core.glyphsetsUi
      .getGlyphSetsUIControllers(
        this.sceneSettingsController,
        `character-selector-glyph-sets-${this.options.identifier}`
      )
      .map(({ accordionItem }) => {
        accordionItem.open = false;
        return accordionItem;
      });
    return accordion;
  }

  _setupClicks() {
    // In the font overview a click selects, a drag selects several glyphs and a
    // double-click opens them. Here a click picks a glyph.
    const findCell = (event) =>
      event.composedPath().find((element) => element.localName === "glyph-cell");
    const capture = (type, func) =>
      this.glyphsElement.addEventListener(
        type,
        (event) => {
          const cell = findCell(event);
          if (cell && event.button === 0) {
            event.preventDefault(); // on mousedown: leaves the focus where it is
            event.stopPropagation();
            func?.(event, cell);
          }
        },
        true
      );
    capture("mousedown");
    capture("dblclick");
    capture("click", (event, cell) => {
      // A double-click, as in the font overview, should not insert it twice
      if (event.detail <= 1) {
        this._pick({ glyphName: cell.glyphName, codePoints: cell.codePoints });
      }
    });
  }

  _pick(glyph) {
    // A glyph can have several characters, such as Z and z in an all-caps font:
    // take the one that was searched for
    const searched = this.settings.searchString.trim().normalize("NFC").codePointAt(0);
    const isOneCharacter = [...this.settings.searchString.trim()].length === 1;
    if (isOneCharacter && glyph.codePoints.includes(searched)) {
      glyph = { ...glyph, codePoints: [searched] };
    }
    this.settings.glyphSelection = new Set([glyph.glyphName]);
    this.options.onPick(glyph);
  }

  async _pickFirst() {
    if (!this.settings.searchString.trim()) {
      return;
    }
    await this.update(); // the results may be of an earlier search
    const glyph = this.glyphs[0];
    if (glyph) {
      this._pick(glyph);
      this.searchField.searchField.select(); // ready for the next search
    }
  }

  requestUpdate() {
    this.needsUpdate = true;
    clearTimeout(this._updateTimer);
    this._updateTimer = setTimeout(() => {
      if (this.isVisible && this.needsUpdate) {
        this.update();
      }
    }, 80);
  }

  async update() {
    this.needsUpdate = false;
    const updateID = (this._updateID = (this._updateID ?? 0) + 1);
    const allGlyphs = await this._getGlyphs();
    if (updateID !== this._updateID) {
      return; // there is a newer one
    }

    const { found, others, othersFirst } = this.search.find(
      allGlyphs,
      this.settings.searchString,
      this.fontController.characterMap
    );
    const sections = [
      { label: translate("character-selector.glyphs"), glyphs: found },
      { label: translate("character-selector.other-characters"), glyphs: others },
    ].filter(({ glyphs }) => glyphs.length);
    if (othersFirst) {
      sections.reverse();
    }
    this.glyphs = sections.flatMap(({ glyphs }) => glyphs);
    this.cellView.setGlyphSections(sections);
    this.nothingFound.hidden = !!this.glyphs.length;
    this.glyphsElement.scrollTop = 0;
    this.showCurrent();
  }

  async _getGlyphs() {
    const { glyphMapToItemList } = this.fontra.core.utils;
    const { organizer } = this.search;
    const settings = this.sceneSettingsController.model;
    let glyphs = organizer.sortGlyphs(glyphMapToItemList(this.fontController.glyphMap));

    // Without any glyph set, show the font's glyphs, as the Glyph Search panel does
    if (
      settings.projectGlyphSetSelection.length ||
      settings.myGlyphSetSelection.length
    ) {
      const { combinedGlyphMap, shouldSort } =
        await this.editor.sceneController.glyphSetsController.getCombinedGlyphMap(
          glyphs
        );
      glyphs = glyphMapToItemList(combinedGlyphMap);
      if (shouldSort) {
        glyphs = organizer.sortGlyphs(glyphs);
      }
    }
    return this.options.onlyCharacters
      ? glyphs.filter((glyph) => glyph.codePoints.length)
      : glyphs;
  }

  showCurrent() {
    if (!this.options.getCurrentCharacter || !this.glyphs) {
      return;
    }
    const codePoint = this.options.getCurrentCharacter()?.codePointAt(0);
    const glyph = this.glyphs.find((glyph) => glyph.codePoints.includes(codePoint));
    this.settings.glyphSelection = new Set(glyph ? [glyph.glyphName] : []);
  }
}
