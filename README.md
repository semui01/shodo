# Shodo Studio

Type a kanji or Chinese character, and Claude turns the character's own strokes into a picture of what it means, painted in brush ink. 舞 (dance) gets a ballerina for its first stroke and a pointe shoe at the end of its last. 骂 (scold) glares at you with two 口 for eyes.

It is a static web page: no build step, no server of its own.

## How it works

1. **Strokes.** Every character comes from open stroke-order data: 9,574 Chinese characters ([Make Me a Hanzi](https://github.com/skishore/makemeahanzi)) and 6,744 Japanese kanji and kana ([KanjiVG](https://kanjivg.tagaini.net)). Each stroke is a numbered centre line in a 1000-unit box (`data/`).
2. **Claude designs.** The page sends Claude the numbered strokes, a picture of them, and any style references you add. Claude picks one idea tied to the meaning and returns a small JSON design: which strokes to hide or reshape, and what to draw in their place (brush strokes, fine lines, shapes, washes, dots, and ready-made motifs such as clouds, a crane or blossoms). The prompt is in `buildPrompt()` in `app.js`.
3. **Brush ink.** `ink.js` paints the design on a canvas. A slanted brush tip is pressed along each stroke, the bristles run dry at the end of fast strokes, ink bleeds into the paper, and a red seal goes in a corner.
4. **Painted version (optional).** The sketch, your references and a painting prompt that Claude writes go to an image model (Gemini) for a fully painted rendition, like the hand-painted pieces this project was inspired by.

Seven example designs (`examples.js`) work with no key at all.

## Run it

Serve the folder over http, because browsers block `fetch()` from `file://` pages:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

### Put it on GitHub Pages

In the repository's **Settings → Pages**, set the source to **Deploy from a branch**, choose `main` and `/ (root)`, and save. The site appears at `https://<user>.github.io/shodo/`.

### Keys

Open **Settings** on the page:

- **Claude API key** ([console.anthropic.com](https://console.anthropic.com)), used to design new characters. The default model is `claude-opus-5-5` with effort `high`. A design is one streamed request with the stroke picture attached. If the model declines a request, the API retries it on a fallback model in the same call (the `server-side-fallback-2026-07-01` beta with `fallbacks: "default"`).
- **Gemini API key** ([Google AI Studio](https://aistudio.google.com/apikey)), only for **Paint with Gemini**. The image model is a setting (default `gemini-3-pro-image-preview`), so you can switch to a newer one without touching the code.

Keys are kept in your browser's `localStorage` and sent only to `api.anthropic.com` and `generativelanguage.googleapis.com`, straight from the browser. That suits a personal tool. Don't publish the page with your own key built in. For a public app, put both calls behind a small server that holds the keys, and give your keys spending limits in the meantime.

### Inside claude.ai

The page also runs as a Claude artifact. There, it asks Claude through the viewer's own Claude account (the artifact `sample` capability), so no Claude key is needed. Painting with Gemini is hidden, because artifact pages cannot reach other services. Use **Copy painting prompt** with the downloaded PNG in any image tool instead.

## Files

| Path | What it is |
|---|---|
| `index.html` | Layout and styles |
| `app.js` | Data loading, the prompt, the Claude and Gemini calls, gallery and history |
| `ink.js` | The brush-ink renderer and the motif library |
| `examples.js` | Built-in designs, in the same JSON format Claude returns |
| `data/cn-*.json`, `data/jp-*.json` | Stroke data, one record per line, split by Unicode block |
| `vendor/anthropic-sdk.js` | The Anthropic TypeScript SDK 1.12.0, bundled for the browser |
| `tools/convert.py` | Rebuilds `data/` from the two upstream datasets |
| `tools/vendor-sdk.sh` | Rebuilds `vendor/anthropic-sdk.js` |

## The design format

```json
{
  "meaning": "dance",
  "idea": "one sentence: which strokes become what",
  "weight": 1,
  "strokes": [{ "i": 0, "do": "hide" }, { "i": 13, "do": "reshape", "pts": [[601, 472], [624, 862]] }],
  "art": [
    { "t": "brush", "pts": [[392, 156], [298, 268]], "w": 14, "end": "taper" },
    { "t": "motif", "name": "crane", "x": 800, "y": 210, "s": 220 }
  ],
  "seal": "舞", "sealAt": [880, 900],
  "caption": "Even the strokes stand on their toes.",
  "paint_prompt": "60-120 words for an image model"
}
```

Coordinates are in a 1000 × 1000 box with y pointing down. Art item types: `brush`, `line`, `shape`, `wash`, `dot` and `motif`. Every value from Claude passes through `clean()` in `app.js` before it is drawn: numbers are clamped, unknown item types are dropped, and SVG path data must match a strict pattern.

## Licences

- Code (`index.html`, `app.js`, `ink.js`, `examples.js`, `tools/`): no licence chosen yet. Add a LICENSE file if you want others to reuse it.
- `data/cn-*.json`: derived from Make Me a Hanzi, which took the strokes from Arphic Technology's AR PL KaitiM fonts. Arphic Public License, see `data/ARPHICPL.TXT`. Each file starts with a notice saying how it was changed.
- `data/jp-*.json`: derived from KanjiVG, copyright Ulrich Apel. CC BY-SA 3.0, see `data/KANJIVG-LICENSE.txt`. Changes are noted the same way.
- `vendor/anthropic-sdk.js`: the Anthropic TypeScript SDK, Apache-2.0 (`vendor/ANTHROPIC-SDK-LICENSE.txt`). Bundled dependencies keep their own notices at the end of the file.
