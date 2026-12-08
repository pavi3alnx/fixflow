import { useInfiniteQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Button } from '../../../components/ui/button';
import { Card, Spinner } from '../../../components/ui/feedback';
import { OperationDialog } from '../../requests/components/operation-dialog';
import { QueryError, readable } from '../../requests/components/request-ui';
import { priorities, type MaintenanceRequest } from '../../requests/types';
import type { Assignment } from '../../requests/types/operations';
import { WorkloadPanel } from '../../technician/components/workload-panel';
import { adminApi } from '../api/admin-api';
export function AdminRequestActions({
  request,
  assignment,
}: {
  request: MaintenanceRequest;
  assignment?: Assignment;
}) {
  const accounts = useInfiniteQuery({
    queryKey: ['operations', 'eligible-technicians'],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      adminApi.accounts(
        'technicians',
        { page: pageParam, size: 20, enabled: true },
        signal,
      ),
    getNextPageParam: (last) =>
      last.page + 1 < last.totalPages ? last.page + 1 : undefined,
  });
  const eligible =
    accounts.data?.pages
      .flatMap((page) => page.content)
      .filter(
        (user) =>
          user.enabled &&
          user.emailVerified &&
          !user.administrativelyDisabled &&
          user.id !== assignment?.technicianId,
      ) ?? [];
  const mutate = (
    route:
      'verification' | 'status' | 'priority' | 'assignment' | 'assignments',
    values: Record<string, unknown>,
  ) =>
    adminApi.workflow(request.id, route, {
      ...values,
      expectedUpdatedAt: request.updatedAt,
    });
  function transition(label: string, status: string, required = false) {
    return (
      <OperationDialog
        key={status}
        label={label}
        description={`Request #${request.id}: ${readable(request.status)} to ${readable(status)}. This action records an administrator audit event.`}
        fields={[
          {
            name: 'reason',
            label: required
              ? 'Administrative reason'
              : 'Administrative note (optional)',
            type: 'textarea',
            maxLength: 2000,
            hint: 'Privileged audit information; not included in public status tracking.',
          },
        ]}
        initial={{ reason: '' }}
        schema={z.object({
          reason: required
            ? z.string().trim().min(5).max(2000)
            : z.string().trim().max(2000),
        })}
        onSubmit={(values) =>
          mutate(request.status === 'OPEN' ? 'verification' : 'status', {
            status,
            ...(values.reason ? { reason: values.reason } : {}),
          })
        }
      />
    );
  }
  const assigning = request.status === 'VERIFIED' && !assignment;
  const reassigning =
    ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(request.status) &&
    !!assignment;
  return (
    <Card className="detail-panel">
      <h2>Administrative controls</h2>
      <p>
        Reporter suggested: {readable(request.suggestedPriority)} · Official
        priority: {readable(request.priority)}
      </p>
      <div className="reporter-actions">
        {request.status === 'OPEN' && (
          <>
            {transition('Verify Request', 'VERIFIED')}
            {transition('Reject Request', 'REJECTED', true)}
          </>
        )}
        {request.status === 'RESOLVED' &&
          transition('Reopen Request', 'REOPENED', true)}
        {request.status === 'REOPENED' &&
          transition('Verify Reopened Request', 'VERIFIED')}
        {request.status === 'CONFIRMED' &&
          transition('Close Request', 'CLOSED')}
        {[
          'OPEN',
          'VERIFIED',
          'ASSIGNED',
          'IN_PROGRESS',
          'ON_HOLD',
          'REOPENED',
        ].includes(request.status) && (
          <OperationDialog
            label="Update Official Priority"
            description="Change administrator priority without changing the reporter suggestion. A same-value update may be a no-op."
            fields={[
              {
                name: 'priority',
                label: 'Official priority',
                type: 'select',
                options: priorities.map((value) => ({
                  value,
                  label: readable(value),
                })),
              },
            ]}
            initial={{ priority: request.priority }}
            schema={z.object({ priority: z.enum(priorities) })}
            onSubmit={(values) => mutate('priority', values)}
          />
        )}
      </div>
      {(assigning || reassigning) && (
        <>
          <h3>{assigning ? 'Assign a technician' : 'Reassign current work'}</h3>
          {accounts.isPending ? (
            <Spinner label="Loading eligible technicians" />
          ) : accounts.isError ? (
            <QueryError
              error={accounts.error}
              retry={() => void accounts.refetch()}
            />
          ) : (
            <>
              {!eligible.length && (
                <p>
                  No eligible technicians on the loaded pages. Load more or
                  review technician onboarding.
                </p>
              )}
              <OperationDialog
                label={assigning ? 'Assign Technician' : 'Reassign Technician'}
                description={
                  assigning
                    ? 'Assign this verified request. Verification and assignment are separate operations.'
                    : 'Replace the current technician. The previous technician will lose request access.'
                }
                disabled={!eligible.length}
                fields={[
                  {
                    name: 'technicianId',
                    label: 'Eligible technician',
                    type: 'select',
                    options: [
                      { value: '0', label: 'Select technician' },
                      ...eligible.map((user) => ({
                        value: String(user.id),
                        label: user.fullName,
                      })),
                    ],
                  },
                  ...(reassigning
                    ? [
                        {
                          name: 'reason',
                          label: 'Reassignment reason',
                          type: 'textarea' as const,
                          maxLength: 2000,
                        },
                      ]
                    : []),
                ]}
                initial={{ technicianId: '0', reason: '' }}
                schema={z.object({
                  technicianId: z.coerce
                    .number()
                    .int()
                    .positive('Select an eligible technician.'),
                  ...(reassigning
                    ? { reason: z.string().trim().min(5).max(2000) }
                    : {}),
                })}
                renderExtra={(values) =>
                  Number(values.technicianId) > 0 ? (
                    <WorkloadPanel technicianId={Number(values.technicianId)} />
                  ) : null
                }
                onSubmit={(values) =>
                  mutate(assigning ? 'assignments' : 'assignment', values)
                }
              />
              {accounts.hasNextPage && (
                <Button
                  variant="ghost"
                  disabled={accounts.isFetchingNextPage}
                  onClick={() => void accounts.fetchNextPage()}
                >
                  Load more technicians
                </Button>
              )}
            </>
          )}
        </>
      )}
      {['CLOSED', 'REJECTED'].includes(request.status) && (
        <p>This request is terminal. Workflow controls are read-only.</p>
      )}
    </Card>
  );
}
