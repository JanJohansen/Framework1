# Framework1

A plugin-based framework in which everything that runs is represented by live, typed objects that find each other through a central registry.

## Objects

**Live object**:
Anything in the system that others can find and connect to, such as a lamp or a script. Shortened to "object" when it cannot be confused with a TypeScript object.
_Avoid_: Entity, thing, item

**Type**:
A named description of what a live object is, such as `device` or `lamp`. An object can have several types at once.
_Avoid_: Class, category, kind

**Node**:
The appearance of a live object in a flow. One object can be a node in several flows, or in none.
_Avoid_: Using "node" for the object itself

## Ports

**Port**:
An input or an output of a live object.
_Avoid_: Property, pin, endpoint

**Kind**:
What sort of port it is: state, event, call or stream.
_Avoid_: Type

**Value type**:
The form of the data a port carries, such as number, boolean or string.
_Avoid_: Using "type" alone

**State**:
A kind of port that always has a current value.
_Avoid_: Variable, attribute

**Event**:
A kind of port for something that happens at a moment. It has no current value.
_Avoid_: Message, signal, trigger

**Call**:
A request from one live object to another that returns a result. As a port, a call is the input side: what others can ask the object to do.
_Avoid_: Callee, method, command, action

**Caller**:
The output side of a call: a port through which an object makes calls to another object.
_Avoid_: Using "caller" for the object that makes the call

**Stream**:
A kind of port for continuous data, such as audio, video or telemetry.
_Avoid_: Feed, channel
