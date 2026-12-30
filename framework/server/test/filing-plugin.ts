/** A plugin for the tests, which counts in a file of its own how many times it has been started. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { connect } from "@f1/sdk";

const f1 = await connect();
const file = `${process.env.F1_FILES_FOLDER}/starts.txt`;
const starts = (existsSync(file) ? Number(readFileSync(file, "utf8")) : 0) + 1;
writeFileSync(file, String(starts));
f1.announce("files", { type: ["files@1"], outputs: { folder: { value: process.env.F1_FILES_FOLDER! }, starts: { value: starts } } });
