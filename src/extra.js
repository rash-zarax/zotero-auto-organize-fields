/* exported ExtraField */

// Reads "Field: value" lines of the Extra field
var ExtraField = {
  // Names that differ from those of Zotero's fields and of citation styles
  ALIASES: {
    "abstract": "abstractNote",
    "publication": "publicationTitle",
    "journal": "publicationTitle",
    "container-title": "publicationTitle",
    "journal-abbr": "journalAbbreviation",
    "container-title-short": "journalAbbreviation",
    "title-short": "shortTitle",
    "number-of-pages": "numPages",
    "#-of-pages": "numPages",
    "number-of-volumes": "numberOfVolumes",
    "#-of-volumes": "numberOfVolumes",
    "page": "pages",
    "publisher-place": "place",
    "event-title": "conferenceName",
    "event": "conferenceName",
    "conference": "conferenceName",
    "eprint-doi": "DOI",
    "arxiv-id": "arxiv",
    "collection-title": "series",
    "year": "date",
    "issued": "date"
  },
  // Kept as they are, because they change citations, belong to other plugins or are easily misread
  PROTECTED: new Set([
    "citation-key", "citekey", "bibtex", "type", "extra", "status", "original-date", "original-place", "original-publisher",
    "access-date", "accessed", "references", "history", "format", "medium", "genre", "note", "annote"
  ]),
  LINE: /^\s*(?:\{:)?([\p{L}_#][^:\n]{0,40}?)\s*:\s*(\S.*?)\}?\s*$/u,
  // "DOI 10.1000/1" and an address of doi.org on a line of its own
  BARE_ID: /^\s*(DOI|ISBN|ISSN|PMID|PMCID)\s+(\S.*?)\s*$/i,
  BARE_DOI: /^\s*(?:https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)\s*$/i,

  normalizeKey(key) {
    return key.trim().replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase().replace(/[\s_-]+/g, "-");
  },

  /**
   * @return {{key: String, value: String}|null} null if it isn't information about a field
   */
  parseLine(line) {
    let match = line.match(this.BARE_DOI);
    if (match) return { key: "doi", value: match[1] };
    match = line.match(this.LINE) || line.match(this.BARE_ID);
    if (!match) return null;
    let key = this.normalizeKey(match[1]);
    if (this.PROTECTED.has(key) || key.startsWith("tex.")) return null;
    let value = match[2];
    // {:DOI: 10.1000/1}
    if (/^\s*\{:/.test(line)) value = value.replace(/\}$/, "");
    return { key: this.ALIASES[key] ? this.normalizeKey(this.ALIASES[key]) : key, value };
  },

  /**
   * Whether the line is "Name: undefined", for any name except those that are never touched
   */
  isEmptyLine(line, isPlaceholder) {
    let match = line.match(this.LINE);
    return !!match && !this.PROTECTED.has(this.normalizeKey(match[1])) && isPlaceholder(match[2]);
  },

  /**
   * Removes lines that are there twice. Empty lines and all others stay where they are.
   */
  removeRepeatedLines(lines) {
    let seen = new Set();
    return lines.filter(line => {
      let text = line.trim();
      if (!text || !this.LINE.test(line) && !this.BARE_DOI.test(line) && !this.BARE_ID.test(line)) return true;
      if (seen.has(text)) return false;
      seen.add(text);
      return true;
    });
  }
};
