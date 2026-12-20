// items.js: loads the item YAML file and pulls out the information the tools filter on
// (rarity, class, type, level).

// Wrapping the file in a function that runs immediately keeps its helper names private
(function () {
  // Display-name color code -> rarity name.
  const RARITY_BY_CODE = {
    2: "Uncommon",
    1: "Rare",
    5: "Epic",
    b: "Unique",
    d: "Exotic",
    6: "Legendary",
  };

  // Optional tag that comes after the Type tag
  const EXTRA_TAGS = ["Exotic Exclusive"];

  // Removes Minecraft color codes: '&5&lOrder' -> 'Order'. Also turns <&sq> back into an apostrophe.
  function stripColors(s) {
    return String(s ?? "")
      .replace(/&[0-9a-fk-or]/gi, "")
      .replace(/<&sq>/g, "'")
      .trim();
  }

  // 'Dreadnaught, Faithless' -> ['Dreadnaught', 'Faithless']; a missing tag -> []
  function splitTag(tag) {
    return tag
      ? tag
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : [];
  }

  // Reads one item. The lore ends with tags like:
  //   &9[Level 1]  /  &9[Undead]  /  &9[Heavy]  /  optionally &9[&dExotic &9Exclusive]
  // `key` is the item's name in the YAML (e.g. 'AberrantFlesh'), `raw` is everything under it.
  function parseItem(key, raw) {
    const lore = (raw.Lore || []).map(String); // the lore lines, or an empty list if there's no Lore
    const tags = []; // the bracket tags other than [Level N], in order
    let level = null; // the N from [Level N]
    let levelIndex = -1; // which lore line holds [Level N] (-1 = none found)

    lore.forEach((line, i) => {
      // Is this whole line '&9[ ... ]'? If so, m[1] is the text inside the brackets.
      const m = line.trim().match(/^&9\[(.*)\]$/);
      if (!m) return; // not a tag line, skip it
      const tag = stripColors(m[1]);
      const lv = tag.match(/^Level (\d+)$/); // is it 'Level <number>'?
      if (lv) {
        level = Number(lv[1]);
        levelIndex = i;
      } else {
        tags.push(tag);
      }
    });

    // Class is the first remaining tag and Type the second (after dropping 'Exotic Exclusive').
    const rest = tags.filter((t) => !EXTRA_TAGS.includes(t));
    const display = String(raw.Display ?? key); // `??` means "use the key if there's no Display"
    const code = (display.match(/^&([0-9a-f])/i) || [])[1]; // the first color code, e.g. '5'

    return {
      key,
      raw, // the item exactly as written in the YAML
      display: stripColors(display),
      rarity: code
        ? RARITY_BY_CODE[code.toLowerCase()] || "Unknown"
        : "Unknown",
      classTag: rest[0] ?? null, // e.g. 'Dreadnaught, Faithless'
      typeTag: rest[1] ?? null,
      classes: splitTag(rest[0]), // e.g. ['Dreadnaught', 'Faithless']
      types: splitTag(rest[1]),
      extraTags: tags.filter((t) => EXTRA_TAGS.includes(t)),
      level, // number from [Level N], or null if missing
      levelIndex, // index of the [Level N] line in Lore, or -1
    };
  }

  // Downloads and reads the YAML file. Returns { items, warning }.
  // `async` means this runs in the background; `await` waits for the download to finish.
  async function loadItems(url) {
    const response = await fetch(url, { cache: "no-cache" }); // always get the latest file, not a cached copy
    if (!response.ok)
      throw new Error(`Could not load ${url} (${response.status})`);
    const text = await response.text();

    let data;
    let warning = null;
    try {
      // Strict read: fails if an item has the same key twice (e.g. two Options sections).
      data = jsyaml.load(text);
    } catch (err) {
      // Lenient read: where a key is repeated, the last copy wins. We still tell the user.
      data = jsyaml.load(text, { json: true });
      warning = err.message.split("\n")[0]; // e.g. 'duplicated mapping key (1254:3)' = line 1254
    }

    // Turn { AberrantFlesh: {...}, ActiveSteps: {...} } into a list of parsed items,
    // skipping anything that isn't an item (e.g. an empty entry).
    const items = Object.entries(data || {})
      .filter(([, raw]) => raw && typeof raw === "object")
      .map(([key, raw]) => parseItem(key, raw));
    return { items, warning };
  }

  // Splits an enchantment into its parts:
  //   'DAMAGE_ALL:1' -> { name: 'DAMAGE_ALL', sep: ':', level: 1 }
  //   'SHARPNESS 1'  -> { name: 'SHARPNESS',  sep: ' ', level: 1 }
  //   'SWEEPING_EDGE' -> { name: 'SWEEPING_EDGE', sep: null, level: null }
  // The separator is remembered so the enchantment can be written back the same way.
  function parseEnchant(str) {
    // Regex: a NAME made of letters/underscores, then optionally ':' or ' ' and a number.
    const m = String(str)
      .trim()
      .match(/^([A-Za-z_]+)(?:([: ])\s*(\d+))?$/);
    if (!m)
      return { name: String(str), sep: null, level: null, unparsed: true }; // unknown format: keep as is
    return {
      name: m[1],
      sep: m[2] ?? null,
      level: m[3] != null ? Number(m[3]) : null,
    };
  }

  // The reverse of parseEnchant: { name: 'SHARPNESS', sep: ' ', level: 105 } -> 'SHARPNESS 105'
  function formatEnchant(e) {
    if (e.unparsed || e.level == null) return e.name;
    return `${e.name}${e.sep ?? " "}${e.level}`; // `${...}` inserts a value into the text
  }

  // Make these functions available to other scripts as RPGItems.loadItems(...), etc.
  window.RPGItems = {
    loadItems,
    parseItem,
    parseEnchant,
    formatEnchant,
    stripColors,
    RARITY_BY_CODE,
  };
})();
