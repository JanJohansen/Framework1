import { ref } from "vue";

/** The tab of the selected object that the user has chosen. It stays the same when another object is selected, until the page is loaded again. */
export const chosenTab = ref("control");
