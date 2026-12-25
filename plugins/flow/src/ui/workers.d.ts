/** What the compiler of F1 makes of a file that is to run in a thread of its own. */
declare module "*?worker" {
  const WorkerOfFile: new () => Worker;
  export default WorkerOfFile;
}
