import type { Page, RequestStatus } from './index';
export interface Assignment {
  id: number;
  requestId: number;
  technicianId: number;
  assignedAt: string;
  acceptedAt: string | null;
  startedAt: string | null;
  resolvedAt: string | null;
  endedAt: string | null;
  endReason: string | null;
  repairNotes: string | null;
  evidenceAttachmentIds: number[];
}
export interface Workload {
  totalActive: number;
  pendingAcceptance: number;
  breakdown: { status: RequestStatus; priority: string; count: number }[];
}
export interface AdminAssignment {
  assignment: Assignment;
  assignedBy: number;
  reassignmentReason: string | null;
}
export interface AuditEntry {
  id: number;
  previousStatus: RequestStatus | null;
  newStatus: RequestStatus;
  actorId: number;
  reason: string | null;
  changedAt: string;
}
export interface Account {
  id: number;
  fullName: string;
  email: string;
  studentStaffId: string;
  department: string;
  enabled: boolean;
  emailVerified: boolean;
  administrativelyDisabled: boolean;
  updatedAt: string;
  role?: string;
}
export interface CatalogRecord {
  id: number;
  code: string;
  name: string | null;
  description: string | null;
  active: boolean;
  buildingId?: number;
  available?: boolean;
}
export interface WorkEpisode {
  assignmentId: number;
  requestId: number;
  title: string;
  assignedAt: string;
  endedAt: string;
  resolvedAt: string | null;
  endReason: string;
  repairNotes: string | null;
  reporterSummary: string | null;
  evidenceAttachmentIds: number[];
  requestAccessible: boolean;
}
export type { Page };
