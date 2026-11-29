/**
 * Types for the Song-a-Matic editor's browser bundle (dist/js/ugsEditorPlus.min.js),
 * which defines the globals `ugsEditorPlus` and `ugsChordBuilder`.
 *
 * Shipped as dist/ugsEditorPlus.d.ts. In a host page's TypeScript:
 *
 *   /// <reference types="@ukegeeks/song-editor/browser" />
 *   const editor = ugsEditorPlus.songAmatic.mount(container, { song, save });
 *
 * Only the parts host pages use are described here; the editor's internal parts are
 * on the same globals, but aren't an API.
 *
 * The Chord Builder (`ugsChordBuilder`) has its own file, ugsChordBuilder.d.ts.
 */
/// <reference path="./ugsChordBuilder.d.ts" />

declare namespace UgsEditorPlus {
  /** Features you can turn on or off; see src/js/editor/ugsEditorPlus.options.ts */
  interface Options {
    /**
     * Compatibility for Internet Explorer before IE9. Default `false`.
     * @deprecated Does nothing: Song Formatter ignores it. Kept so pages that set it still work.
     */
    useLegacyIe: boolean;
    /** Folder (with a trailing slash) holding ace-chordpro.min.js. Default `''`: "ace/" next to ugsEditorPlus.min.js. */
    aceUrl: string;
    /** Show the Edit Song box when the page loads. Default `true`. */
    showEditOnLoad: boolean;
    /** Lyrics font size in points: 6, 6.5, 7, 7.5, 8, 8.5, 9, 10, 11, 12, 13, 14. Default `12`. */
    fontSize: number;
    /** Reference diagram size in percent: 40, 65, 80, 90, 100. Default `100`. */
    diagramSize: number;
    /** Where the reference diagrams go. Default `'left'`. */
    diagramPosition: 'left' | 'top' | 'none';
    /** How chord names in the lyrics are shown. Default `'above'`. */
    lyricStyle: 'inline' | 'above' | 'miniDiagrams';
    /** Page width (mock paper). Default `'letter'`. */
    paper: 'letter' | 'a4' | 'screen';
    /**
     * Color theme: frosty, jellyBean, justBlack, krampus, normal, notebook, pumpkin, reversed,
     * western, zombie. Default `'normal'`.
     */
    theme: string;
    /** Tuning for the diagrams: GCEA, DGBE or ADF#B. Default `'soprano'`. */
    tuning: 'soprano' | 'baritone' | 'alternate';
    /** Hide the square brackets around chord names in the lyrics, ex: [Am]. Default `false`. */
    hideChordEnclosures: boolean;
    /** Sort the reference diagrams alphabetically instead of in song order. Default `false`. */
    sortAlphabetical: boolean;
    /** Leave the `commonChords` out of the reference diagrams. Default `false`. */
    ignoreCommonChords: boolean;
    /** Chords left out when `ignoreCommonChords` is on: `['A', 'G']` or `'A, G'`. */
    commonChords: string | string[];
    /**
     * Show a song in one column, ignoring its `{columns}` and `{column_break}`: for a narrow
     * window or screen. Default `false`.
     */
    singleColumn: boolean;
  }

  /** The toolbar's items, for `mount()`'s `toolbar` option; `logo` is the "Uke Geeks Song-a-Matic" title at its right */
  type ToolbarItem = 'edit' | 'appearance' | 'transpose' | 'options' | 'help' | 'logo';

  /**
   * The host's save callback: takes the ChordPro text and returns the message to show next to
   * the Save button (or a promise of one); nothing shows "Saved.". A rejection shows the
   * "problem saving" alert.
   */
  type SaveHandler = (song: string) => SaveResult | PromiseLike<SaveResult>;
  /** The message to show next to the Save button; nothing (null, undefined) shows "Saved." */
  type SaveResult = string | null | undefined | void;

  /**
   * The host's change callback: called with the ChordPro text each time it changes, by
   * typing (the Edit Song box or Fullscreen) or by the editor (Transpose, Reformat, the
   * Chord Builder). Not called for the song the editor opens with.
   */
  type ChangeHandler = (song: string) => void;

  /**
   * An item of the host's own Edit menu (`mount()`'s `editMenu`, `editor.setEditMenu()`):
   * the toolbar's Edit button shows the items in a drop-down instead of the Edit Song box.
   */
  interface EditMenuItem {
    /** The item's text (plain text, not HTML) */
    label: string;
    /** Called when the item is chosen; the menu has closed by then */
    onSelect(): void;
    /** Shows a check mark beside the item. Default `false`. */
    checked?: boolean;
  }

  /** `setSong()`'s options */
  interface SetSongOptions {
    /**
     * Redraw the songsheet with the new text. Default `true`. Pass `false` while the text is
     * half-typed (an open `[` or `{`), then call `setSong()` again once it isn't.
     */
    render?: boolean;
  }

  /** `mount()`'s options: these five plus any of the `Options` */
  interface MountOptions extends Partial<Options> {
    /** The ChordPro text to open. Default `''`. */
    song?: string;
    /** Without it there's no Save button. */
    save?: SaveHandler;
    /** Called with the ChordPro text each time it changes: for an "unsaved changes" mark, autosave... */
    onChange?: ChangeHandler;
    /**
     * The host's own Edit menu: the toolbar's Edit button shows these items instead of the
     * Edit Song box, which then stays closed (`showEditOnLoad` is ignored). For a host that
     * edits the song its own way and passes the text back with `editor.setSong()`.
     */
    editMenu?: EditMenuItem[];
    /** Folder holding the editor images. Default "../img/editor/" from the bundle's folder. */
    imgUrl?: string;
    /**
     * Which toolbar items to show: `{ options: false }` leaves out the Options button, for a
     * host that offers those settings itself (and passes them with `setOptions()`);
     * `{ logo: false }` leaves out the "Uke Geeks Song-a-Matic" title at its right. Items
     * not named are shown. The menus that are left open under their own buttons.
     */
    toolbar?: Partial<Record<ToolbarItem, boolean>>;
  }

  /** What `mount()` returns */
  interface Editor {
    /** The ChordPro text being edited: the Fullscreen editor's while it's open, else the Edit Song box's */
    getSong(): string;
    /**
     * Replaces the song's text, as if it had been typed (`onChange` hears it) and Update
     * clicked: the songsheet, the diagrams and the Transpose menu follow. With
     * `{ render: false }` only the text changes, so `getSong()` and Save have it, and the
     * songsheet waits for the next `setSong()`. Setting the same text again redraws without
     * calling `onChange`.
     */
    setSong(text: string, options?: SetSongOptions): void;
    /**
     * Replaces the Edit button's menu: call it again when a label or check mark changes.
     * `null` or an empty list brings back the Edit Song box.
     */
    setEditMenu(items: EditMenuItem[] | null): void;
    /** Opens the Chord Builder with the song's chords, as its button in the Edit Song box does. */
    openChordBuilder(): void;
    /**
     * Saves now, as the Save button does: the text being edited (Fullscreen's too) goes to
     * `save`, and its message or the "problem saving" alert shows as usual. Resolves true
     * when it saved; false when `save` rejected, or `mount()` got no `save`.
     */
    save(): Promise<boolean>;
    /**
     * Changes options while the song is showing, as the menus and the Options dialog do:
     * `setOptions({ fontSize: 14, singleColumn: true })`. The songsheet redraws once, and
     * the menus and checkboxes show the new values. Options not named stay as they are.
     */
    setOptions(options: Partial<Options>): void;
  }

  /** Starts the editor: `mount()` for new pages, `init()` for pages that already have its markup */
  interface SongAmatic {
    /** Runs the editor on markup already on the page (see `editorHtml()`). */
    init(options?: Partial<Options>): void;
    /** Writes the editor into `container` (an empty element) and renders the song. */
    mount(container: HTMLElement, options?: MountOptions): Editor;
    /** Changes options on a running editor (what `mount()`'s `editor.setOptions()` calls). */
    setOptions(options: Partial<Options>): void;
  }

  /** The Save button: what it calls (`mount()` sets this up from its `save` option) */
  interface UpdateSong {
    /** Saves by posting to the UkeGeeks Songbook server (Songbook 1.5 pages). */
    init(ajaxUri: string, filename: string): void;
    /** Wires the Save button to a save callback (server-rendered pages). */
    setSaveHandler(save: SaveHandler): void;
    /** Saves now, as the Save button does (`mount()`'s `editor.save()`). Resolves true when it saved. */
    save(): Promise<boolean>;
  }

  /** The editor's HTML: the same `editorHtml()` and `escapeHtml()` as `require('@ukegeeks/song-editor')` */
  type Markup = typeof import('./markup');

  /** "fast" (200ms), "normal" (400ms), "slow" (600ms), or milliseconds */
  type Speed = number | string;

  /** A running CSS transition, from `dom.animate()` */
  interface DomAnimation {
    /** the CSS properties it changes */
    props: string[];
    /** its CSS `transition` value */
    css: string;
    /** its timer */
    id?: number;
    /** set when it's a `fadeIn()` or `fadeOut()` */
    fade?: 'in' | 'out';
  }

  /**
   * Tiny DOM helpers (they replaced jQuery); the Songbook's song list page uses them too.
   * Those that accept a null element do nothing with it.
   */
  interface Dom {
    /** The first element matching the CSS selector (within `context`), or null */
    one<E extends HTMLElement = HTMLElement>(selector: string, context?: ParentNode | null): E | null;
    /** Every element matching the CSS selector (within `context`), as an array */
    all<E extends HTMLElement = HTMLElement>(selector: string, context?: ParentNode | null): E[];
    /**
     * Adds `handler` to every element matching the selector, or to the element(s) given.
     * Elements added to the page later don't get it. `this` is the element.
     */
    on(target: string | EventTarget | null | (EventTarget | null)[], eventName: string, handler: (e: any) => void): void;
    /** Is it shown (takes up space on the page)? The same test as jQuery's `:visible`. */
    isVisible(ele: Element | null | undefined): boolean;
    /**
     * Moves CSS properties to new values with a CSS transition. `props` maps a property
     * (`opacity`, `left`...) to its end value, or to `[start, end]`. `onDone` runs when it
     * finishes, not when another animation of the same property replaces it.
     */
    animate(ele: HTMLElement, props: Record<string, string | [string, string]>, speed?: Speed, onDone?: () => void): DomAnimation;
    /** Shows it now (stops any fade) */
    show(ele: HTMLElement | null | undefined): void;
    /** Hides it now (stops any fade) */
    hide(ele: HTMLElement | null | undefined): void;
    /** `show()` if `isShow` is truthy, else `hide()` */
    toggle(ele: HTMLElement | null | undefined, isShow: unknown): void;
    /** Fades it in, from where a fade out got to; nothing if it's showing */
    fadeIn(ele: HTMLElement | null | undefined, speed?: Speed): void;
    /** Fades it out, then hides it; nothing if it's hidden */
    fadeOut(ele: HTMLElement | null | undefined, speed?: Speed): void;
    /** `fadeIn()` if it's hidden or fading out, else `fadeOut()` */
    fadeToggle(ele: HTMLElement, speed?: Speed): void;
    /** Shows a hidden element by growing its height from 0 */
    slideDown(ele: HTMLElement | null | undefined, speed?: Speed): void;
    /** Makes a positioned dialog draggable by its handle (default: the whole element). */
    draggable(ele: HTMLElement, handleSelector?: string): void;
    /** POSTs `data` as JSON and resolves with the JSON response. */
    postJson(uri: string, data: unknown): Promise<any>;
    /** Fires a CustomEvent on document. */
    trigger(eventName: string, detail?: unknown): void;
  }
}

/** The editor (the global `ugsEditorPlus`) */
interface UgsEditorPlus {
  /** The settings in use; `init()` and `mount()` merge theirs in */
  options: UgsEditorPlus.Options;
  /** Starts the editor */
  songAmatic: UgsEditorPlus.SongAmatic;
  /** The Save button */
  updateSong: UgsEditorPlus.UpdateSong;
  /** The editor's HTML */
  markup: UgsEditorPlus.Markup;
  /** DOM helpers */
  dom: UgsEditorPlus.Dom;
}

declare var ugsEditorPlus: UgsEditorPlus;
