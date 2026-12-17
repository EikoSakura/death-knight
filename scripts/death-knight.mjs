/**
 * Death Knight — rune automation for the PF2e system.
 *
 * The class itself (proficiencies, features, feats, traits) is pure data in the compendium packs and works without
 * this script. This script only automates the Rune economy:
 *   - regain Runes at the start of each of your turns (and refill them when an encounter ends)
 *   - spend Runes when an action or feat with a "Runic N" trait is used (posted to chat)
 *   - apply the self-applied effect of a used action or feat (such as Runic Strike), without the "Apply Effect" click
 *   - grant Runic Power after 3+ Runes are spent within 1 minute, and spend it on "Runic Power" actions
 *   - apply "when you spend a Rune" effects (Boneward, Icebound Fortitude)
 *   - remove the Runic Strike effect once the empowered Strike has been resolved
 */

const MODULE_ID = "death-knight";
const RESOURCE = "runes";
const EFFECT_PACK = `Compendium.${MODULE_ID}.dk-effects.Item`;
const RUNIC_POWER_UUID = `${EFFECT_PACK}.1tBtWlkRhE8Yh3Kv`;
const SLUGS = {
  runicPower: "effect-runic-power",
  runicFlashback: "effect-runic-flashback",
  runicStrike: "effect-runic-strike",
};
/** Runes must be spent within this many seconds of each other to build Runic Power */
const RUNIC_POWER_WINDOW = 60;

const enabled = () => game.system.id === "pf2e" && game.settings.get(MODULE_ID, "automateRunes");
const systemFlags = (doc) => doc?.flags?.[game.system.id] ?? {};

/** Only one client should react to world events: the active GM if there is one, otherwise an owner */
function isResponsible(actor) {
  const gm = game.users.activeGM;
  return gm ? gm.id === game.user.id : actor.isOwner;
}

function getRunes(actor) {
  return actor?.getResource?.(RESOURCE) ?? null;
}

async function setRunes(actor, value) {
  const runes = getRunes(actor);
  if (!runes) return;
  const clamped = Math.clamp(value, 0, runes.max);
  if (clamped !== runes.value) await actor.updateResource(RESOURCE, clamped);
}

function findEffect(actor, slug) {
  return actor.itemTypes.effect.find((e) => e.slug === slug) ?? null;
}

async function applyEffect(actor, uuid, { refresh = false, origin = null } = {}) {
  const existing = actor.itemTypes.effect.filter((e) => e.sourceId === uuid);
  if (existing.length && !refresh) return existing[0];
  const source = (await fromUuid(uuid))?.toObject();
  if (source?.type !== "effect") return null;
  if (existing.length) await actor.deleteEmbeddedDocuments("Item", existing.map((e) => e.id));
  delete source._id;
  source._stats ??= {};
  source._stats.compendiumSource = uuid;
  // The same origin data the system records when its "Apply Effect" button is clicked
  if (origin?.item) {
    const validTraits = CONFIG.PF2E?.effectTraits ?? {};
    source.system.traits ??= {};
    source.system.traits.value = (origin.item.system.traits?.value ?? []).filter((t) => t in validTraits);
    source.system.context = {
      origin: {
        actor: actor.uuid,
        token: origin.message?.token?.uuid ?? null,
        item: origin.item.uuid,
        spellcasting: null,
        rollOptions: origin.item.getOriginData?.().rollOptions ?? [],
      },
      target: { actor: actor.uuid, token: actor.getActiveTokens(true, true).at(0)?.uuid ?? null },
      roll: null,
    };
  }
  const [created] = await actor.createEmbeddedDocuments("Item", [source]);
  return created ?? null;
}

/**
 * Apply the self-applied effect of a used action or feat, so the player doesn't have to click "Apply Effect" on its
 * card. If the card has that button, it is replaced with the system's "applied" text so the effect isn't added twice.
 */
async function applySelfEffect(actor, item, message) {
  const uuid = item.system.selfEffect?.uuid;
  if (!uuid) return;
  const effect = await applyEffect(actor, uuid, { refresh: true, origin: { item, message } });
  if (!effect || !message?.content) return;
  const card = document.createElement("div");
  card.innerHTML = message.content;
  const button = card.querySelector("button[data-action=applyEffect]");
  if (!button) return;
  const applied = document.createElement("span");
  applied.classList.add("effect-applied");
  const anchor = (await fromUuid(uuid))?.toAnchor({ attrs: { draggable: "true" } });
  applied.innerHTML = game.i18n.format("PF2E.Item.Ability.SelfAppliedEffect.Applied", { effect: anchor?.outerHTML ?? effect.name });
  button.replaceWith(applied);
  await message.update({ content: card.innerHTML });
}

const hasRunicPower = (actor) => !!(findEffect(actor, SLUGS.runicPower) || findEffect(actor, SLUGS.runicFlashback));

/** Spend Runes, build toward Runic Power and trigger any "when you spend a Rune" feats. */
async function spendRunes(actor, amount) {
  const runes = getRunes(actor);
  if (!runes || amount <= 0) return;
  await setRunes(actor, runes.value - amount);

  // Feats that react to spending a Rune carry the effect to apply in their flags
  for (const feat of actor.itemTypes.feat) {
    const uuid = feat.flags?.[MODULE_ID]?.onRuneSpend;
    if (typeof uuid === "string") await applyEffect(actor, uuid, { refresh: true });
  }

  // Runic Power: 3 or more Runes spent within 1 minute while you don't have runic power
  if (hasRunicPower(actor)) return;
  const now = game.time.worldTime;
  const log = (actor.getFlag(MODULE_ID, "runeLog") ?? []).filter((e) => now - e.t < RUNIC_POWER_WINDOW);
  log.push({ t: now, n: amount });
  if (log.reduce((sum, e) => sum + e.n, 0) >= 3) {
    await actor.setFlag(MODULE_ID, "runeLog", []);
    await applyEffect(actor, RUNIC_POWER_UUID);
    ui.notifications.info(game.i18n.format("DEATHKNIGHT.Notify.RunicPowerGained", { actor: actor.name }));
  } else {
    await actor.setFlag(MODULE_ID, "runeLog", log);
  }
}

/** Spend runic power on a Runic Power action. Returns false if the actor had none to spend. */
async function spendRunicPower(actor, item) {
  // Runic Flashback holds runic power until the end of the next turn
  if (findEffect(actor, SLUGS.runicFlashback)) return true;
  const power = findEffect(actor, SLUGS.runicPower);
  if (!power) {
    ui.notifications.warn(game.i18n.format("DEATHKNIGHT.Notify.NoRunicPower", { actor: actor.name, item: item.name }));
    return false;
  }
  await power.delete();
  return true;
}

function runeCost(item) {
  for (const trait of item.system.traits?.value ?? []) {
    const match = /^runic-(\d+)$/.exec(trait);
    if (match) return Number(match[1]);
  }
  return 0;
}

/** An action or feat was used (its card was posted to chat). */
async function onItemUsed(actor, item, message) {
  const runes = getRunes(actor);
  if (!runes) return;
  const traits = item.system.traits?.value ?? [];
  const cost = runeCost(item);
  // Without the Runes to pay for it, nothing is spent or applied (the card's own button still works as an override)
  if (runes.value < cost) {
    ui.notifications.warn(
      game.i18n.format("DEATHKNIGHT.Notify.NotEnoughRunes", { actor: actor.name, item: item.name, cost, value: runes.value }),
    );
    return;
  }
  if (cost > 0) await spendRunes(actor, cost);
  if (traits.includes("runic-power") && !(await spendRunicPower(actor, item))) return;
  await applySelfEffect(actor, item, message);
}

/** A Strike empowered by Runic Strike was resolved: the effect only lasts for that one Strike. */
async function onRoll(actor, context) {
  const effect = findEffect(actor, SLUGS.runicStrike);
  if (!effect) return;
  const options = context.options ?? [];
  if (!options.includes("self:effect:runic-strike")) return;
  if (!(options.includes("item:melee") || options.includes("item:thrown"))) return;
  // Double Slice applies the damage to both Strikes: leave the effect for the player to remove
  if (options.includes("dual-runic-strike")) return;
  const missed = context.type === "attack-roll" && ["failure", "criticalFailure"].includes(context.outcome);
  if (context.type === "damage-roll" || missed) await effect.delete();
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "automateRunes", {
    name: "DEATHKNIGHT.Settings.AutomateRunes.Name",
    hint: "DEATHKNIGHT.Settings.AutomateRunes.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
  });
});

Hooks.on("createChatMessage", async (message, _options, userId) => {
  if (userId !== game.user.id || !enabled()) return;
  const actor = message.actor;
  if (!actor || !getRunes(actor)) return;
  // Rolls carry their roll options; item cards (including "use action" cards with a self-effect) don't
  const context = systemFlags(message).context;
  if (Array.isArray(context?.options)) return onRoll(actor, context);
  if (message.isRoll) return;
  const item = message.item;
  if (item?.isOfType?.("action", "feat")) await onItemUsed(actor, item, message);
});

Hooks.on("pf2e.startTurn", async (combatant) => {
  if (!enabled()) return;
  const actor = combatant.actor;
  const runes = getRunes(actor);
  if (!runes || !isResponsible(actor)) return;
  const regen = Number(systemFlags(actor).deathKnight?.runeRegen) || 2;
  await setRunes(actor, runes.value + regen);
});

Hooks.on("deleteCombat", async (combat) => {
  if (!enabled()) return;
  for (const combatant of combat.combatants) {
    const actor = combatant.actor;
    const runes = getRunes(actor);
    if (runes && isResponsible(actor)) await setRunes(actor, runes.max);
  }
});
