import re
import sys
from ruamel.yaml import YAML

def format_item_file(input_file, output_file):
    yaml = YAML()
    yaml.preserve_quotes = True
    
    # Load the YAML data
    try:
        with open(input_file, 'r', encoding='utf-8') as f:
            data = yaml.load(f)
    except FileNotFoundError:
        print(f"Error: Could not find '{input_file}'.")
        return

    # Hardcode the supertype mappings
    subtype_mapping = {
        '&9[Melee, Light]': '&9[Light]',
        '&9[Melee, Medium]': '&9[Medium]',
        '&9[Melee, Heavy]': '&9[Heavy]',
        '&9[Melee, Support]': '&9[Staff]',
        '&9[Armor, Helmet]': '&9[Helmet]',
        '&9[Armor, Chestplate]': '&9[Chestplate]',
        '&9[Armor, Leggings]': '&9[Leggings]',
        '&9[Armor, Boots]': '&9[Boots]',
        '&9[Ranged, Support]': '&9[Bow]',
        '&9[Ranged, Bow]': '&9[Bow]',
        '&9[Ranged, Crossbow]': '&9[Crossbow]',
        '&9[Offhand, Trinket]': '&9[Trinket]',
        '&9[OffHand, Trinket]': '&9[Trinket]',
        '&9[Offhand, Shield]': '&9[Shield]'
    }

    for item_name, item in data.items():
        # 1. Enchantment levels set to 1
        if 'Enchantments' in item:
            new_enchants = []
            for ench in item['Enchantments']:
                parts = ench.split(':')
                if len(parts) == 2:
                    new_enchants.append(f"{parts[0]}:1")
                else: # some enchantments don't have a value right? like aqua affinity
                    new_enchants.append(ench)
            item['Enchantments'] = new_enchants
            
        # 2. All stats except attack speed set to 1
        if 'Attributes' in item:
            for slot, stats in item['Attributes'].items():
                if stats is not None:
                    for stat_name, stat_val in stats.items():
                        if stat_name == 'AttackSpeed':
                            continue
                        
                        val_str = str(stat_val).strip()
                        # Regex! Match +/i, a number potentialy with decimals, and optionally a percent sign.
                        # Group 1: sign
                        # Group 2: number
                        # Group 3: percent
                        match = re.match(r'^([+-]?)(\d+(?:\.\d+)?)(%?)$', val_str)
                        if match:
                            sign = match.group(1)
                            percent = match.group(3)
                            if percent:
                                stats[stat_name] = f"{sign}1{percent}"
                            else: # cast to int so we don't get the string quotes
                                stats[stat_name] = int(f"{sign}1")
                        
        # 3. Remove Supertype of items
        # Strategy: basically just rebuild the lore line by line
        # Remake the type line and drop the sculk line
        # also 6. lol
        if 'Lore' in item:
            new_lore = []
            found_subtype = False
            skip_next = False
            for line in item['Lore']:
                # When we see a Socket line, we also need to skip the next line
                # so set a flag and unset it the next line.
                if 'socket' in line.lower():
                    skip_next = True
                    continue
                if skip_next:
                    skip_next = False
                    if line == '':
                        continue
                # Bonus task: drop sculk
                if '[sculk]' in line.lower():
                    continue

                # Bonus task: change all levels to be 1
                line = re.sub(r'\[Level \d+\]', '[Level 1]', line, flags=re.IGNORECASE)
                    
                # get new subtype from dictionary above
                mapped_line = subtype_mapping.get(line)
                if mapped_line:
                    new_lore.append(mapped_line)
                    found_subtype = True
                else:
                    new_lore.append(line)
            
            item['Lore'] = new_lore

            # FOR IAN: in case there's something sus
            if not found_subtype:
                print(f"Flag: Could not find a known subtype in Lore for item '{item_name}'.")

        # 4. Any player_head or trinket (gold_ingot) item needs "PreventStacking: true" under the 'Options' section.
        if 'Options' not in item:
            item['Options'] = {}
        # Ellen choice: just make them all uppercase for consistency.
        if 'Id' in item:
            item['Id'] = str(item['Id']).upper()
        orig_id = item.get('Id', '')

        if orig_id in ['GOLD_INGOT', 'GHAST_TEAR', 'PLAYER_HEAD']:
            item['Options']['PreventStacking'] = True

        # 4b. change all 'gold_ingot' to 'ghast_tear'
        if orig_id == 'GOLD_INGOT':
            item['Id'] = 'GHAST_TEAR'

        # 5. Instead of 'Trim' section being underneath 'NBT', it should be under 'Options' without NBT.
        if 'NBT' in item:
            if 'Trim' in item['NBT']:
                item['Options']['Trim'] = item['NBT']['Trim']
            del item['NBT']

        # 7. A 'hide' section should be on all items:
        item['Hide'] = [
            'HIDE_UNBREAKABLE',
            'HIDE_ARMOR_TRIM',
            'HIDE_DYE',
            'HIDE_ADDITIONAL_TOOLTIP'
        ]

    # Save the updated file!
    with open(output_file, 'w', encoding='utf-8') as f:
        yaml.dump(data, f)
        
    print(f"\nProcessing complete! Formatted file saved to '{output_file}'.")

if __name__ == '__main__':
    input_filename = 'forellen2.yml'
    output_filename = 'forellen2_updated.yml'
    
    format_item_file(input_filename, output_filename)