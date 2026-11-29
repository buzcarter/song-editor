'use strict';
/**
 * The browser bundle in jsdom, with the real Song Formatter.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadEditorPage, SAMPLE_SONG, tick } = require('./helpers');
const { editorHtml } = require('../dist/markup.js');

test('keeps the ugsEditorPlus global and its parts', () => {
  const { window, errors } = loadEditorPage();
  const ugs = window.ugsEditorPlus;
  for (const name of ['dom', 'options', 'actions', 'songAmatic', 'updateSong', 'markup', 'chordBuilder', 'resize']) {
    assert.ok(ugs[name], `ugsEditorPlus.${name}`);
  }
  assert.equal(typeof ugs.songAmatic.init, 'function');
  assert.equal(typeof ugs.songAmatic.mount, 'function');
  assert.equal(typeof window.ugsChordBuilder, 'object');
  assert.deepEqual(errors, []);
});

test('mount() writes the editor and renders the song', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });

  assert.equal(document.getElementById('songTitle').textContent, 'Fixture Song');
  assert.equal(document.getElementById('songArtist').textContent, 'The Testers');
  assert.ok(document.querySelectorAll('#ukeChordsCanvas svg').length >= 4, 'reference diagrams drawn');
  assert.match(document.getElementById('ukeSongText').textContent, /Hello/);
  assert.ok(document.body.classList.contains('editableSongPage'));
  assert.equal(document.getElementById('saveBtn'), null, 'no Save button without save()');
  assert.equal(editor.getSong(), SAMPLE_SONG);
  assert.deepEqual(errors, []);
});

test('mount() passes options through to the editor', () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    aceUrl: '/vendor/ace/',
    showEditOnLoad: false,
  });
  assert.equal(window.ugsEditorPlus.options.aceUrl, '/vendor/ace/');
  assert.equal(document.getElementById('songSourceDlg').style.display, 'none');
});

test('Save calls the host save() with the song and shows its message', async () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const saved = [];
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    imgUrl: '/assets/img/',
    save: async (text) => {
      saved.push(text);
      return 'Saved it!';
    },
  });
  assert.equal(document.getElementById('loadingSpinner').getAttribute('src'), '/assets/img/busy.gif');

  document.getElementById('chordProSource').value = SAMPLE_SONG + '[C]more\n';
  document.getElementById('saveBtn').click();
  document.getElementById('saveBtn').click(); // ignored while saving
  await tick(10);

  assert.deepEqual(saved, [SAMPLE_SONG + '[C]more\n']);
  assert.equal(document.getElementById('sourceFeedback').textContent, 'Saved it!');
  assert.deepEqual(errors, []);
});

test('a failed save shows the alert', async () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  const alerts = [];
  window.alert = (msg) => alerts.push(msg);
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    save: () => Promise.reject(new Error('disk full')),
  });
  document.getElementById('saveBtn').click();
  await tick(10);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /problem saving/);
});

test('legacy pages: markup on the page, init() and updateSong.init() post to the server', async () => {
  const markup = editorHtml({ canSave: true, title: 'Fixture Song', body: SAMPLE_SONG });
  const { window, document, errors } = loadEditorPage({ body: markup });
  const posts = [];
  window.fetch = async (uri, req) => {
    posts.push({ uri, body: JSON.parse(req.body) });
    return { ok: true, json: async () => ({ HasErrors: false, Message: 'Song updated.' }) };
  };

  window.ugsEditorPlus.songAmatic.init({});
  window.ugsEditorPlus.updateSong.init('/ajaxupdatesong', 'fixture.cpm.txt');
  assert.ok(document.querySelectorAll('#ukeChordsCanvas svg').length >= 4);

  document.getElementById('saveBtn').click();
  await tick(10);
  assert.deepEqual(posts, [{
    uri: '/ajaxupdatesong',
    body: { handler: 'ugs_update_81jr', filename: 'fixture.cpm.txt', song: SAMPLE_SONG },
  }]);
  assert.equal(document.getElementById('sourceFeedback').textContent, 'Song updated.');
  assert.deepEqual(errors, []);
});

test('a song with HTML entities comes back from getSong() unchanged', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const song = '{title: Rock &amp; Roll}\n{subtitle: Lyrics &amp; Music &copy; 1933}\n[C]Tom & Jerry &lt;3\n';
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song });
  assert.equal(editor.getSong(), song);
  // the songsheet still shows the entities as characters
  assert.equal(document.getElementById('songTitle').textContent, 'Rock & Roll');
  assert.deepEqual(errors, []);
});

test('getSong() returns the Fullscreen editor text while it is open', async () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  // stand-ins for loading Ace (jsdom loads no scripts from URLs)
  let aceText = '';
  window.LazyLoad.js = (url, callback) => callback();
  window.ace = {
    edit: () => ({
      setTheme() {}, getSession: () => ({ setMode() {} }), setOptions() {}, gotoLine() {},
      setValue(text) { aceText = text; },
      getValue: () => aceText,
      on() {},
    }),
  };
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });

  document.querySelector('.ugsEditor-resizeBtn').click(); // open Fullscreen
  assert.equal(aceText, SAMPLE_SONG, 'Ace gets the song');
  aceText = SAMPLE_SONG + '[G]typed in Fullscreen\n';
  assert.equal(editor.getSong(), aceText);
  assert.equal(document.getElementById('chordProSource').value, SAMPLE_SONG, 'the Edit Song box is not updated yet');

  document.querySelector('#aceHeader a').click(); // Exit fullscreen
  assert.equal(document.getElementById('chordProSource').value, aceText);
  assert.equal(editor.getSong(), aceText);
  assert.deepEqual(errors, []);
});

/** A stand-in for Ace, like the real one: setValue() empties the document, then fills it, firing "change" each time. */
function fakeAce(window) {
  let text = '';
  const handlers = [];
  const fire = () => handlers.forEach((h) => h());
  window.LazyLoad.js = (url, callback) => callback();
  window.ace = {
    edit: () => ({
      setTheme() {}, getSession: () => ({ setMode() {} }), setOptions() {}, gotoLine() {},
      setValue(next) { text = ''; fire(); text = next; fire(); },
      getValue: () => text,
      on(name, handler) { if (name === 'change') handlers.push(handler); },
    }),
  };
  return { type(next) { text = next; fire(); } };
}

const typeInBox = (window, document, text) => {
  const box = document.getElementById('chordProSource');
  box.value = text;
  box.dispatchEvent(new window.Event('input', { bubbles: true }));
};

test('onChange is called when the song changes, not when it opens', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const changes = [];
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    onChange: (text) => changes.push(text),
  });
  assert.deepEqual(changes, [], 'opening the song is not a change');

  typeInBox(window, document, SAMPLE_SONG + '[C]more\n');
  typeInBox(window, document, SAMPLE_SONG + '[C]more\n'); // the same text: no second call
  assert.deepEqual(changes, [SAMPLE_SONG + '[C]more\n']);
  assert.deepEqual(errors, []);
});

test('onChange hears Transpose and the Chord Builder', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const changes = [];
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    onChange: (text) => changes.push(text),
  });

  window.ugsEditorPlus.dom.trigger('ugs:option', { action: 'transpose', value: 'up_2' });
  assert.equal(changes.length, 1, 'Transpose');
  assert.match(changes[0], /\[D\]Hello \[Bm\]there/);
  assert.equal(changes[0], editor.getSong());

  // open the song's own chord in the Chord Builder, rename it and save it
  document.querySelector('#cdBldPick li[data-id]:not(.ugsEditor-newChord)').click();
  const name = document.getElementById('cdBldChordName');
  name.value = 'Zz9';
  name.dispatchEvent(new window.Event('keyup'));
  document.getElementById('cdBldSaveBtn').click();
  assert.equal(changes.length, 2, 'Chord Builder');
  assert.match(changes[1], /\{define: Zz9 frets/);
  assert.deepEqual(errors, []);
});

test('onChange hears typing in Fullscreen, not Fullscreen opening or closing', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const ace = fakeAce(window);
  const changes = [];
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    onChange: (text) => changes.push(text),
  });

  document.querySelector('.ugsEditor-resizeBtn').click(); // open Fullscreen
  assert.deepEqual(changes, [], 'opening');
  ace.type(SAMPLE_SONG + '[G]typed\n');
  assert.deepEqual(changes, [SAMPLE_SONG + '[G]typed\n']);
  document.querySelector('#aceHeader a').click(); // Exit fullscreen
  document.querySelector('.ugsEditor-resizeBtn').click(); // and open it again
  assert.equal(changes.length, 1, 'closing and reopening');
  assert.deepEqual(errors, []);
});

test('an onChange that throws does not stop the editor', () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    onChange: () => { throw new Error('host bug'); },
  });
  typeInBox(window, document, '[C]still works\n');
  assert.equal(editor.getSong(), '[C]still works\n');
});

test('editor.save() saves like the Save button and says whether it worked', async () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const saved = [];
  let fail = false;
  window.alert = () => {};
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    save: async (text) => {
      if (fail) throw new Error('disk full');
      saved.push(text);
      return 'Saved it!';
    },
  });

  const both = [editor.save(), editor.save()]; // the second joins the first
  assert.deepEqual(await Promise.all(both), [true, true]);
  assert.deepEqual(saved, [SAMPLE_SONG]);
  assert.equal(document.getElementById('sourceFeedback').textContent, 'Saved it!');

  fail = true;
  assert.equal(await editor.save(), false);
  assert.deepEqual(errors, []);
});

test('editor.save() saves the Fullscreen text while Fullscreen is open', async () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  const ace = fakeAce(window);
  const saved = [];
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    save: (text) => { saved.push(text); },
  });
  document.querySelector('.ugsEditor-resizeBtn').click();
  ace.type(SAMPLE_SONG + '[G]typed in Fullscreen\n');
  assert.equal(await editor.save(), true);
  assert.deepEqual(saved, [SAMPLE_SONG + '[G]typed in Fullscreen\n']);
});

test('editor.save() without a save callback resolves false', async () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  assert.equal(await editor.save(), false);
});

test("the host page's elements are left alone, and don't confuse the editor", () => {
  // the host has elements with the editor's old generic class names, and one with a current one
  const host = '<div id="hostOverlay" class="overlay arrowBox active">host</div>'
    + '<ul id="hostMenu" class="ugsEditor-arrowBox pseudoSelect"><li id="hostItem"><a href="#14">host item</a></li></ul>'
    + '<button id="hostClose" class="ugsEditor-closeBtn closeBtn">x</button>';
  const { window, document, errors } = loadEditorPage({ body: `${host}<div id="editor"></div>` });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  const hostMenu = document.getElementById('hostMenu');

  // open and close the Appearance menu: the editor shows and hides its own boxes only
  document.querySelector('#editor .ugsEditor-navLayout button').click();
  document.body.click();
  assert.equal(hostMenu.style.display, '', 'a host element with the editor\'s class is not hidden');

  // the host's look-alike controls do nothing to the editor
  const fontSize = window.ugsEditorPlus.options.fontSize;
  document.getElementById('hostItem').click();
  document.getElementById('hostClose').click();
  assert.equal(window.ugsEditorPlus.options.fontSize, fontSize);
  assert.equal(document.getElementById('hostOverlay').className, 'overlay arrowBox active');
  assert.deepEqual(errors, []);
});

test('the DOM helpers search the whole page when no editor is mounted (the Songbook\'s song list)', () => {
  const { window } = loadEditorPage({ body: '<ul id="songList"><li>a</li><li>b</li></ul>' });
  assert.equal(window.ugsEditorPlus.dom.all('#songList li').length, 2);
  assert.ok(window.ugsEditorPlus.dom.one('#songList'));
});

test('diagram size changes the stylesheet rules it looks up; font size works', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  const rule = (selector) => [...document.styleSheets[0].cssRules].find((r) => r.selectorText === selector);
  for (const selector of ['.scalablePrintArea .ugs-diagrams-wrap svg', '.scalablePrintArea .ugs-diagrams-wrap', '.scalablePrintArea .ugs-source-wrap']) {
    assert.ok(rule(selector), `the stylesheet has "${selector}"`);
  }
  window.ugsEditorPlus.dom.trigger('ugs:option', { action: 'zoomDiagrams', value: '40' });
  assert.equal(rule('.scalablePrintArea .ugs-diagrams-wrap').style.width, '90px');
  assert.equal(rule('.scalablePrintArea .ugs-source-wrap').style.marginLeft, '115px');
  window.ugsEditorPlus.dom.trigger('ugs:option', { action: 'zoomFonts', value: '8' });
  assert.equal(document.getElementById('scalablePrintArea').style.fontSize, '8pt');
  assert.deepEqual(errors, []);
});

// Song text is untrusted: a song file can come from anywhere. None of it may become markup.
// (No spaces in the tag: the Chord Builder turns spaces in a chord name into dashes.)
const INJECTED = '<b/data-injected=1>X</b>';

test("song text doesn't become markup in the songsheet", () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const song = ['title', 'subtitle', 'artist', 'album', 'key'].map((name) => `{${name}: A${INJECTED}}`).join('\n')
    + `\n[C]Hello ${INJECTED}\n`;
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song });
  assert.equal(document.querySelectorAll('[data-injected]').length, 0);
  assert.equal(document.getElementById('songTitle').textContent, `A${INJECTED}`);
  assert.deepEqual(errors, []);
});

test("a {define} chord name doesn't become markup in the Chord Builder", () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const name = `Zz${INJECTED}`;
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: `{define: ${name} frets 1 2 3 4}\n[C]hello\n`,
  });

  // the chord list is filled when the editor mounts
  const item = document.querySelector('#cdBldPick li[data-id]:not(.ugsEditor-newChord)');
  assert.equal(item.textContent, name);
  assert.equal(document.querySelectorAll('[data-injected]').length, 0, 'chord list');

  // opening the chord shows its {define} in the builder (which shortens long names)
  item.click();
  assert.match(document.getElementById('cdBldOutput').textContent, /^\{define: Zz<b\/data-injected=1 frets 1 2 3 4/);
  assert.equal(document.querySelectorAll('[data-injected]').length, 0, 'builder output');
  assert.deepEqual(errors, []);
});

test("a theme colors a muted string's X like its fret numbers", () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: '{define: Zx frets x 2 3 4}\n[Zx]muted\n',
    theme: 'reversed',
  });
  const x = document.querySelector('#ukeChordsCanvas svg g#X');
  assert.ok(x, 'the muted string has an X');
  assert.match(x.getAttribute('style'), /stroke:#999999;/); // "reversed" fretText; it was black before
  assert.deepEqual(errors, []);
});

const editButton = (document) => document.querySelector('#ugsAppToolbar li[data-dialog="songSourceDlg"] > button');
const shown = (ele) => !!ele && !!ele.style.display && ele.style.display !== 'none';

test('without an Edit menu the markup and the Edit button are as before', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG, showEditOnLoad: false });
  assert.equal(document.getElementById('editMenuDlg'), null, 'no menu box');
  assert.ok(document.querySelector('#songSourceDlg #cdBldOpenBtn'), 'the Chord Builder button is in the Edit Song box');
  const box = document.getElementById('songSourceDlg');
  assert.equal(box.style.display, 'none');
  editButton(document).click();
  assert.notEqual(box.style.display, 'none');
  assert.deepEqual(errors, []);
});

test('editMenu: the Edit button shows the host\'s items, and the Edit Song box stays closed', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const chosen = [];
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    showEditOnLoad: true, // ignored
    editMenu: [
      { label: 'Edit <Song>', onSelect: () => chosen.push('edit') },
      { label: 'Favorite', checked: true, onSelect: () => chosen.push('favorite') },
    ],
  });
  const box = document.getElementById('songSourceDlg');
  const menu = document.getElementById('editMenuDlg');
  assert.equal(box.style.display, 'none', 'closed when the song opens');
  assert.ok(document.getElementById('editor').contains(menu), 'the menu is inside the editor\'s element');
  assert.equal(shown(menu), false);

  editButton(document).click();
  assert.equal(shown(menu), true);
  assert.equal(box.style.display, 'none', 'still closed');
  const items = [...menu.querySelectorAll('li')];
  assert.deepEqual(items.map((li) => li.textContent), ['Edit <Song>', 'Favorite'], 'labels are text, not HTML');
  assert.deepEqual(items.map((li) => li.classList.contains('ugsEditor-checked')), [false, true]);

  items[1].querySelector('button').click();
  assert.deepEqual(chosen, ['favorite']);
  assert.deepEqual(errors, []);
});

test('setEditMenu() replaces the items; none brings back the Edit Song box', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const chosen = [];
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    editMenu: [{ label: 'One', onSelect: () => chosen.push(1) }],
  });
  editor.setEditMenu([
    { label: 'Two', onSelect: () => chosen.push(2) },
    { label: 'Throws', onSelect: () => { throw new Error('host bug'); } },
  ]);
  const menu = document.getElementById('editMenuDlg');
  assert.deepEqual([...menu.querySelectorAll('li')].map((li) => li.textContent), ['Two', 'Throws']);
  menu.querySelectorAll('button')[0].click();
  menu.querySelectorAll('button')[1].click(); // the editor carries on
  assert.deepEqual(chosen, [2]);

  editor.setEditMenu(null);
  editButton(document).click();
  assert.notEqual(document.getElementById('songSourceDlg').style.display, 'none');
  assert.equal(shown(menu), false);
});

test('openChordBuilder() opens the Chord Builder with the song\'s chords', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  const dialog = document.getElementById('cdBldDlg');
  assert.equal(shown(dialog), false);
  editor.setSong('{define: Typed frets 1 1 1 1}\n[Typed]la\n');
  editor.openChordBuilder();
  assert.equal(shown(dialog), true);
  assert.deepEqual([...window.ugsChordBuilder.chooserList.getDefinitions()].map((d) => d.name), ['Typed']);
  assert.deepEqual(errors, []);
});

test('setSong() replaces the text, redraws the songsheet and tells onChange once', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const changes = [];
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    onChange: (text) => changes.push(text),
  });
  const next = '{title: Typed Elsewhere}\n[F]la [C]la\n';
  editor.setSong(next);
  assert.equal(editor.getSong(), next);
  assert.equal(document.getElementById('songTitle').textContent, 'Typed Elsewhere');
  assert.match(document.getElementById('ukeSongText').textContent, /la/);
  editor.setSong(next); // the same text: redrawn, not a change
  assert.deepEqual(changes, [next]);
  assert.deepEqual(errors, []);
});

test('setSong(text, { render: false }) keeps the songsheet until the next setSong()', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const changes = [];
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    onChange: (text) => changes.push(text),
  });
  const half = '{title: Half\n[C]la\n';
  editor.setSong(half, { render: false });
  assert.equal(editor.getSong(), half, 'getSong() and Save have the text');
  assert.equal(document.getElementById('songTitle').textContent, 'Fixture Song', 'the songsheet waits');
  editor.setSong('{title: Half Done}\n[C]la\n');
  assert.equal(document.getElementById('songTitle').textContent, 'Half Done');
  assert.equal(changes.length, 2);
  assert.deepEqual(errors, []);
});

test('setSong(): the Reformat offer, once declined, is not shown again', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  const dialog = document.getElementById('reformatDlg');
  const offered = () => !dialog.classList.contains('ugsEditor-isHidden');
  const plain = 'C        G7\nSome say love\nF        C\nit is a river\n';
  editor.setSong(plain);
  assert.equal(offered(), true, 'offered for a songsheet that is not ChordPro');
  document.getElementById('reformatNoBtn').click();
  assert.equal(offered(), false);
  editor.setSong(plain + 'more\n');
  assert.equal(offered(), false, 'not offered again while typing');
  document.getElementById('updateBtn').click();
  assert.equal(offered(), true, 'the Update button still offers it');
  assert.deepEqual(errors, []);
});

test('mount(): toolbar: { options: false } leaves the Options button out', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    toolbar: { options: false, appearance: true },
  });
  const items = [...document.querySelectorAll('#ugsAppToolbar > ul > li')].map((li) => li.className);
  assert.equal(items.some((c) => c.includes('ugsEditor-navOptions')), false, 'no Options button');
  assert.equal(items.length, 4, 'Edit, Appearance, Transpose and ? stay');
  assert.ok(document.getElementById('optionsDlg'), 'its dialog stays, so the editor still finds it');
  assert.deepEqual(errors, []);
});

test('mount(): no toolbar option shows every item', () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  assert.equal(document.querySelectorAll('#ugsAppToolbar > ul > li').length, 5);
});

test('setOptions() applies options, redraws once and shows them in the menus and checkboxes', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  const scriptasaurus = window.ukeGeeks.scriptasaurus;
  const realRun = scriptasaurus.run;
  let runs = 0;
  scriptasaurus.run = (...args) => {
    runs += 1;
    return realRun.apply(scriptasaurus, args);
  };

  editor.setOptions({
    fontSize: 14,
    hideChordEnclosures: true,
    sortAlphabetical: true,
    ignoreCommonChords: true,
    commonChords: 'C, F',
  });

  assert.equal(runs, 1, 'one redraw for all of them');
  assert.equal(document.getElementById('scalablePrintArea').style.fontSize, '14pt');
  const checkedFont = document.querySelector('#fontSizePicker li.ugsEditor-checked a');
  assert.equal(checkedFont.getAttribute('href'), '#14', 'the font size menu shows 14');
  assert.equal(document.getElementById('chkEnclosures').checked, true);
  assert.equal(document.getElementById('chkIgnoreCommon').checked, true);
  assert.equal(document.getElementById('commonChordList').value, 'C, F');
  assert.equal(window.ukeGeeks.settings.opts.retainBrackets, false);
  assert.equal(window.ukeGeeks.settings.opts.sortAlphabetical, true);
  assert.deepEqual([...window.ukeGeeks.settings.commonChords], ['C', 'F']);
  assert.equal(window.ugsEditorPlus.options.fontSize, 14, 'options keep the new values');

  runs = 0;
  editor.setOptions({ fontSize: 10 });
  assert.equal(runs, 0, 'a font size needs no redraw');
  assert.equal(document.getElementById('chkEnclosures').checked, true, 'options not named stay');
  assert.deepEqual(errors, []);
});

test('singleColumn: one column whatever the song says, from mount() or setOptions()', () => {
  const twoColumns = SAMPLE_SONG + '{column_break}\n[G]Second [C]column\n';
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  const editor = window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: twoColumns,
    singleColumn: true,
  });
  const article = document.getElementById('ukeSongContainer');
  assert.ok(document.querySelector('.ugsWrap .ugsColumn'), 'the song still has its columns');
  assert.equal(article.classList.contains('ugsEditor-singleColumn'), true);
  editor.setOptions({ singleColumn: false });
  assert.equal(article.classList.contains('ugsEditor-singleColumn'), false);
  editor.setOptions({ singleColumn: true });
  assert.equal(article.classList.contains('ugsEditor-singleColumn'), true);
  assert.deepEqual(errors, []);
});

test('mount(): toolbar: { logo: false } leaves out the Song-a-Matic title', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    toolbar: { logo: false },
  });
  assert.equal(document.querySelector('#ugsAppToolbar .ugsLogo'), null);
  assert.equal(document.querySelectorAll('#ugsAppToolbar > ul > li').length, 5, 'the buttons stay');
  assert.deepEqual(errors, []);
});

/**
 * Opens a toolbar menu in jsdom, which lays nothing out: the button sits at buttonLeft
 * (80px wide), the box is 310px wide and the window 1000px.
 */
function openMenu(document, window, itemClass, buttonLeft) {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1000 });
  for (const box of document.querySelectorAll('.ugsEditor-arrowBox')) {
    Object.defineProperty(box, 'offsetWidth', { configurable: true, get: () => (box.style.display === 'none' ? 0 : 310) });
  }
  const button = document.querySelector(`#ugsAppToolbar li.${itemClass} > button`);
  button.getBoundingClientRect = () => ({ left: buttonLeft, width: 80, top: 0, height: 40, right: buttonLeft + 80, bottom: 40 });
  button.click();
  return document.getElementById(button.dataset.target);
}

test('a toolbar menu opens under its button, with its arrow on it', () => {
  const { window, document, errors } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), {
    song: SAMPLE_SONG,
    toolbar: { appearance: false, options: false },
  });
  // with Appearance and Options gone, ? moves left: here to 200-280px (center 240)
  const help = openMenu(document, window, 'ugsEditor-showDlgBtn', 200);
  assert.equal(help.style.left, '85px', 'centered under the button: 240 - 310 / 2');
  assert.equal(help.style.getPropertyValue('--ugsEditor-arrowX'), '155px');
  assert.deepEqual(errors, []);
});

test('a toolbar menu stays inside the window; its arrow still points at the button', () => {
  const { window, document } = loadEditorPage({ body: '<div id="editor"></div>' });
  window.ugsEditorPlus.songAmatic.mount(document.getElementById('editor'), { song: SAMPLE_SONG });
  // a button at the left edge: the box can't go left of 8px
  const layout = openMenu(document, window, 'ugsEditor-navLayout', 10);
  assert.equal(layout.style.left, '8px');
  assert.equal(layout.style.getPropertyValue('--ugsEditor-arrowX'), '42px', 'button center 50 - box left 8');
  // and at the right edge: the box ends 8px from the window's edge, the arrow clear of its corner
  layout.style.display = 'none';
  const help = openMenu(document, window, 'ugsEditor-showDlgBtn', 950);
  assert.equal(help.style.left, `${1000 - 310 - 8}px`);
  assert.equal(help.style.getPropertyValue('--ugsEditor-arrowX'), `${310 - 34}px`);
});
