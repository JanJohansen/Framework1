# 05: The folders

**What to build:** the repo is [divided](../../../docs/design/framework-and-apps.md#folders) in `framework/`, `plugins/` and `apps/`, and the server is a package that an app starts. Nothing looks different.

**Blocked by:** [01](01-the-types-for-homes.md), [02](02-the-plugin-template.md)

- [x] A test fails when something in `framework/` or `plugins/` uses something in `apps/`, or when the framework uses a plugin
- [x] An F1 that runs from the folder can be restarted from the page with the version that has the new folders
- [x] The container is updated from the page, tried with `bun run test:docker`
- [x] What counts as a new version, on the page and at GitHub, follows the new folders
- [x] Documents, commands and the rules for assistants have the new paths
