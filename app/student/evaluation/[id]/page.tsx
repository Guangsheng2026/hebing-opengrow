'use client';

/**
 * 能力评估报告页面
 * 
 * 路由: /student/evaluation/[id]
 * 
 * 功能：
 * - 展示评估报告详情
 * - 能力雷达图
 * - 导师反馈
 */

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CapabilityEvaluationReportView } from '@/components/capability-evaluation-report-view';
import type { CapabilityEvaluationReport } from '@/lib/capability-model/types';

export default function EvaluationReportPage() {
  const params = useParams();
  const router = useRouter();
  const evaluationId = params.id as string;

  const [report, setReport] = useState<CapabilityEvaluationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mentorMessage, setMentorMessage] = useState<string | null>(null);
  const [mentorLoading, setMentorLoading] = useState(false);

  // 获取评估报告
  useEffect(() => {
    async function fetchReport() {
      try {
        const response = await fetch(`/api/training/capability-evaluation?sessionId=${evaluationId}`);
        const data = await response.json();

        if (!data.success || !data.evaluations?.length) {
          setError('评估报告不存在');
          return;
        }

        // 转换为报告格式
        const record = data.evaluations[0];
        const reportData: CapabilityEvaluationReport = {
          id: record.id,
          scenarioId: record.scenario_id,
          sessionId: record.session_id,
          studentId: record.student_id,
          taskId: record.task_id,
          evaluationType: record.evaluation_type,
          capabilityDetails: record.capability_details,
          overallScore: record.overall_score,
          overallLevel: record.overall_level,
          summary: record.summary,
          strengths: record.strengths || [],
          improvements: record.improvements || [],
          passed: record.passed,
          evaluatedAt: record.evaluated_at,
        };

        setReport(reportData);
      } catch (err) {
        setError('加载评估报告失败');
      } finally {
        setLoading(false);
      }
    }

    if (evaluationId) {
      fetchReport();
    }
  }, [evaluationId]);

  // 咨询导师
  const handleMentorFeedback = async () => {
    if (!report) return;

    setMentorLoading(true);
    try {
      const response = await fetch('/api/training/mentor-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'evaluation_feedback',
          studentId: report.studentId,
          scenarioId: report.scenarioId,
          evaluationReport: report,
        }),
      });

      const data = await response.json();
      if (data.success && data.message) {
        setMentorMessage(data.message.content);
      }
    } catch (err) {
      console.error('获取导师反馈失败', err);
    } finally {
      setMentorLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4" />
          <p className="text-gray-600">加载评估报告中...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-6xl mb-4">!</div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">无法加载评估报告</h2>
          <p className="text-gray-600 mb-4">{error || '报告不存在'}</p>
          <button
            onClick={() => router.back()}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        {/* 页面标题 */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-800">能力评估报告</h1>
          <p className="text-gray-600 mt-1">
            评估时间: {new Date(report.evaluatedAt).toLocaleString('zh-CN')}
          </p>
        </div>

        {/* 评估报告视图 */}
        <CapabilityEvaluationReportView
          report={report}
          onClose={() => router.back()}
          onMentorFeedback={handleMentorFeedback}
        />

        {/* 导师反馈弹窗 */}
        {mentorLoading && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl p-6 max-w-md">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4" />
              <p className="text-center text-gray-600">导师正在分析...</p>
            </div>
          </div>
        )}

        {mentorMessage && !mentorLoading && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl p-6 max-w-lg">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-xl">👨‍🏫</span>
                </div>
                <h3 className="font-semibold text-gray-800">导师建议</h3>
              </div>
              <p className="text-gray-700 whitespace-pre-wrap mb-4">{mentorMessage}</p>
              <div className="flex justify-end">
                <button
                  onClick={() => setMentorMessage(null)}
                  className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
                >
                  知道了
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
