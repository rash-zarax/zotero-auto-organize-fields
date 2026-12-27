/* global Zotero, Casing, Rules, ExtraField, getPref */
/* exported Organizer */

// Decides what to change in an item. Certain corrections go to "updates", all others to "guesses".
var Organizer = {
  RULES: [
    "extra", "placeholders", "titles", "abstract", "creators", "publications", "abbreviations", "numbers", "dates", "language", "identifiers"
  ],
  TITLE_CASE_FIELDS: new Set(["publicationTitle", "publisher", "place", "conferenceName", "meetingName", "series", "seriesTitle"]),
  DATE_FIELDS: new Set(["date", "filingDate"]),
  // Names of laws and cases have their own rules
  LEGAL_TYPES: new Set(["case", "bill", "statute", "hearing"]),
  // Fields of other item types that hold the same information
  RELATED: {
    institution: "publisher", university: "publisher", repository: "publisher",
    bookTitle: "publicationTitle", proceedingsTitle: "publicationTitle", websiteTitle: "publicationTitle",
    conferenceName: "meetingName", meetingName: "conferenceName"
  },
  // Never read or written
  UNTOUCHED: new Set(["citationKey", "accessDate", "extra"]),

  /**
   * @return {{updates: Object, guesses: Object[]}}
   *     updates: new values by field, and "creators" as JSON
   *     guesses: { type: "text", field, before, after, unsure }, { type: "creator", index, before, after }
   *         or { type: "conflict", field, before, after, line }, each with a label and a reason
   */
  analyze(item) {
    let original = {};
    for (let fieldID of Zotero.ItemFields.getItemTypeFields(item.itemTypeID)) {
      let name = Zotero.ItemFields.getName(fieldID);
      if (!this.UNTOUCHED.has(name)) original[name] = String(item.getField(name, false, true) || "");
    }
    let draft = { ...original };
    let extra = item.getField("extra");
    let guesses = [];
    let enabled = Object.fromEntries(this.RULES.map(rule => [rule, getPref("rule." + rule)]));

    let newExtra = extra;
    if (enabled.extra || enabled.placeholders) newExtra = this._organizeExtra(item, draft, extra, guesses, enabled);

    let language = draft.language && enabled.language ? this._cleanLanguage(draft.language) : draft.language || "";
    for (let field of Object.keys(draft)) {
      if (draft[field]) draft[field] = this._cleanField(item, field, draft, language, guesses, enabled);
    }
    if (enabled.abbreviations && "journalAbbreviation" in draft) this._abbreviate(draft, guesses);

    let updates = {};
    for (let field of Object.keys(draft)) {
      if (draft[field] != original[field]) updates[field] = draft[field];
    }
    if (newExtra != extra) updates.extra = newExtra;
    if (enabled.creators) {
      let creators = item.getCreatorsJSON();
      let cleaned = this._cleanCreators(creators, guesses);
      if (JSON.stringify(cleaned) != JSON.stringify(creators)) updates.creators = cleaned;
    }
    return { updates, guesses };
  },

  // Extra

  _organizeExtra(item, draft, extra, guesses, enabled) {
    let lines = extra.split("\n");
    if (enabled.placeholders) lines = lines.filter(line => !ExtraField.isEmptyLine(line, value => Rules.isPlaceholder(value)));
    if (!enabled.extra) return lines.join("\n");
    lines = ExtraField.removeRepeatedLines(lines);
    lines = lines.filter(line => {
      let parsed = ExtraField.parseLine(line);
      if (!parsed) return true;
      let { field, canMove } = this._findField(item, parsed.key, parsed.value);
      if (!field || !(field in draft)) return true;
      let value = this._validate(field, parsed.value);
      if (!value) return true;
      let current = enabled.placeholders && Rules.isPlaceholder(draft[field]) ? "" : draft[field];
      if (!current) {
        if (!canMove) return true;
        draft[field] = value;
        return false;
      }
      if (this._isSame(field, current, value)) return false;
      if (canMove) {
        guesses.push({
          type: "conflict", field, line, before: current, after: value,
          label: this._getLabel(field), reason: "Extra says something else"
        });
      }
      return true;
    });
    let result = lines.join("\n");
    // Only tidied if something was taken out, so that Extra isn't changed for its empty lines
    return result == extra ? extra : result.replace(/\n{3,}/g, "\n\n").trim();
  },

  _getFieldNames() {
    if (!this._fieldNames) {
      this._fieldNames = new Map();
      for (let { name } of Zotero.ItemFields.getAll()) {
        if (!this.UNTOUCHED.has(name)) this._fieldNames.set(ExtraField.normalizeKey(name), name);
      }
    }
    return this._fieldNames;
  },

  /**
   * The item's own field for a line in Extra
   *
   * @return {{field: String|null, canMove: Boolean}} canMove is false if the field only holds something similar
   */
  _findField(item, key, value) {
    let none = { field: null, canMove: false };
    if (key == "arxiv") return this._isValid(item, "archiveID") ? { field: "archiveID", canMove: true } : none;
    let name = this._getFieldNames().get(key);
    if (!name) return none;
    let own = this._resolve(item, name);
    if (own) return { field: own, canMove: true };
    // BibTeX's "number" is the issue of a journal, and "pages" may be the length of a book
    if (name == "number" && this._isValid(item, "issue")) return { field: "issue", canMove: true };
    if (name == "pages" && /^\d+$/.test(value) && this._isValid(item, "numPages")) return { field: "numPages", canMove: true };
    let related = this.RELATED[name] && this._resolve(item, this.RELATED[name]);
    return related ? { field: related, canMove: this.RELATED[name] != "publisher" } : none;
  },

  _isValid(item, name) {
    let fieldID = Zotero.ItemFields.getID(name);
    return !!fieldID && Zotero.ItemFields.isValidForType(fieldID, item.itemTypeID);
  },

  _resolve(item, name) {
    if (this._isValid(item, name)) return name;
    let fieldID = Zotero.ItemFields.getFieldIDFromTypeAndBase(item.itemTypeID, name);
    return fieldID ? Zotero.ItemFields.getName(fieldID) : null;
  },

  _getBase(item, field) {
    let baseID = Zotero.ItemFields.getBaseIDFromTypeAndField(item.itemTypeID, field);
    return baseID ? Zotero.ItemFields.getName(baseID) : field;
  },

  _getLabel(field) {
    return Zotero.ItemFields.getLocalizedString(field);
  },

  /**
   * @return {String|null} The value as it can be saved in the field, or null if it doesn't look right for it
   */
  _validate(field, value) {
    let { cleanDOI, cleanISBN, cleanISSN } = Zotero.Utilities;
    switch (field) {
      case "DOI": return cleanDOI.call(Zotero.Utilities, value) || null;
      case "ISBN": return cleanISBN.call(Zotero.Utilities, value) ? value : null;
      case "ISSN": return cleanISSN.call(Zotero.Utilities, value) ? value : null;
      case "PMID": return /^\d+$/.test(value) ? value : null;
      case "PMCID": return /^PMC\d+$/i.test(value) ? value : null;
      case "url": return /^https?:\/\/\S+$/i.test(value) ? value : null;
      case "archiveID": {
        let id = value.match(/^(?:arxiv:\s*)?(\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:\s*\[.*\])?$/i);
        return id ? "arXiv:" + id[1] : null;
      }
      case "date": return Rules.parseDate(value) ? value : null;
      case "numPages": case "volume": case "issue": return value.length <= 20 && /\d|^[ivxlc]+$/i.test(value) ? value : null;
      case "pages": return value.length <= 60 && /\d|^[ivxlc-]+$/i.test(value) ? value : null;
      case "abstractNote": return value;
    }
    return value.length <= 500 ? value : null;
  },

  _isSame(field, current, value) {
    let normalize = text => text.normalize("NFKD").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
    switch (field) {
      case "ISBN": {
        let found = this._getISBNs(value).isbns;
        let own = this._getISBNs(current).isbns;
        return found.every(isbn => own.includes(isbn));
      }
      case "ISSN": return normalize(current).includes(normalize(value));
      case "DOI": return (Zotero.Utilities.cleanDOI(current) || current).toLowerCase() == value.toLowerCase();
      case "archiveID": return normalize(current).replace(/^arxiv/, "") == normalize(value).replace(/^arxiv/, "");
      case "language": return this._cleanLanguage(current) == this._cleanLanguage(value);
      case "pages": return normalize(Rules.cleanPages(current)) == normalize(Rules.cleanPages(value)) && Rules.cleanPages(current) == Rules.cleanPages(value);
      case "numPages": return Rules.cleanPageCount(current) == Rules.cleanPageCount(value);
      case "volume": case "issue": return Rules.cleanNumber(current).toLowerCase() == Rules.cleanNumber(value).toLowerCase();
      case "url": return Rules.cleanURL(current).replace(/\/$/, "") == Rules.cleanURL(value).replace(/\/$/, "");
      case "date": {
        let [own, found] = [Rules.parseDate(current), Rules.parseDate(value)];
        // 2020 says nothing new if the field has 2020-03-05
        return current == value || !!own && !!found && (own.date + "-").startsWith(found.date + "-");
      }
    }
    // Texts without any letters or digits would all be the same
    return current == value || !!normalize(value) && normalize(current) == normalize(value);
  },

  /**
   * @return {{isbns: String[], isClean: Boolean}} The ISBNs with 13 digits, and whether there was nothing else in the text
   */
  _getISBNs(text) {
    let pattern = /(?<![\d-])(?:97[89][-\s]?)?\d(?:[-\s]?\d){8}[-\s]?[\dX](?![\dX])/gi;
    let candidates = text.match(pattern) || [];
    let isbns = candidates.map(isbn => Zotero.Utilities.cleanISBN(isbn)).filter(Boolean).map(isbn => Zotero.Utilities.toISBN13(isbn));
    let rest = text.replace(pattern, "").replace(/\bISBN(?:-1[03])?\b:?|[\s,;/]/gi, "");
    return { isbns, isClean: !!isbns.length && isbns.length == candidates.length && !rest };
  },

  // Fields

  _cleanLanguage(value) {
    let { Item } = Zotero.Utilities;
    return Rules.cleanLanguage(value, name => Item.languageToISO6391 ? Item.languageToISO6391(name) : name);
  },

  _cleanField(item, field, draft, language, guesses, enabled) {
    let value = draft[field];
    let base = this._getBase(item, field);
    let isTitle = base == "title" || field == "shortTitle";
    if (enabled.placeholders) {
      if (isTitle || field == "abstractNote") value = Rules.removeFromName(value);
      else value = Rules.removePlaceholders(value);
      if (!value) return "";
    }
    let guess = (after, reason, unsure = []) => guesses.push({
      type: "text", field, before: value, after, reason, unsure, label: this._getLabel(field)
    });
    let changeCase = ({ text, unsure }) => {
      if (!unsure.length) return text;
      guess(text, unsure[0] == "names" ? "Please check the names" : `Not sure about: ${unsure.join(", ")}`, unsure);
      return value;
    };

    if (isTitle) {
      if (!enabled.titles) return value;
      value = Rules.cleanTitle(value, language) || value;
      if (this.LEGAL_TYPES.has(item.itemType)) return value;
      let context = [draft.abstractNote, field == "shortTitle" ? draft.title : ""].filter(Boolean).join("\n");
      return changeCase(Casing.toSentenceCase(value, { language, context }));
    }
    if (field == "abstractNote") {
      return enabled.abstract && Casing.getStyle(value) == "upper" ? changeCase(Casing.toSentenceCase(value, { language })) : value;
    }
    if (this.TITLE_CASE_FIELDS.has(base)) {
      if (!enabled.publications) return value;
      value = Rules.cleanPunctuation(value, language).replace(/[\s,;:]+$/, "") || value;
      return changeCase(Casing.toTitleCase(value, { language: base == "publisher" || base == "place" ? "" : language }));
    }
    if (this.DATE_FIELDS.has(base)) {
      if (!enabled.dates) return value;
      let parsed = Rules.parseDate(value, /-(?:US|PH|FM|PW)$/.test(Zotero.locale));
      if (!parsed) return value;
      if (parsed.isSure) return parsed.date;
      guess(parsed.date, `Could also be ${parsed.other}`);
      return value;
    }
    if (enabled.numbers) {
      if (base == "volume" || base == "issue") return Rules.cleanNumber(value);
      if (base == "pages") return Rules.cleanPages(value);
      if (base == "numPages") return Rules.cleanPageCount(value);
    }
    if (field == "language") return enabled.language ? language : value;
    if (enabled.identifiers) {
      if (field == "url") return Rules.cleanURL(value);
      if (field == "DOI") return Zotero.Utilities.cleanDOI(value) || value;
      if (field == "ISBN") {
        let { isbns, isClean } = this._getISBNs(value);
        let unique = [...new Set(isbns)];
        // A single ISBN with 10 digits is kept that way
        return isClean && unique.length < isbns.length ? unique.join(" ") : value.trim();
      }
      if (field == "ISSN") {
        let issns = (value.match(/\b\d{4}[-–]?\d{3}[\dX]\b/gi) || []).map(issn => Zotero.Utilities.cleanISSN(issn));
        let rest = value.replace(/\b\d{4}[-–]?\d{3}[\dX]\b/gi, "").replace(/\bE?-?ISSN\b:?|[\s,;/]/gi, "");
        return issns.length && issns.every(Boolean) && !rest ? [...new Set(issns)].join(", ") : value.trim();
      }
    }
    return value;
  },

  /**
   * ISO 4 abbreviation, from the list of title words that Zotero uses for its citations
   */
  getAbbreviation(title) {
    let result = { default: { "container-title": {} } };
    Zotero.Cite.getAbbreviation("default", result, "default", "container-title", title);
    let abbreviation = result.default["container-title"][title] || "";
    // Zotero's list of medical journals adds places, such as "Acta Anat. (Basel)"
    return title.includes("(") ? abbreviation : abbreviation.replace(/\s*\([^)]*\)$/, "");
  },

  _abbreviate(draft, guesses) {
    let casing = guesses.find(guess => guess.type == "text" && guess.field == "publicationTitle");
    let title = casing ? casing.after : draft.publicationTitle;
    // Some have the abbreviation as their title
    if (!title || /\p{L}\.(?:\s|$)/u.test(title)) return;
    let abbreviation = this.getAbbreviation(title);
    if (!abbreviation) return;
    let current = draft.journalAbbreviation;
    let normalize = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (!current || normalize(current) == normalize(abbreviation) || normalize(current) == normalize(title)) {
      draft.journalAbbreviation = abbreviation;
    }
    // A question about the same field comes first
    else if (!guesses.some(guess => guess.field == "journalAbbreviation")) {
      guesses.push({
        type: "text", field: "journalAbbreviation", before: current, after: abbreviation, unsure: [],
        label: this._getLabel("journalAbbreviation"), reason: "ISO 4 gives another abbreviation"
      });
    }
  },

  // People

  formatCreator({ name, firstName, lastName }) {
    return name ?? [lastName, firstName].filter(Boolean).join(", ");
  },

  parseCreator(creator, text) {
    text = text.trim();
    if (creator.name !== undefined) return { ...creator, name: text };
    let comma = text.indexOf(",");
    if (comma == -1) return { ...creator, lastName: text, firstName: "" };
    return { ...creator, lastName: text.slice(0, comma).trim(), firstName: text.slice(comma + 1).trim() };
  },

  _cleanCreators(creators, guesses) {
    let result = [];
    let seen = new Set();
    let pending = [];
    for (let creator of creators) {
      let { creator: cleaned, isSure } = Rules.cleanCreator(creator);
      if (!cleaned) continue;
      let key = JSON.stringify([cleaned.creatorType, this.formatCreator(cleaned).toLowerCase()]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!isSure) {
        pending.push({
          type: "creator", index: result.length, before: this.formatCreator(creator), after: this.formatCreator(cleaned),
          label: Zotero.CreatorTypes.getLocalizedString(creator.creatorType), reason: "Please check the capitals and initials"
        });
      }
      result.push(isSure ? cleaned : creator);
    }
    guesses.push(...pending);
    return result;
  },

  // Decisions of the user

  /**
   * @param {Zotero.Item} item
   * @param {Object[]} decisions { guess, text } for texts, or { guess, choice: "field"|"extra" } for conflicts
   * @return {Object} updates, as from analyze()
   */
  getUpdates(item, decisions) {
    let updates = {};
    for (let { guess, text, choice } of decisions) {
      if (guess.type == "conflict") {
        let extra = updates.extra ?? item.getField("extra");
        updates.extra = extra.split("\n").filter(line => line != guess.line).join("\n").trim();
        if (choice == "extra") updates[guess.field] = guess.after;
      }
      else if (guess.type == "creator") {
        updates.creators ||= item.getCreatorsJSON();
        if (this.formatCreator(updates.creators[guess.index] || {}) != guess.before) continue;
        updates.creators[guess.index] = this.parseCreator(updates.creators[guess.index], text);
      }
      else updates[guess.field] = text.trim();
    }
    return updates;
  },

  /**
   * @return {String[]} The words the user was asked about, as written in the confirmed title
   */
  getLearnedWords({ guess, text }) {
    if (guess.type != "text" || !["title", "shortTitle", "abstractNote"].includes(guess.field)) return [];
    let tokens = Casing.tokenize(text).filter(token => !token.isMarkup);
    return guess.unsure
      .filter(word => word != "names")
      // The first word has a capital in any case, so it doesn't tell
      .map(word => tokens.find(token => token.word.toLowerCase() == word.toLowerCase() && !token.isStart)?.word)
      .filter(Boolean);
  }
};
