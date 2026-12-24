import { Card, HistoryGraph, ObjectPort, ObjectTemplate, Row } from "@f1/explorer-sdk";
import { provideTemplateInside } from "@f1/sdk/vue";
import ObjectLayout from "../ObjectLayout.vue";
import CardView from "./Card.vue";
import HistoryGraphView from "./HistoryGraph.vue";
import ObjectPortView from "./ObjectPort.vue";
import RowView from "./Row.vue";

/** Provides everything in the Explorer SDK to the plugins that decide how their objects look. Call it in `setup` of the page of an object. */
export function provideBuildingBlocks(): void {
  provideTemplateInside(ObjectTemplate, ObjectLayout);
  provideTemplateInside(ObjectPort, ObjectPortView);
  provideTemplateInside(Card, CardView);
  provideTemplateInside(Row, RowView);
  provideTemplateInside(HistoryGraph, HistoryGraphView);
}
