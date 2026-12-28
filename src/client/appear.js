// A picture that is not here yet fades in as a whole, not in strips.
for (const image of document.querySelectorAll('.slot img')) {
  if (image.complete) continue;
  image.style.opacity = 0;
  image.addEventListener(
    'load',
    async () => {
      await image.decode().catch(() => {});
      image.style.opacity = '';
      image.animate({ opacity: [0, 1] }, 250);
    },
    { once: true },
  );
}
