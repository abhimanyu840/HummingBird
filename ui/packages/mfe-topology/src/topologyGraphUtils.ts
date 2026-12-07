import {
  severityToHealth,
  type TopologyEdge,
  type TopologyHealth,
  type TopologyNode,
} from './topologyApi';
import type { TopologyGroupBy } from './topologySlice';

export interface BlastRadiusLocalResult {
  upstreamIds: Set<string>;
  downstreamIds: Set<string>;
  edgeIds: Set<string>;
  affectedServices: TopologyNode[];
}

export interface CauseToImpactPathResult {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}

export interface GroupedTopologyNode extends TopologyNode {
  isGroup?: boolean;
  groupKey?: string;
  memberCount?: number;
  memberIds?: string[];
}

export interface GroupedTopologyEdge extends TopologyEdge {
  weight?: number;
}

export interface GroupedElementsResult {
  nodes: GroupedTopologyNode[];
  edges: GroupedTopologyEdge[];
}

const HEALTH_PRIORITY: Record<TopologyHealth, number> = {
  critical: 3,
  warning: 2,
  healthy: 1,
  unknown: 0,
};

export function resolveNodeHealth(node: TopologyNode): TopologyHealth {
  if (
    node.health === 'healthy' ||
    node.health === 'warning' ||
    node.health === 'critical' ||
    node.health === 'unknown'
  ) {
    return node.health;
  }
  const incidents = node.active_incident_count ?? node.incident_count ?? 0;
  return severityToHealth(node.max_severity ?? node.severity ?? null, incidents);
}

export function worstHealth(a: TopologyHealth, b: TopologyHealth): TopologyHealth {
  return HEALTH_PRIORITY[a] >= HEALTH_PRIORITY[b] ? a : b;
}

export function computeNodeImportanceSize(node: TopologyNode, degree: number): number {
  const safeDegree = Number.isFinite(degree) && degree > 0 ? degree : 0;
  const incidents = Math.max(0, node.active_incident_count ?? node.incident_count ?? 0);
  const health = resolveNodeHealth(node);
  const degreeBoost = Math.min(12, safeDegree * 2);
  const incidentBoost = Math.min(6, incidents * 2);
  const healthBoost = health === 'critical' ? 4 : health === 'warning' ? 2 : 0;
  const size = Math.round(28 + degreeBoost + incidentBoost + healthBoost);
  return Math.max(28, Math.min(48, size));
}

export function computeBlastRadiusLocal(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  rootId: string,
): BlastRadiusLocalResult {
  const upstreamIds = new Set<string>();
  const downstreamIds = new Set<string>();
  const edgeIds = new Set<string>();

  if (!rootId) {
    return { upstreamIds, downstreamIds, edgeIds, affectedServices: [] };
  }

  const outgoing = new Map<string, TopologyEdge[]>();
  const incoming = new Map<string, TopologyEdge[]>();

  for (const edge of edges) {
    const outList = outgoing.get(edge.source) ?? [];
    outList.push(edge);
    outgoing.set(edge.source, outList);

    const inList = incoming.get(edge.target) ?? [];
    inList.push(edge);
    incoming.set(edge.target, inList);
  }

  // Downstream BFS (root -> targets)
  const downVisited = new Set<string>([rootId]);
  const downQueue: string[] = [rootId];
  while (downQueue.length > 0) {
    const current = downQueue.shift()!;
    for (const edge of outgoing.get(current) ?? []) {
      edgeIds.add(edge.id);
      if (!downVisited.has(edge.target)) {
        downVisited.add(edge.target);
        downstreamIds.add(edge.target);
        downQueue.push(edge.target);
      }
    }
  }

  // Upstream BFS (sources -> root)
  const upVisited = new Set<string>([rootId]);
  const upQueue: string[] = [rootId];
  while (upQueue.length > 0) {
    const current = upQueue.shift()!;
    for (const edge of incoming.get(current) ?? []) {
      edgeIds.add(edge.id);
      if (!upVisited.has(edge.source)) {
        upVisited.add(edge.source);
        upstreamIds.add(edge.source);
        upQueue.push(edge.source);
      }
    }
  }

  const affectedServices = nodes.filter(
    (node) => node.id !== rootId && (upstreamIds.has(node.id) || downstreamIds.has(node.id)),
  );

  return { upstreamIds, downstreamIds, edgeIds, affectedServices };
}

export function computeCauseToImpactPath(
  edges: TopologyEdge[],
  rootCauseId: string | null | undefined,
  impactedIds: Iterable<string>,
): CauseToImpactPathResult {
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();

  if (!rootCauseId) {
    return { nodeIds, edgeIds };
  }

  const adjacency = new Map<string, Array<{ nextId: string; edgeId: string }>>();
  for (const edge of edges) {
    const list = adjacency.get(edge.source) ?? [];
    list.push({ nextId: edge.target, edgeId: edge.id });
    adjacency.set(edge.source, list);
  }

  const parent = new Map<string, { prevId: string; edgeId: string }>();
  const visited = new Set<string>([rootCauseId]);
  const queue: string[] = [rootCauseId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const step of adjacency.get(current) ?? []) {
      if (!visited.has(step.nextId)) {
        visited.add(step.nextId);
        parent.set(step.nextId, { prevId: current, edgeId: step.edgeId });
        queue.push(step.nextId);
      }
    }
  }

  for (const targetId of impactedIds) {
    if (targetId === rootCauseId) {
      nodeIds.add(rootCauseId);
      continue;
    }
    if (!parent.has(targetId)) {
      continue;
    }
    let cursor: string | undefined = targetId;
    while (cursor) {
      nodeIds.add(cursor);
      const step = parent.get(cursor);
      if (!step) {
        break;
      }
      edgeIds.add(step.edgeId);
      cursor = step.prevId;
    }
  }

  return { nodeIds, edgeIds };
}

function readGroupValue(node: TopologyNode, groupBy: Exclude<TopologyGroupBy, 'none'>): string {
  const direct = node[groupBy];
  if (typeof direct === 'string' && direct.trim().length > 0) {
    return direct.trim();
  }
  const attrVal = node.attributes?.[groupBy];
  if (typeof attrVal === 'string' && attrVal.trim().length > 0) {
    return attrVal.trim();
  }
  return 'unassigned';
}

export function buildGroupedElements(
  nodes: TopologyNode[],
  edges: TopologyEdge[],
  groupBy: TopologyGroupBy,
  expandedGroupIds: string[],
): GroupedElementsResult {
  if (groupBy === 'none') {
    return {
      nodes: nodes.map((node) => ({ ...node })),
      edges: edges.map((edge) => ({ ...edge })),
    };
  }

  const expandedSet = new Set(expandedGroupIds);
  const buckets = new Map<string, { groupValue: string; members: TopologyNode[] }>();

  for (const node of nodes) {
    const groupValue = readGroupValue(node, groupBy);
    const groupId = `group:${groupBy}:${groupValue}`;
    const existing = buckets.get(groupId);
    if (existing) {
      existing.members.push(node);
    } else {
      buckets.set(groupId, { groupValue, members: [node] });
    }
  }

  const outNodes: GroupedTopologyNode[] = [];
  const nodeToRenderedId = new Map<string, string>();

  for (const [groupId, bucket] of buckets.entries()) {
    if (expandedSet.has(groupId) || bucket.members.length === 1) {
      for (const member of bucket.members) {
        outNodes.push({ ...member });
        nodeToRenderedId.set(member.id, member.id);
      }
      continue;
    }

    let rolledUpHealth: TopologyHealth = 'unknown';
    let totalIncidents = 0;
    const memberIds: string[] = [];

    for (const member of bucket.members) {
      rolledUpHealth = worstHealth(rolledUpHealth, resolveNodeHealth(member));
      totalIncidents += member.active_incident_count ?? member.incident_count ?? 0;
      memberIds.push(member.id);
      nodeToRenderedId.set(member.id, groupId);
    }

    const label = `${bucket.groupValue} (${bucket.members.length})`;
    outNodes.push({
      id: groupId,
      name: label,
      label,
      entity_type: groupBy,
      health: rolledUpHealth,
      incident_count: totalIncidents,
      active_incident_count: totalIncidents,
      isGroup: true,
      groupKey: bucket.groupValue,
      memberCount: bucket.members.length,
      memberIds,
    });
  }

  const aggregatedEdges = new Map<string, GroupedTopologyEdge>();
  for (const edge of edges) {
    const source = nodeToRenderedId.get(edge.source) ?? edge.source;
    const target = nodeToRenderedId.get(edge.target) ?? edge.target;
    if (source === target) {
      continue;
    }
    const key = `${source}->${target}::${edge.relationship_type}`;
    const existing = aggregatedEdges.get(key);
    if (existing) {
      const nextWeight = (existing.weight ?? 1) + 1;
      existing.weight = nextWeight;
      existing.label = `${edge.relationship_type} (${nextWeight})`;
    } else {
      aggregatedEdges.set(key, {
        ...edge,
        id: source === edge.source && target === edge.target ? edge.id : `agg:${key}`,
        source,
        target,
        label: edge.label ?? edge.relationship_type,
        weight: 1,
      });
    }
  }

  return {
    nodes: outNodes,
    edges: Array.from(aggregatedEdges.values()),
  };
}
