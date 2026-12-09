import { useId } from 'react';
import { Card, EmptyState } from '../../../components/ui/feedback';
import type { Analytics } from '../api/analytics-api';

export interface BarDatum {
  key: string;
  label: string;
  count: number;
}
export function BarChart({
  title,
  rows,
  description,
}: {
  title: string;
  rows: BarDatum[];
  description: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card className="analytics-chart">
      <h3>{title}</h3>
      <p className="hint">{description}</p>
      {!rows.some((r) => r.count > 0) ? (
        <EmptyState title="No matching records">
          Change the reporting period or filters. No sample data is shown.
        </EmptyState>
      ) : (
        <table className="analytics-bars">
          <caption className="sr-only">{title}, exact counts</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Group</th>
              <th scope="col">Count</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>
                  <span
                    className="analytics-bar"
                    style={{ width: `${(row.count / max) * 100}%` }}
                    aria-hidden="true"
                    title={`${row.label}: ${row.count}`}
                  />
                  <strong>{row.count.toLocaleString()}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
export function TrendChart({
  rows,
  technician,
}: {
  rows: Analytics['trends'];
  technician: boolean;
}) {
  const id = useId();
  const max = Math.max(1, ...rows.flatMap((r) => [r.created, r.completed]));
  const width = 900;
  const unit = width / rows.length;
  return (
    <Card className="analytics-chart analytics-trends">
      <h3>Activity by UTC date</h3>
      <p className="hint">
        {technician
          ? 'Requests currently assigned to you, grouped by creation date; your own completed repair episodes.'
          : 'Submitted requests and completed repair episodes use different event dates. A reopened repair can complete more than once.'}
      </p>
      <div className="analytics-legend">
        <span>Submitted requests</span>
        <span>Completed repairs</span>
      </div>
      {!rows.some((r) => r.created || r.completed) ? (
        <EmptyState title="No activity in this period">
          All {rows.length} UTC dates have zero events.
        </EmptyState>
      ) : (
        <>
          <p className="hint">Daily peak: {max.toLocaleString()} events</p>
          <svg
            preserveAspectRatio="none"
            viewBox="0 0 900 210"
            role="img"
            aria-labelledby={`${id}-title ${id}-description`}
          >
            <title id={`${id}-title`}>
              Submitted requests versus completed repairs
            </title>
            <desc id={`${id}-description`}>
              Daily counts from {rows[0].date} to {rows.at(-1)?.date}. Maximum
              daily count {max}. Exact values are available in the data table
              below.
            </desc>
            {rows.map((row, index) => (
              <g key={row.date}>
                <rect
                  className="trend-created"
                  x={index * unit + unit * 0.12}
                  y={200 - (row.created / max) * 170}
                  width={unit * 0.32}
                  height={(row.created / max) * 170}
                >
                  <title>
                    {row.date}: {row.created} submitted requests
                  </title>
                </rect>
                <rect
                  className="trend-completed"
                  x={index * unit + unit * 0.51}
                  y={200 - (row.completed / max) * 170}
                  width={unit * 0.32}
                  height={(row.completed / max) * 170}
                >
                  <title>
                    {row.date}: {row.completed} completed repairs
                  </title>
                </rect>
              </g>
            ))}
          </svg>
          <div className="analytics-date-axis" aria-hidden="true">
            {rows
              .filter(
                (_, index) =>
                  index % Math.ceil(rows.length / 5) === 0 ||
                  index === rows.length - 1,
              )
              .map((row) => (
                <span key={row.date}>{row.date.slice(5)}</span>
              ))}
          </div>
        </>
      )}
      <details>
        <summary>View daily data table ({rows.length} dates)</summary>
        <div className="analytics-data-scroll">
          <table className="analytics-data">
            <caption>Daily events, UTC</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Submitted requests</th>
                <th scope="col">Completed repair episodes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date}>
                  <th scope="row">{row.date}</th>
                  <td>{row.created}</td>
                  <td>{row.completed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Card>
  );
}
