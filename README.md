# RPG Server Utilities

This repository contains a toolset used to run 1TruLovr's RPG minecraft server, based on the MythicMobs plugin for making custom items.

Here is the rundown of how the project is structured and where the "magic" (aka questionable regex) happens.

## The Architecture

The site is static! That means that whatever YAML file is uploaded here is the one that is used. It's read directly in the browser, so there is no intermediate python step. The process goes:

1. Upload `data/GrindPool.yml` (written by 1TruLovr)
2. Upon loading the webpage, `common/items.js` reads the items
3. `common/scaling.js` scales an item to a level
   `randomizer/` loads the webpage and gives the item under filtering conditions

## Layout

```text
/
├── index.html                 # Landing page
├── data/
│   └── GrindPool.yml          # The item pool
├── common/
│   ├── items.js               # Loads the YAML and reads rarity / class / type / level for each item
│   └── scaling.js             # The scaling chart and the rules for applying it
├── randomizer/
│   ├── index.html
│   └── randomizer.js          # Filters, random pick, YAML output and tooltip preview
├── grindpool_audit.ipynb      # Python notebook that checks the YAML for typos and inconsistencies
└── archive/                   # Old files
```

## Key Code Components

1. **Reading items (`common/items.js`)**
   Loads the YAML with js-yaml and, for each item, works out:
   - **Rarity** from the first color code of the `Display` name (`&2` Uncommon, `&1` Rare, `&5` Epic, `&b` Unique, `&d` Exotic, `&6` Legendary).
   - **Level, Class and Type** from the bracket tags at the end of the lore: `&9[Level 1]`, `&9[Undead]`, `&9[Heavy]`, plus the optional `&9[&dExotic &9Exclusive]`. Comma-separated tags (`Dreadnaught, Faithless`) count as each of those.

   The item itself is kept exactly as written, and generated items are copies of it, so fields the tools don't know about (banner layers, consumables, sets, ability text) come through untouched.

   If the YAML repeats a key inside an item (e.g. two `Options:` sections), the page still loads but shows a red warning with the line number. Only the last copy of the key is used.

2. **Scaling (`common/scaling.js`)**
   The scaling chart is the `SCALING_CHART` table at the top of the file. Each stat has one entry per level 0–7; `[min, max]` is rolled as a random whole number in that range.
   - Only items whose lore says `[Level 1]` are scaled. Items fixed at another level are output unchanged.
   - Only **placeholders** are replaced: attributes equal to `1` / `+1` / `-1`, and the Sharpness, Power and Protection enchantments at level 1 (old and new names). A `-1` keeps its sign.
   - Everything else is a fixed value and is kept as written (e.g. `AttackSpeed: -35%`, `Luck: 3`, Smite, Fire Protection).

   | Chart column                   | Scales                                                |
   | ------------------------------ | ----------------------------------------------------- |
   | Sharpness/Damage               | `SHARPNESS` / `DAMAGE_ALL` enchantment                |
   | Extra Damage                   | `Damage` attribute                                    |
   | Power                          | `POWER` / `ARROW_DAMAGE` enchantment                  |
   | Protection                     | `PROTECTION` / `PROTECTION_ENVIRONMENTAL` enchantment |
   | Armor, Armor Toughness, Health | the attributes of the same name                       |
   | Reach                          | `EntityInteractionRange` attribute                    |

   To change what scales, edit `ENCHANT_COLUMN` and `ATTRIBUTE_COLUMN`.

3. **The Randomizer (`randomizer/`)**
   Fills the Rarity / Class / Type dropdowns from whatever is in the YAML, picks a random matching item, scales it to the chosen level, and shows the YAML to paste into the server config plus an approximate in-game tooltip. The line under the preview lists exactly which values were scaled.

## Updating the items

1. Replace `data/GrindPool.yml` with the new file.
2. Optionally run `grindpool_audit.ipynb` to spot typos (value counts per field, plus a checklist of flagged items).
3. Open the randomizer and check the status line under the title for warnings.

## Development Notes

The page loads the YAML with `fetch`, which browsers block when opening the HTML file directly (`file://`). To test locally, serve the folder:

```bash
python3 -m http.server 8000
```

then open http://localhost:8000/randomizer/.

The frontend uses js-yaml (via CDN). The audit notebook uses pandas and PyYAML.

The `?v=4` on the script tags in `randomizer/index.html` forces browsers to fetch new copies; bump it when you change the scripts.

## Archive

`archive/` holds the old setup and earlier working files, kept for reference:

- `yaml_to_csv.py`, `new_yaml_parser.py` and their CSV outputs: the old YAML ➝ CSV ➝ web pipeline.
- `item-creator/`: the form-based item builder (still reads the old CSV format).
- `convert_yaml.py` and the `forellen*.yml` files: the one-off cleanup script and its inputs/outputs.
- Older item files (`ExampleItems.yml`, `ellenItems.yml`, `itemTemplates.yml`), notes (`ellenIdeas.txt`) and notebooks (`tester.ipynb`, `ian_progress.ipynb`).
