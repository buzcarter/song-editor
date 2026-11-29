# UkeGeeks Song Editor

**[Try the demo](https://buzcarter.github.io/song-editor/)**

The **Song-a-Matic** editor from the [UkeGeeks Songbook](https://github.com/buzcarter/UkeGeeks): a browser editor for ChordPro songs with ukulele chord diagrams. It has a toolbar with an Edit Song box, Appearance (font and diagram sizes, layout, color themes), Transpose and tunings (GCEA, DGBE, ADF#B), print-ready paper sizes, a Chord Builder for custom chord diagrams, and a fullscreen editor with ChordPro highlighting.

![ukulele song-editor screenshot](docs/images/ukulele-song-editor-screenshot.jpg)

```
npm install @ukegeeks/song-editor @ukegeeks/song-formatter
npm install @ukegeeks/ace-chordpro-extension   # optional: the Fullscreen editor
```

## What's in the package

| File | What it is |
|---|---|
| `dist/js/ugsEditorPlus.min.js` | The editor, as a browser script. Defines `window.ugsEditorPlus` and `window.ugsChordBuilder`. Also `ugsEditorPlus.merged.js`, unminified. |
| `dist/js/ugsChordBuilder.min.js` | The Chord Builder alone, for a page without the editor (it is inside the editor's script too). Defines `window.ugsChordBuilder`. See [The Chord Builder on its own](#the-chord-builder-on-its-own). |
| `dist/css/ugsEditorPlus.min.css` | The editor's styles (also `.merged.css`). |
| `dist/css/ugsEditorPlus.print.css` | Print styles. |
| `dist/img/editor/` | Images the CSS uses. `dist/` is laid out like a web page's `js/`, `css/` and `img/` folders: copy them side by side, since the CSS and `mount()` look for images at `../img/editor/`. |
| `dist/markup.js` | The editor's HTML, for server-rendered pages (Node: `require('@ukegeeks/song-editor')`). |
| `dist/ugsEditorPlus.d.ts`, `dist/ugsChordBuilder.d.ts`, `dist/markup.d.ts` | TypeScript declarations. `editorHtml()`'s come with `require` or `import`; for the browser globals, add `/// <reference types="@ukegeeks/song-editor/browser" />` (the editor and the Chord Builder) or `/// <reference types="@ukegeeks/song-editor/chord-builder" />` (the Chord Builder alone). |

The editor doesn't bundle its two dependencies, so a page never gets a second copy:

- **Song Formatter** (`@ukegeeks/song-formatter`) reads ChordPro and draws the song and its SVG chord diagrams. Load its `dist/song-formatter.bundle.js` and `dist/css/ukeGeeks.music.css` first.
- **ACE ChordPro Extension** (`@ukegeeks/ace-chordpro-extension`) is the Fullscreen editor. It loads only when someone clicks Fullscreen, from the `aceUrl` folder (see below).

## Use it on a page

```html
<link rel="stylesheet" href="css/ukeGeeks.music.css" />
<link rel="stylesheet" href="css/ugsEditorPlus.min.css" title="ugsEditorCss" />
<link rel="stylesheet" href="css/ugsEditorPlus.print.css" media="print" />

<div id="songEditor"></div>

<script src="js/song-formatter.bundle.js"></script>
<script src="js/ugsEditorPlus.min.js"></script>
<script>
  const editor = ugsEditorPlus.songAmatic.mount(document.getElementById('songEditor'), {
    song: '{title: Hello}\n[C]Hello [G7]world',
    save: async (text) => {
      // write the song wherever your app keeps it
      return 'Saved.';
    },
    onChange: (text) => {
      // the song has unsaved changes
    },
  });
</script>
```

The editor stylesheet **must** have `title="ugsEditorCss"`: the editor changes font and diagram sizes by editing rules in it.

The editor finds its parts by `id`, so a page holds one editor. Its own class names start with `ugsEditor-` and its scripts look only inside `container`, so your page's styles and elements and the editor's don't touch. (It does add a few classes to `<body>`, such as `editableSongPage` and `theme-…`, and its stylesheet styles `html` and `body`.)

### `ugsEditorPlus.songAmatic.mount(container, options)`

Writes the editor into `container` (an empty element), renders the song and returns the editor: `{ getSong(), setSong(), save(), setEditMenu(), openChordBuilder(), setOptions() }`.

| Option | Default | |
|---|---|---|
| `song` | `''` | The ChordPro text to open. |
| `save` | none | `(text) => message`, or a promise of one. Called by the Save button; the message shows next to it. A rejection shows a "problem saving" alert. **Without `save` there's no Save button**, for read-only pages. |
| `onChange` | none | `(text) => {}`, called each time the song's text changes: typing in the Edit Song box or Fullscreen, Transpose, Reformat, the Chord Builder. Not called for the song the editor opens with. Use it for an "unsaved changes" mark or autosave. |
| `editMenu` | none | `[{ label, onSelect, checked }]`: the host's own Edit menu. The toolbar's Edit button shows these items in a drop-down **instead of the Edit Song box**, which then stays closed (`showEditOnLoad` is ignored). `onSelect()` runs when an item is chosen; `checked: true` shows a check mark. For a host that edits the song its own way, in a window or panel of its own, and passes the text back with `editor.setSong()`. Without it nothing changes. |
| `toolbar` | every item | Which toolbar items to show: `{ options: false }` leaves out the Options button, for a host that offers those settings itself (and passes them with `editor.setOptions()`). The items are `edit`, `appearance`, `transpose`, `options`, `help` (the **?**) and `logo` (the "Uke Geeks Song-a-Matic" title at the right); items not named are shown. The remaining menus still open under their own buttons. |
| `aceUrl` | `ace/` in the folder `ugsEditorPlus.min.js` was loaded from | Folder (with trailing slash) holding `ace-chordpro.min.js`. |
| `imgUrl` | `../img/editor/` from the folder `ugsEditorPlus.min.js` was loaded from | Folder holding `busy.gif`. |
| any of `ugsEditorPlus.options` | | `showEditOnLoad`, `fontSize`, `diagramSize`, `diagramPosition`, `lyricStyle`, `paper`, `theme`, `tuning`, `hideChordEnclosures`, `sortAlphabetical`, `ignoreCommonChords`, `commonChords`, `singleColumn` (one column, whatever the song's `{column_break}`s say; default `false`). See `src/js/editor/options.ts`. |

The editor it returns:

| | |
|---|---|
| `editor.getSong()` | The ChordPro text being edited: the Fullscreen editor's while it's open, else the Edit Song box's. |
| `editor.setSong(text, options)` | Replaces the song's text, as if it had been typed and Update clicked: the songsheet, the diagrams and the Transpose menu follow, and `onChange` hears it. `{ render: false }` changes the text only (so `getSong()` and Save have it) and leaves the songsheet until the next `setSong()`: for text that's half-typed, like an open `[` or `{`. Setting the same text again redraws without calling `onChange`. If a song with no chords gets the "Use Auto-Formated Version?" offer and it's declined, `setSong()` doesn't offer again. |
| `editor.setEditMenu(items)` | Replaces the Edit button's menu (see `editMenu`): call it again when a label or check mark changes. `null` brings back the Edit Song box. |
| `editor.openChordBuilder()` | Opens the Chord Builder with the song's chords, as its button in the Edit Song box does: for an item of the host's Edit menu. |
| `editor.setOptions(options)` | Changes any of `ugsEditorPlus.options` while the song shows, as the menus and the Options dialog do: `editor.setOptions({ fontSize: 14, singleColumn: true })`. The songsheet redraws once, and the menus and checkboxes show the new values. Options not named stay as they are. For a host with its own settings or preferences. |
| `editor.save()` | Saves now, as the Save button does, for a host's own Save command or shortcut: the text goes to `save`, and its message or the "problem saving" alert shows as usual. Returns a promise of `true` when it saved, `false` when `save` rejected or there's no `save`. |

Use these instead of reaching into the editor's page (its `#saveBtn`, `#chordProSource` or Ace): the markup changes between versions.

### Server-rendered pages

To render the editor's HTML on the server (no flash of an empty page), use `editorHtml()`, then call `init()` instead of `mount()`:

```js
const { editorHtml } = require('@ukegeeks/song-editor');

const html = editorHtml({
  canSave: true,          // show the Save button
  imgUrl: '/img/editor/',
  title, subtitle, artist, album, // pre-rendered into the songsheet
  body: chordProText,
});
```

```html
<script>
  ugsEditorPlus.songAmatic.init(options);
  ugsEditorPlus.updateSong.setSaveHandler(async (text) => 'Saved.');
</script>
```

Every value is HTML-escaped. The songsheet keeps existing entities such as `&amp;` (so `&copy;` shows ©); the Edit Song box gets the song's exact text, entities and all.

### Older pages

Pages built for the UkeGeeks Songbook 1.5 keep working: the markup copied into the page, then `ugsEditorPlus.songAmatic.init(options)` and `ugsEditorPlus.updateSong.init(ajaxUri, filename)`, which posts the song to the Songbook server.

## The Chord Builder on its own

The Chord Builder makes ChordPro `{define: ...}` chord definitions on a clickable fretboard and keeps them in a song's text. It doesn't need the editor: give it an element and say where the song is.

```html
<link rel="stylesheet" href="css/ugsEditorPlus.min.css" />
<div id="chordBuilder" class="ugsEditor-chordBuilderDlg"></div>
<textarea id="song"></textarea>

<script src="js/song-formatter.bundle.js"></script>
<script src="js/ugsChordBuilder.min.js"></script>
<script>
  const song = document.getElementById('song');
  const builder = ugsChordBuilder.mount(document.getElementById('chordBuilder'), {
    getSong: () => song.value,
    setSong: (text) => { song.value = text; },
  });
</script>
```

| Host option | |
|---|---|
| `getSong()` | Required. The song's ChordPro text, as it is now. |
| `setSong(text)` | Required. Called with the whole song when a definition is added, changed or removed. |
| `confirm(message)`, `alert(message)` | Asking before a delete; saying a name is taken. Default: the window's. |
| `onPanelChange(panel)` | `'chooser'` (the list) or `'builder'` (the fretboard) is now showing. |
| `onStateChange(state)` | The chord being built changed. `state` is what `builder.getState()` returns. |
| `cursorImageUri` | The Set Fingers cursor: `img/editor/hand-cursor.png` from this package. |

`mount()` returns `{ reload(), getState(), getDefinitions() }`, or `null` in a browser without canvas. Call `reload()` when the song changed elsewhere. `getState()` gives `{ name, startingFret, dots, tool, finger, isNew, definition }`.

The parts that need no page work by themselves: `ugsChordBuilder.songDefinitions` (`find`, `add`, `replace`, `remove` on a song's text), `fretDots` and `export` (dots to a `{define}`), `tracking` (canvas point to string and fret). [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#the-chord-builder) lists every part and what it depends on.

Not separate yet: the styles are in the editor's stylesheet, and the builder still needs Song Formatter on the page. One builder per page.

## Develop

```
npm install
npm run lint        # eslint
npm run typecheck   # tsc
npm run build       # dist/
npm test            # needs a build first
```

The sources are TypeScript (`src/`), written as plain scripts rather than modules: no `import`/`export`, one shared global scope, joined into one bundle in the order `scripts/build.js` lists them. The build only strips the types from each file (`npm run typecheck` checks them), so the bundle is the same JavaScript as before the move to TypeScript. Each part of the editor declares its interface at the top of its file; the shipped declarations are hand-written in `src/types/` and the sources are checked against them.

### Demo

Live: **https://buzcarter.github.io/song-editor/**

```
npm run demo    # builds, then serves http://localhost:8098/
```

`demo/index.html` is a plain host page that calls `mount()` with one of the 16 sample songs from the Songbook (`demo/songs/`). The controls at the bottom right pick the song and turn the Save button on or off (`?song=…&save=0`). The demo's `save()` writes nothing: it logs the song to the console and returns a message. Its `onChange()` shows in the same corner. In the console, `demoEditor.getSong()` returns the current text and `demoEditor.save()` saves.

`demo/chord-builder.html` (http://localhost:8098/chord-builder.html) is the Chord Builder with no editor: the song in a text box, the builder, and a readout of what the builder tells its host.

`scripts/site.js` lays the site out: the page at the root, this package's build in `dist/`, and the two peer packages in `vendor/`. The local server (`scripts/demo.js`, no dependencies, 127.0.0.1 only) serves that layout straight from `demo/`, `dist/` and `node_modules/`; set `PORT` to use another port. `npm run build:site` writes the same layout to `.site/` as static files.

GitHub Actions (`.github/workflows/deploy-demo.yml`) builds and tests every pull request, and on a push to `main` publishes `.site/` to GitHub Pages. One-time setting: **Settings → Pages → Source: GitHub Actions**.

## Part of the UkeGeeks family

<img src="docs/images/ukegeeks-mascot-192.png" alt="The UkeGeeks mascot, a dinosaur playing the ukulele" width="96" height="96" align="right">

- **[ukegeeks.org](https://ukegeeks.org)**: edit a song online, the User's Guide, and the blog.
- **[UkeGeeks Songbook](https://github.com/buzcarter/UkeGeeks)**: your own songbook app, run with Node.js or PHP.
- **[Song Editor](https://github.com/buzcarter/song-editor)** (this repo): full-featured editor supporting transposing, choosing amoung styles, chord diagram sizes, and more.
- **[Song Formatter](https://github.com/buzcarter/song-formatter)** chord diagrams and songsheets on your own website.
- **[ACE ChordPro Extension](https://github.com/buzcarter/ace-chordpro-extension)**: ChordPro editing for the Ace code editor.

Not sure which one you need? See [which UkeGeeks tool is right for you](https://ukegeeks.org/projects/).

## License

GPL-3.0-or-later. Copyright 2010–2026 Buz Carter.
