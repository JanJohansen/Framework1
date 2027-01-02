# Agents and teams in Agents 1

How you set up a team of AI agents and work with it. The example is a small command line program that is made from an empty folder. Follow the steps in order the first time. What each part is and why is in the [design](design/orchestrator.md), and the terms are in the [glossary](../GLOSSARY.md#agents).

## What you set up

| You need | It is | You make it |
| --- | --- | --- |
| **Model provider** | A program or a service that runs language models, such as Unsloth or LM Studio on your computer | Once |
| **Project** | A folder with a Git repo, which a team works on | For each piece of software |
| **Agent definition** | The role, instructions, models and permission mode of an agent | Once. Three are made for you |
| **Team definition** | The graph: which agents there are, who gives work to whom, and the columns of the board | Once. Two are made for you |
| **Team** | An instance of a team definition that works on one project, with agents such as Developer 1 | For each project |

You then send the team **user requests**. The project manager refines each into **tasks**, the developers and the tester work on them, and you approve the result.

Administrators and developers control agents, and see what they do. Guests have neither, but can use a dashboard that is linked to an agent.

## 1. Start the app and the model

1. Run `bun run agents` in the repo, and open `http://localhost:4300`. The first browser becomes an administrator.
2. Load a model that can use tools in Unsloth or LM Studio. `unsloth/Qwen4-35B-A3B-GGUF` in the size `UD-IQ4_XS` is the one that has been tried the most. It fits on a graphics card with 24 GB.
3. Check that the tools that Unsloth has itself are turned off. They run commands outside the control of F1.
4. Open **Agents**, **Configuration**. Under **Model providers**, Unsloth is there from the start with its usual address. Select it, or click **New model provider** for another program:
   - **Address** is that of the program, and ends with `/v1`. That of Unsloth is `http://127.0.0.1:8888/v1`.
   - **Key** is an API key. Unsloth needs one to load another model than the one that is loaded. Leave it empty when you load the model yourself.
   - **Use without being chosen** lets agents that have chosen no model use it. Leave it off for a service in the cloud.

   The models are listed when the address and the key work. With several model providers, the arrow changes the order in which they are tried.

A **harness** is the program that runs an agent. The simple harness is part of F1. **Pi** is another, which you install yourself. Both use the same model providers.

## 2. Create a project

1. Open **Agents**, and then **Configuration** at the top. Click **New project**.
2. Enter a folder that does not exist yet, such as `C:\Projects\word-counter`, and click **Create project**. F1 creates the folder with an empty Git repo. The folder around it, here `C:\Projects`, must exist, and must not be inside another Git repo.
3. Under **Commands that agents run without asking**, write `bun test`. Click **Save**.

**For software that you already have,** use a clone of its own, and not the folder that you work in. When files in the folder are not in Git, F1 lists them and asks before it adds them. Look for passwords in that list.

**Each task has a folder of its own,** a Git worktree beside the project, such as `word-counter-tasks\task-1` with the branch `agents/task-1`. Agents therefore never change the folder of the project. Nothing is pushed to GitHub.

## 3. Create a team

1. Open **Teams**, and click **New team**.
2. The first time, click **Create the default definitions**. You get three agent definitions, and two team definitions:
   - **Team for software**: a project manager, two developers and a tester
   - **Single developer**: one developer, whose request becomes a single task
3. Choose the project and **Team for software**, enter a name, and click **Create team**.

The team opens with its **board**. **Graph** shows the same team as a graph.

## 4. Send a user request

Write what you want at the top of the board, and click **Send request**. For the example:

> Make a command line program in TypeScript for Bun. `bun src/main.ts notes.txt` prints how many words the file has. Add notes.txt as an example, a package.json, and tests that run with `bun test`.

A good request says what the result must do and how it is tested. It does not need to say how the code is written.

| Column | What happens there |
| --- | --- |
| **Pending** | Tasks whose description is not complete. Only tasks that you add yourself without the tick "The description is complete" begin here, and **Mark as ready** moves them on |
| **Ready** | The task waits for a free developer |
| **In development** | A developer works on it |
| **Testing** | The tester checks it, and sends it back when something is wrong |
| **For approval** | It waits for you |
| **Done** | It is merged into the main branch |

With a local model, all agents share the graphics card, so a small request takes minutes.

## 5. Answer questions

A card with **Waits for you** has a question. You also get a notification, and **Overview** lists the questions of all teams. Click the card, and the question is at the right.

For the example, a developer asks to run `bun src/main.ts notes.txt`, which is not on the list of commands:

| Answer | Result |
| --- | --- |
| **Yes** | The command runs this time |
| **Always allow this** | It runs, and is added to the commands of the project, for all agents of the team |
| **No** | It does not run. You can write what the agent is to do instead |

**Read a command before you allow it.** It can do everything that your user account can. A command on the list runs what an agent has just written, before you have seen it.

A command on the list must match exactly: `bun test` does not allow `bun test src`.

## 6. Approve the result

1. Click the card in **For approval**.
2. Read **Comments**, where the developer and the tester say what they did, and click **Show changes** for the diff.
3. Click one of these:
   - **Approve** merges the task into the main branch of the project, and removes the folder of the task.
   - **Send back** returns it to development. Write what must be different, and click **Send “Send back”**.

The user request is **Finished** when all its tasks are done. The program is now in the folder of the project: run `bun src/main.ts notes.txt` there.

If the main branch has been changed in the same lines meanwhile, the task goes back to a developer, who solves the conflict.

## 7. Talk to one agent

Click an agent in the graph, or open **Agents**. You see its conversation: messages, and each tool that it has used. Click a tool to see its arguments and its result.

- **Write to the agent** in the field below. It reads the message while it works.
- **Interrupt** stops what it does, and keeps the conversation. Its task then waits for you, with the button **Resume**.
- **Stop** also ends the conversation. The task goes on in a new one when you click **Resume**.
- **The settings** are behind the line with the permission mode, such as "Accept edits, 2 commands without asking". They change only this agent.

**Stop all** on a team stops all its agents until you click **Resume**. **Overview** has a button that stops all teams.

An agent can also work without a team: click **New agent** under **Agents**, and choose a definition and a folder. Without a folder, it gets an empty one of its own. It works directly in that folder, without a worktree and without approval.

**Debugger** shows what all agents have done on a time line, also each request to the model with its instructions and tokens. Use it to find out why an agent did something.

## 8. Change the team

1. Open **Configuration**, and click **Team for software** under **Team definitions**.
2. Click **Developer 1** in the graph, and then **Copy**. Developer 3 has the same lines and the same column. Ctrl+C and Ctrl+V do the same.
3. Click **Save**.
4. Open the team. It says "Its definition has been changed". Click **Update the team**, which is possible when it has nothing left to do.

What else you can change in the graph:

- **A line** means that one agent gives work to another, and that they can ask each other. Drag from the right side of an agent to the left side of another.
- **An agent** is added with **Add an agent …**, or is dragged in from **Agent definitions**. Click **Add a column for it**, since an agent without a column gets no tasks.
- **The columns** are below the graph. Tick the agents that work in each.
- **Required before saving** lists what is missing, such as somebody who gets your user requests.

**To change how an agent behaves,** click its definition under **Agent definitions**. New instructions are used from its next conversation.

## 9. Packages in each new folder

`node_modules` is not in Git, so the folder of a new task does not have it. A project with packages therefore needs a command:

1. Add `node_modules` to `.gitignore`, and commit it. Everything else that the command creates is committed with the work of the agent.
2. Open the project under **Configuration**, write `bun install` under **Command for each new folder**, and click **Save**.

F1 runs it in the folder of each new task before the agent starts, and the task says so meanwhile. When it fails, the task waits for you with the output of the command.

To try it, send a second request to the same team, such as "Add an option --longest, which prints the longest word instead".

## 10. Limits

They are in **Admin**, behind **Configuration** in the row **Agents**, and hold for all teams together:

| Setting | Default | When it is reached |
| --- | --- | --- |
| **Agents at once** | 4 | Other tasks wait for their turn |
| **Requests for a message** | 40 | The agent stops and asks you, since it can be going in circles |
| **Tokens for a task** | 1 million | The task stops and asks you. **Resume** allows the same amount again |
| **Tokens for a day** | 20 million | All teams stop until you allow more, or until the next day |

To see the first one, set **Agents at once** to 1, and add two tasks with **Add a task**. The second stays in **Ready** while an agent works on the first.

## Permission modes

The mode is in the agent definition, and can be changed for one agent.

| Mode | Files in the folder of the task | Commands on the list | Other commands | Default for |
| --- | --- | --- | --- | --- |
| **Plan** | Reads | Run | Refused | Project manager |
| **Manual** | Reads, and asks before each change | Run | Asks | Tester |
| **Accept edits** | Reads and changes | Run | Asks | Developer |

In every mode, an agent asks before it reads anything outside its folder. Only a person changes a mode.

## The tools of an agent

Agents use their tools by themselves. You do not call them, but you see each use in the conversation and in the debugger.

| Tool | What it does | Who has it |
| --- | --- | --- |
| `read_file`, `find_in_files` | Reads and searches the project | All |
| `write_file` | Writes a whole file | All. The mode decides whether it is allowed |
| `run_command` | Runs a command in the folder, for at most 2 minutes. On Windows in PowerShell 5.1 | All. The mode and the list decide |
| `report` | Says that the work is done, is sent back or cannot go on. Only this moves a task on | Whoever has a task or a user request |
| `ask_person` | Asks you something, and waits | All |
| `list_colleagues`, `ask` | Asks another agent, and waits for the answer | Those with a line to another agent |
| `give_task` | Creates a task | Those with a line to the agents in the first column of work, such as the project manager |

## When something does not work

| What you see | What to do |
| --- | --- |
| "Unsloth does not answer" | Start the program, and check **Address** under Model providers |
| "The model is not loaded …" | Load the model, or set **Key** under Model providers |
| "The key was not moved …" | Set the key once more under Model providers. Before 2027-01-02, each harness had its own |
| "The plugin Model providers is not running" | Look at the plugin in Admin |
| A task "has stopped" | Read the reason on the task, write what the agent is to know, and click **Resume** |
| A task has been sent back three times | The developer and the tester do not agree. Make the description more precise with **Edit**, and click **Resume** |
| An agent says that it is finished, but the task does not move | It has not used `report`. F1 tells it so twice, and then asks you |
| An approval is refused | The reason is below the buttons, such as changes of your own to the same files in the folder of the project. Commit them, and approve again |

## 10. Use an agent in a flow

An agent is an object like others, and can be linked in a flow, also in Home 1. The example is a button on a dashboard that asks the house something:

1. Under **Agents**, **Configuration**, create an agent definition. Choose a model and the permission mode **Plan**, and write in the instructions that it answers in one or two sentences, since the answer is read aloud.
2. Under **Agents**, create an agent from it, such as House agent, without a folder.
3. Create a flow. Add **Global push to talk**, **Speech to text** and **Text to speech** from **Blocks**, and the agent from **Objects**.
4. Link them:

   | From | To |
   | --- | --- |
   | `Microphone` of the global push to talk | `Audio` of the speech to text |
   | `Heard` of the speech to text | `Send` of the agent |
   | `Answered` of the agent | `Say` of the text to speech |
   | `Audio` of the text to speech | `Reply` of the global push to talk |

5. Deploy the flow, and add the global push to talk to a dashboard.

- **Whoever can use the dashboard can ask the agent,** also a guest. Linking to the agent is the permission.
- **All who ask share one conversation.** Two who ask at the same time get their answers one after the other. **Stop** on the page of the agent ends the conversation, and the next question begins a new one.
- **When the agent waits for a permission,** it does not answer until somebody has answered its question under **Agents**.

## 11. Let an agent use F1

An agent has no access to F1 from the start. It gets it with tools, such as for reading a sensor or turning on a lamp:

1. Open its agent definition under **Configuration**, and open **No tools of F1**.
2. Tick the tools that it needs. For a house agent, these are enough: **Find objects**, **Read objects** and **Set an input**. Click **Save**.
3. Click **Approve**. Only an administrator can do it, and it holds for all agents with the definition.
4. Click **Stop** on the page of the agent if it has a conversation. The next one begins with the tools.

| Level | The tools |
| --- | --- |
| **Look** | Change nothing |
| **Make** | Make or change something without doing anything in the home, such as a draft of a flow |
| **Control** | Do something at once, such as turning on a lamp |
| **Run** | Let something run by itself, such as deploying a flow |

- **An object with the tag `protected`** cannot be controlled by an agent, such as a freezer.
- **The permission mode does not limit these tools.** An agent in the mode Plan that has **Set an input** can turn on a lamp.
- **What it has done** is on the page of the agent, with the time.
- **To take the access away,** remove the ticks and save. It holds at once. An administrator can also disable the client in Admin, which is called `orchestrator-definition-` and a number.
