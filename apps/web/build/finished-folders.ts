/** Where everything that is built for daily use is kept. Git ignores it, and it can be removed at any time. */
const finished = `${import.meta.dir}/../dist`;

/** They are apart, because Vite empties the folder of the page each time it builds it. */
export const usualPageFolder = `${finished}/page`;
/** With a folder for each plugin. */
export const usualUiFolder = `${finished}/plugins`;
