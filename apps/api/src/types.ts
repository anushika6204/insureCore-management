export type Role =
  | "POLICYHOLDER"
  | "AGENT"
  | "UNDERWRITER"
  | "CLAIMS_OFFICER"
  | "FINANCE_OFFICER"
  | "ADMINISTRATOR";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role };
      requestId?: string;
    }
  }
}
