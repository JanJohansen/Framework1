import { Card, HistoryGraph, ObjectTemplate, PortTable, Row } from "@f1/explorer-sdk";
import { provideTemplateInside } from "@f1/sdk/vue";
import ObjectLayout from "../ObjectLayout.vue";
import PortTableView from "../PortTable.vue";
import CardView from "./Card.vue";
import HistoryGraphView from "./HistoryGraph.vue";
import RowView from "./Row.vue";

/** Provides everything in the Explorer SDK to the plugins that decide how their objects look. Call it in `setup` of the page of an object. */
export function provideBuildingBlocks(): void {
  provideTemplateInside(ObjectTemplate, ObjectLayout);
  provideTemplateInside(PortTable, PortTableView);
  provideTemplateInside(Card, CardView);
  provideTemplateInside(Row, RowView);
  provideTemplateInside(HistoryGraph, HistoryGraphView);
}
