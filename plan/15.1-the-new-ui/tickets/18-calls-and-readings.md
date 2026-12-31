# 18: Calls and readings in the Explorer

**What to build:** the owner looked at an agent and at the type of a harness in the Explorer, 2026-12-31, and found the layout of their ports horrible. These objects have many calls with arguments, and long readings, which the table was not made for.

**Blocked by:** 08

- [x] The arguments of a call are beside the name of the call, each with its name above its field, and "Run" is after them
- [x] In a narrow panel and on a phone, they are below the name of the call, with the whole width
- [x] What is only read is right beside its name, and has the room of the inputs too, so that a long text is not squeezed into a narrow column
- [x] "Input" is only a heading where there is an input
- [x] A record is written with one line for each of its fields, and not as JSON. A list or text with nothing in it says "empty"
- [x] A list of up to eight lines, such as the models of a harness, is shown whole, and a longer one is cut off between two lines
- [x] A lamp looks as before, apart from its card "Connection", which is only read
