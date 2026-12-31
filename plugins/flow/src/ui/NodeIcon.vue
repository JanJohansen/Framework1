<script setup lang="ts">
/** A small picture of what a block does. An object that exists without the flow has the picture of a device. */
import { isScript, scriptName } from "../types/script-types.ts";

const { type, picture } = defineProps<{ type?: string; /** The path of another picture, such as that of another plugin. */ picture?: string }>();
const pictures: Record<string, string> = {
  "flow.toggle@1": "M8 7h8a5 5 0 0 1 0 10H8A5 5 0 0 1 8 7zM16 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4",
  "flow.set-value@1": "M4 12h9M10 8l4 4-4 4M18 6v12",
  "flow.compare@1": "M6 6l7 6-7 6M14 18h5",
  "flow.and@1": "M5 6h5a6 6 0 0 1 0 12H5zM16 12h4M2 9h3M2 15h3",
  "flow.or@1": "M4 5c6 0 10.500 2 14 7-3.500 5-8 7-14 7 3.500-4.500 3.500-9.500 0-14zM18 12h4M1.500 9h4.500M1.500 15h4.500",
  "flow.delay@1": "M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9v4l3 2M9 2h6",
  "flow.schedule@1": "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 14h2M13 14h2",
  "flow.button@2": "M5 8h14v9H5zM9 12.500h6",
  "flow.slider@1": "M3 12h8M17 12h4M14 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  "flow.graph@1": "M4 4v16h16M7 15l4-5 3 3 5-7",
  "flow.video@1": "M3 7h12v10H3zM15 11l6-3.500v9L15 13",
  "flow.log@1": "M4 5h16M4 10h11M4 15h16M4 20h8",
  "flow.send-notification@1": "M4 17h11M5.500 17V11a4 4 0 0 1 8 0v6M8 20h3M15 6h6M18.500 3.500 21 6l-2.500 2.500",
  "flow.notifications@1": "M5 17h14M7 17V11a5 5 0 0 1 10 0v6M10.500 20h3M12 4v2",
  "flow.script@1": "M8 7l-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14",
};
const device = "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4";
</script>

<template>
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="picture ?? pictures[type && isScript(type) ? scriptName : (type ?? '')] ?? device" /></svg>
</template>
