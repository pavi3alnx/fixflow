import { PageHeading } from '../../requests/components/request-ui';
import { AnalyticsDashboard } from '../components/analytics-dashboard';
export function AnalyticsPage() {
  return (
    <>
      <PageHeading
        title="Analytics"
        description="Persisted maintenance records, clear metric definitions and UTC reporting periods."
      />
      <AnalyticsDashboard />
    </>
  );
}
