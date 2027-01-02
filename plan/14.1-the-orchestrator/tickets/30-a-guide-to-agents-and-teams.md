# 30: A guide to agents and teams

**What to build:** user documentation for Agents 1, which takes the owner through setting up a team and working with it. The owner asked for it, 2027-01-01, as the walk through all of it.

**Blocked by:** None

- [x] The guide says how a model, a project, agent definitions, a team definition and a team are set up, in the order in which they are needed
- [x] It takes the reader through a user request, from writing it to approving the result
- [x] It says what the tools of agents do, and how permission modes, allowed commands and questions work
- [x] It covers what waits to be tried: editing a team in the graph, the limit of agents, and the command for each new folder
- [x] Each step has been carried out in Agents 1 as it is written
- [x] The readers guide in `README.md` leads to it
- [x] The owner has followed it with a real model, 2027-01-02

## Built

Built 2027-01-01, as [`docs/agents-guide.md`](../../../docs/agents-guide.md). The steps were carried out on the page of Agents 1 in an instance of its own, with empty data and a made-up model. A real model was not used, since none was loaded, and Unsloth loads one only for a request with the key, which is in the data of the owner.

- The button Restart of an agent was called "Start again", and the hint under Configuration now says where in Admin the address of the models is.
