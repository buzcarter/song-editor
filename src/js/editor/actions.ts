declare namespace UgsEditorPlus {
	/** The song's elements on the page */
	interface SongElements {
		songText: HTMLElement;
		/** an <article> */
		songContainer: HTMLElement;
		/** the Edit Song box */
		cpmSource: HTMLTextAreaElement;
		scalableArea: HTMLElement;
	}
	interface Actions {
		/** Reads the page, listens for "ugs:option" events and applies `ugsEditorPlus.options` */
		init(): void;
		/** Redraws the song from the Edit Song box; `isDoBackup` makes it the new "original" for transposing */
		run(isDoBackup?: boolean, isLive?: boolean): void;
		/** Applies the named options (`songAmatic.setOptions()`), redrawing the song once if any needs it */
		apply(options: Partial<Options>): void;
	}
	/**
	 * The settings an "ugs:option" event can change, and each one's value. Menus send the
	 * clicked item's value (its href without the "#"); the Options dialog's checkboxes send booleans.
	 */
	interface OptionValues {
		zoomFonts: string;
		zoomDiagrams: string;
		layout: string;
		placement: string;
		tuning: string;
		colors: string;
		transpose: string;
		paper: string;
		update: string;
		showEnclosures: boolean;
		hideCommonChords: boolean;
		sortAlphabetical: boolean;
		setCommonChords: string | string[];
		singleColumn: boolean;
	}
	/** An "ugs:option" event's detail: a menu or the Options dialog changed a setting */
	type OptionChange = { [A in keyof OptionValues]: { action: A; value: OptionValues[A] } }[keyof OptionValues];
}
interface DocumentEventMap {
	'ugs:option': CustomEvent<UgsEditorPlus.OptionChange>;
}
interface UgsEditorPlus {
	actions: UgsEditorPlus.Actions;
}

/**
 * Does the work by providing "doAction" method to respond to events (does not
 * attach event handlers); Modifes some page elements -- adjust CSS classes on page,
 * runs Scriptasaurus, etc.
 * @class actions
 * @namespace ugsEditorPlus
 * @module ugsEditorPlus
 */
ugsEditorPlus.actions = (function() {
	/**
	 * attach public members to this object
	 * @property _public
	 * @public
	 * @type JsonObject
	 */
	const _public = {} as UgsEditorPlus.Actions;

	/**
	 * associative array/JSON handles to key/frequently accessed DOM Elements (see init()
	 * @property _ele
	 * @private
	 * @type {JSON}
	 */
	let _ele = {} as UgsEditorPlus.SongElements;

	// misc
	let _song: UgsEditorPlus.Song | null = null;
	//
	let _originalSource: string | null = null;
	// what Transpose last put in the box, and how many steps from the original that was:
	// text that differs from it was typed since (see rebaseOnTypedText)
	let _transposedText: string | null = null;
	let _transposeSteps = 0;
	let _originalChords: string[] = [];

	const _regEx = {
		safe: /^([A-G][#b]?)(m|m6|7|m7|dim|maj7|6|sus2|sus4|aug|9)?$/
	};

	/**
	 * associative array/JSON of last click value used; intended to be used to prevent
	 * rerunning more expensize operations unnecessailry (when the value didn't actually change)
	 * @property _prevValues
	 * @type {JSON}
	 */
	const _prevValues: Record<string, string> = {
		'placement' : 'above',
		'transpose' : 'up_0'
	};

	/**
	 * Sets up this class; modifies form elements; attaches event handlers, etc
	 * @method init
	 * @public
	 */
	_public.init = function() {
		const dom = ugsEditorPlus.dom;
		_ele = {
			songText : dom.byId('ukeSongText', HTMLElement),
			songContainer : dom.byId('ukeSongContainer', HTMLElement),
			cpmSource : dom.byId('chordProSource', HTMLTextAreaElement),
			scalableArea : dom.byId('scalablePrintArea', HTMLElement)
		};

		document.addEventListener('ugs:option', function(e) {
			doAction(e.detail);
		});

		syncOptions(ugsEditorPlus.options);
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Common "All Powerful" Helper Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * Executes the requested Action using passed in Value
	 * @method doAction
	 * @private
	 * @param change {OptionChange} the event's detail: the Action's name (one of those in the switch below)
	 *   and its value (a string from a menu, a boolean from a checkbox)
	 */
	const doAction = function(change: UgsEditorPlus.OptionChange) {
		if (applyAction(change)) {
			_public.run();
		}
	};

	/**
	 * Does one Action; returns true when the song must be redrawn (Scriptasaurus rerun) for it.
	 * @method applyAction
	 * @private
	 * @param change {OptionChange}
	 * @return {Boolean}
	 */
	const applyAction = function(change: UgsEditorPlus.OptionChange): boolean {
		// actions that modify song's HTML or reference diagrams require rerunning Scriptasaurus
		let runRequired = false;
		// (for the log below: events come from the page, so an unknown action can still arrive)
		const action: string = change.action, value: unknown = change.value;

		switch (change.action){
			case 'zoomFonts':
				doSetFontSize(change.value);
				break;
			case 'zoomDiagrams':
				doSetDiagramSize(change.value);
				break;
			case 'layout':
				doLayout(change.value);
				break;
			case 'placement':
				runRequired = doPlacement(change.value);
				break;
			case 'tuning':
				doTuning(change.value);
				runRequired = true;
				break;
			case 'colors':
				doSetTheme(change.value);
				runRequired = true;
				break;
			case 'transpose':
				doTranspose(change.value);
				break;
			case 'paper':
				doSetPageWidth(change.value);
				break;
			case 'showEnclosures':
				setEnclosureVisible(change.value);
				runRequired = true;
				break;
			case 'hideCommonChords':
				setIgnoreCommon(change.value);
				runRequired = true;
				break;
			case 'sortAlphabetical':
				setSortAlphabetical(change.value);
				runRequired = true;
				break;
			case 'setCommonChords':
				setCommonChordsList(change.value);
				runRequired = ukeGeeks.settings.opts.ignoreCommonChords;
				break;
			case 'singleColumn':
				setSingleColumn(change.value);
				break;
			case 'update':
				doUpdate();
				break;
			default:
				console.log('Unrecognized ' + action + ' > ' + value);
		}

		return runRequired;
	};

	/**
	 * Applies the named options, each as its menu or checkbox would, then redraws once if
	 * any of them needs it. `ugsEditorPlus.options` already has the new values.
	 * @method apply
	 * @public
	 * @param options {Partial<Options>}
	 */
	_public.apply = function(options: Partial<UgsEditorPlus.Options>) {
		const changes: UgsEditorPlus.OptionChange[] = [];
		if (options.fontSize !== undefined) changes.push({ action: 'zoomFonts', value: String(options.fontSize) });
		if (options.diagramSize !== undefined) changes.push({ action: 'zoomDiagrams', value: String(options.diagramSize) });
		if (options.diagramPosition !== undefined) changes.push({ action: 'layout', value: options.diagramPosition });
		if (options.paper !== undefined) changes.push({ action: 'paper', value: options.paper });
		if (options.theme !== undefined) changes.push({ action: 'colors', value: options.theme });
		if (options.tuning !== undefined) changes.push({ action: 'tuning', value: options.tuning });
		if (options.lyricStyle !== undefined) changes.push({ action: 'placement', value: options.lyricStyle });
		if (options.hideChordEnclosures !== undefined) changes.push({ action: 'showEnclosures', value: !options.hideChordEnclosures });
		if (options.sortAlphabetical !== undefined) changes.push({ action: 'sortAlphabetical', value: options.sortAlphabetical });
		// the list before the switch, so turning it on uses the new list
		if (options.commonChords !== undefined) changes.push({ action: 'setCommonChords', value: options.commonChords });
		if (options.ignoreCommonChords !== undefined) changes.push({ action: 'hideCommonChords', value: options.ignoreCommonChords });
		if (options.singleColumn !== undefined) changes.push({ action: 'singleColumn', value: options.singleColumn });

		let runRequired = false;
		for (const change of changes) {
			runRequired = applyAction(change) || runRequired;
		}
		if (runRequired) {
			_public.run();
		}
	};

	const syncOptions = function(options: UgsEditorPlus.Options) {
		// direct menus
		doSetFontSize(options.fontSize);
		doSetDiagramSize(options.diagramSize);
		doLayout(options.diagramPosition);
		doSetPageWidth(options.paper);
		doSetTheme(options.theme);
		doTuning(options.tuning);
		doPlacement(options.lyricStyle);

		// advanced options
		setEnclosureVisible(!options.hideChordEnclosures);
		setIgnoreCommon(options.ignoreCommonChords);
		setCommonChordsList(options.commonChords);
		setSortAlphabetical(options.sortAlphabetical);
		setSingleColumn(options.singleColumn);
	};

	/**
	 * Rerun for new song text; updates UI
	 * @method doUpdate
	 * @private
	 */
	const doUpdate = function(){
		_public.run(true);
	};

	/**
	 * Rebuilds song, info, chord diagrams using current settings.
	 * @method run
	 * @param isDoBackup {bool} true forces backup; optional, default false.
	 * @param isLive {bool} true when the host page redraws as its user types (songText.set()):
	 *   the Reformat offer isn't shown again once it has been declined. Optional, default false.
	 */
	_public.run = function(isDoBackup?: boolean, isLive?: boolean){
		isDoBackup = (arguments.length > 0) && isDoBackup;
		// run(markup) HTML-escapes the raw (untrusted) ChordPro text for us
		_song = ukeGeeks.scriptasaurus.run(_ele.cpmSource.value);

		if (_song && _song.chords.length < 1){
			ugsEditorPlus.autoReformat.run(_ele, isLive);
		}

		if (_song){
			ugsEditorPlus.songUi.update(_song);

			// maintains last copy of USER edited song -- used for transpose etc
			if (isDoBackup || (_originalSource === null)) {
				_originalSource = _ele.cpmSource.value;
				_originalChords = _song.chords;
				const key = _song.key !== '' ? _song.key : (_song.chords[0] ?? '');
				resetTranspose(key);
			}
		}
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Zoom Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * Zooms (scales) fonts
	 * @method doSetFontSize
	 * @private
	 * @param value {string|number} point-size: the clicked menu item's value (string) or options.fontSize (number)
	 */
	const doSetFontSize = function(value: string | number) {
		const pt = parseFloat(String(value));
		_ele.scalableArea.style.fontSize = pt + 'pt';
	};

	/**
	 * Zooms (scales) chord diagrams
	 * @method doSetDiagramSize
	 * @private
	 * @param value {string} percentage, integer between 0 and, well, 100?; value of the clicked value item
	 */
	const doSetDiagramSize = function(value: string | number) {
		const prct = parseInt(String(value), 10) / 100;
		// apologies for the magic number...
		const columnWidth = Math.round(prct * 225);

		const s = ugsEditorPlus.styles.getSheet('ugsEditorCss');
		// the editor's stylesheet has these rules; without them (or without title="ugsEditorCss"), say so
		const rule = function(selector: string) {
			const found = s.find(selector);
			if (!found) {
				throw new Error('ugsEditorPlus: no "' + selector + '" rule in the stylesheet titled "ugsEditorCss"');
			}
			return found;
		};
		let m = rule('.scalablePrintArea .ugs-diagrams-wrap svg');
		m.style.width = Math.round(prct * ukeGeeks.settings.fretBox.width) +'px';
		m.style.height = Math.round(prct * ukeGeeks.settings.fretBox.height) +'px';

		m = rule('.scalablePrintArea .ugs-diagrams-wrap');
		m.style.width = columnWidth +'px';

		m = rule('.scalablePrintArea .ugs-source-wrap');
		m.style.marginLeft = (25 + columnWidth) +'px';
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Layout (Reference Diagram Position) Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * Changes positions for Reference Chord Diagrams -- handled entirely via CSS classes
	 * @method doLayout
	 * @private
	 * @param value {string} value of the clicked value item
	 */
	const doLayout = function(value: string){
		const classes = document.body.classList;
		classes.toggle('diagramsOnTop', value === 'top');
		classes.toggle('diagramsOnSide', value === 'left');
		classes.toggle('ugsHideDiagrams', value === 'none');
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Chord Name Placement Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * Chord Name placement (&amp; "Mini-chord diagrams"). Returns true if Scriptasaurus should be rerun.
	 * @method doPlacement
	 * @private
	 * @param value {string} value of the clicked value item
	 * @return {Boolean}
	 */
	const doPlacement = function(value: string){
		let isRunRequired = false;
		ukeGeeks.toolsLite.setClass(_ele.songContainer, 'ugsInline', (value === 'inline'));

		// NOTE: ugs already adds the "chord diagrams above" class based on setting,
		// BUT does NOT remove it!!!!
		const isMiniDiagrams = (value === 'miniDiagrams');
		if (!isMiniDiagrams){
			ukeGeeks.toolsLite.removeClass(_ele.songContainer, 'ugsInlineDiagrams');
		}

		if (isMiniDiagrams || (_prevValues.placement === 'miniDiagrams')){
			ukeGeeks.settings.inlineDiagrams = isMiniDiagrams;
			isRunRequired = true;
		}
		else if (!isMiniDiagrams && (_prevValues.placement !== 'miniDiagrams')) {
			// we're jumping between "above" and "inline", either way we need to
			// manually fix the overlaps
			ukeGeeks.overlapFixer.Fix(_ele.songText);
		}

		_prevValues.placement = value;

		return isRunRequired;
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Color Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * Change the color scheme -- requires changing CSS Class and reruning (to regenerate reference chord diagrams)
	 * @method doSetTheme
	 * @private
	 * @param value {string} value of the clicked value item
	 */
	const doSetTheme = function(value: string) {
		 ugsEditorPlus.themes.set(value);
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Page Width Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * (option dialog) changes body class, moving the right page edge
	 * @method doSetPageWidth
	 * @private
	 * @param value {string} currently selected option value
	 */
	const doSetPageWidth = function(value: string){
		const opts = ['letter', 'a4', 'screen'];
		const classes = document.body.classList;
		for(let i = 0; i < opts.length; i++){
			classes.remove('pageWidth_' + opts[i]);
		}
		classes.add('pageWidth_' + value);
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Instrument & Tuning Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * Change the instrument (tuning)
	 * @method doTuning
	 * @private
	 * @param value {string} value of the clicked value item
	 */
	const doTuning = function(value: string){
		let tuning: number = ukeGeeks.definitions.instrument.sopranoUke,
			msg = '<strong>GCEA</strong> Standard Ukulele';

		if (value === 'baritone') {
			tuning = ukeGeeks.definitions.instrument.baritoneUke;
			msg = '<strong>DGBE</strong> Baritone Ukulele';
		}

		if (value === 'alternate') {
			tuning = ukeGeeks.definitions.instrument.alternateUke;
			msg = '<strong>ADF#B</strong> alternate tuning';
		}

		ugsEditorPlus.dom.byId('footTuningInfo', HTMLElement).innerHTML = msg;
		ukeGeeks.scriptasaurus.setTuningOffset(tuning);
	};

	/**
	 * Parses Value to decide number of steps "up" or "down", then fires off transpose
	 * @method doTranspose
	 * @private
	 * @param value {string} value of the clicked value item
	 */
	const doTranspose = function(value: string){
		const sign = value[0] === 'u' ? 1 : -1;
		const steps = parseInt(value.slice(-1), 10);
		transpose(sign * steps);
	};

	/**
	 * Rebuilds song as "run", but first transposes chords
	 * @method transpose
	 * @param steps {int} number of semitones, +/-6
	 */
	const transpose = function(steps: number){
		rebaseOnTypedText();
		const safeChords = [];
		let bad = '';

		// find "shiftable" chords
		for (const chord of _originalChords) {
			if (_regEx.safe.test(chord)) {
				safeChords.push(chord);
			}
			else {
				bad += chord + ', ';
			}
		}

		if (bad.length > 0){
			if (!confirm('Sorry, but some of your chords can\'t be transposed:\n' + bad + '\n\nDo you want to continue anyway?')){
				return;
			}
		}

		// (run() keeps the original song before anything can transpose)
		if (_originalSource === null) {
			return;
		}
		const s = shiftText(_originalSource, safeChords, steps);

		// manipulations done, ready to...
		_ele.cpmSource.value = s;
		_transposedText = s;
		_transposeSteps = steps;
		ugsEditorPlus.songText.changed();
		_public.run();

	};

	/**
	 * The song's text with the given chords, and its {key}, moved by steps semitones.
	 * @method shiftText
	 * @private
	 * @param text {string} ChordPro text
	 * @param chords {string[]} the chord names to move ("safe" ones: shift() knows them)
	 * @param steps {int} semitones, +/-
	 * @return {string}
	 */
	const shiftText = function(text: string, chords: string[], steps: number): string {
		const newChords = ukeGeeks.transpose.shiftChords(chords, steps);
		let s = text;
		let rEx;

		// "safe" (temp) rename chords (prepend noise "ugsxx_" so a renamed G will be distinguisable from a new G)
		for (let i = 0; i < chords.length; i++) {
			rEx = new RegExp('\\[' + chords[i] + '\\]', 'g');
			s = s.replace(rEx, '[ugsxx_' + i + ']');
		}

		// final rename; placeholder names to desired names
		for (let i = 0; i < newChords.length; i++) {
			rEx = new RegExp('\\[ugsxx_' + i + '\\]', 'g');
			s = s.replace(rEx, '[' + newChords[i] + ']');
		}

		// find & replace {key} command (if present)
		rEx = /^\s*\{\s*(key|k)\s*:\s*(\S*?)\s*\}\s*$/im;
		const m = s.match(rEx);
		if (m) {
			const key = m[2] ?? '';
			// (shift() knows every "safe" chord)
			const newKey = (key !== '') && _regEx.safe.test(key) ? ukeGeeks.transpose.shift(key, steps) : null;
			if (newKey !== null) {
				s = s.replace(rEx, m[0].replace(key, newKey));
			}
		}
		return s;
	};

	/** the distinct chord names in a song's [brackets], in order */
	const chordsIn = function(text: string): string[] {
		const names: string[] = [];
		for (const m of text.matchAll(/\[([^\]]+)\]/g)) {
			const name = m[1] ?? '';
			if (name !== '' && names.indexOf(name) < 0) {
				names.push(name);
			}
		}
		return names;
	};

	/**
	 * When the song was typed in since the last Update or Transpose (the Edit Song box or
	 * Fullscreen, without clicking Update), makes that text the original Transpose counts
	 * from: moved back by the steps already applied, so "+5" still means five steps from
	 * the original key. Without this, Transpose dropped what was typed.
	 * @method rebaseOnTypedText
	 * @private
	 */
	const rebaseOnTypedText = function() {
		const current = ugsEditorPlus.songText.get();
		const expected = _transposedText !== null ? _transposedText : _originalSource;
		if (_originalSource === null || current === expected) {
			return;
		}
		const typedChords = chordsIn(current).filter((chord) => _regEx.safe.test(chord));
		_originalSource = _transposeSteps === 0 ? current : shiftText(current, typedChords, -_transposeSteps);
		_originalChords = chordsIn(_originalSource);
		_transposedText = null;
		_transposeSteps = 0;
	};

 /**
	 * Sets Transpose menu's selected value to "Original"; adds example chord names
	 * @method resetTranspose
	 * @private
	 * @param keyChord {string}
	 */
	const resetTranspose = function(keyChord: string) {
		const ul = ugsEditorPlus.dom.byId('transposeOptions', HTMLElement);
		const items = ul.getElementsByTagName('li');
		let sample;
		let steps = -6;

		_prevValues['transpose'] = 'up_0';
		_transposedText = null;
		_transposeSteps = 0;

		ugsEditorPlus.submenuUi.resetTransposeLabel();

		for (const item of items) {
			ukeGeeks.toolsLite.removeClass(item, 'ugsEditor-checked');
			sample = (keyChord.length < 1) ? '' : ukeGeeks.transpose.shift(keyChord, steps);
			// (shift() returns null for a chord it doesn't know; innerHTML treated that as '')
			const em = item.getElementsByTagName('em')[0];
			if (em) {
				em.innerHTML = sample || '';
			}
			if (steps === 0) {
				ukeGeeks.toolsLite.addClass(item, 'ugsEditor-checked');
			}
			steps++;
		}
	};

	/* ----------------------------------------------------------------------------------- *|
	|* "Other Options" Methods
	|* ----------------------------------------------------------------------------------- */
	// a grab bag of single, odd switches... mea culpa

	/**
	 * (option dialog) change whether to show/hide the bracket characters
	 * @method setEnclosureVisible
	 * @private
	 * @param isVisible {bool}
	 */
	const setEnclosureVisible = function(isVisible: boolean){
		ukeGeeks.settings.opts.retainBrackets = isVisible;
	};

	/**
	 * (option dialog) change whether reference diagrams are sorted alphabetically or by their "song order"
	 * @method setSortAlphabetical
	 * @private
	 * @param isAlphabetical {bool}
	 */
	const setSortAlphabetical = function(isAlphabetical: boolean) {
		ukeGeeks.settings.opts.sortAlphabetical = isAlphabetical;
	};

	/**
	 * One column, or the song's own {columns}: a class on the song's <article>; the CSS does the rest
	 * @method setSingleColumn
	 * @private
	 * @param isSingle {bool}
	 */
	const setSingleColumn = function(isSingle: boolean) {
		_ele.songContainer.classList.toggle('ugsEditor-singleColumn', !!isSingle);
	};

	/**
	 * "Ignore Common" was checked, need to update master chord diagrams
	 * @method setIgnoreCommon
	 * @private
	 * @param isIgnore {bool}
	 */
	const setIgnoreCommon = function(isIgnore: boolean){
		ukeGeeks.settings.opts.ignoreCommonChords = isIgnore;
	};

	/**
	 * the list of common chords has been change; update UGS setting
	 * @method setCommonChordsList
	 * @private
	 * @param chordList {mixed} Either string, as comma seperated values list, or array of chord names
	 * @return {void}
	 */
	const setCommonChordsList = function(chordList: string | string[]) {
		if (typeof chordList === 'string') {
			const inputList = chordList.split(/[ ,]+/);
		const cleanList = [];

		for (const input of inputList) {
			const c = ukeGeeks.toolsLite.trim(input);
			if (c.length > 0){
				cleanList.push(c);
			}
		}

			chordList = cleanList;
		}

		ukeGeeks.settings.commonChords = chordList;
	};

	// ---------------------------------------
	// return public interface "JSON handle"
	// ---------------------------------------
	return _public;

}());
