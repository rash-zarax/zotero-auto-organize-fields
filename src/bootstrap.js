/* global Zotero, Services, Cc, Ci, Casing, Organizer, Run, RunHistory */

const PLUGIN_NAME = "Auto-organize Fields";
const ID_PREFIX = "auto-organize-fields";
const PREF_PREFIX = `extensions.${ID_PREFIX}.`;
const FTL_FILE = ID_PREFIX + ".ftl";
const REVIEW_URL = `chrome://${ID_PREFIX}/content/review.xhtml`;
// Other plugins may still be completing a new item
const NEW_ITEM_DELAY = 10000;

var rootURI = null;
var pluginID = null;
var chromeHandle = null;
var notifierID = null;
var isBusy = false;
// Items with questions for the user, { id, run }
var reviews = [];
var currentReview = null;
var reviewWindow = null;
var newItemIDs = new Set();
var newItemTimer = null;

function install() {}
function uninstall() {}

function getPref(name) {
  return Zotero.Prefs.get(PREF_PREFIX + name, true);
}

function setPref(name, value) {
  Zotero.Prefs.set(PREF_PREFIX + name, value, true);
}

async function startup({ id, rootURI: uri }) {
  pluginID = id;
  rootURI = uri;
  for (let file of ["words.js", "casing.js", "rules.js", "extra.js", "organizer.js", "history.js"]) {
    Services.scriptloader.loadSubScript(rootURI + file, globalThis);
  }
  chromeHandle = Cc["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Ci.amIAddonManagerStartup)
    .registerChrome(Services.io.newURI(rootURI + "manifest.json"), [["content", ID_PREFIX, "content/"]]);
  await Zotero.uiReadyPromise;
  setUpDictionary();

  // Zotero removes the settings pane itself when the plugin shuts down
  Zotero.PreferencePanes.register({
    pluginID: id,
    id: ID_PREFIX,
    src: rootURI + "preferences.xhtml",
    label: PLUGIN_NAME,
    image: rootURI + "icons/logo.svg"
  });
  notifierID = Zotero.Notifier.registerObserver({ notify: onItemsAdded }, ["item"], ID_PREFIX);
  for (let window of Zotero.getMainWindows()) onMainWindowLoad({ window });
}

function shutdown() {
  if (notifierID) Zotero.Notifier.unregisterObserver(notifierID);
  newItemTimer?.cancel();
  reviews = [];
  reviewWindow?.close();
  for (let window of Zotero.getMainWindows()) onMainWindowUnload({ window });
  chromeHandle?.destruct();
}

/**
 * Uses the English dictionary that comes with Zotero, in a spelling checker of its own, so that the
 * one for notes isn't affected
 */
function setUpDictionary() {
  let engine = Cc["@mozilla.org/spellchecker/engine;1"].createInstance(Ci.mozISpellCheckingEngine);
  engine.addDictionary("en-US", Services.io.newURI("resource://gre/dictionaries/en-US.aff"));
  engine.dictionaries = ["en-US"];
  let known = new Map();
  Casing.check = word => {
    if (!known.has(word)) known.set(word, engine.check(word));
    return known.get(word);
  };
}

// Toolbar menu

function onMainWindowLoad({ window }) {
  let { document } = window;
  window.MozXULElement.insertFTLIfNeeded(FTL_FILE);

  let button = document.createXULElement("toolbarbutton");
  button.id = ID_PREFIX + "-button";
  button.className = "zotero-tb-button";
  button.setAttribute("type", "menu");
  button.setAttribute("wantdropmarker", "true");
  button.setAttribute("tabindex", "-1");
  button.setAttribute("data-l10n-id", ID_PREFIX + "-button");
  button.style.listStyleImage = `url("${rootURI}icons/toolbar.svg")`;

  let addItem = (popup, name, action) => {
    let menuitem = document.createXULElement("menuitem");
    menuitem.setAttribute("data-l10n-id", `${ID_PREFIX}-${name}`);
    menuitem.addEventListener("command", () => action(window));
    popup.append(menuitem);
    return menuitem;
  };
  let addCheckbox = (popup, name, pref) => {
    let menuitem = addItem(popup, name, () => setPref(pref, !getPref(pref)));
    menuitem.setAttribute("type", "checkbox");
    menuitem.setAttribute("closemenu", "none");
    popup.addEventListener("popupshowing", () => menuitem.toggleAttribute("checked", getPref(pref)));
    menuitem.addEventListener("command", () => menuitem.toggleAttribute("checked", getPref(pref)));
  };

  let popup = document.createXULElement("menupopup");
  let selected = addItem(popup, "organize-selected", organizeSelected);
  let collection = addItem(popup, "organize-collection", organizeCollection);
  addItem(popup, "organize-library", organizeLibrary);
  popup.append(document.createXULElement("menuseparator"));
  let review = addItem(popup, "review", openReview);
  document.l10n.setArgs(review, { count: 0 });
  let undo = addItem(popup, "undo", undoLastRun);
  popup.append(document.createXULElement("menuseparator"));

  let rules = document.createXULElement("menu");
  rules.setAttribute("data-l10n-id", ID_PREFIX + "-rules");
  let rulesPopup = document.createXULElement("menupopup");
  for (let rule of Organizer.RULES) addCheckbox(rulesPopup, "rule-" + rule, "rule." + rule);
  rules.append(rulesPopup);
  popup.append(rules);
  addCheckbox(popup, "new-items", "newItems");
  addItem(popup, "settings", () => Zotero.Utilities.Internal.openPreferences(ID_PREFIX));

  popup.addEventListener("popupshowing", async event => {
    if (event.target != popup) return;
    selected.disabled = isBusy || !window.ZoteroPane.getSelectedItems().some(isOrganizable);
    collection.disabled = isBusy || !getSelectedCollections(window).length;
    let count = countReviews();
    review.disabled = !count;
    document.l10n.setArgs(review, { count });
    undo.disabled = true;
    undo.disabled = isBusy || !await RunHistory.read();
  });
  button.append(popup);
  document.getElementById("zotero-tb-note-add").after(button);
}

function onMainWindowUnload({ window }) {
  window.document.getElementById(ID_PREFIX + "-button")?.remove();
  window.document.querySelector(`link[href="${FTL_FILE}"]`)?.remove();
}

// Choosing items

function isOrganizable(item) {
  return item.isRegularItem() && !item.isFeedItem && !item.deleted;
}

function isEditable(window, library) {
  if (library.editable) return true;
  Services.prompt.alert(window, PLUGIN_NAME, `You can't edit items in ${library.name}.`);
  return false;
}

function organizeSelected(window) {
  let items = window.ZoteroPane.getSelectedItems().filter(isOrganizable);
  let libraries = new Set(items.map(item => item.library));
  if (items.length && [...libraries].every(library => isEditable(window, library))) organize(items, window);
}

// Zotero 10 allows several collections to be selected
function getSelectedCollections({ ZoteroPane }) {
  if (ZoteroPane.getSelectedCollections) return ZoteroPane.getSelectedCollections();
  return [ZoteroPane.getSelectedCollection()].filter(Boolean);
}

function organizeCollection(window) {
  let collections = getSelectedCollections(window);
  if (!collections.length || !collections.every(({ libraryID }) => isEditable(window, Zotero.Libraries.get(libraryID)))) return;
  let ids = collections.flatMap(collection => Zotero.Prefs.get("recursiveCollections")
    ? collection.getDescendents(false, "item").map(({ id }) => id)
    : collection.getChildItems(true));
  let items = Zotero.Items.get([...new Set(ids)]).filter(isOrganizable);
  confirmAndOrganize(items, collections.map(({ name }) => name).join(", "), window);
}

async function organizeLibrary(window) {
  let { ZoteroPane } = window;
  // Zotero 10 allows collections of several libraries to be selected
  let libraryID = ZoteroPane.getSelectedLibraryIDs ? ZoteroPane.getSelectedLibraryIDs()[0] : ZoteroPane.getSelectedLibraryID();
  let library = Zotero.Libraries.get(libraryID || Zotero.Libraries.userLibraryID);
  if (!isEditable(window, library)) return;
  let items = await Zotero.Items.getAll(library.libraryID, true);
  confirmAndOrganize(items.filter(isOrganizable), library.name, window);
}

function confirmAndOrganize(items, name, window) {
  if (!items.length) {
    Services.prompt.alert(window, PLUGIN_NAME, `There are no references in ${name}.`);
    return;
  }
  let confirmed = Services.prompt.confirm(window, PLUGIN_NAME,
    `Organize ${countOf(items.length, "reference")} in ${name}?\n\n`
    + "Corrections that are certain are saved at once. Uncertain ones are shown to you afterwards.\n\n"
    + "You can undo the last run, but a backup of your library is recommended the first time.");
  if (confirmed) organize(items, window);
}

function countOf(number, noun) {
  return `${number} ${noun}${number == 1 ? "" : "s"}`;
}

// Organizing

async function organize(items, window) {
  if (isBusy) return;
  let run = new Run("organize");
  await withProgress("Organizing fields…", async onProgress => {
    await processItems(items, run, onProgress);
    await finishRun(run);
  });
  if (reviews.some(review => review.run == run)) {
    await openReview();
    return;
  }
  let text = run.count ? `${countOf(run.count, "reference")} improved.` : "Everything is already in order.";
  if (run.failed) text += `\n${run.failed} could not be saved. See Help → Report Errors.`;
  Services.prompt.alert(window, PLUGIN_NAME, text);
}

/**
 * Shows a progress bar over the window, during which the library can't be edited
 */
async function withProgress(message, action) {
  isBusy = true;
  Zotero.showZoteroPaneProgressMeter(message, true);
  try {
    await action(part => Zotero.updateZoteroPaneProgressMeter(Math.min(100, part * 100)));
  }
  finally {
    isBusy = false;
    Zotero.hideZoteroPaneOverlays();
  }
}

async function processItems(items, run, onProgress = () => {}) {
  Casing.setUserWords(getPref("words"));
  await Zotero.Items.loadDataTypes(items, ["itemData", "creators"]);
  reviews = reviews.filter(review => !items.some(item => item.id == review.id));
  for (let [i, item] of items.entries()) {
    try {
      let guesses = await applyCertain(item, run);
      if (guesses.length) reviews.push({ id: item.id, run });
    }
    catch (e) {
      Zotero.logError(e);
      run.failed++;
    }
    onProgress((i + 1) / items.length);
    // Keeps the window responsive
    if (i % 20 == 19) await Zotero.Promise.delay(0);
  }
}

/**
 * @return {Promise<Object[]>} The questions that are left
 */
async function applyCertain(item, run) {
  let { updates, guesses } = Organizer.analyze(item);
  if (await run.save(item, updates)) {
    // One correction may allow another, such as when a moved value is cleaned
    ({ updates, guesses } = Organizer.analyze(item));
    await run.save(item, updates);
  }
  return guesses;
}

async function finishRun(run) {
  await run.verifyCitationKeys();
  await RunHistory.write(run);
}

// New items

function onItemsAdded(event, _type, ids) {
  if (event != "add" || !getPref("newItems") || Zotero.Sync.Runner.syncInProgress) return;
  for (let id of ids) newItemIDs.add(id);
  scheduleNewItems();
}

function scheduleNewItems() {
  newItemTimer?.cancel();
  newItemTimer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
  newItemTimer.initWithCallback(() => organizeNewItems().catch(Zotero.logError), NEW_ITEM_DELAY, Ci.nsITimer.TYPE_ONE_SHOT);
}

async function organizeNewItems() {
  if (isBusy) {
    scheduleNewItems();
    return;
  }
  let ids = [...newItemIDs].filter(id => Zotero.Items.exists(id));
  newItemIDs.clear();
  let items = Zotero.Items.get(ids).filter(item => isOrganizable(item) && item.library.editable);
  if (!items.length) return;
  isBusy = true;
  let run = new Run("new items");
  try {
    await processItems(items, run);
    await finishRun(run);
  }
  finally {
    isBusy = false;
  }
  let count = reviews.filter(review => review.run == run).length;
  if (!run.count && !count) return;
  let popup = new Zotero.ProgressWindow({ closeOnClick: true });
  popup.changeHeadline(PLUGIN_NAME);
  if (run.count) popup.addDescription(`${countOf(run.count, "new reference")} organized.`);
  if (count) popup.addDescription(`${countOf(count, "reference")} to review. Open the toolbar menu when you have time.`);
  popup.show();
  popup.startCloseTimer(6000);
}

// Undo

async function undoLastRun(window) {
  let saved = await RunHistory.read();
  if (!saved || isBusy) return;
  let count = Object.keys(saved.items).length;
  let confirmed = Services.prompt.confirm(window, PLUGIN_NAME,
    `Undo the changes to ${countOf(count, "reference")} from ${new Date(saved.date).toLocaleString()}?\n\n`
    + "Fields that you have edited since then stay as they are.");
  if (!confirmed) return;
  reviews = [];
  reviewWindow?.close();
  let result;
  await withProgress("Undoing changes…", async onProgress => {
    result = await RunHistory.undo(saved, onProgress);
  });
  let text = `${countOf(result.restored, "reference")} restored.`;
  if (result.kept) text += `\n${countOf(result.kept, "field")} edited since then ${result.kept == 1 ? "was" : "were"} left alone.`;
  if (result.failed) text += `\n${result.failed} could not be saved. You can try again.`;
  Services.prompt.alert(window, PLUGIN_NAME, text);
}

// Review

function countReviews() {
  return reviews.length + (currentReview ? 1 : 0);
}

function getAnswerID({ type, index: _index, field, before, after }) {
  return JSON.stringify([type, field, before, after]);
}

async function openReview() {
  if (reviewWindow && !reviewWindow.closed) {
    reviewWindow.focus();
    return;
  }
  if (!await showNextReview()) {
    Services.prompt.alert(null, PLUGIN_NAME, "There is nothing left to review.");
    return;
  }
  let controller = {
    getCurrent: () => currentReview && describeReview(currentReview),
    getCount: countReviews,
    decide,
    applyAll,
    showItem: () => {
      let window = Zotero.getMainWindow();
      window?.focus();
      window?.ZoteroPane.selectItem(currentReview.item.id);
    },
    onClose: () => {
      // What is left can be reviewed later
      if (currentReview) reviews.unshift({ id: currentReview.item.id, run: currentReview.run });
      currentReview = null;
      reviewWindow = null;
      finishReviewedRuns().catch(Zotero.logError);
    }
  };
  controller.wrappedJSObject = controller;
  reviewWindow = Services.ww.openWindow(
    null, REVIEW_URL, null, "chrome,dialog=no,centerscreen,resizable,width=860,height=640", controller
  );
}

var reviewedRuns = new Set();

async function finishReviewedRuns() {
  for (let run of reviewedRuns) {
    reviewedRuns.delete(run);
    await finishRun(run);
  }
}

/**
 * Finds the next item that still has questions, as earlier answers may have settled them
 */
async function showNextReview() {
  currentReview = null;
  while (reviews.length) {
    let { id, run } = reviews.shift();
    if (!Zotero.Items.exists(id)) continue;
    let item = Zotero.Items.get(id);
    if (item.deleted) continue;
    let guesses = await applyCertain(item, run);
    let known = guesses.filter(guess => run.answers.has(getAnswerID(guess)));
    if (known.length) {
      await save(item, run, known.map(guess => ({ guess, ...run.answers.get(getAnswerID(guess)) })).filter(({ skip }) => !skip));
      guesses = Organizer.analyze(item).guesses.filter(guess => !run.answers.has(getAnswerID(guess)));
    }
    if (!guesses.length) continue;
    currentReview = { item, run, guesses };
    return true;
  }
  return false;
}

async function save(item, run, decisions) {
  reviewedRuns.add(run);
  let isSaved = await run.save(item, Organizer.getUpdates(item, decisions));
  if (isSaved) await run.save(item, Organizer.analyze(item).updates);
}

/**
 * @param {Object[]} answers In the order of the questions: { skip: true }, { text } or { choice }
 */
async function decide(answers) {
  let { item, run, guesses } = currentReview;
  let decisions = guesses.map((guess, i) => ({ guess, ...answers[i] }));
  let accepted = decisions.filter(({ skip }) => !skip);
  let words = accepted.flatMap(decision => Organizer.getLearnedWords(decision));
  if (words.length) rememberWords(words);
  for (let { guess, skip, text, choice } of decisions) {
    // Titles and people differ from item to item
    if (guess.type != "creator") run.answers.set(getAnswerID(guess), { skip, text, choice });
  }
  if (accepted.length && Zotero.Items.exists(item.id)) await save(item, run, accepted);
  await showNextReview();
}

/**
 * Accepts all proposals that are left. Conflicts with Extra stay as they are.
 */
async function applyAll() {
  let count = 0;
  while (currentReview) {
    let { item, run, guesses } = currentReview;
    await save(item, run, guesses.filter(guess => guess.type != "conflict").map(guess => ({ guess, text: guess.after })));
    // The same item must not come up again
    for (let guess of guesses) run.answers.set(getAnswerID(guess), { skip: true });
    count++;
    await showNextReview();
  }
  return count;
}

function rememberWords(words) {
  let list = getPref("words").split("\n").map(word => word.trim()).filter(Boolean);
  for (let word of words) {
    list = list.filter(other => other.toLowerCase() != word.toLowerCase());
    list.push(word);
  }
  list.sort((a, b) => a.localeCompare(b));
  setPref("words", list.join("\n"));
  Casing.setUserWords(list.join("\n"));
}

function describeReview({ item, guesses }) {
  let creators = item.getCreatorsJSON().map(creator => creator.name || creator.lastName).filter(Boolean);
  return {
    title: item.getDisplayTitle(),
    details: [
      Zotero.ItemTypes.getLocalizedString(item.itemType),
      creators.slice(0, 3).join(", ") + (creators.length > 3 ? " et al." : ""),
      item.getField("year")
    ].filter(Boolean).join(" · "),
    questions: guesses.map(({ type, label, reason, before, after, unsure }) => ({ type, label, reason, before, after, unsure: unsure || [] }))
  };
}
