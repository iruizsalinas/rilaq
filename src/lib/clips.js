// The keys that play the clips of a gun: which ones, in what order, and their names.

// The rounds in a magazine show only if it is clear.
const CLEAR_MAGAZINE = ['aug-a3', 'g36c', 'p90'];
// Nothing can be seen in these.
const UNSEEN = ['reload_start', 'reload_end', 'tubes_empty'];

// These move only parts on the far side, so the gun turns to show them.
const FAR_SIDE = {
  'ak-12': /^(charge|fire_auto|inspect)/,
  'ak-47': /^(charge|cover|fire_auto|inspect|safety|select)/,
  'ak-74': /^(charge|fire_auto|inspect|safety|select)/,
  'aug-a3': /^fire_auto/,
  ksg: /^(center|select)/,
  m1014: /^(bolt|cartridge|charge|inspect)/,
  'm3-super-90': /^(bolt|cartridge|charge|inspect)/,
  m4a1: /^(cover|fire_auto|forward)/,
  m7: /^(cover|fire_auto|forward)/,
  mp5: /^fire_auto/,
  mp7: /^fire_auto/,
  'ppsh-41': /^(charge|fire_auto|inspect|safety)/,
  'r4-c': /^(cover|fire_auto|forward)/,
  'spas-12': /^(bolt|charge|cutoff|inspect)/,
  'sturmgewehr-44': /^cover/,
  ump45: /^fire_auto/,
  vector: /^fire_auto/,
};

// These swing a part far above the gun, so it moves down and back to make room.
const TALL = { 'spas-12': /^stock/ };

// The order follows the use of a gun. Names on the same place go by the alphabet.
const ORDER = [
  /^idle/,
  /^fire(?!.*last)/,
  /^fire/,
  /^dry_fire/,
  /^trigger/,
  /^reload(_empty)?$/,
  /^reload_start/,
  /^reload_loop/,
  /^reload/,
  /^unload/,
  /^cartridge/,
  /^magazine_out/,
  /^magazine/,
  /^cylinder_open/,
  /^eject/,
  /^cylinder/,
  /^charge/,
  /^pump/,
  /^action_open/,
  /^action/,
  /^open/,
  /^slide/,
  /^bolt/,
  /^handle/,
  /^forward_assist/,
  /^inspect/,
  /^chamber_check/,
  /^takedown/,
  /^hammer_cock/,
  /^decock/,
  /^safety_on/,
  /^safety_off/,
  /^safety_forward_on/,
  /^safety/,
  /^quick_safety_on/,
  /^quick_safety/,
  /^grip_safety_out/,
  /^grip_safety/,
  /^select/,
  /^center/,
  /^burst/,
  /^sight_raise/,
  /^sight/,
  /^(front|rear)_/,
  /^aperture/,
  /^stock_(un)?fold/,
  /^stock/,
  /^comb_raise/,
  /^comb/,
  /^grip/,
  /^bipod/,
  /^cover_(open|unlock)/,
  /^cover/,
  /^gas_tube_unlock/,
  /^gas_tube/,
  /^sling_swing/,
  /./,
];

const LABELS = {
  fire_auto_first: 'Fire, first auto shot',
  fire_double_action: 'Fire, double action',
  fire_single_action: 'Fire, single action',
  fire_pump: 'Fire and pump',
  fire_pump_last: 'Fire and pump, last',
  front_fold: 'Front sight fold',
  front_raise: 'Front sight raise',
  rear_fold: 'Rear sight fold',
  rear_raise: 'Rear sight raise',
};

const place = clip => ORDER.findIndex(name => name.test(clip));

export function keysOf({ name, clips }) {
  const isSeen = clip => (clip === 'ammo_count' ? CLEAR_MAGAZINE.includes(name) : !UNSEEN.includes(clip));
  return clips
    .filter(isSeen)
    .sort((a, b) => place(a) - place(b))
    .map(clip => ({
      clip,
      label: labelOf(clip),
      far: FAR_SIDE[name]?.test(clip),
      tall: TALL[name]?.test(clip),
    }));
}

// reload_empty becomes "Reload, empty".
function labelOf(clip) {
  if (LABELS[clip]) return LABELS[clip];
  const text = clip.replace(/(?<!^select.*)_(empty|auto|burst|last)$/, ', $1').replaceAll('_', ' ');
  return text[0].toUpperCase() + text.slice(1);
}
