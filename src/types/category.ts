export interface Category {
  id: string;
  userId: string;

  name: string;
  icon: string;
  color: string;

  archived: boolean;
  archivedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}