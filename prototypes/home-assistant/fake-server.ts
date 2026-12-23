// Follows the message format in docs/research/home-assistant.md, with made-up entities.
const now = () => Date.now() / 1000;
const states: Record<string, any> = {
  "light.reading_lamp": { s: "on", a: { friendly_name: "Reading lamp", supported_color_modes: ["color_temp"], color_mode: "color_temp", brightness: 128, color_temp_kelvin: 2700 }, c: "1", lc: now() },
  "light.porch": { s: "unavailable", a: { friendly_name: "Porch", supported_color_modes: ["onoff"] }, c: "2", lc: now() },
  "sensor.outside": { s: "21.5", a: { unit_of_measurement: "°C", device_class: "temperature", state_class: "measurement" }, c: "3", lc: now() },
  "sun.sun": { s: "above_horizon", a: { elevation: 12 }, c: "4", lc: now() },
};
const registry = [
  { entity_id: "light.reading_lamp", area_id: null, device_id: "d1", platform: "hue", disabled_by: null, hidden_by: null, entity_category: null },
  { entity_id: "light.porch", area_id: "garden", device_id: null, platform: "hue", disabled_by: null, hidden_by: null, entity_category: null },
  { entity_id: "sensor.outside", area_id: null, device_id: null, platform: "mqtt", disabled_by: null, hidden_by: null, entity_category: "diagnostic" },
  { entity_id: "sensor.unused", area_id: null, device_id: "d1", platform: "hue", disabled_by: "integration", hidden_by: null, entity_category: null },
];
const results: Record<string, any> = {
  supported_features: null,
  get_config: { state: "RUNNING" },
  "config/entity_registry/list": registry,
  "config/device_registry/list": [{ id: "d1", name: "Lamp", area_id: "living_room", parent_device_id: null }],
  "config/area_registry/list": [{ area_id: "living_room", name: "Living room" }, { area_id: "garden", name: "Garden" }],
  subscribe_entities: null,
};

export function startFakeServer(port: number) {
  return Bun.serve<{ timer?: Timer }>({
    port,
    fetch: (request, server) => (server.upgrade(request, { data: {} }) ? undefined : new Response("Only WebSocket", { status: 400 })),
    websocket: {
      open: (socket) => void socket.send(JSON.stringify({ type: "auth_required", ha_version: "fake" })),
      close: (socket) => clearInterval(socket.data.timer),
      message(socket, data) {
        const message = JSON.parse(String(data));
        if (message.type === "auth") return void socket.send(JSON.stringify({ type: "auth_ok", ha_version: "fake" }));
        if (!(message.type in results)) return void socket.send(JSON.stringify({ id: message.id, type: "result", success: false, error: { code: "unknown_command", message: message.type } }));
        socket.send(JSON.stringify({ id: message.id, type: "result", success: true, result: results[message.type] }));
        if (message.type !== "subscribe_entities") return;
        const sendEvent = (event: object) => socket.send(JSON.stringify([{ id: message.id, type: "event", event }]));
        sendEvent({ a: states });
        let count = 0;
        socket.data.timer = setInterval(() => {
          count++;
          if (count % 2) sendEvent({ c: { "sensor.outside": { "+": { s: String(20 + count / 10), lc: now(), c: `${count}` } } } });
          else sendEvent({ c: { "sun.sun": { "+": { a: { elevation: count }, lu: now(), c: `${count}` } } } });
        }, 200);
      },
    },
  });
}

if (import.meta.main) console.log(`Fake Home Assistant on port ${startFakeServer(8199).port}`);
