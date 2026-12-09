export const statuses = [
  'OPEN',
  'VERIFIED',
  'REJECTED',
  'ASSIGNED',
  'IN_PROGRESS',
  'ON_HOLD',
  'RESOLVED',
  'REOPENED',
  'CONFIRMED',
  'CLOSED',
] as const;
export const priorities = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type RequestStatus = (typeof statuses)[number];
export type Priority = (typeof priorities)[number];
export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
export interface Reference {
  id: number;
  code: string;
  name: string | null;
  active: boolean;
}
export interface Room extends Reference {
  buildingId: number;
  available: boolean;
}
export interface MaintenanceRequest {
  id: number;
  reporterId: number;
  title: string;
  description: string;
  building: Reference;
  room: Reference | null;
  category: Reference;
  suggestedPriority: Priority;
  priority: Priority;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}
export interface RequestInput {
  title: string;
  description: string;
  buildingId: number;
  roomId: number | null;
  categoryId: number;
  suggestedPriority: Priority;
}
export interface RequestFilters {
  submittedFrom?: string;
  submittedTo?: string;
  page?: number;
  size?: number;
  search?: string;
  status?: string;
  priority?: string;
  buildingId?: number;
  categoryId?: number;
  sort?: string;
}
export interface HistoryEntry {
  id: number;
  previousStatus: RequestStatus | null;
  newStatus: RequestStatus;
  changedAt: string;
}
export interface Comment {
  id: number;
  authorId: number;
  authorRole: string;
  body: string;
  createdAt: string;
}
export interface Attachment {
  id: number;
  requestId: number;
  uploadedBy: number;
  purpose: 'ISSUE_PHOTO' | 'REPAIR_EVIDENCE';
  assignmentId: number | null;
  filename: string;
  mediaType: string;
  sizeBytes: number;
  createdAt: string;
}
export type EvidencePhoto = Pick<
  Attachment,
  'id' | 'filename' | 'mediaType' | 'sizeBytes' | 'createdAt'
>;
export interface ReporterWork {
  currentAssignment: {
    assignmentId: number;
    technician: { id: number; fullName: string };
    assignedAt: string;
  } | null;
  currentResolutionAssignmentId: number | null;
  resolutions: Page<{
    assignmentId: number;
    technician: { id: number; fullName: string };
    resolvedAt: string;
    summary: string | null;
    evidence: EvidencePhoto[];
  }>;
}
