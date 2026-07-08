export type Currency = "HNL" | "USD";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  baseCurrency: Currency;
  country?: string;
  timezone?: string;
  financialGoals?: string[];
  isGuest?: boolean;
  authProvider?: string;
  createdAt: Date;
  updatedAt: Date;
  
}