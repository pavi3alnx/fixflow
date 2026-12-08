import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Card, EmptyState, Spinner } from '../../../components/ui/feedback';
import {
  PageHeading,
  Pagination,
  QueryError,
} from '../../requests/components/request-ui';
import {
  OperationDialog,
  type OperationField,
} from '../../requests/components/operation-dialog';
import { registrationSchema } from '../../auth/schemas/auth-schemas';
import { WorkloadPanel } from '../../technician/components/workload-panel';
import { adminApi } from '../api/admin-api';
const boolOptions = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
];
export function AccountsPage({ kind }: { kind: 'technicians' | 'users' }) {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [enabled, setEnabled] = useState('');
  const [role, setRole] = useState('');
  const query = useQuery({
    queryKey: ['operations', 'accounts', kind, page, term, enabled, role],
    queryFn: ({ signal }) =>
      adminApi.accounts(
        kind,
        {
          page,
          size: 10,
          search: term,
          sort: 'fullName,asc',
          ...(enabled ? { enabled: enabled === 'true' } : {}),
          ...(kind === 'users' && role ? { role } : {}),
        },
        signal,
      ),
  });
  return (
    <>
      <PageHeading
        title={kind === 'technicians' ? 'Technicians' : 'User Management'}
        description={
          kind === 'technicians'
            ? 'Provision technicians, review onboarding and manage accounts without changing roles or credentials.'
            : 'Search campus accounts. Reporter profiles can be updated here; technician management is separate and administrators are read-only.'
        }
      >
        {kind === 'technicians' && <CreateTechnician />}
      </PageHeading>
      <Card className="request-filters">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setTerm(search.trim());
            setPage(0);
          }}
        >
          <label htmlFor="account-search">Search name or email</label>
          <div className="reporter-actions">
            <Input
              id="account-search"
              maxLength={100}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button>Search</Button>
            <label>
              Enabled
              <select
                className="input"
                value={enabled}
                onChange={(e) => {
                  setEnabled(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">All accounts</option>
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
            </label>
            {kind === 'users' && (
              <label>
                Role
                <select
                  className="input"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">All roles</option>
                  {['REPORTER', 'TECHNICIAN', 'ADMIN'].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </form>
      </Card>
      {query.isPending ? (
        <Spinner label="Loading accounts" />
      ) : query.isError ? (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.content.length ? (
            <Card className="operations-table-wrap">
              <table className="operations-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Contact</th>
                    <th>Department / Role</th>
                    <th>Onboarding</th>
                    <th>State</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.content.map((account) => (
                    <tr key={account.id}>
                      <td data-label="Name">{account.fullName}</td>
                      <td data-label="Contact">
                        {account.email}
                        <small>{account.studentStaffId}</small>
                      </td>
                      <td data-label="Department / Role">
                        {account.department}
                        <small>{account.role || 'TECHNICIAN'}</small>
                      </td>
                      <td data-label="Onboarding">
                        {account.emailVerified
                          ? 'Email verified'
                          : 'Awaiting email verification'}
                      </td>
                      <td data-label="State">
                        {account.administrativelyDisabled
                          ? 'Suspended'
                          : account.enabled
                            ? 'Enabled'
                            : 'Disabled'}
                      </td>
                      <td>
                        <Button variant="outline" asChild>
                          <Link to={`/admin/${kind}/${account.id}`}>
                            View account
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <EmptyState title="No matching accounts">
              Try another name, email or filter.
            </EmptyState>
          )}
          <Pagination {...query.data} onChange={setPage} />
        </>
      )}
    </>
  );
}
function CreateTechnician() {
  const fields: OperationField[] = [
    { name: 'fullName', label: 'Full name', maxLength: 150 },
    { name: 'email', label: 'University email', type: 'email', maxLength: 255 },
    { name: 'studentStaffId', label: 'Staff ID', maxLength: 50 },
    { name: 'department', label: 'Department', maxLength: 100 },
    {
      name: 'password',
      label: 'Initial password',
      type: 'password',
      maxLength: 72,
      hint: '12–72 characters and at most 72 UTF-8 bytes. Share privately through an approved channel.',
    },
    {
      name: 'confirmPassword',
      label: 'Confirm initial password',
      type: 'password',
      maxLength: 72,
    },
  ];
  return (
    <OperationDialog
      label="Create Technician"
      description="New accounts are disabled until email verification. No default password or verification bypass is created. The password is not emailed or returned."
      fields={fields}
      initial={{
        fullName: '',
        email: '',
        studentStaffId: '',
        department: '',
        password: '',
        confirmPassword: '',
      }}
      schema={registrationSchema}
      onSubmit={(values) => {
        const { confirmPassword, ...body } = values;
        void confirmPassword;
        return adminApi.createTechnician(body);
      }}
    />
  );
}
export function AccountDetailsPage({
  kind,
}: {
  kind: 'technicians' | 'users';
}) {
  const { id } = useParams();
  const numericId = Number(id);
  const query = useQuery({
    queryKey: ['operations', 'account', kind, numericId],
    queryFn: ({ signal }) => adminApi.account(kind, numericId, signal),
    enabled: Number.isSafeInteger(numericId) && numericId > 0,
  });
  if (!Number.isSafeInteger(numericId) || numericId <= 0)
    return <QueryError error={new Error('Invalid account identifier.')} />;
  if (query.isPending) return <Spinner label="Loading account profile" />;
  if (query.isError)
    return (
      <QueryError error={query.error} retry={() => void query.refetch()} />
    );
  const account = query.data;
  const editable = kind === 'technicians' || account.role === 'REPORTER';
  return (
    <>
      <PageHeading
        title={account.fullName}
        description={`${account.role || 'TECHNICIAN'} · Account #${account.id}`}
      />
      <div className="reporter-columns">
        <Card className="detail-panel">
          <h2>Account profile</h2>
          <dl className="operations-profile">
            <dt>Email (immutable)</dt>
            <dd>{account.email}</dd>
            <dt>Staff / student ID (immutable)</dt>
            <dd>{account.studentStaffId}</dd>
            <dt>Department</dt>
            <dd>{account.department}</dd>
            <dt>Email verification</dt>
            <dd>
              {account.emailVerified
                ? 'Verified'
                : 'Required before activation'}
            </dd>
            <dt>Enabled</dt>
            <dd>{account.enabled ? 'Yes' : 'No'}</dd>
            <dt>Administrative suspension</dt>
            <dd>{account.administrativelyDisabled ? 'Yes' : 'No'}</dd>
          </dl>
          <p className="hint">
            Disabling revokes existing tokens. Suspend an account to prevent
            pending onboarding from reactivating it. Technicians with current
            assignments must be reassigned before deactivation.
          </p>
          {editable ? (
            <OperationDialog
              label="Update Account"
              description="Review enablement carefully. Email, role, password and staff ID cannot be changed here. A stale profile must be reloaded."
              fields={[
                { name: 'fullName', label: 'Full name', maxLength: 150 },
                { name: 'department', label: 'Department', maxLength: 100 },
                {
                  name: 'enabled',
                  label: 'Enable account',
                  type: 'select',
                  options: boolOptions,
                },
                {
                  name: 'administrativelyDisabled',
                  label: 'Administratively suspend account',
                  type: 'select',
                  options: boolOptions,
                },
              ]}
              initial={{
                fullName: account.fullName,
                department: account.department,
                enabled: String(account.enabled),
                administrativelyDisabled: String(
                  account.administrativelyDisabled,
                ),
              }}
              schema={z.object({
                fullName: z.string().trim().min(1).max(150),
                department: z.string().trim().min(1).max(100),
                enabled: z.enum(['true', 'false']),
                administrativelyDisabled: z.enum(['true', 'false']),
              })}
              onSubmit={(values) =>
                adminApi.updateAccount(kind, numericId, {
                  fullName: values.fullName,
                  department: values.department,
                  enabled: values.enabled === 'true',
                  administrativelyDisabled:
                    values.administrativelyDisabled === 'true',
                  expectedUpdatedAt: account.updatedAt,
                })
              }
            />
          ) : account.role === 'TECHNICIAN' ? (
            <Link to={`/admin/technicians/${account.id}`}>
              Open technician management
            </Link>
          ) : (
            <p>Administrator accounts are read-only in this directory.</p>
          )}
        </Card>
        {(kind === 'technicians' || account.role === 'TECHNICIAN') && (
          <WorkloadPanel technicianId={account.id} />
        )}
      </div>
    </>
  );
}
