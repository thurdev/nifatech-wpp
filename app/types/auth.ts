export interface AuthUser {
  id: string;
  phone: string;
  name: string | null;
  isAdmin: boolean;
  accountType: "regular" | "reseller";
  resellerApproved: boolean;
  /** What pricing/inventory actually uses: reseller only once approved. */
  effectiveType: "regular" | "reseller";
}
