import { useState } from 'react';
import { CategorySuggestion } from './category-suggestion';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { FormField } from '../../auth/components/form-field';
import { requestSchema } from '../schemas/request-schema';
import {
  priorities,
  type MaintenanceRequest,
  type RequestInput,
} from '../types';
import { CatalogSelect } from './catalog-select';
import { readable } from './request-ui';
import type { ReactNode } from 'react';
import { toApiError } from '../../../services/api-client';
export function RequestForm({
  existing,
  onSubmit,
  children,
}: {
  existing?: MaintenanceRequest;
  onSubmit: (input: RequestInput) => Promise<void>;
  children?: ReactNode;
}) {
  const form = useForm<RequestInput>({
    resolver: zodResolver(requestSchema),
    defaultValues: existing
      ? {
          title: existing.title,
          description: existing.description,
          buildingId: existing.building.active ? existing.building.id : 0,
          roomId:
            existing.room?.active && existing.building.active
              ? existing.room.id
              : null,
          categoryId: existing.category.active ? existing.category.id : 0,
          suggestedPriority: existing.suggestedPriority,
        }
      : {
          title: '',
          description: '',
          buildingId: 0,
          roomId: null,
          categoryId: 0,
          suggestedPriority: 'MEDIUM',
        },
  });
  const buildingId = form.watch('buildingId');
  const description = form.watch('description');
  const categoryId = form.watch('categoryId');
  const [suggestedCategory, setSuggestedCategory] = useState<{
    id: number;
    code: string;
    name: string;
    active: boolean;
  }>();
  return (
    <form
      className="request-form"
      noValidate
      onSubmit={form.handleSubmit(async (input) => {
        try {
          await onSubmit(input);
        } catch (caught) {
          const error = toApiError(caught);
          for (const key of Object.keys(
            requestSchema.shape,
          ) as (keyof RequestInput)[]) {
            if (error.fields[key])
              form.setError(key, { message: error.fields[key] });
          }
        }
      })}
    >
      <fieldset disabled={form.formState.isSubmitting}>
        <FormField
          id="issue-title"
          label="Issue title"
          error={form.formState.errors.title?.message}
        >
          <Input
            maxLength={200}
            {...form.register('title')}
            placeholder="Briefly describe the problem"
          />
        </FormField>
        <FormField
          id="issue-description"
          label="Detailed description"
          hint="Include when the issue started and any safety concerns."
          error={form.formState.errors.description?.message}
        >
          <textarea
            className="input request-textarea"
            maxLength={10000}
            rows={5}
            {...form.register('description')}
          />
        </FormField>
        <CategorySuggestion
          description={description}
          categoryId={categoryId}
          onApply={(value) => {
            if (
              value.categoryId !== null &&
              value.categoryCode &&
              value.categoryName
            ) {
              form.setValue('categoryId', value.categoryId, {
                shouldDirty: true,
                shouldValidate: true,
              });
              setSuggestedCategory({
                id: value.categoryId,
                code: value.categoryCode,
                name: value.categoryName,
                active: true,
              });
            }
          }}
        />
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="request-building">Building</label>
            <Controller
              name="buildingId"
              control={form.control}
              render={({ field }) => (
                <CatalogSelect
                  id="request-building"
                  existing={existing?.building}
                  resource="buildings"
                  value={field.value}
                  onChange={(id) => {
                    field.onChange(id);
                    form.setValue('roomId', null);
                  }}
                  invalid={!!form.formState.errors.buildingId}
                  describedBy="building-error"
                />
              )}
            />
            <p id="building-error" className="field-error">
              {form.formState.errors.buildingId?.message}
            </p>
          </div>
          <div className="form-field">
            <label htmlFor="request-room">Room / Area (optional)</label>
            <Controller
              name="roomId"
              control={form.control}
              render={({ field }) => (
                <CatalogSelect
                  key={buildingId}
                  id="request-room"
                  existing={
                    buildingId === existing?.building.id
                      ? (existing.room ?? undefined)
                      : undefined
                  }
                  resource="rooms"
                  buildingId={buildingId}
                  value={field.value}
                  onChange={(id) => field.onChange(id || null)}
                  invalid={!!form.formState.errors.roomId}
                />
              )}
            />
            <p className="field-error">
              {form.formState.errors.roomId?.message}
            </p>
          </div>
          <div className="form-field">
            <label htmlFor="request-category">Maintenance category</label>
            <Controller
              name="categoryId"
              control={form.control}
              render={({ field }) => (
                <CatalogSelect
                  id="request-category"
                  existing={suggestedCategory ?? existing?.category}
                  resource="categories"
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!form.formState.errors.categoryId}
                  describedBy="category-error"
                />
              )}
            />
            <p id="category-error" className="field-error">
              {form.formState.errors.categoryId?.message}
            </p>
          </div>
          <FormField
            id="suggested-priority"
            label="Suggested priority"
            hint="Your assessment. Facilities sets the official priority."
            error={form.formState.errors.suggestedPriority?.message}
          >
            <select className="input" {...form.register('suggestedPriority')}>
              {priorities.map((priority) => (
                <option key={priority} value={priority}>
                  {readable(priority)}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        {children}
        <div className="form-footer">
          <Button asChild variant="outline">
            <Link
              to={
                existing
                  ? `/reporter/requests/${existing.id}`
                  : '/reporter/requests'
              }
            >
              Cancel
            </Link>
          </Button>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting
              ? 'Saving request…'
              : existing
                ? 'Save changes'
                : 'Submit Maintenance Request'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
