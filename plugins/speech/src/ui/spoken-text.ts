/**
 * What of a text is worth hearing. Code is left out, since nobody understands it when it is read, and so are the signs that only make it look nice, and the addresses of links.
 */
export function spokenText(text: string): string {
  return text
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^[ \t]*(#{1,6}|[-*+]|\d+\.|>)[ \t]+/gm, "")
    // The line below the head of a table, and the edges of the others.
    .replace(/^[ \t]*\|?[-:| ]{3,}\|?[ \t]*$/gm, "")
    .replace(/^[ \t]*\||\|[ \t]*$/gm, "")
    .replace(/\|/g, ",")
    .replace(/[*`]+/g, "")
    .replace(/_+/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
