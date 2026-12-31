# 01: Streams through the hub

**What to build:** a program receives a stream from an object of another program, and sends one to it.

**Blocked by:** None

- [x] An object can have stream inputs as well as stream outputs
- [x] The receiver gets the first of its formats that the source offers, and otherwise the error `no-format` with what is offered
- [x] The source starts with the first receiver and stops when the last has left
- [x] Several receivers of the same format share one stream from the source
- [x] An input has one sender at a time, and another gets `busy`
- [x] A new receiver begins at a piece where it can start, after the start data
- [x] A slow receiver loses pieces, or is disconnected when the stream must be complete, and delays nobody
- [x] An address works once and expires, and leads nowhere without having been given out
- [x] A stream ends when either end is gone
