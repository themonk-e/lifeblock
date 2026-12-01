import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MetricCard } from '../../../components/BrutalPrimitives';
import { LearningAnalyticsSummary } from '../services/learningAnalyticsService';

export function LearningAnalyticsPanel({
  analytics,
}: {
  analytics: LearningAnalyticsSummary;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="AI Course (Pln / Act)"
          value={`${analytics.appliedAi.completedCourseHours.toFixed(1)}h / ${analytics.appliedAi.plannedCourseHours}h`}
          sublabel={`Actual focus: ${analytics.appliedAi.actualCourseHours.toFixed(1)}h`}
          tone="focus"
        />
        <MetricCard
          label="AI Practical (Pln / Act)"
          value={`${analytics.appliedAi.completedPracticalHours.toFixed(1)}h / ${analytics.appliedAi.plannedPracticalHours}h`}
          sublabel={`Actual focus: ${analytics.appliedAi.actualPracticalHours.toFixed(1)}h`}
          tone="focus"
        />
        <MetricCard
          label="SD Course (Pln / Act)"
          value={`${analytics.systemDesign.completedCourseHours.toFixed(1)}h / ${analytics.systemDesign.plannedCourseHours}h`}
          sublabel={`Actual focus: ${analytics.systemDesign.actualCourseHours.toFixed(1)}h`}
          tone="walk"
        />
        <MetricCard
          label="SD Practical (Pln / Act)"
          value={`${analytics.systemDesign.completedPracticalHours.toFixed(1)}h / ${analytics.systemDesign.plannedPracticalHours}h`}
          sublabel={`Actual focus: ${analytics.systemDesign.actualPracticalHours.toFixed(1)}h`}
          tone="walk"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <MetricCard
          label="Backlog Hours"
          value={`${analytics.backlogHours.toFixed(1)}h`}
          sublabel="Missed mandatory sessions"
          tone="interrupted"
        />
        <MetricCard
          label="Actual Core Focus"
          value={`${analytics.actualCoreHours.toFixed(1)}h`}
          sublabel="From linked FOCUS sessions"
          tone="primary"
        />
        <MetricCard
          label="Optional Stretch"
          value={`${analytics.optionalStretchHours.toFixed(1)}h`}
          sublabel="Excluded from 520h core %"
          tone="break"
        />
      </div>

      <div className="brutal-card bg-white p-4">
        <h3 className="text-sm font-black uppercase tracking-wider mb-3">
          26-Week Completion Progress (Hours)
        </h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.weeklyCompletion}>
              <CartesianGrid strokeDasharray="3 3" stroke="#171717" strokeOpacity={0.15} />
              <XAxis
                dataKey="weekNumber"
                tickFormatter={(v) => `W${v}`}
                tick={{ fill: '#171717', fontSize: 10, fontWeight: 700 }}
                stroke="#171717"
              />
              <YAxis
                tick={{ fill: '#171717', fontSize: 10, fontWeight: 700 }}
                stroke="#171717"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '2px solid #171717',
                  boxShadow: '3px 3px 0px #171717',
                  borderRadius: '0px',
                  fontWeight: 700,
                }}
              />
              <Bar dataKey="plannedHours" name="Planned (h)" fill="#E5E0D3" stroke="#171717" />
              <Bar dataKey="completedHours" name="Completed (h)" fill="#315BFF" stroke="#171717" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
