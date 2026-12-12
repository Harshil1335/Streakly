import { z } from "zod";

const withinLimit = value => Buffer.byteLength(value, "utf8") <= 72;

export const registerSchema = z.object({
  name: z
    .string({ error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(50, "Name must not exceed 50 characters"),
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email format")
    .max(255, "Email is too long"),
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must be at least 8 characters long")
    .refine(withinLimit, "Password must not exceed 72 UTF-8 bytes"),
});

export const loginSchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Invalid email format")
    .max(255, "Email is too long"),
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required").refine(withinLimit, "Password too long"), // Don't expose minimum length during login
});

export const updateProfileSchema = z.object({
  name: z
    .string({ error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(50, "Name must not exceed 50 characters"),
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string({ error: "Current password is required" })
    .min(1, "Current password is required").refine(withinLimit, "Password too long"),
  newPassword: z
    .string({ error: "New password is required" })
    .min(8, "New password must be at least 8 characters long")
    .refine(withinLimit, "New password must not exceed 72 UTF-8 bytes"),
  confirmPassword: z
    .string({ error: "Confirm password is required" })
    .min(1, "Confirm password is required"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});
