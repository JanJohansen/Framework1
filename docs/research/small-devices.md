# Small devices

Research, 2026-12-23, for [investigation 7](../investigations.md): can an ESP32 use the protocol as planned, with JSON over WebSocket?

**Yes, according to the documentation**, if a device never has to receive large messages. Nothing has been tried on a real device yet.

## What the device has

| | | Source |
| --- | --- | --- |
| Memory for data | 320 KB in total. At most 160 KB can be reserved when compiling, and the rest is available while running. Bluetooth takes 64 KB | [ESP-IDF, heap memory](https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/system/mem_alloc.html) |
| WebSocket | A ready-made client from Espressif that supports text and binary messages, and reconnects by itself, after 10 seconds unless set otherwise | [ESP WebSocket Client](https://docs.espressif.com/projects/esp-protocols/esp_websocket_client/docs/latest/index.html) |
| Memory for WebSocket | 1 KB for receiving, 1 KB for sending, and 4 KB for its task, as defaults | [Source code](https://github.com/espressif/esp-protocols/blob/master/components/esp_websocket_client/esp_websocket_client.c) |
| Encryption | 42 KB in the default setup, down to 22 KB with other settings, in Espressif's HTTPS example | [ESP-IDF, Mbed TLS](https://docs.espressif.com/projects/esp-idf/en/v5.5/esp32/api-reference/protocols/mbedtls.html#reducing-heap-usage) |
| JSON | ArduinoJson can keep only chosen fields of a message while reading it | [deserializeJson](https://arduinojson.org/v7/api/json/deserializejson/) |

## What this means for the protocol

- **Small messages.** A message larger than the receive buffer arrives in parts, which the program must put together. A device should receive only what it asks for, and combined messages must have a limit that the client can choose.
- **Not too deep.** ArduinoJson accepts [10 levels](https://arduinojson.org/v7/config/default_nesting_limit/) unless told otherwise. A patch of a value uses about five.
- **No compression required.** The documentation of the client does not mention support for compressed messages.
- **Encryption must be optional.** It is possible, but takes a large part of the memory.
- **The device answers questions about whether it is there by itself.** It also asks the server every 10 seconds, and gives up after 120 seconds without an answer, as defaults.

## Time and sleep

- The device gets the real time [from a time server](https://docs.espressif.com/projects/esp-idf/en/v5.5/esp32/api-reference/system/system_time.html) on the network. Its internal timer continues through a restart, but not after a power loss, and it can drift during sleep. The [`age` of a value](../core-db.md#time-of-a-value) is therefore useful.
- **In deep sleep, the Wi-Fi connection [is lost](https://docs.espressif.com/projects/esp-idf/en/v5.5/esp32/api-guides/low-power-mode/low-power-mode-wifi.html).** In light sleep it is kept. A sensor on a battery that wakes up every ten minutes is therefore disconnected nearly all the time, although nothing is wrong. With the current rule, its objects would be removed after five minutes unless they are persistent.

## What was not found

- How much memory is left for a real program with Wi-Fi, WebSocket and JSON running. This needs a trial on a device.
