import * as vue from "vue";
import MeterNode from "./MeterNode.vue";
export const builtWith = typeof __BUILT_WITH__ === "undefined" ? "development" : __BUILT_WITH__;
export const vueCopy = vue.h;
export { MeterNode };
declare const __BUILT_WITH__: string;
