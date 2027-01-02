import type { FindBlockType } from "./block-types.ts";
import { changeType } from "./change-type.ts";
import { isBlock, type BlockNode, type FlowGraph } from "./flow-graph.ts";
import { contentOf, isChangedFrom, isSameContent, latestOf, nameOfVersion, readVersionName, slugOf, type ScriptType } from "./script-types.ts";

/** A flow with its flow graphs, as far as they exist. `before` is what ran before an agent deployed the flow, and can come back. */
export interface DrawnFlow {
  readonly id: string;
  readonly name: string;
  readonly deployed?: FlowGraph;
  readonly draft?: FlowGraph;
  readonly before?: FlowGraph;
}

/** A node that has a version of a script type, and what would happen to it if it got the latest one. */
export interface TypeUse {
  readonly flow: string;
  readonly flowName: string;
  readonly node: string;
  readonly nodeName: string;
  /** The version in what runs, and the one in the draft, where there is one. */
  readonly deployed?: number;
  readonly draft?: number;
  /** Whether one of them is not the latest. */
  readonly isBehind: boolean;
  /** Whether the node has changes of its own, which it would lose. */
  readonly isChanged: boolean;
  /** The names of the ports whose links it would lose. */
  readonly lost: readonly string[];
}

/** Everywhere that a script type is used, in what runs and in drafts. */
export function usesOf(type: ScriptType, flows: readonly DrawnFlow[], find: FindBlockType): TypeUse[] {
  const latest = latestOf(type);
  const newest = nameOfVersion(slugOf(type.id), latest.number);
  return flows.flatMap(({ id: flow, name: flowName, deployed, draft }) => {
    const [running, drafted] = [nodesWith(type, deployed), nodesWith(type, draft)];
    return [...new Set([...running.keys(), ...drafted.keys()])].map((id): TypeUse => {
      const places = [[deployed, running.get(id)] as const, [draft, drafted.get(id)] as const].flatMap(([flowGraph, node]) => (flowGraph && node ? [{ flowGraph, node }] : []));
      const numbers = places.map(({ node }) => readVersionName(node.type)!.number);
      const lost = places.filter(({ node }) => node.type !== newest).flatMap(({ flowGraph }) => changeType(flowGraph, id, newest, {}, find).lost.map(({ from, to }) => nameOfPort(from.node === id ? from.port : to.port)));
      const isChanged = places.some(({ node }) => isChangedFrom(node, find) && !isLike(node, latest.number));
      const version = (node: BlockNode | undefined) => node && readVersionName(node.type)!.number;
      return {
        flow,
        flowName,
        node: id,
        nodeName: places.at(-1)!.node.name ?? type.name,
        ...(running.has(id) && { deployed: version(running.get(id)) }),
        ...(drafted.has(id) && { draft: version(drafted.get(id)) }),
        isBehind: numbers.some((number) => number !== latest.number),
        isChanged,
        lost: [...new Set(lost)],
      };
    });
  });

  /** Whether the node has been changed into what this version is, as the one has that the version was made from. */
  function isLike(node: BlockNode, number: number): boolean {
    const [now, wanted] = [contentOf(node, find), contentOf({ type: nameOfVersion(slugOf(type.id), number), settings: {} }, find)];
    return now !== undefined && wanted !== undefined && isSameContent(now, wanted);
  }
}

function nodesWith({ id }: ScriptType, flowGraph: FlowGraph | undefined): Map<string, BlockNode> {
  const slug = slugOf(id);
  return new Map((flowGraph?.nodes ?? []).flatMap((node) => (isBlock(node) && readVersionName(node.type)?.slug === slug ? [[node.id, node]] : [])));
}

const nameOfPort = (address: string) => address.slice(address.indexOf(".") + 1);
