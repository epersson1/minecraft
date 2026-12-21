// scaling.js: turns a Level 1 item into a Level 0-7 item using the scaling chart
//
// The rules:
//  * Only items whose lore says [Level 1] are scaled. Any other item comes back unchanged.
//  * Only placeholder values are replaced:
//      - attributes whose value is exactly 1, +1 or -1
//      - the enchantments listed in ENCHANT_COLUMN below, when they're at level 1
//    Everything else (e.g. AttackSpeed -35%, Luck 3) is a fixed value and is kept as written.
//  * A placeholder keeps its sign: -1 becomes minus the scaled number.
//  * Nothing is random: the same item at the same level always gets the same values.
//    Where the chart has a range, the item's rarity decides which value in it is used
//    (see RARITY_STEP below).

(function () {
  const MAX_LEVEL = 7;

  // Ian's chart
  const SCALING_CHART = {
    sharpness: [
      [1, 5],
      [5, 15],
      [20, 30],
      [40, 55],
      [60, 80],
      [100, 125],
      [150, 180],
      [210, 255],
    ],
    extraDamage: [1, 2, 4, 7, 10, 16, 24, 34],
    power: [
      [1, 5],
      [5, 15],
      [20, 30],
      [40, 55],
      [60, 80],
      [100, 125],
      [150, 180],
      [210, 255],
    ],
    protection: [
      [1, 5],
      [5, 15],
      [20, 30],
      [40, 55],
      [60, 80],
      [100, 125],
      [150, 180],
      [210, 255],
    ],
    armor: [
      [1, 5],
      [5, 15],
      [20, 30],
      [40, 55],
      [60, 80],
      [100, 125],
      [150, 180],
      [210, 255],
    ],
    armorToughness: [
      [1, 5],
      [5, 15],
      [20, 30],
      [40, 55],
      [60, 80],
      [100, 125],
      [150, 180],
      [210, 255],
    ],
    health: [1, 2, 4, 6, 10, 14, 18, 24],
    reach: [0.5, 0.5, 1, 1, 1.5, 1.5, 2, 2],
  };

  // Which chart column each enchantment uses (old and new names).
  const ENCHANT_COLUMN = {
    SHARPNESS: "sharpness",
    DAMAGE_ALL: "sharpness",
    POWER: "power",
    ARROW_DAMAGE: "power",
    PROTECTION: "protection",
    PROTECTION_ENVIRONMENTAL: "protection",
  };

  // Which chart column each attribute uses. Weapon damage is the exception: see attributeColumn.
  const ATTRIBUTE_COLUMN = {
    Damage: "extraDamage",
    Armor: "armor",
    ArmorToughness: "armorToughness",
    Health: "health",
    EntityInteractionRange: "reach",
  };

  // Finds the chart column for an attribute in a slot.
  // Damage in the main hand is a weapon's own damage, so it uses the Sharpness/Damage column and
  // always equals the weapon's Sharpness. Damage in any other slot (armor, trinkets, shields, ...)
  // is a bonus on top of the weapon, so it uses the Extra Damage column.
  function attributeColumn(slot, attr) {
    if (slot === "MainHand" && attr === "Damage") return "sharpness";
    return ATTRIBUTE_COLUMN[attr];
  }

  // Each range in the chart holds five evenly spaced values, one per rarity.
  // This is the position in the range: 0 = the lowest value, 4 = the highest.
  // e.g. [1, 5] -> 1, 2, 3, 4, 5 and [20, 30] -> 20, 23, 25, 28, 30
  // Legendary isn't here because it borrows Rare's value from the next level up (see chartValue).
  const RARITY_STEP = {
    Uncommon: 0, // green
    Rare: 1, // blue
    Epic: 2, // purple
    Unique: 3, // aqua
    Exotic: 4, // pink
  };
  const TOP_STEP = 4;

  // Looks up the value for one chart column, for an item of this rarity and level.
  // Columns without a range (e.g. health) give every rarity the same number, except that
  // Legendary still reads the next level's row.
  function chartValue(column, level, rarity) {
    let row = level;
    let step = RARITY_STEP[rarity];
    if (rarity === "Legendary") {
      if (level < MAX_LEVEL) {
        row = level + 1;
        step = RARITY_STEP.Rare;
      } else {
        step = TOP_STEP; // there's no row after the last level, so use the top of the last one
      }
    }

    const cell = SCALING_CHART[column][row];
    if (!Array.isArray(cell)) return cell;
    const [min, max] = cell; // unpack [min, max] into two names
    // Values between whole numbers are rounded, with halves going up (22.5 -> 23).
    return Math.round(min + ((max - min) * step) / TOP_STEP);
  }

  // Is this value a placeholder? Returns 1 for 1 / +1, -1 for -1, and 0 for anything else
  function placeholderSign(value) {
    const m = String(value)
      .trim()
      .match(/^([+-]?)1$/); // optional sign, then exactly '1'
    if (!m) return 0;
    return m[1] === "-" ? -1 : 1; // `a ? b : c` means "if a then b, otherwise c"
  }

  // Scales one item to `level`. Returns:
  //   raw     - the new item, ready to write out as YAML
  //   scaled  - true if it was scaled, false if left unchanged
  //   note    - why it was left unchanged (or null)
  //   changes - list of every value that changed, e.g.
  //             { what: 'Feet Armor', slot: 'Feet', attribute: 'Armor', from: 1, to: 72 }
  //             { what: 'PROTECTION', enchantment: 'PROTECTION', from: 1, to: 105 }
  // The original item is never modified.
  function scaleItem(item, level) {
    const raw = structuredClone(item.raw); // a full copy we can change freely
    const changes = [];

    // Only Level 1 items are scaled.
    if (item.level !== 1 || item.levelIndex < 0) {
      const note =
        item.level == null
          ? "This item has no readable [Level N] line, so it was left unchanged."
          : `This item is fixed at Level ${item.level}, so it was left unchanged.`;
      return { raw, scaled: false, note, changes };
    }
    // The rarity decides the values, so an item without a known one can't be scaled.
    if (!(item.rarity in RARITY_STEP) && item.rarity !== "Legendary") {
      const note = "This item's rarity is unclear, so it was left unchanged.";
      return { raw, scaled: false, note, changes };
    }
    if (!(level >= 0 && level <= MAX_LEVEL))
      throw new Error(`Level must be 0-${MAX_LEVEL}`);

    // Attributes look like { MainHand: { Damage: 1, AttackSpeed: '-35%' }, ... }.
    // Go through every slot, then every attribute in that slot.
    for (const [slot, attrs] of Object.entries(raw.Attributes || {})) {
      for (const [attr, value] of Object.entries(attrs || {})) {
        const column = attributeColumn(slot, attr);
        const sign = placeholderSign(value);
        if (!column || !sign) continue; // not in the chart, or not a placeholder: leave it
        const newValue = sign * chartValue(column, level, item.rarity);
        attrs[attr] = newValue;
        changes.push({
          what: `${slot} ${attr}`,
          slot,
          attribute: attr,
          from: value,
          to: newValue,
        });
      }
    }

    // Enchantments are a list like ['DAMAGE_ALL:1', 'FIRE_ASPECT:1'].
    // Build a new list where each chart enchantment at level 1 gets its scaled level.
    if (Array.isArray(raw.Enchantments)) {
      raw.Enchantments = raw.Enchantments.map((str) => {
        const e = RPGItems.parseEnchant(str);
        const column = ENCHANT_COLUMN[e.name.toUpperCase()];
        if (!column || e.level !== 1) return str; // not in the chart, or not level 1: keep as written
        e.level = chartValue(column, level, item.rarity);
        changes.push({
          what: e.name,
          enchantment: e.name,
          from: 1,
          to: e.level,
        });
        return RPGItems.formatEnchant(e); // written back in the original 'NAME:N' or 'NAME N' style
      });
    }

    // Replace the '&9[Level 1]' lore line with the new level.
    raw.Lore[item.levelIndex] = `&9[Level ${level}]`;
    return { raw, scaled: true, note: null, changes };
  }

  // Make these available to other scripts as RPGScaling.scaleItem(...), etc.
  window.RPGScaling = {
    scaleItem,
    SCALING_CHART,
    RARITY_STEP,
    ENCHANT_COLUMN,
    ATTRIBUTE_COLUMN,
    MAX_LEVEL,
  };
})();
