// Loads the plugin's rules outside Zotero, with the same English dictionary that Zotero uses.
// Needs: npm install --no-save nspell, and ZOTERO_DICTIONARY set to the folder with en-US.aff and en-US.dic
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const nspell = require("nspell");

const folder = process.env.ZOTERO_DICTIONARY;
const dictionary = nspell(fs.readFileSync(path.join(folder, "en-US.aff")), fs.readFileSync(path.join(folder, "en-US.dic")));
const context = vm.createContext({ console, Intl });
for (let file of ["words.js", "casing.js", "rules.js", "extra.js"]) {
  let source = path.join(__dirname, "..", "src", file);
  if (fs.existsSync(source)) vm.runInContext(fs.readFileSync(source, "utf8"), context, { filename: file });
}
context.Casing.check = word => dictionary.correct(word);
module.exports = context;
