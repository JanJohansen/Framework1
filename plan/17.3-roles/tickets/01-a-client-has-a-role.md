# 01: A client has a role

**What to build:** roles are objects, and an administrator chooses one for each client in Admin.

**Blocked by:** None

- [x] F1 has the roles Guest, Developer, Administrator, Plugin and Agent, as objects of the type `role@1`. An app adds the rules that name its plugins
- [x] Administrators stay administrators, external AI agents become Agent, and all other clients become guests when F1 is updated. Admin says so once
- [x] The role is chosen when a client is approved, and can be changed later
- [x] The last administrator cannot get another role, and the role Administrator can be neither changed nor removed
- [x] The administrator code and the first browser of a new installation give the role Administrator
- [x] A plugin or program that only knows the output `administrator` still works, and gets no more access than before
