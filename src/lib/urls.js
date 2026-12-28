// The catalogue has two addresses, / and /models.
export const isCatalogue = pathname => /^\/(models\/?)?$/.test(pathname);

// The addresses of a gun, for the build and the browser.
export const gunPage = name => `/models/${name}`;
export const modelFile = (name, type) => `/models/${name}/v1.${type}`;
export const previewFile = (name, type) => `/previews/${name}/v1.${type}`;
