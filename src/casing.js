/* global WordData */
/* exported Casing */

// Sentence case and title case that know names and abbreviations
var Casing = {
  // Set by the plugin: whether a word is spelled correctly, upper and lower case included
  check: _word => false,
  _user: new Map(),

  WORD: /<span class="nocase">.*?<\/span>|<[^<>]+>|(?:https?:\/\/|www\.)\S+|[\w-]+\.(?:com|org|net|edu|gov)\b|(?:\p{L}\.){2,}(?:\p{L}\b)?|[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}]+)*/gu,
  MINOR: new Set("a an the and but or nor for of in on at to by with from as via per vs into onto upon over de del della di da do dos das du des la le les el al et und der die den von van zu y e i".split(" ")),
  ENGLISH_MINOR: new Set("a an the and but or nor for of in on at to by with from as via per vs into".split(" ")),
  // Belong to a name next to them: Kabul University, University of Kabul
  AFTER_NAME: new Set("university province river valley sea ocean strait gulf peninsula airport county treaty".split(" ")),
  // End the name of an organization that begins with a name: Norwegian Refugee Council
  ORGANIZATIONS: new Set("council committee commission agency foundation association corporation federation authority institute ministry".split(" ")),
  BEFORE_OF_NAME: new Set("university republic kingdom gulf bay strait isle".split(" ")),
  // "Hepatitis A" isn't an article
  BEFORE_LETTER: new Set("vitamin part hepatitis type class group section appendix volume series influenza schedule annex grade phase plan".split(" ")),
  PREFIXES: /^(?:anti|auto|bio|co|counter|cyber|de|eco|electro|ethno|extra|geo|hydro|hyper|hypo|infra|inter|intra|macro|meta|micro|mis|mono|multi|nano|neo|neuro|non|out|over|para|peri|photo|poly|post|pre|pro|proto|pseudo|psycho|quasi|re|semi|socio|sub|super|supra|techno|tele|thermo|trans|ultra|un|under)(?=\p{L}{4})/u,
  ROMAN: /^(?=[IVXLC]{2})(?:X[CL]|L?X{0,3})(?:I[XV]|V?I{0,3})$/,

  /**
   * @param {String} words The user's own words, one per line, written as they should appear
   */
  setUserWords(words) {
    this._user = this._toMap(words.split(/[\n,]+/).map(word => word.trim()).filter(Boolean));
  },

  _toMap(words) {
    return new Map(words.map(word => [word.toLowerCase(), word]));
  },

  _data(name) {
    this._cache ||= {};
    return this._cache[name] ||= this._toMap(WordData[name].trim().split(/\s+/));
  },

  _phrases() {
    return this._cachedPhrases ||= WordData.PHRASES.trim().split(/\s*[|\n]\s*/)
      // Longer ones first, so that "United States of America" wins over "United States"
      .sort((a, b) => b.length - a.length)
      .map(phrase => ({
        phrase,
        regexp: new RegExp(`(?<![\\p{L}\\p{N}])${phrase.replace(/[ -]/g, m => m == " " ? "\\s+" : "-")}(?![\\p{L}\\p{N}])`, "giu")
      }));
  },

  capitalize(word) {
    return word.replace(/\p{L}/u, letter => letter.toUpperCase());
  },

  isUpper(word) {
    return word == word.toUpperCase() && word != word.toLowerCase();
  },

  isLower(word) {
    return word == word.toLowerCase() && word != word.toUpperCase();
  },

  hasInnerCapital(word) {
    return !this.isUpper(word) && /\p{L}.*\p{Lu}/u.test(word.replace(/^\p{L}['’]\p{Lu}/u, "X"));
  },

  /**
   * Whether it is an ordinary word, in American or British spelling
   */
  isCommon(word) {
    word = word.toLowerCase();
    // "Pre" also stands on its own, as in "pre- and post-war"
    if (this.check(word) || this._isPrefix(word)) return true;
    if (word.length < 5) return false;
    let american = [
      w => w.replace(/is(?=(?:e[drs]?|ing|ations?|ational|able|ers?)$)/, "iz"),
      w => w.replace(/ys(?=(?:e[drs]?|ing)$)/, "yz"),
      w => w.replace(/our/, "or"),
      w => w.replace(/tre(s?)$/, "ter$1"),
      w => w.replace(/ence(s?)$/, "ense$1"),
      w => w.replace(/ogue(s?)$/, "og$1"),
      w => w.replace(/ll(?=(?:ed|ing|ers?)$)/, "l"),
      w => w.replace(/amme(s?)$/, "am$1"),
      w => w.replace(/ae|oe/, "e")
    ];
    if (american.some(change => change(word) != word && this.check(change(word)))) return true;
    let rest = word.replace(this.PREFIXES, "");
    if (rest != word && (this.check(rest) || american.some(change => this.check(change(rest))))) return true;
    // benchmarking, crowdsourced
    let stem = word.replace(/(?:ing|ed|s)$/, "");
    if (stem != word && stem.length > 3 && (this.check(stem) || this.check(stem + "e"))) return true;
    // securitization, developmentalizing
    return /(?:i[sz]ations?|i[sz]ing|i[sz]ed|ologies|ology|ological|ographies|ography|ographic|ometric|ivity|ability|ibility|icity|isms?|ness|ically)$/.test(word)
      && !this.check(this.capitalize(word));
  },

  _isPrefix(word) {
    return (word + "xxxx").replace(this.PREFIXES, "") == "xxxx";
  },

  /**
   * @return {String|null} How the word is always written, if it is a name or abbreviation
   */
  getFixed(word) {
    let lower = word.toLowerCase();
    let fixed = this._user.get(lower) || this._data("FIXED").get(lower);
    if (fixed) return fixed;
    if (this.isCommon(lower)) return null;
    if (this.check(this.capitalize(lower))) return this.capitalize(lower);
    return this.check(lower.toUpperCase()) ? lower.toUpperCase() : null;
  },

  tokenize(text) {
    let isStart = true;
    let end = 0;
    let previous = "";
    return Array.from(text.matchAll(this.WORD), match => {
      let gap = text.slice(end, match.index);
      let isAbbreviation = /^(?:vs|st|dr|no|vol|ed|mr|mrs|ms|jr|etc|al|(?:\p{L}\.)+\p{L}?|\p{L})$/iu.test(previous);
      if (/[?!]["'”’)\]]*\s/.test(gap) || (/(?<!\.)\.["'”’)\]]*\s/.test(gap) && !isAbbreviation)) isStart = true;
      let [word, suffix] = [match[0], ""];
      let possessive = word.match(/^(.+)(['’]s)$/iu);
      if (possessive) [word, suffix] = [possessive[1], possessive[2].toLowerCase()];
      let isMarkup = /^(?:<|https?:|www\.)|\.(?:com|org|net|edu|gov)$/.test(word);
      let token = { word, suffix, index: match.index, length: match[0].length, isMarkup, gap, isStart: isStart && !isMarkup };
      if (!isMarkup) {
        isStart = false;
        previous = word;
      }
      end = match.index + match[0].length;
      return token;
    });
  },

  _join(text, tokens) {
    let result = "";
    let end = 0;
    for (let { index, length, result: word, word: original, suffix } of tokens) {
      result += text.slice(end, index) + (word ?? original) + suffix;
      end = index + length;
    }
    // The Turkish capital İ
    return (result + text.slice(end)).replace(/i\u0307/g, "i");
  },

  /**
   * @return {"upper"|"title"|"sentence"|"lower"|null} null if there is nothing to go by
   */
  getStyle(text) {
    let words = this.tokenize(text).filter(token => !token.isMarkup && /\p{L}{2}/u.test(token.word));
    if (!words.length || !/\p{Ll}|\p{Lu}/u.test(text)) return null;
    let upper = words.filter(token => this.isUpper(token.word));
    // Weighted by length, so that a title of a few abbreviations and "in" doesn't count
    let length = list => list.reduce((sum, token) => sum + token.word.length, 0);
    if (length(upper) >= 0.8 * length(words) && upper.some(token => token.word.length > 3 && this.isCommon(token.word))) return "upper";
    if (words.every(token => this.isLower(token.word))) return "lower";

    let names = this._findPhrases(text);
    let common = words.filter(token => !token.isStart
      && !this.ENGLISH_MINOR.has(token.word.toLowerCase())
      && !this.isUpper(token.word)
      && !this.hasInnerCapital(token.word)
      && !this._data("NAMES").has(token.word.toLowerCase())
      && !this._user.has(token.word.toLowerCase())
      && !names.some(name => token.index >= name.start && token.index < name.end)
      && this.isCommon(token.word));
    // The first word of a subtitle has a capital in many sentence case styles
    let capitalized = common.filter(token => !this.isLower(token.word) && !/:\s*["'“‘]?$/.test(token.gap)).length;
    let lower = common.filter(token => this.isLower(token.word)).length;
    return capitalized && capitalized >= lower ? "title" : "sentence";
  },

  _findPhrases(text) {
    let found = [];
    for (let { phrase, regexp } of this._phrases()) {
      for (let match of text.matchAll(regexp)) {
        let [start, end] = [match.index, match.index + match[0].length];
        if (!found.some(other => start < other.end && end > other.start)) found.push({ start, end, phrase });
      }
    }
    return found;
  },

  /**
   * Whether the text is English, by its language or else by its words
   */
  isEnglish(text, language) {
    if (language) return /^en/i.test(language);
    let words = this.tokenize(text).filter(token => !token.isMarkup && /^\p{L}{3,}$/u.test(token.word)).map(token => token.word);
    if (!words.length) return /^[\p{Script=Latin}\P{L}]*$/u.test(text);
    return words.filter(word => this.isCommon(word) || this.getFixed(word)).length >= 0.6 * words.length;
  },

  /**
   * How words are written within the sentences of another text, such as the abstract
   *
   * @return {Map} By word in lower case: { lower: Number, forms: Map of other forms to their number }
   */
  getEvidence(text) {
    let evidence = new Map();
    if (!text || ["upper", "title"].includes(this.getStyle(text.slice(0, 2000)))) return evidence;
    for (let { word, isStart, isMarkup, gap, index, length } of this.tokenize(text)) {
      if (isMarkup || isStart || /[:\n•]/.test(gap)) continue;
      let key = word.toLowerCase();
      if (!evidence.has(key)) evidence.set(key, { lower: 0, forms: new Map() });
      let entry = evidence.get(key);
      if (this.isLower(word)) entry.lower++;
      // "Randomized Controlled Trial (RCT)" has capitals only to explain the abbreviation
      else if (!/^(?:\s+\p{L}+){0,3}\s*\(\p{Lu}{2}/u.test(text.slice(index + length, index + length + 60))) {
        entry.forms.set(word, (entry.forms.get(word) || 0) + 1);
      }
    }
    return evidence;
  },

  /**
   * @param {String} text
   * @param {Object} [options]
   * @param {String} [options.language]
   * @param {String} [options.context] Text that shows how names are written, such as the abstract
   * @return {{text: String, unsure: String[]}} unsure: words that may be wrong
   */
  toSentenceCase(text, { language, context } = {}) {
    let style = this.getStyle(text);
    let unsure = new Set();
    if (!style) return { text, unsure: [] };
    let tokens = this.tokenize(text);
    let words = tokens.filter(token => !token.isMarkup);

    if (!this.isEnglish(text, language)) {
      // Without knowing the language's words, only text that is certainly wrong is changed
      if (style == "upper") {
        for (let token of words) {
          token.result = token.word.toLowerCase();
          if (token.isStart) token.result = this.capitalize(token.result);
        }
        return { text: this._join(text, tokens), unsure: ["names"] };
      }
      if (style == "lower" && words.length) words[0].result = this.capitalize(words[0].word);
      return { text: this._join(text, tokens), unsure: [] };
    }

    let evidence = this.getEvidence(context);
    words.forEach((token, i) => {
      let { result, isSure } = this._recase(token, words[i - 1], words[i + 1], style, evidence);
      // Within a title that is fine otherwise, a small letter after a dot may be intended
      let needsCapital = token.isStart && (i == 0 || ["title", "upper"].includes(style));
      if (needsCapital && !this.hasInnerCapital(result)) result = this.capitalize(result);
      // As the first word, it has a capital either way
      if (!isSure && !(token.isStart && style != "upper")) unsure.add(token.word);
      token.result = result;
    });

    for (let [i, token] of words.entries()) {
      if (!["title", "upper"].includes(style) || this.isLower(token.word)) continue;
      let lower = token.word.toLowerCase();
      let isName = other => other && !this.isUpper(other.result) && !this.isLower(other.result) && (!other.isStart || !!this.getFixed(other.word));
      if (this.AFTER_NAME.has(lower) && words[i - 1] && token.gap == " " && isName(words[i - 1])) {
        token.result = this.capitalize(lower);
      }
      if (this.BEFORE_OF_NAME.has(lower) && words[i + 1]?.word.toLowerCase() == "of" && words[i + 2] && (this.getFixed(words[i + 2].word) || this._data("NAMES").has(words[i + 2].word.toLowerCase()))) {
        token.result = this.capitalize(lower);
      }
      if (this.ORGANIZATIONS.has(lower)) {
        let start = i;
        while (start > 0 && i - start < 4 && words[start].gap == " " && !this.isLower(words[start].word)) {
          start--;
          if (!isName(words[start])) continue;
          for (let part of words.slice(start + 1, i + 1)) {
            if (this.isLower(part.result)) part.result = this.capitalize(part.result);
          }
          break;
        }
      }
    }

    let result = this._join(text, tokens);
    for (let { start, end, phrase } of this._findPhrases(text)) {
      // The text's own mixture of capitals is kept in sentence case, such as "the general assembly hall"
      if (style == "sentence" && !this.isLower(text.slice(start, end))) continue;
      result = result.slice(0, start) + (start ? phrase : this.capitalize(phrase)) + result.slice(end);
      for (let { word } of tokens.filter(token => token.index >= start && token.index < end)) unsure.delete(word);
    }
    return { text: result, unsure: result == text ? this._onlyRelevant(style, unsure) : [...unsure] };
  },

  // A text that stays the same is still shown to the user if a capital may be wrong
  _onlyRelevant(style, unsure) {
    return ["title", "upper"].includes(style) ? [...unsure] : [];
  },

  _recase({ word, gap, isStart }, previous, next, style, evidence) {
    let sure = result => ({ result, isSure: true });
    let ask = result => ({ result, isSure: false });
    let lower = word.toLowerCase();
    let capitalized = this.capitalize(lower);

    if (/\p{N}|\./u.test(word) || this.hasInnerCapital(word)) return sure(word);
    if (this._user.has(lower)) return sure(this._user.get(lower));
    if (word.length == 1) {
      if (lower == "i") return sure(/^["'“‘(]?$/.test(gap.trim()) && !/[-/]/.test(gap) ? "I" : word);
      if (word != "A" || !next || /^[&/.]/.test(next.gap) || /[&/-]$/.test(gap)) return sure(word);
      return sure(this.BEFORE_LETTER.has(previous?.word.toLowerCase()) ? "A" : "a");
    }

    if (style == "sentence" || style == "lower") {
      if (!this.isLower(word) || this.isCommon(lower)) return sure(word);
      return sure(this.getFixed(word) || word);
    }
    if (style == "title" && (this.isUpper(word) || this.isLower(word))) {
      return sure(this.isLower(word) && !this.isCommon(lower) && this.getFixed(word) || word);
    }

    // Now the word has a capital that may not belong there
    let seen = evidence.get(lower);
    let forms = seen ? [...seen.forms].sort((a, b) => b[1] - a[1]) : [];
    if (style == "upper") {
      if (this._data("ASK_UPPER").has(lower)) {
        if (forms.some(([form]) => form == word)) return sure(word);
        if (lower == "aids" && /^hiv$/i.test(previous?.word || "")) return sure(word);
        return ask(["us", "aids"].includes(lower) ? word : lower);
      }
      if (this.ROMAN.test(word) && !["mix", "mi", "di", "li", "xi"].includes(lower)) return sure(word);
    }
    if (this._data("FIXED").has(lower)) return sure(this._data("FIXED").get(lower));
    if (lower == "may" || this._data("ASK").has(lower)) {
      let isMonth = ["may", "march", "august"].includes(lower)
        && (/^\d/.test(next?.word || "") || /^\d{1,2}$/.test(previous?.word || ""));
      if (isMonth) return sure(capitalized);
      if (lower == "may" || seen && !forms.length) return sure(lower);
      return forms.length ? sure(capitalized) : ask(capitalized);
    }
    if (this._data("NAMES").has(lower)) return sure(capitalized);
    if (this.isCommon(lower)) {
      let isName = forms.length && !seen.lower && forms[0][1] > 1;
      return sure(isName ? forms[0][0] : lower);
    }
    let fixed = this.getFixed(word);
    if (fixed) return sure(fixed);

    // Unknown word
    if (forms.length) return sure(forms[0][0]);
    if (seen?.lower) return sure(lower);
    if (style == "title") return ask(word);
    return ask(word.length <= 5 || /\($/.test(gap) ? word : capitalized);
  },

  /**
   * For names of journals, publishers and series
   *
   * @return {{text: String, unsure: String[]}}
   */
  toTitleCase(text, { language } = {}) {
    let tokens = this.tokenize(text);
    let words = tokens.filter(token => !token.isMarkup);
    let isAllUpper = words.length && words.every(token => !/\p{Ll}/u.test(token.word)) && /\p{Lu}/u.test(text);
    if (!words.length || (!isAllUpper && !this.isEnglish(text, language))) return { text, unsure: [] };
    let unsure = [];

    words.forEach((token, i) => {
      let { word, gap } = token;
      let lower = word.toLowerCase();
      let isEdge = i == 0 || i == words.length - 1 || /[:.–—(]\s*$/.test(gap);
      if (this._user.has(lower) && !this.isLower(this._user.get(lower))) token.result = this._user.get(lower);
      else if (/\p{N}|\./u.test(word) || this.hasInnerCapital(word)) return;
      else if (lower == "npj") token.result = lower;
      else if (word.length == 1) token.result = !isEdge && ["a", "e", "y"].includes(lower) && !/[&-]$/.test(gap) && !/^[&-]/.test(words[i + 1]?.gap || "") ? lower : word.toUpperCase();
      else if (isAllUpper) {
        let fixed = this._data("PUBLISHERS").get(lower) || this._data("FIXED").get(lower);
        if (fixed) token.result = fixed;
        else if (this.ROMAN.test(word)) return;
        else if (!isEdge && this.MINOR.has(lower)) token.result = lower;
        else if (this.isCommon(lower) || this.getFixed(lower)) {
          let known = this.getFixed(lower);
          token.result = known && this.isUpper(known) ? known : this.capitalize(lower);
        }
        // A single abbreviation is what the journal or publisher is called
        else if (word.length <= 5 && words.length == 1) return;
        else {
          token.result = word.length <= 4 ? word : this.capitalize(lower);
          unsure.push(word);
        }
      }
      else if (this.isLower(word)) {
        // Longer prepositions are written either way
        if (i && /^(?:about|after|against|among|before|between|beyond|during|through|toward|towards|under|within|without)$/.test(lower)) return;
        if (isEdge && i == 0 || !this.MINOR.has(lower)) {
          // The second part of peer-reviewed is a matter of taste
          if (!/-$/.test(gap)) token.result = this.capitalize(this.getFixed(lower) || lower);
        }
      }
      else if (!isEdge && this.ENGLISH_MINOR.has(lower) && !this.isUpper(word) && !/-$/.test(gap)) token.result = lower;
    });
    return { text: this._join(text, tokens), unsure };
  }
};
