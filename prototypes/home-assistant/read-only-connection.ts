// The only place that sends anything to Home Assistant. A token gives all the rights of its user,
// so reading only is guaranteed here and not by Home Assistant.
const readCommands = new Set([
  "supported_features",
  "get_config",
  "config/entity_registry/list",
  "config/device_registry/list",
  "config/area_registry/list",
  "subscribe_entities",
]);

type Message = { id?: number; type: string; success?: boolean; result?: any; event?: any; error?: { code: string; message: string }; ha_version?: string };

export class ReadOnlyConnection {
  version = "";
  bytesReceived = 0;
  #nextId = 1;
  #waiting = new Map<number, { resolve: (result: any) => void; reject: (error: Error) => void }>();
  #listeners = new Map<number, (event: any) => void>();

  private constructor(private socket: WebSocket) {}

  static open(address: string, token: string): Promise<ReadOnlyConnection> {
    const url = `${address.replace(/^http/, "ws").replace(/\/+$/, "")}/api/websocket`;
    const socket = new WebSocket(url);
    const connection = new ReadOnlyConnection(socket);
    return new Promise((resolve, reject) => {
      socket.onerror = () => reject(new Error("No answer from the address in HOME_ASSISTANT_ADDRESS"));
      socket.onclose = () => {
        const error = new Error("The connection was closed");
        reject(error);
        for (const { reject: rejectCommand } of connection.#waiting.values()) rejectCommand(error);
      };
      socket.onmessage = ({ data }) => {
        const text = String(data);
        connection.bytesReceived += text.length;
        const parsed = JSON.parse(text) as Message | Message[];
        for (const message of Array.isArray(parsed) ? parsed : [parsed]) {
          if (message.type === "auth_required") socket.send(JSON.stringify({ type: "auth", access_token: token }));
          else if (message.type === "auth_invalid") reject(new Error("Home Assistant refused the token"));
          else if (message.type === "auth_ok") {
            connection.version = message.ha_version ?? "";
            resolve(connection);
          } else connection.#receive(message);
        }
      };
    });
  }

  command(type: string, fields: object = {}, onEvent?: (event: any) => void): Promise<any> {
    if (!readCommands.has(type)) throw new Error(`${type} is not a read command`);
    const id = this.#nextId++;
    if (onEvent) this.#listeners.set(id, onEvent);
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, type, ...fields }));
    });
  }

  close() {
    this.socket.onclose = null;
    this.socket.close();
  }

  #receive(message: Message) {
    if (message.type === "event") return this.#listeners.get(message.id!)?.(message.event);
    const waiting = this.#waiting.get(message.id!);
    this.#waiting.delete(message.id!);
    if (message.success) waiting?.resolve(message.result);
    else waiting?.reject(new Error(`${message.error?.code}: ${message.error?.message}`));
  }
}
