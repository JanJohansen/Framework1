// A minimal plugin server: connects, announces ten objects, answers heartbeats.
const [url, name] = [process.argv[2]!, process.argv[3]!];
const socket = new WebSocket(url);
socket.onopen = () => {
  socket.send(JSON.stringify({ hello: name }));
  for (let i = 0; i < 10; i++) socket.send(JSON.stringify({ set: `${name}/lamp-${i}`, type: ["lamp@1"], outputs: { on: { value: false } } }));
  socket.send(JSON.stringify({ ready: name }));
};
socket.onmessage = ({ data }) => {
  const message = JSON.parse(String(data));
  if (message.ping) socket.send(JSON.stringify({ pong: message.ping }));
  if (message.do === "throw") throw new Error("plugin failed");
  if (message.do === "hang") while (true) {}
};
socket.onclose = () => process.exit(0);
