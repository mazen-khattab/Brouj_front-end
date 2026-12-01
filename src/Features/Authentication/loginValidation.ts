import type { LoginInput } from "../../Types/contracts";

export function validateLogin(values: LoginInput): { field: keyof LoginInput; key: string }[] {
  const issues: { field: keyof LoginInput; key: string }[] = [];
  if (!values.phone) issues.push({ field: "phone", key: "validation.required" });
  else if (!/^01[0125][0-9]{8}$/.test(values.phone)) issues.push({ field: "phone", key: "validation.phone" });
  if (!values.password.length) issues.push({ field: "password", key: "validation.required" });
  return issues;
}
