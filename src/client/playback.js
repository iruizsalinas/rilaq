// How fast the site plays the clips. They have real lengths, and most of them play as they are.

// These are too quick to follow. The first match counts.
const PACES = [
  // The rounds of a magazine, one after the other.
  [/^ammo_count/, 1 / 6],
  [/^trigger/, 1 / 4],
  // Small levers and buttons.
  [/^(aperture|burst|center|cover|cutoff|grip_safety|quick_safety|safety|select|sight)/, 1 / 2],
];

export function paceOf(name) {
  return PACES.find(([names]) => names.test(name))?.[1] ?? 1;
}
