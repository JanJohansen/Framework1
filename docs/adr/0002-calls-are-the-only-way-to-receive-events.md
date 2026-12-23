# Events and calls are different outputs, but only calls are inputs

An event output and a call-out differ in who chooses the receiver: anyone can listen to an event, and it is fine if nobody does, while a call-out has exactly one receiver, and it is an error if that receiver is missing. For the object that receives, there is no such difference. We therefore keep both as outputs but have no event input: an event is linked to a call, or to a state input that it sets once.

## Considered Options

- **Only calls, with events as calls that return nothing.** Fewer concepts, but it hides the difference between "nobody is listening", which is normal, and "the receiver is missing", which is an error.
- **Event inputs as well.** Symmetrical, but there would be two ways to react to an event.
