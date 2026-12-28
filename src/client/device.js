export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const coarse = matchMedia('(pointer: coarse)');

const { connection, deviceMemory, userAgentData } = navigator;

// Phones, slow connections and data saving load a model only when asked for, with smaller textures.
export const compact =
  coarse.matches ||
  matchMedia('(max-width: 760px)').matches ||
  userAgentData?.mobile ||
  deviceMemory < 4 ||
  connection?.saveData ||
  /2g|3g/.test(connection?.effectiveType);
