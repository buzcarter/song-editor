declare namespace UgsEditorPlus {
	interface SubmenuUi {
		/** Wires the menus' pseudo-selects and shows the current options */
		init(): void;
		/** Clears the "active" and "in use" states in a menu dialog */
		reset(dlg: HTMLElement): void;
		/** The Transpose label back to "Original key" */
		resetTransposeLabel(): void;
		/** The menus show these options' values (the ones named; others stay as they are) */
		sync(options: Partial<Options>): void;
	}
}
interface UgsEditorPlus {
	submenuUi: UgsEditorPlus.SubmenuUi;
}


/**
 * Wires up all the "pseudo-selects" (aka "dropdownlists") on a Tooltip-Dialog boxes on
 * the page; assumes consistent HTML
 * TODO: Refactor -- quite brittle!
 * @class submenuUi
 * @namespace ugsEditorPlus
 */
ugsEditorPlus.submenuUi = (function(){
	/**
	 * attach public members to this object
	 * @property _public
	 * @type JsonObject
	 */
	const _public = {} as UgsEditorPlus.SubmenuUi;

	let _open: { id: string } | null = null;

	/**
	 * attaches event handlers
	 * @method init
	 * @public
	 * @return {[type]} [description]
	 */
	_public.init = function() {
		ugsEditorPlus.themes.loadList('#colorPicker .ugsEditor-pseudoSelect', ugsEditorPlus.options.theme);
		const dom = ugsEditorPlus.dom;
		dom.on('.ugsEditor-enablePseudoSelects label', 'click', onLabelClick);
		dom.on('.ugsEditor-pseudoSelect li', 'click', onOptionClick);
		dom.on(document.body, 'click', closeAll);
		dom.on('.ugsEditor-arrowBox', 'click', doCollapseAllLists);

		syncOptions(ugsEditorPlus.options);
	};

	/**
	 * a list item has been clicked
	 * @method onOptionClick
	 * @param  {event} e
	 * @return {bool} false to kill event bubbling
	 */
	const onOptionClick = function(this: HTMLElement, e: Event){
		const dom = ugsEditorPlus.dom;
		const value = stripHash(dom.find('a', HTMLAnchorElement, this).getAttribute('href') || '');

		// the element holding the "pseudo-select"
		const select = dom.closest(this, 'dd', HTMLElement);
		const id = select.id;
		const actionName = select.getAttribute('data-action') || '';

		// a selection's been made so we hide the (sub) select list
		ugsEditorPlus.dom.hide(select);
		// ...and reset ("uncheck") all items and check ("highlight") this selected item
		setChecked(this);

		onListActive(this, false);
		_open = null;

		// now bubble out the info -- update display to show selected value ...
		const label = getLabel(id);
		dom.find('span', HTMLElement, label).textContent = getLabelText(actionName, value, this);
		dom.closest(label, 'dt', HTMLElement).classList.remove('ugsEditor-active');

		// lastly, execute the action
		ugsEditorPlus.dom.trigger('ugs:option', {
			action: actionName,
			value: value
		});

		// prevent event bubbling
		e.preventDefault();
		e.stopPropagation();
	};

	const setChecked = function(item: Element | null) {
		if (!item) {
			//console.log('item for option not found');
			return;
		}
		const siblings = item.parentElement ? item.parentElement.children : [];
		Array.prototype.forEach.call(siblings, function(sibling: Element) {
			sibling.classList.remove('ugsEditor-checked');
		});
		item.classList.add('ugsEditor-checked');
	};

	/**
	 * the label (in the dt) for the pseudo-select with this id
	 * @method getLabel
	 * @param  {string} id
	 * @return {DOM-element}
	 */
	const getLabel = function(id: string) {
		return ugsEditorPlus.dom.find('label[for="' + cssString(id) + '"]', HTMLLabelElement);
	};

	/**
	 * a value safe to use inside a quoted CSS attribute selector
	 * @method cssString
	 * @param  {string} value
	 * @return {string}
	 */
	const cssString = function(value: unknown) {
		return String(value).replace(/["\\]/g, '\\$&');
	};

	const syncOptions = function(options: Partial<UgsEditorPlus.Options>) {
		let item: Element | null, id: string;
		const map = [{
				action: 'zoomFonts',
				value: options.fontSize
			}, {
				action: 'zoomDiagrams',
				value: options.diagramSize
			}, {
				action: 'layout',
				value: options.diagramPosition
			}, {
				action: 'paper',
				value: options.paper
			}, {
				action: 'colors',
				value: options.theme
			}, {
				action: 'tuning',
				value: options.tuning
			}, {
				action: 'placement',
				value: options.lyricStyle
			}];

		for (let i = map.length - 1; i >= 0; i--) {
			const entry = map[i];
			if (!entry || entry.value === undefined) {
				continue;
			}
			item = ugsEditorPlus.dom.one('[data-action="' + entry.action + '"] a[href="#' + cssString(entry.value) + '"]');
			if (!item) {
				continue;
			}
			item = ugsEditorPlus.dom.closest(item, 'li', HTMLElement);
			id = ugsEditorPlus.dom.closest(item, 'dd', HTMLElement).id;
			setChecked(item);
			ugsEditorPlus.dom.find('span', HTMLElement, getLabel(id)).textContent = getLabelText(entry.action, entry.value, item);
		}
	};

	/**
	 * Label has been clicked, show associated options dialog box.
	 * Watch for 2-clicks on same label (should hide on second click)
	 * @method onLabelClick
	 * @param  {event} e
	 * @return {bool} false to kill event bubbling
	 */
	const onLabelClick = function(this: HTMLElement, e: Event){
		const id = this.getAttribute('for') || '';
		setActiveLabel(this);
		ugsEditorPlus.dom.show(document.getElementById(id));
		onListActive(this, true);
		if (_open !== null) {
			ugsEditorPlus.dom.hide(document.getElementById(_open.id));
		}
		if (_open !== null && _open.id === id) {
			_open = null;
		}
		else {
			_open = {
				"id": id
			};
		}

		// prevent event bubbling
		e.preventDefault();
		e.stopPropagation();
	};

	/**
	 * clears "active" & "in use" states within the (tooltip) dialog
	 * @method reset
	 * @param  {DOM-element} dlg
	 */
	_public.reset = function(dlg){
		ugsEditorPlus.dom.all('dt', dlg).forEach(function(dt) {
			dt.classList.remove('ugsEditor-active');
		});
		ugsEditorPlus.dom.all('.ugsEditor-event-userSelecting', dlg).forEach(function(ele) {
			ele.classList.remove('ugsEditor-event-userSelecting');
		});
	};

	const setActiveLabel = function(label: HTMLElement){
		const dom = ugsEditorPlus.dom;
		Array.prototype.forEach.call(dom.closest(label, 'dl', HTMLElement).children, function(child: Element) {
			if (child.tagName === 'DT') {
				child.classList.remove('ugsEditor-active');
			}
		});
		dom.closest(label, 'dt', HTMLElement).classList.add('ugsEditor-active');
	};

	/**
	 * trying prevent the options not being set from being too distractive --
	 * (trying and clearly failing)
	 * @method onListActive
	 * @param  {DOM-elemnt}  ele     [description]
	 * @param  {Boolean} isInUse [description]
	 * @return void
	 */
	const onListActive = function(ele: Element, isInUse: boolean){
		const wrap = ele.closest('.ugsEditor-enablePseudoSelects');
		if (wrap) {
			wrap.classList.toggle('ugsEditor-event-userSelecting', isInUse);
		}
	};

	/**
	 * @method  doCollapseAllLists
	 * @param  {event} e
	 * @return bool
	 */
	const doCollapseAllLists = function(this: HTMLElement, e: Event){
		if (e.target instanceof Element && e.target.matches('a')){
			return;
		}
		ugsEditorPlus.dom.all('dd', this).forEach(ugsEditorPlus.dom.hide);
		_open = null;
		e.preventDefault();
		e.stopPropagation();
	};

	/**
	 * user clicked off the current dialog -- close 'em all
	 * @method closeAll
	 * @param  {event} e
	 */
	const closeAll = function(){
		ugsEditorPlus.dom.all('.ugsEditor-arrowBox').forEach(function(box) {
			ugsEditorPlus.dom.fadeOut(box, 270);
		});
		ugsEditorPlus.topMenus.makeAllInactive();
	};

	const stripHash = function(value: string){
		return (value[0] === '#') ? value.substr(1) : value;
	};

	/* ----------------------------------------------------------------------------------- *|
	|* Display Text Methods
	|* ----------------------------------------------------------------------------------- */

	/**
	 * used to construct the descriptions for current values
	 * @property _descriptions
	 * @private
	 * @type {JSON}
	 */
	const _desriptions = {
		'zoomDiagrams' : ['Tiny', 'Small', 'Medium', 'Large', 'Stupid Large'],
		'layout' : ['Reference diagrams on left', 'Reference diagrams at top', 'No reference diagrams'],
		'placement' : ['Chord names inline with lyrics', 'Chord names above lyrics', 'Names & diagrams above lyrics'],
		'tuning' : ['(GCEA) Standard tuning', '(DGBE) Baritone tuning', '(ADF#B) alternate tuning']
	};

	/**
	 * Builds a descriptor string of the current values for the pseudo-select labels
	 * @method getLabelText
	 * @param  {string} action
	 * @param  {string} value
	 * @param  {DOM-element} ele the selected list item (LI)
	 * @return {string}
	 */
	const getLabelText = function(action: string, value: string | number, ele: Element){
		const index = ele.parentElement ? Array.prototype.indexOf.call(ele.parentElement.children, ele) : -1;

		switch (action){
			case 'paper':
				return 'Width ' + ele.textContent;
			case 'zoomFonts':
				return 'Font size ' + value + 'pt';
			case 'zoomDiagrams':
				return _desriptions.zoomDiagrams[index] + ' diagrams';
			case 'colors':
				return ugsEditorPlus.themes.getDescription(String(value));
			case 'transpose': {
				if (value === 'up_0'){
					return 'Original key';
				}
				const txt = ele.textContent || '';
				return txt.replace(' ', ' steps - "') + '"';
			}
			default: {
				// an action without descriptions, or an item past their end, gets an empty label
				const descriptions = (_desriptions as Record<string, string[]>)[action];
				return (descriptions && descriptions[index]) || '';
			}
		}
	};

	_public.resetTransposeLabel = function(){
		ugsEditorPlus.dom.find('span', HTMLElement, getLabel('transposePicker')).textContent = 'Original key';
	};

	/**
	 * The menus show these options' values (`songAmatic.setOptions()`)
	 * @method sync
	 * @param options {Partial<Options>} only the named ones change
	 */
	_public.sync = function(options) {
		syncOptions(options);
	};

	// ---------------------------------------
	// return public interface "JSON handle"
	// ---------------------------------------
	return _public;

}());
