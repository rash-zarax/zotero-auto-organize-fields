/* global Zotero, IOUtils, PathUtils */
/* exported Run, RunHistory */

// The items changed by one use of a menu option, so that it can be undone
var Run = class {
  constructor(name) {
    this.name = name;
    this.date = new Date().toISOString();
    // By item ID: { libraryID, key, before, after }, with values by field
    this.items = {};
    this.citationKeys = new Map();
    // Answers that apply to all items with the same question
    this.answers = new Map();
    this.failed = 0;
  }

  get count() {
    return Object.keys(this.items).length;
  }

  static _read(item, field) {
    return field == "creators" ? item.getCreatorsJSON() : String(item.getField(field, false, true) || "");
  }

  static _write(item, values) {
    for (let [field, value] of Object.entries(values)) {
      // Belongs to another plugin
      if (field == "citationKey") throw new Error("The citation key must not be changed");
      if (field == "creators") item.setCreators(value);
      else item.setField(field, value);
    }
  }

  /**
   * @return {Promise<Boolean>} Whether it was saved
   */
  async save(item, values) {
    if (!Object.keys(values).length) return false;
    let before = Object.fromEntries(Object.keys(values).map(field => [field, Run._read(item, field)]));
    try {
      Run._write(item, values);
      this._protectCitationKey(item);
      await item.saveTx();
    }
    catch (e) {
      Zotero.logError(e);
      this.failed++;
      await item.reload(null, true);
      return false;
    }
    let entry = this.items[item.id] ||= { libraryID: item.libraryID, key: item.key, before: {}, after: {} };
    // The first value is the one to go back to
    entry.before = { ...before, ...entry.before };
    for (let field of Object.keys(values)) entry.after[field] = Run._read(item, field);
    return true;
  }

  /**
   * Better BibTeX can make a new citation key when a title or author changes. It doesn't if the key
   * is among the things that were changed, as then it was set on purpose.
   */
  _protectCitationKey(item) {
    let key = Run._getCitationKey(item);
    if (!key) return;
    if (!this.citationKeys.has(item.id)) this.citationKeys.set(item.id, key);
    item._markFieldChange?.("citationKey", key);
  }

  static _getCitationKey(item) {
    // Zotero versions before the field existed keep the key in Extra, which isn't touched
    return Zotero.ItemFields.getID("citationKey") ? item.getField("citationKey") : "";
  }

  /**
   * Makes sure that no other plugin has changed a citation key because of this one
   */
  async verifyCitationKeys() {
    let changed = 1;
    for (let round = 0; round < 3 && changed; round++) {
      await Zotero.Promise.delay(1000);
      changed = 0;
      for (let [id, key] of this.citationKeys) {
        let item = Zotero.Items.exists(id) && Zotero.Items.get(id);
        if (!item || Run._getCitationKey(item) == key) continue;
        item.setField("citationKey", key);
        await item.saveTx();
        changed++;
      }
    }
    this.citationKeys.clear();
  }
};

// Remembers the last run, also after Zotero is closed
var RunHistory = {
  _path() {
    return PathUtils.join(Zotero.DataDirectory.dir, "auto-organize-fields-undo.json");
  },

  async write(run) {
    if (!run.count) return;
    await IOUtils.writeJSON(this._path(), { name: run.name, date: run.date, items: run.items }, { tmpPath: this._path() + ".tmp" });
  },

  async read() {
    try {
      return await IOUtils.readJSON(this._path());
    }
    catch {
      return null;
    }
  },

  async clear() {
    await IOUtils.remove(this._path(), { ignoreAbsent: true });
  },

  /**
   * Puts back the previous values, except in fields that were edited since then
   *
   * @return {Promise<{restored: Number, kept: Number}>} Numbers of items restored and of fields left alone
   */
  async undo(saved, onProgress) {
    let undoRun = new Run("undo");
    let kept = 0;
    let entries = Object.values(saved.items);
    for (let [i, { libraryID, key, before, after }] of entries.entries()) {
      let item = await Zotero.Items.getByLibraryAndKeyAsync(libraryID, key);
      if (item) {
        await item.loadAllData();
        let values = {};
        for (let field of Object.keys(before)) {
          if (JSON.stringify(Run._read(item, field)) == JSON.stringify(after[field])) values[field] = before[field];
          else kept++;
        }
        await undoRun.save(item, values);
      }
      onProgress((i + 1) / entries.length);
    }
    await undoRun.verifyCitationKeys();
    if (!undoRun.failed) await this.clear();
    return { restored: undoRun.count, kept, failed: undoRun.failed };
  }
};
