import { connect } from "@f1/sdk";
import { provideF1 } from "@f1/sdk/vue";
import { createApp } from "vue";
import LampList from "./LampList.vue";
import "./style.css";

const place = document.querySelector("#app")!;

try {
  const f1 = await connect();
  const app = createApp(LampList);
  provideF1(app, f1);
  app.mount(place);
} catch (error) {
  place.textContent = `Framework1 cannot be reached. ${error instanceof Error ? error.message : error}`;
}
