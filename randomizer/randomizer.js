// randomizer.js: the Randomizer page. Loads the items, fills the filter dropdowns, and when
// "Generate Item" is clicked picks a random matching item, scales it, and shows the YAML and
// an in-game style preview.
//
// Uses RPGItems (common/items.js) and RPGScaling (common/scaling.js).

// Run everything below once the page's HTML has finished loading.
document.addEventListener('DOMContentLoaded', () => {
    const DATA_PATH = '../data/GrindPool.yml';
    // The order rarities appear in the dropdown (only the ones present in the file are shown).
    const RARITY_ORDER = ['Uncommon', 'Rare', 'Epic', 'Unique', 'Exotic', 'Legendary', 'Unknown'];

    let allItems = [];  // filled in once the YAML has loaded

    // Old Bukkit enchantment names -> in-game names. Modern names (FIRE_PROTECTION, ...) are
    // turned into words automatically by enchantmentName().
    const ENCHANTMENT_MAP = {
        "PROTECTION_ENVIRONMENTAL": "Protection",
        "PROTECTION_FIRE": "Fire Protection",
        "PROTECTION_FALL": "Feather Falling",
        "PROTECTION_EXPLOSIONS": "Blast Protection",
        "PROTECTION_PROJECTILE": "Projectile Protection",
        "OXYGEN": "Respiration",
        "WATER_WORKER": "Aqua Affinity",
        "DAMAGE_ALL": "Sharpness",
        "DAMAGE_UNDEAD": "Smite",
        "DAMAGE_ARTHROPODS": "Bane of Arthropods",
        "LOOT_BONUS_MOBS": "Looting",
        "DIG_SPEED": "Efficiency",
        "DURABILITY": "Unbreaking",
        "LOOT_BONUS_BLOCKS": "Fortune",
        "ARROW_DAMAGE": "Power",
        "ARROW_KNOCKBACK": "Punch",
        "ARROW_FIRE": "Flame",
        "ARROW_INFINITE": "Infinity",
        "LUCK": "Luck of the Sea",
        "BINDING_CURSE": "Curse of Binding",
        "VANISHING_CURSE": "Curse of Vanishing",
    };

    // The heading Minecraft shows above an item's attributes, per slot.
    const SLOT_LABELS = {
        MainHand: 'When in Main Hand:', OffHand: 'When in Off Hand:', Head: 'When on Head:',
        Chest: 'When on Body:', Legs: 'When on Legs:', Feet: 'When on Feet:', All: 'When equipped:',
    };

    // --- Page elements (looked up by their id="..." in index.html) ---
    const rarityFilter = document.getElementById('rarityFilter');
    const classFilter = document.getElementById('classFilter');
    const typeFilter = document.getElementById('typeFilter');
    const levelInput = document.getElementById('itemLevel');
    const generateBtn = document.getElementById('generateBtn');
    const loadStatus = document.getElementById('loadStatus');
    const outputSection = document.getElementById('outputSection');
    const outputCommand = document.getElementById('outputCommand');
    const copyBtn = document.getElementById('copyBtn');
    const previewPane = document.getElementById('previewPane');
    const scaleInfo = document.getElementById('scaleInfo');

    levelInput.max = RPGScaling.MAX_LEVEL;

    // --- Load data and fill the filters ---
    // loadItems runs in the background; `.then(...)` runs when it's done, `.catch(...)` if it fails.
    RPGItems.loadItems(DATA_PATH)
      .then(({ items, warning }) => {
        allItems = items;
        const rarities = new Set(items.map(i => i.rarity));  // a Set keeps one copy of each value
        populateSelect(rarityFilter, RARITY_ORDER.filter(r => rarities.has(r)));
        // flatMap joins every item's list of classes into one list; the Set removes repeats.
        populateSelect(classFilter, [...new Set(items.flatMap(i => i.classes))].sort());
        populateSelect(typeFilter, [...new Set(items.flatMap(i => i.types))].sort());

        loadStatus.textContent = `${items.length} items loaded from ${DATA_PATH.split('/').pop()}.`;
        if (warning) {
          loadStatus.classList.add('text-danger');  // show the status in red
          loadStatus.textContent += ` Warning: ${warning}. Where a key is repeated, only the last copy was used.`;
        }
      })
      .catch(err => {
        loadStatus.classList.add('text-danger');
        loadStatus.textContent = `Error loading items: ${err.message}`;
      });

    // Adds one <option> to a dropdown for each value.
    function populateSelect(selectElement, values) {
      values.forEach(value => {
        const opt = document.createElement('option');
        opt.value = value;
        opt.text = value;
        selectElement.add(opt);
      });
    }

    // --- Generate ---
    generateBtn.addEventListener('click', () => {
      const level = Number(levelInput.value);
      if (!Number.isInteger(level) || level < 0 || level > RPGScaling.MAX_LEVEL) {
        alert(`Item level must be a whole number from 0 to ${RPGScaling.MAX_LEVEL}.`);
        return;
      }
      const rarity = rarityFilter.value;
      const cls = classFilter.value;
      const type = typeFilter.value;

      // Keep the items that match all three filters. An item with two classes
      // (e.g. 'Dreadnaught, Faithless') matches either one.
      const matches = allItems.filter(item =>
        (rarity === 'Any' || item.rarity === rarity) &&
        (cls === 'Any' || item.classes.includes(cls)) &&
        (type === 'Any' || item.types.includes(type)));

      if (matches.length === 0) {
        alert('No items match your criteria. Please try a different combination.');
        return;
      }

      // Pick one at random and scale it.
      const item = matches[Math.floor(Math.random() * matches.length)];
      const result = RPGScaling.scaleItem(item, level);

      outputCommand.value = generateItemYaml(item, result, level);
      generateItemPreview(result.raw);
      showScaleInfo(result, matches.length);
      outputSection.style.display = 'flex';  // un-hide the output area
    });

    // Copy the YAML to the clipboard. The newer clipboard API can be blocked by some
    // browsers, so fall back to the older select-and-copy method if it fails.
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(outputCommand.value);
      } catch (err) {
        outputCommand.select();
        document.execCommand('copy');
      }
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = 'Copy YAML'; }, 1500);  // change the label back after 1.5 s
    };

    // Writes the item out as YAML text, with a comment header.
    function generateItemYaml(item, result, level) {
      const levelNote = result.scaled ? `Level ${level}` : `unchanged, Level ${item.level ?? '?'}`;
      const header = `# ${item.display} (${levelNote})\n# Generated by Item Randomizer\n\n`;
      try {
        // lineWidth -1: never wrap long lines; quotingType "'": use single quotes like the source file.
        return header + jsyaml.dump({ [item.key]: result.raw }, { lineWidth: -1, quotingType: "'", noRefs: true });
      } catch (e) {
        console.error('Error dumping YAML:', e);
        return 'Error generating YAML. Check console.';
      }
    }

    // The small line under the preview: how many items matched, and what was scaled.
    function showScaleInfo(result, poolSize) {
      const lines = [`Picked from ${poolSize} matching item${poolSize === 1 ? '' : 's'}.`];
      if (result.note) lines.push(result.note);
      else if (result.changes.length === 0) lines.push('This item has no values that scale.');
      else lines.push('Scaled: ' + result.changes.map(c => `${c.what} ${c.from} → ${c.to}`).join(', '));
      scaleInfo.textContent = lines.join(' ');
    }

    // --- Preview ---

    // 4 -> 'IV'. Works by repeatedly taking the largest Roman value that still fits.
    function toRomanNumeral(num) {
        if (isNaN(num) || num <= 0) return num;
        const lookup = {M:1000, CM:900, D:500, CD:400, C:100, XC:90, L:50, XL:40, X:10, IX:9, V:5, IV:4, I:1};
        let roman = '';
        for (let i in lookup) {
            while (num >= lookup[i]) {
                roman += i;
                num -= lookup[i];
            }
        }
        return roman;
    }

    // Levels 1-10 use Roman numerals; above that the game shows the untranslated key
    // (e.g. 'Protection enchantment.level.105').
    function formatEnchantmentDisplay(name, level) {
        if (level == null) return name;
        if (level >= 1 && level <= 10) return `${name} ${toRomanNumeral(level)}`;
        if (level > 10) return `${name} enchantment.level.${level}`;
        return `${name} ${level}`;
    }

    // 'DAMAGE_ALL' -> 'Sharpness' (from the map above); 'FIRE_PROTECTION' -> 'Fire Protection'.
    function enchantmentName(id) {
        const upper = id.toUpperCase();
        if (ENCHANTMENT_MAP[upper]) return ENCHANTMENT_MAP[upper];
        // Split on '_' and capitalise each word.
        return upper.toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    }

    // Makes text safe to put inside HTML (so '<' in a name can't be read as an HTML tag).
    function escapeHtml(s) {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // Turns one line of Minecraft-formatted text into HTML. Codes can change partway through
    // a line, e.g. '&bAll-Consuming Rage &9gains one level', so each stretch of text gets its
    // own colors. As in the game, a color code resets bold/italic, and &r resets everything.
    // The colors themselves are the .mc-* styles in index.html.
    function formatLine(line) {
        if (!line) return '<div>&nbsp;</div>';  // blank lore line
        // Split into codes and text: '&b&lHi &9there' -> ['', '&b', '', '&l', 'Hi ', '&9', 'there']
        const parts = String(line).replace(/<&sq>/g, "'").split(/(&[0-9a-fk-or])/i);
        let color = null;   // current color code, e.g. 'b'
        let formats = [];   // current formatting codes, e.g. ['l', 'o'] = bold italic
        let html = '';
        for (const part of parts) {
            const code = part.match(/^&([0-9a-fk-or])$/i);
            if (code) {
                const c = code[1].toLowerCase();
                if (/[0-9a-f]/.test(c)) { color = c; formats = []; }      // a color
                else if (c === 'r') { color = null; formats = []; }       // reset
                else if (!formats.includes(c)) formats.push(c);           // bold, italic, ...
            } else if (part) {
                const classes = [color && `mc-${color}`, ...formats.map(f => `mc-${f}`)].filter(Boolean);
                html += `<span class="${classes.join(' ')}">${escapeHtml(part)}</span>`;
            }
        }
        return `<div>${html || '&nbsp;'}</div>`;
    }

    // 'ArmorToughness' -> 'Armor Toughness' (a space before each capital letter).
    function attributeName(attr) {
        return attr.replace(/([A-Z])/g, ' $1').trim();
    }

    // One attribute line: 72 -> '&9+72 Armor', '-35%' -> '&c-35% Attack Speed'
    // (blue for bonuses, red for penalties, like the game).
    function formatAttribute(attr, value) {
        let text = String(value).trim();
        if (!/^[+-]/.test(text)) text = '+' + text;  // add a '+' if there's no sign
        const color = text.startsWith('-') ? '&c' : '&9';
        return `${color}${text} ${attributeName(attr)}`;
    }

    // Builds the tooltip preview: name, enchantments, lore, stats, then attributes per slot.
    function generateItemPreview(raw) {
        const lines = [formatLine(raw.Display)];

        for (const str of raw.Enchantments || []) {
            const e = RPGItems.parseEnchant(str);
            lines.push(formatLine(`&7${formatEnchantmentDisplay(enchantmentName(e.name), e.level)}`));
        }

        (raw.Lore || []).forEach(l => lines.push(formatLine(l)));

        const stats = raw.Stats || [];
        if (stats.length) {
            lines.push('<div class="mc-separator"></div>');
            for (const s of stats) {
                // 'CRITICAL_STRIKE_CHANCE 0.1 ADDITIVE' -> 'Critical Strike Chance: 0.1'
                const [name, value] = String(s).split(/\s+/);
                const label = name.toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
                lines.push(formatLine(`&7${label}: &f${value ?? ''}`));
            }
        }

        // Only slots that actually have attributes in them.
        const slots = Object.entries(raw.Attributes || {}).filter(([, attrs]) => attrs && Object.keys(attrs).length);
        for (const [slot, attrs] of slots) {
            lines.push('<div class="mc-separator"></div>');
            lines.push(formatLine(`&7${SLOT_LABELS[slot] || `When in ${slot}:`}`));
            for (const [attr, value] of Object.entries(attrs)) {
                lines.push(formatLine(formatAttribute(attr, value)));
            }
        }

        previewPane.innerHTML = lines.join('');
    }
});
