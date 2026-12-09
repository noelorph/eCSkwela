"use client";

import { Graph, layout } from "@dagrejs/dagre";
import { Controls, Handle, MarkerType, Position, ReactFlow, useReactFlow, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo, useState } from "react";
import { Button } from "@/src/components/ui/button";
import type { PathCourseView, PathRevisionView } from "./path-workspace.types";
import { PathCourseDetails } from "./path-course-list";
import styles from "./path-workspace.module.css";

const NODE_WIDTH = 220;
const NODE_HEIGHT = 84;

type CourseNode = Node<{ label: string; active: boolean; select: () => void }, "course">;

function DiagramNode({ id, data }: NodeProps<CourseNode>) {
  const { getNode, getZoom, setCenter } = useReactFlow<CourseNode>();
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} style={{ visibility: "hidden" }} />
      <Button className={`${styles.diagramNode} nodrag nopan`} aria-label={data.label} aria-pressed={data.active}
        onFocus={() => {
          const node = getNode(id);
          if (node) void setCenter(node.position.x + NODE_WIDTH / 2, node.position.y + NODE_HEIGHT / 2, { zoom: getZoom() });
        }}
        onClick={data.select}>
        <span>{data.label}</span>
      </Button>
      <Handle type="source" position={Position.Bottom} isConnectable={false} style={{ visibility: "hidden" }} />
    </>
  );
}

const nodeTypes = { course: DiagramNode };

export function PathDiagram({ revision, onWhy, whyDisabled }: {
  revision: PathRevisionView;
  onWhy: (course: PathCourseView) => void;
  whyDisabled: boolean;
}) {
  const [selected, setSelected] = useState(revision.courses[0]?.courseId);
  const edges = useMemo(() => revision.edges.map(({ fromCourseId, toCourseId }) => ({
    id: `${fromCourseId}-${toCourseId}`, source: fromCourseId, target: toCourseId,
    markerEnd: { type: MarkerType.ArrowClosed },
  })), [revision.edges]);
  const graph = useMemo(() => {
    const graph = new Graph().setGraph({ rankdir: "TB", ranksep: 45 }).setDefaultEdgeLabel(() => ({}));
    for (const course of revision.courses) graph.setNode(course.courseId, { width: NODE_WIDTH, height: NODE_HEIGHT });
    for (const edge of edges) graph.setEdge(edge.source, edge.target);
    layout(graph);
    return graph;
  }, [revision.courses, edges]);
  const nodes = revision.courses.map((course, index): CourseNode => {
    const { x, y } = graph.node(course.courseId);
    return {
      id: course.courseId, type: "course", position: { x: x - NODE_WIDTH / 2, y: y - NODE_HEIGHT / 2 },
      width: NODE_WIDTH, height: NODE_HEIGHT,
      data: {
        label: `${index + 1}. ${course.title}`, active: selected === course.courseId,
        select: () => setSelected(course.courseId),
      },
    };
  });
  const course = revision.courses.find(({ courseId }) => courseId === selected);

  return (
    <>
      <div className={styles.diagram} role="group" aria-label="Course diagram">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ maxZoom: 1 }} minZoom={0.25} className={styles.flow}
          nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
          elementsSelectable={false} zoomOnScroll={false} panOnScroll={false} deleteKeyCode={null}>
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>
      </div>
      {course && <section aria-label="Selected course"><PathCourseDetails course={course} {...{ onWhy, whyDisabled }} /></section>}
    </>
  );
}
