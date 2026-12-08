import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Alert } from '../../../components/ui/feedback';
import { FormField } from '../../auth/components/form-field';
import { ApiError, session, toApiError } from '../../../services/api-client';
import { QueryError } from './request-ui';
import { useRefreshOperations } from '../hooks/use-operations';
export interface OperationField {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'textarea' | 'select';
  maxLength?: number;
  hint?: string;
  options?: { value: string; label: string }[];
  disabled?: boolean;
}
interface Props {
  label: string;
  title?: string;
  description: string;
  fields?: OperationField[];
  initial?: Record<string, string>;
  schema?: z.ZodType<Record<string, unknown>>;
  onSubmit: (values: Record<string, unknown>) => Promise<unknown>;
  children?: ReactNode;
  renderExtra?: (values: Record<string, string>) => ReactNode;
  disabled?: boolean;
}
export function OperationDialog(props: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!pending) setOpen(value);
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant="outline" disabled={props.disabled}>
          {props.label}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content operation-dialog">
          <Dialog.Title>{props.title ?? props.label}</Dialog.Title>
          <Dialog.Description>{props.description}</Dialog.Description>
          <OperationForm
            {...props}
            close={() => setOpen(false)}
            pending={setPending}
          />
          <Dialog.Close
            className="dialog-close"
            aria-label="Close dialog"
            disabled={pending}
          >
            <X size={20} />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function OperationForm({
  close,
  pending,
  ...props
}: Props & { close: () => void; pending: (value: boolean) => void }) {
  const form = useForm<Record<string, string>>({
    defaultValues: props.initial ?? {},
  });
  const refresh = useRefreshOperations();
  const [conflict, setConflict] = useState(false);
  const mutation = useMutation({
    mutationFn: props.onSubmit,
    onMutate: () => pending(true),
    onSuccess: async () => {
      await refresh();
      if (session.token()) {
        toast.success('Saved successfully.');
        close();
      }
    },
    onError: async (error) => {
      const problem = toApiError(error);
      Object.entries(problem.fields).forEach(([key, message]) =>
        form.setError(key, { message }),
      );
      if (
        error instanceof ApiError &&
        [403, 404, 409].includes(error.status ?? 0)
      ) {
        setConflict(true);
        await refresh();
      }
    },
    onSettled: () => pending(false),
  });
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        if (mutation.isPending || conflict) return;
        const parsed = (props.schema ?? z.object({})).safeParse(values);
        if (!parsed.success) {
          parsed.error.issues.forEach((issue) =>
            form.setError(String(issue.path[0]), { message: issue.message }),
          );
          return;
        }
        mutation.mutate(parsed.data);
      })}
    >
      <fieldset disabled={mutation.isPending || conflict}>
        {props.fields?.map((field) => (
          <FormField
            key={field.name}
            id={`operation-${field.name}`}
            label={field.label}
            hint={field.hint}
            error={form.formState.errors[field.name]?.message}
          >
            <OperationInput field={field} register={form.register} />
          </FormField>
        ))}
        {props.renderExtra?.(form.watch())}
        {props.children}
      </fieldset>
      {mutation.isError && !conflict && <QueryError error={mutation.error} />}
      {conflict && (
        <Alert>
          The record changed or access is no longer available. Current data has
          been refreshed. Close this dialog and review it before trying again.
          No action was retried.
        </Alert>
      )}
      <div className="form-footer">
        <Button
          type="button"
          variant="outline"
          disabled={mutation.isPending}
          onClick={close}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending || conflict}>
          {mutation.isPending ? 'Saving…' : props.label}
        </Button>
      </div>
    </form>
  );
}
function OperationInput({
  field,
  register,
  ...aria
}: {
  field: OperationField;
  register: ReturnType<typeof useForm<Record<string, string>>>['register'];
}) {
  if (field.type === 'textarea')
    return (
      <textarea
        {...aria}
        className="input request-textarea"
        {...register(field.name)}
        maxLength={field.maxLength}
        rows={4}
        disabled={field.disabled}
      />
    );
  if (field.type === 'select')
    return (
      <select
        {...aria}
        className="input"
        {...register(field.name)}
        disabled={field.disabled}
      >
        {field.options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  return (
    <Input
      {...aria}
      type={field.type ?? 'text'}
      {...register(field.name)}
      maxLength={field.maxLength}
      disabled={field.disabled}
      autoComplete={field.type === 'password' ? 'new-password' : undefined}
    />
  );
}
