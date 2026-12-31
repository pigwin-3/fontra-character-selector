# Character selector

A [Fontra](https://github.com/fontra/fontra) plugin that puts a small font
overview in the glyph editor, so that you can find and insert characters such as
ż without knowing how to type them.

It is in two panels of the left sidebar:

- **Text Entry**: a click puts the character in the text, at the cursor. If a
  glyph is selected on the canvas, it goes after that glyph.
- **Reference Font**: a click makes it the custom character. It starts closed here;
  click **Character selector** to open it.

## Search

| Search for            | Finds                                  |
| --------------------- | -------------------------------------- |
| `z`                   | z, ź, ż, ž and glyphs with z in their name |
| `zdot`                | ż, by its glyph name                   |
| `dot above`           | ż, ċ, ė and others, by their Unicode name |
| `ż` or `U+017C`       | ż                                      |

Press Enter to insert the first result. Characters that are in none of the glyph
sets are listed separately, under **Not in the glyph sets**.

## Glyph sets

**Project glyph sets** and **My glyph sets** are the same as in the font overview
and the Glyph Search panel. If nothing is chosen yet, all glyph sets of the
project are on, as in the font overview.

## Install

Needs Fontra 2026.12.0 or later. Open **Application settings → Plugin Manager**,
press "+" and enter the address of this plugin. Then reopen the glyph editor.

## Test

```sh
node --test
```

The plugin follows Fontra's display language (English and Norwegian; add a file to
`lang` for another one).

## License

[GNU General Public License v3](LICENSE), like Fontra itself.
