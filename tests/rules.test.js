const test = require("node:test");
const assert = require("node:assert");
const { Rules, ExtraField } = require("./load.js");

const table = (name, run, cases) => {
  for (let [input, expected] of cases) {
    test(`${name}: ${JSON.stringify(input)}`, () => assert.deepStrictEqual(JSON.parse(JSON.stringify(run(input) ?? null)), expected));
  }
};

table("placeholders", value => Rules.removePlaceholders(value), [
  ["undefined-undefined", ""], ["undefined", ""], ["null", ""], ["NaN–NaN", ""], ["12-undefined", "12"], ["undefined, 2020", "2020"],
  ["Testing the null hypothesis", "Testing the null hypothesis"], ["12-15", "12-15"]
]);
table("title punctuation", value => Rules.cleanTitle(value), [
  ["Aid and conflict.", "Aid and conflict"], ["Policy in the U.S.", "Policy in the U.S."], ["What next ?", "What next?"],
  ["Aid :a review", "Aid: a review"], ["Aid:a review", "Aid:a review"], ["Aid:Some review", "Aid: Some review"], ["Law &amp; order", "Law & order"],
  ["The “new” wars", 'The "new" wars'], ["Ratio 3:1 in Cu:Zn", "Ratio 3:1 in Cu:Zn"], ["Wait...", "Wait..."], ["A  double   space", "A double space"],
  ["Aid,, trade", "Aid, trade"], ["See https://example.com/a", "See https://example.com/a"]
]);
table("numbers", value => Rules.cleanNumber(value), [
  ["03", "3"], ["Vol. 012", "12"], ["No. 4", "4"], ["01-02", "1-2"], ["0", "0"], ["10", "10"], ["S1", "S1"], ["Suppl 01", "Suppl 1"], ["1–2", "1-2"], ["100", "100"], ["Novella", "Novella"]
]);
table("pages", value => Rules.cleanPages(value), [
  ["0012-0034", "12-34"], ["pp. 12–15", "12-15"], ["12 -- 15", "12-15"], ["12; 14 & 18", "12, 14, 18"], ["e0123456", "e0123456"],
  ["043501", "043501"], ["xii-xv", "xii-xv"], ["S12—S20", "S12-S20"], ["12-", "12"], ["n.p.", ""], ["1,234", "1, 234"], ["p5", "5"]
]);
table("dates", value => Rules.parseDate(value)?.date, [
  ["2020", "2020"], ["2020-3-5", "2020-03-05"], ["March 5, 2020", "2020-03-05"], ["5 March 2020", "2020-03-05"], ["Mar 2020", "2020-03"],
  ["2020 Mar 5", "2020-03-05"], ["5th of March 2020", "2020-03-05"], ["25/12/2020", "2020-12-25"], ["12/25/2020", "2020-12-25"],
  ["03/2020", "2020-03"], ["2020-03-05T10:00:00Z", "2020-03-05"], ["Thursday, March 5, 2020", "2020-03-05"], ["5 mars 2020", "2020-03-05"],
  ["20200305", "2020-03-05"], ["2020-00-00", "2020"], ["2010-2015", null], ["Spring 2020", null], ["n.d.", null], ["Mar-Apr 2020", null],
  ["31 February 2020", null], ["in press", null], ["1998/1999", null], ["12. März 2019", "2019-03-12"], ["c. 1900", null], ["2020-03-05 00:00:00", "2020-03-05"]
]);
test("ambiguous date", () => {
  assert.deepStrictEqual({ ...Rules.parseDate("03/04/2020") }, { date: "2020-04-03", isSure: false, other: "2020-03-04" });
  assert.strictEqual(Rules.parseDate("03/04/2020", true).date, "2020-03-04");
  assert.strictEqual(Rules.parseDate("04/04/2020").isSure, true);
});
table("addresses", value => Rules.cleanURL(value), [
  ["HTTPS://WWW.Example.ORG/Reports/AbC?V=Xy", "https://www.example.org/Reports/AbC?V=Xy"], ["WWW.Example.org/A", "www.example.org/A"],
  ["https://youtube.com/watch?v=dQw4w9WgXcQ", "https://youtube.com/watch?v=dQw4w9WgXcQ"]
]);
const names = { english: "en", french: "fr", deutsch: "de", pashto: "ps" };
table("languages", value => Rules.cleanLanguage(value, name => names[name.toLowerCase()] || name), [
  ["English", "en"], ["en-US", "en"], ["eng", "en"], ["ger", "de"], ["fre", "fr"], ["en_GB", "en"], ["Deutsch", "de"], ["Dari", "fa"], ["zh-CN", "zh"],
  ["en", "en"], ["English; French", "English; French"], ["xx", "xx"], ["Pashto", "ps"]
]);
const person = text => {
  let [lastName, firstName = ""] = text.split(", ");
  let { creator, isSure } = Rules.cleanCreator({ lastName, firstName });
  return creator && [creator.lastName, creator.firstName].filter(Boolean).join(", ") + (isSure ? "" : " ?");
};
table("people", person, [
  ["SMITH, JOHN", "Smith, John"], ["smith, john", "Smith, John"], ["McDonald, Ronald", "McDonald, Ronald"], ["MCDONALD, RONALD", "McDonald, Ronald"],
  ["DeVito, Danny", "DeVito, Danny"], ["O'NEILL, MARY", "O'Neill, Mary"], ["van der Berg, Jan", "van der Berg, Jan"], ["VAN DER BERG, JAN", "van der Berg, Jan"],
  ["al-Rashid, Omar", "al-Rashid, Omar"], ["AL-RASHID, OMAR", "Al-Rashid, Omar"], ["Smith, J.R.", "Smith, J. R."], ["Smith, JR", "Smith, J. R."],
  ["Smith, J", "Smith, J."], ["Smith, John R", "Smith, John R."], ["Smith, J.-P.", "Smith, J.-P."], ["SMITH, AL", "Smith, Al ?"], ["MACDONALD, IAN", "Macdonald, Ian ?"],
  ["Smith,, J.", "Smith, J."], ["Smith1*, John", "Smith, John"], ["USAID", "USAID"], ["GARCÍA-LÓPEZ, JOSÉ", "García-López, José"], ["undefined, undefined", null],
  ["LaTour, Bruno", "LaTour, Bruno"], ["Karzai, hamid", "Karzai, Hamid"], ["KING, MARTIN LUTHER", "King, Martin Luther"], ["Smith Jr., John", "Smith Jr., John"], ["Li, X", "Li, X."], ["Null, Karl", "Null, Karl"], ["ÖZDEMİR, Recep", "Özdemir, Recep"], ["Research Institute (IFPRI), International", "Research Institute (IFPRI), International"], ["Li, Nan", "Li, Nan"]
]);
test("institutions", () => {
  assert.strictEqual(Rules.cleanCreator({ name: "WORLD BANK" }).creator.name, "World Bank");
  assert.strictEqual(Rules.cleanCreator({ name: "ministry of education" }).creator.name, "Ministry of Education");
  assert.strictEqual(Rules.cleanCreator({ name: "USAID" }).creator.name, "USAID");
});
table("Extra", line => ExtraField.parseLine(line), [
  ["DOI: 10.1000/abc", { key: "doi", value: "10.1000/abc" }], ["https://doi.org/10.1000/abc", { key: "doi", value: "10.1000/abc" }],
  ["ISBN 9780306406157", { key: "isbn", value: "9780306406157" }], ["Citation Key: Smith2020", null], ["citekey: Smith", null], ["tex.eissn: 1234-5678", null],
  ["Publication Title: Nature", { key: "publication-title", value: "Nature" }], ["Num Pages: 300", { key: "num-pages", value: "300" }],
  ["23 citations (Google Scholar)", null], ["No DOI/ISBN found (2026-12-27)", null], ["original-date: 1900", null], ["Journal Abbreviation: J. Dev.", { key: "journal-abbreviation", value: "J. Dev." }]
]);
