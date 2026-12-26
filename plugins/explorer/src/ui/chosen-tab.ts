import { ref } from "vue";
import { firstTab } from "./location.ts";

/** The tab of the selected object that the user has chosen. It stays the same when another object is selected, and is in the web address. */
export const chosenTab = ref(firstTab);
