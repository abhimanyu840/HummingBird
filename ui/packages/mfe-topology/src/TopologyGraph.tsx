import { useEffect, useRef } from 'react';
import cytoscape, { type Core, type StylesheetJson } from 'cytoscape';
import * as stylex from '@stylexjs/stylex';
import type { ResolvedTheme } from '@hummingbird/shell';
import type { TopologyEdge, TopologyNode } from './topologyApi';
import type { TopologyLayoutName } from './topologySlice';
import { topologyStyles } from './topology.stylex';

export interface TopologyGraphProps {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  layoutName: TopologyLayoutName;
  theme: ResolvedTheme;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge: (edgeId: string) => void;
}

export function buildCytoscapeStyle(theme: ResolvedTheme): StylesheetJson {
  const isDark = theme === 'dark';
  const textColor = isDark ? '#f1f5f9' : '#0f172a';
  const edgeColor = isDark ? '#475569' : '#94a3b8';
  const edgeLabelColor = isDark ? '#cbd5e1' : '#334155';
  const defaultNodeBg = isDark ? '#38bdf8' : '#0284c7';
  const borderSelected = isDark ? '#f8fafc' : '#0f172a';
  const borderDefault = isDark ? '#1e293b' : '#cbd5e1';

  return [
    {
      selector: 'node',
      style: {
        color: textColor,
        'background-color': defaultNodeBg,
        'border-color': borderDefault,
        'border-width': 2,
        'font-size': 11,
        'text-valign': 'bottom',
        'text-margin-y': 6,
        width: 32,
        height: 32,
      },
    },
    {
      selector: 'node[label]',
      style: {
        label: 'data(label)',
      },
    },
    {
      selector: 'node[severity = "ok"], node[severity = "info"]',
      style: {
        'background-color': isDark ? '#10b981' : '#059669',
      },
    },
    {
      selector: 'node[severity = "warning"]',
      style: {
        'background-color': isDark ? '#f59e0b' : '#d97706',
      },
    },
    {
      selector: 'node[severity = "critical"]',
      style: {
        'background-color': isDark ? '#ef4444' : '#dc2626',
      },
    },
    {
      selector: 'node:selected',
      style: {
        'border-width': 3,
        'border-color': borderSelected,
      },
    },
    {
      selector: 'edge',
      style: {
        width: 2,
        'line-color': edgeColor,
        'target-arrow-color': edgeColor,
        'target-arrow-shape': 'triangle',
        'curve-style': 'bezier',
        'font-size': 9,
        color: edgeLabelColor,
        'text-rotation': 'autorotate',
      },
    },
    {
      selector: 'edge[label]',
      style: {
        label: 'data(label)',
      },
    },
    {
      selector: 'edge:selected',
      style: {
        width: 3,
        'line-color': defaultNodeBg,
        'target-arrow-color': defaultNodeBg,
      },
    },
  ];
}

export function TopologyGraph({
  nodes,
  edges,
  layoutName,
  theme,
  selectedNodeId,
  onSelectNode,
  onSelectEdge,
}: TopologyGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const onSelectNodeRef = useRef(onSelectNode);
  const onSelectEdgeRef = useRef(onSelectEdge);

  onSelectNodeRef.current = onSelectNode;
  onSelectEdgeRef.current = onSelectEdge;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }

    const elements = [
      ...nodes.map((node) => ({
        data: {
          id: node.id,
          label: node.label || (node as { name?: string }).name || node.id,
          entity_type: node.entity_type,
          severity: node.severity ?? 'ok',
        },
      })),
      ...edges.map((edge) => ({
        data: {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: edge.label ?? edge.relationship_type,
        },
      })),
    ];

    const cy = cytoscape({
      container: el,
      elements,
      style: buildCytoscapeStyle(theme),
      layout: { name: layoutName, animate: false },
    });

    cyRef.current = cy;

    cy.on('tap', 'node', (evt) => {
      onSelectNodeRef.current(evt.target.id());
    });

    cy.on('tap', 'edge', (evt) => {
      onSelectEdgeRef.current(evt.target.id());
    });

    if (selectedNodeId) {
      cy.getElementById(selectedNodeId).select();
    }

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [nodes, edges, layoutName]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) {
      return;
    }
    cy.style().fromJson(buildCytoscapeStyle(theme)).update();
  }, [theme]);

  return (
    <div
      ref={containerRef}
      data-testid="topology-graph"
      aria-label="Unified topology graph"
      {...stylex.props(topologyStyles.graphCanvas)}
    />
  );
}
