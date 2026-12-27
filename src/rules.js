/* global Casing */
/* exported Rules */

// Corrections of single values. None of them know about Zotero items.
var Rules = {
  PLACEHOLDER: /^[\s\-–—.,;:/()[\]]*(?:(?:undefined|null|nan|n\/a|\[object object\])[\s\-–—.,;:/()[\]]*)+$/i,
  // Parts of a text, in the spelling programs use, so that "null hypothesis" isn't touched
  PLACEHOLDER_PART: /(?<![\p{L}\p{N}])(?:undefined|NaN|\[object Object\])(?![\p{L}\p{N}])/gu,

  isPlaceholder(value) {
    return this.PLACEHOLDER.test(value);
  },

  /**
   * "undefined-undefined" becomes empty, "12-undefined" becomes "12"
   */
  removePlaceholders(value) {
    if (this.isPlaceholder(value)) return "";
    let rest = value.replace(this.PLACEHOLDER_PART, "");
    return rest == value ? value : rest.replace(/^[\s\-–—.,;:/]+|[\s\-–—.,;:/]+$/g, "").replace(/\s+/g, " ");
  },

  /**
   * For titles and people, as Null and Nan are also real names
   */
  removeFromName(value) {
    return /^(?:undefined|null|NaN|\[object Object\])$/.test(value.trim()) ? "" : value;
  },

  cleanSpace(value) {
    return value.replace(/[\u00AD\u200B\u2060\uFEFF]/g, "").replace(/\s+/g, " ").trim();
  },

  // Punctuation

  _decodeEntities(value) {
    let names = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—" };
    return value
      .replace(/&(amp|quot|apos|nbsp|ndash|mdash);/g, (_, name) => names[name])
      .replace(/&#(\d{2,6}|x[\da-f]{2,5});/gi, (all, code) => {
        let number = code[0].toLowerCase() == "x" ? parseInt(code.slice(1), 16) : parseInt(code);
        return number >= 32 && number <= 0x10FFFF ? String.fromCodePoint(number) : all;
      });
  },

  /**
   * @param {String} value
   * @param {String} [language] French puts spaces before some punctuation
   */
  cleanPunctuation(value, language = "") {
    let text = this.cleanSpace(this._decodeEntities(value))
      .replace(/[\u2010\u2011]/g, "-")
      .replace(/[‘’‛`´]/g, "'")
      .replace(/[“”„‟]/g, '"')
      .replace(/ -{2,3} /g, " – ")
      .replace(/(\p{L})-{2,3}(?=\p{L})/gu, "$1–");
    // Chinese and Japanese use wide punctuation
    if (!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text)) {
      text = text.replace(/[：，；？！（）]/g, c => ({ "：": ": ", "，": ", ", "；": "; ", "？": "? ", "！": "! ", "（": " (", "）": ") " })[c]);
    }
    if (!/^fr/i.test(language)) text = text.replace(/\s+([;:?!])(?=\s|$)/g, "$1");
    return this.cleanSpace(text
      .replace(/\s+,(?=\s|$)/g, ",")
      .replace(/([,;:])(?:\s*\1)+/g, "$1")
      .replace(/(\p{L})\s+([,;:])(?=\p{L})/gu, "$1$2 ")
      .replace(/([\p{L})"]{3})([,;:])(?=\p{L}{3})(?!\/\/)/gu, "$1$2 ")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")"));
  },

  /**
   * Punctuation of a title, which doesn't end with a dot
   */
  cleanTitle(value, language) {
    let text = this.cleanPunctuation(value, language).replace(/(?:\s*[*†‡])+$/, "").replace(/[\s,;:]+$/, "");
    // Not "in the U.S.", "Yahoo! Inc." or "…"
    if (/\.$/.test(text) && !/(?:\.\.|(?:^|[^\p{L}])\p{L}\.|\b(?:Inc|Ltd|Co|Corp|Jr|Sr|etc|al|vol|no|ed|eds)\.)$/iu.test(text)) {
      text = text.slice(0, -1).trimEnd();
    }
    return text;
  },

  // Numbers

  /**
   * Volumes and issues, such as "Vol. 03" or "01-02"
   */
  cleanNumber(value) {
    let text = value.trim().replace(/^(?:volumes?|vol|v|issues?|iss|numbers?|no|nr|n°|№|#)\.?\s*(?=\d)/i, "");
    return this._stripZeros(text.replace(/\s*[‐-―−]\s*/g, "-"));
  },

  _stripZeros(text) {
    return text.replace(/(?<![\p{L}\p{N}.])0+(?=\d)/gu, "");
  },

  cleanPages(value) {
    let text = value.trim()
      .replace(/^(?:pages?|pp|pgs?|p)\.?\s*(?=\d|[ivxlc]+\b)/i, "")
      .replace(/\s*(?:[‐-―−]|-{1,3})\s*/g, "-")
      .replace(/\s*(?:[,;&+]|\band\b)\s*/gi, ", ")
      .replace(/^[-,\s]+|[-,\s]+$/g, "");
    if (/^(?:n\.?\s*p(?:ag)?\.?|n\/a|no pag(?:es|ination)|unpaginated)$/i.test(text)) return "";
    // Six digits on their own are an article number, such as 043501 in Physical Review
    return /^\d{6,}$/.test(text) ? text : this._stripZeros(text);
  },

  cleanPageCount(value) {
    let text = value.trim().replace(/^(\d+)\s*(?:pages?|pp?|pgs?|seiten|s)\.?$/i, "$1");
    return this._stripZeros(text);
  },

  // Dates

  _getMonths() {
    if (this._months) return this._months;
    this._months = new Map();
    let normalize = this._normalizeMonth;
    for (let locale of ["nl", "it", "pt", "es", "fr", "de", "en"]) {
      for (let style of ["short", "long"]) {
        let format = new Intl.DateTimeFormat(locale, { month: style, day: "numeric", timeZone: "UTC" });
        for (let month = 0; month < 12; month++) {
          let name = format.formatToParts(new Date(Date.UTC(2020, month, 1))).find(part => part.type == "month").value;
          this._months.set(normalize(name), month + 1);
        }
      }
    }
    this._months.set("sept", 9);
    return this._months;
  },

  _normalizeMonth(name) {
    return name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.]/g, "");
  },

  _formatDate(year, month, day) {
    year = parseInt(year);
    month = parseInt(month) || 0;
    day = parseInt(day) || 0;
    if (month > 12 || !month && day) return null;
    if (day && day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
    return [String(year).padStart(4, "0"), month, day].filter(Boolean).map(part => String(part).padStart(2, "0")).join("-");
  },

  /**
   * @param {String} value
   * @param {Boolean} [monthFirst] How to read 03/04/2020
   * @return {{date: String, isSure: Boolean, other: String}|null} null if it isn't a single date
   */
  parseDate(value, monthFirst) {
    let text = value.trim()
      .replace(/^(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\.?,?\s+/i, "")
      .replace(/(\d)(?:T|\s+)\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:[ap]m)?\s*(?:Z|UTC|GMT|[+-]\d{2}:?\d{2})?$/i, "$1");
    let sure = (...parts) => {
      let date = this._formatDate(...parts);
      return date && { date, isSure: true };
    };
    let match;
    if (match = text.match(/^(\d{4})$/)) return sure(match[1]);
    if (match = text.match(/^(\d{4})\s*([-/.])\s*(\d{1,2})(?:\s*\2\s*(\d{1,2}))?$/)) return sure(match[1], match[3], match[4]);
    if (match = text.match(/^((?:1[5-9]|20)\d{2})([01]\d)([0-3]\d)$/)) return sure(match[1], match[2], match[3]);
    if (match = text.match(/^(\d{1,2})\s*[-/.]\s*(\d{4})$/)) return sure(match[2], match[1]);
    if (match = text.match(/^(\d{1,2})\s*([-/.])\s*(\d{1,2})\s*\2\s*(\d{4})$/)) {
      let [first, second, year] = [parseInt(match[1]), parseInt(match[3]), match[4]];
      let asMonthFirst = this._formatDate(year, first, second);
      let asDayFirst = this._formatDate(year, second, first);
      if (asMonthFirst && asDayFirst && asMonthFirst != asDayFirst) {
        return monthFirst
          ? { date: asMonthFirst, isSure: false, other: asDayFirst }
          : { date: asDayFirst, isSure: false, other: asMonthFirst };
      }
      return asMonthFirst || asDayFirst ? { date: asMonthFirst || asDayFirst, isSure: true } : null;
    }

    let words = text.replace(/(\d)(?:st|nd|rd|th|er|º|\.)(?=[\s,]|$)/gi, "$1").split(/[\s,./-]+/).filter(word => word && !/^(?:of|de|del|the)$/i.test(word));
    let months = this._getMonths();
    let monthIndex = words.findIndex(word => months.has(this._normalizeMonth(word)));
    if (monthIndex == -1 || words.length > 3) return null;
    let [month] = words.splice(monthIndex, 1);
    let yearIndex = words.findIndex(word => /^\d{4}$/.test(word));
    if (yearIndex == -1) return null;
    let [year] = words.splice(yearIndex, 1);
    if (words.length && !/^\d{1,2}$/.test(words[0])) return null;
    return sure(year, months.get(this._normalizeMonth(month)), words[0]);
  },

  // Web addresses and languages

  /**
   * Only the parts of an address in which upper and lower case mean the same
   */
  cleanURL(value) {
    let text = value.trim();
    return text.replace(/^(?:([a-z][a-z\d+.-]*):\/\/)([^/?#]*)/i, (_, scheme, host) => {
      // A user name and password may come before the host
      let at = host.lastIndexOf("@") + 1;
      return `${scheme.toLowerCase()}://${host.slice(0, at)}${host.slice(at).toLowerCase()}`;
    }).replace(/^www\.[^/?#]*/i, host => host.toLowerCase());
  },

  /**
   * @param {String} value
   * @param {Function} fromName Returns the code for the name of a language, or the name itself
   * @return {String} ISO 639-1 code, or the value itself if there is none
   */
  cleanLanguage(value, fromName) {
    let text = value.trim();
    let bibliographic = { alb: "sq", arm: "hy", baq: "eu", bur: "my", chi: "zh", cze: "cs", dut: "nl", fre: "fr", geo: "ka", ger: "de", gre: "el", ice: "is", mac: "mk", may: "ms", mao: "mi", per: "fa", rum: "ro", slo: "sk", tib: "bo", wel: "cy" };
    let names = { farsi: "fa", dari: "fa", mandarin: "zh", castilian: "es", flemish: "nl", "chinese (simplified)": "zh", "chinese (traditional)": "zh" };
    let code = names[text.toLowerCase()] || fromName(text.replace(/\s*\(.*\)$/, ""));
    code = bibliographic[code.toLowerCase()] || code;
    if (!/^[a-z]{2,3}(?:[-_][a-z\d]{2,8})*$/i.test(code)) return value;
    try {
      let { language } = new Intl.Locale(code.replace(/_/g, "-"));
      // Rejects two and three letters that aren't a language
      let name = new Intl.DisplayNames("en", { type: "language", fallback: "none" }).of(language);
      return language.length == 2 && name ? language : value;
    }
    catch {
      return value;
    }
  },

  // People

  PARTICLES: new Set("van von der den de del della di da do dos das du la le les el al bin ibn bint ben ter ten te zu zur af av i y e abu ul ur".split(" ")),

  _cleanNamePunctuation(name) {
    return this.cleanSpace(this._decodeEntities(name))
      .replace(/[‘’‛`´]/g, "'")
      .replace(/[\u2010-\u2012]/g, "-")
      .replace(/[\d*†‡§¶#⁰¹²³⁴-⁹]+$/u, "")
      .replace(/\s*,(?:\s*,)+/g, ",")
      .replace(/^[\s,;:.&]+|[\s,;:&]+$/g, "")
      .replace(/\s*-\s*/g, "-")
      .replace(/\.{2,}/g, ".");
  },

  _capitalizeNamePart(part) {
    // An abbreviation after the name
    if (/^\(\p{Lu}+\)$/u.test(part)) return part;
    return part.toLowerCase().replace(/i\u0307/g, "i")
      .replace(/(^|[-'.])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
      // Not the s of a possessive, which some institutions have
      .replace(/'S$/, "'s")
      .replace(/^Mc(\p{L})(?=\p{L}{2})/u, (_, letter) => "Mc" + letter.toUpperCase());
  },

  _isInitials(part) {
    return /^(?:\p{Lu}\.?-?)+$/u.test(part) && part.replace(/[^\p{L}]/gu, "").length <= 3;
  },

  _formatInitials(part) {
    return part.replace(/\./g, "").split("-").map(group => Array.from(group, letter => letter + ".").join(" ")).join("-");
  },

  /**
   * @param {{firstName: String, lastName: String}|{name: String}} creator
   * @return {{creator: Object|null, isSure: Boolean}} null if nothing is left of it
   */
  cleanCreator(creator) {
    if (creator.name !== undefined || !creator.firstName && /[\s]/.test(creator.lastName || "")) {
      let key = creator.name !== undefined ? "name" : "lastName";
      let name = this.removeFromName(this._cleanNamePunctuation(creator[key]));
      if (!name) return { creator: null, isSure: true };
      let { text, unsure } = Casing.toTitleCase(name);
      return { creator: { ...creator, [key]: text }, isSure: !unsure.length };
    }

    let last = this.removeFromName(this._cleanNamePunctuation(creator.lastName || "")).replace(/(?<=\p{L}{3})\.$/u, "");
    let first = this.removeFromName(this._cleanNamePunctuation(creator.firstName || ""));
    if (!last && !first) return { creator: null, isSure: true };
    let isSure = true;
    // "USAID" as a last name is an institution
    if (!first && Casing.isUpper(last)) return { creator: { ...creator, lastName: last, firstName: first }, isSure };
    let isLastUpper = Casing.isUpper(last) && last.replace(/[^\p{L}]/gu, "").length > 1;

    let lastParts = last.split(" ");
    last = lastParts.map((part, i) => {
      if (Rules.PARTICLES.has(part.toLowerCase()) && i < lastParts.length - 1) {
        return isLastUpper ? part.toLowerCase() : part;
      }
      if (i && /^(?:II|III|IV)$/.test(part)) return part;
      if (i && /^(?:jr|sr)\.?$/i.test(part)) return this.capitalizeFirst(part);
      // "al-Rashid" is as intended
      if (/^\p{Ll}{1,3}['-]\p{Lu}\p{Ll}/u.test(part) || Casing.hasInnerCapital(part)) return part;
      if (!Casing.isUpper(part) && !Casing.isLower(part)) return part;
      if (/^MAC\p{Lu}{4}/u.test(part)) isSure = false;
      return this._capitalizeNamePart(part);
    }).join(" ");

    let firstParts = first.replace(/\.(?=\p{L})/gu, ". ").split(" ").filter(Boolean);
    first = firstParts.map(part => {
      if (this._isInitials(part)) {
        let letters = part.replace(/[^\p{L}]/gu, "");
        let couldBeName = letters.length > 1 && !/[.-]/.test(part) && /[AEIOUY]/.test(letters);
        // With SMITH, everything is in capitals, so ANN and AL may be names. With Smith, they are initials.
        if (!couldBeName || !isLastUpper) return this._formatInitials(part);
        let name = this._capitalizeNamePart(part);
        if (letters.length < 3 || !Casing.check(name)) isSure = false;
        return name;
      }
      if (/^\p{Ll}\.?$/u.test(part)) return firstParts.length > 1 && this.PARTICLES.has(part) ? part : part[0].toUpperCase() + ".";
      if (this.PARTICLES.has(part.toLowerCase()) && firstParts.length > 1) return part.toLowerCase() == part || isLastUpper ? part.toLowerCase() : part;
      if (!Casing.isUpper(part) && !Casing.isLower(part)) return part;
      return this._capitalizeNamePart(part);
    }).join(" ");
    return { creator: { ...creator, firstName: first, lastName: last }, isSure };
  },

  capitalizeFirst(text) {
    return text.slice(0, 1).toUpperCase() + text.slice(1).toLowerCase();
  }
};
