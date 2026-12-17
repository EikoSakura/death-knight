# Death Knight

The Death Knight class for **Pathfinder Second Edition** on Foundry VTT — an undead runic warrior who spends Runes to empower strikes and unleash deadly magic.

This is an unofficial Foundry implementation of the homebrew class published at <https://scribe.pf2.tools/v/TWzhRyPv-death-knight>. All class design credit belongs to its original author.

## Contents

- **Death Knight class** — 10 HP, Strength or Dexterity key attribute, full 1st–20th level advancement, and the Death Knight class trait registered with the PF2e system.
- **Three sects** — Blood, Frost, and Unholy, each with its Runic Strike specialization, Runic Power action, and 9th-level mastery.
- **55 class feats** from 1st to 20th level, plus the **Death Knight multiclass archetype** (5 feats).
- **Effects** for the class's abilities, including Virulent Plague with a stage counter.
- **Rune automation** — Runes appear as a resource on the character sheet, are regained each turn, are spent when a Runic action is used (which also applies that action's effect, such as Runic Strike's extra damage), and build into Runic Power. A world setting turns the automation off.

Legacy rules terms in the source document are converted to their Remaster equivalents (for example, Attack of Opportunity → Reactive Strike and Power Attack → Vicious Swing).

## Installation

In Foundry's **Install Module** dialog (or The Forge's custom manifest install), paste this manifest URL:

```
https://raw.githubusercontent.com/EikoSakura/death-knight/main/module.json
```

Requires the **Pathfinder Second Edition (PF2e)** system.

## Usage

Enable the module in your world, then open the **Death Knight** compendium folder. Drag the class onto a character and choose a runic tradition and a sect; class feats appear in the standard PF2e feat browser under the Death Knight trait.

## Development

Pack sources live as editable JSON in `packs-source/` and compile to the LevelDB packs with:

```
npm install
npm run build
```

Foundry must be closed while building (the databases are locked while a world is open).

## Legal

This module is not published, endorsed, or specifically approved by Paizo. It uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy (<https://paizo.com/communityuse>). It may not be sold or used commercially. For more information about Paizo Inc. and Paizo products, visit <https://paizo.com>.

Game mechanics are Open Game Content under the Open Game License v1.0a; see [OGL.txt](OGL.txt).
