<div align="center">

<img src="src/icons/logo.svg" width="112" alt="Auto-organize Fields logo">

# Auto-organize Fields for Zotero

**Put every detail in its own field, and tidy the rest.**

[![Zotero 9 and 10](https://img.shields.io/badge/Zotero-9%20%7C%2010-2a9d8f?style=flat-square&logo=zotero&logoColor=white)](https://www.zotero.org)
[![Latest release](https://img.shields.io/github/v/release/rash-zarax/zotero-auto-organize-fields?style=flat-square&color=2a9d8f)](https://github.com/rash-zarax/zotero-auto-organize-fields/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/rash-zarax/zotero-auto-organize-fields/total?style=flat-square&color=2a9d8f)](https://github.com/rash-zarax/zotero-auto-organize-fields/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-2a9d8f?style=flat-square)](LICENSE)

[Install](#install) · [Use](#use) · [What it changes](#what-it-changes) · [What it never changes](#what-it-never-changes)

</div>

![A report in Zotero before and after organizing its fields](docs/images/before-after.png)

## Features

- **Clears up Extra**: DOIs, ISBNs, places and page numbers move to their own field if it is empty, and disappear from Extra if the field already has them.
- **Sentence case that knows names**: *THE IMPACT OF USAID IN AFGHANISTAN* becomes *The impact of USAID in Afghanistan*.
- **Asks when it's unsure**: certain corrections are made at once, the others are shown to you.
- **Can be undone**: one click takes back the last run.
- **Works offline**: nothing about your library leaves your computer.

## Install

1. Download `auto-organize-fields.xpi` from the [latest release](https://github.com/rash-zarax/zotero-auto-organize-fields/releases/latest). In Firefox, right-click the link and choose *Save Link As…*
2. In Zotero, open **Tools → Plugins**.
3. Click the gear icon, choose **Install Plugin From File…** and select the downloaded file.

Zotero installs later versions from this page automatically.

## Use

Click the green button in the toolbar above the item list.

| Menu option | What it does |
| --- | --- |
| **Organize Selected References** | Organizes the selected references |
| **Organize This Collection…** | Organizes all references in the selected collection |
| **Organize Whole Library…** | Organizes the current library |
| **Review Uncertain Changes…** | Continues with questions you haven't answered yet |
| **Undo Last Run…** | Puts back the previous values |
| **What to Organize** | Switches each kind of correction on or off |
| **Organize New References Automatically** | Also organizes references a few seconds after you add them. Off at first. |

> [!IMPORTANT]
> Try a few selected references first, and [back up your library](https://www.zotero.org/support/zotero_data) before running it on everything.

![Item list before and after](docs/images/library.png)

### Uncertain changes

![Review window with a conflict, a title and a date](docs/images/review.png)

You are asked about words the plugin doesn't know, dates such as 03/04/2020, names that could be initials, a journal abbreviation that differs from ISO 4, and Extra saying something else than the field. You can edit each proposal. Words you confirm in a title are remembered, so you are asked about each only once. The list is in the settings.

## What it changes

| Field | Correction | Example |
| --- | --- | --- |
| Extra | Moves to empty fields, removes repetitions | `DOI: 10.1234/abc` → DOI field |
| All | Removes leftovers of programs | `undefined-undefined` → empty |
| Title, short title | Sentence case, punctuation, no dot at the end | `Aid In Kabul.` → `Aid in Kabul` |
| Abstract | Sentence case if it is all in capitals | |
| People | Title case, initials, no repetitions | `SMITH, J.R.` → `Smith, J. R.` |
| Journal, publisher, place, series, conference | Title case | `WORLD DEVELOPMENT` → `World Development` |
| Journal abbreviation | ISO 4, filled in if missing | `J. Dev. Stud.` |
| Volume, issue | No leading zeros | `03` → `3` |
| Pages | No leading zeros, hyphen or comma | `pp. 0012–0034` → `12-34` |
| Date | ISO format | `March 5, 2020` → `2020-03-05` |
| Language | ISO 639-1 | `English` → `en` |
| URL | Small letters for the site name | `HTTPS://WWW.Example.ORG/AbC` → `https://www.example.org/AbC` |
| DOI, ISBN, ISSN | Plain number, no repetitions | `https://doi.org/10.1234/abc` → `10.1234/abc` |

![Settings page](docs/images/settings.png)

### How titles are recognized

Zotero's own English dictionary tells names from ordinary words. A list of countries, peoples, organizations and abbreviations adds to it, and so does the abstract, which shows how a word is written within a sentence. Names with a capital in the middle, such as *McDonald* or *eLife*, stay as they are. To protect part of a title, use Zotero's `<span class="nocase">…</span>`.

The first word after a colon gets a small letter, as Zotero recommends. Styles that need a capital there, such as APA, add it themselves.

## What it never changes

- **Citation keys.** Better BibTeX can be set to renew a key whenever a title or author changes. The plugin prevents that for its own changes, and checks the keys after each run.
- **Lines in Extra without a field of their own**, such as OCLC, reading status, remarks and citation counts, and those that affect citations, such as `original-date`.
- **The rest of a web address** after the site name, as many links stop working in small letters.

## Limitations

- Titles in other languages are only changed if they are all in capitals, and then you are asked.
- A name made of ordinary words, such as the Red River, may lose its capitals. Have a look at the results, or add `nocase`.
- Volumes and pages that aren't numbers, such as `S12` or `e0123456`, keep their zeros. So do numbers of six or more digits, which are article numbers.
- Seasons, year ranges and dates such as *in press* are left alone, as ISO has no form for them.
- A dot stays at the end of a title if it belongs to an abbreviation, as in *U.S.*
- Only the last run can be undone.

## Development

The plugin is plain JavaScript in [`src`](src), without dependencies.

| File | Purpose |
| --- | --- |
| `bootstrap.js` | Toolbar menu, runs, review and new items |
| `organizer.js` | What to change in an item |
| `casing.js`, `words.js` | Sentence case, title case and names |
| `rules.js` | Dates, pages, people and other single values |
| `extra.js` | Reading lines in Extra |
| `history.js` | Saving, undo and protection of citation keys |
| `content/` | Review window |

Build the `.xpi` on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build.ps1
```

The tests need Node.js, `npm install --no-save nspell` and the files `en-US.aff` and `en-US.dic` from the `dictionaries` folder in Zotero's `omni.ja`. Set `ZOTERO_DICTIONARY` to their folder and run `node --test`.

Bug reports and suggestions are welcome in [Issues](https://github.com/rash-zarax/zotero-auto-organize-fields/issues).

## License

[MIT](LICENSE). This is an independent project and is not affiliated with Zotero or Better BibTeX.
