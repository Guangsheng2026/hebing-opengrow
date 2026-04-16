'use client';

import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

interface PrerequisiteFlowProps {
  data: {
    courses: Array<{ id: string; name: string; type: string; semester: string }>;
    prerequisites: Array<{ courseId: string; preCourseId: string; type: string }>;
  };
}

export function PrerequisiteFlow({ data }: PrerequisiteFlowProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!chartRef.current) return;

    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current, undefined, {
        renderer: 'canvas',
      });
    }

    // 按学期分组课程
    const coursesBySemester = new Map<string, Array<{ id: string; name: string; type: string }>>();
    data.courses.forEach((course) => {
      const semester = course.semester || '1';
      if (!coursesBySemester.has(semester)) {
        coursesBySemester.set(semester, []);
      }
      coursesBySemester.get(semester)!.push(course);
    });

    // 排序学期
    const sortedSemesters = Array.from(coursesBySemester.keys()).sort((a, b) => parseInt(a) - parseInt(b));

    // 构建节点和边
    const nodes: Array<{ id: string; name: string; category: number }> = [];
    const links: Array<{ source: string; target: string; label: string }> = [];

    let nodeIndex = 0;
    const courseNodeIdMap = new Map<string, string>();

    sortedSemesters.forEach((semester, semIndex) => {
      const coursesInSem = coursesBySemester.get(semester) || [];
      coursesInSem.forEach((course, courseIndex) => {
        const nodeId = `node-${course.id}`;
        courseNodeIdMap.set(course.id, nodeId);
        nodes.push({
          id: nodeId,
          name: course.name.substring(0, 10) + (course.name.length > 10 ? '...' : ''),
          category: semIndex, // 学期作为类别，用于着色
        });
        nodeIndex++;
      });
    });

    // 构建边
    data.prerequisites.forEach((prereq) => {
      const sourceId = courseNodeIdMap.get(prereq.preCourseId);
      const targetId = courseNodeIdMap.get(prereq.courseId);
      if (sourceId && targetId) {
        links.push({
          source: sourceId,
          target: targetId,
          label: prereq.type === 'required' ? '必修' : '选修',
        });
      }
    });

    const option: echarts.EChartsOption = {
      title: {
        text: '课程先修关系流程图（按学期分层）',
        left: 'center',
      },
      tooltip: {
        formatter: (params: any) => {
          if (params.dataType === 'node') {
            const course = data.courses.find((c) => `node-${c.id}` === params.data.id);
            return `<div style="padding: 8px;">
              <strong style="font-size: 14px;">${course?.name || '未知课程'}</strong>
              <div style="font-size: 12px; margin-top: 4px;">
                <div>类型：${course?.type || ''}</div>
                <div>学期：${course?.semester || ''}</div>
              </div>
            </div>`;
          } else if (params.dataType === 'edge') {
            const prereq = data.prerequisites.find(
              (p) =>
                `node-${p.preCourseId}` === params.data.source &&
                `node-${p.courseId}` === params.data.target
            );
            return `<div style="padding: 8px;">
              <strong style="font-size: 14px;">${params.data.label}</strong>
            </div>`;
          }
          return '';
        },
      },
      legend: {
        data: sortedSemesters.map((sem) => `第${sem}学期`),
        orient: 'horizontal',
        top: 40,
      },
      series: [
        {
          type: 'graph',
          layout: 'none',
          data: nodes.map((node) => ({
            id: node.id,
            name: node.name,
            category: node.category,
            symbolSize: 40,
            label: {
              show: true,
              fontSize: 10,
              position: 'bottom',
            },
          })),
          links: links.map((link) => ({
            source: link.source,
            target: link.target,
            label: {
              show: true,
              fontSize: 9,
              formatter: link.label,
            },
            lineStyle: {
              color: '#8B6914',
              width: 1.5,
              curveness: 0.2,
            },
            symbol: ['none', 'arrow'],
            symbolSize: [0, 8],
          })),
          categories: sortedSemesters.map((sem, index) => ({
            name: `第${sem}学期`,
            itemStyle: {
              color: index % 2 === 0 ? '#FF8C42' : '#3CB371',
            },
          })),
          roam: true,
          label: {
            show: true,
            position: 'right',
            formatter: '{b}',
          },
          lineStyle: {
            color: 'source',
            curveness: 0.3,
          },
          emphasis: {
            focus: 'adjacency',
            lineStyle: {
              width: 3,
            },
          },
        },
      ],
    };

    chartInstance.current.setOption(option, true);

    const handleResize = () => {
      chartInstance.current?.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chartInstance.current?.dispose();
    };
  }, [data]);

  return (
    <div
      ref={chartRef}
      className="w-full h-full min-h-[500px]"
      style={{ background: '#FDF8F0', borderRadius: '8px' }}
    />
  );
}
