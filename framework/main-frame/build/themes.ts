/** A theme that somebody can choose: a style file with the variables that are different from those of Night, and rules for the components if they are to have another shape. See docs/design/look.md. */
export interface Theme {
  /** What it is called in code and in what the browser remembers, with small letters, digits and "-". It never changes. */
  readonly key: string;
  /** What people see. */
  readonly title: string;
  /** The path of the style file. */
  readonly file: string;
}

const theme = (key: string, title: string): Theme => ({ key, title, file: `${import.meta.dir}/../themes/${key}.css` });

/** Those of F1, which an app has when it says nothing. Everyone begins with the first. */
export const usualThemes: readonly Theme[] = [theme("night", "Night"), theme("lagoon", "Lagoon"), theme("violet", "Violet")];
